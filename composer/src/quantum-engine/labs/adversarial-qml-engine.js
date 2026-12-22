/**
 * Adversarial Attacks & Robustness for Quantum Machine Learning (FGSM / PGD / Defense)
 * Reference: PennyLane Demo `tutorial_adversarial_attacks_QML.ipynb` &
 *            Wendlinger, Tscharke & Debus, "A Comparative Analysis of Adversarial Robustness
 *            for Quantum and Classical Machine Learning Models"
 *
 * Implements:
 *   1. PlusMinus 4-Class 16x16 Grayscale Dataset ({-, +, |-, -|})
 *   2. StronglyEntanglingLayers Data-Reuploading QML Classifier (weights * x + bias, Rot + cyclic CNOT)
 *   3. Single-Pass Multi-Observable Reverse-Mode Adjoint (exact dL/dw, dL/db, AND dL/dx!)
 *   4. Classical 256->16->4 MLP Baseline for QML vs Classical Robustness Comparison
 *   5. White-Box FGSM & PGD (L_inf) Attacks + Perturbation Heatmaps
 *   6. Fixed Adversarial Retraining (fixes notebook Cell 190 gen_batches bug!) + Lipschitz Regularization
 *   7. Epsilon Sweep Robustness Curve (eps in [0, 0.18])
 */

export const PLUS_MINUS_CLASSES = [
  { id: 0, symbol: '−', name: 'Minus (−)' },
  { id: 1, symbol: '+', name: 'Plus (+)' },
  { id: 2, symbol: '⊢', name: 'Right-Tack (⊢)' },
  { id: 3, symbol: '⊣', name: 'Left-Tack (⊣)' }
];

function createRng(seed = 1337) {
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
 * Generates deterministic 16x16 PlusMinus grayscale images in [0, 1] across the 4 symbol classes.
 */
export function generatePlusMinusDataset(nTrain = 48, nTest = 24, seed = 1337) {
  const rng = createRng(seed);
  const N = 16;

  const makeSample = (cls) => {
    const img = Array.from({ length: N }, () => new Float64Array(N));
    const cx = 7.5 + (rng() * 2 - 1) * 1.5;
    const cy = 7.5 + (rng() * 2 - 1) * 1.5;
    const arm = 3.6 + rng() * 1.6;
    const thick = 0.92 + rng() * 0.42;
    const invT2 = 1 / (thick * thick);

    const drawH = (y0, x0, x1) => {
      const lo = Math.min(x0, x1);
      const hi = Math.max(x0, x1);
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const tx = Math.max(lo, Math.min(hi, c));
          const d2 = (c - tx) ** 2 + (r - y0) ** 2;
          const v = Math.exp(-d2 * invT2);
          if (v > img[r][c]) img[r][c] = v;
        }
      }
    };

    const drawV = (x0, y0, y1) => {
      const lo = Math.min(y0, y1);
      const hi = Math.max(y0, y1);
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const ty = Math.max(lo, Math.min(hi, r));
          const d2 = (c - x0) ** 2 + (r - ty) ** 2;
          const v = Math.exp(-d2 * invT2);
          if (v > img[r][c]) img[r][c] = v;
        }
      }
    };

    if (cls === 0) {
      drawH(cy, cx - arm, cx + arm);
    } else if (cls === 1) {
      drawH(cy, cx - arm, cx + arm);
      drawV(cx, cy - arm, cy + arm);
    } else if (cls === 2) {
      const stemX = cx - arm * 0.45;
      drawV(stemX, cy - arm, cy + arm);
      drawH(cy, stemX, stemX + arm * 1.35);
    } else {
      const stemX = cx + arm * 0.45;
      drawV(stemX, cy - arm, cy + arm);
      drawH(cy, stemX - arm * 1.35, stemX);
    }

    const flat = new Float64Array(N * N);
    const grid = Array.from({ length: N }, () => new Array(N));
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const val = Math.max(0, Math.min(1, img[r][c] + gaussianRand(rng) * 0.03));
        flat[r * N + c] = val;
        grid[r][c] = Number(val.toFixed(4));
      }
    }
    return { flat, grid };
  };

  const buildSplit = (count) => {
    const items = [];
    for (let i = 0; i < count; i++) {
      const cls = i % 4;
      const { flat, grid } = makeSample(cls);
      items.push({ flat, grid, label: cls });
    }
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return {
      X: items.map(it => it.flat),
      grids: items.map(it => it.grid),
      y: items.map(it => it.label)
    };
  };

  return {
    train: buildSplit(nTrain),
    test: buildSplit(nTest)
  };
}

// ─── Typed-Array Complex Statevector + Single-Pass Adjoint (dL/dw, dL/db, dL/dx) ───

function applyRzInplace(re, im, q, angle, nQubits) {
  const dim = 1 << nQubits;
  const step = 1 << (nQubits - 1 - q);
  const c = Math.cos(angle * 0.5);
  const s = Math.sin(angle * 0.5);
  for (let i = 0; i < dim; i += step << 1) {
    for (let j = i; j < i + step; j++) {
      const k = j + step;
      const r0 = re[j], i0 = im[j];
      const r1 = re[k], i1 = im[k];
      re[j] = c * r0 + s * i0;
      im[j] = c * i0 - s * r0;
      re[k] = c * r1 - s * i1;
      im[k] = c * i1 + s * r1;
    }
  }
}

function applyRyInplace(re, im, q, angle, nQubits) {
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

function applyCnotInplace(re, im, ctrl, targ, nQubits) {
  if (ctrl === targ) return;
  const dim = 1 << nQubits;
  const cMask = 1 << (nQubits - 1 - ctrl);
  const tMask = 1 << (nQubits - 1 - targ);
  for (let idx = 0; idx < dim; idx++) {
    if ((idx & cMask) !== 0 && (idx & tMask) === 0) {
      const j = idx | tMask;
      const tr = re[idx], ti = im[idx];
      re[idx] = re[j];
      im[idx] = im[j];
      re[j] = tr;
      im[j] = ti;
    }
  }
}

function selForwardLogits(xFlat, weights, bias, nQubits, nLayers) {
  const dim = 1 << nQubits;
  const re = new Float64Array(dim);
  const im = new Float64Array(dim);
  re[0] = 1.0;
  const dIn = xFlat.length;

  let slot = 0;
  for (let l = 0; l < nLayers; l++) {
    for (let q = 0; q < nQubits; q++) {
      const idx0 = slot % dIn;
      const idx1 = (slot + 1) % dIn;
      const idx2 = (slot + 2) % dIn;
      const a0 = weights[slot] * xFlat[idx0] + bias[slot];
      const a1 = weights[slot + 1] * xFlat[idx1] + bias[slot + 1];
      const a2 = weights[slot + 2] * xFlat[idx2] + bias[slot + 2];
      slot += 3;
      applyRzInplace(re, im, q, a0, nQubits);
      applyRyInplace(re, im, q, a1, nQubits);
      applyRzInplace(re, im, q, a2, nQubits);
    }
    const r = nQubits > 1 ? (l % (nQubits - 1)) + 1 : 1;
    for (let q = 0; q < nQubits; q++) {
      const targ = (q + r) % nQubits;
      if (targ !== q) applyCnotInplace(re, im, q, targ, nQubits);
    }
  }

  const logits = new Float64Array(4);
  for (let k = 0; k < 4; k++) {
    const mask = 1 << (nQubits - 1 - k);
    let expZ = 0;
    for (let idx = 0; idx < dim; idx++) {
      const p = re[idx] * re[idx] + im[idx] * im[idx];
      expZ += (idx & mask) === 0 ? p : -p;
    }
    logits[k] = expZ;
  }
  return { re, im, logits };
}

function softmax4(logits) {
  let mx = logits[0];
  for (let k = 1; k < 4; k++) if (logits[k] > mx) mx = logits[k];
  const ex = new Float64Array(4);
  let sum = 0;
  for (let k = 0; k < 4; k++) {
    ex[k] = Math.exp(logits[k] - mx);
    sum += ex[k];
  }
  const sm = new Float64Array(4);
  for (let k = 0; k < 4; k++) sm[k] = ex[k] / sum;
  return sm;
}

/**
 * Single-pass forward + reverse-mode adjoint sweep computing:
 *   - CrossEntropy loss & logits
 *   - gradW, gradB (same length as weights/bias)
 *   - gradX (length 256) for FGSM / PGD adversarial attacks
 */
export function selLossAndGrads(xFlat, yTrue, weights, bias, nQubits, nLayers) {
  const { re, im, logits } = selForwardLogits(xFlat, weights, bias, nQubits, nLayers);
  const sm = softmax4(logits);
  const loss = -Math.log(Math.max(1e-12, sm[yTrue]));

  const dLdz = new Float64Array(4);
  for (let k = 0; k < 4; k++) dLdz[k] = sm[k] - (k === yTrue ? 1.0 : 0.0);

  const dim = 1 << nQubits;
  const lamRe = new Float64Array(dim);
  const lamIm = new Float64Array(dim);
  const masks = [0, 1, 2, 3].map(k => 1 << (nQubits - 1 - k));
  for (let idx = 0; idx < dim; idx++) {
    let coeff = 0;
    for (let k = 0; k < 4; k++) {
      coeff += ((idx & masks[k]) === 0 ? 1 : -1) * dLdz[k];
    }
    lamRe[idx] = coeff * re[idx];
    lamIm[idx] = coeff * im[idx];
  }

  const dIn = xFlat.length;
  const gradW = new Float64Array(weights.length);
  const gradB = new Float64Array(bias.length);
  const gradX = new Float64Array(dIn);

  const rzGrad = (q) => {
    const step = 1 << (nQubits - 1 - q);
    let dRe = 0;
    for (let i = 0; i < dim; i += step << 1) {
      for (let j = i; j < i + step; j++) {
        const k = j + step;
        dRe += 0.5 * (lamRe[j] * im[j] - lamIm[j] * re[j]);
        dRe -= 0.5 * (lamRe[k] * im[k] - lamIm[k] * re[k]);
      }
    }
    return 2.0 * dRe;
  };

  const ryGrad = (q) => {
    const step = 1 << (nQubits - 1 - q);
    let dRe = 0;
    for (let i = 0; i < dim; i += step << 1) {
      for (let j = i; j < i + step; j++) {
        const k = j + step;
        dRe += 0.5 * (-lamRe[j] * re[k] - lamIm[j] * im[k]);
        dRe += 0.5 * (lamRe[k] * re[j] + lamIm[k] * im[j]);
      }
    }
    return 2.0 * dRe;
  };

  for (let l = nLayers - 1; l >= 0; l--) {
    const r = nQubits > 1 ? (l % (nQubits - 1)) + 1 : 1;
    for (let q = nQubits - 1; q >= 0; q--) {
      const targ = (q + r) % nQubits;
      if (targ !== q) {
        applyCnotInplace(re, im, q, targ, nQubits);
        applyCnotInplace(lamRe, lamIm, q, targ, nQubits);
      }
    }

    for (let q = nQubits - 1; q >= 0; q--) {
      const slot = (l * nQubits + q) * 3;
      const idx0 = slot % dIn;
      const idx1 = (slot + 1) % dIn;
      const idx2 = (slot + 2) % dIn;
      const a0 = weights[slot] * xFlat[idx0] + bias[slot];
      const a1 = weights[slot + 1] * xFlat[idx1] + bias[slot + 1];
      const a2 = weights[slot + 2] * xFlat[idx2] + bias[slot + 2];

      const g2 = rzGrad(q);
      applyRzInplace(re, im, q, -a2, nQubits);
      applyRzInplace(lamRe, lamIm, q, -a2, nQubits);

      const g1 = ryGrad(q);
      applyRyInplace(re, im, q, -a1, nQubits);
      applyRyInplace(lamRe, lamIm, q, -a1, nQubits);

      const g0 = rzGrad(q);
      applyRzInplace(re, im, q, -a0, nQubits);
      applyRzInplace(lamRe, lamIm, q, -a0, nQubits);

      gradW[slot] = g0 * xFlat[idx0];
      gradW[slot + 1] = g1 * xFlat[idx1];
      gradW[slot + 2] = g2 * xFlat[idx2];
      gradB[slot] = g0;
      gradB[slot + 1] = g1;
      gradB[slot + 2] = g2;
      gradX[idx0] += g0 * weights[slot];
      gradX[idx1] += g1 * weights[slot + 1];
      gradX[idx2] += g2 * weights[slot + 2];
    }
  }

  return { loss, logits, gradW, gradB, gradX };
}

function generateAdvPerturbationsQml(XArr, yArr, weights, bias, nQubits, nLayers, epsilon, alpha, pgdIters, attackType) {
  if (epsilon <= 0) return XArr.map(x => new Float64Array(x.length));
  const steps = attackType === 'fgsm' ? 1 : Math.max(1, pgdIters);
  const stepAlpha = attackType === 'fgsm' ? epsilon : alpha;
  const deltas = new Array(XArr.length);

  for (let i = 0; i < XArr.length; i++) {
    const x0 = XArr[i];
    const d = new Float64Array(x0.length);
    const xAdv = new Float64Array(x0.length);
    for (let s = 0; s < steps; s++) {
      for (let p = 0; p < x0.length; p++) xAdv[p] = Math.max(0, Math.min(1, x0[p] + d[p]));
      const { gradX } = selLossAndGrads(xAdv, yArr[i], weights, bias, nQubits, nLayers);
      for (let p = 0; p < x0.length; p++) {
        const sign = gradX[p] > 0 ? 1 : gradX[p] < 0 ? -1 : 0;
        const cand = Math.max(-epsilon, Math.min(epsilon, d[p] + stepAlpha * sign));
        d[p] = Math.max(0, Math.min(1, x0[p] + cand)) - x0[p];
      }
    }
    deltas[i] = d;
  }
  return deltas;
}

// ─── Classical MLP Baseline (256 -> 16 -> 4) ──────────────────────────────────

function trainClassicalMlp(XArr, yArr, seed = 1337) {
  const rng = createRng(seed + 51);
  const H = 16;
  const D = 256;
  const W1 = Float64Array.from({ length: D * H }, () => gaussianRand(rng) * 0.14);
  const b1 = new Float64Array(H);
  const W2 = Float64Array.from({ length: H * 4 }, () => gaussianRand(rng) * 0.2);
  const b2 = new Float64Array(4);

  const lr = 0.03;
  const mw1 = new Float64Array(W1.length), vw1 = new Float64Array(W1.length);
  const mb1 = new Float64Array(H), vb1 = new Float64Array(H);
  const mw2 = new Float64Array(W2.length), vw2 = new Float64Array(W2.length);
  const mb2 = new Float64Array(4), vb2 = new Float64Array(4);

  for (let ep = 1; ep <= 24; ep++) {
    const gW1 = new Float64Array(W1.length);
    const gb1 = new Float64Array(H);
    const gW2 = new Float64Array(W2.length);
    const gb2 = new Float64Array(4);

    for (let i = 0; i < XArr.length; i++) {
      const x = XArr[i];
      const z1 = new Float64Array(H);
      const h1 = new Float64Array(H);
      for (let h = 0; h < H; h++) {
        let sum = b1[h];
        for (let d = 0; d < D; d++) sum += x[d] * W1[d * H + h];
        z1[h] = sum;
        h1[h] = sum > 0 ? sum : 0;
      }
      const lg = new Float64Array(4);
      for (let k = 0; k < 4; k++) {
        let sum = b2[k];
        for (let h = 0; h < H; h++) sum += h1[h] * W2[h * 4 + k];
        lg[k] = sum;
      }
      const sm = softmax4(lg);
      const dlog = new Float64Array(4);
      for (let k = 0; k < 4; k++) dlog[k] = sm[k] - (k === yArr[i] ? 1 : 0);

      for (let k = 0; k < 4; k++) {
        gb2[k] += dlog[k];
        for (let h = 0; h < H; h++) gW2[h * 4 + k] += h1[h] * dlog[k];
      }
      for (let h = 0; h < H; h++) {
        if (z1[h] <= 0) continue;
        let dh = 0;
        for (let k = 0; k < 4; k++) dh += dlog[k] * W2[h * 4 + k];
        gb1[h] += dh;
        for (let d = 0; d < D; d++) gW1[d * H + h] += x[d] * dh;
      }
    }

    const invN = 1 / XArr.length;
    const adamUpd = (p, g, m, v) => {
      for (let idx = 0; idx < p.length; idx++) {
        const gi = g[idx] * invN;
        m[idx] = 0.9 * m[idx] + 0.1 * gi;
        v[idx] = 0.999 * v[idx] + 0.001 * gi * gi;
        p[idx] -= (lr * (m[idx] / (1 - Math.pow(0.9, ep)))) / (Math.sqrt(v[idx] / (1 - Math.pow(0.999, ep))) + 1e-8);
      }
    };
    adamUpd(W1, gW1, mw1, vw1);
    adamUpd(b1, gb1, mb1, vb1);
    adamUpd(W2, gW2, mw2, vw2);
    adamUpd(b2, gb2, mb2, vb2);
  }
  return { W1, b1, W2, b2, H, D };
}

function evalAndAttackMlp(mlp, XArr, yArr, epsilon, alpha, pgdIters, attackType) {
  const { W1, b1, W2, b2, H, D } = mlp;
  const forward = (x) => {
    const z1 = new Float64Array(H);
    const h1 = new Float64Array(H);
    for (let h = 0; h < H; h++) {
      let s = b1[h];
      for (let d = 0; d < D; d++) s += x[d] * W1[d * H + h];
      z1[h] = s;
      h1[h] = s > 0 ? s : 0;
    }
    const lg = new Float64Array(4);
    for (let k = 0; k < 4; k++) {
      let s = b2[k];
      for (let h = 0; h < H; h++) s += h1[h] * W2[h * 4 + k];
      lg[k] = s;
    }
    return { z1, lg };
  };

  let benignHits = 0;
  for (let i = 0; i < XArr.length; i++) {
    const { lg } = forward(XArr[i]);
    let best = 0;
    for (let k = 1; k < 4; k++) if (lg[k] > lg[best]) best = k;
    if (best === yArr[i]) benignHits++;
  }

  const steps = epsilon <= 0 ? 0 : attackType === 'fgsm' ? 1 : Math.max(1, pgdIters);
  const stepAlpha = attackType === 'fgsm' ? epsilon : alpha;
  let advHits = 0;

  for (let i = 0; i < XArr.length; i++) {
    const x0 = XArr[i];
    const d = new Float64Array(D);
    const xAdv = new Float64Array(x0);
    for (let s = 0; s < steps; s++) {
      for (let p = 0; p < D; p++) xAdv[p] = Math.max(0, Math.min(1, x0[p] + d[p]));
      const { z1, lg } = forward(xAdv);
      const sm = softmax4(lg);
      const dlog = [0, 1, 2, 3].map(k => sm[k] - (k === yArr[i] ? 1 : 0));
      const dh1 = new Float64Array(H);
      for (let h = 0; h < H; h++) {
        if (z1[h] <= 0) continue;
        let sum = 0;
        for (let k = 0; k < 4; k++) sum += dlog[k] * W2[h * 4 + k];
        dh1[h] = sum;
      }
      for (let p = 0; p < D; p++) {
        let gx = 0;
        for (let h = 0; h < H; h++) gx += dh1[h] * W1[p * H + h];
        const sign = gx > 0 ? 1 : gx < 0 ? -1 : 0;
        const cand = Math.max(-epsilon, Math.min(epsilon, d[p] + stepAlpha * sign));
        d[p] = Math.max(0, Math.min(1, x0[p] + cand)) - x0[p];
      }
    }
    for (let p = 0; p < D; p++) xAdv[p] = Math.max(0, Math.min(1, x0[p] + d[p]));
    const { lg } = forward(xAdv);
    let best = 0;
    for (let k = 1; k < 4; k++) if (lg[k] > lg[best]) best = k;
    if (best === yArr[i]) advHits++;
  }

  return {
    benignAcc: Number(((benignHits / XArr.length) * 100).toFixed(1)),
    advAcc: Number(((advHits / XArr.length) * 100).toFixed(1))
  };
}

function flatToGrid16(flat) {
  const g = [];
  for (let r = 0; r < 16; r++) {
    const row = [];
    for (let c = 0; c < 16; c++) row.push(Number(flat[r * 16 + c].toFixed(4)));
    g.push(row);
  }
  return g;
}

/**
 * Full Adversarial QML Benchmark in Browser:
 *   1. Trains StronglyEntanglingLayers PlusMinus classifier
 *   2. Evaluates white-box FGSM/PGD attack
 *   3. Runs Fixed Adversarial Retraining + optional Lipschitz Regularization
 *   4. Computes Classical MLP comparison & Epsilon Robustness Sweep
 */
export function runAdversarialQmlExperiment({
  numQubits = 6,
  numLayers = 10,
  epochs = 6,
  retrainEpochs = 3,
  batchSize = 12,
  lr = 0.09,
  attackType = 'pgd',
  epsilon = 0.12,
  alpha = 0.03,
  pgdIters = 6,
  lipschitzLambda = 0.002,
  seed = 1337
} = {}) {
  const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const ds = generatePlusMinusDataset(48, 24, seed);
  const XTr = ds.train.X;
  const yTr = ds.train.y;
  const XTe = ds.test.X;
  const yTe = ds.test.y;

  const totalSlots = numLayers * numQubits * 3;
  const rng = createRng(seed);
  const weights = Float64Array.from({ length: totalSlots }, () => 0.1 * rng());
  const bias = Float64Array.from({ length: totalSlots }, () => 0.1 * rng());
  const mw = new Float64Array(totalSlots), vw = new Float64Array(totalSlots);
  const mb = new Float64Array(totalSlots), vb = new Float64Array(totalSlots);
  let stepCnt = 0;

  const evalQml = (XArr, yArr) => {
    let lossSum = 0;
    let hits = 0;
    const preds = [];
    for (let i = 0; i < XArr.length; i++) {
      const { logits } = selForwardLogits(XArr[i], weights, bias, numQubits, numLayers);
      const sm = softmax4(logits);
      lossSum += -Math.log(Math.max(1e-12, sm[yArr[i]]));
      let best = 0;
      for (let k = 1; k < 4; k++) if (logits[k] > logits[best]) best = k;
      if (best === yArr[i]) hits++;
      preds.push(best);
    }
    return {
      loss: Number((lossSum / XArr.length).toFixed(4)),
      acc: Number(((hits / XArr.length) * 100).toFixed(1)),
      preds
    };
  };

  const trainEpochs = (XData, yData, nEp, phase) => {
    const hist = [];
    for (let ep = 1; ep <= nEp; ep++) {
      const perm = Array.from({ length: XData.length }, (_, i) => i);
      for (let i = perm.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [perm[i], perm[j]] = [perm[j], perm[i]];
      }
      for (let start = 0; start < perm.length; start += batchSize) {
        const slice = perm.slice(start, start + batchSize);
        const gwAcc = new Float64Array(totalSlots);
        const gbAcc = new Float64Array(totalSlots);
        for (let bi = 0; bi < slice.length; bi++) {
          const idx = slice[bi];
          const { gradW, gradB } = selLossAndGrads(XData[idx], yData[idx], weights, bias, numQubits, numLayers);
          for (let p = 0; p < totalSlots; p++) {
            gwAcc[p] += gradW[p];
            gbAcc[p] += gradB[p];
          }
        }
        stepCnt++;
        const invB = 1 / slice.length;
        const b1Corr = 1 - Math.pow(0.9, stepCnt);
        const b2Corr = 1 - Math.pow(0.999, stepCnt);
        for (let p = 0; p < totalSlots; p++) {
          const gw = gwAcc[p] * invB + 2 * lipschitzLambda * weights[p];
          const gb = gbAcc[p] * invB;
          mw[p] = 0.9 * mw[p] + 0.1 * gw;
          vw[p] = 0.999 * vw[p] + 0.001 * gw * gw;
          mb[p] = 0.9 * mb[p] + 0.1 * gb;
          vb[p] = 0.999 * vb[p] + 0.001 * gb * gb;
          weights[p] -= (lr * (mw[p] / b1Corr)) / (Math.sqrt(vw[p] / b2Corr) + 1e-8);
          bias[p] -= (lr * (mb[p] / b1Corr)) / (Math.sqrt(vb[p] / b2Corr) + 1e-8);
        }
      }
      const trEval = evalQml(XTr, yTr);
      const teEval = evalQml(XTe, yTe);
      hist.push({
        phase,
        epoch: ep,
        trainLoss: trEval.loss,
        valLoss: teEval.loss,
        trainAcc: trEval.acc,
        valAcc: teEval.acc
      });
    }
    return hist;
  };

  // 1. Clean QML Training
  const trainHist = trainEpochs(XTr, yTr, epochs, 'clean');
  const benignEval = evalQml(XTe, yTe);

  // Snapshot clean model params for epsilon sweep comparison
  const cleanWeights = new Float64Array(weights);
  const cleanBias = new Float64Array(bias);

  // 2. Attack Clean QML Model
  const deltasTe = generateAdvPerturbationsQml(XTe, yTe, weights, bias, numQubits, numLayers, epsilon, alpha, pgdIters, attackType);
  const XTeAdv = XTe.map((x, i) => Float64Array.from(x, (v, p) => Math.max(0, Math.min(1, v + deltasTe[i][p]))));
  const advBeforeEval = evalQml(XTeAdv, yTe);

  // 3. Adversarial Retraining (Fixed: shuffles & trains over XTr union adv_dataset!)
  const nAug = Math.min(16, XTr.length);
  const deltasTr = generateAdvPerturbationsQml(XTr.slice(0, nAug), yTr.slice(0, nAug), weights, bias, numQubits, numLayers, epsilon, alpha, pgdIters, attackType);
  const XRetrain = [...XTr, ...XTr.slice(0, nAug).map((x, i) => Float64Array.from(x, (v, p) => Math.max(0, Math.min(1, v + deltasTr[i][p]))))];
  const yRetrain = [...yTr, ...yTr.slice(0, nAug)];
  const retrainHist = trainEpochs(XRetrain, yRetrain, retrainEpochs, 'adv_retrain');

  const benignAfterEval = evalQml(XTe, yTe);
  const advTransferEval = evalQml(XTeAdv, yTe);
  const deltasTeFresh = generateAdvPerturbationsQml(XTe, yTe, weights, bias, numQubits, numLayers, epsilon, alpha, pgdIters, attackType);
  const XTeAdvFresh = XTe.map((x, i) => Float64Array.from(x, (v, p) => Math.max(0, Math.min(1, v + deltasTeFresh[i][p]))));
  const advFreshEval = evalQml(XTeAdvFresh, yTe);

  // 4. Classical MLP Baseline + Epsilon Sweep
  const mlp = trainClassicalMlp(XTr, yTr, seed);
  const mlpRes = evalAndAttackMlp(mlp, XTe, yTe, epsilon, alpha, pgdIters, attackType);

  const sweepEpsilons = [0.0, 0.04, 0.08, 0.12, 0.16];
  const epsilonSweep = sweepEpsilons.map(epsVal => {
    const evalSubsetX = XTe.slice(0, 12);
    const evalSubsetY = yTe.slice(0, 12);
    const dClean = generateAdvPerturbationsQml(evalSubsetX, evalSubsetY, cleanWeights, cleanBias, numQubits, numLayers, epsVal, epsVal / 4, 4, attackType);
    const xCleanAdv = evalSubsetX.map((x, i) => Float64Array.from(x, (v, p) => Math.max(0, Math.min(1, v + dClean[i][p]))));
    let cleanHits = 0;
    for (let i = 0; i < xCleanAdv.length; i++) {
      const { logits } = selForwardLogits(xCleanAdv[i], cleanWeights, cleanBias, numQubits, numLayers);
      let best = 0;
      for (let k = 1; k < 4; k++) if (logits[k] > logits[best]) best = k;
      if (best === evalSubsetY[i]) cleanHits++;
    }

    const dDef = generateAdvPerturbationsQml(evalSubsetX, evalSubsetY, weights, bias, numQubits, numLayers, epsVal, epsVal / 4, 4, attackType);
    const xDefAdv = evalSubsetX.map((x, i) => Float64Array.from(x, (v, p) => Math.max(0, Math.min(1, v + dDef[i][p]))));
    const defEval = evalQml(xDefAdv, evalSubsetY);
    const mlpSw = evalAndAttackMlp(mlp, evalSubsetX, evalSubsetY, epsVal, epsVal / 4, 4, attackType);

    return {
      epsilon: epsVal,
      cleanQmlAcc: Number(((cleanHits / evalSubsetX.length) * 100).toFixed(1)),
      defendedQmlAcc: defEval.acc,
      classicalMlpAcc: mlpSw.advAcc
    };
  });

  // 5. Visual sample showcase (1 per PlusMinus class)
  const visualSamples = [0, 1, 2, 3].map(clsId => {
    const idx = Math.max(0, yTe.indexOf(clsId));
    return {
      classId: clsId,
      symbol: PLUS_MINUS_CLASSES[clsId].symbol,
      name: PLUS_MINUS_CLASSES[clsId].name,
      cleanImage: flatToGrid16(XTe[idx]),
      perturbation: flatToGrid16(deltasTe[idx]),
      advImage: flatToGrid16(XTeAdv[idx]),
      benignPred: benignEval.preds[idx],
      advPredBefore: advBeforeEval.preds[idx],
      advPredAfter: advTransferEval.preds[idx]
    };
  });

  let wNormSq = 0;
  for (let i = 0; i < weights.length; i++) wNormSq += weights[i] * weights[i];
  const tEnd = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    source: 'browser_adversarial_sel',
    numQubits,
    numLayers,
    numParams: totalSlots * 2,
    attackType,
    epsilon,
    lipschitzLambda,
    qmlBenignAcc: benignEval.acc,
    qmlAdvAccBefore: advBeforeEval.acc,
    qmlBenignAccAfter: benignAfterEval.acc,
    qmlAdvAccTransfer: advTransferEval.acc,
    qmlAdvAccFresh: advFreshEval.acc,
    classicalMlpBenignAcc: mlpRes.benignAcc,
    classicalMlpAdvAcc: mlpRes.advAcc,
    weightL2Norm: Number(Math.sqrt(wNormSq).toFixed(3)),
    history: [...trainHist, ...retrainHist],
    epsilonSweep,
    visualSamples,
    runtimeMs: Number((tEnd - tStart).toFixed(1))
  };
}
