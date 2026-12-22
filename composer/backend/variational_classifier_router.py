"""
PennyLane Variational Classifier FastAPI Router
===============================================
Implements both parts of PennyLane's `tutorial_variational_classifier.ipynb`:
  1. POST /api/qml/variational/parity
       - 4-Qubit BasisState encoding + Rot/CNOT ring layers + PauliZ(0) + bias
       - Square loss + NesterovMomentumOptimizer on 4-bit parity train/test split
  2. POST /api/qml/variational/iris-binary
       - Exact Mottonen et al. (2004) 2-qubit state preparation (get_angles + RY/CNOT/X)
       - Cell 306 state-preparation verification on x = [0.53896774, 0.79503606, 0.27826503, 0.0]
       - Latent-dimension padding + L2 normalization + Rot/CNOT ansatz
       - Continuous RdBu decision contour grid
"""

from __future__ import annotations

import math
import time
from typing import Literal, Optional

import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/qml/variational", tags=["Variational Classifiers (Parity & Mottonen Iris)"])

# Built-in exact UCI Iris (features 0..3, classes 0..2) so endpoint works offline too
_UCI_IRIS_ROWS = [
    [5.1,3.5,1.4,0.2,0],[4.9,3.0,1.4,0.2,0],[4.7,3.2,1.3,0.2,0],[4.6,3.1,1.5,0.2,0],[5.0,3.6,1.4,0.2,0],
    [5.4,3.9,1.7,0.4,0],[4.6,3.4,1.4,0.3,0],[5.0,3.4,1.5,0.2,0],[4.4,2.9,1.4,0.2,0],[4.9,3.1,1.5,0.1,0],
    [5.4,3.7,1.5,0.2,0],[4.8,3.4,1.6,0.2,0],[4.8,3.0,1.4,0.1,0],[4.3,3.0,1.1,0.1,0],[5.8,4.0,1.2,0.2,0],
    [5.7,4.4,1.5,0.4,0],[5.4,3.9,1.3,0.4,0],[5.1,3.5,1.4,0.3,0],[5.7,3.8,1.7,0.3,0],[5.1,3.8,1.5,0.3,0],
    [5.4,3.4,1.7,0.2,0],[5.1,3.7,1.5,0.4,0],[4.6,3.6,1.0,0.2,0],[5.1,3.3,1.7,0.5,0],[4.8,3.4,1.9,0.2,0],
    [5.0,3.0,1.6,0.2,0],[5.0,3.4,1.6,0.4,0],[5.2,3.5,1.5,0.2,0],[5.2,3.4,1.4,0.2,0],[4.7,3.2,1.6,0.2,0],
    [4.8,3.1,1.6,0.2,0],[5.4,3.4,1.5,0.4,0],[5.2,4.1,1.5,0.1,0],[5.5,4.2,1.4,0.2,0],[4.9,3.1,1.5,0.2,0],
    [5.0,3.2,1.2,0.2,0],[5.5,3.5,1.3,0.2,0],[4.9,3.6,1.4,0.1,0],[4.4,3.0,1.3,0.2,0],[5.1,3.4,1.5,0.2,0],
    [5.0,3.5,1.3,0.3,0],[4.5,2.3,1.3,0.3,0],[4.4,3.2,1.3,0.2,0],[5.0,3.5,1.6,0.6,0],[5.1,3.8,1.9,0.4,0],
    [4.8,3.0,1.4,0.3,0],[5.1,3.8,1.6,0.2,0],[4.6,3.2,1.4,0.2,0],[5.3,3.7,1.5,0.2,0],[5.0,3.3,1.4,0.2,0],
    [7.0,3.2,4.7,1.4,1],[6.4,3.2,4.5,1.5,1],[6.9,3.1,4.9,1.5,1],[5.5,2.3,4.0,1.3,1],[6.5,2.8,4.6,1.5,1],
    [5.7,2.8,4.5,1.3,1],[6.3,3.3,4.7,1.6,1],[4.9,2.4,3.3,1.0,1],[6.6,2.9,4.6,1.3,1],[5.2,2.7,3.9,1.4,1],
    [5.0,2.0,3.5,1.0,1],[5.9,3.0,4.2,1.5,1],[6.0,2.2,4.0,1.0,1],[6.1,2.9,4.7,1.4,1],[5.6,2.9,3.6,1.3,1],
    [6.7,3.1,4.4,1.4,1],[5.6,3.0,4.5,1.5,1],[5.8,2.7,4.1,1.0,1],[6.2,2.2,4.5,1.5,1],[5.6,2.5,3.9,1.1,1],
    [5.9,3.2,4.8,1.8,1],[6.1,2.8,4.0,1.3,1],[6.3,2.5,4.9,1.5,1],[6.1,2.8,4.7,1.2,1],[6.4,2.9,4.3,1.3,1],
    [6.6,3.0,4.4,1.4,1],[6.8,2.8,4.8,1.4,1],[6.7,3.0,5.0,1.7,1],[6.0,2.9,4.5,1.5,1],[5.7,2.6,3.5,1.0,1],
    [5.5,2.4,3.8,1.1,1],[5.5,2.4,3.7,1.0,1],[5.8,2.7,3.9,1.2,1],[6.0,2.7,5.1,1.6,1],[5.4,3.0,4.5,1.5,1],
    [6.0,3.4,4.5,1.6,1],[6.7,3.1,4.7,1.5,1],[6.3,2.3,4.4,1.3,1],[5.6,3.0,4.1,1.3,1],[5.5,2.5,4.0,1.3,1],
    [5.5,2.6,4.4,1.2,1],[6.1,3.0,4.6,1.4,1],[5.8,2.6,4.0,1.2,1],[5.0,2.3,3.3,1.0,1],[5.6,2.7,4.2,1.3,1],
    [5.7,3.0,4.2,1.2,1],[5.7,2.9,4.2,1.3,1],[6.2,2.9,4.3,1.3,1],[5.1,2.5,3.0,1.1,1],[5.7,2.8,4.1,1.3,1],
    [6.3,3.3,6.0,2.5,2],[5.8,2.7,5.1,1.9,2],[7.1,3.0,5.9,2.1,2],[6.3,2.9,5.6,1.8,2],[6.5,3.0,5.8,2.2,2],
    [7.6,3.0,6.6,2.1,2],[4.9,2.5,4.5,1.7,2],[7.3,2.9,6.3,1.8,2],[6.7,2.5,5.8,1.8,2],[7.2,3.6,6.1,2.5,2],
    [6.5,3.2,5.1,2.0,2],[6.4,2.7,5.3,1.9,2],[6.8,3.0,5.5,2.1,2],[5.7,2.5,5.0,2.0,2],[5.8,2.8,5.1,2.4,2],
    [6.4,3.2,5.3,2.3,2],[6.5,3.0,5.5,1.8,2],[7.7,3.8,6.7,2.2,2],[7.7,2.6,6.9,2.3,2],[6.0,2.2,5.0,1.5,2],
    [6.9,3.2,5.7,2.3,2],[5.6,2.8,4.9,2.0,2],[7.7,2.8,6.7,2.0,2],[6.3,2.7,4.9,1.8,2],[6.7,3.3,5.7,2.1,2],
    [7.2,3.2,6.0,1.8,2],[6.2,2.8,4.8,1.8,2],[6.1,3.0,4.9,1.8,2],[6.4,2.8,5.6,2.1,2],[7.2,3.0,5.8,1.6,2],
    [7.4,2.8,6.1,1.9,2],[7.9,3.8,6.4,2.0,2],[6.4,2.8,5.6,2.2,2],[6.3,2.8,5.1,1.5,2],[6.1,2.6,5.6,1.4,2],
    [7.7,3.0,6.1,2.3,2],[6.3,3.4,5.6,2.4,2],[6.4,3.1,5.5,1.8,2],[6.0,3.0,4.8,1.8,2],[6.9,3.1,5.4,2.1,2],
    [6.7,3.1,5.6,2.4,2],[6.9,3.1,5.1,2.3,2],[5.8,2.7,5.1,1.9,2],[6.8,3.2,5.9,2.3,2],[6.7,3.3,5.7,2.5,2],
    [6.7,3.0,5.2,2.3,2],[6.3,2.5,5.0,1.9,2],[6.5,3.0,5.2,2.0,2],[6.2,3.4,5.4,2.3,2],[5.9,3.0,5.1,1.8,2],
]


class ParityRequest(BaseModel):
    num_layers: int = Field(default=2, ge=1, le=6)
    iterations: int = Field(default=80, ge=10, le=150)
    batch_size: int = Field(default=5, ge=2, le=10)
    lr: float = Field(default=0.5, ge=0.05, le=1.0)
    seed: int = 0


class IrisBinaryRequest(BaseModel):
    num_layers: int = Field(default=6, ge=1, le=8)
    iterations: int = Field(default=60, ge=10, le=120)
    batch_size: int = Field(default=5, ge=2, le=20)
    lr: float = Field(default=0.05, ge=0.005, le=0.5)
    latent_pad: float = Field(default=0.1, ge=0.01, le=1.5)
    class_pair: Literal["0v1", "1v2", "0v2"] = "0v1"
    seed: int = 0


@router.post("/parity")
def train_pennylane_parity(req: ParityRequest):
    """Execute Part 1 of tutorial_variational_classifier.ipynb using genuine PennyLane QNodes."""
    try:
        import pennylane as qp
        from pennylane import numpy as pnp
        from pennylane.optimize import NesterovMomentumOptimizer
    except ImportError as exc:
        raise HTTPException(status_code=501, detail=f"PennyLane unavailable on backend: {exc}")

    t0 = time.perf_counter()
    test_masks = {0, 3, 10, 12, 13, 14}
    x_tr, y_tr, x_te, y_te = [], [], [], []
    for mask in range(16):
        bits = [(mask >> 3) & 1, (mask >> 2) & 1, (mask >> 1) & 1, mask & 1]
        lbl = 1 if (sum(bits) % 2 == 1) else -1
        if mask in test_masks:
            x_te.append(bits)
            y_te.append(lbl)
        else:
            x_tr.append(bits)
            y_tr.append(lbl)

    X = pnp.array(x_tr, dtype=int, requires_grad=False)
    Y = pnp.array(y_tr, dtype=float, requires_grad=False)
    X_test = pnp.array(x_te, dtype=int, requires_grad=False)
    Y_test = pnp.array(y_te, dtype=float, requires_grad=False)

    dev = qp.device("default.qubit", wires=4)

    def layer(layer_weights):
        for wire in range(4):
            qp.Rot(*layer_weights[wire], wires=wire)
        for wires in ([0, 1], [1, 2], [2, 3], [3, 0]):
            qp.CNOT(wires)

    @qp.qnode(dev)
    def circuit(weights, x):
        qp.BasisState(x, wires=[0, 1, 2, 3])
        for lw in weights:
            layer(lw)
        return qp.expval(qp.PauliZ(0))

    def variational_classifier(weights, bias, x):
        return circuit(weights, x) + bias

    def cost(weights, bias, X_b, Y_b):
        preds = [variational_classifier(weights, bias, x) for x in X_b]
        return pnp.mean((Y_b - qp.math.stack(preds)) ** 2)

    pnp.random.seed(req.seed)
    weights = 0.01 * pnp.random.randn(req.num_layers, 4, 3, requires_grad=True)
    bias = pnp.array(0.0, requires_grad=True)
    opt = NesterovMomentumOptimizer(req.lr)

    history = []
    for it in range(1, req.iterations + 1):
        b_idx = pnp.random.randint(0, len(X), (min(req.batch_size, len(X)),))
        weights, bias = opt.step(cost, weights, bias, X_b=X[b_idx], Y_b=Y[b_idx])

        tr_raw = [float(variational_classifier(weights, bias, x)) for x in X]
        te_raw = [float(variational_classifier(weights, bias, x)) for x in X_test]
        c_val = float(np.mean((np.asarray(y_tr) - np.asarray(tr_raw)) ** 2))
        tr_acc = float(np.mean((np.sign(tr_raw) == np.asarray(y_tr))) * 100.0)
        te_acc = float(np.mean((np.sign(te_raw) == np.asarray(y_test_arr := np.asarray(y_te)))) * 100.0)
        history.append({"iter": it, "cost": round(c_val, 5), "trainAcc": round(tr_acc, 1), "testAcc": round(te_acc, 1)})

    test_preds = [
        {
            "bits": list(map(int, x_te[i])),
            "label": int(y_te[i]),
            "raw": round(float(variational_classifier(weights, bias, X_test[i])), 4),
            "pred": int(1 if float(variational_classifier(weights, bias, X_test[i])) >= 0 else -1),
        }
        for i in range(len(x_te))
    ]

    return {
        "backend": "pennylane_default_qubit_nesterov",
        "num_qubits": 4,
        "num_layers": req.num_layers,
        "total_params": req.num_layers * 12 + 1,
        "history": history,
        "final_metrics": history[-1] if history else {},
        "test_predictions": test_preds,
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 1),
    }


@router.post("/iris-binary")
def train_pennylane_iris_binary(req: IrisBinaryRequest):
    """Execute Part 2 of tutorial_variational_classifier.ipynb (Mottonen state prep + 2Q Iris + RdBu grid)."""
    try:
        import pennylane as qp
        from pennylane import numpy as pnp
        from pennylane.optimize import AdamOptimizer
    except ImportError as exc:
        raise HTTPException(status_code=501, detail=f"PennyLane unavailable on backend: {exc}")

    t0 = time.perf_counter()
    dev = qp.device("default.qubit", wires=2)

    def get_angles(x):
        r0 = min(1.0, max(-1.0, math.sqrt(x[1] ** 2) / math.sqrt(x[0] ** 2 + x[1] ** 2 + 1e-12)))
        r1 = min(1.0, max(-1.0, math.sqrt(x[3] ** 2) / math.sqrt(x[2] ** 2 + x[3] ** 2 + 1e-12)))
        r2 = min(1.0, max(-1.0, float(np.linalg.norm(x[2:])) / (float(np.linalg.norm(x)) + 1e-12)))
        beta0 = 2 * math.asin(r0)
        beta1 = 2 * math.asin(r1)
        beta2 = 2 * math.asin(r2)
        return [beta2, -beta1 / 2.0, beta1 / 2.0, -beta0 / 2.0, beta0 / 2.0]

    def state_preparation(a):
        qp.RY(a[0], wires=0)
        qp.CNOT(wires=[0, 1])
        qp.RY(a[1], wires=1)
        qp.CNOT(wires=[0, 1])
        qp.RY(a[2], wires=1)
        qp.PauliX(wires=0)
        qp.CNOT(wires=[0, 1])
        qp.RY(a[3], wires=1)
        qp.CNOT(wires=[0, 1])
        qp.RY(a[4], wires=1)
        qp.PauliX(wires=0)

    @qp.qnode(dev)
    def test_state_qnode(angles):
        state_preparation(angles)
        return qp.state()

    # Cell 306 verification (normalize to unit norm for exact 1e-12 check)
    x_probe_raw = np.array([0.53896774, 0.79503606, 0.27826503, 0.0])
    x_probe = x_probe_raw / np.linalg.norm(x_probe_raw)
    ang_probe = get_angles(x_probe)
    state_probe = np.real(np.asarray(test_state_qnode(ang_probe)))

    # Prepare Iris 2-class subset
    c_a, c_b = (1, 2) if req.class_pair == "1v2" else ((0, 2) if req.class_pair == "0v2" else (0, 1))
    sub = [r for r in _UCI_IRIS_ROWS if r[4] in (c_a, c_b)]
    f0, f1 = (2, 3) if req.class_pair == "1v2" else (0, 1)
    vals0 = [r[f0] for r in sub]
    vals1 = [r[f1] for r in sub]
    min0, sp0 = min(vals0), (max(vals0) - min(vals0) or 1.0)
    min1, sp1 = min(vals1), (max(vals1) - min(vals1) or 1.0)

    X_raw = np.array([[0.05 + ((r[f0] - min0) / sp0) * 1.25, 0.05 + ((r[f1] - min1) / sp1) * 1.25] for r in sub])
    Y_arr = np.array([1.0 if r[4] == c_a else -1.0 for r in sub])
    X_pad = np.c_[X_raw, np.ones((len(X_raw), 2)) * req.latent_pad]
    X_norm = X_pad / np.linalg.norm(X_pad, axis=1, keepdims=True)
    features = pnp.array([get_angles(x) for x in X_norm], requires_grad=False)

    rng = np.random.default_rng(req.seed + 5)
    perm = rng.permutation(len(Y_arr))
    n_tr = int(0.75 * len(Y_arr))
    tr_idx, te_idx = perm[:n_tr], perm[n_tr:]
    feats_tr, Y_tr = features[tr_idx], pnp.array(Y_arr[tr_idx], requires_grad=False)
    feats_te, Y_te = features[te_idx], pnp.array(Y_arr[te_idx], requires_grad=False)

    def layer(layer_weights):
        for wire in range(2):
            qp.Rot(*layer_weights[wire], wires=wire)
        qp.CNOT(wires=[0, 1])

    @qp.qnode(dev)
    def circuit(weights, x):
        state_preparation(x)
        for lw in weights:
            layer(lw)
        return qp.expval(qp.PauliZ(0))

    def cost(weights, bias, X_b_T, Y_b):
        preds = circuit(weights, X_b_T) + bias
        return pnp.mean((Y_b - preds) ** 2)

    pnp.random.seed(req.seed)
    weights = 0.05 * pnp.random.randn(req.num_layers, 2, 3, requires_grad=True)
    bias = pnp.array(0.0, requires_grad=True)
    opt = AdamOptimizer(req.lr)

    history = []
    for it in range(1, req.iterations + 1):
        b_idx = rng.integers(0, len(feats_tr), size=min(req.batch_size, len(feats_tr)))
        weights, bias, _, _ = opt.step(cost, weights, bias, feats_tr[b_idx].T, Y_tr[b_idx])
        p_tr = np.asarray(circuit(weights, feats_tr.T) + bias)
        p_te = np.asarray(circuit(weights, feats_te.T) + bias)
        c_val = float(np.mean((np.asarray(Y_tr) - p_tr) ** 2))
        tr_acc = float(np.mean(np.sign(p_tr) == np.asarray(Y_tr)) * 100.0)
        te_acc = float(np.mean(np.sign(p_te) == np.asarray(Y_te)) * 100.0)
        history.append({"iter": it, "cost": round(c_val, 5), "trainAcc": round(tr_acc, 1), "testAcc": round(te_acc, 1)})

    # 28x28 RdBu grid
    grid_res = 28
    xs = np.linspace(0.0, 1.45, grid_res)
    ys = np.linspace(1.45, 0.0, grid_res)
    grid_pts = np.array([[x0, x1, req.latent_pad, req.latent_pad] for x1 in ys for x0 in xs])
    grid_pts /= np.linalg.norm(grid_pts, axis=1, keepdims=True)
    grid_feats = pnp.array([get_angles(pt) for pt in grid_pts], requires_grad=False)
    grid_preds = np.clip(np.asarray(circuit(weights, grid_feats.T) + bias), -1.0, 1.0).reshape(grid_res, grid_res)

    return {
        "backend": "pennylane_default_qubit_mottonen",
        "num_qubits": 2,
        "num_layers": req.num_layers,
        "total_params": req.num_layers * 6 + 1,
        "mottonen_probe": {
            "target": [round(float(v), 6) for v in x_probe],
            "angles": [round(float(v), 6) for v in ang_probe],
            "prepared_state": [round(float(v), 6) for v in state_probe],
            "max_error": float(np.max(np.abs(x_probe - state_probe))),
        },
        "history": history,
        "final_metrics": history[-1] if history else {},
        "decision_grid": {"gridRes": grid_res, "min": 0.0, "max": 1.45, "values": np.round(grid_preds, 4).tolist()},
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 1),
    }
