"""Pytest smoke & math-verification tests for Quantum Finance Lab Phase 1 (Track B)."""

import sys
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from finance_router import router  # noqa: E402

app = FastAPI()
app.include_router(router)
client = TestClient(app)


def test_finance_health_and_presets():
    res = client.get("/api/finance/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    presets = client.get("/api/finance/presets")
    assert presets.status_code == 200
    vb = presets.json()["verified_benchmarks"]
    assert "portfolio_sp500" in vb
    assert "derivatives_qgan" in vb
    assert "credit_default" in vb


def test_portfolio_qaoa_and_vqe_modes():
    res_qaoa = client.post(
        "/api/finance/track-b/portfolio",
        json={"dataset_key": "sp500", "budget": 3, "solver": "qaoa", "qaoa_reps": 2, "shots": 0},
    )
    assert res_qaoa.status_code == 200
    d = res_qaoa.json()
    assert d["browser_fallback"] is False
    assert "Statevector" in d["quantum_provenance"]
    assert len(d["classical_baselines"]) == 6
    assert d["diversification"]["qubo_binary_vars"] == 42

    res_vqe = client.post(
        "/api/finance/track-b/portfolio",
        json={"dataset_key": "qiskit_4q", "budget": 2, "solver": "vqe", "qaoa_reps": 2, "shots": 256},
    )
    assert res_vqe.status_code == 200
    assert "Shot-based" in res_vqe.json()["quantum_provenance"]


def test_all_eight_derivative_instruments():
    expected_refs = {
        "bernoulli_ae": "00_amplitude_estimation.ipynb",
        "european_call": "03_european_call_option_pricing.ipynb",
        "european_put": "04_european_put_option_pricing.ipynb",
        "bull_spread": "05_bull_spread_pricing.ipynb",
        "basket": "06_basket_option_pricing.ipynb",
        "asian_barrier": "07_asian_barrier_spread_pricing.ipynb",
        "fixed_income": "08_fixed_income_pricing.ipynb",
        "qgan_call": "10_qgan_option_pricing.ipynb",
    }
    for inst, nb in expected_refs.items():
        res = client.post("/api/finance/track-b/derivatives", json={"instrument": inst})
        assert res.status_code == 200, f"{inst} failed: {res.text}"
        body = res.json()
        assert body["reference_notebook"] == nb
        if inst in ("bernoulli_ae", "qgan_call"):
            assert "OPENQASM 2.0" in body["qasm"]
        else:
            assert body["qasm"] is None
    # Verify exact qGAN expected payoff (~0.9805)
    qgan_res = client.post("/api/finance/track-b/derivatives", json={"instrument": "qgan_call"}).json()
    assert abs(qgan_res["exact_expected_payoff"] - 0.9805) < 0.01


def test_risk_and_credit_gci_benchmarks():
    risk_res = client.post(
        "/api/finance/track-b/risk",
        json={"scenario_id": "2008_gfc", "confidence": 0.99, "horizon_days": 10},
    )
    assert risk_res.status_code == 200
    rm = risk_res.json()["metrics"]
    assert rm["selected_cvar"] >= rm["selected_var"]

    credit_res = client.post("/api/finance/track-b/credit", json={"alpha": 0.05})
    assert credit_res.status_code == 200
    c = credit_res.json()
    # Verified Qiskit 09 GCI baseline: linear approx EL ~ 0.6409, exact ~ 0.6491
    assert abs(c["gci_credit_risk"]["expected_loss_linear_approx"] - 0.6409) < 0.01
    assert abs(c["gci_credit_risk"]["expected_loss_exact_gci"] - 0.6491) < 0.01
    assert len(c["models"]) == 4
    assert c["loan_book_qubo"]["optimal_classical"]["feasible"] is True


def test_track_a_all_five_modules():
    assert client.post("/api/finance/track-a/audit", json={}).status_code == 200
    assert client.post("/api/finance/track-a/audit", json={"pennylane_dataset": "two-curves"}).status_code == 200
    cb = client.post("/api/finance/track-a/capital-budgeting", json={"budget_y1": 12, "budget_y2": 9})
    assert cb.status_code == 200 and cb.json()["exact_reference"]["feasible"] is True
    wc = client.post("/api/finance/track-a/working-capital", json={"min_cash_buffer": 20})
    assert wc.status_code == 200 and "liquidity_series" in wc.json()
    tx = client.post("/api/finance/track-a/tax-transfer", json={"arm_length_cap": 0.14})
    assert tx.status_code == 200 and tx.json()["exact_reference"]["compliant"] is True
    alm = client.post("/api/finance/track-a/alm", json={"shock_bps": 200, "curve_type": "steepener"})
    assert alm.status_code == 200 and "mlqae_stress" in alm.json()


def test_track_b_extensions_and_pennylane_h5():
    for name in ["linearly-separable", "hidden-manifold", "two-curves", "hyperplanes"]:
        res = client.post("/api/finance/track-b/pennylane", json={"name": name, "dim": 4})
        assert res.status_code == 200, f"{name} failed: {res.text}"
        assert len(res.json()["models"]) == 3
    fr = client.post("/api/finance/track-b/fraud", json={"dataset_source": "aml_synthetic"})
    assert fr.status_code == 200 and len(fr.json()["models"]) == 4
    fr_pl = client.post("/api/finance/track-b/fraud", json={"dataset_source": "two-curves"})
    assert fr_pl.status_code == 200
    ex = client.post("/api/finance/track-b/execution", json={"total_shares": 100})
    assert ex.status_code == 200 and len(ex.json()["costs"]) == 4
    fc = client.post("/api/finance/track-b/forecasting", json={"k_features": 3})
    assert fc.status_code == 200 and len(fc.json()["qubo_selected"]) == 3


def test_track_c_all_three_modules():
    ins = client.post("/api/finance/track-c/insurance", json={"attachment": 4.0, "limit": 6.0})
    assert ins.status_code == 200 and ins.json()["metrics"]["tvar_99"] >= ins.json()["metrics"]["var_99"]
    sc = client.post("/api/finance/track-c/supply-chain", json={"liquidity_target": 26, "counterparty_cap": 16})
    assert sc.status_code == 200 and sc.json()["exact_reference"]["feasible"] is True
    mac = client.post("/api/finance/track-c/macro", json={"coupling": 0.25, "shock_size": 1.0})
    assert mac.status_code == 200 and abs(mac.json()["hhl_state_fidelity"] - 1.0) < 1e-4


def test_audited_dwave_multi_period_and_open_qaoa_controls():
    pf = client.post(
        "/api/finance/track-b/portfolio",
        json={"dataset_key": "dwave_static", "budget": 3, "qaoa_reps": 2, "init_strategy": "interp", "optimizer": "SLSQP", "shots": 0, "rebalance_periods": 4},
    )
    assert pf.status_code == 200, pf.text
    d = pf.json()
    assert "dwave-portfolio-optimization" in d["data_provenance"]
    assert d["multi_period"]["periods"] == 4
    assert d["qaoa"]["optimizer"] == "SLSQP"

    # SLSQP + shots > 0 guard must switch to SPSA cleanly
    pf_s = client.post(
        "/api/finance/track-b/portfolio",
        json={"dataset_key": "qiskit_4q", "budget": 2, "qaoa_reps": 2, "init_strategy": "linear_ramp", "optimizer": "SLSQP", "shots": 256},
    )
    assert pf_s.status_code == 200
    assert pf_s.json()["qaoa"]["optimizer"] == "SPSA"
    assert "switched" in pf_s.json()["qaoa"]["optimizer_note"]

    # VQE exports genuine TwoLocal Ry-CZ QASM (not dummy QAOA)
    vqe = client.post("/api/finance/track-b/portfolio", json={"dataset_key": "qiskit_4q", "solver": "vqe", "qaoa_reps": 2})
    assert vqe.status_code == 200 and "cz q[" in vqe.json()["qasm"]


def test_audited_confusion_matrices_and_honest_qasm():
    # Audit One-Class must NOT have 100% false positives
    aud = client.post("/api/finance/track-a/audit", json={"threshold": 0.5}).json()
    assert aud["qasm"] is None
    for m in aud["models"]:
        cm = m["confusion_matrix"]
        assert cm["tp"] + cm["fp"] + cm["tn"] + cm["fn"] == aud["dataset_stats"]["n_test"]
        assert m["fpr"] < 0.5, f"Excessive FPR on {m['name']}: {m}"

    # Credit models must have sane AUC and non-zero recall
    cr = client.post("/api/finance/track-b/credit", json={"threshold": 0.5}).json()
    assert "h q[0];" in cr["gci_credit_risk"]["qasm"]
    for m in cr["models"]:
        cm = m["confusion_matrix"]
        assert cm["tp"] + cm["fp"] + cm["tn"] + cm["fn"] == cr["dataset_stats"]["n_test"]
        assert m["roc_auc"] >= 0.70 and m["recall"] > 0.0, f"Bad credit metrics on {m['name']}: {m}"

    # Honest QASM: None for analytical/MC payoff grids & macro/insurance; real QASM for qGAN/Bernoulli/QAOA
    assert client.post("/api/finance/track-b/derivatives", json={"instrument": "european_call"}).json()["qasm"] is None
    assert "OPENQASM 2.0" in client.post("/api/finance/track-b/derivatives", json={"instrument": "qgan_call"}).json()["qasm"]
    assert client.post("/api/finance/track-c/macro", json={}).json()["qasm"] is None
    assert client.post("/api/finance/track-c/insurance", json={}).json()["qasm"] is None
    assert "OPENQASM 2.0" in client.post("/api/finance/track-c/supply-chain", json={"optimizer": "SPSA", "init_strategy": "random"}).json()["qasm"]
    assert "OPENQASM 2.0" in client.post("/api/finance/track-a/capital-budgeting", json={"optimizer": "SPSA", "init_strategy": "interp", "qaoa_reps": 2}).json()["qasm"]
    assert "OPENQASM 2.0" in client.post("/api/finance/track-b/execution", json={"optimizer": "SPSA", "init_strategy": "linear_ramp"}).json()["qasm"]
