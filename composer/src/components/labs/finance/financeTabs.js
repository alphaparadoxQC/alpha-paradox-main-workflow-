export const FINANCE_TRACKS = [
  {
    id: 'track_b',
    label: 'Track B · BBA & MBA Core',
    sub: 'Classic Qiskit Finance + #6–#12 Live',
    badge: 'LIVE · 7 MODULES + CLASSIC',
  },
  {
    id: 'track_a',
    label: 'Track A · B.Com & M.Com Core',
    sub: 'Audit, CorpFin, WC, Tax & ALM (#1–#5)',
    badge: 'LIVE · 5 MODULES',
  },
  {
    id: 'track_c',
    label: 'Track C · Allied Programs',
    sub: 'Actuarial, Trade Finance & Macro (#13–#15)',
    badge: 'LIVE · 3 MODULES',
  },
];

export const TRACK_B_MODULES = [
  { id: 'classic', num: '★', label: 'Classic Qiskit Finance Studio', sub: 'Preserved Pillar A · B · C UI' },
  { id: 'portfolio', num: '#6', label: 'Portfolio & Diversification', sub: 'Qiskit 01/02 · Markowitz/QAOA/VQE' },
  { id: 'derivatives', num: '#7', label: 'Derivatives & Exotic Options', sub: 'Qiskit 00, 03–08, 10 · qGAN/QAE' },
  { id: 'risk', num: '#8', label: 'VaR, CVaR & Stress Testing', sub: 'Fat-Tail Replay · MLQAE Tail' },
  { id: 'credit', num: '#9', label: 'Credit Scoring & Loan Pricing', sub: 'Qiskit 09 GCI · QSVM · QUBO' },
  { id: 'fraud', num: '#10', label: 'Fraud Detection & AML', sub: 'QSVM · VQC · PennyLane .h5' },
  { id: 'execution', num: '#11', label: 'Algo Execution & Routing', sub: 'QAOA vs TWAP/VWAP/AC' },
  { id: 'forecasting', num: '#12', label: 'Forecasting & Regimes', sub: 'QUBO FS · qGAN Stress' },
];

export const TRACK_A_MODULES = [
  { id: 'audit', num: '#1', label: 'Auditing & Forensics', sub: 'QSVM · Benford χ²' },
  { id: 'capex', num: '#2', label: 'Capital Budgeting', sub: 'Multi-Year QUBO/QAOA' },
  { id: 'wc', num: '#3', label: 'Working Capital', sub: 'CCC · Liquidity QAOA' },
  { id: 'tax', num: '#4', label: 'Tax & Transfer Pricing', sub: 'Arm’s-Length QUBO' },
  { id: 'alm', num: '#5', label: 'Banking & ALM', sub: 'Duration Gap · MLQAE' },
];

export const TRACK_C_MODULES = [
  { id: 'insurance', num: '#13', label: 'Insurance & Actuarial', sub: 'Cat-Bond XoL · MLQAE' },
  { id: 'supply_chain', num: '#14', label: 'Supply-Chain Finance', sub: 'LC & Invoice QUBO' },
  { id: 'macro', num: '#15', label: 'Macro & Econometrics', sub: 'HHL Demo · VAR(1) IRF' },
];
