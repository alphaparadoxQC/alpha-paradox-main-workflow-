"""Real PennyLane Gradients, Quantum Natural Gradient (QNG), and Barren Plateaus.

No synthetic exponential decay curves, no made-up metric tensors, and no hardcoded
speedup factors. All derivatives, Fubini-Study metric tensors, optimization steps,
and barren-plateau variances are computed directly from PennyLane circuits.

Uses PennyLane + autograd (pennylane.numpy) — zero PyTorch required.
"""

from __future__ import annotations

import math
import time
from typing import Any, Dict, List, Optional, Tuple

import numpy as np


def _require_pennylane():
    try:
        import pennylane  # noqa: F401
    except ImportError as exc:
        raise RuntimeError(
            "PennyLane is required for gradient/QNG/barren-plateau analysis. "
            "Install it with: pip install pennylane"
        ) from exc


def _entangle_linear(n_qubits: int) -> None:
    import pennylane as pl

    for i in range(n_qubits - 1):
        pl.CNOT(wires=[i, i + 1])


def _apply_ansatz(weights, n_qubits: int, layers: int) -> None:
    """Hardware-efficient RY-RZ + linear CNOT ansatz.

    ``weights`` has shape ``(layers, n_qubits, 2)``.
    """
    import pennylane as pl

    for lyr in range(layers):
        for q in range(n_qubits):
            pl.RY(weights[lyr, q, 0], wires=q)
            pl.RZ(weights[lyr, q, 1], wires=q)
        if n_qubits > 1:
            _entangle_linear(n_qubits)


def _make_cost_qnode(
    n_qubits: int,
    layers: int,
    cost_type: str = "local",
    diff_method: str = "best",
    shots: Optional[int] = None,
    seed: int = 42,
):
    import pennylane as pl

    if shots is not None:
        if hasattr(pl, "set_shots"):
            try:
                dev = pl.device("default.qubit", wires=n_qubits, seed=seed)
            except TypeError:
                dev = pl.device("default.qubit", wires=n_qubits)
        else:
            try:
                dev = pl.device("default.qubit", wires=n_qubits, shots=int(shots), seed=seed)
            except TypeError:
                dev = pl.device("default.qubit", wires=n_qubits, shots=int(shots))
    else:
        dev = pl.device("default.qubit", wires=n_qubits)

    def circuit(weights):
        _apply_ansatz(weights, n_qubits, layers)
        if cost_type == "global":
            # Global cost: C = 1 - P(|0...0>) via Projector (compatible with PL 0.45 grad & shots)
            return 1.0 - pl.expval(pl.Projector([0] * n_qubits, wires=list(range(n_qubits))))
        # Default local cost: C = 1 - (1/n) sum_i <Z_i> (bounded in [0, 2])
        obs = [pl.PauliZ(i) for i in range(n_qubits)]
        coeffs = [-1.0 / n_qubits for _ in range(n_qubits)]
        return pl.expval(pl.Hamiltonian(coeffs, obs))

    # Avoid Hamiltonian + shots quirks if cost_type == 'local' by returning 1 - avg(<Z_i>) via sum
    if cost_type == "local" and shots is not None:
        def circuit_shots(weights):
            _apply_ansatz(weights, n_qubits, layers)
            return [pl.expval(pl.PauliZ(i)) for i in range(n_qubits)]

        qnode = pl.qnode(dev, diff_method=diff_method)(circuit_shots)
        if hasattr(pl, "set_shots"):
            qnode = pl.set_shots(qnode, shots=int(shots))
        return qnode, True

    qnode = pl.qnode(dev, diff_method=diff_method)(circuit)
    if shots is not None and hasattr(pl, "set_shots"):
        qnode = pl.set_shots(qnode, shots=int(shots))
    return qnode, False


def compare_gradients(
    n_qubits: int = 3,
    layers: int = 2,
    rule: str = "parameter-shift",
    shots: Optional[int] = None,
    fd_eps: float = 1e-3,
    cost_type: str = "local",
    seed: int = 42,
) -> Dict[str, Any]:
    """Compare real PennyLane analytic gradients vs central finite differences.

    Also computes the exact noiseless reference when ``shots`` is provided so
    students can directly measure sampling error on parameter-shift gradients.
    """
    _require_pennylane()
    import pennylane as pl
    from pennylane import numpy as pnp

    if n_qubits < 1 or n_qubits > 8:
        raise ValueError("n_qubits must be between 1 and 8.")
    if layers < 1 or layers > 5:
        raise ValueError("layers must be between 1 and 5.")
    if fd_eps <= 0.0:
        raise ValueError("fd_eps must be > 0.")

    rule_norm = rule.lower().strip()
    if rule_norm not in ("parameter-shift", "adjoint"):
        raise ValueError("rule must be 'parameter-shift' or 'adjoint'.")
    if rule_norm == "adjoint" and shots is not None:
        raise ValueError("Adjoint differentiation requires exact simulation (shots=None). Use rule='parameter-shift' for shot noise.")
    if cost_type not in ("local", "global"):
        raise ValueError("cost_type must be 'local' or 'global'.")

    t0 = time.perf_counter()
    rng = np.random.default_rng(seed)
    theta_init = rng.uniform(-math.pi, math.pi, size=(layers, n_qubits, 2))
    theta_pnp = pnp.array(theta_init, requires_grad=True)

    # Analytic gradient QNode
    qnode_a, is_vec_shots = _make_cost_qnode(
        n_qubits=n_qubits,
        layers=layers,
        cost_type=cost_type,
        diff_method=rule_norm,
        shots=shots,
        seed=seed,
    )

    if is_vec_shots:
        def cost_fn(w):
            vals = qnode_a(w)
            return -pnp.mean(pnp.stack(vals))
    else:
        def cost_fn(w):
            return qnode_a(w)

    cost_val = float(cost_fn(theta_pnp))
    t_grad0 = time.perf_counter()
    if rule_norm == "parameter-shift" and shots is not None:
        # Explicit 2-point parameter-shift rule for deterministic shot-based comparison
        shift = math.pi / 2.0
        g_analytic = np.zeros_like(theta_init)
        flat_init = theta_init.ravel()
        for idx in range(len(flat_init)):
            p_plus = flat_init.copy(); p_plus[idx] += shift
            p_minus = flat_init.copy(); p_minus[idx] -= shift
            f_plus = float(cost_fn(pnp.array(p_plus.reshape(theta_init.shape), requires_grad=False)))
            f_minus = float(cost_fn(pnp.array(p_minus.reshape(theta_init.shape), requires_grad=False)))
            g_analytic.ravel()[idx] = 0.5 * (f_plus - f_minus)
    else:
        g_analytic = np.asarray(pl.grad(cost_fn)(theta_pnp), dtype=float)
    analytic_ms = (time.perf_counter() - t_grad0) * 1000.0

    # Exact noiseless reference (especially informative in shot-noise mode)
    qnode_exact, _ = _make_cost_qnode(
        n_qubits=n_qubits, layers=layers, cost_type=cost_type, diff_method="adjoint" if cost_type == "local" else "backprop", shots=None, seed=seed
    )
    exact_ref = np.asarray(pl.grad(qnode_exact)(theta_pnp), dtype=float)

    # Central finite difference baseline
    t_fd0 = time.perf_counter()
    g_fd = np.zeros_like(theta_init)
    flat = theta_init.ravel()
    for idx in range(len(flat)):
        p_plus = flat.copy(); p_plus[idx] += fd_eps
        p_minus = flat.copy(); p_minus[idx] -= fd_eps
        f_plus = float(cost_fn(pnp.array(p_plus.reshape(theta_init.shape), requires_grad=False)))
        f_minus = float(cost_fn(pnp.array(p_minus.reshape(theta_init.shape), requires_grad=False)))
        g_fd.ravel()[idx] = (f_plus - f_minus) / (2.0 * fd_eps)
    fd_ms = (time.perf_counter() - t_fd0) * 1000.0

    # Build clean per-parameter table
    rows = []
    abs_diffs_fd = []
    abs_diffs_exact = []
    for idx in range(len(flat)):
        lyr = idx // (n_qubits * 2)
        rem = idx % (n_qubits * 2)
        q = rem // 2
        gate = "RY" if (rem % 2) == 0 else "RZ"
        ga = float(g_analytic.ravel()[idx])
        gf = float(g_fd.ravel()[idx])
        ge = float(exact_ref.ravel()[idx])
        d_fd = abs(ga - gf)
        d_ex = abs(ga - ge)
        abs_diffs_fd.append(d_fd)
        abs_diffs_exact.append(d_ex)
        rows.append({
            "index": idx,
            "label": f"L{lyr}.q{q}.{gate}",
            "theta": round(float(flat[idx]), 4),
            "analytic": round(ga, 6),
            "finite_diff": round(gf, 6),
            "exact_ref": round(ge, 6),
            "abs_diff_vs_fd": round(d_fd, 6),
            "abs_diff_vs_exact": round(d_ex, 6),
        })

    return {
        "engine": "pennylane:default.qubit",
        "source": "pennylane_shot_noise" if shots is not None else "pennylane_exact",
        "rule": rule_norm,
        "cost_type": cost_type,
        "n_qubits": int(n_qubits),
        "layers": int(layers),
        "num_params": int(len(flat)),
        "shots": shots,
        "fd_eps": float(fd_eps),
        "seed": int(seed),
        "cost_value": round(cost_val, 6),
        "summary": {
            "max_abs_diff_vs_fd": round(float(np.max(abs_diffs_fd)), 6),
            "mean_abs_diff_vs_fd": round(float(np.mean(abs_diffs_fd)), 6),
            "max_abs_diff_vs_exact": round(float(np.max(abs_diffs_exact)), 6),
            "mean_abs_diff_vs_exact": round(float(np.mean(abs_diffs_exact)), 6),
            "analytic_ms": round(analytic_ms, 2),
            "finite_diff_ms": round(fd_ms, 2),
        },
        "parameters": rows,
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


def run_qng_vs_gd(
    n_qubits: int = 2,
    layers: int = 2,
    steps: int = 15,
    lr: float = 0.2,
    reg: float = 0.05,
    seed: int = 42,
) -> Dict[str, Any]:
    """Compare real PennyLane QNGOptimizer (Fubini-Study metric) vs GradientDescentOptimizer.

    Both optimizers start from the exact same initial parameters on the exact same
    quantum expectation cost function. Zero synthetic decay curves.
    """
    _require_pennylane()
    import pennylane as pl
    from pennylane import numpy as pnp

    if n_qubits < 1 or n_qubits > 4:
        raise ValueError("n_qubits must be between 1 and 4 for real metric_tensor evaluation.")
    if layers < 1 or layers > 4:
        raise ValueError("layers must be between 1 and 4.")
    if steps < 2 or steps > 60:
        raise ValueError("steps must be between 2 and 60.")
    if lr <= 0.0 or reg <= 0.0:
        raise ValueError("lr and reg must be > 0.")

    t0 = time.perf_counter()
    dev = pl.device("default.qubit", wires=n_qubits)

    # Non-trivial entangled cost so Fubini-Study curvature differs from Euclidean geometry
    if n_qubits >= 2:
        coeffs = [1.0, 0.5, 0.35]
        obs = [pl.PauliZ(0), pl.PauliX(1), pl.PauliZ(0) @ pl.PauliZ(1)]
    else:
        coeffs = [1.0, 0.5]
        obs = [pl.PauliZ(0), pl.PauliX(0)]
    H = pl.Hamiltonian(coeffs, obs)
    # Exact ground-state energy for honest suboptimality gap
    eigvals = np.linalg.eigvalsh(pl.matrix(H, wire_order=list(range(n_qubits))))
    ground_energy = float(np.min(eigvals))

    @pl.qnode(dev)
    def cost_qnode(weights):
        for q in range(n_qubits):
            pl.Hadamard(wires=q)
        for lyr in range(layers):
            for q in range(n_qubits):
                pl.RY(weights[lyr, q, 0], wires=q)
                pl.RZ(weights[lyr, q, 1], wires=q)
            if n_qubits > 1:
                _entangle_linear(n_qubits)
        return pl.expval(H)

    rng = np.random.default_rng(seed)
    init_np = rng.uniform(-1.0, 1.0, size=(layers, n_qubits, 2))
    num_params = int(init_np.size)

    # Real block-diagonal Fubini-Study metric tensor at initial parameters
    theta_probe = pnp.array(init_np.copy(), requires_grad=True)
    mt_fn = pl.metric_tensor(cost_qnode, approx="block-diag")
    mt_raw = np.asarray(mt_fn(theta_probe), dtype=float).reshape(num_params, num_params)
    mt_reg = mt_raw + reg * np.eye(num_params)
    cond_number = float(np.linalg.cond(mt_reg))

    raw_grad_init = np.asarray(pl.grad(cost_qnode)(theta_probe), dtype=float).ravel()
    qng_grad_init = np.linalg.solve(mt_reg, raw_grad_init)

    # Run real PennyLane QNGOptimizer
    opt_qng = pl.QNGOptimizer(stepsize=lr, approx="block-diag", lam=reg)
    w_qng = pnp.array(init_np.copy(), requires_grad=True)
    qng_traj = []
    for s in range(steps + 1):
        val = float(cost_qnode(w_qng))
        qng_traj.append({
            "step": s,
            "cost": round(val, 6),
            "gap": round(val - ground_energy, 6),
        })
        if s < steps:
            w_qng = opt_qng.step(cost_qnode, w_qng)

    # Run real PennyLane GradientDescentOptimizer from the exact same initial weights
    opt_gd = pl.GradientDescentOptimizer(stepsize=lr)
    w_gd = pnp.array(init_np.copy(), requires_grad=True)
    gd_traj = []
    for s in range(steps + 1):
        val = float(cost_qnode(w_gd))
        gd_traj.append({
            "step": s,
            "cost": round(val, 6),
            "gap": round(val - ground_energy, 6),
        })
        if s < steps:
            w_gd = opt_gd.step(cost_qnode, w_gd)

    final_qng_gap = qng_traj[-1]["gap"]
    final_gd_gap = gd_traj[-1]["gap"]
    if abs(final_qng_gap - final_gd_gap) < 1e-4:
        verdict = "Tied — both optimizers reached essentially the same energy gap."
    elif final_qng_gap < final_gd_gap:
        verdict = f"QNG reached a lower gap ({final_qng_gap:.4f} vs {final_gd_gap:.4f}) in {steps} steps at lr={lr}."
    else:
        verdict = f"Vanilla GD reached a lower gap ({final_gd_gap:.4f} vs {final_qng_gap:.4f}) in {steps} steps at lr={lr}."

    return {
        "engine": "pennylane:default.qubit",
        "source": "pennylane_exact",
        "metric_approx": "block-diag",
        "n_qubits": int(n_qubits),
        "layers": int(layers),
        "num_params": num_params,
        "steps": int(steps),
        "lr": float(lr),
        "reg": float(reg),
        "seed": int(seed),
        "ground_energy": round(ground_energy, 6),
        "condition_number": round(cond_number, 3),
        "metric_tensor": np.round(mt_raw, 4).tolist(),
        "raw_gradients_init": np.round(raw_grad_init, 5).tolist(),
        "qng_gradients_init": np.round(qng_grad_init, 5).tolist(),
        "qng_trajectory": qng_traj,
        "gd_trajectory": gd_traj,
        "final_qng_gap": round(final_qng_gap, 6),
        "final_gd_gap": round(final_gd_gap, 6),
        "verdict": verdict,
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


def sample_barren_plateaus(
    qubit_counts: Optional[List[int]] = None,
    layers: int = 3,
    n_samples: int = 24,
    seed: int = 42,
) -> Dict[str, Any]:
    """Sample real gradient variance Var[dC/dtheta_0] across qubit counts.

    Compares:
    - Global cost (1 - P(|0...0>)) under Haar-like uniform [-pi, pi] init
    - Local cost (1 - avg_i (1 + <Z_i>)/2) under uniform [-pi, pi] init
    - Global cost under identity-block near-zero init (sigma = 0.05)

    Uses exact parameter-shift on a single parameter (vectorized via PennyLane
    parameter broadcasting!) so every variance is genuinely sampled from circuits.
    """
    _require_pennylane()
    import pennylane as pl

    q_list = list(qubit_counts) if qubit_counts else [2, 4, 6, 8]
    if any(q < 2 or q > 10 for q in q_list):
        raise ValueError("Each qubit count must be between 2 and 10.")
    if layers < 1 or layers > 6:
        raise ValueError("layers must be between 1 and 6.")
    if n_samples < 8 or n_samples > 100:
        raise ValueError("n_samples must be between 8 and 100.")

    t0 = time.perf_counter()
    rng = np.random.default_rng(seed)
    shift = math.pi / 2.0
    rows: List[Dict[str, Any]] = []

    for nq in q_list:
        dev = pl.device("default.qubit", wires=nq)
        n_params = layers * nq * 2

        @pl.qnode(dev)
        def circ_global(flat_w):
            # flat_w shape: (n_params, batch) via broadcasting
            idx = 0
            for _ in range(layers):
                for q in range(nq):
                    pl.RY(flat_w[idx], wires=q); idx += 1
                    pl.RZ(flat_w[idx], wires=q); idx += 1
                _entangle_linear(nq)
            return pl.probs(wires=list(range(nq)))

        @pl.qnode(dev)
        def circ_local(flat_w):
            idx = 0
            for _ in range(layers):
                for q in range(nq):
                    pl.RY(flat_w[idx], wires=q); idx += 1
                    pl.RZ(flat_w[idx], wires=q); idx += 1
                _entangle_linear(nq)
            return [pl.expval(pl.PauliZ(q)) for q in range(nq)]

        def _param0_grads(qnode_fn, params_mat: np.ndarray, is_local: bool) -> np.ndarray:
            # params_mat: (n_samples, n_params) -> broadcast as (n_params, n_samples)
            p_plus = params_mat.copy()
            p_minus = params_mat.copy()
            p_plus[:, 0] += shift
            p_minus[:, 0] -= shift

            if is_local:
                z_p = np.asarray(qnode_fn(p_plus.T), dtype=float)  # (nq, n_samples)
                z_m = np.asarray(qnode_fn(p_minus.T), dtype=float)
                c_p = 1.0 - 0.5 * (1.0 + np.mean(z_p, axis=0))
                c_m = 1.0 - 0.5 * (1.0 + np.mean(z_m, axis=0))
            else:
                p_p = np.asarray(qnode_fn(p_plus.T), dtype=float)
                p_m = np.asarray(qnode_fn(p_minus.T), dtype=float)
                c_p = 1.0 - p_p[..., 0]
                c_m = 1.0 - p_m[..., 0]
            return 0.5 * (c_p - c_m)

        W_uniform = rng.uniform(-math.pi, math.pi, size=(n_samples, n_params))
        W_ident = rng.normal(0.0, 0.05, size=(n_samples, n_params))

        g_glob_unif = _param0_grads(circ_global, W_uniform, is_local=False)
        g_loc_unif = _param0_grads(circ_local, W_uniform, is_local=True)
        g_glob_ident = _param0_grads(circ_global, W_ident, is_local=False)

        var_gu = float(np.var(g_glob_unif, ddof=1))
        var_lu = float(np.var(g_loc_unif, ddof=1))
        var_gi = float(np.var(g_glob_ident, ddof=1))

        rows.append({
            "qubits": int(nq),
            "hilbert_dim": int(2 ** nq),
            "global_uniform_var": float(f"{var_gu:.6e}"),
            "local_uniform_var": float(f"{var_lu:.6e}"),
            "global_identity_var": float(f"{var_gi:.6e}"),
            "local_over_global_ratio": round(var_lu / max(1e-12, var_gu), 2),
        })

    # Fit log2 variance slope vs qubit count for honest exponential-decay diagnosis
    qs = np.array([r["qubits"] for r in rows], dtype=float)
    slopes = {}
    for key in ("global_uniform_var", "local_uniform_var", "global_identity_var"):
        ys = np.log2(np.maximum(1e-16, np.array([r[key] for r in rows], dtype=float)))
        slope = float(np.polyfit(qs, ys, 1)[0]) if len(qs) >= 2 else 0.0
        slopes[key] = round(slope, 3)

    return {
        "engine": "pennylane:default.qubit:broadcast",
        "source": "pennylane_exact",
        "layers": int(layers),
        "n_samples": int(n_samples),
        "seed": int(seed),
        "note": "Sampled exact parameter-shift derivative w.r.t. theta_0 (L0.q0.RY) across random initializations.",
        "log2_var_slopes_per_qubit": slopes,
        "scaling": rows,
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
