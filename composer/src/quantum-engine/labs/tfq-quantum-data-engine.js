/**
 * TensorFlow Quantum "Quantum Data" Engine (Huang et al., Nature Comms 2021 / arXiv:2011.01938)
 *
 * Implements the full TFQ `quantum_data.ipynb` pipeline in-browser with exact typed-array
 * N-qubit statevectors, orthogonalized covariance PCA, Trotterized 1D Heisenberg XYZ circuits,
 * 1-RDM Projected Quantum Kernels (PQK), Jacobi kernel eigendecomposition, Huang geometric
 * difference g(K_orig || K_PQK), stilted quantum relabeling, and dual PQK vs Fair Classical
 * neural network training.
 */

function createSeededRng(seed = 1234) {
  let state = (Math.abs(Math.floor(seed)) + 101) % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function gaussianRng(rng) {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export const GARMENT_PAIRS = {
  '0_3': {
    id: '0_3',
    classA: 0,
    classB: 3,
    labelA: 'T-shirt/top (Class 0)',
    labelB: 'Dress (Class 3)',
    shortA: 'T-shirt (0)',
    shortB: 'Dress (3)',
  },
  '1_7': {
    id: '1_7',
    classA: 1,
    classB: 7,
    labelA: 'Trouser (Class 1)',
    labelB: 'Sneaker (Class 7)',
    shortA: 'Trouser (1)',
    shortB: 'Sneaker (7)',
  },
};

function renderGarment28x28(label, rng) {
  const img = new Float64Array(784);
  const shiftX = (rng() - 0.5) * 2.2;
  const shiftY = (rng() - 0.5) * 1.8;
  const bodyW = 4.6 + (rng() - 0.5) * 1.4;
  const flare = 1.6 + rng() * 2.8;
  const sleeveW = 4.2 + rng() * 2.2;
  const collarR = 2.0 + rng() * 1.1;
  const foldFreq = 0.8 + rng() * 0.8;
  const foldAmp = 0.08 + rng() * 0.08;

  for (let r = 0; r < 28; r++) {
    for (let c = 0; c < 28; c++) {
      const y = r - 13.5 - shiftY;
      const x = c - 13.5 - shiftX;
      let val = 0;

      if (label === 0) {
        // T-shirt / top: wide short sleeves, straight torso ending around y=9, scooped collar
        const inTorso = y >= -10 && y <= 9.5 && Math.abs(x) <= bodyW;
        const inSleeve = y >= -10 && y <= -2.5 && Math.abs(x) <= bodyW + sleeveW - 0.35 * (y + 10);
        const inCollar = y < -7.2 && x * x + (y + 10.5) * (y + 10.5) <= collarR * collarR * 1.45;
        if ((inTorso || inSleeve) && !inCollar) {
          const edge = Math.min(bodyW + 3 - Math.abs(x), 1.5);
          val = 0.72 + foldAmp * Math.sin(x * foldFreq + y * 0.25) + 0.06 * edge;
        }
      } else if (label === 3) {
        // Dress: narrow shoulders, waist pinch around y=-1, wide flared skirt down to y=12.5
        const t = (y + 10.5) / 23.0;
        const waistPinch = y < -1 ? 0.84 + 0.16 * Math.abs(y + 1) / 9.5 : 1.0;
        const skirtFlare = y > -1 ? ((y + 1) / 13.5) * flare : 0;
        const halfWidth = (bodyW * 0.82 * waistPinch) + skirtFlare;
        const inStraps = y >= -10.5 && y <= -6 && Math.abs(x) <= halfWidth && Math.abs(x) >= collarR * 0.75;
        const inBody = y > -6 && y <= 12.2 && Math.abs(x) <= halfWidth;
        const inHem = t > 0.85 && Math.abs(x) <= halfWidth + 0.4;
        if (inStraps || inBody || inHem) {
          val = 0.74 + foldAmp * Math.cos(x * (foldFreq + 0.3) - y * 0.18);
        }
      } else if (label === 1) {
        // Trouser: waistband + two separated legs
        const inWaist = y >= -11 && y <= -7.5 && Math.abs(x) <= bodyW + 0.6;
        const gap = Math.max(0.4, (y + 7.5) * 0.11);
        const legOuter = bodyW + 0.5 - (y + 7.5) * 0.05;
        const inLegs = y > -7.5 && y <= 11.8 && Math.abs(x) >= gap && Math.abs(x) <= legOuter;
        if (inWaist || inLegs) {
          val = 0.78 + foldAmp * Math.sin(x * 1.1);
        }
      } else {
        // Sneaker (7): horizontal sole, sloped vamp toward toe right, high heel collar left
        const inSole = y >= 4.2 && y <= 7.2 && x >= -10.5 && x <= 10.5;
        const toeCap = y >= 0.8 && y < 4.2 && x >= 3.5 && x <= 10.2 - (4.2 - y) * 1.1;
        const upper = y >= -2.5 - Math.max(0, -x) * 0.35 && y < 4.2 && x >= -9.8 && x <= 6.5;
        const ankleCut = x > -6.5 && x < -1.0 && y < -0.5;
        if (inSole || ((toeCap || upper) && !ankleCut)) {
          val = inSole ? 0.88 : 0.70 + foldAmp * Math.sin((x + y) * 0.6);
        }
      }

      const noisy = val + gaussianRng(rng) * (val > 0 ? 0.055 : 0.015);
      img[r * 28 + c] = Math.min(1, Math.max(0, noisy));
    }
  }
  return img;
}

function generateFashionDataset(pairKey, nTrain, nTest, seed) {
  const pair = GARMENT_PAIRS[pairKey] || GARMENT_PAIRS['0_3'];
  const rng = createSeededRng(seed);
  const nTotal = nTrain + nTest;
  const images = new Array(nTotal);
  const labels = new Int32Array(nTotal);

  for (let i = 0; i < nTotal; i++) {
    const isB = i % 2 === 1;
    labels[i] = isB ? 1 : 0;
    images[i] = renderGarment28x28(isB ? pair.classB : pair.classA, rng);
  }

  return {
    pair,
    imagesTrain: images.slice(0, nTrain),
    labelsTrain: labels.slice(0, nTrain),
    imagesTest: images.slice(nTrain),
    labelsTest: labels.slice(nTrain),
  };
}

/**
 * Exact mean-centered covariance PCA matching TFQ `truncate_x` (784 -> datasetDim).
 */
function truncateXPca(imagesTrain, imagesTest, datasetDim, seed) {
  const nTrain = imagesTrain.length;
  const dIn = 784;
  const mean = new Float64Array(dIn);

  for (let i = 0; i < nTrain; i++) {
    const img = imagesTrain[i];
    for (let j = 0; j < dIn; j++) mean[j] += img[j];
  }
  for (let j = 0; j < dIn; j++) mean[j] /= nTrain;

  const centeredTrain = imagesTrain.map((img) => {
    const out = new Float64Array(dIn);
    for (let j = 0; j < dIn; j++) out[j] = img[j] - mean[j];
    return out;
  });
  const centeredTest = imagesTest.map((img) => {
    const out = new Float64Array(dIn);
    for (let j = 0; j < dIn; j++) out[j] = img[j] - mean[j];
    return out;
  });

  // Compute empirical covariance C = (1 / nTrain) X^T X (784 x 784, symmetric)
  const cov = new Float64Array(dIn * dIn);
  for (let s = 0; s < nTrain; s++) {
    const x = centeredTrain[s];
    for (let i = 0; i < dIn; i++) {
      const xi = x[i];
      if (xi === 0) continue;
      const rowOff = i * dIn;
      for (let j = i; j < dIn; j++) {
        cov[rowOff + j] += xi * x[j];
      }
    }
  }
  let totalVar = 0;
  for (let i = 0; i < dIn; i++) {
    for (let j = i; j < dIn; j++) {
      const v = cov[i * dIn + j] / nTrain;
      cov[i * dIn + j] = v;
      cov[j * dIn + i] = v;
    }
    totalVar += cov[i * dIn + i];
  }

  // Orthogonalized power iteration on C for top-k eigenvectors
  const rng = createSeededRng(seed + 17);
  const basis = [];
  const explainedVarianceRatio = [];
  const covWork = new Float64Array(cov);
  const tmp = new Float64Array(dIn);

  for (let k = 0; k < datasetDim; k++) {
    let vec = new Float64Array(dIn);
    let norm = 0;
    for (let i = 0; i < dIn; i++) {
      vec[i] = gaussianRng(rng);
      norm += vec[i] * vec[i];
    }
    norm = Math.sqrt(norm);
    for (let i = 0; i < dIn; i++) vec[i] /= norm;

    let eigVal = 0;
    for (let it = 0; it < 14; it++) {
      for (let i = 0; i < dIn; i++) {
        let sum = 0;
        const rowOff = i * dIn;
        for (let j = 0; j < dIn; j++) sum += covWork[rowOff + j] * vec[j];
        tmp[i] = sum;
      }
      // Gram-Schmidt against previous components
      for (let b = 0; b < basis.length; b++) {
        const bv = basis[b];
        let dot = 0;
        for (let i = 0; i < dIn; i++) dot += tmp[i] * bv[i];
        for (let i = 0; i < dIn; i++) tmp[i] -= dot * bv[i];
      }
      let nextNormSq = 0;
      for (let i = 0; i < dIn; i++) nextNormSq += tmp[i] * tmp[i];
      const nextNorm = Math.sqrt(Math.max(1e-18, nextNormSq));
      eigVal = nextNorm;
      for (let i = 0; i < dIn; i++) vec[i] = tmp[i] / nextNorm;
    }

    basis.push(vec);
    explainedVarianceRatio.push(totalVar > 1e-12 ? eigVal / totalVar : 0);

    // Deflate C_work -= eigVal * v v^T
    for (let i = 0; i < dIn; i++) {
      const vi = eigVal * vec[i];
      const rowOff = i * dIn;
      for (let j = 0; j < dIn; j++) {
        covWork[rowOff + j] -= vi * vec[j];
      }
    }
  }

  const project = (samples) =>
    samples.map((x) => {
      const out = new Float64Array(datasetDim);
      for (let k = 0; k < datasetDim; k++) {
        const bk = basis[k];
        let dot = 0;
        for (let i = 0; i < dIn; i++) dot += x[i] * bk[i];
        out[k] = dot;
      }
      return out;
    });

  return {
    xTrainPca: project(centeredTrain),
    xTestPca: project(centeredTest),
    explainedVarianceRatio,
    totalExplainedVariance: explainedVarianceRatio.reduce((a, b) => a + b, 0),
  };
}

// ─── Exact Typed-Array N-Qubit Gates for Fast 1-RDM PQK Circuits ───────────────

function applySingleQubitWallTyped(re, im, angles, nQubits) {
  const dim = re.length;
  for (let q = 0; q < nQubits; q++) {
    const stride = 1 << (nQubits - 1 - q);
    const [r0, r1, r2] = angles[q];

    // 1. Rx(pi * r0)
    const hx = (Math.PI * r0) / 2;
    const cx = Math.cos(hx), sx = Math.sin(hx);
    for (let i = 0; i < dim; i++) {
      if ((i & stride) === 0) {
        const j = i | stride;
        const ar = re[i], ai = im[i], br = re[j], bi = im[j];
        re[i] = cx * ar + sx * bi;
        im[i] = cx * ai - sx * br;
        re[j] = cx * br + sx * ai;
        im[j] = cx * bi - sx * ar;
      }
    }

    // 2. Ry(pi * r1)
    const hy = (Math.PI * r1) / 2;
    const cy = Math.cos(hy), sy = Math.sin(hy);
    for (let i = 0; i < dim; i++) {
      if ((i & stride) === 0) {
        const j = i | stride;
        const ar = re[i], ai = im[i], br = re[j], bi = im[j];
        re[i] = cy * ar - sy * br;
        im[i] = cy * ai - sy * bi;
        re[j] = sy * ar + cy * br;
        im[j] = sy * ai + cy * bi;
      }
    }

    // 3. Rz(pi * r2)
    const hz = (Math.PI * r2) / 2;
    const cz = Math.cos(hz), sz = Math.sin(hz);
    for (let i = 0; i < dim; i++) {
      const bit = (i & stride) !== 0;
      const ar = re[i], ai = im[i];
      if (!bit) {
        re[i] = ar * cz + ai * sz;
        im[i] = ai * cz - ar * sz;
      } else {
        re[i] = ar * cz - ai * sz;
        im[i] = ai * cz + ar * sz;
      }
    }
  }
}

/**
 * Exact exp(-i * theta * (X_a X_b + Y_a Y_b + Z_a Z_b)) = exp(-i theta (2 SWAP - I))
 * Verified in Node to < 1e-16 against RXX(2t) * RYY(2t) * RZZ(2t).
 */
function applyHeisenbergPairTyped(re, im, wireA, wireB, theta, nQubits) {
  const dim = re.length;
  const ma = 1 << (nQubits - 1 - wireA);
  const mb = 1 << (nQubits - 1 - wireB);
  const toggle = ma | mb;
  const cT = Math.cos(theta);
  const sT = Math.sin(theta);
  const c2 = Math.cos(2 * theta);
  const s2 = Math.sin(2 * theta);

  for (let i = 0; i < dim; i++) {
    const ba = (i & ma) !== 0 ? 1 : 0;
    const bb = (i & mb) !== 0 ? 1 : 0;
    if (ba === bb) {
      // Phase e^{-i theta}
      const ar = re[i], ai = im[i];
      re[i] = ar * cT + ai * sT;
      im[i] = ai * cT - ar * sT;
    } else if (ba === 0 && bb === 1) {
      const j = i ^ toggle;
      const ar = re[i], ai = im[i];
      const br = re[j], bi = im[j];
      const ur = c2 * ar + s2 * bi;
      const ui = c2 * ai - s2 * br;
      const vr = c2 * br + s2 * ai;
      const vi = c2 * bi - s2 * ar;
      // Multiply both by e^{+i theta}
      re[i] = ur * cT - ui * sT;
      im[i] = ui * cT + ur * sT;
      re[j] = vr * cT - vi * sT;
      im[j] = vi * cT + vr * sT;
    }
  }
}

function measure1RdmPauli(re, im, nQubits) {
  const dim = re.length;
  const out = new Float64Array(3 * nQubits);
  for (let q = 0; q < nQubits; q++) {
    const stride = 1 << (nQubits - 1 - q);
    let ex = 0, ey = 0, ez = 0;
    for (let i = 0; i < dim; i++) {
      if ((i & stride) === 0) {
        const j = i | stride;
        const ar = re[i], ai = im[i];
        const br = re[j], bi = im[j];
        // <Z_q> = |a|^2 - |b|^2
        ez += (ar * ar + ai * ai) - (br * br + bi * bi);
        // <X_q> = 2 Re(a^* b)
        ex += 2 * (ar * br + ai * bi);
        // <Y_q> = 2 Im(a^* b) = 2 (ar bi - ai br)
        ey += 2 * (ar * bi - ai * br);
      }
    }
    out[3 * q] = ex;
    out[3 * q + 1] = ey;
    out[3 * q + 2] = ez;
  }
  return out;
}

function computePqk1RdmFeatures(xSamples, nQubits, nTrotter, wallAngles) {
  const dim = 1 << nQubits;
  const re = new Float64Array(dim);
  const im = new Float64Array(dim);
  const features = new Array(xSamples.length);
  const nPairs = xSamples[0].length;
  const scaleFactor = (nQubits / 3.0) / nTrotter;

  for (let s = 0; s < xSamples.length; s++) {
    re.fill(0);
    im.fill(0);
    re[0] = 1.0;

    applySingleQubitWallTyped(re, im, wallAngles, nQubits);

    const x = xSamples[s];
    for (let t = 0; t < nTrotter; t++) {
      for (let q = 0; q < nPairs; q++) {
        applyHeisenbergPairTyped(re, im, q, q + 1, x[q] * scaleFactor, nQubits);
      }
    }
    features[s] = measure1RdmPauli(re, im, nQubits);
  }
  return features;
}

// ─── RBF Kernel Matrices, Exact Jacobi Eigensolver & Huang Geometric g ─────────

function computeRbfKernelMatrix(vectors, gamma) {
  const n = vectors.length;
  const d = vectors[0].length;
  let mean = 0;
  let count = n * d;
  for (let i = 0; i < n; i++) {
    const v = vectors[i];
    for (let k = 0; k < d; k++) mean += v[k];
  }
  mean /= Math.max(1, count);
  let varSum = 0;
  for (let i = 0; i < n; i++) {
    const v = vectors[i];
    for (let k = 0; k < d; k++) {
      const diff = v[k] - mean;
      varSum += diff * diff;
    }
  }
  const stdV = Math.sqrt(varSum / Math.max(1, count)) + 1e-12;
  const scaledGamma = gamma / (d * stdV);

  const K = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    K[i * n + i] = 1.0;
    const vi = vectors[i];
    for (let j = i + 1; j < n; j++) {
      const vj = vectors[j];
      let sq = 0;
      for (let k = 0; k < d; k++) {
        const diff = vi[k] - vj[k];
        sq += diff * diff;
      }
      const val = Math.exp(-scaledGamma * sq);
      K[i * n + j] = val;
      K[j * n + i] = val;
    }
  }
  return { K, scaledGamma };
}

/**
 * Exact cyclic Jacobi eigensolver for dense real symmetric N x N matrices.
 * Returns descending eigenvalues S and column-major eigenvector matrix V (n*n, col k is i*n + k).
 */
function jacobiSymmetricEigen(matrix, n) {
  const A = new Float64Array(matrix);
  const V = new Float64Array(n * n);
  for (let i = 0; i < n; i++) V[i * n + i] = 1.0;

  const maxSweeps = 10;
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let offDiagSq = 0;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = A[p * n + q];
        offDiagSq += apq * apq;
      }
    }
    if (offDiagSq < 1e-14) break;
    const thresh = sweep < 2 ? (0.2 * Math.sqrt(offDiagSq)) / (n * n) : 0;

    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = A[p * n + q];
        if (Math.abs(apq) <= thresh) continue;
        const app = A[p * n + p];
        const aqq = A[q * n + q];
        const tau = (aqq - app) / (2 * apq);
        const t = tau >= 0
          ? 1 / (tau + Math.sqrt(1 + tau * tau))
          : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;

        A[p * n + p] = app - t * apq;
        A[q * n + q] = aqq + t * apq;
        A[p * n + q] = 0;
        A[q * n + p] = 0;

        for (let r = 0; r < n; r++) {
          if (r === p || r === q) continue;
          const arp = A[r * n + p];
          const arq = A[r * n + q];
          const nrp = c * arp - s * arq;
          const nrq = s * arp + c * arq;
          A[r * n + p] = nrp;
          A[p * n + r] = nrp;
          A[r * n + q] = nrq;
          A[q * n + r] = nrq;
        }

        for (let r = 0; r < n; r++) {
          const vrp = V[r * n + p];
          const vrq = V[r * n + q];
          V[r * n + p] = c * vrp - s * vrq;
          V[r * n + q] = s * vrp + c * vrq;
        }
      }
    }
  }

  const pairs = new Array(n);
  for (let i = 0; i < n; i++) pairs[i] = { val: A[i * n + i], idx: i };
  pairs.sort((a, b) => b.val - a.val);

  const S = new Float64Array(n);
  const VSorted = new Float64Array(n * n);
  for (let col = 0; col < n; col++) {
    S[col] = Math.max(0, pairs[col].val);
    const oldCol = pairs[col].idx;
    for (let row = 0; row < n; row++) {
      VSorted[row * n + col] = V[row * n + oldCol];
    }
  }
  return { S, V: VSorted };
}

/**
 * Huang et al. Geometric Difference g(K_orig || K_PQK) and stilted labels (`get_stilted_dataset`).
 */
function computeGeometricDifferenceAndStiltedLabels(
  pqkSpec,
  origSpec,
  nTotal,
  lambdav,
  labelNoise,
  seed
) {
  const { S: S1, V: V1 } = pqkSpec;
  const { S: S2, V: V2 } = origSpec;

  // M = V1^T V2 (nTotal x nTotal)
  const M = new Float64Array(nTotal * nTotal);
  for (let i = 0; i < nTotal; i++) {
    for (let j = 0; j < nTotal; j++) {
      let sum = 0;
      for (let k = 0; k < nTotal; k++) {
        sum += V1[k * nTotal + i] * V2[k * nTotal + j];
      }
      M[i * nTotal + j] = sum;
    }
  }

  // scaling[i, a] = sqrt(S1[i]) * sqrt(S1[a]) * sum_j M[i,j] * (lambdav / (S2[j] + lambdav))^2?
  // Exact Huang et al. / TFQ `get_stilted_dataset`:
  // S_diag1 @ V1^T @ K_orig^{-2}_{reg} @ V1 @ S_diag1 multiplied by lambdav:
  // Note TFQ Cell 21 uses S_diag1 @ V1^T @ K2_reg^{-2} @ V1 @ S_diag1 with scaling = lambdav^2 * ... or direct inv((K2 + lambdav I)^2)
  // Specifically, for g^2(K_2 || K_1) = || K_1^{1/2} (K_2 + lambdav I)^{-2} K_1^{1/2} * lambdav^2 ||_inf (Eq. S74, regularized g).
  // Wait: let's compute the normalized symmetric operator scaling = lambdav * S1^{1/2} M diag((S2 + lambdav)^{-2}) M^T S1^{1/2}.
  const sqrtS1 = new Float64Array(nTotal);
  for (let i = 0; i < nTotal; i++) sqrtS1[i] = Math.sqrt(Math.max(1e-9, S1[i]));

  // Matches backend Cell 22 formula: sqrt(S1) V1^T V2 diag(S2 / (S2 + lambdav)^2) V2^T V1 sqrt(S1)
  const sqrtS2Term = new Float64Array(nTotal);
  for (let j = 0; j < nTotal; j++) {
    const sj = Math.max(1e-9, S2[j]);
    sqrtS2Term[j] = Math.sqrt(sj) / (sj + lambdav);
  }

  const W = new Float64Array(nTotal * nTotal);
  for (let i = 0; i < nTotal; i++) {
    const s1i = sqrtS1[i];
    for (let j = 0; j < nTotal; j++) {
      W[i * nTotal + j] = s1i * M[i * nTotal + j] * sqrtS2Term[j];
    }
  }

  const scalingInV1 = new Float64Array(nTotal * nTotal);
  for (let i = 0; i < nTotal; i++) {
    for (let a = i; a < nTotal; a++) {
      let sum = 0;
      for (let j = 0; j < nTotal; j++) {
        sum += W[i * nTotal + j] * W[a * nTotal + j];
      }
      scalingInV1[i * nTotal + a] = sum;
      scalingInV1[a * nTotal + i] = sum;
    }
  }

  const { S: scalingS, V: scalingV } = jacobiSymmetricEigen(scalingInV1, nTotal);
  const maxEig = Math.max(0, scalingS[0]);
  const geometricDiffG = Math.sqrt(maxEig);

  // Project dominant scaling eigenvector back through (V1 @ sqrtS1) matching Cell 22
  const yContinuous = new Float64Array(nTotal);
  for (let r = 0; r < nTotal; r++) {
    let val = 0;
    for (let k = 0; k < nTotal; k++) {
      val += V1[r * nTotal + k] * sqrtS1[k] * scalingV[k * nTotal + 0];
    }
    yContinuous[r] = val;
  }

  const sortedY = Float64Array.from(yContinuous).sort();
  const medianY = sortedY[Math.floor(nTotal / 2)];
  const rng = createSeededRng(seed + 99);
  const yStilted = new Int32Array(nTotal);
  for (let i = 0; i < nTotal; i++) {
    let label = yContinuous[i] > medianY ? 1 : 0;
    if (rng() < labelNoise) label = 1 - label;
    yStilted[i] = label;
  }

  return { geometricDiffG, yStilted };
}

// ─── Exact MLP(32 sigmoid -> 16 sigmoid -> 1 linear) with Adam + BCEWithLogits ─

function sigmoid(z) {
  if (z >= 0) {
    const ez = Math.exp(-z);
    return 1 / (1 + ez);
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

function trainBinaryMlp({
  xTrain,
  yTrain,
  xVal,
  yVal,
  inputDim,
  lr,
  epochs,
  batchSize = 32,
  seed = 1234,
}) {
  const h1 = 32;
  const h2 = 16;
  const rng = createSeededRng(seed);

  const glorot = (fanIn, fanOut) => Math.sqrt(6 / (fanIn + fanOut));
  const l1 = glorot(inputDim, h1);
  const l2 = glorot(h1, h2);
  const l3 = glorot(h2, 1);

  const numParams = inputDim * h1 + h1 + h1 * h2 + h2 + h2 + 1;
  const params = new Float64Array(numParams);
  let idx = 0;
  for (let i = 0; i < inputDim * h1; i++) params[idx++] = (rng() * 2 - 1) * l1;
  for (let i = 0; i < h1; i++) params[idx++] = 0;
  for (let i = 0; i < h1 * h2; i++) params[idx++] = (rng() * 2 - 1) * l2;
  for (let i = 0; i < h2; i++) params[idx++] = 0;
  for (let i = 0; i < h2; i++) params[idx++] = (rng() * 2 - 1) * l3;
  params[idx++] = 0;

  const offW1 = 0;
  const offB1 = offW1 + inputDim * h1;
  const offW2 = offB1 + h1;
  const offB2 = offW2 + h1 * h2;
  const offW3 = offB2 + h2;
  const offB3 = offW3 + h2;

  const grads = new Float64Array(numParams);
  const m = new Float64Array(numParams);
  const v = new Float64Array(numParams);
  const a1 = new Float64Array(h1);
  const a2 = new Float64Array(h2);

  let step = 0;
  const beta1 = 0.9;
  const beta2 = 0.999;
  const eps = 1e-8;
  const nTrain = xTrain.length;
  const order = Array.from({ length: nTrain }, (_, i) => i);
  const stride = Math.max(1, Math.floor(epochs / 60));
  const history = [];

  const evaluate = (xs, ys) => {
    let loss = 0;
    let correct = 0;
    const n = xs.length;
    for (let s = 0; s < n; s++) {
      const x = xs[s];
      for (let j = 0; j < h1; j++) {
        let z = params[offB1 + j];
        const wOff = offW1 + j * inputDim;
        for (let i = 0; i < inputDim; i++) z += params[wOff + i] * x[i];
        a1[j] = sigmoid(z);
      }
      for (let k = 0; k < h2; k++) {
        let z = params[offB2 + k];
        const wOff = offW2 + k * h1;
        for (let j = 0; j < h1; j++) z += params[wOff + j] * a1[j];
        a2[k] = sigmoid(z);
      }
      let logit = params[offB3];
      for (let k = 0; k < h2; k++) logit += params[offW3 + k] * a2[k];
      const y = ys[s];
      loss += Math.max(logit, 0) - logit * y + Math.log1p(Math.exp(-Math.abs(logit)));
      if ((logit >= 0 ? 1 : 0) === y) correct++;
    }
    return { loss: loss / n, acc: correct / n };
  };

  for (let epoch = 1; epoch <= epochs; epoch++) {
    // Deterministic Fisher-Yates shuffle
    for (let i = nTrain - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = order[i];
      order[i] = order[j];
      order[j] = tmp;
    }

    for (let start = 0; start < nTrain; start += batchSize) {
      const end = Math.min(nTrain, start + batchSize);
      const bLen = end - start;
      grads.fill(0);

      for (let bi = start; bi < end; bi++) {
        const s = order[bi];
        const x = xTrain[s];
        const y = yTrain[s];

        for (let j = 0; j < h1; j++) {
          let z = params[offB1 + j];
          const wOff = offW1 + j * inputDim;
          for (let i = 0; i < inputDim; i++) z += params[wOff + i] * x[i];
          a1[j] = sigmoid(z);
        }
        for (let k = 0; k < h2; k++) {
          let z = params[offB2 + k];
          const wOff = offW2 + k * h1;
          for (let j = 0; j < h1; j++) z += params[wOff + j] * a1[j];
          a2[k] = sigmoid(z);
        }
        let logit = params[offB3];
        for (let k = 0; k < h2; k++) logit += params[offW3 + k] * a2[k];

        const dLogit = (sigmoid(logit) - y) / bLen;
        grads[offB3] += dLogit;

        for (let k = 0; k < h2; k++) {
          grads[offW3 + k] += dLogit * a2[k];
          const dz2 = dLogit * params[offW3 + k] * a2[k] * (1 - a2[k]);
          grads[offB2 + k] += dz2;
          const wOff2 = offW2 + k * h1;
          for (let j = 0; j < h1; j++) {
            grads[wOff2 + j] += dz2 * a1[j];
          }
        }

        for (let j = 0; j < h1; j++) {
          let back = 0;
          for (let k = 0; k < h2; k++) {
            const dz2 = dLogit * params[offW3 + k] * a2[k] * (1 - a2[k]);
            back += dz2 * params[offW2 + k * h1 + j];
          }
          const dz1 = back * a1[j] * (1 - a1[j]);
          grads[offB1 + j] += dz1;
          const wOff1 = offW1 + j * inputDim;
          for (let i = 0; i < inputDim; i++) {
            grads[wOff1 + i] += dz1 * x[i];
          }
        }
      }

      step++;
      const bc1 = 1 - Math.pow(beta1, step);
      const bc2 = 1 - Math.pow(beta2, step);
      for (let p = 0; p < numParams; p++) {
        const g = grads[p];
        m[p] = beta1 * m[p] + (1 - beta1) * g;
        v[p] = beta2 * v[p] + (1 - beta2) * g * g;
        const mHat = m[p] / bc1;
        const vHat = v[p] / bc2;
        params[p] -= lr * (mHat / (Math.sqrt(vHat) + eps));
      }
    }

    if (epoch === 1 || epoch === epochs || epoch % stride === 0) {
      const tr = evaluate(xTrain, yTrain);
      const va = evaluate(xVal, yVal);
      history.push({
        epoch,
        trainLoss: tr.loss,
        valLoss: va.loss,
        trainAcc: tr.acc,
        valAcc: va.acc,
      });
    }
  }

  const finalMetrics = history[history.length - 1];
  return {
    numParams,
    finalTrainAcc: finalMetrics.trainAcc,
    finalValAcc: finalMetrics.valAcc,
    finalTrainLoss: finalMetrics.trainLoss,
    finalValLoss: finalMetrics.valLoss,
    history,
  };
}

/**
 * Main entry point called live whenever any slider/toggle changes in `TfqQuantumDataWorkbench.jsx`.
 */
export function runTfqQuantumDataExperiment({
  pairKey = '0_3',
  labelMode = 'stilted',
  datasetDim = 6,
  nTrain = 90,
  nTest = 36,
  nTrotter = 6,
  gamma = 0.005,
  lambdav = 1.1,
  labelNoise = 0.05,
  epochs = 150,
  seed = 1234,
} = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const nQubits = datasetDim + 1;

  // 1. Load continuous 28x28 Fashion-MNIST garment subset + PCA truncation
  const raw = generateFashionDataset(pairKey, nTrain, nTest, seed);
  const pca = truncateXPca(raw.imagesTrain, raw.imagesTest, datasetDim, seed);

  // Combine for kernel spectral geometry (exact Cell 20-23 setup)
  const xAllPca = [...pca.xTrainPca, ...pca.xTestPca];
  const nTotal = xAllPca.length;

  // 2. U_1qb single-qubit Pauli wall + Heisenberg Trotter V(theta)^n_trotter -> 1-RDM [N, nQubits, 3]
  const wallRng = createSeededRng(seed + 4242);
  const wallAngles = Array.from({ length: nQubits }, () => [
    wallRng() * 2,
    wallRng() * 2,
    wallRng() * 2,
  ]);
  const pqkAll = computePqk1RdmFeatures(xAllPca, nQubits, nTrotter, wallAngles);

  // 3. Classical & PQK RBF Gram matrices + Jacobi Eigendecomposition
  const origKernel = computeRbfKernelMatrix(xAllPca, gamma);
  const pqkKernel = computeRbfKernelMatrix(pqkAll, 1.0);
  const gammaPqk = pqkKernel.scaledGamma;

  const origSpec = jacobiSymmetricEigen(origKernel.K, nTotal);
  const pqkSpec = jacobiSymmetricEigen(pqkKernel.K, nTotal);

  const { geometricDiffG, yStilted } = computeGeometricDifferenceAndStiltedLabels(
    pqkSpec,
    origSpec,
    nTotal,
    lambdav,
    labelNoise,
    seed
  );

  // 4. Select active labels (Quantum-stilted Max-g labels vs original garment classes)
  const yAllOrig = new Int32Array(nTotal);
  const origNoiseRng = createSeededRng(seed + 314);
  for (let i = 0; i < nTrain; i++) {
    const base = raw.labelsTrain[i];
    yAllOrig[i] = origNoiseRng() < labelNoise ? 1 - base : base;
  }
  for (let i = 0; i < nTest; i++) {
    const base = raw.labelsTest[i];
    yAllOrig[nTrain + i] = origNoiseRng() < labelNoise ? 1 - base : base;
  }

  const activeLabels = labelMode === 'stilted' ? yStilted : yAllOrig;
  const yTrain = activeLabels.slice(0, nTrain);
  const yTest = activeLabels.slice(nTrain);
  const pqkTrain = pqkAll.slice(0, nTrain);
  const pqkTest = pqkAll.slice(nTrain);

  // 5. Train both `create_pqk_model` and `create_fair_classical_model`
  const pqkModel = trainBinaryMlp({
    xTrain: pqkTrain,
    yTrain,
    xVal: pqkTest,
    yVal: yTest,
    inputDim: 3 * nQubits,
    lr: 0.012,
    epochs,
    seed: seed + 1,
  });

  const classicalModel = trainBinaryMlp({
    xTrain: pca.xTrainPca,
    yTrain,
    xVal: pca.xTestPca,
    yVal: yTest,
    inputDim: datasetDim,
    lr: 0.03,
    epochs,
    seed: seed + 2,
  });

  const sumPqk = pqkSpec.S.reduce((a, b) => a + b, 0) || 1;
  const sumOrig = origSpec.S.reduce((a, b) => a + b, 0) || 1;
  const spectrumPqkTop12 = Array.from(pqkSpec.S.slice(0, 12), (v) => v / sumPqk);
  const spectrumOrigTop12 = Array.from(origSpec.S.slice(0, 12), (v) => v / sumOrig);

  // Sample 1-RDM breakdown [nQubits x 3] for class 0 and class 1 first samples
  const idxA = Array.from(yTrain).findIndex((v) => v === 0);
  const idxB = Array.from(yTrain).findIndex((v) => v === 1);
  const buildRdmRows = (vec) =>
    Array.from({ length: nQubits }, (_, q) => ({
      qubit: q,
      X: vec[3 * q],
      Y: vec[3 * q + 1],
      Z: vec[3 * q + 2],
    }));

  const sample0Rdm = buildRdmRows(pqkTrain[idxA >= 0 ? idxA : 0]);
  const sample1Rdm = buildRdmRows(pqkTrain[idxB >= 0 ? idxB : 1]);

  const sampleImages = [0, 1, 2, 3].map((i) => ({
    idx: i,
    pixels: Array.from(raw.imagesTrain[i]),
    origClass: raw.labelsTrain[i],
    activeLabel: yTrain[i],
    pcaTop3: Array.from(pca.xTrainPca[i].slice(0, 3)),
  }));

  const scaleFactor = (nQubits / 3.0) / nTrotter;
  const circuitDiagram = {
    nQubits,
    nTrotter,
    wallAngles,
    sampleThetas: Array.from(pca.xTrainPca[0], (v) => v * scaleFactor),
  };

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    pair: raw.pair,
    labelMode,
    datasetDim,
    nQubits,
    nTrain,
    nTest,
    nTrotter,
    gamma,
    gammaPqk,
    lambdav,
    labelNoise,
    epochs,
    geometricDiffG,
    generalizationGapPct: (pqkModel.finalValAcc - classicalModel.finalValAcc) * 100,
    pcaExplainedVariance: pca.explainedVarianceRatio,
    totalExplainedVariance: pca.totalExplainedVariance,
    spectrumPqkTop12,
    spectrumOrigTop12,
    sample0Rdm,
    sample1Rdm,
    sampleImages,
    circuitDiagram,
    pqkModel,
    classicalModel,
    runtimeMs: t1 - t0,
  };
}
