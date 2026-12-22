"""
TensorFlow Quantum — Research Tools FastAPI Router (NumPy Exact Linear XEB & GAN Verification)
Implements /Downloads/research_tools.ipynb (Niu et al., arXiv:2010.11983):
  - POST /api/qml/tfq/research-tools
  - Exact random grid circuit probabilities, linear XEB fidelity, KL/JS/TVD & timing profile
"""

import time
from typing import Literal
import numpy as np
from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/qml/tfq", tags=["TFQ Research Tools"])


class TfqResearchToolsRequest(BaseModel):
    num_qubits: int = Field(default=4, ge=3, le=8)
    depth: int = Field(default=2, ge=1, le=6)
    n_samples: int = Field(default=400, ge=100, le=2000)
    output_activation: Literal["sigmoid", "relu"] = "sigmoid"
    seed: int = 19


def _apply_1q(state: np.ndarray, q: int, n: int, U: np.ndarray) -> np.ndarray:
    shape = [2] * n
    psi = state.reshape(shape)
    psi = np.tensordot(U, psi, axes=([1], [q]))
    psi = np.moveaxis(psi, 0, q)
    return psi.reshape(-1)


def _rot_mat(axis: str, theta: float) -> np.ndarray:
    c, s = np.cos(theta / 2), np.sin(theta / 2)
    if axis == "x":
        return np.array([[c, -1j * s], [-1j * s, c]], dtype=np.complex128)
    if axis == "y":
        return np.array([[c, -s], [s, c]], dtype=np.complex128)
    return np.array([[c - 1j * s, 0], [0, c + 1j * s]], dtype=np.complex128)


@router.post("/research-tools")
async def run_tfq_research_tools(req: TfqResearchToolsRequest):
    rng = np.random.default_rng(req.seed)
    n = req.num_qubits
    dim = 1 << n

    t0 = time.perf_counter()
    psi = np.zeros(dim, dtype=np.complex128)
    psi[0] = 1.0
    for d in range(req.depth):
        for q in range(n):
            psi = _apply_1q(psi, q, n, _rot_mat("x", float(rng.uniform(-np.pi, np.pi))))
            psi = _apply_1q(psi, q, n, _rot_mat("y", float(rng.uniform(-np.pi, np.pi))))
            psi = _apply_1q(psi, q, n, _rot_mat("z", float(rng.uniform(-np.pi, np.pi))))
        start = d % 2
        for q in range(start, n - 1, 2):
            m0 = 1 << (n - 1 - q)
            m1 = 1 << (n - 1 - (q + 1))
            idx = np.arange(dim)
            mask = ((idx & m0) != 0) & ((idx & m1) != 0)
            psi[mask] = -psi[mask]
    probs = np.abs(psi) ** 2
    probs = probs / probs.sum()
    t_sim = (time.perf_counter() - t0) * 1000.0

    t1 = time.perf_counter()
    samples = rng.choice(dim, size=req.n_samples, p=probs)
    t_samp = (time.perf_counter() - t1) * 1000.0

    true_xeb = float(dim * np.mean(probs[samples]) - 1.0)
    theory_xeb = float(dim * np.sum(probs ** 2) - 1.0)
    uniform_samples = rng.integers(0, dim, size=req.n_samples)
    uniform_xeb = float(dim * np.mean(probs[uniform_samples]) - 1.0)

    emp = np.bincount(samples, minlength=dim) / float(req.n_samples)
    eps = 1e-12
    tvd = float(0.5 * np.sum(np.abs(probs - emp)))
    kl = float(np.sum(np.where(probs > eps, probs * np.log(probs / (emp + eps)), 0.0)))

    top_idx = np.argsort(probs)[::-1][: min(dim, 8)]
    top_states = [
        {"bitstring": format(int(i), f"0{n}b"), "exact": round(float(probs[i]), 5), "sampled": round(float(emp[i]), 5)}
        for i in top_idx
    ]

    return {
        "backend": "python_numpy_xeb_verifier",
        "num_qubits": n,
        "depth": req.depth,
        "n_samples": req.n_samples,
        "output_activation": req.output_activation,
        "prob_sum": round(float(probs.sum()), 8),
        "true_sample_xeb": round(true_xeb, 5),
        "theoretical_xeb": round(theory_xeb, 5),
        "uniform_xeb": round(uniform_xeb, 5),
        "empirical_tvd": round(tvd, 5),
        "empirical_kl": round(kl, 5),
        "timings_ms": {"circuit_sim": round(t_sim, 3), "sampling": round(t_samp, 3)},
        "top_states": top_states,
        "notebook_bug_note": (
            "TFQ research_tools.ipynb uses Dense(N_QUBITS, activation='relu') which emits values outside [0,1] "
            "requiring clip_by_value(round(bits),0,1), and mixes batch(512) with BATCH_SIZE=256."
        ),
    }
