import React, { useState } from 'react';
import { downloadCsv } from './chemFlagshipUtils';

export function ChemProvenanceBanner({ title, executionMode, solverType, datasetBadge, seed, runtimeMs, fallback }) {
  return (
    <div className={`cf-prov-banner ${fallback ? 'fallback' : ''}`}>
      <div className="cf-prov-title">{title}</div>
      <div className="cf-prov-pills">
        <span className={`cf-pill ${fallback ? 'fallback' : 'live'}`}>
          {fallback ? 'BROWSER FALLBACK (OFFLINE)' : (executionMode || 'FASTAPI SCIENTIFIC BACKEND')}
        </span>
        {solverType && <span className="cf-pill cyan">{solverType}</span>}
        {datasetBadge && <span className="cf-pill ocean">{datasetBadge}</span>}
        {seed !== undefined && seed !== null && <span className="cf-pill">SEED {seed}</span>}
        {runtimeMs !== undefined && runtimeMs !== null && <span className="cf-pill">{runtimeMs} ms</span>}
      </div>
    </div>
  );
}

export function CfCard({ title, subtitle, actions, children }) {
  return (
    <div className="cf-card">
      <div className="cf-card-hd">
        <div style={{ minWidth: 0 }}>
          <div className="cf-card-title">{title}</div>
          {subtitle && <div className="cf-card-sub">{subtitle}</div>}
        </div>
        {actions && <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', alignItems: 'center' }}>{actions}</div>}
      </div>
      <div className="cf-card-body">{children}</div>
    </div>
  );
}

export function CfLineChart({ series, xLabel, yLabel, height = 195, yDecimals = 2 }) {
  const w = 480;
  const h = height;
  const pad = { l: 58, r: 16, t: 14, b: 30 };
  const allPts = series.flatMap((s) => s.points || []);
  if (!allPts.length) {
    return <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '11px' }}>No curve points yet.</div>;
  }
  const minX = Math.min(...allPts.map((p) => p.x));
  const maxX = Math.max(minX + 1e-6, ...allPts.map((p) => p.x));
  const rawMinY = Math.min(...allPts.map((p) => p.y));
  const rawMaxY = Math.max(...allPts.map((p) => p.y));
  const spanY = Math.max(1e-5, rawMaxY - rawMinY);
  const minY = rawMinY - spanY * 0.08;
  const maxY = rawMaxY + spanY * 0.1;
  const mx = (x) => pad.l + ((x - minX) / (maxX - minX)) * (w - pad.l - pad.r);
  const my = (y) => h - pad.b - ((y - minY) / Math.max(1e-6, maxY - minY)) * (h - pad.t - pad.b);

  return (
    <div>
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '6px', fontSize: '10.5px' }}>
        {series.map((s) => (
          <span key={s.label} style={{ color: s.color, fontWeight: 600 }}>
            {s.dashed ? '┄' : '●'} {s.label}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#ffffff', borderRadius: '4px', border: '1px solid #d8e0ea' }}>
        {[0, 0.5, 1].map((t) => {
          const yv = rawMinY + t * (rawMaxY - rawMinY);
          const py = my(yv);
          return (
            <g key={t}>
              <line x1={pad.l} y1={py} x2={w - pad.r} y2={py} stroke="#e2e8f0" strokeWidth="1" />
              <text x={pad.l - 6} y={py + 3} fill="#475569" fontSize="9" fontFamily="JetBrains Mono, monospace" textAnchor="end">
                {yv.toFixed(yDecimals)}
              </text>
            </g>
          );
        })}
        <line x1={pad.l} y1={pad.t} x2={pad.l} y2={h - pad.b} stroke="#94a3b8" strokeWidth="1" />
        <line x1={pad.l} y1={h - pad.b} x2={w - pad.r} y2={h - pad.b} stroke="#94a3b8" strokeWidth="1" />
        {series.map((s) => (
          <path
            key={s.label}
            d={(s.points || []).map((p, i) => `${i === 0 ? 'M' : 'L'} ${mx(p.x).toFixed(1)} ${my(p.y).toFixed(1)}`).join(' ')}
            fill="none"
            stroke={s.color}
            strokeWidth={s.dashed ? 1.5 : 2.1}
            strokeDasharray={s.dashed ? '5 3' : undefined}
          />
        ))}
        <text x={pad.l} y={h - 14} fill="#64748b" fontSize="8.5" fontFamily="JetBrains Mono, monospace">{Math.round(minX)}</text>
        <text x={w - pad.r} y={h - 14} fill="#64748b" fontSize="8.5" fontFamily="JetBrains Mono, monospace" textAnchor="end">{Math.round(maxX)}</text>
        <text x={pad.l + (w - pad.l - pad.r) / 2} y={h - 5} fill="#334155" fontSize="9.5" textAnchor="middle">{xLabel}</text>
        <text x={14} y={pad.t + (h - pad.t - pad.b) / 2} fill="#334155" fontSize="9.5" textAnchor="middle" transform={`rotate(-90 14 ${pad.t + (h - pad.t - pad.b) / 2})`}>{yLabel}</text>
      </svg>
    </div>
  );
}

export function CfQuboProblemInspector({
  title = 'QUBO Problem Inspector',
  nodes = [],
  edges = [],
  histogram = [],
  infeasibleMassPct = 0,
  csvPrefix = 'qubo_inspector',
}) {
  const [open, setOpen] = useState(true);
  const n = nodes.length;
  const cx = 175;
  const cy = 128;
  const r = 84;
  const placed = nodes.map((nd, i) => {
    const ang = (2 * Math.PI * i) / Math.max(1, n) - Math.PI / 2;
    return { ...nd, px: cx + r * Math.cos(ang), py: cy + r * Math.sin(ang) };
  });
  const maxProb = Math.max(0.05, ...histogram.map((h) => h.prob || 0));

  return (
    <CfCard
      title={title}
      subtitle="Circular interaction graph (node bias Q_ii & coupling Q_ij) paired with sampled bitstring energy occurrences"
      actions={
        <>
          <button
            type="button"
            className="cf-btn xs"
            onClick={() => downloadCsv(`${csvPrefix}_histogram.csv`, ['bitstring', 'probability', 'energy', 'feasible', 'selected_items'], histogram.map((h) => [h.bitstring, h.prob, h.energy, h.feasible ?? h.valid, (h.names || []).join('|')]))}
          >
            Download CSV
          </button>
          <button type="button" className="cf-btn xs" onClick={() => setOpen((v) => !v)}>
            {open ? 'Collapse' : 'Expand'}
          </button>
        </>
      }
    >
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {infeasibleMassPct > 25 && (
            <div className="cf-warn">
              <strong>Constraint Leakage Warning:</strong> {infeasibleMassPct.toFixed(1)}% of sampled probability mass violates the cardinality constraint (Σxᵢ ≠ K). Increase penalty weight λ_card or use a constraint-preserving mixer.
            </div>
          )}
          <div className="cf-row-2">
            <div className="cf-subbox">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', color: '#475569', marginBottom: '4px' }}>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>Source QUBO Graph</span>
                <span><span style={{ color: '#1d4ed8' }}>●</span> xᵢ = 1 &nbsp;<span style={{ color: '#94a3b8' }}>●</span> xᵢ = 0</span>
              </div>
              <svg viewBox="0 0 350 256" style={{ width: '100%', height: 'auto', display: 'block' }}>
                {edges.map((e, i) => {
                  const a = placed[e.source];
                  const b = placed[e.target];
                  if (!a || !b) return null;
                  const mag = Math.min(1, Math.abs(e.weight) / 8);
                  return (
                    <line
                      key={i}
                      x1={a.px}
                      y1={a.py}
                      x2={b.px}
                      y2={b.py}
                      stroke={a.selected && b.selected ? '#1d4ed8' : '#cbd5e1'}
                      strokeWidth={a.selected && b.selected ? 2.4 : 0.9 + mag * 1.1}
                    >
                      <title>{`${a.label} ↔ ${b.label}: Q_ij=${e.weight}, Tanimoto=${e.tanimoto ?? '—'}`}</title>
                    </line>
                  );
                })}
                {placed.map((nd) => (
                  <g key={nd.id}>
                    <circle
                      cx={nd.px}
                      cy={nd.py}
                      r={nd.selected ? 16 : 13.5}
                      fill={nd.selected ? '#1d4ed8' : '#ffffff'}
                      stroke={nd.selected ? '#1e3a8a' : (nd.exact_selected ? '#059669' : '#64748b')}
                      strokeWidth={nd.selected || nd.exact_selected ? 2.2 : 1.3}
                    >
                      <title>{`${nd.label} | bias=${nd.bias} | affinity=${nd.affinity ?? '—'} | selected=${nd.selected ? 1 : 0}`}</title>
                    </circle>
                    <text x={nd.px} y={nd.py + 3} textAnchor="middle" fill={nd.selected ? '#ffffff' : '#0f172a'} fontSize="8" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                      {nd.bias >= 0 ? `+${nd.bias.toFixed(1)}` : nd.bias.toFixed(1)}
                    </text>
                    <text x={nd.px} y={nd.py + (nd.py > cy ? 28 : -20)} textAnchor="middle" fill="#0f172a" fontSize="8.5" fontWeight="600">
                      {nd.label.slice(0, 15)}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            <div className="cf-subbox" style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '292px', overflowY: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', color: '#475569', marginBottom: '2px' }}>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>Solution Occurrences / Energy</span>
                <span><span style={{ color: '#1d4ed8' }}>■</span> Feasible &nbsp;<span style={{ color: '#d97706' }}>■</span> Violation</span>
              </div>
              {histogram.slice(0, 10).map((h) => {
                const ok = h.feasible ?? h.valid ?? true;
                return (
                  <div key={h.bitstring} className="cf-hist-row">
                    <span style={{ color: ok ? '#0f172a' : '#b45309', fontWeight: 600 }}>|{h.bitstring}⟩</span>
                    <div className="cf-bar-track">
                      <div style={{ width: `${Math.max(2, (h.prob / maxProb) * 100)}%`, height: '100%', background: ok ? '#1d4ed8' : '#d97706' }} />
                    </div>
                    <span style={{ textAlign: 'right', color: '#334155' }}>{(h.prob * 100).toFixed(1)}%</span>
                    <span style={{ textAlign: 'right', color: ok ? '#047857' : '#b45309', fontWeight: 600 }}>E={Number(h.energy).toFixed(2)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </CfCard>
  );
}
