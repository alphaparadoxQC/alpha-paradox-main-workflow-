/**
 * B.Tech Applied AI & Computer Vision QUBO Optimization Engine
 * Implements:
 *   1. Feature Selection QUBO (mRMR: Relevance - alpha*Redundancy + Penalty*(sum z_i - k)^2)
 *      Solved via real N-qubit QAOA statevector evolution vs Greedy Forward Selection vs Exact C(N,k)
 *   2. Computer Vision Image Graph-Cut Segmentation (Ising/QUBO Data + Smoothness Energy)
 *      Solved via real 9-qubit QAOA statevector evolution vs Classical Threshold Baseline
 */

function seededRng(seed = 42) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * General N-qubit QAOA Statevector Minimizer for arbitrary symmetric QUBO matrix Q (min z^T Q z)
 * Optimizes p-layer (gamma, beta) variational angles via coordinate grid search!
 */
export function runGeneralQuboQaoa(Q, p = 2) {
  const n = Q.length;
  const dim = 1 << n;
  const energies = new Float64Array(dim);

  let exactBestState = 0;
  let exactBestEnergy = Infinity;

  for (let z = 0; z < dim; z++) {
    let e = 0;
    for (let i = 0; i < n; i++) {
      const bi = (z >> (n - 1 - i)) & 1;
      if (!bi) continue;
      e += Q[i][i];
      for (let j = i + 1; j < n; j++) {
        const bj = (z >> (n - 1 - j)) & 1;
        if (bj) e += Q[i][j] + Q[j][i];
      }
    }
    energies[z] = e;
    if (e < exactBestEnergy) {
      exactBestEnergy = e;
      exactBestState = z;
    }
  }

  const evalQaoaAngles = (gammas, betas) => {
    const norm = 1 / Math.sqrt(dim);
    const re = new Float64Array(dim).fill(norm);
    const im = new Float64Array(dim).fill(0);

    for (let l = 0; l < p; l++) {
      const gamma = gammas[l];
      const beta = betas[l];
      for (let z = 0; z < dim; z++) {
        const phi = -gamma * energies[z];
        const c = Math.cos(phi);
        const s = Math.sin(phi);
        const r = re[z];
        const m = im[z];
        re[z] = r * c - m * s;
        im[z] = r * s + m * c;
      }
      const cb = Math.cos(beta);
      const sb = Math.sin(beta);
      for (let q = 0; q < n; q++) {
        const mask = 1 << q;
        for (let z = 0; z < dim; z++) {
          if ((z & mask) === 0) {
            const pair = z | mask;
            const r0 = re[z], m0 = im[z];
            const r1 = re[pair], m1 = im[pair];
            re[z] = cb * r0 + sb * m1;
            im[z] = cb * m0 - sb * r1;
            re[pair] = cb * r1 + sb * m0;
            im[pair] = cb * m1 - sb * r0;
          }
        }
      }
    }

    let expE = 0;
    let bestProb = -1;
    let bestZ = 0;
    const probs = new Float64Array(dim);
    for (let z = 0; z < dim; z++) {
      const pz = re[z] * re[z] + im[z] * im[z];
      probs[z] = pz;
      expE += pz * energies[z];
      if (pz > bestProb) {
        bestProb = pz;
        bestZ = z;
      }
    }
    return { expE, bestZ, bestProb, probs };
  };

  // Multi-start coordinate optimization of gammas & betas to minimize <H_QUBO>
  // Rescale energies by maxAbsEnergy so gamma lives in natural [0, pi] phase scale!
  let maxAbsE = 1e-6;
  for (let z = 0; z < dim; z++) {
    const a = Math.abs(energies[z]);
    if (a > maxAbsE) maxAbsE = a;
  }
  const gammaScale = 2.0 / maxAbsE;

  let gammas = Array.from({ length: p }, (_, l) => (0.4 + 0.2 * l) * gammaScale);
  let betas = Array.from({ length: p }, (_, l) => 0.65 - 0.15 * l);
  let bestObj = evalQaoaAngles(gammas, betas);

  for (const initG of [0.2, 0.45, 0.75, 1.1, 1.5]) {
    const gCand = Array.from({ length: p }, (_, l) => (initG + 0.15 * l) * gammaScale);
    const bCand = Array.from({ length: p }, (_, l) => 0.55 - 0.1 * l);
    const res = evalQaoaAngles(gCand, bCand);
    if (res.expE < bestObj.expE) {
      bestObj = res;
      gammas = gCand;
      betas = bCand;
    }
  }

  for (let round = 0; round < 3; round++) {
    const gStep = (round === 0 ? 0.3 : round === 1 ? 0.12 : 0.04) * gammaScale;
    const bStep = round === 0 ? 0.2 : round === 1 ? 0.08 : 0.03;
    for (let l = 0; l < p; l++) {
      for (const delta of [-gStep, gStep]) {
        const gTry = [...gammas];
        gTry[l] += delta;
        const rG = evalQaoaAngles(gTry, betas);
        if (rG.expE < bestObj.expE) {
          gammas[l] = gTry[l];
          bestObj = rG;
        }
      }
      for (const delta of [-bStep, bStep]) {
        const bTry = [...betas];
        bTry[l] += delta;
        const rB = evalQaoaAngles(gammas, bTry);
        if (rB.expE < bestObj.expE) {
          betas[l] = bTry[l];
          bestObj = rB;
        }
      }
    }
  }

  // Pick lowest-energy bitstring observed in top-16 highest-probability QAOA measurement shots
  const topSamples = Array.from({ length: dim }, (_, z) => ({
    z,
    bitstring: z.toString(2).padStart(n, '0'),
    prob: bestObj.probs[z],
    energy: energies[z]
  }))
    .sort((a, b) => b.prob - a.prob)
    .slice(0, 16);

  const sampledBest = [...topSamples].sort((a, b) => a.energy - b.energy)[0];

  return {
    exactBestBitstring: exactBestState.toString(2).padStart(n, '0'),
    exactBestEnergy: Number(exactBestEnergy.toFixed(4)),
    qaoaBitstring: sampledBest.bitstring,
    qaoaEnergy: Number(sampledBest.energy.toFixed(4)),
    expectedEnergy: Number(bestObj.expE.toFixed(4)),
    topProbPercent: Number((sampledBest.prob * 100).toFixed(1)),
    topSamples: topSamples.map(s => ({
      bitstring: s.bitstring,
      probPercent: Number((s.prob * 100).toFixed(2)),
      energy: Number(s.energy.toFixed(4))
    })),
    optimalGammas: gammas.map(v => Number(v.toFixed(3))),
    optimalBetas: betas.map(v => Number(v.toFixed(3)))
  };
}

// ─── 1. Feature Selection QUBO (C(N,k) vs QAOA) ──────────────────────────────
function pearsonAbs(a, b) {
  const n = a.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    const va = a[i] - ma;
    const vb = b[i] - mb;
    num += va * vb;
    da += va * va;
    db += vb * vb;
  }
  const denom = Math.sqrt(da * db);
  return denom > 1e-12 ? Math.abs(num / denom) : 0;
}

function logisticTestAcc(X, y, selectedCols) {
  if (selectedCols.length === 0) return 50.0;
  const n = X.length;
  const nTr = Math.floor(0.7 * n);
  const d = selectedCols.length;
  const w = new Float64Array(d);
  let b = 0;
  for (let ep = 0; ep < 50; ep++) {
    for (let i = 0; i < nTr; i++) {
      let z = b;
      for (let j = 0; j < d; j++) z += w[j] * X[i][selectedCols[j]];
      const p = 1 / (1 + Math.exp(-Math.max(-10, Math.min(10, z))));
      const err = p - y[i];
      for (let j = 0; j < d; j++) w[j] -= 0.08 * (err * X[i][selectedCols[j]] + 0.001 * w[j]);
      b -= 0.08 * err;
    }
  }
  let hits = 0;
  for (let i = nTr; i < n; i++) {
    let z = b;
    for (let j = 0; j < d; j++) z += w[j] * X[i][selectedCols[j]];
    if ((z >= 0 ? 1 : 0) === y[i]) hits++;
  }
  return Number(((hits / Math.max(1, n - nTr)) * 100).toFixed(1));
}

export function solveFeatureSelectionQubo({
  numFeatures = 8,
  kSelect = 3,
  alpha = 0.6,
  penalty = 2.5,
  p = 2,
  seed = 33
} = {}) {
  const t0 = performance.now();
  const N = Math.max(4, Math.min(10, numFeatures));
  const k = Math.max(1, Math.min(N - 1, kSelect));
  const rand = seededRng(seed);
  const numSamples = 120;

  // Build tabular dataset where features [0,1,2] carry synergistic signal, [3,4] are redundant copies of f0/f1, rest are noise
  const featureNames = [
    'f0_Signal_A',
    'f1_Signal_B',
    'f2_Synergy_C',
    'f3_Redundant_A',
    'f4_Redundant_B',
    'f5_Noise_X',
    'f6_Noise_Y',
    'f7_Noise_Z',
    'f8_Noise_W',
    'f9_Noise_V'
  ].slice(0, N);

  const X = [];
  const y = [];
  for (let i = 0; i < numSamples; i++) {
    const f0 = (rand() - 0.5) * 2;
    const f1 = (rand() - 0.5) * 2;
    const f2 = (rand() - 0.5) * 2;
    const f3 = f0 * 0.96 + (rand() - 0.5) * 0.12;
    const f4 = f1 * 0.94 + (rand() - 0.5) * 0.15;
    const row = [f0, f1, f2, f3, f4];
    while (row.length < N) row.push((rand() - 0.5) * 2);
    const label = (0.9 * f0 + 0.85 * f1 + 0.75 * f2 + (rand() - 0.5) * 0.25) > 0 ? 1 : 0;
    X.push(row.slice(0, N));
    y.push(label);
  }

  // Compute relevance r_i and redundancy R_ij
  const cols = Array.from({ length: N }, (_, j) => X.map(r => r[j]));
  const relevance = cols.map(c => Number(pearsonAbs(c, y).toFixed(4)));
  const redundancy = Array.from({ length: N }, (_, i) =>
    Array.from({ length: N }, (_, j) => (i === j ? 0 : Number(pearsonAbs(cols[i], cols[j]).toFixed(4))))
  );

  // Build mRMR + cardinality QUBO matrix Q:
  // min sum_i (-r_i + P*(1 - 2k)) z_i + sum_{i<j} (alpha*R_ij + 2*P) z_i z_j + const
  const Q = Array.from({ length: N }, () => new Array(N).fill(0));
  for (let i = 0; i < N; i++) {
    Q[i][i] = -relevance[i] + penalty * (1 - 2 * k);
    for (let j = i + 1; j < N; j++) {
      const couple = 0.5 * (alpha * redundancy[i][j] + 2 * penalty);
      Q[i][j] = couple;
      Q[j][i] = couple;
    }
  }

  const qaoa = runGeneralQuboQaoa(Q, p);
  const qaoaSelected = qaoa.qaoaBitstring
    .split('')
    .map((b, i) => (b === '1' ? i : -1))
    .filter(i => i >= 0);

  // Greedy forward selection baseline (top-k by marginal relevance)
  const greedySelected = relevance
    .map((r, i) => ({ r, i }))
    .sort((a, b) => b.r - a.r)
    .slice(0, k)
    .map(o => o.i);

  const allCols = Array.from({ length: N }, (_, i) => i);
  const accAll = logisticTestAcc(X, y, allCols);
  const accGreedy = logisticTestAcc(X, y, greedySelected);
  const accQaoa = logisticTestAcc(X, y, qaoaSelected);

  // Exact combinatorial count C(N, k)
  const fact = (m) => (m <= 1 ? 1 : m * fact(m - 1));
  const combinations = Math.round(fact(N) / (fact(k) * fact(N - k)));

  return {
    numFeatures: N,
    kSelect: k,
    combinationsCount: combinations,
    featureNames,
    relevance,
    redundancy,
    quboMatrix: Q.map(row => row.map(v => Number(v.toFixed(3)))),
    qaoaSelected,
    qaoaSelectedNames: qaoaSelected.map(i => featureNames[i]),
    greedySelected,
    greedySelectedNames: greedySelected.map(i => featureNames[i]),
    accuracies: {
      allFeatures: accAll,
      greedyTopK: accGreedy,
      qaoaSelected: accQaoa
    },
    qaoa,
    runtimeMs: Number((performance.now() - t0).toFixed(1))
  };
}

// ─── 2. Computer Vision Image Graph-Cut Segmentation (Ising/QUBO) ─────────────
export function solveImageGraphCutQubo({
  pattern = 'blob',
  noiseLevel = 0.18,
  smoothness = 0.2,
  p = 2,
  seed = 77
} = {}) {
  const t0 = performance.now();
  const size = 3; // 3x3 = 9 qubits (512 exact Hilbert states for fast interactive QAOA)
  const numPixels = size * size;
  const rand = seededRng(seed);

  // Clean ground-truth binary foreground mask (1 = foreground, 0 = background)
  const gtMask = pattern === 'diagonal'
    ? [
        [1, 1, 0],
        [1, 1, 0],
        [0, 0, 0]
      ]
    : pattern === 'cross'
      ? [
          [0, 1, 0],
          [1, 1, 1],
          [0, 1, 0]
        ]
      : [
          [0, 0, 0],
          [0, 1, 1],
          [0, 1, 1]
        ];

  // Noisy grayscale image intensities (fg ~ 0.85, bg ~ 0.15 + noise)
  const noisyGrid = gtMask.map(row =>
    row.map(v => {
      const base = v === 1 ? 0.82 : 0.18;
      return Number(Math.max(0, Math.min(1, base + (rand() - 0.5) * 2 * noiseLevel)).toFixed(3));
    })
  );

  // Build 9-qubit Graph-Cut QUBO:
  // Data term: if pixel likely FG (I > 0.5), negative bias favors x_p = 1
  // Smoothness term: lambda * (x_p - x_q)^2 = lambda * (x_p + x_q - 2 x_p x_q)
  const Q = Array.from({ length: numPixels }, () => new Array(numPixels).fill(0));
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const idx = r * size + c;
      const intensity = noisyGrid[r][c];
      const dataTerm = (intensity - 0.82) ** 2 - (intensity - 0.18) ** 2; // < 0 favors FG (x=1)
      Q[idx][idx] += dataTerm;

      const nbrs = [];
      if (r + 1 < size) nbrs.push((r + 1) * size + c);
      if (c + 1 < size) nbrs.push(r * size + (c + 1));

      for (const nIdx of nbrs) {
        Q[idx][idx] += smoothness;
        Q[nIdx][nIdx] += smoothness;
        Q[idx][nIdx] -= smoothness;
        Q[nIdx][idx] -= smoothness;
      }
    }
  }

  const qaoa = runGeneralQuboQaoa(Q, p);

  const bitstringToGrid = (bs) => {
    const g = [];
    for (let r = 0; r < size; r++) {
      const row = [];
      for (let c = 0; c < size; c++) {
        row.push(bs[r * size + c] === '1' ? 1 : 0);
      }
      g.push(row);
    }
    return g;
  };

  const qaoaMask = bitstringToGrid(qaoa.qaoaBitstring);
  const exactMask = bitstringToGrid(qaoa.exactBestBitstring);
  const thresholdMask = noisyGrid.map(row => row.map(v => (v >= 0.5 ? 1 : 0)));

  const computeIouAndAcc = (predMask) => {
    let hits = 0, inter = 0, uni = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const g = gtMask[r][c];
        const pr = predMask[r][c];
        if (g === pr) hits++;
        if (g === 1 && pr === 1) inter++;
        if (g === 1 || pr === 1) uni++;
      }
    }
    return {
      pixelAcc: Number(((hits / numPixels) * 100).toFixed(1)),
      iou: Number(((inter / Math.max(1, uni)) * 100).toFixed(1))
    };
  };

  return {
    gridSize: size,
    numQubits: numPixels,
    pattern,
    groundTruthMask: gtMask,
    noisyImage: noisyGrid,
    qaoaMask,
    exactMask,
    thresholdMask,
    qaoaMetrics: computeIouAndAcc(qaoaMask),
    thresholdMetrics: computeIouAndAcc(thresholdMask),
    qaoa,
    runtimeMs: Number((performance.now() - t0).toFixed(1))
  };
}
