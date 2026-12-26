/**
 * Clean-room Advanced QAOA Engine (Pure JS Offline Mirror).
 * Math concepts from Farhi 2014, Zhou et al. PRX 2020 (INTERP), Spall 1998 (SPSA).
 * Zero GPL-3.0 code copied. Exact diagonal cost phase exp(-i gamma E_eff(x)) with
 * normalized energies in [0, 4.0], physical bounds gamma in [0, pi], beta in [0, pi/2],
 * wrapped (-pi, pi] rotation angles, and barrier-separated OpenQASM 2.0 output.
 */

function wrapAngle(theta) {
  let w = ((Number(theta) + Math.PI) % (2 * Math.PI));
  if (w < 0) w += 2 * Math.PI;
  w -= Math.PI;
  return w <= -Math.PI ? Math.PI : w;
}

export function normalizeEnergiesJS(energies, targetSpan = 4.0) {
  const eMin = Math.min(...energies);
  const shifted = energies.map((e) => e - eMin);
  const eSpan = Math.max(...shifted);
  if (eSpan <= 1e-9) return { eEff: shifted.map(() => 0), eMin, scale: 1.0 };
  const scale = eSpan / targetSpan;
  return { eEff: shifted.map((e) => e / scale), eMin, scale };
}

function clipParams(g, b) {
  return {
    g: g.map((v) => Math.max(0, Math.min(Math.PI, v))),
    b: b.map((v) => Math.max(0, Math.min(Math.PI * 0.5, v))),
  };
}

function makeRng(seed = 42) {
  let a = (seed >>> 0) || 42;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { rand };
}

function sampleMultinomial(probs, shots, rng) {
  const sum = probs.reduce((a, b) => a + b, 0) || 1;
  const cdf = []; let acc = 0;
  for (let i = 0; i < probs.length; i++) { acc += probs[i] / sum; cdf.push(acc); }
  const counts = new Array(probs.length).fill(0);
  for (let s = 0; s < shots; s++) {
    const u = rng.rand();
    let lo = 0; let hi = cdf.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cdf[mid] < u) lo = mid + 1; else hi = mid; }
    counts[lo]++;
  }
  return counts.map((c) => c / shots);
}

export function qaoaStatevectorExactJS(n, energies, gammas, betas, initProbs = null) {
  const size = 1 << n;
  const { eEff } = normalizeEnergiesJS(energies);

  const re = new Float64Array(size);
  const im = new Float64Array(size);
  if (initProbs) {
    let ns = 0;
    for (let i = 0; i < size; i++) ns += Math.max(initProbs[i], 1e-6);
    for (let i = 0; i < size; i++) re[i] = Math.sqrt(Math.max(initProbs[i], 1e-6) / ns);
  } else {
    re.fill(1 / Math.sqrt(size));
  }

  for (let p = 0; p < gammas.length; p++) {
    const g = gammas[p]; const b = betas[p];
    for (let i = 0; i < size; i++) {
      const ang = -g * eEff[i];
      const c = Math.cos(ang); const s = Math.sin(ang);
      const rr = re[i]; const ii = im[i];
      re[i] = rr * c - ii * s; im[i] = rr * s + ii * c;
    }
    const cb = Math.cos(b); const sb = Math.sin(b);
    for (let q = 0; q < n; q++) {
      const step = 1 << q;
      for (let i = 0; i < size; i += step * 2) for (let j = 0; j < step; j++) {
        const i0 = i + j; const i1 = i0 + step;
        const r0 = re[i0]; const m0 = im[i0]; const r1 = re[i1]; const m1 = im[i1];
        re[i0] = cb * r0 + sb * m1; im[i0] = cb * m0 - sb * r1;
        re[i1] = cb * r1 + sb * m0; im[i1] = cb * m1 - sb * r0;
      }
    }
  }
  return Array.from({ length: size }, (_, i) => re[i] * re[i] + im[i] * im[i]);
}

function linearRamp(p) {
  const g = Array.from({ length: p }, (_, i) => ((i + 1) / p) * (Math.PI * 0.55));
  const b = Array.from({ length: p }, (_, i) => (1 - (i + 1) / (p + 1)) * (Math.PI * 0.35));
  return { g, b };
}

function interpAngles(pg, pb) {
  const p = pg.length;
  const gp = [0, ...pg, 0]; const bp = [0, ...pb, 0];
  const ng = []; const nb = [];
  for (let i = 1; i <= p + 1; i++) {
    const w = p > 0 ? (i - 1) / p : 0;
    ng.push(Math.max(0, Math.min(Math.PI, w * gp[i - 1] + (1 - w) * gp[i])));
    nb.push(Math.max(0, Math.min(Math.PI * 0.5, w * bp[i - 1] + (1 - w) * bp[i])));
  }
  return { g: ng, b: nb };
}

export function walshIsingJS(n, energies) {
  const size = 1 << n;
  const h = new Array(n).fill(0);
  const J = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let idx = 0; idx < size; idx++) s += energies[idx] * ((idx >> i) & 1 ? -1 : 1);
    h[i] = s / size;
    for (let j = i + 1; j < n; j++) {
      let sj = 0;
      for (let idx = 0; idx < size; idx++) sj += energies[idx] * (((idx >> i) & 1 ? -1 : 1) * ((idx >> j) & 1 ? -1 : 1));
      J[i][j] = sj / size;
    }
  }
  return { h, J };
}

export function solveQaoaAdvancedJS({ n, energies, reps = 2, init_strategy = 'linear_ramp', optimizer = 'COBYLA', shots = 0, initProbs = null, seed = 42 } = {}) {
  const p = Math.max(1, Math.min(Math.round(reps), 4));
  const strat = String(init_strategy || 'linear_ramp').toLowerCase();
  let opt = String(optimizer || 'COBYLA').toUpperCase();
  let optimizer_note = '';
  if (opt === 'SLSQP' && shots > 0) {
    optimizer_note = 'SLSQP requires noiseless statevector; switched to SPSA for shot-based simulation.';
    opt = 'SPSA';
  } else if (opt === 'SLSQP') {
    optimizer_note = 'Noiseless statevector only (finite-difference gradient).';
  }
  const { eEff, scale: energy_scale } = normalizeEnergiesJS(energies);
  const { h: h_eff, J: J_eff } = walshIsingJS(n, eEff);

  const rng = makeRng(seed);
  const useInit = strat === 'warm_start' ? initProbs : null;
  const evalE = (g, b, noisy = false) => {
    const c = clipParams(g, b);
    const pr = qaoaStatevectorExactJS(n, energies, c.g, c.b, useInit);
    const ps = noisy && shots > 0 ? sampleMultinomial(pr, shots, rng) : pr;
    return ps.reduce((a, v, i) => a + v * energies[i], 0);
  };

  const optAtDepth = (curP, g0, b0) => {
    const c0 = clipParams(g0, b0);
    let g = c0.g; let b = c0.b;
    const trace = [];
    let bestE = evalE(g, b, false);
    trace.push(Number(bestE.toFixed(5)));
    if (opt === 'SPSA') {
      let bestG = g.slice(); let bestB = b.slice();
      for (let k = 0; k < 28; k++) {
        const ak = 0.22 / Math.pow(k + 4, 0.602);
        const ck = 0.10 / Math.pow(k + 1, 0.101);
        const dg = g.map(() => (rng.rand() < 0.5 ? -1 : 1));
        const db = b.map(() => (rng.rand() < 0.5 ? -1 : 1));
        const fp = evalE(g.map((v, i) => v + ck * dg[i]), b.map((v, i) => v + ck * db[i]), shots > 0);
        const fm = evalE(g.map((v, i) => v - ck * dg[i]), b.map((v, i) => v - ck * db[i]), shots > 0);
        const diff = (fp - fm) / (2 * ck);
        const nxt = clipParams(
          g.map((v, i) => v - ak * diff * dg[i]),
          b.map((v, i) => v - ak * diff * db[i]),
        );
        g = nxt.g; b = nxt.b;
        const fe = evalE(g, b, false);
        if (fe < bestE) { bestE = fe; bestG = g.slice(); bestB = b.slice(); }
        if (k % 3 === 0 || k === 27) trace.push(Number(bestE.toFixed(5)));
      }
      return { g: bestG, b: bestB, trace };
    }
    const iters = opt === 'SLSQP' ? 24 : 20;
    for (let it = 0; it < iters; it++) {
      const step = (opt === 'SLSQP' ? 0.16 : 0.24) * Math.pow(0.91, it);
      for (let i = 0; i < curP; i++) {
        const og = g[i];
        g[i] = Math.min(Math.PI, og + step); const ep = evalE(g, b, false);
        if (ep < bestE) bestE = ep;
        else { g[i] = Math.max(0, og - step); const em = evalE(g, b, false); if (em < bestE) bestE = em; else g[i] = og; }
        const ob = b[i];
        b[i] = Math.min(Math.PI * 0.5, ob + step); const epb = evalE(g, b, false);
        if (epb < bestE) bestE = epb;
        else { b[i] = Math.max(0, ob - step); const emb = evalE(g, b, false); if (emb < bestE) bestE = emb; else b[i] = ob; }
      }
      if (it % 2 === 0 || it === iters - 1) trace.push(Number(bestE.toFixed(5)));
    }
    return { g, b, trace };
  };

  let res;
  if (strat === 'interp' && p >= 2) {
    const r0 = linearRamp(1);
    let cur = optAtDepth(1, r0.g, r0.b);
    const trace = cur.trace.slice(0, 3);
    for (let d = 2; d <= p; d++) {
      const nxt = interpAngles(cur.g, cur.b);
      cur = optAtDepth(d, nxt.g, nxt.b);
      trace.push(...cur.trace.slice(-4));
    }
    res = { ...cur, trace };
  } else if (strat === 'random') {
    const g0 = Array.from({ length: p }, () => 0.15 + rng.rand() * Math.PI * 0.85);
    const b0 = Array.from({ length: p }, () => 0.08 + rng.rand() * Math.PI * 0.42);
    res = optAtDepth(p, g0, b0);
  } else {
    const r0 = linearRamp(p);
    res = optAtDepth(p, r0.g, r0.b);
  }

  const clipped = clipParams(res.g, res.b);
  const exactProbs = qaoaStatevectorExactJS(n, energies, clipped.g, clipped.b, useInit);
  const probs = shots > 0 ? sampleMultinomial(exactProbs, shots, rng) : exactProbs;
  return {
    probs,
    exact_probs: exactProbs,
    gammas: clipped.g.map((v) => Number(v.toFixed(4))),
    betas: clipped.b.map((v) => Number(v.toFixed(4))),
    h_eff,
    J_eff,
    energy_scale: Number(energy_scale.toFixed(5)),
    reps: p,
    init_strategy: strat,
    optimizer: opt,
    optimizer_note,
    convergence_trace: res.trace,
    quantum_provenance: shots > 0 ? `QUANTUM (SIMULATED) · Shot-based (${shots} shots)` : 'QUANTUM (SIMULATED) · Statevector (noiseless)',
  };
}

export function exportIsingQaoaQasmJS(n, h, J, gammas, betas, angleCutoff = 1e-3, pruneZzTol = 1e-3) {
  const regs = Array.from({ length: n }, (_, q) => `q[${q}]`).join(', ');
  const lines = ['OPENQASM 2.0;', 'include "qelib1.inc";', `qreg q[${n}];`, `creg c[${n}];`];
  for (let q = 0; q < n; q++) lines.push(`h q[${q}];`);
  for (let p = 0; p < gammas.length; p++) {
    lines.push(`barrier ${regs};`);
    for (let q = 0; q < n; q++) {
      const ang = wrapAngle(2 * gammas[p] * h[q]);
      if (Math.abs(ang) > angleCutoff) lines.push(`rz(${ang.toFixed(4)}) q[${q}];`);
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const ang = wrapAngle(2 * gammas[p] * J[i][j]);
      if (Math.abs(J[i][j]) > pruneZzTol && Math.abs(ang) > angleCutoff) {
        lines.push(`cx q[${i}],q[${j}];`, `rz(${ang.toFixed(4)}) q[${j}];`, `cx q[${i}],q[${j}];`);
      }
    }
    lines.push(`barrier ${regs};`);
    const ab = wrapAngle(2 * betas[p]);
    for (let q = 0; q < n; q++) lines.push(`rx(${ab.toFixed(4)}) q[${q}];`);
  }
  lines.push(`barrier ${regs};`);
  for (let q = 0; q < n; q++) lines.push(`measure q[${q}] -> c[${q}];`);
  return lines.join('\n');
}
