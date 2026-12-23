/**
 * Phase 2 Structural Biology, Pharma Docking & Bioprocess Optimization — Offline JS Fallback & API Bridge.
 *
 * Track B.3: Hybrid QM/MM Pocket Docking Ranker (LJ 12-6 + Screened Coulomb + polarization proxy)
 * Track C.1: Quantum Protein Folding (2D HP / Miyazawa-Jernigan Lattice QUBO via QAOA vs Exact & SA)
 * Track C.2: Bioprocess / Fermentation Yield Optimizer (6-Qubit QAOA vs Exhaustive Grid & Greedy)
 *
 * Every browser-computed payload strictly sets `browser_fallback: true`.
 */

import { parseFastaTextJS } from './browser-ingest.js';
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
      if (res.ok && ct.includes('application/json')) return await res.json();
    } catch {
      // fall through
    }
  }
  return fallbackFn();
}

function qaoaState(energies, gammas, betas, nQubits) {
  const dim = 1 << nQubits;
  const inv = 1 / Math.sqrt(dim);
  const re = new Float64Array(dim);
  const im = new Float64Array(dim);
  re.fill(inv);
  for (let l = 0; l < gammas.length; l++) {
    const g = gammas[l];
    const b = betas[l];
    for (let s = 0; s < dim; s++) {
      const ang = -g * energies[s];
      const c = Math.cos(ang), sn = Math.sin(ang);
      const nr = re[s] * c - im[s] * sn;
      const ni = re[s] * sn + im[s] * c;
      re[s] = nr;
      im[s] = ni;
    }
    const cb = Math.cos(b), sb = -Math.sin(b);
    for (let q = 0; q < nQubits; q++) {
      const bit = 1 << (nQubits - 1 - q);
      for (let s = 0; s < dim; s++) {
        if ((s & bit) === 0) {
          const s1 = s | bit;
          const ar = re[s], ai = im[s], br = re[s1], bi = im[s1];
          // (cb*ar - sb*bi) + i*(cb*ai + sb*br)
          re[s] = cb * ar - sb * bi;
          im[s] = cb * ai + sb * br;
          re[s1] = cb * br - sb * ai;
          im[s1] = cb * bi + sb * ar;
        }
      }
    }
  }
  const probs = new Float64Array(dim);
  let sum = 0;
  for (let s = 0; s < dim; s++) {
    probs[s] = re[s] * re[s] + im[s] * im[s];
    sum += probs[s];
  }
  let exp = 0;
  for (let s = 0; s < dim; s++) {
    probs[s] /= Math.max(1e-15, sum);
    exp += probs[s] * energies[s];
  }
  return { exp, probs };
}

function optimizeQaoaJS(energies, nQubits, pLayers = 2, maxSteps = 45, seed = 42) {
  const rng = makeRng(seed);
  const mean = energies.reduce((a, b) => a + b, 0) / energies.length;
  const std = Math.sqrt(energies.reduce((a, b) => a + (b - mean) ** 2, 0) / energies.length) || 1;
  const eNorm = energies.map((e) => (e - mean) / std);

  let params = Array.from({ length: 2 * pLayers }, (_, i) => (i < pLayers ? 0.35 + 0.3 * rng() : 0.25 + 0.3 * rng()));
  let bestP = params.slice();
  let bestE = qaoaState(eNorm, params.slice(0, pLayers), params.slice(pLayers), nQubits).exp;
  const trace = [];
  const steps = Math.max(20, Math.min(70, maxSteps));

  // Lightweight coordinate + random perturbation search (fast & reliable in browser)
  for (let st = 1; st <= steps; st++) {
    const scale = Math.max(0.06, 0.38 * (1 - st / (steps + 5)));
    const cand = bestP.map((v) => Math.max(0.02, Math.min(Math.PI, v + (rng() * 2 - 1) * scale)));
    const ev = qaoaState(eNorm, cand.slice(0, pLayers), cand.slice(pLayers), nQubits).exp;
    if (ev < bestE) {
      bestE = ev;
      bestP = cand;
    }
    if (st % 2 === 0 || st === 1) {
      trace.push({ step: st, energy: Number((bestE * std + mean).toFixed(4)) });
    }
  }
  const gammas = bestP.slice(0, pLayers);
  const betas = bestP.slice(pLayers);
  const fin = qaoaState(energies, gammas, betas, nQubits);
  return {
    gammas: gammas.map((v) => Number(v.toFixed(4))),
    betas: betas.map((v) => Number(v.toFixed(4))),
    expected_energy: Number(fin.exp.toFixed(4)),
    probs: fin.probs,
    trace
  };
}

function exportQaoaQasm(n, gammas, betas, comment) {
  const lines = ['OPENQASM 2.0;', 'include "qelib1.inc";', `qreg q[${n}];`, `creg c[${n}];`, `// ${comment}`];
  for (let i = 0; i < n; i++) lines.push(`h q[${i}];`);
  gammas.forEach((g, idx) => {
    const b = betas[idx] ?? 0.3;
    lines.push(`// Layer ${idx + 1}: gamma=${g}, beta=${b}`);
    for (let i = 0; i < n; i++) lines.push(`rz(${(2 * g).toFixed(4)}) q[${i}];`);
    for (let i = 0; i < n - 1; i++) lines.push(`cx q[${i}], q[${i + 1}];`, `rz(${g.toFixed(4)}) q[${i + 1}];`, `cx q[${i}], q[${i + 1}];`);
    for (let i = 0; i < n; i++) lines.push(`rx(${(2 * b).toFixed(4)}) q[${i}];`);
  });
  lines.push('measure q -> c;');
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Track B.3: Hybrid QM/MM Pocket Docking Ranker (Offline)
// ---------------------------------------------------------------------------

const EL_PARAMS = {
  H: [2.5, 0.016, 0.14, 0.4],
  C: [3.4, 0.086, 0.02, 1.76],
  N: [3.25, 0.17, -0.35, 1.1],
  O: [3.0, 0.21, -0.44, 0.8],
  F: [2.94, 0.061, -0.22, 0.56],
  S: [3.56, 0.25, -0.18, 2.9],
  CL: [3.47, 0.265, -0.2, 2.18],
  P: [3.74, 0.2, 0.28, 3.63]
};

const POCKETS = {
  serine_protease: {
    label: 'Serine Protease Oxyanion Pocket (Ser-His-Asp)',
    atoms: [
      { element: 'O', x: 5.0, y: 0.4, z: 0.3, res: 'SER195' },
      { element: 'H', x: 4.1, y: 0.3, z: 0.2, res: 'SER195' },
      { element: 'N', x: 0.2, y: 5.1, z: -0.2, res: 'HIS57' },
      { element: 'H', x: 0.1, y: 4.2, z: -0.1, res: 'HIS57' },
      { element: 'O', x: -4.9, y: 1.0, z: 0.4, res: 'ASP102' },
      { element: 'H', x: -3.9, y: 0.8, z: 0.2, res: 'GLY193' },
      { element: 'C', x: -3.4, y: -4.0, z: -0.9, res: 'VAL213' },
      { element: 'C', x: 3.0, y: -4.1, z: -0.7, res: 'TRP215' },
      { element: 'N', x: 0.3, y: 0.1, z: 4.4, res: 'GLY193' },
      { element: 'H', x: 0.2, y: 0.1, z: 3.5, res: 'GLY193' }
    ]
  },
  kinase_hinge: {
    label: 'ATP Kinase Hinge Pocket (Glu-Asp-Lys)',
    atoms: [
      { element: 'O', x: 5.0, y: 1.4, z: 0.0, res: 'GLU81' },
      { element: 'H', x: 4.1, y: 1.1, z: 0.0, res: 'GLU81' },
      { element: 'N', x: 4.5, y: -2.4, z: 0.2, res: 'CYS83' },
      { element: 'O', x: -5.0, y: -0.8, z: 0.4, res: 'ASP145' },
      { element: 'N', x: -3.3, y: 4.2, z: -0.3, res: 'LYS33' },
      { element: 'H', x: -2.7, y: 3.5, z: -0.2, res: 'LYS33' },
      { element: 'C', x: 0.2, y: 4.7, z: -1.2, res: 'VAL18' },
      { element: 'C', x: 0.2, y: -4.6, z: -1.0, res: 'LEU134' },
      { element: 'C', x: -0.2, y: 0.0, z: 4.5, res: 'ALA31' },
      { element: 'S', x: 2.4, y: 3.8, z: 2.2, res: 'MET80' }
    ]
  }
};

const DEFAULT_LIGS = [
  { name: 'Catechol_Lead', atoms: [{ element: 'C', x: 0, y: 0, z: 0 }, { element: 'C', x: 1.38, y: 0, z: 0 }, { element: 'O', x: 2.05, y: 1.15, z: 0 }, { element: 'O', x: -0.7, y: 1.15, z: 0 }, { element: 'H', x: 1.45, y: 1.9, z: 0 }, { element: 'H', x: -1.6, y: 0.9, z: 0 }] },
  { name: 'Benzamide_Frag', atoms: [{ element: 'C', x: -1.2, y: 0, z: 0 }, { element: 'C', x: 0.2, y: 0, z: 0 }, { element: 'C', x: 1.6, y: 0, z: 0 }, { element: 'O', x: 2.2, y: 1.1, z: 0 }, { element: 'N', x: 2.2, y: -1.2, z: 0 }, { element: 'H', x: 3.2, y: -1.1, z: 0 }] },
  { name: 'Aspirin_Core', atoms: [{ element: 'C', x: -1.1, y: -0.2, z: 0 }, { element: 'C', x: 0.3, y: -0.2, z: 0 }, { element: 'O', x: 0.9, y: 1.0, z: 0.1 }, { element: 'C', x: 1.0, y: -1.4, z: 0 }, { element: 'O', x: 2.25, y: -1.4, z: 0 }, { element: 'O', x: 0.3, y: -2.55, z: 0.1 }] },
  { name: 'Fluoro_Aniline', atoms: [{ element: 'C', x: 0, y: 0, z: 0 }, { element: 'C', x: 1.38, y: 0, z: 0 }, { element: 'F', x: 2.05, y: 1.15, z: 0 }, { element: 'N', x: -0.75, y: -1.15, z: 0 }, { element: 'H', x: -1.7, y: -1.0, z: 0 }] },
  { name: 'Thio_Fragment', atoms: [{ element: 'C', x: 0, y: 0, z: 0 }, { element: 'S', x: 1.75, y: 0.2, z: 0 }, { element: 'C', x: -0.9, y: 1.15, z: 0 }, { element: 'N', x: -0.4, y: -1.2, z: 0 }] },
  { name: 'Methane_Decoy', atoms: [{ element: 'C', x: 0, y: 0, z: 0 }, { element: 'H', x: 0.63, y: 0.63, z: 0.63 }, { element: 'H', x: -0.63, y: -0.63, z: 0.63 }, { element: 'H', x: -0.63, y: 0.63, z: -0.63 }, { element: 'H', x: 0.63, y: -0.63, z: -0.63 }] }
];

function parseAtomsJS(filename, text) {
  const ext = (filename || '').toLowerCase().split('.').pop();
  const atoms = [];
  const lines = String(text || '').split(/\r?\n/);
  if (ext === 'pdb') {
    for (const ln of lines) {
      if (ln.startsWith('ATOM  ') || ln.startsWith('HETATM')) {
        const x = Number(ln.slice(30, 38).trim());
        const y = Number(ln.slice(38, 46).trim());
        const z = Number(ln.slice(46, 54).trim());
        const el = (ln.slice(76, 78).trim() || ln.slice(12, 16).trim()[0] || 'C').toUpperCase();
        if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) atoms.push({ element: el, x, y, z });
      }
    }
  } else if (ext === 'mol' || ext === 'sdf') {
    if (lines.length >= 5) {
      const nA = parseInt(lines[3].slice(0, 3).trim(), 10) || 0;
      for (const ln of lines.slice(4, 4 + nA)) {
        const p = ln.trim().split(/\s+/);
        if (p.length >= 4) atoms.push({ element: p[3].toUpperCase(), x: Number(p[0]), y: Number(p[1]), z: Number(p[2]) });
      }
    }
  } else {
    const start = lines[0] && /^\d+$/.test(lines[0].trim()) ? 2 : 0;
    for (const ln of lines.slice(start)) {
      const p = ln.trim().split(/\s+/);
      if (p.length >= 4 && Number.isFinite(Number(p[1]))) {
        atoms.push({ element: p[0].toUpperCase(), x: Number(p[1]), y: Number(p[2]), z: Number(p[3]) });
      }
    }
  }
  return atoms;
}

export function runQmmmDockingInBrowser({
  pocket_preset = 'serine_protease',
  custom_pdb_text = null,
  custom_ligand_text = null,
  custom_ligand_filename = 'uploaded_ligand.xyz',
  dielectric = 4.0,
  qm_weight = 1.0
} = {}) {
  const t0 = performance.now();
  const key = POCKETS[pocket_preset] ? pocket_preset : 'serine_protease';
  let pocketAtoms = POCKETS[key].atoms;
  let pocketLabel = POCKETS[key].label;
  let usedCustomPdb = false;
  if (custom_pdb_text && custom_pdb_text.trim()) {
    const parsed = parseAtomsJS('pocket.pdb', custom_pdb_text);
    if (parsed.length >= 3) {
      pocketAtoms = parsed.slice(0, 36);
      pocketLabel = 'Uploaded PDB Pocket';
      usedCustomPdb = true;
    }
  }
  const pc = [0, 1, 2].map((k) => pocketAtoms.reduce((a, at) => a + [at.x, at.y, at.z][k], 0) / pocketAtoms.length);
  const pocketCentered = pocketAtoms.map((a) => ({ ...a, x: Number((a.x - pc[0]).toFixed(3)), y: Number((a.y - pc[1]).toFixed(3)), z: Number((a.z - pc[2]).toFixed(3)) }));

  let ligands = DEFAULT_LIGS.slice();
  let usedCustomLig = false;
  if (custom_ligand_text && custom_ligand_text.trim()) {
    const parsed = parseAtomsJS(custom_ligand_filename, custom_ligand_text);
    if (parsed.length >= 1) {
      const lc = [0, 1, 2].map((k) => parsed.reduce((a, at) => a + [at.x, at.y, at.z][k], 0) / parsed.length);
      ligands = [{ name: 'Uploaded_Ligand', atoms: parsed.slice(0, 18).map((a) => ({ ...a, x: a.x - lc[0], y: a.y - lc[1], z: a.z - lc[2] })) }, ...ligands];
      usedCustomLig = true;
    }
  }

  const offsets = [];
  for (const dx of [-0.9, 0, 0.9]) for (const dy of [-0.9, 0, 0.9]) for (const dz of [-0.6, 0.6]) offsets.push([dx, dy, dz]);
  const kCoul = 332.0637 / Math.max(1, dielectric);

  const ranked = ligands.map((lig) => {
    const lc = [0, 1, 2].map((k) => lig.atoms.reduce((a, at) => a + [at.x, at.y, at.z][k], 0) / lig.atoms.length);
    const centeredLig = lig.atoms.map((a) => ({ ...a, x: a.x - lc[0], y: a.y - lc[1], z: a.z - lc[2] }));
    let best = null;
    let bestOff = [0, 0, 0];
    let bestAtoms = centeredLig;
    for (const ang of [0, 0.5 * Math.PI, Math.PI, 1.5 * Math.PI]) {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const rotLig = centeredLig.map((a) => ({ ...a, x: a.x * ca - a.y * sa, y: a.x * sa + a.y * ca }));
      for (const [dx, dy, dz] of offsets) {
        let eLj = 0, eEl = 0, minD = 999, hb = 0;
        const cent = [0, 1, 2].map((k) => rotLig.reduce((a, at) => a + [at.x + dx, at.y + dy, at.z + dz][k], 0) / rotLig.length);
        let ex = 0, ey = 0, ez = 0;
        const pRawQ = pocketCentered.map((a) => (EL_PARAMS[a.element] || EL_PARAMS.C)[2]);
        const pMeanQ = pRawQ.reduce((a, b) => a + b, 0) / Math.max(1, pRawQ.length);
        const lRawQ = rotLig.map((a) => (EL_PARAMS[a.element] || EL_PARAMS.C)[2]);
        const lMeanQ = lRawQ.reduce((a, b) => a + b, 0) / Math.max(1, lRawQ.length);
        for (let pi = 0; pi < pocketCentered.length; pi++) {
          const pa = pocketCentered[pi];
          const ep = EL_PARAMS[pa.element] || EL_PARAMS.C;
          const pq = pRawQ[pi] - pMeanQ;
          const rvx = cent[0] - pa.x, rvy = cent[1] - pa.y, rvz = cent[2] - pa.z;
          const r2 = Math.max(2.25, rvx * rvx + rvy * rvy + rvz * rvz);
          const denom = r2 ** 1.5;
          ex += (pq * rvx) / denom;
          ey += (pq * rvy) / denom;
          ez += (pq * rvz) / denom;
          for (let li = 0; li < rotLig.length; li++) {
            const la = rotLig[li];
            const el = EL_PARAMS[la.element] || EL_PARAMS.C;
            const lq = lRawQ[li] - lMeanQ;
            const rx = la.x + dx - pa.x, ry = la.y + dy - pa.y, rz = la.z + dz - pa.z;
            const r = Math.sqrt(rx * rx + ry * ry + rz * rz);
            minD = Math.min(minD, r);
            const re = Math.max(1.75, r);
            const sr = (0.5 * (ep[0] + el[0])) / re;
            const sr6 = sr ** 6;
            eLj += Math.min(12, 4 * Math.sqrt(ep[1] * el[1]) * (sr6 * sr6 - sr6));
            eEl += (kCoul * pq * lq) / re;
            if (r >= 2.2 && r <= 3.5 && 'ON'.includes(pa.element) && 'ONH'.includes(la.element)) hb++;
          }
        }
        const alpha = centeredLig.reduce((a, at) => a + (EL_PARAMS[at.element] || EL_PARAMS.C)[3], 0);
        const ePol = -0.5 * alpha * (ex * ex + ey * ey + ez * ez) * 332.0637 / (dielectric * dielectric);
        const mm = eLj + eEl;
        if (!best || mm < best.mm) {
          best = { eLj, eEl, mm, ePol, minD, hb };
          bestOff = [dx, dy, dz];
          bestAtoms = rotLig;
        }
      }
    }
    const eQm = Number(qm_weight) * best.ePol;
    return {
      name: lig.name,
      n_atoms: centeredLig.length,
      best_offset: bestOff.map((v) => Number(v.toFixed(2))),
      e_lj_kcal: Number(best.eLj.toFixed(3)),
      e_elec_kcal: Number(best.eEl.toFixed(3)),
      dg_mm_kcal: Number(best.mm.toFixed(3)),
      e_qm_pol_kcal: Number(eQm.toFixed(3)),
      dg_qmmm_kcal: Number((best.mm + eQm).toFixed(3)),
      pyscf_dipole_factor: 1.0,
      pyscf_verified: false,
      min_dist_a: Number(best.minD.toFixed(2)),
      hbonds: best.hb,
      best_coords: bestAtoms.map((a) => ({ element: a.element, x: Number((a.x + bestOff[0]).toFixed(2)), y: Number((a.y + bestOff[1]).toFixed(2)) }))
    };
  });

  const mmOrder = Object.fromEntries([...ranked].sort((a, b) => a.dg_mm_kcal - b.dg_mm_kcal).map((it, i) => [it.name, i + 1]));
  ranked.sort((a, b) => a.dg_qmmm_kcal - b.dg_qmmm_kcal);
  ranked.forEach((it, i) => {
    it.rank_qmmm = i + 1;
    it.rank_mm = mmOrder[it.name];
    it.rank_shift = mmOrder[it.name] - (i + 1);
  });

  return {
    lab_id: 'chembio.track_b.qmmm_docking',
    execution_mode: 'BROWSER_POLARIZATION_PROXY',
    browser_fallback: true,
    pocket_preset: key,
    pocket_label: pocketLabel,
    used_custom_pdb: usedCustomPdb,
    used_custom_ligand: usedCustomLig,
    dielectric,
    qm_weight,
    pocket_coords: pocketCentered.map((a) => ({ element: a.element, x: a.x, y: a.y, res: a.res || 'PKT' })),
    ranked_ligands: ranked,
    top_ligand: ranked[0]?.name || null,
    qasm_export: 'OPENQASM 2.0;\ninclude "qelib1.inc";\nqreg q[3];\ncreg c[3];\nh q[0]; h q[1]; h q[2];\nrz(0.45) q[0]; rz(0.63) q[1]; rz(0.81) q[2];\ncx q[0], q[1]; cx q[1], q[2];\nmeasure q -> c;',
    formulas: [
      'E_MM = Σ [4ε((σ/r)¹² - (σ/r)⁶) + 332.06 q_i q_j / (ε_r r)]',
      'Offline Proxy: ΔG_QM/MM = E_MM − ½ α_lig |E_pocket|²  (connect FastAPI for PySCF dipole)'
    ],
    attribution: 'Pure-JS rigid-grid LJ+Coulomb docking + polarizability proxy (Alpha Paradox Track B.3).',
    runtime_ms: Number((performance.now() - t0).toFixed(2))
  };
}

// ---------------------------------------------------------------------------
// Track C.1: Quantum Protein Folding (Offline HP / MJ 2D Lattice QUBO + QAOA)
// ---------------------------------------------------------------------------

const HYDRO = new Set('AVILMFYW'.split(''));
const MJ = { I: -1.35, L: -1.3, V: -1.2, F: -1.25, W: -1.15, M: -1.05, Y: -0.95, C: -1.1, A: -0.7, G: -0.25, P: -0.2, T: -0.15, S: -0.1, H: -0.35, Q: 0, N: 0, E: 0.15, D: 0.15, K: 0.2, R: 0.2 };
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

function evalFold(seq, turns, model = 'HP', penalty = 4.0) {
  const coords = [[0, 0], [1, 0]];
  for (const t of turns) {
    const [cx, cy] = coords[coords.length - 1];
    const [dx, dy] = DIRS[t & 3];
    coords.push([cx + dx, cy + dy]);
  }
  const seen = new Set();
  let overlaps = 0;
  for (const [x, y] of coords) {
    const k = `${x},${y}`;
    if (seen.has(k)) overlaps++;
    seen.add(k);
  }
  const contacts = [];
  let cE = 0;
  for (let i = 0; i < seq.length; i++) {
    for (let j = i + 2; j < seq.length; j++) {
      if (Math.abs(coords[i][0] - coords[j][0]) + Math.abs(coords[i][1] - coords[j][1]) === 1) {
        if (model === 'MJ') {
          const ei = MJ[seq[i]] ?? -0.2, ej = MJ[seq[j]] ?? -0.2;
          const pe = ei < -0.5 && ej < -0.5 ? 0.5 * (ei + ej) : 0.15 * (ei + ej);
          if (pe < -0.2) contacts.push([i, j]);
          cE += pe;
        } else if (HYDRO.has(seq[i]) && HYDRO.has(seq[j])) {
          cE -= 1;
          contacts.push([i, j]);
        }
      }
    }
  }
  return {
    coords,
    overlaps,
    valid: overlaps === 0,
    contacts,
    contact_energy: Number(cE.toFixed(4)),
    total_energy: Number((cE + penalty * overlaps).toFixed(4))
  };
}

export function runProteinFoldingInBrowser({
  sequence = 'HPPHPH',
  model = 'HP',
  p_layers = 2,
  max_iter = 45,
  overlap_penalty = 4.0,
  seed = 42
} = {}) {
  const t0 = performance.now();
  let raw = String(sequence || 'HPPHPH').trim();
  if (raw.startsWith('>')) {
    try {
      raw = parseFastaTextJS('fold.fasta', raw).records[0].sequence;
    } catch {
      raw = 'HPPHPH';
    }
  }
  const seqDisp = raw.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8) || 'HPPHPH';
  const safeSeq = seqDisp.length < 4 ? 'HPPHPH' : seqDisp;
  const aaSeq = [...new Set(safeSeq)].every((c) => c === 'H' || c === 'P')
    ? safeSeq.split('').map((c) => (c === 'H' ? 'L' : 'S')).join('')
    : safeSeq;
  const nRes = aaSeq.length;
  const nTurns = nRes - 2;
  const nQubits = 2 * nTurns;
  const useQaoa = nTurns <= 4;
  const dim = 1 << nQubits;
  const energies = new Array(dim);
  let optIdx = 0;
  let optFold = null;
  for (let s = 0; s < dim; s++) {
    const turns = Array.from({ length: nTurns }, (_, k) => (s >> (2 * (nTurns - 1 - k))) & 3);
    const f = evalFold(aaSeq, turns, model.toUpperCase(), overlap_penalty);
    energies[s] = f.total_energy;
    if (!optFold || f.total_energy < optFold.total_energy) {
      optFold = f;
      optIdx = s;
    }
  }

  let qaoaBest = optFold;
  let qaoaExp = optFold.total_energy;
  let validProb = 0;
  let optProb = 0;
  let histogram = [];
  let qaoaTrace = [];
  let qasm = '';

  if (useQaoa) {
    const q = optimizeQaoaJS(energies, nQubits, p_layers, max_iter, seed);
    qaoaExp = q.expected_energy;
    qaoaTrace = q.trace;
    const order = Array.from({ length: dim }, (_, i) => i).sort((a, b) => q.probs[b] - q.probs[a]);
    for (let i = 0; i < dim; i++) {
      const turns = Array.from({ length: nTurns }, (_, k) => (i >> (2 * (nTurns - 1 - k))) & 3);
      const f = evalFold(aaSeq, turns, model.toUpperCase(), overlap_penalty);
      if (f.valid) validProb += q.probs[i];
      if (Math.abs(f.total_energy - optFold.total_energy) < 1e-6) optProb += q.probs[i];
    }
    const bTurns = Array.from({ length: nTurns }, (_, k) => (order[0] >> (2 * (nTurns - 1 - k))) & 3);
    qaoaBest = evalFold(aaSeq, bTurns, model.toUpperCase(), overlap_penalty);
    histogram = order.slice(0, 8).map((i) => ({
      bitstring: i.toString(2).padStart(nQubits, '0'),
      prob: Number(q.probs[i].toFixed(4)),
      energy: Number(energies[i].toFixed(3)),
      valid: energies[i] < overlap_penalty - 0.5
    }));
    qasm = exportQaoaQasm(nQubits, q.gammas, q.betas, `Protein Folding 2D ${model} QAOA`);
  }

  // Simulated annealing baseline
  const rng = makeRng(seed);
  let curT = Array.from({ length: nTurns }, () => Math.floor(rng() * 4));
  let curF = evalFold(aaSeq, curT, model.toUpperCase(), overlap_penalty);
  let saBest = curF;
  const saTrace = [];
  for (let step = 1; step <= 60; step++) {
    const temp = Math.max(0.05, 2.0 * 0.94 ** step);
    const cand = curT.slice();
    cand[Math.floor(rng() * nTurns)] = Math.floor(rng() * 4);
    const cf = evalFold(aaSeq, cand, model.toUpperCase(), overlap_penalty);
    if (cf.total_energy <= curF.total_energy || rng() < Math.exp(-(cf.total_energy - curF.total_energy) / temp)) {
      curT = cand;
      curF = cf;
    }
    if (curF.total_energy < saBest.total_energy) saBest = curF;
    if (step % 3 === 0) saTrace.push({ step, energy: Number(saBest.total_energy.toFixed(3)) });
  }

  const residues = safeSeq.split('').map((ch, i) => ({
    idx: i,
    code: ch,
    hydrophobic: HYDRO.has(aaSeq[i]),
    x: optFold.coords[i][0],
    y: optFold.coords[i][1]
  }));

  return {
    lab_id: 'chembio.track_c.protein_folding',
    execution_mode: useQaoa ? 'BROWSER_QAOA_STATEVECTOR' : 'BROWSER_CLASSICAL_EXTENDED_SEQ',
    browser_fallback: true,
    sequence: safeSeq,
    model: model.toUpperCase(),
    n_residues: nRes,
    n_qubits: nQubits,
    qaoa_executed: useQaoa,
    p_layers,
    seed,
    optimal_fold: { ...optFold, residues, idx: optIdx },
    qaoa_best_fold: qaoaBest,
    sa_best_energy: saBest.total_energy,
    sa_valid: saBest.valid,
    qaoa_expected_energy: Number(qaoaExp.toFixed(4)),
    valid_fold_probability: Number(validProb.toFixed(4)),
    optimal_probability: Number(optProb.toFixed(4)),
    qaoa_trace: qaoaTrace,
    sa_trace: saTrace,
    histogram,
    qasm_export: qasm || exportQaoaQasm(Math.min(8, nQubits), [0.4], [0.3], 'Truncated QAOA stub'),
    formulas: [
      'H_fold = Σ_{i+2≤j, d=1} ε_{ij} + λ_overlap · N_collisions',
      'HP: ε_{HH} = -1.0 | MJ: Miyazawa–Jernigan hydrophobic class matrix'
    ],
    attribution: 'Pure-JS 2D turn-based lattice QUBO protein folding with QAOA vs Exact & SA.',
    runtime_ms: Number((performance.now() - t0).toFixed(2))
  };
}

// ---------------------------------------------------------------------------
// Track C.2: Bioprocess / Fermentation Yield Optimizer (Offline 6Q QAOA)
// ---------------------------------------------------------------------------

const BIOPROC_PRESETS = {
  ecoli_protein: {
    label: 'E. coli Recombinant Protein (Fed-Batch)',
    levers: [
      ['temp', 'Temperature', '30°C', '37°C'],
      ['ph', 'pH Control', 'pH 6.4', 'pH 7.0'],
      ['feed', 'Glucose Feed', '2.0 g/L·h', '6.0 g/L·h'],
      ['aeration', 'Aeration', '0.5 vvm', '1.8 vvm'],
      ['agitation', 'Agitation', '300 rpm', '700 rpm'],
      ['inducer', 'IPTG Induction', 'Late (OD 20)', 'Early (OD 8)']
    ],
    base_yield: 3.2,
    linear: [0.9, 1.1, 1.6, 1.3, 0.8, 0.5],
    couplings: [[2, 3, 1.4], [2, 4, 0.7], [0, 2, -1.7], [0, 5, -1.1], [1, 3, 0.5], [3, 4, 0.4]],
    cost_weights: [0.35, 0.15, 0.45, 0.3, 0.25, 0.2]
  },
  yeast_ethanol: {
    label: 'S. cerevisiae Ethanol Fermentation',
    levers: [
      ['temp', 'Temperature', '26°C', '34°C'],
      ['ph', 'pH Control', 'pH 4.2', 'pH 5.2'],
      ['feed', 'Sugar Feed', '80 g/L', '160 g/L'],
      ['aeration', 'Aeration', 'Anaerobic', 'Micro-aerobic'],
      ['agitation', 'Agitation', '120 rpm', '350 rpm'],
      ['yeast_pitch', 'Pitch Rate', '0.5 g/L', '1.5 g/L']
    ],
    base_yield: 42.0,
    linear: [3.5, 4.0, 14.0, -3.5, 2.0, 5.5],
    couplings: [[2, 5, 8.5], [0, 2, -9.0], [2, 3, -6.0], [1, 5, 3.0]],
    cost_weights: [0.8, 0.4, 2.2, 0.6, 0.5, 1.1]
  },
  cho_mab: {
    label: 'CHO Cell mAb Bioreactor',
    levers: [
      ['temp', 'Temp Shift', '33°C (mild)', '37°C'],
      ['ph', 'pH Setpoint', 'pH 6.8', 'pH 7.2'],
      ['feed', 'Amino Feed', 'Standard', 'Enriched'],
      ['aeration', 'DO Setpoint', '30% DO', '50% DO'],
      ['agitation', 'Impeller', 'Gentle', 'High Shear'],
      ['co2', 'CO₂ Sparging', '5%', '8%']
    ],
    base_yield: 1.8,
    linear: [-0.3, 0.4, 1.3, 0.8, -0.5, -0.2],
    couplings: [[0, 2, -0.8], [2, 3, 0.9], [4, 3, -0.6], [1, 5, -0.4]],
    cost_weights: [0.15, 0.1, 0.35, 0.2, 0.15, 0.1]
  }
};

export function runBioprocessQaoaInBrowser({
  preset = 'ecoli_protein',
  cost_penalty = 1.0,
  p_layers = 2,
  max_iter = 50,
  seed = 42
} = {}) {
  const t0 = performance.now();
  const key = BIOPROC_PRESETS[preset] ? preset : 'ecoli_protein';
  const spec = BIOPROC_PRESETS[key];
  const n = 6;
  const dim = 1 << n;
  const objs = new Array(dim);
  const yields = new Array(dim);
  const costs = new Array(dim);
  for (let s = 0; s < dim; s++) {
    const x = Array.from({ length: n }, (_, i) => (s >> (n - 1 - i)) & 1);
    let yld = spec.base_yield;
    spec.linear.forEach((w, i) => { yld += w * x[i]; });
    spec.couplings.forEach(([i, j, w]) => { yld += w * x[i] * x[j]; });
    const cost = spec.cost_weights.reduce((a, w, i) => a + w * x[i], 0);
    yields[s] = yld;
    costs[s] = cost;
    objs[s] = yld - cost_penalty * cost;
  }

  const energies = objs.map((o) => -o);
  const q = optimizeQaoaJS(energies, n, p_layers, max_iter, seed);
  let optIdx = 0;
  for (let s = 1; s < dim; s++) if (objs[s] > objs[optIdx]) optIdx = s;
  const order = Array.from({ length: dim }, (_, i) => i).sort((a, b) => q.probs[b] - q.probs[a]);
  const qBestIdx = order[0];

  const rng = makeRng(seed);
  let cur = Math.floor(rng() * dim);
  for (let it = 0; it < 12; it++) {
    let bn = cur, bo = objs[cur];
    for (let b = 0; b < n; b++) {
      const cand = cur ^ (1 << b);
      if (objs[cand] > bo) { bo = objs[cand]; bn = cand; }
    }
    if (bn === cur) break;
    cur = bn;
  }

  const decode = (s) => spec.levers.map((lv, i) => {
    const bit = (s >> (n - 1 - i)) & 1;
    return { lever: lv[1], bit: String(bit), setting: bit ? lv[3] : lv[2] };
  });

  return {
    lab_id: 'chembio.track_c.bioprocess_qaoa',
    execution_mode: 'BROWSER_QAOA_STATEVECTOR',
    browser_fallback: true,
    preset: key,
    preset_label: spec.label,
    n_qubits: n,
    p_layers,
    cost_penalty,
    seed,
    optimal_exhaustive: {
      bitstring: optIdx.toString(2).padStart(6, '0'),
      yield_val: Number(yields[optIdx].toFixed(3)),
      cost: Number(costs[optIdx].toFixed(3)),
      objective: Number(objs[optIdx].toFixed(3)),
      recipe: decode(optIdx)
    },
    qaoa_result: {
      best_bitstring: qBestIdx.toString(2).padStart(6, '0'),
      best_objective: Number(objs[qBestIdx].toFixed(3)),
      expected_objective: Number((-q.expected_energy).toFixed(3)),
      opt_probability: Number(q.probs[optIdx].toFixed(4)),
      approx_ratio: Number(((-q.expected_energy) / Math.max(1e-6, objs[optIdx])).toFixed(4)),
      recipe: decode(qBestIdx)
    },
    greedy_baseline: {
      bitstring: cur.toString(2).padStart(6, '0'),
      objective: Number(objs[cur].toFixed(3)),
      yield_val: Number(yields[cur].toFixed(3)),
      cost: Number(costs[cur].toFixed(3))
    },
    qaoa_trace: q.trace.map((pt) => ({ step: pt.step, objective: Number((-pt.energy).toFixed(3)) })),
    histogram: order.slice(0, 8).map((i) => ({
      bitstring: i.toString(2).padStart(6, '0'),
      prob: Number(q.probs[i].toFixed(4)),
      yield_val: Number(yields[i].toFixed(3)),
      cost: Number(costs[i].toFixed(3)),
      objective: Number(objs[i].toFixed(3))
    })),
    qasm_export: exportQaoaQasm(n, q.gammas, q.betas, `Bioprocess QAOA (${spec.label})`),
    formulas: [
      'max_x  Yield(x) − λ_cost · Cost(x),   Yield(x) = Y₀ + Σ w_i x_i + Σ J_{ij} x_i x_j',
      'QAOA Cost: H_C = −[Yield(x) − λ_cost · Cost(x)]  (6 qubits = 64 recipes)'
    ],
    attribution: 'Pure-JS 6-qubit Bioprocess Yield QAOA vs Exhaustive Grid & Greedy Baseline.',
    runtime_ms: Number((performance.now() - t0).toFixed(2))
  };
}

// Unified API Bridge
export const runQmmmDockingLab = (payload = {}) =>
  postJsonOrFallback('/api/chem-bio/qmmm-docking', payload, () => runQmmmDockingInBrowser(payload));

export const runProteinFoldingLab = (payload = {}) =>
  postJsonOrFallback('/api/chem-bio/protein-folding', payload, () => runProteinFoldingInBrowser(payload));

export const runBioprocessQaoaLab = (payload = {}) =>
  postJsonOrFallback('/api/chem-bio/bioprocess-qaoa', payload, () => runBioprocessQaoaInBrowser(payload));
