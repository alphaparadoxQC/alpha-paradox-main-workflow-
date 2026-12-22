import React, { useState, useEffect, useRef } from 'react';
import { runTfqResearchToolsGan } from '../../../quantum-engine/labs/tfq-research-tools-engine';
import { runBackendTfqResearchTools } from '../../../quantum-engine/labs/dataset-registry';
import MetricKpiCard from '../common/MetricKpiCard';

export default function TfqResearchToolsWorkbench() {
  const [numQubits, setNumQubits] = useState(4);
  const [depth, setDepth] = useState(2);
  const [nSamples, setNSamples] = useState(400);
  const [epochs, setEpochs] = useState(28);
  const [outputActivation, setOutputActivation] = useState('sigmoid'); // 'sigmoid' | 'relu'
  const [res, setRes] = useState(() =>
    runTfqResearchToolsGan({ numQubits: 4, depth: 2, nSamples: 400, epochs: 28, outputActivation: 'sigmoid' })
  );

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
      setRes(runTfqResearchToolsGan({ numQubits, depth, nSamples, epochs, outputActivation }));
    }, 65);
    return () => clearTimeout(timer);
  }, [numQubits, depth, nSamples, epochs, outputActivation]);

  const handleVerifyPython = async () => {
    setPyLoading(true);
    setPyError(null);
    try {
      const out = await runBackendTfqResearchTools({
        num_qubits: numQubits,
        depth,
        n_samples: nSamples,
        output_activation: outputActivation
      });
      setPyRes(out);
    } catch (e) {
      setPyError(e.message || 'Python backend unavailable.');
    } finally {
      setPyLoading(false);
    }
  };

  const makePath = (pts, xFn, yFn) => pts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${xFn(pt, i).toFixed(1)},${yFn(pt).toFixed(1)}`).join(' ');
  const maxHistProb = Math.max(0.1, ...res.sortedStates.map(s => Math.max(s.exact, s.trueSample, s.gan)));
  const maxLoss = Math.max(1.2, ...res.history.map(h => Math.max(h.gLoss, h.dLoss)));
  const minXeb = Math.min(-0.5, ...res.history.map(h => h.ganXeb));
  const maxXeb = Math.max(1.5, res.trueSampleXeb, ...res.history.map(h => h.ganXeb));
  const xebSpan = Math.max(0.5, maxXeb - minXeb);
  const maxProf = Math.max(1, ...res.profiler.map(p => p.ms));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center' }}>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          Qubits: {numQubits}
          <input type="range" min="3" max="6" step="1" value={numQubits} onChange={e => setNumQubits(Number(e.target.value))} style={{ marginLeft: '8px', width: '70px' }} />
        </label>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          Depth d: {depth}
          <input type="range" min="1" max="6" step="1" value={depth} onChange={e => setDepth(Number(e.target.value))} style={{ marginLeft: '8px', width: '70px' }} />
        </label>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          Samples: {nSamples}
          <input type="range" min="160" max="960" step="80" value={nSamples} onChange={e => setNSamples(Number(e.target.value))} style={{ marginLeft: '8px', width: '90px' }} />
        </label>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          GAN Epochs: {epochs}
          <input type="range" min="10" max="50" step="2" value={epochs} onChange={e => setEpochs(Number(e.target.value))} style={{ marginLeft: '8px', width: '80px' }} />
        </label>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          Generator Output:
          <select className="lab-select" value={outputActivation} onChange={e => setOutputActivation(e.target.value)} style={{ marginLeft: '6px' }}>
            <option value="sigmoid">sigmoid [0,1] (Fixed)</option>
            <option value="relu">relu [0,∞) (TFQ Notebook Bug)</option>
          </select>
        </label>
        <button className="lab-action-btn" onClick={handleVerifyPython} disabled={pyLoading} style={{ fontSize: '0.7rem' }}>
          {pyLoading ? 'Verifying…' : 'Verify Python XEB'}
        </button>
      </div>

      <div className="lab-card" style={{ padding: '8px 12px', fontSize: '0.72rem', color: outputActivation === 'relu' ? '#fbbf24' : 'var(--lab-text-secondary)' }}>
        <strong style={{ color: outputActivation === 'relu' ? '#f59e0b' : '#38bdf8' }}>
          {outputActivation === 'relu' ? 'Notebook Bug Active (relu output): ' : 'Porter-Thomas Diagnostic: '}
        </strong>
        {outputActivation === 'relu'
          ? `Generator emitted ${res.finalClipRatePct}% unbounded values outside [0,1], forcing hard clipping round(clip(bits,0,1)) as in research_tools.ipynb.`
          : res.porterThomasNote}
      </div>

      <div className="lab-kpi-grid">
        <MetricKpiCard label="True Sample Linear XEB" value={res.trueSampleXeb.toFixed(3)} subtext={`Exact ∑2ⁿP²−1 = ${res.exactTheoreticalXeb.toFixed(3)}`} highlight="emerald" />
        <MetricKpiCard label="GAN Emulated XEB" value={res.finalGanXeb.toFixed(3)} subtext={`Uniform baseline = ${res.uniformXeb.toFixed(3)}`} highlight="cyan" />
        <MetricKpiCard label="TVD / JS Divergence" value={`${res.finalTvd.toFixed(3)} / ${res.finalJs.toFixed(3)}`} subtext={`KL = ${res.finalKl.toFixed(3)}`} highlight="amber" />
        <MetricKpiCard label="Out-of-Range Clip Rate" value={`${res.finalClipRatePct}%`} subtext={outputActivation === 'relu' ? 'relu bug requires clipping!' : 'sigmoid strictly in [0,1]'} highlight={res.finalClipRatePct > 0 ? 'red' : 'emerald'} />
      </div>

      {pyError && <div className="lab-card" style={{ padding: '8px 12px', fontSize: '0.7rem', color: '#f87171' }}>Backend check skipped: {pyError}</div>}
      {pyRes && (
        <div className="lab-card" style={{ padding: '8px 12px', fontSize: '0.7rem', color: '#34d399', fontFamily: 'var(--lab-font-mono)' }}>
          Python NumPy Verified: ∑P={pyRes.prob_sum} · True XEB={pyRes.true_sample_xeb} · Theoretical XEB={pyRes.theoretical_xeb} · Uniform={pyRes.uniform_xeb} · TVD={pyRes.empirical_tvd}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Top-{res.sortedStates.length} Bitstring Distribution: Exact (Slate) · Sample (Emerald) · GAN (Cyan)</span>
          </div>
          <svg viewBox="0 0 420 205" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px' }}>
            {res.sortedStates.map((st, idx) => {
              const slot = 380 / Math.max(1, res.sortedStates.length);
              const gx = 24 + idx * slot;
              const bw = Math.max(2, slot / 3.6);
              const hE = (st.exact / maxHistProb) * 140;
              const hS = (st.trueSample / maxHistProb) * 140;
              const hG = (st.gan / maxHistProb) * 140;
              return (
                <g key={st.bitstring}>
                  <rect x={gx} y={164 - hE} width={bw} height={hE} fill="rgba(148,163,184,0.5)" />
                  <rect x={gx + bw + 0.8} y={164 - hS} width={bw} height={hS} fill="#10b981" />
                  <rect x={gx + 2 * (bw + 0.8)} y={164 - hG} width={bw} height={hG} fill="#38bdf8" />
                  {res.sortedStates.length <= 12 && (
                    <text x={gx + bw * 1.5} y="177" fill="#94a3b8" fontSize="6.5" textAnchor="middle" fontFamily="monospace">{st.bitstring}</text>
                  )}
                </g>
              );
            })}
            <line x1="20" y1="164" x2="408" y2="164" stroke="rgba(255,255,255,0.2)" />
            <text x="210" y="196" fill="#94a3b8" fontSize="8" textAnchor="middle">Sorted by Exact Born Probability P(x) = |⟨x|ψ⟩|²</text>
          </svg>
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">TensorBoard-Style Per-Op Timing Profiler ({res.totalRuntimeMs}ms)</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '6px' }}>
            {res.profiler.map(p => (
              <div key={p.op} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.72rem' }}>
                <span style={{ minWidth: '88px', fontFamily: 'var(--lab-font-mono)', color: '#e4e4e7' }}>{p.op}</span>
                <div style={{ flex: 1, height: '14px', background: 'rgba(255,255,255,0.06)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.max(2, (p.ms / maxProf) * 100)}%`, height: '100%', background: p.op === 'gen_step' ? '#38bdf8' : p.op === 'disc_step' ? '#a855f7' : '#10b981' }} />
                </div>
                <span style={{ minWidth: '82px', textAlign: 'right', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-text-secondary)' }}>
                  {p.ms}ms ({p.pct}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header"><span className="lab-card-title">Linear XEB Fidelity: GAN (Cyan) vs True Sample (Emerald Dashed)</span></div>
          <svg viewBox="0 0 360 175" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px' }}>
            <line x1="34" y1={142 - ((res.trueSampleXeb - minXeb) / xebSpan) * 116} x2="342" y2={142 - ((res.trueSampleXeb - minXeb) / xebSpan) * 116} stroke="#10b981" strokeDasharray="4,3" strokeWidth="1.5" />
            <line x1="34" y1={142 - ((0 - minXeb) / xebSpan) * 116} x2="342" y2={142 - ((0 - minXeb) / xebSpan) * 116} stroke="rgba(148,163,184,0.35)" strokeDasharray="2,3" />
            <path
              d={makePath(res.history, (_, i) => 34 + (i / Math.max(1, res.history.length - 1)) * 308, pt => 142 - ((pt.ganXeb - minXeb) / xebSpan) * 116)}
              fill="none" stroke="#38bdf8" strokeWidth="2.2"
            />
            <text x="188" y="164" fill="#94a3b8" fontSize="8.5" textAnchor="middle">F_XEB = 2ⁿ·mean(P_exact(x)) − 1 (Haar Porter-Thomas ≈ 1.0)</text>
          </svg>
        </div>

        <div className="lab-card">
          <div className="lab-card-header"><span className="lab-card-title">GAN Loss &amp; Divergence: G (Cyan) · D (Purple) · TVD (Amber)</span></div>
          <svg viewBox="0 0 360 175" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px' }}>
            <path
              d={makePath(res.history, (_, i) => 34 + (i / Math.max(1, res.history.length - 1)) * 308, pt => 142 - (pt.gLoss / maxLoss) * 116)}
              fill="none" stroke="#38bdf8" strokeWidth="2"
            />
            <path
              d={makePath(res.history, (_, i) => 34 + (i / Math.max(1, res.history.length - 1)) * 308, pt => 142 - (pt.dLoss / maxLoss) * 116)}
              fill="none" stroke="#a855f7" strokeWidth="2"
            />
            <path
              d={makePath(res.history, (_, i) => 34 + (i / Math.max(1, res.history.length - 1)) * 308, pt => 142 - Math.min(1, pt.tvd) * 116)}
              fill="none" stroke="#f59e0b" strokeDasharray="4,2" strokeWidth="1.8"
            />
            <text x="188" y="164" fill="#94a3b8" fontSize="8.5" textAnchor="middle">BinaryCrossentropy(from_logits=True) + TVD Tracking</text>
          </svg>
        </div>
      </div>
    </div>
  );
}
