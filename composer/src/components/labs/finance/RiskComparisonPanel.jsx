import React, { useMemo, useState } from 'react';
import { FINANCE_THEME, exportRowsToCsv } from './financeExport';
import DownloadCsvButton from './DownloadCsvButton';

const COLUMNS = [
  { key: 'method', label: 'Method', align: 'left' },
  { key: 'var_val', label: 'VaR', align: 'right' },
  { key: 'cvar_val', label: 'CVaR', align: 'right' },
  { key: 'runtime_s', label: 'Runtime (s)', align: 'right' },
  { key: 'trials_shots_num', label: 'Trials / Shots', align: 'right' },
  { key: 'confidence', label: 'Confidence Level', align: 'right' },
  { key: 'horizon_days', label: 'Horizon (days)', align: 'right' },
  { key: 'qubits', label: 'Qubits', align: 'right' },
  { key: 'circuit_depth', label: 'Circuit Depth', align: 'right' },
  { key: 'gate_count', label: 'Gate Count', align: 'right' },
];

export default function RiskComparisonPanel({
  comparison,
  title = 'Overlapping Loss Distribution: Classical Monte Carlo vs. Quantum QAE',
  csvPrefix = 'risk_var_cvar',
}) {
  const [sortKey, setSortKey] = useState('var_val');
  const [sortDir, setSortDir] = useState('desc');
  const [hoverIdx, setHoverIdx] = useState(null);

  const sortedRows = useMemo(() => {
    const rows = comparison?.tableRows ? [...comparison.tableRows] : [];
    rows.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortDir === 'asc' ? (Number(av) - Number(bv)) : (Number(bv) - Number(av));
    });
    return rows;
  }, [comparison, sortKey, sortDir]);

  if (!comparison?.points?.length) return null;

  const {
    unitPrefix = '$',
    unitSuffix = '',
    xLabel = 'Portfolio Loss Amount',
    yLabel = 'Probability per Bin',
    mcVar,
    mcCvar,
    qaeVar,
    qaeCvar,
    points,
  } = comparison;

  const fmtMoney = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return '—';
    const sign = n < 0 ? '-' : '';
    const abs = Math.abs(n);
    if (unitSuffix === 'M') return `${sign}${unitPrefix}${abs.toFixed(2)}M`;
    return `${sign}${unitPrefix}${Math.round(abs).toLocaleString()}`;
  };

  // SVG plot geometry
  const w = 780;
  const h = 305;
  const pad = { l: 64, r: 24, t: 62, b: 48 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;

  const losses = points.map((p) => p.loss);
  const minX = Math.min(...losses, mcVar, qaeVar);
  const maxX = Math.max(...losses, mcCvar, qaeCvar);
  const spanX = Math.max(1e-6, maxX - minX);
  const maxY = Math.max(1e-6, ...points.flatMap((p) => [p.classicalProb, p.quantumProb])) * 1.16;

  const mx = (x) => pad.l + ((x - minX) / spanX) * innerW;
  const my = (y) => pad.t + innerH - (y / maxY) * innerH;

  const buildPath = (key) => points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${mx(p.loss).toFixed(1)} ${my(p[key]).toFixed(1)}`).join(' ');
  const buildArea = (key) => [
    `M ${mx(points[0].loss).toFixed(1)} ${(pad.t + innerH).toFixed(1)}`,
    ...points.map((p) => `L ${mx(p.loss).toFixed(1)} ${my(p[key]).toFixed(1)}`),
    `L ${mx(points[points.length - 1].loss).toFixed(1)} ${(pad.t + innerH).toFixed(1)} Z`,
  ].join(' ');

  const markers = [
    { x: mcVar, label: `MC VaR: ${fmtMoney(mcVar)}`, color: '#0369a1', dash: '5 3', pillX: pad.l + 8, pillY: 14 },
    { x: mcCvar, label: `MC CVaR: ${fmtMoney(mcCvar)}`, color: '#475569', dash: '2 3', pillX: pad.l + 150, pillY: 14 },
    { x: qaeVar, label: `QAE VaR: ${fmtMoney(qaeVar)}`, color: '#1d4ed8', dash: '5 3', pillX: pad.l + 292, pillY: 14 },
    { x: qaeCvar, label: `QAE CVaR: ${fmtMoney(qaeCvar)}`, color: '#b45309', dash: '2 3', pillX: pad.l + 434, pillY: 14 },
  ];

  const handleSort = (key) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(key); setSortDir(key === 'method' ? 'asc' : 'desc'); }
  };

  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* ── Overlapping Loss Distribution Chart ── */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #d8e0ea',
          borderRadius: '5px',
          padding: '13px 15px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px', paddingBottom: '8px', borderBottom: '1px solid #d8e0ea' }}>
          <div>
            <div style={{ fontSize: '0.80rem', fontWeight: 700, color: FINANCE_THEME.silver }}>{title}</div>
            <div style={{ fontSize: '0.63rem', color: FINANCE_THEME.silverMuted }}>
              Shared loss-distribution axes with vertical dashed VaR &amp; CVaR markers for both methods
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: '12px', fontSize: '0.62rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverMid }}>
              <span><span style={{ color: '#0369a1' }}>━</span> Classical MC</span>
              <span><span style={{ color: '#1d4ed8' }}>━</span> Quantum QAE</span>
              <span><span style={{ color: '#b45309' }}>┆</span> QAE CVaR</span>
            </div>
            <DownloadCsvButton
              onClick={() => exportRowsToCsv(
                `${csvPrefix}_overlapping_distribution.csv`,
                ['loss_amount', 'classical_mc_prob', 'quantum_qae_prob', 'mc_var', 'mc_cvar', 'qae_var', 'qae_cvar'],
                points.map((p) => [p.loss, p.classicalProb, p.quantumProb, mcVar, mcCvar, qaeVar, qaeCvar]),
              )}
            />
          </div>
        </div>

        <div style={{ position: 'relative' }}>
          <svg
            viewBox={`0 0 ${w} ${h}`}
            style={{ width: '100%', height: `${h}px`, display: 'block', background: FINANCE_THEME.bgPlot, borderRadius: '6px', border: `1px solid ${FINANCE_THEME.border}` }}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const px = ((e.clientX - rect.left) / rect.width) * w;
              if (px < pad.l || px > w - pad.r) { setHoverIdx(null); return; }
              const targetX = minX + ((px - pad.l) / innerW) * spanX;
              let best = 0;
              let dMin = Infinity;
              points.forEach((p, idx) => {
                const d = Math.abs(p.loss - targetX);
                if (d < dMin) { dMin = d; best = idx; }
              });
              setHoverIdx(best);
            }}
            onMouseLeave={() => setHoverIdx(null)}
          >
            {/* Horizontal grid & Y ticks */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const yVal = maxY * t;
              const py = my(yVal);
              return (
                <g key={t}>
                  <line x1={pad.l} y1={py} x2={w - pad.r} y2={py} stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
                  <text x={pad.l - 8} y={py + 3} textAnchor="end" fill={FINANCE_THEME.silverDim} fontSize="9.5" fontFamily="ui-monospace, Menlo, monospace">
                    {(yVal * 100).toFixed(1)}%
                  </text>
                </g>
              );
            })}

            {/* X ticks */}
            {[0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => {
              const xVal = minX + t * spanX;
              const px = mx(xVal);
              return (
                <g key={t}>
                  <line x1={px} y1={pad.t} x2={px} y2={pad.t + innerH} stroke="rgba(148,163,184,0.08)" strokeWidth="1" />
                  <text x={px} y={pad.t + innerH + 16} textAnchor="middle" fill={FINANCE_THEME.silverDim} fontSize="9.5" fontFamily="ui-monospace, Menlo, monospace">
                    {fmtMoney(xVal)}
                  </text>
                </g>
              );
            })}

            {/* Filled curves */}
            <path d={buildArea('classicalProb')} fill="rgba(3, 105, 161, 0.12)" />
            <path d={buildArea('quantumProb')} fill="rgba(29, 78, 216, 0.10)" />

            {/* Overlapping lines */}
            <path d={buildPath('classicalProb')} fill="none" stroke="#0369a1" strokeWidth="2.3" strokeLinejoin="round" />
            <path d={buildPath('quantumProb')} fill="none" stroke="#1d4ed8" strokeWidth="2.1" strokeLinejoin="round" strokeDasharray="6 2.5" />

            {/* Vertical dashed VaR & CVaR markers with non-overlapping top callout pills */}
            {markers.map((m) => {
              const px = mx(m.x);
              const pillCenterX = m.pillX + 67;
              return (
                <g key={m.label}>
                  <line x1={px} y1={pad.t} x2={px} y2={pad.t + innerH} stroke={m.color} strokeWidth="1.6" strokeDasharray={m.dash} />
                  <line x1={pillCenterX} y1={m.pillY + 18} x2={px} y2={pad.t} stroke={m.color} strokeWidth="0.9" strokeDasharray="2 2" opacity="0.65" />
                  <circle cx={px} cy={pad.t} r="2.6" fill={m.color} />
                  <rect
                    x={m.pillX}
                    y={m.pillY}
                    width="134"
                    height="18"
                    rx="4"
                    fill="#ffffff"
                    stroke={m.color}
                    strokeWidth="1"
                  />
                  <text
                    x={pillCenterX}
                    y={m.pillY + 12}
                    textAnchor="middle"
                    fill={m.color}
                    fontSize="8.8"
                    fontWeight="700"
                    fontFamily="ui-monospace, Menlo, monospace"
                  >
                    {m.label}
                  </text>
                </g>
              );
            })}

            {/* Hover crosshair */}
            {hovered && (
              <g>
                <line x1={mx(hovered.loss)} y1={pad.t} x2={mx(hovered.loss)} y2={pad.t + innerH} stroke="rgba(15,23,42,0.3)" strokeWidth="1" strokeDasharray="3 3" />
                <circle cx={mx(hovered.loss)} cy={my(hovered.classicalProb)} r="4" fill="#0369a1" stroke="#fff" strokeWidth="1.2" />
                <circle cx={mx(hovered.loss)} cy={my(hovered.quantumProb)} r="4" fill="#1d4ed8" stroke="#fff" strokeWidth="1.2" />
              </g>
            )}

            {/* Frame & axis titles */}
            <rect x={pad.l} y={pad.t} width={innerW} height={innerH} fill="none" stroke="rgba(148,163,184,0.3)" strokeWidth="1" />
            <text x={pad.l + innerW / 2} y={h - 10} textAnchor="middle" fill={FINANCE_THEME.silverMid} fontSize="11" fontWeight="500">{xLabel}</text>
            <text x="16" y={pad.t + innerH / 2} textAnchor="middle" fill={FINANCE_THEME.silverMid} fontSize="11" fontWeight="500" transform={`rotate(-90 16 ${pad.t + innerH / 2})`}>{yLabel}</text>
          </svg>

          {hovered && (
            <div
              style={{
                position: 'absolute',
                top: '10px',
                left: '74px',
                background: 'rgba(255, 255, 255, 0.98)',
                border: '1px solid #93c5fd',
                borderRadius: '5px',
                padding: '6px 10px',
                fontSize: '0.62rem',
                fontFamily: FINANCE_THEME.fontMono,
                color: '#0f172a',
                boxShadow: '0 6px 16px rgba(15, 23, 42, 0.12)',
                pointerEvents: 'none',
              }}
            >
              <div>Loss: <strong>{fmtMoney(hovered.loss)}</strong></div>
              <div style={{ color: '#0369a1' }}>Classical MC: {(hovered.classicalProb * 100).toFixed(2)}%</div>
              <div style={{ color: '#1d4ed8' }}>Quantum QAE: {(hovered.quantumProb * 100).toFixed(2)}%</div>
            </div>
          )}
        </div>
      </div>

      {/* ── Scrollable, Sortable Deep Parameter & Results Table ── */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #d8e0ea',
          borderRadius: '5px',
          padding: '13px 15px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', paddingBottom: '8px', borderBottom: '1px solid #d8e0ea' }}>
          <div>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: FINANCE_THEME.silver }}>
              Deep Parameter &amp; Results Table
            </span>
            <span style={{ marginLeft: '8px', fontSize: '0.61rem', color: FINANCE_THEME.silverMuted, fontFamily: FINANCE_THEME.fontMono }}>
              Click any column header to sort · Scroll horizontally on smaller screens
            </span>
          </div>
          <DownloadCsvButton
            onClick={() => exportRowsToCsv(
              `${csvPrefix}_deep_results_table.csv`,
              ['Method', 'VaR', 'CVaR', 'Runtime (s)', 'Trials / Shots', 'Confidence Level', 'Horizon (days)', 'Qubits', 'Circuit Depth', 'Gate Count'],
              sortedRows.map((r) => [
                r.method, r.var_val, r.cvar_val, r.runtime_s, r.trials_shots, r.confidence, r.horizon_days, r.qubits, r.circuit_depth, r.gate_count,
              ]),
            )}
          />
        </div>

        <div style={{ overflowX: 'auto', border: `1px solid ${FINANCE_THEME.border}`, borderRadius: '6px' }}>
          <table className="lab-table" style={{ minWidth: '880px', margin: 0, background: FINANCE_THEME.bgPlot }}>
            <thead>
              <tr>
                {COLUMNS.map((col) => {
                  const active = sortKey === col.key;
                  return (
                    <th
                      key={col.key}
                      onClick={() => handleSort(col.key)}
                      style={{
                        textAlign: col.align,
                        cursor: 'pointer',
                        userSelect: 'none',
                        whiteSpace: 'nowrap',
                        padding: '8px 10px',
                        color: active ? FINANCE_THEME.cyan : FINANCE_THEME.silverMid,
                        background: '#080c14',
                        borderBottom: `1px solid ${FINANCE_THEME.borderStrong}`,
                        fontSize: '0.61rem',
                        fontFamily: FINANCE_THEME.fontMono,
                      }}
                    >
                      {col.label} {active ? (sortDir === 'asc' ? '▲' : '▼') : '↕'}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((r) => {
                const isQuantum = String(r.kind).includes('QUANTUM');
                return (
                  <tr key={r.method} style={{ borderBottom: `1px solid rgba(148,163,184,0.12)` }}>
                    <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.68rem', color: isQuantum ? FINANCE_THEME.cyanLight : FINANCE_THEME.silver }}>{r.method}</div>
                      <div style={{ fontSize: '0.56rem', fontFamily: FINANCE_THEME.fontMono, color: isQuantum ? '#22d3ee' : '#94a3b8' }}>{r.kind}</div>
                    </td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: FINANCE_THEME.fontMono, fontWeight: 700, color: '#38bdf8' }}>{fmtMoney(r.var_val)}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: FINANCE_THEME.fontMono, fontWeight: 700, color: isQuantum ? '#fbbf24' : '#cbd5e1' }}>{fmtMoney(r.cvar_val)}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: FINANCE_THEME.fontMono }}>{Number(r.runtime_s).toFixed(3)}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: FINANCE_THEME.fontMono, whiteSpace: 'nowrap' }}>{r.trials_shots}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: FINANCE_THEME.fontMono }}>{(Number(r.confidence) * 100).toFixed(1)}%</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: FINANCE_THEME.fontMono }}>{r.horizon_days}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: FINANCE_THEME.fontMono }}>{r.qubits || '—'}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: FINANCE_THEME.fontMono }}>{r.circuit_depth || '—'}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: FINANCE_THEME.fontMono }}>{r.gate_count || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
