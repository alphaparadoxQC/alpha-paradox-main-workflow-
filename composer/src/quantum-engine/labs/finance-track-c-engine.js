/**
 * Quantum Finance Lab — Track C (Allied Programs: #13 to #15) Offline Pure-JS Engine (Audited).
 * #14 Supply-Chain uses real clean-room QAOA statevector (`finance-qaoa-core.js`, no fake probs!).
 */
import { buildApiUrls } from './universal-labs-api.js';
import { exportIsingQaoaQasmJS, solveQaoaAdvancedJS } from './finance-qaoa-core.js';

function prioritizedUrls(path) {
  const urls = buildApiUrls(path);
  const localFirst = urls.filter((u) => u.startsWith('http://127.0.0.1:8000') || u.startsWith('http://localhost:8000'));
  const rest = urls.filter((u) => !localFirst.includes(u));
  return [...localFirst, ...rest];
}

async function postApi(path, body, timeoutMs = 8000) {
  for (const url of prioritizedUrls(path)) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl?.signal });
      const ct = (r.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html') || !r.ok) continue;
      const d = await r.json();
      if (d && typeof d === 'object') return { ...d, browser_fallback: false, backend_mode: 'FASTAPI SCIENTIFIC BACKEND' };
    } catch {
      // fall back cleanly on abort/offline/CORS
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  return null;
}

function makeRng(seed = 42) {
  let a = (seed >>> 0) || 42;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const poisson = (lam) => {
    const L = Math.exp(-lam); let k = 0; let p = 1;
    do { k++; p *= rand(); } while (p > L);
    return k - 1;
  };
  const binomial = (n, p) => { let h = 0; for (let i = 0; i < n; i++) if (rand() < p) h++; return h; };
  return { rand, poisson, binomial };
}

function mlqaeJS(trueProb, shots = 120, seed = 42) {
  const p = Math.min(0.999, Math.max(1e-5, trueProb));
  const thT = Math.asin(Math.sqrt(p));
  const rng = makeRng(seed);
  const schedule = [0, 1, 2, 4, 8].map((m) => {
    const k = 2 * m + 1;
    const pm = Math.pow(Math.sin(k * thT), 2);
    const hits = rng.binomial(shots, pm);
    return { power: m, rotations: k, hits, shots, empirical_prob: Number((hits / shots).toFixed(4)), exact_prob: Number(pm.toFixed(4)) };
  });
  let bestTh = thT; let bestLl = -1e18;
  for (let i = 1; i < 800; i++) {
    const th = (i / 800) * (Math.PI * 0.5);
    let ll = 0;
    for (const s of schedule) {
      const pg = Math.min(1 - 1e-12, Math.max(1e-12, Math.pow(Math.sin(s.rotations * th), 2)));
      ll += s.hits * Math.log(pg) + (s.shots - s.hits) * Math.log(1 - pg);
    }
    if (ll > bestLl) { bestLl = ll; bestTh = th; }
  }
  const est = Math.pow(Math.sin(bestTh), 2);
  return { true_prob: Number(p.toFixed(5)), estimate: Number(est.toFixed(5)), abs_error: Number(Math.abs(est - p).toFixed(5)), oracle_queries: schedule.reduce((a, s) => a + s.shots * s.rotations, 0), schedule };
}

export function runInsuranceInBrowser({ lambda_freq = 2.4, pareto_alpha = 2.2, attachment = 4.0, limit = 6.0, seed = 42 } = {}) {
  const rng = makeRng(seed); const n = 5000;
  const losses = [];
  for (let s = 0; s < n; s++) {
    const c = rng.poisson(lambda_freq); let sum = 0;
    for (let i = 0; i < c; i++) sum += 0.5 * Math.pow(Math.max(1 - rng.rand(), 1e-7), -1 / pareto_alpha);
    losses.push(Math.min(sum, 50));
  }
  losses.sort((a, b) => a - b);
  const attachP = losses.filter((l) => l > attachment).length / n;
  const exP = losses.filter((l) => l > attachment + limit).length / n;
  const expLayer = losses.reduce((a, l) => a + Math.min(Math.max(0, l - attachment), limit), 0) / n;
  const var99 = losses[Math.floor(0.99 * n)];
  const tail = losses.filter((l) => l >= var99);
  const tvar99 = tail.reduce((a, b) => a + b, 0) / Math.max(1, tail.length);
  const mlqaeLayer = mlqaeJS(expLayer / Math.max(limit, 1e-6), 120, seed + 1);
  mlqaeLayer.estimate_loss = Number((mlqaeLayer.estimate * limit).toFixed(4));
  const epCurve = Array.from({ length: 14 }, (_, i) => {
    const x = 0.5 + (15.5 * i) / 13;
    return { loss: Number(x.toFixed(2)), ep_prob: Number((losses.filter((l) => l > x).length / n).toFixed(4)) };
  });
  return {
    module: 'insurance_actuarial', backend_mode: 'BROWSER FALLBACK (OFFLINE)', browser_fallback: true, qasm: null,
    data_provenance: 'BENCHMARK SYNTHETIC (Compound Poisson-Pareto)', quantum_provenance: 'QUANTUM (SIMULATED) · Shot-based (120 shots/power)',
    metrics: {
      expected_aggregate_loss: Number((losses.reduce((a, b) => a + b, 0) / n).toFixed(3)),
      expected_layer_loss_mc: Number(expLayer.toFixed(4)),
      attachment_prob_mc: Number(attachP.toFixed(4)),
      exhaustion_prob_mc: Number(exP.toFixed(4)),
      var_99: Number(var99.toFixed(3)), tvar_99: Number(tvar99.toFixed(3)),
      rate_on_line_pct: Number(((expLayer / Math.max(limit, 1e-6)) * 100).toFixed(2)),
    },
    mlqae_attach: mlqaeJS(attachP, 120, seed),
    mlqae_layer: mlqaeLayer,
    ep_curve: epCurve,
  };
}

export function runSupplyChainInBrowser({ liquidity_target = 26, counterparty_cap = 16, qaoa_reps = 2, init_strategy = 'linear_ramp', optimizer = 'COBYLA', shots = 0, seed = 42 } = {}) {
  const invoices = [
    { id: 'INV_T1_A', buyer: 'OEM_Alpha', amount: 10.0, apr: 0.052, due_days: 60 },
    { id: 'INV_T1_B', buyer: 'OEM_Alpha', amount: 8.0, apr: 0.058, due_days: 90 },
    { id: 'INV_T2_C', buyer: 'Tier1_Beta', amount: 9.0, apr: 0.074, due_days: 60 },
    { id: 'LC_EXP_D', buyer: 'Global_Gamma', amount: 11.0, apr: 0.049, due_days: 120 },
    { id: 'INV_T2_E', buyer: 'Tier1_Beta', amount: 7.0, apr: 0.066, due_days: 45 },
  ];
  const rows = []; const energies = [];
  for (let m = 0; m < 32; m++) {
    const x = Array.from({ length: 5 }, (_, q) => (m >> q) & 1);
    const liq = invoices.reduce((a, inv, i) => a + inv.amount * x[i], 0);
    const cost = invoices.reduce((a, inv, i) => a + inv.amount * inv.apr * (inv.due_days / 365) * x[i], 0);
    const used = {};
    invoices.forEach((inv, i) => { if (x[i]) used[inv.buyer] = (used[inv.buyer] || 0) + inv.amount; });
    const cv = Object.values(used).reduce((a, v) => a + Math.max(0, v - counterparty_cap), 0);
    const ls = Math.max(0, liquidity_target - liq);
    const obj = cost + 0.35 * ls * ls + 0.5 * cv * cv;
    energies.push(obj);
    rows.push({ bitstring: x.join(''), selected: invoices.filter((_, i) => x[i]).map((inv) => inv.id), liquidity_raised: Number(liq.toFixed(2)), financing_cost: Number(cost.toFixed(4)), cap_violation: Number(cv.toFixed(2)), feasible: ls <= 1e-9 && cv <= 1e-9, objective: Number(obj.toFixed(4)) });
  }
  const qres = solveQaoaAdvancedJS({ n: 5, energies, reps: qaoa_reps, init_strategy, optimizer, shots, seed });
  const feas = rows.filter((r) => r.feasible);
  const exact = feas.length ? feas.reduce((b, r) => (r.financing_cost < b.financing_cost ? r : b)) : rows[0];
  let gl = 0; let gc = 0; const gUsed = {}; const gSel = [];
  for (const inv of invoices.slice().sort((a, b) => a.apr - b.apr)) {
    if (gl >= liquidity_target) break;
    if ((gUsed[inv.buyer] || 0) + inv.amount <= counterparty_cap) {
      gUsed[inv.buyer] = (gUsed[inv.buyer] || 0) + inv.amount;
      gl += inv.amount; gc += inv.amount * inv.apr * (inv.due_days / 365); gSel.push(inv.id);
    }
  }
  const topIdx = qres.probs.map((p, i) => ({ p, i })).sort((a, b) => b.p - a.p).slice(0, 6);
  return {
    module: 'supply_chain_finance', backend_mode: 'BROWSER FALLBACK (OFFLINE)', browser_fallback: true,
    data_provenance: 'BENCHMARK SYNTHETIC', quantum_provenance: qres.quantum_provenance,
    invoices, liquidity_target, counterparty_cap,
    exact_reference: { ...exact, provenance: 'CLASSICAL' },
    greedy_baseline: { selected: gSel, liquidity_raised: Number(gl.toFixed(2)), financing_cost: Number(gc.toFixed(4)), feasible: gl >= liquidity_target - 1e-9, provenance: 'CLASSICAL' },
    quantum_best: { ...rows[topIdx[0].i], probability: Number(topIdx[0].p.toFixed(4)) },
    top_candidates: topIdx.map(({ p, i }) => ({ ...rows[i], probability: Number(p.toFixed(4)) })),
    qaoa: { reps: qres.reps, init_strategy: qres.init_strategy, optimizer: qres.optimizer, optimizer_note: qres.optimizer_note, gammas: qres.gammas, betas: qres.betas, convergence_trace: qres.convergence_trace },
    qasm: exportIsingQaoaQasmJS(5, qres.h_eff, qres.J_eff, qres.gammas, qres.betas),
  };
}

export function runMacroInBrowser({ coupling = 0.25, shock_size = 1.0 } = {}) {
  const c = Math.max(0, Math.min(0.85, coupling));
  const A = [[1.5, -c], [-c, 1.5]];
  const b = [shock_size, 0.4 * shock_size];
  const det = 2.25 - c * c;
  const xEx = [(1.5 * b[0] + c * b[1]) / det, (c * b[0] + 1.5 * b[1]) / det];
  const norm = Math.hypot(xEx[0], xEx[1]) || 1;
  const xN = [Number((xEx[0] / norm).toFixed(5)), Number((xEx[1] / norm).toFixed(5))];
  const lMin = 1.5 - c; const lMax = 1.5 + c;
  const Phi = [[0.72, -0.18, -0.22], [0.20, 0.68, -0.15], [0.25, 0.45, 0.62]];
  let st = [shock_size, 0, 0];
  const irf = Array.from({ length: 12 }, (_, q) => {
    const row = { quarter: q, gdp: Number(st[0].toFixed(4)), inflation: Number(st[1].toFixed(4)), policy_rate: Number(st[2].toFixed(4)) };
    st = Phi.map((r) => r[0] * st[0] + r[1] * st[1] + r[2] * st[2]);
    return row;
  });
  return {
    module: 'macro_econometrics', backend_mode: 'BROWSER FALLBACK (OFFLINE)', browser_fallback: true, qasm: null,
    data_provenance: 'BENCHMARK SYNTHETIC (Stylized 3-Var VAR / DSGE Matrix)',
    quantum_provenance: 'QUANTUM (SIMULATED) · Ideal Spectral HHL (no state-prep noise)',
    matrix_A: A, vector_b: b, eigenvalues: [Number(lMin.toFixed(4)), Number(lMax.toFixed(4))],
    condition_number_kappa: Number((lMax / lMin).toFixed(3)),
    classical_solution: xEx.map((v) => Number(v.toFixed(5))),
    hhl_normalized_solution: xN, classical_normalized_solution: xN, hhl_state_fidelity: 1.0,
    irf,
    caveat: 'HHL O(log N · κ² · s² / ε) speedup holds only for sparse, well-conditioned matrices with QRAM-like state loading and scalar expectation readout—not full vector output.',
  };
}

export async function runInsuranceLab(p) { return (await postApi('/api/finance/track-c/insurance', p)) || runInsuranceInBrowser(p); }
export async function runSupplyChainLab(p) { return (await postApi('/api/finance/track-c/supply-chain', p)) || runSupplyChainInBrowser(p); }
export async function runMacroLab(p) { return (await postApi('/api/finance/track-c/macro', p)) || runMacroInBrowser(p); }
