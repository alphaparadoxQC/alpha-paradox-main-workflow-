"""Parser for chemistry & biomedical formats (.xyz, .pdb, .sdf, .mol, .fcidump, .edf)."""

from __future__ import annotations

import io
import os
import tempfile
from pathlib import Path
from typing import Any, Dict, List

import numpy as np


_ATOMIC_NUMBERS = {
    "H": 1, "HE": 2, "LI": 3, "BE": 4, "B": 5, "C": 6, "N": 7, "O": 8,
    "F": 9, "NE": 10, "NA": 11, "MG": 12, "AL": 13, "SI": 14, "P": 15, "S": 16, "CL": 17,
}


def parse_chem_bio_bytes(filename: str, content: bytes) -> Dict[str, Any]:
    """Parse XYZ, PDB, SDF/MOL, FCIDUMP electronic integrals, or EDF EEG/ECG signals."""
    ext = Path(filename.lower()).suffix
    text = content.decode("utf-8", errors="ignore")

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
        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
        start_idx = 2 if lines and lines[0].isdigit() else 0
        for ln in lines[start_idx:]:
            parts = ln.split()
            if len(parts) >= 4:
                sym = parts[0].capitalize()
                atoms.append({"element": sym, "x": float(parts[1]), "y": float(parts[2]), "z": float(parts[3])})
    elif ext == ".pdb":
        for ln in text.splitlines():
            if ln.startswith(("ATOM  ", "HETATM")):
                x = float(ln[30:38].strip())
                y = float(ln[38:46].strip())
                z = float(ln[46:54].strip())
                elem = (ln[76:78].strip() or ln[12:16].strip()[0]).capitalize()
                atoms.append({"element": elem, "x": x, "y": y, "z": z})
    elif ext in (".mol", ".sdf"):
        lines = text.splitlines()
        if len(lines) >= 5:
            counts = lines[3]
            n_atoms = int(counts[:3].strip())
            n_bonds = int(counts[3:6].strip())
            for ln in lines[4 : 4 + n_atoms]:
                parts = ln.split()
                if len(parts) >= 4:
                    atoms.append({
                        "element": parts[3].capitalize(),
                        "x": float(parts[0]),
                        "y": float(parts[1]),
                        "z": float(parts[2]),
                    })
            for ln in lines[4 + n_atoms : 4 + n_atoms + n_bonds]:
                a1 = int(ln[:3].strip()) - 1
                a2 = int(ln[3:6].strip()) - 1
                if 0 <= a1 < len(atoms) and 0 <= a2 < len(atoms):
                    bonds.append([a1, a2])

    if not atoms:
        raise ValueError(f"Could not extract atomic coordinates from '{filename}'.")

    # Auto-infer bonds by covalent cutoff if none parsed
    if not bonds and len(atoms) > 1:
        for i in range(len(atoms)):
            for j in range(i + 1, len(atoms)):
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
        "atoms": atoms[:64],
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
