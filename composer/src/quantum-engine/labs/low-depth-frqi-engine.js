/**
 * Low-Depth Quantum Image Circuits (FRQI / MCRQI) — 11-Qubit Engine
 * Reference: PennyLane Demo `low_depth_circuits_mnist` &
 *            "Typical Machine Learning Datasets as Low-Depth Quantum Circuits"
 *
 * Implements:
 *   - Exact 11-qubit Hierarchical FRQI Statevector Encoding (32x32 = 1024 pixels + 1 color qubit = 2048 amplitudes)
 *   - Exact PennyLane Inverse FRQI Decoding (`np.transpose(..., [*range(1, n, 2), *range(2, n+1, 2)])` + arccos)
 *   - Brickwork Hardware-Efficient Low-Depth RY + CNOT circuit generator (d=2, 4, 8)
 *   - Exact execution of PennyLane backend `circuit_layout_d4` / `circuit_layout_d8` & `params_d4` / `params_d8`
 *   - Exact Reverse-Mode Adjoint FRQI Circuit Compiler (fast <250ms optimization in browser)
 *   - Crisp 32x32 handwritten digit & Fashion presets + live pixel drawing support
 */

import {
  createZeroState,
  applyRy,
  applyCNOT,
  innerProduct
} from './nqubit-statevector.js';

export const FRQI_NUM_QUBITS = 11; // 1 color wire (wire 0) + 10 address wires (wires 1..10 => 32x32)
export const FRQI_IMAGE_DIM = 32;

// Vector-rasterized crisp 32x32 MNIST/Fashion-style sample presets (0..1 grayscale)
function rasterizeDigitPreset(kind = 'digit_3') {
  const N = FRQI_IMAGE_DIM;
  const img = Array.from({ length: N }, () => new Float64Array(N));

  const addStroke = (x0, y0, x1, y1, radius = 2.0) => {
    const steps = 48;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = x0 + t * (x1 - x0);
      const cy = y0 + t * (y1 - y0);
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const d = Math.hypot(c - cx, r - cy);
          if (d < radius + 1.1) {
            const val = Math.exp(-(d * d) / (radius * radius * 0.85));
            if (val > img[r][c]) img[r][c] = val;
          }
        }
      }
    }
  };

  const addArc = (cx, cy, rx, ry, aStart, aEnd, radius = 1.9) => {
    const steps = 64;
    for (let s = 0; s <= steps; s++) {
      const a = aStart + (s / steps) * (aEnd - aStart);
      const x = cx + rx * Math.cos(a);
      const y = cy + ry * Math.sin(a);
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const d = Math.hypot(c - x, r - y);
          if (d < radius + 1.1) {
            const val = Math.exp(-(d * d) / (radius * radius * 0.85));
            if (val > img[r][c]) img[r][c] = val;
          }
        }
      }
    }
  };

  if (kind === 'digit_0') {
    addArc(15.5, 15.5, 7.2, 10.2, 0, Math.PI * 2, 2.0);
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
  { id: 'digit_3', label: 'MNIST Digit "3" (32×32)', category: 'Handwritten Digit' },
  { id: 'digit_0', label: 'MNIST Digit "0" (32×32)', category: 'Handwritten Digit' },
  { id: 'digit_7', label: 'MNIST Digit "7" (32×32)', category: 'Handwritten Digit' },
  { id: 'digit_8', label: 'MNIST Digit "8" (32×32)', category: 'Handwritten Digit' },
  { id: 'tshirt', label: 'Fashion-MNIST "T-Shirt" (32×32)', category: 'Apparel Silhouette' }
];

export function getLowDepthPresetImage(presetId = 'digit_3') {
  return rasterizeDigitPreset(presetId);
}

/**
 * Resize arbitrary 2D pixel matrix (e.g., 28x28 MNIST or uploaded image) to 32x32 bilinearly.
 */
export function resizeMatrixTo32x32(matrix) {
  const srcH = matrix.length;
  const srcW = matrix[0]?.length || srcH;
  if (srcH === 32 && srcW === 32) return matrix;
  const out = [];
  for (let r = 0; r < 32; r++) {
    const row = [];
    const sr = (r / 31) * (srcH - 1);
    const r0 = Math.floor(sr);
    const r1 = Math.min(srcH - 1, r0 + 1);
    const fr = sr - r0;
    for (let c = 0; c < 32; c++) {
      const sc = (c / 31) * (srcW - 1);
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
 * Computes hierarchical 10-bit quadtree address from (row, col) in 0..31:
 * Bit order: (r4, c4, r3, c3, r2, c2, r1, c1, r0, c0) — matches PennyLane's
 * `np.transpose(images, [0, *range(1, n, 2), *range(2, n+1, 2)])`.
 */
function coordsToHierarchicalAddr(row, col) {
  let addr = 0;
  for (let k = 4; k >= 0; k--) {
    const rBit = (row >> k) & 1;
    const cBit = (col >> k) & 1;
    addr = (addr << 2) | (rBit << 1) | cBit;
  }
  return addr;
}

function hierarchicalAddrToCoords(addr) {
  let row = 0;
  let col = 0;
  for (let k = 4; k >= 0; k--) {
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
  const norm = 1 / 32; // 1 / sqrt(2^10)
  const state = new Array(1 << FRQI_NUM_QUBITS);
  for (let i = 0; i < state.length; i++) state[i] = { re: 0, im: 0 };

  for (let r = 0; r < FRQI_IMAGE_DIM; r++) {
    for (let c = 0; c < FRQI_IMAGE_DIM; c++) {
      const px = Math.min(1, Math.max(0, image32[r]?.[c] ?? 0));
      const theta = (Math.PI / 2) * px;
      const addr = coordsToHierarchicalAddr(r, c);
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
    const a0 = state11Q[addr];
    const a1 = state11Q[1024 + addr];
    const p0 = a0.re * a0.re + a0.im * a0.im;
    const p1 = a1.re * a1.re + a1.im * a1.im;
    const cosPiVal = Math.max(-1, Math.min(1, scale * (p0 - p1)));
    const pixel = Math.acos(cosPiVal) / Math.PI;
    const { row, col } = hierarchicalAddrToCoords(addr);
    img[row][col] = Number(pixel.toFixed(4));
  }
  return img;
}

/**
 * Builds PennyLane-format `circuit_layout` (`["RY", [wire]]` & `["CNOT", [c, t]]`)
 * for depth d brickwork entangling ansatz on `numQubits = 11` wires.
 */
export function buildLowDepthBrickworkLayout(depth = 4, numQubits = FRQI_NUM_QUBITS) {
  const layout = [];
  let ryCount = 0;

  // Initial local rotation layer
  for (let w = 0; w < numQubits; w++) {
    layout.push(['RY', [w]]);
    ryCount++;
  }

  for (let d = 0; d < depth; d++) {
    const start = d % 2;
    for (let w = start; w < numQubits - 1; w += 2) {
      layout.push(['CNOT', [w, w + 1]]);
      layout.push(['RY', [w]]);
      layout.push(['RY', [w + 1]]);
      ryCount += 2;
    }
  }

  const cnotCount = layout.length - ryCount;
  return { layout, ryCount, cnotCount, numQubits, depth };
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

/**
 * Exact reverse-mode adjoint gradient of Overlap Fidelity F = |<target | psi(params)>|^2
 * through any RY + CNOT `circuit_layout` on 11 qubits.
 */
export function computeLowDepthAdjointFidelityGrad(layout, params, targetState, numQubits = FRQI_NUM_QUBITS) {
  const psiFinal = executeLowDepthCircuitLayout(layout, params, numQubits);
  const ov = innerProduct(targetState, psiFinal); // <target | psi>
  const fidelity = ov.re * ov.re + ov.im * ov.im;

  // Map each gate index to its RY parameter index
  const paramIndexAtGate = new Int32Array(layout.length).fill(-1);
  let ryIdx = 0;
  for (let i = 0; i < layout.length; i++) {
    if (String(layout[i][0]).toUpperCase() === 'RY') {
      paramIndexAtGate[i] = ryIdx++;
    }
  }

  // Adjoint lambda starts at alpha * |target>, where alpha = <target | psi>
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

      // Step psi backward before gate: psi_before = Ry(-theta) psi_after
      psi = applyRy(psi, w, -theta, numQubits);

      // d/dtheta Ry(theta) |psi_before> on wire w:
      // For each pair (i0, i1), d/dt [a; b] = 0.5 * [-b; a] after applying Ry(theta)
      // Specifically: d|psi_after>/dtheta = applyRy(theta) applied to (-i/2 Y)|psi_before>
      // Or simpler: compute dpsi_local directly using Ry'(theta) on psi_before, and dot with lam!
      const c = Math.cos(theta / 2);
      const s = Math.sin(theta / 2);
      const mask = wireMask(w);
      let dRe = 0;
      for (let i = 0; i < psi.length; i++) {
        if ((i & mask) === 0) {
          const j = i | mask;
          const a = psi[i];
          const b = psi[j];
          // d/dt (c a - s b) = 0.5 * (-s a - c b)
          const daRe = 0.5 * (-s * a.re - c * b.re);
          const daIm = 0.5 * (-s * a.im - c * b.im);
          // d/dt (s a + c b) = 0.5 * (c a - s b)
          const dbRe = 0.5 * (c * a.re - s * b.re);
          const dbIm = 0.5 * (c * a.im - s * b.im);
          const l0 = lam[i];
          const l1 = lam[j];
          dRe += (l0.re * daRe + l0.im * daIm) + (l1.re * dbRe + l1.im * dbIm);
        }
      }
      grad[pIdx] = 2 * dRe;

      // Step lam backward: lam_before = Ry(theta)^dagger lam_after = Ry(-theta) lam_after
      lam = applyRy(lam, w, -theta, numQubits);
    }
  }

  return { fidelity, grad, stateFinal: psiFinal };
}

export function computeImageReconstructionMetrics(targetImg, decodedImg) {
  let mse = 0;
  let mae = 0;
  const total = FRQI_IMAGE_DIM * FRQI_IMAGE_DIM;
  for (let r = 0; r < FRQI_IMAGE_DIM; r++) {
    for (let c = 0; c < FRQI_IMAGE_DIM; c++) {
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

/**
 * Compiles & trains an 11-qubit Low-Depth FRQI Brickwork Circuit in the browser to approximate
 * a target 32x32 image, returning exact state fidelity, optimization trace, and decoded image.
 */
export function compileLowDepthFrqiCircuit({
  presetId = 'digit_3',
  customImage = null,
  depth = 4,
  iterations = 35,
  lr = 0.14
} = {}) {
  const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const targetImage = customImage ? resizeMatrixTo32x32(customImage) : getLowDepthPresetImage(presetId);
  const targetState = encodeHierarchicalFrqiState(targetImage);
  const exactDecodedCheck = decodeHierarchicalFrqiState(targetState);
  const exactRoundTripMse = computeImageReconstructionMetrics(targetImage, exactDecodedCheck).mse;

  const { layout, ryCount, cnotCount } = buildLowDepthBrickworkLayout(depth, FRQI_NUM_QUBITS);
  const params = new Float64Array(ryCount);
  // Hadamard-like warm start on address wires (wires 1..10 -> Ry(pi/2)) gives uniform pixel prior!
  for (let i = 1; i < FRQI_NUM_QUBITS; i++) {
    params[i] = Math.PI / 2;
  }
  params[0] = 0.15;
  for (let i = FRQI_NUM_QUBITS; i < ryCount; i++) {
    params[i] = (((i * 37) % 19) - 9) * 0.015;
  }

  const m = new Float64Array(ryCount);
  const v = new Float64Array(ryCount);
  const b1 = 0.9;
  const b2 = 0.999;
  const eps = 1e-8;
  const iters = Math.max(5, Math.min(60, iterations));
  const history = [];
  let latestState = null;

  for (let it = 1; it <= iters; it++) {
    const { fidelity, grad, stateFinal } = computeLowDepthAdjointFidelityGrad(
      layout,
      params,
      targetState,
      FRQI_NUM_QUBITS
    );
    latestState = stateFinal;
    history.push({
      iter: it,
      fidelity: Number(fidelity.toFixed(5)),
      loss: Number((1 - fidelity).toFixed(5))
    });

    // Maximize fidelity (gradient ascent on +F -> Adam on -grad)
    for (let p = 0; p < ryCount; p++) {
      const g = -grad[p];
      m[p] = b1 * m[p] + (1 - b1) * g;
      v[p] = b2 * v[p] + (1 - b2) * g * g;
      const mHat = m[p] / (1 - Math.pow(b1, it));
      const vHat = v[p] / (1 - Math.pow(b2, it));
      params[p] -= (lr * mHat) / (Math.sqrt(vHat) + eps);
    }
  }

  const finalState = executeLowDepthCircuitLayout(layout, params, FRQI_NUM_QUBITS);
  const finalOv = innerProduct(targetState, finalState);
  const finalFidelity = Number((finalOv.re * finalOv.re + finalOv.im * finalOv.im).toFixed(5));
  const decodedImage = decodeHierarchicalFrqiState(finalState);
  const metrics = computeImageReconstructionMetrics(targetImage, decodedImage);
  const tEnd = typeof performance !== 'undefined' ? performance.now() : Date.now();
  void latestState;

  return {
    source: 'browser_frqi_compiler',
    numQubits: FRQI_NUM_QUBITS,
    stateDim: 1 << FRQI_NUM_QUBITS,
    depth,
    ryGateCount: ryCount,
    cnotGateCount: cnotCount,
    totalGateCount: layout.length,
    circuitLayoutPreview: layout.slice(0, 48),
    learnedParams: Array.from(params, p => Number(p.toFixed(5))),
    targetImage,
    decodedImage,
    exactRoundTripMse,
    finalFidelity,
    metrics,
    history,
    runtimeMs: Number((tEnd - tStart).toFixed(1))
  };
}

/**
 * Executes a real PennyLane `low-depth-mnist` / `low-depth-fashion-mnist` backend payload
 * (`circuit_layout` + `params_arr[sampleIdx]`) on all 11 qubits in-browser and decodes the image.
 */
export function executeExternalLowDepthSample(circuitLayout, paramsVector, labelName = 'Sample') {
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
  const numQubits = Math.min(12, maxWire + 1);
  const state = executeLowDepthCircuitLayout(circuitLayout, paramsVector, numQubits);
  const decodedImage = numQubits === 11
    ? decodeHierarchicalFrqiState(state)
    : decodeHierarchicalFrqiState(state.slice(0, 2048));
  const tEnd = typeof performance !== 'undefined' ? performance.now() : Date.now();

  let ryCount = 0;
  let cnotCount = 0;
  for (let i = 0; i < circuitLayout.length; i++) {
    if (String(circuitLayout[i][0]).toUpperCase() === 'RY') ryCount++;
    else cnotCount++;
  }

  return {
    source: 'pennylane_low_depth_data',
    labelName,
    numQubits,
    stateDim: state.length,
    ryGateCount: ryCount,
    cnotGateCount: cnotCount,
    totalGateCount: circuitLayout.length,
    decodedImage,
    runtimeMs: Number((tEnd - tStart).toFixed(1))
  };
}
