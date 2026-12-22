"""Leakage-free train-only preprocessing, embedding allocation, and classical baselines."""

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA, TruncatedSVD
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
    silhouette_score,
)
from sklearn.model_selection import StratifiedKFold, train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import LabelEncoder, MinMaxScaler, Normalizer, OrdinalEncoder, StandardScaler
from sklearn.svm import SVC


def _safe_split_indices(
    y: Optional[np.ndarray],
    n_samples: int,
    test_size: float = 0.25,
    seed: int = 42,
    is_regression: bool = False,
) -> Tuple[np.ndarray, np.ndarray]:
    idx = np.arange(n_samples)
    if n_samples < 6:
        cut = max(1, int(round(n_samples * (1 - test_size))))
        return idx[:cut], idx[cut:] if cut < n_samples else idx[-1:]
    strat = None
    if y is not None and not is_regression:
        uniq, counts = np.unique(y, return_counts=True)
        if len(uniq) >= 2 and np.min(counts) >= 2:
            strat = y
    try:
        tr, te = train_test_split(idx, test_size=test_size, random_state=seed, stratify=strat)
        return tr, te
    except Exception:
        cut = max(2, int(round(n_samples * (1 - test_size))))
        return idx[:cut], idx[cut:]


def fit_transform_tabular(
    X_raw: np.ndarray | List[List[Any]],
    y_raw: Optional[np.ndarray | List[Any]] = None,
    feature_names: Optional[List[str]] = None,
    n_qubits: int = 4,
    reduction: str = "pca",
    scaler_type: str = "minmax_sym",
    missing_strategy: str = "mean",
    categorical_strategy: str = "ordinal",
    test_size: float = 0.25,
    task_hint: str = "auto",
    seed: int = 42,
) -> Dict[str, Any]:
    """Fit imputers, encoders, scalers, and dimensionality reducers STRICTLY on train split."""
    X_arr = np.asarray(X_raw, dtype=object)
    if X_arr.ndim == 1:
        X_arr = X_arr.reshape(-1, 1)
    n_samples, orig_dims = X_arr.shape
    names = feature_names or [f"f_{i}" for i in range(orig_dims)]

    # Split numeric vs string categorical columns cleanly
    numeric_cols: List[int] = []
    cat_cols: List[int] = []
    for c in range(orig_dims):
        col = X_arr[:, c]
        converted = []
        is_num = True
        for val in col:
            if val is None or (isinstance(val, float) and math.isnan(val)) or str(val).strip() in ("", "nan", "NaN", "None", "null"):
                converted.append(np.nan)
            else:
                try:
                    converted.append(float(val))
                except Exception:
                    is_num = False
                    break
        if is_num:
            numeric_cols.append(c)
        else:
            cat_cols.append(c)

    # Encode targets first if classification strings
    label_encoder = None
    class_names: List[str] = []
    y_encoded: Optional[np.ndarray] = None
    task_type = "unsupervised"
    if y_raw is not None and len(y_raw) == n_samples:
        y_list = list(y_raw)
        is_numeric_y = True
        y_floats = []
        for v in y_list:
            try:
                fv = float(v)
                if math.isnan(fv):
                    raise ValueError("nan target")
                y_floats.append(fv)
            except Exception:
                is_numeric_y = False
                break
        if is_numeric_y:
            y_arr = np.asarray(y_floats, dtype=float)
            uniq = np.unique(y_arr)
            if task_hint == "regression" or (task_hint == "auto" and len(uniq) > max(12, int(0.35 * n_samples)) and not np.allclose(y_arr, np.round(y_arr))):
                task_type = "regression"
                y_encoded = y_arr
            else:
                task_type = "classification"
                label_encoder = LabelEncoder()
                y_encoded = label_encoder.fit_transform(y_arr.astype(str))
                class_names = [str(c) for c in label_encoder.classes_]
        else:
            task_type = "classification"
            label_encoder = LabelEncoder()
            y_encoded = label_encoder.fit_transform([str(v) for v in y_list])
            class_names = [str(c) for c in label_encoder.classes_]

    tr_idx, te_idx = _safe_split_indices(
        y_encoded, n_samples, test_size=test_size, seed=seed, is_regression=(task_type == "regression")
    )

    def _build_split_matrix(indices: np.ndarray, imputer_num=None, enc_cat=None, fit: bool = False) -> Tuple[np.ndarray, Any, Any]:
        parts = []
        if numeric_cols:
            sub_num = np.zeros((len(indices), len(numeric_cols)), dtype=float)
            for j, c in enumerate(numeric_cols):
                for r_i, idx_val in enumerate(indices):
                    v = X_arr[idx_val, c]
                    try:
                        fv = float(v)
                        sub_num[r_i, j] = np.nan if math.isnan(fv) else fv
                    except Exception:
                        sub_num[r_i, j] = np.nan
            if fit:
                strat = missing_strategy if missing_strategy in ("mean", "median", "most_frequent") else "mean"
                imputer_num = SimpleImputer(strategy=strat)
                sub_num = imputer_num.fit_transform(sub_num)
            else:
                sub_num = imputer_num.transform(sub_num)
            parts.append(sub_num)
        if cat_cols:
            sub_cat = np.asarray([[str(X_arr[idx_val, c]) for c in cat_cols] for idx_val in indices], dtype=object)
            if fit:
                enc_cat = OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1)
                sub_cat_enc = enc_cat.fit_transform(sub_cat)
            else:
                sub_cat_enc = enc_cat.transform(sub_cat)
            parts.append(sub_cat_enc.astype(float))
        mat = np.hstack(parts) if len(parts) > 1 else (parts[0] if parts else np.zeros((len(indices), 1)))
        return mat, imputer_num, enc_cat

    X_train_num, num_imp, cat_enc = _build_split_matrix(tr_idx, fit=True)
    X_test_num, _, _ = _build_split_matrix(te_idx, imputer_num=num_imp, enc_cat=cat_enc, fit=False)

    # Pre-reduction z-score standardization fit STRICTLY on train
    pre_scaler = StandardScaler()
    X_tr_std = pre_scaler.fit_transform(X_train_num)
    X_te_std = pre_scaler.transform(X_test_num)

    target_dim = max(2, min(int(n_qubits), 12))
    explained_variance = 1.0
    reducer = None
    actual_reduction = reduction

    if X_tr_std.shape[1] > target_dim:
        if reduction in ("pca", "auto"):
            n_comp = min(target_dim, X_tr_std.shape[0] - 1, X_tr_std.shape[1])
            n_comp = max(1, n_comp)
            reducer = PCA(n_components=n_comp, random_state=seed)
            X_tr_red = reducer.fit_transform(X_tr_std)
            X_te_red = reducer.transform(X_te_std)
            explained_variance = float(np.sum(reducer.explained_variance_ratio_))
            actual_reduction = "pca"
        elif reduction == "top_variance":
            variances = np.var(X_tr_std, axis=0)
            top_idx = np.argsort(variances)[::-1][:target_dim]
            X_tr_red = X_tr_std[:, top_idx]
            X_te_red = X_te_std[:, top_idx]
            explained_variance = float(np.sum(variances[top_idx]) / max(1e-9, np.sum(variances)))
            reducer = top_idx
            actual_reduction = "top_variance"
        else:
            n_comp = min(target_dim, X_tr_std.shape[1], max(1, X_tr_std.shape[0] - 1))
            reducer = TruncatedSVD(n_components=n_comp, random_state=seed)
            X_tr_red = reducer.fit_transform(X_tr_std)
            X_te_red = reducer.transform(X_te_std)
            explained_variance = float(np.sum(reducer.explained_variance_ratio_))
            actual_reduction = "truncated_svd"
    else:
        X_tr_red = X_tr_std
        X_te_red = X_te_std
        actual_reduction = "native"

    # Pad if fewer dimensions than target_dim only when requested via angle padding
    final_dim = X_tr_red.shape[1]
    if final_dim < 2:
        X_tr_red = np.hstack([X_tr_red, np.zeros((X_tr_red.shape[0], 2 - final_dim))])
        X_te_red = np.hstack([X_te_red, np.zeros((X_te_red.shape[0], 2 - final_dim))])
        final_dim = 2

    # Post-reduction quantum feature scaling fit STRICTLY on train
    if scaler_type == "minmax_sym":
        q_scaler = MinMaxScaler(feature_range=(-1.0, 1.0))
        X_tr_q = q_scaler.fit_transform(X_tr_red)
        X_te_q = np.clip(q_scaler.transform(X_te_red), -1.5, 1.5)
    elif scaler_type == "minmax_unit":
        q_scaler = MinMaxScaler(feature_range=(0.0, 1.0))
        X_tr_q = q_scaler.fit_transform(X_tr_red)
        X_te_q = np.clip(q_scaler.transform(X_te_red), -0.25, 1.25)
    elif scaler_type == "angle":
        q_scaler = MinMaxScaler(feature_range=(-math.pi, math.pi))
        X_tr_q = q_scaler.fit_transform(X_tr_red)
        X_te_q = np.clip(q_scaler.transform(X_te_red), -1.2 * math.pi, 1.2 * math.pi)
    elif scaler_type == "l2":
        q_scaler = Normalizer(norm="l2")
        X_tr_q = q_scaler.fit_transform(X_tr_red)
        X_te_q = q_scaler.transform(X_te_red)
    else:
        q_scaler = StandardScaler()
        X_tr_q = q_scaler.fit_transform(X_tr_red)
        X_te_q = q_scaler.transform(X_te_red)

    # 2D visualization projection fit on train
    if X_tr_q.shape[1] >= 2:
        vis_pca = PCA(n_components=2, random_state=seed)
        X_tr_2d = vis_pca.fit_transform(X_tr_q)
        X_te_2d = vis_pca.transform(X_te_q)
    else:
        X_tr_2d = np.hstack([X_tr_q, np.zeros((len(X_tr_q), 1))])
        X_te_2d = np.hstack([X_te_q, np.zeros((len(X_te_q), 1))])

    # Reassemble full ordered array for inspection / backward compatibility
    X_full_q = np.zeros((n_samples, X_tr_q.shape[1]), dtype=float)
    X_full_q[tr_idx] = X_tr_q
    X_full_q[te_idx] = X_te_q

    X_full_2d = np.zeros((n_samples, 2), dtype=float)
    X_full_2d[tr_idx] = X_tr_2d
    X_full_2d[te_idx] = X_te_2d

    def transform_single(row_values: List[Any]) -> np.ndarray:
        """Transform one unseen raw sample using strictly fitted train transforms."""
        row_arr = np.asarray(row_values, dtype=object).reshape(1, -1)
        parts = []
        if numeric_cols:
            r_num = np.zeros((1, len(numeric_cols)), dtype=float)
            for j, c in enumerate(numeric_cols):
                val = row_arr[0, c] if c < row_arr.shape[1] else np.nan
                try:
                    fv = float(val)
                    r_num[0, j] = np.nan if math.isnan(fv) else fv
                except Exception:
                    r_num[0, j] = np.nan
            parts.append(num_imp.transform(r_num))
        if cat_cols:
            r_cat = np.asarray([[str(row_arr[0, c] if c < row_arr.shape[1] else "") for c in cat_cols]], dtype=object)
            parts.append(cat_enc.transform(r_cat).astype(float))
        mat = np.hstack(parts) if len(parts) > 1 else parts[0]
        r_std = pre_scaler.transform(mat)
        if reducer is not None:
            if isinstance(reducer, np.ndarray):
                r_red = r_std[:, reducer]
            else:
                r_red = reducer.transform(r_std)
        else:
            r_red = r_std
        if r_red.shape[1] < X_tr_q.shape[1]:
            r_red = np.hstack([r_red, np.zeros((1, X_tr_q.shape[1] - r_red.shape[1]))])
        return q_scaler.transform(r_red)[0]

    return {
        "modality": "tabular",
        "task_type": task_type,
        "X_train": X_tr_q,
        "X_test": X_te_q,
        "X_all": X_full_q,
        "X_train_2d": X_tr_2d,
        "X_test_2d": X_te_2d,
        "X_all_2d": X_full_2d,
        "y_train": y_encoded[tr_idx] if y_encoded is not None else None,
        "y_test": y_encoded[te_idx] if y_encoded is not None else None,
        "y_all": y_encoded,
        "train_indices": tr_idx.tolist(),
        "test_indices": te_idx.tolist(),
        "class_names": class_names,
        "feature_names": names,
        "n_qubits": int(X_tr_q.shape[1]),
        "transform_single": transform_single,
        "meta": {
            "n_samples": int(n_samples),
            "original_dims": int(orig_dims),
            "reduced_dims": int(X_tr_q.shape[1]),
            "n_classes": len(class_names),
            "class_names": class_names,
            "reduction_used": actual_reduction,
            "explained_variance_pct": round(explained_variance * 100.0, 2),
            "leakage_free": True,
            "warning": (
                f"PCA compression retained only {round(explained_variance * 100.0, 1)}% variance across {X_tr_q.shape[1]} qubits."
                if explained_variance < 0.70
                else None
            ),
        },
    }


def compute_classification_report_dict(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    y_prob: Optional[np.ndarray] = None,
    class_names: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Build Accuracy, Precision, Recall, F1, ROC-AUC, and Confusion Matrix."""
    labels = sorted(list(set(y_true.tolist()) | set(y_pred.tolist())))
    cm = confusion_matrix(y_true, y_pred, labels=labels)
    avg = "binary" if len(labels) == 2 and set(labels) == {0, 1} else "weighted"
    acc = float(accuracy_score(y_true, y_pred))
    prec = float(precision_score(y_true, y_pred, average=avg, zero_division=0))
    rec = float(recall_score(y_true, y_pred, average=avg, zero_division=0))
    f1 = float(f1_score(y_true, y_pred, average=avg, zero_division=0))
    auc_val = None
    if y_prob is not None and len(labels) == 2:
        try:
            probs = y_prob[:, 1] if y_prob.ndim == 2 and y_prob.shape[1] >= 2 else y_prob.ravel()
            auc_val = round(float(roc_auc_score(y_true, probs)), 4)
        except Exception:
            auc_val = None
    return {
        "accuracy_pct": round(acc * 100.0, 2),
        "precision_pct": round(prec * 100.0, 2),
        "recall_pct": round(rec * 100.0, 2),
        "f1_pct": round(f1 * 100.0, 2),
        "roc_auc": auc_val,
        "confusion_matrix": cm.tolist(),
        "labels": [class_names[i] if class_names and i < len(class_names) else str(i) for i in labels],
    }


def run_classical_baseline(prepared: Dict[str, Any]) -> Dict[str, Any]:
    """Evaluate matched classical baseline on the EXACT same train/test preprocessed split."""
    task = prepared.get("task_type", "classification")
    X_tr = prepared["X_train"]
    X_te = prepared["X_test"]
    y_tr = prepared.get("y_train")
    y_te = prepared.get("y_test")

    if task == "classification" and y_tr is not None and len(np.unique(y_tr)) >= 2:
        svm = SVC(kernel="rbf", probability=True, random_state=42)
        svm.fit(X_tr, y_tr)
        pred_svm = svm.predict(X_te)
        prob_svm = svm.predict_proba(X_te)
        rep_svm = compute_classification_report_dict(y_te, pred_svm, prob_svm, prepared.get("class_names"))

        lr = LogisticRegression(max_iter=500, random_state=42)
        lr.fit(X_tr, y_tr)
        pred_lr = lr.predict(X_te)
        rep_lr = compute_classification_report_dict(y_te, pred_lr, lr.predict_proba(X_te), prepared.get("class_names"))

        knn = KNeighborsClassifier(n_neighbors=min(5, len(X_tr)))
        knn.fit(X_tr, y_tr)
        rep_knn = compute_classification_report_dict(y_te, knn.predict(X_te), None, prepared.get("class_names"))

        mlp = MLPClassifier(hidden_layer_sizes=(16, 8), max_iter=300, random_state=42)
        mlp.fit(X_tr, y_tr)
        rep_mlp = compute_classification_report_dict(y_te, mlp.predict(X_te), None, prepared.get("class_names"))
        return {
            "task": "classification",
            "rbf_svm": rep_svm,
            "logistic_regression": rep_lr,
            "knn": rep_knn,
            "mlp": rep_mlp,
            "test_predictions_rbf": pred_svm.tolist(),
        }

    if task == "regression" and y_tr is not None:
        reg = Ridge(alpha=1.0).fit(X_tr, y_tr)
        pred = reg.predict(X_te)
        return {
            "task": "regression",
            "ridge": {
                "rmse": round(float(math.sqrt(mean_squared_error(y_te, pred))), 5),
                "mae": round(float(mean_absolute_error(y_te, pred)), 5),
                "r2": round(float(r2_score(y_te, pred)), 4) if len(y_te) > 1 else 0.0,
            },
        }

    # Unsupervised fallback: KMeans k=3
    k = min(3, max(2, len(X_tr) // 3))
    km = KMeans(n_clusters=k, n_init=10, random_state=42).fit(X_tr)
    sil = float(silhouette_score(X_tr, km.labels_)) if len(set(km.labels_)) > 1 else 0.0
    return {
        "task": "unsupervised",
        "kmeans": {
            "k": k,
            "inertia": round(float(km.inertia_), 4),
            "silhouette": round(sil, 4),
        },
    }
