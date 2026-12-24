"""Real PennyLane + scikit-learn backends for the 5 QML-only syllabus labs:

1. Shor's Algorithm (Period Finding via QPE/IQFT + Continued Fractions) — SRM
2. Quantum Fourier Transform (QFT & Inverse-QFT Round-Trip) — Amrita
3. Quantum Perceptron (Single/2-Qubit Variational Perceptron vs Classical) — DBATU
4. Healthcare QCNN on Real Wisconsin Breast Cancer Data (zero leakage) — SRM
5. Guided Qiskit Intro & Gates (Statevector, Bloch Vectors & Runnable Qiskit Code) — SRM

Zero hardcoded accuracy floors, zero fake curves.
"""

from __future__ import annotations

from fractions import Fraction
import math
import time
from typing import Any, Dict, List, Optional

import numpy as np


def _require_pennylane():
    try:
        import pennylane  # noqa: F401
    except ImportError as exc:
        raise RuntimeError(
            "PennyLane is required for syllabus labs. Install it with: pip install pennylane"
        ) from exc


# ---------------------------------------------------------------------------
# 1. Shor's Algorithm (Exact Quantum Period-Finding via DFT / IQFT)
# ---------------------------------------------------------------------------

def _continued_fraction_period(phase: float, max_denom: int) -> int:
    frac = Fraction(phase).limit_denominator(max_denom)
    return int(frac.denominator)


def run_shor_lab(N: int = 15, a: int = 7, counting_qubits: int = 6) -> Dict[str, Any]:
    """Simulate Shor's quantum period-finding circuit & continued-fraction factoring."""
    t0 = time.perf_counter()
    N = int(N)
    if N < 6 or N > 77:
        raise ValueError("Choose a small composite integer N between 6 and 77 (e.g., 15, 21, 33, 35).")
    if N % 2 == 0:
        return {
            "status": "success",
            "source": "backend_exact",
            "N": N,
            "a": int(a),
            "trivial": True,
            "factors": [2, N // 2],
            "steps": [f"N={N} is even, so 2 is a trivial factor immediately."],
            "histogram": [],
            "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        }

    a = int(a)
    if a <= 1 or a >= N:
        raise ValueError(f"Base a must satisfy 1 < a < N (got a={a}, N={N}).")

    g_init = math.gcd(a, N)
    if g_init > 1:
        return {
            "status": "success",
            "source": "backend_exact",
            "N": N,
            "a": a,
            "trivial": True,
            "factors": sorted([g_init, N // g_init]),
            "steps": [f"gcd({a}, {N}) = {g_init} > 1 — lucky classical factor without needing QPE."],
            "histogram": [],
            "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        }

    t = int(max(4, min(8, counting_qubits)))
    Q = 1 << t  # 2^t counting states

    # Exact modular exponentiation values f(x) = a^x mod N for x = 0..Q-1
    f_vals = np.array([pow(a, x, N) for x in range(Q)], dtype=int)

    # Exact state amplitudes after Hadamard^t -> U_f -> measure work register -> IQFT:
    # P(y) = sum_v | (1/Q) sum_{x: f(x)=v} exp(-2*pi*i * x * y / Q) |^2
    probs = np.zeros(Q, dtype=float)
    unique_v = np.unique(f_vals)
    # Build DFT vector per distinct output register value v
    for v in unique_v:
        indicator = (f_vals == v).astype(np.complex128)
        amp = np.fft.fft(indicator) / Q  # exact equivalent of IQFT on counting register
        probs += np.abs(amp) ** 2

    probs = probs / max(1e-12, probs.sum())
    top_idx = np.argsort(probs)[::-1][:16]

    histogram = []
    candidate_periods = []
    for y in top_idx:
        y_int = int(y)
        p = float(probs[y_int])
        if p < 1e-4:
            continue
        phase = y_int / Q
        r_cand = _continued_fraction_period(phase, N) if y_int > 0 else 1
        histogram.append({
            "outcome": format(y_int, f"0{t}b"),
            "decimal": y_int,
            "phase": round(phase, 4),
            "probability": round(p, 4),
            "cf_denominator": r_cand,
        })
        if y_int > 0 and r_cand not in candidate_periods:
            candidate_periods.append(r_cand)

    # Try candidate periods from highest-probability peaks
    true_period = None
    factors = None
    steps = [
        f"1. Chose coprime base a = {a} for N = {N} (gcd({a}, {N}) = 1).",
        f"2. Prepared {t} counting qubits in uniform superposition (Q = 2^{t} = {Q} states).",
        f"3. Applied controlled modular exponentiation |x⟩|1⟩ → |x⟩|{a}^x mod {N}⟩.",
        f"4. Applied Inverse QFT on counting register and measured peak phases.",
    ]

    for r_try in candidate_periods:
        # Check r and small multiples 2*r (in case gcd dropped a factor of 2)
        for mult in (1, 2):
            r = r_try * mult
            if r <= 0 or r >= N * 2:
                continue
            if pow(a, r, N) == 1:
                if true_period is None:
                    true_period = int(r)
                if r % 2 == 0:
                    half = pow(a, r // 2, N)
                    f1 = math.gcd(half - 1, N)
                    f2 = math.gcd(half + 1, N)
                    if 1 < f1 < N:
                        factors = sorted([int(f1), int(N // f1)])
                        true_period = int(r)
                        break
                    if 1 < f2 < N:
                        factors = sorted([int(f2), int(N // f2)])
                        true_period = int(r)
                        break
        if factors is not None:
            break

    # Compute exact mathematical order for educational verification
    exact_r = 1
    while exact_r < N * 2 and pow(a, exact_r, N) != 1:
        exact_r += 1

    if factors:
        half = pow(a, true_period // 2, N)
        steps.append(f"5. Continued fractions recovered period r = {true_period} ({a}^{true_period} mod {N} = 1).")
        steps.append(f"6. Computed gcd({half} ± 1, {N}) → prime factors {factors[0]} × {factors[1]} = {N} ✓")
    else:
        steps.append(
            f"5. Period found: r = {true_period or exact_r}. "
            f"With a = {a}, either r is odd or {a}^(r/2) ≡ −1 (mod {N}) — pick another base a (classic Shor retry)."
        )

    return {
        "status": "success",
        "source": "backend_exact",
        "engine": "Exact Quantum Phase Estimation / IQFT Period-Finding",
        "N": N,
        "a": a,
        "counting_qubits": t,
        "trivial": False,
        "exact_period": int(exact_r),
        "recovered_period": int(true_period) if true_period is not None else None,
        "factors": factors,
        "success": factors is not None,
        "histogram": histogram,
        "steps": steps,
        "mod_sequence_preview": [int(v) for v in f_vals[:min(16, len(f_vals))]],
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# 2. Quantum Fourier Transform (QFT) Lab — Amrita
# ---------------------------------------------------------------------------

def run_qft_lab(
    n_qubits: int = 3,
    input_state: str = "basis_1",
    basis_index: int = 1,
    include_inverse: bool = True,
) -> Dict[str, Any]:
    """Run real PennyLane QFT (and inverse QFT round-trip verification)."""
    _require_pennylane()
    import pennylane as pl

    t0 = time.perf_counter()
    n = int(max(2, min(5, n_qubits)))
    dim = 1 << n
    k = int(basis_index) % dim
    dev = pl.device("default.qubit", wires=n)

    def _prepare():
        if input_state == "superposition":
            for q in range(n):
                pl.Hadamard(wires=q)
        elif input_state == "bell":
            pl.Hadamard(wires=0)
            pl.CNOT(wires=[0, 1])
        else:
            bits = format(k, f"0{n}b")
            for q, b in enumerate(bits):
                if b == "1":
                    pl.PauliX(wires=q)

    @pl.qnode(dev)
    def input_circ():
        _prepare()
        return pl.state()

    @pl.qnode(dev)
    def qft_circ():
        _prepare()
        pl.QFT(wires=range(n))
        return pl.state()

    @pl.qnode(dev)
    def roundtrip_circ():
        _prepare()
        pl.QFT(wires=range(n))
        pl.adjoint(pl.QFT)(wires=range(n))
        return pl.state()

    psi_in = np.asarray(input_circ(), dtype=np.complex128)
    psi_qft = np.asarray(qft_circ(), dtype=np.complex128)
    fidelity = 1.0
    if include_inverse:
        psi_rt = np.asarray(roundtrip_circ(), dtype=np.complex128)
        fidelity = float(np.abs(np.vdot(psi_in, psi_rt)) ** 2)

    states = []
    for idx in range(dim):
        label = format(idx, f"0{n}b")
        amp_in = psi_in[idx]
        amp_out = psi_qft[idx]
        phase_pi = float(np.angle(amp_out) / math.pi) if abs(amp_out) > 1e-6 else 0.0
        states.append({
            "basis": f"|{label}⟩",
            "index": idx,
            "input_prob": round(float(abs(amp_in) ** 2), 4),
            "qft_prob": round(float(abs(amp_out) ** 2), 4),
            "qft_phase_pi": round(phase_pi, 3),
            "qft_real": round(float(amp_out.real), 4),
            "qft_imag": round(float(amp_out.imag), 4),
        })

    h_gates = n
    cp_gates = (n * (n - 1)) // 2
    swap_gates = n // 2

    return {
        "status": "success",
        "source": "backend_exact",
        "engine": "PennyLane pl.QFT (exact statevector)",
        "n_qubits": n,
        "input_state": input_state,
        "basis_index": k,
        "states": states,
        "roundtrip_fidelity": round(fidelity, 8),
        "gate_counts": {
            "hadamard": h_gates,
            "controlled_phase": cp_gates,
            "swap": swap_gates,
            "total_qft_gates": h_gates + cp_gates + swap_gates,
            "classical_fft_ops": int(n * dim),
        },
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# 3. Quantum Perceptron Lab — DBATU
# ---------------------------------------------------------------------------

def run_quantum_perceptron_lab(
    task: str = "xor",
    epochs: int = 40,
    lr: float = 0.2,
    seed: int = 42,
) -> Dict[str, Any]:
    """Train a real PennyLane Quantum Perceptron (with re-uploading for non-linearity) vs Classical Perceptron."""
    _require_pennylane()
    import pennylane as pl
    from pennylane import numpy as pnp
    from sklearn.linear_model import Perceptron

    t0 = time.perf_counter()
    rng = np.random.default_rng(seed)

    task_key = task.lower().strip()
    if task_key == "and":
        X = np.array([[0.0, 0.0], [0.0, 1.0], [1.0, 0.0], [1.0, 1.0]])
        y = np.array([0, 0, 0, 1])
    elif task_key == "or":
        X = np.array([[0.0, 0.0], [0.0, 1.0], [1.0, 0.0], [1.0, 1.0]])
        y = np.array([0, 1, 1, 1])
    elif task_key == "nand":
        X = np.array([[0.0, 0.0], [0.0, 1.0], [1.0, 0.0], [1.0, 1.0]])
        y = np.array([1, 1, 1, 0])
    elif task_key == "xor":
        X = np.array([[0.0, 0.0], [0.0, 1.0], [1.0, 0.0], [1.0, 1.0]])
        y = np.array([0, 1, 1, 0])
    else:
        raise ValueError("Choose task from: and, or, nand, xor.")

    # Classical single-layer Perceptron baseline (linear threshold unit)
    cls = Perceptron(max_iter=200, random_state=seed)
    cls.fit(X, y)
    cls_pred = cls.predict(X)
    cls_acc = float(np.mean(cls_pred == y))

    # Quantum Perceptron: 1-qubit data-reuploading perceptron (2 layers)
    # Linear gates (AND/OR/NAND) are separable with 1 layer; XOR needs entanglement or re-uploading!
    dev = pl.device("default.qubit", wires=2)
    y_pm = np.where(y == 1, 1.0, -1.0)  # {-1, +1} labels for <Z0>

    @pl.qnode(dev, interface="autograd")
    def q_perceptron(x, weights, bias):
        # Layer 1: encode inputs scaled by trainable weights
        pl.RY(weights[0] * x[0] * math.pi + weights[1] * math.pi, wires=0)
        pl.RY(weights[2] * x[1] * math.pi + weights[3] * math.pi, wires=1)
        pl.CNOT(wires=[0, 1])
        # Layer 2: re-upload weighted sum (gives genuine XOR non-linearity!)
        pl.RY(weights[4] * x[0] * math.pi + weights[5] * x[1] * math.pi + bias, wires=0)
        return pl.expval(pl.PauliZ(0))

    weights = pnp.array(rng.normal(0.0, 0.5, size=6), requires_grad=True)
    bias = pnp.array(0.1, requires_grad=True)
    opt = pl.AdamOptimizer(stepsize=float(lr))

    def cost_fn(w, b):
        preds = pnp.stack([q_perceptron(X[i], w, b) for i in range(len(X))])
        return pnp.mean((preds - y_pm) ** 2)

    loss_history = []
    acc_history = []
    n_ep = int(max(10, min(100, epochs)))
    for ep in range(n_ep):
        (weights, bias), loss_val = opt.step_and_cost(cost_fn, weights, bias)
        loss_f = float(loss_val)
        preds_now = [1 if float(q_perceptron(X[i], weights, bias)) >= 0.0 else 0 for i in range(len(X))]
        acc_now = float(np.mean(np.array(preds_now) == y))
        loss_history.append(round(loss_f, 5))
        acc_history.append(round(acc_now, 4))

    final_rows = []
    correct_q = 0
    for i in range(len(X)):
        raw_z = float(q_perceptron(X[i], weights, bias))
        q_pred = 1 if raw_z >= 0.0 else 0
        if q_pred == int(y[i]):
            correct_q += 1
        final_rows.append({
            "x0": int(X[i, 0]),
            "x1": int(X[i, 1]),
            "true_label": int(y[i]),
            "quantum_expectation_z": round(raw_z, 4),
            "quantum_pred": q_pred,
            "classical_pred": int(cls_pred[i]),
            "quantum_ok": bool(q_pred == int(y[i])),
            "classical_ok": bool(int(cls_pred[i]) == int(y[i])),
        })

    q_acc = correct_q / len(X)
    return {
        "status": "success",
        "source": "backend_exact",
        "engine": "PennyLane 2-Qubit Quantum Perceptron (Adam)",
        "task": task_key.upper(),
        "epochs": n_ep,
        "quantum_accuracy": round(q_acc, 4),
        "classical_accuracy": round(cls_acc, 4),
        "loss_history": loss_history,
        "accuracy_history": acc_history,
        "learned_weights": [round(float(v), 4) for v in np.asarray(weights)],
        "learned_bias": round(float(bias), 4),
        "truth_table": final_rows,
        "takeaway": (
            f"On {task_key.upper()}: Quantum Perceptron reached {q_acc*100:.0f}% vs Classical Single Perceptron {cls_acc*100:.0f}%. "
            + ("Entanglement + re-uploading solves non-linearly separable XOR where a single linear perceptron fails!" if task_key == "xor" and q_acc > cls_acc else "Both models learn linearly separable logic gates cleanly.")
        ),
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# 4. Healthcare QCNN (Real Breast Cancer Medical Data, zero leakage) — SRM
# ---------------------------------------------------------------------------

def run_healthcare_qcnn_lab(
    n_samples: int = 160,
    epochs: int = 25,
    lr: float = 0.12,
    seed: int = 42,
) -> Dict[str, Any]:
    """Train a real 4-qubit PennyLane QCNN on real Wisconsin Breast Cancer biopsies."""
    _require_pennylane()
    import pennylane as pl
    from pennylane import numpy as pnp
    from sklearn.datasets import load_breast_cancer
    from sklearn.decomposition import PCA
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, recall_score, roc_auc_score
    from sklearn.model_selection import train_test_split
    from sklearn.preprocessing import MinMaxScaler, StandardScaler

    t0 = time.perf_counter()
    raw = load_breast_cancer()
    X_all = np.asarray(raw.data, dtype=float)
    # In sklearn Breast Cancer: 0 = malignant, 1 = benign. Flip so positive class (1) = Malignant (medical screening convention!)
    y_all = (raw.target == 0).astype(int)

    n_take = int(max(60, min(len(X_all), n_samples)))
    if n_take < len(X_all):
        X_sub, _, y_sub, _ = train_test_split(
            X_all, y_all, train_size=n_take, stratify=y_all, random_state=seed
        )
    else:
        X_sub, y_sub = X_all, y_all

    X_tr_raw, X_te_raw, y_tr, y_te = train_test_split(
        X_sub, y_sub, test_size=0.25, stratify=y_sub, random_state=seed
    )

    # Strict train-only preprocessing (StandardScaler -> 4-component PCA -> bounded angle scaling)
    sc = StandardScaler()
    pca = PCA(n_components=4, random_state=seed)
    mm = MinMaxScaler(feature_range=(-1.0, 1.0))

    X_tr_p = pca.fit_transform(sc.fit_transform(X_tr_raw))
    X_te_p = pca.transform(sc.transform(X_te_raw))
    # Map PCs smoothly into [-pi/2, +pi/2] so RY(x) doesn't wrap past pi on benign/malignant extremes
    X_tr = mm.fit_transform(X_tr_p) * (math.pi / 2.0)
    X_te = np.clip(mm.transform(X_te_p), -1.2, 1.2) * (math.pi / 2.0)

    explained_var = float(np.sum(pca.explained_variance_ratio_))

    # Classical medical baseline on the exact same 4 PCA features
    t_cls = time.perf_counter()
    clf = LogisticRegression(max_iter=500, random_state=seed)
    clf.fit(X_tr, y_tr)
    cls_pred = clf.predict(X_te)
    cls_prob = clf.predict_proba(X_te)[:, 1]
    cls_ms = (time.perf_counter() - t_cls) * 1000.0

    # Real 4-Qubit PennyLane QCNN: Encode -> Conv(pairs 0-1, 2-3) -> Pool(0->1, 2->3) -> Conv(1-3) -> Readout <Z3>
    dev = pl.device("default.qubit", wires=4)
    y_tr_pm = np.where(y_tr == 1, 1.0, -1.0)

    def conv_block(p, w0, w1):
        pl.RY(p[0], wires=w0)
        pl.RY(p[1], wires=w1)
        pl.CNOT(wires=[w0, w1])
        pl.RZ(p[2], wires=w1)
        pl.CNOT(wires=[w1, w0])
        pl.RY(p[3], wires=w0)

    def pool_block(p, src, dst):
        pl.CRZ(p[0], wires=[src, dst])
        pl.PauliX(wires=src)
        pl.CRY(p[1], wires=[src, dst])
        pl.PauliX(wires=src)

    @pl.qnode(dev, interface="autograd")
    def qcnn_node(x, params):
        for q in range(4):
            pl.RY(x[q], wires=q)
        # Conv layer 1 (shared convolutional filter weights across pairs!)
        conv_block(params[0:4], 0, 1)
        conv_block(params[0:4], 2, 3)
        # Pooling layer 1 (4 -> 2 active qubits: 1 & 3)
        pool_block(params[4:6], 0, 1)
        pool_block(params[4:6], 2, 3)
        # Conv layer 2 (on pooled pair 1 & 3)
        conv_block(params[6:10], 1, 3)
        return pl.expval(pl.PauliZ(3))

    rng = np.random.default_rng(seed)
    params = pnp.array(rng.normal(0.0, 0.3, size=10), requires_grad=True)
    readout_scale = pnp.array(1.0, requires_grad=True)
    readout_bias = pnp.array(0.0, requires_grad=True)
    opt = pl.AdamOptimizer(stepsize=float(lr))

    # Mini-batch training for fast responsive server execution
    n_ep = int(max(8, min(50, epochs)))
    batch_size = min(32, len(X_tr))
    loss_history = []
    t_q = time.perf_counter()
    for ep in range(n_ep):
        idx = rng.choice(len(X_tr), size=batch_size, replace=False)

        def loss_fn(p, s, b):
            preds = pnp.stack([s * qcnn_node(X_tr[i], p) + b for i in idx])
            return pnp.mean((preds - y_tr_pm[idx]) ** 2)

        (params, readout_scale, readout_bias), lv = opt.step_and_cost(loss_fn, params, readout_scale, readout_bias)
        loss_history.append(round(float(lv), 5))

    q_scores = np.array(
        [float(readout_scale) * float(qcnn_node(X_te[i], params)) + float(readout_bias) for i in range(len(X_te))],
        dtype=float,
    )
    q_pred = (q_scores >= 0.0).astype(int)
    q_ms = (time.perf_counter() - t_q) * 1000.0

    cm = confusion_matrix(y_te, q_pred, labels=[0, 1])
    tn, fp, fn, tp = int(cm[0, 0]), int(cm[0, 1]), int(cm[1, 0]), int(cm[1, 1])
    spec = tn / max(1, tn + fp)
    sens = recall_score(y_te, q_pred, zero_division=0)

    return {
        "status": "success",
        "source": "backend_exact",
        "engine": "PennyLane 4-Qubit QCNN (Conv → Pool → Conv, shared filter weights)",
        "dataset": "Wisconsin Breast Cancer (real biopsies, positive class = Malignant)",
        "train_n": int(len(X_tr)),
        "test_n": int(len(X_te)),
        "pca_explained_variance": round(explained_var, 4),
        "epochs": n_ep,
        "loss_history": loss_history,
        "quantum": {
            "accuracy": round(float(accuracy_score(y_te, q_pred)), 4),
            "sensitivity_malignant": round(float(sens), 4),
            "specificity_benign": round(float(spec), 4),
            "f1": round(float(f1_score(y_te, q_pred, zero_division=0)), 4),
            "roc_auc": round(float(roc_auc_score(y_te, q_scores)), 4),
            "confusion_matrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp},
            "runtime_ms": round(q_ms, 2),
        },
        "classical": {
            "model": "Logistic Regression (same 4 PCs)",
            "accuracy": round(float(accuracy_score(y_te, cls_pred)), 4),
            "sensitivity_malignant": round(float(recall_score(y_te, cls_pred, zero_division=0)), 4),
            "f1": round(float(f1_score(y_te, cls_pred, zero_division=0)), 4),
            "roc_auc": round(float(roc_auc_score(y_te, cls_prob)), 4),
            "runtime_ms": round(cls_ms, 2),
        },
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# 5. Guided Qiskit Intro & Gates Lab — SRM
# ---------------------------------------------------------------------------

QISKIT_PRESETS = {
    "single_h": {
        "title": "Hadamard Superposition (1 Qubit)",
        "n_qubits": 1,
        "gates": [{"gate": "h", "targets": [0]}],
        "description": "Maps |0⟩ to |+⟩ = (|0⟩ + |1⟩)/√2 — 50/50 measurement probability.",
    },
    "pauli_x": {
        "title": "Pauli-X Bit Flip (1 Qubit)",
        "n_qubits": 1,
        "gates": [{"gate": "x", "targets": [0]}],
        "description": "Quantum NOT gate: flips |0⟩ to |1⟩.",
    },
    "phase_s": {
        "title": "Superposition + Phase S (1 Qubit)",
        "n_qubits": 1,
        "gates": [{"gate": "h", "targets": [0]}, {"gate": "s", "targets": [0]}],
        "description": "Creates |+i⟩ on the +Y equator of the Bloch sphere (phase π/2).",
    },
    "bell_phi_plus": {
        "title": "Bell State |Φ⁺⟩ (2 Qubits, Entangled)",
        "n_qubits": 2,
        "gates": [{"gate": "h", "targets": [0]}, {"gate": "cx", "targets": [0, 1]}],
        "description": "Creates maximally entangled (|00⟩ + |11⟩)/√2 — outcomes always match!",
    },
    "ghz_3": {
        "title": "GHZ State (3 Qubits, Entangled)",
        "n_qubits": 3,
        "gates": [
            {"gate": "h", "targets": [0]},
            {"gate": "cx", "targets": [0, 1]},
            {"gate": "cx", "targets": [1, 2]},
        ],
        "description": "Creates (|000⟩ + |111⟩)/√2 — 3-qubit global entanglement.",
    },
}


def _to_qiskit_code(n_qubits: int, gates: List[Dict[str, Any]]) -> str:
    lines = [
        "from qiskit import QuantumCircuit",
        "from qiskit.quantum_info import Statevector",
        "",
        f"qc = QuantumCircuit({n_qubits})",
    ]
    for g in gates:
        name = str(g["gate"]).lower()
        t = g["targets"]
        if name in ("h", "x", "y", "z", "s", "t"):
            lines.append(f"qc.{name}({t[0]})")
        elif name in ("rx", "ry", "rz"):
            ang = float(g.get("angle", math.pi / 2))
            lines.append(f"qc.{name}({ang:.4f}, {t[0]})")
        elif name == "cx":
            lines.append(f"qc.cx({t[0]}, {t[1]})")
        elif name == "cz":
            lines.append(f"qc.cz({t[0]}, {t[1]})")
    lines += [
        "",
        "state = Statevector.from_instruction(qc)",
        "print(state.probabilities_dict())",
    ]
    return "\n".join(lines)


def run_qiskit_intro_lab(preset: str = "bell_phi_plus") -> Dict[str, Any]:
    """Run a guided gate preset with exact statevector, Bloch vectors & runnable Qiskit code."""
    _require_pennylane()
    import pennylane as pl

    t0 = time.perf_counter()
    if preset not in QISKIT_PRESETS:
        raise ValueError(f"Unknown preset '{preset}'. Choose from: {', '.join(QISKIT_PRESETS.keys())}.")
    spec = QISKIT_PRESETS[preset]
    n = int(spec["n_qubits"])
    gates = spec["gates"]
    dev = pl.device("default.qubit", wires=n)

    def _apply():
        for g in gates:
            name = str(g["gate"]).lower()
            t = g["targets"]
            if name == "h":
                pl.Hadamard(wires=t[0])
            elif name == "x":
                pl.PauliX(wires=t[0])
            elif name == "y":
                pl.PauliY(wires=t[0])
            elif name == "z":
                pl.PauliZ(wires=t[0])
            elif name == "s":
                pl.S(wires=t[0])
            elif name == "t":
                pl.T(wires=t[0])
            elif name == "rx":
                pl.RX(float(g.get("angle", math.pi / 2)), wires=t[0])
            elif name == "ry":
                pl.RY(float(g.get("angle", math.pi / 2)), wires=t[0])
            elif name == "rz":
                pl.RZ(float(g.get("angle", math.pi / 2)), wires=t[0])
            elif name == "cx":
                pl.CNOT(wires=[t[0], t[1]])
            elif name == "cz":
                pl.CZ(wires=[t[0], t[1]])

    @pl.qnode(dev)
    def sv_circ():
        _apply()
        return pl.state()

    @pl.qnode(dev)
    def bloch_circ(q):
        _apply()
        return [pl.expval(pl.PauliX(q)), pl.expval(pl.PauliY(q)), pl.expval(pl.PauliZ(q))]

    psi = np.asarray(sv_circ(), dtype=np.complex128)
    basis_probs = [
        {
            "basis": f"|{format(i, f'0{n}b')}⟩",
            "probability": round(float(abs(psi[i]) ** 2), 4),
            "amplitude_real": round(float(psi[i].real), 4),
            "amplitude_imag": round(float(psi[i].imag), 4),
        }
        for i in range(1 << n)
    ]

    bloch_vectors = []
    for q in range(n):
        bx, by, bz = [float(v) for v in bloch_circ(q)]
        purity_r = math.sqrt(bx * bx + by * by + bz * bz)
        bloch_vectors.append({
            "qubit": q,
            "x": round(bx, 4),
            "y": round(by, 4),
            "z": round(bz, 4),
            "length": round(purity_r, 4),
            "is_entangled": bool(purity_r < 0.99),
        })

    return {
        "status": "success",
        "source": "backend_exact",
        "engine": "PennyLane exact statevector (paired with runnable Qiskit code)",
        "preset": preset,
        "title": spec["title"],
        "description": spec["description"],
        "n_qubits": n,
        "gates": gates,
        "probabilities": basis_probs,
        "bloch_vectors": bloch_vectors,
        "qiskit_code": _to_qiskit_code(n, gates),
        "presets_catalog": [
            {"id": k, "title": v["title"], "n_qubits": v["n_qubits"]} for k, v in QISKIT_PRESETS.items()
        ],
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
