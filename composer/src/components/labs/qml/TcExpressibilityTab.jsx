import React, { useState } from 'react';
import { runExpressibilityInBrowser, runTcExpressibility } from '../../../quantum-engine/labs/tc-qml-phase1-engine';
import MetricKpiCard from '../common/MetricKpiCard';

function DepthEntropyChart({ rows, sMax, sExact }) {
  const w = 440;
  const h = 165;
  const pad = { l: 42, r: 16, t: 14, b: 28 };
  const maxL = Math.max(2, ...rows.map((r) => r.layers));
  const mapX = (l) => pad.l + ((l - 1) / Math.max(1, maxL - 1)) * (w - pad.l - pad.r);
  const mapY = (y) => h - pad.b - (Math.max(0, Math.min(sMax * 1.05, y)) / Math.max(1e-6, sMax * 1.05)) * (h - pad.t - pad.b);

  const linePath = (key) => rows.map((r, i) => `${i === 0 ? 'M' : 'L'} ${mapX(r.layers).toFixed(1)} ${mapY(r[key]).toFixed(1)}`).join(' ');

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#38bdf8' }}>Rényi-2 Entanglement Entropy S₂(ρ_A) vs. Depth L</span>
        <div style={{ display: 'flex', gap: '8px', fontSize: '0.6rem' }}>
          <span style={{ color: '#f59e0b' }}>● Init</span>
          <span style={{ color: '#10b981' }}>● Converged</span>
          <span style={{ color: '#c084fc' }}>┄ Exact ED</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        <line x1={pad.l} y1={mapY(sMax)} x2={w - pad.r} y2={mapY(sMax)} stroke="rgba(239,68,68,0.45)" strokeDasharray="3,3" />
        <text x={w - pad.r - 2} y={mapY(sMax) - 3} fill="#f87171" fontSize="7.5" textAnchor="end">Max |A|ln2={sMax.toFixed(2)}</text>
        <line x1={pad.l} y1={mapY(sExact)} x2={w - pad.r} y2={mapY(sExact)} stroke="#c084fc" strokeDasharray="4,3" strokeWidth="1.5" />
        {rows.length > 0 && <path d={linePath('init_entropy_s2')} fill="none" stroke="#f59e0b" strokeWidth="2" />}
        {rows.length > 0 && <path d={linePath('final_entropy_s2')} fill="none" stroke="#10b981" strokeWidth="2" />}
        {rows.map((r) => (
          <g key={r.layers}>
            <circle cx={mapX(r.layers)} cy={mapY(r.init_entropy_s2)} r="3" fill="#f59e0b" />
            <circle cx={mapX(r.layers)} cy={mapY(r.final_entropy_s2)} r="3" fill="#10b981" />
            <text x={mapX(r.layers)} y={h - 14} fill="#94a3b8" fontSize="8" textAnchor="middle">L={r.layers}</text>
          </g>
        ))}
        <text x={12} y={h / 2} fill="#94a3b8" fontSize="8" textAnchor="middle" transform={`rotate(-90 12 ${h / 2})`}>S₂(ρ_A)</text>
      </svg>
    </div>
  );
}

function EnergyConvergenceSvg({ trajectories, selectedL, eExact }) {
  const w = 440;
  const h = 165;
  const pad = { l: 44, r: 16, t: 14, b: 28 };
  const pts = trajectories?.[String(selectedL)] || [];
  const ys = pts.map((p) => p.energy).concat([eExact]);
  const minY = Math.min(...ys) - 0.3;
  const maxY = Math.max(...ys) + 0.3;
  const maxX = Math.max(1, ...pts.map((p) => p.step));
  const mapX = (x) => pad.l + (x / maxX) * (w - pad.l - pad.r);
  const mapY = (y) => h - pad.b - ((y - minY) / Math.max(1e-6, maxY - minY)) * (h - pad.t - pad.b);

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#38bdf8' }}>Best VQE Trajectory (L={selectedL}) vs. Exact ED</span>
        <span style={{ fontSize: '0.6rem', color: '#c084fc' }}>┄ E_ED = {eExact.toFixed(3)}</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        <line x1={pad.l} y1={mapY(eExact)} x2={w - pad.r} y2={mapY(eExact)} stroke="#c084fc" strokeDasharray="4,3" strokeWidth="1.5" />
        <text x={pad.l - 5} y={mapY(eExact) + 3} fill="#c084fc" fontSize="8" fontFamily="monospace" textAnchor="end">{eExact.toFixed(2)}</text>
        {pts.length > 0 && (
          <path
            d={pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapX(p.step).toFixed(1)} ${mapY(p.energy).toFixed(1)}`).join(' ')}
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2"
          />
        )}
        <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">Optimization Step</text>
        <text x={12} y={h / 2} fill="#94a3b8" fontSize="8.5" textAnchor="middle" transform={`rotate(-90 12 ${h / 2})`}>Energy</text>
      </svg>
    </div>
  );
}

export default function TcExpressibilityTab() {
  const [nQubits, setNQubits] = useState(4);
  const [maxLayers, setMaxLayers] = useState(5);
  const [trials, setTrials] = useState(3);
  const [maxSteps, setMaxSteps] = useState(45);
  const [hField, setHField] = useState(1.0);
  const [seed, setSeed] = useState(42);
  const [selectedL, setSelectedL] = useState(3);
  const [busy, setBusy] = useState(false);

  const [res, setRes] = useState(() =>
    runExpressibilityInBrowser({ n_qubits: 4, max_layers: 5, trials: 2, max_steps: 25, h_field: 1.0, seed: 42 })
  );

  const handleRun = async () => {
    setBusy(true);
    try {
      const out = await runTcExpressibility({
        n_qubits: nQubits,
        max_layers: maxLayers,
        trials,
        max_steps: maxSteps,
        h_field: hField,
        seed,
      });
      setRes(out);
      if (selectedL > out.max_layers) setSelectedL(out.max_layers);
    } finally {
      setBusy(false);
    }
  };

  const rows = res?.depth_results || [];
  const bestRow = rows.length ? rows.reduce((a, b) => (b.best_rel_error < a.best_rel_error ? b : a)) : null;
  const isFallback = Boolean(res?.browser_fallback);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Qubits:
            <select className="lab-select" value={nQubits} onChange={(e) => setNQubits(Number(e.target.value))} style={{ marginLeft: '6px' }}>
              <option value={4}>4Q (Fast Default)</option>
              <option value={6}>6Q (FastAPI PyTorch)</option>
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Max L:
            <select className="lab-select" value={maxLayers} onChange={(e) => setMaxLayers(Number(e.target.value))} style={{ marginLeft: '6px' }}>
              {[3, 4, 5, 6].map((v) => <option key={v} value={v}>L = 1..{v}</option>)}
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Steps:
            <input type="number" min={15} max={120} value={maxSteps} onChange={(e) => setMaxSteps(Math.max(15, Math.min(120, Number(e.target.value) || 45)))} className="lab-select" style={{ width: '58px', marginLeft: '6px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Field h:
            <input type="number" step={0.2} min={0} max={3} value={hField} onChange={(e) => setHField(Number(e.target.value))} className="lab-select" style={{ width: '58px', marginLeft: '6px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Trials:
            <input type="number" min={1} max={6} value={trials} onChange={(e) => setTrials(Math.max(1, Math.min(6, Number(e.target.value) || 3)))} className="lab-select" style={{ width: '50px', marginLeft: '6px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Seed:
            <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} className="lab-select" style={{ width: '58px', marginLeft: '6px' }} />
          </label>
          <button className="lab-btn-primary" onClick={handleRun} disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
            {busy ? 'Sweeping…' : 'Run Depth Sweep'}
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
        <MetricKpiCard label="Exact ED Ground Energy" value={String(res?.exact_ed_energy ?? '—')} subtext={`${res?.n_qubits}Q cyclic ZZ + ${res?.h_field}X`} highlight="cyan" />
        <MetricKpiCard label="Exact ED S₂(ρ_A)" value={String(res?.exact_ed_entropy_s2 ?? '—')} subtext={`Max bound |A|ln2 = ${res?.max_subsystem_entropy_s2 ?? '—'}`} highlight="cyan" />
        <MetricKpiCard label="Best Depth Rel. Error" value={bestRow ? `${(bestRow.best_rel_error * 100).toFixed(2)}%` : '—'} subtext={bestRow ? `Achieved at L=${bestRow.layers} (${bestRow.num_params} params)` : ''} highlight="emerald" />
        <MetricKpiCard label="Runtime" value={`${res?.runtime_ms ?? 0} ms`} subtext={`${res?.trials} trials/depth`} highlight="amber" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <DepthEntropyChart rows={rows} sMax={res?.max_subsystem_entropy_s2 || 1.386} sExact={res?.exact_ed_entropy_s2 || 0} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <EnergyConvergenceSvg trajectories={res?.trajectories} selectedL={selectedL} eExact={res?.exact_ed_energy || 0} />
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {rows.map((r) => (
              <button
                key={r.layers}
                className={`lab-toggle-btn ${selectedL === r.layers ? 'active' : ''}`}
                style={{ fontSize: '0.66rem', padding: '3px 8px' }}
                onClick={() => setSelectedL(r.layers)}
              >
                Inspect L={r.layers}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="lab-card" style={{ padding: '12px 14px', overflowX: 'auto' }}>
        <div className="lab-card-header"><span className="lab-card-title">Depth vs. Expressibility &amp; Optimization Summary</span></div>
        <table className="lab-table" style={{ fontSize: '0.68rem', marginTop: '6px' }}>
          <thead>
            <tr>
              <th>Depth L</th><th>Params</th><th>Best E</th><th>Mean E</th><th>Best Rel. Err</th><th>Init S₂(ρ_A)</th><th>Final S₂(ρ_A)</th><th>Init Saturation</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.layers}>
                <td style={{ fontFamily: 'monospace', color: '#38bdf8' }}>L={r.layers}</td>
                <td style={{ fontFamily: 'monospace' }}>{r.num_params}</td>
                <td style={{ fontFamily: 'monospace', color: '#34d399' }}>{r.best_energy}</td>
                <td style={{ fontFamily: 'monospace' }}>{r.mean_energy}</td>
                <td style={{ fontFamily: 'monospace' }}>{(r.best_rel_error * 100).toFixed(2)}%</td>
                <td style={{ fontFamily: 'monospace', color: '#fbbf24' }}>{r.init_entropy_s2}</td>
                <td style={{ fontFamily: 'monospace', color: '#c084fc' }}>{r.final_entropy_s2}</td>
                <td style={{ fontFamily: 'monospace' }}>{r.entropy_saturation_pct}%</td>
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
