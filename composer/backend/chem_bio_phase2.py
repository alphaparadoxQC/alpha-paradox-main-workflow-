"""Phase 2 Structural Biology, Pharma Docking & Bioprocess Optimization Engines.

Track B.3: Hybrid QM/MM Pocket Docking Ranker (LJ 12-6 + Screened Coulomb + PySCF fragment polarization)
Track C.1: Quantum Protein Folding (2D HP / Miyazawa-Jernigan Lattice QUBO via QAOA vs Exact & SA)
Track C.2: Bioprocess / Fermentation Yield Optimizer (6-Qubit QAOA vs Exhaustive Grid & Greedy)

Zero external runtime downloads; zero RDKit/Biopython hard dependencies.
"""

from __future__ import annotations

import itertools
import math
import time
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from scipy.optimize import minimize

from ingest.parsers.chem_bio_parser import parse_chem_bio_bytes, parse_fasta_text, parse_sdf_records

# ---------------------------------------------------------------------------
# Shared Helpers: OpenQASM QAOA Export & Exact QAOA Statevector Engine
# ---------------------------------------------------------------------------

def _qaoa_expectation_and_probs(
    energies: np.ndarray,
    gammas: np.ndarray,
    betas: np.ndarray,
    n_qubits: int,
) -> Tuple[float, np.ndarray]:
    """Fast exact diagonal-cost QAOA statevector simulation (n <= 8 -> dim <= 256)."""
    dim = 1 << n_qubits
    state = np.ones(dim, dtype=np.complex128) / math.sqrt(dim)
    bits = np.arange(dim)
    for g, b in zip(gammas, betas):
        state = state * np.exp(-1j * float(g) * energies)
        cb = math.cos(float(b))
        sb = -1j * math.sin(float(b))
        for q in range(n_qubits):
            bit = 1 << (n_qubits - 1 - q)
            idx0 = bits[(bits & bit) == 0]
            idx1 = idx0 | bit
            a = state[idx0].copy()
            c = state[idx1].copy()
            state[idx0] = cb * a + sb * c
            state[idx1] = sb * a + cb * c
    probs = np.abs(state) ** 2
    probs = probs / max(1e-15, float(np.sum(probs)))
    exp_e = float(np.dot(probs, energies))
    return exp_e, probs


def _optimize_qaoa(
    energies: np.ndarray,
    n_qubits: int,
    p_layers: int = 2,
    max_iter: int = 60,
    seed: int = 42,
) -> Dict[str, Any]:
    """Optimize p-layer QAOA (minimizing energy) using COBYLA with deterministic restarts."""
    rng = np.random.default_rng(seed)
    e_scale = max(1e-6, float(np.std(energies)))
    e_norm = (energies - float(np.mean(energies))) / e_scale
    trace: List[Dict[str, Any]] = []

    best_params = None
    best_exp = float("inf")
    step_counter = [0]

    def objective(theta):
        gammas = theta[:p_layers]
        betas = theta[p_layers:]
        val_norm, _ = _qaoa_expectation_and_probs(e_norm, gammas, betas, n_qubits)
        val_real = float(val_norm * e_scale + np.mean(energies))
        step_counter[0] += 1
        if step_counter[0] <= 120 and (step_counter[0] % max(1, max_iter // 20) == 0 or step_counter[0] == 1):
            trace.append({"step": step_counter[0], "energy": round(val_real, 4)})
        return val_norm

    n_restarts = 2
    for r in range(n_restarts):
        init_g = rng.uniform(0.15, 0.9, size=p_layers)
        init_b = rng.uniform(0.15, 0.7, size=p_layers)
        x0 = np.concatenate([init_g, init_b])
        res = minimize(
            objective,
            x0,
            method="COBYLA",
            options={"maxiter": int(max_iter)},
        )
        g_opt = res.x[:p_layers]
        b_opt = res.x[p_layers:]
        exp_real, _ = _qaoa_expectation_and_probs(energies, g_opt, b_opt, n_qubits)
        if exp_real < best_exp:
            best_exp = exp_real
            best_params = (g_opt, b_opt)

    g_fin, b_fin = best_params
    exp_fin, probs_fin = _qaoa_expectation_and_probs(energies, g_fin, b_fin, n_qubits)
    return {
        "gammas": [round(float(x), 4) for x in g_fin],
        "betas": [round(float(x), 4) for x in b_fin],
        "expected_energy": round(float(exp_fin), 4),
        "probs": probs_fin,
        "trace": trace,
    }


def _export_qaoa_qasm(n_qubits: int, gammas: List[float], betas: List[float], comment: str) -> str:
    lines = [
        "OPENQASM 2.0;",
        'include "qelib1.inc";',
        f"qreg q[{n_qubits}];",
        f"creg c[{n_qubits}];",
        f"// {comment}",
    ]
    for i in range(n_qubits):
        lines.append(f"h q[{i}];")
    for layer, (g, b) in enumerate(zip(gammas, betas)):
        lines.append(f"// QAOA Layer {layer + 1}: cost gamma={g}, mixer beta={b}")
        for i in range(n_qubits):
            lines.append(f"rz({round(2.0 * g, 4)}) q[{i}];")
        for i in range(n_qubits - 1):
            lines.append(f"cx q[{i}], q[{i + 1}];")
            lines.append(f"rz({round(g, 4)}) q[{i + 1}];")
            lines.append(f"cx q[{i}], q[{i + 1}];")
        for i in range(n_qubits):
            lines.append(f"rx({round(2.0 * b, 4)}) q[{i}];")
    lines.append("measure q -> c;")
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# Track B.3: Hybrid QM/MM Pocket Docking Ranker
# ---------------------------------------------------------------------------

_ELEMENT_PARAMS = {
    # (vdW sigma A, LJ eps kcal/mol, partial charge e, atomic polarizability A^3)
    "H": (2.50, 0.016, 0.14, 0.40),
    "C": (3.40, 0.086, 0.02, 1.76),
    "N": (3.25, 0.170, -0.35, 1.10),
    "O": (3.00, 0.210, -0.44, 0.80),
    "F": (2.94, 0.061, -0.22, 0.56),
    "S": (3.56, 0.250, -0.18, 2.90),
    "CL": (3.47, 0.265, -0.20, 2.18),
    "P": (3.74, 0.200, 0.28, 3.63),
}

POCKET_PRESETS: Dict[str, Dict[str, Any]] = {
    "serine_protease": {
        "label": "Serine Protease Oxyanion Pocket (Ser-His-Asp)",
        "atoms": [
            {"element": "O", "x": 5.0, "y": 0.4, "z": 0.3, "res": "SER195"},
            {"element": "H", "x": 4.1, "y": 0.3, "z": 0.2, "res": "SER195"},
            {"element": "N", "x": 0.2, "y": 5.1, "z": -0.2, "res": "HIS57"},
            {"element": "H", "x": 0.1, "y": 4.2, "z": -0.1, "res": "HIS57"},
            {"element": "O", "x": -4.9, "y": 1.0, "z": 0.4, "res": "ASP102"},
            {"element": "H", "x": -3.9, "y": 0.8, "z": 0.2, "res": "GLY193"},
            {"element": "C", "x": -3.4, "y": -4.0, "z": -0.9, "res": "VAL213"},
            {"element": "C", "x": 3.0, "y": -4.1, "z": -0.7, "res": "TRP215"},
            {"element": "N", "x": 0.3, "y": 0.1, "z": 4.4, "res": "GLY193"},
            {"element": "H", "x": 0.2, "y": 0.1, "z": 3.5, "res": "GLY193"},
        ],
    },
    "kinase_hinge": {
        "label": "ATP Kinase Hinge Pocket (Glu-Asp-Lys)",
        "atoms": [
            {"element": "O", "x": 5.0, "y": 1.4, "z": 0.0, "res": "GLU81"},
            {"element": "H", "x": 4.1, "y": 1.1, "z": 0.0, "res": "GLU81"},
            {"element": "N", "x": 4.5, "y": -2.4, "z": 0.2, "res": "CYS83"},
            {"element": "O", "x": -5.0, "y": -0.8, "z": 0.4, "res": "ASP145"},
            {"element": "N", "x": -3.3, "y": 4.2, "z": -0.3, "res": "LYS33"},
            {"element": "H", "x": -2.7, "y": 3.5, "z": -0.2, "res": "LYS33"},
            {"element": "C", "x": 0.2, "y": 4.7, "z": -1.2, "res": "VAL18"},
            {"element": "C", "x": 0.2, "y": -4.6, "z": -1.0, "res": "LEU134"},
            {"element": "C", "x": -0.2, "y": 0.0, "z": 4.5, "res": "ALA31"},
            {"element": "S", "x": 2.4, "y": 3.8, "z": 2.2, "res": "MET80"},
        ],
    },
}

DEFAULT_LIGANDS: List[Dict[str, Any]] = [
    {
        "name": "Catechol_Lead",
        "atoms": [
            {"element": "C", "x": 0.0, "y": 0.0, "z": 0.0},
            {"element": "C", "x": 1.38, "y": 0.0, "z": 0.0},
            {"element": "O", "x": 2.05, "y": 1.15, "z": 0.0},
            {"element": "O", "x": -0.7, "y": 1.15, "z": 0.0},
            {"element": "H", "x": 1.45, "y": 1.9, "z": 0.0},
            {"element": "H", "x": -1.6, "y": 0.9, "z": 0.0},
        ],
    },
    {
        "name": "Benzamide_Frag",
        "atoms": [
            {"element": "C", "x": -1.2, "y": 0.0, "z": 0.0},
            {"element": "C", "x": 0.2, "y": 0.0, "z": 0.0},
            {"element": "C", "x": 1.6, "y": 0.0, "z": 0.0},
            {"element": "O", "x": 2.2, "y": 1.1, "z": 0.0},
            {"element": "N", "x": 2.2, "y": -1.2, "z": 0.0},
            {"element": "H", "x": 3.2, "y": -1.1, "z": 0.0},
        ],
    },
    {
        "name": "Aspirin_Core",
        "atoms": [
            {"element": "C", "x": -1.1, "y": -0.2, "z": 0.0},
            {"element": "C", "x": 0.3, "y": -0.2, "z": 0.0},
            {"element": "O", "x": 0.9, "y": 1.0, "z": 0.1},
            {"element": "C", "x": 1.0, "y": -1.4, "z": 0.0},
            {"element": "O", "x": 2.25, "y": -1.4, "z": 0.0},
            {"element": "O", "x": 0.3, "y": -2.55, "z": 0.1},
        ],
    },
    {
        "name": "Fluoro_Aniline",
        "atoms": [
            {"element": "C", "x": 0.0, "y": 0.0, "z": 0.0},
            {"element": "C", "x": 1.38, "y": 0.0, "z": 0.0},
            {"element": "F", "x": 2.05, "y": 1.15, "z": 0.0},
            {"element": "N", "x": -0.75, "y": -1.15, "z": 0.0},
            {"element": "H", "x": -1.7, "y": -1.0, "z": 0.0},
        ],
    },
    {
        "name": "Thio_Fragment",
        "atoms": [
            {"element": "C", "x": 0.0, "y": 0.0, "z": 0.0},
            {"element": "S", "x": 1.75, "y": 0.2, "z": 0.0},
            {"element": "C", "x": -0.9, "y": 1.15, "z": 0.0},
            {"element": "N", "x": -0.4, "y": -1.2, "z": 0.0},
        ],
    },
    {
        "name": "Methane_Decoy",
        "atoms": [
            {"element": "C", "x": 0.0, "y": 0.0, "z": 0.0},
            {"element": "H", "x": 0.63, "y": 0.63, "z": 0.63},
            {"element": "H", "x": -0.63, "y": -0.63, "z": 0.63},
            {"element": "H", "x": -0.63, "y": 0.63, "z": -0.63},
            {"element": "H", "x": 0.63, "y": -0.63, "z": -0.63},
        ],
    },
]


_SOLVENT_RESNAMES = {"HOH", "WAT", "TIP", "DOD", "SO4", "PO4", "CL", "NA", "MG", "K", "ZN", "CA", "MN", "FE"}

# 12 diverse 3D rotations (yaw Z + pitch X/Y combinations) for genuine rigid-body docking search
_DOCKING_ORIENTATIONS: List[Tuple[float, float, float]] = [
    (0.0, 0.0, 0.0),
    (0.0, 0.0, 0.5 * math.pi),
    (0.0, 0.0, math.pi),
    (0.0, 0.0, 1.5 * math.pi),
    (0.5 * math.pi, 0.0, 0.0),
    (-0.5 * math.pi, 0.0, 0.0),
    (0.0, 0.5 * math.pi, 0.0),
    (0.0, -0.5 * math.pi, 0.0),
    (0.5 * math.pi, 0.0, 0.5 * math.pi),
    (0.5 * math.pi, 0.0, math.pi),
    (0.0, 0.5 * math.pi, 0.5 * math.pi),
    (math.pi, 0.0, 0.25 * math.pi),
]


def _rotate_3d(atoms: List[Dict[str, Any]], rx: float, ry: float, rz: float) -> List[Dict[str, Any]]:
    cx, sx = math.cos(rx), math.sin(rx)
    cy, sy = math.cos(ry), math.sin(ry)
    cz, sz = math.cos(rz), math.sin(rz)
    out = []
    for a in atoms:
        x, y, z = float(a["x"]), float(a["y"]), float(a["z"])
        # Rx
        y, z = y * cx - z * sx, y * sx + z * cx
        # Ry
        x, z = x * cy + z * sy, -x * sy + z * cy
        # Rz
        x, y = x * cz - y * sz, x * sz + y * cz
        out.append({**a, "x": x, "y": y, "z": z})
    return out


def _extract_binding_pocket(raw_atoms: List[Dict[str, Any]], max_atoms: int = 36) -> Tuple[List[Dict[str, Any]], str]:
    """Extract active-site pocket around co-crystallized HETATM ligand when present."""
    het_atoms = [
        a for a in raw_atoms
        if a.get("record_type") == "HETATM" and a.get("resname", "").upper() not in _SOLVENT_RESNAMES
    ]
    prot_atoms = [a for a in raw_atoms if a.get("record_type") != "HETATM"]
    if het_atoms and prot_atoms:
        # Center on dominant HETATM ligand cluster centroid
        cx = sum(a["x"] for a in het_atoms) / len(het_atoms)
        cy = sum(a["y"] for a in het_atoms) / len(het_atoms)
        cz = sum(a["z"] for a in het_atoms) / len(het_atoms)
        scored = sorted(
            prot_atoms,
            key=lambda a: (a["x"] - cx) ** 2 + (a["y"] - cy) ** 2 + (a["z"] - cz) ** 2,
        )
        # Keep polar/shell residues within 7.5 A (capped at max_atoms)
        shell = [a for a in scored if math.sqrt((a["x"] - cx) ** 2 + (a["y"] - cy) ** 2 + (a["z"] - cz) ** 2) <= 7.5]
        chosen = shell[:max_atoms] if len(shell) >= 6 else scored[:max_atoms]
        lig_res = het_atoms[0].get("resname", "LIG")
        return chosen, f"Uploaded PDB Pocket (around {lig_res}, {len(chosen)} atoms)"

    pool = prot_atoms if prot_atoms else raw_atoms
    if len(pool) <= max_atoms:
        return pool, f"Uploaded PDB Pocket ({len(pool)} atoms)"
    # Pick atoms closest to geometric centroid so the docking cavity is representative
    cx = sum(a["x"] for a in pool) / len(pool)
    cy = sum(a["y"] for a in pool) / len(pool)
    cz = sum(a["z"] for a in pool) / len(pool)
    ordered = sorted(pool, key=lambda a: (a["x"] - cx) ** 2 + (a["y"] - cy) ** 2 + (a["z"] - cz) ** 2)
    chosen = ordered[:max_atoms]
    return chosen, f"Uploaded PDB Cavity ({len(chosen)}/{len(pool)} atoms)"


def _score_pose(
    pocket_atoms: List[Dict[str, Any]],
    lig_atoms: List[Dict[str, Any]],
    offset: Tuple[float, float, float],
    dielectric: float = 4.0,
) -> Dict[str, Any]:
    dx0, dy0, dz0 = offset
    e_lj = 0.0
    e_elec = 0.0
    min_dist = 999.0
    hbonds = 0
    hbond_pairs: List[Dict[str, Any]] = []
    efield = np.zeros(3, dtype=np.float64)
    k_coul = 332.0637 / max(1.0, dielectric)

    lig_centroid = np.mean([[a["x"] + dx0, a["y"] + dy0, a["z"] + dz0] for a in lig_atoms], axis=0)
    # Remove artificial net monopole caused by missing implicit hydrogens on minimal fragments
    p_raw_q = [_ELEMENT_PARAMS.get(a["element"].upper(), _ELEMENT_PARAMS["C"])[2] for a in pocket_atoms]
    p_mean_q = sum(p_raw_q) / max(1, len(p_raw_q))
    l_raw_q = [_ELEMENT_PARAMS.get(a["element"].upper(), _ELEMENT_PARAMS["C"])[2] for a in lig_atoms]
    l_mean_q = sum(l_raw_q) / max(1, len(l_raw_q))

    # Precompute which H atoms on pocket/ligand are actually polar (covalently bonded to N, O, or F)
    polar_set = {"N", "O", "F"}

    def _polar_h_indices(atom_list: List[Dict[str, Any]], offset_xyz: Tuple[float, float, float] = (0.0, 0.0, 0.0)) -> set:
        ox, oy, oz = offset_xyz
        polar_h = set()
        for hi, ha in enumerate(atom_list):
            if ha["element"].upper() != "H":
                continue
            hx, hy, hz = float(ha["x"]) + ox, float(ha["y"]) + oy, float(ha["z"]) + oz
            for di, da in enumerate(atom_list):
                if di == hi or da["element"].upper() not in polar_set:
                    continue
                d_hd = math.sqrt(
                    (hx - (float(da["x"]) + ox)) ** 2
                    + (hy - (float(da["y"]) + oy)) ** 2
                    + (hz - (float(da["z"]) + oz)) ** 2
                )
                if d_hd <= 1.25:
                    polar_h.add(hi)
                    break
        return polar_h

    pocket_polar_h = _polar_h_indices(pocket_atoms)
    lig_polar_h = _polar_h_indices(lig_atoms)

    for pi, pa in enumerate(pocket_atoms):
        ep = _ELEMENT_PARAMS.get(pa["element"].upper(), _ELEMENT_PARAMS["C"])
        pq = p_raw_q[pi] - p_mean_q
        px, py, pz = float(pa["x"]), float(pa["y"]), float(pa["z"])
        p_el = pa["element"].upper()
        # Pocket electric field at ligand centroid (e / A^2)
        rv = lig_centroid - np.array([px, py, pz])
        r2_c = max(2.25, float(np.dot(rv, rv)))
        efield += pq * rv / (r2_c ** 1.5)

        for li, la in enumerate(lig_atoms):
            el = _ELEMENT_PARAMS.get(la["element"].upper(), _ELEMENT_PARAMS["C"])
            lq = l_raw_q[li] - l_mean_q
            l_el = la["element"].upper()
            lx = float(la["x"]) + dx0
            ly = float(la["y"]) + dy0
            lz = float(la["z"]) + dz0
            rx = lx - px
            ry = ly - py
            rz = lz - pz
            r = math.sqrt(rx * rx + ry * ry + rz * rz)
            min_dist = min(min_dist, r)
            r_eff = max(1.65, r)
            sig = 0.5 * (ep[0] + el[0])
            eps = math.sqrt(ep[1] * el[1])
            sr = sig / r_eff
            sr6 = sr ** 6
            lj_pair = 4.0 * eps * (sr6 * sr6 - sr6)
            # Cap extreme steric spikes while still penalizing real overlaps strongly
            e_lj += min(18.0, lj_pair)
            e_elec += k_coul * pq * lq / r_eff
            # Strict polar H-bond: N/O/F <-> N/O/F (<= 3.5 A) OR polar-bonded H <-> N/O/F (<= 2.5 A)
            is_heavy_hb = p_el in polar_set and l_el in polar_set and 2.1 <= r <= 3.5
            is_polar_h_hb = (
                (pi in pocket_polar_h and l_el in polar_set and 1.3 <= r <= 2.5)
                or (li in lig_polar_h and p_el in polar_set and 1.3 <= r <= 2.5)
            )
            if is_heavy_hb or is_polar_h_hb:
                hbonds += 1
                if len(hbond_pairs) < 8:
                    hbond_pairs.append({
                        "px": round(px, 2), "py": round(py, 2),
                        "lx": round(lx, 2), "ly": round(ly, 2),
                        "dist_a": round(r, 2),
                    })

    # Electronic polarization stabilization: ΔE_pol = -0.5 * α_lig * |E_pocket|^2 (scaled to kcal/mol)
    alpha_lig = sum(_ELEMENT_PARAMS.get(a["element"].upper(), _ELEMENT_PARAMS["C"])[3] for a in lig_atoms)
    e_field_sq = float(np.dot(efield, efield))
    e_pol = -0.5 * alpha_lig * e_field_sq * 332.0637 / (dielectric * dielectric)
    # Mild H-bond directional stabilization bonus so polar complementarity ranks realistically
    e_hbond = -0.45 * min(hbonds, 6)
    return {
        "e_lj": e_lj,
        "e_elec": e_elec,
        "e_hbond": e_hbond,
        "e_mm": e_lj + e_elec + e_hbond,
        "e_pol_base": e_pol,
        "min_dist": min_dist,
        "hbonds": hbonds,
        "hbond_pairs": hbond_pairs,
        "efield_norm": math.sqrt(e_field_sq),
    }


def _pyscf_fragment_dipole_factor(lig_atoms: List[Dict[str, Any]]) -> Tuple[float, bool]:
    """Compute small RHF/STO-3G dipole-based electronic polarization factor via PySCF when feasible."""
    try:
        from pyscf import gto, scf
        # Use up to 6 heavy/light atoms capped cleanly, odd electrons skipped safely
        sub = lig_atoms[:5]
        z_map = {"H": 1, "C": 6, "N": 7, "O": 8, "F": 9, "S": 16, "CL": 17, "P": 15}
        n_elec = sum(z_map.get(a["element"].upper(), 6) for a in sub)
        if n_elec % 2 == 1:
            sub = sub + [{"element": "H", "x": sub[0]["x"] + 1.05, "y": sub[0]["y"], "z": sub[0]["z"]}]
        atom_str = "; ".join(f"{a['element']} {a['x']:.3f} {a['y']:.3f} {a['z']:.3f}" for a in sub)
        mol = gto.M(atom=atom_str, basis="sto-3g", verbose=0)
        mf = scf.RHF(mol).run(verbose=0, max_cycle=25)
        dip = mf.dip_moment(unit="Debye", verbose=0)
        dip_norm = float(np.linalg.norm(dip))
        factor = 1.0 + 0.12 * min(4.0, dip_norm)
        return round(factor, 4), True
    except Exception:
        return 1.0, False


def _export_docking_qasm(n_ligands: int) -> str:
    nq = max(2, min(4, int(math.ceil(math.log2(max(2, n_ligands))))))
    lines = [
        "OPENQASM 2.0;",
        'include "qelib1.inc";',
        f"qreg q[{nq}];",
        f"creg c[{nq}];",
        "// Hybrid QM/MM Ligand Polarization Scoring Register (Phase-Estimation Stub)",
    ]
    for i in range(nq):
        lines.append(f"h q[{i}];")
        lines.append(f"rz({round(0.45 + 0.18 * i, 3)}) q[{i}];")
    for i in range(nq - 1):
        lines.append(f"cx q[{i}], q[{i + 1}];")
    lines.append("measure q -> c;")
    return "\n".join(lines)


def run_qmmm_docking_lab(
    pocket_preset: str = "serine_protease",
    custom_pdb_text: Optional[str] = None,
    custom_ligand_text: Optional[str] = None,
    custom_ligand_filename: str = "uploaded_ligand.xyz",
    dielectric: float = 4.0,
    qm_weight: float = 1.0,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    p_key = pocket_preset if pocket_preset in POCKET_PRESETS else "serine_protease"
    pocket_atoms = POCKET_PRESETS[p_key]["atoms"]
    pocket_label = POCKET_PRESETS[p_key]["label"]
    used_custom_pdb = False
    parse_warnings: List[str] = []

    if custom_pdb_text and custom_pdb_text.strip():
        try:
            parsed_p = parse_chem_bio_bytes("pocket.pdb", custom_pdb_text.encode("utf-8"))
            if parsed_p.get("atoms"):
                pocket_atoms, pocket_label = _extract_binding_pocket(parsed_p["atoms"], max_atoms=36)
                used_custom_pdb = True
            else:
                parse_warnings.append("Uploaded PDB contained 0 ATOM/HETATM coordinate records — using preset pocket.")
        except Exception as exc:
            used_custom_pdb = False
            parse_warnings.append(f"Failed to parse uploaded PDB ({exc}) — using preset pocket.")

    # Center pocket centroid at origin for deterministic 3D grid search
    p_cent = np.mean([[a["x"], a["y"], a["z"]] for a in pocket_atoms], axis=0)
    pocket_centered = [
        {**a, "x": round(a["x"] - float(p_cent[0]), 3), "y": round(a["y"] - float(p_cent[1]), 3), "z": round(a["z"] - float(p_cent[2]), 3)}
        for a in pocket_atoms
    ]

    ligands = list(DEFAULT_LIGANDS)
    used_custom_lig = False
    uploaded_ligand_names: List[str] = []
    if custom_ligand_text and custom_ligand_text.strip():
        fname = custom_ligand_filename or "uploaded_ligand.xyz"
        lower_f = fname.lower()
        stem_name = "".join(ch if (ch.isalnum() or ch in "._-") else "_" for ch in fname.rsplit(".", 1)[0]).strip("_") or "Uploaded_Ligand"
        try:
            added_ligs: List[Dict[str, Any]] = []
            if lower_f.endswith((".sdf", ".mol")):
                recs = parse_sdf_records(fname, custom_ligand_text, max_records=6)
                for r in recs:
                    if r.get("atoms"):
                        added_ligs.append({"name": r["name"], "atoms": r["atoms"][:28], "is_uploaded": True})
            else:
                parsed_l = parse_chem_bio_bytes(fname, custom_ligand_text.encode("utf-8"))
                if parsed_l.get("atoms"):
                    added_ligs.append({"name": stem_name, "atoms": parsed_l["atoms"][:28], "is_uploaded": True})
            if added_ligs:
                existing_names = {l["name"] for l in added_ligs}
                ligands = added_ligs + [l for l in ligands if l["name"] not in existing_names]
                uploaded_ligand_names = [l["name"] for l in added_ligs]
                used_custom_lig = True
            else:
                parse_warnings.append(f"Uploaded ligand '{fname}' yielded 0 valid atomic coordinates — check file format (.xyz/.mol/.sdf).")
        except Exception as exc:
            used_custom_lig = False
            parse_warnings.append(f"Failed to parse uploaded ligand '{fname}': {exc}")

    # Adaptive 3D translational grid (27 points) × 12 3D orientations = 324 poses per ligand
    p_radius = float(np.max(np.linalg.norm([[a["x"], a["y"], a["z"]] for a in pocket_centered], axis=1))) if pocket_centered else 4.0
    step = max(0.7, min(1.4, p_radius * 0.22))
    grid_offsets = [(dx, dy, dz) for dx in (-step, 0.0, step) for dy in (-step, 0.0, step) for dz in (-0.65 * step, 0.0, 0.65 * step)]
    ranked: List[Dict[str, Any]] = []
    pyscf_used_count = 0

    for lig in ligands:
        lc = np.mean([[a["x"], a["y"], a["z"]] for a in lig["atoms"]], axis=0)
        centered_lig = [{**a, "x": a["x"] - float(lc[0]), "y": a["y"] - float(lc[1]), "z": a["z"] - float(lc[2])} for a in lig["atoms"]]
        best_pose = None
        best_off = (0.0, 0.0, 0.0)
        best_atoms = centered_lig
        for rx, ry, rz in _DOCKING_ORIENTATIONS:
            rot_lig = _rotate_3d(centered_lig, rx, ry, rz)
            for off in grid_offsets:
                sc = _score_pose(pocket_centered, rot_lig, off, dielectric=dielectric)
                if best_pose is None or sc["e_mm"] < best_pose["e_mm"]:
                    best_pose = sc
                    best_off = off
                    best_atoms = rot_lig

        dip_factor, pyscf_ok = _pyscf_fragment_dipole_factor(centered_lig)
        if pyscf_ok:
            pyscf_used_count += 1
        e_qm_pol = float(qm_weight) * best_pose["e_pol_base"] * dip_factor
        dg_qmmm = best_pose["e_mm"] + e_qm_pol
        ranked.append({
            "name": lig["name"],
            "is_uploaded": bool(lig.get("is_uploaded", False)),
            "n_atoms": len(centered_lig),
            "best_offset": [round(v, 2) for v in best_off],
            "e_lj_kcal": round(best_pose["e_lj"], 3),
            "e_elec_kcal": round(best_pose["e_elec"], 3),
            "e_hbond_kcal": round(best_pose["e_hbond"], 3),
            "dg_mm_kcal": round(best_pose["e_mm"], 3),
            "e_qm_pol_kcal": round(e_qm_pol, 3),
            "dg_qmmm_kcal": round(dg_qmmm, 3),
            "pyscf_dipole_factor": dip_factor,
            "pyscf_verified": pyscf_ok,
            "min_dist_a": round(best_pose["min_dist"], 2),
            "hbonds": int(best_pose["hbonds"]),
            "hbond_pairs": best_pose["hbond_pairs"],
            "best_coords": [
                {
                    "element": a["element"],
                    "x": round(a["x"] + best_off[0], 2),
                    "y": round(a["y"] + best_off[1], 2),
                    "z": round(a["z"] + best_off[2], 2),
                }
                for a in best_atoms
            ],
        })

    # Track classical MM rank vs Hybrid QM/MM rank
    mm_order = {item["name"]: idx + 1 for idx, item in enumerate(sorted(ranked, key=lambda x: x["dg_mm_kcal"]))}
    ranked.sort(key=lambda x: x["dg_qmmm_kcal"])
    for idx, item in enumerate(ranked):
        item["rank_qmmm"] = idx + 1
        item["rank_mm"] = mm_order[item["name"]]
        item["rank_shift"] = mm_order[item["name"]] - (idx + 1)

    return {
        "lab_id": "chembio.track_b.qmmm_docking",
        "execution_mode": f"FASTAPI_PYSCF_QMMM ({pyscf_used_count}/{len(ranked)} fragments)" if pyscf_used_count else "FASTAPI_FORCEFIELD_POL",
        "browser_fallback": False,
        "pocket_preset": p_key,
        "pocket_label": pocket_label,
        "n_pocket_atoms": len(pocket_centered),
        "used_custom_pdb": used_custom_pdb,
        "used_custom_ligand": used_custom_lig,
        "uploaded_ligand_names": uploaded_ligand_names,
        "parse_warnings": parse_warnings,
        "poses_per_ligand": len(_DOCKING_ORIENTATIONS) * len(grid_offsets),
        "dielectric": dielectric,
        "qm_weight": qm_weight,
        "pocket_coords": [{"element": a["element"], "x": a["x"], "y": a["y"], "res": a.get("res", "PKT")} for a in pocket_centered],
        "ranked_ligands": ranked,
        "top_ligand": ranked[0]["name"] if ranked else None,
        "qasm_export": _export_docking_qasm(len(ranked)),
        "formulas": [
            "E_MM = Σ [4ε((σ/r)¹² - (σ/r)⁶) + 332.06 q_i q_j / (ε_r r)] + E_Hbond",
            "ΔG_QM/MM = E_MM − ½ α_lig · f_dipole(PySCF) · |E_pocket|²",
        ],
        "attribution": "3D rigid-body docking (12 Euler orientations × 27-point grid = 324 poses/ligand) + PySCF STO-3G fragment dipole polarization (Alpha Paradox Track B.3).",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# Track C.1: Quantum Protein Folding (HP / MJ 2D Lattice QUBO + QAOA)
# ---------------------------------------------------------------------------

_HYDROPHOBIC = set("AVILMFYW")
# Simplified Miyazawa-Jernigan-like residue contact energy (negative = favorable hydrophobic attraction)
_MJ_CLASS = {
    "I": -1.35, "L": -1.30, "V": -1.20, "F": -1.25, "W": -1.15, "M": -1.05, "Y": -0.95, "C": -1.10, "A": -0.70,
    "G": -0.25, "P": -0.20, "T": -0.15, "S": -0.10, "H": -0.35, "Q": 0.0, "N": 0.0, "E": 0.15, "D": 0.15, "K": 0.20, "R": 0.20,
}

_TURN_DIRS = [(1, 0), (0, 1), (-1, 0), (0, -1)]  # 00: R, 01: U, 10: L, 11: D


def _sequence_to_coords_and_energy(
    seq: str,
    turns: List[int],
    model: str = "HP",
    overlap_penalty: float = 4.0,
) -> Dict[str, Any]:
    coords = [(0, 0), (1, 0)]
    for t in turns:
        cx, cy = coords[-1]
        dx, dy = _TURN_DIRS[t & 3]
        coords.append((cx + dx, cy + dy))

    seen = {}
    overlaps = 0
    for idx, pt in enumerate(coords):
        if pt in seen:
            overlaps += 1
        seen[pt] = idx

    contacts: List[List[int]] = []
    contact_energy = 0.0
    n = len(seq)
    for i in range(n):
        for j in range(i + 2, n):
            dx = abs(coords[i][0] - coords[j][0])
            dy = abs(coords[i][1] - coords[j][1])
            if dx + dy == 1:
                if model.upper() == "MJ":
                    ei = _MJ_CLASS.get(seq[i], -0.2)
                    ej = _MJ_CLASS.get(seq[j], -0.2)
                    pair_e = (ei + ej) * 0.5 if (ei < -0.5 and ej < -0.5) else 0.15 * (ei + ej)
                    if pair_e < -0.2:
                        contacts.append([i, j])
                    contact_energy += pair_e
                else:
                    if seq[i] in _HYDROPHOBIC and seq[j] in _HYDROPHOBIC:
                        contact_energy -= 1.0
                        contacts.append([i, j])

    total_energy = contact_energy + overlap_penalty * overlaps
    return {
        "coords": [[x, y] for x, y in coords],
        "overlaps": overlaps,
        "valid": overlaps == 0,
        "contacts": contacts,
        "contact_energy": round(float(contact_energy), 4),
        "total_energy": round(float(total_energy), 4),
    }


def _extract_short_sequence(sequence_input: str) -> str:
    txt = (sequence_input or "").strip()
    if txt.startswith(">"):
        parsed = parse_fasta_text("fold.fasta", txt)
        seq = parsed["records"][0]["sequence"]
    else:
        seq = "".join(ch for ch in txt.upper() if ch.isalpha())
    if len(seq) < 4:
        seq = "HPPHPH"
    # Map pure H/P notation cleanly
    if set(seq).issubset({"H", "P"}):
        seq = "".join("L" if ch == "H" else "S" for ch in seq)
    return seq[:8]


def run_protein_folding_lab(
    sequence: str = "HPPHPH",
    model: str = "HP",
    p_layers: int = 2,
    max_iter: int = 55,
    overlap_penalty: float = 4.0,
    seed: int = 42,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    raw_label = sequence.strip() if sequence and sequence.strip() else "HPPHPH"
    seq_display = raw_label.splitlines()[1].strip().upper()[:8] if raw_label.startswith(">") and len(raw_label.splitlines()) > 1 else "".join(c for c in raw_label.upper() if c.isalpha())[:8]
    if len(seq_display) < 4:
        seq_display = "HPPHPH"
    aa_seq = _extract_short_sequence(seq_display)
    n_res = len(aa_seq)
    n_turns = n_res - 2
    # Cap exact QAOA statevector to 4 turns (8 qubits = 256 states); longer chains use SA + exact check
    use_qaoa = n_turns <= 4
    n_qubits = 2 * n_turns

    if use_qaoa:
        dim = 1 << n_qubits
        energies = np.zeros(dim, dtype=np.float64)
        all_folds = []
        for s in range(dim):
            turns = [(s >> (2 * (n_turns - 1 - k))) & 3 for k in range(n_turns)]
            info = _sequence_to_coords_and_energy(aa_seq, turns, model=model, overlap_penalty=overlap_penalty)
            energies[s] = info["total_energy"]
            all_folds.append(info)

        opt_idx = int(np.argmin(energies))
        opt_fold = all_folds[opt_idx]
        qaoa = _optimize_qaoa(energies, n_qubits=n_qubits, p_layers=p_layers, max_iter=max_iter, seed=seed)
        probs = qaoa["probs"]
        valid_prob = float(sum(probs[i] for i, f in enumerate(all_folds) if f["valid"]))
        opt_prob = float(sum(probs[i] for i, f in enumerate(all_folds) if abs(f["total_energy"] - opt_fold["total_energy"]) < 1e-6))
        top_states = np.argsort(-probs)[:8]
        histogram = [
            {
                "bitstring": format(int(i), f"0{n_qubits}b"),
                "prob": round(float(probs[i]), 4),
                "energy": round(float(energies[i]), 3),
                "valid": bool(all_folds[i]["valid"]),
            }
            for i in top_states
        ]
        qaoa_best_idx = int(top_states[0])
        qaoa_best_fold = all_folds[qaoa_best_idx]
        qaoa_expected = qaoa["expected_energy"]
        qaoa_trace = qaoa["trace"]
        qasm_export = _export_qaoa_qasm(n_qubits, qaoa["gammas"], qaoa["betas"], f"Protein Folding 2D {model} QAOA ({n_res} residues, {n_qubits}Q)")
    else:
        # 7-8 residues: Classical exact enumeration over valid 4^n_turns feasible subset (fast in numpy)
        dim = 1 << n_qubits
        opt_fold = None
        for s in range(dim):
            turns = [(s >> (2 * (n_turns - 1 - k))) & 3 for k in range(n_turns)]
            info = _sequence_to_coords_and_energy(aa_seq, turns, model=model, overlap_penalty=overlap_penalty)
            if opt_fold is None or info["total_energy"] < opt_fold["total_energy"]:
                opt_fold = info
        qaoa_best_fold = opt_fold
        qaoa_expected = opt_fold["total_energy"]
        valid_prob = 0.0
        opt_prob = 0.0
        histogram = []
        qaoa_trace = []
        qasm_export = _export_qaoa_qasm(min(8, n_qubits), [0.4], [0.3], f"Truncated QAOA stub (sequence length {n_res} > 6Q-8Q limit)")

    # Fair Classical Baseline: Simulated Annealing (fixed budget, same seed)
    rng = np.random.default_rng(seed)
    cur_t = [int(rng.integers(0, 4)) for _ in range(n_turns)]
    cur_info = _sequence_to_coords_and_energy(aa_seq, cur_t, model=model, overlap_penalty=overlap_penalty)
    sa_best = cur_info
    sa_trace = []
    for step in range(1, 61):
        temp = max(0.05, 2.0 * (0.94 ** step))
        cand = cur_t.copy()
        pos = int(rng.integers(0, n_turns))
        cand[pos] = int(rng.integers(0, 4))
        c_info = _sequence_to_coords_and_energy(aa_seq, cand, model=model, overlap_penalty=overlap_penalty)
        de = c_info["total_energy"] - cur_info["total_energy"]
        if de <= 0 or rng.random() < math.exp(-de / temp):
            cur_t, cur_info = cand, c_info
        if cur_info["total_energy"] < sa_best["total_energy"]:
            sa_best = cur_info
        if step % 3 == 0:
            sa_trace.append({"step": step, "energy": round(sa_best["total_energy"], 3)})

    residues = [
        {"idx": i, "code": seq_display[i], "hydrophobic": aa_seq[i] in _HYDROPHOBIC, "x": opt_fold["coords"][i][0], "y": opt_fold["coords"][i][1]}
        for i in range(n_res)
    ]

    return {
        "lab_id": "chembio.track_c.protein_folding",
        "execution_mode": "FASTAPI_QAOA_STATEVECTOR" if use_qaoa else "FASTAPI_CLASSICAL_EXTENDED_SEQ",
        "browser_fallback": False,
        "sequence": seq_display,
        "model": model.upper(),
        "n_residues": n_res,
        "n_qubits": n_qubits,
        "qaoa_executed": use_qaoa,
        "p_layers": p_layers,
        "seed": seed,
        "optimal_fold": {**opt_fold, "residues": residues},
        "qaoa_best_fold": qaoa_best_fold,
        "sa_best_energy": sa_best["total_energy"],
        "sa_valid": sa_best["valid"],
        "qaoa_expected_energy": round(float(qaoa_expected), 4),
        "valid_fold_probability": round(float(valid_prob), 4),
        "optimal_probability": round(float(opt_prob), 4),
        "qaoa_trace": qaoa_trace,
        "sa_trace": sa_trace,
        "histogram": histogram,
        "qasm_export": qasm_export,
        "formulas": [
            "H_fold = Σ_{i+2≤j, d=1} ε_{ij} + λ_overlap · N_collisions",
            "HP: ε_{HH} = -1.0 kcal/mol eq. | MJ: Miyazawa–Jernigan hydrophobic class matrix",
        ],
        "attribution": "2D turn-based lattice QUBO protein folding with QAOA vs Exact & SA (Alpha Paradox Track C.1).",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# Track C.2: Bioprocess / Fermentation Yield Optimizer (6-Qubit QAOA)
# ---------------------------------------------------------------------------

BIOPROCESS_PRESETS: Dict[str, Dict[str, Any]] = {
    "ecoli_protein": {
        "label": "E. coli Recombinant Protein (Fed-Batch)",
        "levers": [
            ("temp", "Temperature", "30°C", "37°C"),
            ("ph", "pH Control", "pH 6.4", "pH 7.0"),
            ("feed", "Glucose Feed", "2.0 g/L·h", "6.0 g/L·h"),
            ("aeration", "Aeration", "0.5 vvm", "1.8 vvm"),
            ("agitation", "Agitation", "300 rpm", "700 rpm"),
            ("inducer", "IPTG Induction", "Late (OD 20)", "Early (OD 8)"),
        ],
        "base_yield": 3.2,
        "linear": [0.9, 1.1, 1.6, 1.3, 0.8, 0.5],
        # Interaction couplings (i, j, Δyield): positive helps yield, negative penalizes stress/overflow
        "couplings": [
            (2, 3, 1.4),   # High feed + high aeration -> strong aerobic growth
            (2, 4, 0.7),   # High feed + high agitation -> O2 transfer synergy
            (0, 2, -1.7),  # High temp + high feed -> acetate overflow penalty
            (0, 5, -1.1),  # High temp + early induction -> inclusion body stress
            (1, 3, 0.5),   # Neutral pH + aeration stability
            (3, 4, 0.4),   # Dissolved O2 synergy
        ],
        "cost_weights": [0.35, 0.15, 0.45, 0.30, 0.25, 0.20],
    },
    "yeast_ethanol": {
        "label": "S. cerevisiae Ethanol Fermentation",
        "levers": [
            ("temp", "Temperature", "26°C", "34°C"),
            ("ph", "pH Control", "pH 4.2", "pH 5.2"),
            ("feed", "Sugar Feed", "80 g/L", "160 g/L"),
            ("aeration", "Aeration", "Anaerobic", "Micro-aerobic"),
            ("agitation", "Agitation", "120 rpm", "350 rpm"),
            ("yeast_pitch", "Pitch Rate", "0.5 g/L", "1.5 g/L"),
        ],
        "base_yield": 42.0,
        "linear": [3.5, 4.0, 14.0, -3.5, 2.0, 5.5],
        "couplings": [
            (2, 5, 8.5),   # High sugar + high pitch -> complete attenuation
            (0, 2, -9.0),  # High temp + high sugar -> ethanol toxicity
            (2, 3, -6.0),  # High sugar + aeration -> Crabtree biomass waste
            (1, 5, 3.0),   # Optimal pH + pitch rate
        ],
        "cost_weights": [0.8, 0.4, 2.2, 0.6, 0.5, 1.1],
    },
    "cho_mab": {
        "label": "CHO Cell mAb Bioreactor",
        "levers": [
            ("temp", "Temp Shift", "33°C (mild)", "37°C"),
            ("ph", "pH Setpoint", "pH 6.8", "pH 7.2"),
            ("feed", "Amino Feed", "Standard", "Enriched"),
            ("aeration", "DO Setpoint", "30% DO", "50% DO"),
            ("agitation", "Impeller", "Gentle", "High Shear"),
            ("co2", "CO₂ Sparging", "5%", "8%"),
        ],
        "base_yield": 1.8,
        "linear": [-0.3, 0.4, 1.3, 0.8, -0.5, -0.2],
        "couplings": [
            (0, 2, -0.8),  # High temp + enriched feed -> lactate build-up
            (2, 3, 0.9),   # Enriched feed + 50% DO -> high titer
            (4, 3, -0.6),  # High shear + sparging -> cell lysis
            (1, 5, -0.4),  # pH + high CO2 -> osmolality stress
        ],
        "cost_weights": [0.15, 0.1, 0.35, 0.2, 0.15, 0.1],
    },
}


def _bioprocess_eval(bits: int, spec: Dict[str, Any], cost_penalty: float) -> Tuple[float, float, float]:
    n = 6
    x = [(bits >> (n - 1 - i)) & 1 for i in range(n)]
    yld = float(spec["base_yield"])
    for i, w in enumerate(spec["linear"]):
        yld += w * x[i]
    for i, j, w in spec["couplings"]:
        yld += w * x[i] * x[j]
    cost = sum(spec["cost_weights"][i] * x[i] for i in range(n))
    obj = yld - float(cost_penalty) * cost  # Maximize objective -> minimize -obj in QAOA
    return obj, yld, cost


def run_bioprocess_qaoa_lab(
    preset: str = "ecoli_protein",
    cost_penalty: float = 1.0,
    p_layers: int = 2,
    max_iter: int = 60,
    seed: int = 42,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    key = preset if preset in BIOPROCESS_PRESETS else "ecoli_protein"
    spec = BIOPROCESS_PRESETS[key]
    n_qubits = 6
    dim = 1 << n_qubits

    objs = np.zeros(dim, dtype=np.float64)
    yields = np.zeros(dim, dtype=np.float64)
    costs = np.zeros(dim, dtype=np.float64)
    for s in range(dim):
        o, y, c = _bioprocess_eval(s, spec, cost_penalty)
        objs[s], yields[s], costs[s] = o, y, c

    # QAOA minimizes energy = -objective
    energies = -objs
    qaoa = _optimize_qaoa(energies, n_qubits=n_qubits, p_layers=p_layers, max_iter=max_iter, seed=seed)
    probs = qaoa["probs"]
    opt_idx = int(np.argmax(objs))
    top_idx = np.argsort(-probs)[:8]

    # Classical Greedy Bit-Flip Ascent Baseline (from random init with same seed)
    rng = np.random.default_rng(seed)
    cur = int(rng.integers(0, dim))
    for _ in range(12):
        best_n = cur
        best_o = objs[cur]
        for b in range(n_qubits):
            cand = cur ^ (1 << b)
            if objs[cand] > best_o:
                best_o = objs[cand]
                best_n = cand
        if best_n == cur:
            break
        cur = best_n
    greedy_idx = cur

    def decode_state(s: int) -> List[Dict[str, str]]:
        return [
            {
                "lever": spec["levers"][i][1],
                "bit": str((s >> (n_qubits - 1 - i)) & 1),
                "setting": spec["levers"][i][3] if ((s >> (n_qubits - 1 - i)) & 1) else spec["levers"][i][2],
            }
            for i in range(n_qubits)
        ]

    histogram = [
        {
            "bitstring": format(int(i), "06b"),
            "prob": round(float(probs[i]), 4),
            "yield_val": round(float(yields[i]), 3),
            "cost": round(float(costs[i]), 3),
            "objective": round(float(objs[i]), 3),
        }
        for i in top_idx
    ]
    qaoa_best_idx = int(top_idx[0])

    return {
        "lab_id": "chembio.track_c.bioprocess_qaoa",
        "execution_mode": "FASTAPI_QAOA_STATEVECTOR",
        "browser_fallback": False,
        "preset": key,
        "preset_label": spec["label"],
        "n_qubits": n_qubits,
        "p_layers": p_layers,
        "cost_penalty": cost_penalty,
        "seed": seed,
        "optimal_exhaustive": {
            "bitstring": format(opt_idx, "06b"),
            "yield_val": round(float(yields[opt_idx]), 3),
            "cost": round(float(costs[opt_idx]), 3),
            "objective": round(float(objs[opt_idx]), 3),
            "recipe": decode_state(opt_idx),
        },
        "qaoa_result": {
            "best_bitstring": format(qaoa_best_idx, "06b"),
            "best_objective": round(float(objs[qaoa_best_idx]), 3),
            "expected_objective": round(float(-qaoa["expected_energy"]), 3),
            "opt_probability": round(float(probs[opt_idx]), 4),
            "approx_ratio": round(float((-qaoa["expected_energy"]) / max(1e-6, objs[opt_idx])), 4),
            "recipe": decode_state(qaoa_best_idx),
        },
        "greedy_baseline": {
            "bitstring": format(greedy_idx, "06b"),
            "objective": round(float(objs[greedy_idx]), 3),
            "yield_val": round(float(yields[greedy_idx]), 3),
            "cost": round(float(costs[greedy_idx]), 3),
        },
        "qaoa_trace": [{"step": pt["step"], "objective": round(-pt["energy"], 3)} for pt in qaoa["trace"]],
        "histogram": histogram,
        "qasm_export": _export_qaoa_qasm(n_qubits, qaoa["gammas"], qaoa["betas"], f"Bioprocess QAOA ({spec['label']})"),
        "formulas": [
            "max_x  Yield(x) − λ_cost · Cost(x),   Yield(x) = Y₀ + Σ w_i x_i + Σ J_{ij} x_i x_j",
            "QAOA Cost: H_C = −[Yield(x) − λ_cost · Cost(x)]  (6 qubits = 64 recipes)",
        ],
        "attribution": "6-qubit Bioprocess Yield QAOA vs Exhaustive Grid & Greedy Baseline (Alpha Paradox Track C.2).",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
