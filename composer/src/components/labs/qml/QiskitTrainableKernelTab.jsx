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
            const w = 400;
            const h = 220;
            const padL = 44, padR = 16, padT = 16, padB = 30;
            const vals = lossHist.map((d) => d.loss);
            const yMin = Math.min(...vals);
            const yMax = Math.max(yMin + 0.05, ...vals);
            const xAt = (i) => padL + (i / Math.max(1, lossHist.length - 1)) * (w - padL - padR);
            const yAt = (v) => h - padB - ((v - yMin) / (yMax - yMin)) * (h - padT - padB);
            const pathD = lossHist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.loss)}`).join(' ');
            const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + t * (yMax - yMin));
            const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * Math.max(0, lossHist.length - 1)));
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={padL} y={padT} width={w - padL - padR} height={h - padT - padB} fill="#0c0e13" stroke="rgba(255,255,255,0.16)" />
                {yTicks.map((tv, i) => (
                  <g key={i}>
                    <line x1={padL} y1={yAt(tv)} x2={w - padR} y2={yAt(tv)} stroke="rgba(148,163,184,0.14)" strokeDasharray="3,3" />
                    <text x={padL - 5} y={yAt(tv) + 3} fill="#94a3b8" fontSize="7.2" textAnchor="end" fontFamily="monospace">{tv.toFixed(2)}</text>
                  </g>
                ))}
                {xTicks.map((idx, i) => (
                  <text key={i} x={xAt(idx)} y={h - padB + 11} fill="#94a3b8" fontSize="7.2" textAnchor="middle" fontFamily="monospace">{lossHist[idx]?.iter ?? idx + 1}</text>
                ))}
                <path d={pathD} fill="none" stroke="#c084fc" strokeWidth="2.2" />
                {lossHist.map((d, i) => (
                  <circle key={i} cx={xAt(i)} cy={yAt(d.loss)} r={3.2} fill="#e9d5ff">
                    <title>{`Iter ${d.iter}: loss=${d.loss}, θ=${d.theta}`}</title>
                  </circle>
                ))}
                <text x={(padL + w - padR) / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">SPSA Iterations</text>
                <text x={11} y={(padT + h - padB) / 2} fill="#94a3b8" fontSize="7.8" textAnchor="middle" transform={`rotate(-90 11 ${(padT + h - padB) / 2})`}>Loss</text>
              </svg>
            );
          })()}
        </div>

        {/* Right: Trained Fidelity Kernel Gram Matrix Heatmap with ticks & colorbar */}
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Trained Kernel Matrix K(xᵢ, xⱼ) Heatmap ({nG}×{nG})</span>
          </div>
          <svg viewBox="0 0 300 225" style={{ width: '100%', maxHeight: '230px', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
            <defs>
              <linearGradient id="qktBwr" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="rgba(56,189,248,0.9)" />
                <stop offset="50%" stopColor="rgba(226,232,240,0.45)" />
                <stop offset="100%" stopColor="rgba(239,68,68,0.95)" />
              </linearGradient>
            </defs>
            {gram.map((row, r) =>
              row.map((val, c) => {
                const cell = 186 / nG;
                const intensity = Math.min(1, Math.max(0, val));
                const color =
                  intensity > 0.5
                    ? `rgba(239, 68, 68, ${0.25 + 0.75 * ((intensity - 0.5) * 2)})`
                    : `rgba(56, 189, 248, ${0.2 + 0.7 * (1 - intensity * 2)})`;
                return (
                  <rect key={`${r}-${c}`} x={38 + c * cell} y={12 + r * cell} width={cell} height={cell} fill={color}>
                    <title>{`K[${r},${c}] = ${val}`}</title>
                  </rect>
                );
              })
            )}
            <rect x={38} y={12} width={186} height={186} fill="none" stroke="rgba(255,255,255,0.22)" />
            {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
              const tickVal = Math.round(t * (nG - 1));
              return (
                <g key={i}>
                  <text x={38 + t * 186} y={211} fill="#94a3b8" fontSize="7.5" textAnchor="middle" fontFamily="monospace">{tickVal}</text>
                  <text x={32} y={15 + t * 186} fill="#94a3b8" fontSize="7.5" textAnchor="end" fontFamily="monospace">{tickVal}</text>
                </g>
              );
            })}
            <rect x={242} y={12} width={12} height={186} rx="2" fill="url(#qktBwr)" stroke="rgba(255,255,255,0.2)" />
            <text x={259} y={18} fill="#cbd5e1" fontSize="7.2" fontFamily="monospace">1.0</text>
            <text x={259} y={108} fill="#94a3b8" fontSize="7.2" fontFamily="monospace">0.5</text>
            <text x={259} y={198} fill="#cbd5e1" fontSize="7.2" fontFamily="monospace">0.0</text>
          </svg>
        </div>
      </div>
    </div>
  );
}
