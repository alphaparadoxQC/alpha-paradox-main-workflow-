"""Parser for chemistry & biomedical formats (.xyz, .pdb, .sdf, .mol, .fcidump, .edf, .fasta, .smi)."""

from __future__ import annotations

import io
import math
import os
import re
import tempfile
from pathlib import Path
from typing import Any, Dict, List


_ATOMIC_NUMBERS = {
    "H": 1, "HE": 2, "LI": 3, "BE": 4, "B": 5, "C": 6, "N": 7, "O": 8,
    "F": 9, "NE": 10, "NA": 11, "MG": 12, "AL": 13, "SI": 14, "P": 15, "S": 16, "CL": 17, "BR": 35, "I": 53,
}

_ATOMIC_MASS = {
    "H": 1.008, "B": 10.811, "C": 12.011, "N": 14.007, "O": 15.999,
    "F": 18.998, "P": 30.974, "S": 32.065, "CL": 35.453, "BR": 79.904, "I": 126.904,
}

_ATOMIC_LOGP_CONTRIB = {
    "C": 0.45, "N": -0.78, "O": -0.82, "F": 0.25, "P": 0.15,
    "S": 0.35, "CL": 0.72, "BR": 0.92, "I": 1.15, "B": 0.10,
}

_KYTE_DOOLITTLE = {
    "I": 4.5, "V": 4.2, "L": 3.8, "F": 2.8, "C": 2.5, "M": 1.9, "A": 1.8,
    "G": -0.4, "T": -0.7, "S": -0.8, "W": -0.9, "Y": -1.3, "P": -1.6,
    "H": -3.2, "E": -3.5, "Q": -3.5, "D": -3.5, "N": -3.5, "K": -3.9, "R": -4.5,
}

_SMILE_ATOM_RE = re.compile(r"\[([A-Za-z][a-z]?)[^\]]*\]|(Cl|Br|[BCNOPSFIbcnops])")


def estimate_smiles_descriptors(smiles: str) -> Dict[str, Any]:
    """Zero-dependency Lipinski-like molecular descriptor estimator from a SMILES string."""
    s = (smiles or "").strip().split()[0] if (smiles or "").strip() else ""
    if not s:
        raise ValueError("Empty SMILES string.")

    counts: Dict[str, int] = {}
    aromatic_count = 0
    for m in _SMILE_ATOM_RE.finditer(s):
        tok = m.group(1) or m.group(2)
        if not tok:
            continue
        is_arom = tok[0].islower()
        sym = tok.upper()
        if sym == "CL":
            sym = "CL"
        elif sym == "BR":
            sym = "BR"
        counts[sym] = counts.get(sym, 0) + 1
        if is_arom:
            aromatic_count += 1

    heavy_atoms = sum(v for k, v in counts.items() if k != "H")
    if heavy_atoms == 0:
        raise ValueError(f"No valid atoms found in SMILES '{s}'.")

    # Estimate implicit hydrogens roughly from valence minus bond indicators
    double_bonds = s.count("=")
    triple_bonds = s.count("#")
    ring_digits = re.findall(r"(?<!%)\d|%\d\d", s)
    n_rings = len(ring_digits) // 2

    est_h = max(
        0,
        int(
            counts.get("C", 0) * 2
            + counts.get("N", 0) * 1
            + counts.get("O", 0) * 1
            - 2 * double_bonds
            - 4 * triple_bonds
            - 2 * n_rings
            - max(0, aromatic_count // 2)
            + 2
        ),
    )
    est_h += counts.get("H", 0)

    mw = sum(v * _ATOMIC_MASS.get(k, 12.011) for k, v in counts.items() if k != "H") + est_h * 1.008
    n_o = counts.get("O", 0)
    n_n = counts.get("N", 0)
    n_s = counts.get("S", 0)
    n_p = counts.get("P", 0)
    n_hal = counts.get("F", 0) + counts.get("CL", 0) + counts.get("BR", 0) + counts.get("I", 0)
    hba = n_o + n_n
    # Crude HBD proxy: hydroxyl/amine count from non-carbonyl O / N
    hbd = max(0, min(hba, int(round(0.45 * n_o + 0.5 * n_n))))
    rot_bonds = max(0, heavy_atoms - aromatic_count - 3 * n_rings - 2)
    tpsa = round(20.2 * n_o + 15.8 * n_n + 25.3 * n_s * 0.4 + 9.8 * n_p * 0.4, 2)
    clogp = sum(v * _ATOMIC_LOGP_CONTRIB.get(k, 0.2) for k, v in counts.items() if k != "H") - 0.15 * n_rings
    lipinski_violations = int(mw > 500) + int(clogp > 5) + int(hbd > 5) + int(hba > 10)
    hetero_ratio = (hba + n_s + n_p + n_hal) / max(1, heavy_atoms)

    return {
        "smiles": s,
        "heavy_atoms": int(heavy_atoms),
        "est_hydrogens": int(est_h),
        "mw": round(float(mw), 2),
        "clogp": round(float(clogp), 3),
        "tpsa": float(tpsa),
        "hba": int(hba),
        "hbd": int(hbd),
        "rings": int(n_rings),
        "aromatic_atoms": int(aromatic_count),
        "rotatable_bonds": int(rot_bonds),
        "heteroatom_ratio": round(float(hetero_ratio), 3),
        "halogens": int(n_hal),
        "lipinski_violations": int(lipinski_violations),
    }


def parse_fasta_text(filename: str, text: str) -> Dict[str, Any]:
    """Zero-dependency pure-Python FASTA parser for DNA, RNA, and protein sequences."""
    records: List[Dict[str, Any]] = []
    cur_header = None
    cur_seq: List[str] = []

    def flush():
        if cur_header is None and not cur_seq:
            return
        seq = re.sub(r"[^A-Za-z*]", "", "".join(cur_seq)).upper()
        if not seq:
            return
        alpha = set(seq)
        if alpha.issubset({"A", "C", "G", "T", "N", "U"}):
            seq_type = "RNA" if "U" in alpha and "T" not in alpha else "DNA"
        else:
            seq_type = "protein"
        rec: Dict[str, Any] = {
            "id": (cur_header or f"seq_{len(records) + 1}").split()[0][:64],
            "description": (cur_header or "")[:160],
            "type": seq_type,
            "length": len(seq),
            "sequence": seq[:4000],
        }
        if seq_type in ("DNA", "RNA"):
            gc = (seq.count("G") + seq.count("C")) / max(1, len(seq))
            rec["gc_content_pct"] = round(gc * 100.0, 2)
        else:
            kd_vals = [_KYTE_DOOLITTLE.get(aa, 0.0) for aa in seq]
            pos = seq.count("K") + seq.count("R")
            neg = seq.count("D") + seq.count("E")
            rec["hydrophobicity_kd"] = round(sum(kd_vals) / max(1, len(kd_vals)), 3)
            rec["net_charge_ph7"] = int(pos - neg)
        records.append(rec)

    for ln in text.splitlines():
        s = ln.strip()
        if not s or s.startswith(";"):
            continue
        if s.startswith(">"):
            flush()
            cur_header = s[1:].strip()
            cur_seq = []
        else:
            cur_seq.append(s)
    flush()

    if not records:
        raise ValueError(f"No valid FASTA sequences found in '{filename}'.")

    lengths = [r["length"] for r in records]
    seq_types = sorted({r["type"] for r in records})
    return {
        "filename": filename,
        "modality": "chem_bio",
        "submodality": "fasta",
        "records": records[:200],
        "meta": {
            "filename": filename,
            "submodality": "fasta",
            "n_sequences": len(records),
            "sequence_types": seq_types,
            "min_length": int(min(lengths)),
            "max_length": int(max(lengths)),
            "mean_length": round(float(sum(lengths) / len(lengths)), 1),
            "total_residues": int(sum(lengths)),
        },
    }


def parse_smiles_text(filename: str, text: str) -> Dict[str, Any]:
    """Zero-dependency pure-Python SMILES (.smi/.smiles) parser with Lipinski descriptors."""
    molecules: List[Dict[str, Any]] = []
    for idx, ln in enumerate(text.splitlines()):
        s = ln.strip()
        if not s or s.startswith("#"):
            continue
        parts = re.split(r"[\t, ]+", s, maxsplit=2)
        smi = parts[0].strip()
        if smi.lower() in ("smiles", "smi") and idx == 0:
            continue
        name = parts[1].strip() if len(parts) > 1 and parts[1].strip() else f"mol_{len(molecules) + 1}"
        label = None
        if len(parts) > 2:
            try:
                label = float(parts[2].strip())
            except ValueError:
                label = parts[2].strip()
        try:
            desc = estimate_smiles_descriptors(smi)
        except ValueError:
            continue
        desc["name"] = name[:64]
        if label is not None:
            desc["label"] = label
        molecules.append(desc)

    if not molecules:
        raise ValueError(f"No valid SMILES entries found in '{filename}'.")

    mws = [m["mw"] for m in molecules]
    return {
        "filename": filename,
        "modality": "chem_bio",
        "submodality": "smiles",
        "molecules": molecules[:500],
        "meta": {
            "filename": filename,
            "submodality": "smiles",
            "n_molecules": len(molecules),
            "mean_mw": round(float(sum(mws) / len(mws)), 2),
            "lipinski_pass_count": sum(1 for m in molecules if m["lipinski_violations"] == 0),
            "descriptor_columns": ["mw", "clogp", "tpsa", "hba", "hbd", "rings", "rotatable_bonds", "heteroatom_ratio"],
        },
    }


def _parse_single_mol_block(block: str, fallback_name: str = "ligand") -> Dict[str, Any]:
    """Parse a single V2000 or V3000 MOL/SDF block with fixed-width coordinate safety."""
    lines = block.splitlines()
    if not lines:
        return {"name": fallback_name, "atoms": [], "bonds": []}
    title = (lines[0] or "").strip()
    name = re.sub(r"[^A-Za-z0-9._-]+", "_", title).strip("_")[:40] if title and not re.match(r"^[+-]?\d+\.?\d*", title) else fallback_name
    atoms: List[Dict[str, Any]] = []
    bonds: List[List[int]] = []

    # Check V3000 format
    if any("M  V30 BEGIN ATOM" in ln for ln in lines):
        in_atoms = False
        in_bonds = False
        for ln in lines:
            if "M  V30 BEGIN ATOM" in ln:
                in_atoms = True
                continue
            if "M  V30 END ATOM" in ln:
                in_atoms = False
                continue
            if "M  V30 BEGIN BOND" in ln:
                in_bonds = True
                continue
            if "M  V30 END BOND" in ln:
                in_bonds = False
                continue
            if in_atoms and ln.startswith("M  V30 "):
                parts = ln[7:].split()
                if len(parts) >= 5:
                    sym = re.sub(r"[^A-Za-z]", "", parts[1]).capitalize() or "C"
                    try:
                        atoms.append({"element": sym, "x": float(parts[2]), "y": float(parts[3]), "z": float(parts[4])})
                    except ValueError:
                        pass
            elif in_bonds and ln.startswith("M  V30 "):
                parts = ln[7:].split()
                if len(parts) >= 4:
                    try:
                        a1, a2 = int(parts[2]) - 1, int(parts[3]) - 1
                        if 0 <= a1 < len(atoms) and 0 <= a2 < len(atoms):
                            bonds.append([a1, a2])
                    except ValueError:
                        pass
        return {"name": name or fallback_name, "atoms": atoms, "bonds": bonds}

    # V2000: locate counts line (usually index 3, tolerate leading blank lines)
    counts_idx = -1
    for i in range(min(8, len(lines))):
        ln = lines[i]
        if "V2000" in ln.upper() or re.match(r"^\s*\d+\s+\d+", ln):
            if i >= 2 or "V2000" in ln.upper():
                counts_idx = i
                break
    if counts_idx == -1 and len(lines) >= 5:
        counts_idx = 3

    if counts_idx >= 0 and counts_idx < len(lines):
        counts = lines[counts_idx]
        n_atoms = 0
        n_bonds = 0
        try:
            n_atoms = int(counts[:3].strip())
            n_bonds = int(counts[3:6].strip())
        except ValueError:
            cparts = counts.split()
            if len(cparts) >= 2 and cparts[0].isdigit() and cparts[1].isdigit():
                n_atoms, n_bonds = int(cparts[0]), int(cparts[1])

        atom_lines = lines[counts_idx + 1 : counts_idx + 1 + n_atoms]
        for ln in atom_lines:
            if len(ln) >= 33:
                try:
                    x = float(ln[0:10].strip())
                    y = float(ln[10:20].strip())
                    z = float(ln[20:30].strip())
                    sym = re.sub(r"[^A-Za-z]", "", ln[30:34]).capitalize() or "C"
                    atoms.append({"element": sym, "x": x, "y": y, "z": z})
                    continue
                except ValueError:
                    pass
            parts = ln.split()
            if len(parts) >= 4:
                try:
                    sym = re.sub(r"[^A-Za-z]", "", parts[3]).capitalize() or "C"
                    atoms.append({"element": sym, "x": float(parts[0]), "y": float(parts[1]), "z": float(parts[2])})
                except ValueError:
                    continue

        for ln in lines[counts_idx + 1 + n_atoms : counts_idx + 1 + n_atoms + n_bonds]:
            try:
                a1 = int(ln[:3].strip()) - 1
                a2 = int(ln[3:6].strip()) - 1
                if 0 <= a1 < len(atoms) and 0 <= a2 < len(atoms):
                    bonds.append([a1, a2])
            except ValueError:
                continue

    return {"name": name or fallback_name, "atoms": atoms, "bonds": bonds}


def parse_sdf_records(filename: str, text: str, max_records: int = 8) -> List[Dict[str, Any]]:
    """Parse one or more MOL/SDF molecule records from file content."""
    stem = re.sub(r"[^A-Za-z0-9._-]+", "_", Path(filename or "ligand").stem).strip("_") or "ligand"
    chunks = [re.sub(r"^\r?\n", "", c) for c in re.split(r"(?m)^\$\$\$\$\s*$", text) if c.strip()]
    records: List[Dict[str, Any]] = []
    for idx, chunk in enumerate(chunks[:max_records]):
        fb = stem if len(chunks) == 1 else f"{stem}_{idx + 1}"
        rec = _parse_single_mol_block(chunk, fallback_name=fb)
        if rec["atoms"]:
            records.append(rec)
    return records


def _parse_xyz_atoms(text: str) -> List[Dict[str, Any]]:
    """Parse XYZ coordinate lines robustly (handles comments, commas, atom indices like C1)."""
    raw_lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if not raw_lines:
        return []
    start_idx = 0
    if raw_lines[0].isdigit():
        start_idx = 2 if len(raw_lines) >= 2 else 1
    atoms: List[Dict[str, Any]] = []
    for ln in raw_lines[start_idx:]:
        parts = [p for p in re.split(r"[\s,;]+", ln) if p]
        if len(parts) < 4:
            continue
        sym_raw = re.sub(r"[^A-Za-z]", "", parts[0])
        if not sym_raw or len(sym_raw) > 2:
            continue
        try:
            x, y, z = float(parts[1]), float(parts[2]), float(parts[3])
        except ValueError:
            continue
        atoms.append({"element": sym_raw.capitalize(), "x": x, "y": y, "z": z})
    return atoms


def _parse_pdb_atoms(text: str) -> List[Dict[str, Any]]:
    """Parse PDB ATOM/HETATM records safely while preserving residue metadata."""
    atoms: List[Dict[str, Any]] = []
    for ln in text.splitlines():
        rec = ln[:6].strip().upper()
        if rec not in ("ATOM", "HETATM"):
            continue
        if len(ln) < 54:
            continue
        try:
            x = float(ln[30:38].strip())
            y = float(ln[38:46].strip())
            z = float(ln[46:54].strip())
        except ValueError:
            continue
        # Skip duplicate alternate conformations other than A / blank
        altloc = ln[16].strip() if len(ln) > 16 else ""
        if altloc and altloc not in ("A", "1"):
            continue
        raw_elem = ln[76:78].strip() if len(ln) >= 78 else ""
        if not raw_elem:
            atom_name = ln[12:16].strip()
            raw_elem = re.sub(r"[^A-Za-z]", "", atom_name)[:2]
            if len(raw_elem) == 2 and raw_elem.upper() not in _ATOMIC_NUMBERS:
                raw_elem = raw_elem[0]
        elem = raw_elem.capitalize() if raw_elem else "C"
        resname = (ln[17:20].strip() if len(ln) >= 20 else "").upper() or "RES"
        resseq = ln[22:26].strip() if len(ln) >= 26 else ""
        atoms.append({
            "element": elem,
            "x": x,
            "y": y,
            "z": z,
            "res": f"{resname}{resseq}",
            "resname": resname,
            "record_type": rec,
        })
    return atoms


def parse_chem_bio_bytes(filename: str, content: bytes) -> Dict[str, Any]:
    """Parse XYZ, PDB, SDF/MOL, FCIDUMP electronic integrals, EDF EEG/ECG, FASTA, or SMILES."""
    ext = Path(filename.lower()).suffix
    text = content.decode("utf-8", errors="ignore")

    if ext in (".fasta", ".fa", ".fna", ".faa"):
        return parse_fasta_text(filename, text)

    if ext in (".smi", ".smiles"):
        return parse_smiles_text(filename, text)

    if ext == ".edf":
        import mne
        with tempfile.NamedTemporaryFile(suffix=".edf", delete=False) as tf:
            tf.write(content)
            tmp_path = tf.name
        try:
            raw = mne.io.read_raw_edf(tmp_path, preload=True, verbose=False)
            data = raw.get_data()
            sfreq = float(raw.info["sfreq"])
            ch_names = list(raw.ch_names)
        finally:
            os.unlink(tmp_path)
        return {
            "filename": filename,
            "modality": "chem_bio",
            "submodality": "edf_timeseries",
            "signals": data[:, :2000],
            "sfreq": sfreq,
            "channels": ch_names,
            "meta": {
                "filename": filename,
                "submodality": "edf_timeseries",
                "n_channels": len(ch_names),
                "n_samples": int(min(2000, data.shape[1])),
                "sfreq": sfreq,
            },
        }

    if ext == ".fcidump":
        from pyscf import tools
        with tempfile.NamedTemporaryFile(suffix=".fcidump", delete=False, mode="wb") as tf:
            tf.write(content)
            tmp_path = tf.name
        try:
            fcid = tools.fcidump.read(tmp_path)
        finally:
            os.unlink(tmp_path)
        norb = int(fcid["NORB"])
        nelec = int(fcid["NELEC"])
        ecore = float(fcid.get("ECORE", 0.0))
        h1 = np.asarray(fcid["H1"], dtype=float)
        h2 = np.asarray(fcid["H2"], dtype=float)
        return {
            "filename": filename,
            "modality": "chem_bio",
            "submodality": "fcidump",
            "norb": norb,
            "nelec": nelec,
            "ecore": ecore,
            "h1": h1,
            "h2": h2,
            "n_qubits": 2 * norb,
            "meta": {
                "filename": filename,
                "submodality": "fcidump",
                "norb": norb,
                "nelec": nelec,
                "n_qubits_jordan_wigner": 2 * norb,
                "ecore": ecore,
            },
        }

    atoms: List[Dict[str, Any]] = []
    bonds: List[List[int]] = []
    if ext == ".xyz":
        atoms = _parse_xyz_atoms(text)
    elif ext == ".pdb":
        atoms = _parse_pdb_atoms(text)
    elif ext in (".mol", ".sdf"):
        recs = parse_sdf_records(filename, text, max_records=1)
        if recs:
            atoms = recs[0]["atoms"]
            bonds = recs[0]["bonds"]
    elif ext == ".txt" or not ext:
        # Auto-detect PDB, MOL/SDF, or XYZ inside generic .txt files
        if any(ln.startswith(("ATOM  ", "HETATM")) for ln in text.splitlines()):
            atoms = _parse_pdb_atoms(text)
        elif "V2000" in text.upper() or "V3000" in text.upper() or "M  END" in text.upper():
            recs = parse_sdf_records(filename, text, max_records=1)
            if recs:
                atoms = recs[0]["atoms"]
                bonds = recs[0]["bonds"]
        else:
            atoms = _parse_xyz_atoms(text)

    if not atoms:
        raise ValueError(f"Could not extract atomic coordinates from '{filename}'.")

    # Auto-infer bonds by covalent cutoff if none parsed
    if not bonds and len(atoms) > 1:
        limit = min(len(atoms), 120)
        for i in range(limit):
            for j in range(i + 1, limit):
                dx = atoms[i]["x"] - atoms[j]["x"]
                dy = atoms[i]["y"] - atoms[j]["y"]
                dz = atoms[i]["z"] - atoms[j]["z"]
                if (dx * dx + dy * dy + dz * dz) ** 0.5 <= 1.85:
                    bonds.append([i, j])

    total_e = sum(_ATOMIC_NUMBERS.get(a["element"].upper(), 6) for a in atoms)
    return {
        "filename": filename,
        "modality": "chem_bio",
        "submodality": "molecule",
        "atoms": atoms,
        "bonds": bonds,
        "n_atoms": len(atoms),
        "n_electrons": total_e,
        "meta": {
            "filename": filename,
            "submodality": "molecule",
            "n_atoms": len(atoms),
            "n_electrons": total_e,
            "n_bonds": len(bonds),
        },
    }
