"""Clean-room Advanced QAOA Engine (math concepts from Farhi 2014, Zhou et al. PRX 2020, Spall 1998).

Note: Independently implemented using pure NumPy/SciPy for Alpha Paradox Quantum Finance Lab.
No GPL-3.0 code is copied. Supports:
  - Properly normalized exact diagonal cost-unitary phase separation exp(-i * gamma * E_eff(x))
    where E_eff = (E - min(E)) / scale lies strictly in [0, 4.0], keeping gamma in [0, pi]
    and beta in [0, pi/2] (principal physical QAOA period — no -4*pi identity traps!)
  - Matching Walsh-Hadamard Ising projection (h_eff, J_eff) scaled identically for OpenQASM 2.0 export
  - Initialization strategies: 'linear_ramp', 'interp' (recursive p-1 -> p), 'warm_start', 'random'
  - Classical optimizers: 'COBYLA', 'SPSA' (shot-noise tolerant), 'SLSQP' (noiseless statevector only)
  - Optional shot-based multinomial sampling & exact monotonic-tracked convergence trace
  - Genuine barrier-separated OpenQASM 2.0 circuit builders for QAOA Ising and TwoLocal Ry-CZ VQE
"""

from __future__ import annotations

import math
from typing import Any, Optional

import numpy as np
from scipy.optimize import minimize


def _wrap_angle(theta: float) -> float:
    """Wrap any rotation angle cleanly into (-pi, pi]."""
    w = (float(theta) + math.pi) % (2.0 * math.pi) - math.pi
    return math.pi if w <= -math.pi else w


def normalize_energies(energies: np.ndarray, target_span: float = 4.0) -> tuple[np.ndarray, float, float]:
    """Shift and scale energies strictly into [0, target_span] so gamma in [0, pi] never aliases."""
    e = np.asarray(energies, dtype=np.float64)
    e_min = float(np.min(e))
    e_shifted = e - e_min
    e_span = float(np.max(e_shifted))
    if e_span <= 1e-9:
        return np.zeros_like(e_shifted), e_min, 1.0
    scale = e_span / float(target_span)
    return e_shifted / scale, e_min, scale


def walsh_ising_projection(n: int, energies_eff: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Exact 1-body (h) and 2-body (J) Walsh-Hadamard Ising projection of E_eff."""
    idx = np.arange(1 << n)
    z = np.array([1.0 - 2.0 * ((idx >> q) & 1) for q in range(n)], dtype=np.float64)
    inv_n = 1.0 / float(1 << n)
    h = np.array([float(np.dot(energies_eff, z[q]) * inv_n) for q in range(n)], dtype=np.float64)
    J = np.zeros((n, n), dtype=np.float64)
    for i in range(n):
        for j in range(i + 1, n):
            J[i, j] = float(np.dot(energies_eff, z[i] * z[j]) * inv_n)
    return h, J


def _apply_rx_fast(sv: np.ndarray, theta: float, q: int, n: int) -> np.ndarray:
    c = math.cos(theta * 0.5)
    s = -1j * math.sin(theta * 0.5)
    step = 1 << q
    size = 1 << n
    out = np.empty(size, dtype=np.complex128)
    for i in range(0, size, step << 1):
        a = sv[i : i + step]
        b = sv[i + step : i + (step << 1)]
        out[i : i + step] = c * a + s * b
        out[i + step : i + (step << 1)] = s * a + c * b
    return out


def qaoa_statevector_exact(
    n: int,
    energies: np.ndarray,
    gammas: np.ndarray,
    betas: np.ndarray,
    init_probs: Optional[np.ndarray] = None,
) -> np.ndarray:
    """Apply exact QAOA circuit: U_M(beta_l) exp(-i gamma_l H_C_eff) on normalized diagonal energies."""
    size = 1 << n
    e_eff, _, _ = normalize_energies(energies)
    if init_probs is not None:
        sv = np.sqrt(np.clip(init_probs, 1e-6, 1.0)).astype(np.complex128)
        sv /= np.linalg.norm(sv)
    else:
        sv = np.full(size, 1.0 / math.sqrt(size), dtype=np.complex128)
    for g, b in zip(gammas, betas):
        sv = sv * np.exp(-1j * float(g) * e_eff)
        for q in range(n):
            sv = _apply_rx_fast(sv, 2.0 * float(b), q, n)
    return sv


def _linear_ramp_angles(p: int, total_gamma: float = math.pi * 0.55) -> tuple[np.ndarray, np.ndarray]:
    layers = np.arange(1, p + 1, dtype=np.float64)
    gammas = (layers / p) * total_gamma
    betas = (1.0 - layers / (p + 1.0)) * (math.pi * 0.35)
    return gammas, betas


def _interp_angles(prev_g: np.ndarray, prev_b: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Zhou et al. (PRX 10, 021067, 2020) linear interpolation from depth p to p+1."""
    p = len(prev_g)
    g_pad = np.concatenate([[0.0], prev_g, [0.0]])
    b_pad = np.concatenate([[0.0], prev_b, [0.0]])
    new_g = np.zeros(p + 1, dtype=np.float64)
    new_b = np.zeros(p + 1, dtype=np.float64)
    for i in range(1, p + 2):
        w = (i - 1.0) / p if p > 0 else 0.0
        new_g[i - 1] = np.clip(w * g_pad[i - 1] + (1.0 - w) * g_pad[i], 0.0, math.pi)
        new_b[i - 1] = np.clip(w * b_pad[i - 1] + (1.0 - w) * b_pad[i], 0.0, math.pi * 0.5)
    return new_g, new_b


def _clip_params(theta: np.ndarray, p: int) -> np.ndarray:
    out = theta.astype(np.float64).copy()
    out[:p] = np.clip(out[:p], 0.0, math.pi)
    out[p:] = np.clip(out[p:], 0.0, math.pi * 0.5)
    return out


def _spsa_minimize(cost_fn, x0: np.ndarray, p: int, maxiter: int = 55, seed: int = 42, a0: float = 0.22, c0: float = 0.10) -> tuple[np.ndarray, list[float]]:
    rng = np.random.default_rng(seed)
    x = _clip_params(x0, p)
    best_x = x.copy()
    best_f = float(cost_fn(x))
    trace = [round(best_f, 5)]
    alpha_exp, gamma_exp = 0.602, 0.101
    for k in range(maxiter):
        ak = a0 / ((k + 4.0) ** alpha_exp)
        ck = c0 / ((k + 1.0) ** gamma_exp)
        delta = rng.choice([-1.0, 1.0], size=len(x))
        fp = float(cost_fn(_clip_params(x + ck * delta, p)))
        fm = float(cost_fn(_clip_params(x - ck * delta, p)))
        grad = (fp - fm) / (2.0 * ck) * delta
        x = _clip_params(x - ak * grad, p)
        fx = float(cost_fn(x))
        if fx < best_f:
            best_f = fx
            best_x = x.copy()
        if k % max(1, maxiter // 12) == 0 or k == maxiter - 1:
            trace.append(round(best_f, 5))
    return best_x, trace


def solve_qaoa_advanced(
    n: int,
    energies: np.ndarray,
    reps: int = 2,
    init_strategy: str = "linear_ramp",
    optimizer: str = "COBYLA",
    shots: int = 0,
    init_probs: Optional[np.ndarray] = None,
    seed: int = 42,
    maxiter: int = 90,
) -> dict[str, Any]:
    """Run exact-cost QAOA with normalized energies, physical bounds, depth, init, and optimizer."""
    p = max(1, min(int(reps), 4))
    strat = (init_strategy or "linear_ramp").lower()
    opt_name = (optimizer or "COBYLA").upper()
    rng = np.random.default_rng(seed)

    e_eff, _, e_scale = normalize_energies(energies)
    h_eff, J_eff = walsh_ising_projection(n, e_eff)

    # Guard: SLSQP is noiseless statevector only — switch cleanly to SPSA if shots > 0
    optimizer_note = ""
    if opt_name == "SLSQP" and shots and shots > 0:
        optimizer_note = "SLSQP requires noiseless statevector; switched to SPSA for shot-based simulation."
        opt_name = "SPSA"
    elif opt_name == "SLSQP":
        optimizer_note = "Noiseless statevector only (finite-difference gradient)."

    use_init_probs = init_probs if strat == "warm_start" else None
    trace: list[float] = []

    def _eval_energy_p(th: np.ndarray, cur_p: int, noisy: bool = False) -> float:
        th_c = _clip_params(th, cur_p)
        sv = qaoa_statevector_exact(n, energies, th_c[:cur_p], th_c[cur_p:], init_probs=use_init_probs)
        pr = np.abs(sv) ** 2
        if noisy and shots and shots > 0:
            pr = rng.multinomial(int(shots), pr / pr.sum()) / float(shots)
        return float(pr @ energies)

    def _run_opt_at_depth(cur_p: int, theta0: np.ndarray, local_maxiter: int) -> tuple[np.ndarray, list[float]]:
        th0 = _clip_params(theta0, cur_p)
        best_seen = [float("inf")]
        raw_trace: list[float] = []

        def _f(th: np.ndarray) -> float:
            val = _eval_energy_p(th, cur_p, noisy=False)
            if val < best_seen[0]:
                best_seen[0] = val
            raw_trace.append(round(best_seen[0], 5))
            return val

        bounds = [(0.0, math.pi)] * cur_p + [(0.0, math.pi * 0.5)] * cur_p
        if opt_name == "SPSA":
            best_x, spsa_tr = _spsa_minimize(
                lambda th: _eval_energy_p(th, cur_p, noisy=bool(shots and shots > 0)),
                th0,
                cur_p,
                maxiter=min(local_maxiter, 55),
                seed=seed + cur_p,
            )
            return best_x, spsa_tr
        if opt_name == "SLSQP":
            res = minimize(_f, th0, method="SLSQP", bounds=bounds, options={"maxiter": min(local_maxiter, 45), "ftol": 1e-6})
            bx = _clip_params(res.x, cur_p)
        else:
            # Enforce physical principal bounds cleanly inside COBYLA via constraints
            cons = []
            for idx_g in range(cur_p):
                cons.append({"type": "ineq", "fun": lambda x, i=idx_g: x[i]})
                cons.append({"type": "ineq", "fun": lambda x, i=idx_g: math.pi - x[i]})
            for idx_b in range(cur_p, 2 * cur_p):
                cons.append({"type": "ineq", "fun": lambda x, i=idx_b: x[i]})
                cons.append({"type": "ineq", "fun": lambda x, i=idx_b: math.pi * 0.5 - x[i]})
            res = minimize(_f, th0, method="COBYLA", constraints=cons, options={"maxiter": local_maxiter})
            bx = _clip_params(res.x, cur_p)
        if not raw_trace:
            raw_trace.append(round(_eval_energy_p(bx, cur_p, False), 5))
        # Downsample cleanly to <= 14 points preserving start & end
        if len(raw_trace) > 14:
            idxs = np.linspace(0, len(raw_trace) - 1, 14, dtype=int)
            out_tr = [raw_trace[int(i)] for i in idxs]
        else:
            out_tr = raw_trace
        return bx, out_tr

    if strat == "interp" and p >= 2:
        g_cur, b_cur = _linear_ramp_angles(1)
        th1, tr1 = _run_opt_at_depth(1, np.concatenate([g_cur, b_cur]), max(30, maxiter // 2))
        trace.extend(tr1[:4])
        g_cur, b_cur = th1[:1], th1[1:]
        for depth in range(2, p + 1):
            g_cur, b_cur = _interp_angles(g_cur, b_cur)
            th_d, tr_d = _run_opt_at_depth(depth, np.concatenate([g_cur, b_cur]), maxiter if depth == p else max(30, maxiter // 2))
            g_cur, b_cur = th_d[:depth], th_d[depth:]
            trace.extend(tr_d[-6:])
        best_theta = np.concatenate([g_cur, b_cur])
    elif strat == "random":
        g0 = rng.uniform(0.15, math.pi * 0.9, size=p)
        b0 = rng.uniform(0.08, math.pi * 0.45, size=p)
        best_theta, trace = _run_opt_at_depth(p, np.concatenate([g0, b0]), maxiter)
    else:
        g0, b0 = _linear_ramp_angles(p)
        best_theta, trace = _run_opt_at_depth(p, np.concatenate([g0, b0]), maxiter)

    best_theta = _clip_params(best_theta, p)
    gammas = [round(float(v), 4) for v in best_theta[:p]]
    betas = [round(float(v), 4) for v in best_theta[p:]]
    sv_final = qaoa_statevector_exact(n, energies, best_theta[:p], best_theta[p:], init_probs=use_init_probs)
    exact_probs = np.abs(sv_final) ** 2
    if shots and shots > 0:
        sampled_probs = rng.multinomial(int(shots), exact_probs / exact_probs.sum()) / float(shots)
        provenance = f"QUANTUM (SIMULATED) · Shot-based ({int(shots)} shots)"
    else:
        sampled_probs = exact_probs
        provenance = "QUANTUM (SIMULATED) · Statevector (noiseless)"

    return {
        "probs": sampled_probs,
        "exact_probs": exact_probs,
        "gammas": gammas,
        "betas": betas,
        "h_eff": h_eff,
        "J_eff": J_eff,
        "energy_scale": round(float(e_scale), 5),
        "reps": p,
        "init_strategy": strat,
        "optimizer": opt_name,
        "optimizer_note": optimizer_note,
        "expected_energy": round(float(sampled_probs @ energies), 5),
        "convergence_trace": trace,
        "quantum_provenance": provenance,
    }


def export_ising_qaoa_qasm(
    n: int,
    h: np.ndarray,
    J: np.ndarray,
    gammas: list[float],
    betas: list[float],
    angle_cutoff: float = 1e-3,
    prune_zz_tol: float = 1e-3,
) -> str:
    """Export genuine, layer-barrier-separated QAOA Ising OpenQASM 2.0 circuit.

    All rotation angles are wrapped cleanly to (-pi, pi], and negligible terms are pruned.
    """
    regs = ", ".join(f"q[{q}]" for q in range(n))
    lines = ["OPENQASM 2.0;", 'include "qelib1.inc";', f"qreg q[{n}];", f"creg c[{n}];"]
    for q in range(n):
        lines.append(f"h q[{q}];")
    for g, b in zip(gammas, betas):
        lines.append(f"barrier {regs};")
        for q in range(n):
            ang = _wrap_angle(2.0 * float(g) * float(h[q]))
            if abs(ang) > angle_cutoff:
                lines.append(f"rz({ang:.4f}) q[{q}];")
        for i in range(n):
            for j in range(i + 1, n):
                ang = _wrap_angle(2.0 * float(g) * float(J[i, j]))
                if abs(float(J[i, j])) > prune_zz_tol and abs(ang) > angle_cutoff:
                    lines.append(f"cx q[{i}],q[{j}];")
                    lines.append(f"rz({ang:.4f}) q[{j}];")
                    lines.append(f"cx q[{i}],q[{j}];")
        lines.append(f"barrier {regs};")
        ang_b = _wrap_angle(2.0 * float(b))
        for q in range(n):
            lines.append(f"rx({ang_b:.4f}) q[{q}];")
    lines.append(f"barrier {regs};")
    for q in range(n):
        lines.append(f"measure q[{q}] -> c[{q}];")
    return "\n".join(lines)


def export_twolocal_vqe_qasm(n: int, params: np.ndarray, reps: int = 2) -> str:
    """Export genuine TwoLocal('ry', 'cz', entanglement='full') OpenQASM 2.0 circuit."""
    regs = ", ".join(f"q[{q}]" for q in range(n))
    lines = ["OPENQASM 2.0;", 'include "qelib1.inc";', f"qreg q[{n}];", f"creg c[{n}];"]
    p_idx = 0
    for layer in range(reps + 1):
        for q in range(n):
            lines.append(f"ry({_wrap_angle(float(params[p_idx])):.4f}) q[{q}];")
            p_idx += 1
        if layer < reps:
            lines.append(f"barrier {regs};")
            for i in range(n):
                for j in range(i + 1, n):
                    lines.append(f"cz q[{i}],q[{j}];")
            lines.append(f"barrier {regs};")
    lines.append(f"barrier {regs};")
    for q in range(n):
        lines.append(f"measure q[{q}] -> c[{q}];")
    return "\n".join(lines)
