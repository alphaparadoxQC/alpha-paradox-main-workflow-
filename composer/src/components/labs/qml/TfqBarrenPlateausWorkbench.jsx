import React, { useState, useEffect, useRef } from 'react';
import { runTfqBarrenPlateaus } from '../../../quantum-engine/labs/tfq-barren-plateaus-engine';
import { runBackendTfqBarrenPlateaus } from '../../../quantum-engine/labs/dataset-registry';
import MetricKpiCard from '../common/MetricKpiCard';

export default function TfqBarrenPlateausWorkbench({ compact = false }) {
  const [maxQubits, setMaxQubits] = useState(8);
  const [depth, setDepth] = useState(14);
  const [blockDepth, setBlockDepth] = useState(4);
  const [totalBlocks, setTotalBlocks] = useState(3);
  const [trials, setTrials] = useState(36);
  const [observable, setObservable] = useState('zz'); // 'zz' | 'z0' | 'local_cost' | 'global_zero'
  const [mode, setMode] = useState('compare'); // 'compare' | 'random' | 'identity'
  const [exactIdentityInit, setExactIdentityInit] = useState(true);
  const [metricView, setMetricView] = useState('variance'); // 'variance' | 'std'

  const [res, setRes] = useState(() =>
    runTfqBarrenPlateaus({ maxQubits: 8, depth: 14, blockDepth: 4, totalBlocks: 3, trials: 36, observable: 'zz', mode: 'compare', exactIdentityInit: true })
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
      setRes(
        runTfqBarrenPlateaus({
          maxQubits,
          depth,
          blockDepth,
          totalBlocks,
          trials,
          observable,
          mode,
          exactIdentityInit
        })
      );
    }, 90);
    return () => clearTimeout(timer);
  }, [maxQubits, depth, blockDepth, totalBlocks, trials, observable, mode, exactIdentityInit]);

  const handleVerifyPython = async () => {
    setPyLoading(true);
    setPyError(null);
    try {
      const out = await runBackendTfqBarrenPlateaus({
        max_qubits: Math.min(12, Math.max(maxQubits, 10)),
        depth,
        block_depth: blockDepth,
        total_blocks: totalBlocks,
        trials: Math.max(trials, 40),
        observable,
        mode,
        exact_identity_init: exactIdentityInit
      });
      setPyRes(out);
    } catch (e) {
      setPyError(e.message || 'Python backend unavailable.');
    } finally {
      setPyLoading(false);
    }
  };

  const rows = res.scaling || [];
  const lastRow = rows[rows.length - 1] || {};
  const isStd = metricView === 'std';

  const obsLabels = {
    zz: 'Z₀ ⊗ Z₁ (TFQ Notebook)',
    z0: 'Z₀ (1-Local)',
    local_cost: 'C_local = 1 − (1/n)∑⟨Zᵢ⟩',
    global_zero: 'C_global = 1 − |⟨0ⁿ|ψ⟩|²'
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Live Controls */}
      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          Max Qubits:
          <select className="lab-select" value={maxQubits} onChange={(e) => setMaxQubits(Number(e.target.value))} style={{ marginLeft: '6px' }}>
            <option value={4}>4Q (2–4)</option>
            <option value={6}>6Q (2–6)</option>
            <option value={8}>8Q (2–8)</option>
            <option value={10}>10Q (2–10)</option>
          </select>
        </label>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          Random Depth: {depth}
          <input type="range" min="2" max="30" step="2" value={depth} onChange={(e) => setDepth(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
        </label>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          U·U† Block Depth: {blockDepth} × {totalBlocks}
          <input type="range" min="2" max="8" step="1" value={blockDepth} onChange={(e) => setBlockDepth(Number(e.target.value))} style={{ marginLeft: '6px', width: '60px' }} />
        </label>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          Blocks:
          <select className="lab-select" value={totalBlocks} onChange={(e) => setTotalBlocks(Number(e.target.value))} style={{ marginLeft: '4px' }}>
            <option value={1}>1</option>
            <option value={2}>2</option>
            <option value={3}>3</option>
            <option value={4}>4</option>
          </select>
        </label>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          Trials: {trials}
          <input type="range" min="12" max="80" step="4" value={trials} onChange={(e) => setTrials(Number(e.target.value))} style={{ marginLeft: '6px', width: '65px' }} />
        </label>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          Observable:
          <select className="lab-select" value={observable} onChange={(e) => setObservable(e.target.value)} style={{ marginLeft: '6px' }}>
            <option value="zz">Z₀Z₁ (TFQ Default)</option>
            <option value="z0">Z₀ (Local Pauli)</option>
            <option value="local_cost">Local Cost (Cerezo)</option>
            <option value="global_zero">Global |0ⁿ⟩⟨0ⁿ| (Cerezo)</option>
          </select>
        </label>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          Init:
          <select className="lab-select" value={mode} onChange={(e) => setMode(e.target.value)} style={{ marginLeft: '6px' }}>
            <option value="compare">Compare Both</option>
            <option value="random">McClean Random Only</option>
            <option value="identity">Grant U·U† Only</option>
          </select>
        </label>
        <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
          <input type="checkbox" checked={exactIdentityInit} onChange={(e) => setExactIdentityInit(e.target.checked)} />
          Exact θ=θ₀ in U₀†
        </label>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          Metric:
          <select className="lab-select" value={metricView} onChange={(e) => setMetricView(e.target.value)} style={{ marginLeft: '4px' }}>
            <option value="variance">Variance σ² (~2⁻ⁿ)</option>
            <option value="std">Std Dev σ (~2⁻ⁿ/²)</option>
          </select>
        </label>
        <button
          className="lab-action-btn"
          onClick={handleVerifyPython}
          disabled={pyLoading}
          style={{ marginLeft: 'auto', fontSize: '0.7rem', background: 'rgba(16,185,129,0.16)', borderColor: 'rgba(16,185,129,0.4)' }}
        >
          {pyLoading ? 'Running Python 10–12Q…' : 'Verify on Python (up to 12Q)'}
        </button>
      </div>

      {/* Pedagogical Audit Note */}
      <div className="lab-card" style={{ padding: '8px 12px', borderColor: 'rgba(245,158,11,0.35)', fontSize: '0.68rem', color: '#fde68a' }}>
        <strong>TFQ Notebook Double-Check:</strong> {res.notebookBugNote} ·{' '}
        <span style={{ color: res.identityCheck?.exact ? '#6ee7b7' : '#fca5a5' }}>
          U·U† exactness check: max‖ψ − R_y(π/4)ⁿ|0⟩‖ = {res.identityCheck?.maxStateError?.toExponential(2)}
        </span>
      </div>

      {pyError && (
        <div className="lab-card" style={{ padding: '8px 12px', borderColor: 'rgba(239,68,68,0.4)', fontSize: '0.7rem', color: '#fca5a5' }}>
          Python Backend Note: {pyError}
        </div>
      )}

      {/* KPI Cards */}
      <div className="lab-kpi-grid">
        <MetricKpiCard
          label={`McClean ${isStd ? 'Std σ' : 'Var σ²'} @ ${lastRow.qubits || maxQubits}Q`}
          value={mode === 'identity' ? '—' : (isStd ? lastRow.randomStd?.toExponential(2) : lastRow.randomVariance?.toExponential(2))}
          subtext={`log₂(Var) slope = ${res.fittedSlopeRandom} (Theory ≈ −1.0)`}
          highlight="red"
        />
        <MetricKpiCard
          label={`Grant U·U† ${isStd ? 'Std σ' : 'Var σ²'} @ ${lastRow.qubits || maxQubits}Q`}
          value={mode === 'random' ? '—' : (isStd ? lastRow.identityStd?.toExponential(2) : lastRow.identityVariance?.toExponential(2))}
          subtext={`log₂(Var) slope = ${res.fittedSlopeIdentity}`}
          highlight="emerald"
        />
        <MetricKpiCard
          label="Trainability Gain (ID / Rand)"
          value={mode === 'compare' && (isStd ? lastRow.stdRatio : lastRow.varianceRatio) != null ? `${isStd ? lastRow.stdRatio : lastRow.varianceRatio}×` : '—'}
          subtext={obsLabels[observable]}
          highlight="cyan"
        />
        <MetricKpiCard
          label="Exact Statevector Runtime"
          value={`${res.runtimeMs}ms`}
          subtext={`Param-Shift ±π/2 · Hilbert dim 2^${lastRow.qubits || maxQubits} = ${lastRow.hilbertDim || (1 << maxQubits)}`}
          highlight="neutral"
        />
      </div>

      {/* Main Plots: Semilog Scaling Curve + Gradient Distribution Histogram */}
      <div style={{ display: 'grid', gridTemplateColumns: compact ? '1fr 1fr' : '1.25fr 1fr', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">
              Semilog {isStd ? 'Std Dev σ(∂θ⟨O⟩)' : 'Variance Var(∂θ⟨O⟩)'} vs Qubit Count (n)
            </span>
          </div>
          {(() => {
            const data = pyRes?.scaling?.length ? pyRes.scaling : rows;
            const w = 480, h = 230, padL = 54, padR = 20, padT = 18, padB = 34;
            const vals = [];
            data.forEach(r => {
              if (mode !== 'identity') vals.push(isStd ? r.randomStd : r.randomVariance);
              if (mode !== 'random') vals.push(isStd ? r.identityStd : r.identityVariance);
            });
            const posVals = vals.filter(v => v > 0);
            const minLog = Math.floor(Math.log10(Math.max(1e-10, Math.min(...posVals, 1e-4))));
            const maxLog = Math.ceil(Math.log10(Math.max(0.05, ...posVals, 0.2)));
            const minQ = data[0]?.qubits ?? 2;
            const maxQ = data[data.length - 1]?.qubits ?? 8;
            const xAt = (q) => padL + ((q - minQ) / Math.max(1, maxQ - minQ)) * (w - padL - padR);
            const yAt = (v) => {
              const lv = Math.log10(Math.max(Math.pow(10, minLog), v));
              return h - padB - ((lv - minLog) / Math.max(0.5, maxLog - minLog)) * (h - padT - padB);
            };
            const pRand = data.map((r, i) => `${i === 0 ? 'M' : 'L'} ${xAt(r.qubits)} ${yAt(isStd ? r.randomStd : r.randomVariance)}`).join(' ');
            const pId = data.map((r, i) => `${i === 0 ? 'M' : 'L'} ${xAt(r.qubits)} ${yAt(isStd ? r.identityStd : r.identityVariance)}`).join(' ');
            const ticks = [];
            for (let t = minLog; t <= maxLog; t++) ticks.push(t);
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={padL} y={padT} width={w - padL - padR} height={h - padT - padB} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                {ticks.map(t => {
                  const y = yAt(Math.pow(10, t));
                  return (
                    <g key={t}>
                      <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="rgba(255,255,255,0.08)" strokeDasharray="3,3" />
                      <text x={padL - 6} y={y + 3} fill="#94a3b8" fontSize="8.5" textAnchor="end" fontFamily="monospace">10^{t}</text>
                    </g>
                  );
                })}
                {data.map(r => (
                  <text key={r.qubits} x={xAt(r.qubits)} y={h - padB + 14} fill="#94a3b8" fontSize="9" textAnchor="middle" fontFamily="monospace">
                    {r.qubits}Q
                  </text>
                ))}
                {mode !== 'identity' && <path d={pRand} fill="none" stroke="#ef4444" strokeWidth="2.4" />}
                {mode !== 'random' && <path d={pId} fill="none" stroke="#10b981" strokeWidth="2.4" />}
                {data.map(r => (
                  <g key={`pt-${r.qubits}`}>
                    {mode !== 'identity' && <circle cx={xAt(r.qubits)} cy={yAt(isStd ? r.randomStd : r.randomVariance)} r={3.5} fill="#ef4444" />}
                    {mode !== 'random' && <circle cx={xAt(r.qubits)} cy={yAt(isStd ? r.identityStd : r.identityVariance)} r={3.5} fill="#10b981" />}
                  </g>
                ))}
                <text x={w / 2} y={h - 5} fill="#94a3b8" fontSize="9" textAnchor="middle">
                  {pyRes ? 'Python Exact NumPy (up to 12Q)' : 'Browser Exact Statevector'} · Red=McClean Random · Green=Grant U·U†
                </text>
              </svg>
            );
          })()}
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">
              Gradient Histogram ∂θ⟨O⟩ @ {lastRow.qubits || maxQubits}Q
            </span>
          </div>
          {(() => {
            const hR = res.histRandom || [];
            const hI = res.histIdentity || [];
            const nBins = Math.max(hR.length, hI.length, 1);
            const maxFrac = Math.max(0.15, ...hR.map(b => b.fraction), ...hI.map(b => b.fraction));
            const w = 380, h = 230, padL = 32, padR = 14, padT = 18, padB = 34;
            const bw = (w - padL - padR) / nBins;
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={padL} y={padT} width={w - padL - padR} height={h - padT - padB} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                <line x1={padL + (w - padL - padR) / 2} y1={padT} x2={padL + (w - padL - padR) / 2} y2={h - padB} stroke="rgba(255,255,255,0.22)" strokeDasharray="3,3" />
                {Array.from({ length: nBins }, (_, idx) => {
                  const x = padL + idx * bw;
                  const fR = hR[idx]?.fraction || 0;
                  const fI = hI[idx]?.fraction || 0;
                  const barHR = (fR / maxFrac) * (h - padT - padB);
                  const barHI = (fI / maxFrac) * (h - padT - padB);
                  return (
                    <g key={idx}>
                      {mode !== 'identity' && (
                        <rect x={x + 1} y={h - padB - barHR} width={bw * 0.44} height={barHR} fill="rgba(239,68,68,0.75)" />
                      )}
                      {mode !== 'random' && (
                        <rect x={x + bw * 0.48} y={h - padB - barHI} width={bw * 0.44} height={barHI} fill="rgba(16,185,129,0.75)" />
                      )}
                    </g>
                  );
                })}
                <text x={padL + 4} y={h - padB + 14} fill="#94a3b8" fontSize="8" fontFamily="monospace">−0.55</text>
                <text x={padL + (w - padL - padR) / 2} y={h - padB + 14} fill="#94a3b8" fontSize="8" textAnchor="middle" fontFamily="monospace">0.0</text>
                <text x={w - padR - 4} y={h - padB + 14} fill="#94a3b8" fontSize="8" textAnchor="end" fontFamily="monospace">+0.55</text>
                <text x={w / 2} y={h - 5} fill="#94a3b8" fontSize="9" textAnchor="middle">
                  Random spikes sharply around 0 (barren plateau) · U·U† retains spread
                </text>
              </svg>
            );
          })()}
        </div>
      </div>

      {/* Scaling Table + Circuit Preview */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Exact Scaling Table ({pyRes ? 'Python NumPy 12Q Verified' : 'Browser Statevector'})</span>
          </div>
          <table className="lab-table" style={{ fontSize: '0.67rem' }}>
            <thead>
              <tr>
                <th>n</th>
                <th>2ⁿ</th>
                <th>Random Var σ²</th>
                <th>Random Std σ</th>
                <th>Grant Var σ²</th>
                <th>Grant Std σ</th>
                <th>Gain (Var)</th>
              </tr>
            </thead>
            <tbody>
              {(pyRes?.scaling || rows).map(r => (
                <tr key={`bp-row-${r.qubits}`}>
                  <td style={{ fontWeight: '700' }}>{r.qubits}Q</td>
                  <td style={{ fontFamily: 'monospace' }}>{r.hilbertDim}</td>
                  <td style={{ fontFamily: 'monospace', color: '#f87171' }}>{r.randomVariance?.toExponential(2)}</td>
                  <td style={{ fontFamily: 'monospace', color: '#fca5a5' }}>{r.randomStd?.toExponential(2)}</td>
                  <td style={{ fontFamily: 'monospace', color: '#10b981' }}>{r.identityVariance?.toExponential(2)}</td>
                  <td style={{ fontFamily: 'monospace', color: '#6ee7b7' }}>{r.identityStd?.toExponential(2)}</td>
                  <td style={{ fontFamily: 'monospace', color: '#38bdf8', fontWeight: '700' }}>
                    {r.varianceRatio != null ? `${r.varianceRatio}×` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Circuit Structure (CZ Linear Ladder)</span>
          </div>
          <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', lineHeight: 1.55 }}>
            <div style={{ marginBottom: '6px' }}>
              <strong style={{ color: '#f87171' }}>McClean Random QNN (Cell 5):</strong>{' '}
              <code>R_y(π/4)^⊗n</code> → <code>{depth}×</code> [random <code>{`{R_x, R_y, R_z}`}</code> + linear <code>CZ</code> ladder].
              Symbolic <code>θ</code> at layer <code>d=0, q=0</code>. Approximates a Haar 2-design so{' '}
              <code>Var(∂θ⟨O⟩) ∈ O(2⁻ⁿ)</code>.
            </div>
            <div style={{ marginBottom: '6px' }}>
              <strong style={{ color: '#10b981' }}>Grant Identity-Block QNN (Cell 8):</strong>{' '}
              <code>R_y(π/4)^⊗n</code> → <code>{totalBlocks}×</code> [<code>U_b(d={blockDepth}) · U_b†(d={blockDepth})</code>].
              {exactIdentityInit
                ? ' Exact θ=θ₀ makes every block equal I at initialization.'
                : ' TFQ Cell 8 mode: U₀† uses independent random θ₀.'}
            </div>
            <div style={{ fontSize: '0.64rem', fontFamily: 'monospace', color: '#94a3b8' }}>
              B.Tech: vanishing gradient intuition · M.Tech: 2-design Haar integration &amp; barren-plateau mitigation.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
