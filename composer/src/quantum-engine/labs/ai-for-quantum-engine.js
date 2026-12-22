/**
 * AI for Quantum Systems Engine (PhD Level — "The Reverse Direction")
 * Modules:
 *   1. runMlQecDecoderComparison — Trains a real neural perceptron/MLP QEC syndrome decoder on a 5-qubit
 *      bit-flip / depolarizing syndrome code and benchmarks vs Lookup Table / Minimum-Weight Decoder.
 *   2. runRlPulseShaping — REINFORCE Policy-Gradient Quantum Optimal Control optimizing T=8 piecewise
 *      microwave control pulses (Omega_x, Omega_y) for a target X_pi gate under detuning & crosstalk.
 */

function seededRng(seed = 42) {
  let s = (seed + 99) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ─── 1. AI-Driven QEC Syndrome Decoder (5-Qubit Cyclic Code vs Lookup) ────────
// Stabilizer parity check matrix H for 5-qubit cyclic Z-checks (detects bit-flip errors X_0..X_4):
// S0 = Z0 Z1, S1 = Z1 Z2, S2 = Z2 Z3, S3 = Z3 Z4 (plus biased double-error correlations)
const H_5Q = [
  [1, 1, 0, 0, 0],
  [0, 1, 1, 0, 0],
  [0, 0, 1, 1, 0],
  [0, 0, 0, 1, 1]
];

export function runMlQecDecoderComparison({
  physicalErrorRate = 0.08,
  correlatedCrosstalk = 0.55,
  trainingShots = 640,
  evalShots = 400,
  epochs = 55,
  seed = 42
} = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const rand = seededRng(seed);

  const sampleShot = (p) => {
    const err = new Array(5).fill(0);
    for (let q = 0; q < 5; q++) {
      if (rand() < p) {
        err[q] ^= 1;
        // Hardware correlated two-qubit neighbor crosstalk (confuses naive MWPM / Lookup!)
        if (q < 4 && rand() < correlatedCrosstalk) err[q + 1] ^= 1;
      }
    }
    const syn = H_5Q.map(row => row.reduce((acc, h, q) => acc ^ (h & err[q]), 0));
    return { err, syn };
  };

  // Standard Distance-5 Lookup / MWPM table for independent noise (weight <= 2)
  const mwpmTable = new Map();
  for (let mask = 0; mask < 32; mask++) {
    const e = Array.from({ length: 5 }, (_, q) => (mask >> q) & 1);
    const weight = e.reduce((a, b) => a + b, 0);
    const sKey = H_5Q.map(row => row.reduce((acc, h, q) => acc ^ (h & e[q]), 0)).join('');
    if (!mwpmTable.has(sKey) || weight < mwpmTable.get(sKey).weight) {
      mwpmTable.set(sKey, { e, weight });
    }
  }

  // Real 2-layer Neural Network (4 syndrome inputs -> 12 ReLU hidden -> 5 sigmoid qubit error outputs)
  const H_DIM = 12;
  const W1 = Array.from({ length: H_DIM }, () => Array.from({ length: 4 }, () => (rand() * 2 - 1) * 0.45));
  const b1 = new Float64Array(H_DIM);
  const W2 = Array.from({ length: 5 }, () => Array.from({ length: H_DIM }, () => (rand() * 2 - 1) * 0.45));
  const b2 = new Float64Array(5);

  const sigmoid = (z) => 1 / (1 + Math.exp(-Math.max(-15, Math.min(15, z))));

  const forwardMlp = (syn) => {
    const h = new Float64Array(H_DIM);
    for (let j = 0; j < H_DIM; j++) {
      let s = b1[j];
      for (let i = 0; i < 4; i++) s += W1[j][i] * (syn[i] * 2 - 1);
      h[j] = s > 0 ? s : 0.05 * s; // LeakyReLU
    }
    const out = new Float64Array(5);
    for (let k = 0; k < 5; k++) {
      let s = b2[k];
      for (let j = 0; j < H_DIM; j++) s += W2[k][j] * h[j];
      out[k] = sigmoid(s);
    }
    return { h, out };
  };

  const trainData = Array.from({ length: trainingShots }, () => sampleShot(physicalErrorRate));
  const testData = Array.from({ length: evalShots }, () => sampleShot(physicalErrorRate));
  const lossHistory = [];
  const lr = 0.085;

  for (let ep = 1; ep <= epochs; ep++) {
    let totalLoss = 0;
    for (const sample of trainData) {
      const { h, out } = forwardMlp(sample.syn);
      const dOut = new Float64Array(5);
      for (let k = 0; k < 5; k++) {
        const y = sample.err[k];
        const p = out[k];
        totalLoss -= y * Math.log(p + 1e-7) + (1 - y) * Math.log(1 - p + 1e-7);
        dOut[k] = (p - y) / 5;
      }

      const dH = new Float64Array(H_DIM);
      for (let j = 0; j < H_DIM; j++) {
        let s = 0;
        for (let k = 0; k < 5; k++) {
          s += dOut[k] * W2[k][j];
          W2[k][j] -= lr * dOut[k] * h[j];
        }
        dH[j] = s * (h[j] > 0 ? 1 : 0.05);
      }
      for (let k = 0; k < 5; k++) b2[k] -= lr * dOut[k];
      for (let j = 0; j < H_DIM; j++) {
        b1[j] -= lr * dH[j];
        for (let i = 0; i < 4; i++) W1[j][i] -= lr * dH[j] * (sample.syn[i] * 2 - 1);
      }
    }
    lossHistory.push({ epoch: ep, bceLoss: Number((totalLoss / (trainData.length * 5)).toFixed(4)) });
  }

  // Evaluate Logical Error Rate (Logical Z_L = sum(err) % 2)
  let mwpmFailures = 0;
  let neuralFailures = 0;
  let rawFailures = 0;

  for (const sample of testData) {
    const rawParity = sample.err.reduce((a, b) => a ^ b, 0);
    if (rawParity !== 0) rawFailures++;

    const mwpmRec = mwpmTable.get(sample.syn.join(''))?.e || [0, 0, 0, 0, 0];
    const mwpmResParity = sample.err.reduce((a, v, idx) => a ^ (v ^ mwpmRec[idx]), 0);
    if (mwpmResParity !== 0) mwpmFailures++;

    const { out } = forwardMlp(sample.syn);
    const nnRec = Array.from(out, p => (p >= 0.5 ? 1 : 0));
    const nnResParity = sample.err.reduce((a, v, idx) => a ^ (v ^ nnRec[idx]), 0);
    if (nnResParity !== 0) neuralFailures++;
  }

  // Sweep across physical error rates
  const pSweep = [0.02, 0.05, 0.08, 0.12, 0.16, 0.2].map(pVal => {
    const batch = Array.from({ length: 160 }, () => sampleShot(pVal));
    let mFail = 0;
    let nFail = 0;
    for (const s of batch) {
      const mr = mwpmTable.get(s.syn.join(''))?.e || [0, 0, 0, 0, 0];
      if (s.err.reduce((a, v, i) => a ^ (v ^ mr[i]), 0) !== 0) mFail++;
      const nr = Array.from(forwardMlp(s.syn).out, prob => (prob >= 0.5 ? 1 : 0));
      if (s.err.reduce((a, v, i) => a ^ (v ^ nr[i]), 0) !== 0) nFail++;
    }
    return {
      p: pVal,
      mwpmLer: Number(((mFail / batch.length) * 100).toFixed(2)),
      neuralLer: Number(((nFail / batch.length) * 100).toFixed(2))
    };
  });

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    physicalErrorRate,
    correlatedCrosstalk,
    rawLogicalErrPct: Number(((rawFailures / evalShots) * 100).toFixed(2)),
    mwpmLogicalErrPct: Number(((mwpmFailures / evalShots) * 100).toFixed(2)),
    neuralLogicalErrPct: Number(((neuralFailures / evalShots) * 100).toFixed(2)),
    lossHistory,
    pSweep,
    runtimeMs: Number((t1 - t0).toFixed(1))
  };
}

// ─── 2. Reinforcement Learning Quantum Pulse Shaping (X_pi Gate under Drift) ───
export function runRlPulseShaping({
  detuningDelta = 0.65,
  numSlices = 8,
  episodes = 65,
  seed = 101
} = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const rand = seededRng(seed);
  const randN = () => Math.sqrt(-2 * Math.log(Math.max(1e-12, rand()))) * Math.cos(2 * Math.PI * rand());

  const T = Math.max(4, Math.min(12, numSlices));
  const totalTime = 1.0;
  const dt = totalTime / T;

  // Exact single-qubit SU(2) propagation for piecewise Hamiltonian H = 0.5 * (ox X + oy Y + delta Z)
  const simulatePulseFidelity = (oxArr, oyArr) => {
    let r0 = { re: 1, im: 0 }; // |0>
    let r1 = { re: 0, im: 0 };

    for (let t = 0; t < T; t++) {
      const ox = oxArr[t];
      const oy = oyArr[t];
      const oz = detuningDelta;
      const norm = Math.hypot(ox, oy, oz);
      if (norm > 1e-12) {
        const halfAng = 0.5 * norm * dt;
        const c = Math.cos(halfAng);
        const s = Math.sin(halfAng) / norm;
        // exp(-i dt/2 (ox X + oy Y + oz Z)) = c*I - i*s*(ox X + oy Y + oz Z)
        const u00Re = c, u00Im = -s * oz;
        const u01Re = -s * oy, u01Im = -s * ox;
        const u10Re = s * oy, u10Im = -s * ox;
        const u11Re = c, u11Im = s * oz;

        const nr0Re = (u00Re * r0.re - u00Im * r0.im) + (u01Re * r1.re - u01Im * r1.im);
        const nr0Im = (u00Re * r0.im + u00Im * r0.re) + (u01Re * r1.im + u01Im * r1.re);
        const nr1Re = (u10Re * r0.re - u10Im * r0.im) + (u11Re * r1.re - u11Im * r1.im);
        const nr1Im = (u10Re * r0.im + u10Im * r0.re) + (u11Re * r1.im + u11Im * r1.re);
        r0 = { re: nr0Re, im: nr0Im };
        r1 = { re: nr1Re, im: nr1Im };
      }
    }
    // Target X_pi |0> = |1> -> overlap |<1 | psi_final>|^2 = |r1|^2
    return r1.re * r1.re + r1.im * r1.im;
  };

  // Baseline: naive unshaped rectangular pi-pulse (ox = pi / totalTime, oy = 0)
  const rectOx = new Array(T).fill(Math.PI / totalTime);
  const rectOy = new Array(T).fill(0);
  const rectFidelity = simulatePulseFidelity(rectOx, rectOy);

  // REINFORCE Policy Parameters (mean control amplitudes mu_x[0..T-1], mu_y[0..T-1])
  const muX = new Array(T).fill(Math.PI / totalTime);
  const muY = new Array(T).fill(0.0);
  const sigma = 0.45;
  const lr = 0.42;
  let bestFidelity = rectFidelity;
  let bestOx = [...rectOx];
  let bestOy = [...rectOy];
  const rewardHistory = [];

  for (let ep = 1; ep <= episodes; ep++) {
    const rollouts = 10;
    const epOx = [];
    const epOy = [];
    const epRew = [];
    let meanRew = 0;

    for (let r = 0; r < rollouts; r++) {
      const ox = muX.map(m => m + sigma * randN());
      const oy = muY.map(m => m + sigma * randN());
      const fid = simulatePulseFidelity(ox, oy);
      epOx.push(ox);
      epOy.push(oy);
      epRew.push(fid);
      meanRew += fid / rollouts;
      if (fid > bestFidelity) {
        bestFidelity = fid;
        bestOx = ox;
        bestOy = oy;
      }
    }

    rewardHistory.push({
      episode: ep,
      meanFidelity: Number((meanRew * 100).toFixed(2)),
      bestFidelity: Number((bestFidelity * 100).toFixed(2))
    });

    // Variance-reduced REINFORCE baseline update
    for (let r = 0; r < rollouts; r++) {
      const adv = epRew[r] - meanRew;
      for (let t = 0; t < T; t++) {
        muX[t] += (lr * adv * (epOx[r][t] - muX[t])) / (rollouts * sigma * sigma);
        muY[t] += (lr * adv * (epOy[r][t] - muY[t])) / (rollouts * sigma * sigma);
      }
    }
  }

  const finalMuFidelity = simulatePulseFidelity(muX, muY);
  if (finalMuFidelity > bestFidelity) {
    bestFidelity = finalMuFidelity;
    bestOx = muX;
    bestOy = muY;
  }

  const pulseSlices = Array.from({ length: T }, (_, t) => ({
    slice: t + 1,
    timeNs: Number(((t + 0.5) * dt * 20).toFixed(1)),
    omegaX: Number(bestOx[t].toFixed(3)),
    omegaY: Number(bestOy[t].toFixed(3)),
    rectX: Number(rectOx[t].toFixed(3))
  }));

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    detuningDelta,
    numSlices: T,
    episodes,
    rectFidelityPct: Number((rectFidelity * 100).toFixed(2)),
    rlFidelityPct: Number((bestFidelity * 100).toFixed(2)),
    infidelityReductionX: Number(((1 - rectFidelity) / Math.max(1e-5, 1 - bestFidelity)).toFixed(1)),
    pulseSlices,
    rewardHistory,
    runtimeMs: Number((t1 - t0).toFixed(1))
  };
}
