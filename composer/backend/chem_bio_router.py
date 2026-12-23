"""FastAPI router for Phase 1 Quantum Chemistry, Pharma & Bio-Simulation Lab."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from chem_bio_phase1 import (
    CHEM_BIO_PRESETS,
    run_admet_anomaly_lab,
    run_nmr_jcoupling_lab,
    run_qsar_screen_lab,
    run_reaction_barrier_lab,
)

router = APIRouter(prefix="/api/chem-bio", tags=["Chem-Bio Phase 1"])


class ReactionBarrierRequest(BaseModel):
    molecule: str = Field(default="H2")
    catalyst_reduction_pct: float = Field(default=0.0, ge=0.0, le=80.0)
    temp_min_k: float = Field(default=250.0, ge=150.0, le=1000.0)
    temp_max_k: float = Field(default=850.0, ge=250.0, le=2000.0)
    a_factor: float = Field(default=1e13, gt=0.0)


class NmrJCouplingRequest(BaseModel):
    preset: str = Field(default="AB")
    delta_nu_scale: float = Field(default=1.0, ge=0.1, le=5.0)
    j_scale: float = Field(default=1.0, ge=0.1, le=4.0)
    linewidth_hz: float = Field(default=1.2, ge=0.3, le=5.0)


class QsarScreenRequest(BaseModel):
    custom_smiles_text: Optional[str] = Field(default=None)
    test_size: float = Field(default=0.30, ge=0.2, le=0.45)
    seed: int = Field(default=42)
    zz_reps: int = Field(default=2, ge=1, le=3)
    c_reg: float = Field(default=1.5, gt=0.05, le=20.0)


class AdmetAnomalyRequest(BaseModel):
    custom_smiles_text: Optional[str] = Field(default=None)
    seed: int = Field(default=42)
    threshold_pct: float = Field(default=55.0, ge=10.0, le=95.0)


@router.get("/presets")
async def get_chem_bio_presets():
    return {
        "source": CHEM_BIO_PRESETS["source"],
        "qiskit_nature_version": CHEM_BIO_PRESETS["qiskit_nature_version"],
        "molecules": list(CHEM_BIO_PRESETS["molecules"].keys()),
        "lattice_models": list(CHEM_BIO_PRESETS["lattice_models"].keys()),
    }


@router.post("/reaction-barrier")
async def post_reaction_barrier(req: ReactionBarrierRequest):
    try:
        return run_reaction_barrier_lab(
            molecule=req.molecule,
            catalyst_reduction_pct=req.catalyst_reduction_pct,
            temp_min_k=req.temp_min_k,
            temp_max_k=req.temp_max_k,
            a_factor=req.a_factor,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/nmr-jcoupling")
async def post_nmr_jcoupling(req: NmrJCouplingRequest):
    try:
        return run_nmr_jcoupling_lab(
            preset=req.preset,
            delta_nu_scale=req.delta_nu_scale,
            j_scale=req.j_scale,
            linewidth_hz=req.linewidth_hz,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/qsar-screen")
async def post_qsar_screen(req: QsarScreenRequest):
    try:
        return run_qsar_screen_lab(
            custom_smiles_text=req.custom_smiles_text,
            test_size=req.test_size,
            seed=req.seed,
            zz_reps=req.zz_reps,
            c_reg=req.c_reg,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/admet-anomaly")
async def post_admet_anomaly(req: AdmetAnomalyRequest):
    try:
        return run_admet_anomaly_lab(
            custom_smiles_text=req.custom_smiles_text,
            seed=req.seed,
            threshold_pct=req.threshold_pct,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
