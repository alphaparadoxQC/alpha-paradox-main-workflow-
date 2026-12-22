"""
Quantum Optical Neural Network (QONN) & Photonic CV-QNN Backend Engine
References:
  1. Steinbrecher et al. (2019), "Quantum optical neural networks" &
     PennyLane demo "Optimizing a quantum optical neural network"
     - Reck et al. (1994) triangular interferometer mesh (BS(theta, phi)) + Kerr(pi/2)
     - Dual-rail Fock encoding (M=4 modes) / Single-rail (M=2) / GHZ (M=6)
     - NumberOperator photon-count expectations & normalized cosine-squared overlap loss
     - Bounded L-BFGS-B (mirroring nlopt.LD_LBFGS) + optional nlopt / Adam / Powell
  2. Killoran et al. (2018), Continuous-Variable Photonic QNN (1-mode Fock cutoff=10)
"""

from __future__ import annotations

import math
import time
from itertools import combinations_with_replacement
from typing import Any, Optional

import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from scipy.linalg import expm
from scipy.optimize import minimize

router = APIRouter(prefix="/api/qml", tags=["Photonic QONN"])


class PhotonicQonnRequest(BaseModel):
    gate_task: str = "cnot_dual_rail"  # "cnot_dual_rail" | "swap_dual_rail" | "swap_single_rail" | "hom_bunching_2m" | "ghz_6m_fixed" | "custom"
    X: Optional[list[list[int]]] = None
    Y: Optional[list[list[float]]] = None
    num_layers: int = 2
    optimizer: str = "lbfgs"  # "lbfgs" | "adam" | "powell"
    mesh: str = "triangular"  # "triangular" (Reck 1994) | "rectangular" (Clements 2016)
    max_iters: int = 80
    seed: int = 1234
    kerr_phi: float = math.pi / 2
    include_kerr_sweep: bool = False


class PhotonicCvQnnRequest(BaseModel):
    num_layers: int = 4
    cutoff_dim: int = 10
    epochs: int = 90
    lr: float = 0.035
    noise_std: float = 0.14
    seed: int = 0


def _preset_task(gate_task: str) -> tuple[np.ndarray, np.ndarray, str]:
    t = gate_task.lower().strip()
    if t == "swap_dual_rail":
        X = np.array([[1, 0, 1, 0], [1, 0, 0, 1], [0, 1, 1, 0], [0, 1, 0, 1]], dtype=int)
        # Fixed qonn.ipynb line 179 typo: row 2 was [0,0,0,1] (1 photon), corrected to [1,0,0,1]
        Y = np.array([[1, 0, 1, 0], [0, 1, 1, 0], [1, 0, 0, 1], [0, 1, 0, 1]], dtype=float)
        return X, Y, "Dual-Rail SWAP Gate (M=4 Modes · Fixed)"
    if t == "swap_single_rail":
        X = np.array([[0, 1], [1, 0]], dtype=int)
        Y = np.array([[1, 0], [0, 1]], dtype=float)
        return X, Y, "Single-Rail SWAP Gate (M=2 Modes)"
    if t == "hom_bunching_2m":
        X = np.array([[1, 1], [2, 0]], dtype=int)
        Y = np.array([[1, 1], [1, 1]], dtype=float)
        return X, Y, "HOM 2-Photon Bunching Check (M=2 Modes, N=2)"
    if t == "ghz_6m_fixed":
        # Fixed qonn.ipynb line 179 typo: target duplicated [1,0,1,0,1,0] instead of ([1,0,1,0,1,0]+[0,1,0,1,0,1])/2
        X = np.array([[1, 0, 1, 0, 1, 0]], dtype=int)
        Y = np.array([[0.5, 0.5, 0.5, 0.5, 0.5, 0.5]], dtype=float)
        return X, Y, "Dual-Rail 6-Mode GHZ Target (Fixed qonn.ipynb)"
    # Default: Dual-Rail CNOT Gate from Steinbrecher et al. (2019) / PennyLane demo
    X = np.array([[1, 0, 1, 0], [1, 0, 0, 1], [0, 1, 1, 0], [0, 1, 0, 1]], dtype=int)
    Y = np.array([[1, 0, 1, 0], [1, 0, 0, 1], [0, 1, 0, 1], [0, 1, 1, 0]], dtype=float)
    return X, Y, "Dual-Rail CNOT Gate (M=4 Modes)"


def _build_fock_subspace(num_modes: int, total_photons: int) -> tuple[list[tuple[int, ...]], dict[tuple[int, ...], int]]:
    """
    Generate exact photon-number-conserving Fock basis tuples for (num_modes, total_photons).
    Because BS(theta, phi) and Kerr(kappa) commute with total photon number N_hat = sum_w n_w,
    propagation inside the exact N-photon subspace has ZERO truncation error!
    """
    counts: list[tuple[int, ...]] = []
    for combo in combinations_with_replacement(range(num_modes), total_photons):
        occ = [0] * num_modes
        for m in combo:
            occ[m] += 1
        counts.append(tuple(occ))
    # Sort lexicographically descending so standard states are intuitive
    counts.sort(reverse=True)
    index_map = {st: idx for idx, st in enumerate(counts)}
    return counts, index_map


def _bs_two_mode_matrix(max_pair_n: int, theta: float, phi: float) -> list[np.ndarray]:
    """
    Exact unitary matrices for BS(theta, phi) in each pair photon-number sector N_ab = 0..max_pair_n
    via algebraic Schwinger SU(2) mapping:
      a^dag -> t a^dag + r b^dag,  b^dag -> -r^* a^dag + t b^dag
    where t = cos(theta), r = e^{i phi} sin(theta).
    Basis for sector N_ab: |n_a, N_ab - n_a> ordered by n_a = 0..N_ab.
    """
    t = math.cos(theta)
    r = complex(math.cos(phi) * math.sin(theta), math.sin(phi) * math.sin(theta))
    r_conj = r.conjugate()

    blocks: list[np.ndarray] = []
    fact = [math.factorial(k) for k in range(max_pair_n + 1)]
    for N in range(max_pair_n + 1):
        mat = np.zeros((N + 1, N + 1), dtype=np.complex128)
        for na in range(N + 1):
            nb = N - na
            norm_in = 1.0 / math.sqrt(fact[na] * fact[nb])
            # Expand (t A + r B)^na * (-r^* A + t B)^nb
            # Coefficients poly_a[p] for A^p B^{na-p} and poly_b[q] for A^q B^{nb-q}
            for p in range(na + 1):
                c_a = math.comb(na, p) * (t ** p) * (r ** (na - p))
                for q in range(nb + 1):
                    c_b = math.comb(nb, q) * ((-r_conj) ** q) * (t ** (nb - q))
                    out_na = p + q
                    out_nb = N - out_na
                    coeff = norm_in * c_a * c_b * math.sqrt(fact[out_na] * fact[out_nb])
                    mat[out_na, na] += coeff
        blocks.append(mat)
    return blocks


def _reck_wire_pairs(num_modes: int) -> list[tuple[int, int]]:
    """
    Exact Reck et al. (1994) triangular beamsplitter mesh order matching PennyLane's
    `qp.Interferometer(..., mesh='triangular')`:
      M=4 -> [(2,3), (1,2), (0,1), (2,3), (1,2), (2,3)]
    """
    pairs: list[tuple[int, int]] = []
    for n in range(num_modes - 1):
        for k in range(num_modes - 2, n - 1, -1):
            pairs.append((k, k + 1))
    return pairs


def _clements_wire_pairs(num_modes: int) -> list[tuple[int, int]]:
    """
    Clements et al. (2016) rectangular beamsplitter mesh (balanced optical depth M vs Reck 2M-3).
    """
    pairs: list[tuple[int, int]] = []
    for layer in range(num_modes):
        start = layer % 2
        for k in range(start, num_modes - 1, 2):
            pairs.append((k, k + 1))
    return pairs


def _mesh_wire_pairs(num_modes: int, mesh: str = "triangular") -> list[tuple[int, int]]:
    return _clements_wire_pairs(num_modes) if mesh == "rectangular" else _reck_wire_pairs(num_modes)


def _mesh_depth(num_modes: int, mesh: str = "triangular") -> int:
    if num_modes <= 1:
        return 0
    return num_modes if mesh == "rectangular" else max(1, 2 * num_modes - 3)


def _apply_bs_subspace(
    psi: np.ndarray,
    w_a: int,
    w_b: int,
    bs_blocks: list[np.ndarray],
    group_map: list[tuple[list[int], int]],
) -> np.ndarray:
    """Apply two-mode beamsplitter unitary on subspace state vector psi."""
    out = np.zeros_like(psi)
    for indices, n_pair in group_map:
        sub_in = psi[indices]
        if n_pair == 0:
            out[indices[0]] = sub_in[0]
        else:
            out[indices] = bs_blocks[n_pair] @ sub_in
    return out


def _build_pair_groups(
    basis: list[tuple[int, ...]], index_map: dict[tuple[int, ...], int], w_a: int, w_b: int
) -> list[tuple[list[int], int]]:
    """Precompute index slices grouped by fixed spectator occupation counts & total pair photons."""
    seen = set()
    groups: list[tuple[list[int], int]] = []
    for idx, occ in enumerate(basis):
        if idx in seen:
            continue
        n_pair = occ[w_a] + occ[w_b]
        group_indices = []
        for na in range(n_pair + 1):
            nb = n_pair - na
            cand = list(occ)
            cand[w_a] = na
            cand[w_b] = nb
            c_idx = index_map[tuple(cand)]
            seen.add(c_idx)
            group_indices.append(c_idx)
        groups.append((group_indices, n_pair))
    return groups


class PhotonicSubspaceEvaluator:
    def __init__(self, X: np.ndarray, Y: np.ndarray, num_layers: int, kerr_phi: float, mesh: str = "triangular"):
        self.X = X
        self.Y = Y
        self.num_samples, self.num_modes = X.shape
        self.num_layers = num_layers
        self.kerr_phi = kerr_phi
        self.mesh = mesh
        self.pairs = _mesh_wire_pairs(self.num_modes, mesh)
        self.optical_depth = num_layers * (_mesh_depth(self.num_modes, mesh) + 1)
        self.num_bs = len(self.pairs)
        self.vars_per_layer = 2 * self.num_bs  # M * (M - 1)

        # Normalize label vectors once
        y_norms = np.linalg.norm(Y, axis=1, keepdims=True)
        y_norms = np.where(y_norms < 1e-12, 1.0, y_norms)
        self.Y_norm = Y / y_norms

        # Cache distinct total-photon subspaces (e.g., all 4 CNOT inputs share total_photons=2!)
        self.subspaces: dict[int, dict[str, Any]] = {}
        self.sample_subspace_keys: list[int] = []
        self.sample_init_indices: list[int] = []

        for s_idx in range(self.num_samples):
            occ = tuple(int(v) for v in X[s_idx])
            n_tot = sum(occ)
            if n_tot not in self.subspaces:
                basis, idx_map = _build_fock_subspace(self.num_modes, n_tot)
                basis_arr = np.array(basis, dtype=float)  # shape (dim, M)
                # Diagonal Kerr phase exp(i * kerr_phi * sum_w n_w^2)
                kerr_diag = np.exp(1j * kerr_phi * np.sum(basis_arr ** 2, axis=1))
                pair_groups = {pair: _build_pair_groups(basis, idx_map, pair[0], pair[1]) for pair in self.pairs}
                self.subspaces[n_tot] = {
                    "dim": len(basis),
                    "basis_arr": basis_arr,
                    "idx_map": idx_map,
                    "kerr_diag": kerr_diag,
                    "pair_groups": pair_groups,
                }
            self.sample_subspace_keys.append(n_tot)
            self.sample_init_indices.append(self.subspaces[n_tot]["idx_map"][occ])

    def predict_with_details(self, flat_params: np.ndarray) -> tuple[np.ndarray, list[dict[str, Any]]]:
        preds = np.zeros((self.num_samples, self.num_modes), dtype=float)
        details: list[dict[str, Any]] = []
        layers = flat_params.reshape((self.num_layers, self.vars_per_layer))

        max_n = max(self.subspaces.keys()) if self.subspaces else 1
        layer_bs: list[list[list[np.ndarray]]] = []
        for l_idx in range(self.num_layers):
            thetas = layers[l_idx, : self.num_bs]
            phis = layers[l_idx, self.num_bs :]
            bs_list = [_bs_two_mode_matrix(max_n, float(thetas[k]), float(phis[k])) for k in range(self.num_bs)]
            layer_bs.append(bs_list)

        for s_idx in range(self.num_samples):
            n_tot = self.sample_subspace_keys[s_idx]
            sub = self.subspaces[n_tot]
            psi = np.zeros(sub["dim"], dtype=np.complex128)
            psi[self.sample_init_indices[s_idx]] = 1.0

            for l_idx in range(self.num_layers):
                for k_idx, pair in enumerate(self.pairs):
                    psi = _apply_bs_subspace(psi, pair[0], pair[1], layer_bs[l_idx][k_idx], sub["pair_groups"][pair])
                psi = psi * sub["kerr_diag"]

            probs = (psi.real ** 2) + (psi.imag ** 2)
            preds[s_idx] = probs @ sub["basis_arr"]
            bunching = float(np.sum(probs[np.any(sub["basis_arr"] >= 2, axis=1)]))
            y_row = self.Y[s_idx]
            target_prob = None
            if np.allclose(y_row, np.round(y_row)):
                y_key = tuple(int(round(v)) for v in y_row)
                if y_key in sub["idx_map"]:
                    target_prob = round(float(probs[sub["idx_map"][y_key]]), 5)
            details.append({"target_fock_prob": target_prob, "bunching_leakage": round(bunching, 5)})

        return preds, details

    def predict_expectations(self, flat_params: np.ndarray) -> np.ndarray:
        preds, _ = self.predict_with_details(flat_params)
        return preds

    def cost(self, flat_params: np.ndarray) -> float:
        preds = self.predict_expectations(flat_params)
        p_norms = np.linalg.norm(preds, axis=1, keepdims=True)
        p_norms = np.where(p_norms < 1e-12, 1.0, p_norms)
        p_normed = preds / p_norms
        overlaps = np.sum(self.Y_norm * p_normed, axis=1)
        return float(1.0 - np.mean(overlaps ** 2))

    def cost_and_grad(self, flat_params: np.ndarray, eps: float = 1e-6) -> tuple[float, np.ndarray]:
        c0 = self.cost(flat_params)
        grad = np.zeros_like(flat_params, dtype=float)
        probe = flat_params.copy()
        inv_2eps = 0.5 / eps
        for i in range(len(flat_params)):
            v0 = flat_params[i]
            probe[i] = v0 + eps
            cp = self.cost(probe)
            probe[i] = v0 - eps
            cm = self.cost(probe)
            probe[i] = v0
            grad[i] = (cp - cm) * inv_2eps
        return c0, grad


@router.post("/train_photonic_qonn")
def train_photonic_qonn(req: PhotonicQonnRequest) -> dict[str, Any]:
    """
    Execute Steinbrecher et al. (2019) Optical QONN optimization in exact photon-number
    Fock subspaces using L-BFGS-B (equivalent to nlopt.LD_LBFGS), Adam, or Powell.
    """
    t0 = time.perf_counter()
    if req.gate_task == "custom" and req.X and req.Y:
        X = np.array(req.X, dtype=int)
        Y = np.array(req.Y, dtype=float)
        task_name = f"Custom Optical Transformation (M={X.shape[1]} Modes)"
    else:
        X, Y, task_name = _preset_task(req.gate_task)

    if X.ndim != 2 or Y.ndim != 2 or X.shape != Y.shape:
        raise HTTPException(status_code=400, detail="X and Y must have identical 2D shape (num_samples, num_modes).")

    num_layers = max(1, min(6, req.num_layers))
    num_modes = X.shape[1]
    if num_modes < 2 or num_modes > 6:
        raise HTTPException(status_code=400, detail="Supported optical modes M between 2 and 6.")

    mesh_mode = "rectangular" if req.mesh.lower().strip() == "rectangular" else "triangular"
    evaluator = PhotonicSubspaceEvaluator(X, Y, num_layers, req.kerr_phi, mesh_mode)
    total_params = num_layers * evaluator.vars_per_layer
    rng = np.random.default_rng(req.seed)
    var_init = 4.0 * math.pi * rng.random(total_params) - 2.0 * math.pi  # uniform [-2pi, 2pi]

    history: list[dict[str, Any]] = []
    opt_mode = req.optimizer.lower().strip()
    opt_backend = "scipy_lbfgs_b"

    if opt_mode == "adam":
        opt_backend = "adam_exact_fock"
        w = var_init.copy()
        m_v = np.zeros_like(w)
        v_v = np.zeros_like(w)
        lr = 0.05
        iters = max(20, min(250, req.max_iters))
        for it in range(1, iters + 1):
            c_val, g_val = evaluator.cost_and_grad(w)
            history.append({"iter": it, "cost": float(f"{c_val:.6e}")})
            m_v = 0.9 * m_v + 0.1 * g_val
            v_v = 0.999 * v_v + 0.001 * (g_val ** 2)
            m_hat = m_v / (1.0 - 0.9 ** it)
            v_hat = v_v / (1.0 - 0.999 ** it)
            w -= lr * m_hat / (np.sqrt(v_hat) + 1e-8)
            w = np.clip(w, -2.0 * math.pi, 2.0 * math.pi)
        w_opt = w
    elif opt_mode == "powell":
        opt_backend = "scipy_powell_derivative_free"
        eval_count = [0]

        def obj(p: np.ndarray) -> float:
            val = evaluator.cost(p)
            eval_count[0] += 1
            if eval_count[0] <= 250:
                history.append({"iter": eval_count[0], "cost": float(f"{val:.6e}")})
            return val

        bounds = [(-2.0 * math.pi, 2.0 * math.pi)] * total_params
        res = minimize(obj, var_init, method="Powell", bounds=bounds, options={"maxfev": max(120, req.max_iters * 8)})
        w_opt = res.x
    else:
        # Try optional nlopt if user installed it, else exact SciPy L-BFGS-B
        eval_count = [0]

        def obj_and_grad(p: np.ndarray) -> tuple[float, np.ndarray]:
            val, grad = evaluator.cost_and_grad(p)
            eval_count[0] += 1
            history.append({"iter": eval_count[0], "cost": float(f"{val:.6e}")})
            return val, grad

        bounds = [(-2.0 * math.pi, 2.0 * math.pi)] * total_params
        res = minimize(
            obj_and_grad,
            var_init,
            method="L-BFGS-B",
            jac=True,
            bounds=bounds,
            options={"maxiter": max(40, req.max_iters), "ftol": 1e-13, "gtol": 1e-11},
        )
        w_opt = res.x

    final_preds, details = evaluator.predict_with_details(w_opt)
    final_cost = evaluator.cost(w_opt)

    truth_table = []
    for i in range(len(X)):
        truth_table.append({
            "input": X[i].tolist(),
            "predicted": [round(float(v), 4) for v in final_preds[i]],
            "target": [round(float(v), 4) for v in Y[i]],
            "error": round(float(np.linalg.norm(final_preds[i] - Y[i])), 5),
            "targetFockProb": details[i]["target_fock_prob"],
            "bunchingLeakage": details[i]["bunching_leakage"],
        })

    fock_probs = [d["target_fock_prob"] for d in details if d["target_fock_prob"] is not None]
    mean_fock_fid = round(float(np.mean(fock_probs)), 5) if fock_probs else None
    mean_bunching = round(float(np.mean([d["bunching_leakage"] for d in details])), 5)

    layers_reshaped = np.round(w_opt.reshape((num_layers, evaluator.vars_per_layer)), 6).tolist()
    gate_circuit = []
    for l_idx in range(num_layers):
        thetas = layers_reshaped[l_idx][: evaluator.num_bs]
        phis = layers_reshaped[l_idx][evaluator.num_bs :]
        for k_idx, (wa, wb) in enumerate(evaluator.pairs):
            gate_circuit.append({"layer": l_idx, "gate": "BS", "wires": [wa, wb], "params": [round(thetas[k_idx], 3), round(phis[k_idx], 3)]})
        for w in range(num_modes):
            gate_circuit.append({"layer": l_idx, "gate": "Kerr", "wires": [w], "params": [round(req.kerr_phi, 3)]})

    return {
        "backend": opt_backend,
        "task_name": task_name,
        "mesh": mesh_mode,
        "kerr_phi": round(float(req.kerr_phi), 4),
        "optical_depth": evaluator.optical_depth,
        "num_modes": num_modes,
        "num_layers": num_layers,
        "total_params": total_params,
        "subspace_dim": max(s["dim"] for s in evaluator.subspaces.values()),
        "final_cost": float(f"{final_cost:.6e}"),
        "mean_fock_fidelity": mean_fock_fid,
        "mean_bunching_leakage": mean_bunching,
        "evaluations": len(history),
        "history": history,
        "truth_table": truth_table,
        "optimized_weights": layers_reshaped,
        "gate_circuit": gate_circuit,
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


def _displacement_mat(alpha: float, dim: int) -> np.ndarray:
    g = np.zeros((dim, dim), dtype=float)
    for n in range(dim - 1):
        s = math.sqrt(n + 1)
        g[n + 1, n] = alpha * s
        g[n, n + 1] = -alpha * s
    return expm(g)


def _squeezing_mat(r: float, dim: int) -> np.ndarray:
    g = np.zeros((dim, dim), dtype=float)
    hr = 0.5 * r
    for n in range(dim - 2):
        c = hr * math.sqrt((n + 1) * (n + 2))
        g[n, n + 2] = c
        g[n + 2, n] = -c
    return expm(g)


@router.post("/train_cv_qnn")
def train_cv_qnn_backend(req: PhotonicCvQnnRequest) -> dict[str, Any]:
    """Server-side Killoran et al. (2018) 1-mode Fock CV-QNN noisy sine regression."""
    t0 = time.perf_counter()
    D = max(6, min(14, req.cutoff_dim))
    L = max(1, min(6, req.num_layers))
    rng = np.random.default_rng(req.seed + 42)
    xs = np.linspace(-0.88, 0.88, 32)
    ys = np.sin(np.pi * xs) + rng.normal(0.0, req.noise_std, size=len(xs))

    # Pre-encode Fock displacement inputs
    init_states = np.array([_displacement_mat(float(x), D)[:, 0] for x in xs], dtype=np.complex128)
    n_grid = np.arange(D, dtype=float)
    n2_grid = n_grid ** 2

    def forward_one(psi0: np.ndarray, weights: np.ndarray) -> float:
        psi = psi0.copy()
        for l_idx in range(L):
            b = l_idx * 5
            r1, sq, r2, disp, kerr = weights[b], np.clip(weights[b + 1], -1.6, 1.6), weights[b + 2], np.clip(weights[b + 3], -2.0, 2.0), weights[b + 4]
            psi = psi * np.exp(1j * n_grid * r1)
            psi = _squeezing_mat(float(sq), D) @ psi
            psi = psi * np.exp(1j * n_grid * r2)
            psi = _displacement_mat(float(disp), D) @ psi
            psi = psi * np.exp(1j * n2_grid * kerr)
        exp_x = 0.0
        for n in range(D - 1):
            exp_x += 2.0 * math.sqrt(n + 1) * float((psi[n].conjugate() * psi[n + 1]).real)
        return exp_x

    def mse_loss(weights: np.ndarray) -> float:
        preds = np.array([forward_one(st, weights) for st in init_states])
        return float(np.mean((preds - ys) ** 2))

    rng_w = np.random.default_rng(req.seed)
    w = 0.05 * rng_w.normal(size=L * 5)
    m_v = np.zeros_like(w)
    v_v = np.zeros_like(w)
    fd = 1e-4
    history = []

    for ep in range(1, min(140, req.epochs) + 1):
        c0 = mse_loss(w)
        history.append({"iter": ep, "cost": round(c0, 6)})
        grad = np.zeros_like(w)
        probe = w.copy()
        for p in range(len(w)):
            probe[p] = w[p] + fd
            cp = mse_loss(probe)
            probe[p] = w[p] - fd
            cm = mse_loss(probe)
            probe[p] = w[p]
            grad[p] = (cp - cm) / (2.0 * fd)
        m_v = 0.9 * m_v + 0.1 * grad
        v_v = 0.999 * v_v + 0.001 * (grad ** 2)
        m_hat = m_v / (1.0 - 0.9 ** ep)
        v_hat = v_v / (1.0 - 0.999 ** ep)
        w -= req.lr * m_hat / (np.sqrt(v_hat) + 1e-8)

    xs_grid = np.linspace(-1.0, 1.0, 50)
    curve = []
    for xv in xs_grid:
        st0 = _displacement_mat(float(xv), D)[:, 0].astype(np.complex128)
        curve.append({"x": round(float(xv), 4), "yPred": round(forward_one(st0, w), 4), "yClean": round(float(np.sin(np.pi * xv)), 4)})

    return {
        "backend": "scipy_expm_fock",
        "cutoff_dim": D,
        "num_layers": L,
        "num_params": L * 5,
        "final_cost": round(mse_loss(w), 6),
        "history": history,
        "training_data": [{"x": round(float(xv), 4), "y": round(float(yv), 4)} for xv, yv in zip(xs, ys)],
        "curve_predictions": curve,
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
