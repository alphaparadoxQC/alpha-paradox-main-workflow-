import React, { useState } from 'react';
import { runShotGradientInBrowser, runTcShotGradient } from '../../../quantum-engine/labs/tc-qml-phase3-engine';
import MetricKpiCard from '../common/MetricKpiCard';

function ShotScalingSvg({ sweep }) {
  const w = 440;
  const h = 160;
  const pad = { l: 46, r: 18, t: 16, b: 28 };
  const maxVar = Math.max(0.05, ...sweep.map((r) => r.mean_grad_variance));
  const mapX = (i) => pad.l + (i / Math.max(1, sweep.length - 1)) * (w - pad.l - pad.r);
  const mapY = (v) => h - pad.b - (v / maxVar) * (h - pad.t - pad.b);

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#38bdf8' }}>Gradient Variance Var[g_k(S)] vs. Shot Budget S</span>
        <span style={{ fontSize: '0.58rem', color: '#f59e0b' }}>Expected ∝ 1/S</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        {[0, 0.5, 1].map((t) => {
          const yv = t * maxVar;
          const py = mapY(yv);
          return (
            <g key={t}>
              <line x1={pad.l} y1={py} x2={w - pad.r} y2={py} stroke="rgba(148,163,184,0.14)" />
              <text x={pad.l - 5} y={py + 3} fill="#94a3b8" fontSize="7.5" fontFamily="monospace" textAnchor="end">{yv.toFixed(3)}</text>
            </g>
          );
        })}
        {sweep.length > 0 && (
          <path d={sweep.map((r, i) => `${i === 0 ? 'M' : 'L'} ${mapX(i).toFixed(1)} ${mapY(r.mean_grad_variance).toFixed(1)}`).join(' ')} fill="none" stroke="#f59e0b" strokeWidth="2" />
        )}
        {sweep.map((r, i) => (
          <g key={r.shots}>
            <circle cx={mapX(i)} cy={mapY(r.mean_grad_variance)} r="3.5" fill="#f59e0b" />
            <text x={mapX(i)} y={h - 12} fill="#e2e8f0" fontSize="8" fontFamily="monospace" textAnchor="middle">{r.shots}</text>
          </g>
        ))}
        <text x={w / 2} y={h - 2} fill="#94a3b8" fontSize="8" textAnchor="middle">Shots per Term (S)</text>
      </svg>
    </div>
  );
}

function CosineAlignSvg({ sweep }) {
  const w = 440;
  const h = 160;
  const pad = { l: 42, r: 18, t: 16, b: 28 };
  const mapX = (i) => pad.l + (i / Math.max(1, sweep.length - 1)) * (w - pad.l - pad.r);
  const mapY = (v) => h - pad.b - Math.max(0, Math.min(1, v)) * (h - pad.t - pad.b);

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#10b981' }}>Cosine Similarity to Exact Gradient</span>
        <span style={{ fontSize: '0.58rem', color: '#94a3b8' }}>1.0 = perfect direction</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        <line x1={pad.l} y1={mapY(1)} x2={w - pad.r} y2={mapY(1)} stroke="rgba(16,185,129,0.35)" strokeDasharray="3,3" />
        {sweep.length > 0 && (
          <path d={sweep.map((r, i) => `${i === 0 ? 'M' : 'L'} ${mapX(i).toFixed(1)} ${mapY(r.mean_cosine_sim).toFixed(1)}`).join(' ')} fill="none" stroke="#10b981" strokeWidth="2" />
        )}
        {sweep.map((r, i) => (
          <g key={r.shots}>
            <circle cx={mapX(i)} cy={mapY(r.mean_cosine_sim)} r="3.5" fill="#10b981" />
            <text x={mapX(i)} y={h - 12} fill="#e2e8f0" fontSize="8" fontFamily="monospace" textAnchor="middle">{r.shots}</text>
          </g>
        ))}
        <text x={pad.l - 5} y={pad.t + 6} fill="#94a3b8" fontSize="7.5" fontFamily="monospace" textAnchor="end">1.0</text>
        <text x={pad.l - 5} y={h - pad.b} fill="#94a3b8" fontSize="7.5" fontFamily="monospace" textAnchor="end">0.0</text>
        <text x={w / 2} y={h - 2} fill="#94a3b8" fontSize="8" textAnchor="middle">Shots per Term (S)</text>
      </svg>
    </div>
  );
}

export default function TcShotGradientTab() {
  const [nQubits, setNQubits] = useState(4);
  const [layers, setLayers] = useState(2);
  const [repeats, setRepeats] = useState(10);
  const [seed, setSeed] = useState(42);
  const [busy, setBusy] = useState(false);

  const [res, setRes] = useState(() =>
    runShotGradientInBrowser({ n_qubits: 4, layers: 2, repeats: 8, seed: 42 })
  );

  const handleRun = async () => {
    setBusy(true);
    try {
      const out = await runTcShotGradient({ n_qubits: nQubits, layers, repeats, seed });
      setRes(out);
    } finally {
      setBusy(false);
    }
  };

  const sweep = res?.sweep || [];
  const low = sweep[0];
  const high = sweep[sweep.length - 1];
  const isFallback = Boolean(res?.browser_fallback);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Qubits:
            <select className="lab-select" value={nQubits} onChange={(e) => setNQubits(Number(e.target.value))} style={{ marginLeft: '6px' }}>
              <option value={4}>4Q (Default)</option>
              <option value={5}>5Q (FastAPI)</option>
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Layers:
            <select className="lab-select" value={layers} onChange={(e) => setLayers(Number(e.target.value))} style={{ marginLeft: '6px' }}>
              <option value={1}>L = 1</option>
              <option value={2}>L = 2</option>
              <option value={3}>L = 3 (FastAPI)</option>
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Repeats:
            <input type="number" min={4} max={20} value={repeats} onChange={(e) => setRepeats(Math.max(4, Math.min(20, Number(e.target.value) || 10)))} className="lab-select" style={{ width: '50px', marginLeft: '6px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Seed:
            <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} className="lab-select" style={{ width: '56px', marginLeft: '6px' }} />
          </label>
          <button className="lab-btn-primary" onClick={handleRun} disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
            {busy ? 'Sampling Shots…' : 'Run Shot-Noise Sweep'}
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
        <MetricKpiCard label="Exact Energy / ‖g‖₂" value={`${res?.exact_energy ?? 0} / ${res?.exact_grad_norm ?? 0}`} subtext={`${res?.num_params} params`} highlight="cyan" />
        <MetricKpiCard label="Cosine Sim @ S=64" value={String(low?.mean_cosine_sim ?? 0)} subtext={`L2 Err ${low?.mean_l2_error ?? 0}`} highlight="amber" />
        <MetricKpiCard label="Cosine Sim @ S=4096" value={String(high?.mean_cosine_sim ?? 0)} subtext={`L2 Err ${high?.mean_l2_error ?? 0}`} highlight="emerald" />
        <MetricKpiCard label="Runtime" value={`${res?.runtime_ms ?? 0} ms`} subtext={`${res?.repeats} repeats/budget`} highlight="cyan" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <ShotScalingSvg sweep={sweep} />
        <CosineAlignSvg sweep={sweep} />
      </div>

      <div className="lab-card" style={{ padding: '12px 14px', overflowX: 'auto' }}>
        <table className="lab-table" style={{ fontSize: '0.68rem' }}>
          <thead>
            <tr><th>Shots (S)</th><th>Mean Var[g]</th><th>Var × S (≈const)</th><th>Mean L2 Error</th><th>Cosine Sim (↑)</th><th>|ΔEnergy|</th></tr>
          </thead>
          <tbody>
            {sweep.map((r) => (
              <tr key={r.shots}>
                <td style={{ fontFamily: 'monospace', color: '#38bdf8' }}>{r.shots}</td>
                <td style={{ fontFamily: 'monospace', color: '#fbbf24' }}>{r.mean_grad_variance}</td>
                <td style={{ fontFamily: 'monospace', color: '#c084fc' }}>{r.var_times_shots}</td>
                <td style={{ fontFamily: 'monospace' }}>{r.mean_l2_error}</td>
                <td style={{ fontFamily: 'monospace', color: '#34d399', fontWeight: 700 }}>{r.mean_cosine_sim}</td>
                <td style={{ fontFamily: 'monospace' }}>{r.mean_energy_abs_err}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="lab-card" style={{ padding: '10px 14px', fontSize: '0.68rem', color: 'var(--lab-text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div><b style={{ color: '#fbbf24' }}>Simulator Notice:</b> {res?.simulator_notice}</div>
        <div><b style={{ color: '#e2e8f0' }}>Formulas:</b> <code>{res?.formula}</code></div>
        <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>{res?.attribution}</div>
      </div>
    </div>
  );
}
