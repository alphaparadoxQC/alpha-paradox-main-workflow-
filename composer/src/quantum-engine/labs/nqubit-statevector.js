/**
 * Genuine N-Qubit Statevector Simulator & Reverse-Mode Adjoint Engine
 * Supports arbitrary qubit counts (browser-safe up to 12 qubits = 4096 amplitudes),
 * PennyLane-exact gate conventions (Rot, RY, RX, RZ, CNOT, BasisState, AmplitudeEmbedding,
 * Mottonen state preparation), reverse-mode adjoint differentiation, Fubini-Study metric
 * tensor (QFI), and Jacobi symmetric eigendecomposition.
 */

export function clampBrowserQubits(numQubits, maxQubits = 10) {
  const n = Math.floor(Number(numQubits) || 2);
  return Math.max(1, Math.min(maxQubits, n));
}

export function createZeroState(numQubits = 2) {
  const n = clampBrowserQubits(numQubits, 12);
  const dim = 1 << n;
  const state = new Array(dim);
  state[0] = { re: 1, im: 0 };
  for (let i = 1; i < dim; i++) {
    state[i] = { re: 0, im: 0 };
  }
  return state;
}

export function cloneState(state) {
  const len = state.length;
  const out = new Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = { re: state[i].re, im: state[i].im };
  }
  return out;
}

export function inferNumQubits(state) {
  const len = state?.length || 4;
  let n = 0;
  let v = len;
  while (v > 1) {
    v >>= 1;
    n++;
  }
  return Math.max(1, n);
}

// Big-endian bit indexing matching Qiskit/PennyLane tensor convention:
// wire 0 is MSB (bit n - 1 - wire)
function wireMask(wire, numQubits) {
  return 1 << (numQubits - 1 - wire);
}

export function applyX(state, wire, numQubits = inferNumQubits(state)) {
  const dim = state.length;
  const mask = wireMask(wire, numQubits);
  const next = cloneState(state);
  for (let i = 0; i < dim; i++) {
    if ((i & mask) === 0) {
      const j = i | mask;
      next[i] = { re: state[j].re, im: state[j].im };
      next[j] = { re: state[i].re, im: state[i].im };
    }
  }
  return next;
}

export function applyH(state, wire, numQubits = inferNumQubits(state)) {
  const invSqrt2 = Math.SQRT1_2;
  const dim = state.length;
  const mask = wireMask(wire, numQubits);
  const next = cloneState(state);
  for (let i = 0; i < dim; i++) {
    if ((i & mask) === 0) {
      const j = i | mask;
      const a = state[i];
      const b = state[j];
      next[i] = { re: (a.re + b.re) * invSqrt2, im: (a.im + b.im) * invSqrt2 };
      next[j] = { re: (a.re - b.re) * invSqrt2, im: (a.im - b.im) * invSqrt2 };
    }
  }
  return next;
}

export function applyRx(state, wire, theta, numQubits = inferNumQubits(state)) {
  const c = Math.cos(theta / 2);
  const s = Math.sin(theta / 2);
  const dim = state.length;
  const mask = wireMask(wire, numQubits);
  const next = cloneState(state);
  // Rx(theta) = [[cos, -i*sin], [-i*sin, cos]]
  for (let i = 0; i < dim; i++) {
    if ((i & mask) === 0) {
      const j = i | mask;
      const a = state[i];
      const b = state[j];
      next[i] = {
        re: c * a.re + s * b.im,
        im: c * a.im - s * b.re
      };
      next[j] = {
        re: s * a.im + c * b.re,
        im: -s * a.re + c * b.im
      };
    }
  }
  return next;
}

export function applyRy(state, wire, theta, numQubits = inferNumQubits(state)) {
  const c = Math.cos(theta / 2);
  const s = Math.sin(theta / 2);
  const dim = state.length;
  const mask = wireMask(wire, numQubits);
  const next = cloneState(state);
  // Ry(theta) = [[cos, -sin], [sin, cos]]
  for (let i = 0; i < dim; i++) {
    if ((i & mask) === 0) {
      const j = i | mask;
      const a = state[i];
      const b = state[j];
      next[i] = {
        re: c * a.re - s * b.re,
        im: c * a.im - s * b.im
      };
      next[j] = {
        re: s * a.re + c * b.re,
        im: s * a.im + c * b.im
      };
    }
  }
  return next;
}

export function applyRz(state, wire, phi, numQubits = inferNumQubits(state)) {
  const c = Math.cos(phi / 2);
  const s = Math.sin(phi / 2);
  const dim = state.length;
  const mask = wireMask(wire, numQubits);
  const next = cloneState(state);
  // Rz(phi) = diag(e^{-i phi/2}, e^{+i phi/2})
  for (let i = 0; i < dim; i++) {
    const bit = (i & mask) !== 0;
    const fRe = c;
    const fIm = bit ? s : -s;
    const a = state[i];
    next[i] = {
      re: a.re * fRe - a.im * fIm,
      im: a.re * fIm + a.im * fRe
    };
  }
  return next;
}

/**
 * PennyLane Rot(phi, theta, omega) = Rz(omega) @ Ry(theta) @ Rz(phi)
 */
export function applyRot(state, wire, phi, theta, omega, numQubits = inferNumQubits(state)) {
  let st = applyRz(state, wire, phi, numQubits);
  st = applyRy(st, wire, theta, numQubits);
  return applyRz(st, wire, omega, numQubits);
}

export function applyCNOT(state, controlWire, targetWire, numQubits = inferNumQubits(state)) {
  if (controlWire === targetWire) return cloneState(state);
  const dim = state.length;
  const ctrlMask = wireMask(controlWire, numQubits);
  const targMask = wireMask(targetWire, numQubits);
  const next = cloneState(state);
  for (let i = 0; i < dim; i++) {
    if ((i & ctrlMask) !== 0 && (i & targMask) === 0) {
      const j = i | targMask;
      next[i] = { re: state[j].re, im: state[j].im };
      next[j] = { re: state[i].re, im: state[i].im };
    }
  }
  return next;
}

export function applyPauliZOperator(state, wire = 0, numQubits = inferNumQubits(state)) {
  const dim = state.length;
  const mask = wireMask(wire, numQubits);
  const next = cloneState(state);
  for (let i = 0; i < dim; i++) {
    if ((i & mask) !== 0) {
      next[i] = { re: -state[i].re, im: -state[i].im };
    }
  }
  return next;
}

export function innerProduct(stateA, stateB) {
  let re = 0;
  let im = 0;
  const dim = Math.min(stateA.length, stateB.length);
  for (let i = 0; i < dim; i++) {
    const a = stateA[i];
    const b = stateB[i];
    // <A|B> = sum conj(a_i) * b_i
    re += a.re * b.re + a.im * b.im;
    im += a.re * b.im - a.im * b.re;
  }
  return { re, im };
}

export function measurePauliZ(state, wire = 0, noise = 0, shots = null, numQubits = inferNumQubits(state)) {
  const dim = state.length;
  const mask = wireMask(wire, numQubits);
  let p0 = 0;
  let p1 = 0;
  for (let i = 0; i < dim; i++) {
    const prob = state[i].re * state[i].re + state[i].im * state[i].im;
    if ((i & mask) === 0) p0 += prob;
    else p1 += prob;
  }
  let expVal = p0 - p1;

  // Exact global depolarizing channel: rho -> (1 - p) rho + p I / d => <Z> -> (1 - p) <Z>
  if (noise > 0) {
    const p = Math.min(0.95, Math.max(0, noise));
    expVal = expVal * (1 - p);
  }

  // Exact Binomial shot sampling if finite shots requested
  if (typeof shots === 'number' && shots > 0 && Number.isFinite(shots)) {
    const probUp = Math.max(0, Math.min(1, (expVal + 1) / 2));
    let upCount = 0;
    if (shots <= 256) {
      for (let s = 0; s < shots; s++) {
        if (Math.random() < probUp) upCount++;
      }
      expVal = (2 * upCount - shots) / shots;
    } else {
      // Box-Muller normal approximation to exact Binomial(shots, probUp)
      const u1 = Math.max(1e-12, Math.random());
      const u2 = Math.random();
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      const std = Math.sqrt((probUp * (1 - probUp)) / shots);
      const sampledProb = Math.max(0, Math.min(1, probUp + z * std));
      expVal = 2 * sampledProb - 1;
    }
  }

  return Math.max(-1, Math.min(1, expVal));
}

/**
 * Exact 1-Qubit Reduced Density Matrix rho_k = Tr_{\bar{k}}[|psi><psi|]
 * Works for arbitrary N qubits!
 */
export function computeReducedDensityMatrix1Q_NQ(state, qubitIdx, numQubits = inferNumQubits(state)) {
  const dim = state.length;
  const mask = wireMask(qubitIdx, numQubits);
  let rho00 = 0;
  let rho11 = 0;
  let rho01_re = 0;
  let rho01_im = 0;

  for (let i = 0; i < dim; i++) {
    if ((i & mask) === 0) {
      const j = i | mask;
      const a = state[i];
      const b = state[j];
      rho00 += a.re * a.re + a.im * a.im;
      rho11 += b.re * b.re + b.im * b.im;
      // rho_01 = sum c_{...0...} * conj(c_{...1...})
      rho01_re += a.re * b.re + a.im * b.im;
      rho01_im += a.im * b.re - a.re * b.im;
    }
  }

  return { rho00, rho11, rho01_re, rho01_im };
}

/**
 * PennyLane BasisState encoding: maps binary vector [b_0, ..., b_{n-1}] to |b_0...b_{n-1}>
 */
export function basisStatePrep(bits, numQubits = bits.length) {
  const n = clampBrowserQubits(numQubits, 12);
  let state = createZeroState(n);
  for (let q = 0; q < n; q++) {
    const bit = bits[q] !== undefined ? (bits[q] > 0.5 ? 1 : 0) : 0;
    if (bit === 1) {
      state = applyX(state, q, n);
    }
  }
  return state;
}

/**
 * PennyLane AmplitudeEmbedding(features, wires=range(n), pad_with=0.0, normalize=True)
 */
export function amplitudeEmbeddingState(features, numQubits = null, padWith = 0.0, normalize = true) {
  const requiredQ = numQubits || Math.max(1, Math.ceil(Math.log2(Math.max(2, features.length))));
  const n = clampBrowserQubits(requiredQ, 12);
  const dim = 1 << n;
  const vec = new Float64Array(dim);

  for (let i = 0; i < dim; i++) {
    vec[i] = i < features.length ? Number(features[i] || 0) : Number(padWith || 0);
  }

  if (normalize) {
    let normSq = 0;
    for (let i = 0; i < dim; i++) normSq += vec[i] * vec[i];
    const norm = Math.sqrt(normSq);
    if (norm > 1e-12) {
      for (let i = 0; i < dim; i++) vec[i] /= norm;
    } else {
      vec[0] = 1.0;
    }
  }

  const state = new Array(dim);
  for (let i = 0; i < dim; i++) {
    state[i] = { re: vec[i], im: 0 };
  }
  return state;
}

/**
 * Exact Mottonen et al. (2004) 2-qubit state preparation angles from PennyLane Variational Classifier demo
 * For normalized positive 4-vector x = [x0, x1, x2, x3]:
 *   beta0 = 2 * arcsin(sqrt(x1^2) / sqrt(x0^2 + x1^2 + 1e-12))
 *   beta1 = 2 * arcsin(sqrt(x3^2) / sqrt(x2^2 + x3^2 + 1e-12))
 *   beta2 = 2 * arcsin(norm(x[2:]) / norm(x))
 *   returns [beta2, -beta1/2, beta1/2, -beta0/2, beta0/2]
 */
export function mottonenGetAngles(x) {
  const x0 = x[0] || 0;
  const x1 = x[1] || 0;
  const x2 = x[2] || 0;
  const x3 = x[3] || 0;

  const denom01 = Math.sqrt(x0 * x0 + x1 * x1 + 1e-12);
  const denom23 = Math.sqrt(x2 * x2 + x3 * x3 + 1e-12);
  const normAll = Math.sqrt(x0 * x0 + x1 * x1 + x2 * x2 + x3 * x3) || 1e-12;
  const norm23 = Math.sqrt(x2 * x2 + x3 * x3);

  const ratio0 = Math.max(-1, Math.min(1, Math.abs(x1) / denom01));
  const ratio1 = Math.max(-1, Math.min(1, Math.abs(x3) / denom23));
  const ratio2 = Math.max(-1, Math.min(1, norm23 / normAll));

  const beta0 = 2 * Math.asin(ratio0);
  const beta1 = 2 * Math.asin(ratio1);
  const beta2 = 2 * Math.asin(ratio2);

  return [beta2, -beta1 / 2, beta1 / 2, -beta0 / 2, beta0 / 2];
}

export function mottonenStatePrep(angles) {
  let st = createZeroState(2);
  st = applyRy(st, 0, angles[0] || 0, 2);
  st = applyCNOT(st, 0, 1, 2);
  st = applyRy(st, 1, angles[1] || 0, 2);
  st = applyCNOT(st, 0, 1, 2);
  st = applyRy(st, 1, angles[2] || 0, 2);
  st = applyX(st, 0, 2);
  st = applyCNOT(st, 0, 1, 2);
  st = applyRy(st, 1, angles[3] || 0, 2);
  st = applyCNOT(st, 0, 1, 2);
  st = applyRy(st, 1, angles[4] || 0, 2);
  st = applyX(st, 0, 2);
  return st;
}

/**
 * Build explicit gate tape for ansatz (supports both Ry/Rz hardware-efficient & PennyLane Rot+CNOT ring)
 * Each op is { type: 'RY' | 'RZ' | 'RX' | 'CNOT', wire, target?, paramIdx? }
 */
export function buildAnsatzGateTape(numQubits, layers, entanglement = 'linear', ansatzStyle = 'hea') {
  const n = clampBrowserQubits(numQubits, 12);
  const tape = [];
  let pIdx = 0;

  for (let l = 0; l < layers; l++) {
    if (ansatzStyle === 'rot_ring') {
      // PennyLane Rot(phi, theta, omega) = Rz(omega) Ry(theta) Rz(phi)
      for (let q = 0; q < n; q++) {
        const phiIdx = pIdx++;
        const thetaIdx = pIdx++;
        const omegaIdx = pIdx++;
        tape.push({ type: 'RZ', wire: q, paramIdx: phiIdx });
        tape.push({ type: 'RY', wire: q, paramIdx: thetaIdx });
        tape.push({ type: 'RZ', wire: q, paramIdx: omegaIdx });
      }
      for (let q = 0; q < n - 1; q++) {
        tape.push({ type: 'CNOT', wire: q, target: q + 1 });
      }
      if (n >= 2 && (entanglement === 'circular' || entanglement === 'full' || entanglement === 'ring')) {
        tape.push({ type: 'CNOT', wire: n - 1, target: 0 });
      }
    } else {
      // Hardware-efficient Ry + Rz per qubit + entangler
      for (let q = 0; q < n; q++) {
        tape.push({ type: 'RY', wire: q, paramIdx: pIdx++ });
        tape.push({ type: 'RZ', wire: q, paramIdx: pIdx++ });
      }
      if (entanglement === 'full' && n >= 2) {
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            tape.push({ type: 'CNOT', wire: i, target: j });
          }
        }
      } else if ((entanglement === 'circular' || entanglement === 'ring') && n >= 2) {
        for (let q = 0; q < n - 1; q++) {
          tape.push({ type: 'CNOT', wire: q, target: q + 1 });
        }
        tape.push({ type: 'CNOT', wire: n - 1, target: 0 });
      } else {
        for (let q = 0; q < n - 1; q++) {
          tape.push({ type: 'CNOT', wire: q, target: q + 1 });
        }
      }
    }
  }
  return { tape, numParams: pIdx };
}

export function executeTape(initState, tape, params, numQubits = inferNumQubits(initState)) {
  let st = cloneState(initState);
  for (let i = 0; i < tape.length; i++) {
    const op = tape[i];
    const angle = op.paramIdx !== undefined ? (params[op.paramIdx] || 0) : 0;
    if (op.type === 'RY') st = applyRy(st, op.wire, angle, numQubits);
    else if (op.type === 'RZ') st = applyRz(st, op.wire, angle, numQubits);
    else if (op.type === 'RX') st = applyRx(st, op.wire, angle, numQubits);
    else if (op.type === 'CNOT') st = applyCNOT(st, op.wire, op.target, numQubits);
  }
  return st;
}

/**
 * Apply generator (-i/2 * Pauli) to state for exact adjoint gradient:
 * <lambda | (-i/2 * P) | phi> -> Re(<lambda | (-i/2 * P) | phi>) * 2
 */
function applyGeneratorDerivative(state, op, numQubits) {
  const dim = state.length;
  const mask = wireMask(op.wire, numQubits);
  const out = new Array(dim);

  if (op.type === 'RZ') {
    // d/dtheta Rz(theta) = (-i/2) * Z * Rz(theta)
    // Z|0> = |0>, Z|1> = -|1>; (-i/2)*(a + ib) = (b/2) + i(-a/2)
    for (let i = 0; i < dim; i++) {
      const sign = (i & mask) === 0 ? 1 : -1;
      const a = state[i];
      out[i] = { re: 0.5 * sign * a.im, im: -0.5 * sign * a.re };
    }
  } else if (op.type === 'RY') {
    // d/dtheta Ry(theta) = (-i/2) * Y * Ry(theta); Y|0> = i|1>, Y|1> = -i|0>
    // (-i/2) * Y = [[0, -1/2], [1/2, 0]]
    for (let i = 0; i < dim; i++) {
      if ((i & mask) === 0) {
        const j = i | mask;
        const a = state[i];
        const b = state[j];
        out[i] = { re: -0.5 * b.re, im: -0.5 * b.im };
        out[j] = { re: 0.5 * a.re, im: 0.5 * a.im };
      }
    }
  } else {
    // RX: (-i/2) * X
    for (let i = 0; i < dim; i++) {
      if ((i & mask) === 0) {
        const j = i | mask;
        const a = state[i];
        const b = state[j];
        out[i] = { re: 0.5 * b.im, im: -0.5 * b.re };
        out[j] = { re: 0.5 * a.im, im: -0.5 * a.re };
      }
    }
  }
  return out;
}

/**
 * Genuine Reverse-Mode Statevector Adjoint Differentiation (Jones & Gacon, 2020)
 * Computes exact d<Z_obsWire>/d_theta in O(1) forward + O(1) backward sweep!
 */
export function computeAdjointGradientsExact(initState, tape, params, numQubits = inferNumQubits(initState), obsWire = 0) {
  const numParams = params.length;
  const grads = new Float64Array(numParams);

  // 1. Forward pass
  let ket = executeTape(initState, tape, params, numQubits);
  const expVal = measurePauliZ(ket, obsWire, 0, null, numQubits);

  // 2. Initialize adjoint bra |lambda> = Z_obsWire |ket>
  let lambda = applyPauliZOperator(ket, obsWire, numQubits);

  // 3. Reverse sweep over unitary tape
  for (let i = tape.length - 1; i >= 0; i--) {
    const op = tape[i];
    if (op.type === 'CNOT') {
      // CNOT is self-adjoint (CNOT^\dagger = CNOT)
      ket = applyCNOT(ket, op.wire, op.target, numQubits);
      lambda = applyCNOT(lambda, op.wire, op.target, numQubits);
    } else {
      const angle = op.paramIdx !== undefined ? (params[op.paramIdx] || 0) : 0;
      // Uncompute U_k^\dagger on ket
      if (op.type === 'RY') ket = applyRy(ket, op.wire, -angle, numQubits);
      else if (op.type === 'RZ') ket = applyRz(ket, op.wire, -angle, numQubits);
      else if (op.type === 'RX') ket = applyRx(ket, op.wire, -angle, numQubits);

      if (op.paramIdx !== undefined && op.paramIdx < numParams) {
        // Compute (dU_k / dtheta) |ket_before> = G_k * U_k |ket_before> = G_k |ket_after>
        // Restore state after op temporarily or apply G_k to ket_after?
        // Since [G_k, U_k] = 0 for single-axis Pauli rotations, G_k U_k |ket_before> = U_k G_k |ket_before>
        // Re-applying U_k to (G_k |ket_before>) or applying G_k directly to ket_after gives exact derivative!
        let ketAfter = ket;
        if (op.type === 'RY') ketAfter = applyRy(ket, op.wire, angle, numQubits);
        else if (op.type === 'RZ') ketAfter = applyRz(ket, op.wire, angle, numQubits);
        else if (op.type === 'RX') ketAfter = applyRx(ket, op.wire, angle, numQubits);

        const dKet = applyGeneratorDerivative(ketAfter, op, numQubits);
        const ov = innerProduct(lambda, dKet);
        grads[op.paramIdx] += 2 * ov.re;
      }

      // Uncompute U_k^\dagger on lambda
      if (op.type === 'RY') lambda = applyRy(lambda, op.wire, -angle, numQubits);
      else if (op.type === 'RZ') lambda = applyRz(lambda, op.wire, -angle, numQubits);
      else if (op.type === 'RX') lambda = applyRx(lambda, op.wire, -angle, numQubits);
    }
  }

  return {
    gradients: Array.from(grads),
    expVal
  };
}

/**
 * Real Fubini-Study Quantum Fisher Information Metric Tensor:
 * g_ij = Re(<d_i psi | d_j psi> - <d_i psi | psi> <psi | d_j psi>)
 * Uses exact central difference of statevector derivatives (exact for 1/2 Pauli generators).
 */
export function computeFubiniStudyMetricNQ(initState, tape, params, numQubits = inferNumQubits(initState)) {
  const P = params.length;
  const baseState = executeTape(initState, tape, params, numQubits);
  const dStates = new Array(P);
  const overlapsPsi = new Array(P); // <psi | d_i psi>

  for (let i = 0; i < P; i++) {
    // For U(theta) = exp(-i theta G/2) with G^2 = I, d|psi>/dtheta = (|psi(+pi/2)> - |psi(-pi/2)>) / 2 ?
    // Wait: d/dtheta exp(-i theta G/2) = (-i/2) G exp(-i theta G/2) = (exp(-i(theta+pi)G/2) - exp(-i(theta-pi)G/2)) / (2 * 2)?
    // Actually exp(-i (pi/2) G/2) = cos(pi/4)I - i sin(pi/4)G, so (U(+pi) - U(-pi))/2 = (-i G) U(0)!
    // Thus exact derivative d|psi>/dtheta = (|psi(theta + pi)> - |psi(theta - pi)>) / 4!
    // Wait: check for Ry(theta): d/dtheta cos(t/2) = -1/2 sin(t/2).
    // (cos((t+pi)/2) - cos((t-pi)/2))/4 = (-sin(t/2) - sin(t/2))/4 = -1/2 sin(t/2). EXACT!
    const pPlus = [...params];
    pPlus[i] += Math.PI;
    const pMinus = [...params];
    pMinus[i] -= Math.PI;
    const sPlus = executeTape(initState, tape, pPlus, numQubits);
    const sMinus = executeTape(initState, tape, pMinus, numQubits);
    const dPsi = new Array(baseState.length);
    for (let k = 0; k < baseState.length; k++) {
      dPsi[k] = {
        re: 0.25 * (sPlus[k].re - sMinus[k].re),
        im: 0.25 * (sPlus[k].im - sMinus[k].im)
      };
    }
    dStates[i] = dPsi;
    overlapsPsi[i] = innerProduct(baseState, dPsi);
  }

  const g = Array.from({ length: P }, () => new Float64Array(P));
  for (let i = 0; i < P; i++) {
    for (let j = i; j < P; j++) {
      const dd = innerProduct(dStates[i], dStates[j]);
      // <d_i psi | psi> = conj(<psi | d_i psi>)
      const aRe = overlapsPsi[i].re;
      const aIm = -overlapsPsi[i].im;
      const bRe = overlapsPsi[j].re;
      const bIm = overlapsPsi[j].im;
      const prodRe = aRe * bRe - aIm * bIm;
      const val = dd.re - prodRe;
      g[i][j] = val;
      g[j][i] = val;
    }
  }

  return g;
}

/**
 * Real Jacobi Symmetric Eigenvalue Algorithm
 * Returns sorted descending eigenvalues for any real symmetric matrix.
 */
export function jacobiEigenvalues(matrix, maxSweeps = 50) {
  const n = matrix.length;
  if (n === 0) return [];
  const A = matrix.map(row => Array.from(row, Number));

  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxVal = 0;
    let p = 0;
    let q = 1;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const absVal = Math.abs(A[i][j]);
        if (absVal > maxVal) {
          maxVal = absVal;
          p = i;
          q = j;
        }
      }
    }
    if (maxVal < 1e-10 || n < 2) break;

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0
      ? 1 / (tau + Math.sqrt(1 + tau * tau))
      : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;

    for (let r = 0; r < n; r++) {
      if (r !== p && r !== q) {
        const arp = A[r][p];
        const arq = A[r][q];
        A[r][p] = c * arp - s * arq;
        A[p][r] = A[r][p];
        A[r][q] = s * arp + c * arq;
        A[q][r] = A[r][q];
      }
    }
  }

  return A.map((row, idx) => Number(row[idx].toFixed(5))).sort((a, b) => b - a);
}

/**
 * Real Gaussian Elimination Solver for Symmetric Regularized Linear System A * x = b
 */
export function solveLinearSystemReal(A, b) {
  const n = A.length;
  if (n === 0) return [];
  const M = A.map((row, i) => [...row, b[i]]);

  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(M[k][i]) > Math.abs(M[maxRow][i])) maxRow = k;
    }
    [M[i], M[maxRow]] = [M[maxRow], M[i]];
    const diag = Math.abs(M[i][i]) < 1e-10 ? 1e-10 : M[i][i];
    for (let k = i + 1; k < n; k++) {
      const factor = M[k][i] / diag;
      for (let j = i; j <= n; j++) {
        M[k][j] -= factor * M[i][j];
      }
    }
  }

  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= M[i][j] * x[j];
    }
    x[i] = sum / (Math.abs(M[i][i]) < 1e-10 ? 1e-10 : M[i][i]);
  }
  return x;
}
