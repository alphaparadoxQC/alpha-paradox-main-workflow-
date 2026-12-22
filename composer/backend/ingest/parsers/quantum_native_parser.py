"""Parser for quantum-native & 3D mesh/model formats (.qasm, .stim, .b8, .dem, .ply, .off, .obj, .stl, .onnx)."""

from __future__ import annotations

import io
import json
import re
from pathlib import Path
from typing import Any, Dict, List

import numpy as np


def _parse_ply_or_off(ext: str, text: str) -> np.ndarray:
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    pts: List[List[float]] = []
    if ext == ".ply":
        in_body = False
        n_verts = 0
        for ln in lines:
            if ln.startswith("element vertex"):
                n_verts = int(ln.split()[-1])
            elif ln == "end_header":
                in_body = True
            elif in_body and len(pts) < (n_verts or 512):
                parts = ln.split()
                if len(parts) >= 3:
                    pts.append([float(parts[0]), float(parts[1]), float(parts[2])])
    elif ext == ".off":
        idx = 1 if lines[0].upper() == "OFF" else 0
        n_verts = int(lines[idx].split()[0])
        for ln in lines[idx + 1 : idx + 1 + n_verts]:
            parts = ln.split()
            if len(parts) >= 3:
                pts.append([float(parts[0]), float(parts[1]), float(parts[2])])
    return np.asarray(pts, dtype=float)


def parse_quantum_native_bytes(filename: str, content: bytes) -> Dict[str, Any]:
    """Parse OpenQASM, Stim/DEM/B8 QEC streams, Pauli JSON/TXT, 3D meshes, or ONNX models."""
    ext = Path(filename.lower()).suffix
    if ext == ".qasm":
        from qiskit import QuantumCircuit
        qasm_str = content.decode("utf-8", errors="ignore")
        if "OPENQASM 3" in qasm_str:
            from qiskit.qasm3 import loads as qasm3_loads
            qc = qasm3_loads(qasm_str)
        else:
            qc = QuantumCircuit.from_qasm_str(qasm_str)
        return {
            "filename": filename,
            "modality": "quantum_native",
            "submodality": "qasm",
            "qasm": qasm_str,
            "n_qubits": int(qc.num_qubits),
            "depth": int(qc.depth()),
            "gate_counts": {str(k): int(v) for k, v in qc.count_ops().items()},
            "meta": {
                "filename": filename,
                "submodality": "qasm",
                "n_qubits": int(qc.num_qubits),
                "depth": int(qc.depth()),
                "n_ops": sum(qc.count_ops().values()),
            },
        }

    if ext == ".stim":
        import stim
        txt = content.decode("utf-8", errors="ignore")
        circ = stim.Circuit(txt)
        dem = circ.detector_error_model(decompose_errors=True)
        return {
            "filename": filename,
            "modality": "quantum_native",
            "submodality": "stim_circuit",
            "stim_text": txt,
            "n_qubits": int(circ.num_qubits),
            "n_detectors": int(circ.num_detectors),
            "n_observables": int(circ.num_observables),
            "n_error_mechanisms": int(len(dem)),
            "meta": {
                "filename": filename,
                "submodality": "stim_circuit",
                "n_qubits": int(circ.num_qubits),
                "n_detectors": int(circ.num_detectors),
                "n_observables": int(circ.num_observables),
            },
        }

    if ext == ".dem":
        import stim
        txt = content.decode("utf-8", errors="ignore")
        dem = stim.DetectorErrorModel(txt)
        return {
            "filename": filename,
            "modality": "quantum_native",
            "submodality": "dem",
            "dem_text": txt,
            "n_detectors": int(dem.num_detectors),
            "n_observables": int(dem.num_observables),
            "meta": {
                "filename": filename,
                "submodality": "dem",
                "n_detectors": int(dem.num_detectors),
                "n_observables": int(dem.num_observables),
            },
        }

    if ext == ".b8":
        bits = np.unpackbits(np.frombuffer(content, dtype=np.uint8), bitorder="little")
        return {
            "filename": filename,
            "modality": "quantum_native",
            "submodality": "b8_syndromes",
            "bits": bits,
            "meta": {"filename": filename, "submodality": "b8_syndromes", "n_bits": int(len(bits))},
        }

    if ext in (".ply", ".off"):
        pts = _parse_ply_or_off(ext, content.decode("utf-8", errors="ignore"))
        return {
            "filename": filename,
            "modality": "quantum_native",
            "submodality": "point_cloud",
            "points": pts,
            "meta": {"filename": filename, "submodality": "point_cloud", "n_points": int(len(pts)), "dims": int(pts.shape[1]) if pts.ndim == 2 else 0},
        }

    if ext in (".obj", ".stl"):
        import trimesh
        fmt = ext.lstrip(".")
        mesh = trimesh.load(io.BytesIO(content), file_type=fmt)
        verts = np.asarray(mesh.vertices, dtype=float)
        return {
            "filename": filename,
            "modality": "quantum_native",
            "submodality": "mesh_3d",
            "vertices": verts,
            "bounds": np.asarray(mesh.bounds, dtype=float).tolist(),
            "meta": {"filename": filename, "submodality": "mesh_3d", "n_vertices": int(len(verts))},
        }

    if ext == ".onnx":
        import onnxruntime as ort
        sess = ort.InferenceSession(content, providers=["CPUExecutionProvider"])
        inputs = [{"name": i.name, "shape": i.shape, "type": i.type} for i in sess.get_inputs()]
        outputs = [{"name": o.name, "shape": o.shape, "type": o.type} for o in sess.get_outputs()]
        return {
            "filename": filename,
            "modality": "quantum_native",
            "submodality": "onnx_model",
            "onnx_bytes": content,
            "inputs": inputs,
            "outputs": outputs,
            "meta": {"filename": filename, "submodality": "onnx_model", "inputs": inputs, "outputs": outputs},
        }

    # Fallback Pauli-string JSON / TXT
    text = content.decode("utf-8", errors="ignore")
    if ext == ".json":
        obj = json.loads(text)
        return {
            "filename": filename,
            "modality": "quantum_native",
            "submodality": "pauli_or_calibration_json",
            "spec": obj,
            "meta": {"filename": filename, "submodality": "pauli_or_calibration_json", "keys": list(obj.keys())[:10] if isinstance(obj, dict) else []},
        }
    terms = []
    for line in text.replace("\n", "+").split("+"):
        ln = line.strip()
        if not ln:
            continue
        m = re.match(r"^(-?\d*\.?\d+)?\s*\*?\s*(.+)$", ln)
        coeff = float(m.group(1)) if m and m.group(1) not in (None, "", "-") else (-1.0 if m and m.group(1) == "-" else 1.0)
        pauli = (m.group(2) if m else ln).strip()
        terms.append({"coeff": coeff, "pauli": pauli})
    return {
        "filename": filename,
        "modality": "quantum_native",
        "submodality": "pauli_terms",
        "terms": terms,
        "meta": {"filename": filename, "submodality": "pauli_terms", "n_terms": len(terms)},
    }
