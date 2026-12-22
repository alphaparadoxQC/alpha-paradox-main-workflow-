"""
TensorCircuit Phase 2 QML / AI-for-Quantum-Systems Engine:
Neural-Network-Encoded Amortized VQE (NN-VQE).

Adapted from tencent-quantum-lab/tensorcircuit (Apache-2.0 License):
  - nnvqe.ipynb (1D cyclic XXZ model + MERA ansatz + MLP hypernetwork)
  - Reference paper: arXiv:2308.01068 (NN-VQA)

Note on runtime & scientific honesty:
  - Uses native PyTorch complex128/float64 statevector + torch.autograd (NumPy 2.x safe).
  - Evaluates in-distribution (Delta in [-3, 3]) and out-of-distribution extrapolation
    (Delta in [-4, -3) U (3, 4]) directly against Exact Diagonalization (torch.linalg.eigh)
    and independent Single-Point VQE probes on the exact same Hamiltonian and seed.
"""

from __future__ import annotations

import math
import time
from typing import Any

import numpy as np
import torch
import torch.nn as nn

from tc_qml_phase1 import _apply_1q, _apply_2q, _init_zero, _rx_mat, _rz_mat

ATTRIBUTION = (
    "Adapted from tencent-quantum-lab/tensorcircuit (nnvqe.ipynb) — Apache-2.0 License. "
    "Reference: arXiv:2308.01068 (Neural Network Encoded Variational Quantum Algorithms)."
)


def _rxx_mat(theta: torch.Tensor) -> torch.Tensor:
    half = theta * 0.5
    c = torch.cos(half).to(torch.complex128)
    s = (-1j * torch.sin(half)).to(torch.complex128)
    z = torch.zeros((), dtype=torch.complex128)
    return torch.stack([
        torch.stack([c, z, z, s]),
        torch.stack([z, c, s, z]),
        torch.stack([z, s, c, z]),
        torch.stack([s, z, z, c]),
    ])


def _rzz_mat(theta: torch.Tensor) -> torch.Tensor:
    half = (theta * 0.5).to(torch.complex128)
    em = torch.exp(-1j * half)
    ep = torch.exp(1j * half)
    return torch.diag(torch.stack([em, ep, ep, em]))


def _build_xxz_hamiltonian(n: int, delta: float, lamb: float) -> torch.Tensor:
    """
    1D cyclic XXZ Hamiltonian (nnvqe.ipynb cell 4):
      H = sum_i (X_i X_{i+1} + Y_i Y_{i+1} + delta * Z_i Z_{i+1}) + lamb * sum_i Z_i
    """
    dim = 2 ** n
    H = torch.zeros((dim, dim), dtype=torch.complex128)
    for idx in range(dim):
        diag_val = 0.0
        for q in range(n):
            b0 = (idx >> (n - 1 - q)) & 1
            b1 = (idx >> (n - 1 - ((q + 1) % n))) & 1
            z0 = 1.0 if b0 == 0 else -1.0
            z1 = 1.0 if b1 == 0 else -1.0
            diag_val += delta * z0 * z1 + lamb * z0
            # X_i X_{i+1} + Y_i Y_{i+1} flips neighboring opposite spins with coeff 2
            if b0 != b1:
                flipped = idx ^ (1 << (n - 1 - q)) ^ (1 << (n - 1 - ((q + 1) % n)))
                H[idx, flipped] += 2.0
        H[idx, idx] += diag_val
    return H


def _mera_param_plan(n: int, d: int) -> tuple[int, list[tuple[str, int, int]]]:
    """
    Exact MERA gate schedule matching nnvqe.ipynb cell 7 for power-of-2 qubits (n=4),
    and generalized multi-scale strides for n=6.
    """
    ops: list[tuple[str, int, int]] = []
    idx = 0
    for q in range(n):
        ops.append(("rx", q, idx)); idx += 1
        ops.append(("rz", q, idx)); idx += 1
        ops.append(("rx", q, idx)); idx += 1

    if n == 4:
        steps = [2, 1]
    elif n == 6:
        steps = [3, 1]
    else:
        steps = [max(1, n // (2 ** k)) for k in range(1, int(math.log2(n)) + 1)]

    for step in steps:
        for _ in range(d):
            # even pairs
            for i in range(step, n - step, 2 * step):
                j = (i + step) % n
                ops.append(("rxx", i, idx, j)); idx += 1
                ops.append(("rzz", i, idx, j)); idx += 1
            # odd pairs
            for i in range(0, n, 2 * step):
                j = (i + step) % n
                if i != j:
                    ops.append(("rxx", i, idx, j)); idx += 1
                    ops.append(("rzz", i, idx, j)); idx += 1
            # single qubit rotations on active scale sites
            for i in range(0, n, step):
                ops.append(("rx", i, idx)); idx += 1
                ops.append(("rz", i, idx)); idx += 1
    return idx, ops


def _eval_mera_state(params: torch.Tensor, n: int, ops: list[tuple]) -> torch.Tensor:
    psi = _init_zero(n)
    for op in ops:
        kind = op[0]
        if kind == "rx":
            psi = _apply_1q(psi, _rx_mat(params[op[2]]), op[1], n)
        elif kind == "rz":
            psi = _apply_1q(psi, _rz_mat(params[op[2]]), op[1], n)
        elif kind == "rxx":
            psi = _apply_2q(psi, _rxx_mat(params[op[2]]), op[1], op[3], n)
        else:
            psi = _apply_2q(psi, _rzz_mat(params[op[2]]), op[1], op[3], n)
    return psi


class _NnMeraNet(nn.Module):
    def __init__(self, hidden_units: int, n_circuit_params: int) -> None:
        super().__init__()
        self.fc1 = nn.Linear(1, hidden_units)
        self.act = nn.ReLU()
        self.drop = nn.Dropout(0.05)
        self.fc2 = nn.Linear(hidden_units, n_circuit_params)
        nn.init.normal_(self.fc1.weight, std=0.25)
        nn.init.zeros_(self.fc1.bias)
        nn.init.normal_(self.fc2.weight, std=0.2)
        nn.init.zeros_(self.fc2.bias)

    def forward(self, delta_t: torch.Tensor) -> torch.Tensor:
        x = self.drop(self.act(self.fc1(delta_t)))
        return (2.0 * math.pi) * torch.sigmoid(self.fc2(x))


def run_nnvqe_lab(
    n_qubits: int = 4,
    depth: int = 1,
    lamb: float = 0.75,
    hidden_units: int = 16,
    epochs: int = 120,
    lr: float = 0.03,
    n_train: int = 11,
    n_test: int = 33,
    seed: int = 42,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    n = 6 if int(n_qubits) >= 6 else 4
    d = 2 if int(depth) >= 2 else 1
    hidden_units = int(max(8, min(48, hidden_units)))
    epochs = int(max(30, min(300, epochs)))
    n_train = int(max(5, min(21, n_train)))
    n_test = int(max(17, min(65, n_test)))

    torch.manual_seed(seed)
    np.random.seed(seed)

    n_circ_params, ops = _mera_param_plan(n, d)

    # Precompute training & test XXZ Hamiltonians + Exact Diagonalization baseline
    train_deltas = np.linspace(-3.0, 3.0, n_train)
    test_deltas = np.linspace(-4.0, 4.0, n_test)

    train_H = [_build_xxz_hamiltonian(n, float(del_v), lamb) for del_v in train_deltas]
    test_H = [_build_xxz_hamiltonian(n, float(del_v), lamb) for del_v in test_deltas]

    t_ed0 = time.perf_counter()
    ed_energies = [float(torch.linalg.eigvalsh(H)[0].real.item()) for H in test_H]
    ed_ms = (time.perf_counter() - t_ed0) * 1000.0

    # Train NN-VQE hypernetwork over Delta in [-3, 3]
    net = _NnMeraNet(hidden_units, n_circ_params).double()
    opt = torch.optim.Adam(net.parameters(), lr=lr)
    train_curve = []

    t_nn0 = time.perf_counter()
    net.train()
    for ep in range(epochs):
        opt.zero_grad()
        total_e = torch.zeros((), dtype=torch.float64)
        for dv, H in zip(train_deltas, train_H):
            d_in = torch.tensor([[float(dv)]], dtype=torch.float64)
            theta = net(d_in).squeeze(0)
            psi = _eval_mera_state(theta, n, ops)
            e_val = torch.real(torch.vdot(psi, H @ psi))
            total_e = total_e + e_val
        mean_e = total_e / len(train_deltas)
        mean_e.backward()
        opt.step()
        if ep % max(1, epochs // 24) == 0 or ep == epochs - 1:
            train_curve.append({"epoch": ep + 1, "mean_energy": round(float(mean_e.item()), 5)})
    nn_train_ms = (time.perf_counter() - t_nn0) * 1000.0

    # Evaluate amortized NN-VQE across full Delta in [-4, 4] in one forward pass per point
    t_inf0 = time.perf_counter()
    net.eval()
    nn_energies = []
    rel_errors = []
    in_dist_errs = []
    ood_errs = []
    with torch.no_grad():
        for dv, H, e_ed in zip(test_deltas, test_H, ed_energies):
            d_in = torch.tensor([[float(dv)]], dtype=torch.float64)
            theta = net(d_in).squeeze(0)
            psi = _eval_mera_state(theta, n, ops)
            e_pred = float(torch.real(torch.vdot(psi, H @ psi)).item())
            r_err = abs(e_pred - e_ed) / max(1e-9, abs(e_ed))
            nn_energies.append(e_pred)
            rel_errors.append(r_err)
            if -3.0 <= dv <= 3.0:
                in_dist_errs.append(r_err)
            else:
                ood_errs.append(r_err)
    nn_inf_ms = (time.perf_counter() - t_inf0) * 1000.0

    # Fair Single-Point VQE baseline at 3 probe points (including OOD extrapolation probes)
    probe_deltas = [-3.5, 0.0, 3.5]
    single_vqe_probes = []
    single_vqe_total_ms = 0.0
    for dv in probe_deltas:
        H_p = _build_xxz_hamiltonian(n, dv, lamb)
        e_ed_p = float(torch.linalg.eigvalsh(H_p)[0].real.item())
        tp0 = time.perf_counter()
        p_vec = (torch.rand(n_circ_params, dtype=torch.float64) * 2.0 * math.pi).requires_grad_(True)
        popt = torch.optim.Adam([p_vec], lr=0.08)
        for _ in range(min(80, epochs)):
            popt.zero_grad()
            psi = _eval_mera_state(p_vec, n, ops)
            loss = torch.real(torch.vdot(psi, H_p @ psi))
            loss.backward()
            popt.step()
        p_ms = (time.perf_counter() - tp0) * 1000.0
        single_vqe_total_ms += p_ms
        with torch.no_grad():
            e_sp = float(torch.real(torch.vdot(_eval_mera_state(p_vec, n, ops), H_p @ _eval_mera_state(p_vec, n, ops))).item())
            d_in = torch.tensor([[float(dv)]], dtype=torch.float64)
            e_nn_p = float(torch.real(torch.vdot(_eval_mera_state(net(d_in).squeeze(0), n, ops), H_p @ _eval_mera_state(net(d_in).squeeze(0), n, ops))).item())
        single_vqe_probes.append({
            "delta": dv,
            "region": "in_dist" if -3.0 <= dv <= 3.0 else "extrapolation",
            "ed_energy": round(e_ed_p, 5),
            "nnvqe_energy": round(e_nn_p, 5),
            "single_vqe_energy": round(e_sp, 5),
            "nnvqe_rel_err": round(abs(e_nn_p - e_ed_p) / max(1e-9, abs(e_ed_p)), 5),
            "single_vqe_rel_err": round(abs(e_sp - e_ed_p) / max(1e-9, abs(e_ed_p)), 5),
            "single_vqe_ms": round(p_ms, 1),
        })

    nn_param_count = int(sum(p.numel() for p in net.parameters()))
    curve_data = [
        {
            "delta": round(float(dv), 3),
            "in_train_span": bool(-3.0 <= dv <= 3.0),
            "ed_energy": round(e_ed, 5),
            "nnvqe_energy": round(e_nn, 5),
            "rel_error": round(r_err, 5),
        }
        for dv, e_ed, e_nn, r_err in zip(test_deltas, ed_energies, nn_energies, rel_errors)
    ]

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    return {
        "execution_mode": "fastapi_pytorch_statevector",
        "browser_fallback": False,
        "n_qubits": n,
        "depth": d,
        "lamb": lamb,
        "hidden_units": hidden_units,
        "epochs": epochs,
        "lr": lr,
        "n_train": n_train,
        "n_test": n_test,
        "seed": seed,
        "train_span": [-3.0, 3.0],
        "test_span": [-4.0, 4.0],
        "param_counts": {
            "nn_weights": nn_param_count,
            "mera_circuit_params": n_circ_params,
        },
        "metrics": {
            "mean_in_dist_rel_err": round(float(np.mean(in_dist_errs)), 5),
            "mean_ood_rel_err": round(float(np.mean(ood_errs)), 5) if ood_errs else 0.0,
            "max_rel_err": round(float(np.max(rel_errors)), 5),
            "nn_train_ms": round(nn_train_ms, 1),
            "nn_inference_all_ms": round(nn_inf_ms, 2),
            "ed_all_ms": round(ed_ms, 1),
            "single_vqe_3probes_ms": round(single_vqe_total_ms, 1),
        },
        "curve_data": curve_data,
        "train_curve": train_curve,
        "single_vqe_probes": single_vqe_probes,
        "formula": "H_XXZ = ∑(XᵢXᵢ₊₁ + YᵢYᵢ₊₁ + ΔZᵢZᵢ₊₁) + λ∑Zᵢ;  θ(Δ) = 2π·σ(W₂ ReLU(W₁Δ+b₁)+b₂);  RelErr = |E_NNVQE − E_ED| / |E_ED|",
        "simulator_notice": (
            "Exact classical PyTorch complex128 statevector simulation with MERA ansatz. "
            "Notice how relative error can increase outside the shaded training span Δ ∈ [−3, 3] (out-of-distribution extrapolation)."
        ),
        "runtime_ms": elapsed_ms,
        "attribution": ATTRIBUTION,
    }
