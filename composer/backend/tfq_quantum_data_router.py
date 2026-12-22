"""
TensorFlow Quantum (TFQ) Quantum Data & PQK Empirical Separation Backend Router
=============================================================================
Implements the full pipeline from tensorflow/quantum/docs/tutorials/quantum_data.ipynb
and Huang et al. (2021), "Power of data in quantum machine learning" (arXiv:2011.01938):
  1. Loads real Zalando Fashion-MNIST (filtered to T-shirt/top 0 vs Dress 3 -> 12k/2k).
  2. Performs exact PCA dimensionality reduction (`truncate_x`) down to `dataset_dim`.
  3. Prepares an (n_qubits = dataset_dim + 1) quantum circuit:
       - Single-qubit random Pauli rotation wall U_1qb = prod X^r0 Y^r1 Z^r2
       - Trotterized 1D Heisenberg XYZ spin-chain unitary V(theta)^n_trotter
  4. Extracts 1-RDM Projected Quantum Kernel (PQK) features [<X_j>, <Y_j>, <Z_j>].
  5. Computes kernel eigenspectra (S_pqk, V_pqk vs S_orig, V_orig), Huang geometric
     difference g(K_orig || K_PQK), and "stilted" quantum labels maximizing g.
  6. Trains both `create_pqk_model` (Dense 32->16->1, Sigmoid, BCE) and
     `create_fair_classical_model` (Dense 32->16->1, Sigmoid, BCE) on unseen test splits.
"""

from __future__ import annotations

import gzip
import math
import struct
import time
import urllib.request
from pathlib import Path
from typing import Any, Optional

import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/api/qml/tfq", tags=["TFQ Quantum Data & PQK"])

CACHE_DIR = Path(__file__).resolve().parent / ".cache" / "datasets" / "fashion-mnist"
CACHE_DIR.mkdir(parents=True, exist_ok=True)
FMNIST_BASE = "https://github.com/zalandoresearch/fashion-mnist/raw/master/data/fashion"


class TfqQuantumDataRequest(BaseModel):
    class_a: int = 0
    class_b: int = 3
    dataset_dim: int = 10      # 10 PCA dims -> 11 qubits (2048 amps) matching quantum_data.ipynb
    n_train: int = 400         # fast backend default (scalable up to 1000)
    n_test: int = 120
    n_trotter: int = 10
    gamma: float = 0.005
    lambdav: float = 1.1
    label_noise: float = 0.05
    label_mode: str = "stilted"  # "stilted" | "original"
    epochs: int = 250
    seed: int = 1234


def _download_cached(url: str, target: Path) -> Path:
    if not target.exists():
        try:
            urllib.request.urlretrieve(url, str(target))
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Failed to download Fashion-MNIST archive {url}: {exc}")
    return target


def _parse_idx_images(gz_path: Path, limit: Optional[int] = None) -> np.ndarray:
    with gzip.open(gz_path, "rb") as f:
        magic, num, rows, cols = struct.unpack(">IIII", f.read(16))
        if magic != 2051:
            raise ValueError(f"Invalid IDX image magic: {magic}")
        count = min(limit, num) if limit else num
        buf = f.read(count * rows * cols)
        return np.frombuffer(buf, dtype=np.uint8).reshape(count, rows, cols).astype(np.float32) / 255.0


def _parse_idx_labels(gz_path: Path, limit: Optional[int] = None) -> np.ndarray:
    with gzip.open(gz_path, "rb") as f:
        magic, num = struct.unpack(">II", f.read(8))
        if magic != 2049:
            raise ValueError(f"Invalid IDX label magic: {magic}")
        count = min(limit, num) if limit else num
        buf = f.read(count)
        return np.frombuffer(buf, dtype=np.uint8)


def _load_fashion_mnist_pair(class_a: int, class_b: int) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    tr_img_p = _download_cached(f"{FMNIST_BASE}/train-images-idx3-ubyte.gz", CACHE_DIR / "train-images-idx3-ubyte.gz")
    tr_lbl_p = _download_cached(f"{FMNIST_BASE}/train-labels-idx1-ubyte.gz", CACHE_DIR / "train-labels-idx1-ubyte.gz")
    te_img_p = _download_cached(f"{FMNIST_BASE}/t10k-images-idx3-ubyte.gz", CACHE_DIR / "t10k-images-idx3-ubyte.gz")
    te_lbl_p = _download_cached(f"{FMNIST_BASE}/t10k-labels-idx1-ubyte.gz", CACHE_DIR / "t10k-labels-idx1-ubyte.gz")

    x_tr_raw = _parse_idx_images(tr_img_p)
    y_tr_raw = _parse_idx_labels(tr_lbl_p)
    x_te_raw = _parse_idx_images(te_img_p)
    y_te_raw = _parse_idx_labels(te_lbl_p)

    m_tr = (y_tr_raw == class_a) | (y_tr_raw == class_b)
    m_te = (y_te_raw == class_a) | (y_te_raw == class_b)
    return x_tr_raw[m_tr], (y_tr_raw[m_tr] == class_a), x_te_raw[m_te], (y_te_raw[m_te] == class_a)


def _truncate_x_pca(x_tr: np.ndarray, x_te: np.ndarray, n_components: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    xf_tr = x_tr.reshape(len(x_tr), -1).astype(np.float64)
    xf_te = x_te.reshape(len(x_te), -1).astype(np.float64)
    mean = np.mean(xf_tr, axis=0)
    xf_tr_c = xf_tr - mean
    xf_te_c = xf_te - mean
    cov = xf_tr_c.T @ xf_tr_c
    evals, evecs = np.linalg.eigh(cov)
    top_vecs = evecs[:, -n_components:]
    top_vals = evals[-n_components:][::-1]
    total_var = float(np.sum(np.maximum(0.0, evals)) + 1e-12)
    explained = top_vals / total_var
    return xf_tr_c @ top_vecs, xf_te_c @ top_vecs, explained


def _cirq_pauli_power(pauli: str, t: float) -> np.ndarray:
    """Exact Cirq gate**t matrix (matching Cirq's X^t, Y^t, Z^t convention)."""
    half = 0.5 * math.pi * t
    ph = np.exp(1j * half)
    c, s = math.cos(half), math.sin(half)
    if pauli == "X":
        return ph * np.array([[c, -1j * s], [-1j * s, c]], dtype=np.complex128)
    if pauli == "Y":
        return ph * np.array([[c, -s], [s, c]], dtype=np.complex128)
    return ph * np.array([[np.exp(-1j * half), 0.0], [0.0, np.exp(1j * half)]], dtype=np.complex128)


def _compute_pqk_1rdm_batch(x_vecs: np.ndarray, n_qubits: int, n_trotter: int, random_rots: np.ndarray) -> np.ndarray:
    """
    Exact batch statevector simulator for `V(x/n_trotter)^n_trotter U_1qb |0>` -> 1-RDM [<X>,<Y>,<Z>].
    Uses exact Heisenberg identity exp(-i*theta*(XX+YY+ZZ)) = exp(-i*theta) on {|00>,|11>} and
    exp(+i*theta)*[[cos(2*theta), -i*sin(2*theta)], [-i*sin(2*theta), cos(2*theta)]] on {|01>,|10>}.
    """
    n_samples = len(x_vecs)
    dim = 1 << n_qubits

    # 1. Single-qubit rotation wall U_1qb |0...0> (exact product state)
    init_state = np.array([1.0 + 0j], dtype=np.complex128)
    for q in range(n_qubits):
        ux = _cirq_pauli_power("X", float(random_rots[q, 0]))
        uy = _cirq_pauli_power("Y", float(random_rots[q, 1]))
        uz = _cirq_pauli_power("Z", float(random_rots[q, 2]))
        ket_q = uz @ (uy @ (ux @ np.array([1.0 + 0j, 0.0 + 0j])))
        init_state = np.kron(init_state, ket_q)

    states = np.broadcast_to(init_state[None, :], (n_samples, dim)).copy()  # (B, 2^n)
    # Parameter scaling from quantum_data.ipynb Cell 16: classical_source * (n_qubits / 3) / n_trotter
    thetas = x_vecs * ((n_qubits / 3.0) / float(max(1, n_trotter)))  # (B, n_qubits - 1)

    # Precompute bit masks for each bond (q, q+1)
    idx_all = np.arange(dim, dtype=np.int64)
    bond_masks = []
    for q in range(n_qubits - 1):
        m_a = 1 << (n_qubits - 1 - q)
        m_b = 1 << (n_qubits - 2 - q)
        same_idx = idx_all[((idx_all & m_a) == 0) == ((idx_all & m_b) == 0)]
        i01 = idx_all[((idx_all & m_a) == 0) & ((idx_all & m_b) != 0)]
        i10 = i01 ^ (m_a | m_b)
        bond_masks.append((same_idx, i01, i10))

    # 2. n_trotter nearest-neighbor Heisenberg XYZ steps
    for _ in range(max(1, n_trotter)):
        for q in range(n_qubits - 1):
            same_idx, i01, i10 = bond_masks[q]
            th = thetas[:, q][:, None]  # (B, 1)
            e_minus = np.exp(-1j * th)
            e_plus = np.exp(1j * th)
            c2 = np.cos(2.0 * th)
            s2 = np.sin(2.0 * th)

            states[:, same_idx] *= e_minus
            v01 = states[:, i01]
            v10 = states[:, i10]
            states[:, i01] = e_plus * (c2 * v01 - 1j * s2 * v10)
            states[:, i10] = e_plus * (-1j * s2 * v01 + c2 * v10)

    # 3. Extract exact 1-RDM Pauli expectations [<X_q>, <Y_q>, <Z_q>] shape (B, n_qubits, 3)
    rdm = np.empty((n_samples, n_qubits, 3), dtype=np.float64)
    for q in range(n_qubits):
        m_q = 1 << (n_qubits - 1 - q)
        i0 = idx_all[(idx_all & m_q) == 0]
        i1 = i0 | m_q
        a0 = states[:, i0]
        a1 = states[:, i1]
        cross = np.sum(np.conj(a0) * a1, axis=1)
        p0 = np.sum(np.abs(a0) ** 2, axis=1)
        p1 = np.sum(np.abs(a1) ** 2, axis=1)
        rdm[:, q, 0] = 2.0 * np.real(cross)
        rdm[:, q, 1] = 2.0 * np.imag(cross)
        rdm[:, q, 2] = p0 - p1
    return rdm


def _kernel_spectrum(vecs: np.ndarray, gamma: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    vecs_f = vecs.astype(np.float64)
    d_dim = vecs_f.shape[1]
    std_v = float(np.std(vecs_f)) + 1e-12
    scaled_gamma = gamma / (float(d_dim) * std_v)
    # RBF Gram matrix K_ij = exp(-scaled_gamma * ||v_i - v_j||^2) & linear-dist matrix
    sq = np.sum(vecs_f ** 2, axis=1, keepdims=True)
    dist_sq = np.maximum(0.0, sq + sq.T - 2.0 * (vecs_f @ vecs_f.T))
    k_rbf = np.exp(-scaled_gamma * dist_sq)
    s_eig, v_eig = np.linalg.eigh(k_rbf)
    s_eig = np.maximum(1e-9, np.abs(s_eig))
    return s_eig, v_eig, k_rbf


def _train_mlp_sigmoid_bce(
    x_tr: np.ndarray,
    y_tr: np.ndarray,
    x_te: np.ndarray,
    y_te: np.ndarray,
    lr: float,
    epochs: int,
    seed: int,
) -> dict[str, Any]:
    """Exact 2-hidden-layer Sigmoid MLP (`Dense(32, sig) -> Dense(16, sig) -> Dense(1)`) matching quantum_data.ipynb."""
    rng = np.random.default_rng(seed)
    in_dim = x_tr.shape[1]
    W1 = rng.normal(0.0, 1.0 / math.sqrt(in_dim), (in_dim, 32))
    b1 = np.zeros((1, 32))
    W2 = rng.normal(0.0, 1.0 / math.sqrt(32), (32, 16))
    b2 = np.zeros((1, 16))
    W3 = rng.normal(0.0, 1.0 / math.sqrt(16), (16, 1))
    b3 = np.zeros((1, 1))

    params = [W1, b1, W2, b2, W3, b3]
    m = [np.zeros_like(p) for p in params]
    v = [np.zeros_like(p) for p in params]
    y_tr_f = y_tr.astype(np.float64)[:, None]
    y_te_f = y_te.astype(np.float64)[:, None]
    batch_sz = min(32, len(x_tr))
    history = []
    step = 0
    sample_eps = set(np.linspace(1, epochs, min(20, epochs), dtype=int).tolist())
    sample_eps.add(epochs)

    sig = lambda z: 1.0 / (1.0 + np.exp(-np.clip(z, -25.0, 25.0)))

    for ep in range(1, epochs + 1):
        perm = rng.permutation(len(x_tr))
        for start in range(0, len(x_tr), batch_sz):
            idx = perm[start : start + batch_sz]
            xb, yb = x_tr[idx], y_tr_f[idx]
            h1 = sig(xb @ W1 + b1)
            h2 = sig(h1 @ W2 + b2)
            lg = h2 @ W3 + b3
            pr = sig(lg)
            dl = (pr - yb) / len(xb)
            gW3 = h2.T @ dl
            gb3 = np.sum(dl, axis=0, keepdims=True)
            dh2 = (dl @ W3.T) * h2 * (1.0 - h2)
            gW2 = h1.T @ dh2
            gb2 = np.sum(dh2, axis=0, keepdims=True)
            dh1 = (dh2 @ W2.T) * h1 * (1.0 - h1)
            gW1 = xb.T @ dh1
            gb1 = np.sum(dh1, axis=0, keepdims=True)
            grads = [gW1, gb1, gW2, gb2, gW3, gb3]
            step += 1
            b1c = 1.0 - (0.9 ** step)
            b2c = 1.0 - (0.999 ** step)
            for k in range(6):
                m[k] = 0.9 * m[k] + 0.1 * grads[k]
                v[k] = 0.999 * v[k] + 0.001 * (grads[k] ** 2)
                params[k] -= lr * (m[k] / b1c) / (np.sqrt(v[k] / b2c) + 1e-8)

        if ep in sample_eps:
            def _eval(X, Y):
                h1e = sig(X @ W1 + b1)
                h2e = sig(h1e @ W2 + b2)
                lge = h2e @ W3 + b3
                pre = sig(lge)
                loss = float(np.mean(-Y * np.log(pre + 1e-9) - (1.0 - Y) * np.log(1.0 - pre + 1e-9)))
                acc = float(np.mean((lge > 0.0) == (Y > 0.5)) * 100.0)
                return round(loss, 4), round(acc, 2)

            trl, tra = _eval(x_tr, y_tr_f)
            tel, tea = _eval(x_te, y_te_f)
            history.append({"epoch": ep, "trainLoss": trl, "trainAcc": tra, "valLoss": tel, "valAcc": tea})

    return {
        "num_params": int(sum(p.size for p in params)),
        "final_train_acc": history[-1]["trainAcc"],
        "final_val_acc": history[-1]["valAcc"],
        "final_val_loss": history[-1]["valLoss"],
        "history": history,
    }


@router.post("/quantum-data")
def run_tfq_quantum_data_benchmark(req: TfqQuantumDataRequest):
    t0 = time.perf_counter()
    x_tr_raw, y_tr_raw, x_te_raw, y_te_raw = _load_fashion_mnist_pair(req.class_a, req.class_b)

    x_tr_pca, x_te_pca, explained_var = _truncate_x_pca(x_tr_raw, x_te_raw, req.dataset_dim)
    n_tr = min(req.n_train, len(x_tr_pca))
    n_te = min(req.n_test, len(x_te_pca))
    x_tr_sub = x_tr_pca[:n_tr]
    x_te_sub = x_te_pca[:n_te]
    y_tr_orig = y_tr_raw[:n_tr]
    y_te_orig = y_te_raw[:n_te]

    rng = np.random.default_rng(req.seed)
    n_qubits = req.dataset_dim + 1
    random_rots = rng.uniform(-2.0, 2.0, size=(n_qubits, 3))

    rdm_tr = _compute_pqk_1rdm_batch(x_tr_sub, n_qubits, req.n_trotter, random_rots)
    rdm_te = _compute_pqk_1rdm_batch(x_te_sub, n_qubits, req.n_trotter, random_rots)
    pqk_tr = rdm_tr.reshape(n_tr, n_qubits * 3)
    pqk_te = rdm_te.reshape(n_te, n_qubits * 3)

    all_pqk = np.concatenate([pqk_tr, pqk_te], axis=0)
    all_orig = np.concatenate([x_tr_sub, x_te_sub], axis=0)
    s_pqk, v_pqk, _ = _kernel_spectrum(all_pqk, gamma=1.0)
    s_orig, v_orig, _ = _kernel_spectrum(all_orig, gamma=req.gamma)

    # Geometric difference scaling matrix matching Cell 22
    s_diag = np.diag(np.sqrt(s_pqk))
    s2_diag = np.diag(s_orig / ((s_orig + req.lambdav) ** 2))
    scaling = s_diag @ v_pqk.T @ v_orig @ s2_diag @ v_orig.T @ v_pqk @ s_diag
    eig_vals, eig_vecs = np.linalg.eigh(scaling)
    g_value = float(math.sqrt(max(0.0, float(np.max(eig_vals)))))

    if req.label_mode == "original":
        y_tr_used = y_tr_orig
        y_te_used = y_te_orig
    else:
        dom_vec = eig_vecs[:, -1]
        proj = np.real((v_pqk @ s_diag) @ dom_vec)
        final_y = proj > np.median(proj)
        flip = rng.uniform(size=final_y.shape) > (1.0 - req.label_noise)
        noisy_y = np.logical_xor(final_y, flip)
        y_tr_used = noisy_y[:n_tr]
        y_te_used = noisy_y[n_tr:]

    pqk_res = _train_mlp_sigmoid_bce(pqk_tr, y_tr_used, pqk_te, y_te_used, lr=0.008, epochs=req.epochs, seed=req.seed)
    cl_res = _train_mlp_sigmoid_bce(x_tr_sub, y_tr_used, x_te_sub, y_te_used, lr=0.03, epochs=req.epochs, seed=req.seed + 1)

    return {
        "backend": "python-numpy-real-fashion-mnist",
        "class_a": req.class_a,
        "class_b": req.class_b,
        "dataset_dim": req.dataset_dim,
        "n_qubits": n_qubits,
        "n_train": n_tr,
        "n_test": n_te,
        "n_trotter": req.n_trotter,
        "label_mode": req.label_mode,
        "geometric_difference_g": round(g_value, 3),
        "generalization_gap_pct": round(pqk_res["final_val_acc"] - cl_res["final_val_acc"], 2),
        "pca_explained_variance": np.round(explained_var, 4).tolist(),
        "spectrum_pqk_top12": np.round(s_pqk[-12:][::-1], 4).tolist(),
        "spectrum_orig_top12": np.round(s_orig[-12:][::-1], 4).tolist(),
        "sample_1rdm": np.round(rdm_tr[0], 3).tolist(),
        "pqk_model": pqk_res,
        "classical_model": cl_res,
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 1),
    }
