import React, { useState } from 'react';
import MetricKpiCard from '../common/MetricKpiCard';
import {
  runAdmetAnomalyInBrowser,
  runAdmetAnomalyLab,
  runQsarScreenInBrowser,
  runQsarScreenLab
} from '../../../quantum-engine/labs/chem-bio-phase1-engine';

function triggerDownload(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function ModePill({ fallback, label }) {
  return (
    <span
      style={{
        fontSize: '0.62rem',
        fontWeight: 700,
        padding: '2px 8px',
        borderRadius: '10px',
        background: fallback ? 'rgba(245,158,11,0.16)' : 'rgba(16,185,129,0.16)',
        border: fallback ? '1px solid rgba(245,158,11,0.45)' : '1px solid rgba(16,185,129,0.45)',
        color: fallback ? '#fbbf24' : '#34d399'
      }}
    >
      {fallback ? 'BROWSER FALLBACK (OFFLINE)' : label || 'FASTAPI SCIENTIFIC BACKEND'}
    </span>
  );
}

function GramHeatmap({ matrix, labels }) {
  if (!matrix?.length) return null;
  const n = matrix.length;
  const cell = Math.max(12, Math.floor(240 / n));
  const labelW = 54;
  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px', overflowX: 'auto' }}>
      <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8', marginBottom: '6px' }}>
        4Q ZZ Quantum Kernel Gram Matrix (K_ij = |⟨φ(x_i)|φ(x_j)⟩|²)
      </div>
      <svg width={labelW + n * cell + 8} height={n * cell + 28} style={{ display: 'block' }}>
        {matrix.map((row, r) => (
          <g key={r}>
            <text x={labelW - 4} y={r * cell + cell * 0.7} fill="#94a3b8" fontSize="7" fontFamily="monospace" textAnchor="end">
              {labels?.[r] || `m${r}`}
            </text>
            {row.map((val, c) => {
              const alpha = Math.min(1, Math.max(0.05, Number(val)));
              return (
                <rect
                  key={c}
                  x={labelW + c * cell}
                  y={r * cell}
                  width={cell - 1}
                  height={cell - 1}
                  fill={`rgba(56,189,248,${alpha.toFixed(2)})`}
                  rx="2"
                >
                  <title>{`${labels?.[r]} vs ${labels?.[c]}: ${val}`}</title>
                </rect>
              );
            })}
          </g>
        ))}
        <text x={labelW + (n * cell) / 2} y={n * cell + 16} fill="#64748b" fontSize="7.5" textAnchor="middle">
          Training Ligands (Diagonal = 1.000)
        </text>
      </svg>
    </div>
  );
}

function RocPlot({ quantumPts, classicalPts }) {
  const w = 360;
  const h = 190;
  const pad = { l: 38, r: 14, t: 14, b: 28 };
  const mx = (x) => pad.l + x * (w - pad.l - pad.r);
  const my = (y) => h - pad.b - y * (h - pad.t - pad.b);
  const pathOf = (pts) => (pts || []).map((p, i) => `${i === 0 ? 'M' : 'L'} ${mx(p.fpr).toFixed(1)} ${my(p.tpr).toFixed(1)}`).join(' ');
  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8' }}>ROC Curve (Held-Out ADMET Evaluation)</span>
        <div style={{ fontSize: '0.62rem', display: 'flex', gap: '8px' }}>
          <span style={{ color: '#10b981' }}>● Quantum 1-Class</span>
          <span style={{ color: '#f59e0b' }}>● Classical Baseline</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#0c0e13', borderRadius: '4px', display: 'block' }}>
        <line x1={mx(0)} y1={my(0)} x2={mx(1)} y2={my(1)} stroke="rgba(148,163,184,0.28)" strokeDasharray="4 4" />
        {quantumPts?.length > 1 && <path d={pathOf(quantumPts)} fill="none" stroke="#10b981" strokeWidth="2.2" />}
        {classicalPts?.length > 1 && <path d={pathOf(classicalPts)} fill="none" stroke="#f59e0b" strokeWidth="1.8" strokeDasharray="4 3" />}
        <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8" textAnchor="middle">False Positive Rate</text>
        <text x={11} y={h / 2} fill="#94a3b8" fontSize="8" textAnchor="middle" transform={`rotate(-90 11 ${h / 2})`}>True Positive Rate</text>
      </svg>
    </div>
  );
}

function HistogramPlot({ bins, nEval }) {
  const maxVal = Math.max(1, ...(bins || []).map((b) => Math.max(b.safe, b.toxic)));
  const totalCount = (bins || []).reduce((s, b) => s + (b.safe || 0) + (b.toxic || 0), 0);
  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '4px' }}>
        <span style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8' }}>
          Held-Out Quantum Anomaly Score Histogram (n = {nEval ?? totalCount})
        </span>
        <div style={{ fontSize: '0.62rem', display: 'flex', gap: '8px' }}>
          <span style={{ color: '#34d399' }}>■ Safe</span>
          <span style={{ color: '#f43f5e' }}>■ Toxic Alert</span>
        </div>
      </div>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', height: '140px', padding: '8px 4px 0' }}>
        {(bins || []).map((b) => (
          <div key={b.bin} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
            <div style={{ display: 'flex', gap: '3px', alignItems: 'flex-end', width: '100%', justifyContent: 'center', height: '115px' }}>
              <div title={`Safe: ${b.safe}`} style={{ width: '40%', background: '#34d399', height: `${(b.safe / maxVal) * 100}%`, borderRadius: '2px 2px 0 0', minHeight: b.safe ? '4px' : 0 }} />
              <div title={`Toxic: ${b.toxic}`} style={{ width: '40%', background: '#f43f5e', height: `${(b.toxic / maxVal) * 100}%`, borderRadius: '2px 2px 0 0', minHeight: b.toxic ? '4px' : 0 }} />
            </div>
            <span style={{ fontSize: '0.6rem', color: '#94a3b8', marginTop: '4px', fontFamily: 'monospace' }}>{b.bin}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TrackBPharmaTab() {
  const [sub, setSub] = useState('qsar');
  const [customSmi, setCustomSmi] = useState('');
  const [seed, setSeed] = useState(42);
  const [zzReps, setZzReps] = useState(2);
  const [decThresh, setDecThresh] = useState(0.0);
  const [qsarBusy, setQsarBusy] = useState(false);
  const [qsarRes, setQsarRes] = useState(() => runQsarScreenInBrowser({ seed: 42, zz_reps: 2, decision_threshold: 0.0 }));

  const [threshPct, setThreshPct] = useState(85);
  const [admetBusy, setAdmetBusy] = useState(false);
  const [admetRes, setAdmetRes] = useState(() => runAdmetAnomalyInBrowser({ seed: 42, threshold_pct: 85 }));

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCustomSmi(text);
  };

  const runQsar = async () => {
    setQsarBusy(true);
    try {
      setQsarRes(await runQsarScreenLab({ custom_smiles_text: customSmi || null, seed, zz_reps: zzReps, decision_threshold: decThresh }));
    } finally {
      setQsarBusy(false);
    }
  };

  const runAdmet = async () => {
    setAdmetBusy(true);
    try {
      setAdmetRes(await runAdmetAnomalyLab({ custom_smiles_text: customSmi || null, seed, threshold_pct: threshPct }));
    } finally {
      setAdmetBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button className={`lab-toggle-btn ${sub === 'qsar' ? 'active' : ''}`} onClick={() => setSub('qsar')}>
          B.1 QSAR Ligand Screening (QUBO + 4Q QSVM)
        </button>
        <button className={`lab-toggle-btn ${sub === 'admet' ? 'active' : ''}`} onClick={() => setSub('admet')}>
          B.2 ADMET Toxicity Anomaly (One-Class QKernel)
        </button>
      </div>

      {/* Shared optional custom .smi uploader */}
      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Optional Custom <code>.smi</code> Upload or Paste (format: <code>SMILES Name Label(0/1)</code> — falls back to built-in 24/26 real drug library if empty)
          </div>
          <label className="lab-toggle-btn" style={{ cursor: 'pointer', fontSize: '0.68rem', padding: '4px 10px' }}>
            Upload .smi / .smiles
            <input type="file" accept=".smi,.smiles,.txt,.csv" onChange={handleFileUpload} style={{ display: 'none' }} />
          </label>
        </div>
        {customSmi && (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <textarea
              value={customSmi}
              onChange={(e) => setCustomSmi(e.target.value)}
              rows={3}
              style={{ flex: 1, background: '#0c0e13', color: '#e2e8f0', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '6px', fontSize: '0.66rem', fontFamily: 'monospace' }}
            />
            <button className="lab-toggle-btn" onClick={() => setCustomSmi('')} style={{ fontSize: '0.68rem' }}>Clear</button>
          </div>
        )}
      </div>

      {sub === 'qsar' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                ZZ Reps:
                <select className="lab-select" value={zzReps} onChange={(e) => setZzReps(Number(e.target.value))} style={{ marginLeft: '6px' }}>
                  <option value={1}>1 Layer</option>
                  <option value={2}>2 Layers</option>
                  <option value={3}>3 Layers</option>
                </select>
              </label>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                Seed:
                <input type="number" className="lab-select" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} style={{ width: '64px', marginLeft: '6px' }} />
              </label>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                Decision Threshold: <strong>{decThresh.toFixed(2)}</strong>
                <input type="range" min={-0.6} max={0.6} step={0.05} value={decThresh} onChange={(e) => setDecThresh(Number(e.target.value))} style={{ marginLeft: '6px', verticalAlign: 'middle', width: '78px' }} />
              </label>
              <button className="lab-btn-primary" onClick={runQsar} disabled={qsarBusy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
                {qsarBusy ? 'Screening…' : 'Run QUBO + QSVM Screen'}
              </button>
            </div>
            <ModePill fallback={qsarRes.browser_fallback} label="FASTAPI QSVM + SKLEARN" />
          </div>

          <div style={{ fontSize: '0.67rem', color: '#475569', background: '#f8fafc', border: '1px solid #d8e0ea', borderRadius: '5px', padding: '6px 10px', lineHeight: 1.4 }}>
            <strong>Threshold vs. ROC-AUC:</strong> ROC-AUC measures ranking quality across all thresholds, whereas Acc &amp; F1 depend on Decision Threshold = <code>{(qsarRes.decision_threshold ?? decThresh).toFixed(2)}</code>.
            {qsarRes.misclassified_test?.length
              ? ` Misclassified test point(s): ${qsarRes.misclassified_test.map((m) => `${m.name} (${m.score})`).join(', ')}. `
              : ' Zero misclassified test points at this threshold. '}
            Small educational {qsarRes.n_train} train / {qsarRes.n_test} test benchmark — classical RBF-SVM &amp; LogReg serve as fair baselines (no quantum advantage claimed).
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="QSVM 4Q ZZ (Sim. statevector)" value={`${(qsarRes.models.qsvm_zz_4q.roc_auc * 100).toFixed(1)}%`} subtext={`ROC-AUC · F1 ${(qsarRes.models.qsvm_zz_4q.f1 * 100).toFixed(1)}% · Acc ${(qsarRes.models.qsvm_zz_4q.accuracy * 100).toFixed(1)}%`} highlight="cyan" />
            <MetricKpiCard label="RBF-SVM (Classical)" value={`${(qsarRes.models.classical_rbf_svm.roc_auc * 100).toFixed(1)}%`} subtext={`ROC-AUC · F1 ${(qsarRes.models.classical_rbf_svm.f1 * 100).toFixed(1)}% · Acc ${(qsarRes.models.classical_rbf_svm.accuracy * 100).toFixed(1)}%`} highlight="amber" />
            <MetricKpiCard label="LogReg (Classical)" value={`${(qsarRes.models.classical_logreg.roc_auc * 100).toFixed(1)}%`} subtext={`ROC-AUC · F1 ${(qsarRes.models.classical_logreg.f1 * 100).toFixed(1)}% · Acc ${(qsarRes.models.classical_logreg.accuracy * 100).toFixed(1)}%`} highlight="emerald" />
            <MetricKpiCard label="QUBO Selected (k=4, Sim.)" value={qsarRes.qubo_selection.qubo_features.join(', ')} subtext={`Energy ${qsarRes.qubo_selection.qubo_best_energy}`} highlight="cyan" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            <GramHeatmap matrix={qsarRes.kernel_gram_matrix} labels={qsarRes.kernel_labels} />
            <div className="lab-card" style={{ padding: '12px 14px' }}>
              <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8', marginBottom: '8px' }}>
                QUBO vs. Classical Variance Descriptor Selection
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)', marginBottom: '8px' }}>
                <div><strong>QUBO Subset (relevance − redundancy):</strong> <span style={{ color: '#34d399', fontFamily: 'monospace' }}>{qsarRes.qubo_selection.qubo_features.join(' · ')}</span></div>
                <div style={{ marginTop: '4px' }}><strong>Classical Variance Baseline:</strong> <span style={{ color: '#fbbf24', fontFamily: 'monospace' }}>{qsarRes.qubo_selection.classical_var_features.join(' · ')}</span></div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                {Object.entries(qsarRes.qubo_selection.relevance).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.68rem', fontFamily: 'monospace' }}>
                    <span style={{ width: '115px', color: qsarRes.qubo_selection.qubo_features.includes(k) ? '#34d399' : '#94a3b8' }}>{k}</span>
                    <div style={{ flex: 1, height: '8px', background: '#0c0e13', borderRadius: '4px', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.min(100, v * 100)}%`, height: '100%', background: qsarRes.qubo_selection.qubo_features.includes(k) ? '#10b981' : '#64748b' }} />
                    </div>
                    <span style={{ width: '40px', textAlign: 'right' }}>{v.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lab-card" style={{ padding: '12px 14px', overflowX: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#f4f4f5' }}>
                Ranked Ligand Screening Table ({qsarRes.n_ligands} ligands · {qsarRes.n_train} train / {qsarRes.n_test} test)
              </span>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button className="lab-toggle-btn" onClick={() => triggerDownload('qsar_zz_4q.qasm', qsarRes.qasm_export)}>⬇ OpenQASM</button>
                <button
                  className="lab-toggle-btn"
                  onClick={() => {
                    const csv = ['name,group,split,true_active,qsvm_score,mw,clogp,tpsa,lipinski_violations', ...qsarRes.ranking.map((r) => `${r.name},${r.group},${r.split},${r.true_active},${r.qsvm_score},${r.mw},${r.clogp},${r.tpsa},${r.lipinski_violations}`)].join('\n');
                    triggerDownload('qsar_screening_ranking.csv', csv, 'text/csv');
                  }}
                >
                  ⬇ Ranking CSV
                </button>
                <button className="lab-toggle-btn" onClick={() => triggerDownload('qsar_report.json', JSON.stringify(qsarRes, null, 2), 'application/json')}>⬇ JSON Report</button>
              </div>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.68rem', fontFamily: 'monospace' }}>
              <thead>
                <tr style={{ color: '#94a3b8', borderBottom: '1px solid var(--lab-border)', textAlign: 'left' }}>
                  <th style={{ padding: '4px 6px' }}>Ligand</th>
                  <th style={{ padding: '4px 6px' }}>Split</th>
                  <th style={{ padding: '4px 6px' }}>True</th>
                  <th style={{ padding: '4px 6px' }}>QSVM Score</th>
                  <th style={{ padding: '4px 6px' }}>MW</th>
                  <th style={{ padding: '4px 6px' }}>cLogP</th>
                  <th style={{ padding: '4px 6px' }}>TPSA</th>
                  <th style={{ padding: '4px 6px' }}>Ro5 Violations</th>
                </tr>
              </thead>
              <tbody>
                {qsarRes.ranking.slice(0, 14).map((r) => (
                  <tr key={`${r.name}-${r.smiles}`} style={{ borderBottom: '1px solid rgba(148,163,184,0.08)' }}>
                    <td style={{ padding: '4px 6px', color: '#e2e8f0' }}>{r.name}</td>
                    <td style={{ padding: '4px 6px', color: r.split === 'test' ? '#fbbf24' : '#64748b' }}>{r.split}</td>
                    <td style={{ padding: '4px 6px', color: r.true_active ? '#34d399' : '#94a3b8' }}>{r.true_active ? 'Active' : 'Inactive'}</td>
                    <td style={{ padding: '4px 6px', color: r.qsvm_score >= 0 ? '#38bdf8' : '#f43f5e' }}>{r.qsvm_score.toFixed(3)}</td>
                    <td style={{ padding: '4px 6px' }}>{r.mw}</td>
                    <td style={{ padding: '4px 6px' }}>{r.clogp}</td>
                    <td style={{ padding: '4px 6px' }}>{r.tpsa}</td>
                    <td style={{ padding: '4px 6px', color: r.lipinski_violations === 0 ? '#34d399' : '#f59e0b' }}>{r.lipinski_violations}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {sub === 'admet' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                Toxicity Threshold: <strong>{(threshPct / 100).toFixed(2)}</strong>
                <input type="range" min={15} max={90} value={threshPct} onChange={(e) => setThreshPct(Number(e.target.value))} style={{ marginLeft: '8px', verticalAlign: 'middle' }} />
              </label>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                Seed:
                <input type="number" className="lab-select" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} style={{ width: '64px', marginLeft: '6px' }} />
              </label>
              <button className="lab-btn-primary" onClick={runAdmet} disabled={admetBusy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
                {admetBusy ? 'Scoring…' : 'Run ADMET Detector'}
              </button>
            </div>
            <ModePill fallback={admetRes.browser_fallback} label="FASTAPI ONE-CLASS QKERNEL" />
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Q1-Class (Sim. statevector)" value={`${(admetRes.metrics.quantum_oneclass.roc_auc * 100).toFixed(1)}%`} subtext={`F1 ${(admetRes.metrics.quantum_oneclass.f1_at_thresh * 100).toFixed(1)}% · Recall ${(admetRes.metrics.quantum_oneclass.recall_at_thresh * 100).toFixed(1)}% · FPR ${((admetRes.metrics.quantum_oneclass.fpr_at_thresh ?? 0) * 100).toFixed(1)}% · Spec ${((admetRes.metrics.quantum_oneclass.specificity_at_thresh ?? 0) * 100).toFixed(1)}%`} highlight="emerald" />
            <MetricKpiCard label="PCA-AE Baseline (Classical)" value={`${(admetRes.metrics.classical_pca_ae.roc_auc * 100).toFixed(1)}%`} subtext={`F1 ${(admetRes.metrics.classical_pca_ae.f1_at_thresh * 100).toFixed(1)}% · FPR ${((admetRes.metrics.classical_pca_ae.fpr_at_thresh ?? 0) * 100).toFixed(1)}%`} highlight="amber" />
            <MetricKpiCard label="Isolation Forest (Classical)" value={admetRes.metrics.classical_iforest.roc_auc !== null ? `${(admetRes.metrics.classical_iforest.roc_auc * 100).toFixed(1)}%` : 'Backend Only'} subtext="scikit-learn baseline" highlight="cyan" />
            <MetricKpiCard label="Small Benchmark (Held-Out)" value={`${admetRes.n_safe_train} / ${admetRes.n_eval}`} subtext={`n = ${admetRes.n_eval} held-out · Youden's J ≈ ${admetRes.recommended_threshold ?? 0.85}`} highlight="cyan" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            <HistogramPlot bins={admetRes.histogram} nEval={admetRes.n_eval} />
            <RocPlot quantumPts={admetRes.roc_quantum} classicalPts={admetRes.roc_classical_pca} />
          </div>

          <div className="lab-card" style={{ padding: '12px 14px', overflowX: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#f4f4f5' }}>Held-Out Eval Compounds (n = {admetRes.compounds?.length || 0} — matches histogram counts 1:1)</span>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button className="lab-toggle-btn" onClick={() => triggerDownload('admet_oneclass_qkernel.qasm', admetRes.qasm_export)}>⬇ OpenQASM</button>
                <button
                  className="lab-toggle-btn"
                  onClick={() => {
                    const csv = ['name,split,true_toxic,q_anomaly_score,pca_recon_score,flagged,mw,clogp,tpsa', ...admetRes.compounds.map((c) => `${c.name},${c.split},${c.true_toxic},${c.q_anomaly_score},${c.pca_recon_score},${c.flagged},${c.mw},${c.clogp},${c.tpsa}`)].join('\n');
                    triggerDownload('admet_flagged_compounds.csv', csv, 'text/csv');
                  }}
                >
                  ⬇ Flagged CSV
                </button>
                <button className="lab-toggle-btn" onClick={() => triggerDownload('admet_report.json', JSON.stringify(admetRes, null, 2), 'application/json')}>⬇ JSON Report</button>
              </div>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.68rem', fontFamily: 'monospace' }}>
              <thead>
                <tr style={{ color: '#94a3b8', borderBottom: '1px solid var(--lab-border)', textAlign: 'left' }}>
                  <th style={{ padding: '4px 6px' }}>Compound</th>
                  <th style={{ padding: '4px 6px' }}>True Label</th>
                  <th style={{ padding: '4px 6px' }}>Quantum Score</th>
                  <th style={{ padding: '4px 6px' }}>Classical Score</th>
                  <th style={{ padding: '4px 6px' }}>Status</th>
                  <th style={{ padding: '4px 6px' }}>MW / cLogP</th>
                </tr>
              </thead>
              <tbody>
                {admetRes.compounds.slice(0, 12).map((c) => (
                  <tr key={`${c.name}-${c.smiles}`} style={{ borderBottom: '1px solid rgba(148,163,184,0.08)' }}>
                    <td style={{ padding: '4px 6px', color: '#e2e8f0' }}>{c.name}</td>
                    <td style={{ padding: '4px 6px', color: c.true_toxic ? '#f43f5e' : '#34d399' }}>{c.true_toxic ? 'Toxic' : 'Safe'}</td>
                    <td style={{ padding: '4px 6px', color: '#38bdf8' }}>{c.q_anomaly_score.toFixed(3)}</td>
                    <td style={{ padding: '4px 6px', color: '#fbbf24' }}>{c.pca_recon_score.toFixed(3)}</td>
                    <td style={{ padding: '4px 6px', color: c.flagged ? '#f43f5e' : '#94a3b8' }}>{c.flagged ? 'FLAGGED' : 'OK'}</td>
                    <td style={{ padding: '4px 6px' }}>{c.mw} / {c.clogp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
