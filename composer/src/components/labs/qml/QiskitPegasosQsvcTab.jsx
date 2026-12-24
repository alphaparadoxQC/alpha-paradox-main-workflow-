import React, { useState } from 'react';
import { runPegasosQsvcLab } from '../../../quantum-engine/labs/qiskit-ml-engine';
import { runBackendQiskitMl } from '../../../quantum-engine/labs/dataset-registry';
import { useResearchArtifact } from '../common/ResearchArtifactContext';
import MetricKpiCard from '../common/MetricKpiCard';

function PegasosRdBuSurface({ grid = [], points = [], xRange = [-0.2, 3.34], yRange = [-0.2, 3.34], title, accent }) {
  const w = 410;
  const h = 250;
  const padL = 36, padR = 76, padT = 16, padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const rows = grid.length;
  const cols = grid[0]?.length || 0;
  const [xMin, xMax] = xRange;
  const [yMin, yMax] = yRange;
  const xPos = (x) => padL + ((x - xMin) / Math.max(1e-6, xMax - xMin)) * plotW;
  const yPos = (y) => h - padB - ((y - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => xMin + t * (xMax - xMin));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + t * (yMax - yMin));

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: '600', color: accent }}>{title}</span>
        <span style={{ fontSize: '0.6rem', color: 'var(--lab-text-muted)' }}>RdBu Surface</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {grid.map((row, r) =>
          row.map((cls, c) => {
            const cw = plotW / Math.max(1, cols);
            const ch = plotH / Math.max(1, rows);
            return (
              <rect
                key={`${r}-${c}`}
                x={padL + c * cw}
                y={h - padB - (r + 1) * ch}
                width={cw + 0.6}
                height={ch + 0.6}
                fill={cls === 0 ? '#ef4444' : '#3b82f6'}
                fillOpacity="0.28"
              />
            );
          })
        )}
        <rect x={padL} y={padT} width={plotW} height={plotH} fill="none" stroke="rgba(255,255,255,0.2)" />
        {xTicks.map((tv, i) => (
          <text key={`x-${i}`} x={xPos(tv)} y={h - padB + 11} fill="#94a3b8" fontSize="7.2" textAnchor="middle" fontFamily="monospace">
            {tv.toFixed(1)}
          </text>
        ))}
        {yTicks.map((tv, i) => (
          <text key={`y-${i}`} x={padL - 5} y={yPos(tv) + 3} fill="#94a3b8" fontSize="7.2" textAnchor="end" fontFamily="monospace">
            {tv.toFixed(1)}
          </text>
        ))}
        {points.map((pt, i) => {
          const cx = xPos(pt.x);
          const cy = yPos(pt.y);
          const col = pt.label === 0 ? '#f87171' : '#60a5fa';
          const isTrain = pt.split === 'train';
          if (pt.label === 0) {
            return (
              <rect key={i} x={cx - 3.6} y={cy - 3.6} width={7.2} height={7.2} fill={isTrain ? '#070709' : col} stroke={col} strokeWidth="1.6">
                <title>{`Class A (${pt.split}): (${pt.x}, ${pt.y})`}</title>
              </rect>
            );
          }
          return (
            <circle key={i} cx={cx} cy={cy} r={3.8} fill={isTrain ? '#070709' : col} stroke={col} strokeWidth="1.6">
              <title>{`Class B (${pt.split}): (${pt.x}, ${pt.y})`}</title>
            </circle>
          );
        })}
        {/* Boxed 4-Item Legend */}
        <rect x={w - padR + 8} y={padT} width={64} height={72} rx="3" fill="rgba(7,7,9,0.9)" stroke="rgba(255,255,255,0.2)" />
        <rect x={w - padR + 14} y={padT + 10} width={7} height={7} fill="#070709" stroke="#f87171" strokeWidth="1.5" />
        <text x={w - padR + 26} y={padT + 16} fill="#e2e8f0" fontSize="7.5">A train</text>
        <circle cx={w - padR + 17.5} cy={padT + 30} r={3.4} fill="#070709" stroke="#60a5fa" strokeWidth="1.5" />
        <text x={w - padR + 26} y={padT + 33} fill="#e2e8f0" fontSize="7.5">B train</text>
        <rect x={w - padR + 14} y={padT + 42} width={7} height={7} fill="#f87171" stroke="#f87171" />
        <text x={w - padR + 26} y={padT + 48} fill="#e2e8f0" fontSize="7.5">A test</text>
        <circle cx={w - padR + 17.5} cy={padT + 61} r={3.4} fill="#60a5fa" />
        <text x={w - padR + 26} y={padT + 64} fill="#e2e8f0" fontSize="7.5">B test</text>
        <text x={padL + plotW / 2} y={h - 6} fill="#94a3b8" fontSize="8" textAnchor="middle">Feature x₁</text>
      </svg>
    </div>
  );
}

export default function QiskitPegasosQsvcTab() {
  const { preparedArtifact, rawInspection } = useResearchArtifact();
  const customArtifactId = preparedArtifact?.artifact_id || rawInspection?.artifact_id || null;

  const [dataset, setDataset] = useState('blobs');
  const [C, setC] = useState(1000);
  const [tau, setTau] = useState(100);
  const [zReps, setZReps] = useState(1);
  const [nSamples, setNSamples] = useState(24);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(() => runPegasosQsvcLab({ dataset: 'blobs', C: 1000, tau: 100, zReps: 1, nSamples: 24 }));
  const [status, setStatus] = useState('Browser simulation active. Click "Run PegasosQSVC (Python Qiskit)" to run ComputeUncompute FidelityKernel.');

  const handleRun = async (useCustom = false) => {
    setBusy(true);
    try {
      const out = await runBackendQiskitMl('pegasos-qsvc', {
        dataset: useCustom && customArtifactId ? 'custom' : dataset,
        artifact_id: useCustom ? customArtifactId : null,
        n_samples: nSamples,
        C,
        tau,
        z_reps: zReps
      });
      setRes(out);
      setStatus(`Python Backend [${out.backend}] completed in ${out.total_runtime_ms} ms (${out.n_train} train / ${out.n_test} test).`);
    } catch (err) {
      const fb = runPegasosQsvcLab({ dataset, nSamples, C, tau, zReps });
      setRes(fb);
      setStatus(`Backend unavailable (${err.message}) — running browser Pegasos fidelity kernel fallback (${fb.total_runtime_ms} ms).`);
    } finally {
      setBusy(false);
    }
  };

  const cData = res.classical || {};
  const qData = res.quantum || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {customArtifactId && (
        <div
          className="lab-card"
          style={{
            padding: '10px 14px',
            borderColor: 'rgba(16, 185, 129, 0.35)',
            background: 'rgba(16, 185, 129, 0.06)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap'
          }}
        >
          <span style={{ fontSize: '0.72rem', color: '#e2e8f0' }}>
            <strong style={{ color: '#34d399' }}>Custom Dataset Ready ({rawInspection?.filename || customArtifactId}):</strong>{' '}
            Run PegasosQSVC vs Classical SVC on 2D PCA binary slice.
          </span>
          <button type="button" className="lab-action-btn primary" disabled={busy} onClick={() => handleRun(true)} style={{ fontSize: '0.7rem', padding: '5px 12px' }}>
            {busy ? 'Running...' : 'Run PegasosQSVC on Uploaded CSV'}
          </button>
        </div>
      )}

      <div className="lab-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Dataset:
              <select className="lab-select" value={dataset} onChange={(e) => setDataset(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="blobs">Gaussian Blobs (2D, Tutorial 07)</option>
                <option value="moons">Two Moons (Non-Linear)</option>
                <option value="iris">Iris PCA Binary (Classes 1 vs 2)</option>
              </select>
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Samples: <b>{nSamples}</b>
              <input type="range" min="16" max="50" step="2" value={nSamples} onChange={(e) => setNSamples(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Regularization C: <b>{C}</b>
              <input type="range" min="10" max="2000" step="50" value={C} onChange={(e) => setC(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Steps τ: <b>{tau}</b>
              <input type="range" min="20" max="250" step="10" value={tau} onChange={(e) => setTau(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              ZFeatureMap Reps: <b>{zReps}</b>
              <input type="range" min="1" max="3" value={zReps} onChange={(e) => setZReps(Number(e.target.value))} style={{ marginLeft: '6px', width: '60px' }} />
            </label>
          </div>
          <button type="button" className="lab-action-btn primary" onClick={() => handleRun(false)} disabled={busy} style={{ fontSize: '0.72rem', padding: '6px 12px' }}>
            {busy ? 'Running PegasosQSVC...' : 'Run PegasosQSVC (Python Qiskit)'}
          </button>
        </div>
        <div style={{ fontSize: '0.68rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>{status}</div>
      </div>

      <div className="lab-kpi-grid">
        <MetricKpiCard label="PegasosQSVC Test Acc" value={`${qData.test_acc ?? 0}%`} subtext={`Train: ${qData.train_acc ?? 0}% · τ=${res.tau}, C=${res.C}`} highlight="emerald" />
        <MetricKpiCard label="Classical SVC Test Acc" value={`${cData.test_acc ?? 0}%`} subtext={`Train: ${cData.train_acc ?? 0}% · RBF Baseline`} highlight="cyan" />
        <MetricKpiCard label="Quantum Support Vectors" value={`${qData.support_vectors ?? 0}`} subtext={`Classical SVs: ${cData.support_vectors ?? 0}`} highlight="amber" />
        <MetricKpiCard label="Runtime (Q vs C)" value={`${qData.runtime_ms ?? 0} ms`} subtext={`Classical SVC: ${cData.runtime_ms ?? 0} ms`} highlight="neutral" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem' }}>
        <PegasosRdBuSurface
          grid={cData.decision_grid}
          points={res.points}
          xRange={res.x_range}
          yRange={res.y_range}
          title={`Classical Baseline: ${cData.model || 'SVC (RBF)'}`}
          accent="#38bdf8"
        />
        <PegasosRdBuSurface
          grid={qData.decision_grid}
          points={res.points}
          xRange={res.x_range}
          yRange={res.y_range}
          title={`Quantum Model: ${qData.model || 'PegasosQSVC'} (ZFeatureMap reps=${res.z_reps})`}
          accent="#c084fc"
        />
      </div>
    </div>
  );
}
