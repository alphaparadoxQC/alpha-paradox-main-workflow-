import React, { useState } from 'react';
import { runDqasInBrowser, runTcDqas } from '../../../quantum-engine/labs/tc-qml-phase1-engine';
import MetricKpiCard from '../common/MetricKpiCard';

function LinePlotSvg({ series, title, yLabel, height = 160, yMaxFixed = null }) {
  const w = 440;
  const h = height;
  const pad = { l: 42, r: 16, t: 14, b: 28 };
  const allPts = series.flatMap((s) => s.points || []);
  const maxX = Math.max(1, ...allPts.map((p) => p.x));
  const rawMaxY = yMaxFixed !== null ? yMaxFixed : Math.max(0.05, ...allPts.map((p) => p.y));
  const minY = 0;
  const mapX = (x) => pad.l + (x / maxX) * (w - pad.l - pad.r);
  const mapY = (y) => h - pad.b - ((Math.max(minY, Math.min(rawMaxY, y)) - minY) / Math.max(1e-6, rawMaxY - minY)) * (h - pad.t - pad.b);

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#38bdf8' }}>{title}</span>
        <div style={{ display: 'flex', gap: '10px', fontSize: '0.62rem' }}>
          {series.map((s) => (
            <span key={s.label} style={{ color: s.color }}>● {s.label}</span>
          ))}
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const yv = minY + t * (rawMaxY - minY);
          const py = mapY(yv);
          return (
            <g key={t}>
              <line x1={pad.l} y1={py} x2={w - pad.r} y2={py} stroke="rgba(148,163,184,0.14)" />
              <text x={pad.l - 5} y={py + 3} fill="#94a3b8" fontSize="8" fontFamily="monospace" textAnchor="end">
                {yv.toFixed(2)}
              </text>
            </g>
          );
        })}
        {series.map((s) => {
          if (!s.points?.length) return null;
          const d = s.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapX(p.x).toFixed(1)} ${mapY(p.y).toFixed(1)}`).join(' ');
          return <path key={s.label} d={d} fill="none" stroke={s.color} strokeWidth="2" />;
        })}
        <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">Epoch</text>
        <text x={12} y={h / 2} fill="#94a3b8" fontSize="8.5" textAnchor="middle" transform={`rotate(-90 12 ${h / 2})`}>{yLabel}</text>
      </svg>
    </div>
  );
}

export default function TcDqasTab() {
  const [targetState, setTargetState] = useState('ghz2');
  const [layers, setLayers] = useState(3);
  const [epochs, setEpochs] = useState(60);
  const [seed, setSeed] = useState(42);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(() =>
    runDqasInBrowser({ target_state: 'ghz2', layers: 3, epochs: 45, finetune_epochs: 40, seed: 42 })
  );

  const handleRun = async () => {
    setBusy(true);
    try {
      const out = await runTcDqas({
        target_state: targetState,
        layers,
        epochs,
        finetune_epochs: 50,
        seed,
      });
      setRes(out);
    } finally {
      setBusy(false);
    }
  };

  const isFallback = Boolean(res?.browser_fallback);
  const randBest = res?.baseline_random?.best_fidelity ?? 0;
  const dqasFid = res?.dqas_fidelity ?? 0;
  const deltaFid = dqasFid - randBest;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
        Engine: <strong>{isFallback ? 'Browser fallback (JS)' : 'PyTorch backend (TensorCircuit-style)'}</strong>
      </div>
      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Target State:
            <select className="lab-select" value={targetState} onChange={(e) => setTargetState(e.target.value)} style={{ marginLeft: '6px' }}>
              <option value="ghz2">|GHZ₂⟩ (2Q Notebook Default)</option>
              <option value="bell_phi_minus">|Φ⁻⟩ Bell Minus (2Q)</option>
              <option value="w3">|W₃⟩ Symmetric Entangled (3Q)</option>
              <option value="cluster3">|C₃⟩ Linear Cluster (3Q)</option>
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Layers (p):
            <input type="number" min={2} max={6} value={layers} onChange={(e) => setLayers(Math.max(2, Math.min(6, Number(e.target.value) || 3)))} className="lab-select" style={{ width: '56px', marginLeft: '6px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Search Epochs:
            <input type="number" min={15} max={200} value={epochs} onChange={(e) => setEpochs(Math.max(15, Math.min(200, Number(e.target.value) || 60)))} className="lab-select" style={{ width: '64px', marginLeft: '6px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Seed:
            <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} className="lab-select" style={{ width: '64px', marginLeft: '6px' }} />
          </label>
          <button className="lab-btn-primary" onClick={handleRun} disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
            {busy ? 'Searching…' : 'Run DQAS Search'}
          </button>
        </div>
        <span style={{
          fontSize: '0.62rem', fontWeight: 700, padding: '2px 8px', borderRadius: '10px',
          background: isFallback ? 'rgba(245,158,11,0.16)' : 'rgba(16,185,129,0.16)',
          border: isFallback ? '1px solid rgba(245,158,11,0.45)' : '1px solid rgba(16,185,129,0.45)',
          color: isFallback ? '#fbbf24' : '#34d399',
        }}>
          {isFallback ? 'BROWSER STATEVECTOR FALLBACK' : 'FASTAPI PYTORCH STATEVECTOR'}
        </span>
      </div>

      <div className="lab-kpi-grid">
        <MetricKpiCard label="DQAS Fine-Tuned Fidelity" value={`${(dqasFid * 100).toFixed(2)}%`} subtext={res?.target_label || targetState} highlight={dqasFid >= 0.95 ? 'emerald' : 'cyan'} />
        <MetricKpiCard label="Random Search Best" value={`${(randBest * 100).toFixed(2)}%`} subtext={`Mean: ${((res?.baseline_random?.mean_fidelity ?? 0) * 100).toFixed(1)}% (${res?.baseline_random?.trials ?? 0} trials)`} highlight="amber" />
        <MetricKpiCard label="DQAS − Random Δ" value={`${deltaFid >= 0 ? '+' : ''}${(deltaFid * 100).toFixed(2)} pts`} subtext={`${res?.n_qubits}Q · p=${res?.layers} · ${res?.pool_labels?.length ?? 0} ops/layer`} highlight={deltaFid >= 0 ? 'emerald' : 'amber'} />
        <MetricKpiCard label="Runtime" value={`${res?.runtime_ms ?? 0} ms`} subtext={`Seed ${res?.seed}`} highlight="cyan" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <LinePlotSvg
          title="Stage 1: Differentiable Relaxation Infidelity"
          yLabel="Infidelity"
          yMaxFixed={1}
          series={[{ label: 'Relaxed Loss', color: '#38bdf8', points: (res?.search_curve || []).map((p) => ({ x: p.epoch, y: p.loss })) }]}
        />
        <LinePlotSvg
          title="Stage 2: Discrete Unitary Fine-Tuning Fidelity"
          yLabel="Fidelity"
          yMaxFixed={1}
          series={[{ label: 'Unitary Fidelity', color: '#10b981', points: (res?.finetune_curve || []).map((p) => ({ x: p.epoch, y: p.fidelity })) }]}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <div className="lab-card" style={{ padding: '12px 14px' }}>
          <div className="lab-card-header">
            <span className="lab-card-title">Discovered Discrete Circuit (Argmax per Layer)</span>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
            {(res?.winning_gates || []).map((g) => (
              <div key={g.layer} style={{ background: '#0c0e13', border: '1px solid rgba(56,189,248,0.4)', borderRadius: '6px', padding: '8px 10px', minWidth: '108px' }}>
                <div style={{ fontSize: '0.6rem', color: '#94a3b8' }}>Layer {g.layer} · p={(g.prob * 100).toFixed(1)}%</div>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#38bdf8', fontFamily: 'monospace' }}>{g.label}</div>
                <div style={{ fontSize: '0.62rem', color: '#34d399', fontFamily: 'monospace' }}>{g.theta_rad !== null ? `θ = ${g.theta_rad} rad` : 'Fixed Entangler'}</div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: '10px', fontSize: '0.66rem', color: 'var(--lab-text-muted)' }}>
            Best random baseline sequence: <code>{(res?.baseline_random?.best_sequence || []).join(' → ')}</code>
          </div>
        </div>

        <div className="lab-card" style={{ padding: '12px 14px' }}>
          <div className="lab-card-header">
            <span className="lab-card-title">Final Architecture Probability Matrix softmax(α)</span>
          </div>
          <div style={{ overflowX: 'auto', marginTop: '6px' }}>
            <table className="lab-table" style={{ fontSize: '0.62rem' }}>
              <thead>
                <tr>
                  <th>Layer</th>
                  {(res?.pool_labels || []).map((lbl) => (
                    <th key={lbl}>{lbl}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(res?.structure_probs || []).map((row, li) => {
                  const mx = Math.max(...row);
                  return (
                    <tr key={li}>
                      <td style={{ fontFamily: 'monospace', color: '#94a3b8' }}>L{li + 1}</td>
                      {row.map((val, oi) => (
                        <td
                          key={oi}
                          style={{
                            fontFamily: 'monospace',
                            background: `rgba(56, 189, 248, ${(val * 0.45).toFixed(2)})`,
                            color: val === mx ? '#ffffff' : '#94a3b8',
                            fontWeight: val === mx ? 700 : 400,
                          }}
                        >
                          {(val * 100).toFixed(0)}%
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="lab-card" style={{ padding: '10px 14px', fontSize: '0.68rem', color: 'var(--lab-text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div><b style={{ color: '#fbbf24' }}>Simulator Notice:</b> {res?.simulator_notice}</div>
        <div>
          <b style={{ color: '#e2e8f0' }}>Formulas &amp; Params:</b> <code>{res?.formula}</code> · Struct params: <code>{res?.hyperparameters?.trainable_struct_params}</code>, Stage-2 gate params: <code>{res?.hyperparameters?.trainable_gate_params_stage2}</code>.
        </div>
        <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>{res?.attribution}</div>
      </div>
    </div>
  );
}
