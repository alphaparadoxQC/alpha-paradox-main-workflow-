"""Real PennyLane Data Re-Uploading Quantum Circuit Learning (QCL) Regression.

Implements Mitarai et al. (PRA 2018, arXiv:1803.07128) & Pérez-Salinas et al.
(Quantum 2020) using multi-observable expectation readout (<Z_0>, <Z_1>, <Z_0 Z_1>)
with trainable linear readout weights and PennyLane AdamOptimizer.

Zero PyTorch required — uses pure PennyLane + autograd (pennylane.numpy).
"""

from __future__ import annotations

import math
import time
from typing import Any, Dict, List

import numpy as np


def _require_pennylane():
    try:
        import pennylane  # noqa: F401
    except ImportError as exc:
        raise RuntimeError(
            "PennyLane is required for QCL regression. "
            "Install it with: pip install pennylane"
        ) from exc


def _target_values(x: np.ndarray, target_fn: str) -> np.ndarray:
    fn = target_fn.lower().strip()
    if fn == "sin":
        return np.sin(math.pi * x)
    if fn == "sinc":
        return np.where(np.abs(x) < 1e-8, 1.0, np.sin(2.0 * math.pi * x) / (2.0 * math.pi * x))
    if fn == "abs":
        return 2.0 * np.abs(x) - 1.0
    if fn == "quad":
        return 2.0 * (x ** 2) - 1.0
    raise ValueError(f"Unsupported target_fn '{target_fn}'. Choose from: sin, sinc, abs, quad.")


def train_qcl_regression(
    target_fn: str = "sin",
    n_samples: int = 32,
    n_qubits: int = 2,
    layers: int = 4,
    epochs: int = 60,
    lr: float = 0.08,
    seed: int = 42,
) -> Dict[str, Any]:
    """Fit continuous 1D target curves using a real data-reuploading quantum circuit."""
    _require_pennylane()
    import pennylane as pl
    from pennylane import numpy as pnp

    if n_qubits < 2 or n_qubits > 4:
        raise ValueError("n_qubits must be between 2 and 4.")
    if layers < 1 or layers > 6:
        raise ValueError("layers must be between 1 and 6.")
    if epochs < 5 or epochs > 200:
        raise ValueError("epochs must be between 5 and 200.")
    if n_samples < 10 or n_samples > 120:
        raise ValueError("n_samples must be between 10 and 120.")

    t0 = time.perf_counter()
    x_grid = np.linspace(-1.0, 1.0, n_samples)
    y_true = _target_values(x_grid, target_fn)

    dev = pl.device("default.qubit", wires=n_qubits)

    @pl.qnode(dev, diff_method="backprop")
    def circuit_obs(weights, scales, x_batch):
        # Data re-uploading with trainable input frequency scaling per layer & qubit
        for lyr in range(layers):
            for q in range(n_qubits):
                pl.RX(scales[lyr, q] * x_batch + weights[lyr, q, 0], wires=q)
                pl.RY(weights[lyr, q, 1], wires=q)
                pl.RZ(weights[lyr, q, 2], wires=q)
            for q in range(n_qubits - 1):
                pl.CNOT(wires=[q, q + 1])
        return [
            pl.expval(pl.PauliZ(0)),
            pl.expval(pl.PauliZ(1)),
            pl.expval(pl.PauliZ(0) @ pl.PauliZ(1)),
        ]

    rng = np.random.default_rng(seed)
    weights = pnp.array(rng.uniform(-0.8, 0.8, size=(layers, n_qubits, 3)), requires_grad=True)
    # Initialize frequency scales smoothly across harmonics
    init_scales = np.array([[math.pi * (0.5 + 0.35 * lyr + 0.25 * q) for q in range(n_qubits)] for lyr in range(layers)])
    scales = pnp.array(init_scales, requires_grad=True)
    head_w = pnp.array(rng.uniform(-0.5, 0.5, size=(3,)), requires_grad=True)
    head_b = pnp.array(0.0, requires_grad=True)

    x_pnp = pnp.array(x_grid, requires_grad=False)
    y_pnp = pnp.array(y_true, requires_grad=False)

    def forward(w, sc, hw, hb, xb):
        obs = pnp.stack(circuit_obs(w, sc, xb))  # (3, n_samples)
        return pnp.dot(hw, obs) + hb

    def loss_fn(w, sc, hw, hb):
        preds = forward(w, sc, hw, hb, x_pnp)
        return pnp.mean((preds - y_pnp) ** 2)

    opt = pl.AdamOptimizer(stepsize=lr)
    loss_history: List[Dict[str, Any]] = []

    for ep in range(1, epochs + 1):
        weights, scales, head_w, head_b = opt.step(loss_fn, weights, scales, head_w, head_b)
        cur_loss = float(loss_fn(weights, scales, head_w, head_b))
        loss_history.append({"epoch": ep, "mse": round(cur_loss, 6)})

    obs_final = np.asarray(circuit_obs(weights, scales, x_pnp), dtype=float)  # (3, n_samples)
    y_pred = np.asarray(forward(weights, scales, head_w, head_b, x_pnp), dtype=float)
    final_mse = float(np.mean((y_pred - y_true) ** 2))
    ss_res = float(np.sum((y_true - y_pred) ** 2))
    ss_tot = float(np.sum((y_true - np.mean(y_true)) ** 2))
    r2 = 1.0 - ss_res / max(1e-12, ss_tot)
    mae = float(np.mean(np.abs(y_pred - y_true)))

    points = [
        {
            "x": round(float(x_grid[i]), 4),
            "y_true": round(float(y_true[i]), 5),
            "y_pred": round(float(y_pred[i]), 5),
            "obs_Z0": round(float(obs_final[0, i]), 4),
            "obs_Z1": round(float(obs_final[1, i]), 4),
            "obs_Z0Z1": round(float(obs_final[2, i]), 4),
        }
        for i in range(len(x_grid))
    ]

    return {
        "engine": "pennylane:default.qubit:backprop",
        "source": "pennylane_exact",
        "target_fn": target_fn,
        "n_samples": int(n_samples),
        "n_qubits": int(n_qubits),
        "layers": int(layers),
        "epochs": int(epochs),
        "lr": float(lr),
        "seed": int(seed),
        "num_params": int(weights.size + scales.size + head_w.size + 1),
        "final_mse": round(final_mse, 6),
        "mae": round(mae, 6),
        "r2": round(r2, 4),
        "loss_history": loss_history,
        "points": points,
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
