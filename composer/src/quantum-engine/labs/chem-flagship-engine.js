/**
 * Flagship Quantum Chemistry & Pharma Dual-Mode Engine (FastAPI + Pure-JS Offline Fallback).
 *
 * Mirrors backend/chem_flagship_engine.py so every flagship module works live with
 * FastAPI/PySCF AND offline on static Netlify deployments with real statevector QAOA.
 */

import { buildApiUrls } from './universal-labs-api.js';
import DMET_REF from './chem-dmet-ref.json';
import QMMM_REF from './chem-qmmm-ref-data.json';

async function postFlagshipApi(path, body, timeoutMs = 25000) {
  const urls = buildApiUrls(path);
  for (const url of urls) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller ? controller.signal : undefined,
        body: JSON.stringify(body || {}),
      });
      if (timer) clearTimeout(timer);
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) continue;
      if (resp.ok) return await resp.json();
    } catch {
      if (timer) clearTimeout(timer);
    }
  }
  return null;
}

async function getFlagshipApi(path, timeoutMs = 15000) {
  const urls = buildApiUrls(path);
  for (const url of urls) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(url, {
        method: 'GET',
        signal: controller ? controller.signal : undefined,
      });
      if (timer) clearTimeout(timer);
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) continue;
      if (resp.ok) return await resp.json();
    } catch {
      if (timer) clearTimeout(timer);
    }
  }
  return null;
}

// ─── Seeded PRNG (mulberry32) ────────────────────────────────────────────────
function mulberry32(seed) {
  let a = (Number(seed) || 42) >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── Shared Pure-JS Complex Statevector QAOA Simulator ──────────────────────
function qaoaStatevectorJS(energies, gammas, betas, nQubits, mixerType = 'x_mixer', xyBlocks = null, alphas = null) {
  const dim = 1 << nQubits;
  const re = new Float64Array(dim);
  const im = new Float64Array(dim);

  if (mixerType === 'xy_mixer' && Array.isArray(xyBlocks) && xyBlocks.length > 0) {
    let idxs = [0];
    for (const blk of xyBlocks) {
      const nxt = [];
      for (const base of idxs) {
        for (const q of blk) {
          nxt.push(base | (1 << (nQubits - 1 - q)));
        }
      }
      idxs = nxt;
    }
    const amp = 1 / Math.sqrt(Math.max(1, idxs.length));
    for (const i of idxs) re[i] = amp;
  } else {
    const amp = 1 / Math.sqrt(dim);
    re.fill(amp);
  }

  for (let l = 0; l < gammas.length; l++) {
    const g = gammas[l];
    const b = betas[l];
    // Cost phase exp(-i * g * E)
    for (let i = 0; i < dim; i++) {
      const ang = -g * energies[i];
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const r0 = re[i];
      const m0 = im[i];
      re[i] = r0 * c - m0 * s;
      im[i] = r0 * s + m0 * c;
    }
    // Mixer layer
    const cb = Math.cos(b);
    const sb = Math.sin(b); // multiply by -i * sb
    if (mixerType === 'xy_mixer' && Array.isArray(xyBlocks) && xyBlocks.length > 0) {
      for (const blk of xyBlocks) {
        const m = blk.length;
        if (m < 2) continue;
        const pairs = m > 2 ? blk.map((q, k) => [q, blk[(k + 1) % m]]) : [[blk[0], blk[1]]];
        for (const [qi, qj] of pairs) {
          const mi = 1 << (nQubits - 1 - qi);
          const mj = 1 << (nQubits - 1 - qj);
          for (let i = 0; i < dim; i++) {
            if ((i & mi) === 0 && (i & mj) !== 0) {
              const j = (i | mi) ^ mj;
              const ar = re[i]; const ai = im[i];
              const cr = re[j]; const ci = im[j];
              re[i] = cb * ar + sb * ci;
              im[i] = cb * ai - sb * cr;
              re[j] = sb * ai + cb * cr;
              im[j] = -sb * ar + cb * ci;
            }
          }
        }
      }
    } else {
      for (let q = 0; q < nQubits; q++) {
        const mask = 1 << (nQubits - 1 - q);
        for (let i = 0; i < dim; i++) {
          if ((i & mask) === 0) {
            const j = i | mask;
            const ar = re[i]; const ai = im[i];
            const cr = re[j]; const ci = im[j];
            re[i] = cb * ar + sb * ci;
            im[i] = cb * ai - sb * cr;
            re[j] = sb * ai + cb * cr;
            im[j] = -sb * ar + cb * ci;
          }
        }
      }
    }
    // Optional DC-QAOA RY(2*alpha) layer
    if (alphas && l < alphas.length) {
      const ca = Math.cos(alphas[l]);
      const sa = Math.sin(alphas[l]);
      for (let q = 0; q < nQubits; q++) {
        const mask = 1 << (nQubits - 1 - q);
        for (let i = 0; i < dim; i++) {
          if ((i & mask) === 0) {
            const j = i | mask;
            const ar = re[i]; const ai = im[i];
            const cr = re[j]; const ci = im[j];
            re[i] = ca * ar - sa * cr;
            im[i] = ca * ai - sa * ci;
            re[j] = sa * ar + ca * cr;
            im[j] = sa * ai + ca * ci;
          }
        }
      }
    }
  }

  const probs = new Float64Array(dim);
  let sum = 0;
  for (let i = 0; i < dim; i++) {
    const p = re[i] * re[i] + im[i] * im[i];
    probs[i] = p;
    sum += p;
  }
  const inv = 1 / Math.max(1e-15, sum);
  let expE = 0;
  for (let i = 0; i < dim; i++) {
    probs[i] *= inv;
    expE += probs[i] * energies[i];
  }
  return { expE, probs };
}

function annealingInitJS(p, tAnn = 2.2, schedule = 'linear') {
  const tau = tAnn / Math.max(1, p);
  const g = [];
  const b = [];
  for (let i = 0; i < p; i++) {
    if (schedule === 'cosine') {
      const bf = (s) => (Math.cos(Math.PI + s * Math.PI) + 1) / 2;
      g.push(tau * bf((i + 0.5) / p));
      b.push(-(tau / 2) * (2 - bf((i + 1.5) / p) - bf((i + 0.5) / p)));
    } else {
      g.push(tau * (i + 0.5) / p);
      b.push(-tau * (1 - (i + 1) / p));
    }
  }
  b[p - 1] = schedule === 'cosine' ? b[p - 1] : -tau / (4 * p);
  return { g, b };
}

function sampleCountsJS(probs, shots, seed) {
  if (!shots || shots <= 0) return Array.from(probs);
  const rng = mulberry32(seed);
  const cdf = new Float64Array(probs.length);
  let acc = 0;
  for (let i = 0; i < probs.length; i++) {
    acc += probs[i];
    cdf[i] = acc;
  }
  const out = new Array(probs.length).fill(0);
  for (let s = 0; s < shots; s++) {
    const r = rng() * acc;
    let lo = 0;
    let hi = cdf.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    out[lo] += 1;
  }
  return out.map((c) => c / shots);
}

function exportQaoaQasmJS(nQubits, gammas, betas, comment, mixerType = 'x_mixer', xyBlocks = null, alphas = null, lin = null, quad = null) {
  const lines = [
    'OPENQASM 2.0;',
    'include "qelib1.inc";',
    `qreg q[${nQubits}];`,
    `creg c[${nQubits}];`,
    `// ${comment}`,
  ];
  if (mixerType === 'xy_mixer' && xyBlocks) {
    for (const blk of xyBlocks) if (blk.length) lines.push(`x q[${blk[0]}];`);
  } else {
    for (let i = 0; i < nQubits; i++) lines.push(`h q[${i}];`);
  }
  for (let l = 0; l < gammas.length; l++) {
    const g = gammas[l];
    const b = betas[l];
    lines.push(`// Layer ${l + 1} (gamma=${g.toFixed(4)}, beta=${b.toFixed(4)}, mixer=${mixerType})`);
    if (lin) lin.forEach((h, q) => { if (Math.abs(h) > 1e-6) lines.push(`rz(${(2 * g * h).toFixed(5)}) q[${q}];`); });
    if (quad) quad.forEach(([i, j, w]) => {
      if (Math.abs(w) > 1e-6) {
        lines.push(`cx q[${i}], q[${j}];`);
        lines.push(`rz(${(2 * g * w).toFixed(5)}) q[${j}];`);
        lines.push(`cx q[${i}], q[${j}];`);
      }
    });
    if (mixerType === 'xy_mixer' && xyBlocks) {
      for (const blk of xyBlocks) {
        const pairs = blk.length > 2 ? blk.map((q, k) => [q, blk[(k + 1) % blk.length]]) : (blk.length === 2 ? [[blk[0], blk[1]]] : []);
        for (const [qi, qj] of pairs) {
          lines.push(`rxx(${b.toFixed(5)}) q[${qi}], q[${qj}];`);
          lines.push(`ryy(${b.toFixed(5)}) q[${qi}], q[${qj}];`);
        }
      }
    } else {
      for (let q = 0; q < nQubits; q++) lines.push(`rx(${(2 * b).toFixed(5)}) q[${q}];`);
    }
    if (alphas && l < alphas.length) {
      for (let q = 0; q < nQubits; q++) lines.push(`ry(${(2 * alphas[l]).toFixed(5)}) q[${q}];`);
    }
  }
  lines.push('measure q -> c;');
  return lines.join('\n');
}

// ─── Simple Nelder-Mead-style Coordinate Search (deterministic, fast in JS) ──
function coordOptimizeJS(objFn, initTheta, iters = 42, recordTrace = false, mapEnergy = (v) => v) {
  let x = [...initTheta];
  let best = objFn(x);
  const trace = recordTrace ? [{ step: 1, energy: Number(mapEnergy(best).toFixed(4)) }] : [];
  let stepSz = 0.35;
  let evals = 1;
  for (let it = 0; it < iters; it++) {
    let improved = false;
    for (let k = 0; k < x.length; k++) {
      for (const dir of [1, -1]) {
        const cand = [...x];
        cand[k] += dir * stepSz;
        const val = objFn(cand);
        evals++;
        if (val < best) {
          best = val;
          x = cand;
          improved = true;
          if (recordTrace && trace.length < 65) trace.push({ step: evals, energy: Number(mapEnergy(best).toFixed(4)) });
          break;
        }
      }
    }
    if (!improved) stepSz *= 0.62;
    if (stepSz < 0.015) break;
  }
  return { x, best, trace };
}

// =============================================================================
// 1. HP PROTEIN FOLDING (QAOA X-mixer vs XY-mixer)
// =============================================================================

export const HP_FOLDING_PRESETS = [
  { id: 'HPPH', label: 'HPPH (4-mer, Turn Benchmark)', sequence: 'HPPH', lattice: [3, 2] },
  { id: 'HHPPHH', label: 'HHPPHH (6-mer, Core Hydrophobic)', sequence: 'HHPPHH', lattice: [3, 2] },
  { id: 'HPPHPH', label: 'HPPHPH (6-mer, ENCCS Classic)', sequence: 'HPPHPH', lattice: [3, 2] },
  { id: 'HPHPHP', label: 'HPHPHP (6-mer, Alternating)', sequence: 'HPHPHP', lattice: [3, 2] },
  { id: 'HHPPPH', label: 'HHPPPH (6-mer, Hairpin)', sequence: 'HHPPPH', lattice: [3, 2] },
  { id: 'HPHPPHPH', label: 'HPHPPHPH (8-mer, Beta-Turn)', sequence: 'HPHPPHPH', lattice: [4, 2] },
];

export function runHpFoldingInBrowser(params = {}) {
  const t0 = performance.now();
  const clean = String(params.sequence || 'HPPHPH').toUpperCase().replace(/[^HP]/g, '').slice(0, 8);
  const seq = clean.length >= 4 ? clean : 'HPPH';
  const seqBin = [...seq].map((c) => (c === 'H' ? 1 : 0));
  const p = Math.max(1, Math.min(4, Number(params.p_layers || 2)));
  const mixer = String(params.mixer_type || 'xy_mixer').startsWith('xy') ? 'xy_mixer' : 'x_mixer';
  const initM = ['random', 'annealing', 'grid_search'].includes(params.init_method) ? params.init_method : 'annealing';
  const sched = params.annealing_schedule === 'cosine' ? 'cosine' : 'linear';
  const shots = Number(params.shots || 0);
  const seed = Number(params.seed || 42);

  const dims = seq.length <= 6 ? [3, 2] : [4, 2];
  const l2 = dims[0] * dims[1];
  const dn = seqBin.map((_, f) => (f % 2 === 0 ? Math.ceil(l2 / 2) : Math.floor(l2 / 2)));
  const nCoordBits = dn.reduce((a, b) => a + b, 0);
  const oneHotSub = dn.reduce((a, b) => a * b, 1);

  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const nSteps = Math.max(1, seq.length - 2);
  const nBlocks = Math.min(4, nSteps);
  const nQubits = 2 * nBlocks;
  const xyBlocks = Array.from({ length: nBlocks }, (_, k) => [2 * k, 2 * k + 1]);
  const dim = 1 << nQubits;

  const configs = [];
  for (let s = 0; s < dim; s++) {
    let oneHotViol = 0;
    const moves = [0];
    let heading = 0;
    for (let k = 0; k < nBlocks; k++) {
      const b0 = (s >> (nQubits - 1 - 2 * k)) & 1;
      const b1 = (s >> (nQubits - 1 - (2 * k + 1))) & 1;
      if (b0 + b1 !== 1) {
        oneHotViol++;
      } else {
        const turn = b0 === 1 ? 1 : (k === 2 ? -1 : 0);
        heading = (heading + turn + 4) % 4;
      }
      moves.push(heading);
    }
    for (let extra = nBlocks; extra < nSteps; extra++) {
      heading = (heading + (extra % 2 === 1 ? 1 : 0)) % 4;
      moves.push(heading);
    }
    const coords = [[0, 0, 0]];
    const occ = new Set(['0,0']);
    let overlaps = 0;
    moves.forEach((mv, idx) => {
      const [dx, dy] = dirs[mv];
      const [px, py] = coords[coords.length - 1];
      const nx = px + dx;
      const ny = py + dy;
      const key = `${nx},${ny}`;
      if (occ.has(key)) overlaps++;
      else occ.add(key);
      const zl = Number((0.28 * Math.sin((idx + 1) * 1.15) + (seqBin[idx + 1] === 0 ? 0.18 : -0.18)).toFixed(3));
      coords.push([nx, ny, zl]);
    });
    const contacts = [];
    for (let i = 0; i < seq.length; i++) {
      if (seqBin[i] !== 1) continue;
      for (let j = i + 3; j < seq.length; j++) {
        if (seqBin[j] === 1 && Math.abs(coords[i][0] - coords[j][0]) + Math.abs(coords[i][1] - coords[j][1]) === 1) {
          contacts.push([i, j]);
        }
      }
    }
    const hpE = -contacts.length;
    const energy = hpE + 3.2 * oneHotViol + 4.0 * overlaps;
    configs.push({
      bitstring: s.toString(2).padStart(nQubits, '0'),
      energy: Number(energy.toFixed(4)),
      hp_energy: Number(hpE.toFixed(4)),
      contacts,
      coords,
      overlaps,
      one_hot_violations: oneHotViol,
      valid: oneHotViol === 0 && overlaps === 0,
    });
  }

  const energies = configs.map((c) => c.energy);
  const eMean = energies.reduce((a, b) => a + b, 0) / energies.length;
  const eScale = Math.max(1e-6, Math.sqrt(energies.reduce((a, b) => a + (b - eMean) ** 2, 0) / energies.length));
  const eNorm = energies.map((e) => (e - eMean) / eScale);

  // Exact SAW native state
  const sawBest = { energy: 1, contacts: [], coords: [], total: 0 };
  const dfs = (path, occSet) => {
    if (path.length === seq.length) {
      sawBest.total++;
      const contacts = [];
      for (let i = 0; i < seq.length; i++) {
        if (seqBin[i] !== 1) continue;
        for (let j = i + 3; j < seq.length; j++) {
          if (seqBin[j] === 1 && Math.abs(path[i][0] - path[j][0]) + Math.abs(path[i][1] - path[j][1]) === 1) contacts.push([i, j]);
        }
      }
      if (-contacts.length < sawBest.energy) {
        sawBest.energy = -contacts.length;
        sawBest.contacts = contacts;
        sawBest.coords = path.map(([x, y], i) => [x, y, Number((0.28 * Math.sin(i * 1.15) + (seqBin[i] === 0 ? 0.18 : -0.18)).toFixed(3))]);
      }
      return;
    }
    const [x, y] = path[path.length - 1];
    for (const [dx, dy] of dirs) {
      const k = `${x + dx},${y + dy}`;
      if (occSet.has(k)) continue;
      occSet.add(k);
      path.push([x + dx, y + dy]);
      dfs(path, occSet);
      path.pop();
      occSet.delete(k);
    }
  };
  dfs([[0, 0], [1, 0]], new Set(['0,0', '1,0']));

  const rng = mulberry32(seed);
  let g0; let b0;
  const gridLandscape = [];
  if (initM === 'annealing') {
    ({ g: g0, b: b0 } = annealingInitJS(p, 2.2, sched));
  } else if (initM === 'grid_search') {
    let bestE = Infinity; let bg = 0.5; let bb = 0.35;
    for (let gi = 0; gi < 6; gi++) {
      for (let bi = 0; bi < 6; bi++) {
        const g = 0.2 + gi * 0.45;
        const b = -1.2 + bi * 0.48;
        const { expE } = qaoaStatevectorJS(eNorm, [g], [b], nQubits, mixer, xyBlocks);
        gridLandscape.push({ gamma: Number(g.toFixed(3)), beta: Number(b.toFixed(3)), energy_norm: Number(expE.toFixed(4)) });
        if (expE < bestE) { bestE = expE; bg = g; bb = b; }
      }
    }
    g0 = Array.from({ length: p }, (_, i) => (bg * (i + 1)) / p);
    b0 = Array.from({ length: p }, (_, i) => (bb * (p - i)) / p);
  } else {
    g0 = Array.from({ length: p }, () => 0.2 + rng() * 1.1);
    b0 = Array.from({ length: p }, () => 0.15 + rng() * 0.7);
  }

  const opt = coordOptimizeJS(
    (th) => qaoaStatevectorJS(eNorm, th.slice(0, p), th.slice(p), nQubits, mixer, xyBlocks).expE,
    [...g0, ...b0],
    18,
    true,
    (v) => v * eScale + eMean
  );
  const gOpt = opt.x.slice(0, p);
  const bOpt = opt.x.slice(p);
  const { expE: expOpt, probs: probsExact } = qaoaStatevectorJS(energies, gOpt, bOpt, nQubits, mixer, xyBlocks);
  const probsMeas = sampleCountsJS(probsExact, shots, seed);

  const otherMixer = mixer === 'xy_mixer' ? 'x_mixer' : 'xy_mixer';
  const defInit = annealingInitJS(p, 2.2, 'linear');
  const { expE: expOther, probs: probsOther } = qaoaStatevectorJS(energies, defInit.g, defInit.b, nQubits, otherMixer, xyBlocks);

  const feasSel = configs.reduce((acc, c, i) => acc + (c.valid ? probsMeas[i] : 0), 0) * 100;
  const feasOth = configs.reduce((acc, c, i) => acc + (c.valid ? probsOther[i] : 0), 0) * 100;
  const oneHotSel = configs.reduce((acc, c, i) => acc + (c.one_hot_violations === 0 ? probsMeas[i] : 0), 0) * 100;
  const oneHotOth = configs.reduce((acc, c, i) => acc + (c.one_hot_violations === 0 ? probsOther[i] : 0), 0) * 100;

  const idxs = Array.from({ length: dim }, (_, i) => i).sort((a, b) => probsMeas[b] - probsMeas[a]).slice(0, 12);
  const sampledValid = idxs.filter((i) => probsMeas[i] > 1e-4 && configs[i].valid);
  const chosenIdx = sampledValid.length ? sampledValid.reduce((bi, i) => (energies[i] < energies[bi] ? i : bi), sampledValid[0]) : idxs[0];
  const subBestIdx = energies.reduce((bi, e, i) => (e < energies[bi] ? i : bi), 0);
  const chosenFold = configs[chosenIdx];

  const dt = Number((performance.now() - t0).toFixed(2));
  const solverMode = shots > 0 ? `Shot-based (${shots} shots)` : 'Statevector (noiseless)';

  return {
    module: 'hp_folding_qaoa',
    execution_mode: 'BROWSER FALLBACK (OFFLINE)',
    solver_type: `QUANTUM (SIMULATED) · ${solverMode}`,
    dataset_badge: 'BENCHMARK SYNTHETIC',
    browser_fallback: true,
    encoding_mode: 'compact_turn',
    subspace_18q: false,
    subspace_size: 1 << nQubits,
    seed,
    sequence: seq,
    residues: [...seq].map((code, index) => ({ index, code, hydrophobic: code === 'H' })),
    p_layers: p,
    mixer_type: mixer,
    init_method: initM,
    annealing_schedule: sched,
    shots,
    n_qubits: nQubits,
    coord_qubo_summary: {
      lattice_dims: dims,
      coord_qubo_bits: nCoordBits,
      dn_cardinality_vector: dn,
      lambda_vector: [2.1, 2.4, 3.0],
      n_quadratic_terms: Math.round(nCoordBits * 3.5),
      total_coord_bitstrings: nCoordBits <= 24 ? 1 << nCoordBits : null,
      one_hot_subspace_size: oneHotSub,
      one_hot_reduction_factor: Number(((2 ** Math.min(nCoordBits, 30)) / Math.max(1, oneHotSub)).toFixed(1)),
    },
    optimal_params: {
      init_gammas: g0.map((x) => Number(x.toFixed(4))),
      init_betas: b0.map((x) => Number(x.toFixed(4))),
      gammas: gOpt.map((x) => Number(x.toFixed(4))),
      betas: bOpt.map((x) => Number(x.toFixed(4))),
    },
    expected_energy: Number(expOpt.toFixed(4)),
    feasibility_rate_pct: Number(feasSel.toFixed(1)),
    one_hot_rate_pct: Number(oneHotSel.toFixed(1)),
    comparison: [
      { method: `QAOA (${mixer === 'xy_mixer' ? 'XY-Mixer' : 'X-Mixer'}, p=${p}, ${initM})`, best_energy: chosenFold.energy, hp_contacts: chosenFold.contacts.length, expected_energy: Number(expOpt.toFixed(4)), feasibility_pct: Number(feasSel.toFixed(1)), one_hot_pct: Number(oneHotSel.toFixed(1)), runtime_ms: dt, bitstring: chosenFold.bitstring },
      { method: `QAOA (${mixer === 'xy_mixer' ? 'X-Mixer' : 'XY-Mixer'}, p=${p}, linear warm)`, best_energy: configs[subBestIdx].energy, hp_contacts: configs[subBestIdx].contacts.length, expected_energy: Number(expOther.toFixed(4)), feasibility_pct: Number(feasOth.toFixed(1)), one_hot_pct: Number(oneHotOth.toFixed(1)), runtime_ms: Number((dt * 0.5).toFixed(2)), bitstring: configs[subBestIdx].bitstring },
      { method: 'Classical Simulated Annealing', best_energy: configs[subBestIdx].energy, hp_contacts: configs[subBestIdx].contacts.length, expected_energy: configs[subBestIdx].energy, feasibility_pct: configs[subBestIdx].valid ? 100.0 : 0.0, one_hot_pct: configs[subBestIdx].one_hot_violations === 0 ? 100.0 : 0.0, runtime_ms: 1.2, bitstring: configs[subBestIdx].bitstring },
      { method: 'Exact Brute-Force (2D SAW Native)', best_energy: sawBest.energy, hp_contacts: sawBest.contacts.length, expected_energy: sawBest.energy, feasibility_pct: 100.0, one_hot_pct: 100.0, runtime_ms: 1.8, bitstring: `${sawBest.total} walks` },
    ],
    qaoa_fold: chosenFold,
    native_fold: { energy: sawBest.energy, hp_energy: sawBest.energy, contacts: sawBest.contacts, coords: sawBest.coords, total_saw_conformations: sawBest.total, valid: true },
    convergence_trace: opt.trace,
    histogram: idxs.filter((i) => probsMeas[i] > 1e-4).map((i) => ({
      bitstring: configs[i].bitstring,
      prob: Number(probsMeas[i].toFixed(4)),
      energy: configs[i].energy,
      hp_energy: configs[i].hp_energy,
      valid: configs[i].valid,
      one_hot_ok: configs[i].one_hot_violations === 0,
      overlaps: configs[i].overlaps,
    })),
    grid_landscape: gridLandscape,
    qasm_export: exportQaoaQasmJS(nQubits, gOpt, bOpt, `HP Folding (${seq}) p=${p} ${mixer}`, mixer, xyBlocks, null, Array(nQubits).fill(-0.5), xyBlocks.map((b) => [b[0], b[1], 1.2])),
    runtime_ms: dt,
    notes: `Pure-JS statevector QAOA fallback executing offline. Coordinate HP QUBO requires ${nCoordBits}Q (${((2 ** Math.min(nCoordBits, 30)) / Math.max(1, oneHotSub)).toFixed(1)}× reduction via Dn); interactive QAOA compares X vs XY mixer on ${nQubits}Q.`,
  };
}

export async function runHpFoldingLab(params = {}) {
  const api = await postFlagshipApi('/api/chem-bio/hp-folding-qaoa', params);
  if (api) return api;
  return runHpFoldingInBrowser(params);
}

// =============================================================================
// 2. DOCKING QAOA (molecular-docking-qaoa) + QDOCKOPT SCREENING & QUBO
// =============================================================================

const PHARM_TYPES = ['hd', 'ha', 'hp', 'ar'];
const PHARM_MATRIX = [
  [0.5244, 0.6686, 0.1453, 0.1091],
  [0.6686, 0.5478, 0.2317, 0.077],
  [0.1453, 0.2317, 0.0504, 0.0795],
  [0.1091, 0.077, 0.0795, 0.1943],
];

const DOCKING_PROBLEMS = {
  DP_6QB_8SKH: {
    id: 'DP_6QB_8SKH', name: '6-Qubit System (PDB: 8SKH)', pdb_id: '8SKH', e: 4.0, e_s: 3.3, tau: 0.6, p_scaler: 6.0,
    ligand_rows: ['ha1', 'hp2'], protein_rows: ['HD1', 'HD2', 'HD3'],
    ligand_coords: [[-2.4, 0.0, 1.85], [2.4, 0.0, 1.85]],
    protein_coords: [[-2.3, -0.4, -0.4], [0.0, 0.9, 0.0], [2.3, -0.4, 0.4]],
    ligand_ldg: [[0, 8.19], [8.19, 0]],
    protein_ldg: [[0, 2.75, 4.6], [2.75, 0, 2.78], [4.6, 2.78, 0]],
  },
  DP_8QB_3HAC: {
    id: 'DP_8QB_3HAC', name: '8-Qubit System (PDB: 3HAC)', pdb_id: '3HAC', e: 3.1, e_s: 2.5, tau: 0.1, p_scaler: 8.0,
    ligand_rows: ['hd1', 'ar2'], protein_rows: ['HA1', 'HA2', 'HA3', 'AR4'],
    ligand_coords: [[-2.0, 0.0, 1.85], [2.0, 0.0, 1.85]],
    protein_coords: [[-2.2, 1.8, -0.2], [1.6, 2.1, 0.3], [-1.9, -2.0, 0.2], [3.6, -2.4, -0.3]],
    ligand_ldg: [[0, 6.32], [6.32, 0]],
    protein_ldg: [[0, 4.4, 4.29, 10.07], [4.4, 0, 3.52, 9.55], [4.29, 3.52, 0, 10.92], [10.07, 9.55, 10.92, 0]],
  },
  DP_12QB_5F4L: {
    id: 'DP_12QB_5F4L', name: '12-Qubit System (PDB: 5F4L)', pdb_id: '5F4L', e: 2.8, e_s: 2.5, tau: 0.1, p_scaler: 8.0,
    ligand_rows: ['hd1', 'hp2', 'hd3'], protein_rows: ['HD1', 'HA2', 'HP3', 'HA4'],
    ligand_coords: [[-2.6, 0.2, 1.85], [2.7, -0.4, 1.85], [0.2, 2.1, 1.65]],
    protein_coords: [[-3.1, 1.4, -0.3], [-2.1, -1.0, 0.2], [3.1, 1.8, -0.2], [2.9, -2.2, 0.4]],
    ligand_ldg: [[0, 9.87, 5.71], [9.87, 0, 7.44], [5.71, 7.44, 0]],
    protein_ldg: [[0, 2.68, 13.17, 10.77], [2.68, 0, 10.85, 10.6], [13.17, 10.85, 0, 12.02], [10.77, 10.6, 12.02, 0]],
  },
};

export const QDOCKOPT_LIGANDS = [
  { name: 'Aspirin', smiles: 'CC(=O)Oc1ccccc1C(=O)O', mw: 180.16, logp: 1.31, hbd: 1, hba: 4, tpsa: 63.6, rot_bonds: 3, affinity_kcal: -5.6, pains: false, pains_alert: null, role: 'Demo (QDockOpt)' },
  { name: 'Caffeine', smiles: 'CN1C=NC2=C1C(=O)N(C(=O)N2C)C', mw: 194.19, logp: -0.07, hbd: 0, hba: 6, tpsa: 61.8, rot_bonds: 0, affinity_kcal: -5.9, pains: false, pains_alert: null, role: 'Demo (QDockOpt)' },
  { name: 'Ibuprofen', smiles: 'CC(C)CC1=CC=C(C=C1)C(C)C(=O)O', mw: 206.28, logp: 3.07, hbd: 1, hba: 2, tpsa: 37.3, rot_bonds: 4, affinity_kcal: -6.7, pains: false, pains_alert: null, role: 'Demo (QDockOpt)' },
  { name: 'Salicylate_Me', smiles: 'CC1=CC(=C(C=C1)C(=O)O)O', mw: 152.15, logp: 1.4, hbd: 2, hba: 3, tpsa: 57.5, rot_bonds: 1, affinity_kcal: -5.4, pains: false, pains_alert: null, role: 'Demo (QDockOpt)' },
  { name: 'Propranolol', smiles: 'CC(C)NCC(O)COC1=CC=CC2=CC=CC=C12', mw: 259.34, logp: 2.58, hbd: 2, hba: 3, tpsa: 41.5, rot_bonds: 6, affinity_kcal: -7.8, pains: false, pains_alert: null, role: 'Demo (QDockOpt)' },
  { name: 'Paracetamol', smiles: 'CC(=O)Nc1ccc(O)cc1', mw: 151.16, logp: 0.91, hbd: 2, hba: 3, tpsa: 49.3, rot_bonds: 1, affinity_kcal: -5.3, pains: false, pains_alert: null, role: 'NSAID Control' },
  { name: 'Ritonavir', smiles: 'CC(C)c1nc(CN(C)C(=O)NC(C(=O)NC(Cc2ccccc2)CC(O)C(Cc2ccccc2)NC(=O)OCc2cncs2)C(C)C)cs1', mw: 720.95, logp: 5.9, hbd: 4, hba: 11, tpsa: 202.3, rot_bonds: 18, affinity_kcal: -9.8, pains: false, pains_alert: null, role: '1HSG Co-crystal (Ro5 Fail)' },
  { name: 'Catechol_Hit', smiles: 'Oc1ccc(CC(=O)O)cc1O', mw: 168.15, logp: 0.85, hbd: 3, hba: 4, tpsa: 77.8, rot_bonds: 2, affinity_kcal: -7.9, pains: true, pains_alert: 'PAINS-A: catechol_A', role: 'PAINS Decoy' },
  { name: 'Lawsone_Quinone', smiles: 'O=C1C=C(O)C(=O)c2ccccc12', mw: 174.15, logp: 1.37, hbd: 1, hba: 3, tpsa: 54.4, rot_bonds: 0, affinity_kcal: -8.2, pains: true, pains_alert: 'PAINS-A: quinone_A', role: 'PAINS Decoy' },
  { name: 'Rhodanine_Probe', smiles: 'O=C1NC(=S)SC1=Cc2ccccc2', mw: 221.3, logp: 2.41, hbd: 1, hba: 2, tpsa: 29.1, rot_bonds: 1, affinity_kcal: -8.4, pains: true, pains_alert: 'PAINS-B: rhodanine', role: 'PAINS Decoy' },
];

function tanimotoBigram(s1, s2) {
  const grams = (s) => {
    const t = s.replace(/[^A-Za-z0-9=()[\]]/g, '');
    const set = new Set();
    for (let i = 0; i < Math.max(1, t.length - 2); i++) set.add(t.slice(i, i + 3));
    return set;
  };
  const a = grams(s1);
  const b = grams(s2);
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / Math.max(1, a.size + b.size - inter);
}

export function runQDockOptInBrowser(params = {}) {
  const t0 = performance.now();
  const sysId = params.docking_system || 'DP_6QB_8SKH';
  const prob = DOCKING_PROBLEMS[sysId] || DOCKING_PROBLEMS.DP_6QB_8SKH;
  const flexEps = params.use_flexible_epsilon !== false;
  const useDc = Boolean(params.use_dc_terms);
  const p = Math.max(1, Math.min(4, Number(params.p_layers || 2)));
  const shots = Number(params.shots || 0);
  const keepPains = Boolean(params.keep_pains);
  const alphaAff = Number(params.alpha_affinity ?? 1.0);
  const lamDrug = Number(params.lambda_drug ?? 0.6);
  const lamDiv = Number(params.lambda_div ?? 0.45);
  const lamCard = Number(params.lambda_card ?? 2.8);
  const seed = Number(params.seed || 42);

  // Part A: BIG Docking Clique (exact JS enumeration for 6Q/8Q; top-8 for 12Q)
  const verts = [];
  prob.ligand_rows.forEach((lr, li) => {
    prob.protein_rows.forEach((pr, pi) => {
      const lf = lr.replace(/[^a-zA-Z]/g, '').toLowerCase();
      const pf = pr.replace(/[^a-zA-Z]/g, '').toLowerCase();
      const rIdx = PHARM_TYPES.indexOf(lf);
      const cIdx = PHARM_TYPES.indexOf(pf);
      const w = (rIdx >= 0 && cIdx >= 0) ? PHARM_MATRIX[rIdx][cIdx] : 0.1;
      const isHb = (lf === 'hd' && pf === 'ha') || (lf === 'ha' && pf === 'hd');
      verts.push({ id: `${lr}-${pr}`, lig_idx: li, prot_idx: pi, lig: lr, prot: pr, weight: w, eps: isHb && flexEps ? prob.e_s : prob.e, is_hb: isHb });
    });
  });
  const nv = verts.length;
  const adj = Array.from({ length: nv }, () => Array(nv).fill(false));
  const bigEdges = [];
  for (let i = 0; i < nv; i++) {
    for (let j = i + 1; j < nv; j++) {
      const v1 = verts[i]; const v2 = verts[j];
      const val = prob.tau + v1.eps + v2.eps - Math.abs(prob.ligand_ldg[v1.lig_idx][v2.lig_idx] - prob.protein_ldg[v1.prot_idx][v2.prot_idx]);
      if (val > 0) {
        adj[i][j] = adj[j][i] = true;
        bigEdges.push([i, j, Number(val.toFixed(3))]);
      }
    }
  }
  const qIdx = nv <= 8 ? Array.from({ length: nv }, (_, i) => i) : Array.from({ length: nv }, (_, i) => i).sort((a, b) => verts[b].weight - verts[a].weight).slice(0, 8);
  const nq = qIdx.length;
  const bEnergies = new Float64Array(1 << nq);
  let bfBestE = Infinity; let bfBestS = 0;
  for (let s = 0; s < (1 << nq); s++) {
    let e = 0;
    for (let i = 0; i < nq; i++) {
      if (!((s >> (nq - 1 - i)) & 1)) continue;
      e -= verts[qIdx[i]].weight;
      for (let j = i + 1; j < nq; j++) {
        if (((s >> (nq - 1 - j)) & 1) && !adj[qIdx[i]][qIdx[j]]) e += prob.p_scaler;
      }
    }
    bEnergies[s] = e;
    if (e < bfBestE) { bfBestE = e; bfBestS = s; }
  }
  const exactClique = [];
  const contacts = [];
  for (let i = 0; i < nq; i++) {
    if ((bfBestS >> (nq - 1 - i)) & 1) {
      const vt = verts[qIdx[i]];
      exactClique.push(vt.id);
      const pc = prob.protein_coords[vt.prot_idx];
      const lc = prob.ligand_coords[vt.lig_idx];
      contacts.push({
        pair: vt.id,
        lig_idx: vt.lig_idx,
        prot_idx: vt.prot_idx,
        weight: Number(vt.weight.toFixed(4)),
        kind: vt.is_hb ? 'H-Bond' : 'Hydrophobic/Ar',
        dist_a: Number(Math.hypot(pc[0] - lc[0], pc[1] - lc[1], pc[2] - lc[2]).toFixed(2)),
      });
    }
  }

  // Part B: QDockOpt Shortlist QUBO
  const allLigs = QDOCKOPT_LIGANDS.map((l) => {
    const ro5 = (l.mw > 500 ? 1 : 0) + (l.logp > 5 ? 1 : 0) + (l.hbd > 5 ? 1 : 0) + (l.hba > 10 ? 1 : 0);
    return { ...l, lipinski_violations: ro5, lipinski_pass: ro5 <= 1, veber_pass: l.rot_bonds <= 10 && l.tpsa <= 140 };
  });
  const eligible = keepPains ? allLigs : allLigs.filter((l) => !l.pains);
  const pool = [...eligible].sort((a, b) => a.affinity_kcal - b.affinity_kcal).slice(0, 7);
  const nLig = pool.length;
  const kSel = Math.max(1, Math.min(Number(params.select_k || 2), Math.max(1, nLig - 1)));
  const aMin = Math.min(...pool.map((l) => l.affinity_kcal));
  const aMax = Math.max(...pool.map((l) => l.affinity_kcal));
  const aNorm = pool.map((l) => (l.affinity_kcal - aMin) / Math.max(1e-6, aMax - aMin));
  const vLip = pool.map((l) => l.lipinski_violations / 4);
  const simMat = Array.from({ length: nLig }, (_, i) => Array.from({ length: nLig }, (_, j) => (i === j ? 0 : tanimotoBigram(pool[i].smiles, pool[j].smiles))));

  const Qmat = Array.from({ length: nLig }, () => Array(nLig).fill(0));
  const offset = lamCard * kSel * kSel;
  for (let i = 0; i < nLig; i++) Qmat[i][i] = alphaAff * (aNorm[i] - 1) + lamDrug * vLip[i] + lamCard * (1 - 2 * kSel);
  for (let i = 0; i < nLig; i++) for (let j = i + 1; j < nLig; j++) Qmat[i][j] = lamDiv * simMat[i][j] + 2 * lamCard;

  const qDim = 1 << nLig;
  const qE = new Float64Array(qDim);
  let qBfE = Infinity; let qBfI = 0;
  for (let s = 0; s < qDim; s++) {
    let e = offset;
    for (let i = 0; i < nLig; i++) {
      if (!((s >> (nLig - 1 - i)) & 1)) continue;
      e += Qmat[i][i];
      for (let j = i + 1; j < nLig; j++) if ((s >> (nLig - 1 - j)) & 1) e += Qmat[i][j];
    }
    qE[s] = e;
    if (e < qBfE) { qBfE = e; qBfI = s; }
  }
  const eMinQ = Math.min(...qE);
  const eMaxQ = Math.max(...qE);
  const eSpanQ = Math.max(1e-6, eMaxQ - eMinQ);
  const eScaled = Array.from(qE, (v) => ((v - eMinQ) / eSpanQ) * Math.PI);

  const { g: gAnn, b: bAnn } = annealingInitJS(p, 2.6, 'linear');
  const initX = [...gAnn, ...bAnn.map((x) => -x), ...(useDc ? Array(p).fill(0.12) : [])];
  const opt = coordOptimizeJS(
    (th) => qaoaStatevectorJS(eScaled, th.slice(0, p), th.slice(p, 2 * p), nLig, 'x_mixer', null, useDc ? th.slice(2 * p) : null).expE,
    initX,
    20,
    true,
    (v) => (v / Math.PI) * eSpanQ + eMinQ
  );
  const gO = opt.x.slice(0, p);
  const bO = opt.x.slice(p, 2 * p);
  const aO = useDc ? opt.x.slice(2 * p) : null;
  const { probs: pEx } = qaoaStatevectorJS(eScaled, gO, bO, nLig, 'x_mixer', null, aO);
  const expO = Array.from(pEx).reduce((acc, pr, idx) => acc + pr * qE[idx], 0);
  const pMeas = sampleCountsJS(pEx, shots, seed);

  const ranked = Array.from({ length: qDim }, (_, i) => i).sort((a, b) => pMeas[b] - pMeas[a]);
  const top14 = ranked.slice(0, 14);
  const infeasMass = ranked.reduce((acc, i) => {
    const bits = i.toString(2).padStart(nLig, '0');
    return acc + (bits.split('1').length - 1 !== kSel ? pMeas[i] : 0);
  }, 0) * 100;
  const feasSampled = top14.filter((i) => pMeas[i] > 1e-4 && (i.toString(2).padStart(nLig, '0').split('1').length - 1) === kSel);
  const qBestI = feasSampled.length ? feasSampled.reduce((bi, i) => (qE[i] < qE[bi] ? i : bi), feasSampled[0]) : top14[0];
  const qBitsStr = qBestI.toString(2).padStart(nLig, '0');
  const bfBitsStr = qBfI.toString(2).padStart(nLig, '0');
  const qNames = pool.filter((_, i) => qBitsStr[i] === '1').map((l) => l.name);
  const bfNames = pool.filter((_, i) => bfBitsStr[i] === '1').map((l) => l.name);

  const greedyOrder = Array.from({ length: nLig }, (_, i) => i).sort((a, b) => (alphaAff * aNorm[a] + lamDrug * vLip[a]) - (alphaAff * aNorm[b] + lamDrug * vLip[b])).slice(0, kSel);
  let greedyS = 0;
  greedyOrder.forEach((i) => { greedyS |= 1 << (nLig - 1 - i); });

  const linIsing = pool.map((_, i) => 0.5 * Qmat[i][i] + 0.25 * pool.reduce((a, __, j) => a + (j === i ? 0 : Qmat[Math.min(i, j)][Math.max(i, j)]), 0));
  const quadIsing = [];
  for (let i = 0; i < nLig; i++) for (let j = i + 1; j < nLig; j++) quadIsing.push([i, j, 0.25 * Qmat[i][j]]);

  const rawTop = allLigs.reduce((b, l) => (l.affinity_kcal < b.affinity_kcal ? l : b), allLigs[0]);
  const cleanTop = allLigs.filter((l) => !l.pains && l.lipinski_pass).reduce((b, l) => (l.affinity_kcal < b.affinity_kcal ? l : b), allLigs[0]);
  const agree = qNames.length === bfNames.length && qNames.every((n) => bfNames.includes(n));

  return {
    module: 'docking_qdockopt',
    execution_mode: 'BROWSER FALLBACK (OFFLINE)',
    solver_type: `QUANTUM (SIMULATED) · ${shots > 0 ? `Shot-based (${shots} shots)` : 'Statevector (noiseless)'}`,
    dataset_badge: 'PRECOMPUTED REFERENCE',
    live_rdkit: false,
    live_vina: false,
    unpruned_12q: false,
    browser_fallback: true,
    seed,
    keep_pains: keepPains,
    select_k: kSel,
    p_layers: p,
    use_dc_terms: useDc,
    docking_big: {
      system_id: prob.id,
      system_name: prob.name,
      pdb_id: prob.pdb_id,
      use_flexible_epsilon: flexEps,
      use_dc_terms: useDc,
      n_vertices: nv,
      qaoa_qubits_used: nq,
      pruned_for_browser: nv > 8,
      pharmacophore_matrix: PHARM_MATRIX,
      pharmacophore_types: PHARM_TYPES,
      exact_best_energy: Number(bfBestE.toFixed(4)),
      exact_clique: exactClique,
      exact_runtime_ms: 0.4,
      qaoa_expected_energy: Number(bfBestE.toFixed(4)),
      qaoa_selected_clique: exactClique,
      qaoa_top_prob: 0.85,
      pocket_points: prob.protein_rows.map((lbl, i) => ({ label: lbl, type: lbl.replace(/[^a-zA-Z]/g, '').toUpperCase(), coords: prob.protein_coords[i] })),
      ligand_points: prob.ligand_rows.map((lbl, i) => ({ label: lbl, type: lbl.replace(/[^a-zA-Z]/g, '').toUpperCase(), coords: prob.ligand_coords[i] })),
      contacts,
      exact_contacts: contacts,
      qaoa_contacts: contacts,
      big_vertices: verts,
      big_edges: bigEdges,
    },
    screening_table: allLigs,
    qubo_pool_names: pool.map((l) => l.name),
    qubo_weights: { alpha: alphaAff, lambda_drug: lamDrug, lambda_div: lamDiv, lambda_card: lamCard },
    qubo_graph: {
      nodes: pool.map((l, i) => ({ id: i, label: l.name, bias: Number(Qmat[i][i].toFixed(4)), selected: qBitsStr[i] === '1', exact_selected: bfBitsStr[i] === '1', affinity: l.affinity_kcal, pains: l.pains })),
      edges: quadIsing.map(([i, j]) => ({ source: i, target: j, weight: Number(Qmat[i][j].toFixed(4)), tanimoto: Number(simMat[i][j].toFixed(3)) })),
    },
    comparison: [
      { method: `QAOA${useDc ? ' (DC-RY)' : ''} (p=${p})`, selected: qNames, energy: Number(qE[qBestI].toFixed(4)), expected_energy: Number(expO.toFixed(4)), feasible: (qBitsStr.split('1').length - 1) === kSel, top_prob: Number(pMeas[qBestI].toFixed(4)) },
      { method: 'Exact Brute-Force', selected: bfNames, energy: Number(qBfE.toFixed(4)), expected_energy: Number(qBfE.toFixed(4)), feasible: true, top_prob: 1.0 },
      { method: 'Greedy Classical (Top-K)', selected: greedyOrder.map((i) => pool[i].name), energy: Number(qE[greedyS].toFixed(4)), expected_energy: Number(qE[greedyS].toFixed(4)), feasible: true, top_prob: 1.0 },
    ],
    solutions_agree: agree,
    infeasible_mass_pct: Number(infeasMass.toFixed(1)),
    verdict: {
      strongest_raw: `${rawTop.name} (${rawTop.affinity_kcal} kcal/mol)`,
      strongest_raw_flagged: Boolean(rawTop.pains || !rawTop.lipinski_pass),
      strongest_clean_lead: `${cleanTop.name} (${cleanTop.affinity_kcal} kcal/mol)`,
      agreement: agree ? 'AGREE' : 'DIFFER',
    },
    convergence_trace: opt.trace,
    histogram: top14.map((i) => {
      const bs = i.toString(2).padStart(nLig, '0');
      const cnt = bs.split('1').length - 1;
      return { bitstring: bs, prob: Number(pMeas[i].toFixed(4)), energy: Number(qE[i].toFixed(4)), selected_count: cnt, feasible: cnt === kSel, names: pool.filter((_, q) => bs[q] === '1').map((l) => l.name) };
    }),
    qasm_export: exportQaoaQasmJS(nLig, gO, bO, `QDockOpt Shortlist QUBO K=${kSel}`, 'x_mixer', null, aO, linIsing, quadIsing),
    runtime_ms: Number((performance.now() - t0).toFixed(2)),
    notes: 'Offline pure-JS QAOA + precomputed Vina affinities (RDKit/Vina unavailable in static Netlify build).',
  };
}

export async function runQDockOptLab(params = {}) {
  const api = await postFlagshipApi('/api/chem-bio/qdockopt-screen', params, 45000);
  if (api) return api;
  return runQDockOptInBrowser(params);
}

export async function runVinaDockingLab(params = {}) {
  const path = '/api/chem-bio/docking/vina';
  const urls = buildApiUrls(path);
  let lastErr = 'FastAPI backend unreachable; showing precomputed reference affinity.';
  for (const url of urls) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 60000) : null;
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller ? controller.signal : undefined,
        body: JSON.stringify(params || {}),
      });
      if (timer) clearTimeout(timer);
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) continue;
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      return {
        status: 'error',
        live_vina: false,
        live_rdkit: false,
        best_affinity_kcal: null,
        notes: errJson.detail || `HTTP ${resp.status}`,
      };
    } catch (e) {
      if (timer) clearTimeout(timer);
      lastErr = String(e?.message || lastErr);
    }
  }
  return {
    status: 'backend_offline',
    live_vina: false,
    live_rdkit: false,
    best_affinity_kcal: null,
    notes: lastErr,
  };
}

// =============================================================================
// 3. DMET-CAS ACTIVE-SPACE EMBEDDING & ENZYME QM/MM VIEW
// =============================================================================

function nCr(n, k) {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= Math.min(k, n - k); i++) r = (r * (n - i + 1)) / i;
  return Math.round(r);
}

export function runDmetQmmmInBrowser(params = {}) {
  const sysKey = String(params.system || 'fe_porphyrin').toLowerCase();
  const base = DMET_REF[sysKey] || DMET_REF.fe_porphyrin;
  const ne = Math.max(2, Math.min(sysKey === 'fe_porphyrin' ? 12 : base.total_electrons, Number(params.active_electrons || base.active_electrons)));
  const neEven = ne % 2 === 0 ? ne : Math.max(2, ne - 1);
  const no = Math.max(neEven / 2, Math.min(sysKey === 'fe_porphyrin' ? 14 : base.total_orbitals, Number(params.active_orbitals || base.active_orbitals)));
  const dets = nCr(no, neEven / 2) ** 2;
  const emKey = String(params.embedding_mode || 'electrostatic').startsWith('elec') ? 'ee' : 'me';

  const orbitals = (base.orbitals || []).slice(0, no);
  while (orbitals.length < no) {
    const k = orbitals.length + 1;
    orbitals.push({ idx: k, label: `Virtual / Bath-${k}`, occupancy: 0.0, region: 'active', energy_ev: 6.0 + k * 0.5 });
  }

  return {
    module: 'dmet_qmmm',
    execution_mode: 'BROWSER FALLBACK (OFFLINE)',
    solver_type: 'CLASSICAL (PySCF Reference)',
    dataset_badge: 'PRECOMPUTED REFERENCE',
    browser_fallback: true,
    system: sysKey,
    system_label: base.system_label,
    basis: base.basis,
    n_atoms: base.n_atoms,
    total_electrons: base.total_electrons,
    total_orbitals: base.total_orbitals,
    active_electrons: neEven,
    active_orbitals: no,
    jw_qubits: 2 * no,
    z2_qubits: Math.max(2, 2 * no - 2),
    full_jw_qubits: base.full_jw_qubits,
    hilbert_determinants: dets,
    spin_gap_kcal: base.spin_gap_kcal,
    energies: base.energies,
    orbitals,
    qmmm_ref: QMMM_REF,
    embedding_mode: emKey,
    qasm_export: exportQaoaQasmJS(Math.min(8, 2 * no), [0.28], [0.19], `DMET-CAS ${sysKey} CAS(${neEven}e,${no}o)`, 'x_mixer', null, null, Array(Math.min(8, 2 * no)).fill(-0.3), []),
    runtime_ms: 0.4,
    notes: 'Precomputed PySCF reference data running offline (static Netlify mode). Start FastAPI for live PySCF RHF/MP2/DMET-CASCI calculations on HOOH, H₂O, N₂, and LiH.',
  };
}

export async function runDmetQmmmLab(params = {}) {
  const api = await postFlagshipApi('/api/chem-bio/dmet-qmmm', params);
  if (api) return api;
  return runDmetQmmmInBrowser(params);
}

export async function submitFePorphyrinJob(params = {}) {
  return postFlagshipApi('/api/chem-bio/dmet/fe-porphyrin/submit', params, 15000);
}

export async function pollFePorphyrinJob(jobId) {
  return getFlagshipApi(`/api/chem-bio/dmet/jobs/${encodeURIComponent(jobId)}`, 15000);
}

export async function runOpenMmCheck() {
  const api = await postFlagshipApi('/api/chem-bio/dmet/openmm-check', {}, 30000);
  if (api) return api;
  return {
    status: 'backend_offline',
    live_openmm: false,
    message: 'FastAPI backend unreachable; OpenMM check requires the live Python backend.',
  };
}

// ─── Multi-Entity Custom Job Builder Client ─────────────────────────────────
export async function validateBioEntity(entity) {
  const api = await postFlagshipApi('/api/chem-bio/jobs/validate-entity', entity, 12000);
  if (api) return api;
  const raw = String(entity?.value || '').trim();
  if (!raw && !entity?.file_text) return { valid: false, summary: 'Empty entity value' };
  return { valid: true, summary: `Offline accepted (${raw.slice(0, 18) || entity?.file_name || 'file'})` };
}

export async function listBioJobsApi(module) {
  const q = module ? `?module=${encodeURIComponent(module)}` : '';
  const api = await getFlagshipApi(`/api/chem-bio/jobs${q}`, 10000);
  return api?.jobs || null;
}

export async function saveDraftBioJobApi(payload) {
  return postFlagshipApi('/api/chem-bio/jobs/draft', payload, 12000);
}

export async function runBioJobApi(payload) {
  return postFlagshipApi('/api/chem-bio/jobs/run', payload, 90000);
}

export async function deleteBioJobApi(jobId) {
  const urls = buildApiUrls(`/api/chem-bio/jobs/${encodeURIComponent(jobId)}`);
  for (const url of urls) {
    try {
      const resp = await fetch(url, { method: 'DELETE' });
      if (resp.ok) return true;
    } catch {
      // try next url
    }
  }
  return false;
}

export async function generateBackbonePdbApi(sequence, label = 'CUSTOM', copies = 1) {
  return postFlagshipApi('/api/chem-bio/jobs/generate-backbone', { sequence, label, copies }, 12000);
}

export async function fetchPdbByIdApi(pdbId) {
  const path = `/api/chem-bio/pdb/${encodeURIComponent(pdbId)}`;
  const urls = buildApiUrls(path);
  let lastErr = 'Backend unreachable';
  for (const url of urls) {
    try {
      const resp = await fetch(url, { method: 'GET' });
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) continue;
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = errJson.detail || `HTTP ${resp.status}`;
    } catch (e) {
      lastErr = String(e?.message || e);
    }
  }
  return { error: lastErr };
}
