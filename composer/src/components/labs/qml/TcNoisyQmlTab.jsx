import React, { useState } from 'react';
import { runNoisyQmlInBrowser, runTcNoisyQml } from '../../../quantum-engine/labs/tc-qml-phase3-engine';
import { useResearchArtifact } from '../common/ResearchArtifactContext';
import MetricKpiCard from '../common/MetricKpiCard';

const COLORS = ['#38bdf8', '#f59e0b', '#10b981'];

function LossCurvesSvg({ models }) {
  const qModels = (models || []).filter((m) => m.family === 'quantum' && m.loss_curve?.length);
  const w = 440;
  const h = 160;
  const pad = { l: 42, r: 16, t: 14, b: 28 };
  const allPts = qModels.flatMap((m) => m.loss_curve);
  const maxX = Math.max(1, ...allPts.map((p) => p.epoch));
  const maxY = Math.max(0.5, ...allPts.map((p) => p.loss));
  const mapX = (x) => pad.l + (x / maxX) * (w - pad.l - pad.r);
  const mapY = (y) => h - pad.b - (Math.max(0, y) / maxY) * (h - pad.t - pad.b);

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#38bdf8' }}>BCE Loss: Noiseless vs. Noisy Fixed β vs. Trainable β</span>
        <div style={{ display: 'flex', gap: '8px', fontSize: '0.58rem' }}>
          {qModels.map((m, i) => <span key={m.key} style={{ color: COLORS[i % COLORS.length] }}>● {m.key}</span>)}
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
        {qModels.map((m, i) => (
          <path key={m.key} d={m.loss_curve.map((p, k) => `${k === 0 ? 'M' : 'L'} ${mapX(p.epoch).toFixed(1)} ${mapY(p.loss).toFixed(1)}`).join(' ')} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth="2" />
        ))}
        <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8" textAnchor="middle">Epoch</text>
      </svg>
    </div>
  );
}

function BetaTrajectorySvg({ models }) {
  const learn = (models || []).find((m) => m.key === 'noisy_learnable');
  const pts = learn?.beta_curve || [];
  const w = 440;
  const h = 160;
  const pad = { l: 42, r: 16, t: 14, b: 28 };
  const maxX = Math.max(1, ...pts.map((p) => p.epoch));
  const ys = pts.map((p) => p.beta);
  const minY = ys.length ? Math.min(...ys) - 0.5 : 0;
  const maxY = ys.length ? Math.max(...ys) + 0.5 : 10;
  const mapX = (x) => pad.l + (x / maxX) * (w - pad.l - pad.r);
  const mapY = (y) => h - pad.b - ((y - minY) / Math.max(1e-6, maxY - minY)) * (h - pad.t - pad.b);

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#10b981' }}>Trainable Logit Scale β Trajectory</span>
        <span style={{ fontSize: '0.6rem', color: '#94a3b8' }}>Final β = {learn?.final_beta ?? '—'}</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        {pts.length > 0 && <path d={pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapX(p.epoch).toFixed(1)} ${mapY(p.beta).toFixed(1)}`).join(' ')} fill="none" stroke="#10b981" strokeWidth="2" />}
        <text x={pad.l - 5} y={pad.t + 8} fill="#94a3b8" fontSize="8" fontFamily="monospace" textAnchor="end">{maxY.toFixed(1)}</text>
        <text x={pad.l - 5} y={h - pad.b} fill="#94a3b8" fontSize="8" fontFamily="monospace" textAnchor="end">{minY.toFixed(1)}</text>
        <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8" textAnchor="middle">Epoch</text>
      </svg>
    </div>
  );
}

export default function TcNoisyQmlTab() {
  const { preparedArtifact, rawInspection } = useResearchArtifact();
  const [dataset, setDataset] = useState('digits_01');
  const [pNoise, setPNoise] = useState(0.05);
  const [noc, setNoc] = useState(8);
  const [epochs, setEpochs] = useState(16);
  const [seed, setSeed] = useState(42);
  const [busy, setBusy] = useState(false);

  const [res, setRes] = useState(() =>
    runNoisyQmlInBrowser({ dataset: 'digits_01', p_noise: 0.05, layers: 2, noc: 6, epochs: 10, seed: 42 })
  );

  const handleRun = async () => {
    setBusy(true);
    try {
      const payload = {
        dataset,
        p_noise: pNoise,
        layers: 2,
        noc,
        epochs,
        seed,
        artifact_id: dataset === 'artifact' ? (preparedArtifact?.artifact_id || rawInspection?.artifact_id || null) : null,
      };
      const out = await runTcNoisyQml(payload, dataset === 'artifact' ? preparedArtifact : null);
      setRes(out);
    } finally {
      setBusy(false);
    }
  };

  const models = res?.models || [];
  const ideal = models.find((m) => m.key === 'noiseless');
  const learn = models.find((m) => m.key === 'noisy_learnable');
  const clsM = models.find((m) => m.key === 'classical_logreg');
  const isFallback = Boolean(res?.browser_fallback);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Dataset:
            <select className="lab-select" value={dataset} onChange={(e) => setDataset(e.target.value)} style={{ marginLeft: '6px' }}>
              <option value="digits_01">sklearn Digits 0 vs 1</option>
              <option value="digits_35">sklearn Digits 3 vs 5</option>
              <option value="breast_cancer">sklearn Breast Cancer</option>
              <option value="two_curves">Synthetic Two-Curves</option>
              {preparedArtifact && <option value="artifact">Custom Artifact ({rawInspection?.filename || 'active'})</option>}
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            p_noise (axis):
            <input type="number" step={0.01} min={0} max={0.15} value={pNoise} onChange={(e) => setPNoise(Math.max(0, Math.min(0.15, Number(e.target.value) || 0)))} className="lab-select" style={{ width: '58px', marginLeft: '6px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Trajs (noc):
            <input type="number" min={2} max={16} value={noc} onChange={(e) => setNoc(Math.max(2, Math.min(16, Number(e.target.value) || 8)))} className="lab-select" style={{ width: '50px', marginLeft: '6px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Epochs:
            <input type="number" min={6} max={30} value={epochs} onChange={(e) => setEpochs(Math.max(6, Math.min(30, Number(e.target.value) || 16)))} className="lab-select" style={{ width: '52px', marginLeft: '6px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Seed:
            <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} className="lab-select" style={{ width: '56px', marginLeft: '6px' }} />
          </label>
          <button className="lab-btn-primary" onClick={handleRun} disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
            {busy ? 'Simulating Noise…' : 'Run Noisy QML'}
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
        <MetricKpiCard label="Noiseless Test Acc" value={`${ideal?.test_acc ?? 0}%`} subtext={`Mean |⟨Z⟩| = ${ideal?.mean_abs_z ?? '—'}`} highlight="cyan" />
        <MetricKpiCard label="Noisy Trainable β Acc" value={`${learn?.test_acc ?? 0}%`} subtext={`β=${learn?.final_beta ?? '—'} · |⟨Z⟩|=${learn?.mean_abs_z ?? '—'}`} highlight="emerald" />
        <MetricKpiCard label="Classical Logistic Baseline" value={`${clsM?.test_acc ?? 0}%`} subtext={`Split ${res?.train_n}/${res?.test_n}`} highlight="amber" />
        <MetricKpiCard label="Runtime" value={`${res?.runtime_ms ?? 0} ms`} subtext={`${res?.noc} MC trajs · p=${res?.p_noise}`} highlight="cyan" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <LossCurvesSvg models={models} />
        <BetaTrajectorySvg models={models} />
      </div>

      <div className="lab-card" style={{ padding: '12px 14px', overflowX: 'auto' }}>
        <table className="lab-table" style={{ fontSize: '0.68rem' }}>
          <thead>
            <tr><th>Model</th><th>Train Acc</th><th>Test Acc</th><th>Final BCE</th><th>Final β</th><th>Mean |⟨Z⟩|</th><th>Time (ms)</th></tr>
          </thead>
          <tbody>
            {models.map((m) => (
              <tr key={m.key}>
                <td style={{ fontWeight: 600, color: m.family === 'classical' ? '#fbbf24' : '#e2e8f0' }}>{m.name}</td>
                <td style={{ fontFamily: 'monospace' }}>{m.train_acc}%</td>
                <td style={{ fontFamily: 'monospace', fontWeight: 700, color: m.family === 'classical' ? '#fbbf24' : '#34d399' }}>{m.test_acc}%</td>
                <td style={{ fontFamily: 'monospace' }}>{m.final_loss ?? '—'}</td>
                <td style={{ fontFamily: 'monospace' }}>{m.final_beta ?? '—'}</td>
                <td style={{ fontFamily: 'monospace' }}>{m.mean_abs_z ?? '—'}</td>
                <td style={{ fontFamily: 'monospace' }}>{m.runtime_ms}</td>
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
