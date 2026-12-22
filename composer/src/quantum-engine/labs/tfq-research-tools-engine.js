/**
 * TensorFlow Quantum — Research Tools Engine (XEB Fidelity, GAN Emulation & TensorBoard-style Profiler)
 * Faithful implementation of /Downloads/research_tools.ipynb (Niu et al., arXiv:2010.11983):
 *   - Random grid interaction circuit (Rx/Ry/Rz random layers + CZ ring entanglers)
 *   - Exact Born probability distribution P_exact(x) = |<x|psi>|^2
 *   - Exact Linear Cross-Entropy Benchmarking (XEB): F_XEB = 2^n * mean(P_exact(x)) - 1
 *     (Highlights Porter-Thomas Haar reference F_XEB ~ 1.0 vs shallow depth-2 circuits where F_XEB > 1.0!)
 *   - Real MLP GAN (Generator + Discriminator with full Adam backpropagation) emulating quantum bitstrings:
 *       * Exposes toggle outputActivation: 'sigmoid' | 'relu'
 *         Demonstrates the exact bug in research_tools.ipynb (relu outputs unbounded [0, inf) requiring clipping!)
 *   - Logs per-epoch G loss, D loss, Linear XEB, KL divergence, JS divergence, TVD, clip rate (%)
 *   - Tracks real wall-clock per-operation timing profiler (TensorBoard Profile tab equivalent)
 */

function createSeededRng(seed = 2026) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nowMs() {
  return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
}

// ─── Exact N-Qubit Random Circuit Statevector ───────────────────────────────

function applyRxSV(re, im, q, theta, n) {
  const dim = 1 << n;
  const step = 1 << (n - 1 - q);
  const c = Math.cos(theta / 2), s = Math.sin(theta / 2);
  for (let i = 0; i < dim; i += step << 1) {
    for (let j = i; j < i + step; j++) {
      const k = j + step;
      const r0 = re[j], i0 = im[j], r1 = re[k], i1 = im[k];
      re[j] = c * r0 + s * i1;
      im[j] = c * i0 - s * r1;
      re[k] = s * i0 + c * r1;
      im[k] = -s * r0 + c * i1;
    }
  }
}

function applyRySV(re, im, q, theta, n) {
  const dim = 1 << n;
  const step = 1 << (n - 1 - q);
  const c = Math.cos(theta / 2), s = Math.sin(theta / 2);
  for (let i = 0; i < dim; i += step << 1) {
    for (let j = i; j < i + step; j++) {
      const k = j + step;
      const r0 = re[j], i0 = im[j], r1 = re[k], i1 = im[k];
      re[j] = c * r0 - s * r1;
      im[j] = c * i0 - s * i1;
      re[k] = s * r0 + c * r1;
      im[k] = s * i0 + c * i1;
    }
  }
}

function applyRzSV(re, im, q, theta, n) {
  const dim = 1 << n;
  const step = 1 << (n - 1 - q);
  const c = Math.cos(theta / 2), s = Math.sin(theta / 2);
  for (let i = 0; i < dim; i += step << 1) {
    for (let j = i; j < i + step; j++) {
      const k = j + step;
      const r0 = re[j], i0 = im[j], r1 = re[k], i1 = im[k];
      re[j] = c * r0 + s * i0;
      im[j] = c * i0 - s * r0;
      re[k] = c * r1 - s * i1;
      im[k] = c * i1 + s * r1;
    }
  }
}

function applyCZSV(re, im, q0, q1, n) {
  const dim = 1 << n;
  const m0 = 1 << (n - 1 - q0);
  const m1 = 1 << (n - 1 - q1);
  for (let i = 0; i < dim; i++) {
    if ((i & m0) && (i & m1)) {
      re[i] = -re[i];
      im[i] = -im[i];
    }
  }
}

export function computeExactRandomCircuitProbs(numQubits = 5, depth = 2, seed = 42) {
  const n = Math.max(3, Math.min(7, Math.floor(numQubits)));
  const D = Math.max(1, Math.min(6, Math.floor(depth)));
  const dim = 1 << n;
  const rng = createSeededRng(seed);
  const re = new Float64Array(dim);
  const im = new Float64Array(dim);
  re[0] = 1;

  for (let d = 0; d < D; d++) {
    for (let q = 0; q < n; q++) {
      applyRxSV(re, im, q, (rng() * 2 - 1) * Math.PI, n);
      applyRySV(re, im, q, (rng() * 2 - 1) * Math.PI, n);
      applyRzSV(re, im, q, (rng() * 2 - 1) * Math.PI, n);
    }
    const start = d % 2;
    for (let q = start; q < n - 1; q += 2) {
      applyCZSV(re, im, q, q + 1, n);
    }
  }

  const probs = new Float64Array(dim);
  let sum = 0;
  for (let i = 0; i < dim; i++) {
    const p = re[i] * re[i] + im[i] * im[i];
    probs[i] = p;
    sum += p;
  }
  for (let i = 0; i < dim; i++) probs[i] /= Math.max(1e-12, sum);
  return probs;
}

// Linear XEB Fidelity: F_XEB = 2^n * mean(P_exact(x_i)) - 1
export function computeLinearXeb(exactProbs, sampleIndices) {
  const dim = exactProbs.length;
  if (!sampleIndices.length) return 0;
  let sumP = 0;
  for (let i = 0; i < sampleIndices.length; i++) {
    sumP += exactProbs[sampleIndices[i]];
  }
  return dim * (sumP / sampleIndices.length) - 1.0;
}

function computeDistMetrics(pTrue, pModel) {
  const dim = pTrue.length;
  const eps = 1e-9;
  let tvd = 0, kl = 0, js = 0;
  for (let i = 0; i < dim; i++) {
    const pt = pTrue[i];
    const pm = pModel[i];
    tvd += 0.5 * Math.abs(pt - pm);
    if (pt > eps) kl += pt * Math.log(pt / (pm + eps));
    const m = 0.5 * (pt + pm);
    if (pt > eps) js += 0.5 * pt * Math.log(pt / (m + eps));
    if (pm > eps) js += 0.5 * pm * Math.log(pm / (m + eps));
  }
  return { tvd, kl, js };
}

// ─── Minimal Vectorized MLP + Adam Optimizer for Browser GAN Emulation ───────

function initLinear(inDim, outDim, rng) {
  const scale = Math.sqrt(2 / (inDim + outDim));
  const w = new Float64Array(inDim * outDim);
  const b = new Float64Array(outDim);
  for (let i = 0; i < w.length; i++) w[i] = (rng() * 2 - 1) * scale;
  return {
    inDim, outDim, w, b,
    mw: new Float64Array(w.length), vw: new Float64Array(w.length),
    mb: new Float64Array(b.length), vb: new Float64Array(b.length)
  };
}

function adamStepLayer(layer, gw, gb, lr, step, b1 = 0.5, b2 = 0.999) {
  const eps = 1e-8;
  const c1 = 1 - Math.pow(b1, step);
  const c2 = 1 - Math.pow(b2, step);
  for (let i = 0; i < layer.w.length; i++) {
    layer.mw[i] = b1 * layer.mw[i] + (1 - b1) * gw[i];
    layer.vw[i] = b2 * layer.vw[i] + (1 - b2) * gw[i] * gw[i];
    layer.w[i] -= lr * (layer.mw[i] / c1) / (Math.sqrt(layer.vw[i] / c2) + eps);
  }
  for (let i = 0; i < layer.b.length; i++) {
    layer.mb[i] = b1 * layer.mb[i] + (1 - b1) * gb[i];
    layer.vb[i] = b2 * layer.vb[i] + (1 - b2) * gb[i] * gb[i];
    layer.b[i] -= lr * (layer.mb[i] / c1) / (Math.sqrt(layer.vb[i] / c2) + eps);
  }
}

function sigmoid(x) {
  const c = Math.max(-20, Math.min(20, x));
  return 1 / (1 + Math.exp(-c));
}

function bceWithLogits(logit, target) {
  const z = Math.max(-20, Math.min(20, logit));
  return Math.max(z, 0) - z * target + Math.log1p(Math.exp(-Math.abs(z)));
}

function forwardLinear(layer, x) {
  const out = new Float64Array(layer.outDim);
  for (let j = 0; j < layer.outDim; j++) {
    let s = layer.b[j];
    const off = j * layer.inDim;
    for (let i = 0; i < layer.inDim; i++) s += layer.w[off + i] * x[i];
    out[j] = s;
  }
  return out;
}

function backwardLinear(layer, x, dOut, gw, gb) {
  const dX = new Float64Array(layer.inDim);
  for (let j = 0; j < layer.outDim; j++) {
    const dj = dOut[j];
    gb[j] += dj;
    const off = j * layer.inDim;
    for (let i = 0; i < layer.inDim; i++) {
      gw[off + i] += dj * x[i];
      dX[i] += dj * layer.w[off + i];
    }
  }
  return dX;
}

// ─── Public API: XEB + GAN Quantum Circuit Emulation + Profiler ──────────────

export function runTfqResearchToolsGan({
  numQubits = 4,
  depth = 2,
  nSamples = 400,
  epochs = 28,
  lr = 0.015,
  outputActivation = 'sigmoid', // 'sigmoid' (fixed) | 'relu' (TFQ notebook bug!)
  seed = 19
} = {}) {
  const n = Math.max(3, Math.min(6, Math.floor(numQubits)));
  const D = Math.max(1, Math.min(6, Math.floor(depth)));
  const M = Math.max(120, Math.min(1200, Math.floor(nSamples)));
  const E = Math.max(8, Math.min(60, Math.floor(epochs)));
  const dim = 1 << n;
  const rng = createSeededRng(seed);
  const randN = () => Math.sqrt(-2 * Math.log(Math.max(1e-12, rng()))) * Math.cos(2 * Math.PI * rng());

  const timings = {
    circuit_sim: 0,
    sampling: 0,
    disc_step: 0,
    gen_step: 0,
    metrics_eval: 0
  };

  // 1. Exact random circuit Born probabilities
  let t0 = nowMs();
  const exactProbs = computeExactRandomCircuitProbs(n, D, seed);
  timings.circuit_sim += nowMs() - t0;

  // 2. Sample true bitstrings from exact quantum distribution
  t0 = nowMs();
  const cdf = new Float64Array(dim);
  let acc = 0;
  for (let i = 0; i < dim; i++) { acc += exactProbs[i]; cdf[i] = acc; }
  const sampleFromExact = () => {
    const r = rng();
    let lo = 0, hi = dim - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  const intToBits = (idx) => {
    const b = new Float64Array(n);
    for (let q = 0; q < n; q++) b[q] = (idx >> (n - 1 - q)) & 1;
    return b;
  };
  const bitsToInt = (bits) => {
    let idx = 0;
    let clipped = 0;
    for (let q = 0; q < n; q++) {
      const v = bits[q];
      if (v < 0 || v > 1) clipped++;
      const bit = Math.max(0, Math.min(1, Math.round(v)));
      idx = (idx << 1) | bit;
    }
    return { idx, clipped };
  };

  const realIndices = new Int32Array(M);
  const realHist = new Float64Array(dim);
  for (let i = 0; i < M; i++) {
    const id = sampleFromExact();
    realIndices[i] = id;
    realHist[id] += 1 / M;
  }
  const trueSampleXeb = computeLinearXeb(exactProbs, realIndices);
  const exactTheoreticalXeb = dim * exactProbs.reduce((a, p) => a + p * p, 0) - 1.0;
  timings.sampling += nowMs() - t0;

  // 3. Build Generator (z: n -> 24 -> n) and Discriminator (bits: n -> 24 -> 1)
  const zDim = n;
  const hidden = 24;
  const G1 = initLinear(zDim, hidden, rng);
  const G2 = initLinear(hidden, n, rng);
  const D1 = initLinear(n, hidden, rng);
  const D2 = initLinear(hidden, 1, rng);

  const forwardG = (z) => {
    const h1 = forwardLinear(G1, z);
    const a1 = h1.map(v => (v > 0 ? v : 0.05 * v)); // LeakyReLU for stability
    const h2 = forwardLinear(G2, a1);
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      out[i] = outputActivation === 'relu' ? Math.max(0, h2[i]) : sigmoid(h2[i]);
    }
    return { h1, a1, h2, out };
  };

  const forwardD = (x) => {
    const h1 = forwardLinear(D1, x);
    const a1 = h1.map(v => (v > 0 ? v : 0.1 * v));
    const h2 = forwardLinear(D2, a1);
    return { h1, a1, logit: h2[0] };
  };

  const batchSize = 32;
  const history = [];
  let adamStep = 0;
  let lastGenHist = new Float64Array(dim);
  let lastClipRate = 0;

  for (let ep = 1; ep <= E; ep++) {
    let dLossSum = 0, gLossSum = 0;
    const stepsPerEpoch = Math.max(4, Math.floor(M / batchSize));

    for (let st = 0; st < stepsPerEpoch; st++) {
      adamStep++;
      // ── Discriminator Step ──
      let ts = nowMs();
      const gd1w = new Float64Array(D1.w.length), gd1b = new Float64Array(D1.b.length);
      const gd2w = new Float64Array(D2.w.length), gd2b = new Float64Array(D2.b.length);

      for (let b = 0; b < batchSize; b++) {
        // Real sample
        const realBits = intToBits(realIndices[(st * batchSize + b) % M]);
        const dReal = forwardD(realBits);
        dLossSum += bceWithLogits(dReal.logit, 0.9); // slight label smoothing
        const dLogitR = (sigmoid(dReal.logit) - 0.9) / batchSize;
        const da1R = backwardLinear(D2, dReal.a1, [dLogitR], gd2w, gd2b);
        const dh1R = da1R.map((g, i) => g * (dReal.h1[i] > 0 ? 1 : 0.1));
        backwardLinear(D1, realBits, dh1R, gd1w, gd1b);

        // Fake sample
        const z = Float64Array.from({ length: zDim }, () => randN());
        const gOut = forwardG(z);
        const dFake = forwardD(gOut.out);
        dLossSum += bceWithLogits(dFake.logit, 0.0);
        const dLogitF = sigmoid(dFake.logit) / batchSize;
        const da1F = backwardLinear(D2, dFake.a1, [dLogitF], gd2w, gd2b);
        const dh1F = da1F.map((g, i) => g * (dFake.h1[i] > 0 ? 1 : 0.1));
        backwardLinear(D1, gOut.out, dh1F, gd1w, gd1b);
      }
      adamStepLayer(D1, gd1w, gd1b, lr, adamStep);
      adamStepLayer(D2, gd2w, gd2b, lr, adamStep);
      timings.disc_step += nowMs() - ts;

      // ── Generator Step ──
      ts = nowMs();
      const gg1w = new Float64Array(G1.w.length), gg1b = new Float64Array(G1.b.length);
      const gg2w = new Float64Array(G2.w.length), gg2b = new Float64Array(G2.b.length);
      const dummyD1w = new Float64Array(D1.w.length), dummyD1b = new Float64Array(D1.b.length);
      const dummyD2w = new Float64Array(D2.w.length), dummyD2b = new Float64Array(D2.b.length);

      for (let b = 0; b < batchSize; b++) {
        const z = Float64Array.from({ length: zDim }, () => randN());
        const gOut = forwardG(z);
        const dFake = forwardD(gOut.out);
        gLossSum += bceWithLogits(dFake.logit, 1.0);
        const dLogitG = (sigmoid(dFake.logit) - 1.0) / batchSize;
        const da1 = backwardLinear(D2, dFake.a1, [dLogitG], dummyD2w, dummyD2b);
        const dh1 = da1.map((g, i) => g * (dFake.h1[i] > 0 ? 1 : 0.1));
        const dGout = backwardLinear(D1, gOut.out, dh1, dummyD1w, dummyD1b);
        const dh2 = new Float64Array(n);
        for (let i = 0; i < n; i++) {
          if (outputActivation === 'relu') dh2[i] = dGout[i] * (gOut.h2[i] > 0 ? 1 : 0);
          else dh2[i] = dGout[i] * gOut.out[i] * (1 - gOut.out[i]);
        }
        const ga1 = backwardLinear(G2, gOut.a1, dh2, gg2w, gg2b);
        const gh1 = ga1.map((g, i) => g * (gOut.h1[i] > 0 ? 1 : 0.05));
        backwardLinear(G1, z, gh1, gg1w, gg1b);
      }
      adamStepLayer(G1, gg1w, gg1b, lr, adamStep);
      adamStepLayer(G2, gg2w, gg2b, lr, adamStep);
      timings.gen_step += nowMs() - ts;
    }

    // Evaluate GAN output metrics
    const tm = nowMs();
    const evalCount = Math.min(256, M);
    const genIds = new Int32Array(evalCount);
    const genHist = new Float64Array(dim);
    let clips = 0;
    for (let i = 0; i < evalCount; i++) {
      const z = Float64Array.from({ length: zDim }, () => randN());
      const { out } = forwardG(z);
      const { idx, clipped } = bitsToInt(out);
      clips += clipped;
      genIds[i] = idx;
      genHist[idx] += 1 / evalCount;
    }
    lastGenHist = genHist;
    lastClipRate = (clips / (evalCount * n)) * 100;
    const ganXeb = computeLinearXeb(exactProbs, genIds);
    const dm = computeDistMetrics(exactProbs, genHist);
    timings.metrics_eval += nowMs() - tm;

    history.push({
      epoch: ep,
      gLoss: Number((gLossSum / (stepsPerEpoch * batchSize)).toFixed(4)),
      dLoss: Number((dLossSum / (stepsPerEpoch * batchSize * 2)).toFixed(4)),
      ganXeb: Number(ganXeb.toFixed(4)),
      tvd: Number(dm.tvd.toFixed(4)),
      kl: Number(Math.min(12, dm.kl).toFixed(4)),
      js: Number(dm.js.toFixed(4)),
      clipRatePct: Number(lastClipRate.toFixed(2))
    });
  }

  // Uniform random baseline XEB (~0.0)
  const uniformIds = Array.from({ length: M }, () => Math.floor(rng() * dim));
  const uniformXeb = computeLinearXeb(exactProbs, uniformIds);

  // Format top-16 states histogram by exact probability for clean visualization
  const sortedStates = Array.from({ length: dim }, (_, i) => ({
    bitstring: i.toString(2).padStart(n, '0'),
    exact: Number(exactProbs[i].toFixed(4)),
    trueSample: Number(realHist[i].toFixed(4)),
    gan: Number(lastGenHist[i].toFixed(4))
  })).sort((a, b) => b.exact - a.exact).slice(0, Math.min(dim, 16));

  const totalTime = Object.values(timings).reduce((a, b) => a + b, 0) || 1;
  const profiler = Object.entries(timings).map(([op, ms]) => ({
    op,
    ms: Number(ms.toFixed(2)),
    pct: Number(((ms / totalTime) * 100).toFixed(1))
  })).sort((a, b) => b.ms - a.ms);

  const last = history[history.length - 1];
  return {
    numQubits: n,
    depth: D,
    nSamples: M,
    epochs: E,
    outputActivation,
    dim,
    trueSampleXeb: Number(trueSampleXeb.toFixed(4)),
    exactTheoreticalXeb: Number(exactTheoreticalXeb.toFixed(4)),
    uniformXeb: Number(uniformXeb.toFixed(4)),
    finalGanXeb: last.ganXeb,
    finalTvd: last.tvd,
    finalKl: last.kl,
    finalJs: last.js,
    finalClipRatePct: Number(lastClipRate.toFixed(2)),
    porterThomasNote: exactTheoreticalXeb > 1.35
      ? `Depth-${D} circuit is shallow (non-Porter-Thomas): exact XEB=${exactTheoreticalXeb.toFixed(2)} > 1.0 (matches research_tools.ipynb observation of 4.65 at d=2, N=10!).`
      : `Circuit approaches Haar-random Porter-Thomas distribution (exact XEB=${exactTheoreticalXeb.toFixed(2)} ≈ 1.0).`,
    history,
    sortedStates,
    profiler,
    totalRuntimeMs: Number(totalTime.toFixed(1))
  };
}
