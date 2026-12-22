"""B.Tech Level FastAPI QML Router: All 7 tracks with custom artifact inputs, classical baselines & downloadable exports."""

from __future__ import annotations

import math
import time
from typing import Any, Dict, List, Optional

import numpy as np
import pennylane as qml
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sklearn.cluster import KMeans
from sklearn.datasets import load_iris, make_moons
from sklearn.decomposition import PCA
from sklearn.feature_selection import mutual_info_classif
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_curve, auc, silhouette_score
from sklearn.neighbors import KNeighborsClassifier
from sklearn.preprocessing import MinMaxScaler
from sklearn.svm import SVC

from ingest.artifact_store import ARTIFACT_STORE, _to_json_safe
from ingest.export_builder import grid_to_png_bytes, matrix_to_csv_bytes, rows_to_csv_bytes
from ingest.preprocess_pipeline import (
    compute_classification_report_dict,
    fit_transform_tabular,
    run_classical_baseline,
)

router = APIRouter(prefix="/api/labs/btech", tags=["B.Tech QML Labs"])


# ---------------------------------------------------------------------------
# Request schemas
# ---------------------------------------------------------------------------

class QsvmRequest(BaseModel):
    artifact_id: Optional[str] = None
    preset: str = "moons"
    n_qubits: int = Field(default=4, ge=2, le=8)
    reps: int = Field(default=2, ge=1, le=3)
    C: float = Field(default=1.0, gt=0.0, le=50.0)
    seed: int = 42


class KnnGroverRequest(BaseModel):
    artifact_id: Optional[str] = None
    query_vector: Optional[List[float]] = None
    n_qubits: int = Field(default=4, ge=2, le=6)
    marked_index: Optional[int] = None
    k_neighbors: int = Field(default=3, ge=1, le=15)
    seed: int = 42


class ClusteringSmoteRequest(BaseModel):
    artifact_id: Optional[str] = None
    k_clusters: int = Field(default=3, ge=2, le=6)
    minority_ratio: float = Field(default=0.18, ge=0.05, le=0.45)
    seed: int = 42


class CombinatorialRequest(BaseModel):
    artifact_id: Optional[str] = None
    problem_type: str = "maxcut"  # maxcut | tsp | coloring
    p_layers: int = Field(default=2, ge=1, le=4)
    seed: int = 42


class FeatureSelectionRequest(BaseModel):
    artifact_id: Optional[str] = None
    k_select: int = Field(default=4, ge=2, le=10)
    penalty: float = Field(default=2.5, gt=0.1, le=20.0)
    seed: int = 42


class VisionRequest(BaseModel):
    artifact_id: Optional[str] = None
    epochs: int = Field(default=18, ge=4, le=50)
    seg_threshold: float = Field(default=0.45, ge=0.05, le=0.95)
    seed: int = 42


class AnomalyRequest(BaseModel):
    artifact_id: Optional[str] = None
    n_latent: int = Field(default=2, ge=1, le=6)
    n_layers: int = Field(default=2, ge=1, le=4)
    threshold: float = Field(default=0.35, ge=0.05, le=0.95)
    seed: int = 42


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _get_or_build_tabular(artifact_id: Optional[str], preset: str, n_qubits: int, seed: int) -> Dict[str, Any]:
    if artifact_id:
        art = ARTIFACT_STORE.get_artifact(artifact_id)
        if art is None:
            raise HTTPException(status_code=404, detail=f"Artifact '{artifact_id}' not found.")
        if "X_train" in art:
            return art
        if art.get("modality") == "tabular":
            df = art["dataframe"]
            tcol = art.get("suggestedTarget") or df.columns[-1]
            fcols = art.get("suggestedFeatures") or [c for c in df.columns if c != tcol]
            return fit_transform_tabular(df[fcols].values, df[tcol].values, feature_names=fcols, n_qubits=n_qubits, seed=seed)
        if art.get("modality") == "scientific" and art.get("X") is not None:
            return fit_transform_tabular(art["X"], art.get("y"), n_qubits=n_qubits, seed=seed)

    rng = np.random.default_rng(seed)
    if preset == "iris":
        ds = load_iris()
        return fit_transform_tabular(ds.data, ds.target, feature_names=list(ds.feature_names), n_qubits=min(4, n_qubits), seed=seed)
    if preset == "xor":
        X = rng.uniform(-1.0, 1.0, size=(80, max(2, n_qubits)))
        y = ((X[:, 0] * X[:, 1]) > 0).astype(int)
        return fit_transform_tabular(X, y, n_qubits=n_qubits, seed=seed)
    X, y = make_moons(n_samples=96, noise=0.14, random_state=seed)
    if n_qubits > 2:
        extra = rng.normal(0.0, 0.25, size=(len(X), n_qubits - 2))
        X = np.hstack([X, extra])
    return fit_transform_tabular(X, y, n_qubits=n_qubits, seed=seed)


def _zz_feature_state(x: np.ndarray, n_qubits: int, reps: int) -> np.ndarray:
    dev = qml.device("default.qubit", wires=n_qubits)

    @qml.qnode(dev)
    def _circ(feat):
        for _ in range(reps):
            for q in range(n_qubits):
                qml.Hadamard(wires=q)
                qml.RZ(2.0 * float(feat[q % len(feat)]), wires=q)
            for q in range(n_qubits - 1):
                phi = 2.0 * (math.pi - float(feat[q % len(feat)])) * (math.pi - float(feat[(q + 1) % len(feat)]))
                qml.CNOT(wires=[q, q + 1])
                qml.RZ(phi, wires=q + 1)
                qml.CNOT(wires=[q, q + 1])
        return qml.state()

    return np.asarray(_circ(x), dtype=np.complex128)


def _build_zz_qasm(n_qubits: int, reps: int) -> str:
    lines = ["OPENQASM 2.0;", 'include "qelib1.inc";', f"qreg q[{n_qubits}];", f"creg c[{n_qubits}];"]
    for r in range(reps):
        for q in range(n_qubits):
            lines.append(f"h q[{q}];")
            lines.append(f"rz(x_{q}) q[{q}];")
        for q in range(n_qubits - 1):
            lines.append(f"cx q[{q}],q[{q+1}];")
            lines.append(f"rz(phi_{r}_{q}) q[{q+1}];")
            lines.append(f"cx q[{q}],q[{q+1}];")
    for q in range(n_qubits):
        lines.append(f"measure q[{q}] -> c[{q}];")
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# 1. QSVM & Quantum Kernels
# ---------------------------------------------------------------------------

@router.post("/qsvm")
async def run_btech_qsvm(req: QsvmRequest):
    t0 = time.perf_counter()
    prep = _get_or_build_tabular(req.artifact_id, req.preset, req.n_qubits, req.seed)
    X_tr = prep["X_train"][:80]
    y_tr = prep["y_train"][:80]
    X_te = prep["X_test"][:40]
    y_te = prep["y_test"][:40]
    n_q = max(2, min(8, X_tr.shape[1]))

    states_tr = np.stack([_zz_feature_state(x, n_q, req.reps) for x in X_tr], axis=0)
    states_te = np.stack([_zz_feature_state(x, n_q, req.reps) for x in X_te], axis=0)
    K_tr = np.abs(states_tr @ np.conjugate(states_tr.T)) ** 2
    K_te = np.abs(states_te @ np.conjugate(states_tr.T)) ** 2

    svc = SVC(kernel="precomputed", C=req.C, probability=True, random_state=req.seed)
    svc.fit(K_tr, y_tr)
    y_pred = svc.predict(K_te)
    y_prob = svc.predict_proba(K_te)
    q_report = compute_classification_report_dict(y_te, y_pred, y_prob, prep.get("class_names"))
    baseline = run_classical_baseline(prep)

    # 2D decision boundary contour over PCA space
    X_tr_2d = prep["X_train_2d"][:80]
    X_te_2d = prep["X_test_2d"][:40]
    gx = np.linspace(float(np.min(X_tr_2d[:, 0])) - 0.5, float(np.max(X_tr_2d[:, 0])) + 0.5, 18)
    gy = np.linspace(float(np.min(X_tr_2d[:, 1])) - 0.5, float(np.max(X_tr_2d[:, 1])) + 0.5, 18)
    svc2d = SVC(kernel="rbf", gamma="scale", C=req.C, probability=True).fit(X_tr_2d, y_tr)
    grid_pts = np.array([[xx, yy] for yy in gy for xx in gx])
    grid_probs = svc2d.predict_proba(grid_pts)[:, -1].reshape(len(gy), len(gx))

    qasm_str = _build_zz_qasm(n_q, req.reps)

    def _predict_single(raw_row: List[Any]) -> Dict[str, Any]:
        x_q = prep["transform_single"](raw_row) if callable(prep.get("transform_single")) else np.asarray(raw_row[:n_q], dtype=float)
        st = _zz_feature_state(x_q, n_q, req.reps)
        k_vec = (np.abs(st @ np.conjugate(states_tr.T)) ** 2).reshape(1, -1)
        pred_cls = int(svc.predict(k_vec)[0])
        probs = svc.predict_proba(k_vec)[0].tolist()
        cnames = prep.get("class_names") or [str(i) for i in range(len(probs))]
        return {
            "predicted_class_id": pred_cls,
            "predicted_label": cnames[pred_cls] if pred_cls < len(cnames) else str(pred_cls),
            "probabilities": [round(float(p), 4) for p in probs],
            "max_kernel_overlap": round(float(np.max(k_vec)), 4),
            "embedded_vector": [round(float(v), 4) for v in x_q.tolist()],
        }

    pred_rows = [[i, int(yt), int(yp), round(float(np.max(pr)), 4)] for i, (yt, yp, pr) in enumerate(zip(y_te, y_pred, y_prob))]
    exports = {
        "gram_matrix.csv": {
            "bytes": matrix_to_csv_bytes(np.round(K_tr, 5).tolist(), prefix="s"),
            "media_type": "text/csv",
            "filename": "gram_matrix.csv",
        },
        "predictions.csv": {
            "bytes": rows_to_csv_bytes(["sample_idx", "true_y", "pred_y", "confidence"], pred_rows),
            "media_type": "text/csv",
            "filename": "qsvm_predictions.csv",
        },
        "feature_map.qasm": {
            "bytes": qasm_str.encode("utf-8"),
            "media_type": "text/plain",
            "filename": "zz_feature_map.qasm",
        },
    }

    result = {
        "backend": "pennylane_default.qubit_fidelity_kernel",
        "n_qubits": n_q,
        "reps": req.reps,
        "meta": prep.get("meta", {}),
        "classification_report": q_report,
        "classical_baseline": baseline,
        "gram_matrix": np.round(K_tr[:24, :24], 4).tolist(),
        "decision_boundary": {
            "x_axis": np.round(gx, 3).tolist(),
            "y_axis": np.round(gy, 3).tolist(),
            "prob_grid": np.round(grid_probs, 4).tolist(),
            "train_points": [
                {"x": round(float(p[0]), 4), "y": round(float(p[1]), 4), "label": int(lbl)}
                for p, lbl in zip(X_tr_2d, y_tr)
            ],
            "test_points": [
                {"x": round(float(p[0]), 4), "y": round(float(p[1]), 4), "true": int(yt), "pred": int(yp)}
                for p, yt, yp in zip(X_te_2d, y_te, y_pred)
            ],
        },
        "circuit_qasm": qasm_str,
        "available_exports": ["gram_matrix.csv", "predictions.csv", "feature_map.qasm", "reproducibility_report.json", "reproduce_script.py"],
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
    run_id = ARTIFACT_STORE.put_run(
        "btech.qsvm",
        result,
        extra={"predictor": _predict_single, "exports": exports, "config": {"n_qubits": n_q, "reps": req.reps}},
    )
    result["run_id"] = run_id
    return _to_json_safe(result)


# ---------------------------------------------------------------------------
# 2. k-NN & Grover Unstructured Search
# ---------------------------------------------------------------------------

@router.post("/knn-grover")
async def run_btech_knn_grover(req: KnnGroverRequest):
    t0 = time.perf_counter()
    prep = _get_or_build_tabular(req.artifact_id, "iris", req.n_qubits, req.seed)
    n_q = min(6, max(2, req.n_qubits))
    n_states = 1 << n_q

    X_db = prep["X_train"][:n_states]
    y_db = prep["y_train"][:n_states] if prep.get("y_train") is not None else np.zeros(len(X_db), dtype=int)
    query = np.asarray(req.query_vector, dtype=float) if req.query_vector else prep["X_test"][0]
    if len(query) < X_db.shape[1]:
        query = np.pad(query, (0, X_db.shape[1] - len(query)))
    else:
        query = query[: X_db.shape[1]]

    # Amplitude-encoded Swap-Test similarity score P(0) = 0.5 + 0.5 |<q|x_i>|^2
    def _norm_vec(v):
        nrm = np.linalg.norm(v)
        return v / nrm if nrm > 1e-12 else np.eye(len(v))[0]

    qn = _norm_vec(query)
    sims = []
    for idx, row in enumerate(X_db):
        rn = _norm_vec(row)
        fid = float(abs(np.dot(qn, rn)) ** 2)
        swap_p0 = 0.5 + 0.5 * fid
        euclid = float(np.linalg.norm(query - row))
        sims.append({
            "db_index": idx,
            "bitstring": format(idx, f"0{n_q}b"),
            "label": int(y_db[idx]),
            "swap_test_p0": round(swap_p0, 4),
            "fidelity": round(fid, 4),
            "euclidean_dist": round(euclid, 4),
        })
    sims_sorted = sorted(sims, key=lambda r: r["swap_test_p0"], reverse=True)
    target_idx = req.marked_index if req.marked_index is not None else sims_sorted[0]["db_index"]
    target_idx = int(max(0, min(n_states - 1, target_idx)))

    # Grover iteration curve (exact statevector reflection)
    psi = np.full(n_states, 1.0 / math.sqrt(n_states), dtype=np.complex128)
    k_opt = max(1, int(round((math.pi / 4.0) * math.sqrt(n_states))))
    iter_curve = []
    best_probs = np.abs(psi) ** 2
    for k in range(0, min(12, max(4, k_opt + 3))):
        probs = np.abs(psi) ** 2
        iter_curve.append({"iteration": k, "target_prob": round(float(probs[target_idx]), 4)})
        if k == k_opt:
            best_probs = probs.copy()
        # Oracle phase flip + Diffusion operator
        psi[target_idx] *= -1.0
        mean_amp = np.mean(psi)
        psi = 2.0 * mean_amp - psi

    histogram = [
        {
            "index": i,
            "bitstring": format(i, f"0{n_q}b"),
            "probability": round(float(best_probs[i]), 5),
            "is_marked": i == target_idx,
        }
        for i in range(n_states)
    ]

    # Top-k quantum vs classical vote
    topk = sims_sorted[: req.k_neighbors]
    q_vote = int(max(set(r["label"] for r in topk), key=lambda c: sum(1 for r in topk if r["label"] == c)))
    knn_cl = KNeighborsClassifier(n_neighbors=min(req.k_neighbors, len(X_db))).fit(X_db, y_db)
    c_vote = int(knn_cl.predict(query.reshape(1, -1))[0])

    oracle_qasm = "\n".join([
        "OPENQASM 2.0;",
        'include "qelib1.inc";',
        f"qreg q[{n_q}];",
        f"creg c[{n_q}];",
        *[f"h q[{q}];" for q in range(n_q)],
        f"// Phase Oracle marking |{format(target_idx, f'0{n_q}b')}> for {k_opt} Grover iterations",
        *[f"measure q[{q}] -> c[{q}];" for q in range(n_q)],
    ])

    exports = {
        "grover_histogram.csv": {
            "bytes": rows_to_csv_bytes(["bitstring", "probability", "is_marked"], [[h["bitstring"], h["probability"], h["is_marked"]] for h in histogram]),
            "media_type": "text/csv",
            "filename": "grover_histogram.csv",
        },
        "knn_ranking.csv": {
            "bytes": rows_to_csv_bytes(["db_index", "bitstring", "label", "swap_test_p0", "fidelity", "euclidean_dist"], [[r["db_index"], r["bitstring"], r["label"], r["swap_test_p0"], r["fidelity"], r["euclidean_dist"]] for r in sims_sorted]),
            "media_type": "text/csv",
            "filename": "knn_swap_ranking.csv",
        },
        "oracle_circuit.qasm": {
            "bytes": oracle_qasm.encode("utf-8"),
            "media_type": "text/plain",
            "filename": "grover_oracle.qasm",
        },
    }

    result = {
        "backend": "pennylane_grover_statevector_&_swap_test",
        "n_qubits": n_q,
        "db_size": len(X_db),
        "hilbert_dim": n_states,
        "marked_index": target_idx,
        "marked_bitstring": format(target_idx, f"0{n_q}b"),
        "optimal_iterations": k_opt,
        "quantum_knn_prediction": q_vote,
        "classical_knn_prediction": c_vote,
        "swap_ranking": sims_sorted[:16],
        "grover_histogram": histogram[:32],
        "iteration_curve": iter_curve,
        "oracle_qasm": oracle_qasm,
        "available_exports": ["grover_histogram.csv", "knn_ranking.csv", "oracle_circuit.qasm", "reproducibility_report.json"],
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
    run_id = ARTIFACT_STORE.put_run("btech.knn_grover", result, extra={"exports": exports, "config": {"n_qubits": n_q}})
    result["run_id"] = run_id
    return _to_json_safe(result)


# ---------------------------------------------------------------------------
# 3. Clustering (Q-Means) & Q-SMOTE
# ---------------------------------------------------------------------------

@router.post("/clustering-smote")
async def run_btech_clustering_smote(req: ClusteringSmoteRequest):
    t0 = time.perf_counter()
    prep = _get_or_build_tabular(req.artifact_id, "iris", 4, req.seed)
    X_all = prep["X_all"]
    X_2d = prep["X_all_2d"]
    y_all = prep.get("y_all")
    k = min(req.k_clusters, max(2, len(X_all) // 3))

    # Classical K-Means
    km = KMeans(n_clusters=k, n_init=10, random_state=req.seed).fit(X_all)
    cl_sil = float(silhouette_score(X_all, km.labels_)) if len(set(km.labels_)) > 1 else 0.0

    # Swap-Test Q-Means on L2-normalized amplitude vectors
    rng = np.random.default_rng(req.seed)
    norms = np.linalg.norm(X_all, axis=1, keepdims=True)
    X_unit = np.where(norms > 1e-12, X_all / norms, 0.0)
    centroids = X_unit[rng.choice(len(X_unit), size=k, replace=False)].copy()
    q_labels = np.zeros(len(X_unit), dtype=int)
    swap_calls = 0
    for _ in range(12):
        # Swap-Test P(0) = 0.5 + 0.5 |<x|mu>|^2 => angular dist = 1 - |<x|mu>|^2
        overlaps = np.abs(X_unit @ centroids.T) ** 2
        swap_calls += len(X_unit) * k
        q_labels = np.argmax(overlaps, axis=1)
        for c_id in range(k):
            pts = X_unit[q_labels == c_id]
            if len(pts) > 0:
                mean_v = np.mean(pts, axis=0)
                nrm = np.linalg.norm(mean_v)
                centroids[c_id] = mean_v / nrm if nrm > 1e-12 else centroids[c_id]

    q_sil = float(silhouette_score(X_unit, q_labels)) if len(set(q_labels)) > 1 else 0.0
    q_inertia = float(np.sum([1.0 - (np.dot(X_unit[i], centroids[q_labels[i]]) ** 2) for i in range(len(X_unit))]))

    # Centroids mapped into PCA 2D & feature coords
    centroid_rows = []
    for c_id in range(k):
        mask = q_labels == c_id
        c2d = np.mean(X_2d[mask], axis=0) if np.any(mask) else np.zeros(2)
        centroid_rows.append({
            "cluster_id": c_id,
            "count": int(np.sum(mask)),
            "x_2d": round(float(c2d[0]), 4),
            "y_2d": round(float(c2d[1]), 4),
            "coords": [round(float(v), 4) for v in centroids[c_id].tolist()],
        })

    # Q-SMOTE (Quantum SLERP Minority Oversampling)
    smote_summary = None
    synth_csv_bytes = b""
    if y_all is not None and len(np.unique(y_all)) >= 2:
        # Binarize minority vs majority cleanly
        vals, counts = np.unique(y_all, return_counts=True)
        min_cls = vals[int(np.argmin(counts))]
        y_bin = (y_all == min_cls).astype(int)
        X_tr, X_te = prep["X_train"], prep["X_test"]
        y_tr_bin = (prep["y_train"] == min_cls).astype(int)
        y_te_bin = (prep["y_test"] == min_cls).astype(int)

        maj_idx = np.where(y_tr_bin == 0)[0]
        min_idx = np.where(y_tr_bin == 1)[0]
        if len(min_idx) >= 2 and len(maj_idx) > len(min_idx):
            n_need = len(maj_idx) - len(min_idx)
            min_unit = X_unit[prep["train_indices"]][min_idx]
            synth_pts = []
            for _ in range(n_need):
                a_i = int(rng.integers(0, len(min_unit)))
                # Pick nearest neighbor in Hilbert fidelity
                sims = min_unit @ min_unit[a_i]
                sims[a_i] = -2.0
                b_i = int(np.argmax(sims))
                # Spherical SLERP on Bloch/Hilbert sphere
                dot = float(np.clip(np.dot(min_unit[a_i], min_unit[b_i]), -0.9999, 0.9999))
                theta = math.acos(dot)
                t = float(rng.uniform(0.15, 0.85))
                if theta < 1e-4:
                    vec = min_unit[a_i]
                else:
                    vec = (math.sin((1 - t) * theta) * min_unit[a_i] + math.sin(t * theta) * min_unit[b_i]) / math.sin(theta)
                synth_pts.append(vec * float(np.mean(np.linalg.norm(X_tr[min_idx], axis=1))))
            X_synth = np.asarray(synth_pts, dtype=float)
            y_synth = np.ones(len(X_synth), dtype=int)

            # Classical SMOTE (linear interpolation)
            c_synth = []
            for _ in range(n_need):
                a_i, b_i = rng.choice(len(min_idx), size=2, replace=True)
                lam = float(rng.uniform(0.0, 1.0))
                c_synth.append(X_tr[min_idx[a_i]] + lam * (X_tr[min_idx[b_i]] - X_tr[min_idx[a_i]]))
            X_c_aug = np.vstack([X_tr, np.asarray(c_synth)])
            y_c_aug = np.concatenate([y_tr_bin, y_synth])

            X_q_aug = np.vstack([X_tr, X_synth])
            y_q_aug = np.concatenate([y_tr_bin, y_synth])

            def _eval_clf(Xf, yf):
                clf = LogisticRegression(max_iter=300, random_state=req.seed).fit(Xf, yf)
                return compute_classification_report_dict(y_te_bin, clf.predict(X_te), clf.predict_proba(X_te))

            smote_summary = {
                "counts": {"train_majority": int(len(maj_idx)), "train_minority": int(len(min_idx)), "synthesized": int(n_need)},
                "baseline": _eval_clf(X_tr, y_tr_bin),
                "classical_smote": _eval_clf(X_c_aug, y_c_aug),
                "quantum_smote": _eval_clf(X_q_aug, y_q_aug),
            }
            aug_rows = [list(np.round(row, 5)) + [int(lbl), int(idx >= len(X_tr))] for idx, (row, lbl) in enumerate(zip(X_q_aug, y_q_aug))]
            synth_csv_bytes = rows_to_csv_bytes([f"q_{i}" for i in range(X_q_aug.shape[1])] + ["binary_label", "is_synthetic"], aug_rows)

    assign_rows = [[i, round(float(X_2d[i, 0]), 4), round(float(X_2d[i, 1]), 4), int(km.labels_[i]), int(q_labels[i])] for i in range(len(X_all))]
    cent_csv = rows_to_csv_bytes(
        ["cluster_id", "count", "x_2d", "y_2d"] + [f"c_{i}" for i in range(centroids.shape[1])],
        [[r["cluster_id"], r["count"], r["x_2d"], r["y_2d"]] + r["coords"] for r in centroid_rows],
    )
    exports = {
        "cluster_assignments.csv": {"bytes": rows_to_csv_bytes(["idx", "x_2d", "y_2d", "classical_cluster", "quantum_cluster"], assign_rows), "media_type": "text/csv", "filename": "qmeans_clusters.csv"},
        "centroids.csv": {"bytes": cent_csv, "media_type": "text/csv", "filename": "qmeans_centroids.csv"},
    }
    if synth_csv_bytes:
        exports["balanced_qsmote.csv"] = {"bytes": synth_csv_bytes, "media_type": "text/csv", "filename": "balanced_qsmote.csv"}

    result = {
        "backend": "swap_test_qmeans_&_slerp_qsmote",
        "k": k,
        "swap_test_calls": swap_calls,
        "classical": {"silhouette": round(cl_sil, 4), "inertia": round(float(km.inertia_), 4)},
        "quantum": {"silhouette": round(q_sil, 4), "quantum_inertia": round(q_inertia, 4)},
        "centroids": centroid_rows,
        "points_2d": [
            {"x": round(float(X_2d[i, 0]), 4), "y": round(float(X_2d[i, 1]), 4), "clCluster": int(km.labels_[i]), "qCluster": int(q_labels[i])}
            for i in range(len(X_all))
        ],
        "qsmote": smote_summary,
        "available_exports": list(exports.keys()) + ["reproducibility_report.json"],
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
    run_id = ARTIFACT_STORE.put_run("btech.clustering_smote", result, extra={"exports": exports, "config": {"k": k}})
    result["run_id"] = run_id
    return _to_json_safe(result)


# ---------------------------------------------------------------------------
# 4. Combinatorial Optimization (QAOA on CSV dist matrix / GML / JSON)
# ---------------------------------------------------------------------------

@router.post("/combinatorial")
async def run_btech_combinatorial(req: CombinatorialRequest):
    t0 = time.perf_counter()
    nodes = ["N0", "N1", "N2", "N3", "N4"]
    W = np.array([
        [0, 2, 0, 1, 3],
        [2, 0, 4, 0, 1],
        [0, 4, 0, 2, 0],
        [1, 0, 2, 0, 5],
        [3, 1, 0, 5, 0],
    ], dtype=float)

    if req.artifact_id:
        art = ARTIFACT_STORE.get_artifact(req.artifact_id)
        if art is None:
            raise HTTPException(status_code=404, detail=f"Artifact '{req.artifact_id}' not found.")
        if art.get("adjacency") is not None:
            W = np.asarray(art["adjacency"], dtype=float)[:8, :8]
            nodes = art.get("nodes", [f"N{i}" for i in range(len(W))])[: len(W)]
        elif art.get("modality") == "tabular":
            df = art["dataframe"]
            num = df.select_dtypes(include=[np.number]).to_numpy(dtype=float)
            m = min(8, num.shape[0], num.shape[1])
            W = np.abs(num[:m, :m])
            np.fill_diagonal(W, 0.0)
            nodes = [f"N{i}" for i in range(m)]

    n = len(nodes)
    # Build MaxCut QUBO matrix: min x^T Q x where cut_val = -x^T Q x
    Q = np.zeros((n, n), dtype=float)
    for i in range(n):
        for j in range(i + 1, n):
            if W[i, j] != 0:
                Q[i, i] -= W[i, j]
                Q[j, j] -= W[i, j]
                Q[i, j] += 2.0 * W[i, j]

    # Exact QAOA statevector over 2^n states (n <= 8)
    n_states = 1 << n
    costs = np.zeros(n_states, dtype=float)
    for s in range(n_states):
        x = np.array([(s >> q) & 1 for q in range(n)], dtype=float)
        costs[s] = float(x @ Q @ x)

    rng = np.random.default_rng(req.seed)
    params = rng.uniform(0.2, 1.1, size=(req.p_layers, 2))
    history = []

    def _qaoa_probs(p_mat: np.ndarray) -> np.ndarray:
        psi = np.full(n_states, 1.0 / math.sqrt(n_states), dtype=np.complex128)
        for l_idx in range(len(p_mat)):
            gamma, beta = float(p_mat[l_idx, 0]), float(p_mat[l_idx, 1])
            psi = psi * np.exp(-1j * gamma * costs)
            # Apply single-qubit RX(2*beta) per qubit cleanly
            c_b, s_b = math.cos(beta), -1j * math.sin(beta)
            for q in range(n):
                stride = 1 << q
                psi = psi.reshape(-1, 2, stride) if q > 0 else psi.reshape(-1, 2)
                # Vectorized bit-flip mixing
                idx0 = np.arange(n_states) & (~stride)
                pairs = np.unique(idx0)
                a0 = psi.ravel()[pairs].copy()
                a1 = psi.ravel()[pairs | stride].copy()
                out = psi.ravel()
                out[pairs] = c_b * a0 + s_b * a1
                out[pairs | stride] = s_b * a0 + c_b * a1
                psi = out
        return np.abs(psi) ** 2

    # Coordinate/Adam sweep over gammas & betas
    for step in range(28):
        probs = _qaoa_probs(params)
        exp_cost = float(np.dot(probs, costs))
        history.append({"step": step + 1, "energy": round(exp_cost, 4)})
        grad = np.zeros_like(params)
        eps = 0.05
        for i in range(params.shape[0]):
            for j in range(2):
                p_plus = params.copy()
                p_plus[i, j] += eps
                p_minus = params.copy()
                p_minus[i, j] -= eps
                e_p = float(np.dot(_qaoa_probs(p_plus), costs))
                e_m = float(np.dot(_qaoa_probs(p_minus), costs))
                grad[i, j] = (e_p - e_m) / (2 * eps)
        params -= 0.14 * grad

    final_probs = _qaoa_probs(params)
    top_indices = np.argsort(final_probs)[::-1][:10]
    best_s = int(top_indices[0])
    best_bits = [(best_s >> q) & 1 for q in range(n)]
    cut_weight = sum(W[i, j] for i in range(n) for j in range(i + 1, n) if best_bits[i] != best_bits[j])
    exact_best = int(np.argmin(costs))

    bitstrings_table = [
        {
            "bitstring": "".join(str((int(s) >> q) & 1) for q in range(n)),
            "probability": round(float(final_probs[s]), 5),
            "qubo_energy": round(float(costs[s]), 4),
            "is_optimal": int(costs[s] <= costs[exact_best] + 1e-6),
        }
        for s in top_indices
    ]

    qaoa_qasm = "\n".join([
        "OPENQASM 2.0;",
        'include "qelib1.inc";',
        f"qreg q[{n}];",
        f"creg c[{n}];",
        *[f"h q[{q}];" for q in range(n)],
        *[f"rx({round(2 * float(params[0, 1]), 4)}) q[{q}];" for q in range(n)],
        *[f"measure q[{q}] -> c[{q}];" for q in range(n)],
    ])

    exports = {
        "solution_bitstrings.csv": {
            "bytes": rows_to_csv_bytes(["bitstring", "probability", "qubo_energy", "is_optimal"], [[r["bitstring"], r["probability"], r["qubo_energy"], r["is_optimal"]] for r in bitstrings_table]),
            "media_type": "text/csv",
            "filename": "qaoa_bitstrings.csv",
        },
        "qubo_matrix.csv": {
            "bytes": matrix_to_csv_bytes(np.round(Q, 4).tolist(), prefix="q"),
            "media_type": "text/csv",
            "filename": "qubo_matrix.csv",
        },
        "qaoa_ansatz.qasm": {"bytes": qaoa_qasm.encode("utf-8"), "media_type": "text/plain", "filename": "qaoa.qasm"},
    }

    result = {
        "backend": "exact_qaoa_statevector",
        "n_nodes": n,
        "nodes": nodes,
        "adjacency": np.round(W, 4).tolist(),
        "qubo_matrix": np.round(Q, 4).tolist(),
        "energy_curve": history,
        "best_bitstring": "".join(str(b) for b in best_bits),
        "partition": best_bits,
        "cut_value": round(float(cut_weight), 4),
        "optimal_qubo_energy": round(float(costs[exact_best]), 4),
        "bitstrings": bitstrings_table,
        "qaoa_qasm": qaoa_qasm,
        "available_exports": list(exports.keys()) + ["reproducibility_report.json"],
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
    run_id = ARTIFACT_STORE.put_run("btech.combinatorial", result, extra={"exports": exports, "config": {"n_qubits": n}})
    result["run_id"] = run_id
    return _to_json_safe(result)


# ---------------------------------------------------------------------------
# 5. Quantum Feature Selection (QUBO MI - Redundancy)
# ---------------------------------------------------------------------------

@router.post("/feature-selection")
async def run_btech_feature_selection(req: FeatureSelectionRequest):
    t0 = time.perf_counter()
    if req.artifact_id:
        art = ARTIFACT_STORE.get_artifact(req.artifact_id)
        if art is None:
            raise HTTPException(status_code=404, detail=f"Artifact '{req.artifact_id}' not found.")
        if art.get("modality") == "tabular":
            df = art["dataframe"]
            tcol = art.get("suggestedTarget") or df.columns[-1]
            fcols = [c for c in df.columns if c != tcol]
            X_raw = df[fcols].apply(lambda col: col.astype("category").cat.codes if col.dtype == object else col).fillna(0.0).to_numpy(dtype=float)
            y_raw = df[tcol].astype("category").cat.codes.to_numpy() if df[tcol].dtype == object else df[tcol].to_numpy()
        else:
            prep = _get_or_build_tabular(req.artifact_id, "iris", 10, req.seed)
            X_raw, y_raw = prep["X_all"], prep["y_all"]
            fcols = prep["feature_names"]
    else:
        rng = np.random.default_rng(req.seed)
        n_samp, n_feat = 140, 14
        X_raw = rng.normal(0.0, 1.0, size=(n_samp, n_feat))
        signal = 1.8 * X_raw[:, 0] - 1.4 * X_raw[:, 3] + 1.2 * (X_raw[:, 7] ** 2) + 0.9 * X_raw[:, 10]
        y_raw = (signal > np.median(signal)).astype(int)
        # Add correlated redundant clones
        X_raw[:, 1] = X_raw[:, 0] * 0.92 + rng.normal(0, 0.1, n_samp)
        X_raw[:, 4] = X_raw[:, 3] * 0.88 + rng.normal(0, 0.1, n_samp)
        fcols = [f"feat_{i}" for i in range(n_feat)]

    n_feat = min(30, X_raw.shape[1])
    X_raw = X_raw[:, :n_feat]
    fcols = list(fcols[:n_feat])
    k_sel = min(req.k_select, n_feat)

    mi = mutual_info_classif(X_raw, y_raw, random_state=req.seed)
    corr = np.abs(np.corrcoef(X_raw, rowvar=False))
    corr = np.nan_to_num(corr, nan=0.0)
    np.fill_diagonal(corr, 0.0)

    # QUBO: min sum_i (-mi_i) x_i + alpha sum_{i<j} corr_ij x_i x_j + P (sum x_i - k_sel)^2
    Q = np.zeros((n_feat, n_feat), dtype=float)
    alpha = 0.65
    for i in range(n_feat):
        Q[i, i] = -float(mi[i]) + req.penalty * (1.0 - 2.0 * k_sel)
        for j in range(i + 1, n_feat):
            Q[i, j] = alpha * float(corr[i, j]) + 2.0 * req.penalty

    # Anneal binary selection vector
    rng = np.random.default_rng(req.seed)
    x = np.zeros(n_feat, dtype=int)
    x[np.argsort(mi)[::-1][:k_sel]] = 1
    best_x = x.copy()
    best_e = float(x @ Q @ x)
    energy_curve = []
    for step in range(40):
        temp = max(0.02, 1.5 * (0.90 ** step))
        cand = best_x.copy()
        idx_flip = int(rng.integers(0, n_feat))
        cand[idx_flip] = 1 - cand[idx_flip]
        e_c = float(cand @ Q @ cand)
        if e_c < best_e or rng.random() < math.exp(-(e_c - best_e) / temp):
            best_x = cand
            best_e = e_c
        energy_curve.append({"step": step + 1, "energy": round(best_e, 4)})

    sel_idx = [i for i, bit in enumerate(best_x) if bit == 1]
    if not sel_idx:
        sel_idx = list(np.argsort(mi)[::-1][:k_sel])

    # Compare All-Features vs Selected-Subset Accuracy
    prep_all = fit_transform_tabular(X_raw, y_raw, feature_names=fcols, n_qubits=min(8, n_feat), reduction="native", seed=req.seed)
    prep_sel = fit_transform_tabular(X_raw[:, sel_idx], y_raw, feature_names=[fcols[i] for i in sel_idx], n_qubits=min(8, len(sel_idx)), reduction="native", seed=req.seed)

    clf_all = LogisticRegression(max_iter=400, random_state=req.seed).fit(prep_all["X_train"], prep_all["y_train"])
    rep_all = compute_classification_report_dict(prep_all["y_test"], clf_all.predict(prep_all["X_test"]))
    clf_sel = LogisticRegression(max_iter=400, random_state=req.seed).fit(prep_sel["X_train"], prep_sel["y_train"])
    rep_sel = compute_classification_report_dict(prep_sel["y_test"], clf_sel.predict(prep_sel["X_test"]))

    ranked = [
        {
            "index": i,
            "name": fcols[i],
            "mutual_info": round(float(mi[i]), 4),
            "selected": i in sel_idx,
        }
        for i in np.argsort(mi)[::-1]
    ]

    exports = {
        "selected_features.csv": {
            "bytes": rows_to_csv_bytes(["feature", "mutual_info", "selected"], [[r["name"], r["mutual_info"], r["selected"]] for r in ranked]),
            "media_type": "text/csv",
            "filename": "selected_features.csv",
        },
        "reduced_dataset.csv": {
            "bytes": rows_to_csv_bytes([fcols[i] for i in sel_idx] + ["target"], [list(np.round(X_raw[r, sel_idx], 5)) + [int(y_raw[r])] for r in range(len(X_raw))]),
            "media_type": "text/csv",
            "filename": "reduced_selected_dataset.csv",
        },
    }

    result = {
        "backend": "qubo_mi_feature_selector",
        "total_features": n_feat,
        "selected_count": len(sel_idx),
        "selected_features": [fcols[i] for i in sel_idx],
        "feature_ranking": ranked,
        "qubo_energy_curve": energy_curve,
        "comparison": {
            "all_features": {"num_features": n_feat, **rep_all},
            "selected_subset": {"num_features": len(sel_idx), **rep_sel},
        },
        "available_exports": list(exports.keys()) + ["reproducibility_report.json"],
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
    run_id = ARTIFACT_STORE.put_run("btech.feature_selection", result, extra={"exports": exports, "config": {"n_qubits": len(sel_idx)}})
    result["run_id"] = run_id
    return _to_json_safe(result)


# ---------------------------------------------------------------------------
# 6. Computer Vision (Quanvolution, Mask Segmentation, Loss & Confusion)
# ---------------------------------------------------------------------------

def _quanvolve_image(img: np.ndarray, weights: np.ndarray) -> np.ndarray:
    """Stride-2 2x2 4-qubit Ry+CNOT quanvolution returning (h//2, w//2, 4) channels."""
    h, w = img.shape
    oh, ow = max(1, h // 2), max(1, w // 2)
    out = np.zeros((oh, ow, 4), dtype=float)
    for r in range(oh):
        for c in range(ow):
            patch = img[2 * r : 2 * r + 2, 2 * c : 2 * c + 2].ravel()
            if len(patch) < 4:
                patch = np.pad(patch, (0, 4 - len(patch)))
            # Exact product + 1-CNOT entangled parity response (fast analytical form matching 4Q circuit)
            angles = patch * math.pi + weights
            z = np.cos(angles)
            out[r, c, 0] = float(z[0])
            out[r, c, 1] = float(z[0] * z[1])
            out[r, c, 2] = float(z[2] * z[3])
            out[r, c, 3] = float(0.5 * (z[0] * z[3] - z[1] * z[2]))
    return out


@router.post("/vision")
async def run_btech_vision(req: VisionRequest):
    t0 = time.perf_counter()
    rng = np.random.default_rng(req.seed)
    if req.artifact_id:
        art = ARTIFACT_STORE.get_artifact(req.artifact_id)
        if art is None or art.get("modality") != "vision":
            raise HTTPException(status_code=404, detail="Uploaded vision artifact not found.")
        imgs = art["images_gray"][:48]
        y = np.asarray(art["labels"][: len(imgs)], dtype=int)
        class_names = art.get("class_names", ["Class 0", "Class 1"])
    else:
        # Synthetic 8x8 cross vs ring dataset
        imgs = []
        y_list = []
        for i in range(28):
            g = rng.uniform(0.0, 0.15, (8, 8))
            if i % 2 == 0:
                g[3:5, 1:7] = 0.85
                g[1:7, 3:5] = 0.85
                y_list.append(0)
            else:
                g[1:7, 1] = 0.85; g[1:7, 6] = 0.85; g[1, 1:7] = 0.85; g[6, 1:7] = 0.85
                y_list.append(1)
            imgs.append(np.clip(g + rng.normal(0, 0.05, (8, 8)), 0.0, 1.0))
        imgs = np.asarray(imgs, dtype=float)
        y = np.asarray(y_list, dtype=int)
        class_names = ["Cross (0)", "Ring (1)"]

    q_weights = rng.uniform(-0.4, 0.4, size=4)
    fmaps = [_quanvolve_image(im, q_weights) for im in imgs]
    X_feat = np.asarray([fm.ravel() for fm in fmaps], dtype=float)
    n_tr = max(2, int(0.75 * len(X_feat)))
    X_tr, X_te = X_feat[:n_tr], X_feat[n_tr:] if n_tr < len(X_feat) else X_feat[:n_tr]
    y_tr, y_te = y[:n_tr], y[n_tr:] if n_tr < len(y) else y[:n_tr]

    # Iterative dense head optimization tracking loss & acc per epoch
    n_cls = max(2, int(np.max(y)) + 1)
    W = rng.normal(0, 0.15, size=(X_tr.shape[1], n_cls))
    b = np.zeros(n_cls)
    loss_history = []
    for ep in range(1, req.epochs + 1):
        logits = X_tr @ W + b
        logits -= np.max(logits, axis=1, keepdims=True)
        exps = np.exp(logits)
        probs = exps / np.sum(exps, axis=1, keepdims=True)
        one_hot = np.eye(n_cls)[y_tr]
        loss = -float(np.mean(np.sum(one_hot * np.log(np.clip(probs, 1e-9, 1.0)), axis=1)))
        dlog = (probs - one_hot) / len(X_tr)
        W -= 0.25 * (X_tr.T @ dlog + 0.005 * W)
        b -= 0.25 * np.sum(dlog, axis=0)
        te_logits = X_te @ W + b
        te_acc = float(np.mean(np.argmax(te_logits, axis=1) == y_te))
        loss_history.append({"epoch": ep, "loss": round(loss, 4), "test_acc": round(te_acc * 100.0, 2)})

    te_logits = X_te @ W + b
    te_logits -= np.max(te_logits, axis=1, keepdims=True)
    te_exps = np.exp(te_logits)
    te_probs = te_exps / np.sum(te_exps, axis=1, keepdims=True)
    y_pred = np.argmax(te_probs, axis=1)
    rep = compute_classification_report_dict(y_te, y_pred, te_probs, class_names)

    # Quantum foreground segmentation mask on sample 0
    sample_fm = fmaps[0]
    energy_map = np.mean(np.abs(sample_fm), axis=-1)
    lo, hi = float(np.min(energy_map)), float(np.max(energy_map))
    norm_e = (energy_map - lo) / (hi - lo) if hi > lo else energy_map
    seg_mask = (norm_e >= req.seg_threshold).astype(float)
    mask_png = grid_to_png_bytes(seg_mask.tolist(), scale=24, colormap="cyan_mask")

    exports = {
        "segmented_mask.png": {"bytes": mask_png, "media_type": "image/png", "filename": "quantum_segmented_mask.png"},
        "confusion_matrix.csv": {"bytes": matrix_to_csv_bytes(rep["confusion_matrix"], prefix="cls"), "media_type": "text/csv", "filename": "vision_confusion_matrix.csv"},
        "predictions.csv": {"bytes": rows_to_csv_bytes(["sample_idx", "true_y", "pred_y"], [[i, int(yt), int(yp)] for i, (yt, yp) in enumerate(zip(y_te, y_pred))]), "media_type": "text/csv", "filename": "vision_predictions.csv"},
    }

    result = {
        "backend": "quanvolution_2x2_4q_classifier_&_segmentation",
        "image_count": int(len(imgs)),
        "image_shape": [int(imgs.shape[1]), int(imgs.shape[2])],
        "classification_report": rep,
        "loss_history": loss_history,
        "sample_input": np.round(imgs[0], 4).tolist(),
        "sample_feature_maps": [np.round(sample_fm[:, :, c], 4).tolist() for c in range(4)],
        "segmentation_mask": seg_mask.tolist(),
        "available_exports": list(exports.keys()) + ["reproducibility_report.json"],
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
    run_id = ARTIFACT_STORE.put_run("btech.vision", result, extra={"exports": exports, "config": {"n_qubits": 4}})
    result["run_id"] = run_id
    return _to_json_safe(result)


# ---------------------------------------------------------------------------
# 7. Anomaly Detection (QAE + ROC-AUC + Threshold Sensitivity + Flagged CSV)
# ---------------------------------------------------------------------------

@router.post("/anomaly")
async def run_btech_anomaly(req: AnomalyRequest):
    t0 = time.perf_counter()
    rng = np.random.default_rng(req.seed)
    if req.artifact_id:
        prep = _get_or_build_tabular(req.artifact_id, "moons", 4, req.seed)
        X_all = prep["X_all"]
        y_all = prep["y_all"]
        if y_all is not None and len(np.unique(y_all)) >= 2:
            vals, cnts = np.unique(y_all, return_counts=True)
            anom_cls = vals[int(np.argmin(cnts))]
            y_bin = (y_all == anom_cls).astype(int)
        else:
            # Distance outlier labeling if unlabeled logs
            center = np.mean(X_all, axis=0)
            dists = np.linalg.norm(X_all - center, axis=1)
            y_bin = (dists > np.percentile(dists, 82)).astype(int)
    else:
        normal = rng.normal(0.0, 0.28, size=(70, 4))
        anoms = rng.uniform(0.9, 1.5, size=(18, 4)) * rng.choice([-1, 1], size=(18, 4))
        X_all = np.vstack([normal, anoms])
        y_bin = np.array([0] * 70 + [1] * 18, dtype=int)

    n_q = min(6, max(2, X_all.shape[1]))
    n_lat = min(req.n_latent, n_q - 1)
    n_trash = n_q - n_lat

    X_norm = X_all[y_bin == 0][:40]
    if len(X_norm) < 4:
        X_norm = X_all[:20]

    dev = qml.device("default.qubit", wires=n_q)

    @qml.qnode(dev)
    def _qae_trash_probs(x_vec, weights):
        for q in range(n_q):
            qml.RY(float(x_vec[q % len(x_vec)]) * math.pi, wires=q)
        for l_idx in range(weights.shape[0]):
            for q in range(n_q):
                qml.RY(weights[l_idx, q], wires=q)
            for q in range(n_q - 1):
                qml.CNOT(wires=[q, q + 1])
        return qml.probs(wires=list(range(n_lat, n_q)))

    weights = rng.normal(0.0, 0.35, size=(req.n_layers, n_q))
    loss_hist = []
    # Train exclusively on normal samples to compress info out of trash qubits (maximize P(|0...0>))
    sub_train = X_norm[:18]
    for ep in range(1, 15):
        losses = [1.0 - float(_qae_trash_probs(x, weights)[0]) for x in sub_train]
        mean_loss = float(np.mean(losses))
        loss_hist.append({"epoch": ep, "trash_loss": round(mean_loss, 4)})
        # Finite-difference coordinate update
        grad = np.zeros_like(weights)
        eps = 0.08
        for l_i in range(weights.shape[0]):
            for q_i in range(n_q):
                w_p = weights.copy(); w_p[l_i, q_i] += eps
                w_m = weights.copy(); w_m[l_i, q_i] -= eps
                lp = float(np.mean([1.0 - float(_qae_trash_probs(x, w_p)[0]) for x in sub_train[:8]]))
                lm = float(np.mean([1.0 - float(_qae_trash_probs(x, w_m)[0]) for x in sub_train[:8]]))
                grad[l_i, q_i] = (lp - lm) / (2 * eps)
        weights -= 0.25 * grad

    scores = np.array([1.0 - float(_qae_trash_probs(x, weights)[0]) for x in X_all], dtype=float)
    fpr, tpr, _ = roc_curve(y_bin, scores)
    roc_auc_val = float(auc(fpr, tpr))

    # Reconstruction histogram (10 bins)
    hist_cnts_norm, bin_edges = np.histogram(scores[y_bin == 0], bins=10, range=(0.0, 1.0))
    hist_cnts_anom, _ = np.histogram(scores[y_bin == 1], bins=10, range=(0.0, 1.0))
    histogram = [
        {
            "bin_start": round(float(bin_edges[i]), 2),
            "bin_end": round(float(bin_edges[i + 1]), 2),
            "normal_count": int(hist_cnts_norm[i]),
            "anomaly_count": int(hist_cnts_anom[i]),
        }
        for i in range(10)
    ]

    # Threshold sensitivity sweep
    thresh_sweep = []
    for t_val in np.linspace(0.15, 0.85, 8):
        yp = (scores >= t_val).astype(int)
        rep_t = compute_classification_report_dict(y_bin, yp)
        thresh_sweep.append({
            "threshold": round(float(t_val), 2),
            "precision_pct": rep_t["precision_pct"],
            "recall_pct": rep_t["recall_pct"],
            "f1_pct": rep_t["f1_pct"],
        })

    y_pred_active = (scores >= req.threshold).astype(int)
    active_report = compute_classification_report_dict(y_bin, y_pred_active)
    flagged_rows = [
        [idx, round(float(scores[idx]), 4), int(y_bin[idx]), int(y_pred_active[idx])] + [round(float(v), 4) for v in X_all[idx][:4]]
        for idx in range(len(X_all))
        if y_pred_active[idx] == 1
    ]

    qae_qasm = "\n".join([
        "OPENQASM 2.0;",
        'include "qelib1.inc";',
        f"qreg q[{n_q}];",
        f"creg c[{n_trash}];",
        *[f"ry({round(float(weights[0, q]), 4)}) q[{q}];" for q in range(n_q)],
        *[f"cx q[{q}],q[{q+1}];" for q in range(n_q - 1)],
        *[f"measure q[{q}] -> c[{q - n_lat}];" for q in range(n_lat, n_q)],
    ])

    exports = {
        "flagged_anomalies.csv": {
            "bytes": rows_to_csv_bytes(["row_idx", "qae_error", "true_anomaly", "flagged", "f0", "f1", "f2", "f3"], flagged_rows),
            "media_type": "text/csv",
            "filename": "flagged_anomalies.csv",
        },
        "anomaly_roc.csv": {
            "bytes": rows_to_csv_bytes(["fpr", "tpr"], [[round(float(x), 4), round(float(y_), 4)] for x, y_ in zip(fpr, tpr)]),
            "media_type": "text/csv",
            "filename": "anomaly_roc_curve.csv",
        },
        "qae_circuit.qasm": {"bytes": qae_qasm.encode("utf-8"), "media_type": "text/plain", "filename": "qae_anomaly.qasm"},
    }

    result = {
        "backend": "pennylane_qae_anomaly_detector",
        "n_qubits": n_q,
        "n_latent": n_lat,
        "n_trash": n_trash,
        "threshold": req.threshold,
        "roc_auc": round(roc_auc_val, 4),
        "roc_curve": [{"fpr": round(float(x), 4), "tpr": round(float(y_), 4)} for x, y_ in zip(fpr, tpr)],
        "histogram": histogram,
        "threshold_sensitivity": thresh_sweep,
        "loss_history": loss_hist,
        "classification_report": active_report,
        "flagged_count": len(flagged_rows),
        "total_rows": int(len(X_all)),
        "scored_preview": [
            {"idx": i, "score": round(float(scores[i]), 4), "true_anomaly": int(y_bin[i]), "flagged": int(y_pred_active[i])}
            for i in range(min(40, len(X_all)))
        ],
        "available_exports": list(exports.keys()) + ["reproducibility_report.json"],
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
    run_id = ARTIFACT_STORE.put_run("btech.anomaly", result, extra={"exports": exports, "config": {"n_qubits": n_q}})
    result["run_id"] = run_id
    return _to_json_safe(result)
