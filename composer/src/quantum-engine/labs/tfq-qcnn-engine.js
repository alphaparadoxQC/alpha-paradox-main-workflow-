/**
 * TensorFlow Quantum — Quantum Convolutional Neural Network (QCNN) Engine
 * Faithful exact statevector implementation of /Downloads/qcnn.ipynb (Cong, Choi & Lukin, Nature Physics 2019):
 *   - Periodic ring cluster_state_circuit(bits): H on all qubits + CZ(i, (i+1)%n) (with open-chain toggle)
 *   - Exact excitation dataset generate_data(qubits): Rx(rng)(bit), rng ~ U(-pi, pi), label +1 if |rng| <= pi/2 else -1
 *   - Exact Tucci 15-param two_qubit_unitary: U1(q0,0:3)·U1(q1,3:6)·ZZ^s6·YY^s7·XX^s8·U1(q0,9:12)·U1(q1,12:15)
 *   - Exact 6-param two_qubit_pool: U1(sink,0:3)·U1(src,3:6)·CNOT(src,sink)·U1(sink,0:3)^dagger
 *   - Exact periodic quantum_conv_circuit (shared 15 params) & quantum_pool_circuit (shared 6 params)
 *   - Exact reverse-mode adjoint differentiation (2x forward cost for ALL parameters to machine precision!)
 *   - 3-Architecture benchmark matching qcnn.ipynb:
 *       1. Pure QCNN (8->4->2->1, 63q params, <Z_7>)
 *       2. Hybrid QCNN + Classical Dense(8)->Dense(1) (21q + 49c = 70 params)
 *       3. Multi-QConv (3 parallel filters -> Concat(12) -> Dense(8) -> Dense(1), 63q + 113c = 176 params)
 */

function createSeededRng(seed = 2026) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── Exact Low-Level Gate Kernels (Cirq Pauli-power convention: P**s = exp(-i π s P / 2)) ───

function applyH(re, im, q, n) {
  const dim = 1 << n;
  const step = 1 << (n - 1 - q);
  const inv = Math.SQRT1_2;
  for (let i = 0; i < dim; i += step << 1) {
    for (let j = i; j < i + step; j++) {
      const k = j + step;
      const r0 = re[j], i0 = im[j], r1 = re[k], i1 = im[k];
      re[j] = (r0 + r1) * inv;
      im[j] = (i0 + i1) * inv;
      re[k] = (r0 - r1) * inv;
      im[k] = (i0 - i1) * inv;
    }
  }
}

function applyCZ(re, im, q0, q1, n) {
  const dim = 1 << n;
  const both = (1 << (n - 1 - q0)) | (1 << (n - 1 - q1));
  for (let idx = 0; idx < dim; idx++) {
    if ((idx & both) === both) {
      re[idx] = -re[idx];
      im[idx] = -im[idx];
    }
  }
}

function applyCNOT(re, im, ctrl, tgt, n) {
  const dim = 1 << n;
  const mc = 1 << (n - 1 - ctrl);
  const mt = 1 << (n - 1 - tgt);
  for (let idx = 0; idx < dim; idx++) {
    if ((idx & mc) !== 0 && (idx & mt) === 0) {
      const partner = idx | mt;
      const tr = re[idx], ti = im[idx];
      re[idx] = re[partner]; im[idx] = im[partner];
      re[partner] = tr; im[partner] = ti;
    }
  }
}

function applyRx(re, im, q, theta, n) {
  const dim = 1 << n;
  const step = 1 << (n - 1 - q);
  const c = Math.cos(theta * 0.5);
  const s = Math.sin(theta * 0.5);
  // exp(-i theta X / 2): |0> -> c|0> - i s|1>, |1> -> -i s|0> + c|1>
  for (let i = 0; i < dim; i += step << 1) {
    for (let j = i; j < i + step; j++) {
      const k = j + step;
      const r0 = re[j], i0 = im[j], r1 = re[k], i1 = im[k];
      re[j] = c * r0 + s * i1;
      im[j] = c * i0 - s * r1;
      re[k] = c * r1 + s * i0;
      im[k] = c * i1 - s * r0;
    }
  }
}

function applyRy(re, im, q, theta, n) {
  const dim = 1 << n;
  const step = 1 << (n - 1 - q);
  const c = Math.cos(theta * 0.5);
  const s = Math.sin(theta * 0.5);
  for (let i = 0; i < dim; i += step << 1) {
    for (let j = i; j < i + step; j++) {
      const k = j + step;
      const r0 = re[j], i0 = im[j], r1 = re[k], i1 = im[k];
      re[j] = c * r0 - s * r1;
      im[j] = c * i0 - s * i1;
      re[k] = s * r0 + c * r1;
      im[k] = s * i0 + c * i1;
    }
  }
}

function applyRz(re, im, q, theta, n) {
  const dim = 1 << n;
  const step = 1 << (n - 1 - q);
  const c = Math.cos(theta * 0.5);
  const s = Math.sin(theta * 0.5);
  for (let i = 0; i < dim; i += step << 1) {
    for (let j = i; j < i + step; j++) {
      const k = j + step;
      const r0 = re[j], i0 = im[j], r1 = re[k], i1 = im[k];
      re[j] = c * r0 + s * i0;
      im[j] = c * i0 - s * r0;
      re[k] = c * r1 - s * i1;
      im[k] = c * i1 + s * r1;
    }
  }
}

function applyRzz(re, im, q0, q1, theta, n) {
  const dim = 1 << n;
  const m0 = 1 << (n - 1 - q0);
  const m1 = 1 << (n - 1 - q1);
  const c = Math.cos(theta * 0.5);
  const s = Math.sin(theta * 0.5);
  for (let idx = 0; idx < dim; idx++) {
    const p0 = (idx & m0) ? 1 : 0;
    const p1 = (idx & m1) ? 1 : 0;
    const eig = p0 === p1 ? 1 : -1;
    const es = eig * s; // exp(-i eig theta/2) = c - i es
    const r = re[idx], ii = im[idx];
    re[idx] = c * r + es * ii;
    im[idx] = c * ii - es * r;
  }
}

function applyRxx(re, im, q0, q1, theta, n) {
  const dim = 1 << n;
  const m0 = 1 << (n - 1 - q0);
  const m1 = 1 << (n - 1 - q1);
  const c = Math.cos(theta * 0.5);
  const s = Math.sin(theta * 0.5);
  for (let idx = 0; idx < dim; idx++) {
    if ((idx & m0) === 0) {
      const partner = idx ^ m0 ^ m1;
      const r0 = re[idx], i0 = im[idx], r1 = re[partner], i1 = im[partner];
      // exp(-i theta XX/2): a -> c a - i s b
      re[idx] = c * r0 + s * i1;
      im[idx] = c * i0 - s * r1;
      re[partner] = c * r1 + s * i0;
      im[partner] = c * i1 - s * r0;
    }
  }
}

function applyRyy(re, im, q0, q1, theta, n) {
  const dim = 1 << n;
  const m0 = 1 << (n - 1 - q0);
  const m1 = 1 << (n - 1 - q1);
  const c = Math.cos(theta * 0.5);
  const s = Math.sin(theta * 0.5);
  for (let idx = 0; idx < dim; idx++) {
    if ((idx & m0) === 0) {
      const partner = idx ^ m0 ^ m1;
      const b1 = (idx & m1) ? 1 : 0;
      // YY|00> = -|11>, YY|11> = -|00>, YY|01> = +|10>, YY|10> = +|01>
      const sign = b1 === 0 ? -1 : 1;
      const es = sign * s; // exp(-i theta YY/2) a = c a - i es b
      const r0 = re[idx], i0 = im[idx], r1 = re[partner], i1 = im[partner];
      re[idx] = c * r0 + es * i1;
      im[idx] = c * i0 - es * r1;
      re[partner] = c * r1 + es * i0;
      im[partner] = c * i1 - es * r0;
    }
  }
}

// Compute G|psi> * (-i * pi/2) into (dre, dim) for Pauli generator G in exact reverse-mode adjoint.
// Here every Cirq gate is U(s) = exp(-i (pi/2) s P), so dU/ds = (-i pi/2) P U(s).
function applyScaledPauliGenerator(re, im, gate, outRe, outIm, n) {
  const halfPi = Math.PI * 0.5;
  const factor = gate.sign * halfPi; // -i * factor * P |psi>  => (factor * P_im, -factor * P_re)
  const dim = 1 << n;
  const type = gate.type;

  if (type === 'rx') {
    const step = 1 << (n - 1 - gate.q0);
    for (let i = 0; i < dim; i += step << 1) {
      for (let j = i; j < i + step; j++) {
        const k = j + step;
        outRe[j] = factor * im[k];
        outIm[j] = -factor * re[k];
        outRe[k] = factor * im[j];
        outIm[k] = -factor * re[j];
      }
    }
  } else if (type === 'ry') {
    const step = 1 << (n - 1 - gate.q0);
    // Y|0> = i|1>, Y|1> = -i|0>; -i*factor*Y|0> = +factor|1>, -i*factor*Y|1> = -factor|0>
    for (let i = 0; i < dim; i += step << 1) {
      for (let j = i; j < i + step; j++) {
        const k = j + step;
        outRe[j] = -factor * re[k];
        outIm[j] = -factor * im[k];
        outRe[k] = factor * re[j];
        outIm[k] = factor * im[j];
      }
    }
  } else if (type === 'rz') {
    const step = 1 << (n - 1 - gate.q0);
    for (let i = 0; i < dim; i += step << 1) {
      for (let j = i; j < i + step; j++) {
        const k = j + step;
        // Z|0>=|0>, Z|1>=-|1>
        outRe[j] = factor * im[j];
        outIm[j] = -factor * re[j];
        outRe[k] = -factor * im[k];
        outIm[k] = factor * re[k];
      }
    }
  } else if (type === 'rzz') {
    const m0 = 1 << (n - 1 - gate.q0);
    const m1 = 1 << (n - 1 - gate.q1);
    for (let idx = 0; idx < dim; idx++) {
      const eig = (((idx & m0) ? 1 : 0) === ((idx & m1) ? 1 : 0)) ? 1 : -1;
      const f = factor * eig;
      outRe[idx] = f * im[idx];
      outIm[idx] = -f * re[idx];
    }
  } else if (type === 'rxx') {
    const m0 = 1 << (n - 1 - gate.q0);
    const m1 = 1 << (n - 1 - gate.q1);
    for (let idx = 0; idx < dim; idx++) {
      if ((idx & m0) === 0) {
        const p = idx ^ m0 ^ m1;
        outRe[idx] = factor * im[p];
        outIm[idx] = -factor * re[p];
        outRe[p] = factor * im[idx];
        outIm[p] = -factor * re[idx];
      }
    }
  } else if (type === 'ryy') {
    const m0 = 1 << (n - 1 - gate.q0);
    const m1 = 1 << (n - 1 - gate.q1);
    for (let idx = 0; idx < dim; idx++) {
      if ((idx & m0) === 0) {
        const p = idx ^ m0 ^ m1;
        const sign = (idx & m1) ? 1 : -1;
        const f = factor * sign;
        outRe[idx] = f * im[p];
        outIm[idx] = -f * re[p];
        outRe[p] = f * im[idx];
        outIm[p] = -f * re[idx];
      }
    }
  }
}

function applyGate(re, im, gate, params, n, inverse = false) {
  const s = inverse ? -1 : 1;
  if (gate.type === 'cnot') {
    applyCNOT(re, im, gate.q0, gate.q1, n);
    return;
  }
  const theta = s * gate.sign * Math.PI * params[gate.pIdx];
  if (gate.type === 'rx') applyRx(re, im, gate.q0, theta, n);
  else if (gate.type === 'ry') applyRy(re, im, gate.q0, theta, n);
  else if (gate.type === 'rz') applyRz(re, im, gate.q0, theta, n);
  else if (gate.type === 'rzz') applyRzz(re, im, gate.q0, gate.q1, theta, n);
  else if (gate.type === 'rxx') applyRxx(re, im, gate.q0, gate.q1, theta, n);
  else if (gate.type === 'ryy') applyRyy(re, im, gate.q0, gate.q1, theta, n);
}

// ─── Exact qcnn.ipynb Circuit Builders ──────────────────────────────────────

function pushOneQubitUnitary(tape, q, offset) {
  tape.push({ type: 'rx', q0: q, pIdx: offset, sign: 1 });
  tape.push({ type: 'ry', q0: q, pIdx: offset + 1, sign: 1 });
  tape.push({ type: 'rz', q0: q, pIdx: offset + 2, sign: 1 });
}

function pushTwoQubitUnitary(tape, q0, q1, offset) {
  pushOneQubitUnitary(tape, q0, offset);
  pushOneQubitUnitary(tape, q1, offset + 3);
  tape.push({ type: 'rzz', q0, q1, pIdx: offset + 6, sign: 1 });
  tape.push({ type: 'ryy', q0, q1, pIdx: offset + 7, sign: 1 });
  tape.push({ type: 'rxx', q0, q1, pIdx: offset + 8, sign: 1 });
  pushOneQubitUnitary(tape, q0, offset + 9);
  pushOneQubitUnitary(tape, q1, offset + 12);
}

function pushTwoQubitPool(tape, src, sink, offset) {
  pushOneQubitUnitary(tape, sink, offset);
  pushOneQubitUnitary(tape, src, offset + 3);
  tape.push({ type: 'cnot', q0: src, q1: sink });
  tape.push({ type: 'rz', q0: sink, pIdx: offset + 2, sign: -1 });
  tape.push({ type: 'ry', q0: sink, pIdx: offset + 1, sign: -1 });
  tape.push({ type: 'rx', q0: sink, pIdx: offset, sign: -1 });
}

function pushConvLayer(tape, bits, offset, periodic = true) {
  // Even pairs
  for (let i = 0; i + 1 < bits.length; i += 2) {
    pushTwoQubitUnitary(tape, bits[i], bits[i + 1], offset);
  }
  // Odd pairs (with periodic wrap-around matching qcnn.ipynb!)
  for (let i = 1; i < bits.length; i += 2) {
    const nextIdx = (i + 1) % bits.length;
    if (!periodic && nextIdx === 0) continue;
    pushTwoQubitUnitary(tape, bits[i], bits[nextIdx], offset);
  }
}

function pushPoolLayer(tape, srcBits, sinkBits, offset) {
  for (let i = 0; i < Math.min(srcBits.length, sinkBits.length); i++) {
    pushTwoQubitPool(tape, srcBits[i], sinkBits[i], offset);
  }
}

/**
 * Build exact gate tape for either:
 *   - 'full' (Pure QCNN: 8->4->2->1 [63p] or 4->2->1 [42p])
 *   - 'single_conv' (1 Conv + 1 Pool [21p], used by Hybrid & each branch of Multi-QConv)
 */
export function buildQcnnTape(nQubits = 8, variant = 'full', periodic = true) {
  const bits = Array.from({ length: nQubits }, (_, i) => i);
  const tape = [];
  if (variant === 'single_conv') {
    const half = nQubits >> 1;
    pushConvLayer(tape, bits, 0, periodic);
    pushPoolLayer(tape, bits.slice(0, half), bits.slice(half), 15);
    return { tape, numParams: 21, readoutQubits: bits.slice(half) };
  }
  // Full hierarchical pooling: n -> n/2 -> ... -> 1
  let active = bits;
  let offset = 0;
  while (active.length > 1) {
    pushConvLayer(tape, active, offset, periodic);
    offset += 15;
    const half = active.length >> 1;
    pushPoolLayer(tape, active.slice(0, half), active.slice(half), offset);
    offset += 6;
    active = active.slice(half);
  }
  return { tape, numParams: offset, readoutQubits: [nQubits - 1] };
}

/**
 * Exact 1D Cluster State + single-qubit Rx(angle)(targetBit) preparation.
 */
export function prepareClusterExcitationState(nQubits, targetBit = -1, angle = 0, periodic = true) {
  const dim = 1 << nQubits;
  const re = new Float64Array(dim);
  const im = new Float64Array(dim);
  re[0] = 1.0;
  for (let q = 0; q < nQubits; q++) applyH(re, im, q, nQubits);
  for (let q = 0; q < nQubits; q++) {
    const next = (q + 1) % nQubits;
    if (!periodic && next === 0) continue;
    applyCZ(re, im, q, next, nQubits);
  }
  if (targetBit >= 0 && Math.abs(angle) > 1e-15) {
    applyRx(re, im, targetBit, angle, nQubits);
  }
  return { re, im };
}

/**
 * Measure exact cluster stabilizer <Z_{i-1} X_i Z_{i+1}> on periodic ring (or open chain).
 */
export function measureClusterStabilizer(re, im, site, nQubits, periodic = true) {
  const dim = 1 << nQubits;
  const mx = 1 << (nQubits - 1 - site);
  const left = (site - 1 + nQubits) % nQubits;
  const right = (site + 1) % nQubits;
  const hasLeft = periodic || site > 0;
  const hasRight = periodic || site < nQubits - 1;
  const ml = hasLeft ? (1 << (nQubits - 1 - left)) : 0;
  const mr = hasRight ? (1 << (nQubits - 1 - right)) : 0;
  const zMask = ml | mr;

  let exp = 0.0;
  for (let idx = 0; idx < dim; idx++) {
    const partner = idx ^ mx;
    // Parity of Z mask
    let bits = idx & zMask;
    let parity = 0;
    while (bits) { parity ^= (bits & 1); bits >>= 1; }
    const s = parity ? -1 : 1;
    exp += s * (re[idx] * re[partner] + im[idx] * im[partner]);
  }
  return exp;
}

export function verifyClusterStateStabilizers(nQubits = 8, periodic = true) {
  const st = prepareClusterExcitationState(nQubits, -1, 0, periodic);
  const values = [];
  let maxErr = 0;
  for (let i = 0; i < nQubits; i++) {
    const v = measureClusterStabilizer(st.re, st.im, i, nQubits, periodic);
    values.push(v);
    if (Math.abs(v - 1.0) > maxErr) maxErr = Math.abs(v - 1.0);
  }
  return { values, maxError: maxErr, exact: maxErr < 1e-12 };
}

function measureZ(re, im, q, n) {
  const dim = 1 << n;
  const mask = 1 << (n - 1 - q);
  let val = 0;
  for (let idx = 0; idx < dim; idx++) {
    const p = re[idx] * re[idx] + im[idx] * im[idx];
    val += (idx & mask) ? -p : p;
  }
  return val;
}

/**
 * Exact forward + reverse-mode adjoint pass for multi-readout expectation vector
 * y_k = <Z_{readoutQubits[k]}> and upstream cotangent dL/dy_k:
 * Computes BOTH outputs `exps` AND exact gradient `gradParams` wrt ALL quantum params!
 */
export function forwardAndAdjointQcnn(inRe, inIm, tape, params, readoutQubits, dLdy, nQubits, numParams, work) {
  const dim = 1 << nQubits;
  const re = work.re;
  const im = work.im;
  re.set(inRe);
  im.set(inIm);

  for (let g = 0; g < tape.length; g++) {
    applyGate(re, im, tape[g], params, nQubits, false);
  }

  const exps = new Float64Array(readoutQubits.length);
  for (let k = 0; k < readoutQubits.length; k++) {
    exps[k] = measureZ(re, im, readoutQubits[k], nQubits);
  }

  if (!dLdy) return { exps, gradParams: null };

  // Reverse-mode adjoint: |lambda> = sum_k (2 * dL/dy_k) Z_{r_k} |psi>
  // For f = <psi|O|psi>, df/dp = 2 Re <lambda | dU/dp | psi>.
  const lRe = work.lRe;
  const lIm = work.lIm;
  lRe.fill(0);
  lIm.fill(0);
  for (let idx = 0; idx < dim; idx++) {
    let coeff = 0;
    for (let k = 0; k < readoutQubits.length; k++) {
      const mask = 1 << (nQubits - 1 - readoutQubits[k]);
      coeff += dLdy[k] * ((idx & mask) ? -1 : 1);
    }
    lRe[idx] = coeff * re[idx];
    lIm[idx] = coeff * im[idx];
  }

  const gradParams = new Float64Array(numParams);
  const dRe = work.dRe;
  const dIm = work.dIm;

  for (let g = tape.length - 1; g >= 0; g--) {
    const gate = tape[g];
    if (gate.type !== 'cnot') {
      applyScaledPauliGenerator(re, im, gate, dRe, dIm, nQubits);
      let dot = 0;
      for (let idx = 0; idx < dim; idx++) {
        dot += lRe[idx] * dRe[idx] + lIm[idx] * dIm[idx];
      }
      gradParams[gate.pIdx] += 2.0 * dot;
    }
    applyGate(re, im, gate, params, nQubits, true);
    applyGate(lRe, lIm, gate, params, nQubits, true);
  }

  return { exps, gradParams };
}

function createWorkBuffers(nQubits) {
  const dim = 1 << nQubits;
  return {
    re: new Float64Array(dim),
    im: new Float64Array(dim),
    lRe: new Float64Array(dim),
    lIm: new Float64Array(dim),
    dRe: new Float64Array(dim),
    dIm: new Float64Array(dim)
  };
}

class AdamOptimizer {
  constructor(n, lr = 0.02, b1 = 0.9, b2 = 0.999, eps = 1e-8) {
    this.lr = lr; this.b1 = b1; this.b2 = b2; this.eps = eps; this.t = 0;
    this.m = new Float64Array(n);
    this.v = new Float64Array(n);
  }
  step(params, grads) {
    this.t++;
    const c1 = 1 - Math.pow(this.b1, this.t);
    const c2 = 1 - Math.pow(this.b2, this.t);
    for (let i = 0; i < params.length; i++) {
      const g = grads[i];
      this.m[i] = this.b1 * this.m[i] + (1 - this.b1) * g;
      this.v[i] = this.b2 * this.v[i] + (1 - this.b2) * g * g;
      const mHat = this.m[i] / c1;
      const vHat = this.v[i] / c2;
      params[i] -= this.lr * mHat / (Math.sqrt(vHat) + this.eps);
    }
  }
}

/**
 * Generate qcnn.ipynb cluster excitation dataset (nRounds * nQubits samples, 70/30 split).
 */
export function generateQcnnDataset(nQubits = 8, nRounds = 10, periodic = true, seed = 2026) {
  const rng = createSeededRng(seed);
  const items = [];
  for (let r = 0; r < nRounds; r++) {
    for (let bit = 0; bit < nQubits; bit++) {
      const angle = (rng() * 2 - 1) * Math.PI;
      const label = (angle >= -Math.PI * 0.5 && angle <= Math.PI * 0.5) ? 1.0 : -1.0;
      const state = prepareClusterExcitationState(nQubits, bit, angle, periodic);
      items.push({ bit, angle, label, re: state.re, im: state.im });
    }
  }
  // Fisher-Yates shuffle
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = items[i]; items[i] = items[j]; items[j] = tmp;
  }
  const split = Math.floor(items.length * 0.7);
  return {
    train: items.slice(0, split),
    test: items.slice(split)
  };
}

function initDenseParams(inDim, hiddenDim, rng) {
  // W1: hidden x inDim, b1: hidden, W2: hidden, b2: 1
  const s1 = Math.sqrt(1.0 / Math.max(1, inDim));
  const s2 = Math.sqrt(1.0 / Math.max(1, hiddenDim));
  const total = hiddenDim * inDim + hiddenDim + hiddenDim + 1;
  const p = new Float64Array(total);
  let idx = 0;
  for (let i = 0; i < hiddenDim * inDim; i++) p[idx++] = (rng() * 2 - 1) * s1;
  idx += hiddenDim; // b1 = 0
  for (let i = 0; i < hiddenDim; i++) p[idx++] = (rng() * 2 - 1) * s2;
  // b2 = 0
  return p;
}

function denseForwardBackward(x, denseP, inDim, hiddenDim, targetY, outGradDense, outGradX) {
  const w1Off = 0;
  const b1Off = hiddenDim * inDim;
  const w2Off = b1Off + hiddenDim;
  const b2Off = w2Off + hiddenDim;

  const h = new Float64Array(hiddenDim);
  let pred = denseP[b2Off];
  for (let j = 0; j < hiddenDim; j++) {
    let acc = denseP[b1Off + j];
    const row = w1Off + j * inDim;
    for (let i = 0; i < inDim; i++) acc += denseP[row + i] * x[i];
    h[j] = acc; // Keras Dense(8) linear activation as in qcnn.ipynb!
    pred += denseP[w2Off + j] * acc;
  }

  if (targetY === null) return pred;

  // MSE loss derivative: d((pred - y)^2)/d(pred) = 2*(pred - y)
  const dLossDPred = 2.0 * (pred - targetY);
  outGradDense[b2Off] += dLossDPred;
  for (let j = 0; j < hiddenDim; j++) {
    outGradDense[w2Off + j] += dLossDPred * h[j];
    const dH = dLossDPred * denseP[w2Off + j];
    outGradDense[b1Off + j] += dH;
    const row = w1Off + j * inDim;
    for (let i = 0; i < inDim; i++) {
      outGradDense[row + i] += dH * x[i];
      outGradX[i] += dH * denseP[row + i];
    }
  }
  return pred;
}

function trainSingleArchitecture({ arch, nQubits, dataset, epochs, lr, periodic, seed, probeState }) {
  const rng = createSeededRng(seed);
  const work = createWorkBuffers(nQubits);
  const hiddenDim = 8;

  const isPure = arch === 'qcnn';
  const numBranches = arch === 'multi_qconv' ? 3 : 1;
  const spec = buildQcnnTape(nQubits, isPure ? 'full' : 'single_conv', periodic);
  const qPerBranch = spec.numParams;
  const qTotal = qPerBranch * numBranches;
  const readoutDim = spec.readoutQubits.length * numBranches;

  // TFQ initializes PQC params uniformly in [0, 2pi] (Cirq powers in [0, 2])
  const qParams = new Float64Array(qTotal);
  for (let i = 0; i < qTotal; i++) qParams[i] = rng() * 2.0;

  const denseParams = isPure ? new Float64Array(0) : initDenseParams(readoutDim, hiddenDim, rng);
  const cTotal = denseParams.length;

  const optQ = new AdamOptimizer(qTotal, lr);
  const optC = isPure ? null : new AdamOptimizer(cTotal, lr);

  const evalSet = (items) => {
    let mse = 0, correct = 0;
    const feat = new Float64Array(readoutDim);
    for (let s = 0; s < items.length; s++) {
      const it = items[s];
      for (let b = 0; b < numBranches; b++) {
        const sub = qParams.subarray(b * qPerBranch, (b + 1) * qPerBranch);
        const { exps } = forwardAndAdjointQcnn(it.re, it.im, spec.tape, sub, spec.readoutQubits, null, nQubits, qPerBranch, work);
        for (let k = 0; k < exps.length; k++) feat[b * exps.length + k] = exps[k];
      }
      const pred = isPure ? feat[0] : denseForwardBackward(feat, denseParams, readoutDim, hiddenDim, null, null, null);
      const diff = pred - it.label;
      mse += diff * diff;
      if ((pred >= 0 ? 1 : -1) === it.label) correct++;
    }
    return {
      loss: mse / Math.max(1, items.length),
      acc: (correct / Math.max(1, items.length)) * 100
    };
  };

  const history = [];
  const batchSize = 16;

  for (let ep = 1; ep <= epochs; ep++) {
    const order = dataset.train.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    }

    for (let start = 0; start < order.length; start += batchSize) {
      const end = Math.min(order.length, start + batchSize);
      const bLen = end - start;
      const gQ = new Float64Array(qTotal);
      const gC = isPure ? null : new Float64Array(cTotal);

      for (let bi = start; bi < end; bi++) {
        const it = dataset.train[order[bi]];
        const feat = new Float64Array(readoutDim);
        for (let b = 0; b < numBranches; b++) {
          const sub = qParams.subarray(b * qPerBranch, (b + 1) * qPerBranch);
          const { exps } = forwardAndAdjointQcnn(it.re, it.im, spec.tape, sub, spec.readoutQubits, null, nQubits, qPerBranch, work);
          for (let k = 0; k < exps.length; k++) feat[b * exps.length + k] = exps[k];
        }

        const dLdy = new Float64Array(readoutDim);
        if (isPure) {
          dLdy[0] = 2.0 * (feat[0] - it.label);
        } else {
          denseForwardBackward(feat, denseParams, readoutDim, hiddenDim, it.label, gC, dLdy);
        }

        for (let b = 0; b < numBranches; b++) {
          const sub = qParams.subarray(b * qPerBranch, (b + 1) * qPerBranch);
          const rLen = spec.readoutQubits.length;
          const subGradY = dLdy.subarray(b * rLen, (b + 1) * rLen);
          const { gradParams } = forwardAndAdjointQcnn(it.re, it.im, spec.tape, sub, spec.readoutQubits, subGradY, nQubits, qPerBranch, work);
          for (let k = 0; k < qPerBranch; k++) gQ[b * qPerBranch + k] += gradParams[k] / bLen;
        }
      }

      if (!isPure) {
        for (let k = 0; k < cTotal; k++) gC[k] /= bLen;
        optC.step(denseParams, gC);
      }
      optQ.step(qParams, gQ);
    }

    const tr = evalSet(dataset.train);
    const te = evalSet(dataset.test);
    history.push({
      epoch: ep,
      trainLoss: Number(tr.loss.toFixed(4)),
      trainAcc: Number(tr.acc.toFixed(2)),
      valLoss: Number(te.loss.toFixed(4)),
      valAcc: Number(te.acc.toFixed(2))
    });
  }

  // Evaluate interactive probe state
  const probeFeat = new Float64Array(readoutDim);
  for (let b = 0; b < numBranches; b++) {
    const sub = qParams.subarray(b * qPerBranch, (b + 1) * qPerBranch);
    const { exps } = forwardAndAdjointQcnn(probeState.re, probeState.im, spec.tape, sub, spec.readoutQubits, null, nQubits, qPerBranch, work);
    for (let k = 0; k < exps.length; k++) probeFeat[b * exps.length + k] = exps[k];
  }
  const probePred = isPure ? probeFeat[0] : denseForwardBackward(probeFeat, denseParams, readoutDim, hiddenDim, null, null, null);
  const last = history[history.length - 1] || { trainLoss: 1, trainAcc: 50, valLoss: 1, valAcc: 50 };

  return {
    arch,
    label: arch === 'qcnn' ? 'Pure QCNN' : arch === 'hybrid' ? 'Hybrid QCNN + Dense(8)' : 'Multi-QConv (3 Filters + Dense)',
    quantumParams: qTotal,
    classicalParams: cTotal,
    totalParams: qTotal + cTotal,
    readoutDim,
    finalTrainLoss: last.trainLoss,
    finalTrainAcc: last.trainAcc,
    finalValLoss: last.valLoss,
    finalValAcc: last.valAcc,
    probePrediction: Number(probePred.toFixed(4)),
    probeClass: probePred >= 0 ? 1 : -1,
    history
  };
}

/**
 * Main entry point matching TFQ qcnn.ipynb:
 * Trains one or all three architectures (`qcnn`, `hybrid`, `multi_qconv`) on periodic/open cluster excitations.
 */
export function runTfqQcnnExcitationBenchmark({
  numQubits = 8,
  periodic = true,
  nRounds = 8,
  epochs = 14,
  lr = 0.025,
  architecture = 'compare_all', // 'compare_all' | 'qcnn' | 'hybrid' | 'multi_qconv'
  probeBit = 3,
  probeAngle = 0.45,
  seed = 2026
} = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const nQ = numQubits <= 4 ? 4 : 8;
  // Keep 8-qubit all-3 comparison fast & interactive in browser
  const rounds = nQ === 8 ? Math.min(nRounds, 10) : Math.min(nRounds, 16);
  const dataset = generateQcnnDataset(nQ, rounds, periodic, seed);
  const probeState = prepareClusterExcitationState(nQ, Math.min(nQ - 1, Math.max(0, probeBit)), probeAngle, periodic);
  const probeStabilizers = Array.from({ length: nQ }, (_, i) =>
    Number(measureClusterStabilizer(probeState.re, probeState.im, i, nQ, periodic).toFixed(4))
  );
  const probeLabel = (probeAngle >= -Math.PI * 0.5 && probeAngle <= Math.PI * 0.5) ? 1 : -1;

  const archList = architecture === 'compare_all' ? ['qcnn', 'hybrid', 'multi_qconv'] : [architecture];
  const models = {};
  for (let i = 0; i < archList.length; i++) {
    const a = archList[i];
    models[a] = trainSingleArchitecture({
      arch: a,
      nQubits: nQ,
      dataset,
      epochs,
      lr,
      periodic,
      seed: seed + 101 * (i + 1),
      probeState
    });
  }

  const runtimeMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) * 10) / 10;

  return {
    numQubits: nQ,
    periodic,
    trainCount: dataset.train.length,
    testCount: dataset.test.length,
    epochs,
    lr,
    probeBit: Math.min(nQ - 1, Math.max(0, probeBit)),
    probeAngle: Number(probeAngle.toFixed(3)),
    probeLabel,
    probeStabilizers,
    baselineStabilizerCheck: verifyClusterStateStabilizers(nQ, periodic),
    models,
    runtimeMs
  };
}
