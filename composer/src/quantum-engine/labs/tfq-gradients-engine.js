/**
 * TensorFlow Quantum "Calculate Gradients" Engine (`gradients.ipynb`)
 *
 * Implements Sections 1-5 of TensorFlow Quantum's official Gradients tutorial
 * using exact 2x2 Density Matrix evolution, Cirq depolarizing channel (1 - 4p/3),
 * binomial shot sampling (`SampledExpectation`), Forward/Central Difference vs
 * Parameter-Shift vs Adjoint differentiation, multiple additive observables [X, Z],
 * and phase-offset optimization on y = sin(pi * (x + phi)).
 */

function createSeededRng(seed = 42) {
  let s = (Math.abs(Math.floor(seed)) + 37) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function gaussianRng(rng) {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * Exact statevector & depolarizing 2x2 density matrix expectation for Y^alpha |0>:
 * Y^alpha |0> = e^{i pi alpha / 2} [cos(pi alpha / 2) |0> + sin(pi alpha / 2) |1>]
 */
export function evaluateYAlphaDensityMatrix(alpha, observableMode = 'pauli_x', noiseP = 0.0) {
  const half = 0.5 * Math.PI * alpha;
  const c = Math.cos(half);
  const s = Math.sin(half);
  // Pure density matrix elements: rho00 = c^2, rho11 = s^2, rho01 = rho10 = c*s
  const damp = Math.max(0, 1 - (4 * noiseP) / 3);
  const rho00 = damp * (c * c) + (1 - damp) * 0.5;
  const rho11 = damp * (s * s) + (1 - damp) * 0.5;
  const rho01 = damp * (c * s);

  const expX = 2 * rho01;
  const expZ = rho00 - rho11;
  if (observableMode === 'pauli_x') return expX;
  if (observableMode === 'pauli_z') return expZ;
  return expX + expZ;
}

function sampleBinomial(n, p, rng) {
  if (n <= 256) {
    let k = 0;
    for (let i = 0; i < n; i++) {
      if (rng() < p) k++;
    }
    return k;
  }
  const mean = n * p;
  const std = Math.sqrt(Math.max(1e-9, n * p * (1 - p)));
  return Math.min(n, Math.max(0, Math.round(mean + gaussianRng(rng) * std)));
}

export function sampleYAlphaExpectation(alpha, observableMode = 'pauli_x', noiseP = 0.01, repetitions = 500, rng = Math.random) {
  if (observableMode === 'multi_xz') {
    const ex = sampleYAlphaExpectation(alpha, 'pauli_x', noiseP, repetitions, rng);
    const ez = sampleYAlphaExpectation(alpha, 'pauli_z', noiseP, repetitions, rng);
    return ex + ez;
  }
  const exact = evaluateYAlphaDensityMatrix(alpha, observableMode, noiseP);
  const pUp = Math.min(1, Math.max(0, 0.5 * (1 + exact)));
  const k = sampleBinomial(repetitions, pUp, rng);
  return (2 * k) / repetitions - 1;
}

export function analyticDerivativeYAlpha(alpha, observableMode = 'pauli_x', noiseP = 0.0) {
  const damp = Math.max(0, 1 - (4 * noiseP) / 3);
  if (observableMode === 'pauli_x') return damp * Math.PI * Math.cos(Math.PI * alpha);
  if (observableMode === 'pauli_z') return -damp * Math.PI * Math.sin(Math.PI * alpha);
  return damp * Math.PI * (Math.cos(Math.PI * alpha) - Math.sin(Math.PI * alpha));
}

function differentiateYAlpha(alpha, observableMode, method, gridSpacing, sampled, noiseP, repetitions, rng) {
  const evalFn = sampled
    ? (a) => sampleYAlphaExpectation(a, observableMode, noiseP, repetitions, rng)
    : (a) => evaluateYAlphaDensityMatrix(a, observableMode, 0);

  if (method === 'forward_difference') {
    return (evalFn(alpha + gridSpacing) - evalFn(alpha)) / gridSpacing;
  }
  if (method === 'central_difference') {
    return (evalFn(alpha + gridSpacing) - evalFn(alpha - gridSpacing)) / (2 * gridSpacing);
  }
  if (method === 'parameter_shift') {
    // Exact hardware rule for Y^alpha: (pi/2) [f(alpha + 1/2) - f(alpha - 1/2)]
    return 0.5 * Math.PI * (evalFn(alpha + 0.5) - evalFn(alpha - 0.5));
  }
  // Exact Adjoint statevector / noisy density-matrix gradient
  return analyticDerivativeYAlpha(alpha, observableMode, sampled ? noiseP : 0);
}

/**
 * Full interactive experiment matching all 5 sections of TFQ `gradients.ipynb`.
 */
export function runTfqGradientsExperiment({
  alpha = 0.3,
  gridSpacing = 0.01,
  repetitions = 500,
  noiseP = 0.01,
  differentiator = 'parameter_shift',
  observableMode = 'pauli_x',
  targetOffset = 0.2,
  learningRate = 0.05,
  fitSteps = 30,
  seed = 42,
} = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const rng = createSeededRng(seed);

  // Section 1 & 3 & 4: Probe parameter inspection
  const analyticFx = evaluateYAlphaDensityMatrix(alpha, observableMode, 0);
  const noisyExactFx = evaluateYAlphaDensityMatrix(alpha, observableMode, noiseP);
  const sampledFx = sampleYAlphaExpectation(alpha, observableMode, noiseP, repetitions, rng);

  const analyticGrad = analyticDerivativeYAlpha(alpha, observableMode, 0);
  const fdCleanGrad = differentiateYAlpha(alpha, observableMode, 'forward_difference', gridSpacing, false, 0, repetitions, rng);
  const fdSampledGrad = differentiateYAlpha(alpha, observableMode, 'forward_difference', gridSpacing, true, noiseP, repetitions, rng);
  const cdSampledGrad = differentiateYAlpha(alpha, observableMode, 'central_difference', gridSpacing, true, noiseP, repetitions, rng);
  const psSampledGrad = differentiateYAlpha(alpha, observableMode, 'parameter_shift', gridSpacing, true, noiseP, repetitions, rng);
  const adjGrad = analyticDerivativeYAlpha(alpha, observableMode, noiseP);

  // Multi-observable additive property: d(<X>+<Z>)/d_alpha = d<X>/d_alpha + d<Z>/d_alpha
  const multiObsXGrad = differentiateYAlpha(alpha, 'pauli_x', differentiator, gridSpacing, true, noiseP, repetitions, rng);
  const multiObsZGrad = differentiateYAlpha(alpha, 'pauli_z', differentiator, gridSpacing, true, noiseP, repetitions, rng);

  // Section 2 & 4: Full sweep x in [0, 5] comparing Forward Pass & Gradient Variance Blow-up
  const numPts = 80;
  const sweepCurve = [];
  let fdSqErr = 0;
  let psSqErr = 0;
  for (let i = 0; i < numPts; i++) {
    const x = (i / (numPts - 1)) * 5.0;
    const exA = evaluateYAlphaDensityMatrix(x, observableMode, 0);
    const exS = sampleYAlphaExpectation(x, observableMode, noiseP, repetitions, rng);
    const gTrue = analyticDerivativeYAlpha(x, observableMode, 0);
    const gFd = differentiateYAlpha(x, observableMode, 'forward_difference', gridSpacing, true, noiseP, repetitions, rng);
    const gPs = differentiateYAlpha(x, observableMode, 'parameter_shift', gridSpacing, true, noiseP, repetitions, rng);
    fdSqErr += (gFd - gTrue) * (gFd - gTrue);
    psSqErr += (gPs - gTrue) * (gPs - gTrue);

    sweepCurve.push({
      x: Number(x.toFixed(3)),
      analyticFx: Number(exA.toFixed(4)),
      sampledFx: Number(exS.toFixed(4)),
      analyticGrad: Number(gTrue.toFixed(4)),
      sampledFdGrad: Number(gFd.toFixed(4)),
      sampledPsGrad: Number(gPs.toFixed(4)),
    });
  }

  // Theoretical FD vs Parameter-Shift standard deviation under finite shots
  // Var(FD) ~ 2 * (1 - <O>^2) / (N * eps^2), Var(PS) ~ (pi^2 / 2) * (1 - <O>^2) / N
  const fdTheoreticalStd = Math.sqrt(2 / (repetitions * gridSpacing * gridSpacing));
  const psTheoreticalStd = Math.sqrt((Math.PI * Math.PI) / (2 * repetitions));

  // Section 5: Fit shifted sine curve y = sin(pi * (x + targetOffset)) from phi = 0
  const fitN = 20;
  const xFit = Array.from({ length: fitN }, (_, i) => (i / (fitN - 1)) * 2.0);
  const targets = xFit.map((x) => Math.sin(Math.PI * (x + targetOffset)));
  const initialPredictions = xFit.map((x) => evaluateYAlphaDensityMatrix(x, 'pauli_x', 0));
  let phi = 0.0;
  const losses = [];
  let initialGrad = 0;

  for (let step = 0; step < fitSteps; step++) {
    let mse = 0;
    let gradPhi = 0;
    for (let i = 0; i < fitN; i++) {
      const pred = evaluateYAlphaDensityMatrix(xFit[i] + phi, 'pauli_x', 0);
      const err = pred - targets[i];
      mse += err * err;
      const dPred = differentiateYAlpha(
        xFit[i] + phi,
        'pauli_x',
        differentiator,
        gridSpacing,
        false,
        0,
        repetitions,
        rng
      );
      gradPhi += (2 * err * dPred) / fitN;
    }
    if (step === 0) initialGrad = gradPhi;
    losses.push(Number((mse / fitN).toFixed(6)));
    phi -= learningRate * gradPhi;
  }

  const finalPredictions = xFit.map((x) => evaluateYAlphaDensityMatrix(x + phi, 'pauli_x', 0));
  const finalLoss = finalPredictions.reduce((acc, p, i) => acc + (p - targets[i]) ** 2, 0) / fitN;

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    alpha,
    gridSpacing,
    repetitions,
    noiseP,
    differentiator,
    observableMode,
    singlePoint: {
      analyticFx: Number(analyticFx.toFixed(5)),
      noisyExactFx: Number(noisyExactFx.toFixed(5)),
      sampledFx: Number(sampledFx.toFixed(5)),
      analyticGrad: Number(analyticGrad.toFixed(5)),
      fdCleanGrad: Number(fdCleanGrad.toFixed(5)),
      fdSampledGrad: Number(fdSampledGrad.toFixed(5)),
      cdSampledGrad: Number(cdSampledGrad.toFixed(5)),
      psSampledGrad: Number(psSampledGrad.toFixed(5)),
      adjGrad: Number(adjGrad.toFixed(5)),
      multiObsXGrad: Number(multiObsXGrad.toFixed(5)),
      multiObsZGrad: Number(multiObsZGrad.toFixed(5)),
      multiObsSumGrad: Number((multiObsXGrad + multiObsZGrad).toFixed(5)),
    },
    fdRmse: Number(Math.sqrt(fdSqErr / numPts).toFixed(4)),
    psRmse: Number(Math.sqrt(psSqErr / numPts).toFixed(4)),
    fdTheoreticalStd: Number(fdTheoreticalStd.toFixed(2)),
    psTheoreticalStd: Number(psTheoreticalStd.toFixed(3)),
    varianceReductionRatio: Number((fdTheoreticalStd / Math.max(1e-6, psTheoreticalStd)).toFixed(1)),
    sweepCurve,
    sineFit: {
      targetOffset,
      fittedOffset: Number(phi.toFixed(5)),
      initialLoss: losses[0],
      initialGrad: Number(initialGrad.toFixed(5)),
      finalLoss: Number(finalLoss.toFixed(8)),
      losses,
      x: xFit.map((v) => Number(v.toFixed(3))),
      targets: targets.map((v) => Number(v.toFixed(4))),
      initialPredictions: initialPredictions.map((v) => Number(v.toFixed(4))),
      finalPredictions: finalPredictions.map((v) => Number(v.toFixed(4))),
    },
    runtimeMs: Number((t1 - t0).toFixed(2)),
  };
}
