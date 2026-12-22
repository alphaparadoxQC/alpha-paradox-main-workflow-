"""Export and deliverable artifact builder for CSV, PNG, SVG, GIF, QASM, PT, NPY, and Python scripts."""

from __future__ import annotations

import csv
import io
import json
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
try:
    from PIL import Image, ImageDraw
except ImportError:
    Image = None
    ImageDraw = None


def rows_to_csv_bytes(headers: List[str], rows: List[List[Any]]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for row in rows:
        writer.writerow(row)
    return buf.getvalue().encode("utf-8")


def matrix_to_csv_bytes(matrix: List[List[Any]], prefix: str = "col") -> bytes:
    if not matrix:
        return b""
    ncols = len(matrix[0])
    headers = [f"{prefix}_{i}" for i in range(ncols)]
    return rows_to_csv_bytes(headers, matrix)


def grid_to_png_bytes(grid: List[List[float]], scale: int = 16, colormap: str = "cyan_mask") -> bytes:
    """Render a normalized 2D scalar array or binary mask to crisp upscaled PNG bytes."""
    if Image is None:
        raise RuntimeError("Pillow is required for PNG export. Install it with: pip install pillow")
    arr = np.asarray(grid, dtype=float)
    if arr.ndim != 2 or arr.size == 0:
        arr = np.zeros((16, 16), dtype=float)
    lo, hi = float(np.min(arr)), float(np.max(arr))
    norm = (arr - lo) / (hi - lo) if hi > lo else arr
    h, w = norm.shape
    rgb = np.zeros((h, w, 3), dtype=np.uint8)
    if colormap == "cyan_mask":
        rgb[..., 0] = np.clip((1.0 - norm) * 18 + norm * 16, 0, 255).astype(np.uint8)
        rgb[..., 1] = np.clip(norm * 229, 0, 255).astype(np.uint8)
        rgb[..., 2] = np.clip(norm * 255, 0, 255).astype(np.uint8)
    else:
        gray = np.clip(norm * 255, 0, 255).astype(np.uint8)
        rgb[..., 0] = gray
        rgb[..., 1] = gray
        rgb[..., 2] = gray
    img = Image.fromarray(rgb, mode="RGB").resize((w * scale, h * scale), Image.Resampling.NEAREST)
    out = io.BytesIO()
    img.save(out, format="PNG")
    return out.getvalue()


def frames_to_gif_bytes(
    grid_rows: int,
    grid_cols: int,
    hazards: List[List[int]],
    goal: List[int],
    trajectory: List[List[int]],
    cell_px: int = 44,
) -> bytes:
    """Render QRL gridworld rollout trajectory into an animated GIF."""
    if Image is None or ImageDraw is None:
        raise RuntimeError("Pillow is required for GIF export. Install it with: pip install pillow")
    frames: List[Image.Image] = []
    traj = trajectory or [[0, 0]]
    hazard_set = {(int(r), int(c)) for r, c in hazards}
    g_rc = (int(goal[0]), int(goal[1]))

    for step_idx in range(len(traj)):
        img = Image.new("RGB", (grid_cols * cell_px, grid_rows * cell_px), (10, 12, 18))
        draw = ImageDraw.Draw(img)
        for r in range(grid_rows):
            for c in range(grid_cols):
                x0, y0 = c * cell_px, r * cell_px
                x1, y1 = x0 + cell_px - 2, y0 + cell_px - 2
                fill = (20, 26, 38)
                if (r, c) in hazard_set:
                    fill = (140, 32, 42)
                elif (r, c) == g_rc:
                    fill = (16, 160, 105)
                draw.rectangle([x0 + 1, y0 + 1, x1, y1], fill=fill, outline=(45, 55, 72))

        # Draw path breadcrumbs
        for past in traj[: step_idx + 1]:
            pr, pc = int(past[0]), int(past[1])
            cx = pc * cell_px + cell_px // 2
            cy = pr * cell_px + cell_px // 2
            draw.ellipse([cx - 4, cy - 4, cx + 4, cy + 4], fill=(56, 189, 248))

        ar, ac = int(traj[step_idx][0]), int(traj[step_idx][1])
        ax = ac * cell_px + cell_px // 2
        ay = ar * cell_px + cell_px // 2
        draw.ellipse([ax - 10, ay - 10, ax + 10, ay + 10], fill=(250, 204, 21), outline=(0, 0, 0))
        frames.append(img)

    out = io.BytesIO()
    frames[0].save(
        out,
        format="GIF",
        save_all=True,
        append_images=frames[1:],
        duration=320,
        loop=0,
    )
    return out.getvalue()


def build_repro_python_script(topic: str, config: Dict[str, Any], result_summary: Dict[str, Any]) -> bytes:
    """Generate a standalone runnable Python reproduction script tailored to the lab topic."""
    cfg_json = json.dumps(config, indent=2, default=str)
    res_json = json.dumps(result_summary, indent=2, default=str)

    if "chemistry" in topic:
        body = '''from pyscf import gto, scf, fci
mol = gto.M(atom="H 0 0 0; H 0 0 0.74", basis="sto-3g", verbose=0)
mf = scf.RHF(mol).run()
e_fci = fci.FCI(mf).kernel()[0]
print(f"HF: {mf.e_tot:.6f} Ha | FCI: {e_fci:.6f} Ha")'''
    elif "qec" in topic:
        body = '''import stim
circ = stim.Circuit.generated("repetition_code:memory", rounds=5, distance=5, after_clifford_depolarization=0.005)
dets, obs = circ.compile_detector_sampler(seed=42).sample(shots=1000, separate_observables=True)
print("Sampled Stim detector matrix shape:", dets.shape, "Observables:", obs.shape)'''
    elif "tda" in topic:
        body = '''from ripser import ripser
th = np.linspace(0, 2 * np.pi, 24, endpoint=False)
pts = np.column_stack([np.cos(th), np.sin(th)])
dgms = ripser(pts, maxdim=1)["dgms"]
print("Betti H0 pairs:", len(dgms[0]), "H1 loops:", len(dgms[1]))'''
    else:
        body = '''import pennylane as qml
n_qubits = int(CONFIG.get("n_qubits", 4))
dev = qml.device("default.qubit", wires=n_qubits)

@qml.qnode(dev)
def variational_probe(x, weights):
    for i in range(min(len(x), n_qubits)):
        qml.RY(float(x[i]), wires=i)
    for l_idx in range(weights.shape[0]):
        for q in range(n_qubits):
            qml.Rot(weights[l_idx, q, 0], weights[l_idx, q, 1], weights[l_idx, q, 2], wires=q)
        for q in range(n_qubits - 1):
            qml.CNOT(wires=[q, q + 1])
    return [qml.expval(qml.PauliZ(q)) for q in range(n_qubits)]

rng = np.random.default_rng(42)
print("Probe Z:", variational_probe(rng.uniform(-1, 1, size=n_qubits), rng.normal(0, 0.25, size=(2, n_qubits, 3))))'''

    code = f'''"""Auto-generated Reproduction Script for Topic: {topic}"""
import json
import numpy as np

CONFIG = json.loads(r"""{cfg_json}""")
BENCHMARK_SUMMARY = json.loads(r"""{res_json}""")

if __name__ == "__main__":
{chr(10).join("    " + ln for ln in body.splitlines())}
    print("Recorded Run ID / Summary keys:", list(BENCHMARK_SUMMARY.keys())[:10])
'''
    return code.encode("utf-8")


def build_export_payload(run_record: Dict[str, Any], kind: str) -> Tuple[bytes, str, str]:
    """Return (bytes, media_type, filename) for any requested export artifact."""
    topic = run_record.get("topic", "lab")
    res = run_record.get("result", {})
    extra = run_record.get("extra", {})
    exports = extra.get("exports", {})

    if kind in exports:
        item = exports[kind]
        content = item.get("bytes")
        if isinstance(content, str):
            content = content.encode("utf-8")
        return content, item.get("media_type", "application/octet-stream"), item.get("filename", f"{topic}_{kind}")

    if kind == "reproducibility_report.json" or kind == "json":
        payload = json.dumps({"topic": topic, "result": res}, indent=2, default=str).encode("utf-8")
        return payload, "application/json", f"{topic}_report.json"

    if kind == "reproduce_script.py" or kind == "py":
        script = build_repro_python_script(topic, extra.get("config", {}), res.get("summary", res))
        return script, "text/x-python", f"{topic}_reproduce.py"

    raise KeyError(f"Export kind '{kind}' is not available for run '{run_record.get('run_id')}'.")
