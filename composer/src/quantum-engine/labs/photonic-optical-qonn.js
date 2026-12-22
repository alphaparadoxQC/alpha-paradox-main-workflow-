/**
 * Steinbrecher et al. (2019) Optical Quantum Neural Network (QONN)
 * Mirrors `Optimizing a quantum optical neural network` (PennyLane Demo)
 *
 * Implements exact photon-number-conserving multi-mode Fock subspace evolution:
 *   - Reck et al. (1994) triangular interferometer mesh (M(M-1)/2 BS(theta, phi) gates)
 *   - Single-mode Kerr nonlinearity exp(i * pi/2 * n^2)
 *   - Dual-rail CNOT (M=4), Dual-rail SWAP (M=4), and Single-rail SWAP (M=2)
 *   - Normalized Cosine-Squared Overlap Loss over NumberOperator expectations
 *   - Projected L-BFGS (bounded [-2pi, 2pi], replicating nlopt.LD_LBFGS -> ~1e-11 cost!)
 *   - Adam optimizer for direct convergence speed comparison
 */

function seededRng(seed = 1234) {
  let s = (seed + 17) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function getReckWirePairs(numModes) {
  const pairs = [];
  for (let n = 0; n < numModes - 1; n++) {
    for (let k = numModes - 2; k >= n; k--) {
      pairs.push([k, k + 1]);
    }
  }
  return pairs;
}

function factorial(n) {
  let f = 1;
  for (let k = 2; k <= n; k++) f *= k;
  return f;
}

function nChooseK(n, k) {
  if (k < 0 || k > n) return 0;
  let num = 1;
  let den = 1;
  for (let i = 1; i <= k; i++) {
    num *= n - (k - i);
    den *= i;
  }
  return num / den;
}

function buildFockSubspace(numModes, totalPhotons) {
  const basis = [];
  const rec = (mode, rem, current) => {
    if (mode === numModes - 1) {
      basis.push([...current, rem]);
      return;
    }
    for (let v = rem; v >= 0; v--) {
      current.push(v);
      rec(mode + 1, rem - v, current);
      current.pop();
    }
  };
  rec(0, totalPhotons, []);
  const indexMap = new Map();
  basis.forEach((occ, idx) => indexMap.set(occ.join(','), idx));
  return { basis, indexMap };
}

function buildPairGroups(basis, indexMap, wA, wB) {
  const seen = new Set();
  const groups = [];
  for (let idx = 0; idx < basis.length; idx++) {
    if (seen.has(idx)) continue;
    const occ = basis[idx];
    const nPair = occ[wA] + occ[wB];
    const indices = [];
    for (let na = 0; na <= nPair; na++) {
      const nb = nPair - na;
      const cand = [...occ];
      cand[wA] = na;
      cand[wB] = nb;
      const cIdx = indexMap.get(cand.join(','));
      seen.add(cIdx);
      indices.push(cIdx);
    }
    groups.push({ indices, nPair });
  }
  return groups;
}

/**
 * Exact two-mode Beamsplitter unitary blocks for N_pair = 0..maxN
 *   a^dag -> t a^dag + r b^dag,  b^dag -> -r^* a^dag + t b^dag
 */
function buildBsBlocks(maxN, theta, phi) {
  const t = Math.cos(theta);
  const s = Math.sin(theta);
  const rRe = Math.cos(phi) * s;
  const rIm = Math.sin(phi) * s;
  const rcRe = -rRe;
  const rcIm = rIm; // -r^* = -(rRe - i*rIm) = -rRe + i*rIm

  const blocks = [];
  const fact = Array.from({ length: maxN + 1 }, (_, k) => factorial(k));

  const cPow = (re, im, exp) => {
    let curRe = 1;
    let curIm = 0;
    for (let i = 0; i < exp; i++) {
      const nr = curRe * re - curIm * im;
      const ni = curRe * im + curIm * re;
      curRe = nr;
      curIm = ni;
    }
    return [curRe, curIm];
  };

  for (let N = 0; N <= maxN; N++) {
    const dim = N + 1;
    const matRe = new Float64Array(dim * dim);
    const matIm = new Float64Array(dim * dim);

    for (let na = 0; na <= N; na++) {
      const nb = N - na;
      const normIn = 1 / Math.sqrt(fact[na] * fact[nb]);
      for (let p = 0; p <= na; p++) {
        const caMag = nChooseK(na, p) * Math.pow(t, p);
        const [rPowRe, rPowIm] = cPow(rRe, rIm, na - p);
        const caRe = caMag * rPowRe;
        const caIm = caMag * rPowIm;

        for (let q = 0; q <= nb; q++) {
          const cbMag = nChooseK(nb, q) * Math.pow(t, nb - q);
          const [rcPowRe, rcPowIm] = cPow(rcRe, rcIm, q);
          const cbRe = cbMag * rcPowRe;
          const cbIm = cbMag * rcPowIm;

          const outNa = p + q;
          const outNb = N - outNa;
          const scale = normIn * Math.sqrt(fact[outNa] * fact[outNb]);

          const prodRe = (caRe * cbRe - caIm * cbIm) * scale;
          const prodIm = (caRe * cbIm + caIm * cbRe) * scale;
          const cell = outNa * dim + na;
          matRe[cell] += prodRe;
          matIm[cell] += prodIm;
        }
      }
    }
    blocks.push({ dim, matRe, matIm });
  }
  return blocks;
}

export function getOpticalQonnPreset(gateTask = 'cnot_dual_rail') {
  if (gateTask === 'swap_dual_rail') {
    return {
      gateTask,
      title: 'Dual-Rail SWAP Gate (M=4 Modes)',
      X: [[1, 0, 1, 0], [1, 0, 0, 1], [0, 1, 1, 0], [0, 1, 0, 1]],
      Y: [[1, 0, 1, 0], [0, 1, 1, 0], [1, 0, 0, 1], [0, 1, 0, 1]]
    };
  }
  if (gateTask === 'swap_single_rail') {
    return {
      gateTask,
      title: 'Single-Rail SWAP Gate (M=2 Modes)',
      X: [[0, 1], [1, 0]],
      Y: [[1, 0], [0, 1]]
    };
  }
  return {
    gateTask: 'cnot_dual_rail',
    title: 'Dual-Rail CNOT Gate (M=4 Modes · Steinbrecher 2019)',
    X: [[1, 0, 1, 0], [1, 0, 0, 1], [0, 1, 1, 0], [0, 1, 0, 1]],
    Y: [[1, 0, 1, 0], [1, 0, 0, 1], [0, 1, 0, 1], [0, 1, 1, 0]]
  };
}

function createEvaluator(X, Y, numLayers, kerrPhi = Math.PI / 2) {
  const numSamples = X.length;
  const numModes = X[0].length;
  const pairs = getReckWirePairs(numModes);
  const numBs = pairs.length;
  const varsPerLayer = 2 * numBs;

  const yNorm = Y.map(row => {
    const nrm = Math.hypot(...row) || 1;
    return row.map(v => v / nrm);
  });

  const subspaces = new Map();
  const sampleSubKeys = [];
  const sampleInitIdx = [];

  for (let s = 0; s < numSamples; s++) {
    const occ = X[s];
    const nTot = occ.reduce((a, b) => a + b, 0);
    if (!subspaces.has(nTot)) {
      const { basis, indexMap } = buildFockSubspace(numModes, nTot);
      const dim = basis.length;
      const kerrRe = new Float64Array(dim);
      const kerrIm = new Float64Array(dim);
      for (let i = 0; i < dim; i++) {
        const sumN2 = basis[i].reduce((acc, v) => acc + v * v, 0);
        kerrRe[i] = Math.cos(kerrPhi * sumN2);
        kerrIm[i] = Math.sin(kerrPhi * sumN2);
      }
      const pairGroups = pairs.map(([wa, wb]) => buildPairGroups(basis, indexMap, wa, wb));
      subspaces.set(nTot, { dim, basis, kerrRe, kerrIm, pairGroups });
    }
    sampleSubKeys.push(nTot);
    sampleInitIdx.push(subspaces.get(nTot).dim > 0 ? (() => {
      // Lookup index via matching tuple
      const sub = subspaces.get(nTot);
      for (let idx = 0; idx < sub.basis.length; idx++) {
        if (sub.basis[idx].every((v, k) => v === occ[k])) return idx;
      }
      return 0;
    })() : 0);
  }

  const maxN = Math.max(...subspaces.keys());

  const predict = (flatParams) => {
    const layerBs = [];
    for (let l = 0; l < numLayers; l++) {
      const base = l * varsPerLayer;
      const bsList = [];
      for (let k = 0; k < numBs; k++) {
        bsList.push(buildBsBlocks(maxN, flatParams[base + k], flatParams[base + numBs + k]));
      }
      layerBs.push(bsList);
    }

    const preds = [];
    for (let s = 0; s < numSamples; s++) {
      const sub = subspaces.get(sampleSubKeys[s]);
      const dim = sub.dim;
      let re = new Float64Array(dim);
      let im = new Float64Array(dim);
      re[sampleInitIdx[s]] = 1.0;

      for (let l = 0; l < numLayers; l++) {
        for (let k = 0; k < numBs; k++) {
          const blocks = layerBs[l][k];
          const groups = sub.pairGroups[k];
          const nextRe = new Float64Array(dim);
          const nextIm = new Float64Array(dim);

          for (let g = 0; g < groups.length; g++) {
            const { indices, nPair } = groups[g];
            if (nPair === 0) {
              const i0 = indices[0];
              nextRe[i0] = re[i0];
              nextIm[i0] = im[i0];
            } else {
              const { dim: bDim, matRe, matIm } = blocks[nPair];
              for (let r = 0; r < bDim; r++) {
                let sr = 0;
                let si = 0;
                const rowOff = r * bDim;
                for (let c = 0; c < bDim; c++) {
                  const idx = indices[c];
                  const mRe = matRe[rowOff + c];
                  const mIm = matIm[rowOff + c];
                  sr += mRe * re[idx] - mIm * im[idx];
                  si += mRe * im[idx] + mIm * re[idx];
                }
                const outIdx = indices[r];
                nextRe[outIdx] = sr;
                nextIm[outIdx] = si;
              }
            }
          }
          re = nextRe;
          im = nextIm;
        }
        // Apply diagonal Kerr phase
        for (let i = 0; i < dim; i++) {
          const nr = re[i] * sub.kerrRe[i] - im[i] * sub.kerrIm[i];
          const ni = re[i] * sub.kerrIm[i] + im[i] * sub.kerrRe[i];
          re[i] = nr;
          im[i] = ni;
        }
      }

      const expVec = new Array(numModes).fill(0);
      for (let i = 0; i < dim; i++) {
        const prob = re[i] * re[i] + im[i] * im[i];
        const occ = sub.basis[i];
        for (let w = 0; w < numModes; w++) expVec[w] += prob * occ[w];
      }
      preds.push(expVec);
    }
    return preds;
  };

  const cost = (flatParams) => {
    const preds = predict(flatParams);
    let term = 0;
    for (let s = 0; s < numSamples; s++) {
      const p = preds[s];
      const pNorm = Math.hypot(...p) || 1;
      const yn = yNorm[s];
      let dot = 0;
      for (let w = 0; w < numModes; w++) dot += (p[w] / pNorm) * yn[w];
      term += dot * dot;
    }
    return 1 - term / numSamples;
  };

  const costAndGrad = (flatParams, eps = 1e-6) => {
    const c0 = cost(flatParams);
    const grad = new Float64Array(flatParams.length);
    const probe = new Float64Array(flatParams);
    const inv2Eps = 0.5 / eps;
    for (let i = 0; i < flatParams.length; i++) {
      const v0 = flatParams[i];
      probe[i] = v0 + eps;
      const cp = cost(probe);
      probe[i] = v0 - eps;
      const cm = cost(probe);
      probe[i] = v0;
      grad[i] = (cp - cm) * inv2Eps;
    }
    return { c0, grad };
  };

  return {
    numModes,
    numLayers,
    pairs,
    numBs,
    varsPerLayer,
    totalParams: numLayers * varsPerLayer,
    maxSubspaceDim: Math.max(...Array.from(subspaces.values()).map(s => s.dim)),
    predict,
    cost,
    costAndGrad
  };
}

/**
 * Projected Bounded L-BFGS Optimizer (mirroring nlopt.LD_LBFGS in [-2pi, 2pi]).
 */
function runProjectedLbfgs(evaluator, initParams, maxIters = 70) {
  const N = initParams.length;
  const bound = 2 * Math.PI;
  const clampBox = (arr) => arr.map(v => Math.max(-bound, Math.min(bound, v)));

  let x = clampBox(Array.from(initParams));
  let { c0: f, grad: g } = evaluator.costAndGrad(x);
  const history = [{ iter: 1, cost: Number(f.toExponential(4)) }];

  const m = 12;
  const sHist = [];
  const yHist = [];
  const rhoHist = [];

  for (let iter = 2; iter <= maxIters; iter++) {
    // Project gradient at active box boundaries
    const pg = new Float64Array(N);
    let gNormSq = 0;
    for (let i = 0; i < N; i++) {
      let gi = g[i];
      if ((x[i] <= -bound + 1e-12 && gi > 0) || (x[i] >= bound - 1e-12 && gi < 0)) gi = 0;
      pg[i] = gi;
      gNormSq += gi * gi;
    }
    if (Math.sqrt(gNormSq) < 1e-10 || f < 1e-11) break;

    // Two-loop L-BFGS recursion for descent direction q = -H_k * g_k
    const q = Float64Array.from(pg);
    const kLen = sHist.length;
    const alpha = new Float64Array(kLen);

    for (let j = kLen - 1; j >= 0; j--) {
      let dot = 0;
      for (let i = 0; i < N; i++) dot += sHist[j][i] * q[i];
      alpha[j] = rhoHist[j] * dot;
      for (let i = 0; i < N; i++) q[i] -= alpha[j] * yHist[j][i];
    }

    let gamma = 1.0;
    if (kLen > 0) {
      const sLast = sHist[kLen - 1];
      const yLast = yHist[kLen - 1];
      let sy = 0;
      let yy = 0;
      for (let i = 0; i < N; i++) {
        sy += sLast[i] * yLast[i];
        yy += yLast[i] * yLast[i];
      }
      if (yy > 1e-16 && sy > 0) gamma = sy / yy;
    }
    for (let i = 0; i < N; i++) q[i] *= gamma;

    for (let j = 0; j < kLen; j++) {
      let dot = 0;
      for (let i = 0; i < N; i++) dot += yHist[j][i] * q[i];
      const beta = rhoHist[j] * dot;
      for (let i = 0; i < N; i++) q[i] += sHist[j][i] * (alpha[j] - beta);
    }

    // Search direction d = -q (ensure descent)
    const d = new Float64Array(N);
    let slope = 0;
    for (let i = 0; i < N; i++) {
      d[i] = -q[i];
      slope += pg[i] * d[i];
    }
    if (slope >= 0) {
      for (let i = 0; i < N; i++) d[i] = -pg[i];
      slope = -gNormSq;
    }

    // Backtracking Armijo line search inside box
    let step = 1.0;
    let xNext = x;
    let fNext = f;
    let accepted = false;
    for (let ls = 0; ls < 18; ls++) {
      const cand = new Array(N);
      for (let i = 0; i < N; i++) {
        cand[i] = Math.max(-bound, Math.min(bound, x[i] + step * d[i]));
      }
      const fCand = evaluator.cost(cand);
      if (fCand <= f + 1e-4 * step * slope || fCand < f) {
        xNext = cand;
        fNext = fCand;
        accepted = true;
        break;
      }
      step *= 0.5;
    }

    if (!accepted) break;

    const { grad: gNext } = evaluator.costAndGrad(xNext);
    const sVec = new Float64Array(N);
    const yVec = new Float64Array(N);
    let sy = 0;
    for (let i = 0; i < N; i++) {
      sVec[i] = xNext[i] - x[i];
      yVec[i] = gNext[i] - g[i];
      sy += sVec[i] * yVec[i];
    }

    if (sy > 1e-14) {
      if (sHist.length >= m) {
        sHist.shift();
        yHist.shift();
        rhoHist.shift();
      }
      sHist.push(sVec);
      yHist.push(yVec);
      rhoHist.push(1.0 / sy);
    }

    x = xNext;
    f = fNext;
    g = gNext;
    history.push({ iter, cost: Number(f.toExponential(4)) });
  }

  return { xOpt: x, history };
}

export function trainOpticalQonn({
  gateTask = 'cnot_dual_rail',
  numLayers = 2,
  optimizer = 'lbfgs',
  maxIters = 70,
  seed = 1234,
  kerrPhi = Math.PI / 2
} = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const preset = getOpticalQonnPreset(gateTask);
  const L = Math.max(1, Math.min(5, numLayers));
  const ev = createEvaluator(preset.X, preset.Y, L, kerrPhi);

  const rand = seededRng(seed);
  const varInit = Array.from({ length: ev.totalParams }, () => 4 * Math.PI * rand() - 2 * Math.PI);

  let xOpt;
  let history = [];

  if (optimizer === 'adam') {
    const w = Float64Array.from(varInit);
    const mArr = new Float64Array(ev.totalParams);
    const vArr = new Float64Array(ev.totalParams);
    const iters = Math.max(40, Math.min(240, maxIters));
    const lr = 0.05;
    for (let it = 1; it <= iters; it++) {
      const { c0, grad } = ev.costAndGrad(w);
      history.push({ iter: it, cost: Number(c0.toExponential(4)) });
      for (let p = 0; p < ev.totalParams; p++) {
        mArr[p] = 0.9 * mArr[p] + 0.1 * grad[p];
        vArr[p] = 0.999 * vArr[p] + 0.001 * grad[p] * grad[p];
        const mHat = mArr[p] / (1 - Math.pow(0.9, it));
        const vHat = vArr[p] / (1 - Math.pow(0.999, it));
        w[p] -= (lr * mHat) / (Math.sqrt(vHat) + 1e-8);
        w[p] = Math.max(-2 * Math.PI, Math.min(2 * Math.PI, w[p]));
      }
    }
    xOpt = Array.from(w);
  } else {
    ({ xOpt, history } = runProjectedLbfgs(ev, varInit, maxIters));
  }

  const finalPreds = ev.predict(xOpt);
  const finalCost = ev.cost(xOpt);

  const truthTable = preset.X.map((inp, idx) => {
    const err = Math.hypot(...finalPreds[idx].map((v, k) => v - preset.Y[idx][k]));
    return {
      input: inp,
      predicted: finalPreds[idx].map(v => Number(v.toFixed(4))),
      target: preset.Y[idx],
      error: Number(err.toFixed(5))
    };
  });

  const optimizedWeights = [];
  const gateCircuit = [];
  for (let l = 0; l < L; l++) {
    const slice = xOpt.slice(l * ev.varsPerLayer, (l + 1) * ev.varsPerLayer).map(v => Number(v.toFixed(5)));
    optimizedWeights.push(slice);
    for (let k = 0; k < ev.numBs; k++) {
      gateCircuit.push({
        layer: l,
        gate: 'BS',
        wires: ev.pairs[k],
        params: [Number(slice[k].toFixed(3)), Number(slice[ev.numBs + k].toFixed(3))]
      });
    }
    for (let w = 0; w < ev.numModes; w++) {
      gateCircuit.push({ layer: l, gate: 'Kerr', wires: [w], params: [Number(kerrPhi.toFixed(3))] });
    }
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    backend: optimizer === 'adam' ? 'browser_fock_adam' : 'browser_fock_lbfgs',
    taskName: preset.title,
    gateTask: preset.gateTask,
    numModes: ev.numModes,
    numLayers: L,
    totalParams: ev.totalParams,
    subspaceDim: ev.maxSubspaceDim,
    finalCost: Number(finalCost.toExponential(4)),
    rawFinalCost: finalCost,
    evaluations: history.length,
    history,
    truthTable,
    optimizedWeights,
    gateCircuit,
    runtimeMs: Number((t1 - t0).toFixed(1))
  };
}
