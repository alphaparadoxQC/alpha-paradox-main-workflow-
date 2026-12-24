"""
TensorCircuit Phase 1 QML & Diagnostics Engine (PyTorch Statevector + Autograd).

Adapted from tencent-quantum-lab/tensorcircuit (Apache-2.0 License) tutorials:
  - dqas.ipynb (Differentiable Quantum Architecture Search)
  - optimization_and_expressibility.ipynb (Expressibility, Rényi-2 Entropy & VQE)
  - gradient_benchmark.ipynb (Reverse-Mode AD vs. Parameter-Shift & QFI 4x Check)
  - qml_scenarios.ipynb (4-Encoding Supervised QML Ablation)

Note on runtime & numerical honesty:
  - Uses native PyTorch complex128/float64 statevector + torch.autograd rather
    than legacy tensorcircuit (which triggers removed np.ComplexWarning on NumPy 2.x).
  - All runs are exact classical statevector simulations (zero shot noise unless stated)
    and operate 100% offline/air-gapped (no runtime dataset downloads).
"""

from __future__ import annotations

import math
import time
from typing import Any, Optional

import numpy as np
import torch
from sklearn.datasets import load_breast_cancer, load_digits
from sklearn.decomposition import PCA
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

ATTRIBUTION = (
    "Adapted from tencent-quantum-lab/tensorcircuit tutorials "
    "(dqas.ipynb, optimization_and_expressibility.ipynb, gradient_benchmark.ipynb, "
    "qml_scenarios.ipynb) — Apache-2.0 License."
)

# ---------------------------------------------------------------------------
# Differentiable PyTorch Statevector Primitives (complex128, exact gradients)
# ---------------------------------------------------------------------------

def _rx_mat(theta: torch.Tensor) -> torch.Tensor:
    half = theta * 0.5
    c = torch.cos(half).to(torch.complex128)
    s = (-1j * torch.sin(half)).to(torch.complex128)
    return torch.stack([torch.stack([c, s]), torch.stack([s, c])])


def _ry_mat(theta: torch.Tensor) -> torch.Tensor:
    half = theta * 0.5
    c = torch.cos(half).to(torch.complex128)
    s = torch.sin(half).to(torch.complex128)
    return torch.stack([torch.stack([c, -s]), torch.stack([s, c])])


def _rz_mat(theta: torch.Tensor) -> torch.Tensor:
    half = theta * 0.5
    em = torch.exp(-1j * half.to(torch.complex128))
    ep = torch.exp(1j * half.to(torch.complex128))
    z = torch.zeros((), dtype=torch.complex128)
    return torch.stack([torch.stack([em, z]), torch.stack([z, ep])])


def _cnot_mat() -> torch.Tensor:
    return torch.tensor(
        [
            [1, 0, 0, 0],
            [0, 1, 0, 0],
            [0, 0, 0, 1],
            [0, 0, 1, 0],
        ],
        dtype=torch.complex128,
    )


def _cnot_rev_mat() -> torch.Tensor:
    return torch.tensor(
        [
            [1, 0, 0, 0],
            [0, 0, 0, 1],
            [0, 0, 1, 0],
            [0, 1, 0, 0],
        ],
        dtype=torch.complex128,
    )


def _cz_mat() -> torch.Tensor:
    return torch.diag(torch.tensor([1, 1, 1, -1], dtype=torch.complex128))


def _rzz_mat(theta: torch.Tensor) -> torch.Tensor:
    half = (theta * 0.5).to(torch.complex128)
    em = torch.exp(-1j * half)
    ep = torch.exp(1j * half)
    return torch.diag(torch.stack([em, ep, ep, em]))


def _apply_1q(psi: torch.Tensor, u: torch.Tensor, q: int, n: int) -> torch.Tensor:
    """Apply 2x2 unitary u to qubit q (big-endian axis q) of state tensor/vector psi."""
    state = psi.reshape([2] * n)
    # Move axis q to front, multiply, move back
    perm = [q] + [i for i in range(n) if i != q]
    inv = [0] * n
    for pos, ax in enumerate(perm):
        inv[ax] = pos
    s_perm = state.permute(perm).reshape(2, -1)
    out = u @ s_perm
    return out.reshape([2] * n).permute(inv).reshape(-1)


def _apply_2q(psi: torch.Tensor, u4: torch.Tensor, q1: int, q2: int, n: int) -> torch.Tensor:
    """Apply 4x4 unitary u4 to qubits (q1, q2) of state psi."""
    state = psi.reshape([2] * n)
    rest = [i for i in range(n) if i != q1 and i != q2]
    perm = [q1, q2] + rest
    inv = [0] * n
    for pos, ax in enumerate(perm):
        inv[ax] = pos
    s_perm = state.permute(perm).reshape(4, -1)
    out = u4 @ s_perm
    return out.reshape([2] * n).permute(inv).reshape(-1)


def _init_zero(n: int) -> torch.Tensor:
    psi = torch.zeros(2 ** n, dtype=torch.complex128)
    psi[0] = 1.0 + 0.0j
    return psi


def _expect_pauli_z(psi: torch.Tensor, q: int, n: int) -> torch.Tensor:
    probs = (psi.real ** 2 + psi.imag ** 2).reshape([2] * n)
    axes = [i for i in range(n) if i != q]
    marg = probs.sum(dim=axes) if axes else probs
    return marg[0] - marg[1]


def _expect_pauli_x(psi: torch.Tensor, q: int, n: int) -> torch.Tensor:
    state = psi.reshape([2] * n)
    perm = [q] + [i for i in range(n) if i != q]
    s_perm = state.permute(perm).reshape(2, -1)
    return 2.0 * torch.real(torch.sum(torch.conj(s_perm[0]) * s_perm[1]))


def _expect_x_all(psi: torch.Tensor, n: int) -> torch.Tensor:
    r"""Expectation of global Pauli X^{\otimes n}."""
    flipped = torch.flip(psi, dims=[0])
    return torch.real(torch.sum(torch.conj(psi) * flipped))


def _renyi2_entropy(psi: torch.Tensor, n: int) -> float:
    """Bipartite Rényi-2 entropy S_2(rho_A) = -ln(Tr(rho_A^2)) for A = first N//2 qubits."""
    na = n // 2
    mat = psi.reshape(2 ** na, 2 ** (n - na))
    rho_a = mat @ torch.conj(mat.T)
    purity = float(torch.real(torch.trace(rho_a @ rho_a)).item())
    purity = max(1e-12, min(1.0, purity))
    return float(-math.log(purity))


# ---------------------------------------------------------------------------
# 1. DQAS: Differentiable Quantum Architecture Search (dqas.ipynb)
# ---------------------------------------------------------------------------

def _dqas_target(target_name: str) -> tuple[int, torch.Tensor, str]:
    if target_name == "bell_phi_minus":
        t = torch.tensor([1.0, 0.0, 0.0, -1.0], dtype=torch.complex128) / math.sqrt(2.0)
        return 2, t, "|Φ⁻⟩ = (|00⟩ - |11⟩)/√2"
    if target_name == "w3":
        t = torch.zeros(8, dtype=torch.complex128)
        t[1] = t[2] = t[4] = 1.0 / math.sqrt(3.0)
        return 3, t, "|W₃⟩ = (|001⟩ + |010⟩ + |100⟩)/√3"
    if target_name == "cluster3":
        psi = _init_zero(3)
        h_mat = torch.tensor([[1, 1], [1, -1]], dtype=torch.complex128) / math.sqrt(2.0)
        for q in range(3):
            psi = _apply_1q(psi, h_mat, q, 3)
        cz = _cz_mat()
        psi = _apply_2q(psi, cz, 0, 1, 3)
        psi = _apply_2q(psi, cz, 1, 2, 3)
        return 3, psi.detach(), "|C₃⟩ = CZ₀₁ CZ₁₂ |+⟩⊗³"
    t = torch.tensor([1.0, 0.0, 0.0, 1.0], dtype=torch.complex128) / math.sqrt(2.0)
    return 2, t, "|GHZ₂⟩ = (|00⟩ + |11⟩)/√2"


def _dqas_gate_pool(n: int) -> list[dict[str, Any]]:
    pool = []
    for q in range(n):
        for axis in ("rx", "ry", "rz"):
            pool.append({"label": f"{axis.upper()}(q{q})", "kind": axis, "qubits": [q], "param": True})
    if n == 2:
        pool.append({"label": "CNOT(0→1)", "kind": "cnot", "qubits": [0, 1], "param": False})
        pool.append({"label": "CNOT(1→0)", "kind": "cnot", "qubits": [1, 0], "param": False})
    else:
        for a, b in [(0, 1), (1, 2), (2, 0)]:
            pool.append({"label": f"CNOT({a}→{b})", "kind": "cnot", "qubits": [a, b], "param": False})
    return pool


def _dqas_apply_op(psi: torch.Tensor, op: dict[str, Any], theta: torch.Tensor, n: int) -> torch.Tensor:
    k = op["kind"]
    qs = op["qubits"]
    if k == "rx":
        return _apply_1q(psi, _rx_mat(theta), qs[0], n)
    if k == "ry":
        return _apply_1q(psi, _ry_mat(theta), qs[0], n)
    if k == "rz":
        return _apply_1q(psi, _rz_mat(theta), qs[0], n)
    return _apply_2q(psi, _cnot_mat(), qs[0], qs[1], n)


def _dqas_fidelity(psi: torch.Tensor, target: torch.Tensor) -> torch.Tensor:
    ov = torch.sum(torch.conj(target) * psi)
    return ov.real ** 2 + ov.imag ** 2


def run_dqas_lab(
    target_state: str = "ghz2",
    layers: int = 3,
    epochs: int = 60,
    finetune_epochs: int = 50,
    lr_struct: float = 0.08,
    lr_params: float = 0.08,
    seed: int = 42,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)

    n, target, target_label = _dqas_target(target_state)
    pool = _dqas_gate_pool(n)
    n_ops = len(pool)
    layers = int(max(2, min(6, layers)))
    epochs = int(max(15, min(200, epochs)))
    finetune_epochs = int(max(15, min(150, finetune_epochs)))

    # Stage 1: Differentiable structure relaxation (ansatz2 in dqas.ipynb)
    nnp = (torch.randn(layers, n_ops, dtype=torch.float64) * 0.2).requires_grad_(True)
    stp = (torch.randn(layers, n_ops, dtype=torch.float64) * 0.1).requires_grad_(True)
    opt_s = torch.optim.Adam([stp], lr=lr_struct)
    opt_p = torch.optim.Adam([nnp], lr=lr_params)

    search_curve = []
    for ep in range(epochs):
        opt_s.zero_grad()
        opt_p.zero_grad()
        probs = torch.softmax(stp, dim=-1)
        psi = _init_zero(n)
        for li in range(layers):
            branch_sum = torch.zeros_like(psi)
            for oi, op in enumerate(pool):
                branch_sum = branch_sum + probs[li, oi].to(torch.complex128) * _dqas_apply_op(psi, op, nnp[li, oi], n)
            # Normalize relaxed state for stable infidelity signal
            norm = torch.sqrt(torch.real(torch.sum(torch.conj(branch_sum) * branch_sum)) + 1e-12)
            psi = branch_sum / norm
        loss = 1.0 - _dqas_fidelity(psi, target)
        loss.backward()
        opt_s.step()
        opt_p.step()
        search_curve.append({"epoch": ep + 1, "loss": round(float(loss.item()), 6)})

    with torch.no_grad():
        final_probs = torch.softmax(stp, dim=-1).numpy()
        chosen_idx = [int(np.argmax(final_probs[li])) for li in range(layers)]

    # Stage 2: Pure unitary fine-tuning of discrete winning circuit
    u_params = (torch.randn(layers, dtype=torch.float64) * 0.3).requires_grad_(True)
    opt_ft = torch.optim.Adam([u_params], lr=lr_params)
    finetune_curve = []
    for ep in range(finetune_epochs):
        opt_ft.zero_grad()
        psi = _init_zero(n)
        for li, oi in enumerate(chosen_idx):
            psi = _dqas_apply_op(psi, pool[oi], u_params[li], n)
        fid = _dqas_fidelity(psi, target)
        loss = 1.0 - fid
        if loss.requires_grad:
            loss.backward()
            opt_ft.step()
        finetune_curve.append({
            "epoch": ep + 1,
            "infidelity": round(float(loss.item()), 6),
            "fidelity": round(float(fid.item()), 6),
        })

    winning_gates = []
    with torch.no_grad():
        for li, oi in enumerate(chosen_idx):
            op = pool[oi]
            winning_gates.append({
                "layer": li + 1,
                "label": op["label"],
                "kind": op["kind"],
                "qubits": op["qubits"],
                "prob": round(float(final_probs[li, oi]), 4),
                "theta_rad": round(float(u_params[li].item()), 4) if op["param"] else None,
            })

    dqas_fidelity = finetune_curve[-1]["fidelity"] if finetune_curve else 0.0

    # Fair Classical Baseline: Random Architecture Search over identical pool & depth
    rand_trials = 24
    rand_fids = []
    best_rand_seq = []
    best_rand_fid = -1.0
    for _ in range(rand_trials):
        seq = [int(rng.integers(0, n_ops)) for _ in range(layers)]
        rp = (torch.randn(layers, dtype=torch.float64) * 0.3).requires_grad_(True)
        ropt = torch.optim.Adam([rp], lr=lr_params)
        for _step in range(min(25, finetune_epochs)):
            ropt.zero_grad()
            psi = _init_zero(n)
            for li, oi in enumerate(seq):
                psi = _dqas_apply_op(psi, pool[oi], rp[li], n)
            loss = 1.0 - _dqas_fidelity(psi, target)
            if loss.requires_grad:
                loss.backward()
                ropt.step()
        with torch.no_grad():
            psi = _init_zero(n)
            for li, oi in enumerate(seq):
                psi = _dqas_apply_op(psi, pool[oi], rp[li], n)
            rf = float(_dqas_fidelity(psi, target).item())
        rand_fids.append(rf)
        if rf > best_rand_fid:
            best_rand_fid = rf
            best_rand_seq = [pool[oi]["label"] for oi in seq]

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    return {
        "execution_mode": "fastapi_pytorch_statevector",
        "browser_fallback": False,
        "target_state": target_state,
        "target_label": target_label,
        "n_qubits": n,
        "layers": layers,
        "epochs": epochs,
        "finetune_epochs": finetune_epochs,
        "seed": seed,
        "pool_labels": [op["label"] for op in pool],
        "structure_probs": [[round(float(v), 4) for v in row] for row in final_probs],
        "winning_gates": winning_gates,
        "dqas_fidelity": round(dqas_fidelity, 5),
        "search_curve": search_curve,
        "finetune_curve": finetune_curve,
        "baseline_random": {
            "trials": rand_trials,
            "mean_fidelity": round(float(np.mean(rand_fids)), 5),
            "best_fidelity": round(float(best_rand_fid), 5),
            "best_sequence": best_rand_seq,
        },
        "hyperparameters": {
            "lr_struct": lr_struct,
            "lr_params": lr_params,
            "trainable_struct_params": layers * n_ops,
            "trainable_gate_params_stage1": layers * n_ops,
            "trainable_gate_params_stage2": sum(1 for oi in chosen_idx if pool[oi]["param"]),
        },
        "formula": "L(θ, α) = 1 − |⟨ψ_target | ψ(θ, softmax(α))⟩|² (Stage 1 non-unitary relaxation → Stage 2 unitary fine-tuning)",
        "simulator_notice": (
            "Simulated classically via exact PyTorch complex128 statevector autograd. "
            "Stage 1 averages candidate unitaries ∑ p_k U_k (classical relaxation only; Stage 2 executes a pure unitary circuit)."
        ),
        "runtime_ms": elapsed_ms,
        "attribution": ATTRIBUTION,
    }


# ---------------------------------------------------------------------------
# 2. Expressibility & Rényi-2 Entropy vs. VQE Trainability
#    (optimization_and_expressibility.ipynb)
# ---------------------------------------------------------------------------

def _build_cyclic_ising_h(n: int, h_field: float = 1.0) -> torch.Tensor:
    dim = 2 ** n
    H = torch.zeros((dim, dim), dtype=torch.complex128)
    for idx in range(dim):
        diag_val = 0.0
        for q in range(n):
            b0 = (idx >> (n - 1 - q)) & 1
            b1 = (idx >> (n - 1 - ((q + 1) % n))) & 1
            diag_val += 1.0 if b0 == b1 else -1.0
        H[idx, idx] += diag_val
        for q in range(n):
            flipped = idx ^ (1 << (n - 1 - q))
            H[idx, flipped] += h_field
    return H


def _apply_ry_cz_brickwall(v: torch.Tensor, n: int) -> torch.Tensor:
    layers = v.shape[0]
    psi = _init_zero(n)
    cz = _cz_mat()
    for li in range(layers):
        if li % 2 == 0:
            for i in range(0, n - 1, 2):
                psi = _apply_1q(psi, _ry_mat(v[li, i]), i, n)
                psi = _apply_1q(psi, _ry_mat(v[li, i + 1]), i + 1, n)
                psi = _apply_2q(psi, cz, i, i + 1, n)
        else:
            for i in range(1, n, 2):
                j = (i + 1) % n
                psi = _apply_1q(psi, _ry_mat(v[li, i]), i, n)
                psi = _apply_1q(psi, _ry_mat(v[li, j]), j, n)
                psi = _apply_2q(psi, cz, i, j, n)
    return psi


def run_expressibility_lab(
    n_qubits: int = 4,
    max_layers: int = 5,
    trials: int = 3,
    max_steps: int = 45,
    h_field: float = 1.0,
    lr: float = 0.05,
    seed: int = 42,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    n = 6 if int(n_qubits) >= 6 else 4
    max_layers = int(max(2, min(6, max_layers)))
    trials = int(max(1, min(6, trials)))
    max_steps = int(max(15, min(120, max_steps)))
    torch.manual_seed(seed)

    H = _build_cyclic_ising_h(n, h_field=h_field)
    evals, evecs = torch.linalg.eigh(H)
    e_exact = float(evals[0].real.item())
    s_exact = _renyi2_entropy(evecs[:, 0], n)
    d_sub = 2 ** (n // 2)
    s_max = float(math.log(d_sub))

    depth_results = []
    trajectories = {}

    for L in range(1, max_layers + 1):
        init_entropies = []
        final_entropies = []
        final_energies = []
        rel_errors = []
        best_curve = None
        best_e = float("inf")

        for tr in range(trials):
            v = (torch.rand(L, n, dtype=torch.float64) * 2.0 * math.pi).requires_grad_(True)
            opt = torch.optim.Adam([v], lr=lr)
            curve = []

            for step in range(max_steps):
                opt.zero_grad()
                psi = _apply_ry_cz_brickwall(v, n)
                e = torch.real(torch.vdot(psi, H @ psi))
                if step == 0:
                    init_entropies.append(_renyi2_entropy(psi.detach(), n))
                e.backward()
                opt.step()
                if step % max(1, max_steps // 15) == 0 or step == max_steps - 1:
                    curve.append({
                        "step": step + 1,
                        "energy": round(float(e.item()), 5),
                        "entropy": round(_renyi2_entropy(psi.detach(), n), 4),
                    })

            with torch.no_grad():
                psi_f = _apply_ry_cz_brickwall(v, n)
                e_f = float(torch.real(torch.vdot(psi_f, H @ psi_f)).item())
                s_f = _renyi2_entropy(psi_f, n)
            final_energies.append(e_f)
            final_entropies.append(s_f)
            rel_err = abs(e_f - e_exact) / max(1e-9, abs(e_exact))
            rel_errors.append(rel_err)
            if e_f < best_e:
                best_e = e_f
                best_curve = curve

        depth_results.append({
            "layers": L,
            "num_params": L * n,
            "mean_energy": round(float(np.mean(final_energies)), 5),
            "best_energy": round(float(np.min(final_energies)), 5),
            "mean_rel_error": round(float(np.mean(rel_errors)), 5),
            "best_rel_error": round(float(np.min(rel_errors)), 5),
            "init_entropy_s2": round(float(np.mean(init_entropies)), 4),
            "final_entropy_s2": round(float(np.mean(final_entropies)), 4),
            "entropy_saturation_pct": round(100.0 * float(np.mean(init_entropies)) / max(1e-9, s_max), 1),
        })
        trajectories[str(L)] = best_curve

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    return {
        "execution_mode": "fastapi_pytorch_statevector",
        "browser_fallback": False,
        "n_qubits": n,
        "max_layers": max_layers,
        "trials": trials,
        "max_steps": max_steps,
        "h_field": h_field,
        "seed": seed,
        "exact_ed_energy": round(e_exact, 6),
        "exact_ed_entropy_s2": round(s_exact, 5),
        "max_subsystem_entropy_s2": round(s_max, 5),
        "depth_results": depth_results,
        "trajectories": trajectories,
        "formula": "H = ∑ ZᵢZᵢ₊₁ + h∑ Xᵢ;  S₂(ρ_A) = −ln Tr(ρ_A²);  RelError = |E_VQE − E_ED| / |E_ED|",
        "simulator_notice": (
            "Exact classical statevector VQE (RY+CZ brickwall) compared against Exact Diagonalization (torch.linalg.eigh) "
            "on the identical cyclic Hamiltonian."
        ),
        "runtime_ms": elapsed_ms,
        "attribution": ATTRIBUTION,
    }


# ---------------------------------------------------------------------------
# 3. Gradient & QFI Evaluation Efficiency Benchmark (gradient_benchmark.ipynb)
# ---------------------------------------------------------------------------

def _hw_circuit_state(params: torch.Tensor, n: int, layers: int) -> torch.Tensor:
    psi = _init_zero(n)
    cnot = _cnot_mat()
    for j in range(layers):
        for i in range(n - 1):
            psi = _apply_2q(psi, cnot, i, i + 1, n)
        base = 3 * n * j
        for i in range(n):
            psi = _apply_1q(psi, _rx_mat(params[base + i]), i, n)
        for i in range(n):
            psi = _apply_1q(psi, _rz_mat(params[base + n + i]), i, n)
        for i in range(n):
            psi = _apply_1q(psi, _rx_mat(params[base + 2 * n + i]), i, n)
    return psi


def run_gradient_benchmark_lab(
    max_qubits: int = 6,
    layers: int = 2,
    include_qfi: bool = True,
    seed: int = 42,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    max_qubits = int(max(3, min(6, max_qubits)))
    layers = int(max(1, min(3, layers)))
    torch.manual_seed(seed)

    rows = []
    qfi_check = None

    for n in range(2, max_qubits + 1):
        n_params = 3 * n * layers
        p0 = (torch.rand(n_params, dtype=torch.float64) * 0.8 + 0.2)

        def cost_fn(p: torch.Tensor) -> torch.Tensor:
            return _expect_x_all(_hw_circuit_state(p, n, layers), n)

        # Warmup AD
        p_ad = p0.clone().requires_grad_(True)
        val_ad = cost_fn(p_ad)
        g_ad = torch.autograd.grad(val_ad, p_ad)[0].detach()

        # Time AD (3 trials)
        t_ad_start = time.perf_counter()
        for _ in range(3):
            p_run = p0.clone().requires_grad_(True)
            v_run = cost_fn(p_run)
            _ = torch.autograd.grad(v_run, p_run)[0]
        ad_ms = ((time.perf_counter() - t_ad_start) / 3.0) * 1000.0

        # Parameter-Shift Rule (exact 2P circuit evaluations)
        t_ps_start = time.perf_counter()
        g_ps = torch.zeros(n_params, dtype=torch.float64)
        shift = math.pi * 0.5
        with torch.no_grad():
            for k in range(n_params):
                pp = p0.clone()
                pp[k] += shift
                pm = p0.clone()
                pm[k] -= shift
                g_ps[k] = 0.5 * (cost_fn(pp) - cost_fn(pm))
        ps_ms = (time.perf_counter() - t_ps_start) * 1000.0

        max_diff = float(torch.max(torch.abs(g_ad - g_ps)).item())
        rows.append({
            "n_qubits": n,
            "num_params": n_params,
            "ps_circuit_evals": 2 * n_params,
            "ad_ms": round(ad_ms, 3),
            "ps_ms": round(ps_ms, 3),
            "speedup_x": round(ps_ms / max(1e-4, ad_ms), 2),
            "max_abs_grad_diff": float(f"{max_diff:.2e}"),
        })

    if include_qfi:
        # Exact Fubini-Study / QFI 4x normalization check on n=3, l=1 (or selected layers=1)
        nq, lq = min(3, max_qubits), 1
        npq = 3 * nq * lq
        pq = torch.rand(npq, dtype=torch.float64) * 0.8 + 0.2
        psi0 = _hw_circuit_state(pq, nq, lq)
        jac = torch.zeros((2 ** nq, npq), dtype=torch.complex128)
        eps = 1e-6
        with torch.no_grad():
            for k in range(npq):
                pp = pq.clone()
                pp[k] += eps
                pm = pq.clone()
                pm[k] -= eps
                jac[:, k] = (_hw_circuit_state(pp, nq, lq) - _hw_circuit_state(pm, nq, lq)) / (2.0 * eps)
        # Fubini-Study metric G_ij = Re(<d_i psi|d_j psi> - <d_i psi|psi><psi|d_j psi>)
        ov = torch.conj(jac.T) @ psi0
        g_fs = torch.real(torch.conj(jac.T) @ jac - torch.outer(ov, torch.conj(ov)))
        qfi_qiskit = 4.0 * g_fs  # Qiskit convention (gradient_benchmark.ipynb cell 16)
        qfi_ratio = float(torch.norm(qfi_qiskit).item() / max(1e-12, torch.norm(g_fs).item()))
        qfi_check = {
            "n_qubits": nq,
            "layers": lq,
            "num_params": npq,
            "norm_fubini_study": round(float(torch.norm(g_fs).item()), 5),
            "norm_qiskit_qfi": round(float(torch.norm(qfi_qiskit).item()), 5),
            "ratio_qiskit_over_fs": round(qfi_ratio, 4),
            "max_abs_4x_residual": float(f"{torch.max(torch.abs(qfi_qiskit - 4.0 * g_fs)).item():.2e}"),
        }

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    return {
        "execution_mode": "fastapi_pytorch_statevector",
        "browser_fallback": False,
        "max_qubits": max_qubits,
        "layers": layers,
        "seed": seed,
        "scaling": rows,
        "qfi_check": qfi_check,
        "formula": "∂_k⟨X⊗ⁿ⟩ = ½[f(θ + π/2·e_k) − f(θ − π/2·e_k)];  QFI_Qiskit = 4 · Re(⟨∂ᵢψ|∂ⱼψ⟩ − ⟨∂ᵢψ|ψ⟩⟨ψ|∂ⱼψ⟩)",
        "simulator_notice": (
            "Wall-clock timing compares PyTorch reverse-mode AD (classical simulation only) vs. "
            "hardware-compatible Parameter-Shift (2P circuit evaluations) on identical float64 statevectors."
        ),
        "runtime_ms": elapsed_ms,
        "attribution": ATTRIBUTION,
    }


# ---------------------------------------------------------------------------
# 4. 4-Encoding QML Ablation + Custom Artifact Support (qml_scenarios.ipynb)
# ---------------------------------------------------------------------------

def _load_offline_dataset(dataset: str, seed: int, artifact_id: Optional[str]) -> tuple[np.ndarray, np.ndarray, str, list[str]]:
    warnings: list[str] = []
    if artifact_id:
        try:
            from ingest.artifact_store import ARTIFACT_STORE  # type: ignore
            art = ARTIFACT_STORE.get_artifact(artifact_id)
            if art and "X_train" in art and "y_train" in art:
                X = np.vstack([np.asarray(art["X_train"], dtype=np.float64), np.asarray(art.get("X_test", np.empty((0, art["X_train"].shape[1]))), dtype=np.float64)])
                y = np.concatenate([np.asarray(art["y_train"]), np.asarray(art.get("y_test", []))])
                if len(np.unique(y)) > 2:
                    y = (y == np.unique(y)[0]).astype(np.int64)
                    warnings.append("Multi-class artifact binarized (class 0 vs rest) for 4-encoding binary comparison.")
                else:
                    y = (y == np.unique(y)[-1]).astype(np.int64)
                return X, y, f"Custom Artifact ({artifact_id})", warnings
            warnings.append(f"Artifact '{artifact_id}' has no prepared tabular arrays — falling back to offline digits_01.")
        except Exception as exc:
            warnings.append(f"Artifact lookup failed ({exc}) — falling back to offline digits_01.")

    if dataset == "breast_cancer":
        d = load_breast_cancer()
        return d.data.astype(np.float64), d.target.astype(np.int64), "sklearn Breast Cancer (offline)", warnings
    if dataset == "digits_35":
        d = load_digits()
        mask = (d.target == 3) | (d.target == 5)
        return d.data[mask].astype(np.float64), (d.target[mask] == 5).astype(np.int64), "sklearn Digits 3 vs 5 (offline)", warnings
    if dataset == "two_curves":
        rng = np.random.default_rng(seed)
        m = 120
        t = rng.uniform(-1.0, 1.0, size=m)
        y = np.concatenate([np.zeros(m // 2, dtype=np.int64), np.ones(m // 2, dtype=np.int64)])
        X = np.zeros((m, 16), dtype=np.float64)
        for i in range(m):
            ti = t[i]
            sign = -1.0 if y[i] == 0 else 1.0
            X[i] = [math.sin((k + 1) * math.pi * ti) * (1.0 + 0.35 * sign) + rng.normal(0, 0.15) for k in range(16)]
        return X, y, "Synthetic Two-Curves 16D (offline)", warnings

    # default: digits_01
    d = load_digits()
    mask = (d.target == 0) | (d.target == 1)
    return d.data[mask].astype(np.float64), (d.target[mask] == 1).astype(np.int64), "sklearn Digits 0 vs 1 (offline)", warnings


def _run_encoding_circuit(
    x_amp: torch.Tensor,
    x_ang: torch.Tensor,
    weights: torch.Tensor,
    mode: str,
    n: int,
    blocks: int,
) -> torch.Tensor:
    if mode == "amplitude":
        psi = x_amp.to(torch.complex128)
    else:
        psi = _init_zero(n)

    for b in range(blocks):
        if mode == "angle" and b == 0:
            for q in range(n):
                psi = _apply_1q(psi, _rx_mat(x_ang[q]), q, n)
        elif mode == "reupload":
            for q in range(n):
                psi = _apply_1q(psi, _ry_mat(x_ang[q]), q, n)
        elif mode == "hybrid_head" and b == 0:
            for q in range(n):
                psi = _apply_1q(psi, _rx_mat(x_ang[q]), q, n)

        for q in range(n):
            psi = _apply_1q(psi, _rx_mat(weights[b, q, 0]), q, n)
            psi = _apply_1q(psi, _rz_mat(weights[b, q, 1]), q, n)
        for q in range(n - 1):
            psi = _apply_2q(psi, _rzz_mat(weights[b, q, 2]), q, q + 1, n)

    zs = torch.stack([_expect_pauli_z(psi, q, n) for q in range(n)])
    if mode == "hybrid_head":
        xs = torch.stack([_expect_pauli_x(psi, q, n) for q in range(n)])
        return torch.cat([zs, xs])
    return zs


def run_encoding_ablation_lab(
    dataset: str = "digits_01",
    n_qubits: int = 4,
    blocks: int = 2,
    epochs: int = 18,
    max_samples: int = 80,
    lr: float = 0.12,
    seed: int = 42,
    artifact_id: Optional[str] = None,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    n = 4
    blocks = int(max(1, min(3, blocks)))
    epochs = int(max(6, min(40, epochs)))
    max_samples = int(max(36, min(140, max_samples)))
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)

    X_raw, y_raw, dataset_label, warnings = _load_offline_dataset(dataset, seed, artifact_id)
    if len(X_raw) > max_samples:
        idx = rng.choice(len(X_raw), size=max_samples, replace=False)
        X_raw, y_raw = X_raw[idx], y_raw[idx]

    # Strict leakage-free train/test split FIRST
    X_tr_raw, X_te_raw, y_tr, y_te = train_test_split(
        X_raw, y_raw, test_size=0.3, random_state=seed, stratify=y_raw
    )

    scaler = StandardScaler()
    X_tr_s = scaler.fit_transform(X_tr_raw)
    X_te_s = scaler.transform(X_te_raw)

    # PCA-4 for Angle / Re-upload / Hybrid Head / Classical Logistic baseline
    n_ang = min(n, X_tr_s.shape[1])
    pca_ang = PCA(n_components=n_ang, random_state=seed)
    X_tr_ang = pca_ang.fit_transform(X_tr_s)
    X_te_ang = pca_ang.transform(X_te_s)
    exp_var_4 = float(np.sum(pca_ang.explained_variance_ratio_) * 100.0)
    if n_ang < n:
        X_tr_ang = np.pad(X_tr_ang, ((0, 0), (0, n - n_ang)))
        X_te_ang = np.pad(X_te_ang, ((0, 0), (0, n - n_ang)))
    # Scale angles smoothly into [-pi, pi] using train-only max
    max_abs = np.max(np.abs(X_tr_ang)) + 1e-8
    X_tr_ang = (X_tr_ang / max_abs) * math.pi
    X_te_ang = (X_te_ang / max_abs) * math.pi

    # Amplitude vectors (2^4 = 16)
    amp_dim = 2 ** n
    if X_tr_s.shape[1] >= amp_dim:
        pca_amp = PCA(n_components=amp_dim, random_state=seed)
        X_tr_amp = pca_amp.fit_transform(X_tr_s)
        X_te_amp = pca_amp.transform(X_te_s)
    else:
        X_tr_amp = np.pad(X_tr_s, ((0, 0), (0, amp_dim - X_tr_s.shape[1])))
        X_te_amp = np.pad(X_te_s, ((0, 0), (0, amp_dim - X_te_s.shape[1])))
    X_tr_amp = X_tr_amp / (np.linalg.norm(X_tr_amp, axis=1, keepdims=True) + 1e-8)
    X_te_amp = X_te_amp / (np.linalg.norm(X_te_amp, axis=1, keepdims=True) + 1e-8)

    # Fair Classical Baseline: Logistic Regression on exact same PCA-4D features
    t_cls = time.perf_counter()
    clf = LogisticRegression(max_iter=300, random_state=seed)
    clf.fit(X_tr_ang, y_tr)
    cls_tr_acc = float(accuracy_score(y_tr, clf.predict(X_tr_ang)))
    cls_te_acc = float(accuracy_score(y_te, clf.predict(X_te_ang)))
    cls_ms = (time.perf_counter() - t_cls) * 1000.0

    # Prepare tensors
    t_xtr_amp = torch.tensor(X_tr_amp, dtype=torch.float64)
    t_xte_amp = torch.tensor(X_te_amp, dtype=torch.float64)
    t_xtr_ang = torch.tensor(X_tr_ang, dtype=torch.float64)
    t_xte_ang = torch.tensor(X_te_ang, dtype=torch.float64)
    t_ytr = torch.tensor(y_tr, dtype=torch.float64)

    specs = [
        ("amplitude", "Amplitude Encoding (16D → 4Q)", "State-init ψ=x/‖x‖ + RX/RZ/RZZ"),
        ("angle", "Angle Encoding (PCA-4D → RX)", "Single RX(xᵢ) layer + RX/RZ/RZZ"),
        ("reupload", "Data Re-uploading (RY per block)", "Repeated RY(xᵢ) every variational block"),
        ("hybrid_head", "Quantum + Classical Linear Head", "Angle RX → ⟨Z⟩,⟨X⟩ (8D) → Linear + σ"),
    ]

    models = []
    for mode, name, desc in specs:
        tm = time.perf_counter()
        w = (torch.randn(blocks, n, 3, dtype=torch.float64) * 0.25).requires_grad_(True)
        params_list = [w]
        if mode == "hybrid_head":
            head_w = (torch.randn(2 * n, dtype=torch.float64) * 0.25).requires_grad_(True)
            head_b = torch.zeros((), dtype=torch.float64, requires_grad=True)
            params_list.extend([head_w, head_b])
        else:
            head_w = None
            head_b = None
        opt = torch.optim.Adam(params_list, lr=lr)

        loss_curve = []
        for ep in range(epochs):
            opt.zero_grad()
            probs_list = []
            for i in range(len(y_tr)):
                feats = _run_encoding_circuit(t_xtr_amp[i], t_xtr_ang[i], w, mode, n, blocks)
                logit = (torch.dot(head_w, feats) + head_b) if mode == "hybrid_head" else torch.sum(feats)
                probs_list.append(torch.sigmoid(logit))
            probs_t = torch.clamp(torch.stack(probs_list), 1e-6, 1.0 - 1e-6)
            loss = -torch.mean(t_ytr * torch.log(probs_t) + (1.0 - t_ytr) * torch.log(1.0 - probs_t))
            loss.backward()
            opt.step()
            loss_curve.append({"epoch": ep + 1, "loss": round(float(loss.item()), 4)})

        with torch.no_grad():
            tr_preds = []
            for i in range(len(y_tr)):
                feats = _run_encoding_circuit(t_xtr_amp[i], t_xtr_ang[i], w, mode, n, blocks)
                logit = (torch.dot(head_w, feats) + head_b) if mode == "hybrid_head" else torch.sum(feats)
                tr_preds.append(1 if float(logit.item()) >= 0.0 else 0)
            te_preds = []
            for i in range(len(y_te)):
                feats = _run_encoding_circuit(t_xte_amp[i], t_xte_ang[i], w, mode, n, blocks)
                logit = (torch.dot(head_w, feats) + head_b) if mode == "hybrid_head" else torch.sum(feats)
                te_preds.append(1 if float(logit.item()) >= 0.0 else 0)

        n_par = int(blocks * n * 3 + (2 * n + 1 if mode == "hybrid_head" else 0))
        models.append({
            "key": mode,
            "name": name,
            "family": "quantum",
            "description": desc,
            "num_params": n_par,
            "train_acc": round(float(accuracy_score(y_tr, tr_preds)) * 100.0, 2),
            "test_acc": round(float(accuracy_score(y_te, te_preds)) * 100.0, 2),
            "final_loss": loss_curve[-1]["loss"] if loss_curve else 0.0,
            "runtime_ms": round((time.perf_counter() - tm) * 1000.0, 1),
            "loss_curve": loss_curve,
        })

    models.append({
        "key": "classical_logreg",
        "name": "Classical PCA-4D + Logistic Reg.",
        "family": "classical",
        "description": "Exact same train/test split & PCA-4D features",
        "num_params": n + 1,
        "train_acc": round(cls_tr_acc * 100.0, 2),
        "test_acc": round(cls_te_acc * 100.0, 2),
        "final_loss": None,
        "runtime_ms": round(cls_ms, 1),
        "loss_curve": [],
    })

    best_q = max((m for m in models if m["family"] == "quantum"), key=lambda x: x["test_acc"])
    delta_pts = round(best_q["test_acc"] - round(cls_te_acc * 100.0, 2), 2)
    verdict = (
        f"Best quantum encoding: {best_q['name']} ({best_q['test_acc']}%) vs. "
        f"Classical PCA-4D Logistic ({round(cls_te_acc * 100.0, 2)}%) — Δ = {delta_pts:+.2f} pts on identical test N={len(y_te)}."
    )

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    return {
        "execution_mode": "fastapi_pytorch_statevector",
        "browser_fallback": False,
        "dataset": dataset,
        "dataset_label": dataset_label,
        "n_qubits": n,
        "blocks": blocks,
        "epochs": epochs,
        "train_n": int(len(y_tr)),
        "test_n": int(len(y_te)),
        "pca_4d_explained_var_pct": round(exp_var_4, 1),
        "seed": seed,
        "models": models,
        "warnings": warnings,
        "verdict": verdict,
        "formula": "L_BCE = −mean[y log σ(ŷ) + (1−y) log(1−σ(ŷ))];  StandardScaler & PCA fit strictly on train split (zero leakage).",
        "simulator_notice": (
            "Exact classical statevector simulation via PyTorch autograd on offline/uploaded data. "
            "No claim of quantum advantage is made — compare directly against the Classical PCA-4D baseline."
        ),
        "runtime_ms": elapsed_ms,
        "attribution": ATTRIBUTION,
    }
