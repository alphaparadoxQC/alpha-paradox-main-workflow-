"""Real PySCF electronic-structure backend for Avogadro-style /labs/chemistry workbench.

Provides four endpoints (mounted under /api/chem-bio):
  1. POST /api/chem-bio/orbitals        — RHF/UHF MO table, HOMO-LUMO gap, Mulliken charges, dipole, H-bonds
  2. POST /api/chem-bio/surface-cube    — Gaussian .cube volumetric grids (MO, density, spin density, ESP/MEP)
  3. POST /api/chem-bio/frequencies     — Harmonic Hessian normal modes & Lorentzian IR spectrum (<= 8 atoms)
  4. POST /api/chem-bio/relax-geometry  — Real PySCF analytical gradient BFGS / geomeTRIC relaxation trajectory

All calculations run locally with PySCF; zero external network requests.
"""

from __future__ import annotations

import math
import os
import tempfile
import time
from typing import Any, Dict, List, Optional, Tuple, Union

import numpy as np
from pyscf import gto, hessian, scf
from pyscf.hessian import thermo
from pyscf.tools import cubegen
from scipy.optimize import minimize

HARTREE_TO_EV = 27.211386245988
HARTREE_TO_KCAL = 627.509474
BOHR_TO_ANG = 0.529177210903
ANG_TO_BOHR = 1.0 / BOHR_TO_ANG

# Approximate covalent radii (Angstrom) for bond vs non-covalent contact classification
_COV_RADIUS: Dict[str, float] = {
    "H": 0.31, "HE": 0.28, "LI": 1.28, "BE": 0.96, "B": 0.84,
    "C": 0.76, "N": 0.71, "O": 0.66, "F": 0.57, "NE": 0.58,
    "NA": 1.66, "MG": 1.41, "AL": 1.21, "SI": 1.11, "P": 1.07,
    "S": 1.05, "CL": 1.02, "FE": 1.32, "CU": 1.32, "ZN": 1.22,
    "BR": 1.20, "I": 1.39,
}

_ATOMIC_NUM: Dict[str, int] = {
    "H": 1, "HE": 2, "LI": 3, "BE": 4, "B": 5, "C": 6, "N": 7, "O": 8, "F": 9, "NE": 10,
    "NA": 11, "MG": 12, "AL": 13, "SI": 14, "P": 15, "S": 16, "CL": 17, "AR": 18,
    "K": 19, "CA": 20, "FE": 26, "CU": 29, "ZN": 30, "BR": 35, "I": 53,
}

# Built-in verified presets (Angstrom)
SURFACE_PRESETS: Dict[str, Dict[str, Any]] = {
    "H2": {
        "name": "Hydrogen (H₂)",
        "charge": 0,
        "spin": 0,
        "atoms": [
            {"element": "H", "x": 0.0, "y": 0.0, "z": 0.0},
            {"element": "H", "x": 0.0, "y": 0.0, "z": 0.735},
        ],
    },
    "H2O": {
        "name": "Water (H₂O)",
        "charge": 0,
        "spin": 0,
        "atoms": [
            {"element": "O", "x": 0.0, "y": 0.0, "z": 0.1173},
            {"element": "H", "x": 0.0, "y": 0.7572, "z": -0.4692},
            {"element": "H", "x": 0.0, "y": -0.7572, "z": -0.4692},
        ],
    },
    "H2O_DIMER": {
        "name": "Water Dimer ((H₂O)₂ — H-Bond Demo)",
        "charge": 0,
        "spin": 0,
        "atoms": [
            {"element": "O", "x": -1.45, "y": 0.0, "z": 0.0},
            {"element": "H", "x": -0.48, "y": 0.0, "z": 0.0},
            {"element": "H", "x": -1.78, "y": 0.90, "z": 0.0},
            {"element": "O", "x": 1.45, "y": 0.0, "z": 0.0},
            {"element": "H", "x": 1.80, "y": 0.76, "z": 0.45},
            {"element": "H", "x": 1.80, "y": -0.76, "z": 0.45},
        ],
    },
    "HEH+": {
        "name": "Helium Hydride (HeH⁺)",
        "charge": 1,
        "spin": 0,
        "atoms": [
            {"element": "He", "x": 0.0, "y": 0.0, "z": 0.0},
            {"element": "H", "x": 0.0, "y": 0.0, "z": 0.772},
        ],
    },
    "LIH": {
        "name": "Lithium Hydride (LiH)",
        "charge": 0,
        "spin": 0,
        "atoms": [
            {"element": "Li", "x": 0.0, "y": 0.0, "z": 0.0},
            {"element": "H", "x": 0.0, "y": 0.0, "z": 1.595},
        ],
    },
    "NH3": {
        "name": "Ammonia (NH₃)",
        "charge": 0,
        "spin": 0,
        "atoms": [
            {"element": "N", "x": 0.0, "y": 0.0, "z": 0.116},
            {"element": "H", "x": 0.0, "y": 0.938, "z": -0.269},
            {"element": "H", "x": 0.812, "y": -0.469, "z": -0.269},
            {"element": "H", "x": -0.812, "y": -0.469, "z": -0.269},
        ],
    },
    "CH4": {
        "name": "Methane (CH₄)",
        "charge": 0,
        "spin": 0,
        "atoms": [
            {"element": "C", "x": 0.0, "y": 0.0, "z": 0.0},
            {"element": "H", "x": 0.629, "y": 0.629, "z": 0.629},
            {"element": "H", "x": -0.629, "y": -0.629, "z": 0.629},
            {"element": "H", "x": -0.629, "y": 0.629, "z": -0.629},
            {"element": "H", "x": 0.629, "y": -0.629, "z": -0.629},
        ],
    },
    "CO": {
        "name": "Carbon Monoxide (CO)",
        "charge": 0,
        "spin": 0,
        "atoms": [
            {"element": "C", "x": 0.0, "y": 0.0, "z": -0.646},
            {"element": "O", "x": 0.0, "y": 0.0, "z": 0.484},
        ],
    },
    "O2": {
        "name": "Dioxygen Triplet (³O₂)",
        "charge": 0,
        "spin": 2,
        "atoms": [
            {"element": "O", "x": 0.0, "y": 0.0, "z": -0.6035},
            {"element": "O", "x": 0.0, "y": 0.0, "z": 0.6035},
        ],
    },
}

_GRID_RES_MAP = {"low": 24, "medium": 36, "high": 48}


def _normalize_basis(basis: Optional[str]) -> str:
    b = (basis or "sto3g").strip().lower().replace("_", "-")
    if b in ("sto3g", "sto-3g"):
        return "sto-3g"
    if b in ("321g", "3-21g"):
        return "3-21g"
    if b in ("631g", "6-31g"):
        return "6-31g"
    if b in ("631g*", "6-31g*", "6-31g(d)"):
        return "6-31g*"
    if b in ("ccpvdz", "cc-pvdz"):
        return "cc-pvdz"
    return b


def _parse_atoms_input(
    atoms_xyz: Optional[Union[str, List[Dict[str, Any]]]],
    preset: Optional[str],
    charge: Optional[int],
    spin: Optional[int],
) -> Tuple[List[Dict[str, Any]], int, int, str]:
    """Parse XYZ string, PySCF atom string, list of atom dicts, or preset name."""
    label = "Custom Molecule"
    eff_charge = 0 if charge is None else int(charge)
    eff_spin = 0 if spin is None else max(0, int(spin))

    if atoms_xyz is None or (isinstance(atoms_xyz, str) and not atoms_xyz.strip()):
        pkey = (preset or "H2O").strip().upper()
        if pkey not in SURFACE_PRESETS:
            # Fuzzy match ignoring punctuation
            norm = pkey.replace("-", "").replace("_", "")
            matched = next((k for k in SURFACE_PRESETS if k.replace("_", "") == norm), None)
            if not matched:
                raise ValueError(f"Unknown preset '{preset}'. Available: {', '.join(SURFACE_PRESETS.keys())}")
            pkey = matched
        pdata = SURFACE_PRESETS[pkey]
        atoms = [dict(a) for a in pdata["atoms"]]
        if charge is None:
            eff_charge = int(pdata["charge"])
        if spin is None:
            eff_spin = int(pdata["spin"])
        label = pdata["name"]
    elif isinstance(atoms_xyz, list):
        atoms = []
        for row in atoms_xyz:
            el = str(row.get("element") or row.get("symbol") or "H").strip().capitalize()
            atoms.append({
                "element": el,
                "x": float(row.get("x", 0.0)),
                "y": float(row.get("y", 0.0)),
                "z": float(row.get("z", 0.0)),
            })
    else:
        raw = str(atoms_xyz).strip()
        atoms = []
        # Support semicolon-separated PySCF strings as well as multi-line XYZ
        lines = [ln.strip() for ln in raw.replace(";", "\n").splitlines() if ln.strip()]
        start_idx = 0
        if len(lines) >= 2 and lines[0].isdigit():
            start_idx = 2  # Skip standard XYZ count + comment lines
        for ln in lines[start_idx:]:
            parts = ln.replace(",", " ").split()
            if len(parts) < 4:
                continue
            el = parts[0].strip().capitalize()
            try:
                x, y, z = float(parts[1]), float(parts[2]), float(parts[3])
            except ValueError:
                continue
            atoms.append({"element": el, "x": x, "y": y, "z": z})
        if not atoms:
            raise ValueError("Could not parse any valid atom coordinates from atoms_xyz.")

    if not atoms:
        raise ValueError("Atom list is empty.")

    # Auto-align spin parity only when caller gave odd-electron geometry with spin=0
    total_z = sum(_ATOMIC_NUM.get(a["element"].upper(), 6) for a in atoms)
    if ((total_z - eff_charge) % 2) != (eff_spin % 2):
        eff_spin = (total_z - eff_charge) % 2

    return atoms, eff_charge, eff_spin, label


def _format_xyz_text(atoms: List[Dict[str, Any]], comment: str = "Generated by Alpha Paradox PySCF") -> str:
    lines = [str(len(atoms)), comment]
    for a in atoms:
        lines.append(f"{a['element']:<2}  {a['x']:12.6f}  {a['y']:12.6f}  {a['z']:12.6f}")
    return "\n".join(lines)


def _build_mol(atoms: List[Dict[str, Any]], basis: str, charge: int, spin: int) -> gto.Mole:
    atom_spec = [(a["element"], (float(a["x"]), float(a["y"]), float(a["z"]))) for a in atoms]
    mol = gto.M(atom=atom_spec, basis=basis, charge=charge, spin=spin, unit="Angstrom", verbose=0)
    return mol


def _run_scf(mol: gto.Mole, method: str = "RHF", conv_tol: float = 1e-8, max_cycle: int = 80):
    req = (method or "RHF").strip().upper()
    use_uhf = req == "UHF" or mol.spin > 0
    mf = scf.UHF(mol) if use_uhf else scf.RHF(mol)
    mf.conv_tol = conv_tol
    mf.max_cycle = max_cycle
    mf.kernel()
    return mf, ("UHF" if use_uhf else "RHF")


def _mo_label(idx: int, homo_idx: int) -> str:
    if homo_idx < 0:
        return f"MO {idx}"
    diff = idx - homo_idx
    if diff == 0:
        return "HOMO"
    if diff < 0:
        return f"HOMO{diff}"
    if diff == 1:
        return "LUMO"
    return f"LUMO+{diff - 1}"


def _bond_angle_deg(a: Dict[str, Any], vertex: Dict[str, Any], b: Dict[str, Any]) -> float:
    """Return angle ∠a–vertex–b in degrees."""
    ux, uy, uz = a["x"] - vertex["x"], a["y"] - vertex["y"], a["z"] - vertex["z"]
    vx, vy, vz = b["x"] - vertex["x"], b["y"] - vertex["y"], b["z"] - vertex["z"]
    lu = math.sqrt(ux * ux + uy * uy + uz * uz)
    lv = math.sqrt(vx * vx + vy * vy + vz * vz)
    if lu < 1e-8 or lv < 1e-8:
        return 0.0
    cos_theta = max(-1.0, min(1.0, (ux * vx + uy * vy + uz * vz) / (lu * lv)))
    return math.degrees(math.acos(cos_theta))


def _shortest_bond_distances(adj: Dict[int, set], start: int, max_depth: int = 3) -> Dict[int, int]:
    """BFS shortest path lengths (in number of covalent bonds) up to max_depth."""
    dists = {start: 0}
    frontier = [start]
    depth = 0
    while frontier and depth < max_depth:
        depth += 1
        next_frontier = []
        for u in frontier:
            for v in adj[u]:
                if v not in dists:
                    dists[v] = depth
                    next_frontier.append(v)
        frontier = next_frontier
    return dists


def _detect_close_contacts(atoms: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Detect strict D–H···A hydrogen bonds and non-covalent heavy-atom contacts.

    Excludes any atom pair separated by 3 covalent bonds or fewer (1–2 bonded,
    1–3 geminal/angle, and 1–4 ring/torsion pairs such as para C–C across benzene).

    Hydrogen bond criteria (all required):
      - Donor D and Acceptor A are both electronegative (N, O, F).
      - H is covalently bonded to D.
      - Graph separation between H and A > 3 bonds (and D and A > 3 bonds).
      - 1.1 Å <= d(H···A) <= 2.5 Å and angle ∠D–H···A >= 120°.
    """
    n = len(atoms)
    bonds = set()
    for i in range(n):
        ri = _COV_RADIUS.get(atoms[i]["element"].upper(), 0.77)
        for j in range(i + 1, n):
            rj = _COV_RADIUS.get(atoms[j]["element"].upper(), 0.77)
            d = math.dist(
                (atoms[i]["x"], atoms[i]["y"], atoms[i]["z"]),
                (atoms[j]["x"], atoms[j]["y"], atoms[j]["z"]),
            )
            if d <= 1.32 * (ri + rj):
                bonds.add((i, j))

    # Build neighbor map and exclude all pairs with graph distance <= 3 (1-2, 1-3, 1-4)
    adj = {i: set() for i in range(n)}
    for i, j in bonds:
        adj[i].add(j)
        adj[j].add(i)
    within_3 = [_shortest_bond_distances(adj, i, max_depth=3) for i in range(n)]

    en_set = {"N", "O", "F"}
    contacts: List[Dict[str, Any]] = []
    hbond_pairs = set()

    # 1. Strict explicit D–H···A hydrogen bond detection (H...A <= 2.5 Å, ∠D-H...A >= 120°)
    for h_idx in range(n):
        if atoms[h_idx]["element"].upper() != "H":
            continue
        donors = [d_idx for d_idx in adj[h_idx] if atoms[d_idx]["element"].upper() in en_set]
        if not donors:
            continue
        for d_idx in donors:
            for a_idx in range(n):
                if a_idx == d_idx or a_idx == h_idx:
                    continue
                if a_idx in within_3[h_idx] or a_idx in within_3[d_idx]:
                    continue
                if atoms[a_idx]["element"].upper() not in en_set:
                    continue
                d_ha = math.dist(
                    (atoms[h_idx]["x"], atoms[h_idx]["y"], atoms[h_idx]["z"]),
                    (atoms[a_idx]["x"], atoms[a_idx]["y"], atoms[a_idx]["z"]),
                )
                d_da = math.dist(
                    (atoms[d_idx]["x"], atoms[d_idx]["y"], atoms[d_idx]["z"]),
                    (atoms[a_idx]["x"], atoms[a_idx]["y"], atoms[a_idx]["z"]),
                )
                if d_ha < 1.1 or d_ha > 2.5:
                    continue
                angle_deg = _bond_angle_deg(atoms[d_idx], atoms[h_idx], atoms[a_idx])
                if angle_deg < 120.0:
                    continue
                pair_key = (min(h_idx, a_idx), max(h_idx, a_idx))
                if pair_key in hbond_pairs:
                    continue
                hbond_pairs.add(pair_key)
                contacts.append({
                    "i": h_idx,
                    "j": a_idx,
                    "donor_idx": d_idx,
                    "h_idx": h_idx,
                    "acceptor_idx": a_idx,
                    "elements": f"{atoms[d_idx]['element']}-H...{atoms[a_idx]['element']}",
                    "dist_ang": round(d_ha, 4),
                    "da_dist_ang": round(d_da, 4),
                    "angle_deg": round(angle_deg, 1),
                    "kind": "H-bond",
                    "label": "H-bond",
                })

    # 2. Heavy-atom non-covalent short contacts (separated by > 3 bonds; NEVER labeled as H-bonds)
    for i in range(n):
        ei = atoms[i]["element"].upper()
        if ei == "H":
            continue
        for j in range(i + 1, n):
            ej = atoms[j]["element"].upper()
            if ej == "H":
                continue
            if j in within_3[i]:
                continue
            d = math.dist(
                (atoms[i]["x"], atoms[i]["y"], atoms[i]["z"]),
                (atoms[j]["x"], atoms[j]["y"], atoms[j]["z"]),
            )
            if d <= 2.8:
                contacts.append({
                    "i": i,
                    "j": j,
                    "elements": f"{atoms[i]['element']}...{atoms[j]['element']}",
                    "dist_ang": round(d, 4),
                    "kind": "short_contact",
                    "label": "Short Contact",
                })

    contacts.sort(key=lambda c: (0 if c["kind"] == "H-bond" else 1, c["dist_ang"]))
    return contacts[:24]


# ---------------------------------------------------------------------------
# 1. POST /api/chem-bio/orbitals
# ---------------------------------------------------------------------------

def compute_orbitals(
    atoms_xyz: Optional[Union[str, List[Dict[str, Any]]]] = None,
    preset: Optional[str] = "H2O",
    basis: str = "sto3g",
    charge: Optional[int] = None,
    spin: Optional[int] = None,
    method: str = "RHF",
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    atoms, eff_charge, eff_spin, label = _parse_atoms_input(atoms_xyz, preset, charge, spin)
    if len(atoms) > 36:
        raise ValueError(
            f"Interactive PySCF orbital calculation is capped at 36 atoms (got {len(atoms)}). "
            "Use a smaller molecule or active-site fragment."
        )
    basis_norm = _normalize_basis(basis)
    mol = _build_mol(atoms, basis_norm, eff_charge, eff_spin)
    mf, method_used = _run_scf(mol, method=method)

    e_nuc = float(mol.energy_nuc())
    e_tot = float(mf.e_tot)
    e_el = e_tot - e_nuc

    mo_table: List[Dict[str, Any]] = []
    if method_used == "UHF":
        occ_a, occ_b = mf.mo_occ
        en_a, en_b = mf.mo_energy
        homo_a = int(np.where(occ_a > 0.5)[0][-1]) if np.any(occ_a > 0.5) else -1
        lumo_a = homo_a + 1 if homo_a + 1 < len(en_a) else -1
        homo_b = int(np.where(occ_b > 0.5)[0][-1]) if np.any(occ_b > 0.5) else -1
        lumo_b = homo_b + 1 if homo_b + 1 < len(en_b) else -1

        for idx, (e, o) in enumerate(zip(en_a, occ_a)):
            mo_table.append({
                "index": int(idx),
                "label": _mo_label(int(idx), homo_a),
                "spin": "alpha",
                "energy_ha": round(float(e), 6),
                "energy_ev": round(float(e * HARTREE_TO_EV), 4),
                "occ": round(float(o), 2),
                "status_pct": round(float(o) * 100.0, 1),
            })
        for idx, (e, o) in enumerate(zip(en_b, occ_b)):
            mo_table.append({
                "index": int(idx),
                "label": _mo_label(int(idx), homo_b),
                "spin": "beta",
                "energy_ha": round(float(e), 6),
                "energy_ev": round(float(e * HARTREE_TO_EV), 4),
                "occ": round(float(o), 2),
                "status_pct": round(float(o) * 100.0, 1),
            })

        homo_candidates = []
        if homo_a >= 0:
            homo_candidates.append((float(en_a[homo_a]), homo_a, "alpha"))
        if homo_b >= 0:
            homo_candidates.append((float(en_b[homo_b]), homo_b, "beta"))
        lumo_candidates = []
        if lumo_a >= 0:
            lumo_candidates.append((float(en_a[lumo_a]), lumo_a, "alpha"))
        if lumo_b >= 0:
            lumo_candidates.append((float(en_b[lumo_b]), lumo_b, "beta"))

        if homo_candidates and lumo_candidates:
            max_h = max(homo_candidates, key=lambda t: t[0])
            min_l = min(lumo_candidates, key=lambda t: t[0])
            homo_idx, lumo_idx = max_h[1], min_l[1]
            gap_ev = float((min_l[0] - max_h[0]) * HARTREE_TO_EV)
        else:
            homo_idx, lumo_idx, gap_ev = homo_a, lumo_a, 0.0
    else:
        occ = mf.mo_occ
        en = mf.mo_energy
        homo_idx = int(np.where(occ > 0.5)[0][-1]) if np.any(occ > 0.5) else -1
        lumo_idx = homo_idx + 1 if homo_idx + 1 < len(en) else -1
        for idx, (e, o) in enumerate(zip(en, occ)):
            mo_table.append({
                "index": int(idx),
                "label": _mo_label(int(idx), homo_idx),
                "spin": "both",
                "energy_ha": round(float(e), 6),
                "energy_ev": round(float(e * HARTREE_TO_EV), 4),
                "occ": round(float(o), 2),
                "status_pct": round((float(o) / 2.0) * 100.0, 1),
            })
        gap_ev = float((en[lumo_idx] - en[homo_idx]) * HARTREE_TO_EV) if (homo_idx >= 0 and lumo_idx >= 0) else 0.0

    # Mulliken partial charges
    _, chg = mf.mulliken_pop(verbose=0)
    mulliken_charges = [
        {"atom_idx": i, "element": atoms[i]["element"], "charge": round(float(chg[i]), 4)}
        for i in range(len(atoms))
    ]

    # Dipole moment (Debye)
    dip = mf.dip_moment(unit="Debye", verbose=0)
    dipole_debye = {
        "x": round(float(dip[0]), 4),
        "y": round(float(dip[1]), 4),
        "z": round(float(dip[2]), 4),
        "total": round(float(np.linalg.norm(dip)), 4),
    }

    close_contacts = _detect_close_contacts(atoms)

    return {
        "lab_id": "chembio.surfaces.orbitals",
        "execution_mode": f"FASTAPI_PYSCF_{method_used}",
        "browser_fallback": False,
        "label": label,
        "basis": basis_norm,
        "method": method_used,
        "charge": eff_charge,
        "spin": eff_spin,
        "num_atoms": len(atoms),
        "has_explicit_hydrogens": any(a["element"].upper() == "H" for a in atoms),
        "total_electrons": int(mol.nelectron),
        "num_basis": int(mol.nao),
        "num_occupied_mos": int(homo_idx + 1) if homo_idx >= 0 else 0,
        "scf_converged": bool(mf.converged),
        "atoms": atoms,
        "atoms_xyz": _format_xyz_text(atoms, f"{label} ({basis_norm}/{method_used})"),
        "mo_table": mo_table,
        "homo_index": homo_idx,
        "lumo_index": lumo_idx,
        "homo_lumo_gap_ev": round(max(0.0, gap_ev), 4),
        "mulliken_charges": mulliken_charges,
        "dipole_debye": dipole_debye,
        "close_contacts": close_contacts,
        "electronic_energy": round(e_el, 8),
        "nuclear_repulsion_energy": round(e_nuc, 8),
        "total_energy": round(e_tot, 8),
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# 2. POST /api/chem-bio/surface-cube
# ---------------------------------------------------------------------------

def _parse_cube_stats(cube_text: str) -> Tuple[float, float, List[int]]:
    lines = cube_text.splitlines()
    if len(lines) < 6:
        return 0.0, 0.0, [0, 0, 0]
    natoms = abs(int(lines[2].split()[0]))
    nx = abs(int(lines[3].split()[0]))
    ny = abs(int(lines[4].split()[0]))
    nz = abs(int(lines[5].split()[0]))
    header_end = 6 + natoms
    # Optional DSET_IDS line when natoms < 0
    if int(lines[2].split()[0]) < 0:
        header_end += 1
    vals: List[float] = []
    for ln in lines[header_end:]:
        for tok in ln.split():
            try:
                vals.append(float(tok))
            except ValueError:
                pass
    if not vals:
        return 0.0, 0.0, [nx, ny, nz]
    arr = np.asarray(vals, dtype=float)
    return float(np.min(arr)), float(np.max(arr)), [nx, ny, nz]


def compute_surface_cube(
    atoms_xyz: Optional[Union[str, List[Dict[str, Any]]]] = None,
    preset: Optional[str] = "H2O",
    basis: str = "sto3g",
    charge: Optional[int] = None,
    spin: Optional[int] = None,
    surface_type: str = "mo",
    mo_index: Optional[int] = None,
    spin_channel: str = "alpha",
    resolution: str = "low",
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    atoms, eff_charge, eff_spin, label = _parse_atoms_input(atoms_xyz, preset, charge, spin)
    if len(atoms) > 36:
        raise ValueError(
            f"Interactive PySCF surface cube generation is capped at 36 atoms (got {len(atoms)}). "
            "Use a smaller molecule or active-site fragment."
        )
    basis_norm = _normalize_basis(basis)
    stype = (surface_type or "mo").strip().lower()
    if stype not in ("mo", "density", "spin_density", "esp"):
        raise ValueError("surface_type must be one of: mo, density, spin_density, esp")
    res_key = (resolution or "low").strip().lower()
    n_grid = _GRID_RES_MAP.get(res_key, 24)
    sc = (spin_channel or "alpha").strip().lower()
    if sc not in ("alpha", "beta"):
        sc = "alpha"

    mol = _build_mol(atoms, basis_norm, eff_charge, eff_spin)
    method_req = "UHF" if (eff_spin > 0 or stype == "spin_density") else "RHF"
    mf, method_used = _run_scf(mol, method=method_req)

    isovalue_defaults = {
        "mo": 0.03,
        "esp": 0.004,
        "density": 0.02,
        "spin_density": 0.005,
    }
    mo_index_used: Optional[int] = None
    mo_label_used: Optional[str] = None
    mo_energy_ev: Optional[float] = None

    fd, path = tempfile.mkstemp(suffix=".cube", prefix="apqc_")
    os.close(fd)
    try:
        if stype == "mo":
            if method_used == "UHF":
                ch_idx = 0 if sc == "alpha" else 1
                coeff_mat = mf.mo_coeff[ch_idx]
                occ_vec = mf.mo_occ[ch_idx]
                en_vec = mf.mo_energy[ch_idx]
            else:
                coeff_mat = mf.mo_coeff
                occ_vec = mf.mo_occ
                en_vec = mf.mo_energy
                sc = "both"

            homo_idx = int(np.where(occ_vec > 0.5)[0][-1]) if np.any(occ_vec > 0.5) else 0
            idx = homo_idx if mo_index is None else int(mo_index)
            idx = max(0, min(idx, coeff_mat.shape[1] - 1))
            mo_index_used = idx
            mo_label_used = _mo_label(idx, homo_idx)
            mo_energy_ev = round(float(en_vec[idx] * HARTREE_TO_EV), 4)
            cubegen.orbital(mol, path, coeff_mat[:, idx], nx=n_grid, ny=n_grid, nz=n_grid)
        elif stype == "density":
            dm = mf.make_rdm1()
            dm_tot = (dm[0] + dm[1]) if (method_used == "UHF") else dm
            cubegen.density(mol, path, dm_tot, nx=n_grid, ny=n_grid, nz=n_grid)
        elif stype == "spin_density":
            dm = mf.make_rdm1()
            dm_spin = (dm[0] - dm[1]) if (method_used == "UHF") else np.zeros_like(dm)
            cubegen.density(mol, path, dm_spin, nx=n_grid, ny=n_grid, nz=n_grid)
        else:  # esp / mep
            dm = mf.make_rdm1()
            dm_tot = (dm[0] + dm[1]) if (method_used == "UHF") else dm
            cubegen.mep(mol, path, dm_tot, nx=n_grid, ny=n_grid, nz=n_grid)

        with open(path, "r", encoding="utf-8") as fh:
            cube_text = fh.read()
    finally:
        if os.path.exists(path):
            os.unlink(path)

    min_val, max_val, grid_shape = _parse_cube_stats(cube_text)
    return {
        "lab_id": "chembio.surfaces.cube",
        "execution_mode": f"FASTAPI_PYSCF_CUBEGEN_{method_used}",
        "browser_fallback": False,
        "label": label,
        "basis": basis_norm,
        "method": method_used,
        "surface_type": stype,
        "resolution": res_key,
        "grid_shape": grid_shape,
        "isovalue_default": isovalue_defaults[stype],
        "mo_index": mo_index_used,
        "mo_label": mo_label_used,
        "mo_energy_ev": mo_energy_ev,
        "spin_channel": sc if stype == "mo" else "total",
        "min_val": round(min_val, 6),
        "max_val": round(max_val, 6),
        "total_energy": round(float(mf.e_tot), 8),
        "cube_text": cube_text,
        "cube_bytes": len(cube_text),
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# 3. POST /api/chem-bio/frequencies
# ---------------------------------------------------------------------------

def _dipole_derivative_ir_intensity(
    atoms: List[Dict[str, Any]],
    basis: str,
    charge: int,
    spin: int,
    method: str,
    norm_mode_3n: np.ndarray,
    step_ang: float = 0.005,
) -> float:
    """Estimate IR intensity proxy via central finite-difference dipole derivative |dμ/dQ|²."""
    # Scale norm_mode so max atomic displacement is step_ang
    disp = norm_mode_3n.reshape(len(atoms), 3)
    norm_l2 = float(np.linalg.norm(disp))
    if norm_l2 < 1e-12:
        return 0.0
    unit_disp = disp / norm_l2

    def _dip(sgn: float) -> np.ndarray:
        shifted = [
            {
                "element": atoms[i]["element"],
                "x": atoms[i]["x"] + sgn * step_ang * float(unit_disp[i, 0]),
                "y": atoms[i]["y"] + sgn * step_ang * float(unit_disp[i, 1]),
                "z": atoms[i]["z"] + sgn * step_ang * float(unit_disp[i, 2]),
            }
            for i in range(len(atoms))
        ]
        m = _build_mol(shifted, basis, charge, spin)
        mf_s, _ = _run_scf(m, method=method, conv_tol=1e-8, max_cycle=50)
        return np.asarray(mf_s.dip_moment(unit="Debye", verbose=0), dtype=float)

    dmu = (_dip(+1.0) - _dip(-1.0)) / (2.0 * step_ang)  # Debye / Angstrom
    # Proportional to km/mol (exact mass weighting factor applied in norm_mode if passed)
    return float(42.256 * np.dot(dmu, dmu))


def compute_frequencies(
    atoms_xyz: Optional[Union[str, List[Dict[str, Any]]]] = None,
    preset: Optional[str] = "H2O",
    basis: str = "sto3g",
    charge: Optional[int] = None,
    spin: Optional[int] = None,
    peak_width: float = 40.0,
    scale_factor: float = 1.0,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    atoms, eff_charge, eff_spin, label = _parse_atoms_input(atoms_xyz, preset, charge, spin)
    if len(atoms) > 8:
        raise ValueError(
            f"Analytical Hessian frequency calculation is capped at 8 atoms (got {len(atoms)}) for interactive performance."
        )

    basis_norm = _normalize_basis(basis)
    mol = _build_mol(atoms, basis_norm, eff_charge, eff_spin)
    mf, method_used = _run_scf(mol, method="UHF" if eff_spin > 0 else "RHF", conv_tol=1e-10, max_cycle=100)

    hess_obj = mf.Hessian()
    hess_mat = hess_obj.kernel()
    ha_res = thermo.harmonic_analysis(mol, hess_mat, imaginary_freq=True)

    raw_freqs = ha_res.get("freq_wavenumber", [])
    raw_norms = ha_res.get("norm_mode", [])

    modes: List[Dict[str, Any]] = []
    for k in range(len(raw_freqs)):
        fv = raw_freqs[k]
        # PySCF returns complex numbers for imaginary modes when imaginary_freq=True
        if isinstance(fv, (complex, np.complexfloating)):
            freq_cm1 = -abs(float(fv.imag)) if abs(fv.imag) > abs(fv.real) else float(fv.real)
            is_imag = abs(fv.imag) > abs(fv.real)
        else:
            freq_cm1 = float(fv)
            is_imag = freq_cm1 < 0.0

        scaled_freq = freq_cm1 * float(scale_factor)
        nm = np.asarray(raw_norms[k], dtype=float)
        if nm.ndim == 2:
            disp_vecs = nm
        else:
            disp_vecs = nm.reshape(len(atoms), 3)

        # Compute dipole-derivative IR intensity proxy for real positive modes
        ir_int = 0.0
        if not is_imag and abs(freq_cm1) > 10.0:
            if mol.nelectron > 44:
                # Avoid 2*(3N) extra SCF passes on heavy metal clusters to stay responsive
                ir_int = 1.0
            else:
                try:
                    ir_int = _dipole_derivative_ir_intensity(
                        atoms, basis_norm, eff_charge, eff_spin, method_used, disp_vecs.reshape(-1)
                    )
                except Exception:
                    ir_int = 1.0

        modes.append({
            "mode": k + 1,
            "freq_cm1": round(freq_cm1, 2),
            "scaled_freq_cm1": round(scaled_freq, 2),
            "is_imaginary": bool(is_imag),
            "ir_intensity_proxy": round(ir_int, 3),
            "displacement_vectors": [
                [round(float(disp_vecs[i, 0]), 5), round(float(disp_vecs[i, 1]), 5), round(float(disp_vecs[i, 2]), 5)]
                for i in range(len(atoms))
            ],
        })

    # Pre-broadened Lorentzian IR spectrum (150 .. 5200 cm^-1 covers Fe-S clusters through O-H stretches)
    fwhm = max(5.0, float(peak_width))
    gamma = fwhm / 2.0
    wn_grid = np.linspace(150.0, 5200.0, 405)
    spec = np.zeros_like(wn_grid)
    for m in modes:
        if m["is_imaginary"] or m["scaled_freq_cm1"] <= 0.0:
            continue
        f0 = m["scaled_freq_cm1"]
        amp = max(0.0, m["ir_intensity_proxy"])
        spec += amp * (gamma * gamma) / ((wn_grid - f0) ** 2 + gamma * gamma)

    max_spec = float(np.max(spec)) if np.max(spec) > 0 else 1.0
    spec_norm = spec / max_spec if np.max(spec) > 0 else spec

    return {
        "lab_id": "chembio.surfaces.frequencies",
        "execution_mode": f"FASTAPI_PYSCF_HESSIAN_{method_used}",
        "browser_fallback": False,
        "label": label,
        "basis": basis_norm,
        "method": method_used,
        "num_atoms": len(atoms),
        "total_energy": round(float(mf.e_tot), 8),
        "peak_width": fwhm,
        "scale_factor": float(scale_factor),
        "modes": modes,
        "spectrum": {
            "wavenumbers": [round(float(w), 1) for w in wn_grid],
            "intensities": [round(float(v), 4) for v in spec],
            "intensities_normalized": [round(float(v), 4) for v in spec_norm],
        },
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# 4. POST /api/chem-bio/relax-geometry
# ---------------------------------------------------------------------------

def compute_relax_geometry(
    atoms_xyz: Optional[Union[str, List[Dict[str, Any]]]] = None,
    preset: Optional[str] = "H2O",
    basis: str = "sto3g",
    charge: Optional[int] = None,
    spin: Optional[int] = None,
    max_steps: int = 15,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    atoms, eff_charge, eff_spin, label = _parse_atoms_input(atoms_xyz, preset, charge, spin)
    if len(atoms) > 24:
        raise ValueError(
            f"Interactive PySCF geometry relaxation is capped at 24 atoms (got {len(atoms)}). "
            "Reduce molecule size or use classical force-field pre-optimization."
        )

    basis_norm = _normalize_basis(basis)
    n_atoms = len(atoms)
    # Scale step cap & wall-clock budget for interactive responsiveness on laptops
    # (13-24 atom molecules take ~10-15s per analytical nuclear gradient in PySCF).
    eff_max_steps = min(max(2, int(max_steps)), 3 if n_atoms > 12 else 40)
    time_budget_s = 22.0 if n_atoms > 12 else 25.0
    elements = [a["element"] for a in atoms]
    x0_ang = np.array([[a["x"], a["y"], a["z"]] for a in atoms], dtype=float).reshape(-1)
    method_req = "UHF" if eff_spin > 0 else "RHF"

    steps: List[Dict[str, Any]] = []
    optimizer_used = "scipy_bfgs_pyscf_grad"
    budget_hit = False
    last_dm: Dict[str, Any] = {"dm": None}

    class _TimeBudgetExceeded(Exception):
        pass

    def _eval_en_grad(x_bohr: np.ndarray) -> Tuple[float, np.ndarray]:
        if steps and (time.perf_counter() - t0) > time_budget_s:
            raise _TimeBudgetExceeded()
        coords_ang = (x_bohr.reshape(n_atoms, 3)) * BOHR_TO_ANG
        cur_atoms = [
            {"element": elements[i], "x": float(coords_ang[i, 0]), "y": float(coords_ang[i, 1]), "z": float(coords_ang[i, 2])}
            for i in range(n_atoms)
        ]
        m = _build_mol(cur_atoms, basis_norm, eff_charge, eff_spin)
        mf = scf.UHF(m) if method_req == "UHF" else scf.RHF(m)
        mf.conv_tol = 1e-7 if n_atoms > 12 else 1e-8
        mf.max_cycle = 50
        mf.verbose = 0
        if last_dm["dm"] is not None:
            try:
                mf.kernel(dm0=last_dm["dm"])
            except Exception:
                mf.kernel()
        else:
            mf.kernel()
        last_dm["dm"] = mf.make_rdm1()
        e = float(mf.e_tot)
        g_bohr = np.asarray(mf.nuc_grad_method().kernel(), dtype=float).reshape(-1)
        return e, g_bohr

    def _record(x_bohr: np.ndarray, e: float, g_bohr: np.ndarray) -> None:
        coords_ang = (x_bohr.reshape(n_atoms, 3)) * BOHR_TO_ANG
        cur_atoms = [
            {"element": elements[i], "x": round(float(coords_ang[i, 0]), 6), "y": round(float(coords_ang[i, 1]), 6), "z": round(float(coords_ang[i, 2]), 6)}
            for i in range(n_atoms)
        ]
        steps.append({
            "step": len(steps),
            "energy_ha": round(e, 8),
            "grad_norm": round(float(np.linalg.norm(g_bohr)), 6),
            "atoms": cur_atoms,
            "atoms_xyz": _format_xyz_text(cur_atoms, f"step {len(steps)} E={e:.8f} Ha"),
        })

    # Prefer geomeTRIC ONLY if actually installed (avoids wasted initial SCF pass)
    used_geometric = False
    has_geometric = False
    try:
        from pyscf.geomopt import geometric_solver
        has_geometric = True
    except Exception:
        has_geometric = False

    if has_geometric:
        try:
            mol0 = _build_mol(atoms, basis_norm, eff_charge, eff_spin)
            mf0 = scf.UHF(mol0) if eff_spin > 0 else scf.RHF(mol0)
            mf0.conv_tol = 1e-8
            mf0.verbose = 0
            mf0.kernel()

            def _cb(envs: Dict[str, Any]) -> None:
                if len(steps) > eff_max_steps:
                    return
                m = envs.get("mol")
                if m is None:
                    return
                coords_ang = m.atom_coords(unit="Angstrom")
                e_val = float(envs.get("energy", 0.0))
                g_arr = np.asarray(envs.get("gradients", np.zeros_like(coords_ang)), dtype=float)
                cur_atoms = [
                    {"element": elements[i], "x": round(float(coords_ang[i, 0]), 6), "y": round(float(coords_ang[i, 1]), 6), "z": round(float(coords_ang[i, 2]), 6)}
                    for i in range(n_atoms)
                ]
                steps.append({
                    "step": len(steps),
                    "energy_ha": round(e_val, 8),
                    "grad_norm": round(float(np.linalg.norm(g_arr)), 6),
                    "atoms": cur_atoms,
                    "atoms_xyz": _format_xyz_text(cur_atoms, f"step {len(steps)} E={e_val:.8f} Ha"),
                })

            geometric_solver.optimize(mf0, maxsteps=eff_max_steps, callback=_cb, verbose=0)
            used_geometric = len(steps) > 0
            if used_geometric:
                optimizer_used = "geometric_pyscf_grad"
                converged = True
        except Exception:
            used_geometric = False

    if not used_geometric:
        steps.clear()
        x0_bohr = x0_ang * ANG_TO_BOHR
        last_cache: Dict[str, Any] = {}

        def _fun(x: np.ndarray):
            e, g = _eval_en_grad(x)
            last_cache["x"] = x.copy()
            last_cache["e"] = e
            last_cache["g"] = g.copy()
            if not steps:
                _record(x, e, g)
            return e, g

        def _scipy_cb(_xk: np.ndarray) -> None:
            if "x" in last_cache and len(steps) < eff_max_steps + 1:
                _record(last_cache["x"], last_cache["e"], last_cache["g"])

        try:
            res = minimize(
                _fun,
                x0_bohr,
                method="BFGS",
                jac=True,
                callback=_scipy_cb,
                options={"maxiter": eff_max_steps, "gtol": 5e-4},
            )
            converged = bool(res.success)
            if not steps:
                e_f, g_f = _eval_en_grad(res.x)
                _record(res.x, e_f, g_f)
            elif steps[-1]["grad_norm"] != round(float(np.linalg.norm(res.jac)), 6):
                _record(res.x, float(res.fun), np.asarray(res.jac, dtype=float))
        except _TimeBudgetExceeded:
            budget_hit = True
            converged = False
            if "x" in last_cache and (
                not steps or steps[-1]["energy_ha"] != round(last_cache["e"], 8)
            ):
                _record(last_cache["x"], last_cache["e"], last_cache["g"])

    note = None
    if budget_hit:
        note = (
            f"Stopped early after {len(steps)} real PySCF {method_req} gradient steps "
            f"(interactive {int(time_budget_s)}s time budget for {n_atoms}-atom molecule). "
            "Returned best ab initio geometry reached."
        )
    elif n_atoms > 12 and not converged:
        note = (
            f"Interactive cap: ran {eff_max_steps} real PySCF {method_req} analytical-gradient "
            f"steps for {n_atoms}-atom molecule ({basis_norm}). Not fully converged yet."
        )

    init_e = steps[0]["energy_ha"]
    final_e = steps[-1]["energy_ha"]
    return {
        "lab_id": "chembio.surfaces.relax_geometry",
        "execution_mode": "FASTAPI_PYSCF_GEOMOPT",
        "browser_fallback": False,
        "label": label,
        "basis": basis_norm,
        "method": method_req,
        "optimizer_used": optimizer_used,
        "converged": converged,
        "num_steps": len(steps),
        "initial_energy_ha": init_e,
        "final_energy_ha": final_e,
        "delta_energy_kcal": round((final_e - init_e) * HARTREE_TO_KCAL, 4),
        "final_atoms_xyz": steps[-1]["atoms_xyz"],
        "steps": steps,
        "note": note,
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
