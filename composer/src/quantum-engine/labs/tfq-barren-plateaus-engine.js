/**
 * TensorFlow Quantum — Barren Plateaus Engine (Browser Exact Statevector)
 * Faithful implementation of /Downloads/barren_plateaus.ipynb:
 *   - McClean et al. (arXiv:1803.11173): generate_random_qnn (Ry(pi/4) + random {Rx, Ry, Rz} + CZ ladder)
 *   - Grant et al. (arXiv:1903.05076): generate_identity_qnn (U_k · U_k^dagger identity blocks)
 *   - Cerezo et al. (Nature Comm 2021): Observable locality toggle (Z0Z1 vs Z0 vs Global |0..0><0..0|)
 *
 * Pedagogical catch from the original TFQ notebook (Cell 6):
 *   TFQ computes `tf.math.reduce_std(grads, axis=0)` and stores it in a variable named `grad_var`.
 *   We explicitly compute and expose BOTH `std` (sigma ~ 2^{-n/2}) and `variance` (sigma^2 ~ 2^{-n}).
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

function createZeroState(nQubits) {
  const dim = 1 << nQubits;
  const re = new Float64Array(dim);
  const im = new Float64Array(dim);
  re[0] = 1.0;
  return { re, im };
}

function applyRx(re, im, q, angle, nQubits) {
  const dim = 1 << nQubits;
  const step = 1 << (nQubits - 1 - q);
  const c = Math.cos(angle * 0.5);
  const s = -Math.sin(angle * 0.5); // exp(-i theta X / 2) => -i sin(theta/2)
  for (let i = 0; i < dim; i += step << 1) {
    for (let j = i; j < i + step; j++) {
      const k = j + step;
      const r0 = re[j], i0 = im[j];
      const r1 = re[k], i1 = im[k];
      // |0> -> c|0> + i*s|1>, |1> -> i*s|0> + c|1>
      re[j] = c * r0 - s * i1;
      im[j] = c * i0 + s * r1;
      re[k] = c * r1 - s * i0;
      im[k] = c * i1 + s * r0;
    }
  }
}

function applyRy(re, im, q, angle, nQubits) {
  const dim = 1 << nQubits;
  const step = 1 << (nQubits - 1 - q);
  const c = Math.cos(angle * 0.5);
  const s = Math.sin(angle * 0.5);
  for (let i = 0; i < dim; i += step << 1) {
    for (let j = i; j < i + step; j++) {
      const k = j + step;
      const r0 = re[j], i0 = im[j];
      const r1 = re[k], i1 = im[k];
      re[j] = c * r0 - s * r1;
      im[j] = c * i0 - s * i1;
      re[k] = s * r0 + c * r1;
      im[k] = s * i0 + c * i1;
    }
  }
}

function applyRz(re, im, q, angle, nQubits) {
  const dim = 1 << nQubits;
  const step = 1 << (nQubits - 1 - q);
  const c = Math.cos(angle * 0.5);
  const s = Math.sin(angle * 0.5);
  for (let i = 0; i < dim; i += step << 1) {
    for (let j = i; j < i + step; j++) {
      const k = j + step;
      const r0 = re[j], i0 = im[j];
      const r1 = re[k], i1 = im[k];
      // |0> -> e^{-i angle/2}|0> = (c - i s)|0>
      re[j] = c * r0 + s * i0;
      im[j] = c * i0 - s * r0;
      // |1> -> e^{+i angle/2}|1> = (c + i s)|1>
      re[k] = c * r1 - s * i1;
      im[k] = c * i1 + s * r1;
    }
  }
}

function applyPauliRot(re, im, axis, q, angle, nQubits) {
  if (axis === 0) applyRx(re, im, q, angle, nQubits);
  else if (axis === 1) applyRy(re, im, q, angle, nQubits);
  else applyRz(re, im, q, angle, nQubits);
}

function applyCZ(re, im, q0, q1, nQubits) {
  const dim = 1 << nQubits;
  const m0 = 1 << (nQubits - 1 - q0);
  const m1 = 1 << (nQubits - 1 - q1);
  const both = m0 | m1;
  for (let idx = 0; idx < dim; idx++) {
    if ((idx & both) === both) {
      re[idx] = -re[idx];
      im[idx] = -im[idx];
    }
  }
}

export function measureObservable(re, im, observable, nQubits) {
  const dim = 1 << nQubits;
  if (observable === 'global_zero') {
    // Global cost: C = 1 - |<0..0|psi>|^2 (or return fidelity <0..0|rho|0..0>)
    return 1.0 - (re[0] * re[0] + im[0] * im[0]);
  }
  if (observable === 'z0') {
    const mask0 = 1 << (nQubits - 1);
    let val = 0.0;
    for (let idx = 0; idx < dim; idx++) {
      const p = re[idx] * re[idx] + im[idx] * im[idx];
      val += (idx & mask0) ? -p : p;
    }
    return val;
  }
  if (observable === 'local_cost') {
    // Cerezo et al. local cost: C_local = 1 - (1/n) sum_q <Z_q>
    let sumZ = 0.0;
    for (let q = 0; q < nQubits; q++) {
      const mask = 1 << (nQubits - 1 - q);
      let z = 0.0;
      for (let idx = 0; idx < dim; idx++) {
        const p = re[idx] * re[idx] + im[idx] * im[idx];
        z += (idx & mask) ? -p : p;
      }
      sumZ += z;
    }
    return 1.0 - sumZ / nQubits;
  }
  // Default TFQ barren_plateaus.ipynb observable: Z_0 * Z_1
  const mask0 = 1 << (nQubits - 1);
  const mask1 = 1 << (nQubits - 2);
  let val = 0.0;
  for (let idx = 0; idx < dim; idx++) {
    const p = re[idx] * re[idx] + im[idx] * im[idx];
    const s0 = (idx & mask0) ? -1 : 1;
    const s1 = (idx & mask1) ? -1 : 1;
    val += s0 * s1 * p;
  }
  return val;
}

/**
 * Sample a McClean random QNN circuit descriptor (matches TFQ generate_random_qnn):
 *   Moment 0: Ry(pi/4) on every qubit
 *   For d in 0..depth-1: random Pauli rot (Rx/Ry/Rz) on each qubit + CZ linear ladder
 *   Symbolic theta placed at (d=0, q=0).
 */
export function buildRandomQnnOps(nQubits, depth, rng) {
  const ops = [];
  for (let q = 0; q < nQubits; q++) {
    ops.push({ type: 'ry', q, angle: Math.PI / 4, symbolic: false });
  }
  for (let d = 0; d < depth; d++) {
    for (let q = 0; q < nQubits; q++) {
      const axis = Math.floor(rng() * 3); // 0=Rx, 1=Ry, 2=Rz
      const symbolic = d === 0 && q === 0;
      const angle = symbolic ? 0.0 : rng() * 2 * Math.PI;
      ops.push({ type: 'pauli', axis, q, angle, symbolic });
    }
    for (let q = 0; q < nQubits - 1; q++) {
      ops.push({ type: 'cz', q0: q, q1: q + 1 });
    }
  }
  return ops;
}

/**
 * Build Grant et al. Identity-Block QNN (matches TFQ generate_identity_qnn):
 *   prep = Ry(pi/4)^n
 *   First block: U_0(theta) · U_0(theta_inv)^dagger
 *     - exactIdentityInit=true: theta_inv === theta (so U_0 · U_0^dagger = I identically at init!)
 *     - exactIdentityInit=false: theta_inv sampled U(0, 2pi) (TFQ Cell 8 verbatim)
 *   Remaining (totalBlocks - 1) blocks: U_k · U_k^dagger (each reduces to exact Identity).
 */
export function buildIdentityBlockQnnOps(nQubits, blockDepth, totalBlocks, rng, exactIdentityInit = true) {
  const ops = [];
  for (let q = 0; q < nQubits; q++) {
    ops.push({ type: 'ry', q, angle: Math.PI / 4, symbolic: false });
  }

  for (let b = 0; b < totalBlocks; b++) {
    const blockOps = [];
    for (let d = 0; d < blockDepth; d++) {
      for (let q = 0; q < nQubits; q++) {
        const axis = Math.floor(rng() * 3);
        const symbolic = b === 0 && d === 0 && q === 0;
        const angle = rng() * 2 * Math.PI;
        blockOps.push({ type: 'pauli', axis, q, angle, symbolic });
      }
      for (let q = 0; q < nQubits - 1; q++) {
        blockOps.push({ type: 'cz', q0: q, q1: q + 1 });
      }
    }
    // Append U_b
    for (const op of blockOps) ops.push(op);
    // Append U_b^dagger (reverse order, negated angles)
    for (let i = blockOps.length - 1; i >= 0; i--) {
      const op = blockOps[i];
      if (op.type === 'cz') {
        ops.push({ type: 'cz', q0: op.q0, q1: op.q1 });
      } else if (op.symbolic) {
        ops.push({
          type: 'pauli',
          axis: op.axis,
          q: op.q,
          angle: exactIdentityInit ? -op.angle : -(rng() * 2 * Math.PI),
          symbolic: false
        });
      } else {
        ops.push({ type: 'pauli', axis: op.axis, q: op.q, angle: -op.angle, symbolic: false });
      }
    }
  }
  return ops;
}

export function executeOps(ops, nQubits, thetaOverride = null) {
  const { re, im } = createZeroState(nQubits);
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (op.type === 'ry') {
      applyRy(re, im, op.q, op.angle, nQubits);
    } else if (op.type === 'cz') {
      applyCZ(re, im, op.q0, op.q1, nQubits);
    } else if (op.type === 'pauli') {
      const a = op.symbolic && thetaOverride !== null ? thetaOverride : op.angle;
      applyPauliRot(re, im, op.axis, op.q, a, nQubits);
    }
  }
  return { re, im };
}

function computeStats(grads) {
  const n = grads.length;
  if (n === 0) return { mean: 0, variance: 0, std: 0, maxAbs: 0 };
  let sum = 0;
  let maxAbs = 0;
  for (let i = 0; i < n; i++) {
    sum += grads[i];
    const ab = Math.abs(grads[i]);
    if (ab > maxAbs) maxAbs = ab;
  }
  const mean = sum / n;
  let vSum = 0;
  for (let i = 0; i < n; i++) {
    const d = grads[i] - mean;
    vSum += d * d;
  }
  const variance = vSum / n;
  return {
    mean,
    variance,
    std: Math.sqrt(variance),
    maxAbs
  };
}

function buildHistogram(grads, bins = 18, maxRange = 0.6) {
  const counts = new Array(bins).fill(0);
  const step = (2 * maxRange) / bins;
  for (let i = 0; i < grads.length; i++) {
    const idx = Math.floor((grads[i] + maxRange) / step);
    const clamped = Math.max(0, Math.min(bins - 1, idx));
    counts[clamped]++;
  }
  return counts.map((count, idx) => ({
    center: Number((-maxRange + (idx + 0.5) * step).toFixed(3)),
    count,
    fraction: grads.length ? Number((count / grads.length).toFixed(4)) : 0
  }));
}

/**
 * Evaluate exact identity check for U · U^dagger:
 * Returns max deviation from Ry(pi/4)^n statevector (should be < 1e-13).
 */
export function verifyIdentityBlockExactness(nQubits = 4, blockDepth = 3, seed = 42) {
  const rng = createSeededRng(seed);
  const ops = buildIdentityBlockQnnOps(nQubits, blockDepth, 2, rng, true);
  // Extract theta of symbolic gate so U0 and U0^dagger cancel identically
  const symOp = ops.find(o => o.symbolic);
  const state = executeOps(ops, nQubits, symOp ? symOp.angle : 0);
  const ref = createZeroState(nQubits);
  for (let q = 0; q < nQubits; q++) applyRy(ref.re, ref.im, q, Math.PI / 4, nQubits);
  let maxErr = 0;
  for (let i = 0; i < state.re.length; i++) {
    const er = state.re[i] - ref.re[i];
    const ei = state.im[i] - ref.im[i];
    const d = Math.hypot(er, ei);
    if (d > maxErr) maxErr = d;
  }
  return { maxStateError: maxErr, exact: maxErr < 1e-12 };
}

/**
 * Full barren plateau scaling experiment matching barren_plateaus.ipynb:
 *   Sweeps qubit counts [2, 4, 6, 8] (or up to 10 when trials kept compact).
 *   Computes exact parameter-shift gradients d<O>/d(theta) with shift = pi/2.
 */
export function runTfqBarrenPlateaus({
  maxQubits = 8,
  depth = 14,
  blockDepth = 4,
  totalBlocks = 3,
  trials = 40,
  observable = 'zz', // 'zz' | 'z0' | 'local_cost' | 'global_zero'
  mode = 'compare', // 'compare' | 'random' | 'identity'
  exactIdentityInit = true,
  seed = 2026
} = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const qMax = Math.max(2, Math.min(10, maxQubits));
  const qubitList = [2, 4, 6, 8, 10].filter(q => q <= qMax);
  // Keep browser execution snappy even at 10 qubits
  const effectiveTrials = (q) => (q >= 10 ? Math.min(trials, 14) : q >= 8 ? Math.min(trials, 28) : trials);
  const shift = Math.PI / 2;

  const scaling = [];
  let histRandom = [];
  let histIdentity = [];
  let sampleRandomCircuit = null;
  let sampleIdentityCircuit = null;

  for (const n of qubitList) {
    const nTrials = effectiveTrials(n);
    const rng = createSeededRng(seed + n * 97);
    const gradsRandom = [];
    const gradsIdentity = [];

    for (let t = 0; t < nTrials; t++) {
      if (mode === 'compare' || mode === 'random') {
        const opsR = buildRandomQnnOps(n, depth, rng);
        const theta0 = rng() * 2 * Math.PI;
        if (n === qubitList[qubitList.length - 1] && t === 0) {
          sampleRandomCircuit = {
            qubits: n,
            depth,
            gates: opsR.slice(0, Math.min(opsR.length, 32))
          };
        }
        const sP = executeOps(opsR, n, theta0 + shift);
        const sM = executeOps(opsR, n, theta0 - shift);
        const gR = 0.5 * (measureObservable(sP.re, sP.im, observable, n) - measureObservable(sM.re, sM.im, observable, n));
        gradsRandom.push(gR);
      }

      if (mode === 'compare' || mode === 'identity') {
        const opsI = buildIdentityBlockQnnOps(n, blockDepth, totalBlocks, rng, exactIdentityInit);
        const symOp = opsI.find(o => o.symbolic);
        const theta0 = exactIdentityInit && symOp ? symOp.angle : rng() * 2 * Math.PI;
        if (n === qubitList[qubitList.length - 1] && t === 0) {
          sampleIdentityCircuit = {
            qubits: n,
            blockDepth,
            totalBlocks,
            gates: opsI.slice(0, Math.min(opsI.length, 40))
          };
        }
        const sP = executeOps(opsI, n, theta0 + shift);
        const sM = executeOps(opsI, n, theta0 - shift);
        const gI = 0.5 * (measureObservable(sP.re, sP.im, observable, n) - measureObservable(sM.re, sM.im, observable, n));
        gradsIdentity.push(gI);
      }
    }

    const rStats = computeStats(gradsRandom);
    const iStats = computeStats(gradsIdentity);

    // Save histogram at the largest evaluated qubit count
    if (n === qubitList[qubitList.length - 1]) {
      histRandom = buildHistogram(gradsRandom, 18, 0.55);
      histIdentity = buildHistogram(gradsIdentity, 18, 0.55);
    }

    scaling.push({
      qubits: n,
      hilbertDim: 1 << n,
      trials: nTrials,
      randomVariance: rStats.variance,
      randomStd: rStats.std,
      randomMean: rStats.mean,
      randomMaxAbs: rStats.maxAbs,
      identityVariance: iStats.variance,
      identityStd: iStats.std,
      identityMean: iStats.mean,
      identityMaxAbs: iStats.maxAbs,
      varianceRatio: (rStats.variance > 1e-15 && mode === 'compare')
        ? Number((iStats.variance / rStats.variance).toFixed(2))
        : null,
      stdRatio: (rStats.std > 1e-15 && mode === 'compare')
        ? Number((iStats.std / rStats.std).toFixed(2))
        : null,
      theoryExpBound: Number((0.5 / Math.pow(2, n)).toExponential(3))
    });
  }

  // Fit log2(variance) slope wrt n_qubits for Random QNN
  let fittedSlopeRandom = 0;
  if (scaling.length >= 2 && (mode === 'compare' || mode === 'random')) {
    const xs = scaling.map(r => r.qubits);
    const ys = scaling.map(r => Math.log2(Math.max(1e-14, r.randomVariance)));
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    const num = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0);
    const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
    fittedSlopeRandom = den > 0 ? Number((num / den).toFixed(3)) : 0;
  }

  let fittedSlopeIdentity = 0;
  if (scaling.length >= 2 && (mode === 'compare' || mode === 'identity')) {
    const xs = scaling.map(r => r.qubits);
    const ys = scaling.map(r => Math.log2(Math.max(1e-14, r.identityVariance)));
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    const num = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0);
    const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
    fittedSlopeIdentity = den > 0 ? Number((num / den).toFixed(3)) : 0;
  }

  const runtimeMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) * 10) / 10;

  return {
    scaling,
    histRandom,
    histIdentity,
    fittedSlopeRandom,
    fittedSlopeIdentity,
    sampleRandomCircuit,
    sampleIdentityCircuit,
    identityCheck: verifyIdentityBlockExactness(Math.min(4, qMax), Math.min(3, blockDepth), seed),
    config: { maxQubits: qMax, depth, blockDepth, totalBlocks, trials, observable, mode, exactIdentityInit },
    notebookBugNote: 'TFQ barren_plateaus.ipynb Cell 6 names tf.math.reduce_std(grads, axis=0) as "grad_var" (standard deviation σ ∝ 2^(−n/2), not variance σ² ∝ 2^(−n)). Both are reported here.',
    runtimeMs
  };
}
