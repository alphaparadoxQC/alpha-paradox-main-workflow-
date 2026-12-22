"""
TensorFlow Quantum — Barren Plateaus Backend Router (FastAPI + Vectorized NumPy)
Exact statevector simulation up to n = 12 qubits matching /Downloads/barren_plateaus.ipynb:
  - McClean et al. (arXiv:1803.11173): generate_random_qnn (Ry(pi/4) + random {Rx, Ry, Rz} + CZ ladder)
  - Grant et al. (arXiv:1903.05076): generate_identity_qnn (U_k · U_k^dagger identity blocks)
  - Cerezo et al. (Nature Comm 2021): observable toggle (zz | z0 | local_cost | global_zero)
  - Reports BOTH std (matching TFQ's misnamed reduce_std variable) AND variance!
"""

import time
import math
from typing import Literal
import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/qml/tfq", tags=["tfq-barren-plateaus"])


class BarrenPlateausRequest(BaseModel):
    max_qubits: int = Field(default=10, ge=2, le=12)
    depth: int = Field(default=20, ge=1, le=50)
    block_depth: int = Field(default=4, ge=1, le=12)
    total_blocks: int = Field(default=3, ge=1, le=6)
    trials: int = Field(default=60, ge=4, le=200)
    observable: Literal["zz", "z0", "local_cost", "global_zero"] = "zz"
    mode: Literal["compare", "random", "identity"] = "compare"
    exact_identity_init: bool = True
    seed: int = 2026


def _apply_single_qubit_gate(psi: np.ndarray, q: int, n: int, u: np.ndarray) -> np.ndarray:
    """Apply 2x2 unitary u to qubit q of statevector psi (shape 2^n, complex128)."""
    psi_t = psi.reshape(1 << q, 2, 1 << (n - 1 - q))
    out = np.einsum("ab,ibj->iaj", u, psi_t)
    return out.reshape(1 << n)


def _rot_matrix(axis: int, angle: float) -> np.ndarray:
    c = math.cos(0.5 * angle)
    s = math.sin(0.5 * angle)
    if axis == 0:  # Rx
        return np.array([[c, -1j * s], [-1j * s, c]], dtype=np.complex128)
    if axis == 1:  # Ry
        return np.array([[c, -s], [s, c]], dtype=np.complex128)
    # Rz
    return np.array([[c - 1j * s, 0.0], [0.0, c + 1j * s]], dtype=np.complex128)


def _build_cz_ladder_mask(n: int) -> np.ndarray:
    """Precompute diagonal phase sign (+1/-1) for CZ linear ladder on n qubits."""
    dim = 1 << n
    idx = np.arange(dim, dtype=np.int64)
    parity = np.zeros(dim, dtype=np.int64)
    for q in range(n - 1):
        b0 = (idx >> (n - 1 - q)) & 1
        b1 = (idx >> (n - 1 - (q + 1))) & 1
        parity ^= (b0 & b1)
    return np.where(parity == 1, -1.0, 1.0)


def _measure_observable(psi: np.ndarray, n: int, observable: str) -> float:
    probs = (psi.real * psi.real + psi.imag * psi.imag)
    if observable == "global_zero":
        return float(1.0 - probs[0])
    dim = 1 << n
    idx = np.arange(dim, dtype=np.int64)
    if observable == "z0":
        z0 = np.where(((idx >> (n - 1)) & 1) == 1, -1.0, 1.0)
        return float(np.dot(z0, probs))
    if observable == "local_cost":
        total_z = 0.0
        for q in range(n):
            zq = np.where(((idx >> (n - 1 - q)) & 1) == 1, -1.0, 1.0)
            total_z += float(np.dot(zq, probs))
        return float(1.0 - total_z / n)
    # Default: Z_0 * Z_1
    b0 = (idx >> (n - 1)) & 1
    b1 = (idx >> (n - 2)) & 1
    zz = np.where((b0 ^ b1) == 1, -1.0, 1.0)
    return float(np.dot(zz, probs))


def _eval_random_qnn_grad(n: int, depth: int, cz_mask: np.ndarray, rng: np.random.Generator, observable: str) -> float:
    axes = rng.integers(0, 3, size=(depth, n))
    angles = rng.uniform(0.0, 2.0 * math.pi, size=(depth, n))
    ry_init = _rot_matrix(1, math.pi / 4.0)
    theta0 = float(angles[0, 0])
    shift = math.pi / 2.0

    def run(th: float) -> float:
        psi = np.zeros(1 << n, dtype=np.complex128)
        psi[0] = 1.0
        for q in range(n):
            psi = _apply_single_qubit_gate(psi, q, n, ry_init)
        for d in range(depth):
            for q in range(n):
                ang = th if (d == 0 and q == 0) else float(angles[d, q])
                psi = _apply_single_qubit_gate(psi, q, n, _rot_matrix(int(axes[d, q]), ang))
            psi = psi * cz_mask
        return _measure_observable(psi, n, observable)

    return 0.5 * (run(theta0 + shift) - run(theta0 - shift))


def _eval_identity_qnn_grad(
    n: int,
    block_depth: int,
    total_blocks: int,
    cz_mask: np.ndarray,
    rng: np.random.Generator,
    observable: str,
    exact_identity_init: bool,
) -> float:
    blocks_axes = [rng.integers(0, 3, size=(block_depth, n)) for _ in range(total_blocks)]
    blocks_angles = [rng.uniform(0.0, 2.0 * math.pi, size=(block_depth, n)) for _ in range(total_blocks)]
    ry_init = _rot_matrix(1, math.pi / 4.0)
    theta0 = float(blocks_angles[0][0, 0])
    theta_inv = theta0 if exact_identity_init else float(rng.uniform(0.0, 2.0 * math.pi))
    shift = math.pi / 2.0

    def run(th: float) -> float:
        psi = np.zeros(1 << n, dtype=np.complex128)
        psi[0] = 1.0
        for q in range(n):
            psi = _apply_single_qubit_gate(psi, q, n, ry_init)
        for b in range(total_blocks):
            ax = blocks_axes[b]
            an = blocks_angles[b]
            # Forward U_b
            for d in range(block_depth):
                for q in range(n):
                    ang = th if (b == 0 and d == 0 and q == 0) else float(an[d, q])
                    psi = _apply_single_qubit_gate(psi, q, n, _rot_matrix(int(ax[d, q]), ang))
                psi = psi * cz_mask
            # Inverse U_b^dagger
            for d in range(block_depth - 1, -1, -1):
                psi = psi * cz_mask
                for q in range(n - 1, -1, -1):
                    ang = -theta_inv if (b == 0 and d == 0 and q == 0) else -float(an[d, q])
                    psi = _apply_single_qubit_gate(psi, q, n, _rot_matrix(int(ax[d, q]), ang))
        return _measure_observable(psi, n, observable)

    return 0.5 * (run(theta0 + shift) - run(theta0 - shift))


@router.post("/barren-plateaus")
def run_barren_plateaus(req: BarrenPlateausRequest):
    t0 = time.perf_counter()
    try:
        qubit_list = [q for q in (2, 4, 6, 8, 10, 12) if q <= req.max_qubits]
        scaling = []
        for n in qubit_list:
            # Cap expensive large-n trials gracefully for interactive latency
            eff_trials = req.trials if n <= 8 else (min(req.trials, 24) if n == 10 else min(req.trials, 10))
            rng = np.random.default_rng(req.seed + n * 97)
            cz_mask = _build_cz_ladder_mask(n)

            r_grads = []
            i_grads = []
            for _ in range(eff_trials):
                if req.mode in ("compare", "random"):
                    r_grads.append(_eval_random_qnn_grad(n, req.depth, cz_mask, rng, req.observable))
                if req.mode in ("compare", "identity"):
                    i_grads.append(
                        _eval_identity_qnn_grad(
                            n, req.block_depth, req.total_blocks, cz_mask, rng, req.observable, req.exact_identity_init
                        )
                    )

            r_arr = np.array(r_grads, dtype=np.float64) if r_grads else np.zeros(1)
            i_arr = np.array(i_grads, dtype=np.float64) if i_grads else np.zeros(1)
            r_var = float(np.var(r_arr)) if r_grads else 0.0
            i_var = float(np.var(i_arr)) if i_grads else 0.0
            r_std = float(np.std(r_arr)) if r_grads else 0.0
            i_std = float(np.std(i_arr)) if i_grads else 0.0

            scaling.append({
                "qubits": n,
                "hilbertDim": 1 << n,
                "trials": eff_trials,
                "randomVariance": r_var,
                "randomStd": r_std,
                "randomMean": float(np.mean(r_arr)) if r_grads else 0.0,
                "identityVariance": i_var,
                "identityStd": i_std,
                "identityMean": float(np.mean(i_arr)) if i_grads else 0.0,
                "varianceRatio": round(i_var / r_var, 2) if (r_var > 1e-15 and req.mode == "compare") else None,
                "stdRatio": round(i_std / r_std, 2) if (r_std > 1e-15 and req.mode == "compare") else None,
            })

        return {
            "backend": "python-numpy-exact-statevector",
            "config": req.model_dump(),
            "scaling": scaling,
            "notebookBugNote": (
                "TFQ barren_plateaus.ipynb Cell 6 calls tf.math.reduce_std(grads, axis=0) "
                "and names it 'grad_var' (std ~ 2^(-n/2), not variance ~ 2^(-n))."
            ),
            "runtimeMs": round((time.perf_counter() - t0) * 1000.0, 1),
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Barren plateaus simulation failed: {exc}")
