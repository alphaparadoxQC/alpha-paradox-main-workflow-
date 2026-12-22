"""
PennyLane Data-Reuploading Universal Quantum Classifier FastAPI Router
Implements /Downloads/tutorial_data_reuploading_classifier.ipynb (Pérez-Salinas et al. 2020):
  - POST /api/qml/data-reuploading
  - Fixes notebook density_matrix(state) outer-product bug via exact np.outer(s, np.conj(s))
  - Tracks both train & test fidelity loss cleanly from Epoch 0
  - Supports Adam & SciPy L-BFGS-B (quasi-Newton gradient-based)
"""

from typing import Literal
import numpy as np
from fastapi import APIRouter
from pydantic import BaseModel, Field
from scipy.optimize import minimize

router = APIRouter(prefix="/api/qml", tags=["Data Reuploading"])


class DataReuploadingRequest(BaseModel):
    dataset_id: Literal["circle", "annulus", "sectors", "checkerboard"] = "circle"
    num_qubits: int = Field(default=1, ge=1, le=2)
    num_layers: int = Field(default=3, ge=1, le=8)
    mode: Literal["affine", "alternating"] = "affine"
    optimizer: Literal["adam", "lbfgs"] = "lbfgs"
    loss_type: Literal["all_class_mse", "notebook_single"] = "notebook_single"
    iterations: int = Field(default=40, ge=10, le=100)
    seed: int = 42


def _rot_mat(phi: float, theta: float, omega: float) -> np.ndarray:
    """PennyLane Rot(phi, theta, omega) = RZ(omega) @ RY(theta) @ RZ(phi)."""
    cp, sp = np.cos(phi / 2), np.sin(phi / 2)
    ct, st = np.cos(theta / 2), np.sin(theta / 2)
    co, so = np.cos(omega / 2), np.sin(omega / 2)
    rz1 = np.array([[cp - 1j * sp, 0], [0, cp + 1j * sp]], dtype=np.complex128)
    ry = np.array([[ct, -st], [st, ct]], dtype=np.complex128)
    rz2 = np.array([[co - 1j * so, 0], [0, co + 1j * so]], dtype=np.complex128)
    return rz2 @ ry @ rz1


def _density_matrix(state: np.ndarray) -> np.ndarray:
    # Exact outer product (fixes notebook's state * conj(state).T 1D bug!)
    s = np.asarray(state, dtype=np.complex128).reshape(-1)
    return np.outer(s, np.conj(s))


def _generate_dataset(dataset_id: str, n_train: int, n_test: int, seed: int):
    rng = np.random.default_rng(seed)
    total = n_train + n_test
    X = rng.uniform(-1.0, 1.0, size=(total, 2))
    if dataset_id == "annulus":
        r = np.linalg.norm(X, axis=1)
        y = np.where(r < 0.45, 0, np.where(r < 0.85, 1, 2))
        n_cls = 3
    elif dataset_id == "sectors":
        ang = (np.arctan2(X[:, 1], X[:, 0]) + np.pi) / (2 * np.pi)
        r = np.linalg.norm(X, axis=1)
        y = np.floor(((ang + 0.18 * r) * 3) % 3).astype(int)
        n_cls = 3
    elif dataset_id == "checkerboard":
        y = (X[:, 0] * X[:, 1] >= 0).astype(int)
        n_cls = 2
    else:
        y = (np.linalg.norm(X, axis=1) < np.sqrt(2.0 / np.pi)).astype(int)
        n_cls = 2
    return X[:n_train], y[:n_train], X[n_train:], y[n_train:], n_cls


def _target_dms(n_qubits: int, n_cls: int):
    if n_qubits == 1:
        if n_cls == 2:
            return [_density_matrix([1, 0]), _density_matrix([0, 1])]
        return [
            _density_matrix([np.cos(np.pi * c / n_cls), np.sin(np.pi * c / n_cls)])
            for c in range(n_cls)
        ]
    dms = []
    for c in range(n_cls):
        v = np.zeros(4, dtype=np.complex128)
        v[c % 4] = 1.0
        dms.append(_density_matrix(v))
    return dms


def _run_circuit(x: np.ndarray, params: np.ndarray, n_layers: int, n_qubits: int, mode: str) -> np.ndarray:
    dim = 1 << n_qubits
    psi = np.zeros(dim, dtype=np.complex128)
    psi[0] = 1.0
    stride = 6 if mode == "affine" else 3
    ptr = 0
    CZ = np.diag([1.0, 1.0, 1.0, -1.0]).astype(np.complex128)

    for l in range(n_layers):
        for q in range(n_qubits):
            if mode == "affine":
                p0, p1, p2, w0, w1, w2 = params[ptr : ptr + 6]
                U = _rot_mat(p0 + w0 * x[0], p1 + w1 * x[1], p2 + w2 * x[0] * x[1])
            else:
                p0, p1, p2 = params[ptr : ptr + 3]
                U = _rot_mat(p0, p1, p2) @ _rot_mat(x[0] * np.pi, x[1] * np.pi, 0.0)
            ptr += stride
            if n_qubits == 1:
                psi = U @ psi
            else:
                mat = np.kron(U, np.eye(2)) if q == 0 else np.kron(np.eye(2), U)
                psi = mat @ psi
        if n_qubits == 2 and l % 2 == 1 and l < n_layers - 1:
            psi = CZ @ psi
    return psi


@router.post("/data-reuploading")
async def run_data_reuploading(req: DataReuploadingRequest):
    X_tr, y_tr, X_te, y_te, n_cls = _generate_dataset(req.dataset_id, 100, 60, req.seed)
    dms = _target_dms(req.num_qubits, n_cls)
    stride = 6 if req.mode == "affine" else 3
    n_params = req.num_layers * req.num_qubits * stride
    rng = np.random.default_rng(req.seed + 17)
    init = rng.uniform(-0.6, 0.6, size=n_params)
    if req.mode == "affine":
        for i in range(0, n_params, 6):
            init[i + 3 : i + 5] = rng.uniform(1.4, 2.2, size=2)

    def eval_split(X, y, p):
        loss_sum = 0.0
        hits = 0
        fid_sum = 0.0
        for xi, yi in zip(X, y):
            psi = _run_circuit(xi, p, req.num_layers, req.num_qubits, req.mode)
            fids = [float(np.real(np.vdot(psi, dm @ psi))) for dm in dms]
            fid_sum += fids[yi]
            if req.loss_type == "notebook_single":
                loss_sum += (1.0 - fids[yi]) ** 2
            else:
                loss_sum += sum((fids[c] - (1.0 if c == yi else 0.0)) ** 2 for c in range(n_cls))
            if int(np.argmax(fids)) == int(yi):
                hits += 1
        return loss_sum / len(X), (hits / len(X)) * 100.0, fid_sum / len(X)

    def loss_fn(p):
        return eval_split(X_tr, y_tr, p)[0]

    def grad_fn(p):
        eps = 1e-5
        g = np.zeros_like(p)
        for i in range(len(p)):
            pp = p.copy()
            pp[i] += eps
            pm = p.copy()
            pm[i] -= eps
            g[i] = (loss_fn(pp) - loss_fn(pm)) / (2 * eps)
        return g

    init_loss, init_acc, _ = eval_split(X_te, y_te, init)
    if req.optimizer == "lbfgs":
        res = minimize(loss_fn, init, jac=grad_fn, method="L-BFGS-B", options={"maxiter": min(35, req.iterations)})
        opt_p = res.x
    else:
        opt_p = init.copy()
        m = np.zeros_like(opt_p)
        v = np.zeros_like(opt_p)
        for t in range(1, min(40, req.iterations) + 1):
            g = grad_fn(opt_p)
            m = 0.9 * m + 0.1 * g
            v = 0.999 * v + 0.001 * g ** 2
            opt_p -= 0.08 * (m / (1 - 0.9 ** t)) / (np.sqrt(v / (1 - 0.999 ** t)) + 1e-8)

    tr_loss, tr_acc, tr_fid = eval_split(X_tr, y_tr, opt_p)
    te_loss, te_acc, te_fid = eval_split(X_te, y_te, opt_p)

    return {
        "backend": f"python_numpy_{req.optimizer}",
        "dataset_id": req.dataset_id,
        "num_qubits": req.num_qubits,
        "num_layers": req.num_layers,
        "mode": req.mode,
        "loss_type": req.loss_type,
        "num_params": n_params,
        "initial_test_loss": round(init_loss, 5),
        "initial_test_acc": round(init_acc, 1),
        "train_loss": round(tr_loss, 5),
        "train_acc": round(tr_acc, 1),
        "test_loss": round(te_loss, 5),
        "test_acc": round(te_acc, 1),
        "mean_test_fidelity": round(te_fid, 4),
        "mean_train_fidelity": round(tr_fid, 4),
    }
