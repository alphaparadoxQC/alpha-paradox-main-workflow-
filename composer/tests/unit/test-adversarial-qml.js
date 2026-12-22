import assert from 'node:assert';
import {
  PLUS_MINUS_CLASSES,
  generatePlusMinusDataset,
  selLossAndGrads,
  runAdversarialQmlExperiment
} from '../../src/quantum-engine/labs/adversarial-qml-engine.js';

console.log('🧪 Testing Adversarial QML Engine (PlusMinus · SEL Adjoint · FGSM/PGD · Defense)...');

assert.strictEqual(PLUS_MINUS_CLASSES.length, 4);
const ds = generatePlusMinusDataset(32, 16, 1337);
assert.strictEqual(ds.train.X.length, 32);
assert.strictEqual(ds.train.X[0].length, 256);
assert.strictEqual(ds.test.X.length, 16);

// 1. Finite-difference verification of single-pass multi-observable adjoint (dL/dw, dL/db, dL/dx)
const nQ = 6;
const nL = 6;
const slots = nQ * nL * 3;
const x0 = ds.train.X[0];
const y0 = ds.train.y[0];
const w = Float64Array.from({ length: slots }, (_, i) => ((i * 17) % 13 - 6) * 0.08);
const b = Float64Array.from({ length: slots }, (_, i) => ((i * 23) % 11 - 5) * 0.08);

const { gradW, gradB, gradX } = selLossAndGrads(x0, y0, w, b, nQ, nL);
const eps = 1e-6;

for (const idx of [0, 19, slots - 1]) {
  const wp = new Float64Array(w); wp[idx] += eps;
  const wm = new Float64Array(w); wm[idx] -= eps;
  const fdW = (selLossAndGrads(x0, y0, wp, b, nQ, nL).loss - selLossAndGrads(x0, y0, wm, b, nQ, nL).loss) / (2 * eps);
  assert.ok(Math.abs(gradW[idx] - fdW) < 1e-6, `gradW mismatch at ${idx}: ${gradW[idx]} vs ${fdW}`);

  const bp = new Float64Array(b); bp[idx] += eps;
  const bm = new Float64Array(b); bm[idx] -= eps;
  const fdB = (selLossAndGrads(x0, y0, w, bp, nQ, nL).loss - selLossAndGrads(x0, y0, w, bm, nQ, nL).loss) / (2 * eps);
  assert.ok(Math.abs(gradB[idx] - fdB) < 1e-6, `gradB mismatch at ${idx}: ${gradB[idx]} vs ${fdB}`);
}

for (const xi of [0, 42, 127, 255]) {
  const xp = new Float64Array(x0); xp[xi] += eps;
  const xm = new Float64Array(x0); xm[xi] -= eps;
  const fdX = (selLossAndGrads(xp, y0, w, b, nQ, nL).loss - selLossAndGrads(xm, y0, w, b, nQ, nL).loss) / (2 * eps);
  assert.ok(Math.abs(gradX[xi] - fdX) < 1e-6, `gradX mismatch at ${xi}: ${gradX[xi]} vs ${fdX}`);
}

// 2. End-to-end attack, fixed adversarial retraining & classical MLP sweep
const res = runAdversarialQmlExperiment({
  numQubits: 6,
  numLayers: 10,
  epochs: 6,
  retrainEpochs: 3,
  attackType: 'pgd',
  epsilon: 0.12,
  alpha: 0.03,
  pgdIters: 6,
  lipschitzLambda: 0.002,
  seed: 1337
});

assert.ok(res.qmlBenignAcc >= 70, `Expected clean QML acc >= 70%, got ${res.qmlBenignAcc}%`);
assert.ok(res.qmlAdvAccBefore < res.qmlBenignAcc, 'PGD attack must reduce clean QML accuracy');
assert.ok(res.qmlAdvAccTransfer >= res.qmlAdvAccBefore, 'Fixed adversarial retraining must improve robustness on attacked set');
assert.strictEqual(res.epsilonSweep.length, 5);
assert.strictEqual(res.visualSamples.length, 4);

console.log('✅ All Adversarial QML unit tests passed!');
