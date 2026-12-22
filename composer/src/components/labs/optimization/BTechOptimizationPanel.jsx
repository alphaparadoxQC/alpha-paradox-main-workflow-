import React, { useState, useMemo } from 'react';
import {
  solveFeatureSelectionQubo,
  solveImageGraphCutQubo
} from '../../../quantum-engine/labs/btech-optimization-extensions';
import MetricKpiCard from '../common/MetricKpiCard';

function MaskGrid({ title, grid, isGrayscale = false }) {
  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px', textAlign: 'center' }}>
      <div style={{ fontSize: '0.7rem', fontWeight: '600', color: '#f4f4f5', marginBottom: '8px' }}>{title}</div>
      <div style={{ display: 'inline-grid', gridTemplateColumns: `repeat(${grid.length}, 34px)`, gap: '3px' }}>
        {grid.flatMap((row, r) =>
          row.map((val, c) => {
            const bg = isGrayscale
              ? `rgb(${Math.round(val * 255)}, ${Math.round(val * 255)}, ${Math.round(val * 255)})`
              : val === 1
                ? '#00e5ff'
                : '#18181b';
            return (
              <div
                key={`${r}-${c}`}
                style={{
                  width: '34px',
                  height: '34px',
                  background: bg,
                  border: '1px solid rgba(255,255,255,0.14)',
                  borderRadius: '3px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.58rem',
                  fontFamily: 'var(--lab-font-mono)',
                  color: isGrayscale ? (val > 0.5 ? '#000' : '#fff') : (val === 1 ? '#000' : '#71717a'),
                  fontWeight: '700'
                }}
              >
                {isGrayscale ? val.toFixed(2) : val}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function BTechOptimizationPanel() {
  const [mode, setMode] = useState('feature_selection'); // 'feature_selection' | 'graph_cut'
  const [numFeatures, setNumFeatures] = useState(8);
  const [kSelect, setKSelect] = useState(3);
  const [alpha, setAlpha] = useState(0.6);
  const [qaoaP, setQaoaP] = useState(2);

  const [pattern, setPattern] = useState('blob');
  const [noiseLevel, setNoiseLevel] = useState(0.22);
  const [smoothness, setSmoothness] = useState(0.2);

  const fsRes = useMemo(() => {
    return solveFeatureSelectionQubo({ numFeatures, kSelect, alpha, p: qaoaP });
  }, [numFeatures, kSelect, alpha, qaoaP]);

  const gcRes = useMemo(() => {
    return solveImageGraphCutQubo({ pattern, noiseLevel, smoothness, p: qaoaP });
  }, [pattern, noiseLevel, smoothness, qaoaP]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              className={`lab-toggle-btn ${mode === 'feature_selection' ? 'active' : ''}`}
              onClick={() => setMode('feature_selection')}
            >
              Feature Selection QUBO (C(N,k) vs. QAOA)
            </button>
            <button
              className={`lab-toggle-btn ${mode === 'graph_cut' ? 'active' : ''}`}
              onClick={() => setMode('graph_cut')}
            >
              Computer Vision Graph-Cut Segmentation (9Q QAOA)
            </button>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            {mode === 'feature_selection' ? (
              <>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Features N: {numFeatures}
                  <input type="range" min="5" max="10" value={numFeatures} onChange={(e) => setNumFeatures(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
                </label>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Select k: {kSelect}
                  <input type="range" min="2" max={Math.max(2, numFeatures - 2)} value={kSelect} onChange={(e) => setKSelect(Number(e.target.value))} style={{ marginLeft: '6px', width: '60px' }} />
                </label>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Redundancy α: {alpha}
                  <input type="range" min="0.1" max="1.2" step="0.1" value={alpha} onChange={(e) => setAlpha(Number(e.target.value))} style={{ marginLeft: '6px', width: '60px' }} />
                </label>
              </>
            ) : (
              <>
                <select className="lab-select" value={pattern} onChange={(e) => setPattern(e.target.value)} style={{ fontSize: '0.72rem', padding: '3px 8px' }}>
                  <option value="blob">Corner Foreground Object</option>
                  <option value="cross">Plus / Cross Pattern</option>
                  <option value="diagonal">2×2 Block Pattern</option>
                </select>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Noise: {noiseLevel}
                  <input type="range" min="0.05" max="0.45" step="0.05" value={noiseLevel} onChange={(e) => setNoiseLevel(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
                </label>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Smoothness λ: {smoothness}
                  <input type="range" min="0.05" max="0.8" step="0.05" value={smoothness} onChange={(e) => setSmoothness(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
                </label>
              </>
            )}
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              QAOA p: {qaoaP}
              <select className="lab-select" value={qaoaP} onChange={(e) => setQaoaP(Number(e.target.value))} style={{ marginLeft: '4px', padding: '2px 6px', width: '50px' }}>
                <option value={1}>1</option>
                <option value={2}>2</option>
                <option value={3}>3</option>
              </select>
            </label>
          </div>
        </div>
      </div>

      {mode === 'feature_selection' ? (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard
              label="Search Space C(N, k)"
              value={`${fsRes.combinationsCount} Subsets`}
              subtext={`N=${fsRes.numFeatures} Qubits · Target k=${fsRes.kSelect}`}
              highlight="cyan"
            />
            <MetricKpiCard
              label="QAOA Selected Features"
              value={`[${fsRes.qaoaSelected.join(', ')}]`}
              subtext={`Energy: ${fsRes.qaoa.qaoaEnergy} (Exact: ${fsRes.qaoa.exactBestEnergy})`}
              highlight="emerald"
            />
            <MetricKpiCard
              label="Test Acc (QAOA vs All)"
              value={`${fsRes.accuracies.qaoaSelected}% vs ${fsRes.accuracies.allFeatures}%`}
              subtext={`Greedy Top-k: ${fsRes.accuracies.greedyTopK}%`}
              highlight="emerald"
            />
            <MetricKpiCard
              label="QAOA Runtime"
              value={`${fsRes.runtimeMs}ms`}
              subtext={`γ*=${fsRes.qaoa.optimalGammas.join(',')} · β*=${fsRes.qaoa.optimalBetas.join(',')}`}
              highlight="amber"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '1.25rem' }}>
            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">mRMR Feature Relevance vs. QAOA Selection</span>
              </div>
              <table className="lab-table">
                <thead>
                  <tr>
                    <th>Feature</th>
                    <th>Target Relevance |rᵢ|</th>
                    <th>Greedy</th>
                    <th>QAOA QUBO</th>
                  </tr>
                </thead>
                <tbody>
                  {fsRes.featureNames.map((name, idx) => {
                    const inQaoa = fsRes.qaoaSelected.includes(idx);
                    const inGreedy = fsRes.greedySelected.includes(idx);
                    return (
                      <tr key={idx}>
                        <td style={{ fontFamily: 'var(--lab-font-mono)', fontSize: '0.72rem' }}>{name}</td>
                        <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{fsRes.relevance[idx]}</td>
                        <td style={{ color: inGreedy ? 'var(--lab-amber)' : 'var(--lab-text-muted)' }}>{inGreedy ? 'Selected' : '—'}</td>
                        <td style={{ color: inQaoa ? 'var(--lab-emerald)' : 'var(--lab-text-muted)', fontWeight: inQaoa ? '700' : '400' }}>
                          {inQaoa ? '✓ Selected' : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Top Sampled QAOA Bitstrings</span>
              </div>
              <table className="lab-table">
                <thead>
                  <tr>
                    <th>Bitstring |z⟩</th>
                    <th>Prob (%)</th>
                    <th>QUBO Energy</th>
                  </tr>
                </thead>
                <tbody>
                  {fsRes.qaoa.topSamples.map((s, idx) => (
                    <tr key={idx}>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)' }}>|{s.bitstring}⟩</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{s.probPercent}%</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{s.energy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Ising Pixel Grid" value={`${gcRes.gridSize}×${gcRes.gridSize} (${gcRes.numQubits}Q)`} subtext="Data + 4-Neighbor Smoothness" highlight="cyan" />
            <MetricKpiCard label="QAOA Pixel Acc / IoU" value={`${gcRes.qaoaMetrics.pixelAcc}% / ${gcRes.qaoaMetrics.iou}%`} subtext={`Energy: ${gcRes.qaoa.qaoaEnergy}`} highlight="emerald" />
            <MetricKpiCard label="Classical Threshold" value={`${gcRes.thresholdMetrics.pixelAcc}% / ${gcRes.thresholdMetrics.iou}%`} subtext="Pixel-wise I ≥ 0.5 (No Graph Cut)" highlight="amber" />
            <MetricKpiCard label="Exact Ground Energy" value={`${gcRes.qaoa.exactBestEnergy}`} subtext={`Runtime: ${gcRes.runtimeMs}ms`} highlight="cyan" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem' }}>
            <MaskGrid title="1. Ground Truth Mask" grid={gcRes.groundTruthMask} />
            <MaskGrid title="2. Noisy Input Image" grid={gcRes.noisyImage} isGrayscale />
            <MaskGrid title={`3. Threshold (${gcRes.thresholdMetrics.iou}% IoU)`} grid={gcRes.thresholdMask} />
            <MaskGrid title={`4. QAOA Graph-Cut (${gcRes.qaoaMetrics.iou}% IoU)`} grid={gcRes.qaoaMask} />
          </div>
        </>
      )}
    </div>
  );
}
