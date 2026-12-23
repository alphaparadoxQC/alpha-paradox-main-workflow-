"""Format detection and optional parser capability registry."""

from __future__ import annotations

import importlib.util
from pathlib import Path
from typing import Any, Dict, List


FORMAT_CATALOG: Dict[str, Dict[str, Any]] = {
    "tabular": {
        "extensions": [".csv", ".tsv", ".xlsx", ".parquet", ".json", ".yaml", ".yml", ".log"],
        "label": "Tabular & Time-Series / Logs",
        "target_labs": [
            "btech.qsvm",
            "btech.knn_grover",
            "btech.clustering_smote",
            "btech.feature_selection",
            "btech.anomaly",
            "mtech.qbm",
            "mtech.qfl",
            "mtech.timeseries",
            "phd.generative",
            "phd.tda",
            "phd.pinn_pde",
            "phd.xai_shapley",
        ],
    },
    "scientific": {
        "extensions": [".npy", ".npz", ".mtx", ".h5", ".hdf5", ".pt", ".vtu", ".vtk"],
        "label": "Numerical Arrays, Sparse Matrices & PDE Meshes",
        "target_labs": [
            "btech.qsvm",
            "btech.knn_grover",
            "mtech.linalg",
            "mtech.qbm",
            "mtech.qfl",
            "mtech.timeseries",
            "phd.generative",
            "phd.tda",
            "phd.complexity",
            "phd.pinn_pde",
            "phd.qnas",
            "phd.xai_shapley",
        ],
    },
    "vision": {
        "extensions": [".png", ".jpg", ".jpeg", ".tif", ".tiff", ".pgm", ".webp", ".bmp", ".idx3-ubyte", ".bin", ".zip"],
        "label": "Images, Occupancy Maps & Binary Vision Batches",
        "target_labs": [
            "btech.vision",
            "mtech.robotics",
            "phd.qnas",
        ],
    },
    "graph_causal": {
        "extensions": [".gml", ".graphml", ".edgelist", ".dot", ".bif", ".xml"],
        "label": "Graphs, Networks & Causal DAGs / CPTs",
        "target_labs": [
            "btech.combinatorial",
            "mtech.qgnn",
            "mtech.qbn",
            "mtech.qbm",
        ],
    },
    "nlp": {
        "extensions": [".txt"],
        "label": "Text & DisCoCat Grammar Corpora",
        "target_labs": [
            "mtech.qnlp",
            "btech.combinatorial",
            "mtech.nonconvex_vqa",
        ],
    },
    "chem_bio": {
        "extensions": [".xyz", ".pdb", ".sdf", ".mol", ".fcidump", ".edf", ".fasta", ".fa", ".fna", ".faa", ".smi", ".smiles"],
        "label": "Molecular Geometry, SMILES, FASTA, FCIDUMP & Biomedical EDF",
        "target_labs": [
            "phd.chemistry",
            "chembio.track_a",
            "chembio.track_b",
            "chembio.track_c",
            "chembio.track_d",
            "mtech.qgnn",
            "mtech.timeseries",
        ],
    },
    "quantum_native": {
        "extensions": [".qasm", ".stim", ".b8", ".dem", ".obj", ".stl", ".ply", ".off", ".onnx"],
        "label": "OpenQASM, QEC Stim/DEM, 3D Meshes & ONNX Models",
        "target_labs": [
            "mtech.nonconvex_vqa",
            "mtech.robotics",
            "phd.tda",
            "phd.complexity",
            "phd.trainability",
            "phd.xai_shapley",
            "phd.qec_pulse",
        ],
    },
}

EXT_TO_MODALITY: Dict[str, str] = {
    ext: mod for mod, spec in FORMAT_CATALOG.items() for ext in spec["extensions"]
}


def detect_file_modality(filename: str, content_bytes: bytes | None = None) -> Dict[str, str]:
    """Infer modality and canonical extension from filename and magic bytes."""
    lower = (filename or "upload.csv").lower()
    if lower.endswith(".idx3-ubyte") or lower.endswith("idx3-ubyte"):
        ext = ".idx3-ubyte"
    else:
        ext = Path(lower).suffix or ".txt"

    modality = EXT_TO_MODALITY.get(ext, "tabular")
    if ext == ".txt" and content_bytes:
        head = content_bytes[:1024].decode("utf-8", errors="ignore").lstrip()
        if head.startswith("OPENQASM"):
            modality = "quantum_native"
            ext = ".qasm"
        elif any(tok in head for tok in ("*", "+", "Z0", "X0", "Y0")) and "\n" not in head[:80]:
            modality = "quantum_native"
    elif ext == ".json" and content_bytes:
        head = content_bytes[:2048].decode("utf-8", errors="ignore")
        if '"edges"' in head or '"nodes"' in head or '"J"' in head:
            modality = "graph_causal"
        elif '"pauli"' in head or '"gates"' in head or '"p_gate"' in head or '"pulse"' in head:
            modality = "quantum_native"
        elif '"grid"' in head or '"obstacles"' in head or '"start"' in head:
            modality = "graph_causal"
    elif ext == ".yaml" or ext == ".yml":
        if content_bytes:
            head = content_bytes[:1024].decode("utf-8", errors="ignore")
            if "image:" in head and "resolution:" in head:
                modality = "vision"
            elif "gate_pool" in head or "search_space" in head:
                modality = "quantum_native"

    return {
        "extension": ext,
        "modality": modality,
        "target_labs": FORMAT_CATALOG.get(modality, {}).get("target_labs", []),
    }


def get_ingest_capabilities() -> Dict[str, Any]:
    """Report availability of optional scientific parsers in the Python runtime."""
    checks = [
        "pandas", "numpy", "scipy", "sklearn", "torch", "pennylane", "qiskit",
        "pyscf", "openfermion", "sympy", "h5py", "PIL", "networkx", "yaml",
        "openpyxl", "pyarrow", "stim", "qiskit_aer", "mne", "ripser",
        "pgmpy", "trimesh", "meshio", "onnxruntime",
    ]
    packages = {pkg: bool(importlib.util.find_spec(pkg)) for pkg in checks}
    return {
        "packages": packages,
        "supported_modalities": FORMAT_CATALOG,
    }
