import React, { useState, useEffect, useRef } from 'react';
import {
  TFQ_NOISE_CHANNELS,
  runTfqNoiseSimulation,
  runNoisyPqcTrainingBenchmark
} from '../../../quantum-engine/labs/tfq-noise-engine';
import { runBackendTfqNoise } from '../../../quantum-engine/labs/dataset-registry';
import MetricKpiCard from '../common/MetricKpiCard';

export default function TfqNoiseWorkbench() {
  const [viewMode, setViewMode] = useState('kraus'); // 'kraus' | 'training'

  // Mode 1: Exact Density Matrix & Monte Carlo
  const [channel, setChannel] = useState('depolarize');
  const [noiseP, setNoiseP] = useState(0.5);
  const [numQubits, setNumQubits] = useState(2);
  const [circuitType, setCircuitType] = useState('x_flip');
  const [repetitions, setRepetitions] = useState(1000);
  const [simRes, setSimRes] = useState(() =>
    runTfqNoiseSimulation({ numQubits: 2, channel: 'depolarize', noiseP: 0.5, circuitType: 'x_flip', repetitions: 1000 })
  );

  // Mode 2: Noisy vs Noiseless Hybrid PQC Training
  const [trainNoiseP, setTrainNoiseP] = useState(0.08);
  const [trainDepth, setTrainDepth] = useState(2);
  const [trainEpochs, setTrainEpochs] = useState(24);
  const [trainRes, setTrainRes] = useState(() =>
    runNoisyPqcTrainingBenchmark({ channel: 'depolarize', noiseP: 0.08, depth: 2, epochs: 24 })
  );

  // Python Backend Verification
  const [pyRes, setPyRes] = useState(null);
  const [pyLoading, setPyLoading] = useState(false);
  const [pyError, setPyError] = useState(null);

  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      if (viewMode === 'kraus') {
        setSimRes(runTfqNoiseSimulation({ numQubits, channel, noiseP, circuitType, repetitions }));
      } else {
        setTrainRes(runNoisyPqcTrainingBenchmark({ channel, noiseP: trainNoiseP, depth: trainDepth, epochs: trainEpochs }));
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [viewMode, numQubits, channel, noiseP, circuitType, repetitions, trainNoiseP, trainDepth, trainEpochs]);

  const handleVerifyPython = async () => {
    setPyLoading(true);
    setPyError(null);
    try {
      const res = await runBackendTfqNoise({
        num_qubits: numQubits,
        channel,
        noise_p: noiseP,
        circuit_type: circuitType,
        repetitions
      });
      setPyRes(res);
    } catch (e) {
      setPyError(e.message || 'Python backend unavailable.');
    } finally {
      setPyLoading(false);
    }
  };

  const activeChan = TFQ_NOISE_CHANNELS.find(c => c.id === channel) || TFQ_NOISE_CHANNELS[0];
  const matDim = simRes.densityMatrixAbs.length;
  const cellPx = Math.floor(176 / matDim);

  // Helpers for SVG polylines
  const makeLine = (pts, xFn, yFn) => pts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${xFn(pt, i).toFixed(1)},${yFn(pt).toFixed(1)}`).join(' ');
  const maxConv = Math.max(0.05, ...simRes.convergence.map(c => Math.max(c.tvdError, c.theoryRef)));
  const maxLoss = Math.max(0.8, ...trainRes.noiselessHistory.map(h => h.loss), ...trainRes.noisyHistory.map(h => h.loss));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button className={`lab-toggle-btn ${viewMode === 'kraus' ? 'active' : ''}`} onClick={() => setViewMode('kraus')}>
            Density Matrix ρ &amp; Monte Carlo
          </button>
          <button className={`lab-toggle-btn ${viewMode === 'training' ? 'active' : ''}`} onClick={() => setViewMode('training')}>
            Noisy vs Noiseless PQC Training
          </button>
        </div>
        <div style={{ fontSize: '0.68rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>
          {activeChan.label}: {activeChan.formula}
        </div>
      </div>

      {viewMode === 'kraus' ? (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Kraus Channel:
              <select className="lab-select" value={channel} onChange={e => setChannel(e.target.value)} style={{ marginLeft: '6px' }}>
                {TFQ_NOISE_CHANNELS.map(ch => (
                  <option key={ch.id} value={ch.id}>{ch.label}</option>
                ))}
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Circuit:
              <select className="lab-select" value={circuitType} onChange={e => setCircuitType(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="x_flip">X⊗...⊗X (noise.ipynb §1)</option>
                <option value="bell_ghz">Bell / GHZ Entangler</option>
                <option value="superposition">H + CNOT + Ry(0.65)</option>
                <option value="rx_ry">Rx(π/2) + CNOT (§2)</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Qubits: {numQubits}
              <input type="range" min="2" max="4" step="1" value={numQubits} onChange={e => setNumQubits(Number(e.target.value))} style={{ marginLeft: '8px', width: '68px' }} />
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Noise p: {noiseP.toFixed(2)}
              <input type="range" min="0" max="1" step="0.02" value={noiseP} onChange={e => setNoiseP(Number(e.target.value))} style={{ marginLeft: '8px', width: '96px' }} />
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Trajectories R: {repetitions}
              <input type="range" min="50" max="4000" step="50" value={repetitions} onChange={e => setRepetitions(Number(e.target.value))} style={{ marginLeft: '8px', width: '96px' }} />
            </label>
            <button className="lab-action-btn" onClick={handleVerifyPython} disabled={pyLoading} style={{ fontSize: '0.7rem' }}>
              {pyLoading ? 'Verifying…' : 'Verify Python Kraus'}
            </button>
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="State Fidelity F" value={simRes.fidelity.toFixed(4)} subtext="⟨ψ_ideal | ρ_noisy | ψ_ideal⟩" highlight={simRes.fidelity > 0.7 ? 'emerald' : 'red'} />
            <MetricKpiCard label="Purity Tr(ρ²)" value={simRes.purity.toFixed(4)} subtext={`Linear Entropy S_L = ${simRes.linearEntropy.toFixed(4)}`} highlight="cyan" />
            <MetricKpiCard label="Trace Tr(ρ)" value={simRes.trace.toFixed(6)} subtext="CPTP Conservation Check (=1.0)" highlight="emerald" />
            <MetricKpiCard label="Basis TVD (Noisy vs Ideal)" value={simRes.tvd.toFixed(4)} subtext={`ρ_max_diag = ${Math.max(...simRes.exactDiag).toFixed(4)}`} highlight="amber" />
          </div>

          {pyError && (
            <div className="lab-card" style={{ padding: '8px 12px', fontSize: '0.7rem', color: '#f87171' }}>
              Backend check skipped: {pyError}
            </div>
          )}
          {pyRes && (
            <div className="lab-card" style={{ padding: '8px 12px', fontSize: '0.7rem', color: '#34d399', fontFamily: 'var(--lab-font-mono)' }}>
              Python NumPy Verified ({pyRes.backend}): Tr(ρ)={pyRes.trace} · Purity={pyRes.purity} · Fidelity={pyRes.fidelity} · diag=[{pyRes.noisy_diag.slice(0, 4).join(', ')}]
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.25fr', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Exact Density Matrix |ρ_noisy| ({matDim}×{matDim} preview)</span>
              </div>
              <svg viewBox="0 0 216 206" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                {simRes.densityMatrixAbs.map((row, r) =>
                  row.map((val, c) => {
                    const alpha = Math.min(1, Math.max(0.05, val));
                    const color = r === c ? `rgba(16, 185, 129, ${alpha})` : `rgba(56, 189, 248, ${alpha})`;
                    return (
                      <g key={`${r}-${c}`}>
                        <rect x={28 + c * cellPx} y={10 + r * cellPx} width={cellPx - 1} height={cellPx - 1} fill={color} stroke="rgba(255,255,255,0.06)" rx="2" />
                        {matDim <= 4 && (
                          <text x={28 + c * cellPx + cellPx / 2} y={10 + r * cellPx + cellPx / 2 + 3} fill="#e4e4e7" fontSize="9" textAnchor="middle" fontFamily="monospace">
                            {val.toFixed(2)}
                          </text>
                        )}
                      </g>
                    );
                  })
                )}
                {Array.from({ length: matDim }, (_, i) => (
                  <text key={`r-${i}`} x="22" y={10 + i * cellPx + cellPx / 2 + 3} fill="#94a3b8" fontSize="7" textAnchor="end" fontFamily="monospace">
                    {i.toString(2).padStart(numQubits, '0').slice(-3)}
                  </text>
                ))}
                <text x="116" y="198" fill="#94a3b8" fontSize="8" textAnchor="middle">Green = Diagonal Populations · Cyan = Coherences</text>
              </svg>
            </div>

            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Bitstring Populations: Ideal (Slate) · Exact ρ (Emerald) · Monte Carlo (Cyan)</span>
              </div>
              <svg viewBox="0 0 380 206" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                {simRes.bitstrings.slice(0, 8).map((b, i) => {
                  const count = Math.min(8, simRes.bitstrings.length);
                  const slot = 330 / count;
                  const gx = 32 + i * slot;
                  const bw = Math.max(4, slot / 3.6);
                  const hI = b.ideal * 145;
                  const hE = b.noisyExact * 145;
                  const hM = b.noisyMc * 145;
                  return (
                    <g key={b.label}>
                      <rect x={gx} y={168 - hI} width={bw} height={hI} fill="rgba(148,163,184,0.45)" rx="1" />
                      <rect x={gx + bw + 1} y={168 - hE} width={bw} height={hE} fill="#10b981" rx="1" />
                      <rect x={gx + 2 * (bw + 1)} y={168 - hM} width={bw} height={hM} fill="#38bdf8" rx="1" />
                      <text x={gx + bw * 1.5} y="182" fill="#94a3b8" fontSize="8" textAnchor="middle" fontFamily="monospace">{b.label}</text>
                    </g>
                  );
                })}
                <line x1="28" y1="168" x2="365" y2="168" stroke="rgba(255,255,255,0.2)" />
                <text x="196" y="198" fill="#94a3b8" fontSize="8" textAnchor="middle">Computational Basis States (top {Math.min(8, simRes.bitstrings.length)})</text>
              </svg>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">MC vs Exact ρ Convergence (1/√R)</span></div>
              <svg viewBox="0 0 280 155" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px' }}>
                <path
                  d={makeLine(simRes.convergence, (_, i) => 34 + (i / Math.max(1, simRes.convergence.length - 1)) * 228, pt => 126 - (pt.theoryRef / maxConv) * 100)}
                  fill="none" stroke="rgba(245,158,11,0.7)" strokeDasharray="4,3" strokeWidth="1.5"
                />
                <path
                  d={makeLine(simRes.convergence, (_, i) => 34 + (i / Math.max(1, simRes.convergence.length - 1)) * 228, pt => 126 - (pt.tvdError / maxConv) * 100)}
                  fill="none" stroke="#38bdf8" strokeWidth="2"
                />
                {simRes.convergence.map((pt, i) => (
                  <circle key={pt.reps} cx={34 + (i / Math.max(1, simRes.convergence.length - 1)) * 228} cy={126 - (pt.tvdError / maxConv) * 100} r="2.8" fill="#38bdf8" />
                ))}
                <text x="148" y="146" fill="#94a3b8" fontSize="8" textAnchor="middle">TVD Error (Cyan) vs 0.45/√R Theory (Amber)</text>
              </svg>
            </div>

            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Fidelity &amp; Purity vs Noise p</span></div>
              <svg viewBox="0 0 280 155" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px' }}>
                <path
                  d={makeLine(simRes.pSweep, pt => 34 + (pt.p / 0.5) * 228, pt => 126 - pt.fidelity * 100)}
                  fill="none" stroke="#10b981" strokeWidth="2"
                />
                <path
                  d={makeLine(simRes.pSweep, pt => 34 + (pt.p / 0.5) * 228, pt => 126 - pt.purity * 100)}
                  fill="none" stroke="#a855f7" strokeWidth="2"
                />
                <text x="148" y="146" fill="#94a3b8" fontSize="8" textAnchor="middle">Fidelity (Emerald) · Purity Tr(ρ²) (Purple) · p ∈ [0, 0.5]</text>
              </svg>
            </div>

            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Noiseless vs Noisy Readouts</span></div>
              <table className="lab-table">
                <thead>
                  <tr><th>Obs</th><th>Ideal</th><th>Noisy</th><th>Δ</th></tr>
                </thead>
                <tbody>
                  {simRes.observables.map(o => (
                    <tr key={o.label}>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{o.label}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{o.ideal.toFixed(4)}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)' }}>{o.noisy.toFixed(4)}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', color: Math.abs(o.delta) > 0.1 ? '#f87171' : '#34d399' }}>
                        {o.delta >= 0 ? `+${o.delta.toFixed(4)}` : o.delta.toFixed(4)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Channel:
              <select className="lab-select" value={channel} onChange={e => setChannel(e.target.value)} style={{ marginLeft: '6px' }}>
                {TFQ_NOISE_CHANNELS.map(ch => <option key={ch.id} value={ch.id}>{ch.label}</option>)}
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Gate Noise p: {trainNoiseP.toFixed(2)}
              <input type="range" min="0" max="0.3" step="0.02" value={trainNoiseP} onChange={e => setTrainNoiseP(Number(e.target.value))} style={{ marginLeft: '8px', width: '96px' }} />
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Ansatz Depth: {trainDepth}
              <input type="range" min="1" max="4" step="1" value={trainDepth} onChange={e => setTrainDepth(Number(e.target.value))} style={{ marginLeft: '8px', width: '70px' }} />
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Epochs: {trainEpochs}
              <input type="range" min="10" max="45" step="2" value={trainEpochs} onChange={e => setTrainEpochs(Number(e.target.value))} style={{ marginLeft: '8px', width: '80px' }} />
            </label>
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Noiseless Final Acc" value={`${trainRes.noiselessFinalAcc}%`} subtext={`Loss ${trainRes.noiselessFinalLoss}`} highlight="emerald" />
            <MetricKpiCard label="Noisy Final Acc" value={`${trainRes.noisyFinalAcc}%`} subtext={`Loss ${trainRes.noisyFinalLoss} (p=${trainRes.noiseP})`} highlight="amber" />
            <MetricKpiCard label="Accuracy Gap" value={`${(trainRes.noiselessFinalAcc - trainRes.noisyFinalAcc).toFixed(1)}%`} subtext="Noise-induced degradation" highlight="red" />
            <MetricKpiCard label="Model Circuit" value={`3Q · D=${trainRes.depth}`} subtext="H + CNOT + X^θ/Y^θ + BCE" highlight="cyan" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Binary Cross-Entropy Loss: Noiseless (Emerald) vs Noisy (Amber)</span></div>
              <svg viewBox="0 0 360 185" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px' }}>
                <path
                  d={makeLine(trainRes.noiselessHistory, (_, i) => 36 + (i / Math.max(1, trainRes.noiselessHistory.length - 1)) * 305, pt => 152 - (pt.loss / maxLoss) * 124)}
                  fill="none" stroke="#10b981" strokeWidth="2.2"
                />
                <path
                  d={makeLine(trainRes.noisyHistory, (_, i) => 36 + (i / Math.max(1, trainRes.noisyHistory.length - 1)) * 305, pt => 152 - (pt.loss / maxLoss) * 124)}
                  fill="none" stroke="#f59e0b" strokeWidth="2.2"
                />
                <line x1="36" y1="152" x2="342" y2="152" stroke="rgba(255,255,255,0.2)" />
                <text x="188" y="174" fill="#94a3b8" fontSize="9" textAnchor="middle">Epochs 1 → {trainRes.epochs} · noise.ipynb §3 XXZ-inspired Phase Classifier</text>
              </svg>
            </div>
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Classification Accuracy (%): Noiseless (Emerald) vs Noisy (Amber)</span></div>
              <svg viewBox="0 0 360 185" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px' }}>
                <path
                  d={makeLine(trainRes.noiselessHistory, (_, i) => 36 + (i / Math.max(1, trainRes.noiselessHistory.length - 1)) * 305, pt => 152 - (pt.accuracy / 100) * 124)}
                  fill="none" stroke="#10b981" strokeWidth="2.2"
                />
                <path
                  d={makeLine(trainRes.noisyHistory, (_, i) => 36 + (i / Math.max(1, trainRes.noisyHistory.length - 1)) * 305, pt => 152 - (pt.accuracy / 100) * 124)}
                  fill="none" stroke="#f59e0b" strokeWidth="2.2"
                />
                <line x1="36" y1="152" x2="342" y2="152" stroke="rgba(255,255,255,0.2)" />
                <text x="188" y="174" fill="#94a3b8" fontSize="9" textAnchor="middle">Exact Density-Matrix Kraus Channel Applied After Every Gate</text>
              </svg>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
