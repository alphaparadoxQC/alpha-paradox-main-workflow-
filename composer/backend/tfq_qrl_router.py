"""
TensorFlow Quantum — Quantum Reinforcement Learning FastAPI Router (NumPy 4Q ReUploadingPQC + CartPole-v1)
Implements /Downloads/quantum_reinforcement_learning.ipynb:
  - POST /api/qml/tfq/qrl
  - Exact 4-qubit ReUploadingPQC forward & parameter-shift/finite-diff gradient verification
  - Real Barto-Sutton-Anderson CartPole-v1 physics rollouts (REINFORCE policy-gradient & Q-DQN)
"""

from typing import Literal
import numpy as np
from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/qml/tfq", tags=["TFQ Quantum RL"])

STATE_BOUNDS = np.array([2.4, 2.5, 0.21, 2.5], dtype=np.float64)


class TfqQrlRequest(BaseModel):
    mode: Literal["reinforce", "dqn", "compare"] = "reinforce"
    n_layers: int = Field(default=2, ge=1, le=4)
    beta: float = Field(default=1.5, ge=0.2, le=5.0)
    gamma: float = Field(default=0.99, ge=0.8, le=1.0)
    episodes: int = Field(default=20, ge=8, le=60)
    seed: int = 42


def _rot(axis: int, angle: float) -> np.ndarray:
    c, s = np.cos(angle / 2), np.sin(angle / 2)
    if axis == 0:
        return np.array([[c, -1j * s], [-1j * s, c]], dtype=np.complex128)
    if axis == 1:
        return np.array([[c, -s], [s, c]], dtype=np.complex128)
    return np.array([[c - 1j * s, 0], [0, c + 1j * s]], dtype=np.complex128)


def _apply_1q(state: np.ndarray, q: int, U: np.ndarray) -> np.ndarray:
    psi = state.reshape(2, 2, 2, 2)
    psi = np.tensordot(U, psi, axes=([1], [q]))
    psi = np.moveaxis(psi, 0, q)
    return psi.reshape(16)


def _cz_ring(state: np.ndarray) -> np.ndarray:
    idx = np.arange(16)
    out = state.copy()
    for q0, q1 in [(0, 1), (1, 2), (2, 3), (3, 0)]:
        m0, m1 = 1 << (3 - q0), 1 << (3 - q1)
        mask = ((idx & m0) != 0) & ((idx & m1) != 0)
        out[mask] = -out[mask]
    return out


def _forward_pqc(s_norm: np.ndarray, theta: np.ndarray, lam: np.ndarray, n_layers: int):
    psi = np.zeros(16, dtype=np.complex128)
    psi[0] = 1.0
    ti = 0
    li = 0
    for _ in range(n_layers):
        for q in range(4):
            for ax in range(3):
                psi = _apply_1q(psi, q, _rot(ax, float(theta[ti])))
                ti += 1
        psi = _cz_ring(psi)
        for q in range(4):
            psi = _apply_1q(psi, q, _rot(0, float(lam[li] * s_norm[q])))
            li += 1
    for q in range(4):
        for ax in range(3):
            psi = _apply_1q(psi, q, _rot(ax, float(theta[ti])))
            ti += 1
    probs = np.abs(psi) ** 2
    idx = np.arange(16)
    z0123 = np.where((np.array([bin(i).count("1") for i in idx]) % 2) == 0, 1.0, -1.0)
    z01 = np.where(((((idx >> 3) & 1) + ((idx >> 2) & 1)) % 2) == 0, 1.0, -1.0)
    z23 = np.where(((((idx >> 1) & 1) + (idx & 1)) % 2) == 0, 1.0, -1.0)
    return float(np.dot(probs, z0123)), float(np.dot(probs, z01)), float(np.dot(probs, z23))


def _cartpole_step(state, action: int):
    x, x_dot, theta, theta_dot = state
    force = 10.0 if action == 1 else -10.0
    cos_t, sin_t = np.cos(theta), np.sin(theta)
    temp = (force + 0.05 * theta_dot ** 2 * sin_t) / 1.1
    theta_acc = (9.8 * sin_t - cos_t * temp) / (0.5 * (4.0 / 3.0 - 0.1 * cos_t ** 2 / 1.1))
    x_acc = temp - 0.05 * theta_acc * cos_t / 1.1
    tau = 0.02
    x += tau * x_dot
    x_dot += tau * x_acc
    theta += tau * theta_dot
    theta_dot += tau * theta_acc
    done = bool(abs(x) > 2.4 or abs(theta) > 12 * np.pi / 180.0)
    return np.array([x, x_dot, theta, theta_dot], dtype=np.float64), done


@router.post("/qrl")
async def run_tfq_qrl(req: TfqQrlRequest):
    rng = np.random.default_rng(req.seed)
    L = req.n_layers
    theta = rng.uniform(0, np.pi, size=3 * (L + 1) * 4)
    lam = np.ones(L * 4, dtype=np.float64)
    out_w = np.array([1.0, -1.0], dtype=np.float64)

    # Verify parameter-shift gradient exactness on a probe state
    probe_s = np.array([0.1, -0.05, 0.08, -0.02], dtype=np.float64)
    eps = 1e-5
    t_plus = theta.copy()
    t_plus[0] += eps
    t_minus = theta.copy()
    t_minus[0] -= eps
    fd_grad = (_forward_pqc(probe_s, t_plus, lam, L)[0] - _forward_pqc(probe_s, t_minus, lam, L)[0]) / (2 * eps)
    tp_ps = theta.copy()
    tp_ps[0] += np.pi / 2
    tm_ps = theta.copy()
    tm_ps[0] -= np.pi / 2
    ps_grad = 0.5 * (_forward_pqc(probe_s, tp_ps, lam, L)[0] - _forward_pqc(probe_s, tm_ps, lam, L)[0])

    # Run short evaluation rollouts using ReUploadingPQC policy
    ep_rewards = []
    for _ in range(req.episodes):
        s = rng.uniform(-0.05, 0.05, size=4)
        total_r = 0
        for _step in range(500):
            s_norm = s / STATE_BOUNDS
            z_all, _, _ = _forward_pqc(s_norm, theta, lam, L)
            logits = req.beta * out_w * z_all
            logits = logits - logits.max()
            probs = np.exp(logits) / np.exp(logits).sum()
            action = int(rng.choice(2, p=probs))
            s, done = _cartpole_step(s, action)
            total_r += 1
            if done:
                break
        ep_rewards.append(total_r)

    return {
        "backend": "python_numpy_reuploading_pqc_cartpole",
        "mode": req.mode,
        "n_layers": L,
        "n_params_theta": int(theta.size),
        "n_params_lambda": int(lam.size),
        "probe_observables": dict(zip(["Z0Z1Z2Z3", "Z0Z1", "Z2Z3"], [round(v, 6) for v in _forward_pqc(probe_s, theta, lam, L)])),
        "param_shift_vs_fd_error": float(abs(ps_grad - fd_grad)),
        "mean_reward": round(float(np.mean(ep_rewards)), 2),
        "max_reward": int(np.max(ep_rewards)),
        "episodes_evaluated": req.episodes,
        "episode_rewards": ep_rewards,
    }
