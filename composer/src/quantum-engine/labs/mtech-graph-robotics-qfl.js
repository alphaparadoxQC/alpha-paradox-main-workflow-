/**
 * M.Tech Graph Neural Networks (CTQW / QGNN), Robotics Motion Planning QUBO,
 * and Privacy-Preserving Quantum Federated Learning (QFL + BB84 QKD)
 */

import { runGeneralQuboQaoa } from './btech-optimization-extensions.js';
import { generateDataset, splitTrainValTest, trainVqcStep, evaluateVqcLossAndAcc } from './qml-engine.js';

function jacobiDecompSym(matrix) {
  const n = matrix.length;
  const A = matrix.map(r => Array.from(r, Number));
  const V = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 50; sweep++) {
    let maxVal = 0, p = 0, q = 1;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (Math.abs(A[i][j]) > maxVal) { maxVal = Math.abs(A[i][j]); p = i; q = j; }
      }
    }
    if (maxVal < 1e-11 || n < 2) break;
    const app = A[p][p], aqq = A[q][q], apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t), s = t * c;
    A[p][p] = app - t * apq; A[q][q] = aqq + t * apq;
    A[p][q] = 0; A[q][p] = 0;
    for (let r = 0; r < n; r++) {
      if (r !== p && r !== q) {
        const arp = A[r][p], arq = A[r][q];
        A[r][p] = c * arp - s * arq; A[p][r] = A[r][p];
        A[r][q] = s * arp + c * arq; A[q][r] = A[r][q];
      }
      const vrp = V[r][p], vrq = V[r][q];
      V[r][p] = c * vrp - s * vrq;
      V[r][q] = s * vrp + c * vrq;
    }
  }
  return { eigenvalues: A.map((r, i) => r[i]), eigenvectors: V };
}

// ─── 1. Continuous-Time Quantum Walk (CTQW) & QGNN on 8-Node Graph ────────────
export function runCtqwAndQgnn({
  walkTime = 2.4,
  gamma = 1.0,
  graphPreset = 'barbell',
  sourceNode = 0
} = {}) {
  const N = 8;
  const A = Array.from({ length: N }, () => new Array(N).fill(0));
  const addEdge = (u, v) => { A[u][v] = 1; A[v][u] = 1; };

  if (graphPreset === 'barbell') {
    // Two 4-node cliques (0..3 and 4..7) joined by bridge (3,4)
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) addEdge(i, j);
    for (let i = 4; i < 8; i++) for (let j = i + 1; j < 8; j++) addEdge(i, j);
    addEdge(3, 4);
  } else {
    // Ring + chords
    for (let i = 0; i < N; i++) addEdge(i, (i + 1) % N);
    addEdge(0, 4);
    addEdge(2, 6);
  }

  // Graph Laplacian L = D - A for Classical Continuous-Time Random Walk
  const deg = A.map(row => row.reduce((a, b) => a + b, 0));
  const L = A.map((row, i) => row.map((v, j) => (i === j ? deg[i] : -v)));

  // Exact CTQW: |psi(t)> = exp(-i * gamma * A * t) |source> via Jacobi eigendecomposition
  const { eigenvalues: eigA, eigenvectors: V } = jacobiDecompSym(A);
  const { eigenvalues: eigL, eigenvectors: VL } = jacobiDecompSym(L);

  const qtProbs = new Float64Array(N);
  const clProbs = new Float64Array(N);

  for (let i = 0; i < N; i++) {
    let re = 0, im = 0, clSum = 0;
    for (let k = 0; k < N; k++) {
      const cA = V[sourceNode][k] * V[i][k];
      const ang = -gamma * eigA[k] * walkTime;
      re += cA * Math.cos(ang);
      im += cA * Math.sin(ang);

      const cL = VL[sourceNode][k] * VL[i][k];
      clSum += cL * Math.exp(-gamma * eigL[k] * walkTime);
    }
    qtProbs[i] = Number((re * re + im * im).toFixed(4));
    clProbs[i] = Number(Math.max(0, clSum).toFixed(4));
  }

  const targetCommProbQt = Number((qtProbs.slice(4, 8).reduce((a, b) => a + b, 0) * 100).toFixed(1));
  const targetCommProbCl = Number((clProbs.slice(4, 8).reduce((a, b) => a + b, 0) * 100).toFixed(1));

  // Time sweep curve
  const timeSweep = [];
  for (let step = 0; step <= 12; step++) {
    const t = step * 0.4;
    let pBridgeEndQt = 0;
    let pBridgeEndCl = 0;
    for (let i = 4; i < 8; i++) {
      let re = 0, im = 0, cl = 0;
      for (let k = 0; k < N; k++) {
        const cA = V[sourceNode][k] * V[i][k];
        const ang = -gamma * eigA[k] * t;
        re += cA * Math.cos(ang);
        im += cA * Math.sin(ang);
        cl += VL[sourceNode][k] * VL[i][k] * Math.exp(-gamma * eigL[k] * t);
      }
      pBridgeEndQt += re * re + im * im;
      pBridgeEndCl += Math.max(0, cl);
    }
    timeSweep.push({
      t: Number(t.toFixed(1)),
      quantumTunnelingPercent: Number((pBridgeEndQt * 100).toFixed(1)),
      classicalDiffusionPercent: Number((pBridgeEndCl * 100).toFixed(1))
    });
  }

  return {
    numNodes: N,
    graphPreset,
    walkTime,
    targetCommProbQt,
    targetCommProbCl,
    nodeProbabilities: Array.from({ length: N }, (_, i) => ({
      node: i,
      degree: deg[i],
      quantumProbPercent: Number((qtProbs[i] * 100).toFixed(1)),
      classicalProbPercent: Number((clProbs[i] * 100).toFixed(1))
    })),
    timeSweep
  };
}

// ─── 2. Robotics Multi-Robot Collision-Free Motion Planning QUBO ───────────────
export function runRoboticsMotionPlanningQubo({
  penaltyOneHot = 6.0,
  penaltyCollision = 8.0,
  p = 2
} = {}) {
  const t0 = performance.now();
  // 2 Robots (R0, R1), each choosing among 3 candidate trajectories (total 6 binary qubits):
  //   R0 paths: [0: Direct Short (cost 1.0, crosses center at t=2), 1: Upper Arc (cost 1.8, safe), 2: Lower Arc (cost 2.2, safe)]
  //   R1 paths: [3: Direct Short (cost 1.1, crosses center at t=2), 4: Upper Arc (cost 2.1, collides w/ R0 Upper), 5: Lower Arc (cost 1.7, safe)]
  const pathNames = [
    'R0: Direct Center',
    'R0: Upper Bypass',
    'R0: Lower Bypass',
    'R1: Direct Center',
    'R1: Upper Corridor',
    'R1: Lower Corridor'
  ];
  const pathCosts = [1.0, 1.8, 2.2, 1.1, 2.1, 1.7];
  const collisions = [
    [0, 3], // Both direct center -> collision!
    [1, 4], // Both upper -> collision!
    [2, 5]  // Both lower -> collision!
  ];

  const N = 6;
  const Q = Array.from({ length: N }, () => new Array(N).fill(0));

  for (let i = 0; i < N; i++) {
    Q[i][i] += pathCosts[i] - penaltyOneHot; // (sum_p x_p - 1)^2 = -sum x_p + 2 sum_{i<j} x_i x_j
  }
  // One-hot pairwise within R0 {0,1,2} and R1 {3,4,5}
  for (const group of [[0, 1, 2], [3, 4, 5]]) {
    for (let a = 0; a < group.length; a++) {
      for (let b = a + 1; b < group.length; b++) {
        Q[group[a]][group[b]] += penaltyOneHot;
        Q[group[b]][group[a]] += penaltyOneHot;
      }
    }
  }
  // Collision penalty terms
  for (const [u, v] of collisions) {
    Q[u][v] += 0.5 * penaltyCollision;
    Q[v][u] += 0.5 * penaltyCollision;
  }

  const qaoa = runGeneralQuboQaoa(Q, p);
  const chosen = qaoa.qaoaBitstring.split('').map((b, i) => (b === '1' ? i : -1)).filter(i => i >= 0);
  const r0Choice = chosen.filter(i => i < 3);
  const r1Choice = chosen.filter(i => i >= 3);
  const hasCollision = collisions.some(([u, v]) => chosen.includes(u) && chosen.includes(v));
  const isOneHotValid = r0Choice.length === 1 && r1Choice.length === 1;
  const totalCost = chosen.reduce((s, i) => s + pathCosts[i], 0);

  return {
    numQubits: N,
    pathNames,
    pathCosts,
    collisions,
    qaoa,
    chosenIndices: chosen,
    chosenNames: chosen.map(i => pathNames[i]),
    isCollisionFree: !hasCollision,
    isOneHotValid,
    totalPathCost: Number(totalCost.toFixed(2)),
    greedyBaseline: {
      paths: ['R0: Direct Center', 'R1: Direct Center'],
      cost: 2.1,
      collision: true
    },
    runtimeMs: Number((performance.now() - t0).toFixed(1))
  };
}

// ─── 3. Quantum Federated Learning (QFL + BB84 QKD Channel Security) ─────────
export function runQuantumFederatedLearning({
  numClients = 3,
  rounds = 8,
  localEpochs = 3,
  eveIntercept = false,
  seed = 99
} = {}) {
  const t0 = performance.now();
  const ds = generateDataset('moons', 90, 0.14, 2, seed);
  const sp = splitTrainValTest(ds.X, ds.y, 0.72, 0.0, 0.28, seed);
  const X_tr = sp.train.X;
  const y_tr = sp.train.y;
  const X_te = sp.test.X;
  const y_te = sp.test.y;

  // Partition train set into K private non-overlapping client shards
  const shardSize = Math.floor(X_tr.length / numClients);
  const clients = Array.from({ length: numClients }, (_, k) => {
    const start = k * shardSize;
    const end = k === numClients - 1 ? X_tr.length : (k + 1) * shardSize;
    return {
      id: `Hospital-${String.fromCharCode(65 + k)}`,
      X: X_tr.slice(start, end),
      y: y_tr.slice(start, end)
    };
  });

  const layers = 2;
  const numQubits = 2;
  const numParams = layers * numQubits * 2;
  let globalParams = Array.from({ length: numParams }, (_, i) => 0.35 * Math.sin(i + 0.5));

  // Train 1 isolated client (no federation) for baseline comparison
  let soloParams = [...globalParams];
  let soloOpt = null;
  for (let r = 0; r < rounds * localEpochs; r++) {
    const step = trainVqcStep({
      X_train: clients[0].X,
      y_train: clients[0].y,
      X_test: X_te,
      y_test: y_te,
      params: soloParams,
      layers,
      featureMap: 'zz',
      entanglement: 'linear',
      optimizer: 'Adam',
      learningRate: 0.08,
      batchSize: 12,
      optimizerState: soloOpt,
      numQubits
    });
    soloParams = step.newParams;
    soloOpt = step.optimizerState;
  }
  const soloAcc = evaluateVqcLossAndAcc(X_te, y_te, soloParams, layers, 'zz', 'linear', 0, numQubits).accuracy;

  // Federated rounds with BB84 QKD key verification
  const roundHistory = [];
  let abortedRounds = 0;

  for (let r = 1; r <= rounds; r++) {
    // BB84 channel check before parameter aggregation: Eve causes ~25% QBER (>11% abort threshold)
    const simulatedQber = eveIntercept ? 24.5 + ((r * 3) % 4) : 1.8 + ((r * 0.4) % 1.2);
    const channelSafe = simulatedQber <= 11.0;

    if (!channelSafe) {
      abortedRounds++;
      const evalHold = evaluateVqcLossAndAcc(X_te, y_te, globalParams, layers, 'zz', 'linear', 0, numQubits);
      roundHistory.push({
        round: r,
        qber: Number(simulatedQber.toFixed(1)),
        channelSafe: false,
        globalTestAcc: evalHold.accuracy,
        globalLoss: evalHold.loss
      });
      continue;
    }

    const clientWeights = [];
    for (let k = 0; k < numClients; k++) {
      let localP = [...globalParams];
      let optState = null;
      for (let ep = 0; ep < localEpochs; ep++) {
        const res = trainVqcStep({
          X_train: clients[k].X,
          y_train: clients[k].y,
          X_test: X_te,
          y_test: y_te,
          params: localP,
          layers,
          featureMap: 'zz',
          entanglement: 'linear',
          optimizer: 'Adam',
          learningRate: 0.08,
          batchSize: 12,
          optimizerState: optState,
          numQubits
        });
        localP = res.newParams;
        optState = res.optimizerState;
      }
      clientWeights.push({ weight: clients[k].X.length / X_tr.length, params: localP });
    }

    // FedAvg aggregation over QKD-encrypted parameter updates
    const nextGlobal = new Array(numParams).fill(0);
    for (const cw of clientWeights) {
      for (let p = 0; p < numParams; p++) {
        nextGlobal[p] += cw.weight * cw.params[p];
      }
    }
    globalParams = nextGlobal;

    const globalEval = evaluateVqcLossAndAcc(X_te, y_te, globalParams, layers, 'zz', 'linear', 0, numQubits);
    roundHistory.push({
      round: r,
      qber: Number(simulatedQber.toFixed(1)),
      channelSafe: true,
      globalTestAcc: globalEval.accuracy,
      globalLoss: globalEval.loss
    });
  }

  return {
    numClients,
    rounds,
    eveIntercept,
    abortedRounds,
    soloClientAcc: soloAcc,
    finalGlobalAcc: roundHistory[roundHistory.length - 1]?.globalTestAcc ?? 50,
    clientsMeta: clients.map(c => ({ id: c.id, samples: c.X.length })),
    roundHistory,
    runtimeMs: Number((performance.now() - t0).toFixed(1))
  };
}
