import assert from 'node:assert';
import {
  QPU0_CZ_TOPOLOGY,
  QPU1_CZ_TOPOLOGY,
  prepareIrisPca2D,
  qpuForward4Q,
  qpuBackward4Q,
  runMultiQpuEnsembleExperiment
} from '../../src/quantum-engine/labs/ensemble-multi-qpu-engine.js';

console.log('🧪 Testing Multi-QPU Heterogeneous Quantum Ensemble Engine...');

// 1. PCA + [-pi, pi] scaling + 125/25 split
const pcaData = prepareIrisPca2D(1967, 125);
assert.strictEqual(pcaData.xTrain.length, 125);
assert.strictEqual(pcaData.xTest.length, 25);
for (const pt of pcaData.xAll) {
  assert.ok(pt[0] >= -Math.PI - 1e-9 && pt[0] <= Math.PI + 1e-9);
  assert.ok(pt[1] >= -Math.PI - 1e-9 && pt[1] <= Math.PI + 1e-9);
}

// 2. Finite-difference verification of 3-observable 4Q adjoint backward pass
const xProbe = pcaData.xTrain[0];
const p = Float64Array.from({ length: 24 }, (_, i) => ((i * 13) % 11 - 5) * 0.12);
const dLogits = [0.4, -0.7, 1.1];
const fwd = qpuForward4Q(xProbe, p, QPU0_CZ_TOPOLOGY);
const grad = qpuBackward4Q(p, QPU0_CZ_TOPOLOGY, fwd.re, fwd.im, dLogits);
const eps = 1e-6;
for (const idx of [0, 7, 14, 23]) {
  const pp = new Float64Array(p); pp[idx] += eps;
  const pm = new Float64Array(p); pm[idx] -= eps;
  const fp = qpuForward4Q(xProbe, pp, QPU0_CZ_TOPOLOGY).logits;
  const fm = qpuForward4Q(xProbe, pm, QPU0_CZ_TOPOLOGY).logits;
  const lP = dLogits[0] * fp[0] + dLogits[1] * fp[1] + dLogits[2] * fp[2];
  const lM = dLogits[0] * fm[0] + dLogits[1] * fm[1] + dLogits[2] * fm[2];
  const fd = (lP - lM) / (2 * eps);
  assert.ok(Math.abs(grad[idx] - fd) < 1e-6, `grad mismatch at ${idx}: ${grad[idx]} vs ${fd}`);
}

// 3. Joint ensemble beats both individual QPUs & shows specialization
const res = runMultiQpuEnsembleExperiment({ epochs: 25, lr: 0.16, temperature: 2.4, ensembleRule: 'max_confidence', seed: 1967 });
assert.ok(res.trainEnsAcc >= Math.max(res.trainQpu0Acc, res.trainQpu1Acc),
  `Ensemble train acc (${res.trainEnsAcc}%) should be >= individual QPUs (${res.trainQpu0Acc}%, ${res.trainQpu1Acc}%)`);
assert.ok(res.testEnsAcc >= 85, `Expected test ensemble acc >= 85%, got ${res.testEnsAcc}%`);
assert.ok(res.qpu0ChosenCount > 0 && res.qpu1ChosenCount > 0, 'Both QPUs must participate in ensemble specialization');
assert.strictEqual(res.qpu0ChosenCount + res.qpu1ChosenCount, 150);
assert.ok(QPU1_CZ_TOPOLOGY.length === 3);

console.log('✅ All Multi-QPU Ensemble unit tests passed!');
