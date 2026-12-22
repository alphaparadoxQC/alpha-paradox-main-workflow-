import React, { useState, useRef } from 'react';
import {
  inspectStudentCsv,
  runCompareAll,
  runCompareUpload,
  runKernelBenchmark,
  toPct,
  toSignedPts
} from '../../../utils/qmlApi';

const REAL_LIBRARY_DATASETS = [
  { id: 'breast_cancer', label: 'Breast Cancer (Real · scikit-learn)', desc: '30 medical features → 4 PCs (train-only PCA)' },
  { id: 'wine', label: 'Wine Cultivars (Real · scikit-learn)', desc: '13 chemistry features → 4 PCs (class 0 vs 1)' },
  { id: 'iris', label: 'Iris Flowers (Real · scikit-learn)', desc: '4 real petal/sepal measurements (Setosa vs Versicolor)' },
  { id: 'digits', label: 'Handwritten Digits 0 vs 1 (Real · scikit-learn)', desc: '64 pixels → 4 PCs (train-only PCA)' },
  { id: 'huang_quantum', label: 'Quantum ZZ Parity (Built for QML)', desc: 'Real 2-qubit ZZ circuit labels — engineered to favor quantum feature maps' }
];

export default function HonestCompareWorkbench() {
  const [sourceMode, setSourceMode] = useState('library'); // 'library' | 'csv'
  const [datasetId, setDatasetId] = useState('breast_cancer');
  const [featureMap, setFeatureMap] = useState('zz');
  const [nQubits, setNQubits] = useState(4);

  // Student CSV state
  const fileRef = useRef(null);
  const [csvFile, setCsvFile] = useState(null);
  const [csvInfo, setCsvInfo] = useState(null);
  const [targetCol, setTargetCol] = useState('');

  // Results state
  const [result, setResult] = useState(null);
  const [ciResult, setCiResult] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [isRunningCi, setIsRunningCi] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setResult(null);
    setCiResult(null);
    setCsvFile(file);
    try {
      const info = await inspectStudentCsv(file);
      setCsvInfo(info);
      setTargetCol(info.default_target || '');
    } catch (err) {
      setCsvInfo(null);
      setError(err.message || 'Could not inspect CSV file.');
    }
  };

  const handleCompare = async () => {
    setError('');
    setCiResult(null);
    setIsRunning(true);
    try {
      if (sourceMode === 'csv') {
        if (!csvFile) {
          throw new Error('Choose a student CSV file first.');
        }
        const res = await runCompareUpload({
          file: csvFile,
          targetColumn: targetCol,
          nQubits: Math.max(2, Math.min(4, Number(nQubits))),
          featureMap,
          layers: 2,
          inputScale: 0.5,
          vqcEpochs: 20,
          seed: 42
        });
        setResult(res);
      } else {
        const res = await runCompareAll({
          dataset: datasetId,
          n_samples: datasetId === 'iris' ? 100 : datasetId === 'wine' ? 130 : 200,
          noise: 0.1,
          n_qubits: datasetId === 'huang_quantum' ? 2 : Math.max(2, Math.min(4, Number(nQubits))),
          feature_map: featureMap,
          layers: 2,
          scaler_type: 'minmax_unit',
          input_scale: 0.5,
          vqc_epochs: 20,
          test_size: 0.2,
          seed: 42
        });
        setResult(res);
      }
    } catch (err) {
      setError(err.message || 'Comparison failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleRunCi = async () => {
    if (sourceMode !== 'library') return;
    setError('');
    setIsRunningCi(true);
    try {
      const res = await runKernelBenchmark({
        dataset: datasetId,
        n_samples: datasetId === 'iris' ? 100 : datasetId === 'wine' ? 130 : 200,
        noise: 0.1,
        seeds: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
        kernel_type: 'pqk',
        feature_map: featureMap,
        n_qubits: datasetId === 'huang_quantum' ? 2 : Math.max(2, Math.min(4, Number(nQubits))),
        layers: 2,
        scaler_type: 'minmax_unit',
        input_scale: datasetId === 'huang_quantum' ? 1.1 : 0.5
      });
      setCiResult(res);
    } catch (err) {
      setError(err.message || '10-seed benchmark failed.');
    } finally {
      setIsRunningCi(false);
    }
  };

  const selectedMeta = REAL_LIBRARY_DATASETS.find((d) => d.id === datasetId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Clean Header */}
      <div className="lab-card" style={{ padding: '14px 16px', background: '#060608' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: '0.96rem', fontWeight: 700, color: '#f4f4f5', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>Honest Compare — All 7 Models (Real Data &amp; Student CSV)</span>
              {(() => {
                const isBrowserFallback = Boolean(
                  result?.browser_fallback || ciResult?.browser_fallback || csvInfo?.browser_fallback
                );
                return (
                  <span style={{
                    fontSize: '0.62rem', fontWeight: 700, padding: '2px 7px', borderRadius: '10px',
                    background: isBrowserFallback ? 'rgba(245,158,11,0.16)' : 'rgba(16,185,129,0.16)',
                    border: isBrowserFallback ? '1px solid rgba(245,158,11,0.45)' : '1px solid rgba(16,185,129,0.45)',
                    color: isBrowserFallback ? '#fbbf24' : '#34d399',
                  }}>
                    {isBrowserFallback ? 'BROWSER STATEVECTOR FALLBACK' : 'BACKEND EXACT'}
                  </span>
                );
              })()}
            </div>
            <div style={{ fontSize: '0.76rem', color: '#a1a1aa', marginTop: '3px' }}>
              No fake floors or random toy data required. Runs 4 classical + 3 quantum models (including non-SVM VQC) on the exact same train/test split with zero leakage.
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              className="lab-action-btn primary"
              onClick={handleCompare}
              disabled={isRunning || isRunningCi || (sourceMode === 'csv' && !csvFile)}
              style={{ padding: '0 16px', height: '34px', fontSize: '0.78rem' }}
            >
              {isRunning ? 'Running 7 models...' : 'Compare All 7 Models'}
            </button>
            {sourceMode === 'library' && (
              <button
                className="lab-action-btn"
                onClick={handleRunCi}
                disabled={isRunning || isRunningCi}
                style={{ padding: '0 12px', height: '34px', fontSize: '0.74rem' }}
              >
                {isRunningCi ? 'Running 10 Seeds...' : '10-Seed 95% CI'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Data Source Card */}
      <div className="lab-card" style={{ padding: '14px 16px' }}>
        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="lab-toggle-group" style={{ maxWidth: '340px' }}>
            <button
              className={`lab-toggle-btn ${sourceMode === 'library' ? 'active' : ''}`}
              onClick={() => { setSourceMode('library'); setError(''); }}
            >
              Real Library Data
            </button>
            <button
              className={`lab-toggle-btn ${sourceMode === 'csv' ? 'active' : ''}`}
              onClick={() => { setSourceMode('csv'); setCiResult(null); setError(''); }}
            >
              Upload Student CSV
            </button>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', fontSize: '0.74rem', color: '#a1a1aa' }}>
            <label>
              Qubits:{' '}
              <select className="lab-select" value={nQubits} onChange={(e) => setNQubits(Number(e.target.value))} style={{ padding: '3px 6px' }}>
                <option value={2}>2</option>
                <option value={3}>3</option>
                <option value={4}>4</option>
              </select>
            </label>
            <label>
              Map:{' '}
              <select className="lab-select" value={featureMap} onChange={(e) => setFeatureMap(e.target.value)} style={{ padding: '3px 6px' }}>
                <option value="zz">ZZ (Entangled)</option>
                <option value="angle_rx">Rx Angle</option>
                <option value="angle_ry">Ry Angle</option>
              </select>
            </label>
          </div>
        </div>

        {sourceMode === 'library' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <select className="lab-select" value={datasetId} onChange={(e) => { setDatasetId(e.target.value); setResult(null); setCiResult(null); }}>
              {REAL_LIBRARY_DATASETS.map((d) => (
                <option key={d.id} value={d.id}>{d.label}</option>
              ))}
            </select>
            <div style={{ fontSize: '0.74rem', color: datasetId === 'huang_quantum' ? '#fde68a' : '#9ca3af' }}>
              {selectedMeta?.desc}
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <input ref={fileRef} type="file" accept=".csv" onChange={handleFileChange} style={{ display: 'none' }} />
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button className="lab-action-btn" onClick={() => fileRef.current?.click()} style={{ padding: '6px 14px' }}>
                {csvFile ? `Selected: ${csvFile.name}` : 'Choose CSV File'}
              </button>
              {csvInfo && (
                <label style={{ fontSize: '0.75rem', color: '#d4d4d8', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  Target column (binary):
                  <select className="lab-select" value={targetCol} onChange={(e) => setTargetCol(e.target.value)} style={{ padding: '4px 8px' }}>
                    {csvInfo.columns.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} ({c.is_binary ? 'binary ✓' : `${c.unique_count} values`})
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            {csvInfo && (
              <div style={{ fontSize: '0.72rem', color: '#9ca3af' }}>
                Loaded <strong>{csvInfo.row_count}</strong> rows × <strong>{csvInfo.columns.length}</strong> columns. Missing values are imputed using the <strong>training split only</strong>; extra features are compressed via train-only PCA.
              </div>
            )}

            {csvInfo?.preview_rows?.length > 0 && (
              <div style={{ overflowX: 'auto', border: '1px solid #1e1e26', borderRadius: '6px' }}>
                <table className="lab-table" style={{ fontSize: '0.68rem', margin: 0 }}>
                  <thead>
                    <tr>
                      {csvInfo.columns.slice(0, 8).map((c) => (
                        <th key={c.name} style={{ color: c.name === targetCol ? '#34d399' : undefined }}>
                          {c.name}{c.name === targetCol ? ' ★' : ''}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {csvInfo.preview_rows.slice(0, 3).map((r, i) => (
                      <tr key={i}>
                        {csvInfo.columns.slice(0, 8).map((c) => (
                          <td key={c.name} style={{ fontFamily: 'var(--lab-font-mono)' }}>{r[c.name]}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {error && (
        <div style={{
          padding: '10px 14px', borderRadius: '6px', fontSize: '0.76rem',
          background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.4)', color: '#fca5a5'
        }}>
          <strong>Notice:</strong> {error}
        </div>
      )}

      {/* Results Card */}
      {result && (
        <div className="lab-card" style={{ borderColor: 'rgba(56,189,248,0.32)', padding: '14px 16px' }}>
          <div className="lab-card-header">
            <span className="lab-card-title">{result.dataset} — 7 Models on Exact Same Split</span>
            <span style={{ fontSize: '0.7rem', color: '#9ca3af', fontFamily: 'var(--lab-font-mono)' }}>
              train N={result.train_n} · test N={result.test_n} · {result.n_qubits}q · {result.total_runtime_ms}ms
            </span>
          </div>

          <div style={{
            padding: '9px 12px', borderRadius: '6px', fontSize: '0.76rem', color: '#f4f4f5', lineHeight: 1.45,
            background: result.verdict?.tone === 'emerald' ? 'rgba(16,185,129,0.1)' : result.verdict?.tone === 'amber' ? 'rgba(245,158,11,0.1)' : 'rgba(56,189,248,0.1)',
            border: `1px solid ${result.verdict?.tone === 'emerald' ? 'rgba(16,185,129,0.35)' : result.verdict?.tone === 'amber' ? 'rgba(245,158,11,0.35)' : 'rgba(56,189,248,0.35)'}`
          }}>
            {result.verdict?.text}
          </div>

          {result.warnings?.length > 0 && (
            <div style={{ fontSize: '0.7rem', color: '#a1a1aa', lineHeight: 1.4 }}>
              {result.warnings.map((w, i) => <div key={i}>• {w}</div>)}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
            {result.models.map((m) => {
              const isQ = m.family === 'quantum';
              const pct = Math.max(0, Math.min(100, Number(m.test_accuracy) * 100));
              return (
                <div key={m.key} style={{ display: 'grid', gridTemplateColumns: '235px 1fr 64px 74px', gap: '10px', alignItems: 'center', fontSize: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                    <span style={{
                      fontSize: '0.58rem', fontWeight: 700, padding: '1px 5px', borderRadius: '4px', flexShrink: 0,
                      background: isQ ? 'rgba(56,189,248,0.16)' : 'rgba(16,185,129,0.14)',
                      color: isQ ? '#38bdf8' : '#34d399',
                      border: `1px solid ${isQ ? 'rgba(56,189,248,0.4)' : 'rgba(16,185,129,0.35)'}`
                    }}>
                      {isQ ? 'QML' : 'CLS'}
                    </span>
                    <span style={{ color: '#f4f4f5', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={m.summary}>
                      {m.name}
                    </span>
                    <span style={{
                      fontSize: '0.56rem', padding: '1px 4px', borderRadius: '3px', flexShrink: 0,
                      color: m.uses_svm ? '#fbbf24' : '#a1a1aa', border: '1px solid rgba(255,255,255,0.15)'
                    }}>
                      {m.uses_svm ? 'SVM' : 'No SVM'}
                    </span>
                  </div>
                  <div style={{ background: '#111216', height: '14px', borderRadius: '4px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <div style={{
                      width: `${pct}%`, height: '100%',
                      background: isQ ? 'linear-gradient(90deg, #0ea5e9, #38bdf8)' : 'linear-gradient(90deg, #059669, #34d399)'
                    }} />
                  </div>
                  <span style={{ fontFamily: 'var(--lab-font-mono)', fontWeight: 700, textAlign: 'right', color: '#f4f4f5' }}>
                    {toPct(m.test_accuracy)}
                  </span>
                  <span style={{ fontFamily: 'var(--lab-font-mono)', fontSize: '0.68rem', textAlign: 'right', color: '#9ca3af' }}>
                    {m.runtime_ms}ms
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 10-Seed CI Card */}
      {ciResult && (
        <div className="lab-card" style={{ borderColor: 'rgba(16,185,129,0.35)', padding: '12px 16px', fontSize: '0.76rem', color: '#d1fae5' }}>
          <strong>10-Seed 95% Confidence Interval ({ciResult.dataset}):</strong>{' '}
          PQK = <b>{toPct(ciResult.quantum_summary?.test_accuracy?.mean)}</b> ± {(ciResult.quantum_summary?.test_accuracy?.std * 100).toFixed(1)}% ·{' '}
          RBF-SVM = <b>{toPct(ciResult.baselines_summary?.rbf_svm?.test_accuracy?.mean)}</b> ± {(ciResult.baselines_summary?.rbf_svm?.test_accuracy?.std * 100).toFixed(1)}% ·{' '}
          Paired Q−RBF = <b>{toSignedPts(ciResult.paired_diff_q_minus_rbf?.mean)}</b>{' '}
          (95% CI [{toSignedPts(ciResult.paired_diff_q_minus_rbf?.ci_95?.[0])}, {toSignedPts(ciResult.paired_diff_q_minus_rbf?.ci_95?.[1])}], p={ciResult.paired_diff_q_minus_rbf?.p_value})
        </div>
      )}
    </div>
  );
}
