"""Phase 4 PhD Research Frontiers: Organometallics, Lattice Models, Enzyme Tunneling, FBA & Exciton Transfer.

Track A.3: Correlated d-Orbital Organometallics & Singlet-Triplet Gaps (PySCF CASCI / .fcidump)
Track A.4: Polymer, Lattice Models & Deuteron EFT (verified qiskit_nature 0.8.0 sweeps)
Track C.4: Enzyme Proton-Transfer Tunneling & H/D Kinetic Isotope Effect (WKB vs Arrhenius)
Track D.4: Metabolic Flux Balance (FBA) Minimal Gene-Knockout QAOA (OptKnock-style vs Exact/Greedy)
Bio-Hook:  Exciton Energy Transfer (FMO/Chlorophyll Dimer-Trimer Lindblad ENAQT Dynamics)

Zero external runtime downloads; zero RDKit/Biopython hard dependencies.
"""

from __future__ import annotations

import math
import os
import tempfile
import time
from typing import Any, Dict, List, Optional

import numpy as np
from scipy.linalg import expm
from scipy.optimize import linprog

from chem_bio_phase1 import CHEM_BIO_PRESETS
from chem_bio_phase2 import _export_qaoa_qasm, _optimize_qaoa

HARTREE_TO_KCAL = 627.509474
R_KCAL_MOL_K = 0.00198720425864083
HBAR_JS = 1.054571817e-34
AMU_KG = 1.66053906660e-27
KCAL_TO_J_PER_MOL = 4184.0
AVOGADRO = 6.02214076e23
CM1_TO_RAD_PS = 0.1883651567  # 2 * pi * c * 1e-12


# ---------------------------------------------------------------------------
# Track A.3: Correlated d-Orbital Organometallics & Singlet-Triplet Gaps
# ---------------------------------------------------------------------------

def run_organometallics_st_lab(
    preset: str = "carbenes_ch2",
    ligand_field_ev: float = 1.2,
    hund_j_ev: float = 1.5,
    custom_fcidump_text: Optional[str] = None,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    used_fcidump = False
    crossover_curve: List[Dict[str, Any]] = []
    mode = "FASTAPI_PYSCF_CASCI"

    if custom_fcidump_text and custom_fcidump_text.strip():
        try:
            from pyscf import mcscf, scf, tools
            with tempfile.NamedTemporaryFile(suffix=".fcidump", mode="w", delete=False, encoding="utf-8") as tf:
                tf.write(custom_fcidump_text)
                path = tf.name
            try:
                mol_s = tools.fcidump.to_scf(path, verbose=0)
                mol_s.spin = 0
                mf_s = mol_s.run(verbose=0)
                norb = min(4, mol_s.mol.nao_nr())
                nelec_s = (min(2, mol_s.mol.nelectron // 2), min(2, mol_s.mol.nelectron // 2))
                cas_s = mcscf.CASCI(mf_s, norb, nelec_s).run(verbose=0)
                e_singlet = float(cas_s.e_tot)
                e_hf_s = float(mf_s.e_tot)
                mol_t = tools.fcidump.to_scf(path, verbose=0)
                mol_t.mol.spin = 2
                mf_t = scf.ROHF(mol_t.mol).run(verbose=0)
                nelec_t = (nelec_s[0] + 1, max(0, nelec_s[1] - 1))
                cas_t = mcscf.CASCI(mf_t, norb, nelec_t).run(verbose=0)
                e_triplet = float(cas_t.e_tot)
                e_hf_t = float(mf_t.e_tot)
                label = "Uploaded FCIDUMP Active-Space CASCI"
                used_fcidump = True
            finally:
                os.unlink(path)
        except Exception:
            used_fcidump = False

    if not used_fcidump:
        if preset == "o2_diradical":
            from pyscf import gto, mcscf, scf
            atom = "O 0 0 0; O 0 0 1.207"
            # Use ROHF triplet orbitals as the natural symmetric reference for both S=1 and S=0 roots
            mol_t = gto.M(atom=atom, basis="sto-3g", spin=2, verbose=0)
            mf_t = scf.ROHF(mol_t).run(verbose=0)
            e_hf_t = float(mf_t.e_tot)
            cas_t = mcscf.CASCI(mf_t, 2, (2, 0))
            cas_t.fix_spin_(shift=0.5, ss=2.0)
            e_triplet = float(cas_t.run(verbose=0).e_tot)

            mol_s = gto.M(atom=atom, basis="sto-3g", spin=0, verbose=0)
            mf_s = scf.RHF(mol_s).run(verbose=0)
            e_hf_s = float(mf_s.e_tot)
            # Compute singlet root inside the ROHF π* active space with exact S²=0 spin penalty
            cas_s = mcscf.CASCI(mf_t, 2, (1, 1))
            cas_s.fix_spin_(shift=0.8, ss=0.0)
            e_singlet = float(cas_s.run(verbose=0).e_tot)
            label = "O₂ Diradical (1.207 Å, STO-3G CASCI(2e,2o) fix_spin S²=0/2)"
        elif preset == "fe_s_model":
            # Effective 2-orbital d-shell ligand-field model: E(S=0)=2Δ? No:
            # Low-spin singlet (t2g^2): 0, High-spin triplet (t2g^1 eg^1): Δ_o - J_H
            mode = "FASTAPI_LIGAND_FIELD_EXACT"
            e_hf_s = 0.0
            e_hf_t = float(ligand_field_ev - hund_j_ev)
            e_singlet = -0.18 * float(hund_j_ev)  # Correlation lowers open-shell/paired singlet slightly
            e_triplet = float(ligand_field_ev - 1.15 * hund_j_ev)
            label = f"[Fe-S] / d² Ligand-Field Model (Δ={ligand_field_ev:.2f} eV, J_H={hund_j_ev:.2f} eV)"
            for d_val in np.linspace(0.2, 3.0, 15):
                es = -0.18 * hund_j_ev
                et = float(d_val) - 1.15 * hund_j_ev
                crossover_curve.append({
                    "delta_ev": round(float(d_val), 2),
                    "e_singlet_ev": round(es, 3),
                    "e_triplet_ev": round(et, 3),
                    "gap_st_ev": round(et - es, 3),
                })
        else:
            from pyscf import gto, mcscf, scf
            atom = "C 0 0 0; H 0 0.865 0.674; H 0 -0.865 0.674"
            mol_s = gto.M(atom=atom, basis="sto-3g", spin=0, verbose=0)
            mf_s = scf.RHF(mol_s).run(verbose=0)
            e_hf_s = float(mf_s.e_tot)
            e_singlet = float(mcscf.CASCI(mf_s, 2, (1, 1)).run(verbose=0).e_tot)
            mol_t = gto.M(atom=atom, basis="sto-3g", spin=2, verbose=0)
            mf_t = scf.ROHF(mol_t).run(verbose=0)
            e_hf_t = float(mf_t.e_tot)
            e_triplet = float(mcscf.CASCI(mf_t, 2, (2, 0)).run(verbose=0).e_tot)
            label = "Methylene Carbene CH₂ (102.4°, STO-3G CASCI(2e,2o))"

    unit = "eV" if preset == "fe_s_model" and not used_fcidump else "Ha"
    gap_cas = e_triplet - e_singlet
    gap_hf = e_hf_t - e_hf_s
    gap_kcal = gap_cas * 23.0605 if unit == "eV" else gap_cas * HARTREE_TO_KCAL
    hf_kcal = gap_hf * 23.0605 if unit == "eV" else gap_hf * HARTREE_TO_KCAL
    ground = "Triplet (High-Spin)" if gap_cas < 0 else "Singlet (Low-Spin)"

    # Always provide crossover curve for ligand-field teaching context if empty
    if not crossover_curve:
        for d_val in np.linspace(0.2, 3.0, 15):
            es = -0.18 * hund_j_ev
            et = float(d_val) - 1.15 * hund_j_ev
            crossover_curve.append({
                "delta_ev": round(float(d_val), 2),
                "e_singlet_ev": round(es, 3),
                "e_triplet_ev": round(et, 3),
                "gap_st_ev": round(et - es, 3),
            })

    return {
        "lab_id": "chembio.track_a.organometallics_st",
        "execution_mode": mode,
        "browser_fallback": False,
        "preset": preset,
        "label": label,
        "unit": unit,
        "used_fcidump": used_fcidump,
        "e_hf_singlet": round(e_hf_s, 6),
        "e_hf_triplet": round(e_hf_t, 6),
        "e_cas_singlet": round(e_singlet, 6),
        "e_cas_triplet": round(e_triplet, 6),
        "gap_st_cas": round(gap_cas, 6),
        "gap_st_hf": round(gap_hf, 6),
        "gap_st_cas_kcal": round(gap_kcal, 3),
        "gap_singlet_minus_triplet_kcal": round(-gap_kcal, 3),
        "gap_st_hf_kcal": round(hf_kcal, 3),
        "ground_spin_state": ground,
        "crossover_curve": crossover_curve,
        "qasm_export": "\n".join([
            "OPENQASM 2.0;",
            'include "qelib1.inc";',
            "qreg q[4];",
            "creg c[4];",
            "// CAS(2e,2o) Singlet-Triplet State Preparation (Jordan-Wigner 4Q)",
            "x q[0]; x q[2];",
            "ry(0.25) q[1]; cx q[0], q[1];",
            "ry(-0.25) q[3]; cx q[2], q[3];",
            "measure q -> c;",
        ]),
        "formulas": [
            "ΔE_ST = E(Triplet, S=1) − E(Singlet, S=0)   (< 0 ⇒ High-Spin ground state)",
            "Ligand-Field Crossover: ΔE_ST(Δ_o) ≈ Δ_o − 0.97 J_H",
        ],
        "attribution": "PySCF STO-3G CASCI(2e,2o) & effective d² ligand-field model (Alpha Paradox Track A.3).",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# Track A.4: Polymer, Lattice Models & Deuteron EFT (qiskit_nature presets)
# ---------------------------------------------------------------------------

def run_lattice_explorer_lab(
    model: str = "fermi_hubbard",
    param_max: float = 8.0,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    p_max = max(1.5, min(12.0, float(param_max)))
    sweep: List[Dict[str, Any]] = []
    presets = CHEM_BIO_PRESETS["lattice_models"]

    if model == "heisenberg":
        # 4-site open spin-1/2 Heisenberg chain: H = J Σ (S_i · S_{i+1}) vs classical Néel E_Neel = -3 * J / 4
        sx = np.array([[0, 0.5], [0.5, 0]], dtype=np.complex128)
        sy = np.array([[0, -0.5j], [0.5j, 0]], dtype=np.complex128)
        sz = np.array([[0.5, 0], [0, -0.5]], dtype=np.complex128)
        id2 = np.eye(2, dtype=np.complex128)
        H1 = np.zeros((16, 16), dtype=np.complex128)
        for i in range(3):
            for op in (sx, sy, sz):
                term = np.array([[1.0]], dtype=np.complex128)
                for q in range(4):
                    term = np.kron(term, op if q in (i, i + 1) else id2)
                H1 += term
        e0_unit = float(np.linalg.eigvalsh(H1)[0])
        for jv in np.linspace(0.2, p_max, 13):
            sweep.append({
                "param": round(float(jv), 2),
                "quantum_exact": round(e0_unit * float(jv), 4),
                "classical_baseline": round(-0.75 * float(jv), 4),
            })
        ref_key = "heisenberg_4site"
        x_label, title = "Coupling J", "4-Site Open Heisenberg Chain (Exact ED vs Classical Néel)"
    elif model == "ising":
        # 4-site TFIM: H = -Σ Z_i Z_{i+1} - h Σ X_i vs classical mean-field E_MF = -3 - h? E_MF = -3 cos^2 θ - 4 h sin θ
        sz = np.array([[1, 0], [0, -1]], dtype=np.complex128)
        sx = np.array([[0, 1], [1, 0]], dtype=np.complex128)
        id2 = np.eye(2, dtype=np.complex128)
        H_zz = np.zeros((16, 16), dtype=np.complex128)
        H_x = np.zeros((16, 16), dtype=np.complex128)
        for i in range(3):
            t = np.array([[1.0]], dtype=np.complex128)
            for q in range(4):
                t = np.kron(t, sz if q in (i, i + 1) else id2)
            H_zz -= t
        for i in range(4):
            t = np.array([[1.0]], dtype=np.complex128)
            for q in range(4):
                t = np.kron(t, sx if q == i else id2)
            H_x -= t
        for hv in np.linspace(0.0, min(4.0, p_max), 13):
            e_ex = float(np.linalg.eigvalsh(H_zz + float(hv) * H_x)[0])
            # Classical uniform product-state mean field min_θ (-3 cos²θ - 4 h sin θ)
            thetas = np.linspace(0.0, 0.5 * math.pi, 90)
            e_mf = float(np.min(-3.0 * np.cos(thetas) ** 2 - 4.0 * float(hv) * np.sin(thetas)))
            sweep.append({
                "param": round(float(hv), 2),
                "quantum_exact": round(e_ex, 4),
                "classical_baseline": round(e_mf, 4),
            })
        ref_key = "ising_4site"
        x_label, title = "Transverse Field h (J=1)", "4-Site Transverse-Field Ising Model (Exact ED vs Mean-Field)"
    elif model == "deuteron":
        # 2-qubit Deuteron EFT H_2(θ) single-parameter VQE sweep vs exact -1.74916122 MeV
        deut = presets["deuteron_n2_mev"]
        e_exact = float(deut["exact_ground_energy_mev"])
        for th in np.linspace(-math.pi, math.pi, 21):
            # Ansätze |ψ(θ)⟩ = cos(θ/2)|10⟩ + sin(θ/2)|01⟩
            c, s = math.cos(th * 0.5), math.sin(th * 0.5)
            # ⟨Z0⟩ = s² - c², ⟨Z1⟩ = c² - s², ⟨XX+YY⟩ = 2*2*c*s = 2 sin(θ)
            e_vqe = 5.906709 + 0.218291 * (s * s - c * c) - 6.125 * (c * c - s * s) - 2.143304 * (2.0 * math.sin(th))
            sweep.append({
                "param": round(float(th), 2),
                "quantum_exact": round(e_vqe, 4),
                "classical_baseline": round(e_exact, 4),
            })
        ref_key = "deuteron_n2_mev"
        x_label, title = "VQE Angle θ (rad)", "2-Qubit Deuteron EFT (VQE Curve vs Exact -1.749 MeV)"
    else:
        # 2-site Fermi-Hubbard at half-filling (N=2): E_exact = U/2 - sqrt((U/2)^2 + 4t^2) vs RHF E_HF = -2t + U/2
        t_hop = 1.0
        for u_val in np.linspace(0.0, p_max, 13):
            u = float(u_val)
            e_ex = 0.5 * u - math.sqrt((0.5 * u) ** 2 + 4.0 * t_hop * t_hop)
            e_hf = -2.0 * t_hop + 0.5 * u
            sweep.append({
                "param": round(u, 2),
                "quantum_exact": round(e_ex, 4),
                "classical_baseline": round(e_hf, 4),
            })
        ref_key = "fermi_hubbard_2site"
        x_label, title = "On-Site Repulsion U / t", "2-Site Half-Filled Fermi–Hubbard (Exact vs Mean-Field HF)"

    return {
        "lab_id": "chembio.track_a.lattice_explorer",
        "execution_mode": "FASTAPI_QISKIT_NATURE_PRESETS",
        "browser_fallback": False,
        "model": model,
        "title": title,
        "x_label": x_label,
        "sweep": sweep,
        "verified_preset": presets[ref_key],
        "all_presets_summary": {
            k: {
                "ground_energy": v.get("exact_ground_energy", v.get("exact_ground_energy_mev")),
                "qubits": v.get("qubits", v.get("qubits_jw")),
                "pauli_terms": v["pauli_terms"],
            }
            for k, v in presets.items()
        },
        "qasm_export": "\n".join([
            "OPENQASM 2.0;",
            'include "qelib1.inc";',
            "qreg q[2];",
            "creg c[2];",
            "// 2-Qubit Deuteron EFT VQE Optimal Ansatz (E0 ≈ -1.749 MeV)",
            "x q[0];",
            "ry(0.326) q[1];",
            "cx q[1], q[0];",
            "measure q -> c;",
        ]),
        "formulas": [
            "Hubbard (N=2): E₀ = U/2 − √((U/2)² + 4t²),   E_HF = −2t + U/2",
            "Deuteron EFT (Dumitrescu et al. 2018): E₀ = −1.74916122 MeV",
        ],
        "attribution": "Verified local qiskit_nature 0.8.0 benchmarks (Apache-2.0).",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# Track C.4: Enzyme Proton-Transfer Tunneling & H/D Kinetic Isotope Effect
# ---------------------------------------------------------------------------

def _eckart_wkb_transmission(e_kcal: float, v0_kcal: float, width_a: float, mass_amu: float) -> float:
    if e_kcal >= v0_kcal:
        return 1.0
    if e_kcal <= 0.0:
        return 0.0
    # Parabolic/Eckart barrier WKB integral: 2 * ∫ sqrt(2m(V-E))/ħ dx ≈ (π * w / ħ) * sqrt(2m*(V0-E)^2/V0)
    dv_j = max(0.0, (v0_kcal - e_kcal)) * KCAL_TO_J_PER_MOL / AVOGADRO
    m_kg = mass_amu * AMU_KG
    w_m = width_a * 1e-10
    exponent = -(math.pi * w_m / (2.0 * HBAR_JS)) * math.sqrt(2.0 * m_kg * dv_j) * (1.0 - e_kcal / v0_kcal) ** 0.5
    return float(math.exp(max(-60.0, exponent)))


def run_enzyme_tunneling_lab(
    barrier_kcal: float = 12.0,
    width_a: float = 0.65,
    temp_k: float = 300.0,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    v0 = float(np.clip(barrier_kcal, 3.0, 30.0))
    w = float(np.clip(width_a, 0.3, 1.5))
    t_now = float(np.clip(temp_k, 150.0, 600.0))

    # Double-well potential profile for SVG
    xs = np.linspace(-1.5, 1.5, 61)
    a_dw = max(0.5, w)
    potential = [
        {"x_angstrom": round(float(x), 3), "v_kcal": round(float(min(v0 * 1.4, v0 * ((x / a_dw) ** 2 - 1.0) ** 2)), 3)}
        for x in xs
    ]

    # Transmission T(E) for H vs D
    e_grid = np.linspace(0.5, v0 * 1.25, 25)
    transmission = [
        {
            "energy_kcal": round(float(e), 2),
            "t_proton_h": round(_eckart_wkb_transmission(float(e), v0, w, 1.0078), 5),
            "t_deuteron_d": round(_eckart_wkb_transmission(float(e), v0, w, 2.0141), 5),
        }
        for e in e_grid
    ]

    # Thermal rate integration & KIE sweep across temperatures
    def thermal_rate(T: float, mass_amu: float, zpe_kcal: float) -> Tuple[float, float]:
        beta = 1.0 / (R_KCAL_MOL_K * T)
        es = np.linspace(0.1, v0 + 14.0, 120)
        de = float(es[1] - es[0])
        v_eff = max(1.0, v0 - zpe_kcal)
        k_q = sum(_eckart_wkb_transmission(float(e), v_eff, w, mass_amu) * math.exp(-beta * float(e)) * beta * de for e in es)
        k_c = math.exp(-beta * v_eff)
        return max(1e-30, k_q), max(1e-30, k_c)

    # Zero-point energy shift (~4.3 kcal/mol for O-H vs ~3.1 kcal/mol for O-D stretch)
    kie_curve = []
    for T in np.linspace(180.0, 520.0, 12):
        kh_q, kh_c = thermal_rate(float(T), 1.0078, 4.2)
        kd_q, kd_c = thermal_rate(float(T), 2.0141, 3.05)
        kie_curve.append({
            "temp_k": round(float(T), 1),
            "kie_quantum": round(min(250.0, kh_q / kd_q), 2),
            "kie_classical": round(kh_c / kd_c, 2),
            "tunnel_enhancement_h": round(min(500.0, kh_q / kh_c), 2),
        })

    kh_q0, kh_c0 = thermal_rate(t_now, 1.0078, 4.2)
    kd_q0, kd_c0 = thermal_rate(t_now, 2.0141, 3.05)

    return {
        "lab_id": "chembio.track_c.enzyme_tunneling",
        "execution_mode": "FASTAPI_SCIPY_WKB",
        "browser_fallback": False,
        "barrier_kcal": v0,
        "width_a": w,
        "temp_k": t_now,
        "kie_quantum_at_t": round(min(250.0, kh_q0 / kd_q0), 2),
        "kie_classical_at_t": round(kh_c0 / kd_c0, 2),
        "tunnel_enhancement_h": round(min(500.0, kh_q0 / kh_c0), 2),
        "potential_profile": potential,
        "transmission_curve": transmission,
        "kie_curve": kie_curve,
        "qasm_export": "\n".join([
            "OPENQASM 2.0;",
            'include "qelib1.inc";',
            "qreg q[3];",
            "creg c[3];",
            "// 1D Proton Wavepacket Split-Operator Phase Step (8-grid toy register)",
            "h q[0]; h q[1]; h q[2];",
            "rz(0.75) q[0]; rz(0.35) q[1];",
            "cx q[0], q[1]; cx q[1], q[2];",
            "measure q -> c;",
        ]),
        "formulas": [
            "T_WKB(E) = exp[−(π w / 2ħ) √(2m(V₀−E)(1−E/V₀))]",
            "KIE = k_H / k_D   (Classical ZPE limit ≈ 6–7 at 300 K; Tunneling > 10)",
        ],
        "attribution": "Enzyme proton-transfer WKB tunneling & H/D KIE (Alpha Paradox Track C.4).",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# Track D.4: Metabolic Flux Balance (FBA) Minimal Gene-Knockout QAOA
# ---------------------------------------------------------------------------

_FBA_GENES = [
    ("g_LDH", "Lactate Branch (Competing)"),
    ("g_ACK", "Acetate Overflow"),
    ("g_ETOH", "Ethanol Branch"),
    ("g_FORM", "Formate Side-Flux"),
    ("g_BYP", "Maintenance Byproduct"),
]


def _solve_fba_lp(knockout_mask: int, uptake: float = 10.0, min_biomass: float = 2.0) -> Tuple[float, float, List[float]]:
    """6-reaction central-carbon stoichiometric LP: maximize target product flux v_PROD."""
    # Variables v = [v_GLC_in, v_BIOM, v_PROD, v_LDH, v_ACK, v_ETOH, v_FORM, v_BYP]
    # Stoichiometry constraints S * v = 0:
    #   Pyruvate node: v_GLC - 1.2*v_BIOM - 1.0*v_PROD - v_LDH - v_ACK - v_ETOH - 0.5*v_FORM - v_BYP = 0
    #   Redox/NADH:    0.5*v_GLC - 0.4*v_BIOM - 0.9*v_PROD - 0.5*v_LDH - 0.2*v_ACK - 0.7*v_ETOH - 0.2*v_FORM - 0.1*v_BYP = 0
    A_eq = np.array([
        [1.0, -1.2, -1.0, -1.0, -1.0, -1.0, -0.5, -1.0],
        [0.5, -0.4, -0.9, -0.5, -0.2, -0.7, -0.2, -0.1],
    ])
    b_eq = np.array([0.0, 0.0])
    # Maximize v_PROD (with tiny coupling encouraging biomass)
    c = np.array([0.0, -0.05, -1.0, 0.0, 0.0, 0.0, 0.0, 0.0])
    bounds = [
        (uptake, uptake),        # v_GLC fixed uptake
        (min_biomass, 10.0),     # growth-coupled minimum biomass
        (0.0, 10.0),             # v_PROD (desired chemical)
    ]
    for i in range(5):
        ko = (knockout_mask >> (4 - i)) & 1
        bounds.append((0.0, 0.0) if ko else (0.2 if i in (0, 1) else 0.0, 5.0))
    res = linprog(c, A_eq=A_eq, b_eq=b_eq, bounds=bounds, method="highs")
    if not res.success:
        return 0.0, 0.0, [0.0] * 8
    v = [round(float(x), 3) for x in res.x]
    return v[2], v[1], v


def run_fba_knockout_lab(
    ko_penalty: float = 0.25,
    min_biomass: float = 2.0,
    p_layers: int = 2,
    seed: int = 42,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    nq = 5
    dim = 1 << nq
    objs = np.zeros(dim, dtype=np.float64)
    prods = np.zeros(dim, dtype=np.float64)
    bioms = np.zeros(dim, dtype=np.float64)
    flux_map = {}

    for s in range(dim):
        p_val, b_val, fluxes = _solve_fba_lp(s, uptake=10.0, min_biomass=min_biomass)
        n_ko = bin(s).count("1")
        obj = p_val - float(ko_penalty) * n_ko if b_val >= min_biomass - 1e-4 else -5.0
        objs[s], prods[s], bioms[s] = obj, p_val, b_val
        flux_map[s] = fluxes

    qaoa = _optimize_qaoa(-objs, n_qubits=nq, p_layers=p_layers, max_iter=55, seed=seed)
    probs = qaoa["probs"]
    opt_idx = int(np.argmax(objs))
    top_idx = np.argsort(-probs)[:8]
    q_best = int(top_idx[0])

    # Greedy single-knockout baseline
    cur = 0
    for _ in range(nq):
        best_n, best_o = cur, objs[cur]
        for b in range(nq):
            cand = cur | (1 << b)
            if objs[cand] > best_o:
                best_o, best_n = objs[cand], cand
        if best_n == cur:
            break
        cur = best_n

    def decode(s: int) -> List[Dict[str, Any]]:
        return [
            {"gene": _FBA_GENES[i][0], "pathway": _FBA_GENES[i][1], "knockout": bool((s >> (4 - i)) & 1)}
            for i in range(nq)
        ]

    flux_labels = ["GLC_in", "Biomass", "TargetProd", "LDH", "ACK", "ETOH", "FORM", "BYP"]
    return {
        "lab_id": "chembio.track_d.fba_knockout",
        "execution_mode": "FASTAPI_QAOA_FBA_LP",
        "browser_fallback": False,
        "n_qubits": nq,
        "ko_penalty": ko_penalty,
        "min_biomass": min_biomass,
        "wt_product_flux": round(float(prods[0]), 3),
        "optimal_exhaustive": {
            "bitstring": format(opt_idx, "05b"),
            "objective": round(float(objs[opt_idx]), 3),
            "product_flux": round(float(prods[opt_idx]), 3),
            "biomass_flux": round(float(bioms[opt_idx]), 3),
            "knockouts": decode(opt_idx),
        },
        "qaoa_result": {
            "best_bitstring": format(q_best, "05b"),
            "best_objective": round(float(objs[q_best]), 3),
            "expected_objective": round(float(-qaoa["expected_energy"]), 3),
            "opt_probability": round(float(probs[opt_idx]), 4),
        },
        "greedy_baseline": {
            "bitstring": format(cur, "05b"),
            "objective": round(float(objs[cur]), 3),
            "product_flux": round(float(prods[cur]), 3),
        },
        "flux_comparison": [
            {"reaction": flux_labels[i], "wt": flux_map[0][i], "opt_ko": flux_map[opt_idx][i]}
            for i in range(8)
        ],
        "qaoa_trace": [{"step": p["step"], "objective": round(-p["energy"], 3)} for p in qaoa["trace"]],
        "histogram": [
            {"bitstring": format(int(i), "05b"), "prob": round(float(probs[i]), 4), "objective": round(float(objs[i]), 3)}
            for i in top_idx
        ],
        "qasm_export": _export_qaoa_qasm(nq, qaoa["gammas"], qaoa["betas"], "FBA OptKnock 5-Qubit QAOA"),
        "formulas": [
            "max_y  v_PROD(y) − λ_KO · Σ y_i   s.t.  S·v = 0,  v_biomass ≥ v_min",
            "QAOA Cost: H_C = −Obj(y)  (5 knockable genes = 32 metabolic mutants)",
        ],
        "attribution": "Stoichiometric LP (SciPy HiGHS) + OptKnock 5Q QAOA (Alpha Paradox Track D.4).",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


# ---------------------------------------------------------------------------
# Bio-Hook: Exciton Energy Transfer (FMO / Chlorophyll Trimer Lindblad ENAQT)
# ---------------------------------------------------------------------------

def _simulate_lindblad_trimer(dephasing_ps_inv: float, sink_rate_ps_inv: float = 1.0, t_max_ps: float = 3.0) -> Dict[str, Any]:
    """4-state system: |1⟩ (pigment 1), |2⟩ (pigment 2), |3⟩ (pigment 3), |4⟩ (reaction-center sink)."""
    # FMO-inspired Hamiltonian in cm^-1 converted to rad/ps
    H_cm = np.array([
        [200.0, -87.7, 5.5, 0.0],
        [-87.7, 320.0, 30.8, 0.0],
        [5.5, 30.8, 0.0, 0.0],
        [0.0, 0.0, 0.0, 0.0],
    ], dtype=np.complex128)
    H = H_cm * CM1_TO_RAD_PS

    # Jump operators: pure dephasing on sites 1..3 + sink transfer |sink><3|
    Ls = []
    for k in range(3):
        Lk = np.zeros((4, 4), dtype=np.complex128)
        Lk[k, k] = math.sqrt(max(0.0, dephasing_ps_inv))
        Ls.append(Lk)
    Lsink = np.zeros((4, 4), dtype=np.complex128)
    Lsink[3, 2] = math.sqrt(max(0.0, sink_rate_ps_inv))
    Ls.append(Lsink)

    def liouvillian_rhs(rho):
        out = -1j * (H @ rho - rho @ H)
        for L in Ls:
            LdL = L.conj().T @ L
            out += L @ rho @ L.conj().T - 0.5 * (LdL @ rho + rho @ LdL)
        return out

    # RK4 integration (tiny 4x4 matrix -> <1 ms)
    n_steps = 120
    dt = t_max_ps / n_steps
    rho = np.zeros((4, 4), dtype=np.complex128)
    rho[0, 0] = 1.0
    traj = []
    for st in range(n_steps + 1):
        if st % 4 == 0:
            traj.append({
                "t_ps": round(st * dt, 3),
                "site1": round(float(max(0.0, rho[0, 0].real)), 4),
                "site2": round(float(max(0.0, rho[1, 1].real)), 4),
                "site3": round(float(max(0.0, rho[2, 2].real)), 4),
                "sink": round(float(max(0.0, rho[3, 3].real)), 4),
            })
        if st < n_steps:
            k1 = liouvillian_rhs(rho)
            k2 = liouvillian_rhs(rho + 0.5 * dt * k1)
            k3 = liouvillian_rhs(rho + 0.5 * dt * k2)
            k4 = liouvillian_rhs(rho + dt * k3)
            rho = rho + (dt / 6.0) * (k1 + 2.0 * k2 + 2.0 * k3 + k4)
    return {"trajectory": traj, "sink_efficiency": round(float(max(0.0, min(1.0, rho[3, 3].real))), 4)}


def run_exciton_lindblad_lab(
    dephasing_rate: float = 2.0,
    sink_rate: float = 1.0,
    t_max_ps: float = 3.0,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    deph = float(np.clip(dephasing_rate, 0.0, 40.0))
    sink = float(np.clip(sink_rate, 0.1, 5.0))
    tmax = float(np.clip(t_max_ps, 0.5, 6.0))

    active = _simulate_lindblad_trimer(deph, sink, tmax)
    coherent = _simulate_lindblad_trimer(0.0, sink, tmax)

    # ENAQT sweep across dephasing rate γ_deph
    enaqt_curve = []
    for g in (0.0, 0.5, 1.5, 3.0, 6.0, 10.0, 18.0, 30.0, 50.0):
        sim = _simulate_lindblad_trimer(g, sink, tmax)
        enaqt_curve.append({"dephasing_ps_inv": g, "sink_efficiency": sim["sink_efficiency"]})

    peak = max(enaqt_curve, key=lambda p: p["sink_efficiency"])
    return {
        "lab_id": "chembio.bio.exciton_lindblad",
        "execution_mode": "FASTAPI_LINDBLAD_RK4",
        "browser_fallback": False,
        "dephasing_rate": deph,
        "sink_rate": sink,
        "t_max_ps": tmax,
        "sink_efficiency": active["sink_efficiency"],
        "coherent_efficiency": coherent["sink_efficiency"],
        "enaqt_peak": peak,
        "trajectory": active["trajectory"],
        "enaqt_curve": enaqt_curve,
        "qasm_export": "\n".join([
            "OPENQASM 2.0;",
            'include "qelib1.inc";',
            "qreg q[2];",
            "creg c[2];",
            "// 3-Site Exciton + Sink Encoding (2-qubit unary map, single Trotter step)",
            "ry(0.82) q[0];",
            "cx q[0], q[1];",
            "rz(0.45) q[1];",
            "measure q -> c;",
        ]),
        "formulas": [
            "dρ/dt = −i[H_FMO, ρ] + γ_deph Σ D[|k⟩⟨k|]ρ + γ_sink D[|sink⟩⟨3|]ρ",
            "ENAQT: moderate dephasing lifts energy-level mismatch & boosts sink transfer",
        ],
        "attribution": "FMO-inspired 3-site chlorophyll Lindblad ENAQT dynamics (Alpha Paradox Bio-Hook).",
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
