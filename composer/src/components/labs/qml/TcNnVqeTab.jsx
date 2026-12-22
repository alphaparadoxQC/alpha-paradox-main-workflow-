import React, { useState } from 'react';
import { runNnVqeInBrowser, runTcNnVqe } from '../../../quantum-engine/labs/tc-qml-phase2-engine';
import MetricKpiCard from '../common/MetricKpiCard';

function RelErrorSpanSvg({ data }) {
  const w = 440;
  const h = 165;
  const pad = { l: 44, r: 16, t: 14, b: 28 };
  const minX = -4, maxX = 4;
  const maxY = Math.max(0.05, ...data.map((d) => d.rel_error)) * 1.1;
  const mapX = (x) => pad.l + ((x - minX) / (maxX - minX)) * (w - pad.l - pad.r);
  const mapY = (y) => h - pad.b - (Math.max(0, Math.min(maxY, y)) / maxY) * (h - pad.t - pad.b);

  const pathD = data.map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapX(p.delta).toFixed(1)} ${mapY(p.rel_error).toFixed(1)}`).join(' ');

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#38bdf8' }}>GS Relative Error vs. Δ (Shaded = Train Span [−3, 3])</span>
        <span style={{ fontSize: '0.6rem', color: '#94a3b8' }}>OOD: |Δ| &gt; 3</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        <rect x={mapX(-3)} y={pad.t} width={mapX(3) - mapX(-3)} height={h - pad.t - pad.b} fill="rgba(56,189,248,0.08)" />
        <line x1={mapX(-3)} y1={pad.t} x2={mapX(-3)} y2={h - pad.b} stroke="rgba(56,189,248,0.35)" strokeDasharray="3,3" />
        <line x1={mapX(3)} y1={pad.t} x2={mapX(3)} y2={h - pad.b} stroke="rgba(56,189,248,0.35)" strokeDasharray="3,3" />
        {[0, 0.5, 1].map((t) => {
          const yv = t * maxY;
          const py = mapY(yv);
          return (
            <g key={t}>
              <line x1={pad.l} y1={py} x2={w - pad.r} y2={py} stroke="rgba(148,163,184,0.14)" />
              <text x={pad.l - 5} y={py + 3} fill="#94a3b8" fontSize="8" fontFamily="monospace" textAnchor="end">{(yv * 100).toFixed(0)}%</text>
            </g>
          );
        })}
        {[-4, -3, 0, 3, 4].map((xv) => (
          <text key={xv} x={mapX(xv)} y={h - 14} fill="#94a3b8" fontSize="8" fontFamily="monospace" textAnchor="middle">{xv}</text>
        ))}
        {data.length > 0 && <path d={pathD} fill="none" stroke="#38bdf8" strokeWidth="2" />}
        <text x={w / 2} y={h - 3} fill="#94a3b8" fontSize="8" textAnchor="middle">Anisotropy Δ</text>
      </svg>
    </div>
  );
}

function EnergyCompareSvg({ data, probes }) {
  const w = 440;
  const h = 165;
  const pad = { l: 44, r: 16, t: 14, b: 28 };
  const minX = -4, maxX = 4;
  const ys = data.flatMap((d) => [d.ed_energy, d.nnvqe_energy]);
  const minY = Math.min(...ys) - 0.5;
  const maxY = Math.max(...ys) + 0.5;
  const mapX = (x) => pad.l + ((x - minX) / (maxX - minX)) * (w - pad.l - pad.r);
  const mapY = (y) => h - pad.b - ((y - minY) / Math.max(1e-6, maxY - minY)) * (h - pad.t - pad.b);

  const lineOf = (key) => data.map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapX(p.delta).toFixed(1)} ${mapY(p[key]).toFixed(1)}`).join(' ');

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap', gap: '4px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#38bdf8' }}>Energy E(Δ): NN-VQE vs. Exact ED</span>
        <div style={{ display: 'flex', gap: '8px', fontSize: '0.58rem' }}>
          <span style={{ color: '#c084fc' }}>┄ ED</span>
          <span style={{ color: '#10b981' }}>● NN-VQE</span>
          <span style={{ color: '#fbbf24' }}>◆ Single VQE</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        <rect x={mapX(-3)} y={pad.t} width={mapX(3) - mapX(-3)} height={h - pad.t - pad.b} fill="rgba(16,185,129,0.06)" />
        {data.length > 0 && <path d={lineOf('ed_energy')} fill="none" stroke="#c084fc" strokeDasharray="4,3" strokeWidth="1.8" />}
        {data.length > 0 && <path d={lineOf('nnvqe_energy')} fill="none" stroke="#10b981" strokeWidth="2" />}
        {(probes || []).map((pr) => (
          <circle key={pr.delta} cx={mapX(pr.delta)} cy={mapY(pr.single_vqe_energy)} r="4" fill="#fbbf24" stroke="#070709" strokeWidth="1" />
        ))}
        {[-4, -3, 0, 3, 4].map((xv) => (
          <text key={xv} x={mapX(xv)} y={h - 14} fill="#94a3b8" fontSize="8" fontFamily="monospace" textAnchor="middle">{xv}</text>
        ))}
        <text x={pad.l - 5} y={pad.t + 8} fill="#94a3b8" fontSize="8" fontFamily="monospace" textAnchor="end">{maxY.toFixed(1)}</text>
        <text x={pad.l - 5} y={h - pad.b} fill="#94a3b8" fontSize="8" fontFamily="monospace" textAnchor="end">{minY.toFixed(1)}</text>
        <text x={w / 2} y={h - 3} fill="#94a3b8" fontSize="8" textAnchor="middle">Anisotropy Δ</text>
      </svg>
    </div>
  );
}

export default function TcNnVqeTab() {
  const [nQubits, setNQubits] = useState(4);
  const [depth, setDepth] = useState(1);
  const [lamb, setLamb] = useState(0.75);
  const [hiddenUnits, setHiddenUnits] = useState(16);
  const [epochs, setEpochs] = useState(120);
  const [seed, setSeed] = useState(42);
  const [busy, setBusy] = useState(false);

  const [res, setRes] = useState(() =>
    runNnVqeInBrowser({ depth: 1, lamb: 0.75, hidden_units: 12, epochs: 40, seed: 42 })
  );

  const handleRun = async () => {
    setBusy(true);
    try {
      const out = await runTcNnVqe({
        n_qubits: nQubits,
        depth,
        lamb,
        hidden_units: hiddenUnits,
        epochs,
        seed,
      });
      setRes(out);
    } finally {
      setBusy(false);
    }
  };

  const isFallback = Boolean(res?.browser_fallback);
  const m = res?.metrics || {};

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
            MERA Depth d:
            <select className="lab-select" value={depth} onChange={(e) => setDepth(Number(e.target.value))} style={{ marginLeft: '6px' }}>
              <option value={1}>d = 1</option>
              <option value={2}>d = 2</option>
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Field λ:
            <input type="number" step={0.15} min={0} max={2.5} value={lamb} onChange={(e) => setLamb(Number(e.target.value))} className="lab-select" style={{ width: '58px', marginLeft: '6px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            MLP H:
            <input type="number" min={8} max={48} value={hiddenUnits} onChange={(e) => setHiddenUnits(Math.max(8, Math.min(48, Number(e.target.value) || 16)))} className="lab-select" style={{ width: '52px', marginLeft: '6px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Epochs:
            <input type="number" min={30} max={300} value={epochs} onChange={(e) => setEpochs(Math.max(30, Math.min(300, Number(e.target.value) || 120)))} className="lab-select" style={{ width: '60px', marginLeft: '6px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Seed:
            <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} className="lab-select" style={{ width: '56px', marginLeft: '6px' }} />
          </label>
          <button className="lab-btn-primary" onClick={handleRun} disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
            {busy ? 'Training NN-VQE…' : 'Train NN-VQE'}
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
        <MetricKpiCard label="In-Dist Error [−3, 3]" value={`${((m.mean_in_dist_rel_err ?? 0) * 100).toFixed(2)}%`} subtext={`${res?.n_train} training Δ points`} highlight="emerald" />
        <MetricKpiCard label="Extrapolation Error (OOD)" value={`${((m.mean_ood_rel_err ?? 0) * 100).toFixed(2)}%`} subtext="Δ ∈ [−4, −3) ∪ (3, 4]" highlight="amber" />
        <MetricKpiCard label="Model Size (NN / MERA)" value={`${res?.param_counts?.nn_weights ?? 0} / ${res?.param_counts?.mera_circuit_params ?? 0}`} subtext={`${res?.n_qubits}Q · d=${res?.depth} · H=${res?.hidden_units}`} highlight="cyan" />
        <MetricKpiCard label="Amortized Inference" value={`${m.nn_inference_all_ms ?? 0} ms`} subtext={`All ${res?.n_test} Δ vs ${m.single_vqe_3probes_ms ?? 0} ms (3 VQE probes)`} highlight="cyan" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <RelErrorSpanSvg data={res?.curve_data || []} />
        <EnergyCompareSvg data={res?.curve_data || []} probes={res?.single_vqe_probes || []} />
      </div>

      <div className="lab-card" style={{ padding: '12px 14px', overflowX: 'auto' }}>
        <div className="lab-card-header"><span className="lab-card-title">NN-VQE vs. Independent Single-Point VQE vs. Exact ED</span></div>
        <table className="lab-table" style={{ fontSize: '0.68rem', marginTop: '6px' }}>
          <thead>
            <tr>
              <th>Probe Δ</th><th>Region</th><th>Exact ED</th><th>NN-VQE E</th><th>NN-VQE Rel. Err</th><th>Single VQE E</th><th>Single VQE Rel. Err</th><th>Single VQE Time</th>
            </tr>
          </thead>
          <tbody>
            {(res?.single_vqe_probes || []).map((p) => (
              <tr key={p.delta}>
                <td style={{ fontFamily: 'monospace', color: '#38bdf8' }}>{p.delta}</td>
                <td style={{ fontFamily: 'monospace', color: p.region === 'in_dist' ? '#34d399' : '#fbbf24' }}>{p.region}</td>
                <td style={{ fontFamily: 'monospace', color: '#c084fc' }}>{p.ed_energy}</td>
                <td style={{ fontFamily: 'monospace' }}>{p.nnvqe_energy}</td>
                <td style={{ fontFamily: 'monospace', fontWeight: 700 }}>{(p.nnvqe_rel_err * 100).toFixed(2)}%</td>
                <td style={{ fontFamily: 'monospace' }}>{p.single_vqe_energy}</td>
                <td style={{ fontFamily: 'monospace' }}>{(p.single_vqe_rel_err * 100).toFixed(2)}%</td>
                <td style={{ fontFamily: 'monospace' }}>{p.single_vqe_ms} ms</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="lab-card" style={{ padding: '10px 14px', fontSize: '0.68rem', color: 'var(--lab-text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div><b style={{ color: '#fbbf24' }}>Simulator Notice:</b> {res?.simulator_notice}</div>
        <div><b style={{ color: '#e2e8f0' }}>Formulas &amp; Hyperparameters:</b> <code>{res?.formula}</code> · λ={res?.lamb}, epochs={res?.epochs}, seed={res?.seed}.</div>
        <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>{res?.attribution}</div>
      </div>
    </div>
  );
}
