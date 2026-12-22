import React, { useState } from 'react';
import { runEncodingAblationInBrowser, runTcEncodingAblation } from '../../../quantum-engine/labs/tc-qml-phase1-engine';
import { useResearchArtifact } from '../common/ResearchArtifactContext';
import MetricKpiCard from '../common/MetricKpiCard';

const COLORS = ['#38bdf8', '#10b981', '#c084fc', '#f59e0b'];

function LossCurvesSvg({ models }) {
  const qModels = (models || []).filter((m) => m.family === 'quantum' && m.loss_curve?.length);
  const w = 460;
  const h = 165;
  const pad = { l: 42, r: 16, t: 14, b: 28 };
  const allPts = qModels.flatMap((m) => m.loss_curve);
  const maxX = Math.max(1, ...allPts.map((p) => p.epoch));
  const maxY = Math.max(0.5, ...allPts.map((p) => p.loss));
  const mapX = (x) => pad.l + (x / maxX) * (w - pad.l - pad.r);
  const mapY = (y) => h - pad.b - (Math.max(0, y) / maxY) * (h - pad.t - pad.b);

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#38bdf8' }}>Training BCE Loss Across 4 Quantum Encodings</span>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '0.58rem' }}>
          {qModels.map((m, i) => (
            <span key={m.key} style={{ color: COLORS[i % COLORS.length] }}>● {m.key}</span>
          ))}
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        {[0, 0.5, 1].map((t) => {
          const yv = t * maxY;
          const py = mapY(yv);
          return (
            <g key={t}>
              <line x1={pad.l} y1={py} x2={w - pad.r} y2={py} stroke="rgba(148,163,184,0.14)" />
              <text x={pad.l - 5} y={py + 3} fill="#94a3b8" fontSize="8" fontFamily="monospace" textAnchor="end">{yv.toFixed(2)}</text>
            </g>
          );
        })}
        {qModels.map((m, idx) => (
          <path
            key={m.key}
            d={m.loss_curve.map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapX(p.epoch).toFixed(1)} ${mapY(p.loss).toFixed(1)}`).join(' ')}
            fill="none"
            stroke={COLORS[idx % COLORS.length]}
            strokeWidth="2"
          />
        ))}
        <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">Epoch</text>
        <text x={12} y={h / 2} fill="#94a3b8" fontSize="8.5" textAnchor="middle" transform={`rotate(-90 12 ${h / 2})`}>BCE Loss</text>
      </svg>
    </div>
  );
}

export default function TcEncodingAblationTab() {
  const { preparedArtifact, rawInspection } = useResearchArtifact();
  const [dataset, setDataset] = useState('digits_01');
  const [blocks, setBlocks] = useState(2);
  const [epochs, setEpochs] = useState(18);
  const [seed, setSeed] = useState(42);
  const [busy, setBusy] = useState(false);

  const [res, setRes] = useState(() =>
    runEncodingAblationInBrowser({ dataset: 'digits_01', blocks: 2, epochs: 12, seed: 42 })
  );

  const handleRun = async () => {
    setBusy(true);
    try {
      const payload = {
        dataset,
        n_qubits: 4,
        blocks,
        epochs,
        seed,
        artifact_id: dataset === 'artifact' ? (preparedArtifact?.artifact_id || rawInspection?.artifact_id || null) : null,
      };
      const out = await runTcEncodingAblation(payload, dataset === 'artifact' ? preparedArtifact : null);
      setRes(out);
    } finally {
      setBusy(false);
    }
  };

  const models = res?.models || [];
  const qModels = models.filter((m) => m.family === 'quantum');
  const bestQ = qModels.length ? qModels.reduce((a, b) => (b.test_acc > a.test_acc ? b : a)) : null;
  const clsM = models.find((m) => m.family === 'classical');
  const isFallback = Boolean(res?.browser_fallback);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Offline Dataset:
            <select className="lab-select" value={dataset} onChange={(e) => setDataset(e.target.value)} style={{ marginLeft: '6px' }}>
              <option value="digits_01">sklearn Digits 0 vs 1 (offline)</option>
              <option value="digits_35">sklearn Digits 3 vs 5 (harder)</option>
              <option value="breast_cancer">sklearn Breast Cancer (offline)</option>
              <option value="two_curves">Synthetic Two-Curves 16D</option>
              {preparedArtifact && <option value="artifact">Custom Uploaded Artifact ({rawInspection?.filename || 'active'})</option>}
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Blocks:
            <select className="lab-select" value={blocks} onChange={(e) => setBlocks(Number(e.target.value))} style={{ marginLeft: '6px' }}>
              <option value={1}>1</option>
              <option value={2}>2</option>
              <option value={3}>3</option>
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Epochs:
            <input type="number" min={6} max={40} value={epochs} onChange={(e) => setEpochs(Math.max(6, Math.min(40, Number(e.target.value) || 18)))} className="lab-select" style={{ width: '56px', marginLeft: '6px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Seed:
            <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} className="lab-select" style={{ width: '58px', marginLeft: '6px' }} />
          </label>
          <button className="lab-btn-primary" onClick={handleRun} disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
            {busy ? 'Training 5 Models…' : 'Compare 4 Encodings + Classical'}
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

      {res?.warnings?.length > 0 && (
        <div style={{ fontSize: '0.68rem', color: '#fbbf24', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.35)', borderRadius: '6px', padding: '7px 12px' }}>
          {res.warnings.join(' · ')}
        </div>
      )}

      <div className="lab-kpi-grid">
        <MetricKpiCard label="Best Quantum Test Acc" value={bestQ ? `${bestQ.test_acc}%` : '—'} subtext={bestQ?.name || ''} highlight="cyan" />
        <MetricKpiCard label="Classical Logistic Baseline" value={clsM ? `${clsM.test_acc}%` : '—'} subtext={`PCA-4D · ${res?.pca_4d_explained_var_pct != null ? `${res.pca_4d_explained_var_pct}% var` : 'exact split'}`} highlight="amber" />
        <MetricKpiCard label="Split (Leakage-Free)" value={`${res?.train_n ?? 0} / ${res?.test_n ?? 0}`} subtext={res?.dataset_label || dataset} highlight="emerald" />
        <MetricKpiCard label="Total Runtime" value={`${res?.runtime_ms ?? 0} ms`} subtext={`4Q · ${res?.blocks} blocks`} highlight="cyan" />
      </div>

      <LossCurvesSvg models={models} />

      <div className="lab-card" style={{ padding: '12px 14px', overflowX: 'auto' }}>
        <div className="lab-card-header"><span className="lab-card-title">Side-by-Side Encoding Ablation vs. Classical Baseline</span></div>
        <table className="lab-table" style={{ fontSize: '0.68rem', marginTop: '6px' }}>
          <thead>
            <tr>
              <th>Model</th><th>Type</th><th>Params</th><th>Train Acc</th><th>Test Acc</th><th>Final BCE</th><th>Time (ms)</th>
            </tr>
          </thead>
          <tbody>
            {models.map((m) => (
              <tr key={m.key}>
                <td>
                  <div style={{ fontWeight: 600, color: m.family === 'classical' ? '#fbbf24' : '#e2e8f0' }}>{m.name}</div>
                  <div style={{ fontSize: '0.6rem', color: 'var(--lab-text-muted)' }}>{m.description}</div>
                </td>
                <td style={{ fontFamily: 'monospace', color: m.family === 'classical' ? '#fbbf24' : '#38bdf8' }}>{m.family}</td>
                <td style={{ fontFamily: 'monospace' }}>{m.num_params}</td>
                <td style={{ fontFamily: 'monospace' }}>{m.train_acc}%</td>
                <td style={{ fontFamily: 'monospace', fontWeight: 700, color: m.family === 'classical' ? '#fbbf24' : '#34d399' }}>{m.test_acc}%</td>
                <td style={{ fontFamily: 'monospace' }}>{m.final_loss ?? '—'}</td>
                <td style={{ fontFamily: 'monospace' }}>{m.runtime_ms}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ marginTop: '8px', fontSize: '0.7rem', color: '#e2e8f0' }}>{res?.verdict}</div>
      </div>

      <div className="lab-card" style={{ padding: '10px 14px', fontSize: '0.68rem', color: 'var(--lab-text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div><b style={{ color: '#fbbf24' }}>Simulator Notice:</b> {res?.simulator_notice}</div>
        <div><b style={{ color: '#e2e8f0' }}>Formulas:</b> <code>{res?.formula}</code></div>
        <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>{res?.attribution}</div>
      </div>
    </div>
  );
}
