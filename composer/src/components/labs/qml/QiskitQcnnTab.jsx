import React, { useState } from 'react';
import { runQcnnStripesLab } from '../../../quantum-engine/labs/qiskit-ml-engine';
import { runBackendQiskitMl } from '../../../quantum-engine/labs/dataset-registry';
import { ConfusionMatrixCard } from '../common/OutputChartPack';
import MetricKpiCard from '../common/MetricKpiCard';

const DEFAULT_CUSTOM_2X4 = [1, 1, 0, 0, 0, 0, 0, 0];

// Matplotlib viridis approximation for 2x4 QCNN stripe heatmaps
function viridisRgb(t) {
  const stops = [
    [0.0, [68, 1, 84]],
    [0.25, [59, 82, 139]],
    [0.5, [33, 145, 140]],
    [0.75, [94, 201, 98]],
    [1.0, [253, 231, 37]],
  ];
  const x = Math.max(0, Math.min(1, t));
  for (let i = 0; i < stops.length - 1; i++) {
    const [a, ca] = stops[i];
    const [b, cb] = stops[i + 1];
    if (x >= a && x <= b) {
      const u = (x - a) / (b - a);
      return `rgb(${Math.round(ca[0] + (cb[0] - ca[0]) * u)},${Math.round(ca[1] + (cb[1] - ca[1]) * u)},${Math.round(ca[2] + (cb[2] - ca[2]) * u)})`;
    }
  }
  return 'rgb(253,231,37)';
}

function pixelColor(val, cmap) {
  const v = Math.min(1, Math.max(0, val));
  if (cmap === 'viridis') return viridisRgb(v);
  const b = Math.round(v * 255);
  return `rgb(${b},${b},${b})`;
}

export default function QiskitQcnnTab() {
  const [numImages, setNumImages] = useState(50);
  const [maxIter, setMaxIter] = useState(60);
  const [usePretrainedInit, setUsePretrainedInit] = useState(true);
  const [cmap, setCmap] = useState('viridis');
  const [customPixels, setCustomPixels] = useState(DEFAULT_CUSTOM_2X4);
  const [busy, setBusy] = useState(false);

  const customAngles = customPixels.map((p) => (p ? Math.PI / 2 : 0.08));
  const [res, setRes] = useState(() =>
    runQcnnStripesLab({ numImages: 50, maxIter: 60, usePretrainedInit: true, customImage: customAngles })
  );
  const [status, setStatus] = useState(
    'Browser QCNN simulator active. Click any 2×4 pixel below or click "Train 8-Qubit QCNN (Python EstimatorQNN)" to run on FastAPI.'
  );

  const handleTogglePixel = (idx) => {
    const next = customPixels.map((v, i) => (i === idx ? (v ? 0 : 1) : v));
    setCustomPixels(next);
    const nextAngles = next.map((p) => (p ? Math.PI / 2 : 0.08));
    setRes(runQcnnStripesLab({ numImages, maxIter, usePretrainedInit, customImage: nextAngles }));
  };

  const applyPreset = (vals) => {
    setCustomPixels(vals);
    const nextAngles = vals.map((p) => (p ? Math.PI / 2 : 0.08));
    setRes(runQcnnStripesLab({ numImages, maxIter, usePretrainedInit, customImage: nextAngles }));
  };

  const handleRunPython = async () => {
    setBusy(true);
    try {
      const out = await runBackendQiskitMl('qcnn', {
        num_images: numImages,
        max_iter: maxIter,
        use_pretrained_init: usePretrainedInit,
        custom_image: customAngles,
      });
      setRes(out);
      setStatus(`Python Backend [${out.backend}] completed in ${out.total_runtime_ms} ms (${out.n_train} train / ${out.n_test} test).`);
    } catch (err) {
      const fb = runQcnnStripesLab({ numImages, maxIter, usePretrainedInit, customImage: customAngles });
      setRes(fb);
      setStatus(`Backend unavailable (${err.message}) — running browser QCNN simulator (${fb.total_runtime_ms} ms).`);
    } finally {
      setBusy(false);
    }
  };

  const cData = res.classical || {};
  const qData = res.quantum || {};
  const hist = qData.objective_history || [];

  const trainSamples =
    res.train_samples ||
    [
      { id: 0, label_name: 'Vertical Line', pixels_2x4: [[0.4, 1.0, 0.2, 0.25], [0.2, 1.0, 0.25, 0.05]] },
      { id: 1, label_name: 'Horizontal Line', pixels_2x4: [[0.05, 0.22, 0.22, 0.38], [0.48, 0.35, 1.0, 1.0]] },
      { id: 2, label_name: 'Vertical Line', pixels_2x4: [[1.0, 0.45, 0.2, 0.3], [1.0, 0.22, 0.12, 0.05]] },
      { id: 3, label_name: 'Horizontal Line', pixels_2x4: [[1.0, 1.0, 0.15, 0.22], [0.18, 0.42, 0.15, 0.05]] },
    ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              2×4 Dataset Size: <b>{numImages}</b>
              <input type="range" min="30" max="80" step="10" value={numImages} onChange={(e) => setNumImages(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              COBYLA MaxIter: <b>{maxIter}</b>
              <input type="range" min="20" max="200" step="10" value={maxIter} onChange={(e) => setMaxIter(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <input type="checkbox" checked={usePretrainedInit} onChange={(e) => setUsePretrainedInit(e.target.checked)} />
              Notebook Initial Weights (63 params)
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)' }}>Colormap:</span>
              <button type="button" className={`lab-toggle-btn ${cmap === 'viridis' ? 'active' : ''}`} style={{ fontSize: '0.62rem', padding: '2px 7px' }} onClick={() => setCmap('viridis')}>Viridis</button>
              <button type="button" className={`lab-toggle-btn ${cmap === 'gray' ? 'active' : ''}`} style={{ fontSize: '0.62rem', padding: '2px 7px' }} onClick={() => setCmap('gray')}>Grayscale</button>
            </div>
          </div>
          <button type="button" className="lab-action-btn primary" onClick={handleRunPython} disabled={busy} style={{ fontSize: '0.72rem', padding: '6px 12px' }}>
            {busy ? 'Training 8Q QCNN...' : 'Train 8-Qubit QCNN (Python EstimatorQNN)'}
          </button>
        </div>
        <div style={{ fontSize: '0.68rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>{status}</div>
      </div>

      {/* Visual Layer-Flow Architecture Diagram (Conv -> Pool -> Conv -> Pool -> Output) */}
      <div className="lab-card" style={{ padding: '10px 14px' }}>
        <div className="lab-card-header">
          <span className="lab-card-title">QCNN Hierarchical Layer-Flow Architecture (8Q → 4Q → 2Q → 1Q)</span>
        </div>
        <svg viewBox="0 0 700 105" style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '6px', border: '1px solid var(--lab-border)', marginTop: '6px' }}>
          {[
            { x: 14, w: 96, title: 'Input', sub: '2×4 · 8Q', bg: 'rgba(56,189,248,0.14)', bd: '#38bdf8' },
            { x: 130, w: 96, title: 'Conv 1', sub: '8Q SU(4)', bg: 'rgba(99,102,241,0.18)', bd: '#818cf8' },
            { x: 246, w: 88, title: 'Pool 1', sub: '8Q → 4Q', bg: 'rgba(245,158,11,0.16)', bd: '#f59e0b' },
            { x: 354, w: 90, title: 'Conv 2', sub: '4Q SU(4)', bg: 'rgba(99,102,241,0.18)', bd: '#818cf8' },
            { x: 464, w: 88, title: 'Pool 2', sub: '4Q → 2Q', bg: 'rgba(245,158,11,0.16)', bd: '#f59e0b' },
            { x: 572, w: 112, title: 'Conv3+Pool3', sub: '2Q→1Q ⟨Z⟩', bg: 'rgba(16,185,129,0.18)', bd: '#10b981' },
          ].map((b, i, arr) => (
            <g key={b.title}>
              <rect x={b.x} y={18} width={b.w} height={68} rx="6" fill={b.bg} stroke={b.bd} strokeWidth="1.5" />
              <text x={b.x + b.w / 2} y={48} fill="#f8fafc" fontSize="10.5" fontWeight="700" textAnchor="middle">{b.title}</text>
              <text x={b.x + b.w / 2} y={66} fill="#cbd5e1" fontSize="8.5" textAnchor="middle" fontFamily="monospace">{b.sub}</text>
              {i < arr.length - 1 && (
                <path d={`M ${b.x + b.w + 2} 52 L ${arr[i + 1].x - 3} 52`} stroke="#94a3b8" strokeWidth="1.6" markerEnd="url(#qcnnArrow)" />
              )}
            </g>
          ))}
          <defs>
            <marker id="qcnnArrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#94a3b8" />
            </marker>
          </defs>
        </svg>
      </div>

      <div className="lab-kpi-grid">
        <MetricKpiCard label="QCNN Test Accuracy" value={`${qData.test_acc ?? 0}%`} subtext={`Train: ${qData.train_acc ?? 0}% · 8Q→4Q→2Q→1Q`} highlight="emerald" />
        <MetricKpiCard label="Classical SVC Test Acc" value={`${cData.test_acc ?? 0}%`} subtext={`Train: ${cData.train_acc ?? 0}% · RBF Baseline`} highlight="cyan" />
        <MetricKpiCard label="Trainable Parameters" value={`${res.num_params ?? 63} θ`} subtext={`Gate CX: ${qData.gate_counts?.cx ?? 42} · Ops: ${Object.keys(qData.gate_counts || {}).length}`} highlight="neutral" />
        <MetricKpiCard label="Training Time" value={`${((qData.runtime_ms ?? 0) / 1000).toFixed(2)} s`} subtext={`Classical SVC: ${cData.runtime_ms ?? 0} ms`} highlight="amber" />
      </div>

      {/* 2x2 Pre-Training Sample Batch Gallery */}
      <div className="lab-card" style={{ padding: '12px 14px' }}>
        <div className="lab-card-header">
          <span className="lab-card-title">2×2 Pre-Training Sample Batch Gallery ({cmap === 'viridis' ? 'Viridis' : 'Grayscale'})</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: '10px', marginTop: '8px' }}>
          {trainSamples.slice(0, 4).map((s) => (
            <div key={s.id} style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '8px', textAlign: 'center' }}>
              <div style={{ display: 'inline-grid', gridTemplateColumns: 'repeat(4, 28px)', gap: '1px', marginBottom: '5px', border: '1px solid rgba(255,255,255,0.2)' }}>
                {s.pixels_2x4.flat().map((val, k) => (
                  <div key={k} style={{ width: '28px', height: '28px', background: pixelColor(val, cmap) }} />
                ))}
              </div>
              <div style={{ fontSize: '0.62rem', color: '#cbd5e1', fontFamily: 'monospace' }}>{s.label_name}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive 2x4 Pixel Grid + Polished COBYLA Chart */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <div className="lab-card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="lab-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="lab-card-title" style={{ color: '#38bdf8' }}>Interactive 2×4 Quantum Image Tester</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button type="button" className="lab-toggle-btn" style={{ fontSize: '0.62rem', padding: '2px 7px' }} onClick={() => applyPreset([1, 1, 0, 0, 0, 0, 0, 0])}>
                Horiz Preset
              </button>
              <button type="button" className="lab-toggle-btn" style={{ fontSize: '0.62rem', padding: '2px 7px' }} onClick={() => applyPreset([0, 1, 0, 0, 0, 1, 0, 0])}>
                Vert Preset
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '18px', flexWrap: 'wrap' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 42px)', gap: '5px', background: '#070709', padding: '10px', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
              {customPixels.map((on, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleTogglePixel(i)}
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '4px',
                    border: '1px solid rgba(255,255,255,0.2)',
                    background: on ? pixelColor(1, cmap) : pixelColor(0.08, cmap),
                    color: on ? '#070709' : '#e2e8f0',
                    fontFamily: 'monospace',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {`q${i}`}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.72rem' }}>
              <div>
                <span style={{ color: 'var(--lab-text-secondary)' }}>QCNN Prediction: </span>
                <b style={{ color: res.custom_result?.qcnn_pred === 1 ? '#10b981' : '#f59e0b' }}>
                  {res.custom_result?.qcnn_name || 'N/A'}
                </b>
              </div>
              <div>
                <span style={{ color: 'var(--lab-text-secondary)' }}>Classical SVC: </span>
                <b style={{ color: '#38bdf8' }}>{res.custom_result?.classical_name || 'N/A'}</b>
              </div>
              <span style={{ fontSize: '0.62rem', color: 'var(--lab-text-muted)' }}>
                Click any pixel (<code>q0..q7</code>) to encode π/2 vs noise and evaluate live.
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '4px' }}>
            {(res.hierarchy || []).map((st, idx) => (
              <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.66rem', background: '#070709', padding: '5px 8px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ fontWeight: 700, color: '#c084fc' }}>{st.stage} ({st.qubits}Q)</span>
                <span style={{ color: 'var(--lab-text-secondary)' }}>{st.detail}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lab-card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="lab-card-header">
            <span className="lab-card-title">COBYLA Objective Value Against Iteration</span>
          </div>
          {(() => {
            if (hist.length === 0) return null;
            const w = 400, h = 190, padL = 44, padR = 14, padT = 14, padB = 30;
            const vals = hist.map((d) => d.cost);
            const yMin = Math.min(...vals);
            const yMax = Math.max(yMin + 0.05, ...vals);
            const xAt = (i) => padL + (i / Math.max(1, hist.length - 1)) * (w - padL - padR);
            const yAt = (v) => h - padB - ((v - yMin) / (yMax - yMin)) * (h - padT - padB);
            const pD = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.cost)}`).join(' ');
            const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + t * (yMax - yMin));
            const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * Math.max(0, hist.length - 1)));
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={padL} y={padT} width={w - padL - padR} height={h - padT - padB} fill="#0c0e13" stroke="rgba(255,255,255,0.16)" />
                {yTicks.map((tv, i) => (
                  <g key={i}>
                    <line x1={padL} y1={yAt(tv)} x2={w - padR} y2={yAt(tv)} stroke="rgba(148,163,184,0.14)" strokeDasharray="3,3" />
                    <text x={padL - 5} y={yAt(tv) + 3} fill="#94a3b8" fontSize="7.2" textAnchor="end" fontFamily="monospace">{tv.toFixed(2)}</text>
                  </g>
                ))}
                {xTicks.map((idx, i) => (
                  <g key={i}>
                    <line x1={xAt(idx)} y1={padT} x2={xAt(idx)} y2={h - padB} stroke="rgba(148,163,184,0.08)" />
                    <text x={xAt(idx)} y={h - padB + 11} fill="#94a3b8" fontSize="7.2" textAnchor="middle" fontFamily="monospace">{hist[idx]?.iter ?? idx + 1}</text>
                  </g>
                ))}
                <path d={pD} fill="none" stroke="#38bdf8" strokeWidth="2.1" />
                <text x={(padL + w - padR) / 2} y={h - 6} fill="#94a3b8" fontSize="8.2" textAnchor="middle">{`Iteration (1 → ${hist.length}) · Final MSE: ${qData.final_cost}`}</text>
                <text x={11} y={(padT + h - padB) / 2} fill="#94a3b8" fontSize="7.6" textAnchor="middle" transform={`rotate(-90 11 ${(padT + h - padB) / 2})`}>Objective</text>
              </svg>
            );
          })()}

          <ConfusionMatrixCard
            matrix={qData.confusion_matrix || []}
            labels={['Horizontal (-1)', 'Vertical (+1)']}
            title="QCNN Test Set Confusion Matrix"
          />
        </div>
      </div>

      {/* Held-Out Test Sample Grid */}
      <div className="lab-card" style={{ padding: '12px 14px' }}>
        <div className="lab-card-header">
          <span className="lab-card-title">Held-Out 2×4 Test Images &amp; QCNN Predictions</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px', marginTop: '8px' }}>
          {(res.test_samples || []).map((s) => (
            <div key={s.id} style={{ background: '#070709', border: `1px solid ${s.correct ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.45)'}`, borderRadius: '6px', padding: '8px', textAlign: 'center' }}>
              <div style={{ display: 'inline-grid', gridTemplateColumns: 'repeat(4, 24px)', gap: '1px', marginBottom: '6px', border: '1px solid rgba(255,255,255,0.16)' }}>
                {s.pixels_2x4.flat().map((val, k) => (
                  <div key={k} style={{ width: '24px', height: '24px', background: pixelColor(val, cmap) }} />
                ))}
              </div>
              <div style={{ fontSize: '0.62rem', color: s.correct ? '#34d399' : '#f87171', fontWeight: 600 }}>
                {`The QCNN predicts: ${s.qcnn_name}`}
              </div>
              <div style={{ fontSize: '0.58rem', color: 'var(--lab-text-muted)' }}>True: {s.true_name}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
