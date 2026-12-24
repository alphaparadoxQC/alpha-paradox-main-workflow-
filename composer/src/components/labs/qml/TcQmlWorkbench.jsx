import React, { useState } from 'react';
import TcDqasTab from './TcDqasTab';
import TcExpressibilityTab from './TcExpressibilityTab';
import TcGradientBenchmarkTab from './TcGradientBenchmarkTab';
import TcEncodingAblationTab from './TcEncodingAblationTab';
import TcNnVqeTab from './TcNnVqeTab';
import TcNoisyQmlTab from './TcNoisyQmlTab';
import TcCliffordSearchTab from './TcCliffordSearchTab';
import TcReadoutMitigationTab from './TcReadoutMitigationTab';
import TcShotGradientTab from './TcShotGradientTab';

const TC_SUB_TABS = [
  { id: 'dqas', label: '1. DQAS Architecture Search', sub: 'dqas.ipynb' },
  { id: 'expr', label: '2. Expressibility & Rényi S₂', sub: 'optimization_and_expressibility.ipynb' },
  { id: 'grad', label: '3. AD vs. Parameter-Shift & QFI', sub: 'gradient_benchmark.ipynb' },
  { id: 'enc', label: '4. 4-Encoding QML Ablation', sub: 'qml_scenarios.ipynb' },
  { id: 'nnvqe', label: '5. NN-Encoded VQE (Amortized)', sub: 'nnvqe.ipynb' },
  { id: 'noisy', label: '6. Noisy QML + Learnable β', sub: 'noisy_qml.py' },
  { id: 'clifford', label: '7. Discrete Clifford Search', sub: 'clifford_optimization.py' },
  { id: 'readout', label: '8. Readout Mitigation M⁻¹/SLSQP', sub: 'noise_calibration.py' },
  { id: 'shots', label: '9. Finite-Shot Gradient Variance', sub: 'sample_value_gradient.py' },
];

export default function TcQmlWorkbench() {
  const [subMode, setSubMode] = useState('dqas');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '12px 16px', background: '#ffffff', border: '1px solid #d8e0ea' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div>
            <div style={{ fontSize: '0.94rem', fontWeight: 700, color: '#0f172a' }}>
              TensorCircuit QML &amp; AI Diagnostics Lab (Phases 1–3 — 9 Non-Duplicate Modules)
            </div>
            <div style={{ fontSize: '0.7rem', color: '#475569', marginTop: '2px' }}>
              PyTorch <code>torch.autograd</code> statevector backend (NumPy 2.x safe) with deterministic pure-JS fallbacks for static hosting. 100% offline/air-gapped.
            </div>
          </div>
          <span style={{ fontSize: '0.64rem', color: '#475569', background: '#f8fafc', border: '1px solid #d8e0ea', borderRadius: '999px', padding: '2px 9px', fontFamily: 'monospace' }}>
            Apache-2.0 · tencent-quantum-lab/tensorcircuit
          </span>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
          {TC_SUB_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setSubMode(t.id)}
              className={`lab-toggle-btn ${subMode === t.id ? 'active' : ''}`}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', padding: '6px 10px', gap: '1px' }}
            >
              <span style={{ fontSize: '0.72rem', fontWeight: 600 }}>{t.label}</span>
              <span style={{ fontSize: '0.58rem', opacity: 0.72, fontFamily: 'monospace' }}>{t.sub}</span>
            </button>
          ))}
        </div>
      </div>

      {subMode === 'dqas' && <TcDqasTab />}
      {subMode === 'expr' && <TcExpressibilityTab />}
      {subMode === 'grad' && <TcGradientBenchmarkTab />}
      {subMode === 'enc' && <TcEncodingAblationTab />}
      {subMode === 'nnvqe' && <TcNnVqeTab />}
      {subMode === 'noisy' && <TcNoisyQmlTab />}
      {subMode === 'clifford' && <TcCliffordSearchTab />}
      {subMode === 'readout' && <TcReadoutMitigationTab />}
      {subMode === 'shots' && <TcShotGradientTab />}
    </div>
  );
}
