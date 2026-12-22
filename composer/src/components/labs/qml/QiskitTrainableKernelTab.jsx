import React, { useState } from 'react';
import { runTrainableKernelLab } from '../../../quantum-engine/labs/qiskit-ml-engine';
import { runBackendQiskitMl } from '../../../quantum-engine/labs/dataset-registry';
import MetricKpiCard from '../common/MetricKpiCard';

export default function QiskitTrainableKernelTab() {
  const [trainingSize, setTrainingSize] = useState(12);
  const [testSize, setTestSize] = useState(5);
  const [gap, setGap] = useState(0.3);
  const [maxIter, setMaxIter] = useState(5);
  const [initTheta, setInitTheta] = useState(1.57);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(() =>
    runTrainableKernelLab({ trainingSize: 12, testSize: 5, gap: 0.3, maxIter: 5, initTheta: 1.57 })
  );
  const [status, setStatus] = useState('Browser simulation active. Click "Train Quantum Kernel (SPSA)" to run TrainableFidelityQuantumKernel on FastAPI.');

  const handleRun = async () => {
    setBusy(true);
    try {
      const out = await runBackendQiskitMl('trainable-kernel', {
        training_size: trainingSize,
        test_size: testSize,
        gap,
        max_iter: maxIter,
        init_theta: initTheta
      });
      setRes(out);
      setStatus(`Python Backend [${out.backend}] completed in ${out.total_runtime_ms} ms · θ*: ${out.optimal_theta} rad.`);
    } catch (err) {
      const fb = runTrainableKernelLab({ trainingSize, testSize, gap, maxIter, initTheta });
      setRes(fb);
      setStatus(`Backend unavailable (${err.message}) — running browser SPSA kernel trainer fallback (${fb.total_runtime_ms} ms).`);
    } finally {
      setBusy(false);
    }
  };

  const lossHist = res.loss_history || [];
  const gram = res.gram_trained || [];
  const nG = gram.length || 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Train / Class: <b>{trainingSize}</b>
              <input type="range" min="8" max="28" step="2" value={trainingSize} onChange={(e) => setTrainingSize(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Ad-Hoc Gap Δ: <b>{gap}</b>
              <input type="range" min="0.1" max="0.5" step="0.05" value={gap} onChange={(e) => setGap(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Initial θ₀: <b>{initTheta}</b>
              <input type="range" min="0" max="3.14" step="0.1" value={initTheta} onChange={(e) => setInitTheta(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              SPSA MaxIter: <b>{maxIter}</b>
              <input type="range" min="3" max="30" step="1" value={maxIter} onChange={(e) => setMaxIter(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Test / Class: <b>{testSize}</b>
              <input type="range" min="4" max="12" step="1" value={testSize} onChange={(e) => setTestSize(Number(e.target.value))} style={{ marginLeft: '6px', width: '60px' }} />
            </label>
          </div>
          <button type="button" className="lab-action-btn primary" onClick={handleRun} disabled={busy} style={{ fontSize: '0.72rem', padding: '6px 12px' }}>
            {busy ? 'Training Kernel (SPSA)...' : 'Train Quantum Kernel (SPSA)'}
          </button>
        </div>
        <div style={{ fontSize: '0.68rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>{status}</div>
      </div>

      <div className="lab-kpi-grid">
        <MetricKpiCard
          label="Trained QSVC Balanced Acc"
          value={`${res.trained_qsvc_test_acc ?? 0}%`}
          subtext={`Untrained θ₀ Acc: ${res.untrained_qsvc_test_acc ?? 0}% (Δ ${res.accuracy_gain >= 0 ? '+' : ''}${res.accuracy_gain}%)`}
          highlight="emerald"
        />
        <MetricKpiCard
          label="Classical RBF SVC Acc"
          value={`${res.classical_svc_test_acc ?? 0}%`}
          subtext={`Fixed RBF on Ad-Hoc 2D (${res.classical_runtime_ms ?? 0} ms)`}
          highlight="cyan"
        />
        <MetricKpiCard
          label="Optimal Kernel θ*"
          value={`${res.optimal_theta ?? 0} rad`}
          subtext={`Init θ₀: ${res.init_theta} · Circuit: Ry(θ) + ZZ(2)`}
          highlight="amber"
        />
        <MetricKpiCard
          label="SPSA Training Time"
          value={`${res.quantum_runtime_ms ?? 0} ms`}
          subtext={`${lossHist.length} SPSA steps · ${res.n_train} train samples`}
          highlight="neutral"
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem' }}>
        {/* Left: SPSA svc_loss Trajectory */}
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">QuantumKernelTrainer SPSA SVC-Loss vs. Iteration</span>
          </div>
          {(() => {
            if (lossHist.length === 0) return null;
            const w = 380;
            const h = 215;
            const pad = 32;
            const vals = lossHist.map(d => d.loss);
            const yMin = Math.min(...vals);
            const yMax = Math.max(yMin + 0.05, ...vals);
            const xAt = (i) => pad + (i / Math.max(1, lossHist.length - 1)) * (w - 2 * pad);
            const yAt = (v) => h - pad - ((v - yMin) / (yMax - yMin)) * (h - 2 * pad);
            const pathD = lossHist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.loss)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={pad} y={14} width={w - 2 * pad} height={h - pad - 14} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                <path d={pathD} fill="none" stroke="#c084fc" strokeWidth="2.2" />
                {lossHist.map((d, i) => (
                  <circle key={i} cx={xAt(i)} cy={yAt(d.loss)} r={3.2} fill="#e9d5ff">
                    <title>{`Iter ${d.iter}: loss=${d.loss}, θ=${d.theta}`}</title>
                  </circle>
                ))}
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">
                  {`SPSA Iteration (1 → ${lossHist.length}) · Range ${yMin.toFixed(2)} – ${yMax.toFixed(2)}`}
                </text>
              </svg>
            );
          })()}
        </div>

        {/* Right: Trained Fidelity Kernel Gram Matrix Heatmap */}
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Trained Kernel Matrix K(xᵢ, xⱼ) Heatmap ({nG}×{nG})</span>
          </div>
          <svg viewBox="0 0 260 220" style={{ width: '100%', maxHeight: '225px', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
            {gram.map((row, r) =>
              row.map((val, c) => {
                const cell = 190 / nG;
                const intensity = Math.min(1, Math.max(0, val));
                const color =
                  intensity > 0.5
                    ? `rgba(239, 68, 68, ${0.25 + 0.75 * ((intensity - 0.5) * 2)})`
                    : `rgba(56, 189, 248, ${0.2 + 0.7 * (1 - intensity * 2)})`;
                return (
                  <rect key={`${r}-${c}`} x={35 + c * cell} y={14 + r * cell} width={cell} height={cell} fill={color}>
                    <title>{`K[${r},${c}] = ${val}`}</title>
                  </rect>
                );
              })
            )}
          </svg>
        </div>
      </div>
    </div>
  );
}
