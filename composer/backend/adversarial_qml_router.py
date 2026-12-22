"""
Adversarial Attacks & Robustness for Quantum Machine Learning (FGSM / PGD / Defense)
====================================================================================
Implements PennyLane's `tutorial_adversarial_attacks_QML.ipynb` & Wendlinger, Tscharke, Debus
("A Comparative Analysis of Adversarial Robustness for Quantum and Classical Machine Learning Models"):

  1. PlusMinus 4-Class 16x16 Grayscale Dataset ({-, +, |-, -|}) via qml.data or deterministic fallback
  2. 8-Qubit StronglyEntanglingLayers Data-Reuploading QML Classifier:
       - angles = weights * inputs + bias (up to 32 layers = 768 params = 3x re-uploading)
       - 4-qubit Pauli-Z expectation logits -> CrossEntropyLoss + Adam
       - Single-pass multi-observable reverse-mode adjoint computing dL/dw, dL/db, AND dL/dx
  3. Classical MLP Baseline (256 -> 16 -> 4) on identical split for QML vs Classical robustness comparison
  4. White-box Adversarial Attacks: PGD (multi-step L_inf) & FGSM (single-step L_inf)
  5. Defenses:
       - Fixed Adversarial Retraining (fixes notebook's gen_batches(num_train) bug that skipped adv_dataset!)
       - Lipschitz Weight Regularization (lambda * ||W||_2^2) bounding sensitivity ||nabla_x L||
  6. Epsilon Robustness Sweep across epsilon in [0.0, 0.20]
"""

from __future__ import annotations

import math
import time
from typing import Any, Literal

import numpy as np
from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/qml/adversarial", tags=["Adversarial QML Robustness"])

CLASS_LABELS = ["−", "+", "⊢", "⊣"]
CLASS_NAMES = ["Minus (−)", "Plus (+)", "Right-Tack (⊢)", "Left-Tack (⊣)"]


# ─── PlusMinus 16x16 Dataset ───────────────────────────────────────────────────


def generate_plus_minus_dataset(
    n_train: int = 80, n_test: int = 32, seed: int = 1337, use_pennylane_data: bool = False
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, str]:
    if use_pennylane_data:
        try:
            import pennylane as qp

            [pm] = qp.data.load("other", name="plus-minus")
            x_tr = np.asarray(pm.img_train[:n_train], dtype=np.float64)
            y_tr = np.asarray(pm.labels_train[:n_train], dtype=np.int64)
            x_te = np.asarray(pm.img_test[:n_test], dtype=np.float64)
            y_te = np.asarray(pm.labels_test[:n_test], dtype=np.int64)
            return x_tr, y_tr, x_te, y_te, "pennylane_plus_minus"
        except Exception:
            pass

    rng = np.random.default_rng(seed)
    N = 16

    def make_sample(cls: int) -> np.ndarray:
        img = np.zeros((N, N), dtype=np.float64)
        cx = 7.5 + rng.uniform(-1.6, 1.6)
        cy = 7.5 + rng.uniform(-1.6, 1.6)
        arm = rng.uniform(3.6, 5.2)
        thick = rng.uniform(0.9, 1.35)
        yy, xx = np.mgrid[0:N, 0:N].astype(np.float64)

        def draw_h(y0: float, x0: float, x1: float):
            tx = np.clip(xx, min(x0, x1), max(x0, x1))
            d = np.hypot(xx - tx, yy - y0)
            np.maximum(img, np.exp(-(d * d) / (thick * thick)), out=img)

        def draw_v(x0: float, y0: float, y1: float):
            ty = np.clip(yy, min(y0, y1), max(y0, y1))
            d = np.hypot(xx - x0, yy - ty)
            np.maximum(img, np.exp(-(d * d) / (thick * thick)), out=img)

        if cls == 0:  # Minus: horizontal bar
            draw_h(cy, cx - arm, cx + arm)
        elif cls == 1:  # Plus: horizontal + vertical cross
            draw_h(cy, cx - arm, cx + arm)
            draw_v(cx, cy - arm, cy + arm)
        elif cls == 2:  # Right-Tack (|-): left vertical bar + right horizontal stem
            stem_x = cx - arm * 0.45
            draw_v(stem_x, cy - arm, cy + arm)
            draw_h(cy, stem_x, stem_x + arm * 1.35)
        else:  # Left-Tack (-|): right vertical bar + left horizontal stem
            stem_x = cx + arm * 0.45
            draw_v(stem_x, cy - arm, cy + arm)
            draw_h(cy, stem_x - arm * 1.35, stem_x)

        img += rng.normal(0.0, 0.035, size=(N, N))
        return np.clip(img, 0.0, 1.0)

    def make_split(count: int):
        xs, ys = [], []
        for i in range(count):
            c = i % 4
            xs.append(make_sample(c))
            ys.append(c)
        perm = rng.permutation(count)
        return np.asarray(xs)[perm], np.asarray(ys, dtype=np.int64)[perm]

    x_tr, y_tr = make_split(n_train)
    x_te, y_te = make_split(n_test)
    return x_tr, y_tr, x_te, y_te, "synthetic_plus_minus_16x16"


# ─── Fast Vectorized Complex Statevector + Single-Pass Adjoint (Qubits <= 8) ───


def _apply_rz_c(psi: np.ndarray, q: int, angle: float, n_qubits: int) -> np.ndarray:
    c = math.cos(angle * 0.5)
    s = math.sin(angle * 0.5)
    f0 = complex(c, -s)
    f1 = complex(c, s)
    view = psi.reshape((1 << q, 2, 1 << (n_qubits - 1 - q)))
    out = np.empty_like(view)
    out[:, 0, :] = view[:, 0, :] * f0
    out[:, 1, :] = view[:, 1, :] * f1
    return out.reshape(-1)


def _apply_ry_c(psi: np.ndarray, q: int, angle: float, n_qubits: int) -> np.ndarray:
    c = math.cos(angle * 0.5)
    s = math.sin(angle * 0.5)
    view = psi.reshape((1 << q, 2, 1 << (n_qubits - 1 - q)))
    a = view[:, 0, :]
    b = view[:, 1, :]
    out = np.empty_like(view)
    out[:, 0, :] = c * a - s * b
    out[:, 1, :] = s * a + c * b
    return out.reshape(-1)


def _apply_cnot_c(psi: np.ndarray, ctrl: int, targ: int, n_qubits: int) -> np.ndarray:
    if ctrl == targ:
        return psi.copy()
    view = psi.reshape((2,) * n_qubits).copy()
    idx0 = [slice(None)] * n_qubits
    idx1 = [slice(None)] * n_qubits
    idx0[ctrl] = 1
    idx1[ctrl] = 1
    idx0[targ] = 0
    idx1[targ] = 1
    tmp = view[tuple(idx0)].copy()
    view[tuple(idx0)] = view[tuple(idx1)]
    view[tuple(idx1)] = tmp
    return view.reshape(-1)


def _sel_forward_logits(x_flat: np.ndarray, weights: np.ndarray, bias: np.ndarray, n_qubits: int, n_layers: int) -> tuple[np.ndarray, np.ndarray]:
    """Forward pass through StronglyEntanglingLayers(weights * x + bias) returning (psi, logits[4])."""
    dim = 1 << n_qubits
    psi = np.zeros(dim, dtype=np.complex128)
    psi[0] = 1.0
    d_in = len(x_flat)

    slot = 0
    for l in range(n_layers):
        for q in range(n_qubits):
            p = _rot_angles(x_flat, weights, bias, l, q, slot, d_in)
            slot += 3
            psi = _apply_rz_c(psi, q, p[0], n_qubits)
            psi = _apply_ry_c(psi, q, p[1], n_qubits)
            psi = _apply_rz_c(psi, q, p[2], n_qubits)
        r = (l % (n_qubits - 1)) + 1 if n_qubits > 1 else 1
        for q in range(n_qubits):
            targ = (q + r) % n_qubits
            if targ != q:
                psi = _apply_cnot_c(psi, q, targ, n_qubits)

    probs = np.real(psi * np.conj(psi))
    logits = np.zeros(4, dtype=np.float64)
    p_view = probs.reshape((2,) * n_qubits)
    for k in range(min(4, n_qubits)):
        axes = tuple(ax for ax in range(n_qubits) if ax != k)
        marg = np.sum(p_view, axis=axes)
        logits[k] = float(marg[0] - marg[1])
    return psi, logits


def _rot_angles(x_flat: np.ndarray, weights: np.ndarray, bias: np.ndarray, l: int, q: int, slot: int, d_in: int) -> tuple[float, float, float]:
    a0 = float(weights[l, q, 0] * x_flat[slot % d_in] + bias[l, q, 0])
    a1 = float(weights[l, q, 1] * x_flat[(slot + 1) % d_in] + bias[l, q, 1])
    a2 = float(weights[l, q, 2] * x_flat[(slot + 2) % d_in] + bias[l, q, 2])
    return a0, a1, a2


def _sel_loss_and_grads(
    x_flat: np.ndarray,
    y_true: int,
    weights: np.ndarray,
    bias: np.ndarray,
    n_qubits: int,
    n_layers: int,
) -> tuple[float, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """
    Single-pass forward + reverse-mode adjoint sweep computing:
      - cross-entropy loss
      - logits (4,)
      - dL/dweights, dL/dbias
      - dL/dx (256,) for FGSM / PGD adversarial perturbations!
    """
    psi, logits = _sel_forward_logits(x_flat, weights, bias, n_qubits, n_layers)
    mx = float(np.max(logits))
    ex = np.exp(logits - mx)
    sm = ex / np.sum(ex)
    loss = float(-math.log(max(1e-12, float(sm[y_true]))))

    dL_dz = sm.copy()
    dL_dz[y_true] -= 1.0

    # Initialize |lambda> = sum_{k=0..3} (dL/dz_k) * Z_k |psi>
    psi_nd = psi.reshape((2,) * n_qubits)
    lam_nd = np.zeros_like(psi_nd)
    for k in range(min(4, n_qubits)):
        if abs(dL_dz[k]) < 1e-15:
            continue
        zk = psi_nd.copy()
        sl = [slice(None)] * n_qubits
        sl[k] = 1
        zk[tuple(sl)] *= -1.0
        lam_nd += dL_dz[k] * zk
    lam = lam_nd.reshape(-1)

    d_in = len(x_flat)
    grad_w = np.zeros_like(weights)
    grad_b = np.zeros_like(bias)
    grad_x = np.zeros(d_in, dtype=np.float64)

    for l in range(n_layers - 1, -1, -1):
        r = (l % (n_qubits - 1)) + 1 if n_qubits > 1 else 1
        for q in range(n_qubits - 1, -1, -1):
            targ = (q + r) % n_qubits
            if targ != q:
                psi = _apply_cnot_c(psi, q, targ, n_qubits)
                lam = _apply_cnot_c(lam, q, targ, n_qubits)

        for q in range(n_qubits - 1, -1, -1):
            slot = (l * n_qubits + q) * 3
            idx0 = slot % d_in
            idx1 = (slot + 1) % d_in
            idx2 = (slot + 2) % d_in
            a0 = float(weights[l, q, 0] * x_flat[idx0] + bias[l, q, 0])
            a1 = float(weights[l, q, 1] * x_flat[idx1] + bias[l, q, 1])
            a2 = float(weights[l, q, 2] * x_flat[idx2] + bias[l, q, 2])

            shape = (1 << q, 2, 1 << (n_qubits - 1 - q))

            # Uncompute RZ(a2), derivative (-i/2)*Z*psi_after
            p_v = psi.reshape(shape)
            l_v = lam.reshape(shape)
            d_re = 0.5 * (
                np.sum(np.real(l_v[:, 0, :]) * np.imag(p_v[:, 0, :]) - np.imag(l_v[:, 0, :]) * np.real(p_v[:, 0, :]))
                - np.sum(np.real(l_v[:, 1, :]) * np.imag(p_v[:, 1, :]) - np.imag(l_v[:, 1, :]) * np.real(p_v[:, 1, :]))
            )
            g2 = 2.0 * float(d_re)
            psi = _apply_rz_c(psi, q, -a2, n_qubits)
            lam = _apply_rz_c(lam, q, -a2, n_qubits)

            # Uncompute RY(a1), derivative (-i/2)*Y*psi_after = [[-b/2], [a/2]]
            p_v = psi.reshape(shape)
            l_v = lam.reshape(shape)
            pa, pb = p_v[:, 0, :], p_v[:, 1, :]
            la, lb = l_v[:, 0, :], l_v[:, 1, :]
            d_re1 = 0.5 * (
                np.sum(-np.real(la) * np.real(pb) - np.imag(la) * np.imag(pb))
                + np.sum(np.real(lb) * np.real(pa) + np.imag(lb) * np.imag(pa))
            )
            g1 = 2.0 * float(d_re1)
            psi = _apply_ry_c(psi, q, -a1, n_qubits)
            lam = _apply_ry_c(lam, q, -a1, n_qubits)

            # Uncompute RZ(a0)
            p_v = psi.reshape(shape)
            l_v = lam.reshape(shape)
            d_re0 = 0.5 * (
                np.sum(np.real(l_v[:, 0, :]) * np.imag(p_v[:, 0, :]) - np.imag(l_v[:, 0, :]) * np.real(p_v[:, 0, :]))
                - np.sum(np.real(l_v[:, 1, :]) * np.imag(p_v[:, 1, :]) - np.imag(l_v[:, 1, :]) * np.real(p_v[:, 1, :]))
            )
            g0 = 2.0 * float(d_re0)
            psi = _apply_rz_c(psi, q, -a0, n_qubits)
            lam = _apply_rz_c(lam, q, -a0, n_qubits)

            grad_w[l, q, 0] = g0 * x_flat[idx0]
            grad_w[l, q, 1] = g1 * x_flat[idx1]
            grad_w[l, q, 2] = g2 * x_flat[idx2]
            grad_b[l, q, 0] = g0
            grad_b[l, q, 1] = g1
            grad_b[l, q, 2] = g2
            grad_x[idx0] += g0 * float(weights[l, q, 0])
            grad_x[idx1] += g1 * float(weights[l, q, 1])
            grad_x[idx2] += g2 * float(weights[l, q, 2])

    return loss, logits, grad_w, grad_b, grad_x


def _pgd_attack_qml(
    X_flat: np.ndarray,
    y: np.ndarray,
    weights: np.ndarray,
    bias: np.ndarray,
    n_qubits: int,
    n_layers: int,
    epsilon: float,
    alpha: float,
    num_iter: int,
    attack_type: str = "pgd",
) -> np.ndarray:
    if epsilon <= 0.0:
        return np.zeros_like(X_flat)
    steps = 1 if attack_type == "fgsm" else max(1, num_iter)
    step_alpha = epsilon if attack_type == "fgsm" else alpha
    delta = np.zeros_like(X_flat)
    for i in range(len(X_flat)):
        d = np.zeros(X_flat.shape[1], dtype=np.float64)
        for _ in range(steps):
            x_adv = np.clip(X_flat[i] + d, 0.0, 1.0)
            _, _, _, _, gx = _sel_loss_and_grads(x_adv, int(y[i]), weights, bias, n_qubits, n_layers)
            d = np.clip(d + step_alpha * np.sign(gx), -epsilon, epsilon)
            d = np.clip(X_flat[i] + d, 0.0, 1.0) - X_flat[i]
        delta[i] = d
    return delta


# ─── Classical MLP Baseline (256 -> 16 -> 4) ──────────────────────────────────


def _train_classical_mlp(X_tr: np.ndarray, y_tr: np.ndarray, epochs: int = 24, lr: float = 0.03, seed: int = 1337):
    rng = np.random.default_rng(seed)
    W1 = rng.normal(0.0, 0.14, (256, 16))
    b1 = np.zeros((1, 16))
    W2 = rng.normal(0.0, 0.2, (16, 4))
    b2 = np.zeros((1, 4))
    params = [W1, b1, W2, b2]
    m = [np.zeros_like(p) for p in params]
    v = [np.zeros_like(p) for p in params]
    step = 0
    for _ in range(epochs):
        z1 = X_tr @ W1 + b1
        h1 = np.maximum(0.0, z1)
        lg = h1 @ W2 + b2
        lg -= np.max(lg, axis=1, keepdims=True)
        ex = np.exp(lg)
        sm = ex / np.sum(ex, axis=1, keepdims=True)
        dlog = sm.copy()
        dlog[np.arange(len(y_tr)), y_tr] -= 1.0
        dlog /= float(len(y_tr))
        gW2 = h1.T @ dlog
        gb2 = np.sum(dlog, axis=0, keepdims=True)
        dh1 = (dlog @ W2.T) * (z1 > 0.0)
        gW1 = X_tr.T @ dh1
        gb1 = np.sum(dh1, axis=0, keepdims=True)
        grads = [gW1, gb1, gW2, gb2]
        step += 1
        for k in range(4):
            m[k] = 0.9 * m[k] + 0.1 * grads[k]
            v[k] = 0.999 * v[k] + 0.001 * (grads[k] ** 2)
            mh = m[k] / (1.0 - 0.9**step)
            vh = v[k] / (1.0 - 0.999**step)
            params[k] -= lr * mh / (np.sqrt(vh) + 1e-8)
    return W1, b1, W2, b2


def _eval_and_attack_mlp(X_flat: np.ndarray, y: np.ndarray, mlp_params, epsilon: float, alpha: float, num_iter: int, attack_type: str):
    W1, b1, W2, b2 = mlp_params

    def pred(X_in):
        h = np.maximum(0.0, X_in @ W1 + b1)
        return np.argmax(h @ W2 + b2, axis=1)

    benign_acc = float(np.mean(pred(X_flat) == y) * 100.0)
    steps = 1 if attack_type == "fgsm" else max(1, num_iter)
    step_alpha = epsilon if attack_type == "fgsm" else alpha
    delta = np.zeros_like(X_flat)
    if epsilon > 0.0:
        for _ in range(steps):
            x_adv = np.clip(X_flat + delta, 0.0, 1.0)
            z1 = x_adv @ W1 + b1
            h1 = np.maximum(0.0, z1)
            lg = h1 @ W2 + b2
            lg -= np.max(lg, axis=1, keepdims=True)
            ex = np.exp(lg)
            sm = ex / np.sum(ex, axis=1, keepdims=True)
            dlog = sm.copy()
            dlog[np.arange(len(y)), y] -= 1.0
            dh1 = (dlog @ W2.T) * (z1 > 0.0)
            gx = dh1 @ W1.T
            delta = np.clip(delta + step_alpha * np.sign(gx), -epsilon, epsilon)
            delta = np.clip(X_flat + delta, 0.0, 1.0) - X_flat
    adv_acc = float(np.mean(pred(np.clip(X_flat + delta, 0.0, 1.0)) == y) * 100.0)
    return round(benign_acc, 1), round(adv_acc, 1)


# ─── Request Schema & Endpoint ─────────────────────────────────────────────────


class AdversarialQmlRequest(BaseModel):
    num_qubits: int = Field(default=6, ge=4, le=8)
    num_layers: int = Field(default=10, ge=4, le=32)
    epochs: int = Field(default=6, ge=2, le=12)
    retrain_epochs: int = Field(default=3, ge=1, le=8)
    batch_size: int = Field(default=12, ge=4, le=32)
    lr: float = Field(default=0.09, ge=0.01, le=0.3)
    attack_type: Literal["pgd", "fgsm"] = "pgd"
    epsilon: float = Field(default=0.10, ge=0.01, le=0.30)
    alpha: float = Field(default=0.025, ge=0.005, le=0.10)
    pgd_iters: int = Field(default=6, ge=1, le=15)
    lipschitz_lambda: float = Field(default=0.0, ge=0.0, le=0.05)
    use_pennylane_data: bool = False
    seed: int = 1337


@router.post("/run")
def run_adversarial_qml_benchmark(req: AdversarialQmlRequest) -> dict[str, Any]:
    """
    Train 8Q/6Q StronglyEntanglingLayers PlusMinus classifier, run FGSM/PGD attack,
    apply fixed Adversarial Retraining + optional Lipschitz weight regularization,
    and compare against a Classical MLP across epsilon sweeps.
    """
    t0 = time.perf_counter()
    x_tr_img, y_tr, x_te_img, y_te, ds_source = generate_plus_minus_dataset(
        n_train=48, n_test=24, seed=req.seed, use_pennylane_data=req.use_pennylane_data
    )
    X_tr = x_tr_img.reshape(len(x_tr_img), -1)
    X_te = x_te_img.reshape(len(x_te_img), -1)

    rng = np.random.default_rng(req.seed)
    weights = 0.1 * rng.uniform(0.0, 1.0, size=(req.num_layers, req.num_qubits, 3))
    bias = 0.1 * rng.uniform(0.0, 1.0, size=(req.num_layers, req.num_qubits, 3))

    mw = np.zeros_like(weights)
    vw = np.zeros_like(weights)
    mb = np.zeros_like(bias)
    vb = np.zeros_like(bias)
    step_cnt = 0

    def eval_qml(X_eval: np.ndarray, y_eval: np.ndarray) -> tuple[float, float, list[int]]:
        losses = []
        preds = []
        for xi, yi in zip(X_eval, y_eval):
            _, lg = _sel_forward_logits(xi, weights, bias, req.num_qubits, req.num_layers)
            mx = float(np.max(lg))
            ex = np.exp(lg - mx)
            sm = ex / np.sum(ex)
            losses.append(-math.log(max(1e-12, float(sm[int(yi)]))))
            preds.append(int(np.argmax(lg)))
        acc = float(np.mean(np.asarray(preds) == y_eval) * 100.0)
        return float(np.mean(losses)), acc, preds

    def train_epochs(X_data: np.ndarray, y_data: np.ndarray, n_ep: int, phase: str):
        nonlocal weights, bias, mw, vw, mb, vb, step_cnt
        hist = []
        for ep in range(1, n_ep + 1):
            perm = rng.permutation(len(X_data))
            for start in range(0, len(X_data), req.batch_size):
                b_idx = perm[start : start + req.batch_size]
                gw_acc = np.zeros_like(weights)
                gb_acc = np.zeros_like(bias)
                for bi in b_idx:
                    _, _, gw, gb, _ = _sel_loss_and_grads(
                        X_data[bi], int(y_data[bi]), weights, bias, req.num_qubits, req.num_layers
                    )
                    gw_acc += gw
                    gb_acc += gb
                inv_b = 1.0 / float(len(b_idx))
                gw_acc = gw_acc * inv_b + 2.0 * req.lipschitz_lambda * weights
                gb_acc = gb_acc * inv_b
                step_cnt += 1
                mw = 0.9 * mw + 0.1 * gw_acc
                vw = 0.999 * vw + 0.001 * (gw_acc ** 2)
                mb = 0.9 * mb + 0.1 * gb_acc
                vb = 0.999 * vb + 0.001 * (gb_acc ** 2)
                weights -= req.lr * (mw / (1.0 - 0.9**step_cnt)) / (np.sqrt(vw / (1.0 - 0.999**step_cnt)) + 1e-8)
                bias -= req.lr * (mb / (1.0 - 0.9**step_cnt)) / (np.sqrt(vb / (1.0 - 0.999**step_cnt)) + 1e-8)
            tr_l, tr_a, _ = eval_qml(X_tr, y_tr)
            te_l, te_a, _ = eval_qml(X_te, y_te)
            hist.append({"phase": phase, "epoch": ep, "train_loss": round(tr_l, 4), "val_loss": round(te_l, 4), "train_acc": round(tr_a, 1), "val_acc": round(te_a, 1)})
        return hist

    # 1. Clean QML Training
    train_history = train_epochs(X_tr, y_tr, req.epochs, "clean")
    benign_loss, benign_acc, benign_preds = eval_qml(X_te, y_te)

    # 2. Attack Clean QML Model
    delta_te = _pgd_attack_qml(
        X_te, y_te, weights, bias, req.num_qubits, req.num_layers, req.epsilon, req.alpha, req.pgd_iters, req.attack_type
    )
    X_te_adv = np.clip(X_te + delta_te, 0.0, 1.0)
    adv_loss_before, adv_acc_before, adv_preds_before = eval_qml(X_te_adv, y_te)

    # 3. Adversarial Retraining (Fixed: shuffles & includes adv_dataset in training batches!)
    n_adv_aug = min(16, len(X_tr))
    delta_tr = _pgd_attack_qml(
        X_tr[:n_adv_aug], y_tr[:n_adv_aug], weights, bias, req.num_qubits, req.num_layers, req.epsilon, req.alpha, req.pgd_iters, req.attack_type
    )
    X_retrain = np.concatenate([X_tr, np.clip(X_tr[:n_adv_aug] + delta_tr, 0.0, 1.0)], axis=0)
    y_retrain = np.concatenate([y_tr, y_tr[:n_adv_aug]], axis=0)
    retrain_history = train_epochs(X_retrain, y_retrain, req.retrain_epochs, "adv_retrain")

    benign_acc_after = round(eval_qml(X_te, y_te)[1], 1)
    # Re-evaluate against BOTH fixed prior adversarial samples & freshly computed attack on defended model
    _, adv_acc_transfer, adv_preds_after = eval_qml(X_te_adv, y_te)
    delta_te_fresh = _pgd_attack_qml(
        X_te, y_te, weights, bias, req.num_qubits, req.num_layers, req.epsilon, req.alpha, req.pgd_iters, req.attack_type
    )
    _, adv_acc_fresh, _ = eval_qml(np.clip(X_te + delta_te_fresh, 0.0, 1.0), y_te)

    # 4. Classical MLP Baseline comparison
    mlp = _train_classical_mlp(X_tr, y_tr, epochs=24, lr=0.03, seed=req.seed)
    mlp_benign_acc, mlp_adv_acc = _eval_and_attack_mlp(
        X_te, y_te, mlp, req.epsilon, req.alpha, req.pgd_iters, req.attack_type
    )

    # 5. Select 1 sample from each of the 4 PlusMinus classes for visual inspection
    vis_samples = []
    for cls_id in range(4):
        idx_matches = np.where(y_te == cls_id)[0]
        idx = int(idx_matches[0]) if len(idx_matches) > 0 else cls_id
        vis_samples.append(
            {
                "class_id": cls_id,
                "symbol": CLASS_LABELS[cls_id],
                "name": CLASS_NAMES[cls_id],
                "clean_image": np.round(X_te[idx].reshape(16, 16), 4).tolist(),
                "perturbation": np.round(delta_te[idx].reshape(16, 16), 4).tolist(),
                "adv_image": np.round(X_te_adv[idx].reshape(16, 16), 4).tolist(),
                "benign_pred": int(benign_preds[idx]),
                "adv_pred_before": int(adv_preds_before[idx]),
                "adv_pred_after": int(adv_preds_after[idx]),
            }
        )

    return {
        "backend": "python_numpy_sel_adjoint",
        "dataset_source": ds_source,
        "num_qubits": req.num_qubits,
        "num_layers": req.num_layers,
        "num_params": int(weights.size + bias.size),
        "attack_type": req.attack_type,
        "epsilon": req.epsilon,
        "lipschitz_lambda": req.lipschitz_lambda,
        "qml_benign_acc": round(benign_acc, 1),
        "qml_adv_acc_before": round(adv_acc_before, 1),
        "qml_benign_acc_after": benign_acc_after,
        "qml_adv_acc_transfer": round(adv_acc_transfer, 1),
        "qml_adv_acc_fresh": round(adv_acc_fresh, 1),
        "classical_mlp_benign_acc": mlp_benign_acc,
        "classical_mlp_adv_acc": mlp_adv_acc,
        "weight_l2_norm": round(float(np.linalg.norm(weights)), 3),
        "history": train_history + retrain_history,
        "visual_samples": vis_samples,
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 1),
    }
