import React, { useState, useEffect, useRef } from 'react';
import {
  runQMeansVsKMeans,
  runQuantumSmoteBenchmark,
  runQuantumAutoencoderAnomalyDetection
} from '../../../quantum-engine/labs/btech-qml-algorithms';

const CLUSTER_COLORS = ['#38bdf8', '#f59e0b', '#10b981', '#a855f7'];

function ClusterScatter({ title, points, clusterKey, k }) {
  const w = 260;
  const h = 195;
  const pad = 24;
  const xs = points.map(p => p.x);
  const ys = points.map(p => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '8px' }}>
      <div style={{ fontSize: '0.72rem', fontWeight: '600', color: '#f4f4f5', marginBottom: '4px', textAlign: 'center' }}>
        {title} (k={k})
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <rect x={pad} y={10} width={w - pad - 10} height={h - pad - 10} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
        {points.map((pt, idx) => {
          const cx = pad + ((pt.x - minX) / spanX) * (w - pad - 18) + 4;
          const cy = h - pad - ((pt.y - minY) / spanY) * (h - pad - 18) - 4;
          const col = CLUSTER_COLORS[(pt[clusterKey] || 0) % CLUSTER_COLORS.length];
          return <circle key={idx} cx={cx} cy={cy} r={3.4} fill={col} stroke="#000" strokeWidth={0.7} />;
        })}
      </svg>
    </div>
  );
}

export default function BTechQmlWorkbench({ externalDataset = null }) {
  const [moduleMode, setModuleMode] = useState('qmeans'); // 'qmeans' | 'qsmote' | 'qae'
  const [kClusters, setKClusters] = useState(3);
  const [qmeansShots, setQmeansShots] = useState('analytic');
  const [minorityRatio, setMinorityRatio] = useState(0.14);
  const [qaeLayers, setQaeLayers] = useState(3);

  const [qmeansRes, setQmeansRes] = useState(() => runQMeansVsKMeans({ k: 3, maxIters: 10 }));
  const [smoteRes, setSmoteRes] = useState(() => runQuantumSmoteBenchmark({ minorityRatio: 0.14 }));
  const [qaeRes, setQaeRes] = useState(() => runQuantumAutoencoderAnomalyDetection({ layers: 3, epochs: 26 }));
  const firstMountRef = useRef(true);

  const handleRun = React.useCallback(() => {
    if (moduleMode === 'qmeans') {
      const extX = externalDataset?.X_raw?.length >= kClusters * 2 ? externalDataset.X_raw.slice(0, 90) : null;
      setQmeansRes(
        runQMeansVsKMeans({
          X: extX,
          k: kClusters,
          maxIters: 10,
          shots: qmeansShots === 'analytic' ? null : Number(qmeansShots)
        })
      );
    } else if (moduleMode === 'qsmote') {
      setSmoteRes(runQuantumSmoteBenchmark({ minorityRatio }));
    } else {
      setQaeRes(runQuantumAutoencoderAnomalyDetection({ layers: qaeLayers, epochs: 26 }));
    }
  }, [moduleMode, kClusters, qmeansShots, minorityRatio, qaeLayers, externalDataset]);

  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => handleRun(), 80);
    return () => clearTimeout(timer);
  }, [moduleMode, kClusters, qmeansShots, minorityRatio, qaeLayers, externalDataset, handleRun]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Top Switcher */}
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button className={`lab-toggle-btn ${moduleMode === 'qmeans' ? 'active' : ''}`} onClick={() => setModuleMode('qmeans')}>
              Q-Means vs. Classical K-Means (Swap Test)
            </button>
            <button className={`lab-toggle-btn ${moduleMode === 'qsmote' ? 'active' : ''}`} onClick={() => setModuleMode('qsmote')}>
              Quantum-SMOTE vs. Classical SMOTE
            </button>
            <button className={`lab-toggle-btn ${moduleMode === 'qae' ? 'active' : ''}`} onClick={() => setModuleMode('qae')}>
              Quantum Autoencoder &amp; One-Class QSVM Anomaly
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {moduleMode === 'qmeans' && (
              <>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Clusters k:
                  <select className="lab-select" value={kClusters} onChange={(e) => setKClusters(Number(e.target.value))} style={{ marginLeft: '4px', padding: '2px 6px', width: '58px' }}>
                    <option value={2}>2</option>
                    <option value={3}>3</option>
                    <option value={4}>4</option>
                  </select>
                </label>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Shots:
                  <select className="lab-select" value={qmeansShots} onChange={(e) => setQmeansShots(e.target.value)} style={{ marginLeft: '4px', padding: '2px 6px', width: '92px' }}>
                    <option value="analytic">Analytic</option>
                    <option value="1024">1024</option>
                    <option value="4096">4096</option>
                  </select>
                </label>
              </>
            )}
            {moduleMode === 'qsmote' && (
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                Minority Ratio: {(minorityRatio * 100).toFixed(0)}%
                <input type="range" min="0.1" max="0.3" step="0.02" value={minorityRatio} onChange={(e) => setMinorityRatio(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
              </label>
            )}
            {moduleMode === 'qae' && (
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                Encoder Layers:
                <select className="lab-select" value={qaeLayers} onChange={(e) => setQaeLayers(Number(e.target.value))} style={{ marginLeft: '4px', padding: '2px 6px', width: '58px' }}>
                  <option value={2}>2</option>
                  <option value={3}>3</option>
                  <option value={4}>4</option>
                </select>
              </label>
            )}
            <button className="lab-action-btn primary" onClick={handleRun} style={{ fontSize: '0.74rem', padding: '6px 12px' }}>
              Run B.Tech Experiment
            </button>
          </div>
        </div>
      </div>

      {/* MODULE 1: Q-MEANS */}
      {moduleMode === 'qmeans' && qmeansRes && (
        <>
          <div className="lab-kpi-grid">
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>SWAP-TEST QUBITS &amp; CALLS</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--lab-cyan)' }}>
                {qmeansRes.numQubits}Q · {qmeansRes.swapTestCalls} Swaps
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>
                P(0) = ½ + ½|⟨x|μₖ⟩|² ({qmeansRes.sampleCount} samples)
              </div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>CLASSICAL SILHOUETTE</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '800', color: '#f4f4f5' }}>{qmeansRes.classical.silhouette}</div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>SSE: {qmeansRes.classical.finalInertia} · {qmeansRes.classical.runtimeMs}ms</div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>Q-MEANS SILHOUETTE</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--lab-emerald)' }}>{qmeansRes.quantum.silhouette}</div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>Quantum Loss: {qmeansRes.quantum.finalQuantumInertia} · {qmeansRes.quantum.runtimeMs}ms</div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>HILBERT DISTANCE METRIC</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--lab-amber)' }}>1 - |⟨x|μₖ⟩|²</div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>Cosine-angular manifold clustering</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
            <ClusterScatter title="Classical Euclidean K-Means" points={qmeansRes.points2D} clusterKey="clCluster" k={qmeansRes.k} />
            <ClusterScatter title="Quantum Q-Means (Swap-Test Fidelity)" points={qmeansRes.points2D} clusterKey="qCluster" k={qmeansRes.k} />
          </div>
        </>
      )}

      {/* MODULE 2: QUANTUM-SMOTE */}
      {moduleMode === 'qsmote' && smoteRes && (
        <>
          <div className="lab-kpi-grid">
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>IMBALANCED TRAIN SPLIT</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '800', color: '#f4f4f5' }}>
                {smoteRes.counts.trainMajority} Maj / {smoteRes.counts.trainMinorityOriginal} Min
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>+{smoteRes.counts.synthesizedCount} Synthetic Minority Samples</div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>BASELINE F1 / RECALL</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--lab-red)' }}>
                {smoteRes.baseline.f1Score}% / {smoteRes.baseline.recall}%
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>No Oversampling (Minority starved)</div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>CLASSICAL SMOTE F1 / RECALL</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--lab-amber)' }}>
                {smoteRes.classicalSmote.f1Score}% / {smoteRes.classicalSmote.recall}%
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>Euclidean k-NN Linear Interpolation</div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>QUANTUM-SMOTE F1 / RECALL</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--lab-emerald)' }}>
                {smoteRes.quantumSmote.f1Score}% / {smoteRes.quantumSmote.recall}%
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>{smoteRes.swapEvaluations} Swap-Test k-NN + SLERP Rotations</div>
            </div>
          </div>

          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">Imbalanced Test Benchmark: Baseline vs. Classical SMOTE vs. Quantum-SMOTE</span>
            </div>
            <table className="lab-table">
              <thead>
                <tr>
                  <th>Pipeline</th>
                  <th>Accuracy</th>
                  <th>Precision</th>
                  <th>Recall (Minority)</th>
                  <th>F1-Score</th>
                  <th>ROC-AUC</th>
                </tr>
              </thead>
              <tbody>
                {[smoteRes.baseline, smoteRes.classicalSmote, smoteRes.quantumSmote].map((row, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: '600', color: idx === 2 ? 'var(--lab-emerald)' : '#f4f4f5' }}>{row.label}</td>
                    <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{row.accuracy}%</td>
                    <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{row.precision}%</td>
                    <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{row.recall}%</td>
                    <td style={{ fontFamily: 'var(--lab-font-mono)', fontWeight: '700' }}>{row.f1Score}%</td>
                    <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{row.rocAuc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* MODULE 3: QUANTUM AUTOENCODER ANOMALY DETECTION */}
      {moduleMode === 'qae' && qaeRes && (
        <>
          <div className="lab-kpi-grid">
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>QAE COMPRESSION ARCHITECTURE</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--lab-cyan)' }}>
                {qaeRes.numQubits}Q → {qaeRes.latentQubits}Q Latent
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>{qaeRes.trashQubits} Trash Qubits · {qaeRes.numParams} Params</div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>NORMAL VS ANOMALY ERROR</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--lab-emerald)' }}>
                {qaeRes.normalMeanError} vs {qaeRes.anomalyMeanError}
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>
                {qaeRes.separationRatio}× Higher Trash Infidelity on Anomalies
              </div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>ANOMALY F1 / ROC-AUC</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--lab-cyan)' }}>
                {qaeRes.metrics.f1Score}% / {qaeRes.metrics.rocAuc}
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>Threshold τ = {qaeRes.threshold}</div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>TRAINING RUNTIME</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '800', color: '#f4f4f5' }}>{qaeRes.runtimeMs}ms</div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>Trained exclusively on Normal samples</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: '1.25rem' }}>
            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Trash Qubit Infidelity Loss: 1 - P(|00⟩_trash)</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '3px', height: '140px', background: 'var(--lab-bg-subpanel)', padding: '10px', borderRadius: '4px' }}>
                {qaeRes.lossHistory.map((pt, i) => (
                  <div
                    key={i}
                    style={{
                      flex: 1,
                      height: `${Math.min(100, Math.max(4, pt.trashLoss * 140))}%`,
                      background: 'var(--lab-cyan)',
                      borderRadius: '2px 2px 0 0'
                    }}
                    title={`Epoch ${pt.epoch}: Trash Loss = ${pt.trashLoss}`}
                  />
                ))}
              </div>
            </div>

            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Test Reconstruction Error &amp; One-Class QSVM Score</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', maxHeight: '190px', overflowY: 'auto' }}>
                {qaeRes.scoredTest.map((s, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)' }}>
                    <span style={{ minWidth: '68px', color: s.isAnomaly ? 'var(--lab-red)' : 'var(--lab-emerald)' }}>{s.id}</span>
                    <div style={{ flex: 1, height: '12px', background: 'var(--lab-bg-input)', borderRadius: '2px', overflow: 'hidden' }}>
                      <div style={{
                        width: `${Math.min(100, s.qaeError * 110)}%`,
                        height: '100%',
                        background: s.qaeError > qaeRes.threshold ? 'var(--lab-red)' : 'var(--lab-emerald)'
                      }} />
                    </div>
                    <span style={{ minWidth: '125px', textAlign: 'right', color: 'var(--lab-text-secondary)' }}>
                      QAE:{s.qaeError} · OC:{s.ocQsvmScore}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
