import React, { useState } from 'react';
import { runReadoutMitigationInBrowser, runTcReadoutMitigation } from '../../../quantum-engine/labs/tc-qml-phase3-engine';
import MetricKpiCard from '../common/MetricKpiCard';

function DistributionBarsSvg({ bars }) {
  const show = (bars || []).slice(0, 16);
  const w = 480;
  const h = 175;
  const pad = { l: 40, r: 12, t: 16, b: 32 };
  const maxVal = Math.max(0.5, ...show.flatMap((b) => [b.ideal, b.noisy, b.inverse, b.slsqp]));
  const minVal = Math.min(0, ...show.map((b) => b.inverse));
  const range = Math.max(0.5, maxVal - minVal);
  const slotW = (w - pad.l - pad.r) / Math.max(1, show.length);
  const mapY = (v) => h - pad.b - ((v - minVal) / range) * (h - pad.t - pad.b);
  const y0 = mapY(0);

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#38bdf8' }}>Bitstring Probabilities: Ideal vs. Noisy vs. M⁻¹ vs. SLSQP</span>
        <div style={{ display: 'flex', gap: '8px', fontSize: '0.58rem' }}>
          <span style={{ color: '#c084fc' }}>■ Ideal</span>
          <span style={{ color: '#f59e0b' }}>■ Noisy</span>
          <span style={{ color: '#ef4444' }}>■ M⁻¹</span>
          <span style={{ color: '#10b981' }}>■ SLSQP</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        <line x1={pad.l} y1={y0} x2={w - pad.r} y2={y0} stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
        <text x={pad.l - 4} y={y0 + 3} fill="#94a3b8" fontSize="7.5" textAnchor="end">0</text>
        {show.map((b, i) => {
          const cx = pad.l + i * slotW;
          const bw = Math.max(2, (slotW - 6) / 4);
          const keys = [['ideal', '#c084fc'], ['noisy', '#f59e0b'], ['inverse', '#ef4444'], ['slsqp', '#10b981']];
          return (
            <g key={b.bitstring}>
              {keys.map(([k, col], ki) => {
                const v = b[k];
                const yv = mapY(v);
                return (
                  <rect
                    key={k}
                    x={cx + 3 + ki * bw}
                    y={Math.min(y0, yv)}
                    width={Math.max(1.5, bw - 0.5)}
                    height={Math.max(1, Math.abs(yv - y0))}
                    fill={col}
                  />
                );
              })}
              <text x={cx + slotW / 2} y={h - 12} fill="#94a3b8" fontSize={show.length > 8 ? '6.5' : '7.5'} fontFamily="monospace" textAnchor="middle">{b.bitstring}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function TcReadoutMitigationTab() {
  const [nQubits, setNQubits] = useState(3);
  const [targetState, setTargetState] = useState('ghz');
  const [p01, setP01] = useState(0.08);
  const [p10, setP10] = useState(0.05);
  const [shots, setShots] = useState(2048);
  const [seed, setSeed] = useState(42);
  const [busy, setBusy] = useState(false);

  const [res, setRes] = useState(() =>
    runReadoutMitigationInBrowser({ n_qubits: 3, target_state: 'ghz', p01: 0.08, p10: 0.05, shots: 2048, seed: 42 })
  );

  const handleRun = async () => {
    setBusy(true);
    try {
      const out = await runTcReadoutMitigation({ n_qubits: nQubits, target_state: targetState, p01, p10, shots, seed });
      setRes(out);
    } finally {
      setBusy(false);
    }
  };

  const comp = res?.comparison || [];
  const raw = comp.find((c) => c.key === 'noisy');
  const inv = comp.find((c) => c.key === 'inverse');
  const sqp = comp.find((c) => c.key === 'slsqp');
  const isFallback = Boolean(res?.browser_fallback);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Qubits:
            <select className="lab-select" value={nQubits} onChange={(e) => setNQubits(Number(e.target.value))} style={{ marginLeft: '6px' }}>
              <option value={2}>2Q</option>
              <option value={3}>3Q (Default)</option>
              <option value={4}>4Q (FastAPI)</option>
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            State:
            <select className="lab-select" value={targetState} onChange={(e) => setTargetState(e.target.value)} style={{ marginLeft: '6px' }}>
              <option value="ghz">GHZ State</option>
              <option value="w_state">W State</option>
              <option value="random_state">Random Haar</option>
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            p(0|1):
            <input type="number" step={0.02} min={0} max={0.35} value={p01} onChange={(e) => setP01(Math.max(0, Math.min(0.35, Number(e.target.value) || 0)))} className="lab-select" style={{ width: '56px', marginLeft: '5px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            p(1|0):
            <input type="number" step={0.02} min={0} max={0.35} value={p10} onChange={(e) => setP10(Math.max(0, Math.min(0.35, Number(e.target.value) || 0)))} className="lab-select" style={{ width: '56px', marginLeft: '5px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Shots:
            <select className="lab-select" value={shots} onChange={(e) => setShots(Number(e.target.value))} style={{ marginLeft: '5px' }}>
              {[512, 1024, 2048, 8192].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Seed:
            <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} className="lab-select" style={{ width: '54px', marginLeft: '5px' }} />
          </label>
          <button className="lab-btn-primary" onClick={handleRun} disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
            {busy ? 'Calibrating…' : 'Calibrate & Mitigate'}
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
        <MetricKpiCard label="Raw Noisy TVD" value={String(raw?.tvd ?? 0)} subtext={`Fidelity ${raw?.hellinger_fidelity ?? 0}`} highlight="amber" />
        <MetricKpiCard label="M⁻¹ Negative Entries" value={String(inv?.neg_entries ?? 0)} subtext={`Min p = ${inv?.min_prob ?? 0}`} highlight={inv?.neg_entries ? 'amber' : 'cyan'} />
        <MetricKpiCard label="SLSQP Simplex TVD" value={String(sqp?.tvd ?? 0)} subtext={`Fidelity ${sqp?.hellinger_fidelity ?? 0} · 0 negative`} highlight="emerald" />
        <MetricKpiCard label="Condition Number κ(M)" value={String(res?.cond_number ?? 1)} subtext={`${res?.shots} shots · ${res?.runtime_ms} ms`} highlight="cyan" />
      </div>

      <DistributionBarsSvg bars={res?.bars || []} />

      <div className="lab-card" style={{ padding: '12px 14px', overflowX: 'auto' }}>
        <table className="lab-table" style={{ fontSize: '0.68rem' }}>
          <thead>
            <tr><th>Estimator</th><th>TVD (↓ better)</th><th>Hellinger Fidelity (↑)</th><th>Min Probability</th><th>Negative Entries</th></tr>
          </thead>
          <tbody>
            {comp.map((c) => (
              <tr key={c.key}>
                <td style={{ fontWeight: 600, color: c.key === 'slsqp' ? '#34d399' : c.key === 'inverse' ? '#f87171' : '#fbbf24' }}>{c.method}</td>
                <td style={{ fontFamily: 'monospace' }}>{c.tvd}</td>
                <td style={{ fontFamily: 'monospace' }}>{c.hellinger_fidelity}</td>
                <td style={{ fontFamily: 'monospace', color: c.min_prob < 0 ? '#f87171' : '#e2e8f0' }}>{c.min_prob}</td>
                <td style={{ fontFamily: 'monospace', fontWeight: c.neg_entries > 0 ? 700 : 400 }}>{c.neg_entries}</td>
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
