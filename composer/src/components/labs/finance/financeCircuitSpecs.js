/**
 * Structured Qiskit-style circuit block diagrams matching the official qiskit-finance tutorials:
 *   00_amplitude_estimation.ipynb (Canonical QPE + IQFT†, IAE Grover, Transpiled basis gates)
 *   03_european_call_option_pricing.ipynb (P(X) + F, European Call Delta P(X) + ECD, cmp)
 *   04_european_put_option_pricing.ipynb (P(X) + F)
 *   05_bull_spread_pricing.ipynb (P(X) + F, 2-comparator)
 *   06_basket_option_pricing.ipynb (P(X) + WeightedAdder + F)
 *   07_asian_barrier_spread_pricing.ipynb (P(S1,S2) + Barrier cmp + F)
 *   08_fixed_income_pricing.ipynb (P(r) + LinearPauliRotations F)
 *   09_credit_risk_analysis.ipynb (Gaussian Conditional Independence: H + Ry + CRY)
 *   10_qgan_option_pricing.ipynb (Trained 3Q Generator + F)
 */

export function buildDerivativesCircuitViews(dvData) {
  if (!dvData) return [];
  const ins = dvData.instrument;
  const ex = dvData.extra || {};

  if (ins === 'bernoulli_ae') {
    const thetaA = Number(ex.theta_a ?? 0.927);
    const tStr = thetaA.toFixed(3);
    const t2Str = (Math.PI * 2 - thetaA).toFixed(2);
    return [
      {
        id: 'canonical_pe',
        label: 'Canonical QAE (Phase Estimation)',
        wireLabels: ['eval₀', 'eval₁', 'eval₂', 'q'],
        gates: [
          { name: 'H', targets: [0], controls: [] },
          { name: 'H', targets: [1], controls: [] },
          { name: 'H', targets: [2], controls: [] },
          { name: 'R', targets: [3], controls: [], param: `${tStr},π/2`, color: '#0284c7', stroke: '#0284c7', wide: true },
          { name: 'Q¹', targets: [3], controls: [0], wide: true, color: '#e0f2fe', stroke: '#0284c7', textColor: '#0f172a' },
          { name: 'Q²', targets: [3], controls: [1], wide: true, color: '#e0f2fe', stroke: '#0284c7', textColor: '#0f172a' },
          { name: 'Q⁴', targets: [3], controls: [2], wide: true, color: '#e0f2fe', stroke: '#0284c7', textColor: '#0f172a' },
          { name: 'IQFT†', targets: [0, 1, 2], controls: [], wide: true, color: '#bae6fd', stroke: '#7dd3fc', textColor: '#0f172a' },
        ],
      },
      {
        id: 'iae_grover',
        label: 'IAE Grover (k=1)',
        wireLabels: ['q'],
        gates: [
          { name: 'Ry', targets: [0], controls: [], param: tStr },
          { name: 'Ry', targets: [0], controls: [], param: t2Str },
        ],
      },
      {
        id: 'transpiled',
        label: 'Transpiled QAE Basis',
        wireLabels: ['eval₀', 'eval₁', 'eval₂', 'q'],
        maxColsPerRow: 14,
        gates: [
          { name: 'H', targets: [0], controls: [] },
          { name: 'H', targets: [1], controls: [] },
          { name: 'H', targets: [2], controls: [] },
          { name: 'Ry', targets: [3], controls: [], param: tStr },
          { name: 'P', targets: [0], controls: [], param: '0' },
          { name: 'P', targets: [1], controls: [], param: '0' },
          { name: 'P', targets: [2], controls: [], param: '0' },
          { name: 'P', targets: [3], controls: [], param: '0' },
          { name: 'CX', targets: [3], controls: [0] },
          { name: 'P', targets: [3], controls: [], param: '0' },
          { name: 'S†', targets: [3], controls: [] },
          { name: 'H', targets: [3], controls: [] },
          { name: 'S†', targets: [3], controls: [] },
          { name: 'P', targets: [3], controls: [], param: '2.21' },
          { name: 'S†', targets: [3], controls: [] },
          { name: 'H', targets: [3], controls: [] },
          { name: 'CX', targets: [3], controls: [0] },
          { name: 'CX', targets: [3], controls: [1] },
          { name: 'H', targets: [2], controls: [] },
          { name: 'P', targets: [2], controls: [1], param: '-π/2' },
          { name: 'H', targets: [1], controls: [] },
          { name: 'P', targets: [2], controls: [0], param: '-π/4' },
          { name: 'P', targets: [1], controls: [0], param: '-π/2' },
          { name: 'H', targets: [0], controls: [] },
          { name: 'S†', targets: [3], controls: [] },
          { name: 'H', targets: [3], controls: [] },
        ],
      },
    ];
  }

  if (ins === 'european_call') {
    return [
      {
        id: 'payoff',
        label: 'Expected Payoff (P(X) + F)',
        wireLabels: ['q_0', 'q_1', 'q_2', 'q_3', 'q_4', 'q_5', 'q_6'],
        gates: [
          { name: 'P(X)', targets: [0, 1, 2], controls: [], wide: true, color: '#f8fafc', stroke: '#0284c7', textColor: '#0f172a' },
          { name: 'F', targets: [0, 1, 2, 3, 4, 5, 6], controls: [], wide: true, color: '#eff6ff', stroke: '#60a5fa', textColor: '#0f172a' },
        ],
      },
      {
        id: 'delta',
        label: 'Delta Circuit (P(X) + ECD)',
        wireLabels: ['q_0', 'q_1', 'q_2', 'q_3', 'q_4', 'q_5'],
        gates: [
          { name: 'P(X)', targets: [0, 1, 2], controls: [], wide: true, color: '#f8fafc', stroke: '#0284c7', textColor: '#0f172a' },
          { name: 'ECD', targets: [0, 1, 2, 3, 4, 5], controls: [], wide: true, color: '#dbeafe', stroke: '#0284c7', textColor: '#0f172a' },
        ],
      },
      {
        id: 'cmp',
        label: 'Decomposed Comparator (cmp)',
        wireLabels: ['state_0', 'state_1', 'state_2', 'state_3', 'work_0', 'work_1'],
        gates: [
          { name: 'cmp', targets: [0, 1, 2, 3, 4, 5], controls: [], wide: true, color: '#ecfdf5', stroke: '#047857', textColor: '#065f46' },
        ],
      },
    ];
  }

  if (ins === 'european_put' || ins === 'bull_spread') {
    return [
      {
        id: 'payoff',
        label: ins === 'bull_spread' ? 'Bull Spread (P(X) + 2-Cmp F)' : 'Put Payoff (P(X) + F)',
        wireLabels: ['q_0', 'q_1', 'q_2', 'q_3', 'q_4', 'q_5', 'q_6'],
        gates: [
          { name: 'P(X)', targets: [0, 1, 2], controls: [], wide: true, color: '#f8fafc', stroke: '#0284c7', textColor: '#0f172a' },
          { name: ins === 'bull_spread' ? 'cmp₁,₂' : 'cmp', targets: [0, 1, 2, 3, 4], controls: [], wide: true, color: '#ecfdf5', stroke: '#047857', textColor: '#065f46' },
          { name: 'F', targets: [0, 1, 2, 3, 4, 5, 6], controls: [], wide: true, color: '#eff6ff', stroke: '#60a5fa', textColor: '#0f172a' },
        ],
      },
    ];
  }

  if (ins === 'basket') {
    return [
      {
        id: 'basket',
        label: 'Basket Circuit (P(X) + WeightedAdder + F)',
        wireLabels: ['S₁₀', 'S₁₁', 'S₂₀', 'S₂₁', 'sum₀', 'sum₁', 'sum₂', 'obj'],
        gates: [
          { name: 'P(X)', targets: [0, 1, 2, 3], controls: [], wide: true, color: '#f8fafc', stroke: '#0284c7', textColor: '#0f172a' },
          { name: 'Adder', targets: [0, 1, 2, 3, 4, 5, 6], controls: [], wide: true, color: '#dbeafe', stroke: '#0284c7', textColor: '#0f172a' },
          { name: 'F', targets: [4, 5, 6, 7], controls: [], wide: true, color: '#eff6ff', stroke: '#60a5fa', textColor: '#0f172a' },
        ],
      },
    ];
  }

  if (ins === 'asian_barrier') {
    return [
      {
        id: 'asian_full',
        label: 'Full Qiskit Circuit (P(X) → cmp → c_adder → F)',
        wireLabels: ['state_0', 'state_1', 'state_2', 'state_3', 'obj', 'cond_0', 'cond_1', 'cond_2', 'sum_0', 'sum_1', 'sum_2', 'work_0', 'work_1', 'work_2'],
        maxColsPerRow: 10,
        gates: [
          { name: 'P(X)', targets: [0, 1, 2, 3], controls: [], wide: true, color: '#f8fafc', stroke: '#0284c7', textColor: '#0f172a' },
          { name: 'cmp', targets: [0, 1, 5, 11], controls: [], wide: true, color: '#ecfdf5', stroke: '#047857', textColor: '#065f46' },
          { name: 'cmp', targets: [2, 3, 6, 11], controls: [], wide: true, color: '#ecfdf5', stroke: '#047857', textColor: '#065f46' },
          { name: 'X', targets: [7], controls: [5, 6], color: '#3b82f6', stroke: '#60a5fa', textColor: '#0b1120' },
          { name: 'c_adder', targets: [0, 1, 2, 3, 7, 8, 9, 10, 11, 12, 13], controls: [], wide: true, color: '#1e1b4b', stroke: '#818cf8', textColor: '#0f172a' },
          { name: 'F', targets: [4, 8, 9, 10, 11, 12, 13], controls: [], wide: true, color: '#eff6ff', stroke: '#60a5fa', textColor: '#0f172a' },
          { name: 'c_adder†', targets: [0, 1, 2, 3, 7, 8, 9, 10, 11, 12, 13], controls: [], wide: true, color: '#1e1b4b', stroke: '#818cf8', textColor: '#0f172a' },
          { name: 'BARRIER', targets: [], controls: [] },
          { name: 'X', targets: [7], controls: [5, 6], color: '#3b82f6', stroke: '#60a5fa', textColor: '#0b1120' },
          { name: 'cmp†', targets: [2, 3, 6, 11], controls: [], wide: true, color: '#ecfdf5', stroke: '#047857', textColor: '#065f46' },
          { name: 'cmp†', targets: [0, 1, 5, 11], controls: [], wide: true, color: '#ecfdf5', stroke: '#047857', textColor: '#065f46' },
        ],
      },
      {
        id: 'asian_compact',
        label: 'Compact View',
        wireLabels: ['S₁₀', 'S₁₁', 'S₂₀', 'S₂₁', 'ko₁', 'ko₂', 'sum', 'obj'],
        gates: [
          { name: 'P(S₁,₂)', targets: [0, 1, 2, 3], controls: [], wide: true, color: '#f8fafc', stroke: '#0284c7', textColor: '#0f172a' },
          { name: 'KO≤B', targets: [0, 1, 4], controls: [], wide: true, color: '#fef2f2', stroke: '#b91c1c', textColor: '#991b1b' },
          { name: 'KO≤B', targets: [2, 3, 5], controls: [], wide: true, color: '#fef2f2', stroke: '#b91c1c', textColor: '#991b1b' },
          { name: 'F', targets: [4, 5, 6, 7], controls: [], wide: true, color: '#eff6ff', stroke: '#60a5fa', textColor: '#0f172a' },
        ],
      },
    ];
  }

  if (ins === 'fixed_income') {
    return [
      {
        id: 'fi_full',
        label: 'Full Circuit (P(X) + F)',
        wireLabels: ['q_0', 'q_1', 'q_2', 'q_3', 'q_4'],
        gates: [
          { name: 'P(X)', targets: [0, 1, 2, 3], controls: [], wide: true, color: '#f8fafc', stroke: '#0284c7', textColor: '#0f172a' },
          { name: 'F', targets: [0, 1, 2, 3, 4], controls: [], wide: true, color: '#eff6ff', stroke: '#60a5fa', textColor: '#0f172a' },
        ],
      },
      {
        id: 'fi_obj',
        label: 'Objective Only (F)',
        wireLabels: ['q_0', 'q_1', 'q_2', 'q_3', 'q_4'],
        gates: [
          { name: 'F', targets: [0, 1, 2, 3, 4], controls: [], wide: true, color: '#eff6ff', stroke: '#60a5fa', textColor: '#0f172a' },
        ],
      },
    ];
  }

  if (ins === 'qgan_call') {
    return [
      {
        id: 'qgan',
        label: 'qGAN Generator + Payoff F',
        wireLabels: ['q_0', 'q_1', 'q_2', 'cmp', 'obj'],
        gates: [
          { name: 'G(θ)', targets: [0, 1, 2], controls: [], wide: true, color: '#dbeafe', stroke: '#0284c7', textColor: '#0f172a' },
          { name: 'F', targets: [0, 1, 2, 3, 4], controls: [], wide: true, color: '#eff6ff', stroke: '#60a5fa', textColor: '#0f172a' },
        ],
      },
    ];
  }

  return [];
}

export function buildGciCircuitViews(gci) {
  if (!gci) return [];
  const nZ = gci.n_z || 2;
  const K = (gci.p_zeros || []).length || 2;
  const wireLabels = [
    ...Array.from({ length: nZ }, (_, i) => `z_${i}`),
    ...Array.from({ length: K }, (_, k) => `L_${k}`),
  ];
  const gates = [
    ...Array.from({ length: nZ }, (_, i) => ({ name: 'H', targets: [i], controls: [] })),
    ...(gci.offsets || []).map((o, k) => ({ name: 'Ry', targets: [nZ + k], controls: [], param: (2 * o).toFixed(2) })),
    ...(gci.slopes || []).map((s, k) => ({ name: 'CRY', targets: [nZ + k], controls: [0], param: s.toFixed(2) })),
  ];
  return [
    {
      id: 'gci_u',
      label: 'Uncertainty Block u = GCI (P(X))',
      wireLabels: Array.from({ length: nZ + K }, (_, i) => `q_${i}`),
      gates: [{ name: 'P(X)', targets: Array.from({ length: nZ + K }, (_, i) => i), controls: [], wide: true, color: '#f8fafc', stroke: '#0284c7', textColor: '#0f172a' }],
    },
    { id: 'gci_block', label: 'Decomposed (H + Ry + CRY)', wireLabels, gates },
  ];
}

export function buildQaoaLayerViews(qaoaMeta, nQubits = 5, wirePrefix = 'q') {
  if (!qaoaMeta) return [];
  const gammas = qaoaMeta.gammas || [];
  const betas = qaoaMeta.betas || [];
  const p = Math.max(1, gammas.length || qaoaMeta.reps || 1);
  const nQ = Math.max(2, Math.min(nQubits, 8));
  const wireLabels = Array.from({ length: nQ }, (_, q) => `${wirePrefix}_${q}`);
  const allTargets = Array.from({ length: nQ }, (_, q) => q);

  const gates = [
    ...allTargets.map((q) => ({ name: 'H', targets: [q], controls: [] })),
    { name: 'BARRIER', targets: [], controls: [] },
  ];
  for (let l = 0; l < p; l++) {
    const gStr = Number(gammas[l] ?? 0).toFixed(2);
    const bStr = Number(betas[l] ?? 0).toFixed(2);
    gates.push({
      name: `U_C(${gStr})`,
      targets: allTargets,
      controls: [],
      wide: true,
      color: '#eff6ff',
      stroke: '#0284c7',
      textColor: '#0f172a',
    });
    gates.push({
      name: `U_B(${bStr})`,
      targets: allTargets,
      controls: [],
      wide: true,
      color: '#dbeafe',
      stroke: '#0284c7',
      textColor: '#0f172a',
    });
    gates.push({ name: 'BARRIER', targets: [], controls: [] });
  }
  allTargets.forEach((q) => gates.push({ name: 'M', targets: [q], controls: [] }));

  return [{
    id: 'qaoa_layers',
    label: `QAOA Layers (p=${p})`,
    wireLabels,
    gates,
    maxColsPerRow: 12,
  }];
}
