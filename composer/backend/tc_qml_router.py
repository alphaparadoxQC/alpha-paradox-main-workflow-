"""FastAPI router for TensorCircuit Phase 1 QML & Diagnostics labs."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from tc_qml_phase1 import (
    run_dqas_lab,
    run_encoding_ablation_lab,
    run_expressibility_lab,
    run_gradient_benchmark_lab,
)
from tc_qml_phase2 import run_nnvqe_lab
from tc_qml_phase3 import (
    run_clifford_search_lab,
    run_noisy_qml_lab,
    run_readout_mitigation_lab,
    run_shot_gradient_lab,
)

router = APIRouter(prefix="/api/tc/qml", tags=["TensorCircuit QML Phase 1"])


class DqasRequest(BaseModel):
    target_state: str = Field(default="ghz2")
    layers: int = Field(default=3, ge=2, le=6)
    epochs: int = Field(default=60, ge=15, le=200)
    finetune_epochs: int = Field(default=50, ge=15, le=150)
    lr_struct: float = Field(default=0.08, gt=0.001, le=0.5)
    lr_params: float = Field(default=0.08, gt=0.001, le=0.5)
    seed: int = Field(default=42)


class ExpressibilityRequest(BaseModel):
    n_qubits: int = Field(default=4, ge=4, le=6)
    max_layers: int = Field(default=5, ge=2, le=6)
    trials: int = Field(default=3, ge=1, le=6)
    max_steps: int = Field(default=45, ge=15, le=120)
    h_field: float = Field(default=1.0, ge=0.0, le=3.0)
    lr: float = Field(default=0.05, gt=0.001, le=0.3)
    seed: int = Field(default=42)


class GradientBenchmarkRequest(BaseModel):
    max_qubits: int = Field(default=6, ge=3, le=6)
    layers: int = Field(default=2, ge=1, le=3)
    include_qfi: bool = Field(default=True)
    seed: int = Field(default=42)


class EncodingAblationRequest(BaseModel):
    dataset: str = Field(default="digits_01")
    n_qubits: int = Field(default=4, ge=4, le=4)
    blocks: int = Field(default=2, ge=1, le=3)
    epochs: int = Field(default=18, ge=6, le=40)
    max_samples: int = Field(default=80, ge=36, le=140)
    lr: float = Field(default=0.12, gt=0.005, le=0.5)
    seed: int = Field(default=42)
    artifact_id: Optional[str] = Field(default=None)


@router.post("/dqas")
def dqas_endpoint(req: DqasRequest):
    try:
        return run_dqas_lab(
            target_state=req.target_state,
            layers=req.layers,
            epochs=req.epochs,
            finetune_epochs=req.finetune_epochs,
            lr_struct=req.lr_struct,
            lr_params=req.lr_params,
            seed=req.seed,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"DQAS simulation error: {exc}") from exc


@router.post("/expressibility")
def expressibility_endpoint(req: ExpressibilityRequest):
    try:
        return run_expressibility_lab(
            n_qubits=req.n_qubits,
            max_layers=req.max_layers,
            trials=req.trials,
            max_steps=req.max_steps,
            h_field=req.h_field,
            lr=req.lr,
            seed=req.seed,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Expressibility simulation error: {exc}") from exc


@router.post("/gradient-benchmark")
def gradient_benchmark_endpoint(req: GradientBenchmarkRequest):
    try:
        return run_gradient_benchmark_lab(
            max_qubits=req.max_qubits,
            layers=req.layers,
            include_qfi=req.include_qfi,
            seed=req.seed,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Gradient benchmark error: {exc}") from exc


@router.post("/encoding-ablation")
def encoding_ablation_endpoint(req: EncodingAblationRequest):
    try:
        return run_encoding_ablation_lab(
            dataset=req.dataset,
            n_qubits=req.n_qubits,
            blocks=req.blocks,
            epochs=req.epochs,
            max_samples=req.max_samples,
            lr=req.lr,
            seed=req.seed,
            artifact_id=req.artifact_id,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Encoding ablation error: {exc}") from exc


class NnVqeRequest(BaseModel):
    n_qubits: int = Field(default=4, ge=4, le=6)
    depth: int = Field(default=1, ge=1, le=2)
    lamb: float = Field(default=0.75, ge=0.0, le=2.5)
    hidden_units: int = Field(default=16, ge=8, le=48)
    epochs: int = Field(default=120, ge=30, le=300)
    lr: float = Field(default=0.03, gt=0.001, le=0.2)
    n_train: int = Field(default=11, ge=5, le=21)
    n_test: int = Field(default=33, ge=17, le=65)
    seed: int = Field(default=42)


@router.post("/nnvqe")
def nnvqe_endpoint(req: NnVqeRequest):
    try:
        return run_nnvqe_lab(
            n_qubits=req.n_qubits,
            depth=req.depth,
            lamb=req.lamb,
            hidden_units=req.hidden_units,
            epochs=req.epochs,
            lr=req.lr,
            n_train=req.n_train,
            n_test=req.n_test,
            seed=req.seed,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"NN-VQE simulation error: {exc}") from exc


class NoisyQmlRequest(BaseModel):
    dataset: str = Field(default="digits_01")
    p_noise: float = Field(default=0.05, ge=0.0, le=0.15)
    layers: int = Field(default=2, ge=1, le=3)
    noc: int = Field(default=8, ge=2, le=16)
    epochs: int = Field(default=16, ge=6, le=30)
    max_samples: int = Field(default=60, ge=36, le=100)
    lr: float = Field(default=0.14, gt=0.005, le=0.5)
    beta_init: float = Field(default=8.0, ge=1.0, le=30.0)
    seed: int = Field(default=42)
    artifact_id: Optional[str] = Field(default=None)


class CliffordSearchRequest(BaseModel):
    n_qubits: int = Field(default=4, ge=4, le=6)
    layers: int = Field(default=4, ge=2, le=6)
    epochs: int = Field(default=40, ge=15, le=100)
    lr: float = Field(default=0.2, gt=0.01, le=0.8)
    random_trials: int = Field(default=20, ge=10, le=50)
    seed: int = Field(default=42)


class ReadoutMitigationRequest(BaseModel):
    n_qubits: int = Field(default=3, ge=2, le=4)
    target_state: str = Field(default="ghz")
    p01: float = Field(default=0.08, ge=0.0, le=0.35)
    p10: float = Field(default=0.05, ge=0.0, le=0.35)
    shots: int = Field(default=2048, ge=128, le=16384)
    seed: int = Field(default=42)


class ShotGradientRequest(BaseModel):
    n_qubits: int = Field(default=4, ge=4, le=5)
    layers: int = Field(default=2, ge=1, le=3)
    repeats: int = Field(default=10, ge=4, le=20)
    seed: int = Field(default=42)


@router.post("/noisy-qml")
def noisy_qml_endpoint(req: NoisyQmlRequest):
    try:
        return run_noisy_qml_lab(
            dataset=req.dataset,
            p_noise=req.p_noise,
            layers=req.layers,
            noc=req.noc,
            epochs=req.epochs,
            max_samples=req.max_samples,
            lr=req.lr,
            beta_init=req.beta_init,
            seed=req.seed,
            artifact_id=req.artifact_id,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Noisy QML error: {exc}") from exc


@router.post("/clifford-search")
def clifford_search_endpoint(req: CliffordSearchRequest):
    try:
        return run_clifford_search_lab(
            n_qubits=req.n_qubits,
            layers=req.layers,
            epochs=req.epochs,
            lr=req.lr,
            random_trials=req.random_trials,
            seed=req.seed,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Clifford search error: {exc}") from exc


@router.post("/readout-mitigation")
def readout_mitigation_endpoint(req: ReadoutMitigationRequest):
    try:
        return run_readout_mitigation_lab(
            n_qubits=req.n_qubits,
            target_state=req.target_state,
            p01=req.p01,
            p10=req.p10,
            shots=req.shots,
            seed=req.seed,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Readout mitigation error: {exc}") from exc


@router.post("/shot-gradient")
def shot_gradient_endpoint(req: ShotGradientRequest):
    try:
        return run_shot_gradient_lab(
            n_qubits=req.n_qubits,
            layers=req.layers,
            repeats=req.repeats,
            seed=req.seed,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Shot gradient error: {exc}") from exc
