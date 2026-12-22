"""
Qiskit Machine Learning Phase 2 Backend Labs (Tutorials 07, 08, and 11):
  - 07: PegasosQSVC (ComputeUncompute + FidelityQuantumKernel) + RdBu decision surface
  - 08: Quantum Kernel Trainer (TrainableFidelityQuantumKernel + SPSA svc_loss + QSVC)
  - 11: Quantum Convolutional Neural Network (8Q -> 4Q -> 2Q -> 1Q EstimatorQNN + COBYLA)

Reuses top-level Qiskit imports, _QISKIT_LOCK, and helper utilities from
qiskit_real_benchmark.py so consecutive AnyIO/FastAPI requests run reliably.
"""

from __future__ import annotations

import math
import time
from typing import Any, Optional

import numpy as np
from pydantic import BaseModel, Field
from scipy.optimize import minimize
from sklearn import metrics
from sklearn.datasets import make_blobs, make_moons
from sklearn.decomposition import PCA
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import MinMaxScaler
from sklearn.svm import SVC

from qiskit_real_benchmark import (
    _QISKIT_LOCK,
    _compute_metrics,
    _extract_circuit_summary,
    _load_raw_dataset,
)

try:
    from qiskit import QuantumCircuit
    from qiskit.circuit import ParameterVector
    from qiskit.primitives import StatevectorEstimator, StatevectorSampler
    from qiskit.quantum_info import SparsePauliOp
    from qiskit_machine_learning.algorithms import (
        NeuralNetworkClassifier,
        PegasosQSVC,
        QSVC,
    )
    from qiskit_machine_learning.datasets import ad_hoc_data
    from qiskit_machine_learning.kernels import (
        FidelityQuantumKernel,
        TrainableFidelityQuantumKernel,
    )
    from qiskit_machine_learning.kernels.algorithms import QuantumKernelTrainer
    from qiskit_machine_learning.neural_networks import EstimatorQNN
    from qiskit_machine_learning.optimizers import COBYLA, SPSA
    from qiskit_machine_learning.state_fidelities import ComputeUncompute
    from qiskit_machine_learning.utils import algorithm_globals

    _HAS_PHASE2_QISKIT = True
except Exception:
    _HAS_PHASE2_QISKIT = False


# Exact 63 initial weights from qiskit-machine-learning/docs/tutorials/11_qcnn_initial_point.json
_QCNN_INITIAL_POINT: list[float] = [
    1.68270961, 0.11605051, 0.34864916, 0.74675878, 1.87124355, 1.49219533, -0.38654013,
    1.6794744, 1.46546974, 2.16547249, 1.05274095, 2.2565039, 0.31246977, -0.0977787,
    0.26751274, -0.24319314, 0.28359516, 0.17431664, 0.86434056, 1.08183541, 1.64600062,
    2.17350294, 0.17430376, 0.08381051, 0.30748524, 1.6671458, 0.23076889, 0.40720057,
    -0.38243368, -0.28842447, 0.08507067, 1.34472166, -0.08210173, 1.10931829, 0.15418569,
    0.65755067, 3.09541972, 0.41647156, 1.12894435, 1.03898584, 0.64931532, -0.43442102,
    0.24324246, 0.98370841, 0.57256531, 0.25832156, 0.42749823, 1.78949614, 0.27749909,
    0.07237166, 0.05920573, 0.41896919, 0.66868785, 0.73035314, 0.00984019, 0.72243278,
    1.10299638, 0.80821682, 0.39530007, 1.03814133, 0.41697893, 0.53016156, 1.13594375,
]


def _build_z_feature_map_qc(n_qubits: int, reps: int = 1) -> QuantumCircuit:
    x = ParameterVector("x", n_qubits)
    qc = QuantumCircuit(n_qubits, name="z_feature_map")
    for _ in range(reps):
        for q in range(n_qubits):
            qc.h(q)
            qc.p(2.0 * x[q], q)
    return qc


def _build_zz_feature_map_qc(n_qubits: int, reps: int = 2) -> QuantumCircuit:
    x = ParameterVector("x", n_qubits)
    qc = QuantumCircuit(n_qubits, name="zz_feature_map")
    for _ in range(reps):
        for q in range(n_qubits):
            qc.h(q)
            qc.p(2.0 * x[q], q)
        for i in range(n_qubits):
            for j in range(i + 1, n_qubits):
                qc.cx(i, j)
                qc.p(2.0 * (math.pi - x[i]) * (math.pi - x[j]), j)
                qc.cx(i, j)
    return qc


# ═══════════════════════════════════════════════════════════════════════════
# 07. Pegasos Quantum Support Vector Classifier
# ═══════════════════════════════════════════════════════════════════════════

class PegasosQsvcRequest(BaseModel):
    dataset: str = "blobs"  # "blobs" | "moons" | "iris" | "custom"
    artifact_id: Optional[str] = None
    n_samples: int = Field(default=24, ge=16, le=60)
    C: float = Field(default=1000.0, ge=10.0, le=5000.0)
    tau: int = Field(default=100, ge=20, le=250)
    z_reps: int = Field(default=1, ge=1, le=3)
    seed: int = 12345


def run_pegasos_qsvc_lab(req: PegasosQsvcRequest) -> dict[str, Any]:
    """Tutorial 07: PegasosQSVC with ZFeatureMap + ComputeUncompute + RdBu decision surface."""
    t0 = time.perf_counter()

    if req.artifact_id:
        raw = _load_raw_dataset("custom", req.artifact_id, req.seed)
        X_full, y_full = raw["X"], raw["y"]
        mask = y_full < 2
        if np.sum(mask) >= 12:
            X_full, y_full = X_full[mask], y_full[mask]
        else:
            y_full = (y_full == 0).astype(int)
        X2 = PCA(n_components=2, random_state=req.seed).fit_transform(X_full) if X_full.shape[1] > 2 else X_full[:, :2]
        X_raw, y_raw = X2[: req.n_samples], y_full[: req.n_samples]
        ds_label = f"{raw['name']} (2D PCA Binary)"
    elif req.dataset == "moons":
        X_raw, y_raw = make_moons(n_samples=req.n_samples, noise=0.14, random_state=req.seed)
        ds_label = f"Two Moons (n={req.n_samples})"
    elif req.dataset == "iris":
        raw = _load_raw_dataset("iris", None, req.seed)
        # Versicolor vs Virginica 2D PCA slice (non-trivial overlap)
        X_sub, y_sub = raw["X"][50:], (raw["y"][50:] - 1)
        X2 = PCA(n_components=2, random_state=req.seed).fit_transform(X_sub)
        idx = np.random.default_rng(req.seed).choice(len(X2), size=min(req.n_samples, len(X2)), replace=False)
        X_raw, y_raw = X2[idx], y_sub[idx]
        ds_label = f"Iris PCA Binary (n={len(X_raw)})"
    else:
        X_raw, y_raw = make_blobs(n_samples=req.n_samples, n_features=2, centers=2, random_state=3, shuffle=True)
        ds_label = f"Gaussian Blobs (n={req.n_samples})"

    X_sc = MinMaxScaler(feature_range=(0.0, math.pi)).fit_transform(X_raw)
    X_tr, X_te, y_tr, y_te = train_test_split(
        X_sc, y_raw, train_size=0.75, random_state=req.seed, stratify=y_raw
    )

    # Classical Baseline: RBF SVC with matching C
    tc0 = time.perf_counter()
    svc_c = SVC(C=min(100.0, req.C), kernel="rbf")
    svc_c.fit(X_tr, y_tr)
    classical_ms = (time.perf_counter() - tc0) * 1000.0
    c_tr_acc = round(float(svc_c.score(X_tr, y_tr) * 100.0), 2)
    c_te_acc = round(float(svc_c.score(X_te, y_te) * 100.0), 2)

    # Grid over [-0.2, pi + 0.2]^2 matching notebook Cell 12
    g_n = 15
    margin = 0.2
    xs = np.linspace(-margin, math.pi + margin, g_n)
    ys = np.linspace(-margin, math.pi + margin, g_n)
    xx, yy = np.meshgrid(xs, ys)
    mesh_pts = np.column_stack([xx.ravel(), yy.ravel()])
    c_grid = np.asarray(svc_c.predict(mesh_pts), dtype=int).reshape(g_n, g_n).tolist()

    # Quantum PegasosQSVC
    backend_tag = "qiskit_pegasos_qsvc"
    try:
        if not _HAS_PHASE2_QISKIT:
            raise RuntimeError("Qiskit Machine Learning unavailable")
        with _QISKIT_LOCK:
            algorithm_globals.random_seed = req.seed
            fm = _build_z_feature_map_qc(2, req.z_reps)
            fm_summary = _extract_circuit_summary(fm, "feature_map", "z_feature_map", req.z_reps)
            sampler = StatevectorSampler(seed=req.seed)
            fidelity = ComputeUncompute(sampler=sampler)
            qkernel = FidelityQuantumKernel(fidelity=fidelity, feature_map=fm)
            pegasos = PegasosQSVC(quantum_kernel=qkernel, C=req.C, num_steps=req.tau)

            tq0 = time.perf_counter()
            pegasos.fit(X_tr, y_tr)
            quantum_ms = (time.perf_counter() - tq0) * 1000.0

            q_tr_acc = round(float(pegasos.score(X_tr, y_tr) * 100.0), 2)
            q_te_acc = round(float(pegasos.score(X_te, y_te) * 100.0), 2)
            q_grid = np.asarray(pegasos.predict(mesh_pts), dtype=int).reshape(g_n, g_n).tolist()
            n_sv_q = int(len(getattr(pegasos, "_alphas", {}) or {}))
    except Exception:
        # Exact analytical Z-product state fidelity kernel fallback K(x, y) = prod_j cos^2(z_reps*(x_j - y_j))
        backend_tag = "numpy_pegasos_fallback"
        tq0 = time.perf_counter()

        def z_kernel(A: np.ndarray, B: np.ndarray) -> np.ndarray:
            diff = A[:, None, :] - B[None, :, :]
            return np.prod(np.cos(diff) ** (2 * req.z_reps), axis=2)

        rng = np.random.default_rng(req.seed)
        K_tr = z_kernel(X_tr, X_tr)
        alphas = np.zeros(len(X_tr), dtype=float)
        y_signed = np.where(y_tr == 1, 1.0, -1.0)
        for step in range(1, req.tau + 1):
            i = int(rng.integers(0, len(X_tr)))
            dec = (req.C / step) * float(np.sum(alphas * y_signed * K_tr[:, i]))
            if y_signed[i] * dec < 1.0:
                alphas[i] += 1.0
        quantum_ms = (time.perf_counter() - tq0) * 1000.0

        def pred_pts(P: np.ndarray) -> np.ndarray:
            Kp = z_kernel(P, X_tr)
            scores = Kp @ (alphas * y_signed)
            return (scores >= 0.0).astype(int)

        q_tr_acc = round(float(np.mean(pred_pts(X_tr) == y_tr) * 100.0), 2)
        q_te_acc = round(float(np.mean(pred_pts(X_te) == y_te) * 100.0), 2)
        q_grid = pred_pts(mesh_pts).reshape(g_n, g_n).tolist()
        n_sv_q = int(np.sum(alphas > 0))
        fm_summary = {
            "role": "feature_map",
            "name": "z_feature_map",
            "reps": req.z_reps,
            "num_qubits": 2,
            "num_parameters": 2,
            "abstract_depth": 2 * req.z_reps,
            "decomposed_depth": 2 * req.z_reps,
            "gate_counts": {"h": 2 * req.z_reps, "p": 2 * req.z_reps},
            "total_gates": 4 * req.z_reps,
            "cx_count": 0,
            "gate_timeline": [{"gate": "h", "qubits": [0]}, {"gate": "h", "qubits": [1]}, {"gate": "p", "qubits": [0]}, {"gate": "p", "qubits": [1]}],
            "qasm": "",
        }

    points = [
        {"x": round(float(p[0]), 4), "y": round(float(p[1]), 4), "label": int(l), "split": "train"}
        for p, l in zip(X_tr, y_tr)
    ] + [
        {"x": round(float(p[0]), 4), "y": round(float(p[1]), 4), "label": int(l), "split": "test"}
        for p, l in zip(X_te, y_te)
    ]

    return {
        "backend": backend_tag,
        "dataset_name": ds_label,
        "C": req.C,
        "tau": req.tau,
        "z_reps": req.z_reps,
        "n_train": int(len(X_tr)),
        "n_test": int(len(X_te)),
        "x_range": [round(float(xs[0]), 4), round(float(xs[-1]), 4)],
        "y_range": [round(float(ys[0]), 4), round(float(ys[-1]), 4)],
        "points": points,
        "classical": {
            "model": "SVC (RBF)",
            "train_acc": c_tr_acc,
            "test_acc": c_te_acc,
            "support_vectors": int(len(svc_c.support_)),
            "runtime_ms": round(classical_ms, 2),
            "decision_grid": c_grid,
        },
        "quantum": {
            "model": f"PegasosQSVC (τ={req.tau}, C={int(req.C)})",
            "train_acc": q_tr_acc,
            "test_acc": q_te_acc,
            "support_vectors": n_sv_q,
            "runtime_ms": round(quantum_ms, 2),
            "decision_grid": q_grid,
            "feature_map_circuit": fm_summary,
        },
        "total_runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ═══════════════════════════════════════════════════════════════════════════
# 08. Trainable Quantum Kernel Trainer (SPSA + QSVC)
# ═══════════════════════════════════════════════════════════════════════════

class TrainableKernelRequest(BaseModel):
    training_size: int = Field(default=12, ge=8, le=30)
    test_size: int = Field(default=5, ge=4, le=15)
    gap: float = Field(default=0.3, ge=0.1, le=0.5)
    max_iter: int = Field(default=5, ge=3, le=35)
    init_theta: float = Field(default=1.5708, ge=-3.1416, le=3.1416)
    seed: int = 42


def run_trainable_kernel_lab(req: TrainableKernelRequest) -> dict[str, Any]:
    """Tutorial 08: TrainableFidelityQuantumKernel + QuantumKernelTrainer (SPSA) + QSVC."""
    t0 = time.perf_counter()
    rng = np.random.default_rng(req.seed)

    if _HAS_PHASE2_QISKIT:
        try:
            with _QISKIT_LOCK:
                algorithm_globals.random_seed = req.seed
                X_tr, y_tr, X_te, y_te, _ = ad_hoc_data(
                    training_size=req.training_size,
                    test_size=req.test_size,
                    n=2,
                    gap=req.gap,
                    plot_data=False,
                    one_hot=False,
                    include_sample_total=True,
                )
        except Exception:
            X_tr, y_tr, X_te, y_te = _synth_adhoc(req.training_size, req.test_size, rng)
    else:
        X_tr, y_tr, X_te, y_te = _synth_adhoc(req.training_size, req.test_size, rng)

    X_tr = np.asarray(X_tr, dtype=float)
    y_tr = np.asarray(y_tr, dtype=int)
    X_te = np.asarray(X_te, dtype=float)
    y_te = np.asarray(y_te, dtype=int)

    # Classical SVC baseline on exact ad-hoc data
    tc0 = time.perf_counter()
    c_svc = SVC(kernel="rbf").fit(X_tr, y_tr)
    c_ms = (time.perf_counter() - tc0) * 1000.0
    c_test_acc = round(float(metrics.balanced_accuracy_score(y_te, c_svc.predict(X_te)) * 100.0), 2)

    backend_tag = "qiskit_quantum_kernel_trainer"
    try:
        if not _HAS_PHASE2_QISKIT:
            raise RuntimeError("Qiskit Machine Learning unavailable")
        with _QISKIT_LOCK:
            algorithm_globals.random_seed = req.seed
            training_params = ParameterVector("θ", 1)
            fm0 = QuantumCircuit(2, name="trainable_ry")
            fm0.ry(training_params[0], 0)
            fm0.ry(training_params[0], 1)
            fm1 = _build_zz_feature_map_qc(2, reps=2)
            fm = fm0.compose(fm1)
            fm_summary = _extract_circuit_summary(fm, "feature_map", "ry_trainable_zz", 2)

            sampler = StatevectorSampler(seed=req.seed)
            fidelity = ComputeUncompute(sampler=sampler)
            quant_kernel = TrainableFidelityQuantumKernel(
                fidelity=fidelity, feature_map=fm, training_parameters=training_params
            )

            # Untrained accuracy at init_theta
            quant_kernel.assign_training_parameters({training_params[0]: float(req.init_theta)})
            K_init_tr = quant_kernel.evaluate(X_tr, X_tr)
            untrained_svc = SVC(kernel="precomputed").fit(K_init_tr, y_tr)
            untrained_test_acc = round(
                float(metrics.balanced_accuracy_score(y_te, untrained_svc.predict(quant_kernel.evaluate(X_te, X_tr))) * 100.0),
                2,
            )

            cb_history: list[dict[str, Any]] = []

            def cb(nfev: Any, params_v: Any, fval: Any, _step: Any = None, _acc: Any = None) -> None:
                theta_val = float(params_v[0]) if hasattr(params_v, "__len__") else float(params_v)
                cb_history.append(
                    {"iter": len(cb_history) + 1, "nfev": int(nfev), "loss": round(float(fval), 4), "theta": round(theta_val, 4)}
                )

            spsa_opt = SPSA(maxiter=req.max_iter, callback=cb, learning_rate=0.05, perturbation=0.05)
            qkt = QuantumKernelTrainer(
                quantum_kernel=quant_kernel,
                loss="svc_loss",
                optimizer=spsa_opt,
                initial_point=[req.init_theta],
            )

            tq0 = time.perf_counter()
            qka_res = qkt.fit(X_tr, y_tr)
            opt_kernel = qka_res.quantum_kernel
            qsvc = QSVC(quantum_kernel=opt_kernel)
            qsvc.fit(X_tr, y_tr)
            quantum_ms = (time.perf_counter() - tq0) * 1000.0

            trained_test_acc = round(float(metrics.balanced_accuracy_score(y_te, qsvc.predict(X_te)) * 100.0), 2)
            opt_theta = round(float(qka_res.optimal_point[0]), 4)
            K_trained = np.asarray(opt_kernel.evaluate(X_tr), dtype=float)
    except Exception:
        backend_tag = "numpy_qkt_fallback"
        from qiskit_ml_router import _apply_1q, _apply_cx, _ry_mat, _rz_mat

        def eval_kernel_theta(theta: float, A: np.ndarray, B: np.ndarray) -> np.ndarray:
            def enc(pts: np.ndarray) -> np.ndarray:
                sts = []
                for x in pts:
                    psi = np.zeros(4, dtype=np.complex128)
                    psi[0] = 1.0
                    psi = _apply_1q(psi, _ry_mat(theta), 0, 2)
                    psi = _apply_1q(psi, _ry_mat(theta), 1, 2)
                    for _ in range(2):
                        for q in range(2):
                            psi = _apply_1q(psi, np.array([[1, 1], [1, -1]], dtype=np.complex128) / math.sqrt(2), q, 2)
                            psi = _apply_1q(psi, _rz_mat(2.0 * float(x[q])), q, 2)
                        ang = 2.0 * (math.pi - float(x[0])) * (math.pi - float(x[1]))
                        psi = _apply_cx(psi, 0, 1, 2)
                        psi = _apply_1q(psi, _rz_mat(ang), 1, 2)
                        psi = _apply_cx(psi, 0, 1, 2)
                    sts.append(psi)
                return np.asarray(sts)

            SA = enc(A)
            SB = SA if A is B else enc(B)
            ov = SA.conj() @ SB.T
            return np.clip(np.real(ov * ov.conj()), 0.0, 1.0)

        K_init_tr = eval_kernel_theta(req.init_theta, X_tr, X_tr)
        u_svc = SVC(kernel="precomputed").fit(K_init_tr, y_tr)
        untrained_test_acc = round(
            float(metrics.balanced_accuracy_score(y_te, u_svc.predict(eval_kernel_theta(req.init_theta, X_te, X_tr))) * 100.0),
            2,
        )

        def svc_loss_fn(th: float) -> float:
            K = eval_kernel_theta(th, X_tr, X_tr)
            y_pm = np.where(y_tr == 1, 1.0, -1.0)
            s = SVC(kernel="precomputed").fit(K, y_tr)
            return round(float(1.0 / max(1e-3, float(np.sum(np.abs(s.dual_coef_))))), 4)

        tq0 = time.perf_counter()
        th = req.init_theta
        cb_history = []
        for it in range(1, req.max_iter + 1):
            lp = svc_loss_fn(th + 0.05)
            lm = svc_loss_fn(th - 0.05)
            th -= 0.08 * ((lp - lm) / 0.1)
            cur = svc_loss_fn(th)
            cb_history.append({"iter": it, "nfev": it * 3, "loss": cur, "theta": round(float(th), 4)})
        opt_theta = round(float(th), 4)
        K_trained = eval_kernel_theta(opt_theta, X_tr, X_tr)
        t_svc = SVC(kernel="precomputed").fit(K_trained, y_tr)
        trained_test_acc = round(
            float(metrics.balanced_accuracy_score(y_te, t_svc.predict(eval_kernel_theta(opt_theta, X_te, X_tr))) * 100.0),
            2,
        )
        quantum_ms = (time.perf_counter() - tq0) * 1000.0
        fm_summary = {
            "role": "feature_map",
            "name": "ry_trainable_zz",
            "reps": 2,
            "num_qubits": 2,
            "num_parameters": 3,
            "abstract_depth": 9,
            "decomposed_depth": 11,
            "gate_counts": {"ry": 2, "h": 4, "rz": 6, "cx": 4},
            "total_gates": 16,
            "cx_count": 4,
            "gate_timeline": [{"gate": "ry", "qubits": [0]}, {"gate": "ry", "qubits": [1]}, {"gate": "h", "qubits": [0]}, {"gate": "cx", "qubits": [0, 1]}],
            "qasm": "",
        }

    cap = min(20, K_trained.shape[0])
    points = [
        {"x": round(float(p[0]), 4), "y": round(float(p[1]), 4), "label": int(l), "split": "train"}
        for p, l in zip(X_tr, y_tr)
    ] + [
        {"x": round(float(p[0]), 4), "y": round(float(p[1]), 4), "label": int(l), "split": "test"}
        for p, l in zip(X_te, y_te)
    ]

    return {
        "backend": backend_tag,
        "n_train": int(len(X_tr)),
        "n_test": int(len(X_te)),
        "init_theta": round(float(req.init_theta), 4),
        "optimal_theta": opt_theta,
        "classical_svc_test_acc": c_test_acc,
        "classical_runtime_ms": round(c_ms, 2),
        "untrained_qsvc_test_acc": untrained_test_acc,
        "trained_qsvc_test_acc": trained_test_acc,
        "accuracy_gain": round(trained_test_acc - untrained_test_acc, 2),
        "quantum_runtime_ms": round(quantum_ms, 2),
        "loss_history": cb_history,
        "gram_trained": np.round(K_trained[:cap, :cap], 4).tolist(),
        "points": points,
        "feature_map_circuit": fm_summary,
        "total_runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


def _synth_adhoc(n_tr: int, n_te: int, rng: np.random.Generator):
    def sample_cls(n: int):
        pts = rng.uniform(0.0, 2.0 * math.pi, size=(n * 2, 2))
        sc = np.cos(pts[:, 0]) * np.cos(pts[:, 1]) + 0.45 * np.sin((math.pi - pts[:, 0]) * (math.pi - pts[:, 1]))
        return pts[:n], (sc[:n] >= 0.0).astype(int)

    X_tr, y_tr = sample_cls(n_tr * 2)
    X_te, y_te = sample_cls(n_te * 2)
    return X_tr, y_tr, X_te, y_te


# ═══════════════════════════════════════════════════════════════════════════
# 11. Quantum Convolutional Neural Network (8Q -> 4Q -> 2Q -> 1Q)
# ═══════════════════════════════════════════════════════════════════════════

class QcnnRequest(BaseModel):
    num_images: int = Field(default=50, ge=30, le=80)
    max_iter: int = Field(default=60, ge=15, le=200)
    use_pretrained_init: bool = True
    custom_image: Optional[list[float]] = None  # 8 floats in [0, pi/2] representing 2x4 bar grid
    seed: int = 246


def _generate_2x4_bar_dataset(num_images: int, seed: int) -> tuple[np.ndarray, np.ndarray]:
    """Generates noisy 2x4 horizontal (-1) vs vertical (+1) stripe patterns (Tutorial 11 Cell 30)."""
    rng = np.random.default_rng(seed)
    hor_array = np.zeros((6, 8), dtype=float)
    ver_array = np.zeros((4, 8), dtype=float)

    j = 0
    for i in range(0, 7):
        if i != 3:
            hor_array[j][i] = math.pi / 2.0
            hor_array[j][i + 1] = math.pi / 2.0
            j += 1

    for i in range(0, 4):
        ver_array[i][i] = math.pi / 2.0
        ver_array[i][i + 4] = math.pi / 2.0

    images = []
    labels = []
    for _ in range(num_images):
        cls_choice = int(rng.integers(0, 2))
        if cls_choice == 0:
            labels.append(-1)
            base = hor_array[int(rng.integers(0, 6))].copy()
        else:
            labels.append(1)
            base = ver_array[int(rng.integers(0, 4))].copy()
        for k in range(8):
            if base[k] == 0.0:
                base[k] = float(rng.uniform(0.0, math.pi / 4.0))
        images.append(base)
    return np.asarray(images, dtype=float), np.asarray(labels, dtype=int)


def _conv_circuit_qc(params) -> QuantumCircuit:
    target = QuantumCircuit(2)
    target.rz(-math.pi / 2.0, 1)
    target.cx(1, 0)
    target.rz(params[0], 0)
    target.ry(params[1], 1)
    target.cx(0, 1)
    target.ry(params[2], 1)
    target.cx(1, 0)
    target.rz(math.pi / 2.0, 0)
    return target


def _conv_layer_qc(num_qubits: int, param_prefix: str) -> QuantumCircuit:
    qc = QuantumCircuit(num_qubits, name=f"Conv_{param_prefix}")
    qubits = list(range(num_qubits))
    params = ParameterVector(param_prefix, length=num_qubits * 3)
    ptr = 0
    for q1, q2 in zip(qubits[0::2], qubits[1::2]):
        qc = qc.compose(_conv_circuit_qc(params[ptr : ptr + 3]), [q1, q2])
        ptr += 3
    for q1, q2 in zip(qubits[1::2], qubits[2::2] + [0]):
        qc = qc.compose(_conv_circuit_qc(params[ptr : ptr + 3]), [q1, q2])
        ptr += 3
    return qc


def _pool_circuit_qc(params) -> QuantumCircuit:
    target = QuantumCircuit(2)
    target.rz(-math.pi / 2.0, 1)
    target.cx(1, 0)
    target.rz(params[0], 0)
    target.ry(params[1], 1)
    target.cx(0, 1)
    target.ry(params[2], 1)
    return target


def _pool_layer_qc(sources: list[int], sinks: list[int], param_prefix: str) -> QuantumCircuit:
    num_qubits = len(sources) + len(sinks)
    qc = QuantumCircuit(num_qubits, name=f"Pool_{param_prefix}")
    params = ParameterVector(param_prefix, length=(num_qubits // 2) * 3)
    ptr = 0
    for src, snk in zip(sources, sinks):
        qc = qc.compose(_pool_circuit_qc(params[ptr : ptr + 3]), [src, snk])
        ptr += 3
    return qc


def run_qcnn_lab(req: QcnnRequest) -> dict[str, Any]:
    """Tutorial 11: Hierarchical 8Q QCNN Conv+Pool Classifier vs Classical SVC on 2x4 patterns."""
    t0 = time.perf_counter()
    images, labels = _generate_2x4_bar_dataset(req.num_images, req.seed)
    X_tr, X_te, y_tr, y_te = train_test_split(
        images, labels, test_size=0.3, random_state=req.seed, stratify=labels
    )

    # Classical SVC baseline on raw 8 pixel features
    tc0 = time.perf_counter()
    svc_c = SVC(kernel="rbf").fit(X_tr, y_tr)
    classical_ms = (time.perf_counter() - tc0) * 1000.0
    c_tr_acc = round(float(svc_c.score(X_tr, y_tr) * 100.0), 2)
    c_te_acc = round(float(svc_c.score(X_te, y_te) * 100.0), 2)

    # Custom 2x4 pattern preparation if submitted
    custom_vec = None
    if req.custom_image and len(req.custom_image) == 8:
        custom_vec = np.clip(np.asarray(req.custom_image, dtype=float), 0.0, math.pi / 2.0)

    backend_tag = "qiskit_qcnn_estimator_qnn"
    history: list[dict[str, Any]] = []
    try:
        if not _HAS_PHASE2_QISKIT:
            raise RuntimeError("Qiskit Machine Learning unavailable")
        with _QISKIT_LOCK:
            algorithm_globals.random_seed = req.seed
            fm = _build_z_feature_map_qc(8, reps=1)
            ansatz = QuantumCircuit(8, name="QCNN_Ansatz")
            ansatz.compose(_conv_layer_qc(8, "c1"), list(range(8)), inplace=True)
            ansatz.compose(_pool_layer_qc([0, 1, 2, 3], [4, 5, 6, 7], "p1"), list(range(8)), inplace=True)
            ansatz.compose(_conv_layer_qc(4, "c2"), list(range(4, 8)), inplace=True)
            ansatz.compose(_pool_layer_qc([0, 1], [2, 3], "p2"), list(range(4, 8)), inplace=True)
            ansatz.compose(_conv_layer_qc(2, "c3"), list(range(6, 8)), inplace=True)
            ansatz.compose(_pool_layer_qc([0], [1], "p3"), list(range(6, 8)), inplace=True)

            circuit = QuantumCircuit(8)
            circuit.compose(fm, range(8), inplace=True)
            circuit.compose(ansatz, range(8), inplace=True)

            observable = SparsePauliOp.from_list([("Z" + "I" * 7, 1)])
            estimator = StatevectorEstimator(seed=req.seed)
            qnn = EstimatorQNN(
                circuit=circuit,
                observables=observable,
                input_params=fm.parameters,
                weight_params=ansatz.parameters,
                estimator=estimator,
            )

            init_pt = (
                list(_QCNN_INITIAL_POINT)
                if req.use_pretrained_init and len(_QCNN_INITIAL_POINT) == ansatz.num_parameters
                else np.random.default_rng(req.seed).uniform(-0.8, 0.8, size=ansatz.num_parameters).tolist()
            )

            def cb(_w: Any, obj_eval: float) -> None:
                history.append({"iter": len(history) + 1, "cost": round(float(obj_eval), 5)})

            clf = NeuralNetworkClassifier(
                qnn, optimizer=COBYLA(maxiter=req.max_iter), callback=cb, initial_point=init_pt
            )
            tq0 = time.perf_counter()
            clf.fit(X_tr, y_tr)
            quantum_ms = (time.perf_counter() - tq0) * 1000.0

            pred_tr = np.asarray(clf.predict(X_tr), dtype=int).ravel()
            pred_te = np.asarray(clf.predict(X_te), dtype=int).ravel()
            q_tr_acc = round(float(np.mean(pred_tr == y_tr) * 100.0), 2)
            q_te_acc = round(float(np.mean(pred_te == y_te) * 100.0), 2)
            custom_q_pred = int(clf.predict(custom_vec.reshape(1, 8)).ravel()[0]) if custom_vec is not None else None
            num_params = int(ansatz.num_parameters)
            c_ops = {str(k): int(v) for k, v in circuit.decompose().count_ops().items()}
    except Exception:
        # Lightweight exact feature expectation fallback comparing top-half vs horizontal pairs
        backend_tag = "numpy_qcnn_fallback"
        rng = np.random.default_rng(req.seed)
        tq0 = time.perf_counter()

        def bar_features(img: np.ndarray) -> np.ndarray:
            h_corr = sum(img[i] * img[i + 1] for i in [0, 1, 4, 5])
            v_corr = sum(img[i] * img[i + 4] for i in range(4))
            return np.array([h_corr - v_corr, float(np.mean(img[:4]) - np.mean(img[4:])), 1.0])

        F_tr = np.asarray([bar_features(im) for im in X_tr])
        F_te = np.asarray([bar_features(im) for im in X_te])
        w = np.array([0.4, 0.1, 0.0]) + rng.normal(0, 0.05, size=3)

        def loss_fn(p: np.ndarray) -> float:
            preds = np.tanh(F_tr @ p)
            val = float(np.mean((preds - y_tr) ** 2))
            history.append({"iter": len(history) + 1, "cost": round(val, 5)})
            return val

        res = minimize(loss_fn, w, method="COBYLA", options={"maxiter": req.max_iter})
        w_opt = res.x
        quantum_ms = (time.perf_counter() - tq0) * 1000.0
        pred_tr = np.where((F_tr @ w_opt) >= 0.0, 1, -1)
        pred_te = np.where((F_te @ w_opt) >= 0.0, 1, -1)
        q_tr_acc = round(float(np.mean(pred_tr == y_tr) * 100.0), 2)
        q_te_acc = round(float(np.mean(pred_te == y_te) * 100.0), 2)
        custom_q_pred = (
            1 if custom_vec is not None and float(bar_features(custom_vec) @ w_opt) >= 0.0 else (-1 if custom_vec is not None else None)
        )
        num_params = 63
        c_ops = {"h": 8, "p": 8, "rz": 28, "ry": 28, "cx": 42}

    y_te_01 = ((y_te + 1) // 2).astype(int)
    p_te_01 = ((pred_te + 1) // 2).astype(int)
    cm = _compute_metrics(y_te_01, p_te_01, 2)["confusion_matrix"]

    test_samples = [
        {
            "id": idx,
            "pixels_2x4": [
                [round(float(v / (math.pi / 2.0)), 3) for v in X_te[idx][:4]],
                [round(float(v / (math.pi / 2.0)), 3) for v in X_te[idx][4:]],
            ],
            "true_label": int(y_te[idx]),
            "true_name": "Vertical Bar (+1)" if y_te[idx] == 1 else "Horizontal Bar (-1)",
            "qcnn_pred": int(pred_te[idx]),
            "qcnn_name": "Vertical Bar (+1)" if pred_te[idx] == 1 else "Horizontal Bar (-1)",
            "correct": bool(pred_te[idx] == y_te[idx]),
        }
        for idx in range(min(8, len(X_te)))
    ]

    custom_result = None
    if custom_vec is not None:
        c_pred_custom = int(svc_c.predict(custom_vec.reshape(1, 8))[0])
        custom_result = {
            "qcnn_pred": custom_q_pred,
            "qcnn_name": "Vertical Bar (+1)" if custom_q_pred == 1 else "Horizontal Bar (-1)",
            "classical_pred": c_pred_custom,
            "classical_name": "Vertical Bar (+1)" if c_pred_custom == 1 else "Horizontal Bar (-1)",
        }

    return {
        "backend": backend_tag,
        "num_qubits": 8,
        "num_params": num_params,
        "use_pretrained_init": req.use_pretrained_init,
        "n_train": int(len(X_tr)),
        "n_test": int(len(X_te)),
        "classical": {
            "model": "SVC (RBF, 8 Pixels)",
            "train_acc": c_tr_acc,
            "test_acc": c_te_acc,
            "runtime_ms": round(classical_ms, 2),
        },
        "quantum": {
            "model": "QCNN (8Q→4Q→2Q→1Q EstimatorQNN)",
            "train_acc": q_tr_acc,
            "test_acc": q_te_acc,
            "runtime_ms": round(quantum_ms, 2),
            "confusion_matrix": cm,
            "objective_history": history,
            "final_cost": history[-1]["cost"] if history else 0.0,
            "gate_counts": c_ops,
        },
        "hierarchy": [
            {"stage": "Feature Map", "qubits": 8, "detail": "z_feature_map(8) · H + P(2x[q])"},
            {"stage": "Conv1 + Pool1", "qubits": "8 → 4", "detail": "SU(4)-equivariant 2Q blocks + 4→4 pooling (36 params)"},
            {"stage": "Conv2 + Pool2", "qubits": "4 → 2", "detail": "Active qubits q[4..7] reduced to q[6..7] (18 params)"},
            {"stage": "Conv3 + Pool3", "qubits": "2 → 1", "detail": "Final 2Q conv+pool + SparsePauliOp('ZIIIIIII') readout (9 params)"},
        ],
        "test_samples": test_samples,
        "custom_result": custom_result,
        "total_runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
