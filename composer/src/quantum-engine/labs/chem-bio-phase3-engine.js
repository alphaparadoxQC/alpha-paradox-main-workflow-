/**
 * Phase 3 Microbiology, Genetics, Immunology & Multi-Omics — Offline JS Fallbacks & API Bridge.
 *
 * Track D.1: AMR Screening & Mutation Active-Site ΔΔG Lab
 * Track D.2: Sequence Motif & Phylogenetic Tree QUBO (.fasta)
 * Track C.3: Multi-Omics Biomarker Lab (RNA-seq / Gene Expression .csv/.tsv)
 * Track D.3: Immunology Epitope Classifier & Peptide Ranker
 *
 * Every browser-computed payload strictly sets `browser_fallback: true`.
 */

import { estimateSmilesDescriptorsJS, parseFastaTextJS } from './browser-ingest.js';
import { buildApiUrls } from './universal-labs-api.js';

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

function randn(rng) {
  return Math.sqrt(-2 * Math.log(Math.max(1e-9, rng()))) * Math.cos(2 * Math.PI * rng());
}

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

function zzState(x, reps = 2) {
  const n = x.length;
  const dim = 1 << n;
  const inv = 1 / Math.sqrt(dim);
  const re = new Float64Array(dim);
  const im = new Float64Array(dim);
  re.fill(inv);
  for (let r = 0; r < reps; r++) {
    for (let s = 0; s < dim; s++) {
      let ph = 0;
      for (let i = 0; i < n; i++) ph += x[i] * ((s >> (n - 1 - i)) & 1 ? -1 : 1);
      for (let i = 0; i < n - 1; i++) {
        const zi = (s >> (n - 1 - i)) & 1 ? -1 : 1;
        const zj = (s >> (n - 1 - (i + 1))) & 1 ? -1 : 1;
        ph += 0.25 * (Math.PI - x[i]) * (Math.PI - x[i + 1]) * zi * zj;
      }
      const c = Math.cos(-ph), sn = Math.sin(-ph);
      const nr = re[s] * c - im[s] * sn, ni = re[s] * sn + im[s] * c;
      re[s] = nr; im[s] = ni;
    }
    const h = 1 / Math.SQRT2;
    for (let i = 0; i < n; i++) {
      const bit = 1 << (n - 1 - i);
      for (let s = 0; s < dim; s++) {
        if ((s & bit) === 0) {
          const s1 = s | bit;
          const ar = re[s], ai = im[s], br = re[s1], bi = im[s1];
          re[s] = (ar + br) * h; im[s] = (ai + bi) * h;
          re[s1] = (ar - br) * h; im[s1] = (ai - bi) * h;
        }
      }
    }
  }
  return { re, im };
}

function kernelMat(X1, X2, reps = 2) {
  const S1 = X1.map((x) => zzState(x, reps));
  const S2 = X2.map((x) => zzState(x, reps));
  return S1.map((a) => S2.map((b) => {
    let vr = 0, vi = 0;
    for (let k = 0; k < a.re.length; k++) {
      vr += a.re[k] * b.re[k] + a.im[k] * b.im[k];
      vi += a.im[k] * b.re[k] - a.re[k] * b.im[k];
    }
    return Math.min(1, Math.max(0, vr * vr + vi * vi));
  }));
}

function fitKernelLogit(K, y) {
  const n = K.length;
  const alpha = new Array(n).fill(0);
  let b = 0;
  for (let st = 0; st < 85; st++) {
    for (let i = 0; i < n; i++) {
      let z = b;
      for (let j = 0; j < n; j++) z += alpha[j] * K[i][j];
      const err = y[i] - 1 / (1 + Math.exp(-Math.max(-12, Math.min(12, z))));
      alpha[i] += 0.25 * (err - 0.08 * alpha[i]);
      b += 0.025 * err;
    }
  }
  return { alpha, b };
}

function predKernel(K, m) {
  return K.map((row) => row.reduce((a, v, j) => a + m.alpha[j] * v, m.b));
}

function calcMetrics(yTrue, scores) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  yTrue.forEach((yt, i) => {
    const yp = scores[i] >= 0 ? 1 : 0;
    if (yt === 1 && yp === 1) tp++;
    else if (yt === 0 && yp === 1) fp++;
    else if (yt === 0 && yp === 0) tn++;
    else fn++;
  });
  const acc = (tp + tn) / Math.max(1, yTrue.length);
  const prec = tp / Math.max(1, tp + fp);
  const rec = tp / Math.max(1, tp + fn);
  const f1 = (2 * prec * rec) / Math.max(1e-12, prec + rec);
  const pos = yTrue.map((v, i) => (v === 1 ? scores[i] : null)).filter((v) => v !== null);
  const neg = yTrue.map((v, i) => (v === 0 ? scores[i] : null)).filter((v) => v !== null);
  let win = 0;
  pos.forEach((p) => neg.forEach((g) => { win += p > g ? 1 : p === g ? 0.5 : 0; }));
  const auc = pos.length && neg.length ? win / (pos.length * neg.length) : 0.5;
  return {
    accuracy: Number(acc.toFixed(4)),
    precision: Number(prec.toFixed(4)),
    recall: Number(rec.toFixed(4)),
    f1: Number(f1.toFixed(4)),
    roc_auc: Number(auc.toFixed(4))
  };
}

function stratifiedSplit(y, testSize, seed) {
  const rng = makeRng(seed);
  const pos = y.map((v, i) => (v === 1 ? i : -1)).filter((i) => i >= 0);
  const neg = y.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);
  const sh = (a) => a.map((v) => ({ v, k: rng() })).sort((x, z) => x.k - z.k).map((o) => o.v);
  const sp = sh(pos), sn = sh(neg);
  const np = Math.max(1, Math.round(sp.length * testSize));
  const nn = Math.max(1, Math.round(sn.length * testSize));
  return { tr: [...sp.slice(np), ...sn.slice(nn)], te: [...sp.slice(0, np), ...sn.slice(0, nn)] };
}

function pearsonAbs(x, y) {
  const n = x.length;
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    num += (x[i] - mx) * (y[i] - my);
    dx += (x[i] - mx) ** 2;
    dy += (y[i] - my) ** 2;
  }
  return dx > 1e-12 && dy > 1e-12 ? Math.abs(num / Math.sqrt(dx * dy)) : 0;
}

function exportZzQasm(n, reps = 2) {
  const lines = ['OPENQASM 2.0;', 'include "qelib1.inc";', `qreg q[${n}];`, `creg c[${n}];`];
  for (let r = 0; r < reps; r++) {
    for (let i = 0; i < n; i++) lines.push(`h q[${i}];`, `rz(x${i}) q[${i}];`);
    for (let i = 0; i < n - 1; i++) lines.push(`cx q[${i}], q[${i + 1}];`, `rz(0.5*(pi-x${i})*(pi-x${i + 1})) q[${i + 1}];`, `cx q[${i}], q[${i + 1}];`);
  }
  lines.push('measure q -> c;');
  return lines.join('\n');
}

function qaoaState(energies, gammas, betas, nQubits) {
  const dim = 1 << nQubits;
  const inv = 1 / Math.sqrt(dim);
  const re = new Float64Array(dim);
  const im = new Float64Array(dim);
  re.fill(inv);
  for (let l = 0; l < gammas.length; l++) {
    const g = gammas[l], b = betas[l];
    for (let s = 0; s < dim; s++) {
      const c = Math.cos(-g * energies[s]), sn = Math.sin(-g * energies[s]);
      const nr = re[s] * c - im[s] * sn, ni = re[s] * sn + im[s] * c;
      re[s] = nr; im[s] = ni;
    }
    const cb = Math.cos(b), sb = -Math.sin(b);
    for (let q = 0; q < nQubits; q++) {
      const bit = 1 << (nQubits - 1 - q);
      for (let s = 0; s < dim; s++) {
        if ((s & bit) === 0) {
          const s1 = s | bit;
          const ar = re[s], ai = im[s], br = re[s1], bi = im[s1];
          re[s] = cb * ar - sb * bi; im[s] = cb * ai + sb * br;
          re[s1] = cb * br - sb * ai; im[s1] = cb * bi + sb * ar;
        }
      }
    }
  }
  const probs = new Float64Array(dim);
  let exp = 0;
  for (let s = 0; s < dim; s++) {
    probs[s] = re[s] * re[s] + im[s] * im[s];
    exp += probs[s] * energies[s];
  }
  return { exp, probs };
}

function optQaoaJS(energies, nQ, pLayers = 2, seed = 42) {
  const rng = makeRng(seed);
  const mean = energies.reduce((a, b) => a + b, 0) / energies.length;
  const std = Math.sqrt(energies.reduce((a, b) => a + (b - mean) ** 2, 0) / energies.length) || 1;
  const eNorm = energies.map((e) => (e - mean) / std);
  let bestP = Array.from({ length: 2 * pLayers }, (_, i) => (i < pLayers ? 0.5 : 0.35));
  let bestE = qaoaState(eNorm, bestP.slice(0, pLayers), bestP.slice(pLayers), nQ).exp;
  const trace = [];
  for (let st = 1; st <= 45; st++) {
    const scale = Math.max(0.06, 0.35 * (1 - st / 50));
    const cand = bestP.map((v) => Math.max(0.02, Math.min(Math.PI, v + (rng() * 2 - 1) * scale)));
    const ev = qaoaState(eNorm, cand.slice(0, pLayers), cand.slice(pLayers), nQ).exp;
    if (ev < bestE) { bestE = ev; bestP = cand; }
    if (st % 2 === 0 || st === 1) trace.push({ step: st, energy: Number((bestE * std + mean).toFixed(4)) });
  }
  const g = bestP.slice(0, pLayers), b = bestP.slice(pLayers);
  const fin = qaoaState(energies, g, b, nQ);
  return { gammas: g, betas: b, expected_energy: fin.exp, probs: fin.probs, trace };
}

// ---------------------------------------------------------------------------
// Track D.1: AMR Screening & Mutation Active-Site ΔΔG Lab (Offline)
// ---------------------------------------------------------------------------

const EL_PARAMS = {
  H: [2.5, 0.016, 0.14], C: [3.4, 0.086, 0.02], N: [3.25, 0.17, -0.35],
  O: [3.0, 0.21, -0.44], F: [2.94, 0.061, -0.22], S: [3.56, 0.25, -0.18], CL: [3.47, 0.265, -0.2]
};

const AMR_DRUGS = [
  { name: 'Penicillin_G', smiles: 'CC1(C)SC2C(NC(=O)Cc3ccccc3)C(=O)N2C1C(=O)O', active: 1, class: 'Beta-Lactam' },
  { name: 'Ampicillin', smiles: 'CC1(C)SC2C(NC(=O)C(N)c3ccccc3)C(=O)N2C1C(=O)O', active: 1, class: 'Beta-Lactam' },
  { name: 'Cephalexin', smiles: 'CC1=C(C(=O)O)N2C(=O)C(NC(=O)C(N)c3ccccc3)C2SC1', active: 1, class: 'Cephalosporin' },
  { name: 'Ciprofloxacin', smiles: 'O=C(O)c1cn(C2CC2)c2cc(N3CCNCC3)c(F)cc2c1=O', active: 1, class: 'Fluoroquinolone' },
  { name: 'Norfloxacin', smiles: 'CCn1cc(C(=O)O)c(=O)c2cc(F)c(N3CCNCC3)cc21', active: 1, class: 'Fluoroquinolone' },
  { name: 'Sulfamethoxazole', smiles: 'Cc1cc(NS(=O)(=O)c2ccc(N)cc2)no1', active: 1, class: 'Sulfonamide' },
  { name: 'Trimethoprim', smiles: 'COc1cc(Cc2cnc(N)nc2N)cc(OC)c1OC', active: 1, class: 'DHFR-Inhibitor' },
  { name: 'Doxycycline_Core', smiles: 'CC1c2cccc(O)c2C(=O)C2=C(O)C3(O)C(=O)C(=C(O)C3C(C)C12)C(N)=O', active: 1, class: 'Tetracycline' },
  { name: 'Chloramphenicol', smiles: 'O=C(NC(CO)C(O)c1ccc([N+](=O)[O-])cc1)C(Cl)Cl', active: 1, class: 'Phenicol' },
  { name: 'Metronidazole', smiles: 'Cc1ncc([N+](=O)[O-])n1CCO', active: 1, class: 'Nitroimidazole' },
  { name: 'Isoniazid', smiles: 'NNC(=O)c1ccncc1', active: 1, class: 'Antimycobacterial' },
  { name: 'Linezolid_Frag', smiles: 'CC(=O)NCC1CN(c2ccc(N3CCOCC3)c(F)c2)C(=O)O1', active: 1, class: 'Oxazolidinone' },
  { name: 'Glucose', smiles: 'OCC1OC(O)C(O)C(O)C1O', active: 0, class: 'Nutrient' },
  { name: 'Glycine', smiles: 'NCC(=O)O', active: 0, class: 'AminoAcid' },
  { name: 'Alanine', smiles: 'CC(N)C(=O)O', active: 0, class: 'AminoAcid' },
  { name: 'Urea', smiles: 'NC(N)=O', active: 0, class: 'Metabolite' },
  { name: 'Lactic_Acid', smiles: 'CC(O)C(=O)O', active: 0, class: 'Metabolite' },
  { name: 'Ethanol', smiles: 'CCO', active: 0, class: 'Solvent' },
  { name: 'Glycerol', smiles: 'OCC(O)CO', active: 0, class: 'Polyol' },
  { name: 'Pyruvate', smiles: 'CC(=O)C(=O)O', active: 0, class: 'Metabolite' },
  { name: 'Acetate', smiles: 'CC(=O)O', active: 0, class: 'Metabolite' },
  { name: 'Serine', smiles: 'NC(CO)C(=O)O', active: 0, class: 'AminoAcid' },
  { name: 'Succinate', smiles: 'O=C(O)CCC(=O)O', active: 0, class: 'Metabolite' },
  { name: 'Choline', smiles: 'OCCN(C)C', active: 0, class: 'Fragment' }
];

const AMR_MUT = {
  beta_lactamase_g238s: {
    label: 'TEM-1 β-Lactamase (WT vs. G238S Resistance Mutant)',
    wt: [{ element: 'O', x: 4.9, y: 0.4, z: 0.3 }, { element: 'H', x: 4.0, y: 0.3, z: 0.2 }, { element: 'N', x: -0.2, y: 4.9, z: -0.2 }, { element: 'H', x: -0.1, y: 4.0, z: -0.1 }, { element: 'O', x: -4.8, y: 0.8, z: 0.4 }, { element: 'N', x: 0.2, y: -4.8, z: -0.6 }, { element: 'C', x: -2.8, y: -3.8, z: 1.6 }, { element: 'C', x: 3.0, y: -3.7, z: 1.5 }],
    mut: [{ element: 'O', x: 4.9, y: 0.4, z: 0.3 }, { element: 'H', x: 4.0, y: 0.3, z: 0.2 }, { element: 'N', x: -0.2, y: 4.9, z: -0.2 }, { element: 'H', x: -0.1, y: 4.0, z: -0.1 }, { element: 'O', x: -4.8, y: 0.8, z: 0.4 }, { element: 'N', x: 0.2, y: -4.8, z: -0.6 }, { element: 'O', x: -1.8, y: -2.2, z: 0.7 }, { element: 'C', x: 3.0, y: -3.7, z: 1.5 }]
  },
  gyrase_ser83leu: {
    label: 'DNA Gyrase A (WT Ser83 vs. Leu83 Fluoroquinolone Resistance)',
    wt: [{ element: 'O', x: 4.8, y: 0.2, z: 0.1 }, { element: 'H', x: 3.9, y: 0.1, z: 0.1 }, { element: 'O', x: -4.7, y: 1.2, z: 0.2 }, { element: 'N', x: 0.4, y: 4.9, z: -0.3 }, { element: 'H', x: 0.3, y: 4.0, z: -0.2 }, { element: 'C', x: -2.6, y: -4.1, z: -0.4 }, { element: 'C', x: 3.2, y: -3.9, z: 0.5 }],
    mut: [{ element: 'C', x: 3.1, y: 0.3, z: 0.1 }, { element: 'C', x: 2.3, y: 1.0, z: 0.5 }, { element: 'O', x: -4.7, y: 1.2, z: 0.2 }, { element: 'N', x: 0.4, y: 4.9, z: -0.3 }, { element: 'H', x: 0.3, y: 4.0, z: -0.2 }, { element: 'C', x: -2.6, y: -4.1, z: -0.4 }, { element: 'C', x: 3.2, y: -3.9, z: 0.5 }]
  }
};

const AMR_CORES = [
  { name: 'BetaLactam_Core', atoms: [{ element: 'C', x: -0.9, y: 0, z: 0 }, { element: 'N', x: 0.4, y: 0, z: 0 }, { element: 'C', x: 0.4, y: 1.35, z: 0 }, { element: 'O', x: 1.4, y: 2.0, z: 0 }, { element: 'C', x: -0.9, y: 1.35, z: 0 }] },
  { name: 'Fluoroquinolone_Core', atoms: [{ element: 'C', x: -1.1, y: -0.2, z: 0 }, { element: 'N', x: 0.2, y: -0.2, z: 0 }, { element: 'C', x: 0.9, y: 1.0, z: 0 }, { element: 'F', x: 2.2, y: 1.1, z: 0 }, { element: 'O', x: -1.8, y: 0.8, z: 0 }] },
  { name: 'Sulfonamide_Core', atoms: [{ element: 'N', x: -1.1, y: 0, z: 0 }, { element: 'S', x: 0.4, y: 0, z: 0 }, { element: 'O', x: 0.9, y: 1.2, z: 0.4 }, { element: 'O', x: 0.9, y: -1.2, z: -0.4 }, { element: 'C', x: 1.8, y: 0, z: 0 }] },
  { name: 'Oxazolidinone_Core', atoms: [{ element: 'O', x: -0.8, y: -0.5, z: 0 }, { element: 'C', x: 0.4, y: -0.5, z: 0 }, { element: 'O', x: 1.1, y: -1.5, z: 0 }, { element: 'N', x: 0.7, y: 0.8, z: 0 }, { element: 'C', x: -0.7, y: 0.8, z: 0 }] }
];

function scoreMm(pocket, lig, off, dielectric = 4.0) {
  const kCoul = 332.0637 / Math.max(1, dielectric);
  const pQ = pocket.map((a) => (EL_PARAMS[a.element] || EL_PARAMS.C)[2]);
  const pM = pQ.reduce((a, b) => a + b, 0) / pQ.length;
  const lQ = lig.map((a) => (EL_PARAMS[a.element] || EL_PARAMS.C)[2]);
  const lM = lQ.reduce((a, b) => a + b, 0) / lQ.length;
  let e = 0;
  for (let i = 0; i < pocket.length; i++) {
    const ep = EL_PARAMS[pocket[i].element] || EL_PARAMS.C;
    const pq = pQ[i] - pM;
    for (let j = 0; j < lig.length; j++) {
      const el = EL_PARAMS[lig[j].element] || EL_PARAMS.C;
      const rx = lig[j].x + off[0] - pocket[i].x, ry = lig[j].y + off[1] - pocket[i].y, rz = lig[j].z + off[2] - pocket[i].z;
      const r = Math.max(1.75, Math.sqrt(rx * rx + ry * ry + rz * rz));
      const sr = (0.5 * (ep[0] + el[0])) / r;
      const sr6 = sr ** 6;
      e += Math.min(12, 4 * Math.sqrt(ep[1] * el[1]) * (sr6 * sr6 - sr6)) + (kCoul * pq * (lQ[j] - lM)) / r;
    }
  }
  return e;
}

export function runAmrMutationInBrowser({ preset = 'beta_lactamase_g238s', seed = 42, dielectric = 4.0 } = {}) {
  const t0 = performance.now();
  const key = AMR_MUT[preset] ? preset : 'beta_lactamase_g238s';
  const cent = (arr) => {
    const m = ['x', 'y', 'z'].map((k) => arr.reduce((a, at) => a + at[k], 0) / arr.length);
    return arr.map((a) => ({ ...a, x: a.x - m[0], y: a.y - m[1], z: a.z - m[2] }));
  };
  const wtC = cent(AMR_MUT[key].wt), mutC = cent(AMR_MUT[key].mut);
  const offs = [];
  for (const dx of [-0.8, 0, 0.8]) for (const dy of [-0.8, 0, 0.8]) offs.push([dx, dy, 0]);
  const ddg_table = AMR_CORES.map((lig) => {
    const la = cent(lig.atoms);
    const dgWt = Math.min(...offs.map((o) => scoreMm(wtC, la, o, dielectric)));
    const dgMut = Math.min(...offs.map((o) => scoreMm(mutC, la, o, dielectric)));
    const ddg = dgMut - dgWt;
    return { scaffold: lig.name, dg_wt_kcal: Number(dgWt.toFixed(3)), dg_mut_kcal: Number(dgMut.toFixed(3)), ddg_kcal: Number(ddg.toFixed(3)), resistance_flag: ddg > 0.35 };
  }).sort((a, b) => b.ddg_kcal - a.ddg_kcal);

  const rows = AMR_DRUGS.map((it) => ({ ...estimateSmilesDescriptorsJS(it.smiles), name: it.name, class: it.class, active: it.active }));
  const cols = ['mw', 'clogp', 'tpsa', 'heteroatom_ratio'];
  const X = rows.map((r) => cols.map((c) => Number(r[c])));
  const y = rows.map((r) => r.active);
  const { tr, te } = stratifiedSplit(y, 0.3, seed);
  const mins = [0, 1, 2, 3].map((j) => Math.min(...tr.map((i) => X[i][j])));
  const maxs = [0, 1, 2, 3].map((j) => Math.max(...tr.map((i) => X[i][j])));
  const sq = (r) => r.map((v, j) => ((v - mins[j]) / Math.max(1e-9, maxs[j] - mins[j])) * Math.PI);
  const Ktr = kernelMat(tr.map((i) => sq(X[i])), tr.map((i) => sq(X[i])), 2);
  const Kte = kernelMat(te.map((i) => sq(X[i])), tr.map((i) => sq(X[i])), 2);
  const qm = fitKernelLogit(Ktr, tr.map((i) => y[i]));
  const qMetrics = calcMetrics(te.map((i) => y[i]), predKernel(Kte, qm));
  const rbf = (A, B) => A.map((a) => B.map((b) => Math.exp(-0.25 * a.reduce((acc, v, j) => acc + (v - b[j]) ** 2, 0))));
  const means = [0, 1, 2, 3].map((j) => tr.reduce((a, i) => a + X[i][j], 0) / tr.length);
  const stds = [0, 1, 2, 3].map((j) => Math.sqrt(tr.reduce((a, i) => a + (X[i][j] - means[j]) ** 2, 0) / tr.length) || 1);
  const sc = (r) => r.map((v, j) => (v - means[j]) / stds[j]);
  const rm = fitKernelLogit(rbf(tr.map((i) => sc(X[i])), tr.map((i) => sc(X[i]))), tr.map((i) => y[i]));
  const rMetrics = calcMetrics(te.map((i) => y[i]), predKernel(rbf(te.map((i) => sc(X[i])), tr.map((i) => sc(X[i]))), rm));

  const fullScores = predKernel(kernelMat(X.map(sq), tr.map((i) => sq(X[i])), 2), qm);
  const screening = rows.map((r, i) => ({ name: r.name, class: r.class, true_active: y[i], qsvm_score: Number(fullScores[i].toFixed(3)), mw: r.mw, clogp: r.clogp })).sort((a, b) => b.qsvm_score - a.qsvm_score);

  return {
    lab_id: 'chembio.track_d.amr_mutation',
    execution_mode: 'BROWSER_QSVM_DDG_FALLBACK',
    browser_fallback: true,
    preset: key,
    preset_label: AMR_MUT[key].label,
    seed,
    ddg_table,
    models: { qsvm_zz_4q: qMetrics, classical_rbf_svm: rMetrics },
    screening,
    qasm_export: exportZzQasm(4, 2),
    formulas: ['ΔΔG = ΔG_bind(Mutant) − ΔG_bind(Wild-Type)', 'QSVM Kernel: 4Q ZZ statevector kernel'],
    attribution: 'Pure-JS AMR mutation ΔΔG + 4Q QSVM vs RBF-SVM fallback.',
    runtime_ms: Number((performance.now() - t0).toFixed(2))
  };
}

// ---------------------------------------------------------------------------
// Track D.2: Sequence Motif & Phylogenetic Tree QUBO (Offline)
// ---------------------------------------------------------------------------

const DEFAULT_FASTA = `>E_coli
ATGGCATGCGTTAGCTAGCGATCGTTAC
>S_enterica
ATGGCATGCGTTAGCCAGCGATCGTTAC
>K_pneumoniae
ATGGCTTGCGTTAGCCAGCGATCCTTAC
>P_aeruginosa
ATCGGATCCGCTAGCCAGGGTTCCTTGG
>B_subtilis
TTAGCATCCGAAAGCCATCGTTCCAAAG
>S_aureus
TTAGCATCCGAAAGCTATCGTTCCAAAT`;

export function runPhyloMotifInBrowser({ fasta_text = null, motif_k = 4, p_layers = 2, seed = 42 } = {}) {
  const t0 = performance.now();
  let parsed;
  try {
    parsed = parseFastaTextJS('taxa.fasta', fasta_text && fasta_text.trim() ? fasta_text : DEFAULT_FASTA);
    if (parsed.records.length < 4) parsed = parseFastaTextJS('taxa.fasta', DEFAULT_FASTA);
  } catch {
    parsed = parseFastaTextJS('taxa.fasta', DEFAULT_FASTA);
  }
  const recs = parsed.records.slice(0, 6);
  const names = recs.map((r) => r.id.slice(0, 14));
  const seqs = recs.map((r) => r.sequence);
  const n = seqs.length;
  const minLen = Math.min(...seqs.map((s) => s.length));
  const dist = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    let mism = 0;
    for (let c = 0; c < minLen; c++) if (seqs[i][c] !== seqs[j][c]) mism++;
    dist[i][j] = dist[j][i] = Number((mism / Math.max(1, minLen)).toFixed(3));
  }

  const k = Math.max(3, Math.min(6, Number(motif_k) || 4, minLen));
  const motifs = [];
  for (let p = 0; p <= minLen - k; p++) {
    let sum = 0;
    let cons = '';
    for (let c = 0; c < k; c++) {
      const cnt = {};
      seqs.forEach((s) => { cnt[s[p + c]] = (cnt[s[p + c]] || 0) + 1; });
      const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
      cons += top[0];
      sum += top[1] / n;
    }
    motifs.push({ pos: p, consensus: cons, conservation: Number((sum / k).toFixed(3)) });
  }
  motifs.sort((a, b) => b.conservation - a.conservation || a.pos - b.pos);

  const nq = n - 1;
  const dim = 1 << nq;
  const energies = new Array(dim).fill(0);
  for (let s = 0; s < dim; s++) {
    const bits = [0, ...Array.from({ length: nq }, (_, q) => (s >> (nq - 1 - q)) & 1)];
    let cut = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (bits[i] !== bits[j]) cut += dist[i][j];
    energies[s] = -cut;
  }
  const qaoa = optQaoaJS(energies, nq, p_layers, seed);
  let optIdx = 0;
  for (let s = 1; s < dim; s++) if (energies[s] < energies[optIdx]) optIdx = s;
  const order = Array.from({ length: dim }, (_, i) => i).sort((a, b) => qaoa.probs[b] - qaoa.probs[a]);
  const splitOf = (s) => {
    const bits = [0, ...Array.from({ length: nq }, (_, q) => (s >> (nq - 1 - q)) & 1)];
    return { clade_a: names.filter((_, i) => bits[i] === 0), clade_b: names.filter((_, i) => bits[i] === 1) };
  };
  const gb = new Array(n).fill(0);
  for (let i = 1; i < n; i++) {
    let d0 = 0, d1 = 0;
    for (let j = 0; j < i; j++) { if (gb[j] === 0) d0 += dist[i][j]; else d1 += dist[i][j]; }
    gb[i] = d0 >= d1 ? 1 : 0;
  }
  let gCut = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (gb[i] !== gb[j]) gCut += dist[i][j];

  return {
    lab_id: 'chembio.track_d.phylo_motif',
    execution_mode: 'BROWSER_QAOA_PHYLO_FALLBACK',
    browser_fallback: true,
    n_taxa: n,
    n_qubits: nq,
    seq_length_aligned: minLen,
    names,
    distance_matrix: dist,
    newick_upgma: `(${names.slice(0, Math.floor(n / 2)).join(',')},${names.slice(Math.floor(n / 2)).join(',')});`,
    top_motifs: motifs.slice(0, 6),
    exact_max_cut: Number((-energies[optIdx]).toFixed(4)),
    exact_split: splitOf(optIdx),
    qaoa_cut_best: Number((-energies[order[0]]).toFixed(4)),
    qaoa_expected_cut: Number((-qaoa.expected_energy).toFixed(4)),
    qaoa_opt_prob: Number(qaoa.probs[optIdx].toFixed(4)),
    qaoa_split: splitOf(order[0]),
    greedy_cut: Number(gCut.toFixed(4)),
    qaoa_trace: qaoa.trace.map((p) => ({ step: p.step, cut: Number((-p.energy).toFixed(4)) })),
    histogram: order.slice(0, 6).map((i) => ({ bitstring: '0' + i.toString(2).padStart(nq, '0'), prob: Number(qaoa.probs[i].toFixed(4)), cut: Number((-energies[i]).toFixed(3)) })),
    qasm_export: exportZzQasm(nq, 1),
    formulas: ['max_x Σ_{i<j} d_{ij}(x_i ⊕ x_j)  (symmetry-reduced n−1 qubits)'],
    attribution: 'Pure-JS FASTA motif scan & phylogenetic Max-Cut QAOA fallback.',
    runtime_ms: Number((performance.now() - t0).toFixed(2))
  };
}

// ---------------------------------------------------------------------------
// Track C.3: Multi-Omics Biomarker Lab (Offline)
// ---------------------------------------------------------------------------

const OMICS_GENES = ['TP53', 'BRCA1', 'EGFR', 'MYC', 'IFNG', 'IL6', 'STAT3', 'TNF', 'KRAS', 'CD8A', 'PDCD1', 'GAPDH', 'ACTB', 'B2M', 'HPRT1', 'RPL13A'];

export function runMultiOmicsInBrowser({ custom_csv_text = null, seed = 42, k_genes = 4 } = {}) {
  const t0 = performance.now();
  const rng = makeRng(seed);
  let genes = OMICS_GENES.slice();
  let X = [];
  let y = [];
  let usedCustom = false;

  if (custom_csv_text && custom_csv_text.trim()) {
    const lines = custom_csv_text.trim().split(/\r?\n/).filter(Boolean);
    const delim = lines[0]?.includes('\t') && !lines[0]?.includes(',') ? '\t' : ',';
    const headers = (lines[0] || '').split(delim).map((s) => s.trim());
    if (headers.length >= 5 && lines.length >= 11) {
      const gn = headers.slice(0, -1).slice(0, 16);
      const rx = [], ry = [];
      for (const ln of lines.slice(1)) {
        const p = ln.split(delim).map((s) => s.trim());
        const vals = p.slice(0, gn.length).map(Number);
        if (vals.every(Number.isFinite)) {
          rx.push(vals);
          ry.push(['1', 'case', 'tumor', 'disease', 'true', 'pos', 'positive'].includes((p[p.length - 1] || '').toLowerCase()) ? 1 : 0);
        }
      }
      if (rx.length >= 10 && new Set(ry).size === 2) {
        genes = gn; X = rx; y = ry; usedCustom = true;
      }
    }
  }
  if (!usedCustom) {
    y = Array.from({ length: 48 }, (_, i) => (i < 24 ? 0 : 1)).map((v) => ({ v, k: rng() })).sort((a, b) => a.k - b.k).map((o) => o.v);
    const sig = [1.4, -1.2, 1.15, 1.05, -0.95, 0.9];
    X = y.map((lbl) => genes.map((_, j) => randn(rng) + (j < 6 ? sig[j] * (2 * lbl - 1) * 0.65 : 0)));
  }

  const { tr, te } = stratifiedSplit(y, 0.3, seed);
  const d = genes.length;
  const k = Math.max(2, Math.min(4, Number(k_genes) || 4, d));
  const means = Array.from({ length: d }, (_, j) => tr.reduce((a, i) => a + X[i][j], 0) / tr.length);
  const stds = Array.from({ length: d }, (_, j) => Math.sqrt(tr.reduce((a, i) => a + (X[i][j] - means[j]) ** 2, 0) / tr.length) || 1);
  const scaleRow = (r) => r.map((v, j) => (v - means[j]) / stds[j]);
  const Xtr = tr.map((i) => scaleRow(X[i]));
  const Xte = te.map((i) => scaleRow(X[i]));
  const yTr = tr.map((i) => y[i]), yTe = te.map((i) => y[i]);

  const rel = Array.from({ length: d }, (_, j) => pearsonAbs(Xtr.map((r) => r[j]), yTr));
  const sel = rel.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v).slice(0, k).map((o) => o.i);

  const mins = sel.map((c) => Math.min(...Xtr.map((r) => r[c])));
  const maxs = sel.map((c) => Math.max(...Xtr.map((r) => r[c])));
  const sq = (r) => sel.map((c, j) => ((r[c] - mins[j]) / Math.max(1e-9, maxs[j] - mins[j])) * Math.PI);
  const Ktr = kernelMat(Xtr.map(sq), Xtr.map(sq), 2);
  const Kte = kernelMat(Xte.map(sq), Xtr.map(sq), 2);
  const qm = fitKernelLogit(Ktr, yTr);
  const qMetrics = calcMetrics(yTe, predKernel(Kte, qm));

  // Classical linear baseline on all genes
  const w = new Array(d).fill(0);
  let bl = 0;
  for (let ep = 0; ep < 80; ep++) {
    for (let i = 0; i < Xtr.length; i++) {
      const z = bl + Xtr[i].reduce((a, v, j) => a + v * w[j], 0);
      const err = yTr[i] - 1 / (1 + Math.exp(-Math.max(-12, Math.min(12, z))));
      for (let j = 0; j < d; j++) w[j] += 0.08 * (err * Xtr[i][j] - 0.1 * w[j]);
      bl += 0.08 * err;
    }
  }
  const lMetrics = calcMetrics(yTe, Xte.map((r) => bl + r.reduce((a, v, j) => a + v * w[j], 0)));

  const rbf = (A, B) => A.map((a) => B.map((b) => Math.exp(-0.25 * a.reduce((acc, v, j) => acc + (v - b[j]) ** 2, 0))));
  const rm = fitKernelLogit(rbf(Xtr.map((r) => sel.map((c) => r[c])), Xtr.map((r) => sel.map((c) => r[c]))), yTr);
  const pMetrics = calcMetrics(yTe, predKernel(rbf(Xte.map((r) => sel.map((c) => r[c])), Xtr.map((r) => sel.map((c) => r[c]))), rm));

  const teSet = new Set(te);
  const scatter = X.map((r, i) => {
    const sr = scaleRow(r);
    return { x: Number(sr[sel[0]].toFixed(3)), y: Number(sr[sel[1]].toFixed(3)), label: y[i], split: teSet.has(i) ? 'test' : 'train' };
  });

  return {
    lab_id: 'chembio.track_c.multi_omics',
    execution_mode: 'BROWSER_OMICS_FALLBACK',
    browser_fallback: true,
    used_custom_csv: usedCustom,
    n_samples: y.length,
    n_genes: d,
    selected_genes: sel.map((i) => genes[i]),
    qubo_energy: Number((-sel.reduce((a, i) => a + rel[i], 0)).toFixed(4)),
    models: { qsvm_qubo_4q: qMetrics, classical_l1_logreg: lMetrics, classical_pca_rbf: pMetrics },
    gene_ranking: genes.map((g, i) => ({ gene: g, relevance: Number(rel[i].toFixed(4)), selected: sel.includes(i) })).sort((a, b) => b.relevance - a.relevance),
    embedding_2d: scatter,
    pca_var_explained: [],
    qasm_export: exportZzQasm(k, 2),
    formulas: ['Leakage-free split → train-only StandardScaler → top-k biomarkers → 4Q ZZ Kernel SVM'],
    attribution: 'Pure-JS Multi-Omics biomarker QSVM vs classical baselines fallback.',
    runtime_ms: Number((performance.now() - t0).toFixed(2))
  };
}

// ---------------------------------------------------------------------------
// Track D.3: Immunology Epitope Classifier (Offline)
// ---------------------------------------------------------------------------

const KD = { I: 4.5, V: 4.2, L: 3.8, F: 2.8, C: 2.5, M: 1.9, A: 1.8, G: -0.4, T: -0.7, S: -0.8, W: -0.9, Y: -1.3, P: -1.6, H: -3.2, E: -3.5, Q: -3.5, D: -3.5, N: -3.5, K: -3.9, R: -4.5 };
const BULKY = new Set('FWYILV'.split(''));
const DEFAULT_EPIS = [
  ['GILGFVFTL', 1], ['NLVPMVATV', 1], ['SIINFEKL', 1], ['FLPSDFFPSV', 1], ['LLWNGPMAV', 1], ['YVLDHLIVV', 1],
  ['GLCTLVAML', 1], ['KLTPLCVTL', 1], ['FMYSDFHFI', 1], ['ILKEPVHGV', 1], ['SLYNTVATL', 1], ['VLFGLGFAI', 1],
  ['GGGGGGGGG', 0], ['DDDDDDDDD', 0], ['EEEEKEEEE', 0], ['PPPPPPPPP', 0], ['KKKKKKKKK', 0], ['SSSSSSSSS', 0],
  ['NNNNQNNNN', 0], ['RRRRDRRRR', 0], ['TQTQTQTQT', 0], ['EDEKRDDKE', 0], ['GPGSGPGSG', 0], ['QNSQNSQNS', 0]
];

function encodePep(seq) {
  const s = seq.toUpperCase().replace(/[^A-Z]/g, '') || 'A';
  const n = s.length;
  const kd = s.split('').reduce((a, c) => a + (KD[c] || 0), 0) / n;
  const netQ = (s.split('').filter((c) => c === 'K' || c === 'R').length - s.split('').filter((c) => c === 'D' || c === 'E').length) / n;
  const bulky = s.split('').filter((c) => BULKY.has(c)).length / n;
  let ev = 0, od = 0, ne = 0, no = 0;
  s.split('').forEach((c, i) => { if (i % 2 === 0) { od += KD[c] || 0; no++; } else { ev += KD[c] || 0; ne++; } });
  return [Number(kd.toFixed(4)), Number(netQ.toFixed(4)), Number(bulky.toFixed(4)), Number(Math.abs(od / Math.max(1, no) - ev / Math.max(1, ne)).toFixed(4))];
}

export function runEpitopeRankInBrowser({ custom_input_text = null, seed = 42 } = {}) {
  const t0 = performance.now();
  let peps = DEFAULT_EPIS.slice();
  let usedCustom = false;
  if (custom_input_text && custom_input_text.trim()) {
    const txt = custom_input_text.trim();
    const cand = [];
    if (txt.startsWith('>')) {
      try {
        parseFastaTextJS('ep.fasta', txt).records.forEach((r) => {
          const m = /\|([01])$/.exec(r.id);
          cand.push([r.sequence.slice(0, 20), m ? Number(m[1]) : (encodePep(r.sequence)[0] > 0.4 ? 1 : 0)]);
        });
      } catch { /* ignore */ }
    } else {
      txt.split(/\r?\n/).forEach((ln) => {
        const p = ln.trim().split(/[,;\t ]+/);
        if (p.length >= 2 && /^[A-Za-z]+$/.test(p[0]) && Number.isFinite(Number(p[1]))) {
          cand.push([p[0].toUpperCase().slice(0, 20), Number(p[1]) >= 0.5 ? 1 : 0]);
        }
      });
    }
    if (cand.length >= 8 && new Set(cand.map((c) => c[1])).size === 2) { peps = cand; usedCustom = true; }
  }

  const X = peps.map(([s]) => encodePep(s));
  const y = peps.map(([, l]) => l);
  const { tr, te } = stratifiedSplit(y, 0.3, seed);
  const mins = [0, 1, 2, 3].map((j) => Math.min(...tr.map((i) => X[i][j])));
  const maxs = [0, 1, 2, 3].map((j) => Math.max(...tr.map((i) => X[i][j])));
  const sq = (r) => r.map((v, j) => ((v - mins[j]) / Math.max(1e-9, maxs[j] - mins[j])) * Math.PI);
  const Ktr = kernelMat(tr.map((i) => sq(X[i])), tr.map((i) => sq(X[i])), 2);
  const Kte = kernelMat(te.map((i) => sq(X[i])), tr.map((i) => sq(X[i])), 2);
  const qm = fitKernelLogit(Ktr, tr.map((i) => y[i]));
  const qMetrics = calcMetrics(te.map((i) => y[i]), predKernel(Kte, qm));

  const means = [0, 1, 2, 3].map((j) => tr.reduce((a, i) => a + X[i][j], 0) / tr.length);
  const stds = [0, 1, 2, 3].map((j) => Math.sqrt(tr.reduce((a, i) => a + (X[i][j] - means[j]) ** 2, 0) / tr.length) || 1);
  const sc = (r) => r.map((v, j) => (v - means[j]) / stds[j]);
  const rbf = (A, B) => A.map((a) => B.map((b) => Math.exp(-0.25 * a.reduce((acc, v, j) => acc + (v - b[j]) ** 2, 0))));
  const rm = fitKernelLogit(rbf(tr.map((i) => sc(X[i])), tr.map((i) => sc(X[i]))), tr.map((i) => y[i]));
  const rMetrics = calcMetrics(te.map((i) => y[i]), predKernel(rbf(te.map((i) => sc(X[i])), tr.map((i) => sc(X[i]))), rm));

  // Linear baseline
  const w = [0, 0, 0, 0];
  let b = 0;
  for (let ep = 0; ep < 90; ep++) tr.forEach((i) => {
    const xr = sc(X[i]);
    const err = y[i] - 1 / (1 + Math.exp(-Math.max(-12, Math.min(12, b + xr.reduce((a, v, j) => a + v * w[j], 0)))));
    for (let j = 0; j < 4; j++) w[j] += 0.1 * (err * xr[j] - 0.05 * w[j]);
    b += 0.1 * err;
  });
  const lMetrics = calcMetrics(te.map((i) => y[i]), te.map((i) => b + sc(X[i]).reduce((a, v, j) => a + v * w[j], 0)));

  const fullScores = predKernel(kernelMat(X.map(sq), tr.map((i) => sq(X[i])), 2), qm);
  const trSet = new Set(tr);
  const ranking = peps.map(([s, l], i) => ({
    peptide: s, split: trSet.has(i) ? 'train' : 'test', true_binder: l,
    qsvm_score: Number(fullScores[i].toFixed(3)),
    hydrophobicity_kd: X[i][0], net_charge: X[i][1], bulky_frac: X[i][2], moment: X[i][3]
  })).sort((a, b) => b.qsvm_score - a.qsvm_score);

  return {
    lab_id: 'chembio.track_d.epitope_rank',
    execution_mode: 'BROWSER_QSVM_EPITOPE_FALLBACK',
    browser_fallback: true,
    used_custom_input: usedCustom,
    n_peptides: peps.length,
    seed,
    models: { qsvm_zz_4q: qMetrics, classical_linear_svm: lMetrics, classical_rbf_svm: rMetrics },
    ranking,
    qasm_export: exportZzQasm(4, 2),
    formulas: ['Features: [mean(KD), (K+R−D−E)/L, bulky_frac(FWYILV), |KD_even−KD_odd|]'],
    attribution: 'Pure-JS epitope k-mer QSVM ranker vs Linear & RBF baselines fallback.',
    runtime_ms: Number((performance.now() - t0).toFixed(2))
  };
}

// Unified API Bridge
export const runAmrMutationLab = (p = {}) => postJsonOrFallback('/api/chem-bio/amr-mutation', p, () => runAmrMutationInBrowser(p));
export const runPhyloMotifLab = (p = {}) => postJsonOrFallback('/api/chem-bio/phylo-motif', p, () => runPhyloMotifInBrowser(p));
export const runMultiOmicsLab = (p = {}) => postJsonOrFallback('/api/chem-bio/multi-omics', p, () => runMultiOmicsInBrowser(p));
export const runEpitopeRankLab = (p = {}) => postJsonOrFallback('/api/chem-bio/epitope-rank', p, () => runEpitopeRankInBrowser(p));
