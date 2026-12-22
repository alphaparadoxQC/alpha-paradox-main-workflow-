import React, { useState } from 'react';
import { runTorchConnectorLab } from '../../../quantum-engine/labs/qiskit-ml-engine';
import { runBackendQiskitMl } from '../../../quantum-engine/labs/dataset-registry';
import { ConfusionMatrixCard } from '../common/OutputChartPack';
import MetricKpiCard from '../common/MetricKpiCard';

export default function QiskitTorchConnectorTab() {
  const [track, setTrack] = useState('classification');
  const [optimizerName, setOptimizerName] = useState('adam');
  const [epochs, setEpochs] = useState(12);
  const [lr, setLr] = useState(0.08);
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
        lr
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

  const curve = res.loss_curve || [];
  const reg = res.regression_curve || [];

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
                <option value="hybrid_conv">C. 14×14 Digits (Conv2d + TorchConnector 2Q)</option>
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
          <button type="button" className="lab-action-btn primary" onClick={handleRun} disabled={busy} style={{ fontSize: '0.72rem', padding: '6px 12px' }}>
            {busy ? 'Running PyTorch + QNN...' : 'Train PyTorch + TorchConnector'}
          </button>
        </div>
        <div style={{ fontSize: '0.68rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>{status}</div>
      </div>

      <div className="lab-kpi-grid">
        <MetricKpiCard label={res.hybrid_metric_label || 'Hybrid TorchConnector'} value={res.hybrid_primary || '-'} subtext={res.hybrid_secondary || ''} highlight="emerald" />
        <MetricKpiCard label="Classical PyTorch Only" value={res.classical_primary || '-'} subtext={res.classical_secondary || ''} highlight="cyan" />
        <MetricKpiCard label="Autograd Bridge" value="input_gradients=True" subtext={`Optimizer: ${res.optimizer?.toUpperCase() || 'ADAM'} · ${res.epochs} epochs`} highlight="neutral" />
        <MetricKpiCard label="Runtime" value={`${res.runtime_ms ?? 0} ms`} subtext={`Backend: ${res.backend}`} highlight="amber" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem' }}>
        {/* Left: Hybrid vs Classical Training Loss Curve */}
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">PyTorch Training Convergence: Hybrid QNN (Purple) vs. Classical MLP/CNN (Cyan)</span>
          </div>
          {(() => {
            if (curve.length === 0) return null;
            const w = 380;
            const h = 210;
            const pad = 30;
            const allV = curve.flatMap(d => [d.hybrid_loss, d.classical_loss]);
            const minV = Math.min(...allV);
            const maxV = Math.max(minV + 0.05, ...allV);
            const xAt = (i) => pad + (i / Math.max(1, curve.length - 1)) * (w - 2 * pad);
            const yAt = (v) => h - pad - ((v - minV) / (maxV - minV)) * (h - 2 * pad);
            const pH = curve.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.hybrid_loss)}`).join(' ');
            const pC = curve.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.classical_loss)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={pad} y={12} width={w - 2 * pad} height={h - pad - 12} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                <path d={pC} fill="none" stroke="#38bdf8" strokeDasharray="4,3" strokeWidth="1.9" />
                <path d={pH} fill="none" stroke="#c084fc" strokeWidth="2.3" />
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">
                  {`Epochs (1 → ${curve.length}) · Purple=Hybrid TorchConnector, Cyan=Classical PyTorch`}
                </text>
              </svg>
            );
          })()}
        </div>

        {/* Right: Track-specific output */}
        {reg.length > 0 ? (
          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">sin(πx) Curve Fit: Hybrid EstimatorQNN (Green) vs. Target (Dashed)</span>
            </div>
            {(() => {
              const w = 380;
              const h = 210;
              const pad = 30;
              const xAt = (x) => pad + ((x + 1) / 2) * (w - 2 * pad);
              const yAt = (y) => h - pad - ((Math.max(-1.3, Math.min(1.3, y)) + 1.3) / 2.6) * (h - 2 * pad);
              const pT = reg.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(d.x)} ${yAt(d.y_true)}`).join(' ');
              const pH = reg.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(d.x)} ${yAt(d.y_hybrid)}`).join(' ');
              return (
                <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                  <rect x={pad} y={12} width={w - 2 * pad} height={h - pad - 12} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                  <path d={pT} fill="none" stroke="#94a3b8" strokeDasharray="4,3" strokeWidth="1.6" />
                  <path d={pH} fill="none" stroke="#10b981" strokeWidth="2.3" />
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
            <span className="lab-card-title">Hybrid Conv2d + TorchConnector Held-Out 14×14 Digit Predictions (0 vs 1)</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '10px', marginTop: '8px' }}>
            {res.digit_samples.map((d) => (
              <div key={d.id} style={{ background: '#070709', border: `1px solid ${d.correct ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.45)'}`, borderRadius: '6px', padding: '8px', textAlign: 'center' }}>
                <div style={{ display: 'inline-grid', gridTemplateColumns: 'repeat(14, 5px)', gap: '1px', marginBottom: '6px' }}>
                  {d.pixels_14x14.flat().map((v, k) => {
                    const b = Math.round(Math.min(1, Math.max(0, v)) * 255);
                    return <div key={k} style={{ width: '5px', height: '5px', background: `rgb(${b},${b},${b})` }} />;
                  })}
                </div>
                <div style={{ fontSize: '0.64rem', fontWeight: '700', color: d.correct ? '#34d399' : '#f87171' }}>
                  Pred: Digit {d.hybrid_pred}
                </div>
                <div style={{ fontSize: '0.58rem', color: 'var(--lab-text-muted)' }}>True: Digit {d.true_label}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
