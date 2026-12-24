"""Lightweight local FastAPI runner for ALL working QML, Universal Upload & EDA routers.

Skips Docker/Celery/Redis/Supabase so students & researchers can run real
PennyLane + scikit-learn + CSV upload + BTech/MTech/TFQ/Qiskit/Photonic APIs
with one command:

    python run_qml_server.py
"""

from __future__ import annotations

import importlib
import logging
import sys
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

_DIR = Path(__file__).resolve().parent
if str(_DIR) not in sys.path:
    sys.path.insert(0, str(_DIR))

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("qml_server")

app = FastAPI(title="Alpha Paradox QML & Universal Labs Server", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ROUTERS = [
    ("qml_router", "router"),
    ("eda_router", "router"),
    ("qml_datasets", "router"),
    ("photonic_qonn", "router"),
    ("qiskit_ml_router", "router"),
    ("qiskit_ml_router", "alias_router"),
    ("tfq_mnist_router", "router"),
    ("tfq_quantum_data_router", "router"),
    ("tfq_gradients_router", "router"),
    ("tfq_barren_plateaus_router", "router"),
    ("tfq_qcnn_router", "router"),
    ("tfq_noise_router", "router"),
    ("tfq_research_tools_router", "router"),
    ("tfq_qrl_router", "router"),
    ("data_reuploading_router", "router"),
    ("low_depth_images_router", "router"),
    ("adversarial_qml_router", "router"),
    ("variational_classifier_router", "router"),
    ("ensemble_multi_qpu_router", "router"),
    ("ingest_router", "router"),
    ("btech_router", "router"),
    ("mtech_router", "router"),
    ("phd_router", "router"),  # Requires PyTorch (optional)
    ("dvae_grbm_router", "router"),  # Optional PhD studio
    ("tc_qml_router", "router"),  # Requires PyTorch (optional)
    ("chem_bio_router", "router"),
    ("terminal_router", "router"),
]

loaded = []
skipped = []
for mod_name, attr in ROUTERS:
    try:
        mod = importlib.import_module(mod_name)
        app.include_router(getattr(mod, attr))
        loaded.append(mod_name)
    except Exception as exc:
        skipped.append({"module": mod_name, "reason": str(exc)})
        logger.warning("Skipped optional router '%s': %s", mod_name, exc)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "loaded_routers": loaded,
        "skipped_routers": skipped,
        "total_loaded": len(loaded),
    }


if __name__ == "__main__":
    logger.info("Starting server with %d/%d routers loaded.", len(loaded), len(ROUTERS))
    uvicorn.run(app, host="127.0.0.1", port=8000)
