import React, { useState } from 'react';
import { runCliffordSearchInBrowser, runTcCliffordSearch } from '../../../quantum-engine/labs/tc-qml-phase3-engine';
import MetricKpiCard from '../common/MetricKpiCard';

function EntropyCurveSvg({ curve, sMax, randBest }) {
  const w = 440;
  const h = 155;
  const pad = { l: 42, r: 16, t: 14, b: 26 };
  const maxX = Math.max(1, ...curve.map((p) => p.epoch));
  const mapX = (x) => pad.l + (x / maxX) * (w - pad.l - pad.r);
  const mapY = (y) => h - pad.b - (Math.max(0, Math.min(sMax * 1.05, y)) / Math.max(1e-6, sMax * 1.05)) * (h - pad.t - pad.b);

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#38bdf8' }}>Bipartite Entanglement Entropy S(ρ_A) Trajectory</span>
        <span style={{ fontSize: '0.58rem', color: '#94a3b8' }}>Bound = {sMax.toFixed(3)}</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        <line x1={pad.l} y1={mapY(sMax)} x2={w - pad.r} y2={mapY(sMax)} stroke="#ef4444" strokeDasharray="3,3" strokeWidth="1.2" />
        <line x1={pad.l} y1={mapY(randBest)} x2={w - pad.r} y2={mapY(randBest)} stroke="#f59e0b" strokeDasharray="4,3" strokeWidth="1.2" />
        {curve.length > 0 && <path d={curve.map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapX(p.epoch).toFixed(1)} ${mapY(p.relaxed_entropy).toFixed(1)}`).join(' ')} fill="none" stroke="#10b981" strokeWidth="2" />}
        <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8" textAnchor="middle">Epoch</text>
      </svg>
    </div>
  );
}

export default function TcCliffordSearchTab() {
  const [nQubits, setNQubits] = useState(4);
  const [layers, setLayers] = useState(4);
  const [epochs, setEpochs] = useState(40);
  const [seed, setSeed] = useState(42);
  const [busy, setBusy] = useState(false);

  const [res, setRes] = useState(() =>
    runCliffordSearchInBrowser({ layers: 4, epochs: 24, random_trials: 20, seed: 42 })
  );

  const handleRun = async () => {
    setBusy(true);
    try {
      const out = await runTcCliffordSearch({ n_qubits: nQubits, layers, epochs, random_trials: 20, seed });
      setRes(out);
    } finally {
      setBusy(false);
    }
  };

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
            Layers:
            <input type="number" min={2} max={6} value={layers} onChange={(e) => setLayers(Math.max(2, Math.min(6, Number(e.target.value) || 4)))} className="lab-select" style={{ width: '50px', marginLeft: '6px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Epochs:
            <input type="number" min={15} max={100} value={epochs} onChange={(e) => setEpochs(Math.max(15, Math.min(100, Number(e.target.value) || 40)))} className="lab-select" style={{ width: '56px', marginLeft: '6px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Seed:
            <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} className="lab-select" style={{ width: '56px', marginLeft: '6px' }} />
          </label>
          <button className="lab-btn-primary" onClick={handleRun} disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
            {busy ? 'Searching Cliffords…' : 'Search Clifford Circuit'}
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
        <MetricKpiCard label="Discovered S(ρ_A)" value={String(res?.discovered_vn_entropy ?? 0)} subtext={`${res?.saturation_pct ?? 0}% of max (N/2)ln2`} highlight="emerald" />
        <MetricKpiCard label="Max Theoretical Bound" value={String(res?.max_entropy_bound ?? 0)} subtext={`Cut = ${res?.n_qubits / 2} | ${res?.n_qubits / 2}`} highlight="cyan" />
        <MetricKpiCard label="Random Clifford Best" value={String(res?.baseline_random?.best_entropy ?? 0)} subtext={`Mean: ${res?.baseline_random?.mean_entropy ?? 0} (${res?.baseline_random?.trials ?? 0} trials)`} highlight="amber" />
        <MetricKpiCard label="Runtime" value={`${res?.runtime_ms ?? 0} ms`} subtext={`${res?.hyperparameters?.logits_count ?? 0} logits`} highlight="cyan" />
      </div>

      <EntropyCurveSvg curve={res?.curve || []} sMax={res?.max_entropy_bound || 1.386} randBest={res?.baseline_random?.best_entropy || 0} />

      <div className="lab-card" style={{ padding: '12px 14px', overflowX: 'auto' }}>
        <div className="lab-card-header"><span className="lab-card-title">Discovered Discrete Clifford Circuit (Argmax Stabilizer Gates)</span></div>
        <table className="lab-table" style={{ fontSize: '0.68rem', marginTop: '6px' }}>
          <thead>
            <tr>
              <th>Layer</th>
              {Array.from({ length: res?.n_qubits || 4 }, (_, q) => <th key={`q${q}`}>q{q} (1Q)</th>)}
              {Array.from({ length: (res?.n_qubits || 4) - 1 }, (_, q) => <th key={`p${q}`}>({q},{q + 1}) 2Q</th>)}
            </tr>
          </thead>
          <tbody>
            {(res?.circuit_grid || []).map((row) => (
              <tr key={row.layer}>
                <td style={{ fontFamily: 'monospace', color: '#94a3b8' }}>L{row.layer}</td>
                {row.gates_1q.map((g, i) => <td key={`1q${i}`} style={{ fontFamily: 'monospace', color: '#38bdf8' }}>{g}</td>)}
                {row.gates_2q.map((g, i) => <td key={`2q${i}`} style={{ fontFamily: 'monospace', color: g === 'II' ? '#64748b' : '#34d399', fontWeight: g === 'II' ? 400 : 700 }}>{g}</td>)}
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
