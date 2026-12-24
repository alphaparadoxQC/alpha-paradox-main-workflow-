"""FastAPI router for multi-format upload inspection, preprocessing, unseen-sample prediction, and artifact exports."""

from __future__ import annotations

import asyncio
import uuid
from typing import Any, Dict, List, Optional

import numpy as np
from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field

from ingest.artifact_store import ARTIFACT_STORE, _to_json_safe
from ingest.export_builder import build_export_payload
from ingest.parsers import (
    parse_chem_bio_bytes,
    parse_graph_causal_bytes,
    parse_nlp_bytes,
    parse_qfl_shards,
    parse_quantum_native_bytes,
    parse_scientific_bytes,
    parse_tabular_bytes,
    parse_vision_uploads,
)
from ingest.preprocess_pipeline import fit_transform_tabular
from ingest.registry import detect_file_modality, get_ingest_capabilities

router = APIRouter(tags=["Universal Data Ingestion & Exports"])


class PrepareArtifactRequest(BaseModel):
    artifact_id: str
    target_column: Optional[str] = None
    feature_columns: Optional[List[str]] = None
    n_qubits: int = Field(default=4, ge=2, le=12)
    reduction: str = "pca"
    scaler_type: str = "minmax_sym"
    missing_strategy: str = "mean"
    categorical_strategy: str = "ordinal"
    test_size: float = Field(default=0.25, ge=0.1, le=0.5)
    task_hint: str = "auto"
    image_size: int = Field(default=16, ge=4, le=32)
    rgb: bool = False
    seed: int = 42


class UnseenPredictRequest(BaseModel):
    run_id: str
    sample: List[Any]


@router.get("/api/ingest/capabilities")
async def ingest_capabilities():
    return get_ingest_capabilities()


@router.post("/api/ingest/inspect")
async def inspect_uploaded_files(
    files: List[UploadFile] = File(...),
    modality_hint: str = Form(default="auto"),
    image_size: int = Form(default=16),
    rgb: bool = Form(default=False),
):
    if not files:
        raise HTTPException(status_code=400, detail="At least one file is required.")

    raw_items = []
    for f in files:
        data = await f.read()
        raw_items.append((f.filename or "upload.csv", data))

    try:
        # Multi-file special cases: QFL shards vs image batches
        first_name, first_bytes = raw_items[0]
        detected = detect_file_modality(first_name, first_bytes)
        modality = detected["modality"] if modality_hint == "auto" else modality_hint

        if modality_hint == "qfl_shards" or (
            len(raw_items) > 1
            and all(detect_file_modality(n, b)["modality"] in ("tabular", "scientific") for n, b in raw_items)
        ):
            parsed = parse_qfl_shards(raw_items)
            art_id = ARTIFACT_STORE.put_raw_upload(parsed, prefix="qfl")
            return {
                "artifact_id": art_id,
                "modality": "qfl_shards",
                "target_labs": ["mtech.qfl"],
                "meta": {
                    "n_clients": parsed["n_clients"],
                    "clients": [
                        {"client_id": c["client_id"], "rows": int(len(c["X"])), "dims": int(c["X"].shape[1])}
                        for c in parsed["clients"]
                    ],
                },
            }

        if modality == "vision" or len(raw_items) > 1:
            parsed = parse_vision_uploads(raw_items, target_size=image_size, rgb=rgb)
            art_id = ARTIFACT_STORE.put_raw_upload(parsed, prefix="vis")
            return {
                "artifact_id": art_id,
                "modality": "vision",
                "target_labs": ["btech.vision", "phd.qnas"],
                "meta": parsed["meta"],
                "filenames": parsed["filenames"][:24],
                "labels": parsed["labels"][:24],
                "previews": _to_json_safe(parsed["images_gray"][:12]),
            }

        if modality == "tabular":
            parsed = parse_tabular_bytes(first_name, first_bytes)
            art_id = ARTIFACT_STORE.put_raw_upload(parsed, prefix="tab")
            return {
                "artifact_id": art_id,
                "modality": "tabular",
                "target_labs": detected["target_labs"],
                "filename": parsed["filename"],
                "rowCount": parsed["rowCount"],
                "colCount": parsed["colCount"],
                "columns": parsed["columns"],
                "suggestedTarget": parsed["suggestedTarget"],
                "suggestedFeatures": parsed["suggestedFeatures"],
                "preview": _to_json_safe(parsed["preview"]),
            }

        if modality == "scientific":
            parsed = parse_scientific_bytes(first_name, first_bytes)
            art_id = ARTIFACT_STORE.put_raw_upload(parsed, prefix="sci")
            return {
                "artifact_id": art_id,
                "modality": "scientific",
                "target_labs": detected["target_labs"],
                "meta": _to_json_safe(parsed["meta"]),
            }

        if modality == "graph_causal":
            parsed = parse_graph_causal_bytes(first_name, first_bytes)
            art_id = ARTIFACT_STORE.put_raw_upload(parsed, prefix="grp")
            return {
                "artifact_id": art_id,
                "modality": "graph_causal",
                "submodality": parsed.get("submodality"),
                "target_labs": detected["target_labs"],
                "meta": _to_json_safe(parsed["meta"]),
            }

        if modality == "nlp":
            parsed = parse_nlp_bytes(first_name, first_bytes)
            art_id = ARTIFACT_STORE.put_raw_upload(parsed, prefix="nlp")
            return {
                "artifact_id": art_id,
                "modality": "nlp",
                "target_labs": detected["target_labs"],
                "meta": _to_json_safe(parsed["meta"]),
                "samples_preview": parsed["samples"][:6],
            }

        if modality == "chem_bio":
            parsed = parse_chem_bio_bytes(first_name, first_bytes)
            art_id = ARTIFACT_STORE.put_raw_upload(parsed, prefix="bio")
            return {
                "artifact_id": art_id,
                "modality": "chem_bio",
                "submodality": parsed.get("submodality"),
                "target_labs": detected["target_labs"],
                "meta": _to_json_safe(parsed["meta"]),
            }

        parsed = parse_quantum_native_bytes(first_name, first_bytes)
        art_id = ARTIFACT_STORE.put_raw_upload(parsed, prefix="qnat")
        return {
            "artifact_id": art_id,
            "modality": "quantum_native",
            "submodality": parsed.get("submodality"),
            "target_labs": detected["target_labs"],
            "meta": _to_json_safe(parsed["meta"]),
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Ingestion error: {exc}") from exc


@router.post("/api/ingest/prepare")
async def prepare_artifact(req: PrepareArtifactRequest):
    raw = ARTIFACT_STORE.get_artifact(req.artifact_id)
    if raw is None:
        raise HTTPException(status_code=404, detail=f"Artifact '{req.artifact_id}' not found.")

    mod = raw.get("modality")
    if mod == "tabular":
        df = raw["dataframe"]
        fcols = req.feature_columns or raw.get("suggestedFeatures") or [c for c in df.columns if c != req.target_column]
        tcol = req.target_column if req.target_column in df.columns else raw.get("suggestedTarget")
        if tcol and tcol in fcols:
            fcols = [c for c in fcols if c != tcol]
        X_raw = df[fcols].values
        y_raw = df[tcol].values if (tcol and req.task_hint != "unsupervised") else None
        prepared = fit_transform_tabular(
            X_raw,
            y_raw,
            feature_names=fcols,
            n_qubits=req.n_qubits,
            reduction=req.reduction,
            scaler_type=req.scaler_type,
            missing_strategy=req.missing_strategy,
            categorical_strategy=req.categorical_strategy,
            test_size=req.test_size,
            task_hint=req.task_hint,
            seed=req.seed,
        )
        prepared["source_artifact_id"] = req.artifact_id
        prep_id = ARTIFACT_STORE.put_prepared(prepared, prefix="prep")
        return {
            "prepared_id": prep_id,
            "artifact_id": prep_id,
            "modality": "tabular",
            "task_type": prepared["task_type"],
            "n_qubits": prepared["n_qubits"],
            "meta": prepared["meta"],
            "X_preview": _to_json_safe(prepared["X_all"][:120]),
            "X_preview_2d": _to_json_safe(prepared["X_all_2d"][:120]),
            "y_preview": _to_json_safe(prepared["y_all"][:120]) if prepared["y_all"] is not None else None,
        }

    if mod == "scientific" and raw.get("X") is not None:
        prepared = fit_transform_tabular(
            raw["X"],
            raw.get("y"),
            n_qubits=req.n_qubits,
            reduction=req.reduction,
            scaler_type=req.scaler_type,
            test_size=req.test_size,
            task_hint=req.task_hint,
            seed=req.seed,
        )
        prepared["source_artifact_id"] = req.artifact_id
        prepared["arrays"] = raw.get("arrays")
        prep_id = ARTIFACT_STORE.put_prepared(prepared, prefix="prep")
        return {
            "prepared_id": prep_id,
            "artifact_id": prep_id,
            "modality": "tabular",
            "task_type": prepared["task_type"],
            "n_qubits": prepared["n_qubits"],
            "meta": prepared["meta"],
            "X_preview": _to_json_safe(prepared["X_all"][:120]),
            "X_preview_2d": _to_json_safe(prepared["X_all_2d"][:120]),
            "y_preview": _to_json_safe(prepared["y_all"][:120]) if prepared["y_all"] is not None else None,
        }

    if mod == "vision":
        imgs = raw.get("images_gray")
        previews = _to_json_safe(imgs[:12]) if imgs is not None and len(imgs) > 0 else []
        return {
            "prepared_id": req.artifact_id,
            "artifact_id": req.artifact_id,
            "modality": "vision",
            "meta": _to_json_safe(raw.get("meta", {})),
            "filenames": raw.get("filenames", [])[:12],
            "labels": _to_json_safe(raw.get("labels", [])[:12]),
            "previews": previews,
            "image_preview": previews[0] if previews else None,
        }

    return {
        "prepared_id": req.artifact_id,
        "artifact_id": req.artifact_id,
        "modality": mod,
        "meta": _to_json_safe(raw.get("meta", {})),
    }


@router.post("/api/labs/predict")
async def predict_unseen_sample(req: UnseenPredictRequest):
    run_rec = ARTIFACT_STORE.get_run(req.run_id)
    if run_rec is None:
        raise HTTPException(status_code=404, detail=f"Run '{req.run_id}' not found.")
    predictor = run_rec.get("extra", {}).get("predictor")
    if not callable(predictor):
        raise HTTPException(status_code=400, detail=f"Run '{req.run_id}' does not support single-sample probing.")
    try:
        out = predictor(req.sample)
        return _to_json_safe({"run_id": req.run_id, "topic": run_rec["topic"], **out})
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Unseen prediction error: {exc}") from exc


@router.get("/api/runs/{run_id}/export")
async def export_run_artifact(run_id: str, kind: str = "json"):
    run_rec = ARTIFACT_STORE.get_run(run_id)
    if run_rec is None:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found.")
    try:
        data, media_type, filename = build_export_payload(run_rec, kind)
        return Response(
            content=data,
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


_ASYNC_LAB_JOBS: Dict[str, Dict[str, Any]] = {}


class AsyncLabSubmitRequest(BaseModel):
    tier: str  # btech | mtech | phd
    topic: str
    payload: Dict[str, Any] = Field(default_factory=dict)


@router.post("/api/labs/async/submit")
async def submit_async_lab_job(req: AsyncLabSubmitRequest, background_tasks: BackgroundTasks):
    job_id = f"job_{uuid.uuid4().hex[:10]}"
    _ASYNC_LAB_JOBS[job_id] = {"job_id": job_id, "status": "running", "progress": 15, "result": None, "error": None}

    async def _runner():
        try:
            if req.tier == "btech":
                from btech_router import (
                    AnomalyRequest, ClusteringSmoteRequest, CombinatorialRequest, FeatureSelectionRequest,
                    KnnGroverRequest, QsvmRequest, VisionRequest,
                    run_btech_anomaly, run_btech_clustering_smote, run_btech_combinatorial,
                    run_btech_feature_selection, run_btech_knn_grover, run_btech_qsvm, run_btech_vision,
                )
                dispatch = {
                    "qsvm": (run_btech_qsvm, QsvmRequest),
                    "knn-grover": (run_btech_knn_grover, KnnGroverRequest),
                    "clustering-smote": (run_btech_clustering_smote, ClusteringSmoteRequest),
                    "combinatorial": (run_btech_combinatorial, CombinatorialRequest),
                    "feature-selection": (run_btech_feature_selection, FeatureSelectionRequest),
                    "vision": (run_btech_vision, VisionRequest),
                    "anomaly": (run_btech_anomaly, AnomalyRequest),
                }
            elif req.tier == "mtech":
                from mtech_router import (
                    LinAlgRequest, NonConvexVqaRequest, QbmRequest, QbnRequest, QflRequest,
                    QgnnRequest, QnlpRequest, QrlRequest, RoboticsRequest, TimeSeriesRequest,
                    run_mtech_linalg, run_mtech_nonconvex_vqa, run_mtech_qbm, run_mtech_qbn,
                    run_mtech_qfl, run_mtech_qgnn, run_mtech_qnlp, run_mtech_qrl,
                    run_mtech_robotics, run_mtech_timeseries,
                )
                dispatch = {
                    "linalg": (run_mtech_linalg, LinAlgRequest),
                    "qbm": (run_mtech_qbm, QbmRequest),
                    "nonconvex-vqa": (run_mtech_nonconvex_vqa, NonConvexVqaRequest),
                    "qrl": (run_mtech_qrl, QrlRequest),
                    "qfl": (run_mtech_qfl, QflRequest),
                    "qnlp": (run_mtech_qnlp, QnlpRequest),
                    "qgnn": (run_mtech_qgnn, QgnnRequest),
                    "qbn": (run_mtech_qbn, QbnRequest),
                    "timeseries": (run_mtech_timeseries, TimeSeriesRequest),
                    "robotics": (run_mtech_robotics, RoboticsRequest),
                }
            else:
                from phd_router import (
                    ChemistryRequest, ComplexityRequest, GenerativeRequest, PinnPdeRequest,
                    QecPulseRequest, QnasRequest, TdaRequest, TrainabilityRequest, XaiShapleyRequest,
                    run_phd_chemistry, run_phd_complexity, run_phd_generative, run_phd_pinn_pde,
                    run_phd_qec_pulse, run_phd_qnas, run_phd_tda, run_phd_trainability, run_phd_xai_shapley,
                )
                dispatch = {
                    "generative": (run_phd_generative, GenerativeRequest),
                    "tda": (run_phd_tda, TdaRequest),
                    "chemistry": (run_phd_chemistry, ChemistryRequest),
                    "complexity": (run_phd_complexity, ComplexityRequest),
                    "trainability": (run_phd_trainability, TrainabilityRequest),
                    "pinn-pde": (run_phd_pinn_pde, PinnPdeRequest),
                    "qnas": (run_phd_qnas, QnasRequest),
                    "xai-shapley": (run_phd_xai_shapley, XaiShapleyRequest),
                    "qec-pulse": (run_phd_qec_pulse, QecPulseRequest),
                }
            if req.topic not in dispatch:
                raise ValueError(f"Unknown topic '{req.topic}' for tier '{req.tier}'.")
            fn, model_cls = dispatch[req.topic]
            _ASYNC_LAB_JOBS[job_id]["progress"] = 50
            out = await fn(model_cls(**req.payload))
            _ASYNC_LAB_JOBS[job_id].update({"status": "completed", "progress": 100, "result": out})
        except Exception as err:
            _ASYNC_LAB_JOBS[job_id].update({"status": "failed", "progress": 100, "error": str(err)})

    background_tasks.add_task(_runner)
    return {"job_id": job_id, "status": "running", "progress": 15}


@router.get("/api/labs/async/{job_id}")
async def get_async_lab_job(job_id: str):
    if job_id not in _ASYNC_LAB_JOBS:
        raise HTTPException(status_code=404, detail=f"Async lab job '{job_id}' not found.")
    return _ASYNC_LAB_JOBS[job_id]
