"""Real PennyLane Projected Quantum Kernel (PQK) and Fidelity Quantum Kernel.

Implements:
- Projected Quantum Kernel (Huang et al., Nature Communications 2021):
  maps each sample x -> 1-qubit reduced Bloch vectors
  and evaluates K(x, x') = exp(-gamma * ||e(x) - e(x')||^2).
- Fidelity Quantum Kernel:
  evaluates K(x, x') = |<phi(x)|phi(x')>|^2 directly from PennyLane statevectors.
- Real SVC(kernel="precomputed") fitting, fold-pure StratifiedKFold CV,
  centered & uncentered kernel-target alignment (KTA), held-out alignment,
  classical-RBF similarity & prediction-agreement check, paired 95% t-CIs,
  and equal-budget CV-selected tuned comparison.
"""

from __future__ import annotations

import math
import time
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from .baselines import (
    compute_binary_or_multi_metrics,
    make_classification_dataset,
    run_classical_baselines,
)


def _require_deps():
    missing = []
    for mod_name in ("pennylane", "sklearn", "scipy"):
        try:
            __import__(mod_name)
        except ImportError:
            missing.append(mod_name)
    if missing:
        raise RuntimeError(
            f"Missing required package(s) for quantum kernels: {', '.join(missing)}. "
            "Install them with: pip install pennylane scikit-learn scipy"
        )


def _select_device(n_qubits: int, shots: Optional[int], seed: int):
    """Create a PennyLane device compatible with both legacy and newer shot APIs."""
    import pennylane as pl

    if shots is None:
        try:
            return pl.device("lightning.qubit", wires=n_qubits), "lightning.qubit", False
        except Exception:
            return pl.device("default.qubit", wires=n_qubits), "default.qubit", False

    # Prefer modern @pl.set_shots when available (avoids deprecated device(shots=...))
    if hasattr(pl, "set_shots"):
        try:
            return pl.device("default.qubit", wires=n_qubits, seed=seed), "default.qubit", True
        except TypeError:
            return pl.device("default.qubit", wires=n_qubits), "default.qubit", True

    try:
        return pl.device("default.qubit", wires=n_qubits, shots=int(shots), seed=seed), "default.qubit", False
    except TypeError:
        return pl.device("default.qubit", wires=n_qubits, shots=int(shots)), "default.qubit", False


def _apply_feature_map(
    x: np.ndarray,
    n_qubits: int,
    feature_map: str,
    layers: int,
    entanglement: str,
) -> None:
    import pennylane as pl

    fm = feature_map.lower().strip()
    ent = entanglement.lower().strip()

    def _entangle_pairs() -> List[Tuple[int, int]]:
        if n_qubits < 2:
            return []
        if ent == "full":
            return [(i, j) for i in range(n_qubits) for j in range(i + 1, n_qubits)]
        if ent == "ring" and n_qubits > 2:
            return [(i, (i + 1) % n_qubits) for i in range(n_qubits)]
        return [(i, i + 1) for i in range(n_qubits - 1)]

    pairs = _entangle_pairs()

    for _ in range(max(1, int(layers))):
        if fm == "zz":
            for i in range(n_qubits):
                pl.Hadamard(wires=i)
                pl.RZ(2.0 * x[i], wires=i)
            for i, j in pairs:
                angle = 2.0 * (np.pi - x[i]) * (np.pi - x[j])
                pl.CNOT(wires=[i, j])
                pl.RZ(angle, wires=j)
                pl.CNOT(wires=[i, j])
        elif fm == "angle_rx":
            for i in range(n_qubits):
                pl.RX(x[i], wires=i)
            for i, j in pairs:
                pl.CNOT(wires=[i, j])
        else:
            # angle_ry
            for i in range(n_qubits):
                pl.RY(x[i], wires=i)
            for i, j in pairs:
                pl.CNOT(wires=[i, j])


def _prepare_features(
    X_train: np.ndarray,
    X_eval_list: List[np.ndarray],
    n_qubits: int,
    scaler_type: str = "minmax_unit",
    input_scale: float = 0.5,
) -> Tuple[np.ndarray, List[np.ndarray], Dict[str, Any]]:
    """Scale features strictly from X_train, apply bandwidth input_scale, and map to qubits."""
    from sklearn.preprocessing import MinMaxScaler, StandardScaler

    if scaler_type == "standard":
        scaler = StandardScaler()
    elif scaler_type == "minmax_sym":
        scaler = MinMaxScaler(feature_range=(-1.0, 1.0))
    elif scaler_type == "angle":
        scaler = MinMaxScaler(feature_range=(0.0, np.pi))
    else:
        # Default bounded unit range [0, 1], multiplied by input_scale (default 0.5 -> [0, 0.5] rad)
        scaler = MinMaxScaler(feature_range=(0.0, 1.0))

    X_tr_s = scaler.fit_transform(X_train) * float(input_scale)
    eval_s = [
        scaler.transform(X_e) * float(input_scale) if len(X_e) > 0 else np.empty((0, X_train.shape[1]), dtype=float)
        for X_e in X_eval_list
    ]

    raw_features = int(X_train.shape[1])
    truncated = raw_features > n_qubits
    tiled = raw_features < n_qubits
    indices_used = [i % raw_features for i in range(n_qubits)]

    def _fit_qubits(arr: np.ndarray) -> np.ndarray:
        if len(arr) == 0:
            return np.empty((0, n_qubits), dtype=float)
        return arr[:, indices_used]

    meta = {
        "raw_features": raw_features,
        "n_qubits": int(n_qubits),
        "indices_used": indices_used,
        "truncated": truncated,
        "tiled": tiled,
    }
    return _fit_qubits(X_tr_s), [_fit_qubits(a) for a in eval_s], meta


def compute_pqk_embeddings(
    X: np.ndarray,
    n_qubits: int,
    feature_map: str = "zz",
    layers: int = 2,
    entanglement: str = "linear",
    shots: Optional[int] = None,
    seed: int = 42,
) -> Tuple[np.ndarray, str, List[str]]:
    """Compute 1-qubit reduced density matrix Bloch coordinates.

    For ``angle_ry`` (real-valued amplitudes only), PauliY has exact expectation 0;
    dropping Y avoids injecting pure sampling noise in shot-based mode.
    Uses PennyLane parameter broadcasting on exact ``default.qubit`` for fast
    exact evaluation (falling back to per-sample evaluation in shot mode).
    """
    import pennylane as pl

    fm = feature_map.lower().strip()
    measure_y = fm != "angle_ry"
    obs_names = ["X", "Y", "Z"] if measure_y else ["X", "Z"]
    emb_dim = n_qubits * len(obs_names)

    if len(X) == 0:
        return np.empty((0, emb_dim), dtype=float), "default.qubit", obs_names

    def _circuit(x):
        _apply_feature_map(x, n_qubits, fm, layers, entanglement)
        observables = []
        for i in range(n_qubits):
            observables.append(pl.expval(pl.PauliX(i)))
            if measure_y:
                observables.append(pl.expval(pl.PauliY(i)))
            observables.append(pl.expval(pl.PauliZ(i)))
        return observables

    # Fast exact vectorized path via PennyLane parameter broadcasting
    if shots is None and len(X) > 1:
        try:
            dev_b = pl.device("default.qubit", wires=n_qubits)
            qnode_b = pl.qnode(dev_b)(_circuit)
            res = np.asarray(qnode_b(X.T), dtype=float).T
            if res.shape == (len(X), emb_dim):
                return res, "default.qubit:broadcast", obs_names
        except Exception:
            pass

    dev, dev_name, use_set_shots = _select_device(n_qubits, shots, seed)
    qnode = pl.qnode(dev)(_circuit)
    if shots is not None and use_set_shots:
        qnode = pl.set_shots(qnode, shots=int(shots))

    embeddings = np.zeros((len(X), emb_dim), dtype=float)
    for idx, x in enumerate(X):
        embeddings[idx] = np.asarray(qnode(x), dtype=float)
    return embeddings, dev_name, obs_names


def _median_gamma(emb: np.ndarray) -> float:
    """Data-driven gamma heuristic (inverse median squared distance)."""
    if len(emb) < 2:
        return 1.0
    diffs = emb[:, None, :] - emb[None, :, :]
    sq_dists = np.sum(diffs * diffs, axis=-1)
    triu = sq_dists[np.triu_indices(len(emb), k=1)]
    med = float(np.median(triu))
    if med <= 1e-12:
        return 1.0
    return 1.0 / med


def _rbf_kernel(emb_a: np.ndarray, emb_b: np.ndarray, gamma: float) -> np.ndarray:
    diffs = emb_a[:, None, :] - emb_b[None, :, :]
    sq_dists = np.sum(diffs * diffs, axis=-1)
    return np.exp(-gamma * sq_dists)


def compute_fidelity_states(
    X: np.ndarray,
    n_qubits: int,
    feature_map: str = "zz",
    layers: int = 2,
    entanglement: str = "linear",
) -> Tuple[np.ndarray, str]:
    """Compute exact PennyLane statevectors |phi(x)> for fidelity kernel overlap."""
    import pennylane as pl

    if len(X) == 0:
        return np.empty((0, 2 ** n_qubits), dtype=np.complex128), "default.qubit"

    def _state_circuit(x):
        _apply_feature_map(x, n_qubits, feature_map, layers, entanglement)
        return pl.state()

    if len(X) > 1:
        try:
            dev_b = pl.device("default.qubit", wires=n_qubits)
            qnode_b = pl.qnode(dev_b)(_state_circuit)
            states = np.asarray(qnode_b(X.T), dtype=np.complex128)
            if states.shape == (len(X), 2 ** n_qubits):
                return states, "default.qubit:broadcast"
        except Exception:
            pass

    dev, dev_name, _ = _select_device(n_qubits, shots=None, seed=42)
    state_circuit = pl.qnode(dev)(_state_circuit)
    states = np.zeros((len(X), 2 ** n_qubits), dtype=np.complex128)
    for idx, x in enumerate(X):
        states[idx] = np.asarray(state_circuit(x), dtype=np.complex128)
    return states, dev_name


def _fidelity_gram(states_a: np.ndarray, states_b: np.ndarray) -> np.ndarray:
    overlaps = states_a @ np.conjugate(states_b).T
    return np.abs(overlaps) ** 2


def center_kernel_matrix(K: np.ndarray) -> np.ndarray:
    """Double-center a square kernel matrix: K_c = H K H (Cortes et al. 2012)."""
    K = np.asarray(K, dtype=float)
    row_mean = K.mean(axis=1, keepdims=True)
    col_mean = K.mean(axis=0, keepdims=True)
    total_mean = K.mean()
    return K - row_mean - col_mean + total_mean


def compute_kernel_alignment(K_a: np.ndarray, K_b: np.ndarray, centered: bool = True) -> float:
    """Compute Frobenius cosine alignment between two square kernel matrices."""
    A = center_kernel_matrix(K_a) if centered else np.asarray(K_a, dtype=float)
    B = center_kernel_matrix(K_b) if centered else np.asarray(K_b, dtype=float)
    denom = float(np.linalg.norm(A, "fro") * np.linalg.norm(B, "fro"))
    if denom <= 1e-12:
        return 0.0
    return round(float(np.sum(A * B) / denom), 4)


def compute_kernel_target_alignment(K: np.ndarray, y: np.ndarray, centered: bool = False) -> Optional[float]:
    """Compute Kernel-Target Alignment (KTA) for binary labels mapped to {-1, +1}."""
    y_arr = np.asarray(y)
    classes = np.unique(y_arr)
    if len(classes) != 2 or len(y_arr) < 2:
        return None
    y_signed = np.where(y_arr == classes[1], 1.0, -1.0)
    T = np.outer(y_signed, y_signed)
    return compute_kernel_alignment(K, T, centered=centered)


def compute_paired_stats(vals: List[float]) -> Dict[str, Any]:
    """Summary stats with exact two-sided 95% t-confidence interval (df = n - 1)."""
    from scipy import stats as sp_stats

    arr = np.asarray(vals, dtype=float)
    n = int(len(arr))
    if n == 0:
        return {"n": 0, "mean": 0.0, "std": 0.0, "std_sample": 0.0, "se": 0.0, "ci_95": [0.0, 0.0], "t_stat": 0.0, "p_value": 1.0, "min": 0.0, "max": 0.0}

    mean = float(np.mean(arr))
    std_pop = float(np.std(arr, ddof=0))
    std_sample = float(np.std(arr, ddof=1)) if n > 1 else 0.0
    se = std_sample / math.sqrt(n) if n > 1 else 0.0

    if n > 1 and std_sample > 0.0:
        t_crit = float(sp_stats.t.ppf(0.975, df=n - 1))
        t_stat, p_val = sp_stats.ttest_1samp(arr, 0.0)
        ci_low, ci_high = mean - t_crit * se, mean + t_crit * se
        t_stat_f, p_val_f = float(t_stat), float(p_val)
    else:
        ci_low, ci_high = mean, mean
        t_stat_f, p_val_f = 0.0, 1.0 if abs(mean) < 1e-12 else 0.0

    return {
        "n": n,
        "mean": round(mean, 4),
        "std": round(std_pop, 4),
        "std_sample": round(std_sample, 4),
        "se": round(se, 4),
        "ci_95": [round(ci_low, 4), round(ci_high, 4)],
        "t_stat": round(t_stat_f, 4),
        "p_value": round(p_val_f, 6),
        "min": round(float(np.min(arr)), 4),
        "max": round(float(np.max(arr)), 4),
    }


def compute_classical_rbf_similarity(
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_test: np.ndarray,
    K_q_train: np.ndarray,
    q_preds_test: np.ndarray,
    K_q_test_square: Optional[np.ndarray] = None,
    seed: int = 42,
) -> Dict[str, Any]:
    """Measure how closely a quantum kernel mimics a classical RBF-SVM.

    Returns centered kernel alignment between K_q and classical RBF Gram matrices
    (both median-gamma and sklearn 'scale' gamma) on the same split, plus the
    fraction of test points where predictions agree.
    """
    from sklearn.preprocessing import StandardScaler
    from sklearn.svm import SVC

    sc = StandardScaler()
    X_tr_s = sc.fit_transform(X_train)
    X_te_s = sc.transform(X_test)

    g_med = _median_gamma(X_tr_s)
    var_sum = float(X_tr_s.shape[1] * np.var(X_tr_s))
    g_scale = 1.0 / var_sum if var_sum > 1e-12 else 1.0

    K_rbf_med = _rbf_kernel(X_tr_s, X_tr_s, g_med)
    K_rbf_scale = _rbf_kernel(X_tr_s, X_tr_s, g_scale)

    rbf_clf = SVC(kernel="rbf", C=1.0, gamma="scale", random_state=seed).fit(X_tr_s, y_train)
    rbf_preds_te = rbf_clf.predict(X_te_s)
    agreement = float(np.mean(np.asarray(q_preds_test, dtype=int) == rbf_preds_te))

    result: Dict[str, Any] = {
        "train_centered_align_rbf_median": compute_kernel_alignment(K_q_train, K_rbf_med, centered=True),
        "train_centered_align_rbf_scale": compute_kernel_alignment(K_q_train, K_rbf_scale, centered=True),
        "test_prediction_agreement_with_rbf_svm": round(agreement, 4),
        "test_centered_align_rbf_scale": None,
    }

    if K_q_test_square is not None and len(X_te_s) >= 2:
        K_rbf_te_scale = _rbf_kernel(X_te_s, X_te_s, g_scale)
        result["test_centered_align_rbf_scale"] = compute_kernel_alignment(
            K_q_test_square, K_rbf_te_scale, centered=True
        )

    return result


def train_quantum_kernel_classifier(
    X_train: List[List[float]] | np.ndarray,
    y_train: List[int] | np.ndarray,
    X_test: List[List[float]] | np.ndarray,
    y_test: List[int] | np.ndarray,
    X_val: Optional[List[List[float]] | np.ndarray] = None,
    y_val: Optional[List[int] | np.ndarray] = None,
    kernel_type: str = "pqk",
    feature_map: str = "zz",
    n_qubits: int = 2,
    layers: int = 2,
    entanglement: str = "linear",
    scaler_type: str = "minmax_unit",
    input_scale: float = 0.5,
    gamma: Optional[float] = None,
    C: float = 1.0,
    shots: Optional[int] = None,
    cv_folds: int = 0,
    grid_resolution: int = 0,
    include_baselines: bool = True,
    seed: int = 42,
) -> Dict[str, Any]:
    """Train a real PQK or Fidelity Quantum Kernel SVM using PennyLane + scikit-learn."""
    _require_deps()
    from sklearn.model_selection import StratifiedKFold
    from sklearn.svm import SVC

    t0 = time.perf_counter()
    warnings: List[str] = []
    notes: List[str] = [
        "Default preset (zz, 2q, 2L, minmax_unit, input_scale=0.5) was chosen from our moons ablation; hyperparameters are fixed/heuristic per run.",
    ]

    X_tr_raw = np.asarray(X_train, dtype=float)
    y_tr = np.asarray(y_train, dtype=int)
    X_te_raw = np.asarray(X_test, dtype=float)
    y_te = np.asarray(y_test, dtype=int)

    has_val = X_val is not None and len(X_val) > 0 and y_val is not None and len(y_val) > 0
    X_va_raw = np.asarray(X_val, dtype=float) if has_val else np.empty((0, X_tr_raw.shape[1]), dtype=float)
    y_va = np.asarray(y_val, dtype=int) if has_val else np.empty((0,), dtype=int)

    if n_qubits < 1 or n_qubits > 10:
        raise ValueError("n_qubits must be between 1 and 10 for synchronous kernel evaluation.")

    k_type = kernel_type.lower().strip()
    if k_type not in ("pqk", "fidelity"):
        raise ValueError(f"Unsupported kernel_type '{kernel_type}'. Choose 'pqk' or 'fidelity'.")

    if input_scale <= 0.0:
        raise ValueError("input_scale must be > 0.")

    fm = feature_map.lower().strip()
    if fm == "angle_ry":
        warnings.append(
            "angle_ry with CNOT produces real-valued amplitudes (<Y> is identically 0); "
            "PauliY measurements are dropped automatically so shot noise cannot corrupt dead features."
        )

    if k_type == "fidelity" and shots is not None:
        raise ValueError(
            "Shot-based fidelity kernel is disabled (noisy overlaps can break PSD validity). "
            "Pass shots=None or use kernel_type='pqk'."
        )

    if k_type == "fidelity":
        notes.append(
            "Simulator evaluates N statevectors and overlaps classically; real hardware requires O(N^2) circuit pairs."
        )
    if scaler_type == "standard":
        warnings.append("StandardScaler produces unbounded values that wrap modulo 2*pi in rotation gates.")

    X_tr, (X_va, X_te), feature_mapping = _prepare_features(
        X_tr_raw, [X_va_raw, X_te_raw], n_qubits, scaler_type, input_scale=input_scale
    )

    if feature_mapping["truncated"]:
        warnings.append(
            f"Input has {feature_mapping['raw_features']} features but only {n_qubits} qubits; "
            f"columns past index {n_qubits - 1} were dropped."
        )
    elif feature_mapping["tiled"]:
        warnings.append(
            f"Input has {feature_mapping['raw_features']} features mapped onto {n_qubits} qubits "
            f"by cyclic tiling: {feature_mapping['indices_used']}."
        )

    observables_measured: Optional[List[str]] = None
    if k_type == "pqk":
        emb_tr, dev_name, observables_measured = compute_pqk_embeddings(
            X_tr, n_qubits, fm, layers, entanglement, shots, seed
        )
        emb_te, _, _ = compute_pqk_embeddings(X_te, n_qubits, fm, layers, entanglement, shots, seed + 1)
        emb_va = (
            compute_pqk_embeddings(X_va, n_qubits, fm, layers, entanglement, shots, seed + 2)[0]
            if len(X_va) > 0
            else np.empty((0, emb_tr.shape[1]), dtype=float)
        )
        gamma_used = float(gamma) if gamma is not None else _median_gamma(emb_tr)
        K_train = _rbf_kernel(emb_tr, emb_tr, gamma_used)
        K_test = _rbf_kernel(emb_te, emb_tr, gamma_used)
        K_test_sq = _rbf_kernel(emb_te, emb_te, gamma_used)
        K_val = _rbf_kernel(emb_va, emb_tr, gamma_used) if len(emb_va) > 0 else None
    else:
        st_tr, dev_name = compute_fidelity_states(X_tr, n_qubits, fm, layers, entanglement)
        st_te, _ = compute_fidelity_states(X_te, n_qubits, fm, layers, entanglement)
        st_va = (
            compute_fidelity_states(X_va, n_qubits, fm, layers, entanglement)[0]
            if len(X_va) > 0
            else np.empty((0, 2 ** n_qubits), dtype=np.complex128)
        )
        gamma_used = None
        K_train = _fidelity_gram(st_tr, st_tr)
        K_test = _fidelity_gram(st_te, st_tr)
        K_test_sq = _fidelity_gram(st_te, st_te)
        K_val = _fidelity_gram(st_va, st_tr) if len(st_va) > 0 else None

    # Fit real precomputed-kernel SVM without internal Platt-scaling mismatch
    clf = SVC(kernel="precomputed", C=C, random_state=seed)
    clf.fit(K_train, y_tr)

    y_pred_tr = clf.predict(K_train)
    y_pred_te = clf.predict(K_test)
    y_scores_te = clf.decision_function(K_test)

    train_metrics = compute_binary_or_multi_metrics(y_tr, y_pred_tr)
    test_metrics = compute_binary_or_multi_metrics(y_te, y_pred_te, y_scores=y_scores_te)
    val_metrics = None
    if K_val is not None and len(y_va) > 0:
        val_metrics = compute_binary_or_multi_metrics(
            y_va, clf.predict(K_val), y_scores=clf.decision_function(K_val)
        )

    # Real kernel concentration & centered/uncentered KTA diagnostics
    triu_idx = np.triu_indices(len(K_train), k=1)
    off_diag = K_train[triu_idx] if len(K_train) > 1 else np.array([0.0])
    kernel_stats = {
        "off_diagonal_mean": round(float(np.mean(off_diag)), 5),
        "off_diagonal_var": round(float(np.var(off_diag)), 6),
        "off_diagonal_min": round(float(np.min(off_diag)), 5),
        "off_diagonal_max": round(float(np.max(off_diag)), 5),
        "centered_kta": compute_kernel_target_alignment(K_train, y_tr, centered=True),
        "heldout_centered_kta": compute_kernel_target_alignment(K_test_sq, y_te, centered=True),
        "kernel_target_alignment": compute_kernel_target_alignment(K_train, y_tr, centered=False),
    }

    # Direct test for "classical RBF in disguise"
    classical_similarity = compute_classical_rbf_similarity(
        X_train=X_tr_raw,
        y_train=y_tr,
        X_test=X_te_raw,
        K_q_train=K_train,
        q_preds_test=y_pred_te,
        K_q_test_square=K_test_sq,
        seed=seed,
    )

    # Fold-pure Stratified K-Fold CV (recomputes PQK median gamma per fold)
    cv_summary = None
    if cv_folds and cv_folds >= 2 and len(y_tr) >= cv_folds:
        min_class_count = int(np.min(np.bincount(y_tr)))
        effective_folds = min(cv_folds, min_class_count)
        if effective_folds >= 2:
            skf = StratifiedKFold(n_splits=effective_folds, shuffle=True, random_state=seed)
            fold_scores = []
            for fold_idx, (tr_i, va_i) in enumerate(skf.split(X_tr_raw, y_tr), start=1):
                if k_type == "pqk":
                    g_fold = float(gamma) if gamma is not None else _median_gamma(emb_tr[tr_i])
                    K_tr_f = _rbf_kernel(emb_tr[tr_i], emb_tr[tr_i], g_fold)
                    K_va_f = _rbf_kernel(emb_tr[va_i], emb_tr[tr_i], g_fold)
                else:
                    K_tr_f = K_train[np.ix_(tr_i, tr_i)]
                    K_va_f = K_train[np.ix_(va_i, tr_i)]
                sub_clf = SVC(kernel="precomputed", C=C, random_state=seed)
                sub_clf.fit(K_tr_f, y_tr[tr_i])
                acc = float(sub_clf.score(K_va_f, y_tr[va_i]))
                fold_scores.append({"fold": fold_idx, "accuracy": round(acc, 4)})
            scores_arr = np.array([f["accuracy"] for f in fold_scores])
            cv_summary = {
                "folds": effective_folds,
                "fold_scores": fold_scores,
                "mean_accuracy": round(float(np.mean(scores_arr)), 4),
                "std_accuracy": round(float(np.std(scores_arr)), 4),
                "note": "PQK median-gamma is recomputed per fold; initial feature scaler was fit on full train split.",
            }

    # Optional 2D decision boundary grid using exact SVM decision_function
    boundary = None
    if grid_resolution and grid_resolution >= 5 and X_tr_raw.shape[1] == 2:
        res = min(int(grid_resolution), 30)
        pad = 0.35
        x0_min, x0_max = float(X_tr_raw[:, 0].min()) - pad, float(X_tr_raw[:, 0].max()) + pad
        x1_min, x1_max = float(X_tr_raw[:, 1].min()) - pad, float(X_tr_raw[:, 1].max()) + pad
        xx, yy = np.meshgrid(np.linspace(x0_min, x0_max, res), np.linspace(x1_min, x1_max, res))
        grid_raw = np.c_[xx.ravel(), yy.ravel()]
        _, (grid_q,), _ = _prepare_features(X_tr_raw, [grid_raw], n_qubits, scaler_type, input_scale=input_scale)

        if k_type == "pqk":
            emb_g, _, _ = compute_pqk_embeddings(grid_q, n_qubits, fm, layers, entanglement, shots, seed + 3)
            K_g = _rbf_kernel(emb_g, emb_tr, gamma_used)
        else:
            st_g, _ = compute_fidelity_states(grid_q, n_qubits, fm, layers, entanglement)
            K_g = _fidelity_gram(st_g, st_tr)

        raw_scores = clf.decision_function(K_g)
        if raw_scores.ndim == 1:
            decision_grid = raw_scores.reshape(res, res)
        else:
            decision_grid = np.argmax(raw_scores, axis=1).reshape(res, res)
        boundary = {
            "kind": "decision_function" if raw_scores.ndim == 1 else "predicted_class",
            "x0": np.round(np.linspace(x0_min, x0_max, res), 4).tolist(),
            "x1": np.round(np.linspace(x1_min, x1_max, res), 4).tolist(),
            "values": np.round(decision_grid, 4).tolist(),
        }

    total_ms = (time.perf_counter() - t0) * 1000.0

    baselines = None
    if include_baselines:
        baselines = run_classical_baselines(X_tr_raw, y_tr, X_te_raw, y_te, seed=seed)["models"]

    return {
        "engine": f"pennylane:{dev_name}",
        "source": "pennylane_shot_noise" if shots is not None else "pennylane_exact",
        "metric_scale": "0-1",
        "kernel_type": k_type,
        "feature_map": fm,
        "n_qubits": int(n_qubits),
        "layers": int(layers),
        "entanglement": entanglement,
        "scaler": scaler_type,
        "input_scale": round(float(input_scale), 6),
        "observables_measured": observables_measured,
        "feature_mapping": feature_mapping,
        "shots": shots,
        "gamma": round(gamma_used, 6) if gamma_used is not None else None,
        "C": float(C),
        "train_n": int(len(X_tr_raw)),
        "val_n": int(len(X_va_raw)),
        "test_n": int(len(X_te_raw)),
        "seed": int(seed),
        "train_metrics": train_metrics,
        "val_metrics": val_metrics,
        "test_metrics": test_metrics,
        "kernel_stats": kernel_stats,
        "classical_similarity": classical_similarity,
        "gram_matrix_train": np.round(K_train, 5).tolist(),
        "cv": cv_summary,
        "decision_boundary": boundary,
        "baselines": baselines,
        "warnings": warnings,
        "methodology_notes": notes,
        "runtime_ms": round(total_ms, 2),
    }


def benchmark_quantum_kernel_multiseed(
    dataset: str = "moons",
    n_samples: int = 200,
    noise: float = 0.15,
    seeds: Optional[List[int]] = None,
    kernel_type: str = "pqk",
    feature_map: str = "zz",
    n_qubits: int = 2,
    layers: int = 2,
    entanglement: str = "linear",
    scaler_type: str = "minmax_unit",
    input_scale: float = 0.5,
    gamma: Optional[float] = None,
    C: float = 1.0,
    shots: Optional[int] = None,
) -> Dict[str, Any]:
    """Run honest mean ± std, exact 95% paired t-CI, and similarity check across splits."""
    _require_deps()
    seed_list = list(seeds) if seeds else list(range(10))
    if len(seed_list) > 25:
        raise ValueError("Limit multi-seed benchmarks to at most 25 seeds per request.")

    q_accs: List[float] = []
    q_f1s: List[float] = []
    q_cktas: List[float] = []
    q_hcktas: List[float] = []
    q_ktas: List[float] = []
    rbf_aligns: List[float] = []
    rbf_agrees: List[float] = []
    paired_vs_rbf: List[float] = []
    baseline_accs: Dict[str, List[float]] = {}
    per_seed: List[Dict[str, Any]] = []
    last_warnings: List[str] = []
    test_n_last = 0

    for s in seed_list:
        ds = make_classification_dataset(dataset=dataset, n_samples=n_samples, noise=noise, seed=s)
        test_n_last = len(ds["X_test"])
        res = train_quantum_kernel_classifier(
            X_train=ds["X_train"],
            y_train=ds["y_train"],
            X_val=ds["X_val"],
            y_val=ds["y_val"],
            X_test=ds["X_test"],
            y_test=ds["y_test"],
            kernel_type=kernel_type,
            feature_map=feature_map,
            n_qubits=n_qubits,
            layers=layers,
            entanglement=entanglement,
            scaler_type=scaler_type,
            input_scale=input_scale,
            gamma=gamma,
            C=C,
            shots=shots,
            include_baselines=True,
            seed=s,
        )
        q_acc = res["test_metrics"]["accuracy"]
        q_f1 = res["test_metrics"]["f1"]
        q_ckta = res["kernel_stats"]["centered_kta"]
        q_hckta = res["kernel_stats"]["heldout_centered_kta"]
        q_kta = res["kernel_stats"]["kernel_target_alignment"]
        sim = res["classical_similarity"]

        q_accs.append(q_acc)
        q_f1s.append(q_f1)
        if q_ckta is not None:
            q_cktas.append(q_ckta)
        if q_hckta is not None:
            q_hcktas.append(q_hckta)
        if q_kta is not None:
            q_ktas.append(q_kta)
        rbf_aligns.append(sim["train_centered_align_rbf_scale"])
        rbf_agrees.append(sim["test_prediction_agreement_with_rbf_svm"])
        last_warnings = res["warnings"]

        b_entry: Dict[str, float] = {}
        for b_key, b_val in (res["baselines"] or {}).items():
            baseline_accs.setdefault(b_key, []).append(b_val["test_accuracy"])
            b_entry[b_key] = b_val["test_accuracy"]

        rbf_acc = b_entry.get("rbf_svm")
        diff_rbf = round(q_acc - rbf_acc, 4) if rbf_acc is not None else None
        if diff_rbf is not None:
            paired_vs_rbf.append(diff_rbf)

        per_seed.append({
            "seed": s,
            "split_sizes": {
                "train": len(ds["X_train"]),
                "val": len(ds["X_val"]),
                "test": len(ds["X_test"]),
            },
            "test_sample_0": ds["X_test"][0],
            "quantum_test_accuracy": q_acc,
            "quantum_test_f1": q_f1,
            "centered_kta": q_ckta,
            "heldout_centered_kta": q_hckta,
            "kta": q_kta,
            "classical_similarity": sim,
            "baselines_test_accuracy": b_entry,
            "paired_diff_q_minus_rbf": diff_rbf,
        })

    return {
        "metric_scale": "0-1",
        "dataset": dataset,
        "n_samples": int(n_samples),
        "n_seeds": len(seed_list),
        "test_n": int(test_n_last),
        "noise": float(noise),
        "seeds": seed_list,
        "kernel_type": kernel_type,
        "feature_map": feature_map,
        "n_qubits": int(n_qubits),
        "layers": int(layers),
        "scaler": scaler_type,
        "input_scale": round(float(input_scale), 6),
        "quantum_summary": {
            "test_accuracy": compute_paired_stats(q_accs),
            "test_f1": compute_paired_stats(q_f1s),
            "centered_kta": compute_paired_stats(q_cktas) if q_cktas else None,
            "heldout_centered_kta": compute_paired_stats(q_hcktas) if q_hcktas else None,
            "kernel_target_alignment": compute_paired_stats(q_ktas) if q_ktas else None,
        },
        "classical_similarity_summary": {
            "train_centered_align_rbf_scale": compute_paired_stats(rbf_aligns),
            "test_prediction_agreement_with_rbf_svm": compute_paired_stats(rbf_agrees),
        },
        "paired_diff_q_minus_rbf": compute_paired_stats(paired_vs_rbf) if paired_vs_rbf else None,
        "baselines_summary": {
            key: {"test_accuracy": compute_paired_stats(vals)} for key, vals in baseline_accs.items()
        },
        "per_seed": per_seed,
        "warnings": last_warnings,
    }


def run_cv_tuned_comparison(
    dataset: str = "moons",
    n_samples: int = 200,
    noise: float = 0.15,
    seeds: Optional[List[int]] = None,
    cv_folds: int = 5,
) -> Dict[str, Any]:
    """Equal-budget (12 candidates each) CV-selected comparison across 10 seeds.

    Selects hyperparameters strictly via StratifiedKFold on X_train (no X_val
    small-sample noise, no peeking at X_test). Includes the strongest quantum
    candidates from the ablation: Fidelity zz (4q, 1L) and PQK angle_rx (4q, 2L).
    """
    _require_deps()
    from sklearn.model_selection import StratifiedKFold
    from sklearn.preprocessing import StandardScaler
    from sklearn.svm import SVC

    t0 = time.perf_counter()
    seed_list = list(seeds) if seeds else list(range(10))

    rbf_grid = [(C, g) for C in [0.5, 1.0, 5.0, 10.0] for g in [0.2, 1.0, 3.0]]  # 12
    q_specs = [
        ("pqk_zz_2q_2L", "pqk", "zz", 2, 2, [0.25, 0.5, 1.0, 1.5]),
        ("pqk_angle_rx_2q_1L", "pqk", "angle_rx", 2, 1, [0.5, 1.0, 2.0, math.pi]),
        ("pqk_angle_rx_4q_2L", "pqk", "angle_rx", 4, 2, [0.5, 1.0, 2.0, math.pi]),
        ("fidelity_zz_4q_1L", "fidelity", "zz", 4, 1, [0.25, 0.5, 1.0, 1.5]),
    ]
    c_vals = [0.5, 2.0, 10.0]  # 4 scales × 3 C = 12 candidates each

    scores: Dict[str, List[float]] = {"rbf_svm": []}
    diffs: Dict[str, List[float]] = {}
    agreements: Dict[str, List[float]] = {}
    aligns: Dict[str, List[float]] = {}
    for name, *_ in q_specs:
        scores[name] = []
        diffs[name] = []
        agreements[name] = []
        aligns[name] = []

    per_seed: List[Dict[str, Any]] = []
    test_n_last = 0

    for s in seed_list:
        ds = make_classification_dataset(dataset=dataset, n_samples=n_samples, noise=noise, val_size=0.0, seed=s)
        Xtr = np.asarray(ds["X_train"], float)
        ytr = np.asarray(ds["y_train"], int)
        Xte = np.asarray(ds["X_test"], float)
        yte = np.asarray(ds["y_test"], int)
        test_n_last = len(Xte)
        skf = StratifiedKFold(n_splits=cv_folds, shuffle=True, random_state=s)
        splits = list(skf.split(Xtr, ytr))

        # 1. Tune RBF-SVM (12 candidates, scaler fit per fold)
        best_rbf = (-1.0, None)
        for C, g in rbf_grid:
            fold_accs = []
            for tr_i, va_i in splits:
                sc_f = StandardScaler()
                X_f_tr = sc_f.fit_transform(Xtr[tr_i])
                X_f_va = sc_f.transform(Xtr[va_i])
                clf_f = SVC(kernel="rbf", C=C, gamma=g, random_state=s).fit(X_f_tr, ytr[tr_i])
                fold_accs.append(float(clf_f.score(X_f_va, ytr[va_i])))
            mean_cv = float(np.mean(fold_accs))
            if mean_cv > best_rbf[0]:
                best_rbf = (mean_cv, (C, g))

        sc_full = StandardScaler()
        Xtr_s = sc_full.fit_transform(Xtr)
        Xte_s = sc_full.transform(Xte)
        rbf_C, rbf_g = best_rbf[1]
        rbf_clf = SVC(kernel="rbf", C=rbf_C, gamma=rbf_g, random_state=s).fit(Xtr_s, ytr)
        rbf_preds = rbf_clf.predict(Xte_s)
        rbf_acc = float(np.mean(rbf_preds == yte))
        K_rbf_tr = _rbf_kernel(Xtr_s, Xtr_s, rbf_g)
        scores["rbf_svm"].append(rbf_acc)

        seed_row: Dict[str, Any] = {
            "seed": s,
            "rbf_svm": {"cv": round(best_rbf[0], 4), "cfg": {"C": rbf_C, "gamma": rbf_g}, "test": round(rbf_acc, 4)},
        }

        # 2. Tune each quantum kernel (12 candidates each, pure fold gamma for PQK)
        for name, ktype, fm, nq, lyr, scales in q_specs:
            best_q = (-1.0, None)
            cache: Dict[float, Tuple[Any, Any]] = {}
            for sc_val in scales:
                if sc_val not in cache:
                    Xtr_q, (Xte_q,), _ = _prepare_features(Xtr, [Xte], nq, "minmax_unit", input_scale=sc_val)
                    if ktype == "pqk":
                        etr, _, _ = compute_pqk_embeddings(Xtr_q, nq, fm, lyr, "linear", None, s)
                        ete, _, _ = compute_pqk_embeddings(Xte_q, nq, fm, lyr, "linear", None, s)
                        cache[sc_val] = (etr, ete)
                    else:
                        str_, _ = compute_fidelity_states(Xtr_q, nq, fm, lyr, "linear")
                        ste_, _ = compute_fidelity_states(Xte_q, nq, fm, lyr, "linear")
                        cache[sc_val] = (str_, ste_)
                rep_tr, rep_te = cache[sc_val]
                for C in c_vals:
                    fold_accs = []
                    for tr_i, va_i in splits:
                        if ktype == "pqk":
                            g_f = _median_gamma(rep_tr[tr_i])
                            K_f_tr = _rbf_kernel(rep_tr[tr_i], rep_tr[tr_i], g_f)
                            K_f_va = _rbf_kernel(rep_tr[va_i], rep_tr[tr_i], g_f)
                        else:
                            K_f_tr = _fidelity_gram(rep_tr[tr_i], rep_tr[tr_i])
                            K_f_va = _fidelity_gram(rep_tr[va_i], rep_tr[tr_i])
                        clf_f = SVC(kernel="precomputed", C=C, random_state=s).fit(K_f_tr, ytr[tr_i])
                        fold_accs.append(float(clf_f.score(K_f_va, ytr[va_i])))
                    mean_cv = float(np.mean(fold_accs))
                    if mean_cv > best_q[0]:
                        best_q = (mean_cv, (sc_val, C, rep_tr, rep_te))

            sc_best, C_best, rep_tr, rep_te = best_q[1]
            if ktype == "pqk":
                g_full = _median_gamma(rep_tr)
                K_q_tr = _rbf_kernel(rep_tr, rep_tr, g_full)
                K_q_te = _rbf_kernel(rep_te, rep_tr, g_full)
            else:
                K_q_tr = _fidelity_gram(rep_tr, rep_tr)
                K_q_te = _fidelity_gram(rep_te, rep_tr)

            q_clf = SVC(kernel="precomputed", C=C_best, random_state=s).fit(K_q_tr, ytr)
            q_preds = q_clf.predict(K_q_te)
            q_acc = float(np.mean(q_preds == yte))
            diff = q_acc - rbf_acc
            agree = float(np.mean(q_preds == rbf_preds))
            align = compute_kernel_alignment(K_q_tr, K_rbf_tr, centered=True)

            scores[name].append(q_acc)
            diffs[name].append(diff)
            agreements[name].append(agree)
            aligns[name].append(align)
            seed_row[name] = {
                "cv": round(best_q[0], 4),
                "cfg": {"input_scale": round(sc_best, 4), "C": C_best},
                "test": round(q_acc, 4),
                "q_minus_rbf": round(diff, 4),
                "rbf_agreement": round(agree, 4),
                "centered_align_with_rbf": align,
            }

        per_seed.append(seed_row)

    summary = {
        "rbf_svm": {
            "test_accuracy": compute_paired_stats(scores["rbf_svm"]),
        }
    }
    for name, *_ in q_specs:
        summary[name] = {
            "test_accuracy": compute_paired_stats(scores[name]),
            "paired_diff_q_minus_rbf": compute_paired_stats(diffs[name]),
            "test_prediction_agreement_with_rbf": compute_paired_stats(agreements[name]),
            "train_centered_align_with_rbf": compute_paired_stats(aligns[name]),
        }

    return {
        "metric_scale": "0-1",
        "selection_protocol": f"{cv_folds}-fold StratifiedKFold on train split (12 candidates per model, test touched once)",
        "dataset": dataset,
        "n_samples": int(n_samples),
        "noise": float(noise),
        "n_seeds": len(seed_list),
        "test_n": int(test_n_last),
        "seeds": seed_list,
        "summary": summary,
        "per_seed": per_seed,
        "runtime_s": round(time.perf_counter() - t0, 2),
    }
