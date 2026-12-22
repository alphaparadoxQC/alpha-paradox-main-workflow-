"""
TensorFlow Quantum (TFQ) Gradients & Differentiators Backend Router
Implements `gradients.ipynb` with exact 2x2 Density Matrix evolution,
Cirq depolarizing channel (1 - 4p/3), finite-shot binomial sampling,
Forward/Central Difference vs Parameter-Shift vs Adjoint differentiation,
multi-observable additive backpropagation, and sine-curve phase fitting.
"""

from __future__ import annotations

import math
import time
from typing import Literal

import numpy as np
from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/qml/tfq", tags=["TFQ Gradients"])


class TfqGradientsRequest(BaseModel):
    alpha: float = Field(default=0.3, ge=-2.0, le=5.0)
    grid_spacing: float = Field(default=0.01, ge=0.001, le=0.2)
    repetitions: int = Field(default=500, ge=20, le=20000)
    noise_p: float = Field(default=0.01, ge=0.0, le=0.35)
    differentiator: Literal["parameter_shift", "forward_difference", "central_difference", "adjoint"] = "parameter_shift"
    observable_mode: Literal["pauli_x", "pauli_z", "multi_xz"] = "pauli_x"
    target_offset: float = Field(default=0.2, ge=-0.8, le=0.8)
    learning_rate: float = Field(default=0.05, ge=0.005, le=0.25)
    fit_steps: int = Field(default=30, ge=5, le=80)
    seed: int = Field(default=42)


def _density_matrix_y_alpha(alpha: float, noise_p: float) -> np.ndarray:
    """Exact 2x2 density matrix for Y^alpha |0> under Cirq depolarizing noise."""
    half_angle = 0.5 * math.pi * alpha
    psi = np.array([math.cos(half_angle), math.sin(half_angle)], dtype=np.complex128)
    rho_pure = np.outer(psi, np.conj(psi))
    # cirq.depolarize(p): rho -> (1 - 4p/3) rho + (2p/3) I
    damp = max(0.0, 1.0 - (4.0 * noise_p) / 3.0)
    return damp * rho_pure + ((1.0 - damp) * 0.5) * np.eye(2, dtype=np.complex128)


def _exact_expectation(alpha: float, obs: str, noise_p: float) -> float:
    rho = _density_matrix_y_alpha(alpha, noise_p)
    pauli_x = np.array([[0.0, 1.0], [1.0, 0.0]], dtype=np.complex128)
    pauli_z = np.array([[1.0, 0.0], [0.0, -1.0]], dtype=np.complex128)
    if obs == "pauli_x":
        return float(np.real(np.trace(rho @ pauli_x)))
    if obs == "pauli_z":
        return float(np.real(np.trace(rho @ pauli_z)))
    return float(np.real(np.trace(rho @ (pauli_x + pauli_z))))


def _sampled_expectation(alpha: float, obs: str, noise_p: float, repetitions: int, rng: np.random.Generator) -> float:
    if obs == "multi_xz":
        ex = _sampled_expectation(alpha, "pauli_x", noise_p, repetitions, rng)
        ez = _sampled_expectation(alpha, "pauli_z", noise_p, repetitions, rng)
        return ex + ez
    exact = _exact_expectation(alpha, obs, noise_p)
    p_up = max(0.0, min(1.0, 0.5 * (1.0 + exact)))
    k = int(rng.binomial(repetitions, p_up))
    return (2.0 * k) / float(repetitions) - 1.0


def _analytic_derivative(alpha: float, obs: str, noise_p: float) -> float:
    damp = max(0.0, 1.0 - (4.0 * noise_p) / 3.0)
    if obs == "pauli_x":
        return damp * math.pi * math.cos(math.pi * alpha)
    if obs == "pauli_z":
        return -damp * math.pi * math.sin(math.pi * alpha)
    return damp * math.pi * (math.cos(math.pi * alpha) - math.sin(math.pi * alpha))


def _differentiate(
    alpha: float,
    obs: str,
    method: str,
    eps: float,
    sampled: bool,
    noise_p: float,
    repetitions: int,
    rng: np.random.Generator,
) -> float:
    eval_fn = (
        (lambda a: _sampled_expectation(a, obs, noise_p, repetitions, rng))
        if sampled
        else (lambda a: _exact_expectation(a, obs, 0.0))
    )
    if method == "forward_difference":
        return (eval_fn(alpha + eps) - eval_fn(alpha)) / eps
    if method == "central_difference":
        return (eval_fn(alpha + eps) - eval_fn(alpha - eps)) / (2.0 * eps)
    if method == "parameter_shift":
        # Exact TFQ custom differentiator for Y^alpha: (pi/2) * [f(a + 0.5) - f(a - 0.5)]
        return 0.5 * math.pi * (eval_fn(alpha + 0.5) - eval_fn(alpha - 0.5))
    return _analytic_derivative(alpha, obs, noise_p if sampled else 0.0)


@router.post("/gradients")
def run_tfq_gradients_benchmark(req: TfqGradientsRequest):
    t0 = time.perf_counter()
    rng = np.random.default_rng(req.seed)

    # 1. Single-point inspection (Section 1 & 3 & 4)
    analytic_fx = _exact_expectation(req.alpha, req.observable_mode, 0.0)
    noisy_exact_fx = _exact_expectation(req.alpha, req.observable_mode, req.noise_p)
    sampled_fx = _sampled_expectation(req.alpha, req.observable_mode, req.noise_p, req.repetitions, rng)

    analytic_grad = _analytic_derivative(req.alpha, req.observable_mode, 0.0)
    fd_clean_grad = _differentiate(req.alpha, req.observable_mode, "forward_difference", req.grid_spacing, False, 0.0, req.repetitions, rng)
    fd_sampled_grad = _differentiate(req.alpha, req.observable_mode, "forward_difference", req.grid_spacing, True, req.noise_p, req.repetitions, rng)
    cd_sampled_grad = _differentiate(req.alpha, req.observable_mode, "central_difference", req.grid_spacing, True, req.noise_p, req.repetitions, rng)
    ps_sampled_grad = _differentiate(req.alpha, req.observable_mode, "parameter_shift", req.grid_spacing, True, req.noise_p, req.repetitions, rng)

    # Section 3: Multi-observable sum verification
    grad_x = _differentiate(req.alpha, "pauli_x", req.differentiator, req.grid_spacing, True, req.noise_p, req.repetitions, rng)
    grad_z = _differentiate(req.alpha, "pauli_z", req.differentiator, req.grid_spacing, True, req.noise_p, req.repetitions, rng)

    # 2. Curve Sweep alpha in [0, 5] (Section 2 & 4)
    input_pts = np.linspace(0.0, 5.0, 80)
    sweep_curve = []
    fd_sq_errs = []
    ps_sq_errs = []
    for a in input_pts:
        a_f = float(a)
        ex_a = _exact_expectation(a_f, req.observable_mode, 0.0)
        ex_s = _sampled_expectation(a_f, req.observable_mode, req.noise_p, req.repetitions, rng)
        g_true = _analytic_derivative(a_f, req.observable_mode, 0.0)
        g_fd = _differentiate(a_f, req.observable_mode, "forward_difference", req.grid_spacing, True, req.noise_p, req.repetitions, rng)
        g_ps = _differentiate(a_f, req.observable_mode, "parameter_shift", req.grid_spacing, True, req.noise_p, req.repetitions, rng)
        fd_sq_errs.append((g_fd - g_true) ** 2)
        ps_sq_errs.append((g_ps - g_true) ** 2)
        sweep_curve.append({
            "x": round(a_f, 3),
            "analyticFx": round(ex_a, 4),
            "sampledFx": round(ex_s, 4),
            "analyticGrad": round(g_true, 4),
            "sampledFdGrad": round(g_fd, 4),
            "sampledPsGrad": round(g_ps, 4),
        })

    # 3. Section 5: Sine Curve Offset Optimization (sin(pi * (x + offset)))
    x_fit = np.linspace(0.0, 2.0, 20)
    targets = np.sin(math.pi * (x_fit + req.target_offset))
    phi = 0.0
    initial_preds = [round(math.sin(math.pi * float(xv)), 4) for xv in x_fit]
    losses = []
    for _ in range(req.fit_steps):
        preds = np.array([_exact_expectation(float(xv) + phi, "pauli_x", 0.0) for xv in x_fit])
        mse = float(np.mean((preds - targets) ** 2))
        losses.append(round(mse, 6))
        # Backprop dL/dphi = (2/N) sum (pred - target) * d<X>/dphi
        grad_phi = 0.0
        for xv, pred, tgt in zip(x_fit, preds, targets):
            d_exp = _differentiate(
                float(xv) + phi,
                "pauli_x",
                req.differentiator,
                req.grid_spacing,
                False,
                0.0,
                req.repetitions,
                rng,
            )
            grad_phi += 2.0 * (float(pred) - float(tgt)) * d_exp / len(x_fit)
        phi -= req.learning_rate * grad_phi

    final_preds = [round(_exact_expectation(float(xv) + phi, "pauli_x", 0.0), 4) for xv in x_fit]
    final_mse = float(np.mean((np.array(final_preds) - targets) ** 2))

    return {
        "backend": "python-cirq-density-matrix-2x2",
        "alpha": req.alpha,
        "observable_mode": req.observable_mode,
        "differentiator": req.differentiator,
        "single_point": {
            "analytic_fx": round(analytic_fx, 5),
            "noisy_exact_fx": round(noisy_exact_fx, 5),
            "sampled_fx": round(sampled_fx, 5),
            "analytic_grad": round(analytic_grad, 5),
            "fd_clean_grad": round(fd_clean_grad, 5),
            "fd_sampled_grad": round(fd_sampled_grad, 5),
            "cd_sampled_grad": round(cd_sampled_grad, 5),
            "ps_sampled_grad": round(ps_sampled_grad, 5),
            "multi_obs_x_grad": round(grad_x, 5),
            "multi_obs_z_grad": round(grad_z, 5),
            "multi_obs_sum_grad": round(grad_x + grad_z, 5),
        },
        "fd_rmse": round(math.sqrt(float(np.mean(fd_sq_errs))), 4),
        "ps_rmse": round(math.sqrt(float(np.mean(ps_sq_errs))), 4),
        "sweep_curve": sweep_curve,
        "sine_fit": {
            "target_offset": req.target_offset,
            "fitted_offset": round(phi, 5),
            "initial_loss": losses[0],
            "final_loss": round(final_mse, 8),
            "losses": losses,
            "x": [round(float(xv), 3) for xv in x_fit],
            "targets": [round(float(t), 4) for t in targets],
            "initial_predictions": initial_preds,
            "final_predictions": final_preds,
        },
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
