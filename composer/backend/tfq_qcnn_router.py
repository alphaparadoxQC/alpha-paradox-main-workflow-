"""
TensorFlow Quantum — QCNN Backend Router (FastAPI + Vectorized NumPy)
Exact 8-qubit / 4-qubit statevector implementation of /Downloads/qcnn.ipynb:
  - Periodic ring cluster_state_circuit(bits): H^n + CZ(i, (i+1)%n)
  - Tucci 15-param two_qubit_unitary & 6-param two_qubit_pool
  - Reverse-mode exact adjoint differentiation + Adam(MSE)
  - 3-Architecture benchmark: Pure QCNN, Hybrid QCNN + Dense(8), Multi-QConv (3 parallel filters + Dense(8))
"""

import time
import math
from typing import Literal, List, Tuple
import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/qml/tfq", tags=["tfq-qcnn"])


class TfqQcnnRequest(BaseModel):
    num_qubits: Literal[4, 8] = 8
    periodic: bool = True
    n_rounds: int = Field(default=12, ge=4, le=20)
    epochs: int = Field(default=18, ge=4, le=30)
    lr: float = Field(default=0.025, gt=0.001, le=0.2)
    architecture: Literal["compare_all", "qcnn", "hybrid", "multi_qconv"] = "compare_all"
    seed: int = 2026


def _apply_1q(psi: np.ndarray, q: int, n: int, u: np.ndarray) -> np.ndarray:
    t = psi.reshape(1 << q, 2, 1 << (n - 1 - q))
    return np.einsum("ab,ibj->iaj", u, t).reshape(1 << n)


def _apply_2q_pauli_rot(psi: np.ndarray, q0: int, q1: int, n: int, kind: str, theta: float) -> np.ndarray:
    c = math.cos(0.5 * theta)
    s = math.sin(0.5 * theta)
    dim = 1 << n
    m0 = 1 << (n - 1 - q0)
    m1 = 1 << (n - 1 - q1)
    idx = np.arange(dim, dtype=np.int64)
    if kind == "rzz":
        eig = np.where((((idx & m0) != 0) == ((idx & m1) != 0)), 1.0, -1.0)
        return psi * (c - 1j * eig * s)
    partner = idx ^ m0 ^ m1
    if kind == "rxx":
        return c * psi - 1j * s * psi[partner]
    # ryy
    sign = np.where((idx & m1) != 0, 1.0, -1.0)
    return c * psi - 1j * s * sign * psi[partner]


def _apply_scaled_gen(psi: np.ndarray, gate: Tuple, n: int) -> np.ndarray:
    kind, q0, q1, _, sgn = gate
    f = -1j * sgn * (0.5 * math.pi)
    dim = 1 << n
    idx = np.arange(dim, dtype=np.int64)
    if kind == "rx":
        return f * psi[idx ^ (1 << (n - 1 - q0))]
    if kind == "ry":
        m = 1 << (n - 1 - q0)
        # (Y psi)[i] = -i psi[i|m] if bit=0 else +i psi[i^m]
        sign = np.where((idx & m) != 0, 1j, -1j)
        return f * sign * psi[idx ^ m]
    if kind == "rz":
        m = 1 << (n - 1 - q0)
        eig = np.where((idx & m) != 0, -1.0, 1.0)
        return f * eig * psi
    m0 = 1 << (n - 1 - q0)
    m1 = 1 << (n - 1 - q1)
    if kind == "rzz":
        eig = np.where((((idx & m0) != 0) == ((idx & m1) != 0)), 1.0, -1.0)
        return f * eig * psi
    partner = idx ^ m0 ^ m1
    if kind == "rxx":
        return f * psi[partner]
    # ryy
    sign = np.where((idx & m1) != 0, 1.0, -1.0)
    return f * sign * psi[partner]


def _rot1(kind: str, theta: float) -> np.ndarray:
    c = math.cos(0.5 * theta)
    s = math.sin(0.5 * theta)
    if kind == "rx":
        return np.array([[c, -1j * s], [-1j * s, c]], dtype=np.complex128)
    if kind == "ry":
        return np.array([[c, -s], [s, c]], dtype=np.complex128)
    return np.array([[c - 1j * s, 0.0], [0.0, c + 1j * s]], dtype=np.complex128)


def _apply_cnot(psi: np.ndarray, ctrl: int, tgt: int, n: int) -> np.ndarray:
    dim = 1 << n
    mc = 1 << (n - 1 - ctrl)
    mt = 1 << (n - 1 - tgt)
    idx = np.arange(dim, dtype=np.int64)
    swap = np.where((idx & mc) != 0, idx ^ mt, idx)
    return psi[swap]


def _apply_gate(psi: np.ndarray, gate: Tuple, params: np.ndarray, n: int, inv: bool = False) -> np.ndarray:
    kind, q0, q1, pidx, sgn = gate
    if kind == "cnot":
        return _apply_cnot(psi, q0, q1, n)
    theta = (-1.0 if inv else 1.0) * sgn * math.pi * float(params[pidx])
    if kind in ("rx", "ry", "rz"):
        return _apply_1q(psi, q0, n, _rot1(kind, theta))
    return _apply_2q_pauli_rot(psi, q0, q1, n, kind, theta)


def _push_u1(tape: List, q: int, off: int):
    tape.append(("rx", q, -1, off, 1.0))
    tape.append(("ry", q, -1, off + 1, 1.0))
    tape.append(("rz", q, -1, off + 2, 1.0))


def _push_u2(tape: List, q0: int, q1: int, off: int):
    _push_u1(tape, q0, off)
    _push_u1(tape, q1, off + 3)
    tape.append(("rzz", q0, q1, off + 6, 1.0))
    tape.append(("ryy", q0, q1, off + 7, 1.0))
    tape.append(("rxx", q0, q1, off + 8, 1.0))
    _push_u1(tape, q0, off + 9)
    _push_u1(tape, q1, off + 12)


def _push_pool2(tape: List, src: int, sink: int, off: int):
    _push_u1(tape, sink, off)
    _push_u1(tape, src, off + 3)
    tape.append(("cnot", src, sink, -1, 1.0))
    tape.append(("rz", sink, -1, off + 2, -1.0))
    tape.append(("ry", sink, -1, off + 1, -1.0))
    tape.append(("rx", sink, -1, off, -1.0))


def _build_tape(n: int, variant: str, periodic: bool):
    bits = list(range(n))
    tape: List[Tuple] = []

    def add_conv(b_list: List[int], off: int):
        for i in range(0, len(b_list) - 1, 2):
            _push_u2(tape, b_list[i], b_list[i + 1], off)
        for i in range(1, len(b_list), 2):
            nxt = (i + 1) % len(b_list)
            if not periodic and nxt == 0:
                continue
            _push_u2(tape, b_list[i], b_list[nxt], off)

    def add_pool(srcs: List[int], sinks: List[int], off: int):
        for s, k in zip(srcs, sinks):
            _push_pool2(tape, s, k, off)

    if variant == "single_conv":
        h = n // 2
        add_conv(bits, 0)
        add_pool(bits[:h], bits[h:], 15)
        return tape, 21, bits[h:]

    active = bits
    off = 0
    while len(active) > 1:
        add_conv(active, off)
        off += 15
        h = len(active) // 2
        add_pool(active[:h], active[h:], off)
        off += 6
        active = active[h:]
    return tape, off, [n - 1]


def _prepare_cluster_base(n: int, periodic: bool) -> np.ndarray:
    psi = np.full(1 << n, (1.0 / math.sqrt(1 << n)), dtype=np.complex128)
    idx = np.arange(1 << n, dtype=np.int64)
    parity = np.zeros(1 << n, dtype=np.int64)
    for q in range(n):
        nxt = (q + 1) % n
        if not periodic and nxt == 0:
            continue
        parity ^= ((idx >> (n - 1 - q)) & 1) & ((idx >> (n - 1 - nxt)) & 1)
    return psi * np.where(parity == 1, -1.0, 1.0)


def _forward_adjoint(psi_in: np.ndarray, tape: List, params: np.ndarray, readouts: List[int], dldy: np.ndarray, n: int, n_params: int):
    psi = psi_in.copy()
    for gate in tape:
        psi = _apply_gate(psi, gate, params, n, False)
    probs = psi.real * psi.real + psi.imag * psi.imag
    idx = np.arange(1 << n, dtype=np.int64)
    z_masks = [np.where(((idx >> (n - 1 - r)) & 1) == 1, -1.0, 1.0) for r in readouts]
    exps = np.array([float(np.dot(zm, probs)) for zm in z_masks], dtype=np.float64)
    if dldy is None:
        return exps, None
    coeff = np.zeros(1 << n, dtype=np.float64)
    for k, zm in enumerate(z_masks):
        coeff += dldy[k] * zm
    lam = coeff * psi
    grads = np.zeros(n_params, dtype=np.float64)
    for gate in reversed(tape):
        if gate[0] != "cnot":
            dpsi = _apply_scaled_gen(psi, gate, n)
            grads[gate[3]] += 2.0 * float(np.vdot(lam, dpsi).real)
        psi = _apply_gate(psi, gate, params, n, True)
        lam = _apply_gate(lam, gate, params, n, True)
    return exps, grads


@router.post("/qcnn")
def run_tfq_qcnn(req: TfqQcnnRequest):
    t0 = time.perf_counter()
    try:
        n = req.num_qubits
        rng = np.random.default_rng(req.seed)
        base = _prepare_cluster_base(n, req.periodic)

        # Generate exact qcnn.ipynb excitation dataset
        states = []
        labels = []
        for _ in range(req.n_rounds):
            for bit in range(n):
                ang = float(rng.uniform(-math.pi, math.pi))
                lbl = 1.0 if (-0.5 * math.pi <= ang <= 0.5 * math.pi) else -1.0
                states.append(_apply_1q(base, bit, n, _rot1("rx", ang)))
                labels.append(lbl)
        perm = rng.permutation(len(states))
        split = int(0.7 * len(states))
        tr_idx, te_idx = perm[:split], perm[split:]

        arch_list = ["qcnn", "hybrid", "multi_qconv"] if req.architecture == "compare_all" else [req.architecture]
        models_out = {}

        for a_idx, arch in enumerate(arch_list):
            arng = np.random.default_rng(req.seed + 101 * (a_idx + 1))
            is_pure = arch == "qcnn"
            n_branches = 3 if arch == "multi_qconv" else 1
            tape, q_per_b, readouts = _build_tape(n, "full" if is_pure else "single_conv", req.periodic)
            q_total = q_per_b * n_branches
            r_dim = len(readouts) * n_branches
            h_dim = 8

            q_params = arng.uniform(0.0, 2.0, size=q_total)
            w1 = arng.uniform(-1.0 / math.sqrt(r_dim), 1.0 / math.sqrt(r_dim), size=(h_dim, r_dim)) if not is_pure else None
            b1 = np.zeros(h_dim) if not is_pure else None
            w2 = arng.uniform(-1.0 / math.sqrt(h_dim), 1.0 / math.sqrt(h_dim), size=h_dim) if not is_pure else None
            b2 = np.zeros(1) if not is_pure else None

            # Adam states
            mq = np.zeros_like(q_params)
            vq = np.zeros_like(q_params)
            m_c = [np.zeros_like(x) for x in (w1, b1, w2, b2)] if not is_pure else None
            v_c = [np.zeros_like(x) for x in (w1, b1, w2, b2)] if not is_pure else None
            step_t = 0

            def eval_split(indices):
                mse, corr = 0.0, 0
                for si in indices:
                    feats = []
                    for b in range(n_branches):
                        sub = q_params[b * q_per_b:(b + 1) * q_per_b]
                        e, _ = _forward_adjoint(states[si], tape, sub, readouts, None, n, q_per_b)
                        feats.append(e)
                    x = np.concatenate(feats)
                    pred = float(x[0]) if is_pure else float(np.dot(w2, w1 @ x + b1) + b2[0])
                    mse += (pred - labels[si]) ** 2
                    if (1.0 if pred >= 0 else -1.0) == labels[si]:
                        corr += 1
                return mse / max(1, len(indices)), 100.0 * corr / max(1, len(indices))

            history = []
            batch_size = 16
            for ep in range(1, req.epochs + 1):
                order = arng.permutation(tr_idx)
                for start in range(0, len(order), batch_size):
                    batch = order[start:start + batch_size]
                    blen = float(len(batch))
                    gq = np.zeros_like(q_params)
                    if not is_pure:
                        gw1, gb1, gw2, gb2 = np.zeros_like(w1), np.zeros_like(b1), np.zeros_like(w2), np.zeros_like(b2)
                    for si in batch:
                        feats = []
                        for b in range(n_branches):
                            sub = q_params[b * q_per_b:(b + 1) * q_per_b]
                            e, _ = _forward_adjoint(states[si], tape, sub, readouts, None, n, q_per_b)
                            feats.append(e)
                        x = np.concatenate(feats)
                        if is_pure:
                            dldy = np.array([2.0 * (x[0] - labels[si])])
                        else:
                            h_vec = w1 @ x + b1
                            pred = float(np.dot(w2, h_vec) + b2[0])
                            dp = 2.0 * (pred - labels[si])
                            gb2[0] += dp / blen
                            gw2 += (dp * h_vec) / blen
                            dh = dp * w2
                            gb1 += dh / blen
                            gw1 += np.outer(dh, x) / blen
                            dldy = w1.T @ dh
                        r_len = len(readouts)
                        for b in range(n_branches):
                            sub = q_params[b * q_per_b:(b + 1) * q_per_b]
                            _, gs = _forward_adjoint(states[si], tape, sub, readouts, dldy[b * r_len:(b + 1) * r_len], n, q_per_b)
                            gq[b * q_per_b:(b + 1) * q_per_b] += gs / blen

                    step_t += 1
                    c1 = 1.0 - 0.9 ** step_t
                    c2 = 1.0 - 0.999 ** step_t
                    mq = 0.9 * mq + 0.1 * gq
                    vq = 0.999 * vq + 0.001 * (gq * gq)
                    q_params -= req.lr * (mq / c1) / (np.sqrt(vq / c2) + 1e-8)
                    if not is_pure:
                        for arr, g_arr, ma, va in zip((w1, b1, w2, b2), (gw1, gb1, gw2, gb2), m_c, v_c):
                            ma *= 0.9; ma += 0.1 * g_arr
                            va *= 0.999; va += 0.001 * (g_arr * g_arr)
                            arr -= req.lr * (ma / c1) / (np.sqrt(va / c2) + 1e-8)

                tl, ta = eval_split(tr_idx)
                vl, va = eval_split(te_idx)
                history.append({
                    "epoch": ep,
                    "trainLoss": round(tl, 4),
                    "trainAcc": round(ta, 2),
                    "valLoss": round(vl, 4),
                    "valAcc": round(va, 2),
                })

            c_total = 0 if is_pure else (h_dim * r_dim + h_dim + h_dim + 1)
            models_out[arch] = {
                "arch": arch,
                "label": "Pure QCNN" if is_pure else ("Hybrid QCNN + Dense(8)" if arch == "hybrid" else "Multi-QConv (3 Filters + Dense)"),
                "quantumParams": q_total,
                "classicalParams": c_total,
                "totalParams": q_total + c_total,
                "finalTrainLoss": history[-1]["trainLoss"],
                "finalTrainAcc": history[-1]["trainAcc"],
                "finalValLoss": history[-1]["valLoss"],
                "finalValAcc": history[-1]["valAcc"],
                "history": history,
            }

        return {
            "backend": "python-numpy-exact-adjoint",
            "numQubits": n,
            "periodic": req.periodic,
            "trainCount": len(tr_idx),
            "testCount": len(te_idx),
            "models": models_out,
            "runtimeMs": round((time.perf_counter() - t0) * 1000.0, 1),
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"TFQ QCNN simulation failed: {exc}")
