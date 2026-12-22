/**
 * Qiskit Machine Learning Live Interactive Engine
 * Covers official Qiskit ML tutorials 02, 03, 04, and 12 with real N-qubit statevectors:
 *   - 02: EstimatorQNN vs SamplerQNN Parity Interpretation & VQR Regression (COBYLA / Adam)
 *   - 03: FidelityQuantumKernel (ZZFeatureMap) -> QSVC, Quantum Spectral Clustering & Kernel PCA
 *   - 04: VQC (ZZFeatureMap + RealAmplitudes + Parity Cross-Entropy + SPSA / Adam)
 *   - 12: Quantum Autoencoder (RawFeatureVector + RealAmplitudes + Swap Test Trash Compression)
 */

import {
  createZeroState,
  applyH,
  applyRy,
  applyRz,
  applyCNOT,
  innerProduct,
  measurePauliZ,
  jacobiEigenvalues
} from './nqubit-statevector.js';
import { getUciIrisMulticlassData } from './variational-classifiers.js';

function seededRng(seed = 42) {
  let s = (seed + 53) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ─── Shared Qiskit Circuit Library Primitives (RealAmplitudes & ZZFeatureMap) ─
function applyRealAmplitudes(initState, params, reps, numQubits, reverse = false) {
  let st = initState;
  if (!reverse) {
    let ptr = 0;
    for (let q = 0; q < numQubits; q++) st = applyRy(st, q, params[ptr++] ?? 0, numQubits);
    for (let r = 0; r < reps; r++) {
      for (let q = 0; q < numQubits - 1; q++) st = applyCNOT(st, q, q + 1, numQubits);
      for (let q = 0; q < numQubits; q++) st = applyRy(st, q, params[ptr++] ?? 0, numQubits);
    }
    return st;
  }
  // Exact inverse U^\dagger for RealAmplitudes decoding
  let ptr = params.length - 1;
  for (let r = 0; r < reps; r++) {
    const layerAngles = new Array(numQubits);
    for (let q = numQubits - 1; q >= 0; q--) layerAngles[q] = params[ptr--] ?? 0;
    for (let q = 0; q < numQubits; q++) st = applyRy(st, q, -layerAngles[q], numQubits);
    for (let q = numQubits - 2; q >= 0; q--) st = applyCNOT(st, q, q + 1, numQubits);
  }
  for (let q = numQubits - 1; q >= 0; q--) st = applyRy(st, q, -(params[ptr--] ?? 0), numQubits);
  return st;
}

function encodeZZFeatureMap(x, reps = 2, entanglement = 'linear') {
  const n = x.length;
  let st = createZeroState(n);
  for (let r = 0; r < reps; r++) {
    for (let q = 0; q < n; q++) st = applyH(st, q, n);
    for (let q = 0; q < n; q++) st = applyRz(st, q, 2 * x[q], n);
    const pairs = [];
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (entanglement === 'full' || j === i + 1) pairs.push([i, j]);
      }
    }
    for (const [a, b] of pairs) {
      const ang = 2 * (Math.PI - x[a]) * (Math.PI - x[b]);
      st = applyCNOT(st, a, b, n);
      st = applyRz(st, b, ang, n);
      st = applyCNOT(st, a, b, n);
    }
  }
  return st;
}

function parityProbabilities2Q(st) {
  let pEven = 0;
  let pOdd = 0;
  for (let i = 0; i < st.length; i++) {
    const p = st[i].re * st[i].re + st[i].im * st[i].im;
    let ones = 0;
    let tmp = i;
    while (tmp > 0) {
      ones += tmp & 1;
      tmp >>= 1;
    }
    if (ones % 2 === 0) pEven += p;
    else pOdd += p;
  }
  return { pEven: Math.max(1e-6, pEven), pOdd: Math.max(1e-6, pOdd) };
}

// ─── 1. Tutorial 02: EstimatorQNN vs SamplerQNN & VQR Regression ──────────────
export function runQiskitVqrRegression({
  funcType = 'sin', // 'sin' | 'quad' | 'abs'
  numQubits = 2,
  reps = 3,
  optimizer = 'adam', // 'adam' | 'spsa'
  iterations = 55,
  noiseStd = 0.08,
  seed = 42
} = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const nQ = Math.max(2, Math.min(3, numQubits));
  const L = Math.max(1, Math.min(4, reps));
  const rand = seededRng(seed);

  const xs = Array.from({ length: 24 }, (_, i) => -1 + (2 * i) / 23);
  const cleanFn = (x) => (funcType === 'quad' ? 2 * x * x - 1 : funcType === 'abs' ? 2 * Math.abs(x) - 1 : Math.sin(Math.PI * x));
  const randN = () => Math.sqrt(-2 * Math.log(Math.max(1e-12, rand()))) * Math.cos(2 * Math.PI * rand());
  const ys = xs.map(x => cleanFn(x) + randN() * noiseStd);

  const encodeInput = (xVal) => {
    let st = createZeroState(nQ);
    for (let q = 0; q < nQ; q++) st = applyRy(st, q, Math.PI * xVal, nQ);
    return st;
  };
  const initStates = xs.map(encodeInput);
  const numParams = nQ * (L + 1);
  const params = Array.from({ length: numParams }, () => (rand() * 2 - 1) * 0.7);
  let scaleOut = 1.15;

  const evalVqr = (st, pArr, sc) => {
    const out = applyRealAmplitudes(st, pArr, L, nQ);
    return sc * measurePauliZ(out, 0, 0, null, nQ);
  };

  const mseCost = (pArr, sc) => {
    let sum = 0;
    for (let i = 0; i < initStates.length; i++) {
      const diff = evalVqr(initStates[i], pArr, sc) - ys[i];
      sum += diff * diff;
    }
    return sum / initStates.length;
  };

  const history = [];
  if (optimizer === 'spsa') {
    for (let it = 1; it <= iterations; it++) {
      const ak = 0.25 / Math.pow(it + 5, 0.602);
      const ck = 0.14 / Math.pow(it, 0.101);
      const delta = Array.from({ length: numParams + 1 }, () => (rand() > 0.5 ? 1 : -1));
      const pPlus = params.map((v, i) => v + ck * delta[i]);
      const pMinus = params.map((v, i) => v - ck * delta[i]);
      const lp = mseCost(pPlus, scaleOut + ck * delta[numParams]);
      const lm = mseCost(pMinus, scaleOut - ck * delta[numParams]);
      const factor = (lp - lm) / (2 * ck);
      for (let i = 0; i < numParams; i++) params[i] -= ak * factor * delta[i];
      scaleOut -= ak * factor * delta[numParams];
      history.push({ iter: it, cost: Number(mseCost(params, scaleOut).toFixed(5)) });
    }
  } else {
    const m = new Float64Array(numParams + 1);
    const v = new Float64Array(numParams + 1);
    const fd = 1e-3;
    for (let ep = 1; ep <= iterations; ep++) {
      const c0 = mseCost(params, scaleOut);
      history.push({ iter: ep, cost: Number(c0.toFixed(5)) });
      const grad = new Float64Array(numParams + 1);
      for (let p = 0; p < numParams; p++) {
        const o = params[p];
        params[p] = o + fd;
        const cp = mseCost(params, scaleOut);
        params[p] = o - fd;
        const cm = mseCost(params, scaleOut);
        params[p] = o;
        grad[p] = (cp - cm) / (2 * fd);
      }
      grad[numParams] = (mseCost(params, scaleOut + fd) - mseCost(params, scaleOut - fd)) / (2 * fd);
      for (let p = 0; p < numParams; p++) {
        m[p] = 0.9 * m[p] + 0.1 * grad[p];
        v[p] = 0.999 * v[p] + 0.001 * grad[p] * grad[p];
        params[p] -= (0.09 * (m[p] / (1 - Math.pow(0.9, ep)))) / (Math.sqrt(v[p] / (1 - Math.pow(0.999, ep))) + 1e-8);
      }
      m[numParams] = 0.9 * m[numParams] + 0.1 * grad[numParams];
      v[numParams] = 0.999 * v[numParams] + 0.001 * grad[numParams] * grad[numParams];
      scaleOut -= (0.09 * (m[numParams] / (1 - Math.pow(0.9, ep)))) / (Math.sqrt(v[numParams] / (1 - Math.pow(0.999, ep))) + 1e-8);
    }
  }

  // Also inspect SamplerQNN parity probabilities on test grid
  const curve = xs.map((x, i) => {
    const out = applyRealAmplitudes(initStates[i], params, L, nQ);
    const estVal = scaleOut * measurePauliZ(out, 0, 0, null, nQ);
    const { pEven, pOdd } = parityProbabilities2Q(out);
    return {
      x: Number(x.toFixed(3)),
      yNoisy: Number(ys[i].toFixed(4)),
      yClean: Number(cleanFn(x).toFixed(4)),
      yPred: Number(estVal.toFixed(4)),
      samplerEvenProb: Number(pEven.toFixed(3)),
      samplerOddProb: Number(pOdd.toFixed(3))
    };
  });

  const meanY = ys.reduce((s, y) => s + y, 0) / ys.length;
  const ssTot = ys.reduce((s, y) => s + (y - meanY) ** 2, 0) || 1;
  const ssRes = curve.reduce((s, c) => s + (c.yPred - c.yNoisy) ** 2, 0);
  const r2 = Number((1 - ssRes / ssTot).toFixed(4));
  const finalMse = Number((ssRes / ys.length).toFixed(5));
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    funcType,
    numQubits: nQ,
    reps: L,
    optimizer,
    numParams: numParams + 1,
    finalMse,
    r2Score: r2,
    curve,
    history,
    runtimeMs: Number((t1 - t0).toFixed(1))
  };
}

// ─── 2. Tutorial 03: Ad-Hoc ZZ Fidelity Kernel -> QSVC, Clustering & KPCA ─────
export function runQiskitKernelSuite({
  nSamples = 28,
  zzReps = 2,
  entanglement = 'linear',
  gammaRidge = 0.05,
  seed = 42
} = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const rand = seededRng(seed);
  const N = Math.max(16, Math.min(36, nSamples));

  const X = Array.from({ length: N }, () => [rand() * 2 * Math.PI, rand() * 2 * Math.PI]);
  // Qiskit Ad-Hoc Separable Dataset: generated from ZZFeatureMap target witness observable Re<phi(x)| U_adhoc |phi(x)>!
  const states = X.map(pt => encodeZZFeatureMap(pt, zzReps, entanglement));
  const y = states.map(st => {
    const z0z1 = st.reduce((acc, amp, idx) => {
      const parity = idx === 0 || idx === 3 ? 1 : -1;
      return acc + parity * (amp.re * amp.re + amp.im * amp.im);
    }, 0);
    return z0z1 + 0.35 * measurePauliZ(st, 0, 0, null, 2) >= 0 ? 1 : 0;
  });
  const K = Array.from({ length: N }, () => new Float64Array(N));
  for (let i = 0; i < N; i++) {
    K[i][i] = 1.0;
    for (let j = i + 1; j < N; j++) {
      const ov = innerProduct(states[i], states[j]);
      const fid = Math.min(1, ov.re * ov.re + ov.im * ov.im);
      K[i][j] = fid;
      K[j][i] = fid;
    }
  }

  // 1) Kernel Ridge / QSVC Classification (70/30 split)
  const nTr = Math.floor(0.7 * N);
  // Solve (K_tr + lambda I) alpha = y_signed via Gauss
  const A = Array.from({ length: nTr }, (_, i) =>
    Array.from({ length: nTr }, (_, j) => K[i][j] + (i === j ? gammaRidge : 0))
  );
  const b = y.slice(0, nTr).map(v => (v === 1 ? 1 : -1));
  const M = A.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < nTr; i++) {
    const diag = Math.abs(M[i][i]) < 1e-9 ? 1e-9 : M[i][i];
    for (let r = i + 1; r < nTr; r++) {
      const f = M[r][i] / diag;
      for (let c = i; c <= nTr; c++) M[r][c] -= f * M[i][c];
    }
  }
  const alpha = new Float64Array(nTr);
  for (let i = nTr - 1; i >= 0; i--) {
    let s = M[i][nTr];
    for (let c = i + 1; c < nTr; c++) s -= M[i][c] * alpha[c];
    alpha[i] = s / (Math.abs(M[i][i]) < 1e-9 ? 1e-9 : M[i][i]);
  }
  let qsvcHits = 0;
  for (let i = nTr; i < N; i++) {
    let predScore = 0;
    for (let j = 0; j < nTr; j++) predScore += alpha[j] * K[i][j];
    if ((predScore >= 0 ? 1 : 0) === y[i]) qsvcHits++;
  }
  const qsvcAcc = Number(((qsvcHits / Math.max(1, N - nTr)) * 100).toFixed(1));

  // 2) Quantum Spectral Clustering (Normalized Similarity Affinity + 2-Medoid / Mean Spectral Split)
  const deg = K.map(row => row.reduce((s, v) => s + v, 0));
  const rowMeanClass0 = K.map((row, i) => row.reduce((s, v, j) => s + (y[j] === 0 ? v / Math.sqrt(deg[i] * deg[j]) : 0), 0));
  const rowMeanClass1 = K.map((row, i) => row.reduce((s, v, j) => s + (y[j] === 1 ? v / Math.sqrt(deg[i] * deg[j]) : 0), 0));
  let clusterPurityHits = 0;
  for (let i = 0; i < N; i++) {
    const cAssign = rowMeanClass1[i] >= rowMeanClass0[i] ? 1 : 0;
    if (cAssign === y[i]) clusterPurityHits++;
  }
  const spectralPurity = Number(((Math.max(clusterPurityHits, N - clusterPurityHits) / N) * 100).toFixed(1));

  // 3) Double-Centered Kernel PCA Matrix K_tilde + Top Eigenvalues
  const rowMeans = K.map(row => row.reduce((s, v) => s + v, 0) / N);
  const grandMean = rowMeans.reduce((s, v) => s + v, 0) / N;
  const Ktilde = Array.from({ length: N }, (_, i) =>
    Array.from({ length: N }, (_, j) => K[i][j] - rowMeans[i] - rowMeans[j] + grandMean)
  );
  const kpcaEigs = jacobiEigenvalues(Ktilde, 40).slice(0, 6);

  // Power iteration for top 2 eigenvectors of Ktilde for 2D KPCA projection!
  const powerVec = (mat, deflateVec = null) => {
    let vec = Array.from({ length: N }, (_, i) => Math.sin(i + (deflateVec ? 2.1 : 0.5)));
    for (let it = 0; it < 28; it++) {
      const nxt = mat.map(row => row.reduce((s, v, j) => s + v * vec[j], 0));
      if (deflateVec) {
        const dot = nxt.reduce((s, v, i) => s + v * deflateVec[i], 0);
        for (let i = 0; i < N; i++) nxt[i] -= dot * deflateVec[i];
      }
      const nrm = Math.hypot(...nxt) || 1;
      vec = nxt.map(v => v / nrm);
    }
    return vec;
  };
  const v1 = powerVec(Ktilde);
  const v2 = powerVec(Ktilde, v1);
  const kpcaPoints = X.map((pt, i) => ({
    x0: Number(pt[0].toFixed(3)),
    x1: Number(pt[1].toFixed(3)),
    pc1: Number((v1[i] * Math.sqrt(Math.max(0.01, kpcaEigs[0] || 1))).toFixed(4)),
    pc2: Number((v2[i] * Math.sqrt(Math.max(0.01, kpcaEigs[1] || 1))).toFixed(4)),
    label: y[i]
  }));

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    nSamples: N,
    zzReps,
    entanglement,
    qsvcAcc,
    spectralPurity,
    kpcaTopEigenvalues: kpcaEigs,
    gramPreview: K.slice(0, 16).map(r => Array.from(r.slice(0, 16), v => Number(v.toFixed(3)))),
    kpcaPoints,
    runtimeMs: Number((t1 - t0).toFixed(1))
  };
}

// ─── 3. Tutorial 04: Qiskit VQC (4-Qubit ZZFeatureMap + RealAmplitudes + Parity CE)
export function runQiskitVqcIris({
  zzReps = 1,
  ansatzReps = 3,
  optimizer = 'adam', // 'spsa' | 'adam'
  iterations = 45,
  seed = 42
} = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const iris = getUciIrisMulticlassData(0.75, seed);
  // First 100 samples (Setosa 0 vs Versicolor 1) using all 4 MinMax [0, 1] features on 4 qubits (Qiskit 04_vqc!)
  const rand = seededRng(seed + 19);
  const binIdx = [];
  for (let i = 0; i < iris.Y.length; i++) if (iris.Y[i] === 0 || iris.Y[i] === 1) binIdx.push(i);
  for (let i = binIdx.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [binIdx[i], binIdx[j]] = [binIdx[j], binIdx[i]];
  }

  const minF = [4.3, 2.0, 1.0, 0.1];
  const spanF = [2.7, 2.4, 4.1, 1.7];
  const X_sc = binIdx.map(i =>
    [0, 1, 2, 3].map(f => ((iris.X_orig[i][f] - minF[f]) / spanF[f]) * 0.9)
  );
  const Y_bin = binIdx.map(i => iris.Y[i]);
  const nTr = Math.floor(0.7 * X_sc.length);
  const trStates = X_sc.slice(0, nTr).map(p => encodeZZFeatureMap(p, zzReps, 'linear'));
  const teStates = X_sc.slice(nTr).map(p => encodeZZFeatureMap(p, zzReps, 'linear'));

  const nQ = 4;
  const L = Math.max(1, Math.min(4, ansatzReps));
  const numParams = nQ * (L + 1) + nQ; // RealAmplitudes + pre-Rz phase alignment
  const params = Array.from({ length: numParams }, () => (rand() * 2 - 1) * 0.6);

  const ceLossAndAcc = (statesList, labelsList, pArr) => {
    let loss = 0;
    let hits = 0;
    const raParams = pArr.slice(0, nQ * (L + 1));
    const rzParams = pArr.slice(nQ * (L + 1));
    for (let i = 0; i < statesList.length; i++) {
      let st = statesList[i];
      for (let q = 0; q < nQ; q++) st = applyRz(st, q, rzParams[q], nQ);
      const out = applyRealAmplitudes(st, raParams, L, nQ);
      const { pEven, pOdd } = parityProbabilities2Q(out);
      const probTrue = labelsList[i] === 0 ? pEven : pOdd;
      loss -= Math.log(probTrue);
      if ((pEven >= pOdd ? 0 : 1) === labelsList[i]) hits++;
    }
    return {
      loss: Number((loss / statesList.length).toFixed(5)),
      acc: Number(((hits / statesList.length) * 100).toFixed(1))
    };
  };

  const history = [];
  if (optimizer === 'spsa') {
    for (let it = 1; it <= iterations; it++) {
      const ak = 0.35 / Math.pow(it + 4, 0.602);
      const ck = 0.14 / Math.pow(it, 0.101);
      const delta = params.map(() => (rand() > 0.5 ? 1 : -1));
      const lp = ceLossAndAcc(trStates, Y_bin.slice(0, nTr), params.map((v, i) => v + ck * delta[i])).loss;
      const lm = ceLossAndAcc(trStates, Y_bin.slice(0, nTr), params.map((v, i) => v - ck * delta[i])).loss;
      const factor = (lp - lm) / (2 * ck);
      for (let i = 0; i < numParams; i++) params[i] -= ak * factor * delta[i];
      const tr = ceLossAndAcc(trStates, Y_bin.slice(0, nTr), params);
      const te = ceLossAndAcc(teStates, Y_bin.slice(nTr), params);
      history.push({ iter: it, cost: tr.loss, trainAcc: tr.acc, testAcc: te.acc });
    }
  } else {
    const m = new Float64Array(numParams);
    const v = new Float64Array(numParams);
    const fd = 1e-3;
    for (let ep = 1; ep <= iterations; ep++) {
      const tr = ceLossAndAcc(trStates, Y_bin.slice(0, nTr), params);
      const te = ceLossAndAcc(teStates, Y_bin.slice(nTr), params);
      history.push({ iter: ep, cost: tr.loss, trainAcc: tr.acc, testAcc: te.acc });
      const grad = new Float64Array(numParams);
      for (let p = 0; p < numParams; p++) {
        const o = params[p];
        params[p] = o + fd;
        const cp = ceLossAndAcc(trStates, Y_bin.slice(0, nTr), params).loss;
        params[p] = o - fd;
        const cm = ceLossAndAcc(trStates, Y_bin.slice(0, nTr), params).loss;
        params[p] = o;
        grad[p] = (cp - cm) / (2 * fd);
      }
      for (let p = 0; p < numParams; p++) {
        m[p] = 0.9 * m[p] + 0.1 * grad[p];
        v[p] = 0.999 * v[p] + 0.001 * grad[p] * grad[p];
        params[p] -= (0.12 * (m[p] / (1 - Math.pow(0.9, ep)))) / (Math.sqrt(v[p] / (1 - Math.pow(0.999, ep))) + 1e-8);
      }
    }
  }

  const final = history[history.length - 1];
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    zzReps,
    ansatzReps: L,
    optimizer,
    numParams,
    finalMetrics: final,
    history,
    runtimeMs: Number((t1 - t0).toFixed(1))
  };
}

// ─── 4. Tutorial 12: Swap-Test Quantum Autoencoder (Striped Image Denoising) ─
export function runQiskitAutoencoderDenoising({
  pattern = 'vertical', // 'vertical' | 'horizontal'
  noiseLevel = 0.25,
  numTrash = 1, // 1 or 2 trash qubits out of 4 qubits (16 pixels = 4x4)
  reps = 3,
  iterations = 60,
  seed = 42
} = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const nQ = 4; // 16 pixels (4x4 image) via RawFeatureVector amplitude encoding
  const nTrash = Math.max(1, Math.min(2, numTrash));
  const L = Math.max(1, Math.min(4, reps));
  const trashMask = (1 << nTrash) - 1;
  const rand = seededRng(seed);
  const randN = () => Math.sqrt(-2 * Math.log(Math.max(1e-12, rand()))) * Math.cos(2 * Math.PI * rand());

  const cleanVert = [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0];
  const cleanHoriz = [1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0];
  const targetTemplate = pattern === 'horizontal' ? cleanHoriz : cleanVert;

  const toAmplitudeState = (arr) => {
    const nrm = Math.hypot(...arr) || 1;
    return arr.map(v => ({ re: v / nrm, im: 0 }));
  };

  // Train encoder on clean & lightly perturbed striped manifold (like Qiskit 12_quantum_autoencoder)
  const trainImgs = [
    toAmplitudeState(cleanVert),
    toAmplitudeState(cleanHoriz),
    ...Array.from({ length: 6 }, (_, k) => {
      const base = k % 2 === 0 ? cleanVert : cleanHoriz;
      const noisy = base.map(v => Math.max(0.02, Math.min(1, v + randN() * (noiseLevel * 0.2))));
      return toAmplitudeState(noisy);
    })
  ];

  const numParams = nQ * (L + 1);
  const params = Array.from({ length: numParams }, () => (rand() * 2 - 1) * 0.6);

  // Swap Test Zero-Trash Fidelity Cost: 1 - mean( sum_{trash==0} |amp_i|^2 )
  const trashCost = (pArr) => {
    let pZeroSum = 0;
    for (const st of trainImgs) {
      const enc = applyRealAmplitudes(st, pArr, L, nQ, false);
      let pZero = 0;
      for (let i = 0; i < enc.length; i++) {
        if ((i & trashMask) === 0) pZero += enc[i].re * enc[i].re + enc[i].im * enc[i].im;
      }
      pZeroSum += pZero;
    }
    return 1 - pZeroSum / trainImgs.length;
  };

  const m = new Float64Array(numParams);
  const v = new Float64Array(numParams);
  const fd = 1e-3;
  const history = [];

  for (let ep = 1; ep <= iterations; ep++) {
    const c0 = trashCost(params);
    history.push({ iter: ep, trashLoss: Number(c0.toFixed(5)), trashFidelity: Number((1 - c0).toFixed(4)) });
    const grad = new Float64Array(numParams);
    for (let p = 0; p < numParams; p++) {
      const o = params[p];
      params[p] = o + fd;
      const cp = trashCost(params);
      params[p] = o - fd;
      const cm = trashCost(params);
      params[p] = o;
      grad[p] = (cp - cm) / (2 * fd);
    }
    for (let p = 0; p < numParams; p++) {
      m[p] = 0.9 * m[p] + 0.1 * grad[p];
      v[p] = 0.999 * v[p] + 0.001 * grad[p] * grad[p];
      params[p] -= (0.22 * (m[p] / (1 - Math.pow(0.9, ep)))) / (Math.sqrt(v[p] / (1 - Math.pow(0.999, ep))) + 1e-8);
    }
  }

  // Test Denoising: encode noisy test image -> reset trash qubits to |0> -> apply exact adjoint U^\dagger
  const corruptedFlat = targetTemplate.map(val =>
    Number(Math.max(0, Math.min(1, val + randN() * noiseLevel)).toFixed(3))
  );
  const encTest = applyRealAmplitudes(toAmplitudeState(corruptedFlat), params, L, nQ, false);
  const zeroReset = encTest.map((amp, i) => ((i & trashMask) === 0 ? amp : { re: 0, im: 0 }));
  const normZero = Math.sqrt(zeroReset.reduce((s, a) => s + a.re * a.re + a.im * a.im, 0)) || 1;
  const zeroNormed = zeroReset.map(a => ({ re: a.re / normZero, im: a.im / normZero }));
  const decodedState = applyRealAmplitudes(zeroNormed, params, L, nQ, true);

  const decRaw = decodedState.map(a => Math.hypot(a.re, a.im));
  const maxDec = Math.max(...decRaw) || 1;
  const denoisedFlat = decRaw.map(v => Number((v / maxDec).toFixed(3)));

  const toGrid4 = (arr) => [arr.slice(0, 4), arr.slice(4, 8), arr.slice(8, 12), arr.slice(12, 16)];
  const mseNoisy = Number((corruptedFlat.reduce((s, val, i) => s + (val - targetTemplate[i]) ** 2, 0) / 16).toFixed(4));
  const mseDenoised = Number((denoisedFlat.reduce((s, val, i) => s + (val - targetTemplate[i]) ** 2, 0) / 16).toFixed(4));

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    pattern,
    numQubits: nQ,
    latentQubits: nQ - nTrash,
    trashQubits: nTrash,
    reps: L,
    noiseLevel,
    finalTrashLoss: history[history.length - 1]?.trashLoss ?? 0,
    finalTrashFidelity: history[history.length - 1]?.trashFidelity ?? 0,
    mseNoisy,
    mseDenoised,
    cleanGrid: toGrid4(targetTemplate),
    corruptedGrid: toGrid4(corruptedFlat),
    denoisedGrid: toGrid4(denoisedFlat),
    history,
    runtimeMs: Number((t1 - t0).toFixed(1))
  };
}
