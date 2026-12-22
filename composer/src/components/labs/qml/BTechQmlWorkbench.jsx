import React, { useState, useEffect, useCallback } from 'react';
import {
  runQMeansVsKMeans,
  runQuantumSmoteBenchmark,
  runQuantumAutoencoderAnomalyDetection
} from '../../../quantum-engine/labs/btech-qml-algorithms';
import { runLabTrack } from '../../../quantum-engine/labs/universal-labs-api';
import { useResearchArtifact } from '../common/ResearchArtifactContext';
import {
  ConfusionMatrixCard,
  DownloadArtifactBar,
  Heatmap2DSvg,
  RocCurveSvg,
  UnseenSampleProbeCard
} from '../common/OutputChartPack';
import MetricKpiCard from '../common/MetricKpiCard';

const BTECH_TRACKS = [
  { id: 'qmeans', label: 'Q-Means & Q-SMOTE', backendTopic: 'clustering-smote' },
  { id: 'qsvm', label: 'QSVM & Quantum Kernels', backendTopic: 'qsvm' },
  { id: 'knn_grover', label: 'k-NN & Grover Search', backendTopic: 'knn-grover' },
  { id: 'combinatorial', label: 'Combinatorial (QAOA)', backendTopic: 'combinatorial' },
  { id: 'feature_sel', label: 'Feature Selection QUBO', backendTopic: 'feature-selection' },
  { id: 'vision', label: 'Vision (QCNN & Mask)', backendTopic: 'vision' },
  { id: 'qae', label: 'Anomaly Detection (QAE)', backendTopic: 'anomaly' }
];

export default function BTechQmlWorkbench({ externalDataset = null, onOpenUniversalInput }) {
  const { preparedArtifact, rawInspection } = useResearchArtifact();
  const activeArtifactId = preparedArtifact?.artifact_id || rawInspection?.artifact_id || null;

  const [track, setTrack] = useState('qmeans');
  const [kClusters, setKClusters] = useState(3);
  const [minorityRatio, setMinorityRatio] = useState(0.16);
  const [qaeLayers, setQaeLayers] = useState(2);
  const [anomalyThresh, setAnomalyThresh] = useState(0.35);
  const [qsvmPreset, setQsvmPreset] = useState('moons');
  const [kSelect, setKSelect] = useState(4);

  // Instant browser physics previews for Clustering & Q-SMOTE & QAE
  const [browserQmeans, setBrowserQmeans] = useState(() => runQMeansVsKMeans({ k: 3 }));
  const [browserSmote, setBrowserSmote] = useState(() => runQuantumSmoteBenchmark({ minorityRatio: 0.16 }));
  const [browserQae, setBrowserQae] = useState(() => runQuantumAutoencoderAnomalyDetection({ layers: 2 }));

  // FastAPI full custom-input + deliverables response
  const [pyRes, setPyRes] = useState(null);
  const [pyBusy, setPyBusy] = useState(false);
  const [pyErr, setPyErr] = useState(null);

  const runBackendTrack = useCallback(async (targetTrack = track) => {
    const spec = BTECH_TRACKS.find((t) => t.id === targetTrack);
    if (!spec) return;
    setPyBusy(true);
    setPyErr(null);
    try {
      const payload = { artifact_id: activeArtifactId };
      if (targetTrack === 'qsvm') {
        payload.preset = qsvmPreset;
        payload.n_qubits = preparedArtifact?.n_qubits || 4;
      } else if (targetTrack === 'qmeans') {
        payload.k_clusters = kClusters;
        payload.minority_ratio = minorityRatio;
      } else if (targetTrack === 'feature_sel') {
        payload.k_select = kSelect;
      } else if (targetTrack === 'qae') {
        payload.n_layers = qaeLayers;
        payload.threshold = anomalyThresh;
      }
      const res = await runLabTrack('btech', spec.backendTopic, payload);
      setPyRes(res);
    } catch (e) {
      setPyErr(e.message || 'FastAPI backend unavailable — showing instant browser simulation where supported.');
    } finally {
      setPyBusy(false);
    }
  }, [track, activeArtifactId, qsvmPreset, preparedArtifact, kClusters, minorityRatio, kSelect, qaeLayers, anomalyThresh]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (!active) return;
      if (track === 'qmeans') {
        const extX = externalDataset?.X_raw?.length >= kClusters * 2 ? externalDataset.X_raw.slice(0, 90) : null;
        setBrowserQmeans(runQMeansVsKMeans({ k: kClusters, X: extX }));
        setBrowserSmote(runQuantumSmoteBenchmark({ minorityRatio }));
      } else if (track === 'qae') {
        setBrowserQae(runQuantumAutoencoderAnomalyDetection({ layers: qaeLayers }));
      }
      runBackendTrack(track);
    }, 30);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [track, activeArtifactId, externalDataset, kClusters, minorityRatio, qaeLayers, runBackendTrack]);

  const activeTrackMeta = BTECH_TRACKS.find((t) => t.id === track);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Track Selector + Custom Upload Trigger */}
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {BTECH_TRACKS.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`lab-toggle-btn ${track === m.id ? 'active' : ''}`}
                onClick={() => {
                  setPyRes(null);
                  setTrack(m.id);
                }}
                style={{ fontSize: '0.7rem', padding: '5px 10px' }}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            {onOpenUniversalInput && (
              <button
                type="button"
                className="lab-action-btn"
                onClick={onOpenUniversalInput}
                style={{ fontSize: '0.7rem', padding: '5px 10px', borderColor: 'rgba(0, 229, 255, 0.45)', color: '#00e5ff' }}
              >
                Upload Custom File (.csv/.xlsx/.parquet/.png/.gml)
              </button>
            )}
            <button
              type="button"
              className="lab-action-btn primary"
              onClick={() => runBackendTrack(track)}
              disabled={pyBusy}
              style={{ fontSize: '0.72rem', padding: '5px 12px' }}
            >
              {pyBusy ? 'Computing in Python...' : `Run ${activeTrackMeta?.label} (FastAPI)`}
            </button>
          </div>
        </div>

        {/* Track-specific quick controls */}
        <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginTop: '10px', alignItems: 'center' }}>
          {track === 'qsvm' && (
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Fallback Preset:
              <select className="lab-select" value={qsvmPreset} onChange={(e) => setQsvmPreset(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="moons">Synthetic Moons</option>
                <option value="iris">UCI Iris (3-Class)</option>
                <option value="xor">Quantum XOR</option>
              </select>
            </label>
          )}
          {track === 'qmeans' && (
            <>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                Clusters k:
                <select className="lab-select" value={kClusters} onChange={(e) => setKClusters(Number(e.target.value))} style={{ marginLeft: '6px' }}>
                  <option value={2}>2</option><option value={3}>3</option><option value={4}>4</option>
                </select>
              </label>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                Minority Ratio ({(minorityRatio * 100).toFixed(0)}%):
                <input type="range" min="0.1" max="0.35" step="0.02" value={minorityRatio} onChange={(e) => setMinorityRatio(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
              </label>
            </>
          )}
          {track === 'feature_sel' && (
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Target Subset k: {kSelect}
              <input type="range" min="2" max="8" value={kSelect} onChange={(e) => setKSelect(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
            </label>
          )}
          {track === 'qae' && (
            <>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                Encoder Layers:
                <select className="lab-select" value={qaeLayers} onChange={(e) => setQaeLayers(Number(e.target.value))} style={{ marginLeft: '6px' }}>
                  <option value={2}>2</option><option value={3}>3</option><option value={4}>4</option>
                </select>
              </label>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                Threshold τ: {anomalyThresh.toFixed(2)}
                <input type="range" min="0.15" max="0.80" step="0.05" value={anomalyThresh} onChange={(e) => setAnomalyThresh(Number(e.target.value))} style={{ marginLeft: '6px', width: '90px' }} />
              </label>
            </>
          )}
        </div>
        {pyErr && <div style={{ marginTop: '8px', fontSize: '0.68rem', color: '#f59e0b' }}>{pyErr}</div>}
      </div>

      {/* 1. QSVM & KERNELS */}
      {track === 'qsvm' && pyRes && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="QSVM Accuracy" value={`${pyRes.classification_report?.accuracy_pct}%`} subtext={`Precision ${pyRes.classification_report?.precision_pct}% · Recall ${pyRes.classification_report?.recall_pct}%`} highlight="emerald" />
            <MetricKpiCard label="QSVM F1 / AUC" value={`${pyRes.classification_report?.f1_pct}%`} subtext={`ROC-AUC: ${pyRes.classification_report?.roc_auc ?? 'Multi-class'}`} highlight="cyan" />
            <MetricKpiCard label="Classical RBF Baseline" value={`${pyRes.classical_baseline?.rbf_svm?.accuracy_pct ?? '—'}%`} subtext={`Linear: ${pyRes.classical_baseline?.logistic_regression?.accuracy_pct ?? '—'}%`} highlight="amber" />
            <MetricKpiCard label="Qubits & Runtime" value={`${pyRes.n_qubits}Q · ${pyRes.reps}R`} subtext={`${pyRes.runtime_ms}ms · Leakage-Free`} highlight="neutral" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <Heatmap2DSvg grid={pyRes.gram_matrix} title="Fidelity Kernel Gram Matrix K_ij = |⟨φ(xᵢ)|φ(xⱼ)⟩|²" />
            <ConfusionMatrixCard matrix={pyRes.classification_report?.confusion_matrix} labels={pyRes.classification_report?.labels} title="QSVM Confusion Matrix" />
          </div>
          <UnseenSampleProbeCard runId={pyRes.run_id} />
          <DownloadArtifactBar runId={pyRes.run_id} availableExports={pyRes.available_exports} />
        </>
      )}

      {/* 2. k-NN & GROVER */}
      {track === 'knn_grover' && pyRes && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Marked Target State" value={`|${pyRes.marked_bitstring}⟩`} subtext={`Index #${pyRes.marked_index} (${pyRes.db_size} DB records)`} highlight="cyan" />
            <MetricKpiCard label="Optimal Iterations" value={`${pyRes.optimal_iterations}`} subtext="⌊(π/4)√N⌋ Grover Reflections" highlight="emerald" />
            <MetricKpiCard label="Quantum vs Classical k-NN" value={`Class ${pyRes.quantum_knn_prediction}`} subtext={`Classical Euclidean Vote: ${pyRes.classical_knn_prediction}`} highlight="amber" />
            <MetricKpiCard label="Hilbert Register" value={`${pyRes.n_qubits} Qubits`} subtext={`2^n = ${pyRes.hilbert_dim} Basis States`} highlight="neutral" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Target Bitstring Probability Histogram</span></div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '150px', background: '#070709', padding: '10px', borderRadius: '6px' }}>
                {(pyRes.grover_histogram || []).slice(0, 16).map((h) => (
                  <div key={h.bitstring} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                    <div style={{ width: '100%', height: `${Math.max(4, h.probability * 100)}%`, background: h.is_marked ? '#10b981' : '#38bdf8', borderRadius: '2px 2px 0 0' }} title={`|${h.bitstring}⟩: ${(h.probability * 100).toFixed(1)}%`} />
                    <span style={{ fontSize: '0.52rem', color: '#94a3b8', marginTop: '3px', writingMode: 'vertical-rl' }}>{h.bitstring}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Top Swap-Test Similarity Scores vs Euclidean k-NN</span></div>
              <table className="lab-table" style={{ fontSize: '0.68rem' }}>
                <thead><tr><th>Index</th><th>Bitstring</th><th>Swap P(0)</th><th>|⟨q|x⟩|²</th><th>Euclid</th></tr></thead>
                <tbody>
                  {(pyRes.swap_ranking || []).slice(0, 6).map((r) => (
                    <tr key={r.db_index}>
                      <td>#{r.db_index}</td>
                      <td style={{ fontFamily: 'monospace' }}>|{r.bitstring}⟩</td>
                      <td style={{ color: 'var(--lab-emerald)', fontWeight: '700' }}>{r.swap_test_p0}</td>
                      <td>{r.fidelity}</td>
                      <td>{r.euclidean_dist}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <DownloadArtifactBar runId={pyRes.run_id} availableExports={pyRes.available_exports} />
        </>
      )}

      {/* 3. Q-MEANS & Q-SMOTE */}
      {track === 'qmeans' && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Q-Means Silhouette" value={`${pyRes?.quantum?.silhouette ?? browserQmeans.quantum.silhouette}`} subtext={`Classical K-Means: ${pyRes?.classical?.silhouette ?? browserQmeans.classical.silhouette}`} highlight="emerald" />
            <MetricKpiCard label="Swap-Test Calls" value={`${pyRes?.swap_test_calls ?? browserQmeans.swapTestCalls}`} subtext={`P(0) = ½ + ½|⟨x|μₖ⟩|²`} highlight="cyan" />
            <MetricKpiCard label="Q-SMOTE Minority F1" value={`${pyRes?.qsmote?.quantum_smote?.f1_pct ?? browserSmote.quantumSmote.f1Score}%`} subtext={`Baseline F1: ${pyRes?.qsmote?.baseline?.f1_pct ?? browserSmote.baseline.f1Score}%`} highlight="amber" />
            <MetricKpiCard label="Clusters (k)" value={`${pyRes?.k ?? kClusters}`} subtext="Uncapped Tabular Ingestion" highlight="neutral" />
          </div>
          {pyRes?.centroids && (
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Quantum Centroid Coordinates Table</span></div>
              <table className="lab-table" style={{ fontSize: '0.68rem' }}>
                <thead><tr><th>Cluster</th><th>Points</th><th>PCA (x, y)</th><th>Bloch/Unit Vector</th></tr></thead>
                <tbody>
                  {pyRes.centroids.map((c) => (
                    <tr key={c.cluster_id}>
                      <td style={{ fontWeight: '700', color: 'var(--lab-cyan)' }}>C{c.cluster_id}</td>
                      <td>{c.count}</td>
                      <td style={{ fontFamily: 'monospace' }}>({c.x_2d}, {c.y_2d})</td>
                      <td style={{ fontFamily: 'monospace' }}>[{(c.coords || []).join(', ')}]</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pyRes && <DownloadArtifactBar runId={pyRes.run_id} availableExports={pyRes.available_exports} />}
        </>
      )}

      {/* 4. COMBINATORIAL OPTIMIZATION */}
      {track === 'combinatorial' && pyRes && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Best Bitstring" value={`|${pyRes.best_bitstring}⟩`} subtext={`${pyRes.n_nodes} Graph Nodes`} highlight="emerald" />
            <MetricKpiCard label="Cut Weight / Objective" value={`${pyRes.cut_value}`} subtext={`Optimal QUBO: ${pyRes.optimal_qubo_energy}`} highlight="cyan" />
            <MetricKpiCard label="QAOA Runtime" value={`${pyRes.runtime_ms}ms`} subtext="Exact Statevector Solver" highlight="amber" />
            <MetricKpiCard label="Top States Tracked" value={`${pyRes.bitstrings?.length}`} subtext="Probability & Energy Verified" highlight="neutral" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <Heatmap2DSvg grid={pyRes.qubo_matrix} title="QUBO Matrix Q Heatmap" accent="amber" />
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Top Valid Bitstring Solutions</span></div>
              <table className="lab-table" style={{ fontSize: '0.68rem' }}>
                <thead><tr><th>Bitstring</th><th>Probability</th><th>QUBO Energy</th><th>Optimal</th></tr></thead>
                <tbody>
                  {(pyRes.bitstrings || []).slice(0, 7).map((b) => (
                    <tr key={b.bitstring}>
                      <td style={{ fontFamily: 'monospace', color: b.is_optimal ? '#10b981' : '#e2e8f0' }}>|{b.bitstring}⟩</td>
                      <td>{(b.probability * 100).toFixed(2)}%</td>
                      <td>{b.qubo_energy}</td>
                      <td>{b.is_optimal ? '✓ Exact' : 'Suboptimal'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <DownloadArtifactBar runId={pyRes.run_id} availableExports={pyRes.available_exports} />
        </>
      )}

      {/* 5. FEATURE SELECTION */}
      {track === 'feature_sel' && pyRes && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Selected Subset" value={`${pyRes.selected_count} / ${pyRes.total_features}`} subtext={pyRes.selected_features?.join(', ')} highlight="emerald" />
            <MetricKpiCard label="All Features Acc / F1" value={`${pyRes.comparison?.all_features?.accuracy_pct}%`} subtext={`F1: ${pyRes.comparison?.all_features?.f1_pct}%`} highlight="amber" />
            <MetricKpiCard label="Selected Subset Acc / F1" value={`${pyRes.comparison?.selected_subset?.accuracy_pct}%`} subtext={`F1: ${pyRes.comparison?.selected_subset?.f1_pct}%`} highlight="cyan" />
            <MetricKpiCard label="Dimensional Reduction" value={`${Math.round((1 - pyRes.selected_count / pyRes.total_features) * 100)}%`} subtext="QUBO MI − Redundancy" highlight="neutral" />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Mutual Information Feature Ranking (Green = Selected by QUBO)</span></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              {(pyRes.feature_ranking || []).slice(0, 12).map((f) => (
                <div key={f.name} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.7rem', fontFamily: 'monospace' }}>
                  <span style={{ minWidth: '110px', color: f.selected ? '#10b981' : '#94a3b8' }}>{f.name}</span>
                  <div style={{ flex: 1, height: '10px', background: '#0c0e13', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(100, f.mutual_info * 220)}%`, height: '100%', background: f.selected ? '#10b981' : '#475569' }} />
                  </div>
                  <span style={{ minWidth: '50px', textAlign: 'right' }}>{f.mutual_info}</span>
                </div>
              ))}
            </div>
          </div>
          <DownloadArtifactBar runId={pyRes.run_id} availableExports={pyRes.available_exports} />
        </>
      )}

      {/* 6. COMPUTER VISION & SEGMENTATION */}
      {track === 'vision' && pyRes && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Batch Accuracy" value={`${pyRes.classification_report?.accuracy_pct}%`} subtext={`Precision ${pyRes.classification_report?.precision_pct}% · Recall ${pyRes.classification_report?.recall_pct}%`} highlight="emerald" />
            <MetricKpiCard label="Image Resolution" value={`${pyRes.image_shape?.[0]}×${pyRes.image_shape?.[1]}`} subtext={`${pyRes.image_count} Images Evaluated`} highlight="cyan" />
            <MetricKpiCard label="Quanvolution Filter" value="2×2 (4Q)" subtext="4 Entangled Feature Channels" highlight="amber" />
            <MetricKpiCard label="Runtime" value={`${pyRes.runtime_ms}ms`} subtext="Dense Head + Mask Segmentation" highlight="neutral" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
            <Heatmap2DSvg grid={pyRes.sample_input} title="Sample Input Image" />
            <Heatmap2DSvg grid={pyRes.segmentation_mask} title="Quantum Segmented Mask" accent="emerald" />
            <ConfusionMatrixCard matrix={pyRes.classification_report?.confusion_matrix} labels={pyRes.classification_report?.labels} title="Vision Confusion Matrix" />
          </div>
          <DownloadArtifactBar runId={pyRes.run_id} availableExports={pyRes.available_exports} />
        </>
      )}

      {/* 7. ANOMALY DETECTION (QAE + ROC + THRESHOLD SWEEP) */}
      {track === 'qae' && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="QAE ROC-AUC" value={`${pyRes?.roc_auc ?? browserQae.metrics.rocAuc}`} subtext={`F1: ${pyRes?.classification_report?.f1_pct ?? browserQae.metrics.f1Score}%`} highlight="emerald" />
            <MetricKpiCard label="Flagged Anomalies" value={`${pyRes?.flagged_count ?? '—'}`} subtext={`Out of ${pyRes?.total_rows ?? '—'} rows (τ=${anomalyThresh})`} highlight="red" />
            <MetricKpiCard label="Trash Qubits" value={`${pyRes?.n_trash ?? browserQae.trashQubits} Trash`} subtext={`${pyRes?.n_qubits ?? browserQae.numQubits}Q Total Register`} highlight="cyan" />
            <MetricKpiCard label="Precision / Recall" value={`${pyRes?.classification_report?.precision_pct ?? '—'}%`} subtext={`Recall: ${pyRes?.classification_report?.recall_pct ?? '—'}%`} highlight="amber" />
          </div>
          {pyRes && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <RocCurveSvg points={pyRes.roc_curve} rocAuc={pyRes.roc_auc} title="Anomaly ROC-AUC Curve" />
                <div className="lab-card">
                  <div className="lab-card-header"><span className="lab-card-title">Threshold Sensitivity Sweep (τ)</span></div>
                  <table className="lab-table" style={{ fontSize: '0.68rem' }}>
                    <thead><tr><th>τ</th><th>Precision</th><th>Recall</th><th>F1-Score</th></tr></thead>
                    <tbody>
                      {(pyRes.threshold_sensitivity || []).map((r) => (
                        <tr key={r.threshold}>
                          <td style={{ fontFamily: 'monospace', fontWeight: '700' }}>{r.threshold}</td>
                          <td>{r.precision_pct}%</td>
                          <td>{r.recall_pct}%</td>
                          <td style={{ color: 'var(--lab-emerald)', fontWeight: '700' }}>{r.f1_pct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <DownloadArtifactBar runId={pyRes.run_id} availableExports={pyRes.available_exports} />
            </>
          )}
        </>
      )}
    </div>
  );
}
