"""Phase 3 Microbiology, Genetics, Immunology & Multi-Omics Engines.

Track D.1: AMR Screening & Mutation Active-Site ΔΔG Lab
Track D.2: Sequence Motif & Phylogenetic Tree QUBO (.fasta)
Track C.3: Multi-Omics Biomarker Lab (RNA-seq / Gene Expression .csv/.tsv)
Track D.3: Immunology Epitope Classifier & Peptide Ranker (.fasta/.csv)

Zero external runtime downloads; zero RDKit/Biopython hard dependencies.
"""

from __future__ import annotations

import itertools
import math
import re
import time
from collections import Counter
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from sklearn.decomposition import PCA
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import MinMaxScaler, StandardScaler
from sklearn.svm import SVC

from chem_bio_phase1 import _compute_zz_kernel_matrix, _export_zz_qasm, _metrics_dict
from chem_bio_phase2 import _export_qaoa_qasm, _optimize_qaoa, _score_pose
from ingest.parsers.chem_bio_parser import _KYTE_DOOLITTLE, estimate_smiles_descriptors, parse_chem_bio_bytes, parse_fasta_text

# ---------------------------------------------------------------------------
# Track D.1: AMR Screening & Mutation Active-Site ΔΔG Lab
# ---------------------------------------------------------------------------

AMR_DRUG_LIBRARY: List[Dict[str, Any]] = [
    {"name": "Penicillin_G", "smiles": "CC1(C)SC2C(NC(=O)Cc3ccccc3)C(=O)N2C1C(=O)O", "active": 1, "class": "Beta-Lactam"},
    {"name": "Ampicillin", "smiles": "CC1(C)SC2C(NC(=O)C(N)c3ccccc3)C(=O)N2C1C(=O)O", "active": 1, "class": "Beta-Lactam"},
    {"name": "Cephalexin", "smiles": "CC1=C(C(=O)O)N2C(=O)C(NC(=O)C(N)c3ccccc3)C2SC1", "active": 1, "class": "Cephalosporin"},
    {"name": "Ciprofloxacin", "smiles": "O=C(O)c1cn(C2CC2)c2cc(N3CCNCC3)c(F)cc2c1=O", "active": 1, "class": "Fluoroquinolone"},
    {"name": "Norfloxacin", "smiles": "CCn1cc(C(=O)O)c(=O)c2cc(F)c(N3CCNCC3)cc21", "active": 1, "class": "Fluoroquinolone"},
    {"name": "Sulfamethoxazole", "smiles": "Cc1cc(NS(=O)(=O)c2ccc(N)cc2)no1", "active": 1, "class": "Sulfonamide"},
    {"name": "Trimethoprim", "smiles": "COc1cc(Cc2cnc(N)nc2N)cc(OC)c1OC", "active": 1, "class": "DHFR-Inhibitor"},
    {"name": "Doxycycline_Core", "smiles": "CC1c2cccc(O)c2C(=O)C2=C(O)C3(O)C(=O)C(=C(O)C3C(C)C12)C(N)=O", "active": 1, "class": "Tetracycline"},
    {"name": "Chloramphenicol", "smiles": "O=C(NC(CO)C(O)c1ccc([N+](=O)[O-])cc1)C(Cl)Cl", "active": 1, "class": "Phenicol"},
    {"name": "Metronidazole", "smiles": "Cc1ncc([N+](=O)[O-])n1CCO", "active": 1, "class": "Nitroimidazole"},
    {"name": "Isoniazid", "smiles": "NNC(=O)c1ccncc1", "active": 1, "class": "Antimycobacterial"},
    {"name": "Linezolid_Frag", "smiles": "CC(=O)NCC1CN(c2ccc(N3CCOCC3)c(F)c2)C(=O)O1", "active": 1, "class": "Oxazolidinone"},
    {"name": "Glucose", "smiles": "OCC1OC(O)C(O)C(O)C1O", "active": 0, "class": "Nutrient"},
    {"name": "Glycine", "smiles": "NCC(=O)O", "active": 0, "class": "AminoAcid"},
    {"name": "Alanine", "smiles": "CC(N)C(=O)O", "active": 0, "class": "AminoAcid"},
    {"name": "Urea", "smiles": "NC(N)=O", "active": 0, "class": "Metabolite"},
    {"name": "Lactic_Acid", "smiles": "CC(O)C(=O)O", "active": 0, "class": "Metabolite"},
    {"name": "Ethanol", "smiles": "CCO", "active": 0, "class": "Solvent"},
    {"name": "Glycerol", "smiles": "OCC(O)CO", "active": 0, "class": "Polyol"},
    {"name": "Pyruvate", "smiles": "CC(=O)C(=O)O", "active": 0, "class": "Metabolite"},
    {"name": "Acetate", "smiles": "CC(=O)O", "active": 0, "class": "Metabolite"},
    {"name": "Serine", "smiles": "NC(CO)C(=O)O", "active": 0, "class": "AminoAcid"},
    {"name": "Succinate", "smiles": "O=C(O)CCC(=O)O", "active": 0, "class": "Metabolite"},
    {"name": "Choline", "smiles": "OCCN(C)C", "active": 0, "class": "Fragment"},
]

AMR_MUTATION_PRESETS: Dict[str, Dict[str, Any]] = {
    "beta_lactamase_g238s": {
        "label": "TEM-1 β-Lactamase (WT vs. G238S Resistance Mutant)",
        "wt": [
            {"element": "O", "x": 4.9, "y": 0.4, "z": 0.3, "res": "SER70"},
            {"element": "H", "x": 4.0, "y": 0.3, "z": 0.2, "res": "SER70"},
            {"element": "N", "x": -0.2, "y": 4.9, "z": -0.2, "res": "LYS73"},
            {"element": "H", "x": -0.1, "y": 4.0, "z": -0.1, "res": "LYS73"},
            {"element": "O", "x": -4.8, "y": 0.8, "z": 0.4, "res": "GLU166"},
            {"element": "N", "x": 0.2, "y": -4.8, "z": -0.6, "res": "ASN132"},
            {"element": "C", "x": -2.8, "y": -3.8, "z": 1.6, "res": "GLY238"},
            {"element": "C", "x": 3.0, "y": -3.7, "z": 1.5, "res": "ALA237"},
        ],
        "mut": [
            {"element": "O", "x": 4.9, "y": 0.4, "z": 0.3, "res": "SER70"},
            {"element": "H", "x": 4.0, "y": 0.3, "z": 0.2, "res": "SER70"},
            {"element": "N", "x": -0.2, "y": 4.9, "z": -0.2, "res": "LYS73"},
            {"element": "H", "x": -0.1, "y": 4.0, "z": -0.1, "res": "LYS73"},
            {"element": "O", "x": -4.8, "y": 0.8, "z": 0.4, "res": "GLU166"},
            {"element": "N", "x": 0.2, "y": -4.8, "z": -0.6, "res": "ASN132"},
            # G238S steric/polar intrusion narrows pocket toward beta-lactam carbonyl
            {"element": "O", "x": -1.8, "y": -2.2, "z": 0.7, "res": "SER238*"},
            {"element": "C", "x": 3.0, "y": -3.7, "z": 1.5, "res": "ALA237"},
        ],
    },
    "gyrase_ser83leu": {
        "label": "DNA Gyrase A (WT Ser83 vs. Leu83 Fluoroquinolone Resistance)",
        "wt": [
            {"element": "O", "x": 4.8, "y": 0.2, "z": 0.1, "res": "SER83"},
            {"element": "H", "x": 3.9, "y": 0.1, "z": 0.1, "res": "SER83"},
            {"element": "O", "x": -4.7, "y": 1.2, "z": 0.2, "res": "ASP87"},
            {"element": "N", "x": 0.4, "y": 4.9, "z": -0.3, "res": "ARG121"},
            {"element": "H", "x": 0.3, "y": 4.0, "z": -0.2, "res": "ARG121"},
            {"element": "C", "x": -2.6, "y": -4.1, "z": -0.4, "res": "GLY81"},
            {"element": "C", "x": 3.2, "y": -3.9, "z": 0.5, "res": "ALA84"},
        ],
        "mut": [
            # S83L replaces polar H-bond donor OH with bulky hydrophobic Leu sidechain
            {"element": "C", "x": 3.1, "y": 0.3, "z": 0.1, "res": "LEU83*"},
            {"element": "C", "x": 2.3, "y": 1.0, "z": 0.5, "res": "LEU83*"},
            {"element": "O", "x": -4.7, "y": 1.2, "z": 0.2, "res": "ASP87"},
            {"element": "N", "x": 0.4, "y": 4.9, "z": -0.3, "res": "ARG121"},
            {"element": "H", "x": 0.3, "y": 4.0, "z": -0.2, "res": "ARG121"},
            {"element": "C", "x": -2.6, "y": -4.1, "z": -0.4, "res": "GLY81"},
            {"element": "C", "x": 3.2, "y": -3.9, "z": 0.5, "res": "ALA84"},
        ],
    },
}

_AMR_CORE_3D = [
    {"name": "BetaLactam_Core", "atoms": [{"element": "C", "x": -0.9, "y": 0.0, "z": 0.0}, {"element": "N", "x": 0.4, "y": 0.0, "z": 0.0}, {"element": "C", "x": 0.4, "y": 1.35, "z": 0.0}, {"element": "O", "x": 1.4, "y": 2.0, "z": 0.0}, {"element": "C", "x": -0.9, "y": 1.35, "z": 0.0}]},
    {"name": "Fluoroquinolone_Core", "atoms": [{"element": "C", "x": -1.1, "y": -0.2, "z": 0.0}, {"element": "N", "x": 0.2, "y": -0.2, "z": 0.0}, {"element": "C", "x": 0.9, "y": 1.0, "z": 0.0}, {"element": "F", "x": 2.2, "y": 1.1, "z": 0.0}, {"element": "O", "x": -1.8, "y": 0.8, "z": 0.0}]},
    {"name": "Sulfonamide_Core", "atoms": [{"element": "N", "x": -1.1, "y": 0.0, "z": 0.0}, {"element": "S", "x": 0.4, "y": 0.0, "z": 0.0}, {"element": "O", "x": 0.9, "y": 1.2, "z": 0.4}, {"element": "O", "x": 0.9, "y": -1.2, "z": -0.4}, {"element": "C", "x": 1.8, "y": 0.0, "z": 0.0}]},
    {"name": "Oxazolidinone_Core", "atoms": [{"element": "O", "x": -0.8, "y": -0.5, "z": 0.0}, {"element": "C", "x": 0.4, "y": -0.5, "z": 0.0}, {"element": "O", "x": 1.1, "y": -1.5, "z": 0.0}, {"element": "N", "x": 0.7, "y": 0.8, "z": 0.0}, {"element": "C", "x": -0.7, "y": 0.8, "z": 0.0}]},
]


def run_amr_mutation_lab(
    preset: str = "beta_lactamase_g238s",
    custom_wt_pdb: Optional[str] = None,
    custom_mut_pdb: Optional[str] = None,
    seed: int = 42,
    dielectric: float = 4.0,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    key = preset if preset in AMR_MUTATION_PRESETS else "beta_lactamase_g238s"
    wt_atoms = AMR_MUTATION_PRESETS[key]["wt"]
    mut_atoms = AMR_MUTATION_PRESETS[key]["mut"]
    label = AMR_MUTATION_PRESETS[key]["label"]

    if custom_wt_pdb and custom_wt_pdb.strip():
        try:
            p = parse_chem_bio_bytes("wt.pdb", custom_wt_pdb.encode("utf-8"))
            if p.get("atoms"):
                wt_atoms = p["atoms"][:30]
                label = "Custom WT vs. Mutant PDB"
        except Exception:
            pass
    if custom_mut_pdb and custom_mut_pdb.strip():
        try:
            p = parse_chem_bio_bytes("mut.pdb", custom_mut_pdb.encode("utf-8"))
            if p.get("atoms"):
                mut_atoms = p["atoms"][:30]
        except Exception:
            pass

    def center(atoms):
        c = np.mean([[a["x"], a["y"], a["z"]] for a in atoms], axis=0)
        return [{**a, "x": a["x"] - float(c[0]), "y": a["y"] - float(c[1]), "z": a["z"] - float(c[2])} for a in atoms]

    wt_c, mut_c = center(wt_atoms), center(mut_atoms)
    offsets = [(dx, dy, 0.0) for dx in (-0.8, 0.0, 0.8) for dy in (-0.8, 0.0, 0.8)]

    ddg_table = []
    for lig in _AMR_CORE_3D:
        la = center(lig["atoms"])
        wt_best = min(_score_pose(wt_c, la, off, dielectric=dielectric)["e_mm"] for off in offsets)
        mut_best = min(_score_pose(mut_c, la, off, dielectric=dielectric)["e_mm"] for off in offsets)
        ddg = mut_best - wt_best
        ddg_table.append({
            "scaffold": lig["name"],
            "dg_wt_kcal": round(float(wt_best), 3),
            "dg_mut_kcal": round(float(mut_best), 3),
            "ddg_kcal": round(float(ddg), 3),
            "resistance_flag": bool(ddg > 0.35),
        })
    ddg_table.sort(key=lambda r: -r["ddg_kcal"])

    # QSVM antimicrobial screening vs classical RBF-SVM
    rows = []
    for item in AMR_DRUG_LIBRARY:
        d = estimate_smiles_descriptors(item["smiles"])
        rows.append({**d, "name": item["name"], "class": item["class"], "active": int(item["active"])})
    cols = ["mw", "clogp", "tpsa", "heteroatom_ratio"]
    X = np.array([[float(r[k]) for k in cols] for r in rows])
    y = np.array([int(r["active"]) for r in rows])
    idx = np.arange(len(rows))
    tr_i, te_i = train_test_split(idx, test_size=0.3, random_state=seed, stratify=y)
    mm = MinMaxScaler(feature_range=(0.0, math.pi)).fit(X[tr_i])
    st = StandardScaler().fit(X[tr_i])
    Ktr = _compute_zz_kernel_matrix(mm.transform(X[tr_i]), mm.transform(X[tr_i]), reps=2)
    Kte = _compute_zz_kernel_matrix(mm.transform(X[te_i]), mm.transform(X[tr_i]), reps=2)
    qsvc = SVC(kernel="precomputed", C=1.5).fit(Ktr, y[tr_i])
    q_metrics = _metrics_dict(y[te_i], qsvc.predict(Kte), qsvc.decision_function(Kte))
    rbf = SVC(kernel="rbf", C=1.5, random_state=seed).fit(st.transform(X[tr_i]), y[tr_i])
    r_metrics = _metrics_dict(y[te_i], rbf.predict(st.transform(X[te_i])), rbf.decision_function(st.transform(X[te_i])))

    Kfull = _compute_zz_kernel_matrix(mm.transform(X), mm.transform(X[tr_i]), reps=2)
    scores = qsvc.decision_function(Kfull)
    screening = [
        {"name": rows[i]["name"], "class": rows[i]["class"], "true_active": int(y[i]), "qsvm_score": round(float(scores[i]), 3), "mw": rows[i]["mw"], "clogp": rows[i]["clogp"]}
        for i in range(len(rows))
    ]
    screening.sort(key=lambda x: -x["qsvm_score"])

    return {
        "lab_id": "chembio.track_d.amr_mutation",
        "execution_mode": "FASTAPI_QSVM_DDG",
        "browser_fallback": False,
        "preset": key,
        "preset_label": label,
        "seed": seed,
        "ddg_table": ddg_table,
        "models": {"qsvm_zz_4q": q_metrics, "classical_rbf_svm": r_metrics},
        "screening": screening,
        "qasm_export": _export_zz_qasm(4, reps=2),
        "formulas": [
            "ΔΔG = ΔG_bind(Mutant) − ΔG_bind(Wild-Type)   (> 0 implies resistance)",
            "QSVM Kernel: K_Q(x, x') = |⟨0|U_ZZ†(x')U_ZZ(x)|0⟩|²  on 4 AMR descriptors",
        ],
        "attribution": "AMR mutation pocket ΔΔG + 4Q QSVM vs RBF-SVM (Alpha Paradox Track D.1).",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# Track D.2: Sequence Motif & Phylogenetic Tree QUBO (.fasta)
# ---------------------------------------------------------------------------

DEFAULT_PHYLO_FASTA = """>E_coli
ATGGCATGCGTTAGCTAGCGATCGTTAC
>S_enterica
ATGGCATGCGTTAGCCAGCGATCGTTAC
>K_pneumoniae
ATGGCTTGCGTTAGCCAGCGATCCTTAC
>P_aeruginosa
ATCGGATCCGCTAGCCAGGGTTCCTTGG
>B_subtilis
TTAGCATCCGAAAGCCATCGTTCCAAAG
>S_aureus
TTAGCATCCGAAAGCTATCGTTCCAAAT
"""


def _upgma_newick(names: List[str], dist: np.ndarray) -> str:
    clusters = {i: (names[i], 1) for i in range(len(names))}
    d_map = {(i, j): float(dist[i, j]) for i in range(len(names)) for j in range(i + 1, len(names))}
    next_id = len(names)
    while len(clusters) > 1:
        ids = sorted(clusters.keys())
        best_pair = min(
            ((i, j) for i in ids for j in ids if i < j),
            key=lambda p: d_map[(p[0], p[1])],
        )
        i, j = best_pair
        dij = d_map[(i, j)]
        ni, si = clusters.pop(i)
        nj, sj = clusters.pop(j)
        merged_name = f"({ni}:{dij/2:.3f},{nj}:{dij/2:.3f})"
        merged_size = si + sj
        for k in list(clusters.keys()):
            di = d_map.pop((min(i, k), max(i, k)))
            dj = d_map.pop((min(j, k), max(j, k)))
            d_map[(min(k, next_id), max(k, next_id))] = (di * si + dj * sj) / merged_size
        d_map.pop((i, j), None)
        clusters[next_id] = (merged_name, merged_size)
        next_id += 1
    return next(iter(clusters.values()))[0] + ";"


def run_phylo_motif_lab(
    fasta_text: Optional[str] = None,
    motif_k: int = 4,
    p_layers: int = 2,
    seed: int = 42,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    raw = fasta_text.strip() if fasta_text and fasta_text.strip() else DEFAULT_PHYLO_FASTA
    parsed = parse_fasta_text("taxa.fasta", raw)
    recs = parsed["records"][:6]
    if len(recs) < 4:
        parsed = parse_fasta_text("taxa.fasta", DEFAULT_PHYLO_FASTA)
        recs = parsed["records"][:6]
    names = [r["id"][:14] for r in recs]
    seqs = [r["sequence"] for r in recs]
    n = len(seqs)
    min_len = min(len(s) for s in seqs)

    # Pairwise p-distance matrix (fraction of differing positions)
    dist = np.zeros((n, n), dtype=np.float64)
    for i in range(n):
        for j in range(i + 1, n):
            mism = sum(1 for a, b in zip(seqs[i][:min_len], seqs[j][:min_len]) if a != b)
            d = mism / max(1, min_len)
            dist[i, j] = dist[j, i] = d

    # Conserved motif scan (sliding window consensus score)
    k = max(3, min(6, int(motif_k), min_len))
    best_motifs = []
    for pos in range(max(1, min_len - k + 1)):
        kmers = [s[pos : pos + k] for s in seqs]
        # Per-column conservation
        col_scores = []
        cons = []
        for c in range(k):
            cnt = Counter(km[c] for km in kmers)
            ch, freq = cnt.most_common(1)[0]
            cons.append(ch)
            col_scores.append(freq / n)
        best_motifs.append({"pos": pos, "consensus": "".join(cons), "conservation": round(float(sum(col_scores) / k), 3)})
    best_motifs.sort(key=lambda m: (-m["conservation"], m["pos"]))

    # Fix taxon 0 = bit 0 -> n-1 qubits Max-Cut phylogenetic split QUBO
    nq = n - 1
    dim = 1 << nq
    energies = np.zeros(dim, dtype=np.float64)
    for s in range(dim):
        bits = [0] + [(s >> (nq - 1 - q)) & 1 for q in range(nq)]
        cut = 0.0
        for i in range(n):
            for j in range(i + 1, n):
                if bits[i] != bits[j]:
                    cut += dist[i, j]
        energies[s] = -cut  # Minimize negative cut

    qaoa = _optimize_qaoa(energies, n_qubits=nq, p_layers=p_layers, max_iter=55, seed=seed)
    probs = qaoa["probs"]
    opt_idx = int(np.argmin(energies))
    top_idx = np.argsort(-probs)[:6]

    def split_groups(s_idx: int) -> Tuple[List[str], List[str]]:
        bits = [0] + [(s_idx >> (nq - 1 - q)) & 1 for q in range(nq)]
        g0 = [names[i] for i in range(n) if bits[i] == 0]
        g1 = [names[i] for i in range(n) if bits[i] == 1]
        return g0, g1

    # Greedy Max-Cut classical baseline
    g_bits = [0] * n
    for i in range(1, n):
        d0 = sum(dist[i, j] for j in range(i) if g_bits[j] == 0)
        d1 = sum(dist[i, j] for j in range(i) if g_bits[j] == 1)
        g_bits[i] = 1 if d0 >= d1 else 0
    greedy_cut = sum(dist[i, j] for i in range(n) for j in range(i + 1, n) if g_bits[i] != g_bits[j])

    opt_g0, opt_g1 = split_groups(opt_idx)
    q_g0, q_g1 = split_groups(int(top_idx[0]))

    return {
        "lab_id": "chembio.track_d.phylo_motif",
        "execution_mode": "FASTAPI_QAOA_PHYLO",
        "browser_fallback": False,
        "n_taxa": n,
        "n_qubits": nq,
        "seq_length_aligned": min_len,
        "names": names,
        "distance_matrix": [[round(float(v), 3) for v in row] for row in dist],
        "newick_upgma": _upgma_newick(names, dist),
        "top_motifs": best_motifs[:6],
        "exact_max_cut": round(float(-energies[opt_idx]), 4),
        "exact_split": {"clade_a": opt_g0, "clade_b": opt_g1},
        "qaoa_cut_best": round(float(-energies[int(top_idx[0])]), 4),
        "qaoa_expected_cut": round(float(-qaoa["expected_energy"]), 4),
        "qaoa_opt_prob": round(float(probs[opt_idx]), 4),
        "qaoa_split": {"clade_a": q_g0, "clade_b": q_g1},
        "greedy_cut": round(float(greedy_cut), 4),
        "qaoa_trace": [{"step": p["step"], "cut": round(-p["energy"], 4)} for p in qaoa["trace"]],
        "histogram": [
            {"bitstring": "0" + format(int(i), f"0{nq}b"), "prob": round(float(probs[i]), 4), "cut": round(float(-energies[i]), 3)}
            for i in top_idx
        ],
        "qasm_export": _export_qaoa_qasm(nq, qaoa["gammas"], qaoa["betas"], f"Phylogenetic Max-Cut QAOA ({n} taxa, {nq}Q)"),
        "formulas": [
            "max_x  Σ_{i<j} d_{ij} (x_i ⊕ x_j)   with x_0 = 0 (symmetry-reduced n−1 qubits)",
            "UPGMA Baseline: agglomerative average-linkage Newick tree",
        ],
        "attribution": "FASTA pairwise p-distance, conserved motif scan & Max-Cut QAOA (Alpha Paradox Track D.2).",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# Track C.3: Multi-Omics Biomarker Lab (RNA-seq / Gene Expression)
# ---------------------------------------------------------------------------

_OMICS_GENES = [
    "TP53", "BRCA1", "EGFR", "MYC", "IFNG", "IL6", "STAT3", "TNF",
    "KRAS", "CD8A", "PDCD1", "GAPDH", "ACTB", "B2M", "HPRT1", "RPL13A",
]


def _default_omics_data(seed: int = 42) -> Tuple[List[str], np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)
    n_samples = 48
    n_genes = len(_OMICS_GENES)
    y = np.array([0] * 24 + [1] * 24, dtype=np.int64)
    rng.shuffle(y)
    X = rng.normal(0.0, 1.0, size=(n_samples, n_genes))
    # Inject realistic biological signal into first 6 pathway genes; rest are noisy/housekeeping
    signal = np.array([1.4, -1.2, 1.15, 1.05, -0.95, 0.90])
    for j, w in enumerate(signal):
        X[:, j] += w * (2.0 * y - 1.0) * 0.65
    # Add collinearity between EGFR/KRAS & housekeeping drift
    X[:, 8] = 0.6 * X[:, 2] + 0.4 * rng.normal(0.0, 1.0, size=n_samples)
    return list(_OMICS_GENES), X, y


def _parse_omics_csv(text: str) -> Optional[Tuple[List[str], np.ndarray, np.ndarray]]:
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if len(lines) < 10:
        return None
    delim = "\t" if "\t" in lines[0] and "," not in lines[0] else ","
    headers = [h.strip() for h in lines[0].split(delim)]
    if len(headers) < 5:
        return None
    gene_names = headers[:-1][:16]
    rows_x, rows_y = [], []
    for ln in lines[1:]:
        parts = [p.strip() for p in ln.split(delim)]
        if len(parts) < len(gene_names) + 1:
            continue
        try:
            vals = [float(v) for v in parts[: len(gene_names)]]
            lbl_raw = parts[-1]
            lbl = 1 if lbl_raw.lower() in ("1", "case", "tumor", "disease", "true", "pos", "positive") else 0
            rows_x.append(vals)
            rows_y.append(lbl)
        except ValueError:
            continue
    if len(rows_x) < 10 or len(set(rows_y)) != 2:
        return None
    return gene_names, np.array(rows_x, dtype=np.float64), np.array(rows_y, dtype=np.int64)


def run_multi_omics_lab(
    custom_csv_text: Optional[str] = None,
    seed: int = 42,
    k_genes: int = 4,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    used_custom = False
    parsed = _parse_omics_csv(custom_csv_text) if custom_csv_text and custom_csv_text.strip() else None
    if parsed is not None:
        genes, X_all, y_all = parsed
        used_custom = True
    else:
        genes, X_all, y_all = _default_omics_data(seed=seed)

    tr_i, te_i = train_test_split(np.arange(len(y_all)), test_size=0.3, random_state=seed, stratify=y_all)
    # Strict leakage-free StandardScaler on train only
    st = StandardScaler().fit(X_all[tr_i])
    X_tr = st.transform(X_all[tr_i])
    X_te = st.transform(X_all[te_i])
    y_tr, y_te = y_all[tr_i], y_all[te_i]

    d = X_tr.shape[1]
    k = max(2, min(4, int(k_genes), d))
    rel = np.array([abs(float(np.corrcoef(X_tr[:, i], y_tr)[0, 1])) if np.std(X_tr[:, i]) > 1e-9 else 0.0 for i in range(d)])
    rel = np.nan_to_num(rel, nan=0.0)
    # QUBO biomarker selection among top-10 candidate genes by univariate relevance (keeps C(10,4)=210 instant)
    cand_idx = list(np.argsort(-rel)[: min(10, d)])
    best_comb = cand_idx[:k]
    best_e = float("inf")
    corr = np.abs(np.nan_to_num(np.corrcoef(X_tr[:, cand_idx].T), nan=0.0))
    for comb in itertools.combinations(range(len(cand_idx)), k):
        en = -sum(rel[cand_idx[i]] for i in comb)
        for u in range(k):
            for v in range(u + 1, k):
                en += 0.35 * corr[comb[u], comb[v]]
        if en < best_e:
            best_e = en
            best_comb = [cand_idx[i] for i in comb]

    # Quantum Kernel SVM (4Q ZZ) on QUBO-selected biomarkers
    mm = MinMaxScaler(feature_range=(0.0, math.pi)).fit(X_tr[:, best_comb])
    Ktr = _compute_zz_kernel_matrix(mm.transform(X_tr[:, best_comb]), mm.transform(X_tr[:, best_comb]), reps=2)
    Kte = _compute_zz_kernel_matrix(mm.transform(X_te[:, best_comb]), mm.transform(X_tr[:, best_comb]), reps=2)
    qsvc = SVC(kernel="precomputed", C=1.5).fit(Ktr, y_tr)
    q_metrics = _metrics_dict(y_te, qsvc.predict(Kte), qsvc.decision_function(Kte))

    # Classical Baseline 1: L1 Logistic Regression (all genes)
    try:
        l1 = LogisticRegression(l1_ratio=1.0, solver="liblinear", alpha=1.25, random_state=seed).fit(X_tr, y_tr)
    except TypeError:
        l1 = LogisticRegression(penalty="l1", solver="liblinear", C=0.8, random_state=seed).fit(X_tr, y_tr)
    l1_metrics = _metrics_dict(y_te, l1.predict(X_te), l1.predict_proba(X_te)[:, 1])

    # Classical Baseline 2: PCA(k) + RBF-SVM
    pca = PCA(n_components=k, random_state=seed).fit(X_tr)
    pca_svm = SVC(kernel="rbf", C=1.5, random_state=seed).fit(pca.transform(X_tr), y_tr)
    pca_metrics = _metrics_dict(y_te, pca_svm.predict(pca.transform(X_te)), pca_svm.decision_function(pca.transform(X_te)))

    # 2D QPCA-style quantum-selected embedding (via PCA on train-scaled selected genes)
    pca2 = PCA(n_components=2, random_state=seed).fit(X_tr[:, best_comb])
    emb = pca2.transform(st.transform(X_all)[:, best_comb])
    scatter = [{"x": round(float(emb[i, 0]), 3), "y": round(float(emb[i, 1]), 3), "label": int(y_all[i]), "split": "test" if i in set(te_i.tolist()) else "train"} for i in range(len(y_all))]

    ranking = sorted(
        [{"gene": genes[i], "relevance": round(float(rel[i]), 4), "selected": i in best_comb} for i in range(d)],
        key=lambda g: -g["relevance"],
    )

    return {
        "lab_id": "chembio.track_c.multi_omics",
        "execution_mode": "FASTAPI_QUBO_QSVM_OMICS",
        "browser_fallback": False,
        "used_custom_csv": used_custom,
        "n_samples": int(len(y_all)),
        "n_genes": d,
        "selected_genes": [genes[i] for i in best_comb],
        "qubo_energy": round(float(best_e), 4),
        "models": {
            "qsvm_qubo_4q": q_metrics,
            "classical_l1_logreg": l1_metrics,
            "classical_pca_rbf": pca_metrics,
        },
        "gene_ranking": ranking,
        "embedding_2d": scatter,
        "pca_var_explained": [round(float(v), 3) for v in pca.explained_variance_ratio_[:4]],
        "qasm_export": _export_zz_qasm(k, reps=2),
        "formulas": [
            "Leakage-free: Split → StandardScaler(train) → QUBO(top-k) → 4Q ZZ Kernel SVM",
            "Baselines: L1-Logistic (all genes) & PCA(k) + RBF-SVM (identical split/seed)",
        ],
        "attribution": "Multi-omics biomarker QUBO + QSVM vs L1-LogReg & PCA-RBF (Alpha Paradox Track C.3).",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# Track D.3: Immunology Epitope Classifier & Peptide Ranker
# ---------------------------------------------------------------------------

DEFAULT_EPITOPES = [
    ("GILGFVFTL", 1), ("NLVPMVATV", 1), ("SIINFEKL", 1), ("FLPSDFFPSV", 1), ("LLWNGPMAV", 1),
    ("YVLDHLIVV", 1), ("GLCTLVAML", 1), ("KLTPLCVTL", 1), ("FMYSDFHFI", 1), ("ILKEPVHGV", 1),
    ("SLYNTVATL", 1), ("VLFGLGFAI", 1),
    ("GGGGGGGGG", 0), ("DDDDDDDDD", 0), ("EEEEKEEEE", 0), ("PPPPPPPPP", 0), ("KKKKKKKKK", 0),
    ("SSSSSSSSS", 0), ("NNNNQNNNN", 0), ("RRRRDRRRR", 0), ("TQTQTQTQT", 0), ("EDEKRDDKE", 0),
    ("GPGSGPGSG", 0), ("QNSQNSQNS", 0),
]

_BULKY = set("FWYILV")


def _encode_peptide(seq: str) -> List[float]:
    s = re.sub(r"[^A-Z]", "", seq.upper()) or "A"
    n = len(s)
    kd = sum(_KYTE_DOOLITTLE.get(aa, 0.0) for aa in s) / n
    net_q = (s.count("K") + s.count("R") - s.count("D") - s.count("E")) / n
    bulky = sum(1 for aa in s if aa in _BULKY) / n
    # Simple hydrophobic moment proxy (alternating odd/even Kd difference)
    odd = sum(_KYTE_DOOLITTLE.get(s[i], 0.0) for i in range(0, n, 2)) / max(1, math.ceil(n / 2))
    even = sum(_KYTE_DOOLITTLE.get(s[i], 0.0) for i in range(1, n, 2)) / max(1, n // 2)
    moment = abs(odd - even)
    return [round(kd, 4), round(net_q, 4), round(bulky, 4), round(moment, 4)]


def run_epitope_rank_lab(
    custom_input_text: Optional[str] = None,
    seed: int = 42,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    peptides = list(DEFAULT_EPITOPES)
    used_custom = False
    if custom_input_text and custom_input_text.strip():
        txt = custom_input_text.strip()
        cand = []
        if txt.startswith(">"):
            parsed = parse_fasta_text("epitopes.fasta", txt)
            for r in parsed["records"]:
                m = re.search(r"\|([01])$", r["id"])
                lbl = int(m.group(1)) if m else (1 if _encode_peptide(r["sequence"])[0] > 0.4 else 0)
                cand.append((r["sequence"][:20], lbl))
        else:
            for ln in txt.splitlines():
                parts = re.split(r"[,;\t ]+", ln.strip())
                if len(parts) >= 2 and parts[0].isalpha():
                    try:
                        cand.append((parts[0].upper()[:20], 1 if float(parts[1]) >= 0.5 else 0))
                    except ValueError:
                        continue
        if len(cand) >= 8 and len({c[1] for c in cand}) == 2:
            peptides = cand
            used_custom = True

    seqs = [p[0] for p in peptides]
    y = np.array([int(p[1]) for p in peptides], dtype=np.int64)
    X = np.array([_encode_peptide(s) for s in seqs], dtype=np.float64)

    tr_i, te_i = train_test_split(np.arange(len(y)), test_size=0.3, random_state=seed, stratify=y)
    mm = MinMaxScaler(feature_range=(0.0, math.pi)).fit(X[tr_i])
    st = StandardScaler().fit(X[tr_i])

    Ktr = _compute_zz_kernel_matrix(mm.transform(X[tr_i]), mm.transform(X[tr_i]), reps=2)
    Kte = _compute_zz_kernel_matrix(mm.transform(X[te_i]), mm.transform(X[tr_i]), reps=2)
    qsvc = SVC(kernel="precomputed", C=1.5).fit(Ktr, y[tr_i])
    q_metrics = _metrics_dict(y[te_i], qsvc.predict(Kte), qsvc.decision_function(Kte))

    lin = SVC(kernel="linear", C=1.5, random_state=seed).fit(st.transform(X[tr_i]), y[tr_i])
    l_metrics = _metrics_dict(y[te_i], lin.predict(st.transform(X[te_i])), lin.decision_function(st.transform(X[te_i])))

    rbf = SVC(kernel="rbf", C=1.5, random_state=seed).fit(st.transform(X[tr_i]), y[tr_i])
    r_metrics = _metrics_dict(y[te_i], rbf.predict(st.transform(X[te_i])), rbf.decision_function(st.transform(X[te_i])))

    Kfull = _compute_zz_kernel_matrix(mm.transform(X), mm.transform(X[tr_i]), reps=2)
    scores = qsvc.decision_function(Kfull)
    tr_set = set(tr_i.tolist())
    ranked = [
        {
            "peptide": seqs[i],
            "split": "train" if i in tr_set else "test",
            "true_binder": int(y[i]),
            "qsvm_score": round(float(scores[i]), 3),
            "hydrophobicity_kd": X[i, 0],
            "net_charge": X[i, 1],
            "bulky_frac": X[i, 2],
            "moment": X[i, 3],
        }
        for i in range(len(seqs))
    ]
    ranked.sort(key=lambda x: -x["qsvm_score"])

    return {
        "lab_id": "chembio.track_d.epitope_rank",
        "execution_mode": "FASTAPI_QSVM_EPITOPE",
        "browser_fallback": False,
        "used_custom_input": used_custom,
        "n_peptides": len(seqs),
        "seed": seed,
        "models": {
            "qsvm_zz_4q": q_metrics,
            "classical_linear_svm": l_metrics,
            "classical_rbf_svm": r_metrics,
        },
        "ranking": ranked,
        "qasm_export": _export_zz_qasm(4, reps=2),
        "formulas": [
            "Features: [mean(KD), (K+R−D−E)/L, bulky_frac(FWYILV), |KD_even−KD_odd|]",
            "QSVM Kernel: 4-qubit ZZ feature map vs Linear & RBF-SVM baselines",
        ],
        "attribution": "Physicochemical peptide k-mer QSVM epitope ranker (Alpha Paradox Track D.3).",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
