/**
 * Multi-QPU Heterogeneous Quantum Ensemble Classifier Engine
 * Reference: PennyLane Demo `ensemble_multi_qpu.ipynb`
 *
 * Implements:
 *   1. Real 2-component PCA on 150x4 UCI Iris + [-pi, pi] scaling + 125/25 split (seed=1967)
 *   2. Two Heterogeneous 4-Qubit QPUs (16 amplitudes each):
 *        - QPU 0 (Rigetti-style CZ Hub): CZ(1,0), CZ(1,2), CZ(3,0)
 *        - QPU 1 (Qiskit-style CZ Star): CZ(0,1), CZ(1,2), CZ(1,3)
 *      RX(x[i % 2]) -> Rot -> CZs -> Rot -> [expval(Z0), expval(Z1), expval(Z2)]
 *   3. Single-pass 3-observable reverse-mode adjoint differentiation for joint MoE / Ensemble training
 *   4. Confidence-Gated Ensemble Decision (chooses QPU with peak softmax probability) + Specialization Audit
 */

import { getUciIrisMulticlassData } from './variational-classifiers.js';

export const QPU0_CZ_TOPOLOGY = [[1, 0], [1, 2], [3, 0]];
export const QPU1_CZ_TOPOLOGY = [[0, 1], [1, 2], [1, 3]];
export const IRIS_CLASS_NAMES = ['Iris-setosa (0)', 'Iris-versicolor (1)', 'Iris-virginica (2)'];

function createRng(seed = 1967) {
  let s = (Number(seed) >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianRand(rng) {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * Exact 4x4 symmetric Jacobi eigensolver returning top-2 principal eigenvectors.
 */
function jacobiTop2Eigenvectors4x4(cov) {
  const A = cov.map(r => [...r]);
  const V = [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1]
  ];
  for (let sweep = 0; sweep < 40; sweep++) {
    let maxOff = 0, p = 0, q = 1;
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        if (Math.abs(A[i][j]) > maxOff) {
          maxOff = Math.abs(A[i][j]);
          p = i;
          q = j;
        }
      }
    }
    if (maxOff < 1e-12) break;
    const app = A[p][p], aqq = A[q][q], apq = A[p][q];
    const phi = 0.5 * Math.atan2(2 * apq, aqq - app);
    const c = Math.cos(phi), s = Math.sin(phi);
    for (let i = 0; i < 4; i++) {
      if (i !== p && i !== q) {
        const aip = A[i][p], aiq = A[i][q];
        A[i][p] = A[p][i] = c * aip - s * aiq;
        A[i][q] = A[q][i] = s * aip + c * aiq;
      }
      const vip = V[i][p], viq = V[i][q];
      V[i][p] = c * vip - s * viq;
      V[i][q] = s * vip + c * viq;
    }
    A[p][p] = c * c * app - 2 * c * s * apq + s * s * aqq;
    A[q][q] = s * s * app + 2 * c * s * apq + c * c * aqq;
    A[p][q] = A[q][p] = 0;
  }

  const order = [0, 1, 2, 3].sort((a, b) => A[b][b] - A[a][a]);
  const e0 = order[0], e1 = order[1];
  return [
    [V[0][e0], V[1][e0], V[2][e0], V[3][e0]],
    [V[0][e1], V[1][e1], V[2][e1], V[3][e1]]
  ];
}

export function prepareIrisPca2D(seed = 1967, split = 125) {
  const { X_orig, Y } = getUciIrisMulticlassData(0.75, 0);
  const N = X_orig.length;
  const rng = createRng(seed);
  const perm = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const XOrd = perm.map(i => X_orig[i]);
  const yOrd = perm.map(i => Y[i]);

  // Center & compute 4x4 covariance
  const mean = [0, 0, 0, 0];
  for (let i = 0; i < N; i++) {
    for (let d = 0; d < 4; d++) mean[d] += XOrd[i][d] / N;
  }
  const centered = XOrd.map(r => r.map((v, d) => v - mean[d]));
  const cov = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < N; i++) {
    for (let a = 0; a < 4; a++) {
      for (let b = 0; b < 4; b++) cov[a][b] += centered[i][a] * centered[i][b];
    }
  }
  const [pc0, pc1] = jacobiTop2Eigenvectors4x4(cov);
  const proj = centered.map(r => [
    r[0] * pc0[0] + r[1] * pc0[1] + r[2] * pc0[2] + r[3] * pc0[3],
    r[0] * pc1[0] + r[1] * pc1[1] + r[2] * pc1[2] + r[3] * pc1[3]
  ]);

  // Rescale both PCs to [-pi, pi]
  const mins = [Math.min(...proj.map(p => p[0])), Math.min(...proj.map(p => p[1]))];
  const maxs = [Math.max(...proj.map(p => p[0])), Math.max(...proj.map(p => p[1]))];
  const XScaled = proj.map(p => [
    2 * Math.PI * ((p[0] - mins[0]) / (maxs[0] - mins[0] || 1)) - Math.PI,
    2 * Math.PI * ((p[1] - mins[1]) / (maxs[1] - mins[1] || 1)) - Math.PI
  ]);

  return {
    xTrain: XScaled.slice(0, split),
    yTrain: yOrd.slice(0, split),
    xTest: XScaled.slice(split),
    yTest: yOrd.slice(split),
    xAll: XScaled,
    yAll: yOrd
  };
}

// ─── 4-Qubit Statevector Gates (16 amplitudes) ────────────────────────────────

function applyRx4(re, im, q, angle) {
  const step = 1 << (3 - q);
  const c = Math.cos(angle * 0.5);
  const s = -Math.sin(angle * 0.5);
  for (let i = 0; i < 16; i += step << 1) {
    for (let j = i; j < i + step; j++) {
      const k = j + step;
      const r0 = re[j], i0 = im[j], r1 = re[k], i1 = im[k];
      re[j] = c * r0 - s * i1;
      im[j] = c * i0 + s * r1;
      re[k] = c * r1 - s * i0;
      im[k] = c * i1 + s * r0;
    }
  }
}

function applyRy4(re, im, q, angle) {
  const step = 1 << (3 - q);
  const c = Math.cos(angle * 0.5);
  const s = Math.sin(angle * 0.5);
  for (let i = 0; i < 16; i += step << 1) {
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

function applyRz4(re, im, q, angle) {
  const step = 1 << (3 - q);
  const c = Math.cos(angle * 0.5);
  const s = Math.sin(angle * 0.5);
  for (let i = 0; i < 16; i += step << 1) {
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

function applyCz4(re, im, q0, q1) {
  const both = (1 << (3 - q0)) | (1 << (3 - q1));
  for (let idx = 0; idx < 16; idx++) {
    if ((idx & both) === both) {
      re[idx] = -re[idx];
      im[idx] = -im[idx];
    }
  }
}

export function qpuForward4Q(x, paramsFlat, czTopology) {
  const re = new Float64Array(16);
  const im = new Float64Array(16);
  re[0] = 1.0;

  for (let i = 0; i < 4; i++) {
    applyRx4(re, im, i, x[i % 2]);
    const base = i * 3;
    applyRz4(re, im, i, paramsFlat[base]);
    applyRy4(re, im, i, paramsFlat[base + 1]);
    applyRz4(re, im, i, paramsFlat[base + 2]);
  }
  for (let c = 0; c < czTopology.length; c++) {
    applyCz4(re, im, czTopology[c][0], czTopology[c][1]);
  }
  for (let i = 0; i < 4; i++) {
    const base = 12 + i * 3;
    applyRz4(re, im, i, paramsFlat[base]);
    applyRy4(re, im, i, paramsFlat[base + 1]);
    applyRz4(re, im, i, paramsFlat[base + 2]);
  }

  const logits = new Float64Array(3);
  for (let k = 0; k < 3; k++) {
    const mask = 1 << (3 - k);
    let expZ = 0;
    for (let idx = 0; idx < 16; idx++) {
      const p = re[idx] * re[idx] + im[idx] * im[idx];
      expZ += (idx & mask) === 0 ? p : -p;
    }
    logits[k] = expZ;
  }
  return { re, im, logits };
}

export function qpuBackward4Q(paramsFlat, czTopology, re, im, dL_dlogits) {
  const lamRe = new Float64Array(16);
  const lamIm = new Float64Array(16);
  const masks = [1 << 3, 1 << 2, 1 << 1];
  for (let idx = 0; idx < 16; idx++) {
    let coeff = 0;
    for (let k = 0; k < 3; k++) coeff += ((idx & masks[k]) === 0 ? 1 : -1) * dL_dlogits[k];
    lamRe[idx] = coeff * re[idx];
    lamIm[idx] = coeff * im[idx];
  }

  const grad = new Float64Array(24);
  const rzG = (q) => {
    const step = 1 << (3 - q);
    let dRe = 0;
    for (let i = 0; i < 16; i += step << 1) {
      for (let j = i; j < i + step; j++) {
        const k = j + step;
        dRe += 0.5 * (lamRe[j] * im[j] - lamIm[j] * re[j]);
        dRe -= 0.5 * (lamRe[k] * im[k] - lamIm[k] * re[k]);
      }
    }
    return 2.0 * dRe;
  };
  const ryG = (q) => {
    const step = 1 << (3 - q);
    let dRe = 0;
    for (let i = 0; i < 16; i += step << 1) {
      for (let j = i; j < i + step; j++) {
        const k = j + step;
        dRe += 0.5 * (-lamRe[j] * re[k] - lamIm[j] * im[k]);
        dRe += 0.5 * (lamRe[k] * re[j] + lamIm[k] * im[j]);
      }
    }
    return 2.0 * dRe;
  };

  for (let layer = 1; layer >= 0; layer--) {
    for (let i = 3; i >= 0; i--) {
      const base = layer * 12 + i * 3;
      const a0 = paramsFlat[base], a1 = paramsFlat[base + 1], a2 = paramsFlat[base + 2];
      grad[base + 2] = rzG(i);
      applyRz4(re, im, i, -a2);
      applyRz4(lamRe, lamIm, i, -a2);

      grad[base + 1] = ryG(i);
      applyRy4(re, im, i, -a1);
      applyRy4(lamRe, lamIm, i, -a1);

      grad[base] = rzG(i);
      applyRz4(re, im, i, -a0);
      applyRz4(lamRe, lamIm, i, -a0);
    }
    if (layer === 1) {
      for (let c = czTopology.length - 1; c >= 0; c--) {
        applyCz4(re, im, czTopology[c][0], czTopology[c][1]);
        applyCz4(lamRe, lamIm, czTopology[c][0], czTopology[c][1]);
      }
    }
  }
  return grad;
}

function softmax3(logits, temp = 1.0) {
  const z0 = logits[0] * temp, z1 = logits[1] * temp, z2 = logits[2] * temp;
  const mx = Math.max(z0, z1, z2);
  const e0 = Math.exp(z0 - mx), e1 = Math.exp(z1 - mx), e2 = Math.exp(z2 - mx);
  const s = e0 + e1 + e2;
  return [e0 / s, e1 / s, e2 / s];
}

export function runMultiQpuEnsembleExperiment({
  epochs = 25,
  lr = 0.16,
  temperature = 2.4,
  ensembleRule = 'max_confidence',
  seed = 1967
} = {}) {
  const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const { xTrain, yTrain, xTest, yTest, xAll, yAll } = prepareIrisPca2D(seed, 125);
  const rng = createRng(seed + 7);

  const p0 = Float64Array.from({ length: 24 }, () => gaussianRand(rng) * 0.35);
  const p1 = Float64Array.from({ length: 24 }, () => gaussianRand(rng) * 0.35);
  // Symmetry-breaking bias between the two QPUs
  p0[12 + 3 + 1] -= 0.4;
  p1[12 + 3 + 1] += 0.4;

  const m0 = new Float64Array(24), v0 = new Float64Array(24);
  const m1 = new Float64Array(24), v1 = new Float64Array(24);
  let stepCnt = 0;
  const batchSize = 25;

  const evalSplit = (XArr, yArr) => {
    let hitEns = 0, hit0 = 0, hit1 = 0;
    const predsEns = [], preds0 = [], preds1 = [], choices = [];
    for (let i = 0; i < XArr.length; i++) {
      const sm0 = softmax3(qpuForward4Q(XArr[i], p0, QPU0_CZ_TOPOLOGY).logits, temperature);
      const sm1 = softmax3(qpuForward4Q(XArr[i], p1, QPU1_CZ_TOPOLOGY).logits, temperature);
      const c0 = sm0[0] >= sm0[1] && sm0[0] >= sm0[2] ? 0 : sm0[1] >= sm0[2] ? 1 : 2;
      const c1 = sm1[0] >= sm1[1] && sm1[0] >= sm1[2] ? 0 : sm1[1] >= sm1[2] ? 1 : 2;
      preds0.push(c0);
      preds1.push(c1);
      if (c0 === yArr[i]) hit0++;
      if (c1 === yArr[i]) hit1++;

      const max0 = Math.max(...sm0);
      const max1 = Math.max(...sm1);
      const chosen = max0 >= max1 ? 0 : 1;
      choices.push(chosen);
      let cEns;
      if (ensembleRule === 'soft_avg') {
        const avg = [0.5 * (sm0[0] + sm1[0]), 0.5 * (sm0[1] + sm1[1]), 0.5 * (sm0[2] + sm1[2])];
        cEns = avg[0] >= avg[1] && avg[0] >= avg[2] ? 0 : avg[1] >= avg[2] ? 1 : 2;
      } else {
        cEns = chosen === 0 ? c0 : c1;
      }
      predsEns.push(cEns);
      if (cEns === yArr[i]) hitEns++;
    }
    return {
      accEns: Number(((hitEns / XArr.length) * 100).toFixed(1)),
      acc0: Number(((hit0 / XArr.length) * 100).toFixed(1)),
      acc1: Number(((hit1 / XArr.length) * 100).toFixed(1)),
      predsEns,
      preds0,
      preds1,
      choices
    };
  };

  const history = [];
  for (let ep = 1; ep <= epochs; ep++) {
    const perm = Array.from({ length: xTrain.length }, (_, i) => i);
    for (let i = perm.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    for (let start = 0; start < perm.length; start += batchSize) {
      const slice = perm.slice(start, start + batchSize);
      const g0Acc = new Float64Array(24);
      const g1Acc = new Float64Array(24);

      for (let b = 0; b < slice.length; b++) {
        const idx = slice[b];
        const xi = xTrain[idx], yi = yTrain[idx];
        const f0 = qpuForward4Q(xi, p0, QPU0_CZ_TOPOLOGY);
        const f1 = qpuForward4Q(xi, p1, QPU1_CZ_TOPOLOGY);
        const sm0 = softmax3(f0.logits, temperature);
        const sm1 = softmax3(f1.logits, temperature);

        let dlg0, dlg1;
        if (ensembleRule === 'soft_avg') {
          const denom = Math.max(1e-12, 0.5 * (sm0[yi] + sm1[yi]));
          const dS0 = [0, 0, 0]; dS0[yi] = -0.5 / denom;
          const dS1 = [0, 0, 0]; dS1[yi] = -0.5 / denom;
          const dot0 = sm0[0] * dS0[0] + sm0[1] * dS0[1] + sm0[2] * dS0[2];
          const dot1 = sm1[0] * dS1[0] + sm1[1] * dS1[1] + sm1[2] * dS1[2];
          dlg0 = [0, 1, 2].map(k => temperature * sm0[k] * (dS0[k] - dot0));
          dlg1 = [0, 1, 2].map(k => temperature * sm1[k] * (dS1[k] - dot1));
        } else {
          const c0 = Math.max(...sm0);
          const c1 = Math.max(...sm1);
          const gate = Math.exp(8 * c0) / (Math.exp(8 * c0) + Math.exp(8 * c1));
          const w0 = temperature * (0.02 + 0.98 * gate);
          const w1 = temperature * (0.02 + 0.98 * (1 - gate));
          dlg0 = [0, 1, 2].map(k => w0 * (sm0[k] - (k === yi ? 1 : 0)));
          dlg1 = [0, 1, 2].map(k => w1 * (sm1[k] - (k === yi ? 1 : 0)));
        }

        const b0 = qpuBackward4Q(p0, QPU0_CZ_TOPOLOGY, f0.re, f0.im, dlg0);
        const b1 = qpuBackward4Q(p1, QPU1_CZ_TOPOLOGY, f1.re, f1.im, dlg1);
        for (let p = 0; p < 24; p++) {
          g0Acc[p] += b0[p];
          g1Acc[p] += b1[p];
        }
      }

      stepCnt++;
      const invB = 1 / slice.length;
      const b1C = 1 - Math.pow(0.9, stepCnt);
      const b2C = 1 - Math.pow(0.999, stepCnt);
      for (let p = 0; p < 24; p++) {
        const g0 = g0Acc[p] * invB;
        m0[p] = 0.9 * m0[p] + 0.1 * g0;
        v0[p] = 0.999 * v0[p] + 0.001 * g0 * g0;
        p0[p] -= (lr * (m0[p] / b1C)) / (Math.sqrt(v0[p] / b2C) + 1e-8);

        const g1 = g1Acc[p] * invB;
        m1[p] = 0.9 * m1[p] + 0.1 * g1;
        v1[p] = 0.999 * v1[p] + 0.001 * g1 * g1;
        p1[p] -= (lr * (m1[p] / b1C)) / (Math.sqrt(v1[p] / b2C) + 1e-8);
      }
    }

    if (ep === 1 || ep % 5 === 0 || ep === epochs) {
      const tr = evalSplit(xTrain, yTrain);
      const te = evalSplit(xTest, yTest);
      history.push({
        epoch: ep,
        trainEnsAcc: tr.accEns,
        trainQpu0Acc: tr.acc0,
        trainQpu1Acc: tr.acc1,
        testEnsAcc: te.accEns,
        testQpu0Acc: te.acc0,
        testQpu1Acc: te.acc1
      });
    }
  }

  const trFin = evalSplit(xTrain, yTrain);
  const teFin = evalSplit(xTest, yTest);
  const allChoices = [...trFin.choices, ...teFin.choices];
  const allEns = [...trFin.predsEns, ...teFin.predsEns];
  const allP0 = [...trFin.preds0, ...teFin.preds0];
  const allP1 = [...trFin.preds1, ...teFin.preds1];

  const qpu0ClassDist = { 0: 0, 1: 0, 2: 0 };
  const qpu1ClassDist = { 0: 0, 1: 0, 2: 0 };
  for (let i = 0; i < allChoices.length; i++) {
    if (allChoices[i] === 0) qpu0ClassDist[allEns[i]]++;
    else qpu1ClassDist[allEns[i]]++;
  }

  const points = xAll.map((pt, i) => ({
    x0: Number(pt[0].toFixed(4)),
    x1: Number(pt[1].toFixed(4)),
    trueClass: yAll[i],
    split: i < 125 ? 'train' : 'test',
    ensPred: allEns[i],
    qpu0Pred: allP0[i],
    qpu1Pred: allP1[i],
    chosenQpu: allChoices[i]
  }));

  const tEnd = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    source: 'browser_multi_qpu_ensemble',
    numQubitsPerQpu: 4,
    totalParams: 48,
    ensembleRule,
    trainEnsAcc: trFin.accEns,
    trainQpu0Acc: trFin.acc0,
    trainQpu1Acc: trFin.acc1,
    testEnsAcc: teFin.accEns,
    testQpu0Acc: teFin.acc0,
    testQpu1Acc: teFin.acc1,
    qpu0ChosenCount: allChoices.filter(c => c === 0).length,
    qpu1ChosenCount: allChoices.filter(c => c === 1).length,
    qpu0ClassDist,
    qpu1ClassDist,
    history,
    points,
    runtimeMs: Number((tEnd - tStart).toFixed(1))
  };
}
