"""Real scikit-learn classical baselines for honest QML benchmarking.

All scalers are fit strictly on the training split to prevent data leakage.
All classification metrics (accuracy, precision, recall, f1, roc_auc) share a
consistent 0.0–1.0 scale. No accuracy floors, random perturbations, or proxy
offsets are applied.
"""

from __future__ import annotations

import time
from typing import Any, Dict, List, Optional

import numpy as np


def _require_sklearn():
    try:
        import sklearn  # noqa: F401
    except ImportError as exc:
        raise RuntimeError(
            "scikit-learn is required for real classical baselines. "
            "Install it with: pip install scikit-learn"
        ) from exc


def compute_binary_or_multi_metrics(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    y_scores: Optional[np.ndarray] = None,
) -> Dict[str, Any]:
    """Compute real classification metrics on a uniform 0.0–1.0 scale."""
    _require_sklearn()
    from sklearn.metrics import (
        accuracy_score,
        confusion_matrix,
        f1_score,
        precision_score,
        recall_score,
        roc_auc_score,
    )

    y_true_arr = np.asarray(y_true, dtype=int)
    y_pred_arr = np.asarray(y_pred, dtype=int)
    labels = np.unique(np.concatenate([y_true_arr, y_pred_arr]))
    is_binary = len(labels) <= 2
    average = "binary" if is_binary else "macro"

    acc_val = round(float(accuracy_score(y_true_arr, y_pred_arr)), 4)
    f1_val = round(float(f1_score(y_true_arr, y_pred_arr, average=average, zero_division=0)), 4)
    # Runtime sanity check: if accuracy is 100% on a split with positive examples, F1 must also be 100%
    if len(y_true_arr) > 0 and acc_val == 1.0:
        if (not is_binary or np.any(y_true_arr == 1)) and f1_val != 1.0:
            raise RuntimeError(
                f"Metric consistency error: accuracy={acc_val} but f1={f1_val} on the same split."
            )

    metrics: Dict[str, Any] = {
        "scale": "0-1",
        "accuracy": acc_val,
        "precision": round(float(precision_score(y_true_arr, y_pred_arr, average=average, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true_arr, y_pred_arr, average=average, zero_division=0)), 4),
        "f1": f1_val,
        "confusion_matrix": confusion_matrix(y_true_arr, y_pred_arr).tolist(),
        "labels": [int(lbl) for lbl in labels],
        "roc_auc": None,
    }

    if y_scores is not None and is_binary and len(np.unique(y_true_arr)) == 2:
        try:
            scores = np.asarray(y_scores, dtype=float)
            if scores.ndim == 2 and scores.shape[1] >= 2:
                scores = scores[:, 1]
            metrics["roc_auc"] = round(float(roc_auc_score(y_true_arr, scores)), 4)
        except Exception:
            metrics["roc_auc"] = None

    return metrics


def _make_huang_quantum_dataset(
    n_samples: int = 200,
    noise: float = 0.15,
    seed: int = 42,
) -> tuple[np.ndarray, np.ndarray, list[str], str]:
    """Generate a real PennyLane-labeled quantum-structured dataset.

    Inspired by Huang et al. (Nature Comm. 2021): labels come from the
    <Z_0 Z_1> expectation value of a real 2-qubit entangled ZZ feature map.
    Clearly marked as engineered to favor quantum structure.
    """
    try:
        import pennylane as pl
    except ImportError as exc:
        raise RuntimeError(
            "PennyLane is required for the huang_quantum dataset. "
            "Install it with: pip install pennylane"
        ) from exc

    rng = np.random.default_rng(seed)
    X = rng.uniform(-1.0, 1.0, size=(n_samples, 2))
    # Map features into angle range where ZZ entanglement creates strong non-linear parity zones
    theta = ((X + 1.0) * 0.5) * 2.2

    dev = pl.device("default.qubit", wires=2)

    @pl.qnode(dev)
    def label_circuit(x0, x1):
        for _ in range(2):
            pl.Hadamard(wires=0)
            pl.Hadamard(wires=1)
            pl.RZ(2.0 * x0, wires=0)
            pl.RZ(2.0 * x1, wires=1)
            pl.CNOT(wires=[0, 1])
            pl.RZ(2.0 * (np.pi - x0) * (np.pi - x1), wires=1)
            pl.CNOT(wires=[0, 1])
        return pl.expval(pl.PauliZ(0) @ pl.PauliZ(1))

    scores = np.asarray(label_circuit(theta[:, 0], theta[:, 1]), dtype=float)
    y = (scores >= np.median(scores)).astype(int)

    # Optional mild realistic feature noise (keeps labels grounded in the quantum circuit)
    if noise > 0.0:
        X = X + rng.normal(0.0, noise * 0.15, size=X.shape)

    note = (
        "Engineered with a real 2-qubit entangled ZZ quantum circuit (<Z0 Z1> parity). "
        "Built specifically to favor quantum feature maps — NOT a typical real-world tabular benchmark."
    )
    return X, y, ["x0", "x1"], note


def make_classification_dataset(
    dataset: str = "moons",
    n_samples: int = 200,
    noise: float = 0.15,
    test_size: float = 0.2,
    val_size: float = 0.15,
    seed: int = 42,
) -> Dict[str, Any]:
    """Generate a reproducible, stratified train/val/test dataset.

    Supports:
    - Synthetic: moons, circles, linear
    - Real scikit-learn: breast_cancer, wine (PCA fit strictly on train split)
    - Quantum-engineered: huang_quantum (real 2-qubit ZZ circuit labels)
    """
    _require_sklearn()
    from sklearn.datasets import (
        load_breast_cancer,
        load_digits,
        load_iris,
        load_wine,
        make_circles,
        make_classification,
        make_moons,
    )
    from sklearn.decomposition import PCA
    from sklearn.model_selection import train_test_split
    from sklearn.preprocessing import StandardScaler

    name = dataset.lower().strip()
    dataset_note = None
    is_quantum_engineered = False
    apply_train_pca = False
    pca_components = 4

    if name == "moons":
        X, y = make_moons(n_samples=n_samples, noise=noise, random_state=seed)
        feature_names = ["x0", "x1"]
    elif name == "circles":
        X, y = make_circles(n_samples=n_samples, noise=noise, factor=0.5, random_state=seed)
        feature_names = ["x0", "x1"]
    elif name == "linear":
        X, y = make_classification(
            n_samples=n_samples,
            n_features=2,
            n_redundant=0,
            n_informative=2,
            n_clusters_per_class=1,
            class_sep=max(0.5, 2.0 - noise * 2.0),
            random_state=seed,
        )
        feature_names = ["x0", "x1"]
    elif name == "breast_cancer":
        raw = load_breast_cancer()
        X_all, y_all = np.asarray(raw.data, dtype=float), np.asarray(raw.target, dtype=int)
        if n_samples < len(X_all):
            X, _, y, _ = train_test_split(
                X_all, y_all, train_size=n_samples, stratify=y_all, random_state=seed
            )
        else:
            X, y = X_all, y_all
        apply_train_pca = True
        pca_components = 4
        feature_names = [f"pc{i}" for i in range(pca_components)]
        dataset_note = (
            "Real scikit-learn Wisconsin Breast Cancer dataset (30 medical features reduced "
            "to 4 PCs using StandardScaler + PCA fit strictly on the training split)."
        )
    elif name == "wine":
        raw = load_wine()
        mask = raw.target < 2  # binary subset: cultivar 0 vs cultivar 1 (130 samples)
        X_all = np.asarray(raw.data[mask], dtype=float)
        y_all = np.asarray(raw.target[mask], dtype=int)
        if n_samples < len(X_all):
            X, _, y, _ = train_test_split(
                X_all, y_all, train_size=n_samples, stratify=y_all, random_state=seed
            )
        else:
            X, y = X_all, y_all
        apply_train_pca = True
        pca_components = 4
        feature_names = [f"pc{i}" for i in range(pca_components)]
        dataset_note = (
            "Real scikit-learn Wine dataset (class 0 vs 1, 13 chemistry features reduced "
            "to 4 PCs using StandardScaler + PCA fit strictly on the training split)."
        )
    elif name == "iris":
        raw = load_iris()
        mask = raw.target < 2  # binary subset: Setosa vs Versicolor (100 samples)
        X_all = np.asarray(raw.data[mask], dtype=float)
        y_all = np.asarray(raw.target[mask], dtype=int)
        if n_samples < len(X_all):
            X, _, y, _ = train_test_split(
                X_all, y_all, train_size=n_samples, stratify=y_all, random_state=seed
            )
        else:
            X, y = X_all, y_all
        feature_names = list(raw.feature_names)
        dataset_note = (
            "Real scikit-learn Iris dataset (Setosa vs Versicolor, 100 flowers, 4 real measurements)."
        )
    elif name == "digits":
        raw = load_digits()
        mask = (raw.target == 0) | (raw.target == 1)  # binary 8x8 handwritten 0 vs 1 (360 samples)
        X_all = np.asarray(raw.data[mask], dtype=float)
        y_all = np.asarray((raw.target[mask] == 1).astype(int), dtype=int)
        if n_samples < len(X_all):
            X, _, y, _ = train_test_split(
                X_all, y_all, train_size=n_samples, stratify=y_all, random_state=seed
            )
        else:
            X, y = X_all, y_all
        apply_train_pca = True
        pca_components = 4
        feature_names = [f"pc{i}" for i in range(pca_components)]
        dataset_note = (
            "Real scikit-learn Handwritten Digits dataset (0 vs 1, 64 pixels reduced "
            "to 4 PCs using StandardScaler + PCA fit strictly on the training split)."
        )
    elif name == "huang_quantum":
        X, y, feature_names, dataset_note = _make_huang_quantum_dataset(
            n_samples=n_samples, noise=noise, seed=seed
        )
        is_quantum_engineered = True
    else:
        raise ValueError(
            f"Unsupported dataset '{dataset}'. Choose from: "
            "breast_cancer, wine, iris, digits, huang_quantum, moons, circles, linear."
        )

    X_train_full, X_test, y_train_full, y_test = train_test_split(
        X, y, test_size=test_size, stratify=y, random_state=seed
    )

    if val_size > 0.0 and len(X_train_full) >= 6:
        rel_val = min(0.5, val_size / max(1e-6, 1.0 - test_size))
        X_train, X_val, y_train, y_val = train_test_split(
            X_train_full, y_train_full, test_size=rel_val, stratify=y_train_full, random_state=seed
        )
    else:
        X_train, y_train = X_train_full, y_train_full
        X_val = np.empty((0, X.shape[1]), dtype=float)
        y_val = np.empty((0,), dtype=int)

    # Fit scaler + PCA strictly on training split to prevent data leakage
    if apply_train_pca:
        scaler = StandardScaler()
        X_tr_s = scaler.fit_transform(X_train)
        n_comp = min(pca_components, X_tr_s.shape[1], max(2, X_tr_s.shape[0] - 1))
        pca = PCA(n_components=n_comp, random_state=seed)
        X_train = pca.fit_transform(X_tr_s)
        X_test = pca.transform(scaler.transform(X_test))
        if len(X_val) > 0:
            X_val = pca.transform(scaler.transform(X_val))
        else:
            X_val = np.empty((0, n_comp), dtype=float)
        feature_names = [f"pc{i}" for i in range(n_comp)]

    return {
        "dataset": name,
        "dataset_note": dataset_note,
        "is_quantum_engineered": is_quantum_engineered,
        "feature_names": feature_names,
        "n_samples": int(len(X_train) + len(X_val) + len(X_test)),
        "n_features": int(X_train.shape[1]),
        "noise": float(noise),
        "seed": int(seed),
        "X_train": X_train.tolist(),
        "y_train": y_train.astype(int).tolist(),
        "X_val": X_val.tolist(),
        "y_val": y_val.astype(int).tolist(),
        "X_test": X_test.tolist(),
        "y_test": y_test.astype(int).tolist(),
    }


def run_classical_baselines(
    X_train: List[List[float]] | np.ndarray,
    y_train: List[int] | np.ndarray,
    X_test: List[List[float]] | np.ndarray,
    y_test: List[int] | np.ndarray,
    seed: int = 42,
) -> Dict[str, Any]:
    """Train Logistic Regression, RBF-SVM, MLP, and Random Forest honestly."""
    _require_sklearn()
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.linear_model import LogisticRegression
    from sklearn.neural_network import MLPClassifier
    from sklearn.preprocessing import StandardScaler
    from sklearn.svm import SVC

    X_tr = np.asarray(X_train, dtype=float)
    y_tr = np.asarray(y_train, dtype=int)
    X_te = np.asarray(X_test, dtype=float)
    y_te = np.asarray(y_test, dtype=int)

    if X_tr.ndim != 2 or X_te.ndim != 2 or X_tr.shape[1] != X_te.shape[1]:
        raise ValueError("X_train and X_test must be 2D arrays with matching feature counts.")
    if len(X_tr) < 2 or len(X_te) < 1:
        raise ValueError("Need at least 2 training samples and 1 test sample.")

    # Fit scaler strictly on training data (no leakage)
    scaler = StandardScaler()
    X_tr_s = scaler.fit_transform(X_tr)
    X_te_s = scaler.transform(X_te)

    models = {
        "logistic_regression": (
            "Logistic Regression",
            LogisticRegression(max_iter=1000, random_state=seed),
        ),
        "rbf_svm": (
            "RBF-SVM",
            SVC(kernel="rbf", C=1.0, gamma="scale", random_state=seed),
        ),
        "mlp": (
            "MLP (32, 16)",
            MLPClassifier(
                hidden_layer_sizes=(32, 16),
                max_iter=2000,
                early_stopping=False,
                random_state=seed,
            ),
        ),
        "random_forest": (
            "Random Forest (100)",
            RandomForestClassifier(n_estimators=100, random_state=seed),
        ),
    }

    results: Dict[str, Any] = {}
    for key, (label, estimator) in models.items():
        t0 = time.perf_counter()
        estimator.fit(X_tr_s, y_tr)
        y_pred_tr = estimator.predict(X_tr_s)
        y_pred_te = estimator.predict(X_te_s)

        if hasattr(estimator, "decision_function"):
            y_scores_te = estimator.decision_function(X_te_s)
        elif hasattr(estimator, "predict_proba"):
            y_scores_te = estimator.predict_proba(X_te_s)
        else:
            y_scores_te = None

        runtime_ms = (time.perf_counter() - t0) * 1000.0

        train_metrics = compute_binary_or_multi_metrics(y_tr, y_pred_tr)
        test_metrics = compute_binary_or_multi_metrics(y_te, y_pred_te, y_scores=y_scores_te)

        results[key] = {
            "name": label,
            "train_accuracy": train_metrics["accuracy"],
            "test_accuracy": test_metrics["accuracy"],
            "precision": test_metrics["precision"],
            "recall": test_metrics["recall"],
            "f1": test_metrics["f1"],
            "roc_auc": test_metrics["roc_auc"],
            "confusion_matrix": test_metrics["confusion_matrix"],
            "labels": test_metrics["labels"],
            "runtime_ms": round(runtime_ms, 2),
        }

    return {
        "engine": "scikit-learn",
        "source": "backend_exact",
        "metric_scale": "0-1",
        "scaler": "StandardScaler (fit on train only)",
        "tuning": "fixed_defaults (C=1.0, gamma='scale' for RBF-SVM)",
        "seed": int(seed),
        "train_size": int(len(X_tr)),
        "test_size": int(len(X_te)),
        "models": results,
    }
