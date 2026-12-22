/**
 * Genuine PennyLane Variational Classifiers Engine
 * Implements:
 *   1. Binary Parity Classifier (BasisState + 4Q Rot/CNOT ring + Square Loss + Nesterov)
 *   2. Binary Iris Amplitude Classifier (Mottonen get_angles + latent padding + 3-stage preprocessing + RdBu grid)
 *   3. Multiclass Margin Classifier (AmplitudeEmbedding + One-vs-All QNodes + Margin Loss + Adam + argmax)
 *
 * Uses exact reverse-mode statevector adjoint differentiation & real UCI Iris / 4-bit parity data.
 */

import {
  clampBrowserQubits,
  basisStatePrep,
  amplitudeEmbeddingState,
  mottonenGetAngles,
  mottonenStatePrep,
  buildAnsatzGateTape,
  executeTape,
  measurePauliZ,
  computeAdjointGradientsExact
} from './nqubit-statevector.js';

function seededRng(seed = 42) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ─── Real UCI Iris Dataset (150 samples x 4 features, 3 classes) ─────────────
// Features: [sepal_length, sepal_width, petal_length, petal_width]
// Classes: 0 = Iris-setosa (0..49), 1 = Iris-versicolor (50..99), 2 = Iris-virginica (100..149)
const UCI_IRIS_ROWS = [
  [5.1,3.5,1.4,0.2,0],[4.9,3.0,1.4,0.2,0],[4.7,3.2,1.3,0.2,0],[4.6,3.1,1.5,0.2,0],[5.0,3.6,1.4,0.2,0],
  [5.4,3.9,1.7,0.4,0],[4.6,3.4,1.4,0.3,0],[5.0,3.4,1.5,0.2,0],[4.4,2.9,1.4,0.2,0],[4.9,3.1,1.5,0.1,0],
  [5.4,3.7,1.5,0.2,0],[4.8,3.4,1.6,0.2,0],[4.8,3.0,1.4,0.1,0],[4.3,3.0,1.1,0.1,0],[5.8,4.0,1.2,0.2,0],
  [5.7,4.4,1.5,0.4,0],[5.4,3.9,1.3,0.4,0],[5.1,3.5,1.4,0.3,0],[5.7,3.8,1.7,0.3,0],[5.1,3.8,1.5,0.3,0],
  [5.4,3.4,1.7,0.2,0],[5.1,3.7,1.5,0.4,0],[4.6,3.6,1.0,0.2,0],[5.1,3.3,1.7,0.5,0],[4.8,3.4,1.9,0.2,0],
  [5.0,3.0,1.6,0.2,0],[5.0,3.4,1.6,0.4,0],[5.2,3.5,1.5,0.2,0],[5.2,3.4,1.4,0.2,0],[4.7,3.2,1.6,0.2,0],
  [4.8,3.1,1.6,0.2,0],[5.4,3.4,1.5,0.4,0],[5.2,4.1,1.5,0.1,0],[5.5,4.2,1.4,0.2,0],[4.9,3.1,1.5,0.2,0],
  [5.0,3.2,1.2,0.2,0],[5.5,3.5,1.3,0.2,0],[4.9,3.6,1.4,0.1,0],[4.4,3.0,1.3,0.2,0],[5.1,3.4,1.5,0.2,0],
  [5.0,3.5,1.3,0.3,0],[4.5,2.3,1.3,0.3,0],[4.4,3.2,1.3,0.2,0],[5.0,3.5,1.6,0.6,0],[5.1,3.8,1.9,0.4,0],
  [4.8,3.0,1.4,0.3,0],[5.1,3.8,1.6,0.2,0],[4.6,3.2,1.4,0.2,0],[5.3,3.7,1.5,0.2,0],[5.0,3.3,1.4,0.2,0],
  [7.0,3.2,4.7,1.4,1],[6.4,3.2,4.5,1.5,1],[6.9,3.1,4.9,1.5,1],[5.5,2.3,4.0,1.3,1],[6.5,2.8,4.6,1.5,1],
  [5.7,2.8,4.5,1.3,1],[6.3,3.3,4.7,1.6,1],[4.9,2.4,3.3,1.0,1],[6.6,2.9,4.6,1.3,1],[5.2,2.7,3.9,1.4,1],
  [5.0,2.0,3.5,1.0,1],[5.9,3.0,4.2,1.5,1],[6.0,2.2,4.0,1.0,1],[6.1,2.9,4.7,1.4,1],[5.6,2.9,3.6,1.3,1],
  [6.7,3.1,4.4,1.4,1],[5.6,3.0,4.5,1.5,1],[5.8,2.7,4.1,1.0,1],[6.2,2.2,4.5,1.5,1],[5.6,2.5,3.9,1.1,1],
  [5.9,3.2,4.8,1.8,1],[6.1,2.8,4.0,1.3,1],[6.3,2.5,4.9,1.5,1],[6.1,2.8,4.7,1.2,1],[6.4,2.9,4.3,1.3,1],
  [6.6,3.0,4.4,1.4,1],[6.8,2.8,4.8,1.4,1],[6.7,3.0,5.0,1.7,1],[6.0,2.9,4.5,1.5,1],[5.7,2.6,3.5,1.0,1],
  [5.5,2.4,3.8,1.1,1],[5.5,2.4,3.7,1.0,1],[5.8,2.7,3.9,1.2,1],[6.0,2.7,5.1,1.6,1],[5.4,3.0,4.5,1.5,1],
  [6.0,3.4,4.5,1.6,1],[6.7,3.1,4.7,1.5,1],[6.3,2.3,4.4,1.3,1],[5.6,3.0,4.1,1.3,1],[5.5,2.5,4.0,1.3,1],
  [5.5,2.6,4.4,1.2,1],[6.1,3.0,4.6,1.4,1],[5.8,2.6,4.0,1.2,1],[5.0,2.3,3.3,1.0,1],[5.6,2.7,4.2,1.3,1],
  [5.7,3.0,4.2,1.2,1],[5.7,2.9,4.2,1.3,1],[6.2,2.9,4.3,1.3,1],[5.1,2.5,3.0,1.1,1],[5.7,2.8,4.1,1.3,1],
  [6.3,3.3,6.0,2.5,2],[5.8,2.7,5.1,1.9,2],[7.1,3.0,5.9,2.1,2],[6.3,2.9,5.6,1.8,2],[6.5,3.0,5.8,2.2,2],
  [7.6,3.0,6.6,2.1,2],[4.9,2.5,4.5,1.7,2],[7.3,2.9,6.3,1.8,2],[6.7,2.5,5.8,1.8,2],[7.2,3.6,6.1,2.5,2],
  [6.5,3.2,5.1,2.0,2],[6.4,2.7,5.3,1.9,2],[6.8,3.0,5.5,2.1,2],[5.7,2.5,5.0,2.0,2],[5.8,2.8,5.1,2.4,2],
  [6.4,3.2,5.3,2.3,2],[6.5,3.0,5.5,1.8,2],[7.7,3.8,6.7,2.2,2],[7.7,2.6,6.9,2.3,2],[6.0,2.2,5.0,1.5,2],
  [6.9,3.2,5.7,2.3,2],[5.6,2.8,4.9,2.0,2],[7.7,2.8,6.7,2.0,2],[6.3,2.7,4.9,1.8,2],[6.7,3.3,5.7,2.1,2],
  [7.2,3.2,6.0,1.8,2],[6.2,2.8,4.8,1.8,2],[6.1,3.0,4.9,1.8,2],[6.4,2.8,5.6,2.1,2],[7.2,3.0,5.8,1.6,2],
  [7.4,2.8,6.1,1.9,2],[7.9,3.8,6.4,2.0,2],[6.4,2.8,5.6,2.2,2],[6.3,2.8,5.1,1.5,2],[6.1,2.6,5.6,1.4,2],
  [7.7,3.0,6.1,2.3,2],[6.3,3.4,5.6,2.4,2],[6.4,3.1,5.5,1.8,2],[6.0,3.0,4.8,1.8,2],[6.9,3.1,5.4,2.1,2],
  [6.7,3.1,5.6,2.4,2],[6.9,3.1,5.1,2.3,2],[5.8,2.7,5.1,1.9,2],[6.8,3.2,5.9,2.3,2],[6.7,3.3,5.7,2.5,2],
  [6.7,3.0,5.2,2.3,2],[6.3,2.5,5.0,1.9,2],[6.5,3.0,5.2,2.0,2],[6.2,3.4,5.4,2.3,2],[5.9,3.0,5.1,1.8,2]
];

export const UCI_IRIS_CLASS_NAMES = ['Iris-setosa (0)', 'Iris-versicolor (1)', 'Iris-virginica (2)'];
export const UCI_IRIS_FEATURE_NAMES = ['Sepal Length', 'Sepal Width', 'Petal Length', 'Petal Width'];

export function getUciIrisMulticlassData(trainSplit = 0.75, seed = 0) {
  const rand = seededRng(seed + 17);
  const X = UCI_IRIS_ROWS.map(r => r.slice(0, 4));
  const Y = UCI_IRIS_ROWS.map(r => r[4]);

  const X_norm = X.map(row => {
    const norm = Math.sqrt(row.reduce((s, v) => s + v * v, 0)) || 1;
    return row.map(v => v / norm);
  });

  const idx = Array.from({ length: X.length }, (_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  const nTrain = Math.floor(trainSplit * X.length);

  return {
    X_orig: X,
    X_norm,
    Y,
    trainIdx: idx.slice(0, nTrain),
    testIdx: idx.slice(nTrain),
    firstOriginal: X[0],
    firstNormalized: X_norm[0]
  };
}

export function getUciIrisBinary2ClassData(
  trainSplit = 0.75,
  seed = 0,
  latentPad = 0.1,
  classPair = '0v1',
  externalX = null,
  externalY = null
) {
  const rand = seededRng(seed + 5);
  let X_raw;
  let Y;

  if (Array.isArray(externalX) && Array.isArray(externalY) && externalX.length >= 20) {
    // Use loaded external dataset (binary: class 0 vs rest/1), positive-scaled [0.05..1.35]
    const uniq = Array.from(new Set(externalY)).sort((a, b) => a - b);
    const posCls = uniq[0];
    const maxF0 = Math.max(...externalX.map(r => r[0] ?? 0));
    const minF0 = Math.min(...externalX.map(r => r[0] ?? 0));
    const maxF1 = Math.max(...externalX.map(r => r[1] ?? 0));
    const minF1 = Math.min(...externalX.map(r => r[1] ?? 0));
    const s0 = maxF0 - minF0 || 1;
    const s1 = maxF1 - minF1 || 1;
    X_raw = externalX.slice(0, 120).map(r => [
      Number((0.05 + (((r[0] ?? 0) - minF0) / s0) * 1.25).toFixed(3)),
      Number((0.05 + (((r[1] ?? 0) - minF1) / s1) * 1.25).toFixed(3))
    ]);
    Y = externalY.slice(0, 120).map(y => (y === posCls ? 1 : -1));
  } else {
    const [cA, cB] = classPair === '1v2' ? [1, 2] : classPair === '0v2' ? [0, 2] : [0, 1];
    // For 0v1 use features [0,1] (classic PennyLane), for 1v2 / 0v2 use informative petal/sepal [2,3] or [0,2] shifted positive
    const sub = UCI_IRIS_ROWS.filter(r => r[4] === cA || r[4] === cB);
    const fIdx0 = classPair === '1v2' ? 2 : 0;
    const fIdx1 = classPair === '1v2' ? 3 : 1;
    const min0 = Math.min(...sub.map(r => r[fIdx0]));
    const max0 = Math.max(...sub.map(r => r[fIdx0]));
    const min1 = Math.min(...sub.map(r => r[fIdx1]));
    const max1 = Math.max(...sub.map(r => r[fIdx1]));
    const sp0 = max0 - min0 || 1;
    const sp1 = max1 - min1 || 1;

    X_raw = sub.map(r => [
      Number((0.05 + ((r[fIdx0] - min0) / sp0) * 1.25).toFixed(3)),
      Number((0.05 + ((r[fIdx1] - min1) / sp1) * 1.25).toFixed(3))
    ]);
    Y = sub.map(r => (r[4] === cA ? 1 : -1));
  }

  const padVal = Math.max(0.01, Math.min(1.5, Number(latentPad) || 0.1));
  const X_pad = X_raw.map(([x0, x1]) => [x0, x1, padVal, padVal]);
  const X_norm = X_pad.map(row => {
    const n = Math.sqrt(row.reduce((s, v) => s + v * v, 0)) || 1;
    return row.map(v => v / n);
  });
  const features = X_norm.map(row => mottonenGetAngles(row));

  const idx = Array.from({ length: X_raw.length }, (_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  const nTrain = Math.floor(trainSplit * X_raw.length);

  return {
    X_orig: X_raw,
    X_pad,
    X_norm,
    features,
    Y,
    latentPad: padVal,
    trainIdx: idx.slice(0, nTrain),
    testIdx: idx.slice(nTrain)
  };
}

export function getParity4BitData() {
  // Exhaustive 16 bitstrings of length 4: y = +1 if odd number of 1s, else -1
  // Matching PennyLane parity_train (10 samples) and parity_test (6 samples)
  const all = [];
  for (let mask = 0; mask < 16; mask++) {
    const bits = [
      (mask >> 3) & 1,
      (mask >> 2) & 1,
      (mask >> 1) & 1,
      mask & 1
    ];
    const ones = bits.reduce((a, b) => a + b, 0);
    const label = ones % 2 === 1 ? 1 : -1;
    all.push({ bits, label });
  }
  const testSetMasks = new Set([0, 3, 10, 12, 13, 14]);
  const train = all.filter((_, idx) => !testSetMasks.has(idx));
  const test = all.filter((_, idx) => testSetMasks.has(idx));
  return { train, test };
}

// ─── Mode A: PennyLane Binary Parity Classifier (BasisState + 4Q Rot Ring) ──
export function trainParityVariationalClassifier({
  layers = 2,
  iterations = 60,
  batchSize = 5,
  lr = 0.25,
  momentum = 0.9,
  seed = 0
} = {}) {
  const { train, test } = getParity4BitData();
  const numQubits = 4;
  const { tape, numParams } = buildAnsatzGateTape(numQubits, layers, 'circular', 'rot_ring');
  const rand = seededRng(seed + 11);

  let weights = Array.from({ length: numParams }, () => 0.1 * (rand() * 2 - 1));
  let bias = 0.0;
  const vW = new Float64Array(numParams);
  let vB = 0.0;

  const trainInitStates = train.map(s => basisStatePrep(s.bits, numQubits));
  const testInitStates = test.map(s => basisStatePrep(s.bits, numQubits));

  const evaluateAll = (w, b) => {
    let sqLoss = 0;
    let trHits = 0;
    for (let i = 0; i < train.length; i++) {
      const st = executeTape(trainInitStates[i], tape, w, numQubits);
      const pred = measurePauliZ(st, 0, 0, null, numQubits) + b;
      sqLoss += (train[i].label - pred) ** 2;
      if ((pred >= 0 ? 1 : -1) === train[i].label) trHits++;
    }
    let teHits = 0;
    const testPreds = test.map((item, i) => {
      const st = executeTape(testInitStates[i], tape, w, numQubits);
      const pred = measurePauliZ(st, 0, 0, null, numQubits) + b;
      const hard = pred >= 0 ? 1 : -1;
      if (hard === item.label) teHits++;
      return { bits: item.bits, label: item.label, raw: Number(pred.toFixed(4)), pred: hard };
    });
    return {
      cost: Number((sqLoss / train.length).toFixed(5)),
      trainAcc: Number(((trHits / train.length) * 100).toFixed(1)),
      testAcc: Number(((teHits / test.length) * 100).toFixed(1)),
      testPreds
    };
  };

  const history = [];
  let finalTestPreds = [];

  for (let it = 1; it <= iterations; it++) {
    // Nesterov lookahead weights
    const lookW = weights.map((w, i) => w - momentum * vW[i]);
    const lookB = bias - momentum * vB;

    const gradW = new Float64Array(numParams);
    let gradB = 0;
    const bSize = Math.min(batchSize, train.length);

    for (let b = 0; b < bSize; b++) {
      const idx = Math.floor(rand() * train.length);
      const target = train[idx].label;
      const { gradients, expVal } = computeAdjointGradientsExact(trainInitStates[idx], tape, lookW, numQubits, 0);
      const pred = expVal + lookB;
      const dLoss = 2 * (pred - target);
      for (let p = 0; p < numParams; p++) {
        gradW[p] += dLoss * gradients[p];
      }
      gradB += dLoss;
    }

    for (let p = 0; p < numParams; p++) {
      gradW[p] /= bSize;
      vW[p] = momentum * vW[p] + lr * gradW[p];
      weights[p] -= vW[p];
    }
    gradB /= bSize;
    vB = momentum * vB + lr * gradB;
    bias -= vB;

    const evalRes = evaluateAll(weights, bias);
    finalTestPreds = evalRes.testPreds;
    history.push({
      iter: it,
      cost: evalRes.cost,
      trainAcc: evalRes.trainAcc,
      testAcc: evalRes.testAcc
    });
  }

  return {
    mode: 'parity',
    numQubits,
    numLayers: layers,
    totalParams: numParams + 1,
    history,
    finalMetrics: history[history.length - 1],
    testPredictions: finalTestPreds,
    weights,
    bias
  };
}

export function verifyMottonenStatePrep(xRaw = [0.53896774, 0.79503606, 0.27826503, 0.0]) {
  const vec = xRaw.map(v => Math.max(0, Number(v) || 0));
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  const xNorm = vec.map(v => v / norm);
  const angles = mottonenGetAngles(xNorm);
  const st = mottonenStatePrep(angles);
  const preparedAmps = st.map(a => Number(a.re.toFixed(6)));
  let maxErr = 0;
  for (let i = 0; i < 4; i++) {
    const err = Math.abs(st[i].re - xNorm[i]);
    if (err > maxErr) maxErr = err;
  }
  return {
    targetNorm: xNorm.map(v => Number(v.toFixed(6))),
    angles: angles.map(v => Number(v.toFixed(6))),
    preparedAmps,
    maxError: Number(maxErr.toExponential(2))
  };
}

// ─── Mode B: PennyLane Binary Iris Amplitude Classifier (Mottonen + RdBu) ─────
export function trainIrisBinaryMottonenClassifier({
  layers = 6,
  iterations = 50,
  batchSize = 8,
  lr = 0.04,
  seed = 0,
  latentPad = 0.1,
  classPair = '0v1',
  normDims = [0, 1],
  angleDims = [0, 3],
  externalX = null,
  externalY = null
} = {}) {
  const iris2 = getUciIrisBinary2ClassData(0.75, seed, latentPad, classPair, externalX, externalY);
  const numQubits = 2;
  const { tape, numParams } = buildAnsatzGateTape(numQubits, layers, 'circular', 'rot_ring');
  const rand = seededRng(seed + 29);

  let weights = Array.from({ length: numParams }, () => 0.1 * (rand() * 2 - 1));
  let bias = 0.0;

  // Adam state for fast, stable convergence
  const mW = new Float64Array(numParams);
  const vW = new Float64Array(numParams);
  let mB = 0;
  let vB = 0;
  const beta1 = 0.9;
  const beta2 = 0.999;
  const eps = 1e-8;

  const trainInitStates = iris2.trainIdx.map(i => mottonenStatePrep(iris2.features[i]));
  const testInitStates = iris2.testIdx.map(i => mottonenStatePrep(iris2.features[i]));

  const evaluateSplit = (w, b) => {
    let cost = 0;
    let trHits = 0;
    for (let k = 0; k < iris2.trainIdx.length; k++) {
      const idx = iris2.trainIdx[k];
      const st = executeTape(trainInitStates[k], tape, w, numQubits);
      const pred = measurePauliZ(st, 0, 0, null, numQubits) + b;
      cost += (iris2.Y[idx] - pred) ** 2;
      if ((pred >= 0 ? 1 : -1) === iris2.Y[idx]) trHits++;
    }
    let teHits = 0;
    for (let k = 0; k < iris2.testIdx.length; k++) {
      const idx = iris2.testIdx[k];
      const st = executeTape(testInitStates[k], tape, w, numQubits);
      const pred = measurePauliZ(st, 0, 0, null, numQubits) + b;
      if ((pred >= 0 ? 1 : -1) === iris2.Y[idx]) teHits++;
    }
    return {
      cost: Number((cost / iris2.trainIdx.length).toFixed(5)),
      trainAcc: Number(((trHits / iris2.trainIdx.length) * 100).toFixed(1)),
      testAcc: Number(((teHits / iris2.testIdx.length) * 100).toFixed(1))
    };
  };

  const history = [];
  for (let it = 1; it <= iterations; it++) {
    const gradW = new Float64Array(numParams);
    let gradB = 0;
    const bSize = Math.min(batchSize, iris2.trainIdx.length);

    for (let b = 0; b < bSize; b++) {
      const k = Math.floor(rand() * iris2.trainIdx.length);
      const idx = iris2.trainIdx[k];
      const target = iris2.Y[idx];
      const { gradients, expVal } = computeAdjointGradientsExact(trainInitStates[k], tape, weights, numQubits, 0);
      const pred = expVal + bias;
      const dLoss = 2 * (pred - target);
      for (let p = 0; p < numParams; p++) gradW[p] += dLoss * gradients[p];
      gradB += dLoss;
    }

    for (let p = 0; p < numParams; p++) {
      const g = gradW[p] / bSize;
      mW[p] = beta1 * mW[p] + (1 - beta1) * g;
      vW[p] = beta2 * vW[p] + (1 - beta2) * g * g;
      const mHat = mW[p] / (1 - Math.pow(beta1, it));
      const vHat = vW[p] / (1 - Math.pow(beta2, it));
      weights[p] -= (lr / (Math.sqrt(vHat) + eps)) * mHat;
    }
    const gb = gradB / bSize;
    mB = beta1 * mB + (1 - beta1) * gb;
    vB = beta2 * vB + (1 - beta2) * gb * gb;
    bias -= (lr / (Math.sqrt(vB / (1 - Math.pow(beta2, it))) + eps)) * (mB / (1 - Math.pow(beta1, it)));

    const ev = evaluateSplit(weights, bias);
    history.push({ iter: it, ...ev });
  }

  // Compute continuous RdBu decision boundary contour grid (28x28 like PennyLane tutorial)
  const gridRes = 28;
  const grid = [];
  for (let r = 0; r < gridRes; r++) {
    const row = [];
    const x1 = 1.45 - (r / (gridRes - 1)) * 1.45;
    for (let c = 0; c < gridRes; c++) {
      const x0 = (c / (gridRes - 1)) * 1.45;
      const padded = [x0, x1, iris2.latentPad, iris2.latentPad];
      const norm = Math.sqrt(padded.reduce((s, v) => s + v * v, 0)) || 1;
      const angles = mottonenGetAngles(padded.map(v => v / norm));
      const initSt = mottonenStatePrep(angles);
      const st = executeTape(initSt, tape, weights, numQubits);
      const val = Math.max(-1, Math.min(1, measurePauliZ(st, 0, 0, null, numQubits) + bias));
      row.push(Number(val.toFixed(4)));
    }
    grid.push(row);
  }

  const nd0 = Math.max(0, Math.min(3, normDims[0] ?? 0));
  const nd1 = Math.max(0, Math.min(3, normDims[1] ?? 1));
  const ad0 = Math.max(0, Math.min(4, angleDims[0] ?? 0));
  const ad1 = Math.max(0, Math.min(4, angleDims[1] ?? 3));

  return {
    mode: 'iris_binary_mottonen',
    numQubits,
    numLayers: layers,
    totalParams: numParams + 1,
    latentPad: iris2.latentPad,
    classPair,
    normDims: [nd0, nd1],
    angleDims: [ad0, ad1],
    history,
    finalMetrics: history[history.length - 1],
    decisionGrid: { gridRes, min: 0, max: 1.45, values: grid },
    preprocessing: {
      original: iris2.X_orig.map((pt, i) => ({ x: pt[0], y: pt[1], label: iris2.Y[i], split: iris2.trainIdx.includes(i) ? 'train' : 'val' })),
      paddedNormalized: iris2.X_norm.map((pt, i) => ({ x: pt[nd0], y: pt[nd1], label: iris2.Y[i] })),
      angleFeatures: iris2.features.map((pt, i) => ({ x: pt[ad0], y: pt[ad1], label: iris2.Y[i] }))
    },
    weights,
    bias
  };
}

// ─── Mode C: PennyLane Multiclass Margin Classifier (One-vs-All QNodes) ───────
/**
 * Exact implementation of PennyLane tutorial_multiclass_classification:
 *   - C one-vs-all QNodes with AmplitudeEmbedding(pad_with=0.0, normalize=True)
 *   - Rot + cyclic CNOT ring variational layers
 *   - Multiclass margin loss L(x, y) = sum_{j != y} max(0, s_j - s_y + margin)
 *   - Adam optimization & argmax prediction
 */
export function trainMulticlassMarginClassifier({
  X = null,
  Y = null,
  classNames = null,
  layers = 6,
  margin = 0.15,
  batchSize = 10,
  lr = 0.025,
  iterations = 100,
  trainSplit = 0.75,
  seed = 0
} = {}) {
  const t0 = performance.now();
  let X_orig, X_norm, labels, trainIdx, testIdx;

  if (Array.isArray(X) && Array.isArray(Y) && X.length >= 12) {
    X_orig = X;
    labels = Y.map(Number);
    X_norm = X.map(row => {
      const n = Math.sqrt(row.reduce((s, v) => s + v * v, 0)) || 1;
      return row.map(v => v / n);
    });
    const rand = seededRng(seed + 17);
    const idx = Array.from({ length: X.length }, (_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    const nTr = Math.floor(trainSplit * X.length);
    trainIdx = idx.slice(0, nTr);
    testIdx = idx.slice(nTr);
  } else {
    const iris = getUciIrisMulticlassData(trainSplit, seed);
    X_orig = iris.X_orig;
    X_norm = iris.X_norm;
    labels = iris.Y;
    trainIdx = iris.trainIdx;
    testIdx = iris.testIdx;
  }

  const uniqueClasses = [...new Set(labels)].sort((a, b) => a - b);
  const numClasses = uniqueClasses.length;
  const classToIdx = new Map(uniqueClasses.map((c, i) => [c, i]));
  const yIndexed = labels.map(y => classToIdx.get(y));

  const featureSize = X_orig[0].length;
  const numQubits = clampBrowserQubits(Math.max(2, Math.ceil(Math.log2(Math.max(2, featureSize)))), 8);
  const { tape, numParams: weightsPerClass } = buildAnsatzGateTape(numQubits, layers, 'circular', 'rot_ring');
  const totalParams = numClasses * (weightsPerClass + 1); // matches 3 * (6*2*3 + 1) = 111 for Iris!

  const rand = seededRng(seed + 42);
  const allWeights = Array.from({ length: numClasses }, () =>
    Array.from({ length: weightsPerClass }, () => 0.1 * (rand() * 2 - 1))
  );
  const allBiases = Array.from({ length: numClasses }, () => 0.1);

  // Adam buffers per class
  const mW = Array.from({ length: numClasses }, () => new Float64Array(weightsPerClass));
  const vW = Array.from({ length: numClasses }, () => new Float64Array(weightsPerClass));
  const mB = new Float64Array(numClasses);
  const vB = new Float64Array(numClasses);
  const beta1 = 0.9;
  const beta2 = 0.999;
  const eps = 1e-8;

  // Pre-encode normalized feature vectors into AmplitudeEmbedding quantum states
  const embeddedStates = X_norm.map(row => amplitudeEmbeddingState(row, numQubits, 0.0, true));

  const predictSplit = (indices) => {
    let correct = 0;
    const preds = [];
    const scoresList = [];
    for (const idx of indices) {
      const scores = new Array(numClasses);
      for (let c = 0; c < numClasses; c++) {
        const st = executeTape(embeddedStates[idx], tape, allWeights[c], numQubits);
        scores[c] = measurePauliZ(st, 0, 0, null, numQubits) + allBiases[c];
      }
      let bestC = 0;
      for (let c = 1; c < numClasses; c++) {
        if (scores[c] > scores[bestC]) bestC = c;
      }
      preds.push(bestC);
      scoresList.push(scores.map(s => Number(s.toFixed(4))));
      if (bestC === yIndexed[idx]) correct++;
    }
    return {
      accuracy: Number(((correct / Math.max(1, indices.length)) * 100).toFixed(2)),
      preds,
      scoresList
    };
  };

  const history = [];

  for (let it = 1; it <= iterations; it++) {
    const gradW = Array.from({ length: numClasses }, () => new Float64Array(weightsPerClass));
    const gradB = new Float64Array(numClasses);
    let batchLoss = 0;
    const bSize = Math.min(batchSize, trainIdx.length);

    for (let b = 0; b < bSize; b++) {
      const idx = trainIdx[Math.floor(rand() * trainIdx.length)];
      const yTrue = yIndexed[idx];
      const initSt = embeddedStates[idx];

      // Evaluate all C one-vs-all classifiers & adjoint gradients for active margin terms
      const classEvals = new Array(numClasses);
      for (let c = 0; c < numClasses; c++) {
        const adj = computeAdjointGradientsExact(initSt, tape, allWeights[c], numQubits, 0);
        classEvals[c] = {
          score: adj.expVal + allBiases[c],
          grads: adj.gradients
        };
      }

      const sTrue = classEvals[yTrue].score;
      let sampleLoss = 0;

      for (let j = 0; j < numClasses; j++) {
        if (j === yTrue) continue;
        const hinge = classEvals[j].score - sTrue + margin;
        if (hinge > 0) {
          sampleLoss += hinge;
          // d(s_j - s_true)/d(theta_j) = +grad_j, d/d(theta_true) = -grad_true
          for (let p = 0; p < weightsPerClass; p++) {
            gradW[j][p] += classEvals[j].grads[p];
            gradW[yTrue][p] -= classEvals[yTrue].grads[p];
          }
          gradB[j] += 1;
          gradB[yTrue] -= 1;
        }
      }
      batchLoss += sampleLoss;
    }

    // Adam step
    for (let c = 0; c < numClasses; c++) {
      for (let p = 0; p < weightsPerClass; p++) {
        const g = gradW[c][p] / bSize;
        mW[c][p] = beta1 * mW[c][p] + (1 - beta1) * g;
        vW[c][p] = beta2 * vW[c][p] + (1 - beta2) * g * g;
        const mHat = mW[c][p] / (1 - Math.pow(beta1, it));
        const vHat = vW[c][p] / (1 - Math.pow(beta2, it));
        allWeights[c][p] -= (lr / (Math.sqrt(vHat) + eps)) * mHat;
      }
      const gb = gradB[c] / bSize;
      mB[c] = beta1 * mB[c] + (1 - beta1) * gb;
      vB[c] = beta2 * vB[c] + (1 - beta2) * gb * gb;
      allBiases[c] -= (lr / (Math.sqrt(vB[c] / (1 - Math.pow(beta2, it))) + eps)) * (mB[c] / (1 - Math.pow(beta1, it)));
    }

    const trEval = predictSplit(trainIdx);
    const teEval = predictSplit(testIdx);
    history.push({
      iter: it,
      cost: Number((batchLoss / bSize).toFixed(5)),
      trainAcc: trEval.accuracy,
      testAcc: teEval.accuracy
    });
  }

  const finalTrain = predictSplit(trainIdx);
  const finalTest = predictSplit(testIdx);

  // Confusion matrix on test split
  const confusionMatrix = Array.from({ length: numClasses }, () => new Array(numClasses).fill(0));
  for (let i = 0; i < testIdx.length; i++) {
    const tCls = yIndexed[testIdx[i]];
    const pCls = finalTest.preds[i];
    confusionMatrix[tCls][pCls] += 1;
  }

  return {
    mode: 'multiclass_margin',
    numClasses,
    classLabels: classNames || uniqueClasses.map(c => UCI_IRIS_CLASS_NAMES[c] || `Class ${c}`),
    numQubits,
    numLayers: layers,
    margin,
    totalParams,
    trainCount: trainIdx.length,
    testCount: testIdx.length,
    firstSampleOriginal: X_orig[0].map(v => Number(v.toFixed(4))),
    firstSampleNormalized: X_norm[0].map(v => Number(v.toFixed(4))),
    history,
    finalMetrics: {
      cost: history[history.length - 1]?.cost ?? 0,
      trainAcc: finalTrain.accuracy,
      testAcc: finalTest.accuracy
    },
    confusionMatrix,
    sampleTestPredictions: testIdx.slice(0, 8).map((idx, i) => ({
      sampleIndex: idx,
      features: X_orig[idx].map(v => Number(v.toFixed(2))),
      trueClass: yIndexed[idx],
      predClass: finalTest.preds[i],
      ovaScores: finalTest.scoresList[i]
    })),
    runtimeMs: Number((performance.now() - t0).toFixed(1)),
    allWeights,
    allBiases
  };
}
