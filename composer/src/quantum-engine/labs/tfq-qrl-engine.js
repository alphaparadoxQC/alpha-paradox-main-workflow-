/**
 * TensorFlow Quantum — Quantum Reinforcement Learning (CartPole-v1) Engine
 * Faithful exact 4-qubit ReUploadingPQC + CartPole-v1 physics implementation of:
 *   /Downloads/quantum_reinforcement_learning.ipynb
 *   1. Jerbi et al., NeurIPS 2021 (arXiv:2103.05577) — Variational Policy-Gradient (REINFORCE):
 *        - 4Q ReUploadingPQC: [Rx, Ry, Rz] + circular CZ ring + Rx(lambda_{l,i} * s_i) re-uploading
 *        - Observable Z0*Z1*Z2*Z3, Alternating weights w=[1, -1], softmax(beta * w * <O>)
 *        - Separate Adam learning rates for lambda (in), theta (var), w (out)
 *   2. Skolik et al., Quantum 2022 (arXiv:2103.15084) — Quantum Deep Q-Learning (Q-DQN):
 *        - Observables [Z0*Z1, Z2*Z3], Rescaling layer w_a * (1 + <O_a>) / 2
 *        - Replay buffer, target network sync, epsilon-greedy decay, Huber loss TD updates
 *   - Uses EXACT reverse-mode adjoint differentiation for ALL (theta, lambda) parameters!
 *   - Runs inside an exact Barto-Sutton-Anderson CartPole-v1 physics engine.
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

// ─── Exact Gymnasium CartPole-v1 Environment ─────────────────────────────────

export const CARTPOLE_STATE_BOUNDS = [2.4, 2.5, 0.21, 2.5];

export function createCartPoleEnv(rng) {
  const gravity = 9.8;
  const masscart = 1.0;
  const masspole = 0.1;
  const totalMass = masscart + masspole;
  const length = 0.5;
  const polemassLength = masspole * length;
  const forceMag = 10.0;
  const tau = 0.02;
  const thetaThreshold = 12 * (2 * Math.PI) / 360;
  const xThreshold = 2.4;

  let state = [0, 0, 0, 0];
  let steps = 0;

  const reset = () => {
    state = [
      (rng() - 0.5) * 0.1,
      (rng() - 0.5) * 0.1,
      (rng() - 0.5) * 0.1,
      (rng() - 0.5) * 0.1
    ];
    steps = 0;
    return [...state];
  };

  const step = (action) => {
    let [x, xDot, theta, thetaDot] = state;
    const force = action === 1 ? forceMag : -forceMag;
    const cosTheta = Math.cos(theta);
    const sinTheta = Math.sin(theta);

    const temp = (force + polemassLength * thetaDot * thetaDot * sinTheta) / totalMass;
    const thetaAcc = (gravity * sinTheta - cosTheta * temp) / (length * (4 / 3 - (masspole * cosTheta * cosTheta) / totalMass));
    const xAcc = temp - (polemassLength * thetaAcc * cosTheta) / totalMass;

    x += tau * xDot;
    xDot += tau * xAcc;
    theta += tau * thetaDot;
    thetaDot += tau * thetaAcc;
    steps += 1;

    state = [x, xDot, theta, thetaDot];
    const terminated = x < -xThreshold || x > xThreshold || theta < -thetaThreshold || theta > thetaThreshold;
    const truncated = steps >= 500;
    return { nextState: [...state], reward: 1.0, done: terminated || truncated, terminated, truncated };
  };

  return { reset, step };
}

// ─── Exact 4-Qubit ReUploadingPQC + Reverse-Mode Adjoint Gradients ──────────

const NQ = 4;
const DIM = 1 << NQ; // 16

function applyRotGate(re, im, axis, q, angle) {
  const step = 1 << (NQ - 1 - q);
  const c = Math.cos(angle / 2);
  const s = Math.sin(angle / 2);
  for (let i = 0; i < DIM; i += step << 1) {
    for (let j = i; j < i + step; j++) {
      const k = j + step;
      const r0 = re[j], i0 = im[j], r1 = re[k], i1 = im[k];
      if (axis === 0) { // Rx
        re[j] = c * r0 + s * i1; im[j] = c * i0 - s * r1;
        re[k] = s * i0 + c * r1; im[k] = -s * r0 + c * i1;
      } else if (axis === 1) { // Ry
        re[j] = c * r0 - s * r1; im[j] = c * i0 - s * i1;
        re[k] = s * r0 + c * r1; im[k] = s * i0 + c * i1;
      } else { // Rz
        re[j] = c * r0 + s * i0; im[j] = c * i0 - s * r0;
        re[k] = c * r1 - s * i1; im[k] = c * i1 + s * r1;
      }
    }
  }
}

function applyCZRing(re, im) {
  // Circular CZ: (0,1), (1,2), (2,3), (3,0)
  const pairs = [[0, 1], [1, 2], [2, 3], [3, 0]];
  for (const [q0, q1] of pairs) {
    const m0 = 1 << (NQ - 1 - q0);
    const m1 = 1 << (NQ - 1 - q1);
    for (let i = 0; i < DIM; i++) {
      if ((i & m0) && (i & m1)) { re[i] = -re[i]; im[i] = -im[i]; }
    }
  }
}

// Multiply statevector in-place by Pauli operator X/Y/Z on qubit q
function applyPauli(re, im, axis, q) {
  const step = 1 << (NQ - 1 - q);
  for (let i = 0; i < DIM; i += step << 1) {
    for (let j = i; j < i + step; j++) {
      const k = j + step;
      const r0 = re[j], i0 = im[j], r1 = re[k], i1 = im[k];
      if (axis === 0) { // X
        re[j] = r1; im[j] = i1; re[k] = r0; im[k] = i0;
      } else if (axis === 1) { // Y
        re[j] = i1; im[j] = -r1; re[k] = -i0; im[k] = r0;
      } else { // Z
        re[k] = -r1; im[k] = -i1;
      }
    }
  }
}

function applyZMask(re, im, mask) {
  for (let i = 0; i < DIM; i++) {
    let parity = 0;
    for (let b = 0; b < NQ; b++) {
      if ((mask & (1 << b)) && (i & (1 << (NQ - 1 - b)))) parity ^= 1;
    }
    if (parity) { re[i] = -re[i]; im[i] = -im[i]; }
  }
}

function measureZMask(re, im, mask) {
  let sum = 0;
  for (let i = 0; i < DIM; i++) {
    let parity = 0;
    for (let b = 0; b < NQ; b++) {
      if ((mask & (1 << b)) && (i & (1 << (NQ - 1 - b)))) parity ^= 1;
    }
    const prob = re[i] * re[i] + im[i] * im[i];
    sum += parity ? -prob : prob;
  }
  return sum;
}

// Forward pass of ReUploadingPQC
// theta length = 3 * (nLayers + 1) * 4
// lam   length = nLayers * 4
export function forwardReUploadingPqc(sNorm, theta, lam, nLayers, obsMasks) {
  const re = new Float64Array(DIM);
  const im = new Float64Array(DIM);
  re[0] = 1;

  let tIdx = 0;
  let lIdx = 0;
  for (let l = 0; l < nLayers; l++) {
    for (let q = 0; q < NQ; q++) {
      applyRotGate(re, im, 0, q, theta[tIdx++]);
      applyRotGate(re, im, 1, q, theta[tIdx++]);
      applyRotGate(re, im, 2, q, theta[tIdx++]);
    }
    applyCZRing(re, im);
    for (let q = 0; q < NQ; q++) {
      applyRotGate(re, im, 0, q, lam[lIdx++] * sNorm[q]);
    }
  }
  // Final variational layer
  for (let q = 0; q < NQ; q++) {
    applyRotGate(re, im, 0, q, theta[tIdx++]);
    applyRotGate(re, im, 1, q, theta[tIdx++]);
    applyRotGate(re, im, 2, q, theta[tIdx++]);
  }

  const exps = obsMasks.map(m => measureZMask(re, im, m));
  return { exps, re, im };
}

// Exact Reverse-Mode Adjoint Gradients for d(sum_o upstream[o] * <O_o>) / d(theta, lam)
export function adjointReUploadingPqc(sNorm, theta, lam, nLayers, obsMasks, upstream) {
  const { exps, re, im } = forwardReUploadingPqc(sNorm, theta, lam, nLayers, obsMasks);
  const gTheta = new Float64Array(theta.length);
  const gLam = new Float64Array(lam.length);

  // Build |lambda> = O |psi> where O = sum_o upstream[o] * Z_mask[o]
  const lRe = new Float64Array(DIM);
  const lIm = new Float64Array(DIM);
  for (let o = 0; o < obsMasks.length; o++) {
    const w = upstream[o];
    if (Math.abs(w) < 1e-15) continue;
    const oRe = new Float64Array(re);
    const oIm = new Float64Array(im);
    applyZMask(oRe, oIm, obsMasks[o]);
    for (let i = 0; i < DIM; i++) {
      lRe[i] += w * oRe[i];
      lIm[i] += w * oIm[i];
    }
  }

  // Exact inner product: 2 * Re( <lambda | (-i/2 P) | psi> ) = Im( <lambda | P | psi> )
  const gradOfRot = (axis, q) => {
    const pRe = new Float64Array(re);
    const pIm = new Float64Array(im);
    applyPauli(pRe, pIm, axis, q);
    let imPart = 0;
    for (let i = 0; i < DIM; i++) {
      // conj(l) * p = (lr - i li)(pr + i pi) -> imag = lr * pi - li * pr
      imPart += lRe[i] * pIm[i] - lIm[i] * pRe[i];
    }
    return imPart;
  };

  // Uncompute in exact reverse order
  let tIdx = theta.length - 1;
  let lIdx = lam.length - 1;

  // Reverse final variational layer
  for (let q = NQ - 1; q >= 0; q--) {
    for (let axis = 2; axis >= 0; axis--) {
      gTheta[tIdx] = gradOfRot(axis, q);
      applyRotGate(re, im, axis, q, -theta[tIdx]);
      applyRotGate(lRe, lIm, axis, q, -theta[tIdx]);
      tIdx--;
    }
  }

  for (let l = nLayers - 1; l >= 0; l--) {
    // Reverse encoding Rx(lam * s)
    for (let q = NQ - 1; q >= 0; q--) {
      const ang = lam[lIdx] * sNorm[q];
      gLam[lIdx] = gradOfRot(0, q) * sNorm[q];
      applyRotGate(re, im, 0, q, -ang);
      applyRotGate(lRe, lIm, 0, q, -ang);
      lIdx--;
    }
    // CZ is self-inverse
    applyCZRing(re, im);
    applyCZRing(lRe, lIm);
    // Reverse variational layer
    for (let q = NQ - 1; q >= 0; q--) {
      for (let axis = 2; axis >= 0; axis--) {
        gTheta[tIdx] = gradOfRot(axis, q);
        applyRotGate(re, im, axis, q, -theta[tIdx]);
        applyRotGate(lRe, lIm, axis, q, -theta[tIdx]);
        tIdx--;
      }
    }
  }

  return { exps, gTheta, gLam };
}

class AdamVec {
  constructor(len, lr, amsgrad = true) {
    this.m = new Float64Array(len);
    this.v = new Float64Array(len);
    this.vHatMax = new Float64Array(len);
    this.lr = lr;
    this.amsgrad = amsgrad;
    this.t = 0;
  }

  step(params, grads, sign = 1) {
    this.t++;
    const b1 = 0.9, b2 = 0.999, eps = 1e-8;
    const c1 = 1 - Math.pow(b1, this.t);
    const c2 = 1 - Math.pow(b2, this.t);
    for (let i = 0; i < params.length; i++) {
      const g = Math.max(-5, Math.min(5, grads[i]));
      this.m[i] = b1 * this.m[i] + (1 - b1) * g;
      this.v[i] = b2 * this.v[i] + (1 - b2) * g * g;
      const vHat = this.v[i] / c2;
      if (this.amsgrad) this.vHatMax[i] = Math.max(this.vHatMax[i], vHat);
      const denom = Math.sqrt(this.amsgrad ? this.vHatMax[i] : vHat) + eps;
      params[i] -= sign * this.lr * (this.m[i] / c1) / denom;
    }
  }
}

// ─── Algorithm 1: Policy-Gradient REINFORCE (Jerbi et al. 2021) ──────────────

function runReinforceCartPole({ nLayers = 2, beta = 1.5, gamma = 0.99, episodes = 48, seed = 42 }) {
  const rng = createSeededRng(seed);
  const env = createCartPoleEnv(rng);
  const theta = Float64Array.from({ length: 3 * (nLayers + 1) * NQ }, () => rng() * Math.PI);
  const lam = Float64Array.from({ length: nLayers * NQ }, () => 1.0);
  const outW = Float64Array.from([1.0, -1.0]); // Alternating observable weights

  const optTheta = new AdamVec(theta.length, 0.04, true);
  const optLam = new AdamVec(lam.length, 0.12, true);
  const optOut = new AdamVec(outW.length, 0.12, true);

  const obsMask = [0b1111]; // Z_0 * Z_1 * Z_2 * Z_3
  const batchSize = 4;
  const rewardHistory = [];
  let bestReward = 0;
  let bestSnapshot = null;

  const getPolicy = (sNorm) => {
    const { exps } = forwardReUploadingPqc(sNorm, theta, lam, nLayers, obsMask);
    const e = exps[0];
    const z0 = beta * outW[0] * e;
    const z1 = beta * outW[1] * e;
    const mx = Math.max(z0, z1);
    const e0 = Math.exp(z0 - mx), e1 = Math.exp(z1 - mx);
    const sum = e0 + e1;
    return { probs: [e0 / sum, e1 / sum], exp: e };
  };

  let epDone = 0;
  while (epDone < episodes) {
    const curBatch = Math.min(batchSize, episodes - epDone);
    const gThetaAcc = new Float64Array(theta.length);
    const gLamAcc = new Float64Array(lam.length);
    const gOutAcc = new Float64Array(outW.length);

    for (let b = 0; b < curBatch; b++) {
      let s = env.reset();
      const states = [], actions = [], rewards = [];
      let totalR = 0;
      const traj = [];

      while (true) {
        const sNorm = s.map((v, i) => v / CARTPOLE_STATE_BOUNDS[i]);
        const { probs } = getPolicy(sNorm);
        const action = rng() < probs[0] ? 0 : 1;
        states.push(sNorm);
        actions.push(action);
        traj.push({ x: Number(s[0].toFixed(3)), theta: Number(s[2].toFixed(4)), action, pRight: Number(probs[1].toFixed(3)) });
        const stepOut = env.step(action);
        rewards.push(stepOut.reward);
        totalR += stepOut.reward;
        s = stepOut.nextState;
        if (stepOut.done) break;
      }

      if (totalR >= bestReward) {
        bestReward = totalR;
        bestSnapshot = traj.slice(0, 120);
      }

      // Compute normalized discounted returns
      const returns = new Float64Array(rewards.length);
      let G = 0;
      for (let t = rewards.length - 1; t >= 0; t--) {
        G = rewards[t] + gamma * G;
        returns[t] = G;
      }
      let mean = 0;
      for (let t = 0; t < returns.length; t++) mean += returns[t] / returns.length;
      let varSum = 0;
      for (let t = 0; t < returns.length; t++) varSum += (returns[t] - mean) ** 2;
      const std = Math.sqrt(varSum / returns.length) + 1e-8;
      for (let t = 0; t < returns.length; t++) returns[t] = (returns[t] - mean) / std;

      // Exact adjoint policy-gradient accumulation: loss = -log pi(a|s) * R
      for (let t = 0; t < states.length; t++) {
        const sNorm = states[t];
        const a = actions[t];
        const ret = returns[t];
        const { probs, exp } = getPolicy(sNorm);
        // d(-log p_a)/dz_c = p_c - delta(c, a)
        const dZ0 = (probs[0] - (a === 0 ? 1 : 0)) * ret / curBatch;
        const dZ1 = (probs[1] - (a === 1 ? 1 : 0)) * ret / curBatch;
        gOutAcc[0] += dZ0 * beta * exp;
        gOutAcc[1] += dZ1 * beta * exp;
        const dExp = dZ0 * beta * outW[0] + dZ1 * beta * outW[1];

        const { gTheta, gLam } = adjointReUploadingPqc(sNorm, theta, lam, nLayers, obsMask, [dExp]);
        for (let i = 0; i < theta.length; i++) gThetaAcc[i] += gTheta[i];
        for (let i = 0; i < lam.length; i++) gLamAcc[i] += gLam[i];
      }

      epDone++;
      const win = rewardHistory.slice(-9).map(r => r.reward);
      win.push(totalR);
      const avg10 = win.reduce((a, c) => a + c, 0) / win.length;
      rewardHistory.push({ episode: epDone, reward: totalR, avgReward: Number(avg10.toFixed(1)) });
    }

    optTheta.step(theta, gThetaAcc);
    optLam.step(lam, gLamAcc);
    optOut.step(outW, gOutAcc);
  }

  return {
    algorithm: 'reinforce',
    nParamsTheta: theta.length,
    nParamsLambda: lam.length,
    nParamsOut: outW.length,
    observables: '⟨Z₀Z₁Z₂Z₃⟩',
    finalAvgReward: rewardHistory[rewardHistory.length - 1].avgReward,
    bestReward,
    initialAvgReward: rewardHistory.slice(0, Math.min(8, rewardHistory.length)).reduce((a, r) => a + r.reward, 0) / Math.min(8, rewardHistory.length),
    lambdaWeights: Array.from(lam).map(v => Number(v.toFixed(3))),
    outWeights: Array.from(outW).map(v => Number(v.toFixed(3))),
    rewardHistory,
    trajectory: bestSnapshot || []
  };
}

// ─── Algorithm 2: Quantum Deep Q-Learning / Q-DQN (Skolik et al. 2022) ──────

function runDqnCartPole({ nLayers = 2, gamma = 0.99, episodes = 48, activation = 'linear', seed = 42 }) {
  const rng = createSeededRng(seed + 17);
  const env = createCartPoleEnv(rng);
  const theta = Float64Array.from({ length: 3 * (nLayers + 1) * NQ }, () => rng() * Math.PI);
  const lam = Float64Array.from({ length: nLayers * NQ }, () => 1.0);
  const outW = Float64Array.from([1.0, 1.0]);

  let targetTheta = new Float64Array(theta);
  let targetLam = new Float64Array(lam);
  let targetOutW = new Float64Array(outW);

  const optTheta = new AdamVec(theta.length, 0.015, true);
  const optLam = new AdamVec(lam.length, 0.025, true);
  const optOut = new AdamVec(outW.length, 0.12, true);

  const obsMasks = [0b0011, 0b1100]; // Z_0*Z_1 (action 0) and Z_2*Z_3 (action 1)
  const replay = [];
  const maxReplay = 1000;
  let epsilon = 1.0;
  const epsMin = 0.05;
  const epsDecay = 0.93;
  let stepCount = 0;

  const evalQ = (sArr, th, lm, ow) => {
    const sNorm = sArr.map((v, i) => v / CARTPOLE_STATE_BOUNDS[i]);
    const { exps } = forwardReUploadingPqc(sNorm, th, lm, nLayers, obsMasks);
    const q = exps.map((e, a) => {
      const act = activation === 'tanh' ? Math.tanh(e) : e;
      return ow[a] * ((act + 1) / 2);
    });
    return { q, exps, sNorm };
  };

  const rewardHistory = [];
  let bestReward = 0;
  let bestSnapshot = null;

  for (let ep = 1; ep <= episodes; ep++) {
    let s = env.reset();
    let totalR = 0;
    const traj = [];

    while (true) {
      const { q } = evalQ(s, theta, lam, outW);
      const action = rng() < epsilon ? (rng() < 0.5 ? 0 : 1) : (q[1] > q[0] ? 1 : 0);
      traj.push({ x: Number(s[0].toFixed(3)), theta: Number(s[2].toFixed(4)), action, q0: Number(q[0].toFixed(2)), q1: Number(q[1].toFixed(2)) });
      const { nextState, reward, done } = env.step(action);
      replay.push({ s, a: action, r: reward, ns: nextState, done: done ? 1 : 0 });
      if (replay.length > maxReplay) replay.shift();
      s = nextState;
      totalR += reward;
      stepCount++;

      // Train on mini-batch every 8 steps
      if (replay.length >= 16 && stepCount % 8 === 0) {
        const mb = 8;
        const gThetaAcc = new Float64Array(theta.length);
        const gLamAcc = new Float64Array(lam.length);
        const gOutAcc = new Float64Array(outW.length);
        for (let b = 0; b < mb; b++) {
          const tr = replay[Math.floor(rng() * replay.length)];
          const tQ = evalQ(tr.ns, targetTheta, targetLam, targetOutW).q;
          const targetVal = tr.r + gamma * Math.max(tQ[0], tQ[1]) * (1 - tr.done);
          const cur = evalQ(tr.s, theta, lam, outW);
          const err = cur.q[tr.a] - targetVal;
          // Huber loss gradient (delta = 1.0)
          const dQ = Math.max(-1, Math.min(1, err)) / mb;
          const rawE = cur.exps[tr.a];
          const act = activation === 'tanh' ? Math.tanh(rawE) : rawE;
          const dAct = activation === 'tanh' ? (1 - act * act) : 1;
          gOutAcc[tr.a] += dQ * ((act + 1) / 2);
          const up = [0, 0];
          up[tr.a] = dQ * outW[tr.a] * 0.5 * dAct;
          const { gTheta, gLam } = adjointReUploadingPqc(cur.sNorm, theta, lam, nLayers, obsMasks, up);
          for (let i = 0; i < theta.length; i++) gThetaAcc[i] += gTheta[i];
          for (let i = 0; i < lam.length; i++) gLamAcc[i] += gLam[i];
        }
        optTheta.step(theta, gThetaAcc);
        optLam.step(lam, gLamAcc);
        optOut.step(outW, gOutAcc);
      }

      if (stepCount % 32 === 0) {
        targetTheta = new Float64Array(theta);
        targetLam = new Float64Array(lam);
        targetOutW = new Float64Array(outW);
      }

      if (done) break;
    }

    if (totalR >= bestReward) {
      bestReward = totalR;
      bestSnapshot = traj.slice(0, 120);
    }

    epsilon = Math.max(epsMin, epsilon * epsDecay);
    const win = rewardHistory.slice(-9).map(r => r.reward);
    win.push(totalR);
    rewardHistory.push({
      episode: ep,
      reward: totalR,
      avgReward: Number((win.reduce((a, c) => a + c, 0) / win.length).toFixed(1)),
      epsilon: Number(epsilon.toFixed(3))
    });
  }

  return {
    algorithm: 'dqn',
    nParamsTheta: theta.length,
    nParamsLambda: lam.length,
    nParamsOut: outW.length,
    observables: '[⟨Z₀Z₁⟩, ⟨Z₂Z₃⟩]',
    activation,
    finalAvgReward: rewardHistory[rewardHistory.length - 1].avgReward,
    bestReward,
    initialAvgReward: rewardHistory.slice(0, Math.min(8, rewardHistory.length)).reduce((a, r) => a + r.reward, 0) / Math.min(8, rewardHistory.length),
    finalEpsilon: Number(epsilon.toFixed(3)),
    lambdaWeights: Array.from(lam).map(v => Number(v.toFixed(3))),
    outWeights: Array.from(outW).map(v => Number(v.toFixed(3))),
    rewardHistory,
    trajectory: bestSnapshot || []
  };
}

// ─── Public API: Run REINFORCE, Q-DQN, or Compare Both ───────────────────────

export function runTfqQrlBenchmark({
  mode = 'compare', // 'reinforce' | 'dqn' | 'compare'
  nLayers = 2,
  beta = 1.5,
  gamma = 0.99,
  episodes = 40,
  activation = 'linear',
  seed = 42
} = {}) {
  const L = Math.max(1, Math.min(4, Math.floor(nLayers)));
  const E = Math.max(12, Math.min(80, Math.floor(episodes)));
  const out = {
    mode,
    nLayers: L,
    beta: Number(beta),
    gamma: Number(gamma),
    episodes: E,
    activation,
    reinforce: null,
    dqn: null
  };

  if (mode === 'reinforce' || mode === 'compare') {
    out.reinforce = runReinforceCartPole({ nLayers: L, beta, gamma, episodes: E, seed });
  }
  if (mode === 'dqn' || mode === 'compare') {
    out.dqn = runDqnCartPole({ nLayers: L, gamma, episodes: E, activation, seed });
  }
  return out;
}
