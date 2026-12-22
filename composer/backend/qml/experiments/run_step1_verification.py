"""Step 1 scientific verification suite:
1. Default preset verification (zz, 2q, 2L, minmax_unit, input_scale=0.5)
2. Classical-RBF-in-disguise test: centered alignment + test prediction agreement
   across input_scale = [0.25, 0.5, 1.0, pi] for zz and angle_rx (10 seeds)
3. Equal-budget CV-selected comparison (12 candidates each, 10 seeds) including
   4q Fidelity and 4q/2L angle_rx with exact 95% paired t-CIs
4. 100-permutation label-shuffle null distribution test

Saves JSON output with package versions to step1_results.json.
"""

from __future__ import annotations

import json
import math
import platform
import sys
import time
from pathlib import Path

import numpy as np

BACKEND_DIR = Path(__file__).resolve().parents[2]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from qml import get_qml_capabilities
from qml.baselines import make_classification_dataset
from qml.kernels import (
    _median_gamma,
    _prepare_features,
    _rbf_kernel,
    benchmark_quantum_kernel_multiseed,
    compute_kernel_alignment,
    compute_pqk_embeddings,
    run_cv_tuned_comparison,
    train_quantum_kernel_classifier,
)
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC


def main():
    t0 = time.perf_counter()
    caps = get_qml_capabilities()
    seeds = list(range(10))

    print("=== 1. DEFAULT PRESET CHECK (zz, 2q, 2L, minmax_unit, input_scale=0.5, 10 seeds) ===")
    bm_def = benchmark_quantum_kernel_multiseed(dataset="moons", n_samples=200, noise=0.15, seeds=seeds)
    print(f"n_seeds={bm_def['n_seeds']} test_n={bm_def['test_n']}")
    print("PQK test acc:", bm_def["quantum_summary"]["test_accuracy"])
    print("PQK centered KTA:", bm_def["quantum_summary"]["centered_kta"], "heldout:", bm_def["quantum_summary"]["heldout_centered_kta"])
    print("RBF-SVM test acc:", bm_def["baselines_summary"]["rbf_svm"]["test_accuracy"])
    print("Paired (Q - RBF) w/ 95% CI:", bm_def["paired_diff_q_minus_rbf"])
    print("Classical similarity:", bm_def["classical_similarity_summary"])

    print("\n=== 2. CLASSICAL-RBF-IN-DISGUISE CHECK (10 seeds, 2q, 2L, minmax_unit) ===")
    sim_rows = []
    for fm in ["zz", "angle_rx"]:
        for sc in [0.25, 0.5, 1.0, math.pi]:
            aligns_med, aligns_scale, agrees, accs = [], [], [], []
            for s in seeds:
                ds = make_classification_dataset("moons", n_samples=200, noise=0.15, seed=s)
                res = train_quantum_kernel_classifier(
                    ds["X_train"], ds["y_train"], ds["X_test"], ds["y_test"],
                    kernel_type="pqk", feature_map=fm, n_qubits=2, layers=2,
                    scaler_type="minmax_unit", input_scale=sc, include_baselines=False, seed=s,
                )
                sim = res["classical_similarity"]
                aligns_med.append(sim["train_centered_align_rbf_median"])
                aligns_scale.append(sim["train_centered_align_rbf_scale"])
                agrees.append(sim["test_prediction_agreement_with_rbf_svm"])
                accs.append(res["test_metrics"]["accuracy"])
            row = {
                "feature_map": fm,
                "input_scale": round(sc, 4),
                "acc_mean": round(float(np.mean(accs)), 4),
                "align_rbf_median": round(float(np.mean(aligns_med)), 4),
                "align_rbf_scale": round(float(np.mean(aligns_scale)), 4),
                "test_agreement_rbf": round(float(np.mean(agrees)), 4),
            }
            sim_rows.append(row)
            s_lbl = "pi" if abs(sc - math.pi) < 1e-6 else f"{sc:.2f}"
            print(f"  {fm:<9} scale={s_lbl:<4} | acc={row['acc_mean']:.4f} | cAlign(RBF_med)={row['align_rbf_median']:.4f} | cAlign(RBF_scale)={row['align_rbf_scale']:.4f} | agree={row['test_agreement_rbf']:.4f}")

    print("\n=== 3. EQUAL-BUDGET 5-FOLD CV-TUNED COMPARISON (10 seeds, includes 4q Fidelity & 4q/2L RX) ===")
    cv_cmp = run_cv_tuned_comparison(dataset="moons", n_samples=200, noise=0.15, seeds=seeds, cv_folds=5)
    print(f"Protocol: {cv_cmp['selection_protocol']} (runtime={cv_cmp['runtime_s']}s)")
    print(f"  rbf_svm            : acc={cv_cmp['summary']['rbf_svm']['test_accuracy']['mean']:.4f} ± {cv_cmp['summary']['rbf_svm']['test_accuracy']['std']:.4f}")
    for name in ["pqk_zz_2q_2L", "pqk_angle_rx_2q_1L", "pqk_angle_rx_4q_2L", "fidelity_zz_4q_1L"]:
        sm = cv_cmp["summary"][name]
        df = sm["paired_diff_q_minus_rbf"]
        print(
            f"  {name:<18} : acc={sm['test_accuracy']['mean']:.4f} ± {sm['test_accuracy']['std']:.4f} "
            f"| Q-RBF={df['mean']:+.4f} CI95={df['ci_95']} p={df['p_value']:.4f} "
            f"| agree={sm['test_prediction_agreement_with_rbf']['mean']:.3f} align={sm['train_centered_align_with_rbf']['mean']:.3f}"
        )

    print("\n=== 4. 100-PERMUTATION LABEL-SHUFFLE NULL TEST (default preset, seed=42 split) ===")
    ds0 = make_classification_dataset("moons", n_samples=200, noise=0.15, seed=42)
    Xtr = np.asarray(ds0["X_train"], float)
    ytr = np.asarray(ds0["y_train"], int)
    Xte = np.asarray(ds0["X_test"], float)
    yte = np.asarray(ds0["y_test"], int)

    Xtr_q, (Xte_q,), _ = _prepare_features(Xtr, [Xte], 2, "minmax_unit", input_scale=0.5)
    etr, _, _ = compute_pqk_embeddings(Xtr_q, 2, "zz", 2, "linear", None, 42)
    ete, _, _ = compute_pqk_embeddings(Xte_q, 2, "zz", 2, "linear", None, 42)
    g_q = _median_gamma(etr)
    Ktr_q = _rbf_kernel(etr, etr, g_q)
    Kte_q = _rbf_kernel(ete, etr, g_q)
    real_q = float(SVC(kernel="precomputed", C=1.0, random_state=42).fit(Ktr_q, ytr).score(Kte_q, yte))

    sc = StandardScaler()
    Xtr_s, Xte_s = sc.fit_transform(Xtr), sc.transform(Xte)
    real_r = float(SVC(kernel="rbf", C=1.0, gamma="scale", random_state=42).fit(Xtr_s, ytr).score(Xte_s, yte))

    rng = np.random.default_rng(2026)
    null_q, null_r = [], []
    for _ in range(100):
        yp = rng.permutation(ytr)
        null_q.append(float(SVC(kernel="precomputed", C=1.0, random_state=42).fit(Ktr_q, yp).score(Kte_q, yte)))
        null_r.append(float(SVC(kernel="rbf", C=1.0, gamma="scale", random_state=42).fit(Xtr_s, yp).score(Xte_s, yte)))

    p_null_q = (sum(v >= real_q for v in null_q) + 1) / 101.0
    p_null_r = (sum(v >= real_r for v in null_r) + 1) / 101.0
    shuffle_100 = {
        "n_permutations": 100,
        "pqk": {
            "real_test_acc": round(real_q, 4),
            "null_mean": round(float(np.mean(null_q)), 4),
            "null_std": round(float(np.std(null_q)), 4),
            "null_p95": round(float(np.percentile(null_q, 95)), 4),
            "empirical_p_value": round(p_null_q, 4),
        },
        "rbf_svm": {
            "real_test_acc": round(real_r, 4),
            "null_mean": round(float(np.mean(null_r)), 4),
            "null_std": round(float(np.std(null_r)), 4),
            "null_p95": round(float(np.percentile(null_r, 95)), 4),
            "empirical_p_value": round(p_null_r, 4),
        },
    }
    print(f"  PQK     : real={shuffle_100['pqk']['real_test_acc']:.4f} vs null={shuffle_100['pqk']['null_mean']:.4f} ± {shuffle_100['pqk']['null_std']:.4f} (p95={shuffle_100['pqk']['null_p95']:.4f}, emp_p={shuffle_100['pqk']['empirical_p_value']:.4f})")
    print(f"  RBF-SVM : real={shuffle_100['rbf_svm']['real_test_acc']:.4f} vs null={shuffle_100['rbf_svm']['null_mean']:.4f} ± {shuffle_100['rbf_svm']['null_std']:.4f} (p95={shuffle_100['rbf_svm']['null_p95']:.4f}, emp_p={shuffle_100['rbf_svm']['empirical_p_value']:.4f})")

    out = {
        "python": platform.python_version(),
        "packages": caps["packages"],
        "runtime_s": round(time.perf_counter() - t0, 2),
        "default_preset_benchmark": bm_def,
        "classical_rbf_similarity_sweep": sim_rows,
        "cv_tuned_comparison": cv_cmp,
        "shuffle_null_100": shuffle_100,
    }
    out_path = Path(__file__).resolve().parent / "step1_results.json"
    out_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"\nSaved {out_path} in {out['runtime_s']}s")


if __name__ == "__main__":
    main()
