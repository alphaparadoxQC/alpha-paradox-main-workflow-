/**
 * Low-Depth Quantum Image Circuits (FRQI / MCRQI) & SO(4) VQC Classifier — 11-Qubit Engine
 * Reference: PennyLane Demo `low_depth_circuits_mnist.ipynb` &
 *            "Typical Machine Learning Datasets as Low-Depth Quantum Circuits" (2025)
 *
 * Implements:
 *   1. Exact 11-qubit Hierarchical FRQI Encoding & Decoding (32x32 grayscale -> 10 addr + 1 color = 2048 amps)
 *   2. Exact 11-qubit Hierarchical MCRQI Encoding & Decoding (16x16 RGB -> 8 addr + 3 color = 2048 amps, Appendix)
 *   3. MPS-Inspired Low-Depth Circuit Architectures:
 *        - center_sequential: Mixed-Canonical MPS (radiates outward from center qubit -> ~half depth)
 *        - staircase: Right-Canonical MPS (sequential 0 -> n-1)
 *        - brickwork: Hardware-Efficient even/odd layers
 *   4. Reverse-Mode Adjoint FRQI / MCRQI Circuit Compiler + Digit 0 vs 1 Fidelity Distribution
 *   5. 11-Qubit SO(4) Linear Variational Quantum Circuit (VQC) Classifier on Prepared Image States
 */

import {
  createZeroState,
  applyRy,
  applyCNOT,
  innerProduct
} from './nqubit-statevector.js';

export const FRQI_NUM_QUBITS = 11; // 1 color wire (wire 0) + 10 address wires (wires 1..10 => 32x32)
export const FRQI_IMAGE_DIM = 32;
export const MCRQI_NUM_QUBITS = 11; // 3 color wires (wires 0..2) + 8 address wires (wires 3..10 => 16x16 RGB)
export const MCRQI_IMAGE_DIM = 16;

// Deterministic Mulberry32 PRNG for reproducible jittered digits & train/val splits
function createRng(seed = 42) {
  let a = (Number(seed) >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Vector-rasterized crisp 32x32 MNIST/Fashion-style sample presets (0..1 grayscale)
function rasterizeDigitPreset(kind = 'digit_3', seed = 0, jitter = 0) {
  const N = FRQI_IMAGE_DIM;
  const img = Array.from({ length: N }, () => new Float64Array(N));
  const rng = createRng(seed + 13);
  const dx = jitter > 0 ? (rng() * 2 - 1) * jitter : 0;
  const dy = jitter > 0 ? (rng() * 2 - 1) * jitter : 0;
  const scale = jitter > 0 ? 1 + (rng() * 0.28 - 0.14) : 1;
  const angle = jitter > 0 ? (rng() * 0.44 - 0.22) : 0;
  const thicknessBoost = jitter > 0 ? (rng() * 0.7 - 0.3) : 0;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const mid = (N - 1) * 0.5;

  const mapPt = (x, y) => {
    const rx = (x - mid) * scale;
    const ry = (y - mid) * scale;
    return [ca * rx - sa * ry + mid + dx, sa * rx + ca * ry + mid + dy];
  };

  const addStroke = (x0, y0, x1, y1, radius = 2.0) => {
    const rEff = Math.max(1.2, radius + thicknessBoost);
    const [ax0, ay0] = mapPt(x0, y0);
    const [ax1, ay1] = mapPt(x1, y1);
    const steps = 48;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = ax0 + t * (ax1 - ax0);
      const cy = ay0 + t * (ay1 - ay0);
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const d = Math.hypot(c - cx, r - cy);
          if (d < rEff + 1.1) {
            const val = Math.exp(-(d * d) / (rEff * rEff * 0.85));
            if (val > img[r][c]) img[r][c] = val;
          }
        }
      }
    }
  };

  const addArc = (cx, cy, rx, ry, aStart, aEnd, radius = 1.9) => {
    const rEff = Math.max(1.2, radius + thicknessBoost);
    const steps = 64;
    for (let s = 0; s <= steps; s++) {
      const a = aStart + (s / steps) * (aEnd - aStart);
      const [x, y] = mapPt(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const d = Math.hypot(c - x, r - y);
          if (d < rEff + 1.1) {
            const val = Math.exp(-(d * d) / (rEff * rEff * 0.85));
            if (val > img[r][c]) img[r][c] = val;
          }
        }
      }
    }
  };

  if (kind === 'digit_0') {
    addArc(15.5, 15.5, 7.2, 10.2, 0, Math.PI * 2, 2.0);
  } else if (kind === 'digit_1') {
    addStroke(16.0, 5.5, 16.0, 26.5, 2.0);
    addStroke(12.0, 9.0, 16.0, 5.5, 1.7);
    addStroke(11.5, 26.5, 20.5, 26.5, 1.7);
  } else if (kind === 'digit_3') {
    addArc(15, 10.2, 6.2, 4.8, -Math.PI * 0.85, Math.PI * 0.5, 1.9);
    addArc(15, 21.0, 6.8, 5.4, -Math.PI * 0.5, Math.PI * 0.88, 1.9);
  } else if (kind === 'digit_7') {
    addStroke(8, 6, 23, 6, 2.0);
    addStroke(23, 6, 12, 26, 2.0);
    addStroke(12, 16, 21, 16, 1.5);
  } else if (kind === 'digit_8') {
    addArc(15.5, 10.2, 5.5, 4.8, 0, Math.PI * 2, 1.8);
    addArc(15.5, 21.0, 6.5, 5.5, 0, Math.PI * 2, 1.9);
  } else {
    // Fashion-MNIST T-Shirt silhouette
    addStroke(9, 7, 22, 7, 2.0);
    addStroke(9, 7, 4, 13, 2.2);
    addStroke(22, 7, 27, 13, 2.2);
    addStroke(10, 12, 10, 26, 2.3);
    addStroke(21, 12, 21, 26, 2.3);
    addStroke(10, 25, 21, 25, 2.1);
    for (let r = 8; r <= 25; r++) {
      for (let c = 10; c <= 21; c++) {
        img[r][c] = Math.max(img[r][c], r < 11 && c > 13 && c < 18 ? 0.25 : 0.88);
      }
    }
  }

  return img.map(row => Array.from(row, v => Number(Math.min(1, Math.max(0, v)).toFixed(4))));
}

export const LOW_DEPTH_IMAGE_PRESETS = [
  { id: 'digit_0', label: 'MNIST Digit "0" (32×32)', category: 'Handwritten Digit' },
  { id: 'digit_1', label: 'MNIST Digit "1" (32×32)', category: 'Handwritten Digit' },
  { id: 'digit_3', label: 'MNIST Digit "3" (32×32)', category: 'Handwritten Digit' },
  { id: 'digit_7', label: 'MNIST Digit "7" (32×32)', category: 'Handwritten Digit' },
  { id: 'digit_8', label: 'MNIST Digit "8" (32×32)', category: 'Handwritten Digit' },
  { id: 'tshirt', label: 'Fashion-MNIST "T-Shirt" (32×32)', category: 'Apparel Silhouette' }
];

export const LOW_DEPTH_RGB_PRESETS = [
  { id: 'cifar_ship', label: 'CIFAR-10 Style "Ship" (16×16 RGB)', category: 'Color MCRQI' },
  { id: 'cifar_frog', label: 'CIFAR-10 Style "Frog" (16×16 RGB)', category: 'Color MCRQI' },
  { id: 'rgb_prism', label: 'RGB Prism Airplane (16×16 RGB)', category: 'Color MCRQI' }
];

export const LOW_DEPTH_ARCHITECTURES = [
  {
    id: 'center_sequential',
    label: 'Center-Sequential (Mixed-Canonical MPS)',
    shortLabel: 'Mixed-Canonical MPS',
    description: 'Proposed in paper: two-qubit gates radiate outward from center qubit toward edges, halving depth.'
  },
  {
    id: 'staircase',
    label: 'Staircase (Right-Canonical MPS)',
    shortLabel: 'Right-Canonical MPS',
    description: 'Standard sequential MPS ladder applying gates from wire 0 to n−1.'
  },
  {
    id: 'brickwork',
    label: 'Brickwork (Even/Odd Hardware-Efficient)',
    shortLabel: 'Brickwork HEA',
    description: 'Alternating even/odd nearest-neighbor entangling layers.'
  }
];

export function getLowDepthPresetImage(presetId = 'digit_3', seed = 0, jitter = 0) {
  return rasterizeDigitPreset(presetId, seed, jitter);
}

export function getLowDepthRgbPreset(presetId = 'cifar_ship') {
  const N = MCRQI_IMAGE_DIM;
  const img = Array.from({ length: N }, () => Array.from({ length: N }, () => [0, 0, 0]));
  for (let r = 0; r < N; r++) {
    const yy = r / (N - 1);
    for (let c = 0; c < N; c++) {
      const xx = c / (N - 1);
      if (presetId === 'cifar_ship') {
        let R = 0.12;
        let G = 0.35 + 0.30 * (1 - yy);
        let B = 0.72 + 0.25 * (1 - yy);
        const isHull = yy > 0.56 && yy < 0.76 && Math.abs(xx - 0.5) < 0.34 - 0.5 * (yy - 0.56);
        const isSail = yy > 0.20 && yy < 0.56 && xx > 0.48 && xx < 0.48 + (yy - 0.20) * 0.65;
        if (isHull) {
          R = 0.85; G = 0.22; B = 0.18;
        } else if (isSail) {
          R = 0.95; G = 0.96; B = 0.98;
        }
        img[r][c] = [Number(R.toFixed(4)), Number(G.toFixed(4)), Number(B.toFixed(4))];
      } else if (presetId === 'cifar_frog') {
        let R = 0.08;
        let G = 0.25 + 0.2 * Math.sin(xx * Math.PI);
        let B = 0.10;
        const body = ((xx - 0.5) ** 2) / 0.10 + ((yy - 0.60) ** 2) / 0.06 <= 1.0;
        const eyeL = (xx - 0.37) ** 2 + (yy - 0.38) ** 2 <= 0.008;
        const eyeR = (xx - 0.63) ** 2 + (yy - 0.38) ** 2 <= 0.008;
        if (eyeL || eyeR) {
          R = 0.96; G = 0.78; B = 0.15;
        } else if (body) {
          R = 0.22; G = 0.85; B = 0.30;
        }
        img[r][c] = [Number(R.toFixed(4)), Number(G.toFixed(4)), Number(B.toFixed(4))];
      } else {
        let R = 0.2 + 0.7 * xx;
        let G = 0.2 + 0.7 * (1 - yy);
        let B = 0.85 - 0.5 * xx;
        const wing = Math.abs(yy - 0.5) < 0.10 && Math.abs(xx - 0.5) < 0.38;
        const fuse = Math.abs(xx - 0.5) < 0.09 && Math.abs(yy - 0.5) < 0.34;
        if (wing || fuse) {
          R = 0.96; G = 0.96; B = 0.98;
        }
        img[r][c] = [Number(R.toFixed(4)), Number(G.toFixed(4)), Number(B.toFixed(4))];
      }
    }
  }
  return img;
}

/**
 * Resize arbitrary 2D pixel matrix (e.g., 28x28 MNIST or uploaded image) to targetDim x targetDim bilinearly.
 */
export function resizeMatrixTo32x32(matrix, targetDim = 32) {
  const srcH = matrix.length;
  const srcW = matrix[0]?.length || srcH;
  if (srcH === targetDim && srcW === targetDim) return matrix;
  const out = [];
  for (let r = 0; r < targetDim; r++) {
    const row = [];
    const sr = (r / Math.max(1, targetDim - 1)) * (srcH - 1);
    const r0 = Math.floor(sr);
    const r1 = Math.min(srcH - 1, r0 + 1);
    const fr = sr - r0;
    for (let c = 0; c < targetDim; c++) {
      const sc = (c / Math.max(1, targetDim - 1)) * (srcW - 1);
      const c0 = Math.floor(sc);
      const c1 = Math.min(srcW - 1, c0 + 1);
      const fc = sc - c0;
      const v00 = matrix[r0][c0] ?? 0;
      const v01 = matrix[r0][c1] ?? 0;
      const v10 = matrix[r1][c0] ?? 0;
      const v11 = matrix[r1][c1] ?? 0;
      const v = v00 * (1 - fr) * (1 - fc) + v01 * (1 - fr) * fc + v10 * fr * (1 - fc) + v11 * fr * fc;
      row.push(Number(Math.min(1, Math.max(0, v)).toFixed(4)));
    }
    out.push(row);
  }
  return out;
}

/**
 * Computes hierarchical 2k-bit quadtree address from (row, col) in 0..2^k-1:
 * Bit order: (r_{k-1}, c_{k-1}, ..., r0, c0) — matches PennyLane's
 * `np.transpose(images, [0, *range(1, n, 2), *range(2, n+1, 2)])`.
 */
function coordsToHierarchicalAddr(row, col, bitPairs = 5) {
  let addr = 0;
  for (let k = bitPairs - 1; k >= 0; k--) {
    const rBit = (row >> k) & 1;
    const cBit = (col >> k) & 1;
    addr = (addr << 2) | (rBit << 1) | cBit;
  }
  return addr;
}

function hierarchicalAddrToCoords(addr, bitPairs = 5) {
  let row = 0;
  let col = 0;
  for (let k = bitPairs - 1; k >= 0; k--) {
    const pair = (addr >> (2 * k)) & 3;
    row = (row << 1) | ((pair >> 1) & 1);
    col = (col << 1) | (pair & 1);
  }
  return { row, col };
}

/**
 * Exact 11-qubit Hierarchical FRQI State Preparation (2048 amplitudes).
 * |ψ_FRQI⟩ = (1/32) sum_{r,c} (cos(π/2 * I_{r,c}) |0⟩ + sin(π/2 * I_{r,c}) |1⟩) ⊗ |addr(r,c)⟩
 */
export function encodeHierarchicalFrqiState(image32) {
  const norm = 1 / FRQI_IMAGE_DIM; // 1 / sqrt(2^10)
  const state = new Array(1 << FRQI_NUM_QUBITS);
  for (let i = 0; i < state.length; i++) state[i] = { re: 0, im: 0 };

  for (let r = 0; r < FRQI_IMAGE_DIM; r++) {
    for (let c = 0; c < FRQI_IMAGE_DIM; c++) {
      const px = Math.min(1, Math.max(0, image32[r]?.[c] ?? 0));
      const theta = (Math.PI / 2) * px;
      const addr = coordsToHierarchicalAddr(r, c, 5);
      state[addr] = { re: norm * Math.cos(theta), im: 0 };
      state[1024 + addr] = { re: norm * Math.sin(theta), im: 0 };
    }
  }
  return state;
}

/**
 * Exact PennyLane FRQI_decoding implementation on an 11-qubit statevector (2048 amplitudes):
 *   pixel_prob_diff = 2^10 * (|psi[0, addr]|^2 - |psi[1, addr]|^2)
 *   I = arccos(clamp(pixel_prob_diff, -1, 1)) / pi
 */
export function decodeHierarchicalFrqiState(state11Q) {
  const img = Array.from({ length: FRQI_IMAGE_DIM }, () => new Array(FRQI_IMAGE_DIM).fill(0));
  const scale = 1024; // 2^10

  for (let addr = 0; addr < 1024; addr++) {
    const a0 = state11Q[addr] || { re: 0, im: 0 };
    const a1 = state11Q[1024 + addr] || { re: 0, im: 0 };
    const p0 = a0.re * a0.re + a0.im * a0.im;
    const p1 = a1.re * a1.re + a1.im * a1.im;
    const cosPiVal = Math.max(-1, Math.min(1, scale * (p0 - p1)));
    const pixel = Math.acos(cosPiVal) / Math.PI;
    const { row, col } = hierarchicalAddrToCoords(addr, 5);
    img[row][col] = Number(pixel.toFixed(4));
  }
  return img;
}

/**
 * Exact Notebook Appendix MCRQI_encoding on N x N x 3 RGB images (default N=16 -> 8 addr + 3 color = 11 qubits):
 *   Color register (3 qubits, 8 states):
 *     [cos(pi/2*R), cos(pi/2*G), cos(pi/2*B), 1, sin(pi/2*R), sin(pi/2*G), sin(pi/2*B), 0] / (2*N)
 */
export function encodeHierarchicalMcrqiState(rgbImage) {
  const N = rgbImage.length;
  const bitPairs = Math.round(Math.log2(N));
  const n2 = N * N;
  const totalQubits = 3 + 2 * bitPairs;
  const norm = 1 / (2 * N);
  const state = new Array(1 << totalQubits);
  for (let i = 0; i < state.length; i++) state[i] = { re: 0, im: 0 };

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const px = rgbImage[r]?.[c] || [0, 0, 0];
      const R = Math.min(1, Math.max(0, px[0] ?? 0));
      const G = Math.min(1, Math.max(0, px[1] ?? 0));
      const B = Math.min(1, Math.max(0, px[2] ?? 0));
      const addr = coordsToHierarchicalAddr(r, c, bitPairs);

      state[addr] = { re: norm * Math.cos((Math.PI / 2) * R), im: 0 };
      state[n2 + addr] = { re: norm * Math.cos((Math.PI / 2) * G), im: 0 };
      state[2 * n2 + addr] = { re: norm * Math.cos((Math.PI / 2) * B), im: 0 };
      state[3 * n2 + addr] = { re: norm, im: 0 };
      state[4 * n2 + addr] = { re: norm * Math.sin((Math.PI / 2) * R), im: 0 };
      state[5 * n2 + addr] = { re: norm * Math.sin((Math.PI / 2) * G), im: 0 };
      state[6 * n2 + addr] = { re: norm * Math.sin((Math.PI / 2) * B), im: 0 };
      state[7 * n2 + addr] = { re: 0, im: 0 };
    }
  }
  return state;
}

/**
 * Exact Notebook Appendix MCRQI_decoding:
 *   I_ch = arccos(4 * N^2 * (|psi[ch, addr]|^2 - |psi[ch+4, addr]|^2)) / pi
 */
export function decodeHierarchicalMcrqiState(state, N = MCRQI_IMAGE_DIM) {
  const n2 = N * N;
  const bitPairs = Math.round(Math.log2(N));
  const scale = 4 * n2;
  const img = Array.from({ length: N }, () => Array.from({ length: N }, () => [0, 0, 0]));

  for (let addr = 0; addr < n2; addr++) {
    const { row, col } = hierarchicalAddrToCoords(addr, bitPairs);
    const rgb = [0, 0, 0];
    for (let ch = 0; ch < 3; ch++) {
      const a0 = state[ch * n2 + addr] || { re: 0, im: 0 };
      const a1 = state[(ch + 4) * n2 + addr] || { re: 0, im: 0 };
      const p0 = a0.re * a0.re + a0.im * a0.im;
      const p1 = a1.re * a1.re + a1.im * a1.im;
      const cosPiVal = Math.max(-1, Math.min(1, scale * (p0 - p1)));
      rgb[ch] = Number((Math.acos(cosPiVal) / Math.PI).toFixed(4));
    }
    img[row][col] = rgb;
  }
  return img;
}

/**
 * Builds PennyLane-format `circuit_layout` (`["RY", [wire]]` & `["CNOT", [c, t]]`)
 * for MPS-inspired architectures:
 *   - 'center_sequential': Mixed-Canonical MPS (radiates outward from center qubit -> ~half parallel depth)
 *   - 'staircase': Right-Canonical MPS (sequential 0..n-1)
 *   - 'brickwork': Alternating even/odd layers
 */
export function buildLowDepthCircuitLayout(
  depth = 4,
  numQubits = FRQI_NUM_QUBITS,
  architecture = 'center_sequential'
) {
  const layout = [];
  let ryCount = 0;

  // Initial local rotation layer
  for (let w = 0; w < numQubits; w++) {
    layout.push(['RY', [w]]);
    ryCount++;
  }

  if (architecture === 'center_sequential') {
    const center = Math.floor(numQubits / 2);
    const leftPairs = [];
    for (let w = center - 1; w >= 0; w--) leftPairs.push([w, w + 1]);
    const rightPairs = [];
    for (let w = center; w < numQubits - 1; w++) rightPairs.push([w, w + 1]);
    const maxLen = Math.max(leftPairs.length, rightPairs.length);

    for (let d = 0; d < depth; d++) {
      for (let step = 0; step < maxLen; step++) {
        if (step < leftPairs.length) {
          const [a, b] = leftPairs[step];
          layout.push(['CNOT', [a, b]]);
          layout.push(['RY', [a]]);
          layout.push(['RY', [b]]);
          ryCount += 2;
        }
        if (step < rightPairs.length) {
          const [a, b] = rightPairs[step];
          layout.push(['CNOT', [a, b]]);
          layout.push(['RY', [a]]);
          layout.push(['RY', [b]]);
          ryCount += 2;
        }
      }
    }
  } else if (architecture === 'staircase') {
    for (let d = 0; d < depth; d++) {
      for (let w = 0; w < numQubits - 1; w++) {
        layout.push(['CNOT', [w, w + 1]]);
        layout.push(['RY', [w]]);
        layout.push(['RY', [w + 1]]);
        ryCount += 2;
      }
    }
  } else {
    for (let d = 0; d < depth; d++) {
      const start = d % 2;
      for (let w = start; w < numQubits - 1; w += 2) {
        layout.push(['CNOT', [w, w + 1]]);
        layout.push(['RY', [w]]);
        layout.push(['RY', [w + 1]]);
        ryCount += 2;
      }
    }
  }

  const cnotCount = layout.length - ryCount;
  const parallelDepth = computeParallelCircuitDepth(layout, numQubits);
  return { layout, ryCount, cnotCount, numQubits, depth, architecture, parallelDepth };
}

export function buildLowDepthBrickworkLayout(depth = 4, numQubits = FRQI_NUM_QUBITS) {
  return buildLowDepthCircuitLayout(depth, numQubits, 'brickwork');
}

export function computeParallelCircuitDepth(layout, numQubits = FRQI_NUM_QUBITS) {
  const wireTime = new Int32Array(numQubits);
  let maxDepth = 0;
  for (let i = 0; i < layout.length; i++) {
    const wires = Array.isArray(layout[i][1]) ? layout[i][1] : [Number(layout[i][1])];
    let t = 0;
    for (let j = 0; j < wires.length; j++) {
      if (wireTime[wires[j]] > t) t = wireTime[wires[j]];
    }
    t += 1;
    for (let j = 0; j < wires.length; j++) {
      wireTime[wires[j]] = t;
    }
    if (t > maxDepth) maxDepth = t;
  }
  return maxDepth;
}

/**
 * Executes an arbitrary PennyLane-format `circuit_layout` with scalar `params` vector.
 */
export function executeLowDepthCircuitLayout(layout, params, numQubits = FRQI_NUM_QUBITS) {
  let state = createZeroState(numQubits);
  let counter = 0;

  for (let i = 0; i < layout.length; i++) {
    const [gate, wires] = layout[i];
    const g = String(gate).toUpperCase();
    if (g === 'RY') {
      const w = Array.isArray(wires) ? wires[0] : Number(wires);
      const angle = params[counter] ?? 0;
      state = applyRy(state, w, angle, numQubits);
      counter++;
    } else if (g === 'CNOT' || g === 'CX') {
      state = applyCNOT(state, wires[0], wires[1], numQubits);
    }
  }
  return state;
}

// Fast typed-array real statevector helpers for high-speed 11Q batch optimization in browser
function applyRyRealInplace(psi, w, theta, numQubits) {
  const c = Math.cos(theta * 0.5);
  const s = Math.sin(theta * 0.5);
  const mask = 1 << (numQubits - 1 - w);
  const dim = psi.length;
  for (let i = 0; i < dim; i++) {
    if ((i & mask) === 0) {
      const j = i | mask;
      const a = psi[i];
      const b = psi[j];
      psi[i] = c * a - s * b;
      psi[j] = s * a + c * b;
    }
  }
}

function applyCnotRealInplace(psi, ctrl, targ, numQubits) {
  if (ctrl === targ) return;
  const ctrlMask = 1 << (numQubits - 1 - ctrl);
  const targMask = 1 << (numQubits - 1 - targ);
  const dim = psi.length;
  for (let i = 0; i < dim; i++) {
    if ((i & ctrlMask) !== 0 && (i & targMask) === 0) {
      const j = i | targMask;
      const tmp = psi[i];
      psi[i] = psi[j];
      psi[j] = tmp;
    }
  }
}

function executeLayoutReal(layout, params, numQubits, initState = null) {
  const dim = 1 << numQubits;
  const psi = new Float64Array(dim);
  if (initState) {
    psi.set(initState);
  } else {
    psi[0] = 1.0;
  }
  let counter = 0;
  for (let i = 0; i < layout.length; i++) {
    const [gate, wires] = layout[i];
    const g = String(gate).toUpperCase();
    if (g === 'RY') {
      const w = Array.isArray(wires) ? wires[0] : Number(wires);
      applyRyRealInplace(psi, w, params[counter++] ?? 0, numQubits);
    } else if (g === 'CNOT' || g === 'CX') {
      applyCnotRealInplace(psi, wires[0], wires[1], numQubits);
    }
  }
  return psi;
}

/**
 * Exact reverse-mode adjoint gradient of Overlap Fidelity F = |<target | psi(params)>|^2
 * through any RY + CNOT `circuit_layout` on 11 qubits.
 */
export function computeLowDepthAdjointFidelityGrad(layout, params, targetState, numQubits = FRQI_NUM_QUBITS) {
  const psiFinal = executeLowDepthCircuitLayout(layout, params, numQubits);
  const ov = innerProduct(targetState, psiFinal); // <target | psi>
  const fidelity = ov.re * ov.re + ov.im * ov.im;

  const paramIndexAtGate = new Int32Array(layout.length).fill(-1);
  let ryIdx = 0;
  for (let i = 0; i < layout.length; i++) {
    if (String(layout[i][0]).toUpperCase() === 'RY') {
      paramIndexAtGate[i] = ryIdx++;
    }
  }

  let psi = psiFinal;
  let lam = targetState.map(amp => ({
    re: ov.re * amp.re - ov.im * amp.im,
    im: ov.re * amp.im + ov.im * amp.re
  }));

  const grad = new Float64Array(ryIdx);
  const wireMask = (w) => 1 << (numQubits - 1 - w);

  for (let gIdx = layout.length - 1; gIdx >= 0; gIdx--) {
    const [gate, wires] = layout[gIdx];
    const g = String(gate).toUpperCase();
    if (g === 'CNOT' || g === 'CX') {
      psi = applyCNOT(psi, wires[0], wires[1], numQubits);
      lam = applyCNOT(lam, wires[0], wires[1], numQubits);
    } else if (g === 'RY') {
      const w = Array.isArray(wires) ? wires[0] : Number(wires);
      const pIdx = paramIndexAtGate[gIdx];
      const theta = params[pIdx] ?? 0;

      psi = applyRy(psi, w, -theta, numQubits);

      const c = Math.cos(theta / 2);
      const s = Math.sin(theta / 2);
      const mask = wireMask(w);
      let dRe = 0;
      for (let i = 0; i < psi.length; i++) {
        if ((i & mask) === 0) {
          const j = i | mask;
          const a = psi[i];
          const b = psi[j];
          const daRe = 0.5 * (-s * a.re - c * b.re);
          const daIm = 0.5 * (-s * a.im - c * b.im);
          const dbRe = 0.5 * (c * a.re - s * b.re);
          const dbIm = 0.5 * (c * a.im - s * b.im);
          const l0 = lam[i];
          const l1 = lam[j];
          dRe += (l0.re * daRe + l0.im * daIm) + (l1.re * dbRe + l1.im * dbIm);
        }
      }
      grad[pIdx] = 2 * dRe;

      lam = applyRy(lam, w, -theta, numQubits);
    }
  }

  return { fidelity, grad, stateFinal: psiFinal };
}

function adjointFidelityGradReal(layout, params, targetReal, numQubits, paramIndexAtGate, ryCount) {
  const psi = executeLayoutReal(layout, params, numQubits);
  const dim = psi.length;
  let ov = 0;
  for (let i = 0; i < dim; i++) ov += targetReal[i] * psi[i];
  const fidelity = ov * ov;

  const lam = new Float64Array(dim);
  for (let i = 0; i < dim; i++) lam[i] = ov * targetReal[i];

  const grad = new Float64Array(ryCount);
  for (let gIdx = layout.length - 1; gIdx >= 0; gIdx--) {
    const [gate, wires] = layout[gIdx];
    const g = String(gate).toUpperCase();
    if (g === 'CNOT' || g === 'CX') {
      applyCnotRealInplace(psi, wires[0], wires[1], numQubits);
      applyCnotRealInplace(lam, wires[0], wires[1], numQubits);
    } else if (g === 'RY') {
      const w = Array.isArray(wires) ? wires[0] : Number(wires);
      const pIdx = paramIndexAtGate[gIdx];
      const theta = params[pIdx] ?? 0;
      applyRyRealInplace(psi, w, -theta, numQubits);

      const c = Math.cos(theta * 0.5);
      const s = Math.sin(theta * 0.5);
      const mask = 1 << (numQubits - 1 - w);
      let dRe = 0;
      for (let i = 0; i < dim; i++) {
        if ((i & mask) === 0) {
          const j = i | mask;
          const a = psi[i];
          const b = psi[j];
          dRe += lam[i] * 0.5 * (-s * a - c * b) + lam[j] * 0.5 * (c * a - s * b);
        }
      }
      grad[pIdx] = 2 * dRe;
      applyRyRealInplace(lam, w, -theta, numQubits);
    }
  }
  return { fidelity, grad };
}

export function computeImageReconstructionMetrics(targetImg, decodedImg) {
  let mse = 0;
  let mae = 0;
  const N = targetImg.length || FRQI_IMAGE_DIM;
  const total = N * N;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const diff = (targetImg[r]?.[c] ?? 0) - (decodedImg[r]?.[c] ?? 0);
      mse += diff * diff;
      mae += Math.abs(diff);
    }
  }
  mse /= total;
  mae /= total;
  const psnr = mse > 1e-10 ? 10 * Math.log10(1.0 / mse) : 99.9;
  return {
    mse: Number(mse.toFixed(5)),
    mae: Number(mae.toFixed(4)),
    psnrDb: Number(psnr.toFixed(2))
  };
}

export function computeRgbReconstructionMetrics(targetRgb, decodedRgb) {
  let mse = 0;
  let mae = 0;
  const N = targetRgb.length || MCRQI_IMAGE_DIM;
  const total = N * N * 3;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      for (let ch = 0; ch < 3; ch++) {
        const diff = (targetRgb[r]?.[c]?.[ch] ?? 0) - (decodedRgb[r]?.[c]?.[ch] ?? 0);
        mse += diff * diff;
        mae += Math.abs(diff);
      }
    }
  }
  mse /= total;
  mae /= total;
  const psnr = mse > 1e-10 ? 10 * Math.log10(1.0 / mse) : 99.9;
  return {
    mse: Number(mse.toFixed(5)),
    mae: Number(mae.toFixed(4)),
    psnrDb: Number(psnr.toFixed(2))
  };
}

function optimizeLowDepthStateReal(targetReal, numQubits, depth, architecture, iterations, lr) {
  const { layout, ryCount, cnotCount, parallelDepth } = buildLowDepthCircuitLayout(depth, numQubits, architecture);
  const paramIndexAtGate = new Int32Array(layout.length).fill(-1);
  let rIdx = 0;
  for (let i = 0; i < layout.length; i++) {
    if (String(layout[i][0]).toUpperCase() === 'RY') paramIndexAtGate[i] = rIdx++;
  }

  const params = new Float64Array(ryCount);
  params[0] = 0.15;
  for (let i = 1; i < numQubits; i++) params[i] = Math.PI / 2;
  for (let i = numQubits; i < ryCount; i++) {
    params[i] = (((i * 37) % 19) - 9) * 0.015;
  }

  const m = new Float64Array(ryCount);
  const v = new Float64Array(ryCount);
  const b1 = 0.9;
  const b2 = 0.999;
  const eps = 1e-8;
  const iters = Math.max(5, Math.min(60, iterations));
  const history = [];

  for (let it = 1; it <= iters; it++) {
    const { fidelity, grad } = adjointFidelityGradReal(layout, params, targetReal, numQubits, paramIndexAtGate, ryCount);
    history.push({
      iter: it,
      fidelity: Number(fidelity.toFixed(5)),
      loss: Number((1 - fidelity).toFixed(5))
    });
    for (let p = 0; p < ryCount; p++) {
      const g = -grad[p];
      m[p] = b1 * m[p] + (1 - b1) * g;
      v[p] = b2 * v[p] + (1 - b2) * g * g;
      const mHat = m[p] / (1 - Math.pow(b1, it));
      const vHat = v[p] / (1 - Math.pow(b2, it));
      params[p] -= (lr * mHat) / (Math.sqrt(vHat) + eps);
    }
  }

  const finalStateReal = executeLayoutReal(layout, params, numQubits);
  let ov = 0;
  for (let i = 0; i < finalStateReal.length; i++) ov += targetReal[i] * finalStateReal[i];
  const finalFidelity = Number((ov * ov).toFixed(5));

  return {
    layout,
    ryCount,
    cnotCount,
    parallelDepth,
    params,
    finalStateReal,
    finalFidelity,
    history
  };
}

/**
 * Compiles & trains an 11-qubit Low-Depth FRQI Circuit in the browser to approximate
 * a target 32x32 image, returning exact state fidelity, optimization trace, and decoded image.
 */
export function compileLowDepthFrqiCircuit({
  presetId = 'digit_3',
  customImage = null,
  depth = 4,
  architecture = 'center_sequential',
  iterations = 35,
  lr = 0.14
} = {}) {
  const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const targetImage = customImage ? resizeMatrixTo32x32(customImage, FRQI_IMAGE_DIM) : getLowDepthPresetImage(presetId);
  const targetStateComplex = encodeHierarchicalFrqiState(targetImage);
  const targetReal = Float64Array.from(targetStateComplex, a => a.re);
  const exactDecodedCheck = decodeHierarchicalFrqiState(targetStateComplex);
  const exactRoundTripMse = computeImageReconstructionMetrics(targetImage, exactDecodedCheck).mse;

  const opt = optimizeLowDepthStateReal(targetReal, FRQI_NUM_QUBITS, depth, architecture, iterations, lr);
  const finalStateComplex = Array.from(opt.finalStateReal, re => ({ re, im: 0 }));
  const decodedImage = decodeHierarchicalFrqiState(finalStateComplex);
  const metrics = computeImageReconstructionMetrics(targetImage, decodedImage);

  // Compare parallel depth vs staircase baseline
  const staircaseInfo = buildLowDepthCircuitLayout(depth, FRQI_NUM_QUBITS, 'staircase');
  const exactCircuitGates = Math.pow(4, FRQI_NUM_QUBITS - 1); // O(4^n) exact address scaling benchmark
  const tEnd = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    source: 'browser_frqi_compiler',
    numQubits: FRQI_NUM_QUBITS,
    stateDim: 1 << FRQI_NUM_QUBITS,
    depth,
    architecture,
    parallelDepth: opt.parallelDepth,
    staircaseParallelDepth: staircaseInfo.parallelDepth,
    exactO4nGates: exactCircuitGates,
    ryGateCount: opt.ryCount,
    cnotGateCount: opt.cnotCount,
    totalGateCount: opt.layout.length,
    circuitLayoutPreview: opt.layout.slice(0, 48),
    learnedParams: Array.from(opt.params, p => Number(p.toFixed(5))),
    targetImage,
    decodedImage,
    exactRoundTripMse,
    finalFidelity: opt.finalFidelity,
    metrics,
    history: opt.history,
    runtimeMs: Number((tEnd - tStart).toFixed(1))
  };
}

/**
 * Compiles & trains an 11-qubit Low-Depth MCRQI RGB Color Circuit (3 color qubits + 8 address qubits)
 * for 16x16 RGB images (Appendix of low_depth_circuits_mnist.ipynb).
 */
export function compileLowDepthMcrqiCircuit({
  presetId = 'cifar_ship',
  customRgbImage = null,
  depth = 4,
  architecture = 'center_sequential',
  iterations = 35,
  lr = 0.12
} = {}) {
  const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const targetRgb = customRgbImage || getLowDepthRgbPreset(presetId);
  const targetComplex = encodeHierarchicalMcrqiState(targetRgb);
  const targetReal = Float64Array.from(targetComplex, a => a.re);
  const exactDecoded = decodeHierarchicalMcrqiState(targetComplex, targetRgb.length);
  const exactRoundTripMse = computeRgbReconstructionMetrics(targetRgb, exactDecoded).mse;

  const opt = optimizeLowDepthStateReal(targetReal, MCRQI_NUM_QUBITS, depth, architecture, iterations, lr);
  const finalComplex = Array.from(opt.finalStateReal, re => ({ re, im: 0 }));
  const decodedRgb = decodeHierarchicalMcrqiState(finalComplex, targetRgb.length);
  const metrics = computeRgbReconstructionMetrics(targetRgb, decodedRgb);
  const tEnd = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    source: 'browser_mcrqi_compiler',
    numQubits: MCRQI_NUM_QUBITS,
    stateDim: 1 << MCRQI_NUM_QUBITS,
    imageDim: targetRgb.length,
    depth,
    architecture,
    parallelDepth: opt.parallelDepth,
    ryGateCount: opt.ryCount,
    cnotGateCount: opt.cnotCount,
    totalGateCount: opt.layout.length,
    circuitLayoutPreview: opt.layout.slice(0, 48),
    targetRgb,
    decodedRgb,
    exactRoundTripMse,
    finalFidelity: opt.finalFidelity,
    metrics,
    history: opt.history,
    runtimeMs: Number((tEnd - tStart).toFixed(1))
  };
}

/**
 * Reproduces Section 2 ("Reconstructing images from quantum states") of low_depth_circuits_mnist.ipynb:
 * Compiles a cohort of Digit 0 & Digit 1 samples at (depth, architecture), compares their fidelity
 * histograms (curved 0 vs straight 1), and returns the highest-fidelity original & reconstructed pair.
 */
export function runLowDepthFidelityDistribution({
  depth = 4,
  architecture = 'center_sequential',
  samplesPerClass = 8,
  iterations = 24
} = {}) {
  const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const fids0 = [];
  const fids1 = [];
  let best0 = { fidelity: -1, orig: null, rec: null };
  let best1 = { fidelity: -1, orig: null, rec: null };

  for (let i = 0; i < samplesPerClass; i++) {
    const img0 = getLowDepthPresetImage('digit_0', 100 + i, 2.2);
    const st0 = Float64Array.from(encodeHierarchicalFrqiState(img0), a => a.re);
    const c0 = optimizeLowDepthStateReal(st0, FRQI_NUM_QUBITS, depth, architecture, iterations, 0.15);
    fids0.push(c0.finalFidelity);
    if (c0.finalFidelity > best0.fidelity) {
      best0 = {
        fidelity: c0.finalFidelity,
        orig: img0,
        rec: decodeHierarchicalFrqiState(Array.from(c0.finalStateReal, re => ({ re, im: 0 })))
      };
    }

    const img1 = getLowDepthPresetImage('digit_1', 200 + i, 2.2);
    const st1 = Float64Array.from(encodeHierarchicalFrqiState(img1), a => a.re);
    const c1 = optimizeLowDepthStateReal(st1, FRQI_NUM_QUBITS, depth, architecture, iterations, 0.15);
    fids1.push(c1.finalFidelity);
    if (c1.finalFidelity > best1.fidelity) {
      best1 = {
        fidelity: c1.finalFidelity,
        orig: img1,
        rec: decodeHierarchicalFrqiState(Array.from(c1.finalStateReal, re => ({ re, im: 0 })))
      };
    }
  }

  // Build 10 histogram bins across [0.5, 1.0]
  const allF = [...fids0, ...fids1];
  const minBin = Math.max(0.4, Math.floor(Math.min(...allF) * 20) / 20);
  const binCount = 10;
  const binWidth = (1.0 - minBin) / binCount || 0.05;
  const bins = Array.from({ length: binCount }, (_, b) => {
    const lo = minBin + b * binWidth;
    const hi = lo + binWidth;
    const count0 = fids0.filter(f => f >= lo && (b === binCount - 1 ? f <= hi + 1e-6 : f < hi)).length;
    const count1 = fids1.filter(f => f >= lo && (b === binCount - 1 ? f <= hi + 1e-6 : f < hi)).length;
    return {
      label: `${lo.toFixed(2)}`,
      lo: Number(lo.toFixed(3)),
      hi: Number(hi.toFixed(3)),
      count0,
      count1
    };
  });

  const mean = (arr) => Number((arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length)).toFixed(4));
  const tEnd = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    depth,
    architecture,
    samplesPerClass,
    fidelities0: fids0,
    fidelities1: fids1,
    meanFidelity0: mean(fids0),
    meanFidelity1: mean(fids1),
    bins,
    bestDigit0: best0,
    bestDigit1: best1,
    runtimeMs: Number((tEnd - tStart).toFixed(1))
  };
}

/**
 * Builds Section 3 SO(4) Linear VQC Circuit from low_depth_circuits_mnist.ipynb:
 *   - First layer: RY(w) on w = 0..N_QUBITS-1
 *   - DEPTH layers of sequential SO(4) 2-qubit blocks on (j, j+1):
 *       CNOT(j, j+1) -> RY(j) -> RY(j+1) -> CNOT(j, j+1) -> RY(j) -> RY(j+1)
 *   Total params = N_QUBITS + (N_QUBITS - 1) * DEPTH * 4  (171 params at N=11, DEPTH=4).
 */
export function buildSo4VqcLayout(numQubits = FRQI_NUM_QUBITS, depth = 4) {
  const layout = [];
  for (let w = 0; w < numQubits; w++) layout.push(['RY', [w]]);
  for (let d = 0; d < depth; d++) {
    for (let j = 0; j < numQubits - 1; j++) {
      layout.push(['CNOT', [j, j + 1]]);
      layout.push(['RY', [j]]);
      layout.push(['RY', [j + 1]]);
      layout.push(['CNOT', [j, j + 1]]);
      layout.push(['RY', [j]]);
      layout.push(['RY', [j + 1]]);
    }
  }
  const numParams = numQubits + (numQubits - 1) * depth * 4;
  return { layout, numParams, numQubits, depth };
}

function so4VqcForwardAndZGradReal(initStateReal, layout, params, numQubits, paramIndexAtGate, numParams) {
  const psi = executeLayoutReal(layout, params, numQubits, initStateReal);
  const dim = psi.length;

  // Measure last wire q_{numQubits-1} (LSB in big-endian ordering: even = |0>, odd = |1>)
  let p0 = 0;
  let p1 = 0;
  for (let i = 0; i < dim; i += 2) {
    p0 += psi[i] * psi[i];
    p1 += psi[i + 1] * psi[i + 1];
  }

  // Adjoint lambda = Z_{N-1} |psi>
  const lam = new Float64Array(dim);
  for (let i = 0; i < dim; i += 2) {
    lam[i] = psi[i];
    lam[i + 1] = -psi[i + 1];
  }

  const dzDtheta = new Float64Array(numParams);
  for (let gIdx = layout.length - 1; gIdx >= 0; gIdx--) {
    const [gate, wires] = layout[gIdx];
    const g = String(gate).toUpperCase();
    if (g === 'CNOT' || g === 'CX') {
      applyCnotRealInplace(psi, wires[0], wires[1], numQubits);
      applyCnotRealInplace(lam, wires[0], wires[1], numQubits);
    } else if (g === 'RY') {
      const w = Array.isArray(wires) ? wires[0] : Number(wires);
      const pIdx = paramIndexAtGate[gIdx];
      const theta = params[pIdx] ?? 0;
      applyRyRealInplace(psi, w, -theta, numQubits);

      const c = Math.cos(theta * 0.5);
      const s = Math.sin(theta * 0.5);
      const mask = 1 << (numQubits - 1 - w);
      let dRe = 0;
      for (let i = 0; i < dim; i++) {
        if ((i & mask) === 0) {
          const j = i | mask;
          const a = psi[i];
          const b = psi[j];
          dRe += lam[i] * 0.5 * (-s * a - c * b) + lam[j] * 0.5 * (c * a - s * b);
        }
      }
      dzDtheta[pIdx] = 2 * dRe;
      applyRyRealInplace(lam, w, -theta, numQubits);
    }
  }
  return { p0, p1, dzDtheta };
}

/**
 * Trains the 11-qubit SO(4) Linear VQC Classifier (Section 3 of low_depth_circuits_mnist.ipynb)
 * on prepared FRQI image states (exact prepDepth=0 or low-depth prepDepth=2/4/8 states).
 */
export function trainLowDepthSo4VqcClassifier({
  digitPair = '0_1',
  prepDepth = 0,
  prepArchitecture = 'center_sequential',
  vqcDepth = 3,
  epochs = 10,
  batchSize = 8,
  samplesPerClass = 10,
  valFrac = 0.2,
  lr = 0.08,
  lossMode = 'log_probs',
  seed = 0
} = {}) {
  const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const [dA, dB] = digitPair === '0_7'
    ? ['digit_0', 'digit_7']
    : digitPair === '3_8'
      ? ['digit_3', 'digit_8']
      : ['digit_0', 'digit_1'];
  const digitLabels = digitPair === '0_7' ? [0, 7] : digitPair === '3_8' ? [3, 8] : [0, 1];

  const allStates = [];
  const allLabels = [];
  const allImages = [];
  const prepFids = [];

  for (let cls = 0; cls < 2; cls++) {
    const preset = cls === 0 ? dA : dB;
    for (let i = 0; i < samplesPerClass; i++) {
      const img = getLowDepthPresetImage(preset, seed * 97 + cls * 41 + i, 2.0);
      const exactReal = Float64Array.from(encodeHierarchicalFrqiState(img), a => a.re);
      allImages.push(img);
      allLabels.push(cls);
      if (prepDepth <= 0) {
        allStates.push(exactReal);
        prepFids.push(1.0);
      } else {
        const comp = optimizeLowDepthStateReal(exactReal, FRQI_NUM_QUBITS, prepDepth, prepArchitecture, 16, 0.16);
        allStates.push(comp.finalStateReal);
        prepFids.push(comp.finalFidelity);
      }
    }
  }

  const rng = createRng(seed + 7);
  const perm = Array.from({ length: allStates.length }, (_, i) => i);
  for (let i = perm.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const splitPt = Math.max(2, Math.floor(perm.length * (1 - valFrac)));
  const trIdx = perm.slice(0, splitPt);
  const vaIdx = perm.slice(splitPt);

  const { layout, numParams } = buildSo4VqcLayout(FRQI_NUM_QUBITS, vqcDepth);
  const paramIndexAtGate = new Int32Array(layout.length).fill(-1);
  let pPtr = 0;
  for (let i = 0; i < layout.length; i++) {
    if (String(layout[i][0]).toUpperCase() === 'RY') paramIndexAtGate[i] = pPtr++;
  }

  const params = new Float64Array(numParams);
  for (let i = 0; i < numParams; i++) params[i] = rng() * 2 * Math.PI;

  const m = new Float64Array(numParams);
  const v = new Float64Array(numParams);
  const b1 = 0.9;
  const b2 = 0.999;
  const eps = 1e-8;
  let stepCnt = 0;

  const evalSplit = (indices) => {
    let lossSum = 0;
    let hits = 0;
    const preds = [];
    for (let k = 0; k < indices.length; k++) {
      const idx = indices[k];
      const psi = executeLayoutReal(layout, params, FRQI_NUM_QUBITS, allStates[idx]);
      let p0 = 0;
      let p1 = 0;
      for (let i = 0; i < psi.length; i += 2) {
        p0 += psi[i] * psi[i];
        p1 += psi[i + 1] * psi[i + 1];
      }
      const lbl = allLabels[idx];
      let loss;
      if (lossMode === 'softmax_probs') {
        const mx = Math.max(p0, p1);
        const e0 = Math.exp(p0 - mx);
        const e1 = Math.exp(p1 - mx);
        const s0 = e0 / (e0 + e1);
        const s1 = e1 / (e0 + e1);
        loss = -Math.log((lbl === 0 ? s0 : s1) + 1e-12);
      } else {
        loss = -Math.log((lbl === 0 ? p0 : p1) + 1e-12);
      }
      lossSum += loss;
      const pred = p0 >= p1 ? 0 : 1;
      if (pred === lbl) hits++;
      if (k < 6) {
        preds.push({
          trueClass: digitLabels[lbl],
          predClass: digitLabels[pred],
          correct: pred === lbl,
          p0: Number(p0.toFixed(3)),
          p1: Number(p1.toFixed(3)),
          image: allImages[idx]
        });
      }
    }
    return {
      loss: Number((lossSum / Math.max(1, indices.length)).toFixed(4)),
      acc: Number(((hits / Math.max(1, indices.length)) * 100).toFixed(1)),
      preds
    };
  };

  const history = [];
  let latestValPreds = [];
  for (let ep = 1; ep <= epochs; ep++) {
    const bPerm = [...trIdx];
    for (let i = bPerm.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [bPerm[i], bPerm[j]] = [bPerm[j], bPerm[i]];
    }

    for (let start = 0; start < bPerm.length; start += batchSize) {
      const slice = bPerm.slice(start, start + batchSize);
      const gradAcc = new Float64Array(numParams);
      for (let bi = 0; bi < slice.length; bi++) {
        const sIdx = slice[bi];
        const lbl = allLabels[sIdx];
        const { p0, p1, dzDtheta } = so4VqcForwardAndZGradReal(
          allStates[sIdx],
          layout,
          params,
          FRQI_NUM_QUBITS,
          paramIndexAtGate,
          numParams
        );
        let dLdz;
        if (lossMode === 'softmax_probs') {
          const mx = Math.max(p0, p1);
          const e0 = Math.exp(p0 - mx);
          const e1 = Math.exp(p1 - mx);
          const s0 = e0 / (e0 + e1);
          const s1 = e1 / (e0 + e1);
          dLdz = 0.5 * ((s0 - (lbl === 0 ? 1 : 0)) - (s1 - (lbl === 1 ? 1 : 0)));
        } else {
          dLdz = lbl === 0 ? (-0.5 / (p0 + 1e-9)) : (0.5 / (p1 + 1e-9));
        }
        for (let p = 0; p < numParams; p++) gradAcc[p] += dLdz * dzDtheta[p];
      }

      stepCnt++;
      const invB = 1 / Math.max(1, slice.length);
      for (let p = 0; p < numParams; p++) {
        const g = gradAcc[p] * invB;
        m[p] = b1 * m[p] + (1 - b1) * g;
        v[p] = b2 * v[p] + (1 - b2) * g * g;
        const mHat = m[p] / (1 - Math.pow(b1, stepCnt));
        const vHat = v[p] / (1 - Math.pow(b2, stepCnt));
        params[p] -= (lr * mHat) / (Math.sqrt(vHat) + eps);
      }
    }

    const trEval = evalSplit(trIdx);
    const vaEval = evalSplit(vaIdx);
    latestValPreds = vaEval.preds;
    history.push({
      epoch: ep,
      trainLoss: trEval.loss,
      valLoss: vaEval.loss,
      trainAcc: trEval.acc,
      valAcc: vaEval.acc
    });
  }

  const meanPrepFid = Number((prepFids.reduce((a, b) => a + b, 0) / Math.max(1, prepFids.length)).toFixed(4));
  const tEnd = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    source: 'browser_so4_vqc',
    numQubits: FRQI_NUM_QUBITS,
    digitLabels,
    prepDepth,
    prepArchitecture,
    meanStatePrepFidelity: meanPrepFid,
    vqcDepth,
    numParams,
    lossMode,
    trainCount: trIdx.length,
    valCount: vaIdx.length,
    history,
    finalMetrics: history[history.length - 1] || {},
    samplePredictions: latestValPreds,
    runtimeMs: Number((tEnd - tStart).toFixed(1))
  };
}

/**
 * Executes a real PennyLane `low-depth-mnist` / `low-depth-fashion-mnist` / `low-depth-cifar-10`
 * backend payload (`circuit_layout` + `params_arr[sampleIdx]`) in-browser and decodes the image.
 */
export function executeExternalLowDepthSample(circuitLayout, paramsVector, labelName = 'Sample', datasetId = 'low-depth-mnist') {
  const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let maxWire = 10;
  for (let i = 0; i < circuitLayout.length; i++) {
    const ws = circuitLayout[i][1];
    if (Array.isArray(ws)) {
      for (const w of ws) if (w > maxWire) maxWire = w;
    } else if (Number(ws) > maxWire) {
      maxWire = Number(ws);
    }
  }
  const numQubits = Math.min(13, maxWire + 1);
  const state = executeLowDepthCircuitLayout(circuitLayout, paramsVector, numQubits);
  const isMcrqi = String(datasetId).toLowerCase().includes('cifar') || String(datasetId).toLowerCase().includes('imagenette');

  let decodedImage = null;
  let decodedRgb = null;
  if (isMcrqi && numQubits === 11) {
    decodedRgb = decodeHierarchicalMcrqiState(state, 16);
  } else if (isMcrqi && numQubits === 13) {
    decodedRgb = decodeHierarchicalMcrqiState(state, 32);
  } else if (isMcrqi && numQubits === 12) {
    // 12-qubit MCRQI (3 color qubits + 9 address qubits = 32x16 rectangular hierarchical layout) -> project to 16x16 RGB preview
    const n2 = 512;
    const scale = 4 * n2;
    const rgb16 = Array.from({ length: 16 }, () => Array.from({ length: 16 }, () => [0, 0, 0]));
    for (let r = 0; r < 16; r++) {
      for (let c = 0; c < 16; c++) {
        const addr = coordsToHierarchicalAddr(r, c, 4) * 2;
        const px = [0, 0, 0];
        for (let ch = 0; ch < 3; ch++) {
          const a0 = state[ch * n2 + addr] || { re: 0, im: 0 };
          const a1 = state[(ch + 4) * n2 + addr] || { re: 0, im: 0 };
          const p0 = a0.re * a0.re + a0.im * a0.im;
          const p1 = a1.re * a1.re + a1.im * a1.im;
          px[ch] = Number((Math.acos(Math.max(-1, Math.min(1, scale * (p0 - p1)))) / Math.PI).toFixed(4));
        }
        rgb16[r][c] = px;
      }
    }
    decodedRgb = rgb16;
  } else {
    decodedImage = numQubits === 11
      ? decodeHierarchicalFrqiState(state)
      : decodeHierarchicalFrqiState(state.slice(0, 2048));
  }

  const tEnd = typeof performance !== 'undefined' ? performance.now() : Date.now();

  let ryCount = 0;
  let cnotCount = 0;
  for (let i = 0; i < circuitLayout.length; i++) {
    if (String(circuitLayout[i][0]).toUpperCase() === 'RY') ryCount++;
    else cnotCount++;
  }

  return {
    source: 'pennylane_low_depth_data',
    datasetId,
    isMcrqi,
    labelName,
    numQubits,
    stateDim: state.length,
    ryGateCount: ryCount,
    cnotGateCount: cnotCount,
    totalGateCount: circuitLayout.length,
    decodedImage,
    decodedRgb,
    runtimeMs: Number((tEnd - tStart).toFixed(1))
  };
}
