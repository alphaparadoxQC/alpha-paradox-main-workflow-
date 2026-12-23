import React, { useState } from 'react';
import MetricKpiCard from '../common/MetricKpiCard';
import {
  runMultiOmicsInBrowser,
  runMultiOmicsLab
} from '../../../quantum-engine/labs/chem-bio-phase3-engine';

function triggerDownload(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function EmbeddingScatterSvg({ points, labels }) {
  const w = 360;
  const h = 210;
  const pad = 28;
  if (!points?.length) return null;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs) - 0.3;
  const maxX = Math.max(...xs) + 0.3;
  const minY = Math.min(...ys) - 0.3;
  const maxY = Math.max(...ys) + 0.3;
  const mx = (x) => pad + ((x - minX) / Math.max(1e-4, maxX - minX)) * (w - 2 * pad);
  const my = (y) => h - pad - ((y - minY) / Math.max(1e-4, maxY - minY)) * (h - 2 * pad);

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8' }}>
          2D Sample Embedding (QUBO-Selected Biomarkers)
        </span>
        <div style={{ fontSize: '0.62rem', display: 'flex', gap: '8px' }}>
          <span style={{ color: '#38bdf8' }}>● Control (0)</span>
          <span style={{ color: '#f43f5e' }}>● Case (1)</span>
          <span style={{ color: '#e2e8f0' }}>○ Test</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        <line x1={pad} y1={my(0)} x2={w - pad} y2={my(0)} stroke="rgba(148,163,184,0.16)" />
        <line x1={mx(0)} y1={pad} x2={mx(0)} y2={h - pad} stroke="rgba(148,163,184,0.16)" />
        {points.map((p, i) => (
          <circle
            key={i}
            cx={mx(p.x)}
            cy={my(p.y)}
            r={p.split === 'test' ? 5.2 : 4}
            fill={p.label === 1 ? '#f43f5e' : '#38bdf8'}
            fillOpacity={p.split === 'test' ? 0.95 : 0.65}
            stroke={p.split === 'test' ? '#f8fafc' : 'none'}
            strokeWidth={p.split === 'test' ? 1.4 : 0}
          />
        ))}
        <text x={w / 2} y={h - 6} fill="#64748b" fontSize="7.5" textAnchor="middle">{labels?.[0] || 'PC1 / Biomarker 1'}</text>
      </svg>
    </div>
  );
}

export default function TrackCMultiOmicsTab() {
  const [csvText, setCsvText] = useState('');
  const [kGenes, setKGenes] = useState(4);
  const [seed, setSeed] = useState(42);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(() => runMultiOmicsInBrowser({ seed: 42, k_genes: 4 }));

  const handleUpload = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setCsvText(await f.text());
  };

  const handleRun = async () => {
    setBusy(true);
    try {
      setRes(await runMultiOmicsLab({ custom_csv_text: csvText || null, seed, k_genes: kGenes }));
    } finally {
      setBusy(false);
    }
  };

  const isFallback = Boolean(res.browser_fallback);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Top-k Biomarkers:
            <select className="lab-select" value={kGenes} onChange={(e) => setKGenes(Number(e.target.value))} style={{ marginLeft: '6px' }}>
              <option value={2}>2 Genes (2Q)</option>
              <option value={3}>3 Genes (3Q)</option>
              <option value={4}>4 Genes (4Q)</option>
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Seed:
            <input type="number" className="lab-select" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} style={{ width: '58px', marginLeft: '6px' }} />
          </label>
          <label className="lab-toggle-btn" style={{ cursor: 'pointer', fontSize: '0.68rem', padding: '4px 10px' }}>
            Upload RNA-seq (.csv/.tsv)
            <input type="file" accept=".csv,.tsv,.txt" onChange={handleUpload} style={{ display: 'none' }} />
          </label>
          {csvText && (
            <button className="lab-toggle-btn" style={{ fontSize: '0.64rem' }} onClick={() => setCsvText('')}>Clear CSV</button>
          )}
          <button className="lab-btn-primary" onClick={handleRun} disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
            {busy ? 'Analyzing…' : 'Run Omics Pipeline'}
          </button>
        </div>
        <span
          style={{
            fontSize: '0.62rem', fontWeight: 700, padding: '2px 8px', borderRadius: '10px',
            background: isFallback ? 'rgba(245,158,11,0.16)' : 'rgba(16,185,129,0.16)',
            border: isFallback ? '1px solid rgba(245,158,11,0.45)' : '1px solid rgba(16,185,129,0.45)',
            color: isFallback ? '#fbbf24' : '#34d399'
          }}
        >
          {isFallback ? 'BROWSER FALLBACK (OFFLINE)' : 'FASTAPI QUBO + QSVM OMICS'}
        </span>
      </div>

      <div className="lab-kpi-grid">
        <MetricKpiCard label="QSVM (QUBO Biomarkers)" value={`${(res.models.qsvm_qubo_4q.roc_auc * 100).toFixed(1)}% AUC`} subtext={`F1 ${(res.models.qsvm_qubo_4q.f1 * 100).toFixed(1)}% · Acc ${(res.models.qsvm_qubo_4q.accuracy * 100).toFixed(1)}%`} highlight="cyan" />
        <MetricKpiCard label="Classical L1-LogReg (All)" value={`${(res.models.classical_l1_logreg.roc_auc * 100).toFixed(1)}% AUC`} subtext={`F1 ${(res.models.classical_l1_logreg.f1 * 100).toFixed(1)}%`} highlight="emerald" />
        <MetricKpiCard label="Classical PCA + RBF-SVM" value={`${(res.models.classical_pca_rbf.roc_auc * 100).toFixed(1)}% AUC`} subtext={`F1 ${(res.models.classical_pca_rbf.f1 * 100).toFixed(1)}%`} highlight="amber" />
        <MetricKpiCard label="Selected Genes (k)" value={res.selected_genes.join(', ')} subtext={`${res.n_samples} samples × ${res.n_genes} genes`} highlight="cyan" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '1rem' }}>
        <EmbeddingScatterSvg points={res.embedding_2d} labels={res.selected_genes} />
        <div className="lab-card" style={{ padding: '12px 14px' }}>
          <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8', marginBottom: '8px' }}>
            Gene Relevance Ranking (Train-Only StandardScaler)
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontFamily: 'monospace', fontSize: '0.67rem' }}>
            {res.gene_ranking.slice(0, 10).map((g) => (
              <div key={g.gene} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '68px', color: g.selected ? '#34d399' : '#94a3b8', fontWeight: g.selected ? 700 : 400 }}>{g.gene}</span>
                <div style={{ flex: 1, height: '8px', background: '#0c0e13', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.min(100, g.relevance * 100)}%`, height: '100%', background: g.selected ? '#10b981' : '#475569' }} />
                </div>
                <span style={{ width: '42px', textAlign: 'right' }}>{g.relevance.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
        <span style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)', fontFamily: 'monospace' }}>{res.formulas.join('  |  ')}</span>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button className="lab-toggle-btn" onClick={() => triggerDownload('omics_qsvm.qasm', res.qasm_export)}>⬇ OpenQASM</button>
          <button
            className="lab-toggle-btn"
            onClick={() => {
              const csv = ['gene,relevance,selected', ...res.gene_ranking.map((g) => `${g.gene},${g.relevance},${g.selected}`)].join('\n');
              triggerDownload('selected_biomarkers.csv', csv, 'text/csv');
            }}
          >
            ⬇ Genes CSV
          </button>
          <button className="lab-toggle-btn" onClick={() => triggerDownload('multi_omics_report.json', JSON.stringify(res, null, 2), 'application/json')}>⬇ JSON</button>
        </div>
      </div>
    </div>
  );
}
