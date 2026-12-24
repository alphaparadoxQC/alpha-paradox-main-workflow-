import React, { useState } from 'react';
import { downloadRunArtifact, predictUnseenSample } from '../../../quantum-engine/labs/universal-labs-api';

export function DownloadArtifactBar({ runId, availableExports = [], label = 'Student Deliverables & Exports' }) {
  const [downloading, setDownloading] = useState(null);
  const [status, setStatus] = useState(null);

  if (!runId) return null;
  const exportList = Array.from(new Set([...(availableExports || []), 'reproduce_script.py', 'reproducibility_report.json']));

  const handleDownload = async (kind) => {
    setDownloading(kind);
    setStatus(null);
    try {
      const fname = await downloadRunArtifact(runId, kind);
      setStatus(`Downloaded ${fname}`);
    } catch (err) {
      setStatus(`Export error: ${err.message}`);
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div
      className="lab-card"
      style={{
        padding: '10px 14px',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        borderColor: 'rgba(16, 185, 129, 0.28)'
      }}
    >
      <div>
        <div style={{ fontSize: '0.74rem', fontWeight: '700', color: '#34d399' }}>{label}</div>
        <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>
          {status || `Run ID: ${runId} — download verified datasets, masks, SVG diagrams, QASM circuits, weights & Python scripts`}
        </div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {exportList.map((kind) => (
          <button
            key={kind}
            type="button"
            className="lab-toggle-btn"
            onClick={() => handleDownload(kind)}
            disabled={downloading === kind}
            style={{
              fontSize: '0.68rem',
              padding: '4px 10px',
              borderColor: 'rgba(0, 229, 255, 0.3)',
              color: downloading === kind ? '#fbbf24' : '#e2e8f0'
            }}
          >
            {downloading === kind ? 'Exporting...' : `⬇ ${kind}`}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ConfusionMatrixCard({ matrix = [], labels = [], title = 'Confusion Matrix' }) {
  if (!matrix || matrix.length === 0) return null;
  const maxVal = Math.max(1, ...matrix.flat());
  return (
    <div className="lab-card">
      <div className="lab-card-header">
        <span className="lab-card-title">{title}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${matrix.length}, minmax(48px, 1fr))`, gap: '4px' }}>
        {matrix.flatMap((row, r) =>
          row.map((val, c) => {
            const isDiag = r === c;
            const alpha = 0.15 + 0.72 * (val / maxVal);
            return (
              <div
                key={`${r}-${c}`}
                style={{
                  padding: '10px 6px',
                  borderRadius: '4px',
                  textAlign: 'center',
                  background: isDiag ? `rgba(16, 185, 129, ${alpha})` : `rgba(239, 68, 68, ${alpha * 0.75})`,
                  border: '1px solid rgba(15,23,42,0.14)',
                  fontFamily: 'var(--lab-font-mono)'
                }}
              >
                <div style={{ fontSize: '0.9rem', fontWeight: '700', color: alpha > 0.48 ? '#ffffff' : '#0f172a' }}>{val}</div>
                <div style={{ fontSize: '0.58rem', color: alpha > 0.48 ? 'rgba(255,255,255,0.92)' : '#334155' }}>
                  T:{labels[r] ?? r} / P:{labels[c] ?? c}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function RocCurveSvg({ points = [], rocAuc = 0, title = 'ROC-AUC Curve' }) {
  if (!points || points.length < 2) return null;
  const w = 340, h = 210, pad = 32;
  const toX = (v) => pad + v * (w - 2 * pad);
  const toY = (v) => h - pad - v * (h - 2 * pad);
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.fpr)} ${toY(p.tpr)}`).join(' ');
  return (
    <div className="lab-card">
      <div className="lab-card-header">
        <span className="lab-card-title">{title} (AUC = {rocAuc})</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
        <rect x={pad} y={12} width={w - 2 * pad} height={h - pad - 12} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
        <line x1={pad} y1={h - pad} x2={w - pad} y2={12} stroke="#475569" strokeDasharray="4,4" strokeWidth="1.2" />
        <path d={path} fill="none" stroke="#00e5ff" strokeWidth="2.4" />
        <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">False Positive Rate (FPR → 1.0)</text>
      </svg>
    </div>
  );
}

export function Heatmap2DSvg({ grid = [], title = 'Matrix / Field Heatmap', accent = 'cyan' }) {
  if (!grid || grid.length === 0) return null;
  const flat = grid.flat().map(Number);
  const lo = Math.min(...flat);
  const hi = Math.max(...flat);
  const span = hi - lo || 1;
  const cols = grid[0].length;
  return (
    <div className="lab-card">
      <div className="lab-card-header">
        <span className="lab-card-title">{title}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: '1px', height: '200px', background: '#09090b', padding: '2px', borderRadius: '4px' }}>
        {grid.flatMap((row, r) =>
          row.map((val, c) => {
            const norm = (Number(val) - lo) / span;
            const rgb = accent === 'emerald'
              ? `rgba(16, 185, 129, ${0.12 + 0.88 * norm})`
              : accent === 'amber'
                ? `rgba(245, 158, 11, ${0.12 + 0.88 * norm})`
                : `rgba(56, 189, 248, ${0.12 + 0.88 * norm})`;
            return <div key={`${r}-${c}`} style={{ background: rgb }} title={`[${r},${c}] = ${val}`} />;
          })
        )}
      </div>
    </div>
  );
}

export function PersistenceBarcodeAndDiagramSvg({ pairs = [], maxEps = 2.0 }) {
  if (!pairs || pairs.length === 0) return null;
  const colors = { 0: '#38bdf8', 1: '#10b981', 2: '#f59e0b' };
  const bars = pairs.slice(0, 26);
  const w = 340, h = 210, pad = 28;
  const toCoord = (v) => pad + Math.min(1, Math.max(0, v / Math.max(0.2, maxEps))) * (w - 2 * pad);
  const toY = (v) => h - pad - Math.min(1, Math.max(0, v / Math.max(0.2, maxEps))) * (h - 2 * pad);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
      <div className="lab-card">
        <div className="lab-card-header"><span className="lab-card-title">Persistence Barcode (H₀ Cyan · H₁ Green · H₂ Amber)</span></div>
        <svg viewBox={`0 0 ${w} ${Math.max(150, bars.length * 7 + 30)}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px' }}>
          {bars.map((p, i) => (
            <line
              key={i}
              x1={toCoord(p.birth)}
              y1={16 + i * 7}
              x2={Math.max(toCoord(p.birth) + 2, toCoord(p.death))}
              y2={16 + i * 7}
              stroke={colors[p.dim] || '#fff'}
              strokeWidth="4"
            />
          ))}
        </svg>
      </div>
      <div className="lab-card">
        <div className="lab-card-header"><span className="lab-card-title">Persistence Diagram (Birth vs Death)</span></div>
        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px' }}>
          <rect x={pad} y={12} width={w - 2 * pad} height={h - pad - 12} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
          <line x1={pad} y1={h - pad} x2={w - pad} y2={12} stroke="#475569" strokeDasharray="4,4" />
          {pairs.slice(0, 60).map((p, i) => (
            <circle key={i} cx={toCoord(p.birth)} cy={toY(p.death)} r={4} fill={colors[p.dim] || '#fff'} stroke="#000" />
          ))}
          <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">Birth ε → (vertical: Death ε)</text>
        </svg>
      </div>
    </div>
  );
}

export function ParetoFrontierSvg({ candidates = [] }) {
  if (!candidates || candidates.length === 0) return null;
  const w = 420, h = 210, pad = 34;
  const maxCnot = Math.max(4, ...candidates.map((c) => c.cnot_depth));
  const xAt = (c) => pad + (c / maxCnot) * (w - 2 * pad);
  const yAt = (acc) => h - pad - (acc / 100) * (h - 2 * pad);
  const paretoPts = candidates.filter((c) => c.is_pareto).sort((a, b) => a.cnot_depth - b.cnot_depth);
  const pLine = paretoPts.map((c, i) => `${i === 0 ? 'M' : 'L'} ${xAt(c.cnot_depth)} ${yAt(c.test_acc_pct)}`).join(' ');
  return (
    <div className="lab-card">
      <div className="lab-card-header"><span className="lab-card-title">Quantum NAS Pareto Frontier (Test Acc % vs CNOT Depth)</span></div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px' }}>
        <rect x={pad} y={12} width={w - 2 * pad} height={h - pad - 12} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
        {pLine && <path d={pLine} fill="none" stroke="#10b981" strokeWidth="2" strokeDasharray="4,3" />}
        {candidates.map((c, i) => (
          <g key={i}>
            <circle cx={xAt(c.cnot_depth)} cy={yAt(c.test_acc_pct)} r={c.is_pareto ? 5.5 : 4} fill={c.is_pareto ? '#10b981' : '#64748b'} stroke="#000" />
            <text x={xAt(c.cnot_depth) + 7} y={yAt(c.test_acc_pct) + 3} fill="#e2e8f0" fontSize="8">{c.name}</text>
          </g>
        ))}
        <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">CNOT Depth (Lower is Better) vs Accuracy %</text>
      </svg>
    </div>
  );
}

export function UnseenSampleProbeCard({ runId, defaultSample = '1.2, -0.4, 0.8, 0.3', title = 'Probe Unseen Researcher Input' }) {
  const [text, setText] = useState(defaultSample);
  const [loading, setLoading] = useState(false);
  const [pred, setPred] = useState(null);
  const [err, setErr] = useState(null);

  if (!runId) return null;

  const handlePredict = async () => {
    setLoading(true);
    setErr(null);
    try {
      const vec = text.split(',').map((s) => {
        const n = Number(s.trim());
        return Number.isFinite(n) ? n : s.trim();
      });
      const out = await predictUnseenSample(runId, vec);
      setPred(out);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="lab-card" style={{ borderColor: 'rgba(0, 229, 255, 0.3)', padding: '12px 14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <div style={{ fontSize: '0.74rem', fontWeight: '700', color: '#00e5ff' }}>{title}</div>
          <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>
            Enter comma-separated raw feature values matching your uploaded schema to evaluate on the fitted quantum circuit:
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flex: '1 1 320px', justifyContent: 'flex-end' }}>
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            style={{
              flex: 1,
              maxWidth: '340px',
              background: '#050507',
              border: '1px solid var(--lab-border)',
              color: '#f8fafc',
              borderRadius: '4px',
              padding: '5px 8px',
              fontSize: '0.72rem',
              fontFamily: 'var(--lab-font-mono)'
            }}
          />
          <button type="button" className="lab-action-btn primary" onClick={handlePredict} disabled={loading} style={{ fontSize: '0.72rem', padding: '5px 12px' }}>
            {loading ? 'Probing...' : 'Predict Unseen'}
          </button>
        </div>
      </div>
      {err && <div style={{ marginTop: '6px', fontSize: '0.68rem', color: '#ef4444' }}>{err}</div>}
      {pred && (
        <div style={{ marginTop: '8px', padding: '8px 10px', borderRadius: '4px', background: 'rgba(0,229,255,0.08)', fontSize: '0.72rem', fontFamily: 'var(--lab-font-mono)' }}>
          Predicted Class: <strong style={{ color: '#10b981' }}>{pred.predicted_label}</strong> · Probs: [{(pred.probabilities || []).join(', ')}] · Max Quantum Overlap: <strong>{pred.max_kernel_overlap}</strong>
        </div>
      )}
    </div>
  );
}
