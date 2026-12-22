"""Side-by-side comparison of ALL 7 QML & Classical models on the exact same split.

Classical (4): Logistic Regression, RBF-SVM, MLP (32, 16), Random Forest
Quantum   (3):
  - PQK (Projected Quantum Kernel, SVM head)
  - Fidelity Kernel (QSVC, SVM head)
  - VQC (Variational Quantum Classifier, PennyLane Adam — NO SVM)

Zero hardcoded floors, zero fake curves, exact per-model timings.
"""

from __future__ import annotations

import time
from typing import Any, Dict, List, Optional

from .baselines import make_classification_dataset, run_classical_baselines
from .kernels import train_quantum_kernel_classifier
from .vqc import train_vqc_classifier


def _build_compare_verdict(
    dataset: str,
    is_quantum_engineered: bool,
    best_classical: Dict[str, Any],
    best_quantum: Dict[str, Any],
    test_n: int,
) -> Dict[str, str]:
    c_acc = best_classical["test_accuracy"]
    q_acc = best_quantum["test_accuracy"]
    diff_pts = (q_acc - c_acc) * 100.0
    c_ms = max(0.01, float(best_classical["runtime_ms"]))
    q_ms = max(0.01, float(best_quantum["runtime_ms"]))
    speed_ratio = q_ms / c_ms

    if speed_ratio >= 1.2:
        speed_note = (
            f"Classical {best_classical['name']} ran {speed_ratio:.1f}× faster "
            f"({best_classical['runtime_ms']}ms vs {best_quantum['runtime_ms']}ms)."
        )
    elif speed_ratio <= 0.8:
        speed_note = (
            f"{best_quantum['name']} ran {1.0 / speed_ratio:.1f}× faster than {best_classical['name']} "
            f"({best_quantum['runtime_ms']}ms vs {best_classical['runtime_ms']}ms)."
        )
    else:
        speed_note = f"Runtimes were close ({best_classical['runtime_ms']}ms vs {best_quantum['runtime_ms']}ms)."

    if abs(diff_pts) < 1e-6:
        tone = "cyan"
        lead = (
            f"Tie on this split (test N={test_n}): {best_quantum['name']} and "
            f"{best_classical['name']} both scored {q_acc * 100:.1f}%."
        )
    elif diff_pts > 0:
        tone = "emerald"
        lead = (
            f"{best_quantum['name']} ({q_acc * 100:.1f}%) led best classical "
            f"{best_classical['name']} ({c_acc * 100:.1f}%) by +{diff_pts:.1f} pts on this split (test N={test_n})."
        )
    else:
        tone = "amber"
        lead = (
            f"Classical {best_classical['name']} ({c_acc * 100:.1f}%) led best quantum "
            f"{best_quantum['name']} ({q_acc * 100:.1f}%) by {abs(diff_pts):.1f} pts on this split (test N={test_n})."
        )

    caveat = (
        " Note: this dataset was engineered with a real 2-qubit ZZ circuit specifically to favor quantum feature maps."
        if is_quantum_engineered
        else " Remember: a single split is small — run the 10-seed benchmark for confidence intervals."
    )
    return {
        "tone": tone,
        "text": f"{lead} {speed_note}{caveat}",
    }


def compare_all_models(
    dataset: str = "moons",
    n_samples: int = 200,
    noise: float = 0.15,
    n_qubits: Optional[int] = None,
    feature_map: str = "zz",
    layers: int = 2,
    scaler_type: str = "minmax_unit",
    input_scale: float = 0.5,
    vqc_epochs: int = 20,
    test_size: float = 0.2,
    seed: int = 42,
) -> Dict[str, Any]:
    """Train 4 classical + 3 quantum models on the exact same stratified split."""
    t_total = time.perf_counter()
    ds = make_classification_dataset(
        dataset=dataset,
        n_samples=n_samples,
        noise=noise,
        test_size=test_size,
        val_size=0.0,
        seed=seed,
    )

    X_train, y_train = ds["X_train"], ds["y_train"]
    X_test, y_test = ds["X_test"], ds["y_test"]
    n_feat = ds["n_features"]
    q_count = int(n_qubits) if n_qubits is not None else min(4, max(2, n_feat))
    q_count = max(2, min(6, q_count))

    # For huang_quantum, allow matching quantum bandwidth if caller left default
    effective_scale = float(input_scale)
    if ds["is_quantum_engineered"] and abs(effective_scale - 0.5) < 1e-6:
        effective_scale = 1.1

    rows: List[Dict[str, Any]] = []

    # 1. Classical baselines (4 models)
    classical_res = run_classical_baselines(X_train, y_train, X_test, y_test, seed=seed)
    classical_blurbs = {
        "logistic_regression": "Linear hyperplane baseline",
        "rbf_svm": "Classical RBF kernel SVM",
        "mlp": "Small classical neural network (32, 16)",
        "random_forest": "Ensemble of decision trees",
    }
    for key, m in classical_res["models"].items():
        rows.append({
            "key": key,
            "name": m["name"],
            "family": "classical",
            "uses_svm": key == "rbf_svm",
            "test_accuracy": m["test_accuracy"],
            "f1": m["f1"],
            "roc_auc": m.get("roc_auc"),
            "runtime_ms": m["runtime_ms"],
            "summary": classical_blurbs.get(key, "Classical baseline"),
        })

    # 2. PQK (Quantum kernel -> SVM)
    pqk = train_quantum_kernel_classifier(
        X_train, y_train, X_test, y_test,
        kernel_type="pqk",
        feature_map=feature_map,
        n_qubits=q_count,
        layers=layers,
        scaler_type=scaler_type,
        input_scale=effective_scale,
        include_baselines=False,
        seed=seed,
    )
    rows.append({
        "key": "pqk",
        "name": f"PQK ({feature_map}, {q_count}q)",
        "family": "quantum",
        "uses_svm": True,
        "test_accuracy": pqk["test_metrics"]["accuracy"],
        "f1": pqk["test_metrics"]["f1"],
        "roc_auc": pqk["test_metrics"].get("roc_auc"),
        "runtime_ms": pqk["runtime_ms"],
        "summary": "Bloch-vector projection + RBF SVM head",
    })

    # 3. Fidelity Kernel / QSVC (Quantum kernel -> SVM)
    fid = train_quantum_kernel_classifier(
        X_train, y_train, X_test, y_test,
        kernel_type="fidelity",
        feature_map=feature_map,
        n_qubits=q_count,
        layers=1 if q_count >= 4 else layers,
        scaler_type=scaler_type,
        input_scale=effective_scale,
        include_baselines=False,
        seed=seed,
    )
    rows.append({
        "key": "fidelity",
        "name": f"Fidelity QSVC ({feature_map}, {q_count}q)",
        "family": "quantum",
        "uses_svm": True,
        "test_accuracy": fid["test_metrics"]["accuracy"],
        "f1": fid["test_metrics"]["f1"],
        "roc_auc": fid["test_metrics"].get("roc_auc"),
        "runtime_ms": fid["runtime_ms"],
        "summary": "State overlap |⟨φ(x)|φ(x′)⟩|² + SVM head",
    })

    # 4. VQC (Variational Quantum Neural Network — NO SVM!)
    vqc = train_vqc_classifier(
        X_train, y_train, X_test, y_test,
        feature_map=feature_map,
        n_qubits=min(4, q_count),
        layers=min(3, layers),
        scaler_type=scaler_type,
        input_scale=effective_scale,
        epochs=vqc_epochs,
        lr=0.12,
        optimizer="adam",
        grid_resolution=0,
        include_baselines=False,
        seed=seed,
    )
    rows.append({
        "key": "vqc",
        "name": f"VQC Neural Net ({min(4, q_count)}q, {min(3, layers)}L)",
        "family": "quantum",
        "uses_svm": False,
        "test_accuracy": vqc["test_metrics"]["accuracy"],
        "f1": vqc["test_metrics"]["f1"],
        "roc_auc": vqc["test_metrics"].get("roc_auc"),
        "runtime_ms": vqc["runtime_ms"],
        "summary": "Trained gate angles via Adam (no SVM)",
    })

    # Rank best accuracy first, break ties by faster runtime
    rows.sort(key=lambda r: (-float(r["test_accuracy"]), float(r["runtime_ms"])))
    best_classical = next(r for r in rows if r["family"] == "classical")
    best_quantum = next(r for r in rows if r["family"] == "quantum")

    verdict = _build_compare_verdict(
        dataset=ds["dataset"],
        is_quantum_engineered=ds["is_quantum_engineered"],
        best_classical=best_classical,
        best_quantum=best_quantum,
        test_n=len(y_test),
    )

    return {
        "dataset": ds["dataset"],
        "dataset_note": ds["dataset_note"],
        "is_quantum_engineered": ds["is_quantum_engineered"],
        "feature_names": ds["feature_names"],
        "n_features": n_feat,
        "n_qubits": q_count,
        "feature_map": feature_map,
        "input_scale_used": effective_scale,
        "train_n": len(y_train),
        "test_n": len(y_test),
        "seed": int(seed),
        "models": rows,
        "best_classical": best_classical,
        "best_quantum": best_quantum,
        "verdict": verdict,
        "total_runtime_ms": round((time.perf_counter() - t_total) * 1000.0, 2),
    }


def inspect_csv_bytes(raw_bytes: bytes, max_rows: int = 1000) -> Dict[str, Any]:
    """Inspect a student-uploaded CSV file and return column metadata + preview rows."""
    import csv
    import io

    if not raw_bytes:
        raise ValueError("Uploaded CSV file is empty.")
    try:
        text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw_bytes.decode("latin-1")

    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise ValueError("CSV file has no header row.")

    headers = [h.strip() for h in reader.fieldnames if h and h.strip()]
    if len(headers) < 2:
        raise ValueError("CSV must contain at least 1 feature column and 1 target column.")

    rows: List[Dict[str, str]] = []
    for row in reader:
        cleaned = {h: (row.get(h) or "").strip() for h in headers}
        if any(v != "" for v in cleaned.values()):
            rows.append(cleaned)
        if len(rows) >= max_rows:
            break

    if len(rows) < 20:
        raise ValueError(f"Need at least 20 rows in CSV for a fair train/test split (found {len(rows)}).")

    columns = []
    suggested_targets = []
    for h in headers:
        vals = [r[h] for r in rows if r[h] != ""]
        uniq = sorted(set(vals))
        n_num = 0
        for v in vals:
            try:
                float(v)
                n_num += 1
            except ValueError:
                pass
        is_numeric = len(vals) > 0 and (n_num / len(vals)) >= 0.9
        is_binary = len(uniq) == 2
        if is_binary:
            suggested_targets.append(h)
        columns.append({
            "name": h,
            "dtype": "numeric" if is_numeric else "categorical",
            "unique_count": len(uniq),
            "missing_count": len(rows) - len(vals),
            "is_binary": is_binary,
            "sample_values": uniq[:4],
        })

    return {
        "row_count": len(rows),
        "columns": columns,
        "suggested_targets": suggested_targets,
        "default_target": suggested_targets[-1] if suggested_targets else headers[-1],
        "preview_rows": rows[:5],
    }


def compare_uploaded_csv(
    raw_bytes: bytes,
    filename: str = "student_data.csv",
    target_column: Optional[str] = None,
    n_qubits: int = 4,
    feature_map: str = "zz",
    layers: int = 2,
    scaler_type: str = "minmax_unit",
    input_scale: float = 0.5,
    vqc_epochs: int = 20,
    test_size: float = 0.2,
    seed: int = 42,
    max_rows: int = 500,
) -> Dict[str, Any]:
    """Parse a real student CSV (strictly zero leakage) and compare ALL 7 models."""
    import csv
    import io
    import numpy as np
    from sklearn.decomposition import PCA
    from sklearn.model_selection import train_test_split
    from sklearn.preprocessing import StandardScaler

    t_total = time.perf_counter()
    warnings: List[str] = []

    if len(raw_bytes) > 2 * 1024 * 1024:
        raise ValueError("CSV file exceeds the 2 MB limit for browser-interactive QML runs.")

    info = inspect_csv_bytes(raw_bytes, max_rows=max_rows)
    text = raw_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    headers = [h.strip() for h in (reader.fieldnames or []) if h and h.strip()]

    target = (target_column or info["default_target"]).strip()
    if target not in headers:
        raise ValueError(f"Target column '{target}' not found in CSV headers.")

    raw_rows = []
    for row in reader:
        t_val = (row.get(target) or "").strip()
        if t_val == "":
            continue
        raw_rows.append(row)
        if len(raw_rows) >= max_rows:
            warnings.append(f"Dataset capped at first {max_rows} rows for responsive quantum simulation.")
            break

    uniq_targets = sorted({(r.get(target) or "").strip() for r in raw_rows})
    if len(uniq_targets) != 2:
        raise ValueError(
            f"Target column '{target}' must have exactly 2 classes for binary comparison (found {len(uniq_targets)}: {uniq_targets[:6]})."
        )
    label_map = {uniq_targets[0]: 0, uniq_targets[1]: 1}
    y = np.asarray([label_map[(r.get(target) or "").strip()] for r in raw_rows], dtype=int)

    if min(int((y == 0).sum()), int((y == 1).sum())) < 5:
        raise ValueError("Each class in the target column needs at least 5 rows for a stratified split.")

    # Build numeric + low-cardinality categorical feature matrix (missing values stay NaN until train-only imputation)
    feature_cols: List[str] = []
    col_arrays: List[np.ndarray] = []
    dropped_cols: List[str] = []

    for h in headers:
        if h == target:
            continue
        vals = [(r.get(h) or "").strip() for r in raw_rows]
        non_empty = [v for v in vals if v != ""]
        if not non_empty:
            dropped_cols.append(h)
            continue

        # Numeric check
        parsed = []
        n_ok = 0
        for v in vals:
            if v == "":
                parsed.append(np.nan)
            else:
                try:
                    parsed.append(float(v))
                    n_ok += 1
                except ValueError:
                    parsed.append(np.nan)

        if n_ok >= max(1, int(0.8 * len(non_empty))):
            arr = np.asarray(parsed, dtype=float)
            finite = arr[np.isfinite(arr)]
            if finite.size == 0 or np.nanstd(finite) < 1e-12:
                dropped_cols.append(h)
                continue
            feature_cols.append(h)
            col_arrays.append(arr)
        else:
            uniq_cats = sorted(set(non_empty))
            if 2 <= len(uniq_cats) <= 8:
                for cat in uniq_cats:
                    arr = np.asarray([1.0 if v == cat else 0.0 for v in vals], dtype=float)
                    feature_cols.append(f"{h}={cat}")
                    col_arrays.append(arr)
            else:
                dropped_cols.append(h)

    if not col_arrays:
        raise ValueError("No usable numeric or low-cardinality categorical feature columns found.")
    if dropped_cols:
        warnings.append(f"Ignored non-feature/constant/high-cardinality columns: {', '.join(dropped_cols[:6])}.")

    X = np.column_stack(col_arrays)
    X_train_raw, X_test_raw, y_train, y_test = train_test_split(
        X, y, test_size=test_size, stratify=y, random_state=seed
    )

    # Strict train-only median imputation (zero leakage!)
    train_medians = np.nanmedian(X_train_raw, axis=0)
    train_medians = np.where(np.isfinite(train_medians), train_medians, 0.0)
    X_train = np.where(np.isfinite(X_train_raw), X_train_raw, train_medians)
    X_test = np.where(np.isfinite(X_test_raw), X_test_raw, train_medians)

    q_count = max(2, min(4, int(n_qubits)))
    used_features = list(feature_cols)

    # If more features than qubit budget, fit StandardScaler + PCA strictly on train split
    if X_train.shape[1] > q_count:
        sc = StandardScaler()
        X_tr_s = sc.fit_transform(X_train)
        X_te_s = sc.transform(X_test)
        n_comp = min(q_count, X_tr_s.shape[1], max(2, X_tr_s.shape[0] - 1))
        pca = PCA(n_components=n_comp, random_state=seed)
        X_train = pca.fit_transform(X_tr_s)
        X_test = pca.transform(X_te_s)
        used_features = [f"pc{i}" for i in range(n_comp)]
        warnings.append(
            f"Reduced {len(feature_cols)} features to {n_comp} PCs using StandardScaler + PCA fit strictly on the training split."
        )

    rows: List[Dict[str, Any]] = []
    classical_res = run_classical_baselines(X_train, y_train, X_test, y_test, seed=seed)
    classical_blurbs = {
        "logistic_regression": "Linear hyperplane baseline",
        "rbf_svm": "Classical RBF kernel SVM",
        "mlp": "Small classical neural network (32, 16)",
        "random_forest": "Ensemble of decision trees",
    }
    for key, m in classical_res["models"].items():
        rows.append({
            "key": key,
            "name": m["name"],
            "family": "classical",
            "uses_svm": key == "rbf_svm",
            "test_accuracy": m["test_accuracy"],
            "f1": m["f1"],
            "roc_auc": m.get("roc_auc"),
            "runtime_ms": m["runtime_ms"],
            "summary": classical_blurbs.get(key, "Classical baseline"),
        })

    pqk = train_quantum_kernel_classifier(
        X_train, y_train, X_test, y_test,
        kernel_type="pqk", feature_map=feature_map, n_qubits=q_count, layers=layers,
        scaler_type=scaler_type, input_scale=input_scale, include_baselines=False, seed=seed,
    )
    rows.append({
        "key": "pqk",
        "name": f"PQK ({feature_map}, {q_count}q)",
        "family": "quantum",
        "uses_svm": True,
        "test_accuracy": pqk["test_metrics"]["accuracy"],
        "f1": pqk["test_metrics"]["f1"],
        "roc_auc": pqk["test_metrics"].get("roc_auc"),
        "runtime_ms": pqk["runtime_ms"],
        "summary": "Bloch-vector projection + RBF SVM head",
    })

    fid = train_quantum_kernel_classifier(
        X_train, y_train, X_test, y_test,
        kernel_type="fidelity", feature_map=feature_map, n_qubits=q_count,
        layers=1 if q_count >= 4 else layers,
        scaler_type=scaler_type, input_scale=input_scale, include_baselines=False, seed=seed,
    )
    rows.append({
        "key": "fidelity",
        "name": f"Fidelity QSVC ({feature_map}, {q_count}q)",
        "family": "quantum",
        "uses_svm": True,
        "test_accuracy": fid["test_metrics"]["accuracy"],
        "f1": fid["test_metrics"]["f1"],
        "roc_auc": fid["test_metrics"].get("roc_auc"),
        "runtime_ms": fid["runtime_ms"],
        "summary": "State overlap |⟨φ(x)|φ(x′)⟩|² + SVM head",
    })

    vqc = train_vqc_classifier(
        X_train, y_train, X_test, y_test,
        feature_map=feature_map, n_qubits=q_count, layers=min(3, layers),
        scaler_type=scaler_type, input_scale=input_scale, epochs=vqc_epochs,
        lr=0.12, optimizer="adam", grid_resolution=0, include_baselines=False, seed=seed,
    )
    rows.append({
        "key": "vqc",
        "name": f"VQC Neural Net ({q_count}q, {min(3, layers)}L)",
        "family": "quantum",
        "uses_svm": False,
        "test_accuracy": vqc["test_metrics"]["accuracy"],
        "f1": vqc["test_metrics"]["f1"],
        "roc_auc": vqc["test_metrics"].get("roc_auc"),
        "runtime_ms": vqc["runtime_ms"],
        "summary": "Trained gate angles via Adam (no SVM)",
    })

    rows.sort(key=lambda r: (-float(r["test_accuracy"]), float(r["runtime_ms"])))
    best_classical = next(r for r in rows if r["family"] == "classical")
    best_quantum = next(r for r in rows if r["family"] == "quantum")
    verdict = _build_compare_verdict(
        dataset=filename,
        is_quantum_engineered=False,
        best_classical=best_classical,
        best_quantum=best_quantum,
        test_n=len(y_test),
    )

    return {
        "dataset": f"CSV: {filename}",
        "dataset_note": f"Student-uploaded CSV ({len(y)} rows, target '{target}': {uniq_targets[0]}→0, {uniq_targets[1]}→1). Processed with train-only imputation & scaling.",
        "is_quantum_engineered": False,
        "feature_names": used_features,
        "original_feature_count": len(feature_cols),
        "n_features": int(X_train.shape[1]),
        "n_qubits": q_count,
        "feature_map": feature_map,
        "input_scale_used": float(input_scale),
        "train_n": int(len(y_train)),
        "test_n": int(len(y_test)),
        "seed": int(seed),
        "warnings": warnings,
        "models": rows,
        "best_classical": best_classical,
        "best_quantum": best_quantum,
        "verdict": verdict,
        "total_runtime_ms": round((time.perf_counter() - t_total) * 1000.0, 2),
    }
