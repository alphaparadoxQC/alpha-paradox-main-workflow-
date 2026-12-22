import React, { useState } from 'react';
import { runQcnnStripesLab } from '../../../quantum-engine/labs/qiskit-ml-engine';
import { runBackendQiskitMl } from '../../../quantum-engine/labs/dataset-registry';
import { ConfusionMatrixCard } from '../common/OutputChartPack';
import MetricKpiCard from '../common/MetricKpiCard';

const DEFAULT_CUSTOM_2X4 = [1, 1, 0, 0, 0, 0, 0, 0]; // Horizontal top bar

export default function QiskitQcnnTab() {
  const [numImages, setNumImages] = useState(50);
  const [maxIter, setMaxIter] = useState(60);
  const [usePretrainedInit, setUsePretrainedInit] = useState(true);
  const [customPixels, setCustomPixels] = useState(DEFAULT_CUSTOM_2X4);
  const [busy, setBusy] = useState(false);

  const customAngles = customPixels.map(p => (p ? Math.PI / 2 : 0.08));
  const [res, setRes] = useState(() =>
    runQcnnStripesLab({ numImages: 50, maxIter: 60, usePretrainedInit: true, customImage: customAngles })
  );
  const [status, setStatus] = useState(
    'Browser QCNN simulator active. Click any 2×4 pixel below or click "Train 8-Qubit QCNN (Python EstimatorQNN)" to run on FastAPI.'
  );

  const handleTogglePixel = (idx) => {
    const next = customPixels.map((v, i) => (i === idx ? (v ? 0 : 1) : v));
    setCustomPixels(next);
    const nextAngles = next.map(p => (p ? Math.PI / 2 : 0.08));
    setRes(runQcnnStripesLab({ numImages, maxIter, usePretrainedInit, customImage: nextAngles }));
  };

  const applyPreset = (vals) => {
    setCustomPixels(vals);
    const nextAngles = vals.map(p => (p ? Math.PI / 2 : 0.08));
    setRes(runQcnnStripesLab({ numImages, maxIter, usePretrainedInit, customImage: nextAngles }));
  };

  const handleRunPython = async () => {
    setBusy(true);
    try {
      const out = await runBackendQiskitMl('qcnn', {
        num_images: numImages,
        max_iter: maxIter,
        use_pretrained_init: usePretrainedInit,
        custom_image: customAngles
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
          </div>
          <button type="button" className="lab-action-btn primary" onClick={handleRunPython} disabled={busy} style={{ fontSize: '0.72rem', padding: '6px 12px' }}>
            {busy ? 'Training 8Q QCNN...' : 'Train 8-Qubit QCNN (Python EstimatorQNN)'}
          </button>
        </div>
        <div style={{ fontSize: '0.68rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>{status}</div>
      </div>

      <div className="lab-kpi-grid">
        <MetricKpiCard label="QCNN Test Accuracy" value={`${qData.test_acc ?? 0}%`} subtext={`Train: ${qData.train_acc ?? 0}% · 8Q→4Q→2Q→1Q`} highlight="emerald" />
        <MetricKpiCard label="Classical SVC Test Acc" value={`${cData.test_acc ?? 0}%`} subtext={`Train: ${cData.train_acc ?? 0}% · RBF Baseline`} highlight="cyan" />
        <MetricKpiCard label="Trainable Parameters" value={`${res.num_params ?? 63} θ`} subtext={`Gate CX: ${qData.gate_counts?.cx ?? 42} · Ops: ${Object.keys(qData.gate_counts || {}).length}`} highlight="neutral" />
        <MetricKpiCard label="Training Time" value={`${((qData.runtime_ms ?? 0) / 1000).toFixed(2)} s`} subtext={`Classical SVC: ${cData.runtime_ms ?? 0} ms`} highlight="amber" />
      </div>

      {/* Interactive 2x4 Pixel Grid + Architecture Stages */}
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
                    background: on ? '#38bdf8' : '#111827',
                    color: on ? '#070709' : '#94a3b8',
                    fontFamily: 'monospace',
                    fontSize: '0.68rem',
                    fontWeight: '700',
                    cursor: 'pointer'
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
                Click any pixel (`q0..q7`) to encode π/2 vs noise and evaluate live.
              </span>
            </div>
          </div>

          {/* 8Q -> 4Q -> 2Q -> 1Q Stage Breakdown */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '4px' }}>
            {(res.hierarchy || []).map((st, idx) => (
              <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.66rem', background: '#070709', padding: '5px 8px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ fontWeight: '700', color: '#c084fc' }}>{st.stage} ({st.qubits}Q)</span>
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
            const w = 380;
            const h = 160;
            const pad = 28;
            const vals = hist.map(d => d.cost);
            const yMin = Math.min(...vals);
            const yMax = Math.max(yMin + 0.05, ...vals);
            const xAt = (i) => pad + (i / Math.max(1, hist.length - 1)) * (w - 2 * pad);
            const yAt = (v) => h - pad - ((v - yMin) / (yMax - yMin)) * (h - 2 * pad);
            const pD = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.cost)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={pad} y={10} width={w - 2 * pad} height={h - pad - 10} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                <path d={pD} fill="none" stroke="#10b981" strokeWidth="2.1" />
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">
                  {`Iteration 1 → ${hist.length} (Final MSE Cost: ${qData.final_cost})`}
                </text>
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

      {/* Test Sample Showcase Grid (matching Cell 55) */}
      <div className="lab-card" style={{ padding: '12px 14px' }}>
        <div className="lab-card-header">
          <span className="lab-card-title">Held-Out 2×4 Test Images &amp; QCNN Predictions</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginTop: '8px' }}>
          {(res.test_samples || []).map((s) => (
            <div key={s.id} style={{ background: '#070709', border: `1px solid ${s.correct ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.45)'}`, borderRadius: '6px', padding: '8px', textAlign: 'center' }}>
              <div style={{ display: 'inline-grid', gridTemplateColumns: 'repeat(4, 24px)', gap: '3px', marginBottom: '6px' }}>
                {s.pixels_2x4.flat().map((val, k) => {
                  const b = Math.round(Math.min(1, Math.max(0, val)) * 255);
                  return <div key={k} style={{ width: '24px', height: '24px', borderRadius: '3px', background: `rgb(${b},${b},${b})`, border: '1px solid rgba(255,255,255,0.12)' }} />;
                })}
              </div>
              <div style={{ fontSize: '0.64rem', color: s.correct ? '#34d399' : '#f87171', fontWeight: '600' }}>{s.qcnn_name}</div>
              <div style={{ fontSize: '0.58rem', color: 'var(--lab-text-muted)' }}>True: {s.true_name}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
