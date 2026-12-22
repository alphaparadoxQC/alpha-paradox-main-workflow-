"""Parser for tabular & structured files (.csv, .tsv, .xlsx, .parquet, .json, .yaml, .log)."""

from __future__ import annotations

import io
import json
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
try:
    import yaml
except ImportError:
    yaml = None


def _df_to_inspection(df: pd.DataFrame, filename: str) -> Dict[str, Any]:
    df = df.copy()
    df.columns = [str(c).strip() or f"col_{i}" for i, c in enumerate(df.columns)]
    n_rows, n_cols = df.shape
    columns = []
    suggested_target = None
    suggested_features = []

    for col in df.columns:
        series = df[col]
        n_missing = int(series.isna().sum())
        n_unique = int(series.nunique(dropna=True))
        is_num = bool(pd.api.types.is_numeric_dtype(series))
        col_type = "integer" if pd.api.types.is_integer_dtype(series) else ("numeric" if is_num else "categorical")
        lower_name = col.lower()
        sample_vals = [str(v) for v in series.dropna().head(3).tolist()]
        if any(k in lower_name for k in ("time", "date", "timestamp")) and not is_num:
            col_type = "timestamp"
        columns.append({
            "name": col,
            "type": col_type,
            "uniqueCount": n_unique,
            "missingCount": n_missing,
            "sample": sample_vals[0] if sample_vals else "",
        })
        if any(k in lower_name for k in ("target", "label", "class", "y", "species", "outcome", "anomaly", "fraud", "is_")):
            suggested_target = col

    if suggested_target is None and n_cols >= 2:
        suggested_target = df.columns[-1]

    for c_meta in columns:
        name = c_meta["name"]
        if name != suggested_target and c_meta["type"] != "timestamp":
            suggested_features.append(name)

    return {
        "filename": filename,
        "modality": "tabular",
        "rowCount": int(n_rows),
        "colCount": int(n_cols),
        "columns": columns,
        "suggestedTarget": suggested_target,
        "suggestedFeatures": suggested_features,
        "preview": df.head(5).fillna("").to_dict(orient="records"),
        "dataframe": df,
    }


def parse_tabular_bytes(filename: str, content: bytes) -> Dict[str, Any]:
    """Parse CSV, TSV, XLSX, Parquet, JSON, YAML, or structured log files into a DataFrame."""
    ext = Path(filename.lower()).suffix
    if ext == ".csv":
        df = pd.read_csv(io.BytesIO(content))
    elif ext == ".tsv":
        df = pd.read_csv(io.BytesIO(content), sep="\t")
    elif ext in (".xlsx", ".xls"):
        df = pd.read_excel(io.BytesIO(content))
    elif ext == ".parquet":
        df = pd.read_parquet(io.BytesIO(content))
    elif ext == ".json":
        obj = json.loads(content.decode("utf-8"))
        if isinstance(obj, dict) and "X" in obj:
            cols = obj.get("feature_names") or [f"f_{i}" for i in range(len(obj["X"][0]))]
            df = pd.DataFrame(obj["X"], columns=cols)
            if "y" in obj and len(obj["y"]) == len(df):
                df["target"] = obj["y"]
        elif isinstance(obj, dict) and "rows" in obj:
            df = pd.DataFrame(obj["rows"])
        elif isinstance(obj, list):
            df = pd.DataFrame(obj)
        else:
            df = pd.json_normalize(obj)
    elif ext in (".yaml", ".yml"):
        if yaml is None:
            raise RuntimeError("PyYAML is required for YAML files. Install it with: pip install pyyaml")
        obj = yaml.safe_load(content.decode("utf-8"))
        df = pd.DataFrame(obj if isinstance(obj, list) else [obj])
    elif ext == ".log":
        lines = [ln.strip() for ln in content.decode("utf-8", errors="ignore").splitlines() if ln.strip()]
        records = []
        for idx, ln in enumerate(lines[:5000]):
            nums = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", ln)]
            is_err = int(any(tag in ln.upper() for tag in ("ERROR", "FAIL", "ALERT", "ANOMALY", "CRITICAL", "500", "403")))
            rec = {"line_idx": idx, "len_chars": len(ln), "num_count": len(nums)}
            for j in range(min(6, len(nums))):
                rec[f"metric_{j}"] = nums[j]
            rec["anomaly_label"] = is_err
            records.append(rec)
        df = pd.DataFrame(records).fillna(0.0)
    else:
        df = pd.read_csv(io.BytesIO(content))

    if df.empty:
        raise ValueError(f"Parsed tabular file '{filename}' contains 0 rows.")
    return _df_to_inspection(df, filename)


def parse_qfl_shards(files: List[Tuple[str, bytes]]) -> Dict[str, Any]:
    """Parse multiple client CSV/TSV/NPY shards for Quantum Federated Learning."""
    clients = []
    for idx, (fname, data) in enumerate(files):
        ext = Path(fname.lower()).suffix
        if ext == ".npy":
            arr = np.load(io.BytesIO(data), allow_pickle=False)
            X = arr[:, :-1]
            y = arr[:, -1]
            clients.append({"client_id": f"client_{idx}_{Path(fname).stem}", "X": X, "y": y})
        else:
            parsed = parse_tabular_bytes(fname, data)
            df = parsed["dataframe"]
            tcol = parsed["suggestedTarget"] or df.columns[-1]
            fcols = [c for c in parsed["suggestedFeatures"] if pd.api.types.is_numeric_dtype(df[c])]
            if not fcols:
                fcols = [c for c in df.columns if c != tcol][:4]
            X = df[fcols].apply(pd.to_numeric, errors="coerce").fillna(0.0).to_numpy(dtype=float)
            y = pd.factorize(df[tcol])[0] if not pd.api.types.is_numeric_dtype(df[tcol]) else df[tcol].to_numpy()
            clients.append({"client_id": f"client_{idx}_{Path(fname).stem}", "X": X, "y": y, "features": fcols})
    return {"modality": "qfl_shards", "n_clients": len(clients), "clients": clients}
