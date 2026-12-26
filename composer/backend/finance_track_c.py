"""Quantum Finance Lab — Track C (Allied Programs: #13 to #15) Scientific Backend (Audited).

#14 Supply-Chain & Trade Finance uses exact-cost `solve_qaoa_advanced` (depth, init_strategy,
optimizer, shots) and exports genuine QAOA OpenQASM 2.0. #13 and #15 set `qasm: None` so
analytical/spectral formulas are never mislabeled as exported quantum circuits.
"""

from __future__ import annotations

from typing import Any

import numpy as np

from finance_qaoa_core import export_ising_qaoa_qasm, solve_qaoa_advanced
from finance_track_a import _qubo_to_ising_surrogate
from finance_track_b import _bitstring_from_idx, _simulate_mlqae


def run_insurance_actuarial_lab(
    lambda_freq: float = 2.4,
    pareto_alpha: float = 2.2,
    attachment: float = 4.0,
    limit: float = 6.0,
    seed: int = 42,
) -> dict[str, Any]:
    rng = np.random.default_rng(seed)
    n_mc = 20000
    counts = rng.poisson(lambda_freq, n_mc)
    agg_losses = np.zeros(n_mc, dtype=np.float64)
    for i, c in enumerate(counts):
        if c > 0:
            sev = (rng.pareto(pareto_alpha, c) + 1.0) * 0.5
            agg_losses[i] = np.minimum(sev.sum(), 50.0)
    layer_losses = np.minimum(np.maximum(0.0, agg_losses - attachment), limit)
    attach_prob_mc = float(np.mean(agg_losses > attachment))
    exhaust_prob_mc = float(np.mean(agg_losses > attachment + limit))
    exp_layer_loss = float(np.mean(layer_losses))
    var99 = float(np.quantile(agg_losses, 0.99))
    tail = agg_losses[agg_losses >= var99]
    tvar99 = float(tail.mean()) if tail.size else var99
    mlqae = _simulate_mlqae(attach_prob_mc, [0, 1, 2, 4, 8], 120, seed=seed)
    mlqae_layer = _simulate_mlqae(exp_layer_loss / max(limit, 1e-6), [0, 1, 2, 4, 8], 120, seed=seed + 1)
    mlqae_layer["estimate_loss"] = round(mlqae_layer["estimate"] * limit, 4)
    ep_grid = np.linspace(0.5, 16.0, 14)
    return {
        "module": "insurance_actuarial",
        "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
        "browser_fallback": False,
        "data_provenance": "BENCHMARK SYNTHETIC (Compound Poisson-Pareto)",
        "quantum_provenance": "QUANTUM (SIMULATED) · Shot-based (120 shots/power)",
        "metrics": {
            "expected_aggregate_loss": round(float(agg_losses.mean()), 3),
            "expected_layer_loss_mc": round(exp_layer_loss, 4),
            "attachment_prob_mc": round(attach_prob_mc, 4),
            "exhaustion_prob_mc": round(exhaust_prob_mc, 4),
            "var_99": round(var99, 3),
            "tvar_99": round(tvar99, 3),
            "rate_on_line_pct": round((exp_layer_loss / max(limit, 1e-6)) * 100.0, 2),
        },
        "mlqae_attach": mlqae,
        "mlqae_layer": mlqae_layer,
        "ep_curve": [{"loss": round(float(x), 2), "ep_prob": round(float(np.mean(agg_losses > x)), 4)} for x in ep_grid],
        "qasm": None,
    }


def run_supply_chain_finance_lab(
    liquidity_target: float = 26.0,
    counterparty_cap: float = 16.0,
    qaoa_reps: int = 2,
    init_strategy: str = "linear_ramp",
    optimizer: str = "COBYLA",
    shots: int = 0,
    seed: int = 42,
) -> dict[str, Any]:
    invoices = [
        {"id": "INV_T1_A", "buyer": "OEM_Alpha", "amount": 10.0, "apr": 0.052, "due_days": 60},
        {"id": "INV_T1_B", "buyer": "OEM_Alpha", "amount": 8.0, "apr": 0.058, "due_days": 90},
        {"id": "INV_T2_C", "buyer": "Tier1_Beta", "amount": 9.0, "apr": 0.074, "due_days": 60},
        {"id": "LC_EXP_D", "buyer": "Global_Gamma", "amount": 11.0, "apr": 0.049, "due_days": 120},
        {"id": "INV_T2_E", "buyer": "Tier1_Beta", "amount": 7.0, "apr": 0.066, "due_days": 45},
    ]
    n = len(invoices)
    rows, energies = [], np.zeros(1 << n, dtype=np.float64)
    for mask in range(1 << n):
        x = _bitstring_from_idx(mask, n)
        liq = sum(invoices[i]["amount"] * x[i] for i in range(n))
        cost = sum(invoices[i]["amount"] * invoices[i]["apr"] * (invoices[i]["due_days"] / 365.0) * x[i] for i in range(n))
        by_buyer: dict[str, float] = {}
        for i in range(n):
            if x[i]:
                by_buyer[invoices[i]["buyer"]] = by_buyer.get(invoices[i]["buyer"], 0.0) + invoices[i]["amount"]
        cap_viol = sum(max(0.0, v - counterparty_cap) for v in by_buyer.values())
        liq_short = max(0.0, liquidity_target - liq)
        obj = cost + 0.35 * (liq_short**2) + 0.50 * (cap_viol**2)
        energies[mask] = obj
        rows.append({
            "bitstring": "".join(str(v) for v in x),
            "selected": [invoices[i]["id"] for i in range(n) if x[i]],
            "liquidity_raised": round(liq, 2),
            "financing_cost": round(cost, 4),
            "cap_violation": round(cap_viol, 2),
            "feasible": (liq_short <= 1e-9) and (cap_viol <= 1e-9),
            "objective": round(obj, 4),
        })
    qres = solve_qaoa_advanced(n, energies, reps=qaoa_reps, init_strategy=init_strategy, optimizer=optimizer, shots=shots, seed=seed)
    probs = qres["probs"]
    h, J = _qubo_to_ising_surrogate(n, energies)
    feas = [r for r in rows if r["feasible"]]
    exact = min(feas, key=lambda r: r["financing_cost"]) if feas else min(rows, key=lambda r: r["objective"])
    gx, gl, gc, used = [0] * n, 0.0, 0.0, {}
    for i in sorted(range(n), key=lambda k: invoices[k]["apr"]):
        if gl >= liquidity_target:
            break
        b_name = invoices[i]["buyer"]
        if used.get(b_name, 0.0) + invoices[i]["amount"] <= counterparty_cap:
            gx[i] = 1
            gl += invoices[i]["amount"]
            used[b_name] = used.get(b_name, 0.0) + invoices[i]["amount"]
            gc += invoices[i]["amount"] * invoices[i]["apr"] * (invoices[i]["due_days"] / 365.0)
    best_q_idx = int(np.argmax(probs))
    return {
        "module": "supply_chain_finance",
        "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
        "browser_fallback": False,
        "data_provenance": "BENCHMARK SYNTHETIC",
        "quantum_provenance": qres["quantum_provenance"],
        "invoices": invoices,
        "liquidity_target": liquidity_target,
        "counterparty_cap": counterparty_cap,
        "exact_reference": {**exact, "provenance": "CLASSICAL"},
        "greedy_baseline": {"selected": [invoices[i]["id"] for i in range(n) if gx[i]], "liquidity_raised": round(gl, 2), "financing_cost": round(gc, 4), "feasible": gl >= liquidity_target - 1e-9, "provenance": "CLASSICAL"},
        "quantum_best": {**rows[best_q_idx], "probability": round(float(probs[best_q_idx]), 4)},
        "top_candidates": [{**rows[int(i)], "probability": round(float(probs[int(i)]), 4)} for i in np.argsort(probs)[::-1][:6]],
        "qaoa": {"reps": qres["reps"], "init_strategy": qres["init_strategy"], "optimizer": qres["optimizer"], "optimizer_note": qres["optimizer_note"], "gammas": qres["gammas"], "betas": qres["betas"], "convergence_trace": qres["convergence_trace"]},
        "qasm": export_ising_qaoa_qasm(n, qres["h_eff"], qres["J_eff"], qres["gammas"], qres["betas"]),
    }


def run_macro_econometrics_lab(coupling: float = 0.25, shock_size: float = 1.0, seed: int = 42) -> dict[str, Any]:
    del seed
    c = float(np.clip(coupling, 0.0, 0.85))
    A = np.array([[1.5, -c], [-c, 1.5]], dtype=np.float64)
    b = np.array([shock_size, 0.4 * shock_size], dtype=np.float64)
    x_exact = np.linalg.solve(A, b)
    eigvals, eigvecs = np.linalg.eigh(A)
    cond_num = float(eigvals.max() / max(eigvals.min(), 1e-12))
    beta_j = eigvecs.T @ b
    C_scale = float(eigvals.min() * 0.9)
    amp_x = sum((C_scale / float(lam)) * float(bj) * eigvecs[:, j] for j, (lam, bj) in enumerate(zip(eigvals, beta_j)))
    x_hhl_norm = amp_x / max(np.linalg.norm(amp_x), 1e-12)
    x_exact_norm = x_exact / max(np.linalg.norm(x_exact), 1e-12)
    fidelity = float(np.dot(x_hhl_norm, x_exact_norm) ** 2)
    Phi = np.array([[0.72, -0.18, -0.22], [0.20, 0.68, -0.15], [0.25, 0.45, 0.62]])
    state = np.array([shock_size, 0.0, 0.0])
    irf = []
    for q in range(12):
        irf.append({"quarter": q, "gdp": round(float(state[0]), 4), "inflation": round(float(state[1]), 4), "policy_rate": round(float(state[2]), 4)})
        state = Phi @ state
    return {
        "module": "macro_econometrics",
        "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
        "browser_fallback": False,
        "data_provenance": "BENCHMARK SYNTHETIC (Stylized 3-Var VAR / DSGE Matrix)",
        "quantum_provenance": "QUANTUM (SIMULATED) · Ideal Spectral HHL (no state-prep noise)",
        "matrix_A": [[round(float(v), 3) for v in row] for row in A],
        "vector_b": [round(float(v), 3) for v in b],
        "eigenvalues": [round(float(v), 4) for v in eigvals],
        "condition_number_kappa": round(cond_num, 3),
        "classical_solution": [round(float(v), 5) for v in x_exact],
        "hhl_normalized_solution": [round(float(v), 5) for v in x_hhl_norm],
        "classical_normalized_solution": [round(float(v), 5) for v in x_exact_norm],
        "hhl_state_fidelity": round(fidelity, 6),
        "irf": irf,
        "qasm": None,
        "caveat": "HHL O(log N · κ² · s² / ε) speedup holds only for sparse, well-conditioned matrices with QRAM-like state loading and scalar expectation readout—not full vector output.",
    }
