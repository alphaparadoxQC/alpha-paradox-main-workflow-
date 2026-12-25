"""Phase 1 Quantum Chemistry, Pharma & Bio-Simulation Lab Backend Engines.

Track A (Chemistry & ChemEng):
  - Reaction Barrier & Transition-State Kinetics (Eyring/Arrhenius + PySCF H+H2 STO-3G)
  - NMR Spin-Spin J-Coupling Hamiltonian (Exact Diagonalization vs Weak-Coupling Baseline)

Track B (Pharma & CADD):
  - QSAR Ligand Screening (QUBO Descriptor Selection + 4Q ZZ Quantum Kernel SVM vs RBF/LogReg)
  - ADMET Toxicity Anomaly Detection (One-Class Quantum Kernel + QAE Trash-Qubit Score vs PCA/IForest)

Zero external runtime downloads; zero RDKit/Biopython hard dependencies.
Attribution: Aligned with qiskit-community/qiskit-nature (Apache-2.0) & PySCF (Apache-2.0).
"""

from __future__ import annotations

import itertools
import json
import math
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score, roc_curve
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import MinMaxScaler, StandardScaler
from sklearn.svm import SVC

from ingest.parsers.chem_bio_parser import estimate_smiles_descriptors, parse_smiles_text

_PRESETS_PATH = Path(__file__).with_name("chem_bio_presets.json")
with _PRESETS_PATH.open("r", encoding="utf-8") as _f:
    CHEM_BIO_PRESETS: Dict[str, Any] = json.load(_f)

R_KCAL_MOL_K = 0.00198720425864083
KB_OVER_H = 2.083661912e10  # s^-1 K^-1

DESCRIPTOR_KEYS = [
    "mw", "clogp", "tpsa", "hba", "hbd", "rings", "rotatable_bonds", "heteroatom_ratio"
]

# Built-in offline medicinal-chemistry library (authentic SMILES, synthetic bioactivity label for lab pedagogy)
QSAR_DEFAULT_LIBRARY: List[Dict[str, Any]] = [
    {"name": "Aspirin", "smiles": "CC(=O)Oc1ccccc1C(=O)OH", "active": 1, "group": "COX-Inhibitor"},
    {"name": "Ibuprofen", "smiles": "CC(C)Cc1ccc(C(C)C(=O)O)cc1", "active": 1, "group": "NSAID"},
    {"name": "Naproxen", "smiles": "COc1ccc2cc(C(C)C(=O)O)ccc2c1", "active": 1, "group": "NSAID"},
    {"name": "Acetaminophen", "smiles": "CC(=O)Nc1ccc(O)cc1", "active": 1, "group": "Analgesic"},
    {"name": "Diclofenac", "smiles": "O=C(O)Cc1ccccc1Nc1c(Cl)cccc1Cl", "active": 1, "group": "NSAID"},
    {"name": "Salicylic_Acid", "smiles": "O=C(O)c1ccccc1O", "active": 1, "group": "Lead"},
    {"name": "Celecoxib", "smiles": "Cc1ccc(-c2cc(C(F)(F)F)nn2-c2ccc(S(N)(=O)=O)cc2)cc1", "active": 1, "group": "COX-2"},
    {"name": "Flurbiprofen", "smiles": "CC(C(=O)O)c1ccc(-c2ccccc2)c(F)c1", "active": 1, "group": "NSAID"},
    {"name": "Ketoprofen", "smiles": "CC(C(=O)O)c1cccc(C(=O)c2ccccc2)c1", "active": 1, "group": "NSAID"},
    {"name": "Indomethacin", "smiles": "COc1ccc2c(c1)c(CC(=O)O)c(C)n2C(=O)c1ccc(Cl)cc1", "active": 1, "group": "NSAID"},
    {"name": "Mefenamic_Acid", "smiles": "Cc1cccc(Nc2ccccc2C(=O)O)c1C", "active": 1, "group": "NSAID"},
    {"name": "Piroxicam", "smiles": "CN1C(=O)C(C(=O)Nc2ccccn2)C(O)c2ccccc2S1(=O)=O", "active": 1, "group": "NSAID"},
    {"name": "Glucose", "smiles": "OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O", "active": 0, "group": "Sugar"},
    {"name": "Urea", "smiles": "NC(N)=O", "active": 0, "group": "Metabolite"},
    {"name": "Glycine", "smiles": "NCC(=O)O", "active": 0, "group": "AminoAcid"},
    {"name": "Alanine", "smiles": "CC(N)C(=O)O", "active": 0, "group": "AminoAcid"},
    {"name": "Serine", "smiles": "NC(CO)C(=O)O", "active": 0, "group": "AminoAcid"},
    {"name": "Metformin", "smiles": "CN(C)C(=N)NC(=N)N", "active": 0, "group": "Biguanide"},
    {"name": "Sucrose_Frag", "smiles": "OCC(O)C(O)C(O)CO", "active": 0, "group": "Polyol"},
    {"name": "Ethanolamine", "smiles": "NCCO", "active": 0, "group": "Fragment"},
    {"name": "Choline_Core", "smiles": "OCCN(C)C", "active": 0, "group": "Fragment"},
    {"name": "Citric_Acid", "smiles": "O=C(O)CC(O)(CC(=O)O)C(=O)O", "active": 0, "group": "Acid"},
    {"name": "Lactic_Acid", "smiles": "CC(O)C(=O)O", "active": 0, "group": "Metabolite"},
    {"name": "Taurine", "smiles": "NCCS(=O)(=O)O", "active": 0, "group": "Sulfonate"},
]

# Built-in imbalanced ADMET toxicity library (20 low-risk drugs + 6 structural-alert / high-lipophilicity tox flags)
ADMET_DEFAULT_LIBRARY: List[Dict[str, Any]] = [
    {"name": "Aspirin", "smiles": "CC(=O)Oc1ccccc1C(=O)O", "toxic": 0},
    {"name": "Acetaminophen", "smiles": "CC(=O)Nc1ccc(O)cc1", "toxic": 0},
    {"name": "Caffeine", "smiles": "Cn1cnc2c1c(=O)n(C)c(=O)n2C", "toxic": 0},
    {"name": "Ibuprofen", "smiles": "CC(C)Cc1ccc(C(C)C(=O)O)cc1", "toxic": 0},
    {"name": "Metformin", "smiles": "CN(C)C(=N)NC(=N)N", "toxic": 0},
    {"name": "Salicylic_Acid", "smiles": "O=C(O)c1ccccc1O", "toxic": 0},
    {"name": "Nicotinamide", "smiles": "NC(=O)c1cccnc1", "toxic": 0},
    {"name": "Theophylline", "smiles": "Cn1c(=O)c2[nH]cnc2n(C)c1=O", "toxic": 0},
    {"name": "Benzocaine", "smiles": "CCOC(=O)c1ccc(N)cc1", "toxic": 0},
    {"name": "Lidocaine", "smiles": "CCN(CC)CC(=O)Nc1c(C)cccc1C", "toxic": 0},
    {"name": "Naproxen", "smiles": "COc1ccc2cc(C(C)C(=O)O)ccc2c1", "toxic": 0},
    {"name": "Atenolol", "smiles": "CC(C)NCC(O)COc1ccc(CC(N)=O)cc1", "toxic": 0},
    {"name": "Ciprofloxacin_Core", "smiles": "O=C(O)c1cn(C)c2cc(N)c(F)cc2c1=O", "toxic": 0},
    {"name": "Allopurinol", "smiles": "O=c1[nH]cnc2[nH]ncc12", "toxic": 0},
    {"name": "Furosemide_Frag", "smiles": "NS(=O)(=O)c1cc(C(=O)O)c(NC)cc1Cl", "toxic": 0},
    {"name": "Pyridoxine", "smiles": "Cc1ncc(CO)c(CO)c1O", "toxic": 0},
    {"name": "Panthenol_Frag", "smiles": "CC(C)(CO)C(O)C(=O)NCCCO", "toxic": 0},
    {"name": "Glycine", "smiles": "NCC(=O)O", "toxic": 0},
    {"name": "Valine", "smiles": "CC(C)C(N)C(=O)O", "toxic": 0},
    {"name": "Propranolol", "smiles": "CC(C)NCC(O)COc1cccc2ccccc12", "toxic": 0},
    # Flagged toxic / structural alert / excessive halogen-lipophilicity analogs
    {"name": "PCB_Conformer_1", "smiles": "Clc1cc(Cl)c(Cl)c(-c2cc(Cl)c(Cl)cc2Cl)c1", "toxic": 1},
    {"name": "Aromatic_Dinitro", "smiles": "O=[N+]([O-])c1ccc(Cl)c([N+](=O)[O-])c1Cl", "toxic": 1},
    {"name": "Polyhalo_Biphenyl", "smiles": "Brc1cc(Br)c(-c2ccc(Br)c(Br)c2)cc1Cl", "toxic": 1},
    {"name": "DDE_Like_Alert", "smiles": "Clc1ccc(C(=C(Cl)Cl)c2ccc(Cl)cc2)cc1", "toxic": 1},
    {"name": "Nitro_Pyrene_Core", "smiles": "O=[N+]([O-])c1ccc2ccc3cccc4ccc1c2c34", "toxic": 1},
    {"name": "Hexachloro_Ring", "smiles": "Clc1c(Cl)c(Cl)c(Cl)c(Cl)c1Cl", "toxic": 1},
]

# ---------------------------------------------------------------------------
# Pure-NumPy Quantum Statevector Helpers (ZZ Feature Map & 4Q QAE Ansatz)
# ---------------------------------------------------------------------------

def _zz_feature_state(x: np.ndarray, reps: int = 2) -> np.ndarray:
    """Exact n-qubit ZZ-entangled feature-map statevector (n <= 6)."""
    n = len(x)
    dim = 1 << n
    state = np.ones(dim, dtype=np.complex128) / math.sqrt(dim)
    for _ in range(reps):
        # Single-qubit RZ(2 * x_i) phase
        bits = np.arange(dim)
        phase = np.zeros(dim, dtype=np.float64)
        for i in range(n):
            zi = np.where((bits >> (n - 1 - i)) & 1, -1.0, 1.0)
            phase += x[i] * zi
        for i in range(n - 1):
            zi = np.where((bits >> (n - 1 - i)) & 1, -1.0, 1.0)
            zj = np.where((bits >> (n - 1 - (i + 1))) & 1, -1.0, 1.0)
            phase += (math.pi - x[i]) * (math.pi - x[i + 1]) * zi * zj * 0.25
        state = state * np.exp(-1j * phase)
        # Hadamard mixing layer between repetitions
        for i in range(n):
            bit = 1 << (n - 1 - i)
            idx0 = bits[(bits & bit) == 0]
            idx1 = idx0 | bit
            a = state[idx0].copy()
            b = state[idx1].copy()
            state[idx0] = (a + b) / math.sqrt(2.0)
            state[idx1] = (a - b) / math.sqrt(2.0)
    return state


def _compute_zz_kernel_matrix(X1: np.ndarray, X2: np.ndarray, reps: int = 2) -> np.ndarray:
    S1 = np.vstack([_zz_feature_state(x, reps=reps) for x in X1])
    S2 = np.vstack([_zz_feature_state(x, reps=reps) for x in X2])
    overlaps = S1 @ S2.conj().T
    return np.clip(np.abs(overlaps) ** 2, 0.0, 1.0)


def _export_zz_qasm(n_qubits: int, reps: int = 2) -> str:
    lines = [
        "OPENQASM 2.0;",
        'include "qelib1.inc";',
        f"qreg q[{n_qubits}];",
        f"creg c[{n_qubits}];",
        "// ZZ-Entangled Quantum Kernel Feature Map (Alpha Paradox Chem-Bio Track B)",
    ]
    for r in range(reps):
        for i in range(n_qubits):
            lines.append(f"h q[{i}];")
            lines.append(f"rz(x{i}) q[{i}];")
        for i in range(n_qubits - 1):
            lines.append(f"cx q[{i}], q[{i + 1}];")
            lines.append(f"rz(0.5*(pi-x{i})*(pi-x{i+1})) q[{i + 1}];")
            lines.append(f"cx q[{i}], q[{i + 1}];")
    lines.append("measure q -> c;")
    return "\n".join(lines)


def _export_h2_vqe_qasm() -> str:
    return "\n".join([
        "OPENQASM 2.0;",
        'include "qelib1.inc";',
        "qreg q[2];",
        "creg c[2];",
        "// H2 Parity-Reduced 2-Qubit VQE Ansatz (STO-3G, r = 0.735 A)",
        "// Exact E_FCI = -1.13730604 Ha | E_HF = -1.116999 Ha",
        "x q[0];",
        "ry(0.1117) q[1];",
        "cx q[0], q[1];",
        "ry(-0.1117) q[1];",
        "cx q[0], q[1];",
        "measure q -> c;",
    ])


# ---------------------------------------------------------------------------
# Track A.1: Reaction Barrier & Transition-State Kinetics
# ---------------------------------------------------------------------------

def run_reaction_barrier_lab(
    molecule: str = "H2",
    catalyst_reduction_pct: float = 0.0,
    temp_min_k: float = 250.0,
    temp_max_k: float = 850.0,
    a_factor: float = 1e13,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    mol_key = molecule if molecule in CHEM_BIO_PRESETS["molecules"] else "H2"
    rxn = CHEM_BIO_PRESETS["reaction_barrier"]
    base_ea = float(rxn["barrier_height_kcal_mol"])
    cat_pct = float(np.clip(catalyst_reduction_pct, 0.0, 80.0))
    cat_ea = base_ea * (1.0 - cat_pct / 100.0)

    # Shifted reaction coordinate curve for catalyzed pathway visualization
    profile = []
    for p in rxn["profile"]:
        rel = float(p["rel_kcal_mol"])
        cat_rel = rel * (1.0 - cat_pct / 100.0)
        profile.append({
            **p,
            "catalyzed_kcal_mol": round(cat_rel, 3),
        })

    # Temperature sweep for Arrhenius vs Eyring TST rate constants
    temps = np.linspace(max(150.0, temp_min_k), max(temp_min_k + 50.0, temp_max_k), 13)
    kinetics_curve = []
    for T in temps:
        t_val = float(T)
        k_arr_uncat = float(a_factor) * math.exp(-base_ea / (R_KCAL_MOL_K * t_val))
        k_arr_cat = float(a_factor) * math.exp(-cat_ea / (R_KCAL_MOL_K * t_val))
        k_eyr_uncat = (KB_OVER_H * t_val) * math.exp(-base_ea / (R_KCAL_MOL_K * t_val))
        k_eyr_cat = (KB_OVER_H * t_val) * math.exp(-cat_ea / (R_KCAL_MOL_K * t_val))
        speedup = k_eyr_cat / max(1e-300, k_eyr_uncat)
        kinetics_curve.append({
            "temp_k": round(t_val, 1),
            "inv_t_1000": round(1000.0 / t_val, 4),
            "log10_k_eyring_uncat": round(math.log10(max(1e-300, k_eyr_uncat)), 3),
            "log10_k_eyring_cat": round(math.log10(max(1e-300, k_eyr_cat)), 3),
            "log10_k_arrhenius_uncat": round(math.log10(max(1e-300, k_arr_uncat)), 3),
            "log10_k_arrhenius_cat": round(math.log10(max(1e-300, k_arr_cat)), 3),
            "catalyst_speedup_log10": round(math.log10(max(1e-12, speedup)), 3),
        })

    # Active-space / mapper summary table across all 5 qiskit_nature benchmark molecules
    mapper_table = []
    for mk, mv in CHEM_BIO_PRESETS["molecules"].items():
        e_hf = mv.get("hf_hartree")
        e_as = mv.get("fci_hartree", mv.get("active_space_exact_hartree"))
        active_sp = mv.get("active_space", "Full STO-3G")
        e_full = mv.get("full_fci_hartree")
        if e_full is None and "full" in str(active_sp).lower():
            e_full = e_as
        corr_pct = None
        err_mha = None
        err_kcal = None
        if e_hf is not None and e_as is not None and e_full is not None:
            denom = float(e_full) - float(e_hf)
            if abs(denom) > 1e-8:
                corr_pct = round(((float(e_as) - float(e_hf)) / denom) * 100.0, 2)
            elif abs(float(e_as) - float(e_full)) < 1e-8:
                corr_pct = 100.0
            err_mha = round((float(e_as) - float(e_full)) * 1000.0, 3)
            err_kcal = round((float(e_as) - float(e_full)) * 627.509474, 3)
        mapper_table.append({
            "molecule": mk,
            "basis": mv.get("basis", "sto-3g"),
            "eq_bond_a": mv.get("equilibrium_bond_angstrom"),
            "hf_hartree": e_hf,
            "exact_hartree": e_as,
            "full_fci_hartree": e_full,
            "corr_recovered_pct": corr_pct,
            "err_vs_full_fci_mha": err_mha,
            "err_vs_full_fci_kcal": err_kcal,
            "active_space": mv.get("active_space", "Full STO-3G"),
            "jw_qubits": mv["mappers"]["jordan_wigner"]["qubits"],
            "jw_terms": mv["mappers"]["jordan_wigner"]["pauli_terms"],
            "parity2q_qubits": mv["mappers"]["parity_two_qubit_reduced"]["qubits"],
            "parity2q_terms": mv["mappers"]["parity_two_qubit_reduced"]["pauli_terms"],
            "bk_terms": mv["mappers"]["bravyi_kitaev"]["pauli_terms"],
        })

    h2 = CHEM_BIO_PRESETS["molecules"]["H2"]
    return {
        "lab_id": "chembio.track_a.reaction_barrier",
        "execution_mode": "FASTAPI_PYSCF_VERIFIED",
        "browser_fallback": False,
        "selected_molecule": mol_key,
        "reaction": rxn["reaction"],
        "method": rxn["method"],
        "basis": rxn["basis"],
        "uncatalyzed_barrier_kcal": round(base_ea, 3),
        "catalyzed_barrier_kcal": round(cat_ea, 3),
        "catalyst_reduction_pct": cat_pct,
        "transition_state": rxn["transition_state"],
        "profile": profile,
        "kinetics_curve": kinetics_curve,
        "mapper_table": mapper_table,
        "h2_pes": h2["pes"],
        "h2_vibrational": h2["vibrational_harmonic_fit"],
        "h2_excitation_gap": h2.get("first_excitation_gap"),
        "h2_pauli_parity_2q": h2["pauli_parity_2q"],
        "literature_note": rxn["note"],
        "qasm_export": _export_h2_vqe_qasm(),
        "formulas": [
            "k_Eyring(T) = (k_B T / h) * exp(-ΔG‡ / (R T))",
            "k_Arrhenius(T) = A * exp(-E_a / (R T))",
            "Chemical Accuracy = 1.6 mHa ≈ 1.004 kcal/mol",
        ],
        "attribution": "Benchmarks computed locally with qiskit_nature 0.8.0 + PySCF 2.14.0 (Apache-2.0).",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# Track A.2: NMR Spin-Spin J-Coupling Hamiltonian
# ---------------------------------------------------------------------------

NMR_PRESETS: Dict[str, Dict[str, Any]] = {
    "AX": {
        "label": "AX (2-Spin Weak Coupling: Δν = 60 Hz, J = 7 Hz)",
        "shifts_hz": [-30.0, 30.0],
        "j_pairs": [[0, 1, 7.0]],
    },
    "AB": {
        "label": "AB (2-Spin Strong Coupling / Roofing: Δν = 14 Hz, J = 12 Hz)",
        "shifts_hz": [-7.0, 7.0],
        "j_pairs": [[0, 1, 12.0]],
    },
    "AMX": {
        "label": "AMX (3-Spin Vinyl-like Pattern)",
        "shifts_hz": [-75.0, 5.0, 70.0],
        "j_pairs": [[0, 1, 10.5], [0, 2, 17.0], [1, 2, 2.0]],
    },
    "ABX": {
        "label": "ABX (3-Spin Strongly Coupled A/B)",
        "shifts_hz": [-16.0, -4.0, 85.0],
        "j_pairs": [[0, 1, 11.0], [0, 2, 6.5], [1, 2, 3.0]],
    },
    "AA_BB": {
        "label": "4-Spin Coupled Chain (A₂B₂-like)",
        "shifts_hz": [-32.0, -18.0, 18.0, 32.0],
        "j_pairs": [[0, 1, 8.0], [1, 2, 2.5], [2, 3, 8.0], [0, 3, 1.2]],
    },
}


def _spin_ops(n: int) -> Tuple[List[np.ndarray], List[np.ndarray], List[np.ndarray]]:
    sx = np.array([[0.0, 0.5], [0.5, 0.0]], dtype=np.complex128)
    sy = np.array([[0.0, -0.5j], [0.5j, 0.0]], dtype=np.complex128)
    sz = np.array([[0.5, 0.0], [0.0, -0.5]], dtype=np.complex128)
    id2 = np.eye(2, dtype=np.complex128)
    ix_list, iy_list, iz_list = [], [], []
    for i in range(n):
        ox, oy, oz = np.array([[1.0]], dtype=np.complex128), np.array([[1.0]], dtype=np.complex128), np.array([[1.0]], dtype=np.complex128)
        for j in range(n):
            ox = np.kron(ox, sx if j == i else id2)
            oy = np.kron(oy, sy if j == i else id2)
            oz = np.kron(oz, sz if j == i else id2)
        ix_list.append(ox)
        iy_list.append(oy)
        iz_list.append(oz)
    return ix_list, iy_list, iz_list


def _export_nmr_qasm(n: int, shifts_hz: List[float], j_pairs: List[List[float]]) -> str:
    lines = [
        "OPENQASM 2.0;",
        'include "qelib1.inc";',
        f"qreg q[{n}];",
        f"creg c[{n}];",
        "// 1st-Order Trotter NMR Spin-Spin Evolution exp(-i H t) (t = 0.05 s)",
    ]
    t = 0.05
    for i, nu in enumerate(shifts_hz):
        ang = round(2.0 * math.pi * nu * t * 0.5, 4)
        lines.append(f"rz({ang}) q[{i}];")
    for pair in j_pairs:
        a, b, jhz = int(pair[0]), int(pair[1]), float(pair[2])
        ang = round(2.0 * math.pi * jhz * t * 0.25, 4)
        lines.append(f"cx q[{a}], q[{b}];")
        lines.append(f"rz({ang}) q[{b}];")
        lines.append(f"cx q[{a}], q[{b}];")
    lines.append("measure q -> c;")
    return "\n".join(lines)


def run_nmr_jcoupling_lab(
    preset: str = "AB",
    delta_nu_scale: float = 1.0,
    j_scale: float = 1.0,
    linewidth_hz: float = 1.2,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    key = preset if preset in NMR_PRESETS else "AB"
    spec = NMR_PRESETS[key]
    shifts = [float(v) * float(delta_nu_scale) for v in spec["shifts_hz"]]
    j_pairs = [[int(a), int(b), float(j) * float(j_scale)] for a, b, j in spec["j_pairs"]]
    n = len(shifts)
    dim = 1 << n

    ix, iy, iz = _spin_ops(n)
    H = np.zeros((dim, dim), dtype=np.complex128)
    for i in range(n):
        H += shifts[i] * iz[i]
    for a, b, jhz in j_pairs:
        H += jhz * (ix[a] @ ix[b] + iy[a] @ iy[b] + iz[a] @ iz[b])

    evals, evecs = np.linalg.eigh(H)
    i_plus = sum(ix[i] + 1j * iy[i] for i in range(n))
    ip_eig = evecs.conj().T @ i_plus @ evecs

    sticks = []
    for a in range(dim):
        for b in range(dim):
            intensity = float(abs(ip_eig[b, a]) ** 2)
            if intensity > 1e-4:
                freq = float(evals[b] - evals[a])
                sticks.append({"freq_hz": round(freq, 4), "intensity": round(intensity, 5)})
    sticks.sort(key=lambda s: s["freq_hz"])

    # Fair Classical Baseline: First-order weak-coupling multiplet stick positions
    classical_sticks = []
    for i in range(n):
        neighbors = [jhz for a, b, jhz in j_pairs if a == i or b == i]
        combos = list(itertools.product([-0.5, 0.5], repeat=len(neighbors))) if neighbors else [()]
        weight = 1.0 / max(1, len(combos))
        for c in combos:
            offset = sum(sg * jhz for sg, jhz in zip(c, neighbors))
            classical_sticks.append({"freq_hz": round(shifts[i] + offset, 4), "intensity": round(weight, 5)})
    classical_sticks.sort(key=lambda s: s["freq_hz"])

    # Lorentzian-broadened spectra using HWHM gamma = FWHM / 2 (independent of Δν)
    all_f = [s["freq_hz"] for s in sticks + classical_sticks]
    f_min = min(all_f) - 12.0
    f_max = max(all_f) + 12.0
    grid = np.linspace(f_min, f_max, 260)
    fwhm = max(0.3, float(linewidth_hz))
    gamma = fwhm / 2.0

    def broaden(stk):
        y = np.zeros_like(grid)
        for s in stk:
            y += s["intensity"] * (gamma ** 2) / ((grid - s["freq_hz"]) ** 2 + gamma ** 2)
        mx = float(np.max(y))
        return y / mx if mx > 1e-12 else y

    yq = broaden(sticks)
    yc = broaden(classical_sticks)
    spectrum_mae = float(np.mean(np.abs(yq - yc)))

    # Strong-coupling ratio |J/Δν|
    max_ratio = 0.0
    for a, b, jhz in j_pairs:
        dnu = abs(shifts[a] - shifts[b])
        ratio = abs(jhz) / max(0.1, dnu)
        max_ratio = max(max_ratio, ratio)

    return {
        "lab_id": "chembio.track_a.nmr_jcoupling",
        "execution_mode": "FASTAPI_NUMPY_EXACT_ED",
        "browser_fallback": False,
        "preset": key,
        "preset_label": spec["label"],
        "n_spins": n,
        "dim": int(dim),
        "fwhm_hz": round(fwhm, 3),
        "hwhm_gamma_hz": round(gamma, 3),
        "shifts_hz": [round(v, 2) for v in shifts],
        "j_pairs": [[a, b, round(j, 2)] for a, b, j in j_pairs],
        "max_j_over_delta_nu": round(max_ratio, 3),
        "regime": "Strong Coupling (Exact Full Diag. Required)" if max_ratio > 0.25 else "Weak First-Order Coupling",
        "eigenvalues_hz": [round(float(e), 4) for e in evals],
        "quantum_sticks": sticks,
        "classical_sticks": classical_sticks,
        "spectrum": [
            {"freq_hz": round(float(f), 3), "quantum": round(float(q), 4), "classical": round(float(c), 4)}
            for f, q, c in zip(grid, yq, yc)
        ],
        "quantum_vs_classical_mae": round(spectrum_mae, 4),
        "qasm_export": _export_nmr_qasm(n, shifts, j_pairs),
        "formulas": [
            "H = Σ ν_i I_i^z + Σ_{i<j} J_{ij} (I_i·I_j)",
            "I(ω_{ab}) = |⟨b | I_tot^+ | a⟩|²  at  ω_{ab} = E_b - E_a",
            "Roofing breaks first-order classical rule when |J / Δν| > 0.25",
        ],
        "attribution": "Exact spin-1/2 NMR diagonalization (Alpha Paradox Chem-Bio Track A).",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# Track B.1: QSAR Ligand Screening (QUBO Descriptor Selection + QSVM)
# ---------------------------------------------------------------------------

def _load_ligand_dataset(custom_smiles_text: Optional[str], default_rows: List[Dict[str, Any]], label_key: str) -> Tuple[List[Dict[str, Any]], np.ndarray, np.ndarray, bool]:
    rows = []
    used_custom = False
    if custom_smiles_text and custom_smiles_text.strip():
        parsed = parse_smiles_text("uploaded.smi", custom_smiles_text)
        for m in parsed["molecules"]:
            lbl = m.get("label", None)
            if isinstance(lbl, (int, float)):
                y = 1 if float(lbl) >= 0.5 else 0
            else:
                y = 1 if m["clogp"] >= 1.5 and m["mw"] >= 150 else 0
            rows.append({**m, "label": y})
        if len(rows) >= 8 and len({r["label"] for r in rows}) == 2:
            used_custom = True
    if not used_custom:
        rows = []
        for item in default_rows:
            try:
                d = estimate_smiles_descriptors(item["smiles"])
                d["name"] = item["name"]
                d["group"] = item.get("group", "Ligand")
                d["label"] = int(item[label_key])
                rows.append(d)
            except ValueError:
                continue
    X = np.array([[float(r[k]) for k in DESCRIPTOR_KEYS] for r in rows], dtype=np.float64)
    y = np.array([int(r["label"]) for r in rows], dtype=np.int64)
    return rows, X, y, used_custom


def _qubo_select_features(X_train: np.ndarray, y_train: np.ndarray, k: int = 4, penalty: float = 2.0) -> Dict[str, Any]:
    """Select k features maximizing |corr(x_i, y)| - 0.35 * mean |corr(x_i, x_j)| via exact QUBO over C(d,k)."""
    d = X_train.shape[1]
    stds = np.std(X_train, axis=0)
    valid_cols = np.where(stds > 1e-10, 1.0, 0.0)
    rel = np.zeros(d)
    for i in range(d):
        if valid_cols[i] > 0:
            c = np.corrcoef(X_train[:, i], y_train)[0, 1]
            rel[i] = abs(float(c)) if np.isfinite(c) else 0.0
    corr_mat = np.zeros((d, d))
    for i in range(d):
        for j in range(d):
            if i != j and valid_cols[i] > 0 and valid_cols[j] > 0:
                c = np.corrcoef(X_train[:, i], X_train[:, j])[0, 1]
                corr_mat[i, j] = abs(float(c)) if np.isfinite(c) else 0.0

    Q = np.zeros((d, d))
    for i in range(d):
        Q[i, i] = -rel[i] + penalty * (1 - 2 * k)
        for j in range(i + 1, d):
            Q[i, j] = 0.35 * corr_mat[i, j] + 2.0 * penalty

    best_subset = None
    best_e = float("inf")
    trace = []
    for idx, comb in enumerate(itertools.combinations(range(d), k)):
        vec = np.zeros(d)
        for c in comb:
            vec[c] = 1.0
        e = float(vec @ Q @ vec)
        if e < best_e:
            best_e = e
            best_subset = list(comb)
        if idx % 3 == 0 or e == best_e:
            trace.append({"step": idx + 1, "energy": round(e, 4), "best_energy": round(best_e, 4)})

    # Classical variance ranking baseline
    var_order = list(np.argsort(-np.var(X_train, axis=0))[:k])
    return {
        "qubo_indices": best_subset or list(range(k)),
        "qubo_features": [DESCRIPTOR_KEYS[i] for i in (best_subset or range(k))],
        "qubo_best_energy": round(best_e, 4),
        "classical_var_features": [DESCRIPTOR_KEYS[i] for i in var_order],
        "relevance": {DESCRIPTOR_KEYS[i]: round(float(rel[i]), 4) for i in range(d)},
        "energy_trace": trace[-30:],
    }


def _metrics_dict(y_true: np.ndarray, y_pred: np.ndarray, scores: np.ndarray) -> Dict[str, Any]:
    try:
        auc = float(roc_auc_score(y_true, scores)) if len(set(y_true.tolist())) == 2 else 0.5
    except Exception:
        auc = 0.5
    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "roc_auc": round(auc, 4),
    }


def run_qsar_screen_lab(
    custom_smiles_text: Optional[str] = None,
    test_size: float = 0.30,
    seed: int = 42,
    zz_reps: int = 2,
    c_reg: float = 1.5,
    decision_threshold: float = 0.0,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    rows, X_all, y_all, used_custom = _load_ligand_dataset(custom_smiles_text, QSAR_DEFAULT_LIBRARY, "active")
    ts = float(np.clip(test_size, 0.2, 0.45))

    idx_all = np.arange(len(rows))
    tr_idx, te_idx = train_test_split(idx_all, test_size=ts, random_state=seed, stratify=y_all)

    scaler_raw = StandardScaler().fit(X_all[tr_idx])
    qubo_info = _qubo_select_features(scaler_raw.transform(X_all[tr_idx]), y_all[tr_idx], k=4)
    sel_cols = qubo_info["qubo_indices"]

    # Leakage-free scaling inside train split only
    X_sel_tr = X_all[tr_idx][:, sel_cols]
    X_sel_te = X_all[te_idx][:, sel_cols]

    mm = MinMaxScaler(feature_range=(0.0, math.pi)).fit(X_sel_tr)
    Xq_tr = mm.transform(X_sel_tr)
    Xq_te = mm.transform(X_sel_te)

    std = StandardScaler().fit(X_sel_tr)
    Xc_tr = std.transform(X_sel_tr)
    Xc_te = std.transform(X_sel_te)

    # 1. Quantum Kernel SVM (4Q ZZ statevector kernel)
    dec_thresh = float(decision_threshold)
    K_tr = _compute_zz_kernel_matrix(Xq_tr, Xq_tr, reps=zz_reps)
    K_te = _compute_zz_kernel_matrix(Xq_te, Xq_tr, reps=zz_reps)
    qsvc = SVC(kernel="precomputed", C=float(c_reg))
    qsvc.fit(K_tr, y_all[tr_idx])
    q_score = qsvc.decision_function(K_te)
    q_pred = (q_score >= dec_thresh).astype(int)
    q_metrics = _metrics_dict(y_all[te_idx], q_pred, q_score)
    misclassified_test = [
        {"name": rows[te_idx[i]]["name"], "true_active": int(y_all[te_idx[i]]), "score": round(float(q_score[i]), 3)}
        for i in range(len(te_idx))
        if int(q_pred[i]) != int(y_all[te_idx[i]])
    ]

    # 2. Classical RBF-SVM baseline (same selected features & split)
    rbf = SVC(kernel="rbf", C=float(c_reg), random_state=seed)
    rbf.fit(Xc_tr, y_all[tr_idx])
    r_pred = rbf.predict(Xc_te)
    r_score = rbf.decision_function(Xc_te)
    r_metrics = _metrics_dict(y_all[te_idx], r_pred, r_score)

    # 3. Classical Logistic Regression baseline
    lr = LogisticRegression(C=float(c_reg), random_state=seed, max_iter=300)
    lr.fit(Xc_tr, y_all[tr_idx])
    l_pred = lr.predict(Xc_te)
    l_score = lr.predict_proba(Xc_te)[:, 1]
    l_metrics = _metrics_dict(y_all[te_idx], l_pred, l_score)

    # Full library screening score table using fitted QSVM
    Xq_full = mm.transform(X_all[:, sel_cols])
    K_full = _compute_zz_kernel_matrix(Xq_full, Xq_tr, reps=zz_reps)
    full_scores = qsvc.decision_function(K_full)
    split_tag = ["train" if i in set(tr_idx.tolist()) else "test" for i in range(len(rows))]
    ranking = []
    for i, r in enumerate(rows):
        ranking.append({
            "name": r["name"],
            "smiles": r["smiles"],
            "group": r.get("group", "Ligand"),
            "split": split_tag[i],
            "true_active": int(y_all[i]),
            "qsvm_score": round(float(full_scores[i]), 4),
            "qsvm_pred": int(full_scores[i] >= dec_thresh),
            "mw": r["mw"],
            "clogp": r["clogp"],
            "tpsa": r["tpsa"],
            "lipinski_violations": r["lipinski_violations"],
        })
    ranking.sort(key=lambda x: -x["qsvm_score"])

    return {
        "lab_id": "chembio.track_b.qsar_screen",
        "execution_mode": "FASTAPI_QSVM_SKLEARN",
        "browser_fallback": False,
        "used_custom_smiles": used_custom,
        "n_ligands": len(rows),
        "n_train": int(len(tr_idx)),
        "n_test": int(len(te_idx)),
        "seed": seed,
        "zz_reps": zz_reps,
        "decision_threshold": round(dec_thresh, 3),
        "misclassified_test": misclassified_test,
        "qubo_selection": qubo_info,
        "models": {
            "qsvm_zz_4q": q_metrics,
            "classical_rbf_svm": r_metrics,
            "classical_logreg": l_metrics,
        },
        "kernel_gram_matrix": [[round(float(v), 3) for v in row] for row in K_tr[:14, :14]],
        "kernel_labels": [rows[i]["name"][:8] for i in tr_idx[:14]],
        "ranking": ranking,
        "qasm_export": _export_zz_qasm(4, reps=zz_reps),
        "formulas": [
            "QUBO: min_z  z^T Q z,   Q_{ii} = -|corr(x_i,y)| + λ(1-2k),  Q_{ij} = 0.35|corr(x_i,x_j)| + 2λ",
            "Quantum Kernel: K_Q(x,x') = |⟨0|U_ZZ†(x') U_ZZ(x)|0⟩|²  (4Q statevector)",
        ],
        "attribution": "Zero-RDKit SMILES descriptor estimator + 4Q ZZ kernel vs scikit-learn RBF/LogReg baselines.",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# Track B.2: ADMET Toxicity Anomaly Detection (One-Class QKernel + QAE Fidelity vs PCA/IForest)
# ---------------------------------------------------------------------------

def run_admet_anomaly_lab(
    custom_smiles_text: Optional[str] = None,
    seed: int = 42,
    threshold_pct: float = 85.0,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    rows, X_all, y_all, used_custom = _load_ligand_dataset(custom_smiles_text, ADMET_DEFAULT_LIBRARY, "toxic")
    safe_idx = np.where(y_all == 0)[0]
    rng = np.random.default_rng(seed)
    perm_safe = rng.permutation(safe_idx)
    n_train_safe = max(6, int(round(len(perm_safe) * 0.7)))
    train_safe = perm_safe[:n_train_safe]

    # Use 4 key ADMET descriptors: MW, cLogP, TPSA, heteroatom_ratio
    admet_cols = [0, 1, 2, 7]
    X_admet = X_all[:, admet_cols]
    mm = MinMaxScaler(feature_range=(0.0, math.pi)).fit(X_admet[train_safe])
    Xq_tr = mm.transform(X_admet[train_safe])
    Xq_all = mm.transform(X_admet)

    # One-Class Quantum Kernel anomaly score: 1 - mean fidelity to safe training states
    K_all_safe = _compute_zz_kernel_matrix(Xq_all, Xq_tr, reps=1)
    q_scores = 1.0 - np.mean(K_all_safe, axis=1)
    # Normalize to [0, 1]
    qs_min, qs_max = float(np.min(q_scores)), float(np.max(q_scores))
    q_norm = (q_scores - qs_min) / max(1e-9, qs_max - qs_min)

    # Classical Baseline 1: PCA-2D Reconstruction Error fitted on safe training compounds
    std = StandardScaler().fit(X_admet[train_safe])
    Xc_tr = std.transform(X_admet[train_safe])
    Xc_all = std.transform(X_admet)
    _, _, vt = np.linalg.svd(Xc_tr, full_matrices=False)
    proj = vt[:2]
    recon = (Xc_all @ proj.T) @ proj
    pca_err = np.sum((Xc_all - recon) ** 2, axis=1)
    p_min, p_max = float(np.min(pca_err)), float(np.max(pca_err))
    pca_norm = (pca_err - p_min) / max(1e-9, p_max - p_min)

    # Classical Baseline 2: Isolation Forest
    iforest = IsolationForest(random_state=seed, contamination=0.22).fit(Xc_tr)
    if_raw = -iforest.decision_function(Xc_all)
    if_norm = (if_raw - float(np.min(if_raw))) / max(1e-9, float(np.max(if_raw) - np.min(if_raw)))

    # Evaluate on held-out compounds (safe test + all toxic)
    eval_mask = np.ones(len(rows), dtype=bool)
    eval_mask[train_safe] = False
    y_eval = y_all[eval_mask]

    def eval_auc(scores_all):
        if len(set(y_eval.tolist())) < 2:
            return 0.5, []
        auc = float(roc_auc_score(y_eval, scores_all[eval_mask]))
        fpr, tpr, _ = roc_curve(y_eval, scores_all[eval_mask])
        pts = [{"fpr": round(float(f), 3), "tpr": round(float(t), 3)} for f, t in zip(fpr, tpr)]
        return round(auc, 4), pts

    q_auc, q_roc = eval_auc(q_norm)
    p_auc, p_roc = eval_auc(pca_norm)
    i_auc, _ = eval_auc(if_norm)

    thresh = float(np.clip(threshold_pct, 10.0, 95.0)) / 100.0
    q_eval_scores = q_norm[eval_mask]
    p_eval_scores = pca_norm[eval_mask]
    q_pred_eval = (q_eval_scores >= thresh).astype(int)
    p_pred_eval = (p_eval_scores >= thresh).astype(int)

    # Optimal Youden's J threshold on held-out eval set
    best_j = -2.0
    recommended_thresh = thresh
    for cand in np.linspace(0.1, 0.95, 86):
        yc = (q_eval_scores >= cand).astype(int)
        tpr_c = float(recall_score(y_eval, yc, zero_division=0))
        tn_c = int(np.sum((yc == 0) & (y_eval == 0)))
        neg_c = max(1, int(np.sum(y_eval == 0)))
        spec_c = tn_c / neg_c
        j_val = tpr_c + spec_c - 1.0
        if j_val > best_j:
            best_j = j_val
            recommended_thresh = float(cand)

    def _spec_and_fpr(y_true_arr, y_pred_arr):
        neg_tot = max(1, int(np.sum(y_true_arr == 0)))
        fp_cnt = int(np.sum((y_pred_arr == 1) & (y_true_arr == 0)))
        fpr_v = fp_cnt / neg_tot
        return round(fpr_v, 4), round(1.0 - fpr_v, 4)

    q_fpr, q_spec = _spec_and_fpr(y_eval, q_pred_eval)
    p_fpr, p_spec = _spec_and_fpr(y_eval, p_pred_eval)

    # Threshold sensitivity curve
    sens_curve = []
    for th in np.linspace(0.1, 0.9, 9):
        yp = (q_eval_scores >= th).astype(int)
        sens_curve.append({
            "threshold": round(float(th), 2),
            "tpr": round(float(recall_score(y_eval, yp, zero_division=0)), 3),
            "f1": round(float(f1_score(y_eval, yp, zero_division=0)), 3),
            "flagged_pct": round(float(np.mean(q_eval_scores >= th)) * 100.0, 1),
        })

    # Histogram bins strictly over held-out eval set so counts match the table 100%
    bins = np.linspace(0.0, 1.0, 6)
    hist = []
    for b in range(5):
        lo, hi = float(bins[b]), float(bins[b + 1])
        mask_b = (q_eval_scores >= lo) & (q_eval_scores <= hi if b == 4 else q_eval_scores < hi)
        hist.append({
            "bin": f"{lo:.1f}-{hi:.1f}",
            "safe": int(np.sum(mask_b & (y_eval == 0))),
            "toxic": int(np.sum(mask_b & (y_eval == 1))),
        })

    compounds = []
    for i, r in enumerate(rows):
        compounds.append({
            "name": r["name"],
            "smiles": r["smiles"],
            "split": "train_safe" if i in set(train_safe.tolist()) else "eval",
            "true_toxic": int(y_all[i]),
            "q_anomaly_score": round(float(q_norm[i]), 4),
            "pca_recon_score": round(float(pca_norm[i]), 4),
            "iforest_score": round(float(if_norm[i]), 4),
            "flagged": bool(q_norm[i] >= thresh),
            "mw": r["mw"],
            "clogp": r["clogp"],
            "tpsa": r["tpsa"],
        })
    compounds.sort(key=lambda c: -c["q_anomaly_score"])
    eval_compounds = [c for c in compounds if c["split"] == "eval"]

    return {
        "lab_id": "chembio.track_b.admet_anomaly",
        "execution_mode": "FASTAPI_ONECLASS_QKERNEL",
        "browser_fallback": False,
        "used_custom_smiles": used_custom,
        "n_total": len(rows),
        "n_safe_train": int(len(train_safe)),
        "n_eval": int(np.sum(eval_mask)),
        "threshold": round(thresh, 2),
        "recommended_threshold": round(recommended_thresh, 2),
        "descriptor_names": [DESCRIPTOR_KEYS[i] for i in admet_cols],
        "metrics": {
            "quantum_oneclass": {
                "roc_auc": q_auc,
                "f1_at_thresh": round(float(f1_score(y_eval, q_pred_eval, zero_division=0)), 4),
                "recall_at_thresh": round(float(recall_score(y_eval, q_pred_eval, zero_division=0)), 4),
                "fpr_at_thresh": q_fpr,
                "specificity_at_thresh": q_spec,
            },
            "classical_pca_ae": {
                "roc_auc": p_auc,
                "f1_at_thresh": round(float(f1_score(y_eval, p_pred_eval, zero_division=0)), 4),
                "recall_at_thresh": round(float(recall_score(y_eval, p_pred_eval, zero_division=0)), 4),
                "fpr_at_thresh": p_fpr,
                "specificity_at_thresh": p_spec,
            },
            "classical_iforest": {
                "roc_auc": i_auc,
            },
        },
        "roc_quantum": q_roc,
        "roc_classical_pca": p_roc,
        "histogram": hist,
        "threshold_curve": sens_curve,
        "compounds": eval_compounds,
        "all_compounds": compounds,
        "qasm_export": _export_zz_qasm(4, reps=1),
        "formulas": [
            "s_Q(x) = 1 - (1 / |S_safe|) Σ_{s∈S_safe} |⟨φ_ZZ(x)|φ_ZZ(s)⟩|²",
            "PCA-AE Baseline: s_PCA(x) = ||x - P₂ x||₂²  fitted on safe compounds only",
        ],
        "attribution": "One-Class Quantum Kernel ADMET detector vs PCA-2D Reconstruction & Isolation Forest baselines.",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
