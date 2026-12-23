"""
TensorCircuit Phase 3 QML & NISQ Diagnostics Engine (PyTorch Statevector + SciPy).

Adapted from tencent-quantum-lab/tensorcircuit (Apache-2.0 License) examples:
  - noisy_qml.py (Monte Carlo depolarizing trajectory training + learnable scale beta)
  - clifford_optimization.py (Discrete Clifford DQAS-style entanglement entropy search)
  - noise_calibration.py & readout_mitigation.py (M^-1 inversion vs. simplex SLSQP)
  - sample_value_gradient.py (Finite-shot Parameter-Shift gradient variance & alignment)

All routines run 100% offline/air-gapped using PyTorch complex128/float64 + SciPy/NumPy
(avoiding legacy tensorcircuit NumPy 2.x incompatibilities).
"""

from __future__ import annotations

import math
import time
from typing import Any, Optional

import numpy as np
import torch
from scipy.optimize import minimize
from sklearn.decomposition import PCA
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

from tc_qml_phase1 import (
    _apply_1q,
    _apply_2q,
    _cnot_mat,
    _cz_mat,
    _expect_pauli_x,
    _expect_pauli_z,
    _init_zero,
    _load_offline_dataset,
    _renyi2_entropy,
    _rx_mat,
    _rz_mat,
)

ATTRIBUTION = (
    "Adapted from tencent-quantum-lab/tensorcircuit examples "
    "(noisy_qml.py, clifford_optimization.py, noise_calibration.py, readout_mitigation.py, "
    "sample_value_gradient.py) — Apache-2.0 License."
)


# ---------------------------------------------------------------------------
# 6. Noisy QML Classifier (noisy_qml.py)
# ---------------------------------------------------------------------------

def _pauli_mats() -> list[torch.Tensor]:
    eye = torch.eye(2, dtype=torch.complex128)
    x = torch.tensor([[0, 1], [1, 0]], dtype=torch.complex128)
    y = torch.tensor([[0, -1j], [1j, 0]], dtype=torch.complex128)
    z = torch.tensor([[1, 0], [0, -1]], dtype=torch.complex128)
    return [eye, x, y, z]


def _noisy_qml_forward_single(
    x_ang: torch.Tensor,
    params: torch.Tensor,
    n: int,
    layers: int,
    pauli_choices: Optional[np.ndarray],
    paulis: list[torch.Tensor],
) -> torch.Tensor:
    psi = _init_zero(n)
    cnot = _cnot_mat()
    for q in range(n):
        psi = _apply_1q(psi, _rx_mat(x_ang[q]), q, n)
    for li in range(layers):
        for q in range(n - 1):
            psi = _apply_2q(psi, cnot, q, q + 1, n)
            if pauli_choices is not None:
                c1 = int(pauli_choices[li, q, 0])
                c2 = int(pauli_choices[li, q, 1])
                if c1 != 0:
                    psi = _apply_1q(psi, paulis[c1], q, n)
                if c2 != 0:
                    psi = _apply_1q(psi, paulis[c2], q + 1, n)
        for q in range(n):
            psi = _apply_1q(psi, _rz_mat(params[li, q, 0]), q, n)
            psi = _apply_1q(psi, _rx_mat(params[li, q, 1]), q, n)
    zs = torch.stack([_expect_pauli_z(psi, q, n) for q in range(n)])
    return torch.mean(zs)


def run_noisy_qml_lab(
    dataset: str = "digits_01",
    p_noise: float = 0.05,
    layers: int = 2,
    noc: int = 8,
    epochs: int = 16,
    max_samples: int = 60,
    lr: float = 0.14,
    beta_init: float = 8.0,
    seed: int = 42,
    artifact_id: Optional[str] = None,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    n = 4
    layers = int(max(1, min(3, layers)))
    noc = int(max(2, min(16, noc)))
    epochs = int(max(6, min(30, epochs)))
    max_samples = int(max(36, min(100, max_samples)))
    p_noise = float(max(0.0, min(0.15, p_noise)))  # per-axis px=py=pz=p_noise; 3*p_noise <= 0.45

    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    paulis = _pauli_mats()

    X_raw, y_raw, dataset_label, warnings = _load_offline_dataset(dataset, seed, artifact_id)
    if len(X_raw) > max_samples:
        idx = rng.choice(len(X_raw), size=max_samples, replace=False)
        X_raw, y_raw = X_raw[idx], y_raw[idx]

    X_tr_raw, X_te_raw, y_tr, y_te = train_test_split(
        X_raw, y_raw, test_size=0.3, random_state=seed, stratify=y_raw
    )
    scaler = StandardScaler()
    X_tr_s = scaler.fit_transform(X_tr_raw)
    X_te_s = scaler.transform(X_te_raw)

    n_comp = min(n, X_tr_s.shape[1])
    pca = PCA(n_components=n_comp, random_state=seed)
    X_tr_p = pca.fit_transform(X_tr_s)
    X_te_p = pca.transform(X_te_s)
    if n_comp < n:
        X_tr_p = np.pad(X_tr_p, ((0, 0), (0, n - n_comp)))
        X_te_p = np.pad(X_te_p, ((0, 0), (0, n - n_comp)))
    # atan feature encoding matching noisy_qml.py v2
    X_tr_ang = torch.tensor(np.arctan(X_tr_p), dtype=torch.float64)
    X_te_ang = torch.tensor(np.arctan(X_te_p), dtype=torch.float64)
    t_ytr = torch.tensor(y_tr, dtype=torch.float64)

    # Fair Classical Baseline
    t_c0 = time.perf_counter()
    clf = LogisticRegression(max_iter=300, random_state=seed)
    clf.fit(X_tr_p, y_tr)
    cls_tr = float(accuracy_score(y_tr, clf.predict(X_tr_p))) * 100.0
    cls_te = float(accuracy_score(y_te, clf.predict(X_te_p))) * 100.0
    cls_ms = (time.perf_counter() - t_c0) * 1000.0

    probs_kraus = [max(0.0, 1.0 - 3.0 * p_noise), p_noise, p_noise, p_noise]

    def _sample_trajs(count: int) -> np.ndarray:
        return rng.choice(4, size=(count, layers, n - 1, 2), p=probs_kraus)

    def _train_variant(key: str, label: str, use_noise: bool, learnable_beta: bool) -> dict[str, Any]:
        tm = time.perf_counter()
        torch.manual_seed(seed)
        params = (torch.randn(layers, n, 2, dtype=torch.float64) * 0.35).requires_grad_(True)
        beta = torch.tensor(float(beta_init), dtype=torch.float64, requires_grad=learnable_beta)
        opt_items = [{"params": [params], "lr": lr}]
        if learnable_beta:
            opt_items.append({"params": [beta], "lr": 0.6})
        opt = torch.optim.Adam(opt_items)

        curve = []
        beta_curve = []
        for ep in range(epochs):
            opt.zero_grad()
            trajs = _sample_trajs(noc) if (use_noise and p_noise > 0) else None
            preds = []
            for i in range(len(y_tr)):
                if trajs is None:
                    z_mean = _noisy_qml_forward_single(X_tr_ang[i], params, n, layers, None, paulis)
                else:
                    vals = [
                        _noisy_qml_forward_single(X_tr_ang[i], params, n, layers, trajs[t_i], paulis)
                        for t_i in range(noc)
                    ]
                    z_mean = torch.mean(torch.stack(vals))
                preds.append(torch.sigmoid(beta * z_mean))
            p_t = torch.clamp(torch.stack(preds), 1e-6, 1.0 - 1e-6)
            loss = -torch.mean(t_ytr * torch.log(p_t) + (1.0 - t_ytr) * torch.log(1.0 - p_t))
            loss.backward()
            opt.step()
            curve.append({"epoch": ep + 1, "loss": round(float(loss.item()), 4)})
            beta_curve.append({"epoch": ep + 1, "beta": round(float(beta.item()), 3)})

        # Evaluate on fixed fresh MC noise ensemble
        eval_trajs = _sample_trajs(max(noc, 12)) if (use_noise and p_noise > 0) else None
        with torch.no_grad():
            def _eval_split(X_sp: torch.Tensor, y_sp: np.ndarray) -> tuple[float, float]:
                preds_cls = []
                z_mags = []
                for i in range(len(y_sp)):
                    if eval_trajs is None:
                        zm = _noisy_qml_forward_single(X_sp[i], params, n, layers, None, paulis)
                    else:
                        zm = torch.mean(torch.stack([
                            _noisy_qml_forward_single(X_sp[i], params, n, layers, eval_trajs[t_i], paulis)
                            for t_i in range(len(eval_trajs))
                        ]))
                    z_mags.append(abs(float(zm.item())))
                    preds_cls.append(1 if float((beta * zm).item()) >= 0.0 else 0)
                return float(accuracy_score(y_sp, preds_cls)) * 100.0, float(np.mean(z_mags))

            tr_acc, _ = _eval_split(X_tr_ang, y_tr)
            te_acc, mean_abs_z = _eval_split(X_te_ang, y_te)

        return {
            "key": key,
            "name": label,
            "family": "quantum",
            "train_acc": round(tr_acc, 2),
            "test_acc": round(te_acc, 2),
            "final_loss": curve[-1]["loss"] if curve else 0.0,
            "final_beta": round(float(beta.item()), 3),
            "mean_abs_z": round(mean_abs_z, 4),
            "runtime_ms": round((time.perf_counter() - tm) * 1000.0, 1),
            "loss_curve": curve,
            "beta_curve": beta_curve,
        }

    models = [
        _train_variant("noiseless", "Noiseless PQC (Fixed β)", False, False),
        _train_variant("noisy_fixed", f"Noisy MC PQC (p={p_noise:.3f}, Fixed β)", True, False),
        _train_variant("noisy_learnable", f"Noisy MC PQC (p={p_noise:.3f}, Trainable β)", True, True),
        {
            "key": "classical_logreg",
            "name": "Classical PCA-4D + Logistic Reg.",
            "family": "classical",
            "train_acc": round(cls_tr, 2),
            "test_acc": round(cls_te, 2),
            "final_loss": None,
            "final_beta": None,
            "mean_abs_z": None,
            "runtime_ms": round(cls_ms, 1),
            "loss_curve": [],
            "beta_curve": [],
        },
    ]

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    return {
        "execution_mode": "fastapi_pytorch_statevector",
        "browser_fallback": False,
        "dataset": dataset,
        "dataset_label": dataset_label,
        "n_qubits": n,
        "layers": layers,
        "p_noise": p_noise,
        "noc": noc,
        "epochs": epochs,
        "beta_init": beta_init,
        "train_n": int(len(y_tr)),
        "test_n": int(len(y_te)),
        "seed": seed,
        "models": models,
        "warnings": warnings,
        "formula": "p(y=1|x) = σ(β · (1/M)∑_m ⟨Z⟩_m);  depolarizing channel per CNOT wire: (1−3p)I + p(X+Y+Z)",
        "simulator_notice": (
            "Exact classical PyTorch Monte Carlo trajectory simulation (M stochastic Pauli draws per epoch). "
            "Observe how depolarizing noise shrinks |⟨Z⟩| toward 0 and how trainable β rescales logits."
        ),
        "runtime_ms": elapsed_ms,
        "attribution": ATTRIBUTION,
    }


# ---------------------------------------------------------------------------
# 7. Discrete Clifford Circuit Search (clifford_optimization.py)
# ---------------------------------------------------------------------------

def _clifford_1q_pool() -> tuple[list[str], list[torch.Tensor]]:
    inv = 1.0 / math.sqrt(2.0)
    names = ["I", "X", "Y", "Z", "H", "S", "S†"]
    mats = [
        torch.eye(2, dtype=torch.complex128),
        torch.tensor([[0, 1], [1, 0]], dtype=torch.complex128),
        torch.tensor([[0, -1j], [1j, 0]], dtype=torch.complex128),
        torch.tensor([[1, 0], [0, -1]], dtype=torch.complex128),
        torch.tensor([[inv, inv], [inv, -inv]], dtype=torch.complex128),
        torch.tensor([[1, 0], [0, 1j]], dtype=torch.complex128),
        torch.tensor([[1, 0], [0, -1j]], dtype=torch.complex128),
    ]
    return names, mats


def _clifford_2q_pool() -> tuple[list[str], list[torch.Tensor]]:
    names = ["II", "CNOT", "CZ"]
    mats = [
        torch.eye(4, dtype=torch.complex128),
        _cnot_mat(),
        _cz_mat(),
    ]
    return names, mats


def _von_neumann_entropy_t(psi: torch.Tensor, n: int) -> torch.Tensor:
    na = n // 2
    mat = psi.reshape(2 ** na, 2 ** (n - na))
    rho = mat @ torch.conj(mat.T)
    rho = 0.5 * (rho + torch.conj(rho.T))
    evals = torch.clamp(torch.linalg.eigvalsh(rho).real, min=1e-12)
    return -torch.sum(evals * torch.log(evals))


def run_clifford_search_lab(
    n_qubits: int = 4,
    layers: int = 4,
    epochs: int = 40,
    lr: float = 0.2,
    random_trials: int = 20,
    seed: int = 42,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    n = 6 if int(n_qubits) >= 6 else 4
    layers = int(max(2, min(6, layers)))
    epochs = int(max(15, min(100, epochs)))
    random_trials = int(max(10, min(50, random_trials)))

    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    n1_names, n1_mats = _clifford_1q_pool()
    n2_names, n2_mats = _clifford_2q_pool()
    n1_stack = torch.stack(n1_mats)  # [7, 2, 2]
    n2_stack = torch.stack(n2_mats)  # [3, 4, 4]
    h_mat = n1_mats[4]
    s_max = float((n // 2) * math.log(2.0))

    # Stage 1: Differentiable softmax structure relaxation
    logits_1q = (torch.randn(layers, n, len(n1_names), dtype=torch.float64) * 0.2).requires_grad_(True)
    logits_2q = (torch.randn(layers, n - 1, len(n2_names), dtype=torch.float64) * 0.2).requires_grad_(True)
    opt = torch.optim.Adam([logits_1q, logits_2q], lr=lr)

    curve = []
    for ep in range(epochs):
        opt.zero_grad()
        p1 = torch.softmax(logits_1q, dim=-1).to(torch.complex128)
        p2 = torch.softmax(logits_2q, dim=-1).to(torch.complex128)
        psi = _init_zero(n)
        for q in range(n):
            psi = _apply_1q(psi, h_mat, q, n)
        for li in range(layers):
            for q in range(n):
                u1 = torch.tensordot(p1[li, q], n1_stack, dims=([0], [0]))
                psi = _apply_1q(psi, u1, q, n)
            for q in range(n - 1):
                u2 = torch.tensordot(p2[li, q], n2_stack, dims=([0], [0]))
                psi = _apply_2q(psi, u2, q, q + 1, n)
        norm = torch.sqrt(torch.real(torch.sum(torch.conj(psi) * psi)) + 1e-12)
        psi = psi / norm
        ent = _von_neumann_entropy_t(psi, n)
        loss = -ent
        loss.backward()
        opt.step()
        curve.append({"epoch": ep + 1, "relaxed_entropy": round(float(ent.item()), 4)})

    # Stage 2: Discrete pure Clifford argmax circuit evaluation
    with torch.no_grad():
        idx1 = torch.argmax(logits_1q, dim=-1).numpy()
        idx2 = torch.argmax(logits_2q, dim=-1).numpy()
        psi_d = _init_zero(n)
        for q in range(n):
            psi_d = _apply_1q(psi_d, h_mat, q, n)
        circuit_grid = []
        for li in range(layers):
            row_1q = []
            for q in range(n):
                g_i = int(idx1[li, q])
                psi_d = _apply_1q(psi_d, n1_mats[g_i], q, n)
                row_1q.append(n1_names[g_i])
            row_2q = []
            for q in range(n - 1):
                g_j = int(idx2[li, q])
                psi_d = _apply_2q(psi_d, n2_mats[g_j], q, q + 1, n)
                row_2q.append(n2_names[g_j])
            circuit_grid.append({"layer": li + 1, "gates_1q": row_1q, "gates_2q": row_2q})
        disc_s_vn = float(_von_neumann_entropy_t(psi_d, n).item())
        disc_s_r2 = _renyi2_entropy(psi_d, n)

        # Fair Random Clifford Baseline
        rand_entropies = []
        for _ in range(random_trials):
            psi_r = _init_zero(n)
            for q in range(n):
                psi_r = _apply_1q(psi_r, h_mat, q, n)
            for _li in range(layers):
                for q in range(n):
                    psi_r = _apply_1q(psi_r, n1_mats[int(rng.integers(0, len(n1_names)))], q, n)
                for q in range(n - 1):
                    psi_r = _apply_2q(psi_r, n2_mats[int(rng.integers(0, len(n2_names)))], q, q + 1, n)
            rand_entropies.append(float(_von_neumann_entropy_t(psi_r, n).item()))

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    return {
        "execution_mode": "fastapi_pytorch_statevector",
        "browser_fallback": False,
        "n_qubits": n,
        "layers": layers,
        "epochs": epochs,
        "seed": seed,
        "max_entropy_bound": round(s_max, 5),
        "discovered_vn_entropy": round(disc_s_vn, 5),
        "discovered_renyi2_entropy": round(disc_s_r2, 5),
        "saturation_pct": round(100.0 * disc_s_vn / max(1e-9, s_max), 1),
        "baseline_random": {
            "trials": random_trials,
            "mean_entropy": round(float(np.mean(rand_entropies)), 5),
            "best_entropy": round(float(np.max(rand_entropies)), 5),
        },
        "circuit_grid": circuit_grid,
        "curve": curve,
        "hyperparameters": {
            "pool_1q": n1_names,
            "pool_2q": n2_names,
            "logits_count": int(layers * (n * len(n1_names) + (n - 1) * len(n2_names))),
            "lr": lr,
        },
        "formula": "L(α) = −S(ρ_A) = Tr(ρ_A ln ρ_A);  1Q ∈ {I,X,Y,Z,H,S,S†}, 2Q ∈ {II,CNOT,CZ};  Bound = (N/2)·ln 2",
        "simulator_notice": (
            "Stage 1 averages discrete Clifford unitaries classically (non-unitary relaxation); "
            "Stage 2 strictly evaluates the discrete argmax Clifford circuit as a pure stabilizer unitary."
        ),
        "runtime_ms": elapsed_ms,
        "attribution": ATTRIBUTION,
    }


# ---------------------------------------------------------------------------
# 8. Readout Error Calibration & Mitigation (noise_calibration.py + readout_mitigation.py)
# ---------------------------------------------------------------------------

def _ideal_state_probs(target_state: str, n: int, rng: np.random.Generator) -> np.ndarray:
    dim = 2 ** n
    if target_state == "bell":
        p = np.zeros(dim); p[0] = 0.5; p[-1] = 0.5; return p
    if target_state == "w_state":
        p = np.zeros(dim)
        for q in range(n):
            p[1 << q] = 1.0 / n
        return p
    if target_state == "random_state":
        amps = rng.normal(size=dim) + 1j * rng.normal(size=dim)
        probs = np.abs(amps) ** 2
        return probs / probs.sum()
    # default: ghz
    p = np.zeros(dim); p[0] = 0.5; p[-1] = 0.5; return p


def run_readout_mitigation_lab(
    n_qubits: int = 3,
    target_state: str = "ghz",
    p01: float = 0.08,
    p10: float = 0.05,
    shots: int = 2048,
    seed: int = 42,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    n = int(max(2, min(4, n_qubits)))
    dim = 2 ** n
    p01 = float(max(0.0, min(0.35, p01)))
    p10 = float(max(0.0, min(0.35, p10)))
    shots = int(max(128, min(16384, shots)))
    rng = np.random.default_rng(seed)

    p_ideal = _ideal_state_probs(target_state, n, rng)

    # True asymmetric tensor-product confusion matrix M (col = ideal, row = measured)
    m_true = np.array([[1.0]])
    for q in range(n):
        # Slight per-qubit hardware heterogeneity
        e01 = min(0.45, max(0.0, p01 * (1.0 + 0.15 * math.sin(q + 1))))
        e10 = min(0.45, max(0.0, p10 * (1.0 + 0.15 * math.cos(q + 1))))
        mq = np.array([[1.0 - e10, e01], [e10, 1.0 - e01]])
        m_true = np.kron(m_true, mq)

    # Simulate finite-shot calibration circuits for every basis state
    cal_shots = max(512, shots)
    m_est = np.zeros((dim, dim), dtype=np.float64)
    for col in range(dim):
        counts = rng.multinomial(cal_shots, m_true[:, col])
        m_est[:, col] = counts / float(cal_shots)

    # Sample noisy target distribution
    p_noisy_exact = m_true @ p_ideal
    p_noisy = rng.multinomial(shots, p_noisy_exact / p_noisy_exact.sum()) / float(shots)

    # Method 1: Unconstrained Matrix Inversion M^-1 * p_noisy
    try:
        p_inv = np.linalg.inv(m_est) @ p_noisy
    except np.linalg.LinAlgError:
        p_inv = np.linalg.pinv(m_est) @ p_noisy

    # Method 2: Simplex-Constrained Least-Squares (SLSQP)
    def _obj(x: np.ndarray) -> float:
        diff = p_noisy - m_est @ x
        return float(np.dot(diff, diff))

    x0 = np.clip(p_inv, 0.0, 1.0)
    x0 = x0 / x0.sum() if x0.sum() > 0 else np.ones(dim) / dim
    res = minimize(
        _obj,
        x0,
        method="SLSQP",
        bounds=[(0.0, 1.0)] * dim,
        constraints={"type": "eq", "fun": lambda x: np.sum(x) - 1.0},
        options={"ftol": 1e-10, "maxiter": 200},
    )
    p_slsqp = np.maximum(0.0, res.x)
    p_slsqp = p_slsqp / p_slsqp.sum()

    def _metrics(p_hat: np.ndarray) -> dict[str, Any]:
        tvd = 0.5 * float(np.sum(np.abs(p_hat - p_ideal)))
        fid = float(np.sum(np.sqrt(np.maximum(0.0, p_hat) * p_ideal)))
        neg_cnt = int(np.sum(p_hat < -1e-6))
        return {
            "tvd": round(tvd, 5),
            "hellinger_fidelity": round(min(1.0, fid), 5),
            "min_prob": round(float(np.min(p_hat)), 5),
            "neg_entries": neg_cnt,
        }

    labels = [format(i, f"0{n}b") for i in range(dim)]
    bars = [
        {
            "bitstring": labels[i],
            "ideal": round(float(p_ideal[i]), 4),
            "noisy": round(float(p_noisy[i]), 4),
            "inverse": round(float(p_inv[i]), 4),
            "slsqp": round(float(p_slsqp[i]), 4),
        }
        for i in range(dim)
    ]

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    return {
        "execution_mode": "fastapi_pytorch_statevector",
        "browser_fallback": False,
        "n_qubits": n,
        "target_state": target_state,
        "p01": p01,
        "p10": p10,
        "shots": shots,
        "seed": seed,
        "cond_number": round(float(np.linalg.cond(m_est)), 3),
        "comparison": [
            {"method": "Raw Noisy (Unmitigated)", "key": "noisy", **_metrics(p_noisy)},
            {"method": "Matrix Inversion (M⁻¹p)", "key": "inverse", **_metrics(p_inv)},
            {"method": "Constrained SLSQP Simplex", "key": "slsqp", **_metrics(p_slsqp)},
        ],
        "bars": bars,
        "cal_matrix": [[round(float(v), 3) for v in row] for row in m_est[:8, :8]],
        "formula": "p_noisy = M·p_ideal;  M⁻¹p_noisy (unconstrained) vs. min_{x≥0, ∑x=1} ‖p_noisy − Mx‖₂² (SLSQP)",
        "simulator_notice": (
            "Synthetic asymmetric readout confusion matrix calibrated via 2ᴺ basis-state shot simulations. "
            "Notice unconstrained M⁻¹ inversion can yield negative unphysical probabilities, eliminated by SLSQP."
        ),
        "runtime_ms": elapsed_ms,
        "attribution": ATTRIBUTION,
    }


# ---------------------------------------------------------------------------
# 9. Finite-Shot Measurement Gradient Variance (sample_value_gradient.py)
# ---------------------------------------------------------------------------

def _rzz_mat_local(theta: torch.Tensor) -> torch.Tensor:
    half = (theta * 0.5).to(torch.complex128)
    em = torch.exp(-1j * half)
    ep = torch.exp(1j * half)
    return torch.diag(torch.stack([em, ep, ep, em]))


def _shot_circuit_terms(params: np.ndarray, n: int, layers: int) -> tuple[np.ndarray, np.ndarray]:
    """Return exact single-qubit <X_i> and neighbor <Z_i Z_{i+1}> expectations."""
    p_t = torch.tensor(params, dtype=torch.float64)
    psi = _init_zero(n)
    h_mat = _clifford_1q_pool()[1][4]
    for q in range(n):
        psi = _apply_1q(psi, h_mat, q, n)
    idx = 0
    for _li in range(layers):
        for q in range(n - 1):
            psi = _apply_2q(psi, _rzz_mat_local(p_t[idx]), q, q + 1, n)
            idx += 1
        for q in range(n):
            psi = _apply_1q(psi, _rx_mat(p_t[idx]), q, n)
            idx += 1
    probs = (psi.real ** 2 + psi.imag ** 2).numpy()
    xs = np.array([float(_expect_pauli_x(psi, q, n).item()) for q in range(n)])
    zzs = np.zeros(n - 1)
    for q in range(n - 1):
        val = 0.0
        b1 = 1 << (n - 1 - q)
        b2 = 1 << (n - 1 - (q + 1))
        for st in range(2 ** n):
            p = probs[st]
            val += p if (((st & b1) != 0) == ((st & b2) != 0)) else -p
        zzs[q] = val
    return xs, zzs


def _sample_pauli_sum_energy(xs: np.ndarray, zzs: np.ndarray, shots: int, rng: np.random.Generator) -> float:
    """Finite-shot unbiased estimate of H = -sum X_i + sum Z_i Z_{i+1}."""
    e = 0.0
    for v in xs:
        p_plus = max(0.0, min(1.0, 0.5 * (1.0 + v)))
        k = rng.binomial(shots, p_plus)
        e -= (2.0 * k / shots - 1.0)
    for v in zzs:
        p_plus = max(0.0, min(1.0, 0.5 * (1.0 + v)))
        k = rng.binomial(shots, p_plus)
        e += (2.0 * k / shots - 1.0)
    return float(e)


def run_shot_gradient_lab(
    n_qubits: int = 4,
    layers: int = 2,
    repeats: int = 10,
    seed: int = 42,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    n = 5 if int(n_qubits) >= 5 else 4
    layers = int(max(1, min(3, layers)))
    repeats = int(max(4, min(20, repeats)))
    rng = np.random.default_rng(seed)

    n_params = layers * (2 * n - 1)
    p0 = rng.uniform(0.15, 0.95, size=n_params)

    # Precompute exact shifted term expectations once
    shift = math.pi * 0.5
    xs0, zzs0 = _shot_circuit_terms(p0, n, layers)
    e_exact = float(-np.sum(xs0) + np.sum(zzs0))

    shifted_p = []
    shifted_m = []
    g_exact = np.zeros(n_params)
    for k in range(n_params):
        pp = p0.copy(); pp[k] += shift
        pm = p0.copy(); pm[k] -= shift
        xp, zp = _shot_circuit_terms(pp, n, layers)
        xm, zm = _shot_circuit_terms(pm, n, layers)
        shifted_p.append((xp, zp))
        shifted_m.append((xm, zm))
        g_exact[k] = 0.5 * ((-np.sum(xp) + np.sum(zp)) - (-np.sum(xm) + np.sum(zm)))

    g_exact_norm = float(np.linalg.norm(g_exact)) + 1e-12
    shot_budgets = [64, 256, 1024, 4096]
    sweep = []

    for shots in shot_budgets:
        grads = np.zeros((repeats, n_params))
        e_errs = []
        cos_sims = []
        l2_errs = []
        for r in range(repeats):
            e_hat = _sample_pauli_sum_energy(xs0, zzs0, shots, rng)
            e_errs.append(abs(e_hat - e_exact))
            for k in range(n_params):
                ep = _sample_pauli_sum_energy(shifted_p[k][0], shifted_p[k][1], shots, rng)
                em = _sample_pauli_sum_energy(shifted_m[k][0], shifted_m[k][1], shots, rng)
                grads[r, k] = 0.5 * (ep - em)
            gn = float(np.linalg.norm(grads[r])) + 1e-12
            cos_sims.append(float(np.dot(grads[r], g_exact) / (gn * g_exact_norm)))
            l2_errs.append(float(np.linalg.norm(grads[r] - g_exact)))
        mean_var = float(np.mean(np.var(grads, axis=0)))
        sweep.append({
            "shots": shots,
            "mean_grad_variance": round(mean_var, 5),
            "var_times_shots": round(mean_var * shots, 3),
            "mean_l2_error": round(float(np.mean(l2_errs)), 4),
            "mean_cosine_sim": round(float(np.mean(cos_sims)), 4),
            "mean_energy_abs_err": round(float(np.mean(e_errs)), 4),
        })

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    return {
        "execution_mode": "fastapi_pytorch_statevector",
        "browser_fallback": False,
        "n_qubits": n,
        "layers": layers,
        "num_params": n_params,
        "repeats": repeats,
        "seed": seed,
        "exact_energy": round(e_exact, 5),
        "exact_grad_norm": round(g_exact_norm, 5),
        "sweep": sweep,
        "exact_grad_sample": [round(float(v), 4) for v in g_exact[:min(10, n_params)]],
        "formula": "g_k(S) = ½[Ê_S(θ + π/2·e_k) − Ê_S(θ − π/2·e_k)];  Var[g_k(S)] ≈ C / S (shot-noise scaling)",
        "simulator_notice": (
            "Unbiased binomial Pauli sampling per expectation term on exact statevectors. "
            "Notice Var × Shots stays roughly constant, confirming the 1/S finite-shot barrier."
        ),
        "runtime_ms": elapsed_ms,
        "attribution": ATTRIBUTION,
    }
