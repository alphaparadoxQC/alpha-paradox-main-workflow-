import React, { useRef, useState } from 'react';
import { runTorchConnectorLab } from '../../../quantum-engine/labs/qiskit-ml-engine';
import { runBackendQiskitMl } from '../../../quantum-engine/labs/dataset-registry';
import { ConfusionMatrixCard } from '../common/OutputChartPack';
import MetricKpiCard from '../common/MetricKpiCard';

// Convert an uploaded PNG/JPG image into a normalized 28x28 grayscale matrix in the browser
function readImageTo28x28(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 28;
        canvas.height = 28;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, 28, 28);
        ctx.drawImage(img, 0, 0, 28, 28);
        const { data } = ctx.getImageData(0, 0, 28, 28);
        const grid = [];
        for (let r = 0; r < 28; r++) {
          const row = [];
          for (let c = 0; c < 28; c++) {
            const idx = (r * 28 + c) * 4;
            const lum = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
            row.push(Number(lum.toFixed(3)));
          }
          grid.push(row);
        }
        resolve(grid);
      };
      img.onerror = () => reject(new Error('Could not decode image file.'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function DigitGrid({ grid, cellPx = 5 }) {
  const cols = grid[0]?.length || 14;
  return (
    <div style={{ display: 'inline-grid', gridTemplateColumns: `repeat(${cols}, ${cellPx}px)`, gap: '1px' }}>
      {grid.flat().map((v, k) => {
        const b = Math.round(Math.min(1, Math.max(0, v)) * 255);
        return <div key={k} style={{ width: `${cellPx}px`, height: `${cellPx}px`, background: `rgb(${b},${b},${b})` }} />;
      })}
    </div>
  );
}

export default function QiskitTorchConnectorTab() {
  const uploadRef = useRef(null);
  const [track, setTrack] = useState('classification');
  const [optimizerName, setOptimizerName] = useState('adam');
  const [epochs, setEpochs] = useState(12);
  const [lr, setLr] = useState(0.08);
  const [uploadedDigits, setUploadedDigits] = useState([]);
  const [busy, setBusy] = useState(false);

  const [res, setRes] = useState(() =>
    runTorchConnectorLab({ track: 'classification', optimizerName: 'adam', epochs: 12, lr: 0.08 })
  );
  const [status, setStatus] = useState(
    'Browser hybrid simulator shown. Click "Train PyTorch + TorchConnector" to run exact PyTorch autograd through EstimatorQNN on FastAPI.'
  );

  const handleRun = async () => {
    setBusy(true);
    try {
      const out = await runBackendQiskitMl('torch-connector', {
        track,
        optimizer_name: optimizerName,
        epochs,
        lr,
      });
      setRes(out);
      setStatus(`Python Backend [${out.backend}] (${out.track}) completed in ${out.runtime_ms} ms.`);
    } catch (err) {
      const fb = runTorchConnectorLab({ track, optimizerName, epochs, lr });
      setRes(fb);
      setStatus(`Backend unavailable (${err.message}) — running browser hybrid gradient simulator (${fb.runtime_ms} ms).`);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadDigits = async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 6);
    if (!files.length) return;
    const loaded = [];
    for (const f of files) {
      try {
        if (f.name.toLowerCase().endsWith('.npz')) {
          loaded.push({ name: f.name, isNpz: true, label: f.name.includes('1') ? 1 : 0, pixels_28x28: null });
        } else {
          const grid = await readImageTo28x28(f);
          loaded.push({ name: f.name, label: f.name.includes('1') ? 1 : 0, pixels_28x28: grid });
        }
      } catch (err) {
        setStatus(`Image import note (${f.name}): ${err.message}`);
      }
    }
    if (loaded.length) {
      setUploadedDigits(loaded);
      setStatus(`Loaded ${loaded.length} local 28×28 MNIST-compatible sample(s) for pre-training batch preview.`);
    }
  };

  const curve = res.loss_curve || [];
  const reg = res.regression_curve || [];
  const batchPreview =
    uploadedDigits.length > 0
      ? uploadedDigits
      : (res.digit_samples || []).slice(0, 6).map((d) => ({
          name: `sample_${d.id}`,
          label: d.true_label,
          pixels_14x14: d.pixels_14x14,
        }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Hybrid Track:
              <select className="lab-select" value={track} onChange={(e) => setTrack(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="classification">A. 2D Moons (Linear + TorchConnector 2Q)</option>
                <option value="regression">B. 1D sin(πx) (1Q EstimatorQNN + LBFGS/Adam)</option>
                <option value="hybrid_conv">C. 14×14 / 28×28 Digits (Conv2d + TorchConnector 2Q)</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              PyTorch Optimizer:
              <select className="lab-select" value={optimizerName} onChange={(e) => setOptimizerName(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="adam">Adam</option>
                <option value="sgd">SGD</option>
                <option value="lbfgs">L-BFGS (Track B)</option>
              </select>
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Epochs: <b>{epochs}</b>
              <input type="range" min="6" max="20" step="2" value={epochs} onChange={(e) => setEpochs(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              LR: <b>{lr}</b>
              <input type="range" min="0.01" max="0.25" step="0.01" value={lr} onChange={(e) => setLr(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
            </label>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="lab-toggle-btn" onClick={() => uploadRef.current?.click()} style={{ fontSize: '0.68rem', padding: '5px 10px' }}>
              Upload 28×28 PNG/NPZ
            </button>
            <input ref={uploadRef} type="file" accept=".png,.jpg,.jpeg,.npz" multiple style={{ display: 'none' }} onChange={handleUploadDigits} />
            <button type="button" className="lab-action-btn primary" onClick={handleRun} disabled={busy} style={{ fontSize: '0.72rem', padding: '6px 12px' }}>
              {busy ? 'Running PyTorch + QNN...' : 'Train PyTorch + TorchConnector'}
            </button>
          </div>
        </div>
        <div style={{ fontSize: '0.68rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>{status}</div>
      </div>

      {/* Pre-Training DataLoader Batch Preview Strip (Tutorial 05 cell [17]) */}
      {batchPreview.length > 0 && (
        <div className="lab-card" style={{ padding: '10px 14px' }}>
          <div className="lab-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
            <span className="lab-card-title">
              DataLoader Pre-Training Batch Preview ({uploadedDigits.length > 0 ? 'Uploaded 28×28 MNIST' : 'Offline Synthetic 14×14 Fallback'})
            </span>
            {uploadedDigits.length > 0 && (
              <button type="button" className="lab-toggle-btn" style={{ fontSize: '0.62rem', padding: '2px 7px' }} onClick={() => setUploadedDigits([])}>
                Clear Uploads
              </button>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))', gap: '8px', marginTop: '8px' }}>
            {batchPreview.map((s, idx) => (
              <div key={idx} style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '8px', textAlign: 'center' }}>
                <div style={{ fontSize: '0.64rem', fontWeight: 600, color: '#e2e8f0', marginBottom: '5px' }}>
                  {`Labeled: ${s.label}`}
                </div>
                {s.pixels_28x28 ? (
                  <DigitGrid grid={s.pixels_28x28} cellPx={3} />
                ) : s.pixels_14x14 ? (
                  <DigitGrid grid={s.pixels_14x14} cellPx={5} />
                ) : (
                  <div style={{ fontSize: '0.6rem', color: '#94a3b8', padding: '16px 4px', fontFamily: 'monospace' }}>NPZ Archive</div>
                )}
                <div style={{ fontSize: '0.56rem', color: 'var(--lab-text-muted)', marginTop: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {s.name}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="lab-kpi-grid">
        <MetricKpiCard label={res.hybrid_metric_label || 'Hybrid TorchConnector'} value={res.hybrid_primary || '-'} subtext={res.hybrid_secondary || ''} highlight="emerald" />
        <MetricKpiCard label="Classical PyTorch Only" value={res.classical_primary || '-'} subtext={res.classical_secondary || ''} highlight="cyan" />
        <MetricKpiCard label="Autograd Bridge" value="input_gradients=True" subtext={`Optimizer: ${res.optimizer?.toUpperCase() || 'ADAM'} · ${res.epochs} epochs`} highlight="neutral" />
        <MetricKpiCard label="Runtime" value={`${res.runtime_ms ?? 0} ms`} subtext={`Backend: ${res.backend}`} highlight="amber" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">PyTorch Training Convergence: Hybrid QNN vs. Classical</span>
          </div>
          {(() => {
            if (curve.length === 0) return null;
            const w = 400, h = 215, padL = 42, padR = 16, padT = 16, padB = 30;
            const allV = curve.flatMap((d) => [d.hybrid_loss, d.classical_loss]);
            const minV = Math.min(...allV);
            const maxV = Math.max(minV + 0.05, ...allV);
            const xAt = (i) => padL + (i / Math.max(1, curve.length - 1)) * (w - padL - padR);
            const yAt = (v) => h - padB - ((v - minV) / (maxV - minV)) * (h - padT - padB);
            const pH = curve.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.hybrid_loss)}`).join(' ');
            const pC = curve.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.classical_loss)}`).join(' ');
            const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minV + t * (maxV - minV));
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={padL} y={padT} width={w - padL - padR} height={h - padT - padB} fill="#0c0e13" stroke="rgba(255,255,255,0.16)" />
                {yTicks.map((tv, i) => (
                  <g key={i}>
                    <line x1={padL} y1={yAt(tv)} x2={w - padR} y2={yAt(tv)} stroke="rgba(148,163,184,0.12)" strokeDasharray="3,3" />
                    <text x={padL - 5} y={yAt(tv) + 3} fill="#94a3b8" fontSize="7.2" textAnchor="end" fontFamily="monospace">{tv.toFixed(2)}</text>
                  </g>
                ))}
                <path d={pC} fill="none" stroke="#38bdf8" strokeDasharray="4,3" strokeWidth="1.9" />
                <path d={pH} fill="none" stroke="#c084fc" strokeWidth="2.3" />
                <text x={(padL + w - padR) / 2} y={h - 6} fill="#94a3b8" fontSize="8.2" textAnchor="middle">Epochs (Purple=Hybrid TorchConnector, Cyan=Classical)</text>
              </svg>
            );
          })()}
        </div>

        {reg.length > 0 ? (
          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">sin(πx) Curve Fit: Hybrid EstimatorQNN vs. Target</span>
            </div>
            {(() => {
              const w = 400, h = 215, padL = 40, padR = 16, padT = 16, padB = 30;
              const xAt = (x) => padL + ((x + 1) / 2) * (w - padL - padR);
              const yAt = (y) => h - padB - ((Math.max(-1.3, Math.min(1.3, y)) + 1.3) / 2.6) * (h - padT - padB);
              const pT = reg.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(d.x)} ${yAt(d.y_true)}`).join(' ');
              const pH = reg.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(d.x)} ${yAt(d.y_hybrid)}`).join(' ');
              return (
                <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                  <rect x={padL} y={padT} width={w - padL - padR} height={h - padT - padB} fill="#0c0e13" stroke="rgba(255,255,255,0.16)" />
                  <path d={pT} fill="none" stroke="#ef4444" strokeDasharray="4,3" strokeWidth="1.7" />
                  <path d={pH} fill="none" stroke="#10b981" strokeWidth="2.3" />
                  <text x={(padL + w - padR) / 2} y={h - 6} fill="#94a3b8" fontSize="8.2" textAnchor="middle">x ∈ [-1, 1] (Red=True, Green=Hybrid QNN)</text>
                </svg>
              );
            })()}
          </div>
        ) : (
          <ConfusionMatrixCard
            matrix={res.confusion_matrix || [[0, 0], [0, 0]]}
            labels={['Class 0', 'Class 1']}
            title="Hybrid TorchConnector Held-Out Confusion Matrix"
          />
        )}
      </div>

      {Array.isArray(res.digit_samples) && res.digit_samples.length > 0 && (
        <div className="lab-card" style={{ padding: '12px 14px' }}>
          <div className="lab-card-header">
            <span className="lab-card-title">Hybrid Conv2d + TorchConnector Held-Out Predictions (0 vs 1)</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '10px', marginTop: '8px' }}>
            {res.digit_samples.map((d) => (
              <div key={d.id} style={{ background: '#070709', border: `1px solid ${d.correct ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.45)'}`, borderRadius: '6px', padding: '8px', textAlign: 'center' }}>
                <DigitGrid grid={d.pixels_14x14} cellPx={5} />
                <div style={{ fontSize: '0.64rem', fontWeight: 700, color: d.correct ? '#34d399' : '#f87171', marginTop: '5px' }}>
                  {`Predicted ${d.hybrid_pred}`}
                </div>
                <div style={{ fontSize: '0.58rem', color: 'var(--lab-text-muted)' }}>True: {d.true_label}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
