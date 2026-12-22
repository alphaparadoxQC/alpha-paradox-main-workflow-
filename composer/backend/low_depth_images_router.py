"""
Low-Depth Quantum Image Circuits (FRQI / MCRQI) & SO(4) VQC Classifier Router
=============================================================================
Implements the full pipeline from PennyLane's `low_depth_circuits_mnist.ipynb`
("Typical Machine Learning Datasets as Low-Depth Quantum Circuits", 2025):

  1. Exact Hierarchical FRQI Encoding & Decoding (Grayscale 2^n pixels -> n+1 qubits)
  2. Exact Hierarchical MCRQI Encoding & Decoding (RGB N x N x 3 -> n+3 qubits, Appendix)
  3. MPS-Inspired Circuit Architectures:
       - Center-Sequential (Mixed-Canonical MPS, outward from center qubit -> ~half depth)
       - Staircase (Right-Canonical MPS)
       - Brickwork (Hardware-Efficient even/odd)
  4. Reverse-Mode Adjoint State-Preparation Compiler & Digit 0 vs 1 Fidelity Distribution
  5. 11-Qubit SO(4) Linear Variational Quantum Circuit (VQC) Classifier:
       - StatePrep(FRQI_state) -> RY(11) -> DEPTH * [SO(4) 2-qubit blocks] -> probs(q_10)
       - Mini-batch Adam optimization with exact reverse-mode adjoint gradients
"""

from __future__ import annotations

import math
import time
from typing import Any, Literal, Optional

import numpy as np
from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/qml/low-depth", tags=["Low-Depth Quantum Images (FRQI / MCRQI / SO4 VQC)"])


# ─── Exact Notebook FRQI & MCRQI Encodings / Decodings ─────────────────────────


def frqi_encoding(images: np.ndarray) -> np.ndarray:
    """
    Exact PennyLane notebook FRQI_encoding:
      Input : (batchsize, N, N) grayscale images in [0, 1]
      Output: (batchsize, 2, N**2) quantum state amplitudes
    """
    images = np.asarray(images, dtype=np.float64)
    batchsize, N, _ = images.shape
    n = 2 * int(np.log2(N))
    states = np.reshape(images, (batchsize, *(2,) * n))
    perm = [0] + [ax + 1 for q in range(n // 2) for ax in (q, q + n // 2)]
    states = np.transpose(states, perm)
    states = np.stack([np.cos(np.pi / 2.0 * states), np.sin(np.pi / 2.0 * states)], axis=1)
    states = np.reshape(states, (batchsize, 2, N**2)) / float(N)
    return states


def frqi_decoding(states: np.ndarray) -> np.ndarray:
    """
    Exact PennyLane notebook FRQI_decoding:
      Input : (batchsize, 2, N**2)
      Output: (batchsize, N, N) grayscale images in [0, 1]
    """
    states = np.asarray(states, dtype=np.complex128)
    batchsize = states.shape[0]
    states = np.reshape(states, (batchsize, 2, -1))
    n = int(np.log2(states.shape[2]))
    p0 = np.abs(states[:, 0]) ** 2
    p1 = np.abs(states[:, 1]) ** 2
    diff = np.clip((p0 - p1) * (2**n), -1.0, 1.0)
    images = np.arccos(diff) / np.pi
    images = np.reshape(images, (batchsize, *(2,) * n))
    images = np.transpose(images, [0, *range(1, n, 2), *range(2, n + 1, 2)])
    images = np.reshape(images, (batchsize, 2 ** (n // 2), 2 ** (n // 2)))
    return images


def mcrqi_encoding(images: np.ndarray) -> np.ndarray:
    """
    Exact PennyLane notebook Appendix MCRQI_encoding:
      Input : (batchsize, N, N, 3) RGB images in [0, 1]
      Output: (batchsize, 8, N**2) quantum states (3 color qubits + n address qubits)
    """
    images = np.asarray(images, dtype=np.float64)
    batchsize, N, _, channels = images.shape
    n = 2 * int(np.log2(N))
    states = np.reshape(images, (batchsize, *(2,) * n, channels))
    perm = [0] + [ax + 1 for q in range(n // 2) for ax in (q, q + n // 2)] + [n + 1]
    states = np.transpose(states, perm)
    states = np.stack(
        [
            np.cos(np.pi / 2.0 * states[..., 0]),
            np.cos(np.pi / 2.0 * states[..., 1]),
            np.cos(np.pi / 2.0 * states[..., 2]),
            np.ones(states.shape[:-1]),
            np.sin(np.pi / 2.0 * states[..., 0]),
            np.sin(np.pi / 2.0 * states[..., 1]),
            np.sin(np.pi / 2.0 * states[..., 2]),
            np.zeros(states.shape[:-1]),
        ],
        axis=1,
    )
    states = np.reshape(states, (batchsize, 8, N**2)) / (2.0 * N)
    return states


def mcrqi_decoding(states: np.ndarray) -> np.ndarray:
    """
    Exact PennyLane notebook Appendix MCRQI_decoding:
      Input : (batchsize, 8, N**2)
      Output: (batchsize, N, N, 3) RGB images in [0, 1]
    """
    states = np.asarray(states, dtype=np.complex128)
    batchsize = states.shape[0]
    states = np.reshape(states, (batchsize, 8, -1))
    n2 = states.shape[2]
    N = int(round(np.sqrt(n2)))
    n = int(np.log2(n2))
    p_cos = np.abs(states[:, :3]) ** 2
    p_sin = np.abs(states[:, 4:7]) ** 2
    diff = np.clip((p_cos - p_sin) * (4.0 * n2), -1.0, 1.0)
    images = np.arccos(diff) / np.pi
    images = np.reshape(images, (batchsize, 3, *(2,) * n))
    images = np.transpose(images, [0, *range(2, n + 1, 2), *range(3, n + 2, 2), 1])
    images = np.reshape(images, (batchsize, N, N, 3))
    return images


# ─── MPS-Inspired Circuit Layouts & Fast Vectorized Statevector Engine ─────────


def build_mps_circuit_layout(
    depth: int = 4,
    num_qubits: int = 11,
    architecture: Literal["center_sequential", "staircase", "brickwork"] = "center_sequential",
) -> list[tuple[str, list[int]]]:
    """
    Build low-depth RY + CNOT gate layout:
      - center_sequential: Mixed-canonical MPS (gates radiate outward from center wire)
      - staircase: Right-canonical MPS (sequential 0->n-1 cascade per layer)
      - brickwork: Alternating even/odd layers
    """
    layout: list[tuple[str, list[int]]] = [("RY", [w]) for w in range(num_qubits)]

    if architecture == "center_sequential":
        center = num_qubits // 2
        left_pairs = [(w, w + 1) for w in range(center - 1, -1, -1)]
        right_pairs = [(w, w + 1) for w in range(center, num_qubits - 1)]
        max_len = max(len(left_pairs), len(right_pairs))
        for _ in range(depth):
            for step in range(max_len):
                if step < len(left_pairs):
                    a, b = left_pairs[step]
                    layout.append(("CNOT", [a, b]))
                    layout.append(("RY", [a]))
                    layout.append(("RY", [b]))
                if step < len(right_pairs):
                    a, b = right_pairs[step]
                    layout.append(("CNOT", [a, b]))
                    layout.append(("RY", [a]))
                    layout.append(("RY", [b]))
    elif architecture == "staircase":
        for _ in range(depth):
            for w in range(num_qubits - 1):
                layout.append(("CNOT", [w, w + 1]))
                layout.append(("RY", [w]))
                layout.append(("RY", [w + 1]))
    else:
        for d in range(depth):
            for w in range(d % 2, num_qubits - 1, 2):
                layout.append(("CNOT", [w, w + 1]))
                layout.append(("RY", [w]))
                layout.append(("RY", [w + 1]))
    return layout


def compute_parallel_depth(layout: list[tuple[str, list[int]]], num_qubits: int) -> int:
    wire_time = [0] * num_qubits
    for _, wires in layout:
        t = max(wire_time[w] for w in wires) + 1
        for w in wires:
            wire_time[w] = t
    return max(wire_time) if wire_time else 0


def _apply_ry_inplace_or_copy(psi: np.ndarray, wire: int, theta: float, num_qubits: int) -> np.ndarray:
    c = math.cos(theta * 0.5)
    s = math.sin(theta * 0.5)
    shape = (1 << wire, 2, 1 << (num_qubits - 1 - wire))
    view = psi.reshape(shape)
    a = view[:, 0, :].copy()
    b = view[:, 1, :].copy()
    out = np.empty_like(view)
    out[:, 0, :] = c * a - s * b
    out[:, 1, :] = s * a + c * b
    return out.reshape(-1)


def _apply_cnot(psi: np.ndarray, ctrl: int, targ: int, num_qubits: int) -> np.ndarray:
    if ctrl == targ:
        return psi.copy()
    view = psi.reshape((2,) * num_qubits).copy()
    # Swap |ctrl=1, targ=0> and |ctrl=1, targ=1>
    idx0 = [slice(None)] * num_qubits
    idx1 = [slice(None)] * num_qubits
    idx0[ctrl] = 1
    idx1[ctrl] = 1
    idx0[targ] = 0
    idx1[targ] = 1
    tmp = view[tuple(idx0)].copy()
    view[tuple(idx0)] = view[tuple(idx1)]
    view[tuple(idx1)] = tmp
    return view.reshape(-1)


def execute_layout(layout: list[tuple[str, list[int]]], params: np.ndarray, num_qubits: int, init_state: Optional[np.ndarray] = None) -> np.ndarray:
    if init_state is None:
        psi = np.zeros(1 << num_qubits, dtype=np.float64)
        psi[0] = 1.0
    else:
        psi = np.asarray(init_state, dtype=np.float64).reshape(-1).copy()

    p_idx = 0
    for gate, wires in layout:
        if gate == "RY":
            psi = _apply_ry_inplace_or_copy(psi, wires[0], float(params[p_idx]), num_qubits)
            p_idx += 1
        elif gate == "CNOT":
            psi = _apply_cnot(psi, wires[0], wires[1], num_qubits)
    return psi


def adjoint_fidelity_grad(
    layout: list[tuple[str, list[int]]],
    params: np.ndarray,
    target_state: np.ndarray,
    num_qubits: int,
) -> tuple[float, np.ndarray]:
    psi = execute_layout(layout, params, num_qubits)
    ov = float(np.dot(target_state, psi))
    fidelity = ov * ov
    lam = ov * target_state

    param_indices = []
    p_cnt = 0
    for gate, _ in layout:
        if gate == "RY":
            param_indices.append(p_cnt)
            p_cnt += 1
        else:
            param_indices.append(-1)

    grad = np.zeros(p_cnt, dtype=np.float64)

    for g_idx in range(len(layout) - 1, -1, -1):
        gate, wires = layout[g_idx]
        if gate == "CNOT":
            psi = _apply_cnot(psi, wires[0], wires[1], num_qubits)
            lam = _apply_cnot(lam, wires[0], wires[1], num_qubits)
        elif gate == "RY":
            w = wires[0]
            p_idx = param_indices[g_idx]
            theta = float(params[p_idx])
            psi = _apply_ry_inplace_or_copy(psi, w, -theta, num_qubits)

            c = math.cos(theta * 0.5)
            s = math.sin(theta * 0.5)
            shape = (1 << w, 2, 1 << (num_qubits - 1 - w))
            p_view = psi.reshape(shape)
            l_view = lam.reshape(shape)
            a = p_view[:, 0, :]
            b = p_view[:, 1, :]
            da = 0.5 * (-s * a - c * b)
            db = 0.5 * (c * a - s * b)
            grad[p_idx] = 2.0 * float(np.sum(l_view[:, 0, :] * da + l_view[:, 1, :] * db))

            lam = _apply_ry_inplace_or_copy(lam, w, -theta, num_qubits)

    return fidelity, grad


# ─── Synthetic Crisp 32x32 / 16x16 Digit & RGB Image Generators ────────────────


def _rasterize_digit(digit: int, N: int = 32, seed: int = 0, jitter: float = 0.0) -> np.ndarray:
    rng = np.random.default_rng(seed)
    dx = rng.uniform(-jitter, jitter) if jitter > 0 else 0.0
    dy = rng.uniform(-jitter, jitter) if jitter > 0 else 0.0
    scale = 1.0 + (rng.uniform(-0.14, 0.14) if jitter > 0 else 0.0)
    angle = rng.uniform(-0.22, 0.22) if jitter > 0 else 0.0
    thickness = 1.85 + (rng.uniform(-0.35, 0.45) if jitter > 0 else 0.0)

    yy, xx = np.mgrid[0:N, 0:N].astype(np.float64)
    cx = (N - 1) * 0.5 + dx
    cy = (N - 1) * 0.5 + dy
    x_rel = (xx - cx) / scale
    y_rel = (yy - cy) / scale
    ca, sa = math.cos(angle), math.sin(angle)
    xr = ca * x_rel - sa * y_rel + (N - 1) * 0.5
    yr = sa * x_rel + ca * y_rel + (N - 1) * 0.5

    img = np.zeros((N, N), dtype=np.float64)

    def add_seg(x0: float, y0: float, x1: float, y1: float, r: float = thickness):
        vx, vy = x1 - x0, y1 - y0
        denom = vx * vx + vy * vy + 1e-12
        t = np.clip(((xr - x0) * vx + (yr - y0) * vy) / denom, 0.0, 1.0)
        dist2 = (xr - (x0 + t * vx)) ** 2 + (yr - (y0 + t * vy)) ** 2
        val = np.exp(-dist2 / (r * r * 0.85))
        np.maximum(img, val, out=img)

    def add_arc(acx: float, acy: float, rx: float, ry: float, a0: float, a1: float, r: float = thickness):
        ts = np.linspace(a0, a1, 56)
        for th in ts:
            px = acx + rx * math.cos(th)
            py = acy + ry * math.sin(th)
            dist2 = (xr - px) ** 2 + (yr - py) ** 2
            val = np.exp(-dist2 / (r * r * 0.85))
            np.maximum(img, val, out=img)

    s = N / 32.0
    if digit == 0:
        add_arc(15.5 * s, 15.5 * s, 7.2 * s, 10.2 * s, 0.0, 2.0 * math.pi, thickness * s)
    elif digit == 1:
        add_seg(16.0 * s, 5.5 * s, 16.0 * s, 26.5 * s, thickness * s)
        add_seg(12.0 * s, 9.0 * s, 16.0 * s, 5.5 * s, thickness * 0.85 * s)
        add_seg(11.5 * s, 26.5 * s, 20.5 * s, 26.5 * s, thickness * 0.85 * s)
    elif digit == 3:
        add_arc(15.0 * s, 10.2 * s, 6.2 * s, 4.8 * s, -0.85 * math.pi, 0.5 * math.pi, thickness * s)
        add_arc(15.0 * s, 21.0 * s, 6.8 * s, 5.4 * s, -0.5 * math.pi, 0.88 * math.pi, thickness * s)
    elif digit == 7:
        add_seg(8.0 * s, 6.0 * s, 23.0 * s, 6.0 * s, thickness * s)
        add_seg(23.0 * s, 6.0 * s, 12.0 * s, 26.0 * s, thickness * s)
    else:
        add_arc(15.5 * s, 10.2 * s, 5.5 * s, 4.8 * s, 0.0, 2.0 * math.pi, thickness * s)
        add_arc(15.5 * s, 21.0 * s, 6.5 * s, 5.5 * s, 0.0, 2.0 * math.pi, thickness * s)

    return np.clip(img, 0.0, 1.0)


def _generate_rgb_preset(preset: str, N: int = 16) -> np.ndarray:
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float64) / max(1, N - 1)
    img = np.zeros((N, N, 3), dtype=np.float64)
    if preset == "cifar_ship":
        # Blue sky/sea + white/red boat hull
        img[..., 2] = 0.72 + 0.25 * (1.0 - yy)
        img[..., 1] = 0.35 + 0.30 * (1.0 - yy)
        img[..., 0] = 0.12
        hull = (yy > 0.56) & (yy < 0.76) & (np.abs(xx - 0.5) < 0.34 - 0.5 * (yy - 0.56))
        sail = (yy > 0.20) & (yy < 0.56) & (xx > 0.48) & (xx < 0.48 + (yy - 0.20) * 0.65)
        img[hull] = [0.85, 0.22, 0.18]
        img[sail] = [0.95, 0.96, 0.98]
    elif preset == "cifar_frog":
        # Lush green body + golden eyes on dark foliage
        img[..., 1] = 0.25 + 0.2 * np.sin(xx * math.pi)
        img[..., 0] = 0.08
        img[..., 2] = 0.10
        body = ((xx - 0.5) ** 2) / 0.10 + ((yy - 0.60) ** 2) / 0.06 <= 1.0
        eye_l = ((xx - 0.37) ** 2 + (yy - 0.38) ** 2) <= 0.008
        eye_r = ((xx - 0.63) ** 2 + (yy - 0.38) ** 2) <= 0.008
        img[body] = [0.22, 0.85, 0.30]
        img[eye_l | eye_r] = [0.96, 0.78, 0.15]
    else:
        # RGB Prism Gradient + CIFAR airplane silhouette
        img[..., 0] = 0.2 + 0.7 * xx
        img[..., 1] = 0.2 + 0.7 * (1.0 - yy)
        img[..., 2] = 0.85 - 0.5 * xx
        wing = (np.abs(yy - 0.5) < 0.10) & (np.abs(xx - 0.5) < 0.38)
        fuse = (np.abs(xx - 0.5) < 0.09) & (np.abs(yy - 0.5) < 0.34)
        img[wing | fuse] = [0.96, 0.96, 0.98]
    return np.clip(img, 0.0, 1.0)


def _compile_image_state(
    target_state: np.ndarray,
    num_qubits: int,
    depth: int,
    architecture: Literal["center_sequential", "staircase", "brickwork"],
    iterations: int,
    lr: float = 0.14,
) -> dict[str, Any]:
    layout = build_mps_circuit_layout(depth=depth, num_qubits=num_qubits, architecture=architecture)
    ry_count = sum(1 for g, _ in layout if g == "RY")
    cnot_count = len(layout) - ry_count
    p_depth = compute_parallel_depth(layout, num_qubits)

    params = np.zeros(ry_count, dtype=np.float64)
    # Warm-start address & color-channel wires near uniform superposition (wire 0 = primary color rotation)
    params[0] = 0.15
    for w in range(1, num_qubits):
        params[w] = math.pi * 0.5
    for i in range(num_qubits, ry_count):
        params[i] = (((i * 37) % 19) - 9) * 0.015

    m = np.zeros(ry_count, dtype=np.float64)
    v = np.zeros(ry_count, dtype=np.float64)
    b1, b2, eps = 0.9, 0.999, 1e-8
    history = []

    for it in range(1, iterations + 1):
        fid, grad = adjoint_fidelity_grad(layout, params, target_state, num_qubits)
        history.append({"iter": it, "fidelity": round(fid, 5), "loss": round(1.0 - fid, 5)})
        g = -grad
        m = b1 * m + (1.0 - b1) * g
        v = b2 * v + (1.0 - b2) * (g * g)
        m_hat = m / (1.0 - b1**it)
        v_hat = v / (1.0 - b2**it)
        params -= lr * m_hat / (np.sqrt(v_hat) + eps)

    final_state = execute_layout(layout, params, num_qubits)
    ov = float(np.dot(target_state, final_state))
    final_fid = float(ov * ov)
    return {
        "layout": layout,
        "ry_count": ry_count,
        "cnot_count": cnot_count,
        "parallel_depth": p_depth,
        "params": params,
        "final_state": final_state,
        "final_fidelity": round(final_fid, 5),
        "history": history,
    }


# ─── API Models & Endpoints ────────────────────────────────────────────────────


class LowDepthReconstructRequest(BaseModel):
    mode: Literal["frqi", "mcrqi"] = "frqi"
    preset_id: str = "digit_0"
    architecture: Literal["center_sequential", "staircase", "brickwork"] = "center_sequential"
    depth: int = Field(default=4, ge=1, le=10)
    iterations: int = Field(default=30, ge=5, le=60)
    include_histogram: bool = True
    hist_samples_per_class: int = Field(default=8, ge=4, le=20)
    image: Optional[list] = None


class So4VqcRequest(BaseModel):
    digit_a: int = 0
    digit_b: int = 1
    prep_depth: int = Field(default=4, ge=0, le=8)  # 0 = exact FRQI state, >0 = low-depth circuit state
    prep_architecture: Literal["center_sequential", "staircase", "brickwork"] = "center_sequential"
    vqc_depth: int = Field(default=4, ge=1, le=6)
    epochs: int = Field(default=10, ge=2, le=25)
    batch_size: int = Field(default=8, ge=2, le=32)
    samples_per_class: int = Field(default=16, ge=6, le=30)
    val_frac: float = Field(default=0.2, ge=0.1, le=0.4)
    lr: float = Field(default=0.05, ge=0.005, le=0.25)
    loss_mode: Literal["softmax_probs", "log_probs"] = "softmax_probs"
    seed: int = 0


@router.post("/reconstruct")
def reconstruct_low_depth_image(req: LowDepthReconstructRequest):
    """
    Reconstruct grayscale FRQI (11Q, 32x32) or RGB MCRQI (11Q, 16x16) images using
    MPS-inspired low-depth RY+CNOT circuits and exact reverse-mode adjoint optimization.
    Optionally computes the Digit 0 vs Digit 1 fidelity histogram from Section 2.
    """
    t0 = time.perf_counter()

    if req.mode == "mcrqi":
        N = 16
        num_qubits = 11  # 3 color qubits + 8 address qubits
        if req.image is not None:
            rgb = np.clip(np.asarray(req.image, dtype=np.float64), 0.0, 1.0)
        else:
            rgb = _generate_rgb_preset(req.preset_id, N=N)
        target_state = mcrqi_encoding(rgb[None, ...]).reshape(-1)
        exact_dec = mcrqi_decoding(target_state.reshape(1, 8, N * N))[0]
        comp = _compile_image_state(target_state, num_qubits, req.depth, req.architecture, req.iterations, lr=0.12)
        rec_rgb = mcrqi_decoding(comp["final_state"].reshape(1, 8, N * N))[0]
        mse = float(np.mean((rgb - rec_rgb) ** 2))
        psnr = 10.0 * math.log10(1.0 / mse) if mse > 1e-10 else 99.9

        return {
            "backend": "python_numpy_adjoint",
            "mode": "mcrqi",
            "num_qubits": num_qubits,
            "image_shape": [N, N, 3],
            "architecture": req.architecture,
            "depth": req.depth,
            "parallel_depth": comp["parallel_depth"],
            "ry_gate_count": comp["ry_count"],
            "cnot_gate_count": comp["cnot_count"],
            "final_fidelity": comp["final_fidelity"],
            "mse": round(mse, 5),
            "psnr_db": round(psnr, 2),
            "exact_roundtrip_mse": round(float(np.mean((rgb - exact_dec) ** 2)), 8),
            "target_image": np.round(rgb, 4).tolist(),
            "decoded_image": np.round(rec_rgb, 4).tolist(),
            "history": comp["history"],
            "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 1),
        }

    # Grayscale FRQI mode (32x32 -> 11 qubits)
    N = 32
    num_qubits = 11
    digit_map = {"digit_0": 0, "digit_1": 1, "digit_3": 3, "digit_7": 7, "digit_8": 8}
    if req.image is not None:
        gray = np.clip(np.asarray(req.image, dtype=np.float64), 0.0, 1.0)
    else:
        gray = _rasterize_digit(digit_map.get(req.preset_id, 0), N=N, seed=42, jitter=0.0)

    target_state = frqi_encoding(gray[None, ...]).reshape(-1)
    exact_dec = frqi_decoding(target_state.reshape(1, 2, N * N))[0]
    comp = _compile_image_state(target_state, num_qubits, req.depth, req.architecture, req.iterations, lr=0.14)
    rec_gray = frqi_decoding(comp["final_state"].reshape(1, 2, N * N))[0]
    mse = float(np.mean((gray - rec_gray) ** 2))
    psnr = 10.0 * math.log10(1.0 / mse) if mse > 1e-10 else 99.9

    hist_data = None
    if req.include_histogram:
        fids_0, fids_1 = [], []
        for s_idx in range(req.hist_samples_per_class):
            img0 = _rasterize_digit(0, N=N, seed=100 + s_idx, jitter=2.2)
            st0 = frqi_encoding(img0[None, ...]).reshape(-1)
            c0 = _compile_image_state(st0, num_qubits, req.depth, req.architecture, min(22, req.iterations), lr=0.15)
            fids_0.append(c0["final_fidelity"])

            img1 = _rasterize_digit(1, N=N, seed=200 + s_idx, jitter=2.2)
            st1 = frqi_encoding(img1[None, ...]).reshape(-1)
            c1 = _compile_image_state(st1, num_qubits, req.depth, req.architecture, min(22, req.iterations), lr=0.15)
            fids_1.append(c1["final_fidelity"])

        hist_data = {
            "digit_0_fidelities": fids_0,
            "digit_1_fidelities": fids_1,
            "mean_fidelity_0": round(float(np.mean(fids_0)), 4),
            "mean_fidelity_1": round(float(np.mean(fids_1)), 4),
        }

    return {
        "backend": "python_numpy_adjoint",
        "mode": "frqi",
        "num_qubits": num_qubits,
        "image_shape": [N, N],
        "architecture": req.architecture,
        "depth": req.depth,
        "parallel_depth": comp["parallel_depth"],
        "ry_gate_count": comp["ry_count"],
        "cnot_gate_count": comp["cnot_count"],
        "final_fidelity": comp["final_fidelity"],
        "mse": round(mse, 5),
        "psnr_db": round(psnr, 2),
        "exact_roundtrip_mse": round(float(np.mean((gray - exact_dec) ** 2)), 8),
        "target_image": np.round(gray, 4).tolist(),
        "decoded_image": np.round(rec_gray, 4).tolist(),
        "history": comp["history"],
        "fidelity_histogram": hist_data,
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 1),
    }


def _build_so4_vqc_tape(num_qubits: int, depth: int) -> list[tuple[str, list[int]]]:
    """
    Exact Section 3 SO(4) linear VQC circuit from low_depth_circuits_mnist.ipynb:
      - First layer: RY(w) for w in range(num_qubits)
      - DEPTH layers of sequential SO(4) blocks on (j, j+1):
        CNOT(j, j+1) -> RY(j) -> RY(j+1) -> CNOT(j, j+1) -> RY(j) -> RY(j+1)
    """
    tape: list[tuple[str, list[int]]] = [("RY", [w]) for w in range(num_qubits)]
    for _ in range(depth):
        for j in range(num_qubits - 1):
            tape.append(("CNOT", [j, j + 1]))
            tape.append(("RY", [j]))
            tape.append(("RY", [j + 1]))
            tape.append(("CNOT", [j, j + 1]))
            tape.append(("RY", [j]))
            tape.append(("RY", [j + 1]))
    return tape


def _vqc_sample_forward_and_z_grad(
    init_state: np.ndarray,
    tape: list[tuple[str, list[int]]],
    params: np.ndarray,
    num_qubits: int,
) -> tuple[float, float, np.ndarray]:
    """
    Exact reverse-mode adjoint gradient of <Z_{num_qubits-1}> with respect to all SO(4) VQC params.
    From <Z_{N-1}>, probs(N-1) = [(1 + z)/2, (1 - z)/2].
    """
    psi = execute_layout(tape, params, num_qubits, init_state=init_state)

    # Measure <Z_{N-1}>: bit 0 vs bit 1 on last wire (LSB in big-endian ordering!)
    p0 = float(np.sum(psi[0::2] ** 2))
    p1 = float(np.sum(psi[1::2] ** 2))

    # Adjoint |lambda> = Z_{N-1} |psi>
    lam = psi.copy()
    lam[1::2] *= -1.0

    param_indices = []
    p_cnt = 0
    for gate, _ in tape:
        if gate == "RY":
            param_indices.append(p_cnt)
            p_cnt += 1
        else:
            param_indices.append(-1)

    dz_dtheta = np.zeros(p_cnt, dtype=np.float64)
    for g_idx in range(len(tape) - 1, -1, -1):
        gate, wires = tape[g_idx]
        if gate == "CNOT":
            psi = _apply_cnot(psi, wires[0], wires[1], num_qubits)
            lam = _apply_cnot(lam, wires[0], wires[1], num_qubits)
        elif gate == "RY":
            w = wires[0]
            p_idx = param_indices[g_idx]
            theta = float(params[p_idx])
            psi = _apply_ry_inplace_or_copy(psi, w, -theta, num_qubits)

            c = math.cos(theta * 0.5)
            s = math.sin(theta * 0.5)
            shape = (1 << w, 2, 1 << (num_qubits - 1 - w))
            p_view = psi.reshape(shape)
            l_view = lam.reshape(shape)
            a = p_view[:, 0, :]
            b = p_view[:, 1, :]
            da = 0.5 * (-s * a - c * b)
            db = 0.5 * (c * a - s * b)
            dz_dtheta[p_idx] = 2.0 * float(np.sum(l_view[:, 0, :] * da + l_view[:, 1, :] * db))

            lam = _apply_ry_inplace_or_copy(lam, w, -theta, num_qubits)

    return p0, p1, dz_dtheta


@router.post("/classify-vqc")
def train_so4_vqc_classifier(req: So4VqcRequest):
    """
    Train the 11-qubit SO(4) Linear VQC Classifier from Section 3 of low_depth_circuits_mnist.ipynb
    on prepared FRQI states (exact or low-depth d=2/4/8 MPS approximations).
    """
    t0 = time.perf_counter()
    num_qubits = 11
    N = 32
    rng = np.random.default_rng(req.seed)

    states_list = []
    labels_list = []
    fidelities_list = []

    for cls_idx, digit in enumerate([req.digit_a, req.digit_b]):
        for i in range(req.samples_per_class):
            img = _rasterize_digit(digit, N=N, seed=req.seed * 100 + cls_idx * 50 + i, jitter=2.0)
            exact_st = frqi_encoding(img[None, ...]).reshape(-1)
            if req.prep_depth == 0:
                states_list.append(exact_st)
                fidelities_list.append(1.0)
            else:
                comp = _compile_image_state(
                    exact_st,
                    num_qubits=num_qubits,
                    depth=req.prep_depth,
                    architecture=req.prep_architecture,
                    iterations=18,
                    lr=0.16,
                )
                states_list.append(comp["final_state"])
                fidelities_list.append(comp["final_fidelity"])
            labels_list.append(cls_idx)

    X_all = np.asarray(states_list, dtype=np.float64)
    y_all = np.asarray(labels_list, dtype=np.int64)
    fids_all = np.asarray(fidelities_list, dtype=np.float64)

    perm = rng.permutation(len(X_all))
    split_pt = int(len(X_all) * (1.0 - req.val_frac))
    tr_idx, va_idx = perm[:split_pt], perm[split_pt:]
    X_tr, y_tr = X_all[tr_idx], y_all[tr_idx]
    X_va, y_va = X_all[va_idx], y_all[va_idx]

    tape = _build_so4_vqc_tape(num_qubits, req.vqc_depth)
    n_params = num_qubits + (num_qubits - 1) * req.vqc_depth * 4
    params = rng.uniform(0.0, 2.0 * math.pi, size=n_params)

    m = np.zeros(n_params, dtype=np.float64)
    v = np.zeros(n_params, dtype=np.float64)
    b1, b2, eps = 0.9, 0.999, 1e-8
    step_cnt = 0

    def eval_split(X_s: np.ndarray, y_s: np.ndarray) -> tuple[float, float, list[dict[str, Any]]]:
        losses = []
        hits = 0
        preds = []
        for idx_s, (st, lbl) in enumerate(zip(X_s, y_s)):
            psi = execute_layout(tape, params, num_qubits, init_state=st)
            p0 = float(np.sum(psi[0::2] ** 2))
            p1 = float(np.sum(psi[1::2] ** 2))
            if req.loss_mode == "softmax_probs":
                mx = max(p0, p1)
                e0, e1 = math.exp(p0 - mx), math.exp(p1 - mx)
                s0, s1 = e0 / (e0 + e1), e1 / (e0 + e1)
                loss = -math.log((s0 if lbl == 0 else s1) + 1e-12)
            else:
                loss = -math.log((p0 if lbl == 0 else p1) + 1e-12)
            losses.append(loss)
            pred = 0 if p0 >= p1 else 1
            if pred == int(lbl):
                hits += 1
            if idx_s < 8:
                preds.append({"true": int(lbl), "pred": pred, "p0": round(p0, 4), "p1": round(p1, 4)})
        return float(np.mean(losses)), float(hits / max(1, len(y_s))), preds

    history = []
    for ep in range(1, req.epochs + 1):
        b_perm = rng.permutation(len(X_tr))
        for start in range(0, len(X_tr), req.batch_size):
            b_idx = b_perm[start : start + req.batch_size]
            grad_acc = np.zeros(n_params, dtype=np.float64)
            for bi in b_idx:
                p0, p1, dz_dtheta = _vqc_sample_forward_and_z_grad(X_tr[bi], tape, params, num_qubits)
                lbl = int(y_tr[bi])
                if req.loss_mode == "softmax_probs":
                    mx = max(p0, p1)
                    e0, e1 = math.exp(p0 - mx), math.exp(p1 - mx)
                    s0, s1 = e0 / (e0 + e1), e1 / (e0 + e1)
                    dL_dp0 = s0 - (1.0 if lbl == 0 else 0.0)
                    dL_dp1 = s1 - (1.0 if lbl == 1 else 0.0)
                    dL_dz = 0.5 * (dL_dp0 - dL_dp1)
                else:
                    dL_dz = (-0.5 / (p0 + 1e-9)) if lbl == 0 else (0.5 / (p1 + 1e-9))
                grad_acc += dL_dz * dz_dtheta

            grad_acc /= float(len(b_idx))
            step_cnt += 1
            m = b1 * m + (1.0 - b1) * grad_acc
            v = b2 * v + (1.0 - b2) * (grad_acc * grad_acc)
            m_hat = m / (1.0 - b1**step_cnt)
            v_hat = v / (1.0 - b2**step_cnt)
            params -= req.lr * m_hat / (np.sqrt(v_hat) + eps)

        tl, ta, _ = eval_split(X_tr, y_tr)
        vl, va, val_preds = eval_split(X_va, y_va)
        history.append(
            {
                "epoch": ep,
                "train_loss": round(tl, 4),
                "val_loss": round(vl, 4),
                "train_acc": round(ta * 100.0, 1),
                "val_acc": round(va * 100.0, 1),
            }
        )

    return {
        "backend": "python_numpy_so4_adjoint",
        "num_qubits": num_qubits,
        "vqc_depth": req.vqc_depth,
        "num_params": n_params,
        "prep_depth": req.prep_depth,
        "prep_architecture": req.prep_architecture,
        "mean_state_prep_fidelity": round(float(np.mean(fids_all)), 4),
        "train_count": int(len(X_tr)),
        "val_count": int(len(X_va)),
        "loss_mode": req.loss_mode,
        "history": history,
        "final_metrics": history[-1] if history else {},
        "sample_predictions": val_preds,
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 1),
    }
