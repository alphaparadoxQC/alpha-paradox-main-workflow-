/**
 * B.Tech Quantum Search & Quantum k-Nearest Neighbors Engine
 * Implements:
 *   1. Real N-Qubit Statevector Grover Unstructured Search (Oracle + Diffusion)
 *   2. Explicit (1 + 2*n)-Qubit CSWAP Circuit Verification + Swap-Test Q-kNN Classifier
 */

import {
  clampBrowserQubits,
  amplitudeEmbeddingState,
  innerProduct
} from './nqubit-statevector.js';
import { getUciIrisMulticlassData, UCI_IRIS_CLASS_NAMES } from './variational-classifiers.js';
import { runSwapTestOverlap } from './btech-qml-algorithms.js';

/**
 * 1. Real N-Qubit Grover Search Statevector Simulator (2 <= n <= 8, N = 4..256)
 */
export function runGroverSearch({
  numQubits = 5,
  markedIndices = [19],
  maxIterations = null
} = {}) {
  const n = Math.max(2, Math.min(8, Math.floor(Number(numQubits) || 5)));
  const N = 1 << n;
  const cleanMarked = [...new Set(
    (Array.isArray(markedIndices) && markedIndices.length > 0 ? markedIndices : [0])
      .map(idx => ((Math.floor(Number(idx)) % N) + N) % N)
  )];
  const M = cleanMarked.length;

  const optimalK = Math.max(1, Math.floor((Math.PI / 4) * Math.sqrt(N / Math.max(1, M))));
  const totalIters = maxIterations ? Math.max(1, Math.min(20, maxIterations)) : Math.min(18, Math.max(optimalK + 3, 6));

  // Initial uniform superposition |s> = H^{\otimes n}|0>
  const amp = new Float64Array(N).fill(1 / Math.sqrt(N));
  const theta = Math.asin(Math.sqrt(M / N));

  const recordStep = (iter) => {
    let targetProb = 0;
    for (const m of cleanMarked) targetProb += amp[m] * amp[m];
    const nonTargetProb = Math.max(0, 1 - targetProb);
    const theoreticalProb = Math.sin((2 * iter + 1) * theta) ** 2;
    return {
      iter,
      targetProb: Number((targetProb * 100).toFixed(2)),
      nonTargetProb: Number((nonTargetProb * 100).toFixed(2)),
      theoreticalProb: Number((theoreticalProb * 100).toFixed(2)),
      amplitudes: Array.from(amp).map(v => Number(v.toFixed(4)))
    };
  };

  const history = [recordStep(0)];

  for (let k = 1; k <= totalIters; k++) {
    // 1. Oracle O_f: flip sign on marked states
    for (const m of cleanMarked) {
      amp[m] = -amp[m];
    }
    // 2. Diffusion D = 2|s><s| - I: amp_x -> 2 * mean(amp) - amp_x
    let sum = 0;
    for (let i = 0; i < N; i++) sum += amp[i];
    const mean = sum / N;
    for (let i = 0; i < N; i++) {
      amp[i] = 2 * mean - amp[i];
    }
    history.push(recordStep(k));
  }

  const optimalStep = history[Math.min(optimalK, history.length - 1)];
  const classicalExpectedQueries = Number(((N + 1) / (M + 1)).toFixed(1));
  const speedupRatio = Number((classicalExpectedQueries / Math.max(1, optimalK)).toFixed(2));

  // Scaling curve across qubit counts 2..10
  const scalingCurve = [2, 3, 4, 5, 6, 7, 8, 9, 10].map(q => {
    const dbSize = 1 << q;
    const groverOps = Math.max(1, Math.floor((Math.PI / 4) * Math.sqrt(dbSize / Math.max(1, M))));
    const classicalOps = Math.round((dbSize + 1) / (M + 1));
    return {
      qubits: q,
      dbSize,
      classicalOps,
      groverOps
    };
  });

  return {
    numQubits: n,
    databaseSize: N,
    markedIndices: cleanMarked,
    markedCount: M,
    optimalIterations: optimalK,
    peakSuccessProb: optimalStep.targetProb,
    classicalExpectedQueries,
    speedupRatio,
    history,
    optimalSnapshot: optimalStep,
    scalingCurve
  };
}

/**
 * 2. Explicit (1 + 2*n_q)-Qubit CSWAP Circuit Statevector Verification
 * Builds |0>_anc \otimes |psi_A> \otimes |psi_B>, applies H(0), CSWAP(0, 1+i, 1+n_q+i), H(0)
 * and computes exact ancilla P(0) directly from the joint 2^(1+2n_q) statevector!
 */
export function verifyExplicitSwapTestCircuit(vecA, vecB) {
  const nq = clampBrowserQubits(Math.max(1, Math.ceil(Math.log2(Math.max(2, vecA.length)))), 3);
  const stA = amplitudeEmbeddingState(vecA, nq, 0.0, true);
  const stB = amplitudeEmbeddingState(vecB, nq, 0.0, true);
  const dimQ = 1 << nq;
  const totalQ = 1 + 2 * nq; // 3, 5, or 7 qubits
  const totalDim = 1 << totalQ;

  // Initialize |0> x |stA> x |stB>
  // Index layout: (anc << (2*nq)) | (iA << nq) | iB
  const full = new Array(totalDim);
  const invSqrt2 = Math.SQRT1_2;

  for (let i = 0; i < totalDim; i++) full[i] = { re: 0, im: 0 };
  for (let iA = 0; iA < dimQ; iA++) {
    for (let iB = 0; iB < dimQ; iB++) {
      const a = stA[iA];
      const b = stB[iB];
      const re = a.re * b.re - a.im * b.im;
      const im = a.re * b.im + a.im * b.re;
      const idx0 = (iA << nq) | iB;
      // After H on ancilla: |0> -> (|0> + |1>)/sqrt(2)
      full[idx0] = { re: re * invSqrt2, im: im * invSqrt2 };
      full[(1 << (2 * nq)) | idx0] = { re: re * invSqrt2, im: im * invSqrt2 };
    }
  }

  // Apply CSWAP when ancilla == 1: swap register A (iA) and register B (iB)
  const ancOffset = 1 << (2 * nq);
  for (let iA = 0; iA < dimQ; iA++) {
    for (let iB = iA + 1; iB < dimQ; iB++) {
      const idx1 = ancOffset | (iA << nq) | iB;
      const idx2 = ancOffset | (iB << nq) | iA;
      const tmp = full[idx1];
      full[idx1] = full[idx2];
      full[idx2] = tmp;
    }
  }

  // Apply final H on ancilla and compute exact P(ancilla == 0)
  let p0 = 0;
  for (let rest = 0; rest < ancOffset; rest++) {
    const c0 = full[rest];
    const c1 = full[ancOffset | rest];
    const out0Re = (c0.re + c1.re) * invSqrt2;
    const out0Im = (c0.im + c1.im) * invSqrt2;
    p0 += out0Re * out0Re + out0Im * out0Im;
  }

  const ov = innerProduct(stA, stB);
  const analyticalP0 = 0.5 + 0.5 * (ov.re * ov.re + ov.im * ov.im);

  return {
    totalCircuitQubits: totalQ,
    registerQubits: nq,
    circuitP0: Number(p0.toFixed(8)),
    analyticalP0: Number(analyticalP0.toFixed(8)),
    discrepancy: Number(Math.abs(p0 - analyticalP0).toExponential(3)),
    fidelity: Number((2 * p0 - 1).toFixed(6))
  };
}

/**
 * 3. Swap-Test Quantum k-Nearest Neighbors (Q-kNN) vs Classical Euclidean k-NN
 */
export function runQuantumKnn({
  k = 5,
  shots = null,
  querySampleIdx = 0
} = {}) {
  const t0 = performance.now();
  const iris = getUciIrisMulticlassData(0.75, 0);
  const trainX = iris.trainIdx.map(i => iris.X_orig[i]);
  const trainY = iris.trainIdx.map(i => iris.Y[i]);
  const testX = iris.testIdx.map(i => iris.X_orig[i]);
  const testY = iris.testIdx.map(i => iris.Y[i]);

  // Append small bias coord 0.5 to preserve magnitude differences in 3-qubit amplitude state
  const nq = 3;
  const trainStates = trainX.map(r => amplitudeEmbeddingState([...r, 0.5], nq, 0.0, true));
  const testStates = testX.map(r => amplitudeEmbeddingState([...r, 0.5], nq, 0.0, true));

  let qCorrect = 0;
  let clCorrect = 0;
  let swapCalls = 0;
  const queryInspections = [];

  for (let i = 0; i < testX.length; i++) {
    const qNeighbors = [];
    const clNeighbors = [];

    for (let j = 0; j < trainX.length; j++) {
      swapCalls++;
      const stRes = runSwapTestOverlap(testStates[i], trainStates[j], shots);
      qNeighbors.push({ idx: j, label: trainY[j], dist: stRes.quantumDistSq, fidelity: stRes.exactFidelity });

      let eDist = 0;
      for (let d = 0; d < 4; d++) eDist += (testX[i][d] - trainX[j][d]) ** 2;
      clNeighbors.push({ idx: j, label: trainY[j], dist: Number(Math.sqrt(eDist).toFixed(4)) });
    }

    qNeighbors.sort((a, b) => a.dist - b.dist);
    clNeighbors.sort((a, b) => a.dist - b.dist);

    const vote = (topList) => {
      const counts = [0, 0, 0];
      for (const item of topList.slice(0, k)) counts[item.label]++;
      let best = 0;
      if (counts[1] > counts[best]) best = 1;
      if (counts[2] > counts[best]) best = 2;
      return best;
    };

    const qPred = vote(qNeighbors);
    const clPred = vote(clNeighbors);
    if (qPred === testY[i]) qCorrect++;
    if (clPred === testY[i]) clCorrect++;

    if (i === (querySampleIdx % testX.length)) {
      queryInspections.push({
        testIdx: i,
        features: testX[i],
        trueClass: UCI_IRIS_CLASS_NAMES[testY[i]],
        qPredClass: UCI_IRIS_CLASS_NAMES[qPred],
        clPredClass: UCI_IRIS_CLASS_NAMES[clPred],
        topQuantumNeighbors: qNeighbors.slice(0, k).map(nb => ({
          ...nb,
          className: UCI_IRIS_CLASS_NAMES[nb.label]
        })),
        cswapVerification: verifyExplicitSwapTestCircuit(
          [...testX[i], 0.5],
          [...trainX[qNeighbors[0].idx], 0.5]
        )
      });
    }
  }

  return {
    k,
    trainCount: trainX.length,
    testCount: testX.length,
    swapCalls,
    quantumAccuracy: Number(((qCorrect / testX.length) * 100).toFixed(1)),
    classicalAccuracy: Number(((clCorrect / testX.length) * 100).toFixed(1)),
    groverQueryAdvantage: `${Math.round(trainX.length / Math.sqrt(trainX.length))}x Amplitude-Amplification Factor (Theoretical with QRAM)`,
    inspection: queryInspections[0],
    runtimeMs: Number((performance.now() - t0).toFixed(1))
  };
}
