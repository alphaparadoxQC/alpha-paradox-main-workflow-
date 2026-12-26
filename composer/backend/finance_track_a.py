"""Quantum Finance Lab — Track A (B.Com & M.Com Core: #1 to #5) Scientific Backend (Audited).

All QAOA modules (#2, #3, #4) use exact diagonal cost-unitary phase separation via
`finance_qaoa_core.solve_qaoa_advanced`, supporting selectable depth (p), initialization
('linear_ramp', 'interp', 'random'), optimizer ('COBYLA', 'SPSA', 'SLSQP' noiseless-only),
and shot-based simulation. All regulated corporate datasets carry `BENCHMARK SYNTHETIC`.
"""

from __future__ import annotations

import io
import math
from typing import Any, Optional

import numpy as np
import pandas as pd
from scipy.stats import chi2
from sklearn.ensemble import IsolationForest
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

from finance_qaoa_core import export_ising_qaoa_qasm, solve_qaoa_advanced
from finance_track_b import _bitstring_from_idx, _quantum_kernel_matrix, _simulate_mlqae


def _qubo_to_ising_surrogate(n: int, energies: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Extract linear h and pairwise J Walsh-Hadamard Ising projection for QASM circuit export."""
    idx = np.arange(1 << n)
    z = np.array([1.0 - 2.0 * ((idx >> q) & 1) for q in range(n)], dtype=np.float64)
    scale = 1.0 / (1 << n)
    h = np.array([float(np.dot(energies, z[q]) * scale) for q in range(n)], dtype=np.float64)
    J = np.zeros((n, n), dtype=np.float64)
    for i in range(n):
        for j in range(i + 1, n):
            J[i, j] = float(np.dot(energies, z[i] * z[j]) * scale)
    return h, J


def _safe_split(X: np.ndarray, y: np.ndarray, extra_df: Optional[pd.DataFrame], test_size: float, seed: int):
    counts = np.bincount(y, minlength=2)
    strat = y if counts.min() >= 2 else None
    if extra_df is not None:
        return train_test_split(X, y, extra_df, test_size=test_size, stratify=strat, random_state=seed)
    return train_test_split(X, y, test_size=test_size, stratify=strat, random_state=seed)


def _score_metrics(y_true: np.ndarray, scores: np.ndarray, thr: float = 0.5) -> dict[str, Any]:
    """Unified classification metrics & confusion matrix computed from identical (y_true, scores, thr)."""
    s = np.clip(np.asarray(scores, dtype=np.float64), 0.0, 1.0)
    preds = (s >= thr).astype(int)
    yt = np.asarray(y_true, dtype=int)
    tp = int(np.sum((preds == 1) & (yt == 1)))
    fp = int(np.sum((preds == 1) & (yt == 0)))
    tn = int(np.sum((preds == 0) & (yt == 0)))
    fn = int(np.sum((preds == 0) & (yt == 1)))
    fpr_val = float(fp / max(fp + tn, 1))
    has_both = len(np.unique(yt)) == 2
    if has_both:
        fpr, tpr, _ = roc_curve(yt, s)
        step = max(1, len(fpr) // 18)
        roc_pts = [{"fpr": round(float(fpr[i]), 3), "tpr": round(float(tpr[i]), 3)} for i in range(0, len(fpr), step)]
        if roc_pts[-1]["fpr"] < 1.0:
            roc_pts.append({"fpr": 1.0, "tpr": 1.0})
        roc_auc = float(roc_auc_score(yt, s))
        pr_auc = float(average_precision_score(yt, s))
    else:
        roc_pts = [{"fpr": 0.0, "tpr": 0.0}, {"fpr": 1.0, "tpr": 1.0}]
        roc_auc = 0.5
        pr_auc = float(np.mean(yt))
    return {
        "roc_auc": round(roc_auc, 4),
        "pr_auc": round(pr_auc, 4),
        "accuracy": round(float(accuracy_score(yt, preds)), 4),
        "f1": round(float(f1_score(yt, preds, zero_division=0)), 4),
        "precision": round(float(precision_score(yt, preds, zero_division=0)), 4),
        "recall": round(float(recall_score(yt, preds, zero_division=0)), 4),
        "fpr": round(fpr_val, 4),
        "brier": round(float(brier_score_loss(yt, s)), 4),
        "threshold_used": round(float(thr), 3),
        "confusion_matrix": {"tp": tp, "fp": fp, "tn": tn, "fn": fn},
        "roc_curve": roc_pts,
    }


# ---------------------------------------------------------------------------
# #1 Auditing & Forensic Accounting
# ---------------------------------------------------------------------------


def _generate_audit_ledger(n_rows: int = 120, anomaly_rate: float = 0.14, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    n_anom = max(10, int(round(n_rows * anomaly_rate)))
    n_norm = n_rows - n_anom
    norm_amt = 10.0 ** rng.uniform(2.0, 5.2, n_norm)
    norm_hour = np.clip(rng.normal(13.0, 2.5, n_norm), 8.0, 19.0)
    norm_round = (rng.uniform(0.0, 1.0, n_norm) < 0.06).astype(float)
    norm_vendor_freq = np.clip(rng.normal(0.55, 0.2, n_norm), 0.1, 1.0)
    anom_amt = np.where(rng.uniform(0, 1, n_anom) < 0.5, rng.choice([9950.0, 4990.0, 19900.0, 99990.0], n_anom), rng.uniform(80000.0, 250000.0, n_anom))
    anom_hour = np.clip(rng.normal(21.5, 2.2, n_anom), 0.0, 23.8)
    anom_round = (rng.uniform(0.0, 1.0, n_anom) < 0.72).astype(float)
    anom_vendor_freq = np.clip(rng.normal(0.14, 0.1, n_anom), 0.01, 0.45)
    df = pd.DataFrame({
        "entry_id": [f"JE-{1000 + i}" for i in range(n_rows)],
        "amount": np.round(np.concatenate([norm_amt, anom_amt]), 2),
        "log_amount": np.round(np.log10(np.maximum(np.concatenate([norm_amt, anom_amt]), 1.0)), 4),
        "posting_hour": np.round(np.concatenate([norm_hour, anom_hour]), 2),
        "is_round_number": np.concatenate([norm_round, anom_round]),
        "vendor_frequency": np.round(np.concatenate([norm_vendor_freq, anom_vendor_freq]), 4),
        "is_anomaly": np.concatenate([np.zeros(n_norm, dtype=int), np.ones(n_anom, dtype=int)]),
    })
    return df.sample(frac=1.0, random_state=seed).reset_index(drop=True)


def _benford_stats(amounts: np.ndarray) -> dict[str, Any]:
    digits = []
    for a in amounts:
        s = f"{abs(float(a)):.4f}".replace(".", "").lstrip("0")
        if s and s[0].isdigit() and s[0] != "0":
            digits.append(int(s[0]))
    total = max(1, len(digits))
    expected_p = [math.log10(1.0 + 1.0 / d) for d in range(1, 10)]
    obs_counts = [digits.count(d) for d in range(1, 10)]
    chi2_stat = sum(((o - e * total) ** 2) / max(e * total, 1e-6) for o, e in zip(obs_counts, expected_p))
    p_val = float(1.0 - chi2.cdf(chi2_stat, df=8))
    return {
        "chi2_stat": round(float(chi2_stat), 3),
        "p_value": round(p_val, 5),
        "flagged": bool(p_val < 0.05),
        "distribution": [
            {"digit": d, "observed_pct": round(obs_counts[d - 1] / total, 4), "expected_benford_pct": round(expected_p[d - 1], 4)}
            for d in range(1, 10)
        ],
    }


def run_audit_forensics_lab(
    anomaly_rate: float = 0.14,
    threshold: float = 0.50,
    seed: int = 42,
    custom_csv: Optional[str] = None,
    pennylane_X_tr: Optional[np.ndarray] = None,
    pennylane_y_tr: Optional[np.ndarray] = None,
    pennylane_X_te: Optional[np.ndarray] = None,
    pennylane_y_te: Optional[np.ndarray] = None,
    pennylane_label: Optional[str] = None,
) -> dict[str, Any]:
    if pennylane_X_tr is not None and pennylane_y_tr is not None and pennylane_X_te is not None and pennylane_y_te is not None:
        X_tr, y_tr, X_te, y_te = pennylane_X_tr, pennylane_y_tr, pennylane_X_te, pennylane_y_te
        benford = _benford_stats(np.abs(X_tr[:, 0]) * 1000.0 + 10.0)
        data_prov = f"PENNYLANE BENCHMARK ({pennylane_label})"
        flagged_entries: Optional[list[dict[str, Any]]] = []
        feat_names = [f"f{i}" for i in range(X_tr.shape[1])]
        df_te = None
    else:
        if custom_csv and custom_csv.strip():
            df = pd.read_csv(io.StringIO(custom_csv)).dropna()
            label_col = "is_anomaly" if "is_anomaly" in df.columns else df.columns[-1]
            y = (pd.to_numeric(df[label_col], errors="coerce").fillna(0) > 0).astype(int).to_numpy()
            feat_names = [c for c in df.columns if c not in {label_col, "entry_id"}][:4]
            X = df[feat_names].apply(pd.to_numeric, errors="coerce").fillna(0.0).to_numpy(dtype=np.float64)
            amounts = df["amount"].to_numpy(dtype=np.float64) if "amount" in df.columns else np.abs(X[:, 0])
            data_prov = "USER UPLOADED CSV"
        else:
            df = _generate_audit_ledger(n_rows=100, anomaly_rate=anomaly_rate, seed=seed)
            feat_names = ["log_amount", "posting_hour", "is_round_number", "vendor_frequency"]
            X = df[feat_names].to_numpy(dtype=np.float64)
            y = df["is_anomaly"].to_numpy(dtype=int)
            amounts = df["amount"].to_numpy(dtype=np.float64)
            data_prov = "BENCHMARK SYNTHETIC"
        benford = _benford_stats(amounts)
        if len(y) > 84:
            counts = np.bincount(y, minlength=2)
            X, _, y, _, df_s, _ = train_test_split(X, y, df, train_size=84, stratify=y if counts.min() >= 2 else None, random_state=seed)
        else:
            df_s = df
        X_tr, X_te, y_tr, y_te, _, df_te = _safe_split(X, y, df_s, test_size=0.30, seed=seed)
        flagged_entries = None

    scaler = StandardScaler()
    X_tr_s = scaler.fit_transform(X_tr)
    X_te_s = scaler.transform(X_te)
    X_tr_a = np.clip((X_tr_s[:, :4] + 2.5) / 5.0 * math.pi, 0.05, math.pi - 0.05)
    X_te_a = np.clip((X_te_s[:, :4] + 2.5) / 5.0 * math.pi, 0.05, math.pi - 0.05)

    K_tr = _quantum_kernel_matrix(X_tr_a, X_tr_a, reps=2)
    K_te = _quantum_kernel_matrix(X_te_a, X_tr_a, reps=2)
    qsvm_clf = SVC(kernel="precomputed", class_weight="balanced", C=1.5, random_state=seed).fit(K_tr, y_tr)
    qsvm_d = qsvm_clf.decision_function(K_te)
    qsvm_s = 1.0 / (1.0 + np.exp(-2.2 * np.clip(qsvm_d, -10.0, 10.0)))

    # One-Class Quantum Kernel: leave-one-out off-diagonal mean distance to normal training states
    norm_mask = y_tr == 0
    if norm_mask.sum() >= 3:
        K_nn = K_tr[np.ix_(norm_mask, norm_mask)].copy()
        n_norm_tr = K_nn.shape[0]
        off_diag_sum = K_nn.sum(axis=1) - np.diag(K_nn)
        oc_tr_loo = 1.0 - off_diag_sum / max(n_norm_tr - 1, 1)
        med = float(np.quantile(oc_tr_loo, 0.85))
        iqr = max(float(np.std(oc_tr_loo)), 0.03)
        oc_raw = 1.0 - K_te[:, norm_mask].mean(axis=1)
        oc_q_s = 1.0 / (1.0 + np.exp(-(oc_raw - med) / iqr))
    else:
        oc_q_s = qsvm_s.copy()

    lr_s = LogisticRegression(class_weight="balanced", max_iter=300, random_state=seed).fit(X_tr_s, y_tr).predict_proba(X_te_s)[:, 1]
    iso = IsolationForest(contamination=max(0.05, min(0.35, float(y_tr.mean()))), random_state=seed).fit(X_tr_s)
    # decision_function < 0 means anomaly => negate and center at 0 (default IsolationForest boundary)
    iso_s = 1.0 / (1.0 + np.exp(4.5 * np.clip(iso.decision_function(X_te_s), -5.0, 5.0)))

    if flagged_entries is None and df_te is not None:
        order = np.argsort(qsvm_s)[::-1][:8]
        flagged_entries = [
            {
                "entry_id": str(df_te.iloc[int(i)].get("entry_id", f"ROW-{int(i)}")),
                "amount": float(df_te.iloc[int(i)].get("amount", X_te[int(i), 0])),
                "posting_hour": float(df_te.iloc[int(i)].get("posting_hour", 0.0)),
                "true_label": int(y_te[int(i)]),
                "qsvm_score": round(float(qsvm_s[int(i)]), 4),
                "iso_score": round(float(iso_s[int(i)]), 4),
            }
            for i in order
        ]

    return {
        "module": "audit_forensics",
        "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
        "browser_fallback": False,
        "data_provenance": data_prov,
        "features": feat_names,
        "dataset_stats": {"n_train": int(len(y_tr)), "n_test": int(len(y_te)), "anomaly_rate": round(float(np.mean(y_te)), 3)},
        "threshold": threshold,
        "benford": benford,
        "models": [
            {"name": "4Q ZZ-QSVM", "provenance": "QUANTUM (SIMULATED) · Statevector (noiseless)", **_score_metrics(y_te, qsvm_s, threshold)},
            {"name": "Quantum Kernel One-Class", "provenance": "QUANTUM (SIMULATED) · Statevector (noiseless)", **_score_metrics(y_te, oc_q_s, threshold)},
            {"name": "Logistic Regression", "provenance": "CLASSICAL", **_score_metrics(y_te, lr_s, threshold)},
            {"name": "Isolation Forest", "provenance": "CLASSICAL", **_score_metrics(y_te, iso_s, threshold)},
        ],
        "flagged_entries": flagged_entries or [],
        "qasm": None,
    }


# ---------------------------------------------------------------------------
# #2 Corporate Finance & Capital Budgeting (Exact-Cost QAOA Knapsack)
# ---------------------------------------------------------------------------


def run_capital_budgeting_lab(
    budget_y1: float = 12.0,
    budget_y2: float = 9.0,
    penalty_alpha: float = 3.0,
    qaoa_reps: int = 2,
    init_strategy: str = "linear_ramp",
    optimizer: str = "COBYLA",
    shots: int = 0,
    seed: int = 42,
) -> dict[str, Any]:
    projects = [
        {"id": "P1_PLANT", "name": "Automated Plant Line", "npv": 6.4, "c1": 5.0, "c2": 3.0, "tax_shield": 0.9, "group": "Expansion", "depends_on": None},
        {"id": "P2_SOLAR", "name": "Rooftop Solar Microgrid", "npv": 3.9, "c1": 3.0, "c2": 1.5, "tax_shield": 1.1, "group": "ESG", "depends_on": None},
        {"id": "P3_ERP", "name": "Cloud ERP Upgrade", "npv": 4.8, "c1": 3.5, "c2": 2.5, "tax_shield": 0.6, "group": "Digital", "depends_on": None},
        {"id": "P4_AI_QA", "name": "AI Quality Inspection", "npv": 3.6, "c1": 2.0, "c2": 2.0, "tax_shield": 0.5, "group": "Digital", "depends_on": 2},
        {"id": "P5_WH", "name": "Regional Warehouse", "npv": 5.2, "c1": 4.5, "c2": 3.0, "tax_shield": 0.7, "group": "Expansion", "depends_on": None},
        {"id": "P6_RND", "name": "Biotech Formulation R&D", "npv": 5.8, "c1": 4.0, "c2": 3.5, "tax_shield": 1.3, "group": "Growth", "depends_on": None},
    ]
    n = len(projects)
    energies = np.zeros(1 << n, dtype=np.float64)
    all_rows = []
    for idx in range(1 << n):
        x = _bitstring_from_idx(idx, n)
        c1 = sum(projects[i]["c1"] * x[i] for i in range(n))
        c2 = sum(projects[i]["c2"] * x[i] for i in range(n))
        npv = sum((projects[i]["npv"] + projects[i]["tax_shield"]) * x[i] for i in range(n))
        mutex_v = 1 if (x[0] == 1 and x[4] == 1) else 0
        dep_v = 1 if (x[3] == 1 and x[2] == 0) else 0
        b1_v = max(0.0, c1 - budget_y1)
        b2_v = max(0.0, c2 - budget_y2)
        obj = -npv + penalty_alpha * (0.25 * b1_v**2 + 0.25 * b2_v**2 + 3.0 * mutex_v + 3.0 * dep_v)
        energies[idx] = obj
        feas = (b1_v <= 1e-9) and (b2_v <= 1e-9) and (mutex_v == 0) and (dep_v == 0)
        all_rows.append({
            "bitstring": "".join(str(v) for v in x),
            "selected": [projects[i]["id"] for i in range(n) if x[i]],
            "total_npv_plus_shield": round(npv, 3),
            "capex_y1": round(c1, 2),
            "capex_y2": round(c2, 2),
            "feasible": feas,
            "objective": round(obj, 4),
            "violations": {"mutex_p1_p5": mutex_v, "dep_p4_needs_p3": dep_v, "over_y1": round(b1_v, 2), "over_y2": round(b2_v, 2)},
        })

    qres = solve_qaoa_advanced(n, energies, reps=qaoa_reps, init_strategy=init_strategy, optimizer=optimizer, shots=shots, seed=seed)
    probs = qres["probs"]
    h, J = _qubo_to_ising_surrogate(n, energies)
    feas_rows = [r for r in all_rows if r["feasible"]]
    exact_best = max(feas_rows, key=lambda r: r["total_npv_plus_shield"]) if feas_rows else min(all_rows, key=lambda r: r["objective"])
    order_g = sorted(range(n), key=lambda i: (projects[i]["npv"] + projects[i]["tax_shield"]) / (projects[i]["c1"] + projects[i]["c2"]), reverse=True)
    gx, gc1, gc2 = [0] * n, 0.0, 0.0
    for i in order_g:
        if i in (0, 4) and (gx[0] == 1 or gx[4] == 1):
            continue
        if i == 3 and gx[2] == 0:
            continue
        if gc1 + projects[i]["c1"] <= budget_y1 and gc2 + projects[i]["c2"] <= budget_y2:
            gx[i] = 1
            gc1 += projects[i]["c1"]
            gc2 += projects[i]["c2"]
    greedy = {
        "selected": [projects[i]["id"] for i in range(n) if gx[i]],
        "total_npv_plus_shield": round(sum((projects[i]["npv"] + projects[i]["tax_shield"]) * gx[i] for i in range(n)), 3),
        "capex_y1": round(gc1, 2),
        "capex_y2": round(gc2, 2),
        "feasible": True,
        "provenance": "CLASSICAL",
    }
    top_idx = np.argsort(probs)[::-1][:6]
    return {
        "module": "capital_budgeting",
        "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
        "browser_fallback": False,
        "data_provenance": "BENCHMARK SYNTHETIC",
        "quantum_provenance": qres["quantum_provenance"],
        "projects": projects,
        "budget_y1": budget_y1,
        "budget_y2": budget_y2,
        "feasible_probability": round(sum(float(probs[i]) for i, r in enumerate(all_rows) if r["feasible"]), 4),
        "exact_reference": {**exact_best, "provenance": "CLASSICAL"},
        "greedy_baseline": greedy,
        "quantum_best": {**all_rows[int(top_idx[0])], "probability": round(float(probs[int(top_idx[0])]), 4)},
        "top_candidates": [{**all_rows[int(i)], "probability": round(float(probs[int(i)]), 4)} for i in top_idx],
        "qaoa": {"reps": qres["reps"], "init_strategy": qres["init_strategy"], "optimizer": qres["optimizer"], "optimizer_note": qres["optimizer_note"], "gammas": qres["gammas"], "betas": qres["betas"], "convergence_trace": qres["convergence_trace"]},
        "qasm": export_ising_qaoa_qasm(n, qres["h_eff"], qres["J_eff"], qres["gammas"], qres["betas"]),
    }


# ---------------------------------------------------------------------------
# #3 Working Capital & Cash-Flow Optimization
# ---------------------------------------------------------------------------


def run_working_capital_lab(
    min_cash_buffer: float = 20.0,
    short_term_rate: float = 0.09,
    qaoa_reps: int = 2,
    init_strategy: str = "linear_ramp",
    optimizer: str = "COBYLA",
    shots: int = 0,
    seed: int = 42,
) -> dict[str, Any]:
    levers = [
        {"id": "JIT_REORDER", "name": "Lean JIT Inventory", "cash_delta": [8.0, 4.0, 2.0, 0.0], "cost": 1.1, "ccc_days": -11},
        {"id": "AP_STRETCH", "name": "Extend AP to 60d", "cash_delta": [10.0, 6.0, -4.0, -6.0], "cost": 0.9, "ccc_days": -14},
        {"id": "AR_FACTOR", "name": "Factor Key Receivables", "cash_delta": [14.0, -3.0, -4.0, -4.0], "cost": 1.8, "ccc_days": -18},
        {"id": "REV_CREDIT", "name": "Revolving Credit Draw", "cash_delta": [15.0, 0.0, 0.0, -15.0], "cost": round(15.0 * short_term_rate * 0.75, 2), "ccc_days": 0},
        {"id": "EARLY_DISC", "name": "2/10 Net 30 Discount", "cash_delta": [-6.0, 2.0, 6.0, 3.0], "cost": -1.4, "ccc_days": 5},
    ]
    base_cash = [12.0, 9.0, 14.0, 22.0]
    n = len(levers)
    rows, energies = [], np.zeros(1 << n, dtype=np.float64)
    for mask in range(1 << n):
        x = _bitstring_from_idx(mask, n)
        curve = [base_cash[w] + sum(levers[i]["cash_delta"][w] * x[i] for i in range(n)) for w in range(4)]
        cost = sum(levers[i]["cost"] * x[i] for i in range(n))
        ccc = 58 + sum(levers[i]["ccc_days"] * x[i] for i in range(n))
        shortfall = sum(max(0.0, min_cash_buffer - c) for c in curve)
        obj = cost + 1.4 * (shortfall**2)
        energies[mask] = obj
        rows.append({
            "bitstring": "".join(str(v) for v in x),
            "selected": [levers[i]["id"] for i in range(n) if x[i]],
            "total_cost": round(cost, 3),
            "ccc_days": int(ccc),
            "min_cash": round(min(curve), 2),
            "feasible": shortfall <= 1e-9,
            "cash_curve": [round(c, 2) for c in curve],
            "objective": round(obj, 4),
        })
    qres = solve_qaoa_advanced(n, energies, reps=qaoa_reps, init_strategy=init_strategy, optimizer=optimizer, shots=shots, seed=seed)
    probs = qres["probs"]
    h, J = _qubo_to_ising_surrogate(n, energies)
    feas = [r for r in rows if r["feasible"]]
    exact = min(feas, key=lambda r: r["total_cost"]) if feas else min(rows, key=lambda r: r["objective"])
    # Greedy lowest-cost cash-buffer heuristic
    gx = [0] * n
    cur = base_cash[:]
    for i in sorted(range(n), key=lambda k: levers[k]["cost"]):
        if min(cur) >= min_cash_buffer and levers[i]["cost"] > 0:
            continue
        gx[i] = 1
        cur = [cur[w] + levers[i]["cash_delta"][w] for w in range(4)]
    greedy = {
        "selected": [levers[i]["id"] for i in range(n) if gx[i]],
        "total_cost": round(sum(levers[i]["cost"] * gx[i] for i in range(n)), 3),
        "min_cash": round(min(cur), 2),
        "feasible": min(cur) >= min_cash_buffer - 1e-9,
        "provenance": "CLASSICAL",
    }
    best_q_idx = int(np.argmax(probs))
    return {
        "module": "working_capital",
        "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
        "browser_fallback": False,
        "data_provenance": "BENCHMARK SYNTHETIC",
        "quantum_provenance": qres["quantum_provenance"],
        "levers": levers,
        "base_cash_curve": base_cash,
        "min_cash_buffer": min_cash_buffer,
        "exact_reference": {**exact, "provenance": "CLASSICAL"},
        "greedy_baseline": greedy,
        "quantum_best": {**rows[best_q_idx], "probability": round(float(probs[best_q_idx]), 4)},
        "top_candidates": [{**rows[int(i)], "probability": round(float(probs[int(i)]), 4)} for i in np.argsort(probs)[::-1][:6]],
        "liquidity_series": [{"week": f"W{w+1}", "baseline": base_cash[w], "optimized": exact["cash_curve"][w], "quantum": rows[best_q_idx]["cash_curve"][w], "buffer": min_cash_buffer} for w in range(4)],
        "qaoa": {"reps": qres["reps"], "init_strategy": qres["init_strategy"], "optimizer": qres["optimizer"], "optimizer_note": qres["optimizer_note"], "gammas": qres["gammas"], "betas": qres["betas"], "convergence_trace": qres["convergence_trace"]},
        "qasm": export_ising_qaoa_qasm(n, qres["h_eff"], qres["J_eff"], qres["gammas"], qres["betas"]),
    }


# ---------------------------------------------------------------------------
# #4 Tax Planning & Transfer Pricing
# ---------------------------------------------------------------------------


def run_tax_transfer_pricing_lab(
    arm_length_cap: float = 0.14,
    pre_tax_profit: float = 100.0,
    qaoa_reps: int = 2,
    init_strategy: str = "linear_ramp",
    optimizer: str = "COBYLA",
    shots: int = 0,
    seed: int = 42,
) -> dict[str, Any]:
    rules = [
        {"id": "R1_RD_CREDIT", "name": "R&D Tax Credit (Sec 41/35)", "tax_saving": 4.8, "compliance_risk": 0.02, "rate_shift": 0.02},
        {"id": "R2_IP_BOX", "name": "IP Holding Licensing", "tax_saving": 6.5, "compliance_risk": 0.07, "rate_shift": 0.05},
        {"id": "R3_DEBT_SHIELD", "name": "Intercompany Debt Shield", "tax_saving": 3.9, "compliance_risk": 0.05, "rate_shift": 0.04},
        {"id": "R4_COST_SHARE", "name": "Shared Services Cost-Pool", "tax_saving": 3.2, "compliance_risk": 0.03, "rate_shift": 0.03},
        {"id": "R5_GREEN_DEP", "name": "Accelerated Green Depreciation", "tax_saving": 2.9, "compliance_risk": 0.01, "rate_shift": 0.01},
    ]
    statutory_tax = pre_tax_profit * 0.26
    n = len(rules)
    rows, energies = [], np.zeros(1 << n, dtype=np.float64)
    for mask in range(1 << n):
        x = _bitstring_from_idx(mask, n)
        saving = sum(rules[i]["tax_saving"] * x[i] for i in range(n))
        risk = sum(rules[i]["compliance_risk"] * x[i] for i in range(n))
        shift = sum(rules[i]["rate_shift"] * x[i] for i in range(n))
        viol = max(0.0, shift - arm_length_cap)
        net_tax = max(8.0, statutory_tax - saving)
        obj = -saving + 90.0 * (viol**2) + 8.0 * risk
        energies[mask] = obj
        rows.append({
            "bitstring": "".join(str(v) for v in x),
            "selected": [rules[i]["id"] for i in range(n) if x[i]],
            "net_tax": round(net_tax, 2),
            "tax_saving": round(saving, 2),
            "etr_pct": round((net_tax / pre_tax_profit) * 100.0, 2),
            "transfer_shift": round(shift, 3),
            "compliant": viol <= 1e-9,
            "objective": round(obj, 4),
        })
    qres = solve_qaoa_advanced(n, energies, reps=qaoa_reps, init_strategy=init_strategy, optimizer=optimizer, shots=shots, seed=seed)
    probs = qres["probs"]
    h, J = _qubo_to_ising_surrogate(n, energies)
    feas = [r for r in rows if r["compliant"]]
    exact = min(feas, key=lambda r: r["net_tax"]) if feas else min(rows, key=lambda r: r["objective"])
    # Greedy saving-per-shift heuristic
    g_shift, g_save, g_sel = 0.0, 0.0, []
    for i in sorted(range(n), key=lambda k: rules[k]["tax_saving"] / rules[k]["rate_shift"], reverse=True):
        if g_shift + rules[i]["rate_shift"] <= arm_length_cap + 1e-9:
            g_shift += rules[i]["rate_shift"]
            g_save += rules[i]["tax_saving"]
            g_sel.append(rules[i]["id"])
    g_tax = max(8.0, statutory_tax - g_save)
    greedy = {"selected": g_sel, "net_tax": round(g_tax, 2), "etr_pct": round((g_tax / pre_tax_profit) * 100.0, 2), "tax_saving": round(g_save, 2), "compliant": True, "provenance": "CLASSICAL"}
    best_q_idx = int(np.argmax(probs))
    return {
        "module": "tax_transfer_pricing",
        "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
        "browser_fallback": False,
        "data_provenance": "BENCHMARK SYNTHETIC",
        "quantum_provenance": qres["quantum_provenance"],
        "statutory_etr_pct": 26.0,
        "arm_length_cap": arm_length_cap,
        "rules": rules,
        "exact_reference": {**exact, "provenance": "CLASSICAL"},
        "greedy_baseline": greedy,
        "quantum_best": {**rows[best_q_idx], "probability": round(float(probs[best_q_idx]), 4)},
        "top_candidates": [{**rows[int(i)], "probability": round(float(probs[int(i)]), 4)} for i in np.argsort(probs)[::-1][:6]],
        "qaoa": {"reps": qres["reps"], "init_strategy": qres["init_strategy"], "optimizer": qres["optimizer"], "optimizer_note": qres["optimizer_note"], "gammas": qres["gammas"], "betas": qres["betas"], "convergence_trace": qres["convergence_trace"]},
        "qasm": export_ising_qaoa_qasm(n, qres["h_eff"], qres["J_eff"], qres["gammas"], qres["betas"]),
    }


# ---------------------------------------------------------------------------
# #5 Commercial Banking & ALM (MLQAE Rate-Shock Stress Testing)
# ---------------------------------------------------------------------------


def run_banking_alm_lab(
    shock_bps: float = 200.0,
    rate_vol_bps: float = 95.0,
    curve_type: str = "parallel",
    seed: int = 42,
) -> dict[str, Any]:
    buckets = [
        {"tenor": "0-3m", "assets": 180.0, "liabilities": 340.0, "dur_a": 0.15, "dur_l": 0.10, "base_rate": 0.052},
        {"tenor": "3-12m", "assets": 220.0, "liabilities": 260.0, "dur_a": 0.65, "dur_l": 0.55, "base_rate": 0.055},
        {"tenor": "1-3y", "assets": 290.0, "liabilities": 170.0, "dur_a": 2.1, "dur_l": 1.6, "base_rate": 0.058},
        {"tenor": "3-5y", "assets": 210.0, "liabilities": 95.0, "dur_a": 3.8, "dur_l": 3.1, "base_rate": 0.062},
        {"tenor": "5y+", "assets": 150.0, "liabilities": 45.0, "dur_a": 6.4, "dur_l": 4.9, "base_rate": 0.066},
    ]
    total_a = sum(b["assets"] for b in buckets)
    total_l = sum(b["liabilities"] for b in buckets)
    da = sum(b["assets"] * b["dur_a"] for b in buckets) / total_a
    dl = sum(b["liabilities"] * b["dur_l"] for b in buckets) / total_l
    dur_gap = da - (total_l / total_a) * dl
    dy = shock_bps / 10000.0
    if curve_type == "steepener":
        shifts = [dy * 0.2, dy * 0.5, dy * 0.85, dy * 1.15, dy * 1.4]
    elif curve_type == "inverted":
        shifts = [dy * 1.4, dy * 1.1, dy * 0.6, dy * 0.2, -dy * 0.15]
    else:
        shifts = [dy] * 5

    eve_delta_classical = -dur_gap * total_a * dy
    nii_delta = sum((b["assets"] - b["liabilities"]) * s * max(0.0, 1.0 - min(b["dur_a"], 1.0) * 0.4) for b, s in zip(buckets, shifts))
    equity = total_a - total_l
    rng = np.random.default_rng(seed)
    n_mc = 15000
    rate_draws = rng.normal(dy, rate_vol_bps / 10000.0, n_mc)
    eve_drops = dur_gap * total_a * rate_draws
    loss_thr = 0.20 * equity
    tail_prob_mc = float(np.mean(eve_drops > loss_thr))
    mlqae = _simulate_mlqae(tail_prob_mc, [0, 1, 2, 4, 8], 120, seed=seed)
    return {
        "module": "banking_alm",
        "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
        "browser_fallback": False,
        "data_provenance": "BENCHMARK SYNTHETIC",
        "quantum_provenance": "QUANTUM (SIMULATED) · Shot-based (120 shots/power)",
        "curve_type": curve_type,
        "shock_bps": shock_bps,
        "buckets": [{**b, "gap": round(b["assets"] - b["liabilities"], 1), "shock_bps": round(s * 10000.0, 1)} for b, s in zip(buckets, shifts)],
        "metrics": {
            "total_assets": total_a,
            "total_liabilities": total_l,
            "equity": equity,
            "duration_gap_years": round(dur_gap, 3),
            "eve_delta_gap_model": round(eve_delta_classical, 2),
            "nii_delta_1y": round(nii_delta, 2),
            "tail_threshold_loss": round(loss_thr, 2),
            "expected_eve_loss_mc": round(float(np.mean(np.maximum(0.0, eve_drops))), 2),
            "tail_prob_mc": round(tail_prob_mc, 4),
        },
        "mlqae_stress": mlqae,
        "qasm": None,
    }
