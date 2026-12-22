"""Thread-safe local cache for prepared artifacts and run outputs with TTL eviction."""

from __future__ import annotations

import json
import os
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Dict, Optional

import numpy as np


def _to_json_safe(obj: Any) -> Any:
    if isinstance(obj, np.ndarray):
        return obj.tolist()
    if isinstance(obj, (np.floating, np.integer)):
        return obj.item()
    if isinstance(obj, (np.bool_,)):
        return bool(obj)
    if isinstance(obj, dict):
        return {str(k): _to_json_safe(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_to_json_safe(v) for v in obj]
    return obj


class ArtifactStore:
    """In-memory + disk-backed artifact & run store under backend/.cache/artifacts."""

    def __init__(self, ttl_seconds: int = 7200, max_items: int = 128) -> None:
        base = Path(__file__).resolve().parent.parent / ".cache" / "artifacts"
        base.mkdir(parents=True, exist_ok=True)
        self.base_dir = base
        self.ttl_seconds = ttl_seconds
        self.max_items = max_items
        self._lock = threading.Lock()
        self._artifacts: Dict[str, Dict[str, Any]] = {}
        self._runs: Dict[str, Dict[str, Any]] = {}

    def _evict_expired(self) -> None:
        now = time.time()
        for store in (self._artifacts, self._runs):
            expired = [k for k, v in store.items() if now - v.get("created_at", now) > self.ttl_seconds]
            for k in expired:
                store.pop(k, None)
            if len(store) > self.max_items:
                oldest = sorted(store.items(), key=lambda kv: kv[1].get("created_at", 0))
                for k, _ in oldest[: len(store) - self.max_items]:
                    store.pop(k, None)

    def put_raw_upload(self, payload: Dict[str, Any], prefix: str = "raw") -> str:
        item_id = f"{prefix}_{uuid.uuid4().hex[:12]}"
        with self._lock:
            self._evict_expired()
            payload = dict(payload)
            payload["id"] = item_id
            payload["created_at"] = time.time()
            self._artifacts[item_id] = payload
        return item_id

    def get_artifact(self, artifact_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            self._evict_expired()
            item = self._artifacts.get(artifact_id)
        if item is not None:
            return item
        meta_path = self.base_dir / f"{artifact_id}.json"
        if meta_path.exists():
            try:
                loaded = json.loads(meta_path.read_text(encoding="utf-8"))
                with self._lock:
                    self._artifacts[artifact_id] = loaded
                return loaded
            except Exception:
                return None
        return None

    def put_prepared(self, payload: Dict[str, Any], prefix: str = "prep") -> str:
        item_id = self.put_raw_upload(payload, prefix=prefix)
        summary_path = self.base_dir / f"{item_id}_summary.json"
        try:
            summary = {
                "id": item_id,
                "modality": payload.get("modality"),
                "meta": _to_json_safe(payload.get("meta", {})),
            }
            summary_path.write_text(json.dumps(summary), encoding="utf-8")
        except Exception:
            pass
        return item_id

    def put_run(self, topic: str, result: Dict[str, Any], extra: Optional[Dict[str, Any]] = None) -> str:
        run_id = f"run_{topic.replace('.', '_')}_{uuid.uuid4().hex[:10]}"
        record = {
            "run_id": run_id,
            "topic": topic,
            "created_at": time.time(),
            "result": result,
            "extra": extra or {},
        }
        with self._lock:
            self._evict_expired()
            self._runs[run_id] = record
        return run_id

    def get_run(self, run_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            self._evict_expired()
            return self._runs.get(run_id)


ARTIFACT_STORE = ArtifactStore()
