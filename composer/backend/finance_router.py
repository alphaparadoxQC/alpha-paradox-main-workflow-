"""FastAPI router for Alpha Paradox Quantum Finance Lab (/api/finance/*)."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from finance_track_b import (
    HAS_CVXPY,
    PORTFOLIO_UNIVERSES,
    STRESS_SCENARIOS,
    load_finance_presets,
    run_credit_lab,
    run_derivatives_lab,
    run_portfolio_lab,
    run_risk_lab,
)

router = APIRouter(prefix="/api/finance", tags=["Quantum Finance Lab"])


class PortfolioRequest(BaseModel):
    dataset_key: str = Field(default="sp500")
    risk_factor: float = Field(default=0.5, ge=0.05, le=5.0)
    budget: int = Field(default=3, ge=1, le=6)
    penalty_alpha: float = Field(default=2.0, ge=0.1, le=12.0)
    sector_cap: int = Field(default=2, ge=1, le=6)
    esg_min: float = Field(default=60.0, ge=0.0, le=95.0)
    tx_cost: float = Field(default=0.005, ge=0.0, le=0.1)
    solver: str = Field(default="qaoa")
    qaoa_reps: int = Field(default=2, ge=1, le=4)
    warm_start: bool = Field(default=True)
    init_strategy: Optional[str] = Field(default=None)
    optimizer: str = Field(default="COBYLA")
    rebalance_periods: int = Field(default=4, ge=2, le=5)
    shots: int = Field(default=0, ge=0, le=10000)
    shrinkage: float = Field(default=0.25, ge=0.0, le=1.0)
    w_max: float = Field(default=0.60, ge=0.2, le=1.0)
    num_clusters: int = Field(default=2, ge=1, le=5)
    seed: int = Field(default=42)
    custom_csv: Optional[str] = Field(default=None)
    missing_strategy: str = Field(default="ffill")
    selected_assets: Optional[list[str]] = Field(default=None)


class DerivativesRequest(BaseModel):
    instrument: str = Field(default="european_call")
    spot: float = Field(default=2.0, gt=0.01)
    strike: float = Field(default=1.896, gt=0.01)
    strike_high: float = Field(default=2.584, gt=0.01)
    barrier: float = Field(default=2.5, gt=0.01)
    vol: float = Field(default=0.40, ge=0.05, le=1.5)
    r: float = Field(default=0.05, ge=-0.05, le=0.25)
    maturity: float = Field(default=40.0 / 365.0, ge=0.01, le=10.0)
    corr_rho: float = Field(default=0.35, ge=-0.9, le=0.9)
    num_qubits: int = Field(default=3, ge=2, le=4)
    shots_per_power: int = Field(default=100, ge=20, le=2000)
    bernoulli_p: float = Field(default=0.20, ge=0.02, le=0.98)
    seed: int = Field(default=75)


class RiskRequest(BaseModel):
    scenario_id: str = Field(default="2020_covid")
    dataset_key: str = Field(default="global")
    confidence: float = Field(default=0.99, ge=0.80, le=0.995)
    portfolio_value: float = Field(default=1_000_000.0, gt=100.0)
    horizon_days: int = Field(default=10, ge=1, le=252)
    seed: int = Field(default=42)
    custom_csv: Optional[str] = Field(default=None)


class CreditRequest(BaseModel):
    threshold: float = Field(default=0.5, ge=0.1, le=0.9)
    p_zeros: Optional[list[float]] = Field(default=None)
    rhos: Optional[list[float]] = Field(default=None)
    lgd: Optional[list[int]] = Field(default=None)
    alpha: float = Field(default=0.05, ge=0.01, le=0.25)
    capital_cap: float = Field(default=10.5, ge=2.0, le=20.0)
    el_budget: float = Field(default=0.65, ge=0.1, le=3.0)
    seed: int = Field(default=42)
    custom_csv: Optional[str] = Field(default=None)


@router.get("/health")
async def finance_health():
    return {
        "status": "ok",
        "phase": "All 15 Modules (Tracks A, B & C) + Classic Qiskit Finance + D-Wave Static + PennyLane HDF5",
        "cvxpy_available": HAS_CVXPY,
        "universes": list(PORTFOLIO_UNIVERSES.keys()),
        "scenarios": list(STRESS_SCENARIOS.keys()),
    }


@router.get("/presets")
async def finance_presets():
    return load_finance_presets()


@router.post("/track-b/portfolio")
async def track_b_portfolio(req: PortfolioRequest):
    try:
        return run_portfolio_lab(**req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/track-b/derivatives")
async def track_b_derivatives(req: DerivativesRequest):
    try:
        return run_derivatives_lab(**req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/track-b/risk")
async def track_b_risk(req: RiskRequest):
    try:
        return run_risk_lab(**req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/track-b/credit")
async def track_b_credit(req: CreditRequest):
    try:
        return run_credit_lab(**req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


from finance_track_a import (
    run_audit_forensics_lab,
    run_banking_alm_lab,
    run_capital_budgeting_lab,
    run_tax_transfer_pricing_lab,
    run_working_capital_lab,
)
from finance_track_b import (
    PENNYLANE_CATALOG,
    load_pennylane_benchmark,
    run_algo_execution_lab,
    run_forecasting_regimes_lab,
    run_fraud_aml_lab,
    run_pennylane_benchmark_eval,
)
from finance_track_c import (
    run_insurance_actuarial_lab,
    run_macro_econometrics_lab,
    run_supply_chain_finance_lab,
)


class AuditRequest(BaseModel):
    anomaly_rate: float = Field(default=0.14, ge=0.05, le=0.35)
    threshold: float = Field(default=0.50, ge=0.1, le=0.9)
    seed: int = Field(default=42)
    custom_csv: Optional[str] = Field(default=None)
    pennylane_dataset: Optional[str] = Field(default=None)


class CapitalBudgetRequest(BaseModel):
    budget_y1: float = Field(default=12.0, ge=3.0, le=22.0)
    budget_y2: float = Field(default=9.0, ge=2.0, le=16.0)
    penalty_alpha: float = Field(default=3.0, ge=0.5, le=10.0)
    qaoa_reps: int = Field(default=2, ge=1, le=4)
    init_strategy: str = Field(default="linear_ramp")
    optimizer: str = Field(default="COBYLA")
    shots: int = Field(default=0, ge=0, le=4096)
    seed: int = Field(default=42)


class WorkingCapitalRequest(BaseModel):
    min_cash_buffer: float = Field(default=20.0, ge=8.0, le=35.0)
    short_term_rate: float = Field(default=0.09, ge=0.02, le=0.25)
    qaoa_reps: int = Field(default=2, ge=1, le=4)
    init_strategy: str = Field(default="linear_ramp")
    optimizer: str = Field(default="COBYLA")
    shots: int = Field(default=0, ge=0, le=4096)
    seed: int = Field(default=42)


class TaxTransferRequest(BaseModel):
    arm_length_cap: float = Field(default=0.14, ge=0.04, le=0.20)
    pre_tax_profit: float = Field(default=100.0, gt=1.0)
    qaoa_reps: int = Field(default=2, ge=1, le=4)
    init_strategy: str = Field(default="linear_ramp")
    optimizer: str = Field(default="COBYLA")
    shots: int = Field(default=0, ge=0, le=4096)
    seed: int = Field(default=42)


class AlmRequest(BaseModel):
    shock_bps: float = Field(default=200.0, ge=-400.0, le=500.0)
    rate_vol_bps: float = Field(default=95.0, ge=15.0, le=250.0)
    curve_type: str = Field(default="parallel")
    seed: int = Field(default=42)


class FraudRequest(BaseModel):
    threshold: float = Field(default=0.50, ge=0.1, le=0.9)
    dataset_source: str = Field(default="aml_synthetic")
    seed: int = Field(default=42)


class PennyLaneRequest(BaseModel):
    name: str = Field(default="linearly-separable")
    dim: int = Field(default=4, ge=2, le=20)
    seed: int = Field(default=42)


class AlgoExecRequest(BaseModel):
    total_shares: float = Field(default=100.0, ge=10.0, le=10000.0)
    risk_aversion: float = Field(default=0.08, ge=0.005, le=0.5)
    temp_impact: float = Field(default=0.04, ge=0.005, le=0.5)
    perm_impact: float = Field(default=0.015, ge=0.0, le=0.2)
    volatility: float = Field(default=0.25, ge=0.05, le=1.0)
    qaoa_reps: int = Field(default=2, ge=1, le=4)
    init_strategy: str = Field(default="linear_ramp")
    optimizer: str = Field(default="COBYLA")
    shots: int = Field(default=0, ge=0, le=4096)
    seed: int = Field(default=42)


class ForecastingRequest(BaseModel):
    k_features: int = Field(default=3, ge=1, le=5)
    redundancy_w: float = Field(default=0.5, ge=0.0, le=2.0)
    seed: int = Field(default=42)


class InsuranceRequest(BaseModel):
    lambda_freq: float = Field(default=2.4, ge=0.5, le=8.0)
    pareto_alpha: float = Field(default=2.2, ge=1.2, le=5.0)
    attachment: float = Field(default=4.0, ge=0.5, le=15.0)
    limit: float = Field(default=6.0, ge=1.0, le=20.0)
    seed: int = Field(default=42)


class SupplyChainRequest(BaseModel):
    liquidity_target: float = Field(default=26.0, ge=8.0, le=45.0)
    counterparty_cap: float = Field(default=16.0, ge=8.0, le=30.0)
    qaoa_reps: int = Field(default=2, ge=1, le=4)
    init_strategy: str = Field(default="linear_ramp")
    optimizer: str = Field(default="COBYLA")
    shots: int = Field(default=0, ge=0, le=4096)
    seed: int = Field(default=42)


class MacroRequest(BaseModel):
    coupling: float = Field(default=0.25, ge=0.0, le=0.85)
    shock_size: float = Field(default=1.0, ge=0.2, le=5.0)
    seed: int = Field(default=42)


@router.post("/track-a/audit")
async def track_a_audit(req: AuditRequest):
    try:
        if req.pennylane_dataset and req.pennylane_dataset in PENNYLANE_CATALOG:
            pl = load_pennylane_benchmark(req.pennylane_dataset, dim=4, max_train=48, max_test=24)
            return run_audit_forensics_lab(
                anomaly_rate=req.anomaly_rate,
                threshold=req.threshold,
                seed=req.seed,
                pennylane_X_tr=pl["X_train"],
                pennylane_y_tr=pl["y_train"],
                pennylane_X_te=pl["X_test"],
                pennylane_y_te=pl["y_test"],
                pennylane_label=pl["name"],
            )
        return run_audit_forensics_lab(
            anomaly_rate=req.anomaly_rate,
            threshold=req.threshold,
            seed=req.seed,
            custom_csv=req.custom_csv,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/track-a/capital-budgeting")
async def track_a_capital_budgeting(req: CapitalBudgetRequest):
    try:
        return run_capital_budgeting_lab(**req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/track-a/working-capital")
async def track_a_working_capital(req: WorkingCapitalRequest):
    try:
        return run_working_capital_lab(**req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/track-a/tax-transfer")
async def track_a_tax_transfer(req: TaxTransferRequest):
    try:
        return run_tax_transfer_pricing_lab(**req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/track-a/alm")
async def track_a_alm(req: AlmRequest):
    try:
        return run_banking_alm_lab(**req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/track-b/pennylane")
async def track_b_pennylane(req: PennyLaneRequest):
    try:
        return run_pennylane_benchmark_eval(**req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/track-b/fraud")
async def track_b_fraud(req: FraudRequest):
    try:
        return run_fraud_aml_lab(**req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/track-b/execution")
async def track_b_execution(req: AlgoExecRequest):
    try:
        return run_algo_execution_lab(**req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/track-b/forecasting")
async def track_b_forecasting(req: ForecastingRequest):
    try:
        return run_forecasting_regimes_lab(**req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/track-c/insurance")
async def track_c_insurance(req: InsuranceRequest):
    try:
        return run_insurance_actuarial_lab(**req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/track-c/supply-chain")
async def track_c_supply_chain(req: SupplyChainRequest):
    try:
        return run_supply_chain_finance_lab(**req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/track-c/macro")
async def track_c_macro(req: MacroRequest):
    try:
        return run_macro_econometrics_lab(**req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
