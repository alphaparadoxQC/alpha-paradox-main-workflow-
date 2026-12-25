/**
 * Phase 1 Quantum Chemistry, Pharma & Bio-Simulation Lab — Browser Fallback & API Bridge.
 *
 * Uses verified locally-computed qiskit_nature 0.8.0 + PySCF reference benchmarks
 * (chem-bio-presets.js) and exact pure-JS Float64 statevector / Jacobi diagonalization
 * so static HTTPS hosting (alphaparadoxqc.com) runs 100% offline without FastAPI.
 *
 * Every browser-computed payload strictly sets `browser_fallback: true`.
 */

import { CHEM_BIO_PRESETS } from './chem-bio-presets.js';
import { estimateSmilesDescriptorsJS, parseSmilesTextJS } from './browser-ingest.js';
import { buildApiUrls } from './universal-labs-api.js';

const R_KCAL = 0.00198720425864083;
const KB_OVER_H = 2.083661912e10;
const DESC_KEYS = ['mw', 'clogp', 'tpsa', 'hba', 'hbd', 'rings', 'rotatable_bonds', 'heteroatom_ratio'];

const QSAR_DEFAULT_LIBRARY = [
  { name: 'Aspirin', smiles: 'CC(=O)Oc1ccccc1C(=O)OH', active: 1, group: 'COX-Inhibitor' },
  { name: 'Ibuprofen', smiles: 'CC(C)Cc1ccc(C(C)C(=O)O)cc1', active: 1, group: 'NSAID' },
  { name: 'Naproxen', smiles: 'COc1ccc2cc(C(C)C(=O)O)ccc2c1', active: 1, group: 'NSAID' },
  { name: 'Acetaminophen', smiles: 'CC(=O)Nc1ccc(O)cc1', active: 1, group: 'Analgesic' },
  { name: 'Diclofenac', smiles: 'O=C(O)Cc1ccccc1Nc1c(Cl)cccc1Cl', active: 1, group: 'NSAID' },
  { name: 'Salicylic_Acid', smiles: 'O=C(O)c1ccccc1O', active: 1, group: 'Lead' },
  { name: 'Celecoxib', smiles: 'Cc1ccc(-c2cc(C(F)(F)F)nn2-c2ccc(S(N)(=O)=O)cc2)cc1', active: 1, group: 'COX-2' },
  { name: 'Flurbiprofen', smiles: 'CC(C(=O)O)c1ccc(-c2ccccc2)c(F)c1', active: 1, group: 'NSAID' },
  { name: 'Ketoprofen', smiles: 'CC(C(=O)O)c1cccc(C(=O)c2ccccc2)c1', active: 1, group: 'NSAID' },
  { name: 'Indomethacin', smiles: 'COc1ccc2c(c1)c(CC(=O)O)c(C)n2C(=O)c1ccc(Cl)cc1', active: 1, group: 'NSAID' },
  { name: 'Mefenamic_Acid', smiles: 'Cc1cccc(Nc2ccccc2C(=O)O)c1C', active: 1, group: 'NSAID' },
  { name: 'Piroxicam', smiles: 'CN1C(=O)C(C(=O)Nc2ccccn2)C(O)c2ccccc2S1(=O)=O', active: 1, group: 'NSAID' },
  { name: 'Glucose', smiles: 'OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O', active: 0, group: 'Sugar' },
  { name: 'Urea', smiles: 'NC(N)=O', active: 0, group: 'Metabolite' },
  { name: 'Glycine', smiles: 'NCC(=O)O', active: 0, group: 'AminoAcid' },
  { name: 'Alanine', smiles: 'CC(N)C(=O)O', active: 0, group: 'AminoAcid' },
  { name: 'Serine', smiles: 'NC(CO)C(=O)O', active: 0, group: 'AminoAcid' },
  { name: 'Metformin', smiles: 'CN(C)C(=N)NC(=N)N', active: 0, group: 'Biguanide' },
  { name: 'Sucrose_Frag', smiles: 'OCC(O)C(O)C(O)CO', active: 0, group: 'Polyol' },
  { name: 'Ethanolamine', smiles: 'NCCO', active: 0, group: 'Fragment' },
  { name: 'Choline_Core', smiles: 'OCCN(C)C', active: 0, group: 'Fragment' },
  { name: 'Citric_Acid', smiles: 'O=C(O)CC(O)(CC(=O)O)C(=O)O', active: 0, group: 'Acid' },
  { name: 'Lactic_Acid', smiles: 'CC(O)C(=O)O', active: 0, group: 'Metabolite' },
  { name: 'Taurine', smiles: 'NCCS(=O)(=O)O', active: 0, group: 'Sulfonate' }
];

const ADMET_DEFAULT_LIBRARY = [
  { name: 'Aspirin', smiles: 'CC(=O)Oc1ccccc1C(=O)O', toxic: 0 },
  { name: 'Acetaminophen', smiles: 'CC(=O)Nc1ccc(O)cc1', toxic: 0 },
  { name: 'Caffeine', smiles: 'Cn1cnc2c1c(=O)n(C)c(=O)n2C', toxic: 0 },
  { name: 'Ibuprofen', smiles: 'CC(C)Cc1ccc(C(C)C(=O)O)cc1', toxic: 0 },
  { name: 'Metformin', smiles: 'CN(C)C(=N)NC(=N)N', toxic: 0 },
  { name: 'Salicylic_Acid', smiles: 'O=C(O)c1ccccc1O', toxic: 0 },
  { name: 'Nicotinamide', smiles: 'NC(=O)c1cccnc1', toxic: 0 },
  { name: 'Theophylline', smiles: 'Cn1c(=O)c2[nH]cnc2n(C)c1=O', toxic: 0 },
  { name: 'Benzocaine', smiles: 'CCOC(=O)c1ccc(N)cc1', toxic: 0 },
  { name: 'Lidocaine', smiles: 'CCN(CC)CC(=O)Nc1c(C)cccc1C', toxic: 0 },
  { name: 'Naproxen', smiles: 'COc1ccc2cc(C(C)C(=O)O)ccc2c1', toxic: 0 },
  { name: 'Atenolol', smiles: 'CC(C)NCC(O)COc1ccc(CC(N)=O)cc1', toxic: 0 },
  { name: 'Ciprofloxacin_Core', smiles: 'O=C(O)c1cn(C)c2cc(N)c(F)cc2c1=O', toxic: 0 },
  { name: 'Allopurinol', smiles: 'O=c1[nH]cnc2[nH]ncc12', toxic: 0 },
  { name: 'Furosemide_Frag', smiles: 'NS(=O)(=O)c1cc(C(=O)O)c(NC)cc1Cl', toxic: 0 },
  { name: 'Pyridoxine', smiles: 'Cc1ncc(CO)c(CO)c1O', toxic: 0 },
  { name: 'Panthenol_Frag', smiles: 'CC(C)(CO)C(O)C(=O)NCCCO', toxic: 0 },
  { name: 'Glycine', smiles: 'NCC(=O)O', toxic: 0 },
  { name: 'Valine', smiles: 'CC(C)C(N)C(=O)O', toxic: 0 },
  { name: 'Propranolol', smiles: 'CC(C)NCC(O)COc1cccc2ccccc12', toxic: 0 },
  { name: 'PCB_Conformer_1', smiles: 'Clc1cc(Cl)c(Cl)c(-c2cc(Cl)c(Cl)cc2Cl)c1', toxic: 1 },
  { name: 'Aromatic_Dinitro', smiles: 'O=[N+]([O-])c1ccc(Cl)c([N+](=O)[O-])c1Cl', toxic: 1 },
  { name: 'Polyhalo_Biphenyl', smiles: 'Brc1cc(Br)c(-c2ccc(Br)c(Br)c2)cc1Cl', toxic: 1 },
  { name: 'DDE_Like_Alert', smiles: 'Clc1ccc(C(=C(Cl)Cl)c2ccc(Cl)cc2)cc1', toxic: 1 },
  { name: 'Nitro_Pyrene_Core', smiles: 'O=[N+]([O-])c1ccc2ccc3cccc4ccc1c2c34', toxic: 1 },
  { name: 'Hexachloro_Ring', smiles: 'Clc1c(Cl)c(Cl)c(Cl)c(Cl)c1Cl', toxic: 1 }
];

const NMR_PRESETS = {
  AX: { label: 'AX (2-Spin Weak Coupling: Δν = 60 Hz, J = 7 Hz)', shifts_hz: [-30, 30], j_pairs: [[0, 1, 7]] },
  AB: { label: 'AB (2-Spin Strong Coupling / Roofing: Δν = 14 Hz, J = 12 Hz)', shifts_hz: [-7, 7], j_pairs: [[0, 1, 12]] },
  AMX: { label: 'AMX (3-Spin Vinyl-like Pattern)', shifts_hz: [-75, 5, 70], j_pairs: [[0, 1, 10.5], [0, 2, 17], [1, 2, 2]] },
  ABX: { label: 'ABX (3-Spin Strongly Coupled A/B)', shifts_hz: [-16, -4, 85], j_pairs: [[0, 1, 11], [0, 2, 6.5], [1, 2, 3]] },
  AA_BB: { label: '4-Spin Coupled Chain (A₂B₂-like)', shifts_hz: [-32, -18, 18, 32], j_pairs: [[0, 1, 8], [1, 2, 2.5], [2, 3, 8], [0, 3, 1.2]] }
};

function makeRng(seed = 42) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function postJsonOrFallback(path, payload, fallbackFn) {
  const urls = buildApiUrls(path);
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        return await res.json();
      }
    } catch {
      // try next URL or offline fallback
    }
  }
  return fallbackFn();
}

function zzState(x, reps = 2) {
  const n = x.length;
  const dim = 1 << n;
  const invSqrt = 1 / Math.sqrt(dim);
  const re = new Float64Array(dim);
  const im = new Float64Array(dim);
  re.fill(invSqrt);
  for (let r = 0; r < reps; r++) {
    for (let s = 0; s < dim; s++) {
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const zi = (s >> (n - 1 - i)) & 1 ? -1 : 1;
        phase += x[i] * zi;
      }
      for (let i = 0; i < n - 1; i++) {
        const zi = (s >> (n - 1 - i)) & 1 ? -1 : 1;
        const zj = (s >> (n - 1 - (i + 1))) & 1 ? -1 : 1;
        phase += 0.25 * (Math.PI - x[i]) * (Math.PI - x[i + 1]) * zi * zj;
      }
      const c = Math.cos(-phase);
      const sn = Math.sin(-phase);
      const nr = re[s] * c - im[s] * sn;
      const ni = re[s] * sn + im[s] * c;
      re[s] = nr;
      im[s] = ni;
    }
    const h = 1 / Math.SQRT2;
    for (let i = 0; i < n; i++) {
      const bit = 1 << (n - 1 - i);
      for (let s = 0; s < dim; s++) {
        if ((s & bit) === 0) {
          const s1 = s | bit;
          const ar = re[s], ai = im[s];
          const br = re[s1], bi = im[s1];
          re[s] = (ar + br) * h;
          im[s] = (ai + bi) * h;
          re[s1] = (ar - br) * h;
          im[s1] = (ai - bi) * h;
        }
      }
    }
  }
  return { re, im };
}

function kernelMat(X1, X2, reps = 2) {
  const S1 = X1.map((x) => zzState(x, reps));
  const S2 = X2.map((x) => zzState(x, reps));
  return S1.map((a) =>
    S2.map((b) => {
      let vr = 0, vi = 0;
      for (let k = 0; k < a.re.length; k++) {
        vr += a.re[k] * b.re[k] + a.im[k] * b.im[k];
        vi += a.im[k] * b.re[k] - a.re[k] * b.im[k];
      }
      return Math.min(1, Math.max(0, vr * vr + vi * vi));
    })
  );
}

function exportZzQasm(n, reps = 2) {
  const lines = ['OPENQASM 2.0;', 'include "qelib1.inc";', `qreg q[${n}];`, `creg c[${n}];`];
  for (let r = 0; r < reps; r++) {
    for (let i = 0; i < n; i++) lines.push(`h q[${i}];`, `rz(x${i}) q[${i}];`);
    for (let i = 0; i < n - 1; i++) {
      lines.push(`cx q[${i}], q[${i + 1}];`, `rz(0.5*(pi-x${i})*(pi-x${i + 1})) q[${i + 1}];`, `cx q[${i}], q[${i + 1}];`);
    }
  }
  lines.push('measure q -> c;');
  return lines.join('\n');
}

// Jacobi symmetric eigensolver (exact for real symmetric NMR matrices <= 16x16)
function jacobiEigen(A) {
  const n = A.length;
  const M = A.map((r) => r.slice());
  const V = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (__, j) => (i === j ? 1 : 0)));
  for (let iter = 0; iter < 120; iter++) {
    let p = 0, q = 1, maxOff = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const val = Math.abs(M[i][j]);
        if (val > maxOff) {
          maxOff = val;
          p = i;
          q = j;
        }
      }
    }
    if (maxOff < 1e-10) break;
    const diff = M[q][q] - M[p][p];
    const t = Math.abs(diff) < 1e-12 ? (M[p][q] >= 0 ? 1 : -1) : Math.sign(diff) / (Math.abs(diff) / (2 * M[p][q]) + Math.sqrt(1 + (diff / (2 * M[p][q])) ** 2));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;
    const mpp = M[p][p], mqq = M[q][q], mpq = M[p][q];
    M[p][p] = c * c * mpp - 2 * s * c * mpq + s * s * mqq;
    M[q][q] = s * s * mpp + 2 * s * c * mpq + c * c * mqq;
    M[p][q] = M[q][p] = 0;
    for (let k = 0; k < n; k++) {
      if (k !== p && k !== q) {
        const mkp = M[k][p], mkq = M[k][q];
        M[k][p] = M[p][k] = c * mkp - s * mkq;
        M[k][q] = M[q][k] = s * mkp + c * mkq;
      }
      const vkp = V[k][p], vkq = V[k][q];
      V[k][p] = c * vkp - s * vkq;
      V[k][q] = s * vkp + c * vkq;
    }
  }
  const pairs = Array.from({ length: n }, (_, i) => ({ val: M[i][i], vec: V.map((r) => r[i]) }));
  pairs.sort((a, b) => a.val - b.val);
  return { values: pairs.map((p) => p.val), vectors: pairs.map((p) => p.vec) };
}

function pearsonAbs(x, y) {
  const n = x.length;
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    const a = x[i] - mx, b = y[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  return dx > 1e-12 && dy > 1e-12 ? Math.abs(num / Math.sqrt(dx * dy)) : 0;
}

function computeAuc(yTrue, scores) {
  const pos = [];
  const neg = [];
  for (let i = 0; i < yTrue.length; i++) {
    if (yTrue[i] === 1) pos.push(scores[i]);
    else neg.push(scores[i]);
  }
  if (!pos.length || !neg.length) return 0.5;
  let win = 0;
  for (const p of pos) for (const g of neg) win += p > g ? 1 : p === g ? 0.5 : 0;
  return win / (pos.length * neg.length);
}

function computeRoc(yTrue, scores) {
  const order = scores.map((s, i) => ({ s, y: yTrue[i] })).sort((a, b) => b.s - a.s);
  const P = Math.max(1, yTrue.filter((y) => y === 1).length);
  const N = Math.max(1, yTrue.filter((y) => y === 0).length);
  let tp = 0, fp = 0;
  const pts = [{ fpr: 0, tpr: 0 }];
  for (const item of order) {
    if (item.y === 1) tp += 1;
    else fp += 1;
    pts.push({ fpr: Number((fp / N).toFixed(3)), tpr: Number((tp / P).toFixed(3)) });
  }
  return pts;
}

function metricsFromPred(yTrue, yPred, scores) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (let i = 0; i < yTrue.length; i++) {
    if (yTrue[i] === 1 && yPred[i] === 1) tp++;
    else if (yTrue[i] === 0 && yPred[i] === 1) fp++;
    else if (yTrue[i] === 0 && yPred[i] === 0) tn++;
    else fn++;
  }
  const acc = (tp + tn) / Math.max(1, yTrue.length);
  const prec = tp / Math.max(1, tp + fp);
  const rec = tp / Math.max(1, tp + fn);
  const f1 = (2 * prec * rec) / Math.max(1e-12, prec + rec);
  return {
    accuracy: Number(acc.toFixed(4)),
    precision: Number(prec.toFixed(4)),
    recall: Number(rec.toFixed(4)),
    f1: Number(f1.toFixed(4)),
    roc_auc: Number(computeAuc(yTrue, scores).toFixed(4))
  };
}

// ---------------------------------------------------------------------------
// Track A.1: Reaction Barrier & Transition-State Kinetics (Offline)
// ---------------------------------------------------------------------------

export function runReactionBarrierInBrowser({
  molecule = 'H2',
  catalyst_reduction_pct = 0,
  temp_min_k = 250,
  temp_max_k = 850,
  a_factor = 1e13
} = {}) {
  const t0 = performance.now();
  const rxn = CHEM_BIO_PRESETS.reaction_barrier;
  const baseEa = Number(rxn.barrier_height_kcal_mol);
  const catPct = Math.min(80, Math.max(0, Number(catalyst_reduction_pct) || 0));
  const catEa = baseEa * (1 - catPct / 100);
  const molKey = CHEM_BIO_PRESETS.molecules[molecule] ? molecule : 'H2';

  const profile = rxn.profile.map((p) => ({
    ...p,
    catalyzed_kcal_mol: Number((p.rel_kcal_mol * (1 - catPct / 100)).toFixed(3))
  }));

  const tMin = Math.max(150, Number(temp_min_k) || 250);
  const tMax = Math.max(tMin + 50, Number(temp_max_k) || 850);
  const kinetics_curve = [];
  for (let i = 0; i < 13; i++) {
    const T = tMin + ((tMax - tMin) * i) / 12;
    const kArrU = a_factor * Math.exp(-baseEa / (R_KCAL * T));
    const kArrC = a_factor * Math.exp(-catEa / (R_KCAL * T));
    const kEyrU = KB_OVER_H * T * Math.exp(-baseEa / (R_KCAL * T));
    const kEyrC = KB_OVER_H * T * Math.exp(-catEa / (R_KCAL * T));
    kinetics_curve.push({
      temp_k: Number(T.toFixed(1)),
      inv_t_1000: Number((1000 / T).toFixed(4)),
      log10_k_eyring_uncat: Number(Math.log10(Math.max(1e-300, kEyrU)).toFixed(3)),
      log10_k_eyring_cat: Number(Math.log10(Math.max(1e-300, kEyrC)).toFixed(3)),
      log10_k_arrhenius_uncat: Number(Math.log10(Math.max(1e-300, kArrU)).toFixed(3)),
      log10_k_arrhenius_cat: Number(Math.log10(Math.max(1e-300, kArrC)).toFixed(3)),
      catalyst_speedup_log10: Number(Math.log10(Math.max(1e-12, kEyrC / Math.max(1e-300, kEyrU))).toFixed(3))
    });
  }

  const mapper_table = Object.entries(CHEM_BIO_PRESETS.molecules).map(([mk, mv]) => {
    const eHf = mv.hf_hartree ?? null;
    const eAs = mv.fci_hartree ?? mv.active_space_exact_hartree ?? null;
    const activeSp = mv.active_space || 'Full STO-3G';
    let eFull = mv.full_fci_hartree ?? null;
    if (eFull === null && String(activeSp).toLowerCase().includes('full')) eFull = eAs;
    let corr_recovered_pct = null;
    let err_vs_full_fci_mha = null;
    let err_vs_full_fci_kcal = null;
    if (eHf !== null && eAs !== null && eFull !== null) {
      const denom = Number(eFull) - Number(eHf);
      if (Math.abs(denom) > 1e-8) {
        corr_recovered_pct = Number((((Number(eAs) - Number(eHf)) / denom) * 100).toFixed(2));
      } else if (Math.abs(Number(eAs) - Number(eFull)) < 1e-8) {
        corr_recovered_pct = 100.0;
      }
      err_vs_full_fci_mha = Number(((Number(eAs) - Number(eFull)) * 1000).toFixed(3));
      err_vs_full_fci_kcal = Number(((Number(eAs) - Number(eFull)) * 627.509474).toFixed(3));
    }
    return {
      molecule: mk,
      basis: mv.basis || 'sto-3g',
      eq_bond_a: mv.equilibrium_bond_angstrom,
      hf_hartree: eHf,
      exact_hartree: eAs,
      full_fci_hartree: eFull,
      corr_recovered_pct,
      err_vs_full_fci_mha,
      err_vs_full_fci_kcal,
      active_space: mv.active_space || 'Full STO-3G',
      jw_qubits: mv.mappers.jordan_wigner.qubits,
      jw_terms: mv.mappers.jordan_wigner.pauli_terms,
      parity2q_qubits: mv.mappers.parity_two_qubit_reduced.qubits,
      parity2q_terms: mv.mappers.parity_two_qubit_reduced.pauli_terms,
      bk_terms: mv.mappers.bravyi_kitaev.pauli_terms
    };
  });

  const h2 = CHEM_BIO_PRESETS.molecules.H2;
  return {
    lab_id: 'chembio.track_a.reaction_barrier',
    execution_mode: 'BROWSER_FALLBACK_VERIFIED_PRESETS',
    browser_fallback: true,
    selected_molecule: molKey,
    reaction: rxn.reaction,
    method: rxn.method,
    basis: rxn.basis,
    uncatalyzed_barrier_kcal: Number(baseEa.toFixed(3)),
    catalyzed_barrier_kcal: Number(catEa.toFixed(3)),
    catalyst_reduction_pct: catPct,
    transition_state: rxn.transition_state,
    profile,
    kinetics_curve,
    mapper_table,
    h2_pes: h2.pes,
    h2_vibrational: h2.vibrational_harmonic_fit,
    h2_excitation_gap: h2.first_excitation_gap,
    h2_pauli_parity_2q: h2.pauli_parity_2q,
    literature_note: rxn.note,
    qasm_export: [
      'OPENQASM 2.0;',
      'include "qelib1.inc";',
      'qreg q[2];',
      'creg c[2];',
      '// H2 Parity-Reduced 2-Qubit VQE Ansatz (STO-3G, r = 0.735 A)',
      'x q[0];',
      'ry(0.1117) q[1];',
      'cx q[0], q[1];',
      'ry(-0.1117) q[1];',
      'cx q[0], q[1];',
      'measure q -> c;'
    ].join('\n'),
    formulas: [
      'k_Eyring(T) = (k_B T / h) * exp(-ΔG‡ / (R T))',
      'k_Arrhenius(T) = A * exp(-E_a / (R T))',
      'Chemical Accuracy = 1.6 mHa ≈ 1.004 kcal/mol'
    ],
    attribution: 'Verified local qiskit_nature 0.8.0 + PySCF 2.14.0 presets (Apache-2.0).',
    runtime_ms: Number((performance.now() - t0).toFixed(2))
  };
}

// ---------------------------------------------------------------------------
// Track A.2: NMR Spin-Spin J-Coupling Hamiltonian (Offline Jacobi ED)
// ---------------------------------------------------------------------------

export function runNmrJCouplingInBrowser({
  preset = 'AB',
  delta_nu_scale = 1.0,
  j_scale = 1.0,
  linewidth_hz = 1.2
} = {}) {
  const t0 = performance.now();
  const key = NMR_PRESETS[preset] ? preset : 'AB';
  const spec = NMR_PRESETS[key];
  const shifts = spec.shifts_hz.map((v) => v * (Number(delta_nu_scale) || 1));
  const jPairs = spec.j_pairs.map(([a, b, j]) => [a, b, j * (Number(j_scale) || 1)]);
  const n = shifts.length;
  const dim = 1 << n;

  // Build real symmetric NMR Hamiltonian directly in computational z-basis
  const H = Array.from({ length: dim }, () => new Array(dim).fill(0));
  for (let s = 0; s < dim; s++) {
    let diag = 0;
    for (let i = 0; i < n; i++) {
      const mzi = (s >> (n - 1 - i)) & 1 ? -0.5 : 0.5;
      diag += shifts[i] * mzi;
    }
    for (const [a, b, jhz] of jPairs) {
      const ma = (s >> (n - 1 - a)) & 1 ? -0.5 : 0.5;
      const mb = (s >> (n - 1 - b)) & 1 ? -0.5 : 0.5;
      diag += jhz * ma * mb;
      // Flip-flop term (I_a^+ I_b^- + I_a^- I_b^+)/2 = 0.5 J if bits differ
      const ba = (s >> (n - 1 - a)) & 1;
      const bb = (s >> (n - 1 - b)) & 1;
      if (ba !== bb) {
        const sFlip = s ^ (1 << (n - 1 - a)) ^ (1 << (n - 1 - b));
        H[s][sFlip] += 0.5 * jhz;
      }
    }
    H[s][s] += diag;
  }

  const { values: evals, vectors: evecs } = jacobiEigen(H);

  // Apply I_tot^+ operator in basis: flips bit 1 -> 0
  const sticks = [];
  for (let a = 0; a < dim; a++) {
    const va = evecs[a];
    // Compute w = I_tot^+ va
    const w = new Array(dim).fill(0);
    for (let s = 0; s < dim; s++) {
      if (Math.abs(va[s]) < 1e-12) continue;
      for (let i = 0; i < n; i++) {
        const bit = 1 << (n - 1 - i);
        if ((s & bit) !== 0) {
          w[s ^ bit] += va[s];
        }
      }
    }
    for (let b = 0; b < dim; b++) {
      let ov = 0;
      for (let s = 0; s < dim; s++) ov += evecs[b][s] * w[s];
      const intensity = ov * ov;
      if (intensity > 1e-4) {
        sticks.push({ freq_hz: Number((evals[b] - evals[a]).toFixed(4)), intensity: Number(intensity.toFixed(5)) });
      }
    }
  }
  sticks.sort((a, b) => a.freq_hz - b.freq_hz);

  const classical_sticks = [];
  for (let i = 0; i < n; i++) {
    const neigh = jPairs.filter(([a, b]) => a === i || b === i).map(([, , j]) => j);
    const totalCombos = 1 << neigh.length;
    const weight = 1 / totalCombos;
    for (let mask = 0; mask < totalCombos; mask++) {
      let off = 0;
      for (let k = 0; k < neigh.length; k++) off += ((mask >> k) & 1 ? 0.5 : -0.5) * neigh[k];
      classical_sticks.push({ freq_hz: Number((shifts[i] + off).toFixed(4)), intensity: Number(weight.toFixed(5)) });
    }
  }
  classical_sticks.sort((a, b) => a.freq_hz - b.freq_hz);

  const allF = [...sticks, ...classical_sticks].map((s) => s.freq_hz);
  const fMin = Math.min(...allF) - 12;
  const fMax = Math.max(...allF) + 12;
  const fwhm = Math.max(0.3, Number(linewidth_hz) || 1.2);
  // Lorentzian HWHM gamma = FWHM / 2 (independent of Δν)
  const gamma = fwhm / 2;
  const nPts = 260;
  const yq = new Array(nPts).fill(0);
  const yc = new Array(nPts).fill(0);
  const freqs = [];
  for (let i = 0; i < nPts; i++) {
    const f = fMin + ((fMax - fMin) * i) / (nPts - 1);
    freqs.push(f);
    for (const s of sticks) yq[i] += s.intensity * (gamma * gamma) / ((f - s.freq_hz) ** 2 + gamma * gamma);
    for (const s of classical_sticks) yc[i] += s.intensity * (gamma * gamma) / ((f - s.freq_hz) ** 2 + gamma * gamma);
  }
  const mq = Math.max(1e-12, ...yq);
  const mc = Math.max(1e-12, ...yc);
  const spectrum = freqs.map((f, i) => ({
    freq_hz: Number(f.toFixed(3)),
    quantum: Number((yq[i] / mq).toFixed(4)),
    classical: Number((yc[i] / mc).toFixed(4))
  }));
  const mae = spectrum.reduce((acc, p) => acc + Math.abs(p.quantum - p.classical), 0) / spectrum.length;

  let maxRatio = 0;
  for (const [a, b, j] of jPairs) {
    maxRatio = Math.max(maxRatio, Math.abs(j) / Math.max(0.1, Math.abs(shifts[a] - shifts[b])));
  }

  const qasmLines = ['OPENQASM 2.0;', 'include "qelib1.inc";', `qreg q[${n}];`, `creg c[${n}];`];
  shifts.forEach((nu, i) => qasmLines.push(`rz(${(2 * Math.PI * nu * 0.025).toFixed(4)}) q[${i}];`));
  jPairs.forEach(([a, b, j]) => {
    qasmLines.push(`cx q[${a}], q[${b}];`, `rz(${(2 * Math.PI * j * 0.0125).toFixed(4)}) q[${b}];`, `cx q[${a}], q[${b}];`);
  });
  qasmLines.push('measure q -> c;');

  return {
    lab_id: 'chembio.track_a.nmr_jcoupling',
    execution_mode: 'BROWSER_JACOBI_EXACT_ED',
    browser_fallback: true,
    preset: key,
    preset_label: spec.label,
    n_spins: n,
    dim,
    fwhm_hz: Number(fwhm.toFixed(3)),
    hwhm_gamma_hz: Number(gamma.toFixed(3)),
    shifts_hz: shifts.map((v) => Number(v.toFixed(2))),
    j_pairs: jPairs.map(([a, b, j]) => [a, b, Number(j.toFixed(2))]),
    max_j_over_delta_nu: Number(maxRatio.toFixed(3)),
    regime: maxRatio > 0.25 ? 'Strong Coupling (Exact Full Diag. Required)' : 'Weak First-Order Coupling',
    eigenvalues_hz: evals.map((e) => Number(e.toFixed(4))),
    quantum_sticks: sticks,
    classical_sticks,
    spectrum,
    quantum_vs_classical_mae: Number(mae.toFixed(4)),
    qasm_export: qasmLines.join('\n'),
    formulas: [
      'H = Σ ν_i I_i^z + Σ_{i<j} J_{ij} (I_i·I_j)',
      'I(ω_{ab}) = |⟨b | I_tot^+ | a⟩|²  at  ω_{ab} = E_b - E_a',
      'Roofing breaks first-order classical rule when |J / Δν| > 0.25'
    ],
    attribution: 'Exact pure-JS Jacobi spin-1/2 NMR diagonalization (Alpha Paradox Chem-Bio Track A).',
    runtime_ms: Number((performance.now() - t0).toFixed(2))
  };
}

// ---------------------------------------------------------------------------
// Track B.1: QSAR Ligand Screening (Offline QUBO + 4Q ZZ Kernel vs RBF & LogReg)
// ---------------------------------------------------------------------------

function loadLigandsJS(customText, defaults, labelKey) {
  let rows = [];
  let usedCustom = false;
  if (customText && customText.trim()) {
    try {
      const parsed = parseSmilesTextJS('uploaded.smi', customText);
      rows = parsed.molecules.map((m) => ({
        ...m,
        group: 'Uploaded',
        label: typeof m.label === 'number' ? (m.label >= 0.5 ? 1 : 0) : (m.clogp >= 1.5 && m.mw >= 150 ? 1 : 0)
      }));
      if (rows.length >= 8 && new Set(rows.map((r) => r.label)).size === 2) usedCustom = true;
    } catch {
      usedCustom = false;
    }
  }
  if (!usedCustom) {
    rows = defaults.map((item) => {
      const d = estimateSmilesDescriptorsJS(item.smiles);
      return { ...d, name: item.name, group: item.group || 'Ligand', label: item[labelKey] };
    });
  }
  const X = rows.map((r) => DESC_KEYS.map((k) => Number(r[k])));
  const y = rows.map((r) => Number(r.label));
  return { rows, X, y, usedCustom };
}

function fitKernelLogistic(K, y, lr = 0.25, steps = 90) {
  const n = K.length;
  const alpha = new Array(n).fill(0);
  let b = 0;
  for (let st = 0; st < steps; st++) {
    for (let i = 0; i < n; i++) {
      let z = b;
      for (let j = 0; j < n; j++) z += alpha[j] * K[i][j];
      const p = 1 / (1 + Math.exp(-Math.max(-12, Math.min(12, z))));
      const err = y[i] - p;
      alpha[i] += lr * (err - 0.08 * alpha[i]);
      b += lr * 0.1 * err;
    }
  }
  return { alpha, b };
}

function predictKernel(K, model) {
  return K.map((row) => {
    let z = model.b;
    for (let j = 0; j < row.length; j++) z += model.alpha[j] * row[j];
    return z;
  });
}

export function runQsarScreenInBrowser({
  custom_smiles_text = null,
  test_size = 0.30,
  seed = 42,
  zz_reps = 2,
  decision_threshold = 0.0
} = {}) {
  const t0 = performance.now();
  const { rows, X, y, usedCustom } = loadLigandsJS(custom_smiles_text, QSAR_DEFAULT_LIBRARY, 'active');
  const rng = makeRng(seed);
  const posIdx = y.map((v, i) => (v === 1 ? i : -1)).filter((i) => i >= 0);
  const negIdx = y.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);
  const shuffle = (arr) => arr.map((v) => ({ v, k: rng() })).sort((a, b) => a.k - b.k).map((o) => o.v);
  const sp = shuffle(posIdx);
  const sn = shuffle(negIdx);
  const npTe = Math.max(1, Math.round(sp.length * test_size));
  const nnTe = Math.max(1, Math.round(sn.length * test_size));
  const teIdx = [...sp.slice(0, npTe), ...sn.slice(0, nnTe)];
  const trIdx = [...sp.slice(npTe), ...sn.slice(nnTe)];
  const trSet = new Set(trIdx);

  // QUBO relevance/redundancy feature selection (k = 4)
  const d = DESC_KEYS.length;
  const rel = [];
  const vars = [];
  for (let i = 0; i < d; i++) {
    const col = trIdx.map((r) => X[r][i]);
    const mean = col.reduce((a, b) => a + b, 0) / col.length;
    vars.push(col.reduce((a, b) => a + (b - mean) ** 2, 0) / col.length);
    rel.push(pearsonAbs(col, trIdx.map((r) => y[r])));
  }
  const corr = Array.from({ length: d }, (_, i) =>
    Array.from({ length: d }, (__, j) => (i === j ? 0 : pearsonAbs(trIdx.map((r) => X[r][i]), trIdx.map((r) => X[r][j]))))
  );
  let bestCols = [0, 1, 2, 3];
  let bestE = Infinity;
  const trace = [];
  let step = 0;
  for (let a = 0; a < d; a++) for (let b = a + 1; b < d; b++) for (let c = b + 1; c < d; c++) for (let e = c + 1; e < d; e++) {
    const comb = [a, b, c, e];
    let en = 0;
    for (const i of comb) en -= rel[i];
    for (let u = 0; u < 4; u++) for (let v = u + 1; v < 4; v++) en += 0.35 * corr[comb[u]][comb[v]];
    step++;
    if (en < bestE) {
      bestE = en;
      bestCols = comb;
    }
    if (step % 3 === 0 || en === bestE) trace.push({ step, energy: Number(en.toFixed(4)), best_energy: Number(bestE.toFixed(4)) });
  }
  const varOrder = vars.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v).slice(0, 4).map((o) => o.i);

  // Train-only min-max & z-score scaling
  const Xtr = trIdx.map((r) => bestCols.map((c) => X[r][c]));
  const Xte = teIdx.map((r) => bestCols.map((c) => X[r][c]));
  const mins = [0, 1, 2, 3].map((j) => Math.min(...Xtr.map((r) => r[j])));
  const maxs = [0, 1, 2, 3].map((j) => Math.max(...Xtr.map((r) => r[j])));
  const means = [0, 1, 2, 3].map((j) => Xtr.reduce((a, r) => a + r[j], 0) / Xtr.length);
  const stds = [0, 1, 2, 3].map((j) => Math.sqrt(Xtr.reduce((a, r) => a + (r[j] - means[j]) ** 2, 0) / Xtr.length) || 1);

  const scaleQ = (r) => r.map((v, j) => ((v - mins[j]) / Math.max(1e-9, maxs[j] - mins[j])) * Math.PI);
  const scaleC = (r) => r.map((v, j) => (v - means[j]) / stds[j]);

  const XqTr = Xtr.map(scaleQ);
  const XqTe = Xte.map(scaleQ);
  const XcTr = Xtr.map(scaleC);
  const XcTe = Xte.map(scaleC);

  const decThresh = Number(decision_threshold) || 0;
  const Ktr = kernelMat(XqTr, XqTr, zz_reps);
  const Kte = kernelMat(XqTe, XqTr, zz_reps);
  const qModel = fitKernelLogistic(Ktr, trIdx.map((r) => y[r]));
  const qScores = predictKernel(Kte, qModel);
  const qPred = qScores.map((s) => (s >= decThresh ? 1 : 0));

  const rbfMat = (A, B) => A.map((a) => B.map((b) => Math.exp(-0.25 * a.reduce((acc, v, j) => acc + (v - b[j]) ** 2, 0))));
  const Rtr = rbfMat(XcTr, XcTr);
  const Rte = rbfMat(XcTe, XcTr);
  const rModel = fitKernelLogistic(Rtr, trIdx.map((r) => y[r]));
  const rScores = predictKernel(Rte, rModel);
  const rPred = rScores.map((s) => (s >= 0 ? 1 : 0));

  // Linear logistic regression baseline
  const w = [0, 0, 0, 0];
  let bLin = 0;
  const yTr = trIdx.map((r) => y[r]);
  for (let ep = 0; ep < 100; ep++) {
    for (let i = 0; i < XcTr.length; i++) {
      const z = bLin + XcTr[i].reduce((acc, v, j) => acc + v * w[j], 0);
      const err = yTr[i] - 1 / (1 + Math.exp(-Math.max(-12, Math.min(12, z))));
      for (let j = 0; j < 4; j++) w[j] += 0.1 * (err * XcTr[i][j] - 0.05 * w[j]);
      bLin += 0.1 * err;
    }
  }
  const lScores = XcTe.map((r) => bLin + r.reduce((acc, v, j) => acc + v * w[j], 0));
  const lPred = lScores.map((s) => (s >= 0 ? 1 : 0));

  const yTe = teIdx.map((r) => y[r]);
  const misclassified_test = teIdx
    .map((ri, i) => ({ name: rows[ri].name, true_active: yTe[i], score: Number(qScores[i].toFixed(3)), pred: qPred[i] }))
    .filter((item) => item.pred !== item.true_active)
    .map(({ name, true_active, score }) => ({ name, true_active, score }));
  const Kfull = kernelMat(X.map((r) => scaleQ(bestCols.map((c) => r[c]))), XqTr, zz_reps);
  const fullScores = predictKernel(Kfull, qModel);
  const ranking = rows.map((r, i) => ({
    name: r.name,
    smiles: r.smiles,
    group: r.group,
    split: trSet.has(i) ? 'train' : 'test',
    true_active: y[i],
    qsvm_score: Number(fullScores[i].toFixed(4)),
    qsvm_pred: fullScores[i] >= decThresh ? 1 : 0,
    mw: r.mw,
    clogp: r.clogp,
    tpsa: r.tpsa,
    lipinski_violations: r.lipinski_violations
  })).sort((a, b) => b.qsvm_score - a.qsvm_score);

  const relObj = {};
  DESC_KEYS.forEach((k, i) => { relObj[k] = Number(rel[i].toFixed(4)); });

  return {
    lab_id: 'chembio.track_b.qsar_screen',
    execution_mode: 'BROWSER_STATEVECTOR_FALLBACK',
    browser_fallback: true,
    used_custom_smiles: usedCustom,
    n_ligands: rows.length,
    n_train: trIdx.length,
    n_test: teIdx.length,
    seed,
    zz_reps,
    decision_threshold: Number(decThresh.toFixed(3)),
    misclassified_test,
    qubo_selection: {
      qubo_indices: bestCols,
      qubo_features: bestCols.map((i) => DESC_KEYS[i]),
      qubo_best_energy: Number(bestE.toFixed(4)),
      classical_var_features: varOrder.map((i) => DESC_KEYS[i]),
      relevance: relObj,
      energy_trace: trace.slice(-30)
    },
    models: {
      qsvm_zz_4q: metricsFromPred(yTe, qPred, qScores),
      classical_rbf_svm: metricsFromPred(yTe, rPred, rScores),
      classical_logreg: metricsFromPred(yTe, lPred, lScores)
    },
    kernel_gram_matrix: Ktr.slice(0, 14).map((r) => r.slice(0, 14).map((v) => Number(v.toFixed(3)))),
    kernel_labels: trIdx.slice(0, 14).map((i) => rows[i].name.slice(0, 8)),
    ranking,
    qasm_export: exportZzQasm(4, zz_reps),
    formulas: [
      'QUBO: min_z  z^T Q z,   Q_{ii} = -|corr(x_i,y)|,  Q_{ij} = 0.35|corr(x_i,x_j)| (|z|=4)',
      'Quantum Kernel: K_Q(x,x\') = |⟨0|U_ZZ†(x\') U_ZZ(x)|0⟩|²  (4Q JS statevector)'
    ],
    attribution: 'Pure-JS SMILES descriptor estimator + 4Q ZZ kernel vs RBF & Logistic Regression baselines.',
    runtime_ms: Number((performance.now() - t0).toFixed(2))
  };
}

// ---------------------------------------------------------------------------
// Track B.2: ADMET Toxicity Anomaly Detection (Offline One-Class QKernel vs PCA)
// ---------------------------------------------------------------------------

export function runAdmetAnomalyInBrowser({
  custom_smiles_text = null,
  seed = 42,
  threshold_pct = 85
} = {}) {
  const t0 = performance.now();
  const { rows, X, y, usedCustom } = loadLigandsJS(custom_smiles_text, ADMET_DEFAULT_LIBRARY, 'toxic');
  const rng = makeRng(seed);
  const safeIdx = y.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);
  const permSafe = safeIdx.map((v) => ({ v, k: rng() })).sort((a, b) => a.k - b.k).map((o) => o.v);
  const nTrain = Math.max(6, Math.round(permSafe.length * 0.7));
  const trSafe = permSafe.slice(0, nTrain);
  const trSet = new Set(trSafe);

  const cols = [0, 1, 2, 7]; // mw, clogp, tpsa, heteroatom_ratio
  const Xa = X.map((r) => cols.map((c) => r[c]));
  const mins = [0, 1, 2, 3].map((j) => Math.min(...trSafe.map((i) => Xa[i][j])));
  const maxs = [0, 1, 2, 3].map((j) => Math.max(...trSafe.map((i) => Xa[i][j])));
  const means = [0, 1, 2, 3].map((j) => trSafe.reduce((a, i) => a + Xa[i][j], 0) / trSafe.length);
  const stds = [0, 1, 2, 3].map((j) => Math.sqrt(trSafe.reduce((a, i) => a + (Xa[i][j] - means[j]) ** 2, 0) / trSafe.length) || 1);

  const XqTr = trSafe.map((i) => Xa[i].map((v, j) => ((v - mins[j]) / Math.max(1e-9, maxs[j] - mins[j])) * Math.PI));
  const XqAll = Xa.map((r) => r.map((v, j) => ((v - mins[j]) / Math.max(1e-9, maxs[j] - mins[j])) * Math.PI));
  const K = kernelMat(XqAll, XqTr, 1);
  const qRaw = K.map((row) => 1 - row.reduce((a, b) => a + b, 0) / row.length);
  const qMin = Math.min(...qRaw), qMax = Math.max(...qRaw);
  const qNorm = qRaw.map((v) => (v - qMin) / Math.max(1e-9, qMax - qMin));

  // Classical baseline: z-score Mahalanobis-diagonal distance from safe centroid
  const XcAll = Xa.map((r) => r.map((v, j) => (v - means[j]) / stds[j]));
  const dRaw = XcAll.map((r) => r.reduce((a, v) => a + v * v, 0));
  const dMin = Math.min(...dRaw), dMax = Math.max(...dRaw);
  const pcaNorm = dRaw.map((v) => (v - dMin) / Math.max(1e-9, dMax - dMin));

  const evalIdx = rows.map((_, i) => i).filter((i) => !trSet.has(i));
  const yEval = evalIdx.map((i) => y[i]);
  const qEval = evalIdx.map((i) => qNorm[i]);
  const pEval = evalIdx.map((i) => pcaNorm[i]);

  const thresh = Math.min(0.95, Math.max(0.1, Number(threshold_pct) / 100));
  const qM = metricsFromPred(yEval, qEval.map((v) => (v >= thresh ? 1 : 0)), qEval);
  const pM = metricsFromPred(yEval, pEval.map((v) => (v >= thresh ? 1 : 0)), pEval);

  const calcFprSpec = (yt, yp) => {
    let neg = 0, fp = 0;
    yt.forEach((v, i) => { if (v === 0) { neg++; if (yp[i] === 1) fp++; } });
    const fpr = fp / Math.max(1, neg);
    return { fpr: Number(fpr.toFixed(4)), spec: Number((1 - fpr).toFixed(4)) };
  };
  const qFS = calcFprSpec(yEval, qEval.map((v) => (v >= thresh ? 1 : 0)));
  const pFS = calcFprSpec(yEval, pEval.map((v) => (v >= thresh ? 1 : 0)));

  let bestJ = -2;
  let recommended_threshold = thresh;
  for (let i = 10; i <= 95; i++) {
    const cand = i / 100;
    const yp = qEval.map((v) => (v >= cand ? 1 : 0));
    const mC = metricsFromPred(yEval, yp, qEval);
    const fsC = calcFprSpec(yEval, yp);
    const j = mC.recall + fsC.spec - 1;
    if (j > bestJ) { bestJ = j; recommended_threshold = cand; }
  }

  const threshold_curve = [];
  for (let i = 1; i <= 9; i++) {
    const th = i * 0.1;
    const m = metricsFromPred(yEval, qEval.map((v) => (v >= th ? 1 : 0)), qEval);
    threshold_curve.push({
      threshold: Number(th.toFixed(2)),
      tpr: m.recall,
      f1: m.f1,
      flagged_pct: Number(((qEval.filter((v) => v >= th).length / Math.max(1, qEval.length)) * 100).toFixed(1))
    });
  }

  // Histogram bins strictly over held-out eval set so counts match the table 100%
  const histogram = Array.from({ length: 5 }, (_, b) => {
    const lo = b * 0.2, hi = (b + 1) * 0.2;
    let safe = 0, toxic = 0;
    qEval.forEach((v, idx) => {
      if (v >= lo && (b === 4 ? v <= hi : v < hi)) {
        if (yEval[idx] === 0) safe++;
        else toxic++;
      }
    });
    return { bin: `${lo.toFixed(1)}-${hi.toFixed(1)}`, safe, toxic };
  });

  const allCompounds = rows.map((r, i) => ({
    name: r.name,
    smiles: r.smiles,
    split: trSet.has(i) ? 'train_safe' : 'eval',
    true_toxic: y[i],
    q_anomaly_score: Number(qNorm[i].toFixed(4)),
    pca_recon_score: Number(pcaNorm[i].toFixed(4)),
    iforest_score: null,
    flagged: qNorm[i] >= thresh,
    mw: r.mw,
    clogp: r.clogp,
    tpsa: r.tpsa
  })).sort((a, b) => b.q_anomaly_score - a.q_anomaly_score);
  const compounds = allCompounds.filter((c) => c.split === 'eval');

  return {
    lab_id: 'chembio.track_b.admet_anomaly',
    execution_mode: 'BROWSER_ONECLASS_QKERNEL_FALLBACK',
    browser_fallback: true,
    used_custom_smiles: usedCustom,
    n_total: rows.length,
    n_safe_train: trSafe.length,
    n_eval: evalIdx.length,
    threshold: Number(thresh.toFixed(2)),
    recommended_threshold: Number(recommended_threshold.toFixed(2)),
    descriptor_names: cols.map((c) => DESC_KEYS[c]),
    metrics: {
      quantum_oneclass: { roc_auc: qM.roc_auc, f1_at_thresh: qM.f1, recall_at_thresh: qM.recall, fpr_at_thresh: qFS.fpr, specificity_at_thresh: qFS.spec },
      classical_pca_ae: { roc_auc: pM.roc_auc, f1_at_thresh: pM.f1, recall_at_thresh: pM.recall, fpr_at_thresh: pFS.fpr, specificity_at_thresh: pFS.spec },
      classical_iforest: { roc_auc: null }
    },
    roc_quantum: computeRoc(yEval, qEval),
    roc_classical_pca: computeRoc(yEval, pEval),
    histogram,
    threshold_curve,
    compounds,
    all_compounds: allCompounds,
    qasm_export: exportZzQasm(4, 1),
    formulas: [
      's_Q(x) = 1 - (1 / |S_safe|) Σ_{s∈S_safe} |⟨φ_ZZ(x)|φ_ZZ(s)⟩|²',
      'Classical Baseline (offline): diagonal z-score distance from safe centroid'
    ],
    attribution: 'Pure-JS One-Class 4Q ZZ Kernel ADMET detector vs classical distance baseline.',
    runtime_ms: Number((performance.now() - t0).toFixed(2))
  };
}

// ---------------------------------------------------------------------------
// Unified API Bridge (Tries FastAPI first, falls back seamlessly offline)
// ---------------------------------------------------------------------------

export const runReactionBarrierLab = (payload = {}) =>
  postJsonOrFallback('/api/chem-bio/reaction-barrier', payload, () => runReactionBarrierInBrowser(payload));

export const runNmrJCouplingLab = (payload = {}) =>
  postJsonOrFallback('/api/chem-bio/nmr-jcoupling', payload, () => runNmrJCouplingInBrowser(payload));

export const runQsarScreenLab = (payload = {}) =>
  postJsonOrFallback('/api/chem-bio/qsar-screen', payload, () => runQsarScreenInBrowser(payload));

export const runAdmetAnomalyLab = (payload = {}) =>
  postJsonOrFallback('/api/chem-bio/admet-anomaly', payload, () => runAdmetAnomalyInBrowser(payload));
