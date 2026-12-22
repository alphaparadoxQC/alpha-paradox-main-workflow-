/**
 * TensorCircuit Phase 2 QML / AI-for-Quantum-Systems — NN-VQE Browser Fallback & API Bridge.
 *
 * Adapted from tencent-quantum-lab/tensorcircuit (nnvqe.ipynb) — Apache-2.0 License.
 * Reference: arXiv:2308.01068 (Neural Network Encoded Variational Quantum Algorithms).
 *
 * Runs offline Float64 statevector simulation (capped at 4Q for instant response on
 * static hosting such as alphaparadoxqc.com), flagging `browser_fallback: true`.
 */

import { buildApiUrls } from './universal-labs-api.js';

export const TC_NNVQE_ATTRIBUTION =
  'Adapted from tencent-quantum-lab/tensorcircuit (nnvqe.ipynb) — Apache-2.0 License. ' +
  'Reference: arXiv:2308.01068 (Neural Network Encoded Variational Quantum Algorithms).';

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
  const u1 = Math.max(1e-9, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

function sigmoid(x) {
  return 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, x))));
}

function initZero(n) {
  const dim = 1 << n;
  const re = new Float64Array(dim);
  const im = new Float64Array(dim);
  re[0] = 1.0;
  return { re, im };
}

function applyRx(s, q, n, theta) {
  const dim = 1 << n;
  const bit = 1 << (n - 1 - q);
  const c = Math.cos(theta * 0.5);
  const sn = Math.sin(theta * 0.5);
  const { re, im } = s;
  for (let i = 0; i < dim; i++) {
    if ((i & bit) !== 0) continue;
    const j = i | bit;
    const ar = re[i], ai = im[i], br = re[j], bi = im[j];
    re[i] = c * ar + sn * bi; im[i] = c * ai - sn * br;
    re[j] = sn * ai + c * br; im[j] = -sn * ar + c * bi;
  }
}

function applyRz(s, q, n, theta) {
  const dim = 1 << n;
  const bit = 1 << (n - 1 - q);
  const c = Math.cos(theta * 0.5);
  const sn = Math.sin(theta * 0.5);
  const { re, im } = s;
  for (let i = 0; i < dim; i++) {
    const ar = re[i], ai = im[i];
    if ((i & bit) === 0) { re[i] = c * ar + sn * ai; im[i] = c * ai - sn * ar; }
    else { re[i] = c * ar - sn * ai; im[i] = c * ai + sn * ar; }
  }
}

function applyRxx(s, q1, q2, n, theta) {
  const dim = 1 << n;
  const b1 = 1 << (n - 1 - q1);
  const b2 = 1 << (n - 1 - q2);
  const c = Math.cos(theta * 0.5);
  const sn = Math.sin(theta * 0.5);
  const { re, im } = s;
  const visited = new Uint8Array(dim);
  for (let i = 0; i < dim; i++) {
    if (visited[i]) continue;
    const j = i ^ b1 ^ b2;
    visited[i] = 1; visited[j] = 1;
    const ar = re[i], ai = im[i], br = re[j], bi = im[j];
    re[i] = c * ar + sn * bi; im[i] = c * ai - sn * br;
    re[j] = sn * ai + c * br; im[j] = -sn * ar + c * bi;
  }
}

function applyRzz(s, q1, q2, n, theta) {
  const dim = 1 << n;
  const b1 = 1 << (n - 1 - q1);
  const b2 = 1 << (n - 1 - q2);
  const c = Math.cos(theta * 0.5);
  const sn = Math.sin(theta * 0.5);
  const { re, im } = s;
  for (let i = 0; i < dim; i++) {
    const p = ((i & b1) ? 1 : 0) ^ ((i & b2) ? 1 : 0);
    const sign = p === 0 ? -1 : 1;
    const ar = re[i], ai = im[i];
    re[i] = c * ar - sign * sn * ai;
    im[i] = c * ai + sign * sn * ar;
  }
}

function buildMeraPlan4Q(d) {
  const ops = [];
  let idx = 0;
  for (let q = 0; q < 4; q++) {
    ops.push(['rx', q, idx++], ['rz', q, idx++], ['rx', q, idx++]);
  }
  for (const step of [2, 1]) {
    for (let dep = 0; dep < d; dep++) {
      for (let i = step; i < 4 - step; i += 2 * step) {
        const j = (i + step) % 4;
        ops.push(['rxx', i, idx++, j], ['rzz', i, idx++, j]);
      }
      for (let i = 0; i < 4; i += 2 * step) {
        const j = (i + step) % 4;
        ops.push(['rxx', i, idx++, j], ['rzz', i, idx++, j]);
      }
      for (let i = 0; i < 4; i += step) {
        ops.push(['rx', i, idx++], ['rz', i, idx++]);
      }
    }
  }
  return { count: idx, ops };
}

function evalMeraState(params, n, ops) {
  const s = initZero(n);
  for (const op of ops) {
    if (op[0] === 'rx') applyRx(s, op[1], n, params[op[2]]);
    else if (op[0] === 'rz') applyRz(s, op[1], n, params[op[2]]);
    else if (op[0] === 'rxx') applyRxx(s, op[1], op[3], n, params[op[2]]);
    else applyRzz(s, op[1], op[3], n, params[op[2]]);
  }
  return s;
}

function xxzEnergy(s, n, delta, lamb) {
  const dim = 1 << n;
  let e = 0;
  for (let idx = 0; idx < dim; idx++) {
    const ar = s.re[idx], ai = s.im[idx];
    const p = ar * ar + ai * ai;
    let diag = 0;
    for (let q = 0; q < n; q++) {
      const b0 = (idx >> (n - 1 - q)) & 1;
      const b1 = (idx >> (n - 1 - ((q + 1) % n))) & 1;
      const z0 = b0 === 0 ? 1 : -1;
      const z1 = b1 === 0 ? 1 : -1;
      diag += delta * z0 * z1 + lamb * z0;
      if (b0 !== b1) {
        const fl = idx ^ (1 << (n - 1 - q)) ^ (1 << (n - 1 - ((q + 1) % n)));
        e += 2.0 * (ar * s.re[fl] + ai * s.im[fl]);
      }
    }
    e += p * diag;
  }
  return e;
}

// Accurate ground-state energy via shifted power iteration on 16x16 XXZ (4Q)
function exactXxzGroundEnergy(n, delta, lamb) {
  const dim = 1 << n;
  const applyH = (vr, out) => {
    out.fill(0);
    for (let idx = 0; idx < dim; idx++) {
      let diag = 0;
      for (let q = 0; q < n; q++) {
        const b0 = (idx >> (n - 1 - q)) & 1;
        const b1 = (idx >> (n - 1 - ((q + 1) % n))) & 1;
        const z0 = b0 === 0 ? 1 : -1;
        const z1 = b1 === 0 ? 1 : -1;
        diag += delta * z0 * z1 + lamb * z0;
        if (b0 !== b1) {
          out[idx ^ (1 << (n - 1 - q)) ^ (1 << (n - 1 - ((q + 1) % n)))] += 2.0 * vr[idx];
        }
      }
      out[idx] += diag * vr[idx];
    }
  };
  const shift = n * (Math.abs(delta) + Math.abs(lamb) + 2.5) + 4.0;
  let v = new Float64Array(dim);
  for (let i = 0; i < dim; i++) v[i] = (i % 3 === 0 ? 1 : -0.6) / Math.sqrt(dim);
  const hv = new Float64Array(dim);
  for (let it = 0; it < 140; it++) {
    applyH(v, hv);
    let nrm = 0;
    for (let i = 0; i < dim; i++) {
      const nv = shift * v[i] - hv[i];
      v[i] = nv; nrm += nv * nv;
    }
    const inv = 1 / Math.sqrt(nrm + 1e-12);
    for (let i = 0; i < dim; i++) v[i] *= inv;
  }
  applyH(v, hv);
  let e0 = 0;
  for (let i = 0; i < dim; i++) e0 += v[i] * hv[i];
  return e0;
}

export function runNnVqeInBrowser({
  depth = 1,
  lamb = 0.75,
  hidden_units = 12,
  epochs = 45,
  n_train = 9,
  n_test = 25,
  seed = 42,
} = {}) {
  const t0 = performance.now();
  const n = 4; // capped at 4Q offline for instant browser response
  const d = depth >= 2 ? 2 : 1;
  const H = Math.max(6, Math.min(20, Number(hidden_units) || 12));
  const E = Math.max(20, Math.min(80, Number(epochs) || 45));
  const nTr = Math.max(5, Math.min(13, Number(n_train) || 9));
  const nTe = Math.max(17, Math.min(41, Number(n_test) || 25));
  const rng = makeRng(seed);

  const { count: nCirc, ops } = buildMeraPlan4Q(d);
  const trainDeltas = Array.from({ length: nTr }, (_, i) => -3.0 + (6.0 * i) / (nTr - 1));
  const testDeltas = Array.from({ length: nTe }, (_, i) => -4.0 + (8.0 * i) / (nTe - 1));

  const tEd0 = performance.now();
  const edEnergies = testDeltas.map((dv) => exactXxzGroundEnergy(n, dv, lamb));
  const edMs = performance.now() - tEd0;

  // Lightweight MLP parameters: W1(H), b1(H), W2(nCirc * H), b2(nCirc)
  const w1 = Array.from({ length: H }, () => randn(rng) * 0.25);
  const b1 = new Array(H).fill(0);
  const w2 = Array.from({ length: nCirc * H }, () => randn(rng) * 0.2);
  const b2 = new Array(nCirc).fill(0);

  const forwardWithCache = (dv) => {
    const preH = new Array(H);
    const h = new Array(H);
    for (let i = 0; i < H; i++) {
      preH[i] = w1[i] * dv + b1[i];
      h[i] = Math.max(0, preH[i]);
    }
    const sig = new Array(nCirc);
    const theta = new Array(nCirc);
    for (let k = 0; k < nCirc; k++) {
      let acc = b2[k];
      for (let i = 0; i < H; i++) acc += w2[k * H + i] * h[i];
      const sg = sigmoid(acc);
      sig[k] = sg;
      theta[k] = 2 * Math.PI * sg;
    }
    return { preH, h, sig, theta };
  };
  const forward = (dv) => forwardWithCache(dv).theta;

  // Exact Parameter-Shift gradient dE/dtheta + analytical MLP backprop + Adam
  const tNn0 = performance.now();
  const trainCurve = [];
  const flatLen = w1.length + b1.length + w2.length + b2.length;
  const mW1 = new Array(H).fill(0), vW1 = new Array(H).fill(0);
  const mB1 = new Array(H).fill(0), vB1 = new Array(H).fill(0);
  const mW2 = new Array(nCirc * H).fill(0), vW2 = new Array(nCirc * H).fill(0);
  const mB2 = new Array(nCirc).fill(0), vB2 = new Array(nCirc).fill(0);
  const b1A = 0.9, b2A = 0.999, lrA = 0.06;
  const nnEpochs = Math.min(40, E);

  for (let ep = 0; ep < nnEpochs; ep++) {
    const gW1 = new Array(H).fill(0);
    const gB1 = new Array(H).fill(0);
    const gW2 = new Array(nCirc * H).fill(0);
    const gB2 = new Array(nCirc).fill(0);
    let eSum = 0;
    const invTr = 1 / trainDeltas.length;

    for (const dv of trainDeltas) {
      const { preH, h, sig, theta } = forwardWithCache(dv);
      eSum += xxzEnergy(evalMeraState(theta, n, ops), n, dv, lamb);
      const dLogit = new Array(nCirc);
      for (let k = 0; k < nCirc; k++) {
        const tp = theta.slice(); tp[k] += Math.PI * 0.5;
        const tm = theta.slice(); tm[k] -= Math.PI * 0.5;
        const dEdTh = 0.5 * (
          xxzEnergy(evalMeraState(tp, n, ops), n, dv, lamb) -
          xxzEnergy(evalMeraState(tm, n, ops), n, dv, lamb)
        );
        dLogit[k] = dEdTh * 2 * Math.PI * sig[k] * (1 - sig[k]) * invTr;
        gB2[k] += dLogit[k];
        for (let i = 0; i < H; i++) gW2[k * H + i] += dLogit[k] * h[i];
      }
      for (let i = 0; i < H; i++) {
        if (preH[i] <= 0) continue;
        let dh = 0;
        for (let k = 0; k < nCirc; k++) dh += dLogit[k] * w2[k * H + i];
        gB1[i] += dh;
        gW1[i] += dh * dv;
      }
    }

    if (ep % Math.max(1, Math.floor(nnEpochs / 15)) === 0 || ep === nnEpochs - 1) {
      trainCurve.push({ epoch: ep + 1, mean_energy: Number((eSum * invTr).toFixed(5)) });
    }
    const tStep = ep + 1;
    const c1 = 1 - Math.pow(b1A, tStep);
    const c2 = 1 - Math.pow(b2A, tStep);
    const adamStep = (arr, gArr, mArr, vArr) => {
      for (let i = 0; i < arr.length; i++) {
        mArr[i] = b1A * mArr[i] + (1 - b1A) * gArr[i];
        vArr[i] = b2A * vArr[i] + (1 - b2A) * gArr[i] * gArr[i];
        arr[i] -= lrA * (mArr[i] / c1) / (Math.sqrt(vArr[i] / c2) + 1e-8);
      }
    };
    adamStep(w1, gW1, mW1, vW1);
    adamStep(b1, gB1, mB1, vB1);
    adamStep(w2, gW2, mW2, vW2);
    adamStep(b2, gB2, mB2, vB2);
  }
  const nnTrainMs = performance.now() - tNn0;

  const tInf0 = performance.now();
  const curveData = [];
  const inErrs = [];
  const oodErrs = [];
  for (let i = 0; i < testDeltas.length; i++) {
    const dv = testDeltas[i];
    const eEd = edEnergies[i];
    const eNn = xxzEnergy(evalMeraState(forward(dv), n, ops), n, dv, lamb);
    const rErr = Math.abs(eNn - eEd) / Math.max(1e-9, Math.abs(eEd));
    const inSpan = dv >= -3.0 && dv <= 3.0;
    if (inSpan) inErrs.push(rErr); else oodErrs.push(rErr);
    curveData.push({
      delta: Number(dv.toFixed(3)),
      in_train_span: inSpan,
      ed_energy: Number(eEd.toFixed(5)),
      nnvqe_energy: Number(eNn.toFixed(5)),
      rel_error: Number(rErr.toFixed(5)),
    });
  }
  const nnInfMs = performance.now() - tInf0;

  // Single-Point VQE probes (fast SPSA)
  const probes = [-3.5, 0.0, 3.5];
  let spTotalMs = 0;
  const singleVqeProbes = probes.map((dv) => {
    const eEd = exactXxzGroundEnergy(n, dv, lamb);
    const tp0 = performance.now();
    // Exact Parameter-Shift + Adam for Single-Point VQE baseline
    let pv = Array.from({ length: nCirc }, () => rng() * 2 * Math.PI);
    const mP = new Array(nCirc).fill(0), vP = new Array(nCirc).fill(0);
    for (let st = 0; st < 30; st++) {
      const tStep = st + 1;
      const c1 = 1 - Math.pow(0.9, tStep);
      const c2 = 1 - Math.pow(0.999, tStep);
      const gp = new Array(nCirc);
      for (let k = 0; k < nCirc; k++) {
        const tp = pv.slice(); tp[k] += Math.PI * 0.5;
        const tm = pv.slice(); tm[k] -= Math.PI * 0.5;
        gp[k] = 0.5 * (
          xxzEnergy(evalMeraState(tp, n, ops), n, dv, lamb) -
          xxzEnergy(evalMeraState(tm, n, ops), n, dv, lamb)
        );
      }
      for (let k = 0; k < nCirc; k++) {
        mP[k] = 0.9 * mP[k] + 0.1 * gp[k];
        vP[k] = 0.999 * vP[k] + 0.001 * gp[k] * gp[k];
        pv[k] -= 0.14 * (mP[k] / c1) / (Math.sqrt(vP[k] / c2) + 1e-8);
      }
    }
    const pMs = performance.now() - tp0;
    spTotalMs += pMs;
    const eSp = xxzEnergy(evalMeraState(pv, n, ops), n, dv, lamb);
    const eNn = xxzEnergy(evalMeraState(forward(dv), n, ops), n, dv, lamb);
    return {
      delta: dv,
      region: dv >= -3.0 && dv <= 3.0 ? 'in_dist' : 'extrapolation',
      ed_energy: Number(eEd.toFixed(5)),
      nnvqe_energy: Number(eNn.toFixed(5)),
      single_vqe_energy: Number(eSp.toFixed(5)),
      nnvqe_rel_err: Number((Math.abs(eNn - eEd) / Math.max(1e-9, Math.abs(eEd))).toFixed(5)),
      single_vqe_rel_err: Number((Math.abs(eSp - eEd) / Math.max(1e-9, Math.abs(eEd))).toFixed(5)),
      single_vqe_ms: Number(pMs.toFixed(1)),
    };
  });

  return {
    execution_mode: 'browser_statevector_fallback',
    browser_fallback: true,
    n_qubits: n,
    depth: d,
    lamb,
    hidden_units: H,
    epochs: E,
    lr: 0.14,
    n_train: nTr,
    n_test: nTe,
    seed,
    train_span: [-3.0, 3.0],
    test_span: [-4.0, 4.0],
    param_counts: { nn_weights: flatLen, mera_circuit_params: nCirc },
    metrics: {
      mean_in_dist_rel_err: Number((inErrs.reduce((a, b) => a + b, 0) / Math.max(1, inErrs.length)).toFixed(5)),
      mean_ood_rel_err: Number((oodErrs.reduce((a, b) => a + b, 0) / Math.max(1, oodErrs.length)).toFixed(5)),
      max_rel_err: Number(Math.max(...curveData.map((r) => r.rel_error)).toFixed(5)),
      nn_train_ms: Number(nnTrainMs.toFixed(1)),
      nn_inference_all_ms: Number(nnInfMs.toFixed(2)),
      ed_all_ms: Number(edMs.toFixed(1)),
      single_vqe_3probes_ms: Number(spTotalMs.toFixed(1)),
    },
    curve_data: curveData,
    train_curve: trainCurve,
    single_vqe_probes: singleVqeProbes,
    formula: 'H_XXZ = ∑(XᵢXᵢ₊₁ + YᵢYᵢ₊₁ + ΔZᵢZᵢ₊₁) + λ∑Zᵢ;  θ(Δ) = 2π·σ(W₂ ReLU(W₁Δ+b₁)+b₂);  RelErr = |E_NNVQE − E_ED| / |E_ED|',
    simulator_notice:
      'Running client-side Float64 statevector fallback (capped at 4Q, exact Parameter-Shift + MLP backprop Adam). Connect local FastAPI for PyTorch autograd NN-VQE (4Q/6Q).',
    runtime_ms: Number((performance.now() - t0).toFixed(1)),
    attribution: TC_NNVQE_ATTRIBUTION,
  };
}

export async function runTcNnVqe(params) {
  const urls = buildApiUrls('/api/tc/qml/nnvqe');
  for (const url of urls) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) continue;
      if (resp.ok) return await resp.json();
    } catch {
      // try next URL or fall back cleanly
    }
  }
  return runNnVqeInBrowser(params);
}
