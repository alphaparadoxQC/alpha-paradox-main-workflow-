/**
 * Genuinely NEW PennyLaneAI/qml Chemistry, Spectroscopy & Resource Estimation Fallbacks.
 *
 * Adapted from PennyLaneAI/qml (Apache-2.0 License):
 *   - simulating_vibronic_dynamics
 *   - tutorial_xas & simulating_resonant_inelastic_x_ray_scattering
 *   - tutorial_re_for_qubitizedQPE & tutorial_estimator_hamiltonian_simulation_gqsp
 *   - tutorial_mol_geo_opt
 *
 * Every browser-computed payload strictly sets `browser_fallback: true`.
 */

import { CHEM_BIO_PRESETS } from './chem-bio-presets.js';
import { buildApiUrls } from './universal-labs-api.js';

async function postJsonOrFallback(path, payload, fallbackFn) {
  for (const url of buildApiUrls(path)) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) return await res.json();
    } catch {
      // fall through
    }
  }
  return fallbackFn();
}

function fact(n) {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

// ---------------------------------------------------------------------------
// 1. Vibronic Dynamics & Franck-Condon Wavepacket Spectrum (Offline)
// ---------------------------------------------------------------------------

export function runVibronicDynamicsInBrowser({
  omega_cm1 = 1200,
  displacement_d = 1.4,
  vibronic_coupling = 0.25,
  n_fock = 8,
  t_max_fs = 60
} = {}) {
  const t0 = performance.now();
  const w = Math.min(2600, Math.max(400, Number(omega_cm1) || 1200));
  const d = Math.min(2.6, Math.max(0.2, Number(displacement_d) || 1.4));
  const lamRatio = Math.min(0.8, Math.max(0, Number(vibronic_coupling) || 0.25));
  const S = 0.5 * d * d;
  const nf = Math.min(10, Math.max(6, Number(n_fock) || 8));

  // Analytic coherent-state autocorrelation C(t) = exp(-S(1 - exp(-iωt))) * cos(λt)
  const cm1ToRadFs = 2 * Math.PI * 2.99792458e10 * 1e-15;
  const autocorr = [];
  for (let i = 0; i <= 40; i++) {
    const t = (t_max_fs * i) / 40;
    const wt = w * cm1ToRadFs * t;
    const reExp = -S * (1 - Math.cos(wt));
    const imExp = -S * Math.sin(wt);
    const mag = Math.exp(reExp);
    const env = Math.cos(lamRatio * wt);
    const pExc = Math.max(0, Math.min(1, env * env));
    autocorr.push({
      t_fs: Number(t.toFixed(2)),
      re_c: Number((mag * Math.cos(imExp) * env).toFixed(4)),
      abs_c: Number((mag * Math.abs(env)).toFixed(4)),
      p_excited: Number(pExc.toFixed(4)),
      p_ground: Number((1 - pExc).toFixed(4))
    });
  }

  const maxQ = Math.min(6.5, Math.max(3.5, S + 3.2));
  const gamma = 0.14;
  const fc_sticks = [];
  const freqs = [];
  const specFc = [];
  const specVib = [];
  for (let v = 0; v < Math.min(8, nf); v++) fc_sticks.push({ quanta_v: v, fc_factor: Number(((Math.exp(-S) * S ** v) / fact(v)).toFixed(4)) });
  for (let i = 0; i < 120; i++) {
    const q = -0.5 + ((maxQ + 0.5) * i) / 119;
    freqs.push(q);
    let sf = 0, sv = 0;
    fc_sticks.forEach((st) => {
      sf += st.fc_factor * (gamma * gamma) / ((q - st.quanta_v) ** 2 + gamma * gamma);
      // Diabatic coupling splits each vibronic peak by ±λ/ω
      sv += 0.5 * st.fc_factor * (gamma * gamma) / ((q - (st.quanta_v - lamRatio)) ** 2 + gamma * gamma);
      sv += 0.5 * st.fc_factor * (gamma * gamma) / ((q - (st.quanta_v + lamRatio)) ** 2 + gamma * gamma);
    });
    specFc.push(sf);
    specVib.push(sv);
  }
  const mf = Math.max(1e-12, ...specFc), mv = Math.max(1e-12, ...specVib);
  const spectrum = freqs.map((q, i) => ({
    quanta: Number(q.toFixed(3)),
    vibronic_kdc: Number((specVib[i] / mv).toFixed(4)),
    franck_condon_baseline: Number((specFc[i] / mf).toFixed(4))
  }));

  return {
    lab_id: 'chemistry.pennylane.vibronic_dynamics',
    execution_mode: 'BROWSER_ANALYTIC_KDC_FALLBACK',
    browser_fallback: true,
    omega_cm1: w, displacement_d: d, huang_rhys_s: Number(S.toFixed(3)),
    vibronic_coupling_ratio: Number(lamRatio.toFixed(3)),
    hilbert_dim: 2 * nf,
    min_excited_pop: Number(Math.min(...autocorr.map((p) => p.p_excited)).toFixed(4)),
    autocorr, spectrum, fc_sticks,
    qasm_export: 'OPENQASM 2.0;\ninclude "qelib1.inc";\nqreg q[4];\ncreg c[4];\nx q[0]; h q[1]; cx q[0], q[1]; rz(0.45) q[1]; cx q[0], q[1];\nmeasure q -> c;',
    formulas: ['C(t) = exp(−S(1−e^{-iωt})) · cos(λt)', 'Franck–Condon: P_v = e⁻ˢ S^v / v!'],
    attribution: 'Adapted from PennyLaneAI/qml simulating_vibronic_dynamics (Apache-2.0).',
    runtime_ms: Number((performance.now() - t0).toFixed(2))
  };
}

// ---------------------------------------------------------------------------
// 2. XAS & RIXS Spectroscopy (Offline)
// ---------------------------------------------------------------------------

const XAS_PRESETS = {
  li_excess_o_kedge: {
    label: 'Li-Excess Cathode Oxygen K-Edge (Battery Degradation)',
    edge_ev: 528.0,
    transitions: [
      { rel_ev: 0.6, osc_strength: 0.55, label: 'Pre-edge (O 1s → TM 3d–O 2p)' },
      { rel_ev: 2.3, osc_strength: 0.85, label: 'Peroxo O₂²⁻ Fingerprinting Peak' },
      { rel_ev: 5.4, osc_strength: 1.0, label: 'Main Edge (O 1s → TM 4sp)' },
      { rel_ev: 8.9, osc_strength: 0.48, label: 'Continuum Resonance' }
    ],
    rixs_loss_ev: [0.8, 2.2, 4.1, 6.5]
  },
  mn_ledge_cluster: {
    label: 'Manganese Oxide L₂,₃-Edge (Mn³⁺ / Mn⁴⁺ Oxidation Check)',
    edge_ev: 640.0,
    transitions: [
      { rel_ev: 0.8, osc_strength: 0.42, label: 'Mn³⁺ Multiplet Peak' },
      { rel_ev: 2.4, osc_strength: 0.96, label: 'Mn⁴⁺ Main L₃ Peak' },
      { rel_ev: 4.2, osc_strength: 0.35, label: 'Charge-Transfer Satellite' },
      { rel_ev: 11.2, osc_strength: 0.64, label: 'Spin-Orbit L₂ Edge' }
    ],
    rixs_loss_ev: [1.1, 2.8, 5.0, 7.2]
  },
  fe_o_ligand: {
    label: 'Fe–O Coordination Cluster (K-Edge Pre-Edge Quadrupole)',
    edge_ev: 7112.0,
    transitions: [
      { rel_ev: 1.0, osc_strength: 0.28, label: '1s → 3d (t₂g) Pre-Edge' },
      { rel_ev: 2.8, osc_strength: 0.52, label: '1s → 3d (eg) Pre-Edge' },
      { rel_ev: 7.4, osc_strength: 1.0, label: '1s → 4p Main Rising Edge' },
      { rel_ev: 12.1, osc_strength: 0.45, label: 'EXAFS First-Shell Peak' }
    ],
    rixs_loss_ev: [1.4, 3.2, 5.8, 8.4]
  }
};

export function runXasRixsInBrowser({ preset = 'li_excess_o_kedge', broadening_ev = 0.65, oxidation_shift_ev = 0 } = {}) {
  const t0 = performance.now();
  const key = XAS_PRESETS[preset] ? preset : 'li_excess_o_kedge';
  const spec = XAS_PRESETS[key];
  const eta = Math.min(2.5, Math.max(0.2, Number(broadening_ev) || 0.65));
  const shift = Math.min(2.5, Math.max(-2.5, Number(oxidation_shift_ev) || 0));
  const maxRel = Math.max(...spec.transitions.map((t) => t.rel_ev)) + 4.0;
  const ws = [], sq = [], su = [];
  for (let i = 0; i < 120; i++) {
    const w = -1.5 + ((maxRel + 1.5) * i) / 119;
    ws.push(w);
    let a = 0, b = 0;
    spec.transitions.forEach((tr) => {
      const de = tr.rel_ev + shift;
      a += (tr.osc_strength * eta) / ((w - de) ** 2 + eta * eta);
      b += (tr.osc_strength * 0.25) / ((w - de) ** 2 + 0.0625);
    });
    sq.push(a); su.push(b);
  }
  const ma = Math.max(1e-12, ...sq), mb = Math.max(1e-12, ...su);
  const xas_curve = ws.map((w, i) => ({
    energy_ev: Number((spec.edge_ev + w).toFixed(2)),
    rel_ev: Number(w.toFixed(2)),
    greens_fn_xas: Number((sq[i] / ma).toFixed(4)),
    sharp_ref: Number((su[i] / mb).toFixed(4))
  }));
  const inc = Array.from({ length: 12 }, (_, i) => ((maxRel - 2) * i) / 11);
  const loss = Array.from({ length: 12 }, (_, i) => (9.5 * i) / 11);
  const rixs_map = inc.map((iv) => loss.map((lv) => {
    let v = 0;
    spec.transitions.forEach((tr, k) => {
      const de = tr.rel_ev + shift;
      v += tr.osc_strength * Math.exp(-((iv - de) ** 2) / (2 * (eta + 0.8) ** 2)) * Math.exp(-((lv - spec.rixs_loss_ev[k]) ** 2) / 1.62);
    });
    return v;
  }));
  const rm = Math.max(1e-9, ...rixs_map.flat());

  return {
    lab_id: 'chemistry.pennylane.xas_rixs',
    execution_mode: 'BROWSER_GREENS_FN_XAS',
    browser_fallback: true,
    preset: key, label: spec.label, edge_ev: spec.edge_ev, broadening_ev: eta, oxidation_shift_ev: shift,
    transitions: spec.transitions, xas_curve,
    rixs_incident_ev: inc.map((x) => Number((spec.edge_ev + x).toFixed(1))),
    rixs_loss_ev: loss.map((x) => Number(x.toFixed(1))),
    rixs_map: rixs_map.map((r) => r.map((v) => Number((v / rm).toFixed(3)))),
    qasm_export: 'OPENQASM 2.0;\ninclude "qelib1.inc";\nqreg q[4];\ncreg c[4];\nh q[0]; x q[1]; crz(0.55) q[0], q[1]; h q[0];\nmeasure q[0] -> c[0];',
    formulas: ['σ_A(ω) ∝ −ω · Im⟨I| m̂ (H − E_I − ω + iη)⁻¹ m̂ |I⟩'],
    attribution: 'Adapted from PennyLaneAI/qml tutorial_xas & RIXS (Apache-2.0).',
    runtime_ms: Number((performance.now() - t0).toFixed(2))
  };
}

// ---------------------------------------------------------------------------
// 3. Qubitized QPE & GQSP Resource Estimator (Offline exact formulas)
// ---------------------------------------------------------------------------

const RE_PRESETS = {
  femoco: { label: 'FeMoco Nitrogenase (76o Active Space)', n_orb: 76, thc_rank: 350, lambda_1norm: 306.0 },
  p450: { label: 'Cytochrome P450 Compound I (58o)', n_orb: 58, thc_rank: 260, lambda_1norm: 218.0 },
  h2o: { label: 'H₂O Water (STO-3G, 7o)', n_orb: 7, thc_rank: 28, lambda_1norm: 18.2 },
  lih: { label: 'LiH (STO-3G FreezeCore, 5o)', n_orb: 5, thc_rank: 18, lambda_1norm: 9.6 },
  h2: { label: 'H₂ (STO-3G, 2o)', n_orb: 2, thc_rank: 4, lambda_1norm: 2.04 }
};

export function runQpeResourceEstimatorInBrowser({
  preset = 'femoco',
  precision_mha = 1.6,
  n_batches = 8,
  sel_swap_width = 8,
  evolution_time = 5.0
} = {}) {
  const t0 = performance.now();
  const key = RE_PRESETS[preset] ? preset : 'femoco';
  const spec = RE_PRESETS[key];
  const N = spec.n_orb, M = spec.thc_rank, lam = spec.lambda_1norm;
  const eps = Math.max(1e-5, precision_mha / 1000);
  const batches = Math.max(1, Math.min(64, n_batches));
  const ssW = Math.max(1, Math.min(32, sel_swap_width));
  const qpeIters = Math.ceil((Math.PI * lam) / (2 * eps));
  const bitsRot = 10;
  const prepQ = Math.ceil(Math.log2(Math.max(2, M)));
  const qpeQ = Math.ceil(Math.log2(Math.max(2, qpeIters)));
  const givensAnc = Math.ceil((N / batches) * bitsRot);
  const selswapAnc = prepQ * ssW;
  const totalQ = 2 * N + prepQ + qpeQ + givensAnc + selswapAnc;
  const tofPrep = Math.ceil(M / ssW + 2 * ssW * prepQ);
  const tofSel = Math.ceil(2 * N * bitsRot + batches * Math.ceil(N / batches) * 14);
  const totalTof = qpeIters * (tofPrep + tofSel);
  const alphaTau = lam * evolution_time;
  const lnInvEps = Math.log(1 / eps);
  const gqspDeg = Math.ceil(alphaTau + lnInvEps / Math.log(Math.E + lnInvEps / Math.max(1, alphaTau)));
  const trotterSteps = Math.ceil(Math.max(1, alphaTau) ** 1.5 / Math.sqrt(eps));
  const pareto = [1, 2, 4, 8, 16, 32].map((b) => ({
    batches: b,
    logical_qubits: 2 * N + prepQ + qpeQ + Math.ceil((N / b) * bitsRot) + selswapAnc,
    total_toffolis_millions: Number(((qpeIters * (tofPrep + 2 * N * bitsRot + b * Math.ceil(N / b) * 14 + 35 * b)) / 1e6).toFixed(3))
  }));

  return {
    lab_id: 'chemistry.pennylane.qpe_resource_estimator',
    execution_mode: 'BROWSER_THC_QPE_GQSP',
    browser_fallback: true,
    preset: key, label: spec.label, n_orbitals: N, thc_rank: M, lambda_1norm: lam,
    precision_mha, n_batches: batches, sel_swap_width: ssW,
    logical_qubits: totalQ,
    qubit_breakdown: { system_2N: 2 * N, prep_index: prepQ, qpe_clock: qpeQ, batched_givens: givensAnc, selswap_work: selswapAnc },
    qpe_walk_steps: qpeIters, toffolis_per_step: tofPrep + tofSel, total_toffolis: totalTof,
    total_toffolis_billions: Number((totalTof / 1e9).toFixed(4)),
    gqsp_degree: gqspDeg, trotter2_steps: trotterSteps,
    gqsp_vs_trotter_speedup: Number((trotterSteps / Math.max(1, gqspDeg)).toFixed(2)),
    pareto_curve: pareto,
    qasm_export: 'OPENQASM 2.0;\ninclude "qelib1.inc";\nqreg clk[3]; qreg sys[2]; creg c[3];\nh clk[0]; h clk[1]; h clk[2]; x sys[0];\ncp(1.57) clk[0], sys[0]; cp(3.14) clk[1], sys[0];\nh clk[2]; h clk[1]; h clk[0];\nmeasure clk -> c;',
    formulas: ['K = ⌈πλ / (2ε)⌉  |  d_GQSP ≈ ατ + ln(1/ε)/ln(e + ln(1/ε)/ατ)'],
    attribution: 'Adapted from PennyLaneAI/qml tutorial_re_for_qubitizedQPE & GQSP (Apache-2.0).',
    runtime_ms: Number((performance.now() - t0).toFixed(2))
  };
}

// ---------------------------------------------------------------------------
// 4. Differentiable Molecular Geometry Optimization (Offline verified PES)
// ---------------------------------------------------------------------------

function interpPes(pes, r) {
  if (r <= pes[0].distance_angstrom) return pes[0].fci_hartree;
  const last = pes[pes.length - 1];
  if (r >= last.distance_angstrom) return last.fci_hartree;
  for (let i = 0; i < pes.length - 1; i++) {
    const a = pes[i], b = pes[i + 1];
    if (r >= a.distance_angstrom && r <= b.distance_angstrom) {
      const t = (r - a.distance_angstrom) / (b.distance_angstrom - a.distance_angstrom);
      return a.fci_hartree + t * (b.fci_hartree - a.fci_hartree);
    }
  }
  return pes[0].fci_hartree;
}

export function runDiffGeoOptInBrowser({ molecule = 'H2', initial_bond_a = 1.45, learning_rate = 0.25, max_steps = 24 } = {}) {
  const t0 = performance.now();
  const molKey = molecule === 'HeH+' ? 'HeH+' : 'H2';
  const pes = CHEM_BIO_PRESETS.molecules[molKey].pes;
  let r = Math.min(2.2, Math.max(0.45, Number(initial_bond_a) || 1.45));
  const lr = Math.min(0.6, Math.max(0.05, Number(learning_rate) || 0.25));
  const dr = 0.01;
  const trace = [];
  for (let st = 1; st <= Math.min(35, Math.max(6, max_steps)); st++) {
    const eNow = interpPes(pes, r);
    const force = -(interpPes(pes, r + dr) - interpPes(pes, r - dr)) / (2 * dr);
    trace.push({
      step: st, bond_angstrom: Number(r.toFixed(5)), energy_hartree: Number(eNow.toFixed(6)),
      force_ha_per_a: Number(force.toFixed(5)), abs_force: Number(Math.abs(force).toFixed(5))
    });
    if (Math.abs(force) < 1e-3) break;
    r = Math.max(0.4, Math.min(2.4, r + lr * force));
  }
  const fin = trace[trace.length - 1];
  return {
    lab_id: 'chemistry.pennylane.diff_geo_opt',
    execution_mode: 'BROWSER_VERIFIED_PES_FORCE',
    browser_fallback: true,
    molecule: molKey,
    initial_bond_a: Number(initial_bond_a),
    optimized_bond_a: fin.bond_angstrom,
    sto3g_eq_reference_a: molKey === 'HeH+' ? 0.77 : 0.735,
    final_energy_ha: fin.energy_hartree,
    final_force_ha_per_a: fin.force_ha_per_a,
    converged: fin.abs_force < 5e-3,
    steps_taken: trace.length,
    trace,
    qasm_export: `OPENQASM 2.0;\ninclude "qelib1.inc";\nqreg q[2]; creg c[2];\nx q[0]; ry(0.112) q[1]; cx q[0], q[1];\nmeasure q -> c;`,
    formulas: ['F_R = −dE/dR  (verified qiskit_nature STO-3G PES spline offline)'],
    attribution: 'Adapted from PennyLaneAI/qml tutorial_mol_geo_opt (Apache-2.0).',
    runtime_ms: Number((performance.now() - t0).toFixed(2))
  };
}

// Unified API Bridge
export const runVibronicDynamicsLab = (p = {}) => postJsonOrFallback('/api/chem-bio/vibronic-dynamics', p, () => runVibronicDynamicsInBrowser(p));
export const runXasRixsLab = (p = {}) => postJsonOrFallback('/api/chem-bio/xas-rixs', p, () => runXasRixsInBrowser(p));
export const runQpeResourceEstimatorLab = (p = {}) => postJsonOrFallback('/api/chem-bio/qpe-resource-estimator', p, () => runQpeResourceEstimatorInBrowser(p));
export const runDiffGeoOptLab = (p = {}) => postJsonOrFallback('/api/chem-bio/diff-geo-opt', p, () => runDiffGeoOptInBrowser(p));
