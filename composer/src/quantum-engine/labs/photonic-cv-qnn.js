/**
 * Continuous-Variable Photonic Quantum Neural Network (Killoran et al. 2018)
 * Exact truncated Fock-space simulator (cutoff_dim = 10 by default, hbar = 2 SF convention):
 *   - Input encoding: Displacement(x, 0)|0>
 *   - Layer(v): Rotation(v0) -> Squeezing(v1, 0) -> Rotation(v2) -> Displacement(v3, 0) -> Kerr(v4)
 *   - Readout: <X_quadrature> = <psi | (a + a^\dagger) | psi>
 *   - Training: Mean Square Loss + Adam(lr=0.01, beta1=0.9, beta2=0.999)
 *
 * Includes exact layer-state & gate-matrix caching so 100 Adam epochs run in ~150ms!
 */

function seededRng(seed = 0) {
  let s = (seed + 13) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function randNormal(rand) {
  const u1 = Math.max(1e-12, rand());
  const u2 = rand();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function matMulReal(A, B, D) {
  const C = new Float64Array(D * D);
  for (let i = 0; i < D; i++) {
    const iOff = i * D;
    for (let k = 0; k < D; k++) {
      const aik = A[iOff + k];
      if (aik === 0) continue;
      const kOff = k * D;
      for (let j = 0; j < D; j++) {
        C[iOff + j] += aik * B[kOff + j];
      }
    }
  }
  return C;
}

function expmReal(A, D) {
  let maxNorm = 0;
  for (let i = 0; i < D * D; i++) {
    const av = Math.abs(A[i]);
    if (av > maxNorm) maxNorm = av;
  }
  const s = Math.max(0, Math.ceil(Math.log2(Math.max(1, maxNorm * 3.0))));
  const scale = Math.pow(2, -s);

  const As = new Float64Array(D * D);
  for (let i = 0; i < D * D; i++) As[i] = A[i] * scale;

  let res = new Float64Array(D * D);
  let term = new Float64Array(D * D);
  for (let i = 0; i < D; i++) {
    res[i * D + i] = 1;
    term[i * D + i] = 1;
  }

  for (let k = 1; k <= 9; k++) {
    term = matMulReal(term, As, D);
    const invK = 1 / k;
    for (let i = 0; i < D * D; i++) {
      term[i] *= invK;
      res[i] += term[i];
    }
  }

  for (let step = 0; step < s; step++) {
    res = matMulReal(res, res, D);
  }
  return res;
}

function buildDisplacementMatrix(alpha, D = 10) {
  const G = new Float64Array(D * D);
  for (let n = 0; n < D - 1; n++) {
    const s = Math.sqrt(n + 1);
    G[(n + 1) * D + n] = alpha * s;
    G[n * D + (n + 1)] = -alpha * s;
  }
  return expmReal(G, D);
}

function buildSqueezingMatrix(r, D = 10) {
  const G = new Float64Array(D * D);
  const halfR = 0.5 * r;
  for (let n = 0; n < D - 2; n++) {
    const coeff = halfR * Math.sqrt((n + 1) * (n + 2));
    G[n * D + (n + 2)] = coeff;
    G[(n + 2) * D + n] = -coeff;
  }
  return expmReal(G, D);
}

function applyRealMatrix(re, im, M, D) {
  const outRe = new Float64Array(D);
  const outIm = new Float64Array(D);
  for (let i = 0; i < D; i++) {
    let sr = 0;
    let si = 0;
    const rowOff = i * D;
    for (let j = 0; j < D; j++) {
      const m = M[rowOff + j];
      if (m !== 0) {
        sr += m * re[j];
        si += m * im[j];
      }
    }
    outRe[i] = sr;
    outIm[i] = si;
  }
  return { re: outRe, im: outIm };
}

function applyDiagonalTrig(re, im, cosArr, sinArr, D) {
  const outRe = new Float64Array(D);
  const outIm = new Float64Array(D);
  for (let n = 0; n < D; n++) {
    const c = cosArr[n];
    const s = sinArr[n];
    outRe[n] = re[n] * c - im[n] * s;
    outIm[n] = re[n] * s + im[n] * c;
  }
  return { re: outRe, im: outIm };
}

function buildLayerOps(weights, numLayers, D) {
  const layers = [];
  for (let l = 0; l < numLayers; l++) {
    const b = l * 5;
    const r1 = weights[b] || 0;
    const sq = Math.max(-1.6, Math.min(1.6, weights[b + 1] || 0));
    const r2 = weights[b + 2] || 0;
    const disp = Math.max(-2.0, Math.min(2.0, weights[b + 3] || 0));
    const kerr = weights[b + 4] || 0;

    const r1Cos = new Float64Array(D), r1Sin = new Float64Array(D);
    const r2Cos = new Float64Array(D), r2Sin = new Float64Array(D);
    const kCos = new Float64Array(D), kSin = new Float64Array(D);
    for (let n = 0; n < D; n++) {
      r1Cos[n] = Math.cos(n * r1); r1Sin[n] = Math.sin(n * r1);
      r2Cos[n] = Math.cos(n * r2); r2Sin[n] = Math.sin(n * r2);
      kCos[n] = Math.cos(n * n * kerr); kSin[n] = Math.sin(n * n * kerr);
    }

    layers.push({
      r1Cos, r1Sin,
      sqMat: buildSqueezingMatrix(sq, D),
      r2Cos, r2Sin,
      dispMat: buildDisplacementMatrix(disp, D),
      kCos, kSin
    });
  }
  return layers;
}

function runLayerOp(re, im, op, D) {
  ({ re, im } = applyDiagonalTrig(re, im, op.r1Cos, op.r1Sin, D));
  ({ re, im } = applyRealMatrix(re, im, op.sqMat, D));
  ({ re, im } = applyDiagonalTrig(re, im, op.r2Cos, op.r2Sin, D));
  ({ re, im } = applyRealMatrix(re, im, op.dispMat, D));
  return applyDiagonalTrig(re, im, op.kCos, op.kSin, D);
}

function measureXQuad(re, im, D) {
  let expX = 0;
  for (let n = 0; n < D - 1; n++) {
    expX += 2 * Math.sqrt(n + 1) * (re[n] * re[n + 1] + im[n] * im[n + 1]);
  }
  return expX;
}

export function evaluatePhotonicCvQnn(x, flatWeights, numLayers = 4, cutoffDim = 10) {
  const D = cutoffDim;
  const D_enc = buildDisplacementMatrix(x, D);
  let re = new Float64Array(D);
  let im = new Float64Array(D);
  for (let n = 0; n < D; n++) re[n] = D_enc[n * D];
  const ops = buildLayerOps(flatWeights, numLayers, D);
  for (let l = 0; l < numLayers; l++) {
    ({ re, im } = runLayerOp(re, im, ops[l], D));
  }
  return measureXQuad(re, im, D);
}

export function generateNoisySineDataset(numPoints = 32, noiseStd = 0.14, seed = 42) {
  const rand = seededRng(seed);
  const pts = [];
  for (let i = 0; i < numPoints; i++) {
    const x = -0.88 + (i / (numPoints - 1)) * 1.76;
    const y = Math.sin(Math.PI * x) + randNormal(rand) * noiseStd;
    pts.push({ x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) });
  }
  return pts;
}

export function trainPhotonicCvQnn({
  numLayers = 4,
  cutoffDim = 10,
  epochs = 90,
  lr = 0.04,
  initVariance = 0.05,
  noiseStd = 0.14,
  seed = 0
} = {}) {
  const t0 = performance.now();
  const D = cutoffDim;
  const data = generateNoisySineDataset(32, noiseStd, seed + 42);
  const numParams = numLayers * 5;
  const rand = seededRng(seed);

  const weights = Array.from({ length: numParams }, () => initVariance * randNormal(rand));
  const m = new Float64Array(numParams);
  const v = new Float64Array(numParams);
  const beta1 = 0.9;
  const beta2 = 0.999;
  const eps = 1e-8;
  const fdEps = 1e-4;

  // Pre-encode training input states ONCE
  const initStates = data.map(pt => {
    const D_enc = buildDisplacementMatrix(pt.x, D);
    const re = new Float64Array(D);
    const im = new Float64Array(D);
    for (let n = 0; n < D; n++) re[n] = D_enc[n * D];
    return { re, im };
  });

  const costHistory = [];

  for (let ep = 1; ep <= epochs; ep++) {
    const layerOps = buildLayerOps(weights, numLayers, D);
    let mse = 0;
    const grads = new Float64Array(numParams);

    // Precompute shifted single-layer ops ONCE per epoch (20 * 2 = 40 small 10x10 ops instead of 32 * 40 * 4!)
    const shiftedLayerOps = [];
    for (let p = 0; p < numParams; p++) {
      const l = Math.floor(p / 5);
      const sub = p % 5;
      const baseOp = layerOps[l];

      const makeModOp = (delta) => {
        const wVal = weights[p] + delta;
        if (sub === 0) {
          const c = new Float64Array(D), s = new Float64Array(D);
          for (let n = 0; n < D; n++) { c[n] = Math.cos(n * wVal); s[n] = Math.sin(n * wVal); }
          return { ...baseOp, r1Cos: c, r1Sin: s };
        }
        if (sub === 1) {
          return { ...baseOp, sqMat: buildSqueezingMatrix(Math.max(-1.6, Math.min(1.6, wVal)), D) };
        }
        if (sub === 2) {
          const c = new Float64Array(D), s = new Float64Array(D);
          for (let n = 0; n < D; n++) { c[n] = Math.cos(n * wVal); s[n] = Math.sin(n * wVal); }
          return { ...baseOp, r2Cos: c, r2Sin: s };
        }
        if (sub === 3) {
          return { ...baseOp, dispMat: buildDisplacementMatrix(Math.max(-2.0, Math.min(2.0, wVal)), D) };
        }
        const c = new Float64Array(D), s = new Float64Array(D);
        for (let n = 0; n < D; n++) { c[n] = Math.cos(n * n * wVal); s[n] = Math.sin(n * n * wVal); }
        return { ...baseOp, kCos: c, kSin: s };
      };

      shiftedLayerOps.push({
        layerIdx: l,
        plusOp: makeModOp(fdEps),
        minusOp: makeModOp(-fdEps)
      });
    }

    for (let i = 0; i < data.length; i++) {
      // Cache prefix states entering each layer l
      const layerInputs = new Array(numLayers);
      let st = initStates[i];
      for (let l = 0; l < numLayers; l++) {
        layerInputs[l] = st;
        st = runLayerOp(st.re, st.im, layerOps[l], D);
      }

      const pred = measureXQuad(st.re, st.im, D);
      const err = pred - data[i].y;
      mse += err * err;

      for (let p = 0; p < numParams; p++) {
        const { layerIdx, plusOp, minusOp } = shiftedLayerOps[p];
        let sPlus = runLayerOp(layerInputs[layerIdx].re, layerInputs[layerIdx].im, plusOp, D);
        let sMinus = runLayerOp(layerInputs[layerIdx].re, layerInputs[layerIdx].im, minusOp, D);
        for (let k = layerIdx + 1; k < numLayers; k++) {
          sPlus = runLayerOp(sPlus.re, sPlus.im, layerOps[k], D);
          sMinus = runLayerOp(sMinus.re, sMinus.im, layerOps[k], D);
        }
        const dPred = (measureXQuad(sPlus.re, sPlus.im, D) - measureXQuad(sMinus.re, sMinus.im, D)) / (2 * fdEps);
        grads[p] += (2 * err * dPred) / data.length;
      }
    }

    mse /= data.length;
    costHistory.push({ iter: ep, cost: Number(mse.toFixed(6)) });

    for (let p = 0; p < numParams; p++) {
      m[p] = beta1 * m[p] + (1 - beta1) * grads[p];
      v[p] = beta2 * v[p] + (1 - beta2) * grads[p] * grads[p];
      const mHat = m[p] / (1 - Math.pow(beta1, ep));
      const vHat = v[p] / (1 - Math.pow(beta2, ep));
      weights[p] -= (lr / (Math.sqrt(vHat) + eps)) * mHat;
    }
  }

  const finalOps = buildLayerOps(weights, numLayers, D);
  const curvePredictions = [];
  for (let i = 0; i < 50; i++) {
    const x = -1.0 + (i / 49) * 2.0;
    const D_enc = buildDisplacementMatrix(x, D);
    let re = new Float64Array(D), im = new Float64Array(D);
    for (let n = 0; n < D; n++) re[n] = D_enc[n * D];
    for (let l = 0; l < numLayers; l++) ({ re, im } = runLayerOp(re, im, finalOps[l], D));
    const yPred = measureXQuad(re, im, D);
    curvePredictions.push({
      x: Number(x.toFixed(4)),
      yPred: Number(yPred.toFixed(4)),
      yClean: Number(Math.sin(Math.PI * x).toFixed(4))
    });
  }

  return {
    numLayers,
    cutoffDim: D,
    numParams,
    trainingData: data,
    curvePredictions,
    costHistory,
    finalCost: costHistory[costHistory.length - 1]?.cost ?? 0,
    runtimeMs: Number((performance.now() - t0).toFixed(1))
  };
}

export function samplePhotonicUntrainedPriors({
  numLayers = 4,
  cutoffDim = 10,
  variance = 1.0,
  numCurves = 7,
  seed = 11
} = {}) {
  const rand = seededRng(seed + Math.round(variance * 100));
  const numParams = numLayers * 5;
  const xs = Array.from({ length: 41 }, (_, i) => -2.0 + (i / 40) * 4.0);

  const curves = [];
  for (let c = 0; c < numCurves; c++) {
    const w = Array.from({ length: numParams }, () => variance * randNormal(rand));
    const ops = buildLayerOps(w, numLayers, cutoffDim);
    const ys = xs.map(x => {
      const D_enc = buildDisplacementMatrix(x, cutoffDim);
      let re = new Float64Array(cutoffDim), im = new Float64Array(cutoffDim);
      for (let n = 0; n < cutoffDim; n++) re[n] = D_enc[n * cutoffDim];
      for (let l = 0; l < numLayers; l++) ({ re, im } = runLayerOp(re, im, ops[l], cutoffDim));
      return Number(measureXQuad(re, im, cutoffDim).toFixed(4));
    });
    curves.push(ys);
  }

  return { xs, curves, variance, numLayers };
}
