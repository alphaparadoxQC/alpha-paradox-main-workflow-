import json
import math
import sys
import time
import warnings
from pathlib import Path

import numpy as np

BACKEND = Path(r"c:\project\Quantum\alpha-paradox-main-workflow-\composer\backend")
sys.path.insert(0, str(BACKEND))

from qml.baselines import make_classification_dataset, run_classical_baselines
from qml.kernels import (
    _fidelity_gram,
    _median_gamma,
    _prepare_features,
    _rbf_kernel,
    benchmark_quantum_kernel_multiseed,
    compute_fidelity_states,
    compute_kernel_target_alignment,
    compute_pqk_embeddings,
    train_quantum_kernel_classifier,
)
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC


def stats(vals):
    a = np.asarray(vals, dtype=float)
    return {
        "mean": round(float(np.mean(a)), 4),
        "std": round(float(np.std(a)), 4),
        "min": round(float(np.min(a)), 4),
        "max": round(float(np.max(a)), 4),
    }


def main():
    t_start = time.perf_counter()
    seeds = list(range(10))
    n_samples = 200
    noise = 0.15

    # Pre-generate the 10 identical stratified splits & classical baselines
    datasets = {}
    baselines_by_seed = {}
    with warnings.catch_warnings(record=True) as caught_warnings:
        warnings.simplefilter("always")
        for s in seeds:
            ds = make_classification_dataset("moons", n_samples=n_samples, noise=noise, seed=s)
            datasets[s] = ds
            b = run_classical_baselines(ds["X_train"], ds["y_train"], ds["X_test"], ds["y_test"], seed=s)
            baselines_by_seed[s] = b["models"]

    print(f"=== 0. BASELINE WARNINGS & SHOT-NOISE CHECK ===")
    print(f"Warnings during 10-seed baselines (MLP max_iter=2000): {len(caught_warnings)}")
    for w in caught_warnings[:5]:
        print("  WARN:", w.category.__name__, w.message)

    ds0 = datasets[0]
    shot_res = train_quantum_kernel_classifier(
        ds0["X_train"][:40], ds0["y_train"][:40], ds0["X_test"][:16], ds0["y_test"][:16],
        kernel_type="pqk", feature_map="angle_ry", n_qubits=2, layers=1,
        scaler_type="minmax_unit", input_scale=1.0, shots=256, include_baselines=False, seed=0
    )
    print(f"angle_ry shot-noise observables_measured: {shot_res['observables_measured']} (source={shot_res['source']}, test_acc={shot_res['test_metrics']['accuracy']})")

    # 1. Verify per-seed benchmark (10 seeds, exact old config to inspect suspicious 0.7812 ± 0.0000!)
    print(f"\n=== 1. PER-SEED CHECK (old config: moons, n=160, zz, 2q, 2L, angle, scale=1.0) ===")
    bm_old = benchmark_quantum_kernel_multiseed(
        dataset="moons", n_samples=160, noise=0.15, seeds=seeds,
        kernel_type="pqk", feature_map="zz", n_qubits=2, layers=2,
        scaler_type="angle", input_scale=1.0,
    )
    print("Q summary:", bm_old["quantum_summary"]["test_accuracy"], "KTA:", bm_old["quantum_summary"]["kernel_target_alignment"])
    print("RBF summary:", bm_old["baselines_summary"]["rbf_svm"]["test_accuracy"])
    print("Paired (Q - RBF):", bm_old["paired_diff_q_minus_rbf"])
    for row in bm_old["per_seed"]:
        print(f"  seed={row['seed']} test[0]={[round(v,3) for v in row['test_sample_0']]} Q={row['quantum_test_accuracy']:.4f} RBF={row['baselines_test_accuracy']['rbf_svm']:.4f} diff={row['paired_diff_q_minus_rbf']:+.4f} KTA={row['kta']:.4f}")

    # 2. Label-shuffle leakage check (10 seeds)
    print(f"\n=== 2. LABEL-SHUFFLE LEAKAGE CHECK (10 seeds) ===")
    shuf_q, shuf_rbf = [], []
    for s in seeds:
        ds = datasets[s]
        rng = np.random.default_rng(1000 + s)
        y_shuf = rng.permutation(np.asarray(ds["y_train"], dtype=int))
        rq = train_quantum_kernel_classifier(
            ds["X_train"], y_shuf.tolist(), ds["X_test"], ds["y_test"],
            kernel_type="pqk", feature_map="zz", n_qubits=2, layers=1,
            scaler_type="minmax_unit", input_scale=0.5, include_baselines=False, seed=s
        )
        rb = run_classical_baselines(ds["X_train"], y_shuf, ds["X_test"], ds["y_test"], seed=s)["models"]["rbf_svm"]
        shuf_q.append(rq["test_metrics"]["accuracy"])
        shuf_rbf.append(rb["test_accuracy"])
    print(f"Shuffled-label test acc -> PQK: {stats(shuf_q)} | RBF-SVM: {stats(shuf_rbf)}")

    # 3. Like-for-like PQK vs Fidelity comparison (exact same 10 splits, n=200, zz, 1L)
    print(f"\n=== 3. LIKE-FOR-LIKE PQK vs FIDELITY (moons, n=200, 10 seeds, zz, L=1, minmax_unit) ===")
    like_for_like = []
    for nq in [2, 4]:
        for scale in [0.5, 1.0]:
            pqk_accs, fid_accs, pqk_ktas, fid_ktas, diffs_pf, diffs_pr, diffs_fr = [], [], [], [], [], [], []
            for s in seeds:
                ds = datasets[s]
                Xtr = np.asarray(ds["X_train"], float)
                ytr = np.asarray(ds["y_train"], int)
                Xte = np.asarray(ds["X_test"], float)
                yte = np.asarray(ds["y_test"], int)
                Xtr_q, (Xte_q,), _ = _prepare_features(Xtr, [Xte], nq, "minmax_unit", input_scale=scale)

                # PQK
                etr, _, _ = compute_pqk_embeddings(Xtr_q, nq, "zz", 1, "linear", None, s)
                ete, _, _ = compute_pqk_embeddings(Xte_q, nq, "zz", 1, "linear", None, s)
                g = _median_gamma(etr)
                Ktr_p = _rbf_kernel(etr, etr, g)
                Kte_p = _rbf_kernel(ete, etr, g)
                cp = SVC(kernel="precomputed", C=1.0, random_state=s).fit(Ktr_p, ytr)
                pa = float(cp.score(Kte_p, yte))
                pk = compute_kernel_target_alignment(Ktr_p, ytr)

                # Fidelity
                str_, _ = compute_fidelity_states(Xtr_q, nq, "zz", 1, "linear")
                ste_, _ = compute_fidelity_states(Xte_q, nq, "zz", 1, "linear")
                Ktr_f = _fidelity_gram(str_, str_)
                Kte_f = _fidelity_gram(ste_, str_)
                cf = SVC(kernel="precomputed", C=1.0, random_state=s).fit(Ktr_f, ytr)
                fa = float(cf.score(Kte_f, yte))
                fk = compute_kernel_target_alignment(Ktr_f, ytr)

                ra = baselines_by_seed[s]["rbf_svm"]["test_accuracy"]
                pqk_accs.append(pa); fid_accs.append(fa)
                pqk_ktas.append(pk); fid_ktas.append(fk)
                diffs_pf.append(pa - fa); diffs_pr.append(pa - ra); diffs_fr.append(fa - ra)

            rec = {
                "n_qubits": nq, "input_scale": scale,
                "pqk_acc": stats(pqk_accs), "pqk_kta": stats(pqk_ktas),
                "fid_acc": stats(fid_accs), "fid_kta": stats(fid_ktas),
                "pqk_minus_fid": stats(diffs_pf),
                "pqk_minus_rbf": stats(diffs_pr),
                "fid_minus_rbf": stats(diffs_fr),
            }
            like_for_like.append(rec)
            print(f"  q={nq} s={scale:.2f} | PQK={rec['pqk_acc']['mean']:.4f}±{rec['pqk_acc']['std']:.4f} (KTA {rec['pqk_kta']['mean']:.3f}) | FID={rec['fid_acc']['mean']:.4f}±{rec['fid_acc']['std']:.4f} (KTA {rec['fid_kta']['mean']:.3f}) | PQK-FID={rec['pqk_minus_fid']['mean']:+.4f}±{rec['pqk_minus_fid']['std']:.4f}")

    # 4. Full 10-seed PQK bandwidth ablation (scaler=minmax_unit [0, 1] -> angle range [0, input_scale])
    print(f"\n=== 4. 10-SEED PQK BANDWIDTH ABLATION (moons, n=200, noise=0.15, minmax_unit) ===")
    rbf_all = [baselines_by_seed[s]["rbf_svm"]["test_accuracy"] for s in seeds]
    print(f"Reference RBF-SVM (10 seeds, fixed C=1, gamma='scale'): {stats(rbf_all)}")
    print(f"{'FM':<9} {'q':>1} {'L':>1} {'scale':>6} | {'Q acc (mean±std)':>18} | {'KTA':>12} | {'Q-RBF (mean±std)':>18} | {'train':>6}")

    ablation_rows = []
    for fm in ["zz", "angle_rx"]:
        for nq in [2, 4]:
            for layers in [1, 2]:
                for scale in [0.25, 0.5, 1.0, math.pi]:
                    q_accs, tr_accs, ktas, diffs = [], [], [], []
                    for s in seeds:
                        ds = datasets[s]
                        Xtr = np.asarray(ds["X_train"], float)
                        ytr = np.asarray(ds["y_train"], int)
                        Xte = np.asarray(ds["X_test"], float)
                        yte = np.asarray(ds["y_test"], int)
                        Xtr_q, (Xte_q,), _ = _prepare_features(Xtr, [Xte], nq, "minmax_unit", input_scale=scale)
                        etr, _, _ = compute_pqk_embeddings(Xtr_q, nq, fm, layers, "linear", None, s)
                        ete, _, _ = compute_pqk_embeddings(Xte_q, nq, fm, layers, "linear", None, s)
                        g = _median_gamma(etr)
                        Ktr = _rbf_kernel(etr, etr, g)
                        Kte = _rbf_kernel(ete, etr, g)
                        clf = SVC(kernel="precomputed", C=1.0, random_state=s).fit(Ktr, ytr)
                        qa = float(clf.score(Kte, yte))
                        ta = float(clf.score(Ktr, ytr))
                        kta = compute_kernel_target_alignment(Ktr, ytr)
                        ra = baselines_by_seed[s]["rbf_svm"]["test_accuracy"]
                        q_accs.append(qa); tr_accs.append(ta); ktas.append(kta); diffs.append(qa - ra)

                    row = {
                        "feature_map": fm, "n_qubits": nq, "layers": layers,
                        "input_scale": round(scale, 4),
                        "train_acc": stats(tr_accs),
                        "test_acc": stats(q_accs),
                        "kta": stats(ktas),
                        "q_minus_rbf": stats(diffs),
                    }
                    ablation_rows.append(row)
                    s_lbl = "pi" if abs(scale - math.pi) < 1e-6 else f"{scale:.2f}"
                    print(f"{fm:<9} {nq:>1} {layers:>1} {s_lbl:>6} | {row['test_acc']['mean']:.4f} ± {row['test_acc']['std']:.4f}   | {row['kta']['mean']:.3f} ± {row['kta']['std']:.3f} | {row['q_minus_rbf']['mean']:+.4f} ± {row['q_minus_rbf']['std']:.4f}   | {row['train_acc']['mean']:.3f}")

    # 5. Fair equal-budget validation tuning (12 candidates each, touch X_test ONCE!)
    print(f"\n=== 5. FAIR 12-CANDIDATE VALIDATION-TUNED COMPARISON (10 seeds, test touched ONCE) ===")
    rbf_tuned, pqk_rx_tuned, pqk_zz_tuned = [], [], []
    diff_rx, diff_zz = [], []
    best_picks = []

    rbf_grid = [(C, g) for C in [0.5, 1.0, 5.0, 10.0] for g in [0.2, 1.0, 3.0]]  # 12
    rx_grid = [(sc, C) for sc in [0.5, 1.0, 2.0, math.pi] for C in [0.5, 2.0, 10.0]]  # 12
    zz_grid = [(sc, C) for sc in [0.25, 0.5, 1.0, math.pi] for C in [0.5, 2.0, 10.0]]  # 12

    for s in seeds:
        ds = datasets[s]
        Xtr = np.asarray(ds["X_train"], float); ytr = np.asarray(ds["y_train"], int)
        Xva = np.asarray(ds["X_val"], float); yva = np.asarray(ds["y_val"], int)
        Xte = np.asarray(ds["X_test"], float); yte = np.asarray(ds["y_test"], int)

        # Tune RBF-SVM (12 candidates)
        sc_std = StandardScaler()
        Xtr_s, Xva_s, Xte_s = sc_std.fit_transform(Xtr), sc_std.transform(Xva), sc_std.transform(Xte)
        best_r = (-1.0, None)
        for C, g in rbf_grid:
            clf = SVC(kernel="rbf", C=C, gamma=g, random_state=s).fit(Xtr_s, ytr)
            va_acc = float(clf.score(Xva_s, yva))
            if va_acc > best_r[0]:
                best_r = (va_acc, (C, g, clf))
        rbf_test = float(best_r[1][2].score(Xte_s, yte))

        def _tune_pqk(fm, grid):
            best = (-1.0, None)
            emb_cache = {}
            for scale, C in grid:
                if scale not in emb_cache:
                    Xtr_q, (Xva_q, Xte_q), _ = _prepare_features(Xtr, [Xva, Xte], 2, "minmax_unit", input_scale=scale)
                    etr, _, _ = compute_pqk_embeddings(Xtr_q, 2, fm, 1, "linear", None, s)
                    eva, _, _ = compute_pqk_embeddings(Xva_q, 2, fm, 1, "linear", None, s)
                    ete, _, _ = compute_pqk_embeddings(Xte_q, 2, fm, 1, "linear", None, s)
                    g = _median_gamma(etr)
                    emb_cache[scale] = (_rbf_kernel(etr, etr, g), _rbf_kernel(eva, etr, g), _rbf_kernel(ete, etr, g))
                Ktr, Kva, Kte = emb_cache[scale]
                clf = SVC(kernel="precomputed", C=C, random_state=s).fit(Ktr, ytr)
                va_acc = float(clf.score(Kva, yva))
                if va_acc > best[0]:
                    best = (va_acc, (scale, C, clf, Kte))
            return float(best[1][2].score(best[1][3], yte)), (round(best[1][0], 3), best[1][1])

        rx_test, rx_cfg = _tune_pqk("angle_rx", rx_grid)
        zz_test, zz_cfg = _tune_pqk("zz", zz_grid)

        rbf_tuned.append(rbf_test)
        pqk_rx_tuned.append(rx_test)
        pqk_zz_tuned.append(zz_test)
        diff_rx.append(rx_test - rbf_test)
        diff_zz.append(zz_test - rbf_test)
        best_picks.append({
            "seed": s, "rbf_cfg": best_r[1][:2], "rbf_test": round(rbf_test, 4),
            "rx_cfg": rx_cfg, "rx_test": round(rx_test, 4), "rx_minus_rbf": round(rx_test - rbf_test, 4),
            "zz_cfg": zz_cfg, "zz_test": round(zz_test, 4), "zz_minus_rbf": round(zz_test - rbf_test, 4),
        })

    tuned_summary = {
        "rbf_svm_12c": stats(rbf_tuned),
        "pqk_angle_rx_2q_1L_12c": stats(pqk_rx_tuned),
        "pqk_zz_2q_1L_12c": stats(pqk_zz_tuned),
        "rx_minus_rbf": stats(diff_rx),
        "zz_minus_rbf": stats(diff_zz),
        "per_seed": best_picks,
    }
    print("Tuned RBF-SVM (12c):", tuned_summary["rbf_svm_12c"])
    print("Tuned PQK angle_rx (2q,1L,12c):", tuned_summary["pqk_angle_rx_2q_1L_12c"], "diff:", tuned_summary["rx_minus_rbf"])
    print("Tuned PQK zz (2q,1L,12c):", tuned_summary["pqk_zz_2q_1L_12c"], "diff:", tuned_summary["zz_minus_rbf"])

    out = {
        "runtime_s": round(time.perf_counter() - t_start, 2),
        "mlp_warnings": len(caught_warnings),
        "angle_ry_shot_check": {
            "observables_measured": shot_res["observables_measured"],
            "source": shot_res["source"],
            "test_accuracy": shot_res["test_metrics"]["accuracy"],
        },
        "old_config_per_seed_check": bm_old,
        "label_shuffle_check": {"pqk": stats(shuf_q), "rbf_svm": stats(shuf_rbf)},
        "like_for_like_pqk_vs_fidelity": like_for_like,
        "reference_rbf_10seeds": stats(rbf_all),
        "ablation_10seeds": ablation_rows,
        "fair_tuned_12c": tuned_summary,
    }
    out_path = Path(r"C:\Users\tridi\.gemini\antigravity\brain\b02ae349-15f6-4f10-b644-a965b6d90f95\scratch\ablation_results.json")
    out_path.write_text(json.dumps(out, indent=2))
    print(f"\nSaved full JSON to {out_path} in {out['runtime_s']}s")


if __name__ == "__main__":
    main()
