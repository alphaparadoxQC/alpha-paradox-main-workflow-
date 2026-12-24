"""Unit & scientific-integrity tests for composer/backend/qml.

Runnable via either:
    python -m unittest qml/tests/test_qml_core.py
or (if pytest is installed):
    pytest qml/tests/test_qml_core.py
"""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

import numpy as np

BACKEND_DIR = Path(__file__).resolve().parents[2]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from qml.baselines import make_classification_dataset, run_classical_baselines
from qml.gradients import (
    compare_gradients,
    run_qng_vs_gd,
    sample_barren_plateaus,
)
from qml.kernels import (
    _prepare_features,
    center_kernel_matrix,
    compute_kernel_target_alignment,
    compute_paired_stats,
    train_quantum_kernel_classifier,
)
from qml.qcl import train_qcl_regression
from qml.quanvolution import filter_image_2d, train_quanvolution_classifier
from qml.vqc import train_vqc_classifier


class TestQmlCoreIntegrity(unittest.TestCase):
    def setUp(self):
        self.ds = make_classification_dataset("moons", n_samples=160, noise=0.15, seed=42)

    def test_scaler_fit_on_train_only_no_leakage(self):
        X_tr = np.asarray(self.ds["X_train"], dtype=float)
        X_te_clean = np.asarray(self.ds["X_test"], dtype=float)
        X_te_extreme = X_te_clean.copy()
        X_te_extreme[0] = [1e6, -1e6]  # massive test outlier

        tr1, _, _ = _prepare_features(X_tr, [X_te_clean], n_qubits=2, scaler_type="minmax_unit", input_scale=0.5)
        tr2, _, _ = _prepare_features(X_tr, [X_te_extreme], n_qubits=2, scaler_type="minmax_unit", input_scale=0.5)
        np.testing.assert_allclose(tr1, tr2, rtol=0.0, atol=1e-12)

    def test_seed_determinism_and_split_variation(self):
        r1 = train_quantum_kernel_classifier(
            self.ds["X_train"], self.ds["y_train"],
            self.ds["X_test"], self.ds["y_test"],
            include_baselines=False, seed=42,
        )
        r2 = train_quantum_kernel_classifier(
            self.ds["X_train"], self.ds["y_train"],
            self.ds["X_test"], self.ds["y_test"],
            include_baselines=False, seed=42,
        )
        self.assertEqual(r1["test_metrics"], r2["test_metrics"])
        self.assertEqual(r1["kernel_stats"], r2["kernel_stats"])
        self.assertEqual(r1["classical_similarity"], r2["classical_similarity"])

        ds_other = make_classification_dataset("moons", n_samples=160, noise=0.15, seed=99)
        self.assertNotEqual(self.ds["X_test"][0], ds_other["X_test"][0])

    def test_numpy_ndarray_x_val_safe(self):
        res = train_quantum_kernel_classifier(
            np.asarray(self.ds["X_train"]), np.asarray(self.ds["y_train"]),
            np.asarray(self.ds["X_test"]), np.asarray(self.ds["y_test"]),
            X_val=np.asarray(self.ds["X_val"]), y_val=np.asarray(self.ds["y_val"]),
            include_baselines=False, seed=42,
        )
        self.assertIsNotNone(res["val_metrics"])
        self.assertEqual(res["val_n"], len(self.ds["X_val"]))

    def test_angle_ry_drops_y_in_shot_mode(self):
        res = train_quantum_kernel_classifier(
            self.ds["X_train"][:30], self.ds["y_train"][:30],
            self.ds["X_test"][:12], self.ds["y_test"][:12],
            feature_map="angle_ry", n_qubits=2, layers=1,
            shots=128, include_baselines=False, seed=0,
        )
        self.assertEqual(res["observables_measured"], ["X", "Z"])
        self.assertEqual(res["source"], "pennylane_shot_noise")

    def test_centered_kta_invariants(self):
        y = np.array([0, 0, 1, 1])
        y_signed = np.array([-1.0, -1.0, 1.0, 1.0])
        K_perf = np.outer(y_signed, y_signed)
        K_const = np.ones((4, 4))

        self.assertAlmostEqual(compute_kernel_target_alignment(K_perf, y, centered=True), 1.0, places=4)
        self.assertAlmostEqual(compute_kernel_target_alignment(K_const, y, centered=True), 0.0, places=4)

        Kc = center_kernel_matrix(K_perf)
        np.testing.assert_allclose(Kc.mean(axis=0), 0.0, atol=1e-12)
        np.testing.assert_allclose(Kc.mean(axis=1), 0.0, atol=1e-12)

    def test_paired_t_ci_math(self):
        s = compute_paired_stats([-0.05, -0.05, -0.05, -0.05, 0.0])
        self.assertEqual(s["n"], 5)
        self.assertAlmostEqual(s["mean"], -0.04, places=4)
        self.assertLess(s["ci_95"][0], s["mean"])
        self.assertGreater(s["ci_95"][1], s["mean"])

    def test_classical_baselines_no_hardcoded_floor_on_shuffled(self):
        rng = np.random.default_rng(7)
        y_shuf = rng.permutation(np.asarray(self.ds["y_train"]))
        out = run_classical_baselines(self.ds["X_train"], y_shuf, self.ds["X_test"], self.ds["y_test"], seed=7)
        accs = [m["test_accuracy"] for m in out["models"].values()]
        # At least one model should clearly fall below any fake 95% floor on random labels
        self.assertTrue(min(accs) < 0.85, f"Unexpectedly high accuracy on shuffled labels: {accs}")

    def test_parameter_shift_matches_adjoint_and_fd(self):
        ps = compare_gradients(n_qubits=2, layers=2, rule="parameter-shift", shots=None, seed=42)
        adj = compare_gradients(n_qubits=2, layers=2, rule="adjoint", shots=None, seed=42)
        self.assertLess(ps["summary"]["max_abs_diff_vs_exact"], 1e-5)
        self.assertLess(adj["summary"]["max_abs_diff_vs_exact"], 1e-5)
        self.assertLess(ps["summary"]["max_abs_diff_vs_fd"], 1e-3)

    def test_qng_vs_gd_uses_real_metric_tensor(self):
        res = run_qng_vs_gd(n_qubits=2, layers=2, steps=10, lr=0.2, reg=0.05, seed=42)
        self.assertEqual(len(res["qng_trajectory"]), 11)
        self.assertEqual(len(res["gd_trajectory"]), 11)
        # Exact same starting cost for both optimizers
        self.assertEqual(res["qng_trajectory"][0]["cost"], res["gd_trajectory"][0]["cost"])
        self.assertGreater(res["condition_number"], 0.0)
        # Both must decrease cost from initialization
        self.assertLess(res["qng_trajectory"][-1]["cost"], res["qng_trajectory"][0]["cost"])
        self.assertLess(res["gd_trajectory"][-1]["cost"], res["gd_trajectory"][0]["cost"])

    def test_barren_plateau_sampling_deterministic(self):
        b1 = sample_barren_plateaus(qubit_counts=[2, 4, 6], layers=3, n_samples=20, seed=42)
        b2 = sample_barren_plateaus(qubit_counts=[2, 4, 6], layers=3, n_samples=20, seed=42)
        self.assertEqual(b1["scaling"], b2["scaling"])
        # At 6 qubits, local cost should have larger variance than global cost
        row6 = b1["scaling"][-1]
        self.assertGreater(row6["local_uniform_var"], row6["global_uniform_var"])

    def test_vqc_loss_decreases_and_beats_chance(self):
        res = train_vqc_classifier(
            self.ds["X_train"], self.ds["y_train"],
            self.ds["X_test"], self.ds["y_test"],
            feature_map="zz", n_qubits=2, layers=2, epochs=20, lr=0.15,
            grid_resolution=8, include_baselines=True, seed=42,
        )
        self.assertLess(res["loss_history"][-1], res["loss_history"][0])
        self.assertGreater(res["test_metrics"]["accuracy"], 0.75)
        self.assertIsNotNone(res["decision_boundary"])

    def test_qcl_sin_fits_accurately(self):
        res = train_qcl_regression("sin", n_samples=28, n_qubits=2, layers=4, epochs=50, lr=0.08, seed=42)
        self.assertLess(res["final_mse"], 0.05)
        self.assertGreater(res["r2"], 0.90)

    def test_quanvolution_filter_and_train(self):
        img = np.zeros((8, 8), dtype=float)
        img[2:6, 2:6] = 1.0
        f = filter_image_2d(img, stride=1, entangler="cnot-ring")
        self.assertEqual(len(f["channels"]), 4)
        self.assertEqual(f["out_height"], 7)
        t = train_quanvolution_classifier(n_per_class=12, entangler="cnot-ring", stride=2, seed=42)
        self.assertGreater(t["quantum"]["test_accuracy"], 0.7)
        self.assertIn("test_accuracy", t["classical"])

    def test_new_datasets_and_compare_all(self):
        from qml.compare import compare_all_models

        for name in ("breast_cancer", "wine", "huang_quantum"):
            ds = make_classification_dataset(name, n_samples=120, noise=0.1, seed=7)
            self.assertGreater(len(ds["X_train"]), 50)
            self.assertGreater(len(ds["X_test"]), 10)
            if name == "huang_quantum":
                self.assertTrue(ds["is_quantum_engineered"])
            else:
                self.assertFalse(ds["is_quantum_engineered"])

        cmp_res = compare_all_models(dataset="huang_quantum", n_samples=100, vqc_epochs=10, seed=42)
        self.assertEqual(len(cmp_res["models"]), 7)
        keys = {m["key"] for m in cmp_res["models"]}
        self.assertEqual(
            keys,
            {"logistic_regression", "rbf_svm", "mlp", "random_forest", "pqk", "fidelity", "vqc"},
        )
        vqc_row = next(m for m in cmp_res["models"] if m["key"] == "vqc")
        self.assertFalse(vqc_row["uses_svm"])
        self.assertTrue(cmp_res["is_quantum_engineered"])

    def test_real_iris_digits_and_student_csv_upload(self):
        import csv
        import io
        from sklearn.datasets import load_iris
        from qml.compare import compare_uploaded_csv, inspect_csv_bytes

        # Real library datasets
        for name in ("iris", "digits"):
            ds = make_classification_dataset(name, n_samples=100, noise=0.0, seed=42)
            self.assertGreater(len(ds["X_train"]), 40)
            self.assertFalse(ds["is_quantum_engineered"])

        # Build a genuine CSV buffer from scikit-learn Iris (0 vs 1) with a missing cell
        raw = load_iris()
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(["sepal_len", "sepal_wid", "petal_len", "petal_wid", "species"])
        for i in range(100):
            row = [f"{v:.2f}" for v in raw.data[i]]
            if i == 3:
                row[0] = ""  # missing value test (imputed strictly on train split)
            w.writerow(row + ["setosa" if raw.target[i] == 0 else "versicolor"])
        csv_bytes = buf.getvalue().encode("utf-8")

        info = inspect_csv_bytes(csv_bytes)
        self.assertEqual(info["row_count"], 100)
        self.assertIn("species", info["suggested_targets"])

        res = compare_uploaded_csv(
            csv_bytes,
            filename="student_iris.csv",
            target_column="species",
            n_qubits=4,
            vqc_epochs=8,
            seed=42,
        )
        self.assertEqual(len(res["models"]), 7)
        self.assertFalse(res["is_quantum_engineered"])
        self.assertGreater(res["best_classical"]["test_accuracy"], 0.85)

    def test_perfect_accuracy_matches_f1_one(self):
        from qml.baselines import compute_binary_or_multi_metrics

        y_true = np.array([0, 0, 1, 1, 0, 1, 0, 1])
        y_pred = np.array([0, 0, 1, 1, 0, 1, 0, 1])
        y_scores = np.array([0.05, 0.12, 0.91, 0.88, 0.08, 0.95, 0.15, 0.82])
        m = compute_binary_or_multi_metrics(y_true, y_pred, y_scores=y_scores)
        self.assertEqual(m["accuracy"], 1.0)
        self.assertEqual(m["f1"], 1.0)
        self.assertEqual(m["precision"], 1.0)
        self.assertEqual(m["recall"], 1.0)
        self.assertEqual(m["roc_auc"], 1.0)

        # Imperfect split must yield consistent precision/recall/f1 from the same arrays
        y_pred_bad = np.array([0, 1, 1, 1, 0, 0, 0, 1])
        m_bad = compute_binary_or_multi_metrics(y_true, y_pred_bad)
        self.assertAlmostEqual(m_bad["accuracy"], 0.75, places=4)
        self.assertAlmostEqual(m_bad["f1"], 0.75, places=4)


if __name__ == "__main__":
    unittest.main()
