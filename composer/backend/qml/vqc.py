"""Real PennyLane Variational Quantum Classifier (VQC) using native Adam/GD optimizers.

Zero PyTorch required — uses PennyLane + autograd (pennylane.numpy).
Produces real epoch-by-epoch loss/accuracy histories, classical baselines on the
exact same split, and a real 2D decision-boundary grid.
"""

from __future__ import annotations

import math
import time
from typing import Any, Dict, List, Optional

import numpy as np

from .baselines import compute_binary_or_multi_metrics, run_classical_baselines
from .kernels import _apply_feature_map, _prepare_features


def _require_pennylane():
    try:
        import pennylane  # noqa: F401
        import sklearn  # noqa: F401
    except ImportError as exc:
        raise RuntimeError(
            "PennyLane and scikit-learn are required for VQC training. "
            "Install them with: pip install pennylane scikit-learn"
        ) from exc


def train_vqc_classifier(
    X_train: List[List[float]] | np.ndarray,
    y_train: List[int] | np.ndarray,
    X_test: List[List[float]] | np.ndarray,
    y_test: List[int] | np.ndarray,
    feature_map: str = "zz",
    n_qubits: int = 2,
    layers: int = 2,
    entanglement: str = "linear",
    scaler_type: str = "minmax_unit",
    input_scale: float = 0.5,
    epochs: int = 25,
    lr: float = 0.12,
    optimizer: str = "adam",
    shots: Optional[int] = None,
    grid_resolution: int = 16,
    include_baselines: bool = True,
    seed: int = 42,
) -> Dict[str, Any]:
    """Train a binary VQC classifier with real PennyLane optimization."""
    _require_pennylane()
    import pennylane as pl
    from pennylane import numpy as pnp

    if n_qubits < 1 or n_qubits > 6:
        raise ValueError("n_qubits must be between 1 and 6 for synchronous VQC training.")
    if layers < 1 or layers > 5:
        raise ValueError("layers must be between 1 and 5.")
    if epochs < 2 or epochs > 80:
        raise ValueError("epochs must be between 2 and 80.")
    if lr <= 0.0:
        raise ValueError("lr must be > 0.")

    t0 = time.perf_counter()
    warnings: List[str] = []

    X_tr_raw = np.asarray(X_train, dtype=float)
    y_tr = np.asarray(y_train, dtype=int)
    X_te_raw = np.asarray(X_test, dtype=float)
    y_te = np.asarray(y_test, dtype=int)

    classes = np.unique(y_tr)
    if len(classes) != 2:
        raise ValueError("VQC currently supports binary classification (2 classes).")
    y_tr_pm = np.where(y_tr == classes[1], 1.0, -1.0)
    y_te_pm = np.where(y_te == classes[1], 1.0, -1.0)

    X_tr, (X_te,), feature_mapping = _prepare_features(
        X_tr_raw, [X_te_raw], n_qubits, scaler_type, input_scale=input_scale
    )
    if feature_mapping["tiled"]:
        warnings.append(
            f"Input has {feature_mapping['raw_features']} features tiled onto {n_qubits} qubits: {feature_mapping['indices_used']}."
        )
    elif feature_mapping["truncated"]:
        warnings.append(
            f"Input has {feature_mapping['raw_features']} features; columns past index {n_qubits - 1} were dropped."
        )

    fm = feature_map.lower().strip()
    ent = entanglement.lower().strip()
    pairs = (
        [(i, j) for i in range(n_qubits) for j in range(i + 1, n_qubits)]
        if ent == "full" and n_qubits > 1
        else [(i, (i + 1) % n_qubits) for i in range(n_qubits)]
        if ent == "ring" and n_qubits > 2
        else [(i, i + 1) for i in range(n_qubits - 1)]
    )

    # Use fast exact broadcast backprop for analytic VQC training; shot mode uses explicit param-shift
    dev = pl.device("default.qubit", wires=n_qubits)

    @pl.qnode(dev, diff_method="backprop")
    def batch_circuit(weights, bias, X_batch):
        # X_batch shape: (n_qubits, batch_size) via broadcasting
        _apply_feature_map(X_batch, n_qubits, fm, 1, ent)
        for lyr in range(layers):
            for q in range(n_qubits):
                pl.RY(weights[lyr, q, 0], wires=q)
                pl.RZ(weights[lyr, q, 1], wires=q)
            for i, j in pairs:
                pl.CNOT(wires=[i, j])
        return pl.expval(pl.PauliZ(0))

    def predict_raw(weights, bias, X_mat):
        return batch_circuit(weights, bias, pnp.array(X_mat.T, requires_grad=False)) + bias

    def mse_loss(weights, bias, X_mat, y_pm):
        preds = predict_raw(weights, bias, X_mat)
        return pnp.mean((preds - pnp.array(y_pm, requires_grad=False)) ** 2)

    rng = np.random.default_rng(seed)
    weights = pnp.array(rng.uniform(-0.5, 0.5, size=(layers, n_qubits, 2)), requires_grad=True)
    bias = pnp.array(0.0, requires_grad=True)

    opt_name = optimizer.lower().strip()
    if opt_name == "gd" or opt_name == "sgd":
        opt = pl.GradientDescentOptimizer(stepsize=lr)
        opt_label = "GradientDescent"
    else:
        opt = pl.AdamOptimizer(stepsize=lr)
        opt_label = "Adam"

    loss_history: List[float] = []
    train_acc_history: List[float] = []
    test_acc_history: List[float] = []

    X_tr_pnp = pnp.array(X_tr, requires_grad=False)
    X_te_pnp = pnp.array(X_te, requires_grad=False)

    for ep in range(epochs):
        tr_preds = np.asarray(predict_raw(weights, bias, X_tr_pnp), dtype=float)
        te_preds = np.asarray(predict_raw(weights, bias, X_te_pnp), dtype=float)
        loss_val = float(np.mean((tr_preds - y_tr_pm) ** 2))
        tr_acc = float(np.mean((tr_preds >= 0.0) == (y_tr_pm >= 0.0)))
        te_acc = float(np.mean((te_preds >= 0.0) == (y_te_pm >= 0.0)))
        loss_history.append(round(loss_val, 5))
        train_acc_history.append(round(tr_acc, 4))
        test_acc_history.append(round(te_acc, 4))

        weights, bias = opt.step(lambda w, b: mse_loss(w, b, X_tr, y_tr_pm), weights, bias)

    # Final evaluation (optionally evaluated with finite-shot measurement noise)
    if shots is not None:
        dev_sh = pl.device("default.qubit", wires=n_qubits, seed=seed) if hasattr(pl, "set_shots") else pl.device("default.qubit", wires=n_qubits, shots=int(shots), seed=seed)

        def sh_circ(weights_in, x_in):
            _apply_feature_map(x_in, n_qubits, fm, 1, ent)
            for lyr in range(layers):
                for q in range(n_qubits):
                    pl.RY(weights_in[lyr, q, 0], wires=q)
                    pl.RZ(weights_in[lyr, q, 1], wires=q)
                for i, j in pairs:
                    pl.CNOT(wires=[i, j])
            return pl.expval(pl.PauliZ(0))

        sh_qnode = pl.qnode(dev_sh)(sh_circ)
        if hasattr(pl, "set_shots"):
            sh_qnode = pl.set_shots(sh_qnode, shots=int(shots))
        w_np = np.asarray(weights, dtype=float)
        b_f = float(bias)
        final_tr_scores = np.array([float(sh_qnode(w_np, x)) + b_f for x in X_tr])
        final_te_scores = np.array([float(sh_qnode(w_np, x)) + b_f for x in X_te])
        source_tag = "pennylane_shot_noise"
        warnings.append("Training used exact backprop; final evaluation was sampled with finite shots.")
    else:
        final_tr_scores = np.asarray(predict_raw(weights, bias, X_tr_pnp), dtype=float)
        final_te_scores = np.asarray(predict_raw(weights, bias, X_te_pnp), dtype=float)
        source_tag = "pennylane_exact"

    final_tr_preds = np.where(final_tr_scores >= 0.0, classes[1], classes[0])
    final_te_preds = np.where(final_te_scores >= 0.0, classes[1], classes[0])

    train_metrics = compute_binary_or_multi_metrics(y_tr, final_tr_preds)
    test_metrics = compute_binary_or_multi_metrics(y_te, final_te_preds, y_scores=final_te_scores)

    # Optional 2D decision boundary grid
    boundary = None
    if grid_resolution and grid_resolution >= 5 and X_tr_raw.shape[1] == 2:
        res = min(int(grid_resolution), 25)
        pad = 0.35
        x0_min, x0_max = float(X_tr_raw[:, 0].min()) - pad, float(X_tr_raw[:, 0].max()) + pad
        x1_min, x1_max = float(X_tr_raw[:, 1].min()) - pad, float(X_tr_raw[:, 1].max()) + pad
        xx, yy = np.meshgrid(np.linspace(x0_min, x0_max, res), np.linspace(x1_min, x1_max, res))
        grid_raw = np.c_[xx.ravel(), yy.ravel()]
        _, (grid_q,), _ = _prepare_features(X_tr_raw, [grid_raw], n_qubits, scaler_type, input_scale=input_scale)
        g_scores = np.asarray(predict_raw(weights, bias, grid_q), dtype=float).reshape(res, res)
        boundary = {
            "kind": "expectation_z0_plus_bias",
            "x0": np.round(np.linspace(x0_min, x0_max, res), 4).tolist(),
            "x1": np.round(np.linspace(x1_min, x1_max, res), 4).tolist(),
            "values": np.round(g_scores, 4).tolist(),
        }

    baselines = None
    if include_baselines:
        baselines = run_classical_baselines(X_tr_raw, y_tr, X_te_raw, y_te, seed=seed)["models"]

    return {
        "engine": "pennylane:default.qubit:backprop",
        "source": source_tag,
        "metric_scale": "0-1",
        "optimizer": opt_label,
        "feature_map": fm,
        "n_qubits": int(n_qubits),
        "layers": int(layers),
        "num_params": int(weights.size + 1),
        "epochs": int(epochs),
        "lr": float(lr),
        "scaler": scaler_type,
        "input_scale": round(float(input_scale), 4),
        "shots": shots,
        "train_n": int(len(X_tr_raw)),
        "test_n": int(len(X_te_raw)),
        "seed": int(seed),
        "loss_history": loss_history,
        "train_acc_history": train_acc_history,
        "test_acc_history": test_acc_history,
        "train_metrics": train_metrics,
        "test_metrics": test_metrics,
        "trained_weights": np.round(np.asarray(weights, dtype=float), 5).tolist(),
        "trained_bias": round(float(bias), 5),
        "decision_boundary": boundary,
        "baselines": baselines,
        "feature_mapping": feature_mapping,
        "warnings": warnings,
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
