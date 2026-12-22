import React, { useState, useEffect, useRef } from 'react';
import { runTfqQcnnExcitationBenchmark } from '../../../quantum-engine/labs/tfq-qcnn-engine';
import { runTfqClusterPhaseQcnn } from '../../../quantum-engine/labs/tfq-suite-engine';
import { runBackendTfqQcnn } from '../../../quantum-engine/labs/dataset-registry';
import MetricKpiCard from '../common/MetricKpiCard';

const ARCH_COLORS = {
  qcnn: '#38bdf8',
  hybrid: '#10b981',
  multi_qconv: '#a855f7'
};

export default function TfqQcnnWorkbench() {
  const [qcnnMode, setQcnnMode] = useState('excitation'); // 'excitation' | 'spt_phase'

  // Mode 1: TFQ qcnn.ipynb 3-Model Excitation Benchmark
  const [numQubits, setNumQubits] = useState(8);
  const [periodic, setPeriodic] = useState(true);
  const [architecture, setArchitecture] = useState('compare_all');
  const [epochs, setEpochs] = useState(12);
  const [lr, setLr] = useState(0.025);
  const [nRounds, setNRounds] = useState(6);
  const [probeBit, setProbeBit] = useState(3);
  const [probeAngle, setProbeAngle] = useState(0.45);
  const [excRes, setExcRes] = useState(() =>
    runTfqQcnnExcitationBenchmark({ numQubits: 8, periodic: true, nRounds: 6, epochs: 12, lr: 0.025, architecture: 'compare_all', probeBit: 3, probeAngle: 0.45 })
  );
  const [pyRes, setPyRes] = useState(null);
  const [pyLoading, setPyLoading] = useState(false);
  const [pyError, setPyError] = useState(null);

  // Mode 2: 1D SPT Cluster-Ising Phase Diagram Sweep
  const [probeH, setProbeH] = useState(0.25);
  const [sptEpochs, setSptEpochs] = useState(32);
  const [sptRes, setSptRes] = useState(() => runTfqClusterPhaseQcnn({ probeFieldH: 0.25, epochs: 32, periodic: true }));

  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      if (qcnnMode === 'excitation') {
        setExcRes(
          runTfqQcnnExcitationBenchmark({
            numQubits,
            periodic,
            nRounds,
            epochs,
            lr,
            architecture,
            probeBit: Math.min(numQubits - 1, probeBit),
            probeAngle
          })
        );
      } else {
        setSptRes(runTfqClusterPhaseQcnn({ probeFieldH: probeH, epochs: sptEpochs, periodic }));
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [qcnnMode, numQubits, periodic, nRounds, epochs, lr, architecture, probeBit, probeAngle, probeH, sptEpochs]);

  const handleVerifyPython = async () => {
    setPyLoading(true);
    setPyError(null);
    try {
      const out = await runBackendTfqQcnn({
        num_qubits: numQubits,
        periodic,
        n_rounds: Math.max(nRounds, 10),
        epochs: Math.max(epochs, 15),
        lr,
        architecture
      });
      setPyRes(out);
    } catch (e) {
      setPyError(e.message || 'Python backend unavailable.');
    } finally {
      setPyLoading(false);
    }
  };

  const displayModels = pyRes?.models || excRes.models || {};
  const modelKeys = Object.keys(displayModels);
  const bestModel = modelKeys.reduce((best, k) => (!best || displayModels[k].finalValAcc > best.finalValAcc ? displayModels[k] : best), null);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Sub-mode Toggle */}
      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button className={`lab-toggle-btn ${qcnnMode === 'excitation' ? 'active' : ''}`} onClick={() => setQcnnMode('excitation')}>
            1. Cluster Excitation (TFQ qcnn.ipynb — 3 Architectures)
          </button>
          <button className={`lab-toggle-btn ${qcnnMode === 'spt_phase' ? 'active' : ''}`} onClick={() => setQcnnMode('spt_phase')}>
            2. SPT Phase Transition Sweep (h ∈ [0, 1])
          </button>
        </div>
        <span style={{ fontSize: '0.67rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>
          Tucci 15p SU(4) Conv · 6p Pool · Exact Reverse-Mode Adjoint
        </span>
      </div>

      {/* MODE 1: AUTHENTIC qcnn.ipynb 3-MODEL BENCHMARK */}
      {qcnnMode === 'excitation' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Qubits:
              <select className="lab-select" value={numQubits} onChange={(e) => setNumQubits(Number(e.target.value))} style={{ marginLeft: '5px' }}>
                <option value={4}>4Q (4→2→1)</option>
                <option value={8}>8Q (8→4→2→1 TFQ)</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Boundary:
              <select className="lab-select" value={periodic ? 'ring' : 'open'} onChange={(e) => setPeriodic(e.target.value === 'ring')} style={{ marginLeft: '5px' }}>
                <option value="ring">Periodic Ring (TFQ CZ(7,0))</option>
                <option value="open">Open Chain</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Model:
              <select className="lab-select" value={architecture} onChange={(e) => setArchitecture(e.target.value)} style={{ marginLeft: '5px' }}>
                <option value="compare_all">Compare All 3 Models</option>
                <option value="qcnn">Pure QCNN (63p)</option>
                <option value="hybrid">Hybrid QCNN + Dense(8)</option>
                <option value="multi_qconv">Multi-QConv (3 Filters)</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Epochs: {epochs}
              <input type="range" min="4" max="24" step="2" value={epochs} onChange={(e) => setEpochs(Number(e.target.value))} style={{ marginLeft: '5px', width: '65px' }} />
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Rounds: {nRounds}
              <input type="range" min="4" max="10" step="1" value={nRounds} onChange={(e) => setNRounds(Number(e.target.value))} style={{ marginLeft: '5px', width: '55px' }} />
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              LR: {lr.toFixed(3)}
              <input type="range" min="0.01" max="0.06" step="0.005" value={lr} onChange={(e) => setLr(Number(e.target.value))} style={{ marginLeft: '5px', width: '60px' }} />
            </label>
            <button
              className="lab-action-btn"
              onClick={handleVerifyPython}
              disabled={pyLoading}
              style={{ marginLeft: 'auto', fontSize: '0.7rem', background: 'rgba(16,185,129,0.16)', borderColor: 'rgba(16,185,129,0.4)' }}
            >
              {pyLoading ? 'Running Python QCNN…' : 'Verify on Python (NumPy Adjoint)'}
            </button>
          </div>

          {pyError && (
            <div className="lab-card" style={{ padding: '8px 12px', borderColor: 'rgba(239,68,68,0.4)', fontSize: '0.7rem', color: '#fca5a5' }}>
              Python Backend Note: {pyError}
            </div>
          )}

          {/* KPI Summary */}
          <div className="lab-kpi-grid">
            <MetricKpiCard
              label="Best Validation Accuracy"
              value={bestModel ? `${bestModel.finalValAcc}%` : '—'}
              subtext={bestModel ? `${bestModel.label} (MSE ${bestModel.finalValLoss})` : ''}
              highlight="emerald"
            />
            <MetricKpiCard
              label="Cluster Stabilizer ⟨Zᵢ₋₁XᵢZᵢ₊₁⟩"
              value={excRes.baselineStabilizerCheck?.exact ? '+1.0000' : `${excRes.baselineStabilizerCheck?.maxError?.toExponential(1)} err`}
              subtext={`${periodic ? 'Periodic Ring' : 'Open Chain'} · max err ${excRes.baselineStabilizerCheck?.maxError?.toExponential(1)}`}
              highlight="cyan"
            />
            <MetricKpiCard
              label="Dataset Split (70 / 30)"
              value={`${excRes.trainCount} / ${excRes.testCount}`}
              subtext="Rx(φ)(q): |φ| ≤ π/2 ⇒ +1 else −1"
              highlight="neutral"
            />
            <MetricKpiCard
              label="Adjoint Engine Runtime"
              value={`${pyRes?.runtimeMs ?? excRes.runtimeMs}ms`}
              subtext={pyRes ? 'Python NumPy Exact Adjoint' : 'Browser Float64 Exact Adjoint'}
              highlight="amber"
            />
          </div>

          {/* Loss & Val Accuracy Curves + Interactive Ring Excitation Probe */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Validation Accuracy &amp; MSE Loss (3-Model Comparison)</span>
              </div>
              {(() => {
                const w = 480, h = 215, padL = 38, padR = 16, padT = 16, padB = 34;
                const maxEp = Math.max(1, ...modelKeys.map(k => displayModels[k].history.length));
                const xAt = (ep) => padL + ((ep - 1) / Math.max(1, maxEp - 1)) * (w - padL - padR);
                const yAcc = (acc) => h - padB - (acc / 100) * (h - padT - padB);
                return (
                  <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                    <rect x={padL} y={padT} width={w - padL - padR} height={h - padT - padB} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                    {[0, 25, 50, 75, 100].map(a => (
                      <g key={a}>
                        <line x1={padL} y1={yAcc(a)} x2={w - padR} y2={yAcc(a)} stroke="rgba(255,255,255,0.08)" strokeDasharray="3,3" />
                        <text x={padL - 5} y={yAcc(a) + 3} fill="#94a3b8" fontSize="8" textAnchor="end" fontFamily="monospace">{a}%</text>
                      </g>
                    ))}
                    {modelKeys.map(k => {
                      const hist = displayModels[k].history || [];
                      const d = hist.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xAt(pt.epoch)} ${yAcc(pt.valAcc)}`).join(' ');
                      return <path key={k} d={d} fill="none" stroke={ARCH_COLORS[k] || '#f59e0b'} strokeWidth="2.3" />;
                    })}
                    <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8.8" textAnchor="middle">
                      Epoch · Blue=Pure QCNN · Green=Hybrid+Dense · Purple=Multi-QConv
                    </text>
                  </svg>
                );
              })()}
            </div>

            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Interactive Ring Excitation Probe: Rx(φ)(q{probeBit})</span>
              </div>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)' }}>
                  Target Qubit:
                  <select className="lab-select" value={probeBit} onChange={(e) => setProbeBit(Number(e.target.value))} style={{ marginLeft: '4px' }}>
                    {Array.from({ length: numQubits }, (_, i) => (
                      <option key={i} value={i}>q{i}</option>
                    ))}
                  </select>
                </label>
                <label style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)' }}>
                  φ = {probeAngle.toFixed(2)} rad ({excRes.probeLabel > 0 ? '+1 Unexcited' : '−1 Excited'})
                  <input type="range" min={-Math.PI} max={Math.PI} step="0.05" value={probeAngle} onChange={(e) => setProbeAngle(Number(e.target.value))} style={{ marginLeft: '6px', width: '95px' }} />
                </label>
              </div>
              <svg viewBox="0 0 280 155" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                {Array.from({ length: numQubits }, (_, i) => {
                  const a0 = (i / numQubits) * 2 * Math.PI - Math.PI / 2;
                  const a1 = (((i + 1) % numQubits) / numQubits) * 2 * Math.PI - Math.PI / 2;
                  const x0 = 140 + Math.cos(a0) * 52, y0 = 78 + Math.sin(a0) * 52;
                  const x1 = 140 + Math.cos(a1) * 52, y1 = 78 + Math.sin(a1) * 52;
                  const drawEdge = periodic || i < numQubits - 1;
                  const stab = excRes.probeStabilizers?.[i] ?? 1;
                  const isTarget = i === Math.min(numQubits - 1, probeBit);
                  return (
                    <g key={i}>
                      {drawEdge && <line x1={x0} y1={y0} x2={x1} y2={y1} stroke={i === numQubits - 1 ? '#f59e0b' : 'rgba(56,189,248,0.45)'} strokeWidth={i === numQubits - 1 ? 2 : 1.4} strokeDasharray={i === numQubits - 1 ? '3,2' : undefined} />}
                      <circle cx={x0} cy={y0} r={isTarget ? 12 : 9.5} fill={isTarget ? (excRes.probeLabel > 0 ? '#10b981' : '#ef4444') : '#1e293b'} stroke={isTarget ? '#fff' : '#38bdf8'} strokeWidth={isTarget ? 1.8 : 1} />
                      <text x={x0} y={y0 + 3} fill="#fff" fontSize="8" fontWeight="700" textAnchor="middle">q{i}</text>
                      <text x={140 + Math.cos(a0) * 70} y={78 + Math.sin(a0) * 68} fill={Math.abs(stab - 1) < 0.05 ? '#6ee7b7' : '#fbbf24'} fontSize="7" textAnchor="middle" fontFamily="monospace">
                        {stab.toFixed(2)}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)', marginTop: '4px' }}>
                Outer numbers = live stabilizer <code>⟨Zᵢ₋₁XᵢZᵢ₊₁⟩</code>. Applying <code>Rx(φ)</code> on <code>q{excRes.probeBit}</code> rotates <strong>neighboring</strong> stabilizers by <code>cos(φ)</code>.
              </div>
            </div>
          </div>

          {/* 3-Model Comparison Table */}
          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">Architecture Comparison Table ({pyRes ? 'Python NumPy Verified' : 'Browser Exact Adjoint'})</span>
            </div>
            <table className="lab-table" style={{ fontSize: '0.68rem' }}>
              <thead>
                <tr>
                  <th>Architecture</th>
                  <th>Quantum Params</th>
                  <th>Classical Params</th>
                  <th>Train MSE / Acc</th>
                  <th>Val MSE / Acc</th>
                  <th>Probe Pred (Target {excRes.probeLabel > 0 ? '+1' : '−1'})</th>
                </tr>
              </thead>
              <tbody>
                {modelKeys.map(k => {
                  const m = displayModels[k];
                  const browserM = excRes.models?.[k];
                  return (
                    <tr key={k}>
                      <td style={{ color: ARCH_COLORS[k], fontWeight: '700' }}>{m.label}</td>
                      <td style={{ fontFamily: 'monospace' }}>{m.quantumParams}</td>
                      <td style={{ fontFamily: 'monospace' }}>{m.classicalParams}</td>
                      <td style={{ fontFamily: 'monospace' }}>{m.finalTrainLoss} / {m.finalTrainAcc}%</td>
                      <td style={{ fontFamily: 'monospace', color: '#10b981', fontWeight: '700' }}>{m.finalValLoss} / {m.finalValAcc}%</td>
                      <td style={{ fontFamily: 'monospace', color: browserM?.probeClass === excRes.probeLabel ? '#10b981' : '#f87171' }}>
                        {browserM ? `${browserM.probePrediction} (${browserM.probeClass > 0 ? '+1' : '−1'})` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* MODE 2: SPT CLUSTER-ISING PHASE DIAGRAM */}
      {qcnnMode === 'spt_phase' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Transverse Field h: {probeH.toFixed(2)} (SPT 0 → Polarized 1.0)
              <input type="range" min="0.0" max="1.0" step="0.05" value={probeH} onChange={(e) => setProbeH(Number(e.target.value))} style={{ marginLeft: '8px', width: '130px' }} />
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Boundary:
              <select className="lab-select" value={periodic ? 'ring' : 'open'} onChange={(e) => setPeriodic(e.target.value === 'ring')} style={{ marginLeft: '5px' }}>
                <option value="ring">Periodic Ring</option>
                <option value="open">Open Chain</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Training Epochs: {sptEpochs}
              <input type="range" min="15" max="50" step="5" value={sptEpochs} onChange={(e) => setSptEpochs(Number(e.target.value))} style={{ marginLeft: '8px', width: '80px' }} />
            </label>
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Detected Quantum Phase" value={sptRes.probeQcnnReadout >= 0 ? 'SPT CLUSTER' : 'PARAMAGNETIC'} subtext={sptRes.probePhaseLabel} highlight={sptRes.probeQcnnReadout >= 0 ? 'emerald' : 'amber'} />
            <MetricKpiCard label="QCNN Final Readout ⟨Z₇⟩" value={`${sptRes.probeQcnnReadout}`} subtext="8 → 4 → 2 → 1 Translational Pool" highlight="cyan" />
            <MetricKpiCard label="Exact String Order ⟨Z₂X₃Z₄⟩" value={`${sptRes.probeSptOrder}`} subtext={`At Field h = ${sptRes.probeFieldH}`} highlight="emerald" />
            <MetricKpiCard label="Shared Weights & Speed" value={`${sptRes.totalSharedParams} Params`} subtext={`8-Qubit ${periodic ? 'Ring' : 'Open'} (${sptRes.runtimeMs}ms)`} highlight="neutral" />
          </div>

          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">1D Cluster-Ising Quantum Phase Diagram Sweep (h ∈ [0, 1])</span>
            </div>
            {(() => {
              const pts = sptRes.phaseCurve || [];
              const w = 520, h = 210, pad = 34;
              const xM = (hv) => pad + hv * (w - 2 * pad);
              const yM = (val) => h - pad - ((val + 0.6) / 1.7) * (h - 2 * pad);
              const pSpt = pts.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xM(d.h)} ${yM(d.sptOrderParam)}`).join(' ');
              const pQcnn = pts.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xM(d.h)} ${yM(d.qcnnReadout)}`).join(' ');
              return (
                <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                  <rect x={pad} y={12} width={w - 2 * pad} height={h - pad - 12} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                  <line x1={pad} y1={yM(0)} x2={w - pad} y2={yM(0)} stroke="rgba(255,255,255,0.2)" strokeDasharray="4,3" />
                  <line x1={xM(probeH)} y1={12} x2={xM(probeH)} y2={h - pad} stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="3,3" />
                  <path d={pSpt} fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeDasharray="4,3" />
                  <path d={pQcnn} fill="none" stroke="#10b981" strokeWidth="2.4" />
                  <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">Perturbation h (Green=Trained QCNN ⟨Z₇⟩, Dashed=True SPT String Order)</text>
                </svg>
              );
            })()}
          </div>
        </>
      )}
    </div>
  );
}
