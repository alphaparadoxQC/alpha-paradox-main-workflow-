import React, { useState } from 'react';
import { runEffectiveDimensionLab } from '../../../quantum-engine/labs/qiskit-ml-engine';
import { runBackendQiskitMl } from '../../../quantum-engine/labs/dataset-registry';
import MetricKpiCard from '../common/MetricKpiCard';

export default function QiskitEffectiveDimensionTab() {
  const [numQubits, setNumQubits] = useState(3);
  const [ansatzReps, setAnsatzReps] = useState(1);
  const [weightSamples, setWeightSamples] = useState(6);
  const [inputSamples, setInputSamples] = useState(6);
  const [maxIter, setMaxIter] = useState(40);
  const [busy, setBusy] = useState(false);

  const [res, setRes] = useState(() =>
    runEffectiveDimensionLab({ numQubits: 3, ansatzReps: 1, weightSamples: 6, inputSamples: 6, maxIter: 40 })
  );
  const [status, setStatus] = useState(
    'Browser Fisher Effective Dimension simulation active. Click "Compute Global & Local ED (Python Qiskit)" to run SamplerQNN + EstimatorQNN.'
  );

  const handleRun = async () => {
    setBusy(true);
    try {
      const out = await runBackendQiskitMl('effective-dimension', {
        num_qubits: numQubits,
        ansatz_reps: ansatzReps,
        weight_samples: weightSamples,
        input_samples: inputSamples,
        max_iter: maxIter
      });
      setRes(out);
      setStatus(`Python Backend [${out.backend}] completed in ${out.runtime_ms} ms (${out.num_weights} trainable weights).`);
    } catch (err) {
      const fb = runEffectiveDimensionLab({ numQubits, ansatzReps, weightSamples, inputSamples, maxIter });
      setRes(fb);
      setStatus(`Backend unavailable (${err.message}) — running browser Fisher spectrum fallback (${fb.runtime_ms} ms).`);
    } finally {
      setBusy(false);
    }
  };

  const series = res.scaling_series || [];
  const trainHist = res.training_history || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Qubits: <b>{numQubits}</b>
              <input type="range" min="2" max="3" value={numQubits} onChange={(e) => setNumQubits(Number(e.target.value))} style={{ marginLeft: '6px', width: '55px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              RealAmplitudes Reps: <b>{ansatzReps}</b>
              <input type="range" min="1" max="3" value={ansatzReps} onChange={(e) => setAnsatzReps(Number(e.target.value))} style={{ marginLeft: '6px', width: '60px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Weight Samples: <b>{weightSamples}</b>
              <input type="range" min="4" max="10" value={weightSamples} onChange={(e) => setWeightSamples(Number(e.target.value))} style={{ marginLeft: '6px', width: '65px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Input Samples: <b>{inputSamples}</b>
              <input type="range" min="4" max="10" value={inputSamples} onChange={(e) => setInputSamples(Number(e.target.value))} style={{ marginLeft: '6px', width: '65px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              COBYLA MaxIter: <b>{maxIter}</b>
              <input type="range" min="15" max="80" step="5" value={maxIter} onChange={(e) => setMaxIter(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
            </label>
          </div>
          <button type="button" className="lab-action-btn primary" onClick={handleRun} disabled={busy} style={{ fontSize: '0.72rem', padding: '6px 12px' }}>
            {busy ? 'Computing Fisher ED...' : 'Compute Global & Local ED (Python Qiskit)'}
          </button>
        </div>
        <div style={{ fontSize: '0.68rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>{status}</div>
      </div>

      <div className="lab-kpi-grid">
        <MetricKpiCard label="Global Norm. ED (n=1M)" value={`${res.global_norm_1m ?? 0}`} subtext={`n=5k: ${res.global_norm_5k ?? 0} · Weights d=${res.num_weights}`} highlight="cyan" />
        <MetricKpiCard label="Local ED Untrained (n=1M)" value={`${res.local_untrained_norm_1m ?? 0}`} subtext="Before COBYLA Optimization" highlight="amber" />
        <MetricKpiCard label="Local ED Trained (n=1M)" value={`${res.local_trained_norm_1m ?? 0}`} subtext={`Δ Capacity: ${res.capacity_compression_pct >= 0 ? '-' : '+'}${Math.abs(res.capacity_compression_pct ?? 0)}%`} highlight="emerald" />
        <MetricKpiCard label="QNN Train Accuracy" value={`${res.classifier_train_acc ?? 0}%`} subtext={`${res.num_qubits}Q EstimatorQNN Classifier`} highlight="neutral" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem' }}>
        {/* Global & Local Effective Dimension Curves */}
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Normalized Global vs. Local Effective Dimension (d_eff / d)</span>
          </div>
          {(() => {
            if (series.length === 0) return null;
            const w = 390;
            const h = 215;
            const pad = 32;
            const xAt = (i) => pad + (i / Math.max(1, series.length - 1)) * (w - 2 * pad);
            const yAt = (v) => h - pad - Math.min(1, Math.max(0, v)) * (h - 2 * pad);
            const pGlob = series.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.global_norm)}`).join(' ');
            const pUntr = series.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.local_untrained_norm)}`).join(' ');
            const pTr = series.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.local_trained_norm)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={pad} y={14} width={w - 2 * pad} height={h - pad - 14} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                <path d={pGlob} fill="none" stroke="#38bdf8" strokeWidth="2.2" />
                <path d={pUntr} fill="none" stroke="#f59e0b" strokeDasharray="4,3" strokeWidth="2.0" />
                <path d={pTr} fill="none" stroke="#10b981" strokeWidth="2.2" />
                {series.map((d, i) => (
                  <g key={i}>
                    <circle cx={xAt(i)} cy={yAt(d.global_norm)} r={2.8} fill="#38bdf8">
                      <title>{`n=${d.n_label}: Global=${d.global_norm}`}</title>
                    </circle>
                    <circle cx={xAt(i)} cy={yAt(d.local_trained_norm)} r={2.8} fill="#10b981">
                      <title>{`n=${d.n_label}: Local Trained=${d.local_trained_norm}`}</title>
                    </circle>
                    <text x={xAt(i)} y={h - 14} fill="#64748b" fontSize="7.5" textAnchor="middle">{d.n_label}</text>
                  </g>
                ))}
                <text x={w / 2} y={h - 3} fill="#94a3b8" fontSize="8" textAnchor="middle">
                  Cyan=Global · Amber=Local Untrained · Green=Local Trained
                </text>
              </svg>
            );
          })()}
        </div>

        {/* Classifier Objective History & Scaling Breakdown Table */}
        <div className="lab-card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="lab-card-header">
            <span className="lab-card-title">EstimatorQNN COBYLA Objective &amp; Dataset Scale Table</span>
          </div>
          {trainHist.length > 0 && (() => {
            const w = 360;
            const h = 115;
            const pad = 24;
            const vals = trainHist.map(d => d.cost);
            const minV = Math.min(...vals);
            const maxV = Math.max(minV + 0.05, ...vals);
            const xAt = (i) => pad + (i / Math.max(1, trainHist.length - 1)) * (w - 2 * pad);
            const yAt = (v) => h - pad - ((v - minV) / (maxV - minV)) * (h - 2 * pad);
            const pD = trainHist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.cost)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <path d={pD} fill="none" stroke="#c084fc" strokeWidth="2" />
              </svg>
            );
          })()}

          <div style={{ maxHeight: '140px', overflowY: 'auto' }}>
            <table className="lab-table" style={{ fontSize: '0.66rem' }}>
              <thead>
                <tr><th>Data Size n</th><th>Global d_eff/d</th><th>Local Untrained</th><th>Local Trained</th></tr>
              </thead>
              <tbody>
                {series.map((r, i) => (
                  <tr key={i}>
                    <td style={{ fontFamily: 'monospace' }}>{r.n_label}</td>
                    <td style={{ fontFamily: 'monospace', color: '#38bdf8' }}>{r.global_norm}</td>
                    <td style={{ fontFamily: 'monospace', color: '#f59e0b' }}>{r.local_untrained_norm}</td>
                    <td style={{ fontFamily: 'monospace', color: '#10b981' }}>{r.local_trained_norm}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
