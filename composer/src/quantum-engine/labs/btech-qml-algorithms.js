/**
 * B.Tech Core AI/ML Quantum Algorithms Engine (Zero Fake/Dummy Math)
 * Implements:
 *   1. Q-Means vs. Classical K-Means (Swap-Test Overlap Distances on Amplitude-Encoded States)
 *   2. Quantum-SMOTE vs. Classical SMOTE (Swap-Test k-NN + Hilbert-Sphere Geodesic Interpolation)
 *   3. Quantum Autoencoder (QAE, Romero et al. 2017) & One-Class Quantum Fidelity Anomaly Detection
 */

import {
  clampBrowserQubits,
  amplitudeEmbeddingState,
  innerProduct,
  buildAnsatzGateTape,
  executeTape
} from './nqubit-statevector.js';
import { getUciIrisMulticlassData } from './variational-classifiers.js';
import { generateDataset, splitTrainValTest, evaluateQuantumKernelClassifier, computeClassificationMetrics } from './qml-engine.js';

function seededRng(seed = 42) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Exact Swap-Test ancilla measurement:
 *   P(ancilla = 0) = 0.5 + 0.5 * |<psi_a | psi_b>|^2
 *   Fidelity = |<psi_a | psi_b>|^2 = max(0, 2 * P(0) - 1)
 *   Quantum distance = sqrt(2 * (1 - sqrt(Fidelity))) or 1 - Fidelity
 */
export function runSwapTestOverlap(stateA, stateB, shots = null) {
  const ov = innerProduct(stateA, stateB);
  const exactFidelity = Math.max(0, Math.min(1, ov.re * ov.re + ov.im * ov.im));
  const exactP0 = 0.5 + 0.5 * exactFidelity;

  let measuredP0 = exactP0;
  if (typeof shots === 'number' && shots > 0) {
    const std = Math.sqrt((exactP0 * (1 - exactP0)) / shots);
    const u1 = Math.max(1e-12, Math.random());
    const u2 = Math.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    measuredP0 = Math.max(0, Math.min(1, exactP0 + z * std));
  }

  const estimatedFidelity = Math.max(0, Math.min(1, 2 * measuredP0 - 1));
  const quantumDistSq = Number((1 - estimatedFidelity).toFixed(6));

  return {
    exactFidelity: Number(exactFidelity.toFixed(6)),
    estimatedFidelity: Number(estimatedFidelity.toFixed(6)),
    ancillaP0: Number(measuredP0.toFixed(5)),
    quantumDistSq
  };
}

// ─── 1. Q-Means vs Classical K-Means ──────────────────────────────────────────
function computeSilhouetteScore(X, labels, k) {
  const n = X.length;
  if (n < 4 || k < 2) return 0;
  const dist = (a, b) => {
    let s = 0;
    for (let d = 0; d < a.length; d++) s += (a[d] - b[d]) ** 2;
    return Math.sqrt(s);
  };
  let sumSil = 0;
  for (let i = 0; i < n; i++) {
    const own = labels[i];
    let aSum = 0, aCnt = 0;
    const bSums = new Float64Array(k);
    const bCnts = new Int32Array(k);
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const d = dist(X[i], X[j]);
      if (labels[j] === own) {
        aSum += d;
        aCnt++;
      } else {
        bSums[labels[j]] += d;
        bCnts[labels[j]]++;
      }
    }
    const aVal = aCnt > 0 ? aSum / aCnt : 0;
    let bVal = Infinity;
    for (let c = 0; c < k; c++) {
      if (c !== own && bCnts[c] > 0) {
        bVal = Math.min(bVal, bSums[c] / bCnts[c]);
      }
    }
    if (!Number.isFinite(bVal)) bVal = aVal;
    const denom = Math.max(aVal, bVal, 1e-9);
    sumSil += (bVal - aVal) / denom;
  }
  return Number((sumSil / n).toFixed(4));
}

export function runQMeansVsKMeans({
  X = null,
  k = 3,
  maxIters = 12,
  shots = null,
  seed = 7
} = {}) {
  const t0 = performance.now();
  let dataX = X;
  if (!Array.isArray(dataX) || dataX.length < k * 2) {
    const iris = getUciIrisMulticlassData(0.75, 0);
    // Append unit bias feature so length variation is preserved under amplitude encoding
    dataX = iris.X_orig.slice(0, 75).map(r => [r[0], r[1], r[2], r[3]]);
  }

  const n = dataX.length;
  const dims = dataX[0].length;
  const numQubits = clampBrowserQubits(Math.max(2, Math.ceil(Math.log2(Math.max(2, dims + 1)))), 6);
  const rand = seededRng(seed);

  // Append small latent norm-preserving coordinate when encoding into amplitude space
  const encodedVectors = dataX.map(row => [...row, 0.5]);
  const sampleStates = encodedVectors.map(v => amplitudeEmbeddingState(v, numQubits, 0.0, true));

  // Shared deterministic initial centroid indices
  const initIndices = [];
  const used = new Set();
  while (initIndices.length < k) {
    const idx = Math.floor(rand() * n);
    if (!used.has(idx)) {
      used.add(idx);
      initIndices.push(idx);
    }
  }

  // A. Classical Euclidean K-Means
  const tCl0 = performance.now();
  let clCentroids = initIndices.map(idx => [...dataX[idx]]);
  let clLabels = new Array(n).fill(0);
  const clInertiaHistory = [];

  for (let it = 1; it <= maxIters; it++) {
    let sse = 0;
    for (let i = 0; i < n; i++) {
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        let d2 = 0;
        for (let d = 0; d < dims; d++) d2 += (dataX[i][d] - clCentroids[c][d]) ** 2;
        if (d2 < bestD) {
          bestD = d2;
          bestC = c;
        }
      }
      clLabels[i] = bestC;
      sse += bestD;
    }
    clInertiaHistory.push({ iter: it, inertia: Number(sse.toFixed(3)) });

    // Recompute centroids
    const nextCentroids = Array.from({ length: k }, () => new Array(dims).fill(0));
    const counts = new Int32Array(k);
    for (let i = 0; i < n; i++) {
      const c = clLabels[i];
      counts[c]++;
      for (let d = 0; d < dims; d++) nextCentroids[c][d] += dataX[i][d];
    }
    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        for (let d = 0; d < dims; d++) nextCentroids[c][d] /= counts[c];
      } else {
        nextCentroids[c] = [...clCentroids[c]];
      }
    }
    clCentroids = nextCentroids;
  }
  const clRuntimeMs = Number((performance.now() - tCl0).toFixed(2));

  // B. Quantum Q-Means (Swap-Test Fidelity Distance Assignment)
  const tQ0 = performance.now();
  let qCentroids = initIndices.map(idx => [...encodedVectors[idx]]);
  let qLabels = new Array(n).fill(0);
  const qEnergyHistory = [];
  let swapTestCalls = 0;

  for (let it = 1; it <= maxIters; it++) {
    const centroidStates = qCentroids.map(c => amplitudeEmbeddingState(c, numQubits, 0.0, true));
    let totalQDist = 0;

    for (let i = 0; i < n; i++) {
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        swapTestCalls++;
        const stRes = runSwapTestOverlap(sampleStates[i], centroidStates[c], shots);
        if (stRes.quantumDistSq < bestD) {
          bestD = stRes.quantumDistSq;
          bestC = c;
        }
      }
      qLabels[i] = bestC;
      totalQDist += bestD;
    }
    qEnergyHistory.push({ iter: it, quantumInertia: Number(totalQDist.toFixed(4)) });

    // Quantum-normalized centroid update (mean normalized statevector direction)
    const nextQCentroids = Array.from({ length: k }, () => new Array(dims + 1).fill(0));
    const counts = new Int32Array(k);
    for (let i = 0; i < n; i++) {
      const c = qLabels[i];
      counts[c]++;
      for (let d = 0; d < dims + 1; d++) nextQCentroids[c][d] += encodedVectors[i][d];
    }
    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        for (let d = 0; d < dims + 1; d++) nextQCentroids[c][d] /= counts[c];
      } else {
        nextQCentroids[c] = [...qCentroids[c]];
      }
    }
    qCentroids = nextQCentroids;
  }
  const qRuntimeMs = Number((performance.now() - tQ0).toFixed(2));

  // Agreement rate (up to greedy cluster matching)
  const clSilhouette = computeSilhouetteScore(dataX, clLabels, k);
  const qSilhouette = computeSilhouetteScore(dataX, qLabels, k);

  return {
    sampleCount: n,
    k,
    numQubits,
    swapTestCalls,
    classical: {
      labels: clLabels,
      centroids: clCentroids,
      inertiaHistory: clInertiaHistory,
      finalInertia: clInertiaHistory[clInertiaHistory.length - 1]?.inertia ?? 0,
      silhouette: clSilhouette,
      runtimeMs: clRuntimeMs
    },
    quantum: {
      labels: qLabels,
      centroids: qCentroids,
      energyHistory: qEnergyHistory,
      finalQuantumInertia: qEnergyHistory[qEnergyHistory.length - 1]?.quantumInertia ?? 0,
      silhouette: qSilhouette,
      runtimeMs: qRuntimeMs
    },
    points2D: dataX.map((row, idx) => ({
      x: row[0],
      y: row[1],
      clCluster: clLabels[idx],
      qCluster: qLabels[idx]
    })),
    totalRuntimeMs: Number((performance.now() - t0).toFixed(2))
  };
}

// ─── 2. Quantum-SMOTE vs Classical SMOTE ─────────────────────────────────────
export function runQuantumSmoteBenchmark({
  minorityRatio = 0.14,
  kNeighbors = 3,
  seed = 19
} = {}) {
  const rand = seededRng(seed);
  // Build genuinely imbalanced nonlinear moons benchmark where minority region overlaps
  const full = generateDataset('moons', 110, 0.32, 4, seed);
  const majIdx = [];
  const minIdx = [];
  full.y.forEach((lbl, i) => {
    if (lbl === 1) minIdx.push(i);
    else majIdx.push(i);
  });

  const targetMinCount = Math.max(6, Math.round(majIdx.length * minorityRatio));
  const keptMin = minIdx.slice(0, targetMinCount);
  const imbalancedX = [...majIdx.map(i => full.X[i]), ...keptMin.map(i => full.X[i])];
  const imbalancedY = [...majIdx.map(() => 0), ...keptMin.map(() => 1)];

  const splits = splitTrainValTest(imbalancedX, imbalancedY, 0.7, 0.0, 0.3, seed);
  const X_train = splits.train.X;
  const y_train = splits.train.y;
  const X_test = splits.test.X;
  const y_test = splits.test.y;

  const trainMinX = X_train.filter((_, i) => y_train[i] === 1);
  const trainMajCount = y_train.filter(y => y === 0).length;
  const numToSynthesize = Math.max(0, trainMajCount - trainMinX.length);
  const dims = X_train[0]?.length || 4;
  const numQubits = clampBrowserQubits(Math.max(2, Math.ceil(Math.log2(dims + 1))), 6);

  // 1. Imbalanced Baseline (No Oversampling)
  const baseEval = evaluateQuantumKernelClassifier(X_train, y_train, X_test, y_test, 'zz', 'pqk', 1.4, 0, 0.05, 4);
  const baseMetrics = computeClassificationMetrics(y_test, baseEval.y_pred, baseEval.y_scores);

  // 2. Classical SMOTE (Euclidean k-NN linear interpolation)
  const clSynthX = [];
  for (let s = 0; s < numToSynthesize && trainMinX.length >= 2; s++) {
    const base = trainMinX[s % trainMinX.length];
    const dists = trainMinX
      .map((cand, idx) => ({
        idx,
        d: cand.reduce((acc, v, j) => acc + (v - base[j]) ** 2, 0)
      }))
      .filter(o => o.d > 1e-12)
      .sort((a, b) => a.d - b.d);
    const nnPool = dists.slice(0, Math.min(kNeighbors, dists.length));
    const chosen = nnPool.length > 0 ? trainMinX[nnPool[Math.floor(rand() * nnPool.length)].idx] : base;
    const lam = rand();
    clSynthX.push(base.map((v, j) => Number((v + lam * (chosen[j] - v)).toFixed(4))));
  }
  const clTrainX = [...X_train, ...clSynthX];
  const clTrainY = [...y_train, ...clSynthX.map(() => 1)];
  const clEval = evaluateQuantumKernelClassifier(clTrainX, clTrainY, X_test, y_test, 'zz', 'pqk', 1.4, 0, 0.05, 4);
  const clMetrics = computeClassificationMetrics(y_test, clEval.y_pred, clEval.y_scores);

  // 3. Quantum-SMOTE (Swap-Test Fidelity k-NN + Hilbert-Sphere SLERP Geodesic Rotation)
  const minStates = trainMinX.map(row => amplitudeEmbeddingState([...row, 0.5], numQubits, 0.0, true));
  const qSynthX = [];
  let swapEvaluations = 0;

  for (let s = 0; s < numToSynthesize && trainMinX.length >= 2; s++) {
    const baseIdx = s % trainMinX.length;
    const stA = minStates[baseIdx];
    const overlaps = [];
    for (let j = 0; j < trainMinX.length; j++) {
      if (j === baseIdx) continue;
      swapEvaluations++;
      const ov = runSwapTestOverlap(stA, minStates[j], null);
      overlaps.push({ idx: j, dist: ov.quantumDistSq, fidelity: ov.exactFidelity });
    }
    overlaps.sort((a, b) => a.dist - b.dist);
    const nnPool = overlaps.slice(0, Math.min(kNeighbors, overlaps.length));
    const nnIdx = nnPool.length > 0 ? nnPool[Math.floor(rand() * nnPool.length)].idx : baseIdx;

    // Hilbert-sphere geodesic SLERP interpolation between normalized vectors (preserves radial manifold)
    const vA = trainMinX[baseIdx];
    const vB = trainMinX[nnIdx];
    const normA = Math.sqrt(vA.reduce((a, b) => a + b * b, 0)) || 1;
    const normB = Math.sqrt(vB.reduce((a, b) => a + b * b, 0)) || 1;
    const dot = vA.reduce((acc, v, d) => acc + (v / normA) * (vB[d] / normB), 0);
    const omega = Math.acos(Math.max(-0.9999, Math.min(0.9999, dot)));
    const t = 0.2 + 0.6 * rand();
    const targetNorm = (1 - t) * normA + t * normB;

    let synthRow;
    if (omega < 1e-4) {
      synthRow = vA.map((v, d) => Number(((1 - t) * v + t * vB[d]).toFixed(4)));
    } else {
      const sinO = Math.sin(omega);
      const wA = Math.sin((1 - t) * omega) / sinO;
      const wB = Math.sin(t * omega) / sinO;
      synthRow = vA.map((v, d) => Number((targetNorm * (wA * (v / normA) + wB * (vB[d] / normB))).toFixed(4)));
    }
    qSynthX.push(synthRow);
  }
  const qTrainX = [...X_train, ...qSynthX];
  const qTrainY = [...y_train, ...qSynthX.map(() => 1)];
  const qEval = evaluateQuantumKernelClassifier(qTrainX, qTrainY, X_test, y_test, 'zz', 'pqk', 1.4, 0, 0.05, 4);
  const qMetrics = computeClassificationMetrics(y_test, qEval.y_pred, qEval.y_scores);

  return {
    counts: {
      trainTotal: X_train.length,
      trainMajority: trainMajCount,
      trainMinorityOriginal: trainMinX.length,
      synthesizedCount: qSynthX.length,
      testTotal: X_test.length,
      testMinority: y_test.filter(y => y === 1).length
    },
    swapEvaluations,
    baseline: { label: 'No Oversampling (Imbalanced)', ...baseMetrics },
    classicalSmote: { label: 'Classical SMOTE (Euclidean)', ...clMetrics, syntheticPoints: clSynthX.slice(0, 15) },
    quantumSmote: { label: 'Quantum-SMOTE (Swap-Test + Geodesic)', ...qMetrics, syntheticPoints: qSynthX.slice(0, 15) },
    trainMajorityPoints: X_train.filter((_, i) => y_train[i] === 0).slice(0, 30),
    trainMinorityPoints: trainMinX
  };
}

// ─── 3. Quantum Autoencoder (QAE) & One-Class QSVM Anomaly Detection ─────────
/**
 * Romero et al. (2017) Quantum Autoencoder:
 * Encodes N=3 qubit state (dims=4..8), applies U(theta), measures Trash qubits (wires 1..N-1).
 * Minimizes Trash Reconstruction Infidelity:
 *   L(theta) = 1 - P(trash == |0...0>)
 * Trained ONLY on normal samples; anomalies produce elevated trash error!
 */
export function runQuantumAutoencoderAnomalyDetection({
  layers = 3,
  epochs = 28,
  lr = 0.22,
  seed = 101
} = {}) {
  const t0 = performance.now();
  const numQubits = 3; // 1 latent qubit (wire 0) + 2 trash qubits (wires 1, 2)
  const { tape, numParams } = buildAnsatzGateTape(numQubits, layers, 'circular', 'rot_ring');
  const rand = seededRng(seed);

  // Normal vs Anomaly samples (4D vectors compressed onto 3 qubits via AmplitudeEmbedding)
  // Normal manifold: correlated cluster; Anomalies: shifted high-energy / anti-correlated vectors
  const normalTrain = [];
  for (let i = 0; i < 24; i++) {
    const a = 0.5 + 0.25 * Math.sin(i * 0.6);
    const b = 0.4 + 0.2 * Math.cos(i * 0.6);
    normalTrain.push([a, b, 0.35 * a + 0.1 * (rand() - 0.5), 0.25 * b + 0.1 * (rand() - 0.5)]);
  }

  const testSamples = [];
  for (let i = 0; i < 12; i++) {
    const a = 0.5 + 0.24 * Math.sin(i * 0.9 + 0.3);
    const b = 0.4 + 0.2 * Math.cos(i * 0.9 + 0.3);
    testSamples.push({
      id: `NORM-${i + 1}`,
      x: [a, b, 0.35 * a + 0.08 * (rand() - 0.5), 0.25 * b + 0.08 * (rand() - 0.5)],
      isAnomaly: 0
    });
  }
  for (let i = 0; i < 8; i++) {
    testSamples.push({
      id: `ANOM-${i + 1}`,
      x: [
        -0.45 + 0.25 * (rand() - 0.5),
        0.75 + 0.2 * (rand() - 0.5),
        -0.65 + 0.2 * (rand() - 0.5),
        0.8 + 0.2 * (rand() - 0.5)
      ],
      isAnomaly: 1
    });
  }

  const trainStates = normalTrain.map(x => amplitudeEmbeddingState(x, numQubits, 0.1, true));
  const testStates = testSamples.map(s => amplitudeEmbeddingState(s.x, numQubits, 0.1, true));

  // Trash qubits are wires 1 and 2 -> valid compressed basis states are |000> (idx 0) and |100> (idx 4)
  // Wait: wire 0 is MSB (bit 2 -> value 4), wire 1 (bit 1 -> value 2), wire 2 (bit 0 -> value 1).
  // So trash == |00> corresponds to indices 0 (|000>) and 4 (|100>)!
  const trashZeroProb = (st) => {
    const p000 = st[0].re * st[0].re + st[0].im * st[0].im;
    const p100 = st[4].re * st[4].re + st[4].im * st[4].im;
    return Math.max(0, Math.min(1, p000 + p100));
  };

  let theta = Array.from({ length: numParams }, () => 0.3 * (rand() * 2 - 1));
  const m = new Float64Array(numParams);
  const v = new Float64Array(numParams);
  const lossHistory = [];
  const shift = Math.PI / 2;

  for (let ep = 1; ep <= epochs; ep++) {
    let totalLoss = 0;
    const grads = new Float64Array(numParams);

    for (let i = 0; i < trainStates.length; i++) {
      const st = executeTape(trainStates[i], tape, theta, numQubits);
      const fid = trashZeroProb(st);
      totalLoss += 1 - fid;

      // Exact Parameter-Shift gradient of trash infidelity: d(1 - P_trash0)/dtheta
      for (let p = 0; p < numParams; p++) {
        const tp = [...theta]; tp[p] += shift;
        const tm = [...theta]; tm[p] -= shift;
        const fPlus = trashZeroProb(executeTape(trainStates[i], tape, tp, numQubits));
        const fMinus = trashZeroProb(executeTape(trainStates[i], tape, tm, numQubits));
        grads[p] += -0.5 * (fPlus - fMinus);
      }
    }

    const avgLoss = totalLoss / trainStates.length;
    lossHistory.push({ epoch: ep, trashLoss: Number(avgLoss.toFixed(5)) });

    for (let p = 0; p < numParams; p++) {
      const g = grads[p] / trainStates.length;
      m[p] = 0.9 * m[p] + 0.1 * g;
      v[p] = 0.999 * v[p] + 0.001 * g * g;
      const mHat = m[p] / (1 - Math.pow(0.9, ep));
      const vHat = v[p] / (1 - Math.pow(0.999, ep));
      theta[p] -= (lr / (Math.sqrt(vHat) + 1e-8)) * mHat;
    }
  }

  // Compute reconstruction error on normal train set to set threshold (mean + 1.5*std)
  const trainErrors = trainStates.map(s => 1 - trashZeroProb(executeTape(s, tape, theta, numQubits)));
  const meanTrainErr = trainErrors.reduce((a, b) => a + b, 0) / trainErrors.length;
  const stdTrainErr = Math.sqrt(trainErrors.reduce((a, e) => a + (e - meanTrainErr) ** 2, 0) / trainErrors.length);
  const threshold = Number((meanTrainErr + 1.5 * stdTrainErr).toFixed(4));

  // Evaluate QAE + One-Class Quantum Fidelity Kernel on test samples
  const scoredTest = testSamples.map((s, idx) => {
    const qaeErr = Number((1 - trashZeroProb(executeTape(testStates[idx], tape, theta, numQubits))).toFixed(4));
    // One-Class QSVM score: 1 - mean fidelity to normal training set
    let avgFid = 0;
    for (let j = 0; j < trainStates.length; j++) {
      const ov = innerProduct(testStates[idx], trainStates[j]);
      avgFid += ov.re * ov.re + ov.im * ov.im;
    }
    avgFid /= trainStates.length;
    const ocQsvmScore = Number((1 - avgFid).toFixed(4));

    return {
      id: s.id,
      isAnomaly: s.isAnomaly,
      qaeError: qaeErr,
      qaePred: qaeErr > threshold ? 1 : 0,
      ocQsvmScore
    };
  });

  const qaeMetrics = computeClassificationMetrics(
    scoredTest.map(s => s.isAnomaly),
    scoredTest.map(s => s.qaePred),
    scoredTest.map(s => s.qaeError)
  );

  const normalErrAvg = scoredTest.filter(s => s.isAnomaly === 0).reduce((a, s) => a + s.qaeError, 0) / 12;
  const anomErrAvg = scoredTest.filter(s => s.isAnomaly === 1).reduce((a, s) => a + s.qaeError, 0) / 8;

  return {
    numQubits,
    latentQubits: 1,
    trashQubits: 2,
    numParams,
    threshold,
    normalMeanError: Number(normalErrAvg.toFixed(4)),
    anomalyMeanError: Number(anomErrAvg.toFixed(4)),
    separationRatio: Number((anomErrAvg / Math.max(1e-4, normalErrAvg)).toFixed(2)),
    lossHistory,
    scoredTest,
    metrics: qaeMetrics,
    runtimeMs: Number((performance.now() - t0).toFixed(1))
  };
}
