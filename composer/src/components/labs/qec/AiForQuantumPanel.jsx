import React, { useState, useEffect, useRef } from 'react';
import {
  runMlQecDecoderComparison,
  runRlPulseShaping
} from '../../../quantum-engine/labs/ai-for-quantum-engine';
import MetricKpiCard from '../common/MetricKpiCard';

export default function AiForQuantumPanel() {
  // 1. ML Syndrome Decoder
  const [physErr, setPhysErr] = useState(0.08);
  const [crosstalk, setCrosstalk] = useState(0.55);
  const [qecRes, setQecRes] = useState(() => runMlQecDecoderComparison({ physicalErrorRate: 0.08, correlatedCrosstalk: 0.55 }));

  // 2. RL Pulse Shaping
  const [detuning, setDetuning] = useState(0.85);
  const [episodes, setEpisodes] = useState(65);
  const [pulseRes, setPulseRes] = useState(() => runRlPulseShaping({ detuningDelta: 0.85, episodes: 65 }));

  const firstQecRef = useRef(true);
  useEffect(() => {
    if (firstQecRef.current) { firstQecRef.current = false; return undefined; }
    const t = setTimeout(() => setQecRes(runMlQecDecoderComparison({ physicalErrorRate: physErr, correlatedCrosstalk: crosstalk })), 90);
    return () => clearTimeout(t);
  }, [physErr, crosstalk]);

  const firstPulseRef = useRef(true);
  useEffect(() => {
    if (firstPulseRef.current) { firstPulseRef.current = false; return undefined; }
    const t = setTimeout(() => setPulseRes(runRlPulseShaping({ detuningDelta: detuning, episodes })), 90);
    return () => clearTimeout(t);
  }, [detuning, episodes]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Section 1: Neural Syndrome Decoder */}
      <div className="lab-card">
        <div className="lab-card-header">
          <span className="lab-card-title">
            AI for Quantum Error Correction: 2-Layer Neural Syndrome Decoder vs MWPM / Lookup
          </span>
          <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)' }}>
            5-Qubit Correlated Crosstalk Code
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', marginBottom: '12px', padding: '10px 12px', background: '#08080a', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Physical Error p: {(physErr * 100).toFixed(1)}%
            <input type="range" min="0.02" max="0.20" step="0.02" value={physErr} onChange={(e) => setPhysErr(Number(e.target.value))} style={{ marginLeft: '6px', width: '90px' }} />
          </label>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Neighbor Crosstalk: {(crosstalk * 100).toFixed(0)}%
            <input type="range" min="0.0" max="0.85" step="0.05" value={crosstalk} onChange={(e) => setCrosstalk(Number(e.target.value))} style={{ marginLeft: '6px', width: '90px' }} />
          </label>
          <button
            className="lab-action-btn primary"
            onClick={() => setQecRes(runMlQecDecoderComparison({ physicalErrorRate: physErr, correlatedCrosstalk: crosstalk }))}
            style={{ fontSize: '0.74rem', padding: '6px 12px', marginLeft: 'auto' }}
          >
            Train Neural QEC Decoder
          </button>
        </div>

        <div className="lab-kpi-grid" style={{ marginBottom: '1rem' }}>
          <MetricKpiCard label="Unencoded Raw Logical Err" value={`${qecRes.rawLogicalErrPct}%`} subtext="Physical Parity Baseline" highlight="red" />
          <MetricKpiCard label="Lookup / MWPM LER" value={`${qecRes.mwpmLogicalErrPct}%`} subtext="Assumes Independent Noise" highlight="amber" />
          <MetricKpiCard label="Neural MLP Decoder LER" value={`${qecRes.neuralLogicalErrPct}%`} subtext="Learns Correlated Crosstalk" highlight="emerald" />
          <MetricKpiCard label="Training Time" value={`${qecRes.runtimeMs}ms`} subtext="55 BCE Epochs (4→12→5 MLP)" highlight="cyan" />
        </div>

        <table className="lab-table" style={{ fontSize: '0.7rem' }}>
          <thead>
            <tr><th>Physical Rate p</th><th>MWPM Logical Err Rate</th><th>Neural MLP Logical Err Rate</th><th>AI Decoder Advantage</th></tr>
          </thead>
          <tbody>
            {qecRes.pSweep.map(row => (
              <tr key={row.p}>
                <td style={{ fontFamily: 'monospace' }}>{(row.p * 100).toFixed(1)}%</td>
                <td style={{ fontFamily: 'monospace', color: 'var(--lab-amber)' }}>{row.mwpmLer}%</td>
                <td style={{ fontFamily: 'monospace', color: 'var(--lab-emerald)', fontWeight: '700' }}>{row.neuralLer}%</td>
                <td style={{ fontFamily: 'monospace', color: row.neuralLer <= row.mwpmLer ? 'var(--lab-cyan)' : '#94a3b8' }}>
                  {(row.mwpmLer - row.neuralLer).toFixed(2)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Section 2: RL Quantum Pulse Shaping */}
      <div className="lab-card">
        <div className="lab-card-header">
          <span className="lab-card-title">
            Reinforcement Learning (REINFORCE) Quantum Optimal Control: X_π Pulse Shaping
          </span>
          <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)' }}>
            Exact SU(2) Drift Hamiltonian
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', marginBottom: '12px', padding: '10px 12px', background: '#08080a', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Frequency Detuning Δ: {detuning.toFixed(2)} rad/ns
            <input type="range" min="0.1" max="1.6" step="0.1" value={detuning} onChange={(e) => setDetuning(Number(e.target.value))} style={{ marginLeft: '6px', width: '95px' }} />
          </label>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            RL Episodes: {episodes}
            <input type="range" min="25" max="120" step="10" value={episodes} onChange={(e) => setEpisodes(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
          </label>
          <button
            className="lab-action-btn primary"
            onClick={() => setPulseRes(runRlPulseShaping({ detuningDelta: detuning, episodes }))}
            style={{ fontSize: '0.74rem', padding: '6px 12px', marginLeft: 'auto' }}
          >
            Optimize Control Pulse via RL
          </button>
        </div>

        <div className="lab-kpi-grid" style={{ marginBottom: '1rem' }}>
          <MetricKpiCard label="Unshaped Rect Gate Fidelity" value={`${pulseRes.rectFidelityPct}%`} subtext="Naive Ω_x = π, Ω_y = 0" highlight="red" />
          <MetricKpiCard label="RL-Shaped Gate Fidelity" value={`${pulseRes.rlFidelityPct}%`} subtext="Learned Ω_x(t), Ω_y(t) DRAG" highlight="emerald" />
          <MetricKpiCard label="Infidelity Suppression" value={`${pulseRes.infidelityReductionX}×`} subtext="Error Reduction vs Rect" highlight="cyan" />
          <MetricKpiCard label="Control Runtime" value={`${pulseRes.runtimeMs}ms`} subtext={`${pulseRes.numSlices} AWG Slices`} highlight="neutral" />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: '600', color: '#f4f4f5', marginBottom: '6px' }}>
              RL Policy Episodic Gate Fidelity Curve (%)
            </div>
            {(() => {
              const hist = pulseRes.rewardHistory || [];
              const w = 380, h = 190, pad = 34;
              const minF = Math.min(80, ...hist.map(d => d.meanFidelity));
              const yF = (v) => h - pad - ((v - minF) / (100 - minF || 1)) * (h - 2 * pad);
              const xAt = (i) => pad + (i / Math.max(1, hist.length - 1)) * (w - 2 * pad);
              const pMean = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yF(d.meanFidelity)}`).join(' ');
              const pBest = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yF(d.bestFidelity)}`).join(' ');
              return (
                <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto' }}>
                  <rect x={pad} y={12} width={w - 2 * pad} height={h - pad - 12} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                  <path d={pMean} fill="none" stroke="#38bdf8" strokeWidth="1.6" />
                  <path d={pBest} fill="none" stroke="#10b981" strokeWidth="2.2" />
                  <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">REINFORCE Episode (1 → {hist.length})</text>
                </svg>
              );
            })()}
          </div>

          <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: '600', color: '#f4f4f5', marginBottom: '6px' }}>
              Optimized Microwave Envelope (Ω_x &amp; Ω_y)
            </div>
            <table className="lab-table" style={{ fontSize: '0.68rem' }}>
              <thead>
                <tr><th>Slice</th><th>Time (ns)</th><th>RL Ω_x(t)</th><th>RL Ω_y(t)</th><th>Rect Ω_x</th></tr>
              </thead>
              <tbody>
                {pulseRes.pulseSlices.map(sl => (
                  <tr key={sl.slice}>
                    <td style={{ fontFamily: 'monospace' }}>t{sl.slice}</td>
                    <td style={{ fontFamily: 'monospace' }}>{sl.timeNs}</td>
                    <td style={{ fontFamily: 'monospace', color: 'var(--lab-cyan)' }}>{sl.omegaX}</td>
                    <td style={{ fontFamily: 'monospace', color: 'var(--lab-emerald)' }}>{sl.omegaY}</td>
                    <td style={{ fontFamily: 'monospace', color: '#64748b' }}>{sl.rectX}</td>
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
