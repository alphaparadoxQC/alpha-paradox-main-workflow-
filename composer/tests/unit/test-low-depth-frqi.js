import assert from 'node:assert';
import {
  LOW_DEPTH_IMAGE_PRESETS,
  LOW_DEPTH_RGB_PRESETS,
  LOW_DEPTH_ARCHITECTURES,
  getLowDepthPresetImage,
  getLowDepthRgbPreset,
  encodeHierarchicalFrqiState,
  decodeHierarchicalFrqiState,
  encodeHierarchicalMcrqiState,
  decodeHierarchicalMcrqiState,
  buildLowDepthCircuitLayout,
  compileLowDepthFrqiCircuit,
  compileLowDepthMcrqiCircuit,
  runLowDepthFidelityDistribution,
  trainLowDepthSo4VqcClassifier,
  computeImageReconstructionMetrics,
  computeRgbReconstructionMetrics,
  executeExternalLowDepthSample
} from '../../src/quantum-engine/labs/low-depth-frqi-engine.js';

console.log('🧪 Testing Low-Depth Quantum Image Circuits (FRQI / MCRQI / MPS / SO(4) VQC)...');

assert.ok(LOW_DEPTH_IMAGE_PRESETS.length >= 6);
assert.ok(LOW_DEPTH_RGB_PRESETS.length >= 3);
assert.ok(LOW_DEPTH_ARCHITECTURES.length === 3);

// 1. Exact 11Q FRQI round-trip
const img0 = getLowDepthPresetImage('digit_0');
const frqiState = encodeHierarchicalFrqiState(img0);
assert.strictEqual(frqiState.length, 2048);
const normFrqi = frqiState.reduce((acc, a) => acc + a.re * a.re + a.im * a.im, 0);
assert.ok(Math.abs(normFrqi - 1.0) < 1e-10, `FRQI state must be normalized, got ${normFrqi}`);
const dec0 = decodeHierarchicalFrqiState(frqiState);
const frqiErr = computeImageReconstructionMetrics(img0, dec0);
assert.ok(frqiErr.mse < 1e-7, `FRQI round-trip MSE must be <1e-7, got ${frqiErr.mse}`);

// 2. Exact 11Q MCRQI RGB round-trip
const shipRgb = getLowDepthRgbPreset('cifar_ship');
const mcrqiState = encodeHierarchicalMcrqiState(shipRgb);
assert.strictEqual(mcrqiState.length, 2048);
const normMcrqi = mcrqiState.reduce((acc, a) => acc + a.re * a.re + a.im * a.im, 0);
assert.ok(Math.abs(normMcrqi - 1.0) < 1e-10, `MCRQI state must be normalized, got ${normMcrqi}`);
const decRgb = decodeHierarchicalMcrqiState(mcrqiState, 16);
const mcrqiErr = computeRgbReconstructionMetrics(shipRgb, decRgb);
assert.ok(mcrqiErr.mse < 1e-7, `MCRQI round-trip MSE must be <1e-7, got ${mcrqiErr.mse}`);

// 3. Mixed-Canonical Center-Sequential parallel depth < Right-Canonical Staircase
const centerLayout = buildLowDepthCircuitLayout(4, 11, 'center_sequential');
const stairLayout = buildLowDepthCircuitLayout(4, 11, 'staircase');
assert.ok(centerLayout.parallelDepth < stairLayout.parallelDepth,
  `Mixed-canonical depth (${centerLayout.parallelDepth}) must be strictly smaller than staircase (${stairLayout.parallelDepth})`);

// 4. Reverse-mode adjoint FRQI & MCRQI compilation
const frqiComp = compileLowDepthFrqiCircuit({ presetId: 'digit_1', depth: 4, architecture: 'center_sequential', iterations: 25 });
assert.ok(frqiComp.finalFidelity > 0.78, `Digit 1 d=4 fidelity expected >0.78, got ${frqiComp.finalFidelity}`);

const mcrqiComp = compileLowDepthMcrqiCircuit({ presetId: 'cifar_ship', depth: 4, architecture: 'center_sequential', iterations: 25 });
assert.ok(mcrqiComp.finalFidelity > 0.85, `MCRQI ship d=4 fidelity expected >0.85, got ${mcrqiComp.finalFidelity}`);

// 5. External sample execution (both grayscale & CIFAR MCRQI)
const extGray = executeExternalLowDepthSample(frqiComp.circuitLayoutPreview, frqiComp.learnedParams, 'MNIST 1', 'low-depth-mnist');
assert.ok(extGray.decodedImage && extGray.decodedImage.length === 32);

// 6. Digit 0 vs 1 Fidelity Distribution
const hist = runLowDepthFidelityDistribution({ depth: 4, architecture: 'center_sequential', samplesPerClass: 4, iterations: 18 });
assert.strictEqual(hist.fidelities0.length, 4);
assert.strictEqual(hist.fidelities1.length, 4);
assert.ok(hist.meanFidelity1 >= hist.meanFidelity0, 'Digit 1 mean fidelity should be >= Digit 0 at shallow depth');

// 7. 11Q SO(4) VQC Classifier (Section 3)
const vqc = trainLowDepthSo4VqcClassifier({
  digitPair: '0_1',
  prepDepth: 0,
  vqcDepth: 3,
  epochs: 12,
  batchSize: 8,
  samplesPerClass: 15,
  lr: 0.08,
  lossMode: 'log_probs',
  seed: 0
});
assert.strictEqual(vqc.numParams, 11 + 10 * 3 * 4);
assert.ok(vqc.finalMetrics.valAcc >= 80, `SO(4) VQC validation accuracy expected >=80%, got ${vqc.finalMetrics.valAcc}%`);

console.log('✅ All Low-Depth FRQI / MCRQI / Mixed-Canonical MPS / SO(4) VQC tests passed!');
