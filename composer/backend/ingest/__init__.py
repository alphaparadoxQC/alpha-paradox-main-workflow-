"""Universal multi-format researcher ingestion, preprocessing, and artifact export hub."""

from .registry import FORMAT_CATALOG, detect_file_modality, get_ingest_capabilities
from .artifact_store import ARTIFACT_STORE

__all__ = [
    "FORMAT_CATALOG",
    "detect_file_modality",
    "get_ingest_capabilities",
    "ARTIFACT_STORE",
]
