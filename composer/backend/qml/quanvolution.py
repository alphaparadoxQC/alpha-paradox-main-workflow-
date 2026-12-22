"""Real PennyLane Quanvolution (QCNN) 2x2 Filter + scikit-learn Classifier.

Implements Henderson et al. (Quantum Machine Intelligence 2020) without PyTorch:
1. Slides a real 4-qubit PennyLane 2x2 quantum filter across each image patch:
   RY(pi * pixel_i) + optional CNOT ring entangler -> measures 4 observables
   (<Z_0>, <Z_3>, <Z_0 Z_1 Z_2 Z_3>, <Z_0 Z_2>).
2. Applies 2x2 max-pooling.
3. Trains a real scikit-learn LogisticRegression head and compares it against a
   classical flattened-pixel LogisticRegression baseline on the exact same split.
"""

from __future__ import annotations

import math
import time
from typing import Any, Dict, List, Tuple

import numpy as np


def _require_deps():
    missing = []
    for m in ("pennylane", "sklearn"):
        try:
            __import__(m)
        except ImportError:
            missing.append(m)
    if missing:
        raise RuntimeError(
            f"Missing required package(s) for Quanvolution: {', '.join(missing)}. "
            "Install them with: pip install pennylane scikit-learn"
        )


def _build_filter_qnode(entangler: str = "cnot-ring"):
    import pennylane as pl

    dev = pl.device("default.qubit", wires=4)
    use_ring = entangler.lower().strip() == "cnot-ring"

    @pl.qnode(dev)
    def patch_qnode(pixels):
        # pixels shape: (4, batch_size) via PennyLane parameter broadcasting
        for q in range(4):
            pl.RY(math.pi * pixels[q], wires=q)
        if use_ring:
            pl.CNOT(wires=[0, 1])
            pl.CNOT(wires=[1, 2])
            pl.CNOT(wires=[2, 3])
            pl.CNOT(wires=[3, 0])
        return [
            pl.expval(pl.PauliZ(0)),
            pl.expval(pl.PauliZ(3)),
            pl.expval(pl.PauliZ(0) @ pl.PauliZ(1) @ pl.PauliZ(2) @ pl.PauliZ(3)),
            pl.expval(pl.PauliZ(0) @ pl.PauliZ(2)),
        ]

    return patch_qnode


def filter_image_2d(
    image_2d: List[List[float]] | np.ndarray,
    stride: int = 1,
    entangler: str = "cnot-ring",
) -> Dict[str, Any]:
    """Apply the real 4-qubit PennyLane 2x2 quanvolution filter to a 2D grayscale image."""
    _require_deps()
    t0 = time.perf_counter()

    img = np.asarray(image_2d, dtype=float)
    if img.ndim != 2 or img.shape[0] < 2 or img.shape[1] < 2:
        raise ValueError("image_2d must be a 2D matrix of at least 2x2 pixels.")
    if img.shape[0] > 32 or img.shape[1] > 32:
        raise ValueError("Keep image_2d at most 32x32 for synchronous PennyLane filtering.")
    if stride < 1 or stride > 4:
        raise ValueError("stride must be between 1 and 4.")

    # Normalize safely to [0, 1]
    img_min, img_max = float(img.min()), float(img.max())
    if img_max > 1.0 or img_min < 0.0:
        span = max(1e-8, img_max - img_min)
        img = (img - img_min) / span

    H, W = img.shape
    out_h = (H - 2) // stride + 1
    out_w = (W - 2) // stride + 1

    patches = []
    for r in range(0, H - 1, stride):
        for c in range(0, W - 1, stride):
            patches.append([img[r, c], img[r, c + 1], img[r + 1, c], img[r + 1, c + 1]])
    patches_arr = np.asarray(patches, dtype=float)  # (N_patches, 4)

    qnode = _build_filter_qnode(entangler)
    # Vectorized across all patches in ONE PennyLane call
    raw_out = np.asarray(qnode(patches_arr.T), dtype=float)  # (4, N_patches)
    channels_raw = raw_out.reshape(4, out_h, out_w)

    # 2x2 max-pooling per channel
    pooled = []
    ph = max(1, out_h // 2)
    pw = max(1, out_w // 2)
    for ch in range(4):
        p_mat = np.zeros((ph, pw), dtype=float)
        for pr in range(ph):
            for pc in range(pw):
                block = channels_raw[ch, pr * 2: pr * 2 + 2, pc * 2: pc * 2 + 2]
                p_mat[pr, pc] = float(np.max(block))
        pooled.append(np.round(p_mat, 4).tolist())

    channel_labels = ["<Z0>", "<Z3>", "<Z0Z1Z2Z3> (parity)", "<Z0Z2> (diagonal)"]
    return {
        "engine": "pennylane:default.qubit:broadcast",
        "source": "pennylane_exact",
        "entangler": entangler,
        "stride": int(stride),
        "input_shape": [int(H), int(W)],
        "out_height": int(out_h),
        "out_width": int(out_w),
        "n_patches": int(len(patches)),
        "channel_labels": channel_labels,
        "channels": [np.round(channels_raw[i], 4).tolist() for i in range(4)],
        "pooled_shape": [int(ph), int(pw)],
        "pooled_channels": pooled,
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


def _make_synthetic_digits_01(n_per_class: int = 24, seed: int = 42) -> Tuple[np.ndarray, np.ndarray]:
    """Deterministic noisy 8x8 digit '0' vs '1' dataset (no external downloads)."""
    rng = np.random.default_rng(seed)
    images, labels = [], []

    base_0 = np.array([
        [0, 0, 1, 1, 1, 1, 0, 0],
        [0, 1, 1, 0, 0, 1, 1, 0],
        [0, 1, 0, 0, 0, 0, 1, 0],
        [0, 1, 0, 0, 0, 0, 1, 0],
        [0, 1, 0, 0, 0, 0, 1, 0],
        [0, 1, 0, 0, 0, 0, 1, 0],
        [0, 1, 1, 0, 0, 1, 1, 0],
        [0, 0, 1, 1, 1, 1, 0, 0],
    ], dtype=float)

    base_1 = np.array([
        [0, 0, 0, 1, 1, 0, 0, 0],
        [0, 0, 1, 1, 1, 0, 0, 0],
        [0, 0, 0, 1, 1, 0, 0, 0],
        [0, 0, 0, 1, 1, 0, 0, 0],
        [0, 0, 0, 1, 1, 0, 0, 0],
        [0, 0, 0, 1, 1, 0, 0, 0],
        [0, 0, 0, 1, 1, 0, 0, 0],
        [0, 0, 1, 1, 1, 1, 0, 0],
    ], dtype=float)

    for lbl, tmpl in ((0, base_0), (1, base_1)):
        for _ in range(n_per_class):
            shift_r = int(rng.integers(-1, 2))
            shift_c = int(rng.integers(-1, 2))
            im = np.roll(np.roll(tmpl, shift_r, axis=0), shift_c, axis=1)
            noisy = np.clip(im + rng.normal(0.0, 0.28, size=(8, 8)), 0.0, 1.0)
            images.append(noisy)
            labels.append(lbl)

    return np.asarray(images, dtype=float), np.asarray(labels, dtype=int)


def train_quanvolution_classifier(
    n_per_class: int = 24,
    entangler: str = "cnot-ring",
    stride: int = 2,
    seed: int = 42,
) -> Dict[str, Any]:
    """Train a real 2x2 PennyLane Quanvolution + LogisticRegression classifier vs classical."""
    _require_deps()
    from sklearn.linear_model import LogisticRegression
    from sklearn.model_selection import train_test_split
    from sklearn.preprocessing import StandardScaler

    t0 = time.perf_counter()
    if n_per_class < 8 or n_per_class > 50:
        raise ValueError("n_per_class must be between 8 and 50.")

    images, labels = _make_synthetic_digits_01(n_per_class=n_per_class, seed=seed)
    idx_tr, idx_te = train_test_split(
        np.arange(len(labels)), test_size=0.3, stratify=labels, random_state=seed
    )

    # Extract quantum features via real PennyLane filter
    t_q0 = time.perf_counter()
    q_feats = []
    for im in images:
        f_res = filter_image_2d(im, stride=stride, entangler=entangler)
        q_feats.append(np.asarray(f_res["channels"], dtype=float).ravel())
    X_q = np.asarray(q_feats, dtype=float)
    sc_q = StandardScaler()
    X_q_tr = sc_q.fit_transform(X_q[idx_tr])
    X_q_te = sc_q.transform(X_q[idx_te])
    clf_q = LogisticRegression(max_iter=1000, random_state=seed).fit(X_q_tr, labels[idx_tr])
    q_tr_acc = float(clf_q.score(X_q_tr, labels[idx_tr]))
    q_te_acc = float(clf_q.score(X_q_te, labels[idx_te]))
    q_ms = (time.perf_counter() - t_q0) * 1000.0

    # Classical flattened-pixel LogisticRegression on the exact same split
    t_c0 = time.perf_counter()
    X_c = images.reshape(len(images), -1)
    sc_c = StandardScaler()
    X_c_tr = sc_c.fit_transform(X_c[idx_tr])
    X_c_te = sc_c.transform(X_c[idx_te])
    clf_c = LogisticRegression(max_iter=1000, random_state=seed).fit(X_c_tr, labels[idx_tr])
    c_tr_acc = float(clf_c.score(X_c_tr, labels[idx_tr]))
    c_te_acc = float(clf_c.score(X_c_te, labels[idx_te]))
    c_ms = (time.perf_counter() - t_c0) * 1000.0

    sample_0 = images[idx_te[0]]
    sample_filter = filter_image_2d(sample_0, stride=1, entangler=entangler)

    return {
        "engine": "pennylane:default.qubit + sklearn:LogisticRegression",
        "source": "pennylane_exact",
        "metric_scale": "0-1",
        "dataset": "synthetic_digits_0_vs_1 (8x8 shifted + Gaussian noise)",
        "entangler": entangler,
        "stride": int(stride),
        "train_n": int(len(idx_tr)),
        "test_n": int(len(idx_te)),
        "seed": int(seed),
        "quantum_feature_dim": int(X_q.shape[1]),
        "classical_feature_dim": int(X_c.shape[1]),
        "quantum": {
            "train_accuracy": round(q_tr_acc, 4),
            "test_accuracy": round(q_te_acc, 4),
            "runtime_ms": round(q_ms, 2),
        },
        "classical": {
            "train_accuracy": round(c_tr_acc, 4),
            "test_accuracy": round(c_te_acc, 4),
            "runtime_ms": round(c_ms, 2),
        },
        "sample_image": np.round(sample_0, 3).tolist(),
        "sample_true_label": int(labels[idx_te[0]]),
        "sample_pred_label": int(clf_q.predict(X_q_te[0:1])[0]),
        "sample_filter": sample_filter,
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
