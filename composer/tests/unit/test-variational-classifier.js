import assert from 'node:assert';
import {
  verifyMottonenStatePrep,
  trainParityVariationalClassifier,
  trainIrisBinaryMottonenClassifier,
  trainMulticlassMarginClassifier
} from '../../src/quantum-engine/labs/variational-classifiers.js';

console.log('🧪 Testing PennyLane Variational Classifiers (Parity · Möttönen Iris · Multiclass OvA)...');

// 1. Cell 306 Möttönen State-Preparation exactness check
const probe = verifyMottonenStatePrep([0.53896774, 0.79503606, 0.27826503, 0.0]);
assert.ok(Number(probe.maxError) < 1e-7, `Möttönen state prep max error must be <1e-7, got ${probe.maxError}`);

// 2. 4-Qubit BasisState Parity Classifier (L=2 notebook default)
const parityRes = trainParityVariationalClassifier({ layers: 2, iterations: 100 });
assert.strictEqual(parityRes.finalMetrics.trainAcc, 100);
assert.strictEqual(parityRes.finalMetrics.testAcc, 100);

// 3. 2-Qubit Möttönen Amplitude Binary Iris Classifier (0v1 and 0v2)
const iris01 = trainIrisBinaryMottonenClassifier({ layers: 6, iterations: 60, classPair: '0v1' });
assert.strictEqual(iris01.finalMetrics.trainAcc, 100);
assert.strictEqual(iris01.finalMetrics.testAcc, 100);

const iris02 = trainIrisBinaryMottonenClassifier({ layers: 6, iterations: 60, classPair: '0v2' });
assert.strictEqual(iris02.finalMetrics.trainAcc, 100);
assert.strictEqual(iris02.finalMetrics.testAcc, 100);

// 4. 3-Class UCI Iris One-vs-All Margin Classifier
const multi = trainMulticlassMarginClassifier({ layers: 6, iterations: 80, margin: 0.15, batchSize: 12, lr: 0.04 });
assert.ok(multi.finalMetrics.testAcc >= 90, `Iris 3-class OvA test acc expected >=90%, got ${multi.finalMetrics.testAcc}%`);

console.log('✅ All Variational Classifier unit tests passed!');
