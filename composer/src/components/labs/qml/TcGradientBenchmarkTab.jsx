import React, { useState } from 'react';
import { runGradientBenchmarkInBrowser, runTcGradientBenchmark } from '../../../quantum-engine/labs/tc-qml-phase1-engine';
import MetricKpiCard from '../common/MetricKpiCard';

function ScalingBarSvg({ rows, isFallback }) {
  const w = 460;
  const h = 175;
  const pad = { l: 50, r: 16, t: 16, b: 30 };
  const maxMs = Math.max(0.1, ...rows.flatMap((r) => [r.ad_ms, r.ps_ms]));
  const slotW = (w - pad.l - pad.r) / Math.max(1, rows.length);
  const mapY = (v) => h - pad.b - (v / maxMs) * (h - pad.t - pad.b);

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#38bdf8' }}>Wall-Clock Gradient Time (ms) vs. Qubit Count</span>
        <div style={{ display: 'flex', gap: '10px', fontSize: '0.6rem' }}>
          <span style={{ color: '#10b981' }}>■ {isFallback ? 'Finite-Diff (JS)' : 'Reverse-Mode AD (PyTorch)'}</span>
          <span style={{ color: '#f59e0b' }}>■ Parameter-Shift (2P evals)</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        {[0, 0.5, 1].map((t) => {
          const yv = t * maxMs;
          const py = mapY(yv);
          return (
            <g key={t}>
              <line x1={pad.l} y1={py} x2={w - pad.r} y2={py} stroke="rgba(148,163,184,0.14)" />
              <text x={pad.l - 5} y={py + 3} fill="#94a3b8" fontSize="8" fontFamily="monospace" textAnchor="end">{yv.toFixed(1)}</text>
            </g>
          );
        })}
        {rows.map((r, idx) => {
          const cx = pad.l + idx * slotW + slotW / 2;
          const bw = Math.min(22, slotW * 0.3);
          const yAd = mapY(r.ad_ms);
          const yPs = mapY(r.ps_ms);
          return (
            <g key={r.n_qubits}>
              <rect x={cx - bw - 2} y={yAd} width={bw} height={Math.max(1, h - pad.b - yAd)} fill="#10b981" rx="2" />
              <rect x={cx + 2} y={yPs} width={bw} height={Math.max(1, h - pad.b - yPs)} fill="#f59e0b" rx="2" />
              <text x={cx} y={h - 12} fill="#e2e8f0" fontSize="8.5" fontFamily="monospace" textAnchor="middle">{r.n_qubits}Q ({r.num_params}p)</text>
            </g>
          );
        })}
        <text x={13} y={h / 2} fill="#94a3b8" fontSize="8.5" textAnchor="middle" transform={`rotate(-90 13 ${h / 2})`}>ms / grad</text>
      </svg>
    </div>
  );
}

export default function TcGradientBenchmarkTab() {
  const [maxQubits, setMaxQubits] = useState(6);
  const [layers, setLayers] = useState(2);
  const [includeQfi, setIncludeQfi] = useState(true);
  const [seed, setSeed] = useState(42);
  const [busy, setBusy] = useState(false);

  const [res, setRes] = useState(() =>
    runGradientBenchmarkInBrowser({ max_qubits: 5, layers: 2, include_qfi: true, seed: 42 })
  );

  const handleRun = async () => {
    setBusy(true);
    try {
      const out = await runTcGradientBenchmark({
        max_qubits: maxQubits,
        layers,
        include_qfi: includeQfi,
        seed,
      });
      setRes(out);
    } finally {
      setBusy(false);
    }
  };

  const rows = res?.scaling || [];
  const last = rows[rows.length - 1];
  const isFallback = Boolean(res?.browser_fallback);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Max Qubits:
            <select className="lab-select" value={maxQubits} onChange={(e) => setMaxQubits(Number(e.target.value))} style={{ marginLeft: '6px' }}>
              <option value={4}>2..4Q</option>
              <option value={5}>2..5Q</option>
              <option value={6}>2..6Q</option>
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Layers (L):
            <select className="lab-select" value={layers} onChange={(e) => setLayers(Number(e.target.value))} style={{ marginLeft: '6px' }}>
              <option value={1}>L = 1</option>
              <option value={2}>L = 2</option>
              <option value={3}>L = 3</option>
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <input type="checkbox" checked={includeQfi} onChange={(e) => setIncludeQfi(e.target.checked)} />
            Check QFI 4× Factor
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Seed:
            <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} className="lab-select" style={{ width: '58px', marginLeft: '6px' }} />
          </label>
          <button className="lab-btn-primary" onClick={handleRun} disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
            {busy ? 'Benchmarking…' : 'Run Gradient Benchmark'}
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
        <MetricKpiCard label="Peak Speedup" value={last ? `${last.speedup_x}×` : '—'} subtext={last ? `${last.n_qubits}Q · ${last.ps_circuit_evals} PS evals` : ''} highlight="emerald" />
        <MetricKpiCard label="Max |g_AD − g_PS|" value={last ? String(last.max_abs_grad_diff) : '—'} subtext="Numerical agreement check" highlight="cyan" />
        <MetricKpiCard
          label="QFI Convention Ratio"
          value={res?.qfi_check ? `${res.qfi_check.ratio_qiskit_over_fs}×` : 'Skipped'}
          subtext={res?.qfi_check ? `Residual ${res.qfi_check.max_abs_4x_residual}` : 'Toggle checkbox above'}
          highlight="emerald"
        />
        <MetricKpiCard label="Total Benchmark Time" value={`${res?.runtime_ms ?? 0} ms`} subtext={`Observable: X⊗ⁿ`} highlight="amber" />
      </div>

      <ScalingBarSvg rows={rows} isFallback={isFallback} />

      <div className="lab-card" style={{ padding: '12px 14px', overflowX: 'auto' }}>
        <div className="lab-card-header"><span className="lab-card-title">Detailed Timing &amp; Numerical Verification Table</span></div>
        <table className="lab-table" style={{ fontSize: '0.68rem', marginTop: '6px' }}>
          <thead>
            <tr>
              <th>Qubits</th><th>Params P</th><th>PS Evals (2P)</th><th>{isFallback ? 'FD Time (ms)' : 'AD Time (ms)'}</th><th>PS Time (ms)</th><th>Speedup</th><th>Max |Δgrad|</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.n_qubits}>
                <td style={{ fontFamily: 'monospace', color: '#38bdf8' }}>{r.n_qubits}Q</td>
                <td style={{ fontFamily: 'monospace' }}>{r.num_params}</td>
                <td style={{ fontFamily: 'monospace' }}>{r.ps_circuit_evals}</td>
                <td style={{ fontFamily: 'monospace', color: '#34d399' }}>{r.ad_ms}</td>
                <td style={{ fontFamily: 'monospace', color: '#fbbf24' }}>{r.ps_ms}</td>
                <td style={{ fontFamily: 'monospace', fontWeight: 700 }}>{r.speedup_x}×</td>
                <td style={{ fontFamily: 'monospace', color: '#c084fc' }}>{r.max_abs_grad_diff}</td>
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
