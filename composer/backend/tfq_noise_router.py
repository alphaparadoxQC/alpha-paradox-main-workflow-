"""
TensorFlow Quantum — Noise Modeling FastAPI Router (NumPy Exact Density-Matrix Kraus Engine)
Implements /Downloads/noise.ipynb server-side verification:
  - POST /api/qml/tfq/noise
  - Supports depolarize, bit_flip, phase_flip, amplitude_damp, phase_damp
  - Exact Kraus evolution rho -> sum_k K_k rho K_k^dag, fidelity, purity, trace, observables
"""

from typing import Literal
import numpy as np
from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/qml/tfq", tags=["TFQ Noise"])


class TfqNoiseRequest(BaseModel):
    num_qubits: int = Field(default=2, ge=2, le=4)
    channel: Literal["depolarize", "bit_flip", "phase_flip", "amplitude_damp", "phase_damp"] = "depolarize"
    noise_p: float = Field(default=0.5, ge=0.0, le=1.0)
    circuit_type: Literal["x_flip", "bell_ghz", "superposition", "rx_ry"] = "x_flip"
    repetitions: int = Field(default=1000, ge=20, le=4000)


def _single_qubit_kraus(channel: str, p: float):
    pc = float(np.clip(p, 0.0, 1.0))
    I2 = np.eye(2, dtype=np.complex128)
    X = np.array([[0, 1], [1, 0]], dtype=np.complex128)
    Y = np.array([[0, -1j], [1j, 0]], dtype=np.complex128)
    Z = np.array([[1, 0], [0, -1]], dtype=np.complex128)
    if channel == "bit_flip":
        return [np.sqrt(1 - pc) * I2, np.sqrt(pc) * X]
    if channel == "phase_flip":
        return [np.sqrt(1 - pc) * I2, np.sqrt(pc) * Z]
    if channel == "amplitude_damp":
        return [
            np.array([[1, 0], [0, np.sqrt(1 - pc)]], dtype=np.complex128),
            np.array([[0, np.sqrt(pc)], [0, 0]], dtype=np.complex128),
        ]
    if channel == "phase_damp":
        return [
            np.array([[1, 0], [0, np.sqrt(1 - pc)]], dtype=np.complex128),
            np.array([[0, 0], [0, np.sqrt(pc)]], dtype=np.complex128),
        ]
    return [np.sqrt(1 - pc) * I2, np.sqrt(pc / 3) * X, np.sqrt(pc / 3) * Y, np.sqrt(pc / 3) * Z]


def _embed_1q(op: np.ndarray, q: int, n: int) -> np.ndarray:
    mats = [np.eye(2, dtype=np.complex128) for _ in range(n)]
    mats[q] = op
    out = mats[0]
    for m in mats[1:]:
        out = np.kron(out, m)
    return out


def _embed_cnot(ctrl: int, targ: int, n: int) -> np.ndarray:
    dim = 1 << n
    c_bit = 1 << (n - 1 - ctrl)
    t_bit = 1 << (n - 1 - targ)
    U = np.zeros((dim, dim), dtype=np.complex128)
    for i in range(dim):
        j = (i ^ t_bit) if (i & c_bit) else i
        U[j, i] = 1.0
    return U


def _apply_kraus(rho: np.ndarray, q: int, n: int, kraus):
    acc = np.zeros_like(rho)
    for K in kraus:
        Ke = _embed_1q(K, q, n)
        acc += Ke @ rho @ Ke.conj().T
    return acc


def _rx(theta: float) -> np.ndarray:
    c, s = np.cos(theta / 2), np.sin(theta / 2)
    return np.array([[c, -1j * s], [-1j * s, c]], dtype=np.complex128)


def _ry(theta: float) -> np.ndarray:
    c, s = np.cos(theta / 2), np.sin(theta / 2)
    return np.array([[c, -s], [s, c]], dtype=np.complex128)


@router.post("/noise")
async def run_tfq_noise(req: TfqNoiseRequest):
    n = req.num_qubits
    dim = 1 << n
    kraus = _single_qubit_kraus(req.channel, req.noise_p)

    X = np.array([[0, 1], [1, 0]], dtype=np.complex128)
    H = np.array([[1, 1], [1, -1]], dtype=np.complex128) / np.sqrt(2)
    Z = np.array([[1, 0], [0, -1]], dtype=np.complex128)

    ops = []
    if req.circuit_type == "x_flip":
        ops = [("1q", q, X) for q in range(n)]
    elif req.circuit_type == "bell_ghz":
        ops = [("1q", 0, H)] + [("cnot", q, q + 1) for q in range(n - 1)]
    elif req.circuit_type == "superposition":
        ops = [("1q", q, H) for q in range(n)] + [("cnot", q, q + 1) for q in range(n - 1)] + [("1q", q, _ry(0.65)) for q in range(n)]
    else:
        ops = [("1q", 0, _rx(np.pi / 2))]
        if n > 1:
            ops.append(("1q", 1, _rx(np.pi / 2)))
            ops.append(("cnot", 0, 1))
        for q in range(2, n):
            ops.append(("1q", q, _rx(np.pi / 2)))

    ideal = np.zeros((dim, dim), dtype=np.complex128)
    ideal[0, 0] = 1.0
    noisy = ideal.copy()

    for kind, a, b in ops:
        if kind == "1q":
            U = _embed_1q(b, a, n)
            ideal = U @ ideal @ U.conj().T
            noisy = U @ noisy @ U.conj().T
            noisy = _apply_kraus(noisy, a, n, kraus)
        else:
            U = _embed_cnot(a, b, n)
            ideal = U @ ideal @ U.conj().T
            noisy = U @ noisy @ U.conj().T
            noisy = _apply_kraus(noisy, a, n, kraus)
            noisy = _apply_kraus(noisy, b, n, kraus)

    purity = float(np.real(np.trace(noisy @ noisy)))
    fidelity = float(np.real(np.trace(ideal @ noisy)))
    trace_val = float(np.real(np.trace(noisy)))
    diag_ideal = [float(np.real(ideal[i, i])) for i in range(dim)]
    diag_noisy = [float(np.real(noisy[i, i])) for i in range(dim)]

    X0 = _embed_1q(X, 0, n)
    Z0 = _embed_1q(Z, 0, n)
    Z0Z1 = _embed_1q(Z, 0, n) @ _embed_1q(Z, 1, n)

    return {
        "backend": "python_numpy_exact_kraus",
        "num_qubits": n,
        "channel": req.channel,
        "noise_p": req.noise_p,
        "trace": round(trace_val, 8),
        "purity": round(purity, 6),
        "fidelity": round(fidelity, 6),
        "ideal_diag": [round(v, 6) for v in diag_ideal],
        "noisy_diag": [round(v, 6) for v in diag_noisy],
        "observables": {
            "X0": {"ideal": round(float(np.real(np.trace(X0 @ ideal))), 6), "noisy": round(float(np.real(np.trace(X0 @ noisy))), 6)},
            "Z0": {"ideal": round(float(np.real(np.trace(Z0 @ ideal))), 6), "noisy": round(float(np.real(np.trace(Z0 @ noisy))), 6)},
            "Z0Z1": {"ideal": round(float(np.real(np.trace(Z0Z1 @ ideal))), 6), "noisy": round(float(np.real(np.trace(Z0Z1 @ noisy))), 6)},
        },
    }
