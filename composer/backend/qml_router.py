"""FastAPI router for the real QML backend (Slice 1).

Mounted at ``/api/qml`` in ``composer/backend/main.py`` — sibling of ``/api/eda``.
CPU-bound scikit-learn and PennyLane calls run inside the asyncio default executor
so the FastAPI event loop stays responsive.
"""

from __future__ import annotations

import asyncio
import logging
from typing import List, Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from qml import get_qml_capabilities
from qml.baselines import make_classification_dataset, run_classical_baselines
from qml.compare import compare_all_models, compare_uploaded_csv, inspect_csv_bytes
from qml.syllabus_labs import (
    run_healthcare_qcnn_lab,
    run_qft_lab,
    run_qiskit_intro_lab,
    run_quantum_perceptron_lab,
    run_shor_lab,
)
from qml.gradients import (
    compare_gradients,
    run_qng_vs_gd,
    sample_barren_plateaus,
)
from qml.kernels import (
    benchmark_quantum_kernel_multiseed,
    run_cv_tuned_comparison,
    train_quantum_kernel_classifier,
)
from qml.qcl import train_qcl_regression
from qml.quanvolution import filter_image_2d, train_quanvolution_classifier
from qml.vqc import train_vqc_classifier

logger = logging.getLogger("qml_api")
router = APIRouter(prefix="/api/qml", tags=["QML"])


class DatasetRequest(BaseModel):
    dataset: str = Field(
        default="breast_cancer",
        description="breast_cancer | wine | iris | digits | huang_quantum | moons | circles | linear",
    )
    n_samples: int = Field(default=200, ge=20, le=1000)
    noise: float = Field(default=0.15, ge=0.0, le=1.0)
    test_size: float = Field(default=0.2, ge=0.1, le=0.5)
    val_size: float = Field(default=0.15, ge=0.0, le=0.4)
    seed: int = 42


class CompareAllRequest(BaseModel):
    dataset: str = Field(
        default="breast_cancer",
        description="breast_cancer | wine | iris | digits | huang_quantum | moons | circles | linear",
    )
    n_samples: int = Field(default=160, ge=40, le=400)
    noise: float = Field(default=0.15, ge=0.0, le=1.0)
    n_qubits: Optional[int] = Field(default=None, ge=2, le=6)
    feature_map: str = Field(default="zz", description="zz | angle_ry | angle_rx")
    layers: int = Field(default=2, ge=1, le=4)
    scaler_type: str = Field(default="minmax_unit", description="minmax_unit | angle | minmax_sym | standard")
    input_scale: float = Field(default=0.5, gt=0.0, le=20.0)
    vqc_epochs: int = Field(default=20, ge=5, le=50)
    test_size: float = Field(default=0.2, ge=0.1, le=0.4)
    seed: int = 42


class BaselinesRequest(BaseModel):
    X_train: List[List[float]]
    y_train: List[int]
    X_test: List[List[float]]
    y_test: List[int]
    seed: int = 42


class KernelTrainRequest(BaseModel):
    X_train: List[List[float]]
    y_train: List[int]
    X_test: List[List[float]]
    y_test: List[int]
    X_val: Optional[List[List[float]]] = None
    y_val: Optional[List[int]] = None
    kernel_type: str = Field(default="pqk", description="pqk | fidelity")
    feature_map: str = Field(default="zz", description="zz | angle_ry | angle_rx")
    n_qubits: int = Field(default=2, ge=1, le=10)
    layers: int = Field(default=2, ge=1, le=6)
    entanglement: str = Field(default="linear", description="linear | ring | full")
    scaler_type: str = Field(default="minmax_unit", description="minmax_unit | angle | minmax_sym | standard")
    input_scale: float = Field(default=0.5, gt=0.0, le=20.0)
    gamma: Optional[float] = Field(default=None, gt=0.0)
    C: float = Field(default=1.0, gt=0.0)
    shots: Optional[int] = Field(default=None, ge=16, le=100000)
    cv_folds: int = Field(default=0, ge=0, le=10)
    grid_resolution: int = Field(default=0, ge=0, le=30)
    include_baselines: bool = True
    seed: int = 42


class KernelBenchmarkRequest(BaseModel):
    dataset: str = Field(default="moons", description="moons | circles | linear")
    n_samples: int = Field(default=200, ge=20, le=600)
    noise: float = Field(default=0.15, ge=0.0, le=1.0)
    seeds: Optional[List[int]] = Field(default=None, description="Defaults to [0..9]")
    kernel_type: str = Field(default="pqk", description="pqk | fidelity")
    feature_map: str = Field(default="zz", description="zz | angle_ry | angle_rx")
    n_qubits: int = Field(default=2, ge=1, le=10)
    layers: int = Field(default=2, ge=1, le=6)
    entanglement: str = Field(default="linear", description="linear | ring | full")
    scaler_type: str = Field(default="minmax_unit", description="minmax_unit | angle | minmax_sym | standard")
    input_scale: float = Field(default=0.5, gt=0.0, le=20.0)
    gamma: Optional[float] = Field(default=None, gt=0.0)
    C: float = Field(default=1.0, gt=0.0)
    shots: Optional[int] = Field(default=None, ge=16, le=100000)


class KernelCvCompareRequest(BaseModel):
    dataset: str = Field(default="moons", description="moons | circles | linear")
    n_samples: int = Field(default=200, ge=40, le=600)
    noise: float = Field(default=0.15, ge=0.0, le=1.0)
    seeds: Optional[List[int]] = Field(default=None, description="Defaults to [0..9]")
    cv_folds: int = Field(default=5, ge=2, le=10)


class GradientCompareRequest(BaseModel):
    n_qubits: int = Field(default=3, ge=1, le=8)
    layers: int = Field(default=2, ge=1, le=5)
    rule: str = Field(default="parameter-shift", description="parameter-shift | adjoint")
    shots: Optional[int] = Field(default=None, ge=16, le=100000)
    fd_eps: float = Field(default=1e-3, gt=0.0, le=0.1)
    cost_type: str = Field(default="local", description="local | global")
    seed: int = 42


class QngCompareRequest(BaseModel):
    n_qubits: int = Field(default=2, ge=1, le=4)
    layers: int = Field(default=2, ge=1, le=4)
    steps: int = Field(default=15, ge=2, le=60)
    lr: float = Field(default=0.2, gt=0.0, le=2.0)
    reg: float = Field(default=0.05, gt=0.0, le=2.0)
    seed: int = 42


class BarrenPlateausRequest(BaseModel):
    qubit_counts: Optional[List[int]] = Field(default=None, description="Defaults to [2, 4, 6, 8]")
    layers: int = Field(default=3, ge=1, le=6)
    n_samples: int = Field(default=24, ge=8, le=100)
    seed: int = 42


class VqcTrainRequest(BaseModel):
    X_train: List[List[float]]
    y_train: List[int]
    X_test: List[List[float]]
    y_test: List[int]
    feature_map: str = Field(default="zz", description="zz | angle_ry | angle_rx")
    n_qubits: int = Field(default=2, ge=1, le=6)
    layers: int = Field(default=2, ge=1, le=5)
    entanglement: str = Field(default="linear", description="linear | ring | full")
    scaler_type: str = Field(default="minmax_unit", description="minmax_unit | angle | minmax_sym | standard")
    input_scale: float = Field(default=0.5, gt=0.0, le=20.0)
    epochs: int = Field(default=25, ge=2, le=80)
    lr: float = Field(default=0.12, gt=0.0, le=2.0)
    optimizer: str = Field(default="adam", description="adam | gd")
    shots: Optional[int] = Field(default=None, ge=16, le=100000)
    grid_resolution: int = Field(default=16, ge=0, le=25)
    include_baselines: bool = True
    seed: int = 42


class QclRegressRequest(BaseModel):
    target_fn: str = Field(default="sin", description="sin | sinc | abs | quad")
    n_samples: int = Field(default=32, ge=10, le=120)
    n_qubits: int = Field(default=2, ge=2, le=4)
    layers: int = Field(default=4, ge=1, le=6)
    epochs: int = Field(default=60, ge=5, le=200)
    lr: float = Field(default=0.08, gt=0.0, le=1.0)
    seed: int = 42


class QuanvFilterRequest(BaseModel):
    image_2d: List[List[float]]
    stride: int = Field(default=1, ge=1, le=4)
    entangler: str = Field(default="cnot-ring", description="cnot-ring | separable")


class QuanvTrainRequest(BaseModel):
    n_per_class: int = Field(default=24, ge=8, le=50)
    entangler: str = Field(default="cnot-ring", description="cnot-ring | separable")
    stride: int = Field(default=2, ge=1, le=4)
    seed: int = 42


@router.get("/status")
async def qml_status():
    """Return installed QML scientific dependencies and readiness flags."""
    return {
        "status": "ok",
        "router": "/api/qml",
        **get_qml_capabilities(),
    }


@router.post("/datasets")
async def qml_make_dataset(req: DatasetRequest):
    """Generate a seeded, stratified train/val/test classification dataset."""
    try:
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            None,
            lambda: make_classification_dataset(
                dataset=req.dataset,
                n_samples=req.n_samples,
                noise=req.noise,
                test_size=req.test_size,
                val_size=req.val_size,
                seed=req.seed,
            ),
        )
        return {"status": "success", **result}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Dataset generation failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/baselines")
async def qml_baselines(req: BaselinesRequest):
    """Train real scikit-learn classical baselines (no hardcoded floors)."""
    try:
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            None,
            lambda: run_classical_baselines(
                X_train=req.X_train,
                y_train=req.y_train,
                X_test=req.X_test,
                y_test=req.y_test,
                seed=req.seed,
            ),
        )
        return {"status": "success", **result}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Baseline training failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/kernel/train")
async def qml_kernel_train(req: KernelTrainRequest):
    """Train a real PennyLane PQK or Fidelity Quantum Kernel SVM."""
    try:
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            None,
            lambda: train_quantum_kernel_classifier(
                X_train=req.X_train,
                y_train=req.y_train,
                X_test=req.X_test,
                y_test=req.y_test,
                X_val=req.X_val,
                y_val=req.y_val,
                kernel_type=req.kernel_type,
                feature_map=req.feature_map,
                n_qubits=req.n_qubits,
                layers=req.layers,
                entanglement=req.entanglement,
                scaler_type=req.scaler_type,
                input_scale=req.input_scale,
                gamma=req.gamma,
                C=req.C,
                shots=req.shots,
                cv_folds=req.cv_folds,
                grid_resolution=req.grid_resolution,
                include_baselines=req.include_baselines,
                seed=req.seed,
            ),
        )
        return {"status": "success", **result}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Quantum kernel training failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/kernel/benchmark")
async def qml_kernel_benchmark(req: KernelBenchmarkRequest):
    """Run a multi-seed honest mean ± std comparison vs all 4 classical baselines."""
    try:
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            None,
            lambda: benchmark_quantum_kernel_multiseed(
                dataset=req.dataset,
                n_samples=req.n_samples,
                noise=req.noise,
                seeds=req.seeds,
                kernel_type=req.kernel_type,
                feature_map=req.feature_map,
                n_qubits=req.n_qubits,
                layers=req.layers,
                entanglement=req.entanglement,
                scaler_type=req.scaler_type,
                input_scale=req.input_scale,
                gamma=req.gamma,
                C=req.C,
                shots=req.shots,
            ),
        )
        return {"status": "success", **result}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Multi-seed benchmark failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/kernel/cv-compare")
async def qml_kernel_cv_compare(req: KernelCvCompareRequest):
    """Equal-budget (12 candidates each) CV-selected comparison across seeds."""
    try:
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            None,
            lambda: run_cv_tuned_comparison(
                dataset=req.dataset,
                n_samples=req.n_samples,
                noise=req.noise,
                seeds=req.seeds,
                cv_folds=req.cv_folds,
            ),
        )
        return {"status": "success", **result}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("CV-tuned comparison failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/gradients/compare")
async def qml_gradients_compare(req: GradientCompareRequest):
    """Compare real PennyLane parameter-shift/adjoint gradients vs finite differences."""
    try:
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            None,
            lambda: compare_gradients(
                n_qubits=req.n_qubits,
                layers=req.layers,
                rule=req.rule,
                shots=req.shots,
                fd_eps=req.fd_eps,
                cost_type=req.cost_type,
                seed=req.seed,
            ),
        )
        return {"status": "success", **result}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Gradient comparison failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/gradients/qng")
async def qml_gradients_qng(req: QngCompareRequest):
    """Compare real PennyLane QNGOptimizer vs GradientDescentOptimizer."""
    try:
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            None,
            lambda: run_qng_vs_gd(
                n_qubits=req.n_qubits,
                layers=req.layers,
                steps=req.steps,
                lr=req.lr,
                reg=req.reg,
                seed=req.seed,
            ),
        )
        return {"status": "success", **result}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("QNG vs GD comparison failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/gradients/barren-plateaus")
async def qml_barren_plateaus(req: BarrenPlateausRequest):
    """Sample real gradient variance across qubit counts (global vs local cost)."""
    try:
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            None,
            lambda: sample_barren_plateaus(
                qubit_counts=req.qubit_counts,
                layers=req.layers,
                n_samples=req.n_samples,
                seed=req.seed,
            ),
        )
        return {"status": "success", **result}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Barren plateau sampling failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/vqc/train")
async def qml_vqc_train(req: VqcTrainRequest):
    """Train a real PennyLane Variational Quantum Classifier (Adam / GD)."""
    try:
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            None,
            lambda: train_vqc_classifier(
                X_train=req.X_train,
                y_train=req.y_train,
                X_test=req.X_test,
                y_test=req.y_test,
                feature_map=req.feature_map,
                n_qubits=req.n_qubits,
                layers=req.layers,
                entanglement=req.entanglement,
                scaler_type=req.scaler_type,
                input_scale=req.input_scale,
                epochs=req.epochs,
                lr=req.lr,
                optimizer=req.optimizer,
                shots=req.shots,
                grid_resolution=req.grid_resolution,
                include_baselines=req.include_baselines,
                seed=req.seed,
            ),
        )
        return {"status": "success", **result}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("VQC training failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/qcl/regress")
async def qml_qcl_regress(req: QclRegressRequest):
    """Train a real PennyLane data-reuploading QCL regression model."""
    try:
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            None,
            lambda: train_qcl_regression(
                target_fn=req.target_fn,
                n_samples=req.n_samples,
                n_qubits=req.n_qubits,
                layers=req.layers,
                epochs=req.epochs,
                lr=req.lr,
                seed=req.seed,
            ),
        )
        return {"status": "success", **result}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("QCL regression failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/quanvolution/filter")
async def qml_quanvolution_filter(req: QuanvFilterRequest):
    """Apply real 4-qubit PennyLane 2x2 quanvolution filter to a 2D image."""
    try:
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            None,
            lambda: filter_image_2d(
                image_2d=req.image_2d,
                stride=req.stride,
                entangler=req.entangler,
            ),
        )
        return {"status": "success", **result}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Quanvolution filtering failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/compare")
async def qml_compare_all(req: CompareAllRequest):
    """Compare 4 classical + 3 quantum models (including non-SVM VQC) on the exact same split."""
    try:
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            None,
            lambda: compare_all_models(
                dataset=req.dataset,
                n_samples=req.n_samples,
                noise=req.noise,
                n_qubits=req.n_qubits,
                feature_map=req.feature_map,
                layers=req.layers,
                scaler_type=req.scaler_type,
                input_scale=req.input_scale,
                vqc_epochs=req.vqc_epochs,
                test_size=req.test_size,
                seed=req.seed,
            ),
        )
        return {"status": "success", **result}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Compare all models failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/csv/inspect")
async def qml_csv_inspect(file: UploadFile = File(...)):
    """Inspect a student-uploaded CSV and return column types, binary targets & preview."""
    try:
        raw_bytes = await file.read()
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(None, lambda: inspect_csv_bytes(raw_bytes))
        return {"status": "success", "filename": file.filename or "student_data.csv", **result}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("CSV inspection failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/compare/upload")
async def qml_compare_upload(
    file: UploadFile = File(...),
    target_column: Optional[str] = Form(default=None),
    n_qubits: int = Form(default=4),
    feature_map: str = Form(default="zz"),
    layers: int = Form(default=2),
    scaler_type: str = Form(default="minmax_unit"),
    input_scale: float = Form(default=0.5),
    vqc_epochs: int = Form(default=20),
    test_size: float = Form(default=0.2),
    seed: int = Form(default=42),
):
    """Run ALL 7 models (4 classical + 3 quantum) on a real student-uploaded CSV."""
    try:
        raw_bytes = await file.read()
        fname = file.filename or "student_data.csv"
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            None,
            lambda: compare_uploaded_csv(
                raw_bytes=raw_bytes,
                filename=fname,
                target_column=target_column,
                n_qubits=n_qubits,
                feature_map=feature_map,
                layers=layers,
                scaler_type=scaler_type,
                input_scale=input_scale,
                vqc_epochs=vqc_epochs,
                test_size=test_size,
                seed=seed,
            ),
        )
        return {"status": "success", **result}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Compare upload failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


class ShorRequest(BaseModel):
    N: int = Field(default=15, ge=6, le=77)
    a: int = Field(default=7, ge=2, le=76)
    counting_qubits: int = Field(default=6, ge=4, le=8)


class QftRequest(BaseModel):
    n_qubits: int = Field(default=3, ge=2, le=5)
    input_state: str = Field(default="basis_1")
    basis_index: int = Field(default=1, ge=0, le=31)
    include_inverse: bool = True


class PerceptronRequest(BaseModel):
    task: str = Field(default="xor")
    epochs: int = Field(default=40, ge=10, le=100)
    lr: float = Field(default=0.2, gt=0.0, le=2.0)
    seed: int = 42


class HealthcareQcnnRequest(BaseModel):
    n_samples: int = Field(default=160, ge=60, le=569)
    epochs: int = Field(default=25, ge=8, le=50)
    lr: float = Field(default=0.12, gt=0.0, le=1.0)
    seed: int = 42


class QiskitIntroRequest(BaseModel):
    preset: str = Field(default="bell_phi_plus")


@router.post("/syllabus/shor")
async def qml_syllabus_shor(req: ShorRequest):
    try:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(None, lambda: run_shor_lab(N=req.N, a=req.a, counting_qubits=req.counting_qubits))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Shor lab failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/syllabus/qft")
async def qml_syllabus_qft(req: QftRequest):
    try:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(
            None,
            lambda: run_qft_lab(
                n_qubits=req.n_qubits,
                input_state=req.input_state,
                basis_index=req.basis_index,
                include_inverse=req.include_inverse,
            ),
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/syllabus/perceptron")
async def qml_syllabus_perceptron(req: PerceptronRequest):
    try:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(
            None,
            lambda: run_quantum_perceptron_lab(task=req.task, epochs=req.epochs, lr=req.lr, seed=req.seed),
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/syllabus/healthcare-qcnn")
async def qml_syllabus_healthcare_qcnn(req: HealthcareQcnnRequest):
    try:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(
            None,
            lambda: run_healthcare_qcnn_lab(n_samples=req.n_samples, epochs=req.epochs, lr=req.lr, seed=req.seed),
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/syllabus/qiskit-intro")
async def qml_syllabus_qiskit_intro(req: QiskitIntroRequest):
    try:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(None, lambda: run_qiskit_intro_lab(preset=req.preset))
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/quanvolution/train")
async def qml_quanvolution_train(req: QuanvTrainRequest):
    """Train a real 2x2 PennyLane Quanvolution + LogisticRegression classifier vs classical."""
    try:
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            None,
            lambda: train_quanvolution_classifier(
                n_per_class=req.n_per_class,
                entangler=req.entangler,
                stride=req.stride,
                seed=req.seed,
            ),
        )
        return {"status": "success", **result}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Quanvolution training failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc
