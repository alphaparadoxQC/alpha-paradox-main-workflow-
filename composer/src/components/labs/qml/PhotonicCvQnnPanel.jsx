import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  trainPhotonicCvQnn,
  samplePhotonicUntrainedPriors
} from '../../../quantum-engine/labs/photonic-cv-qnn';
import MetricKpiCard from '../common/MetricKpiCard';

export default function PhotonicCvQnnPanel() {
  const [numLayers, setNumLayers] = useState(4);
  const [cutoffDim, setCutoffDim] = useState(10);
  const [epochs, setEpochs] = useState(90);
  const [priorVariance, setPriorVariance] = useState(1.0);

  const [fitRes, setFitRes] = useState(() =>
    trainPhotonicCvQnn({ numLayers: 4, cutoffDim: 10, epochs: 90, lr: 0.035, initVariance: 0.05 })
  );
  const firstMountRef = useRef(true);

  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      setFitRes(trainPhotonicCvQnn({ numLayers, cutoffDim, epochs, lr: 0.035, initVariance: 0.05 }));
    }, 120);
    return () => clearTimeout(timer);
  }, [numLayers, cutoffDim, epochs]);

  const priorRes = useMemo(() =>
    samplePhotonicUntrainedPriors({ numLayers, cutoffDim, variance: priorVariance, numCurves: 7 }),
    [numLayers, cutoffDim, priorVariance]
  );

  const handleTrain = () => {
    setFitRes(trainPhotonicCvQnn({ numLayers, cutoffDim, epochs, lr: 0.035, initVariance: 0.05 }));
  };

  // SVG coordinate helpers for Function Fit plot (x in [-1, 1], y in [-1.5, 1.5])
  const W = 440, H = 220, pad = 34;
  const xMap = (x) => pad + ((x + 1) / 2) * (W - 2 * pad);
  const yMap = (y) => H - pad - ((Math.max(-1.5, Math.min(1.5, y)) + 1.5) / 3.0) * (H - 2 * pad);

  // SVG coordinate helpers for Untrained Priors (x in [-2, 2], y in [-2.5, 2.5])
  const pxMap = (x) => pad + ((x + 2) / 4) * (W - 2 * pad);
  const pyMap = (y) => H - pad - ((Math.max(-2.5, Math.min(2.5, y)) + 2.5) / 5.0) * (H - 2 * pad);

  return (
    <div className="lab-card" style={{ marginTop: '1.25rem' }}>
      <div className="lab-card-header">
        <span className="lab-card-title">
          Photonic Continuous-Variable (CV) Quantum Neural Network (Killoran et al. 2018 · Fock Space)
        </span>
        <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)' }}>
          strawberryfields.fock · cutoff_dim={cutoffDim}
        </span>
      </div>

      <p style={{ fontSize: '0.73rem', color: 'var(--lab-text-secondary)', margin: '0 0 12px 0', lineHeight: 1.45 }}>
        Native Fock-space optical neural network: encodes <code>x</code> via <code>Displacement(x, 0)</code>, stacks <code>Rotation → Squeezing → Rotation → Displacement → Kerr</code> layers (5 params/layer), and measures continuous quadrature <code>⟨X̂⟩</code> with Adam MSE optimization.
      </p>

      {/* Controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', marginBottom: '14px', padding: '10px 12px', background: '#08080a', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
        <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
          Layers: {numLayers} ({numLayers * 5} params)
          <input type="range" min="2" max="6" value={numLayers} onChange={(e) => setNumLayers(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
        </label>
        <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
          Fock Cutoff D: {cutoffDim}
          <select className="lab-select" value={cutoffDim} onChange={(e) => setCutoffDim(Number(e.target.value))} style={{ marginLeft: '6px', padding: '2px 6px', width: '62px' }}>
            <option value={8}>8</option>
            <option value={10}>10</option>
            <option value={12}>12</option>
          </select>
        </label>
        <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
          Adam Steps: {epochs}
          <input type="range" min="30" max="180" step="15" value={epochs} onChange={(e) => setEpochs(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
        </label>
        <button className="lab-action-btn primary" onClick={handleTrain} style={{ fontSize: '0.74rem', padding: '6px 14px' }}>
          Train Photonic CV-QNN
        </button>
        <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)', marginLeft: 'auto' }}>
          Prior Init Variance: {priorVariance.toFixed(2)}
          <input type="range" min="0.05" max="1.2" step="0.05" value={priorVariance} onChange={(e) => setPriorVariance(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
        </label>
      </div>

      {/* KPIs */}
      <div className="lab-kpi-grid" style={{ marginBottom: '1rem' }}>
        <MetricKpiCard label="Optical Mode & Fock Cutoff" value={`1 Mode · D=${fitRes.cutoffDim}`} subtext="Bosonic |0⟩..|D-1⟩ Hilbert Space" highlight="cyan" />
        <MetricKpiCard label="Photonic Parameters" value={`${fitRes.numParams} Params`} subtext={`${fitRes.numLayers} Layers × 5 (Rot/Sq/Rot/Disp/Kerr)`} highlight="neutral" />
        <MetricKpiCard label="Final MSE Loss" value={`${fitRes.finalCost}`} subtext="Noisy Sine Fit (Adam)" highlight={fitRes.finalCost < 0.04 ? 'emerald' : 'amber'} />
        <MetricKpiCard label="Fock Matrix Runtime" value={`${fitRes.runtimeMs}ms`} subtext="Zero legacy plugin dependency" highlight="emerald" />
      </div>

      {/* Dual Plots: Learned Smooth Sine Fit + Untrained Prior Expressivity */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
        <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: '600', color: '#f4f4f5', marginBottom: '6px' }}>
            Learned Fit (Green) vs. Noisy Sine Samples (Blue)
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
            <rect x={pad} y={14} width={W - 2 * pad} height={H - pad - 14} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
            <line x1={pad} y1={yMap(0)} x2={W - pad} y2={yMap(0)} stroke="rgba(255,255,255,0.1)" strokeDasharray="3,3" />
            {fitRes.trainingData.map((pt, i) => (
              <circle key={`tr-${i}`} cx={xMap(pt.x)} cy={yMap(pt.y)} r={3.1} fill="#3b82f6" opacity={0.85} />
            ))}
            {fitRes.curvePredictions.map((pt, i) => (
              <circle key={`pr-${i}`} cx={xMap(pt.x)} cy={yMap(pt.yPred)} r={3.0} fill="#10b981" />
            ))}
            <text x={W / 2} y={H - 6} fill="#94a3b8" fontSize="10" textAnchor="middle">x ∈ [-1, 1]</text>
            <text x={12} y={H / 2} fill="#94a3b8" fontSize="10" textAnchor="middle" transform={`rotate(-90 12 ${H / 2})`}>f(x) = ⟨X̂⟩</text>
          </svg>
        </div>

        <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: '600', color: '#f4f4f5', marginBottom: '6px' }}>
            Untrained Prior Curves (Variance = {priorVariance.toFixed(2)} · x ∈ [-2, 2])
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
            <rect x={pad} y={14} width={W - 2 * pad} height={H - pad - 14} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
            <line x1={pad} y1={pyMap(0)} x2={W - pad} y2={pyMap(0)} stroke="rgba(255,255,255,0.1)" strokeDasharray="3,3" />
            {priorRes.curves.map((ys, cIdx) => {
              const d = ys.map((y, i) => `${i === 0 ? 'M' : 'L'} ${pxMap(priorRes.xs[i]).toFixed(1)} ${pyMap(y).toFixed(1)}`).join(' ');
              return <path key={cIdx} d={d} fill="none" stroke="#e2e8f0" strokeWidth="1.4" opacity={0.8} />;
            })}
            <text x={W / 2} y={H - 6} fill="#94a3b8" fontSize="10" textAnchor="middle">x ∈ [-2, 2]</text>
            <text x={12} y={H / 2} fill="#94a3b8" fontSize="10" textAnchor="middle" transform={`rotate(-90 12 ${H / 2})`}>f(x)</text>
          </svg>
        </div>
      </div>
    </div>
  );
}
