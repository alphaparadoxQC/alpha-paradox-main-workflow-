import React, { useMemo, useState } from 'react';
import {
  FINANCE_SERIES_PALETTE,
  FINANCE_THEME,
  derivePortfolioAnalytics,
  exportRowsToCsv,
} from './financeExport';
import DownloadCsvButton from './DownloadCsvButton';
import AssetClassBadge, { DiversificationTooltip } from './AssetClassBadge';

const SOLVER_CARDS = [
  {
    id: 'classical',
    title: 'Classical CVXPY',
    subtitle: 'Traditional Markowitz mean-variance optimization with covariance shrinkage',
    complexity: 'Low',
    speed: 'Fast',
    tagColor: '#cbd5e1',
    bullets: [
      'Convex quadratic program with guaranteed global optimum on smooth weights',
      'Best classroom baseline for comparing risk-adjusted Sharpe ratios',
      'Ideal for continuous capital splits without discrete lot/cardinal limits',
    ],
  },
  {
    id: 'qubo',
    title: 'QUBO Solver',
    subtitle: 'Discrete binary optimization via Ising Hamiltonian / SamplingVQE',
    complexity: 'Medium',
    speed: 'Medium',
    tagColor: '#38bdf8',
    bullets: [
      'Encodes budget, sector caps, ESG floor & lot constraints as binary penalties',
      'Handles discrete yes/no asset selection where classical convex solvers fail',
      'Runs SamplingVQE (Ry-CZ ansatz) with full feasibility auditing',
    ],
  },
  {
    id: 'qaoa',
    title: 'QAOA Quantum',
    subtitle: 'Quantum Approximate Optimization Algorithm over cost & mixer layers',
    complexity: 'High',
    speed: 'Simulated',
    tagColor: '#22d3ee',
    bullets: [
      'Alternates Ising cost phase exp(−iγH_C) and transverse mixer exp(−iβH_M)',
      'Supports warm-start initialization, INTERP depth ramp & shot-noise sampling',
      'Exports barrier-separated OpenQASM 2.0 circuits directly to Composer',
    ],
  },
];

// Simple deterministic binary-split squarified treemap layout
function computeTreemap(items, x, y, w, h) {
  if (!items.length || w <= 0 || h <= 0) return [];
  const total = items.reduce((a, it) => a + Math.max(0, it.value), 0);
  if (total <= 0) return [];
  const sorted = items.slice().filter((it) => it.value > 0).sort((a, b) => b.value - a.value);

  const rects = [];
  const split = (list, rx, ry, rw, rh) => {
    if (!list.length) return;
    if (list.length === 1) {
      rects.push({ ...list[0], x: rx, y: ry, w: rw, h: rh });
      return;
    }
    const sum = list.reduce((a, it) => a + it.value, 0);
    let acc = 0;
    let cut = 1;
    for (let i = 0; i < list.length - 1; i++) {
      acc += list[i].value;
      cut = i + 1;
      if (acc >= sum * 0.5) break;
    }
    const left = list.slice(0, cut);
    const right = list.slice(cut);
    const frac = left.reduce((a, it) => a + it.value, 0) / Math.max(sum, 1e-9);
    if (rw >= rh) {
      const lw = rw * frac;
      split(left, rx, ry, lw, rh);
      split(right, rx + lw, ry, rw - lw, rh);
    } else {
      const lh = rh * frac;
      split(left, rx, ry, rw, lh);
      split(right, rx, ry + lh, rw, rh - lh);
    }
  };
  split(sorted, x, y, w, h);
  return rects;
}

const PANEL_STYLE = {
  background: FINANCE_THEME.bgCard,
  border: `1px solid ${FINANCE_THEME.border}`,
  borderRadius: '8px',
  padding: '12px 14px',
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  minWidth: 0,
};

function fmtPct(v, decimals = 1, showSign = false) {
  if (!Number.isFinite(v)) return '—';
  const pct = v * 100;
  return `${showSign && pct > 0 ? '+' : ''}${pct.toFixed(decimals)}%`;
}

export default function PortfolioPolishPanels({
  pfData,
  activeSolverCard = 'qaoa',
  onSelectSolverCard,
}) {
  const [hoverAsset, setHoverAsset] = useState(null);
  const analytics = useMemo(
    () => derivePortfolioAnalytics(pfData, activeSolverCard),
    [pfData, activeSolverCard],
  );

  if (!analytics) return null;

  const { kpis, assetRows, classicalLabel, quantumLabel } = analytics;
  const activeSolverMeta = SOLVER_CARDS.find((s) => s.id === activeSolverCard) || SOLVER_CARDS[2];

  // Treemap items from active portfolio weights (exact same computed array)
  const treemapItems = assetRows
    .filter((r) => r.weightActive > 0.001)
    .map((r, idx) => ({
      ...r,
      value: r.weightActive,
      color: FINANCE_SERIES_PALETTE[idx % FINANCE_SERIES_PALETTE.length],
    }));
  const tmW = 420;
  const tmH = 210;
  const tmRects = computeTreemap(treemapItems, 4, 4, tmW - 8, tmH - 8);

  // Max weight for Quantum vs Classical grouped bar scale
  const maxW = Math.max(
    0.1,
    ...assetRows.map((r) => Math.max(r.weightQuantum, r.weightClassical)),
  );
  const yMaxW = Math.ceil((maxW * 1.15) * 10) / 10;

  // Risk contribution sorted descending
  const riskRows = assetRows.slice().sort((a, b) => b.riskContribActivePct - a.riskContribActivePct);
  const maxRc = Math.max(10, ...riskRows.map((r) => Math.max(r.riskContribQuantumPct, r.riskContribClassicalPct)));

  const kpiCards = [
    {
      label: 'Annualized Return',
      value: fmtPct(kpis.annReturn, 2),
      delta: `${fmtPct(kpis.annReturnDelta, 2, true)} vs ${activeSolverCard === 'classical' ? 'Quantum' : 'Classical'}`,
      deltaPositive: kpis.annReturnDelta >= 0,
      accent: FINANCE_THEME.cyan,
    },
    {
      label: 'Volatility (Ann. σ)',
      value: fmtPct(kpis.volatility, 2),
      delta: `${fmtPct(kpis.volatilityDelta, 2, true)} vs ${activeSolverCard === 'classical' ? 'Quantum' : 'Classical'}`,
      deltaPositive: kpis.volatilityDelta <= 0,
      accent: FINANCE_THEME.oceanBright,
    },
    {
      label: 'Sharpe Ratio',
      value: Number.isFinite(kpis.sharpe) ? kpis.sharpe.toFixed(2) : '—',
      delta: `${kpis.sharpeDelta >= 0 ? '+' : ''}${kpis.sharpeDelta.toFixed(2)} vs ${activeSolverCard === 'classical' ? 'Quantum' : 'Classical'}`,
      deltaPositive: kpis.sharpeDelta >= 0,
      accent: FINANCE_THEME.emerald,
    },
    {
      label: 'Max DD / CVaR (95%)',
      value: `${fmtPct(kpis.maxDrawdown, 1)} / ${fmtPct(kpis.cvar95, 1)}`,
      delta: activeSolverCard === 'classical' ? 'Shrunk Markowitz tail' : 'Discrete QUBO tail',
      deltaPositive: false,
      neutral: true,
      accent: FINANCE_THEME.amber,
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* ── Solver Picker Card Row (Plain-English for B.Com/M.Com/BBA/MBA) ── */}
      <div
        style={{
          ...PANEL_STYLE,
          background: 'linear-gradient(180deg, #070b12 0%, #05070b 100%)',
          padding: '12px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: FINANCE_THEME.silver, letterSpacing: '0.02em' }}>
            Choose Portfolio Solver · Plain-English Method Guide
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <DiversificationTooltip />
            <span style={{ fontSize: '0.60rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverMuted }}>
              Active view: <strong style={{ color: activeSolverMeta.tagColor }}>{activeSolverMeta.title}</strong>
            </span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
          {SOLVER_CARDS.map((card) => {
            const selected = card.id === activeSolverCard;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectSolverCard?.(card.id)}
                style={{
                  textAlign: 'left',
                  background: selected ? 'rgba(12, 74, 110, 0.28)' : '#05070b',
                  border: `1px solid ${selected ? FINANCE_THEME.cyan : FINANCE_THEME.border}`,
                  borderRadius: '6px',
                  padding: '10px 12px',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  transition: 'border-color 0.15s ease, background 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '0.77rem', fontWeight: 700, color: selected ? '#f8fafc' : FINANCE_THEME.silverMid }}>
                    {card.title}
                  </span>
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: selected ? card.tagColor : 'transparent',
                      border: `1.5px solid ${selected ? card.tagColor : FINANCE_THEME.silverDim}`,
                      boxShadow: selected ? `0 0 8px ${card.tagColor}` : 'none',
                      flexShrink: 0,
                    }}
                  />
                </div>
                <span style={{ fontSize: '0.64rem', color: FINANCE_THEME.silverMuted, lineHeight: 1.4 }}>
                  {card.subtitle}
                </span>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 'auto', paddingTop: '4px', fontSize: '0.60rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverDim }}>
                  <span>Complexity: <strong style={{ color: selected ? FINANCE_THEME.silver : FINANCE_THEME.silverMuted }}>{card.complexity}</strong></span>
                  <span>Speed: <strong style={{ color: selected ? card.tagColor : FINANCE_THEME.silverMuted }}>{card.speed}</strong></span>
                </div>
              </button>
            );
          })}
        </div>

        <div
          style={{
            background: '#05070b',
            border: `1px solid rgba(148,163,184,0.16)`,
            borderRadius: '5px',
            padding: '8px 11px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px 18px',
            alignItems: 'center',
          }}
        >
          <span style={{ fontSize: '0.62rem', fontWeight: 700, color: activeSolverMeta.tagColor, fontFamily: FINANCE_THEME.fontMono, textTransform: 'uppercase' }}>
            {activeSolverMeta.title} Notes
          </span>
          {activeSolverMeta.bullets.map((b) => (
            <span key={b} style={{ fontSize: '0.63rem', color: FINANCE_THEME.silverMuted }}>
              • {b}
            </span>
          ))}
        </div>
      </div>

      {/* ── 4 Compact KPI Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
        {kpiCards.map((kpi) => (
          <div
            key={kpi.label}
            style={{
              background: FINANCE_THEME.bgCard,
              border: `1px solid ${FINANCE_THEME.border}`,
              borderTop: `2px solid ${kpi.accent}`,
              borderRadius: '7px',
              padding: '11px 13px',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '0.62rem', color: FINANCE_THEME.silverMuted, textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 }}>
                {kpi.label}
              </span>
              <span
                style={{
                  fontSize: '0.58rem',
                  fontFamily: FINANCE_THEME.fontMono,
                  color: kpi.neutral ? FINANCE_THEME.silverMuted : kpi.deltaPositive ? FINANCE_THEME.emerald : FINANCE_THEME.amber,
                }}
              >
                {kpi.delta}
              </span>
            </div>
            <div style={{ fontSize: '1.18rem', fontWeight: 700, color: FINANCE_THEME.silver, fontFamily: FINANCE_THEME.fontMono, letterSpacing: '-0.02em' }}>
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* ── 3 Linked Visual Panels (All Reading Exact Same Computed Payload) ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '1rem' }}>
        {/* Panel 1: Allocation Treemap */}
        <div style={PANEL_STYLE}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '0.77rem', fontWeight: 700, color: FINANCE_THEME.silver }}>Allocation Treemap</div>
              <div style={{ fontSize: '0.62rem', color: FINANCE_THEME.silverMuted }}>
                Weight concentration ({activeSolverCard === 'classical' ? classicalLabel : quantumLabel})
              </div>
            </div>
            <DownloadCsvButton
              onClick={() => exportRowsToCsv(
                'portfolio_allocation_treemap.csv',
                ['asset', 'asset_class', 'sector', 'active_mode', 'weight_active_pct', 'weight_quantum_pct', 'weight_classical_pct', 'selected_in_qubo'],
                assetRows.map((r) => [
                  r.id,
                  r.assetClass || r.sector,
                  r.sector,
                  activeSolverCard,
                  (r.weightActive * 100).toFixed(2),
                  (r.weightQuantum * 100).toFixed(2),
                  (r.weightClassical * 100).toFixed(2),
                  r.selected ? 'YES' : 'NO',
                ]),
              )}
            />
          </div>

          <svg viewBox={`0 0 ${tmW} ${tmH}`} style={{ width: '100%', height: `${tmH}px`, background: FINANCE_THEME.bgPlot, borderRadius: '6px', border: `1px solid ${FINANCE_THEME.border}` }}>
            {tmRects.map((r) => {
              const isH = hoverAsset === r.id;
              const darkText = r.color === '#cbd5e1' || r.color === '#22d3ee' || r.color === '#34d399' || r.color === '#fbbf24';
              const showSub = r.w >= 56 && r.h >= 42;
              return (
                <g
                  key={r.id}
                  onMouseEnter={() => setHoverAsset(r.id)}
                  onMouseLeave={() => setHoverAsset(null)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x={r.x + 1.5}
                    y={r.y + 1.5}
                    width={Math.max(1, r.w - 3)}
                    height={Math.max(1, r.h - 3)}
                    rx="4"
                    fill={r.color}
                    fillOpacity={isH ? 0.96 : 0.78}
                    stroke={isH ? '#ffffff' : '#080a0f'}
                    strokeWidth={isH ? 2 : 1.5}
                  />
                  {r.w >= 38 && r.h >= 24 && (
                    <text
                      x={r.x + r.w / 2}
                      y={r.y + r.h / 2 + (showSub ? -4 : 4)}
                      textAnchor="middle"
                      fill={darkText ? '#041018' : '#f8fafc'}
                      fontSize={r.w >= 80 ? '12' : '10'}
                      fontWeight="800"
                      fontFamily="ui-monospace, Menlo, monospace"
                    >
                      {r.id}
                    </text>
                  )}
                  {showSub && (
                    <text
                      x={r.x + r.w / 2}
                      y={r.y + r.h / 2 + 12}
                      textAnchor="middle"
                      fill={darkText ? '#082032' : '#e2e8f0'}
                      fontSize="10"
                      fontWeight="600"
                      fontFamily="ui-monospace, Menlo, monospace"
                    >
                      {(r.weightActive * 100).toFixed(1)}%
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          <div style={{ fontSize: '0.60rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverMuted, minHeight: '14px' }}>
            {hoverAsset ? (() => {
              const r = assetRows.find((it) => it.id === hoverAsset);
              return r ? `${r.id} · Active ${(r.weightActive * 100).toFixed(1)}% · Quantum ${(r.weightQuantum * 100).toFixed(1)}% · Classical ${(r.weightClassical * 100).toFixed(1)}% · Sector ${r.sector}` : '';
            })() : `${treemapItems.length} allocated asset(s) summing to 100.0%`}
          </div>
        </div>

        {/* Panel 2: Risk Contribution (Share of Total Portfolio Variance) */}
        <div style={PANEL_STYLE}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '0.77rem', fontWeight: 700, color: FINANCE_THEME.silver }}>Risk Contribution</div>
              <div style={{ fontSize: '0.62rem', color: FINANCE_THEME.silverMuted }}>
                Euler share of total variance wᵢ(Σw)ᵢ / wᵀΣw
              </div>
            </div>
            <DownloadCsvButton
              onClick={() => exportRowsToCsv(
                'portfolio_risk_contribution.csv',
                ['asset', 'risk_contrib_active_pct', 'risk_contrib_quantum_pct', 'risk_contrib_classical_pct', 'asset_vol_ann'],
                riskRows.map((r) => [
                  r.id,
                  r.riskContribActivePct.toFixed(2),
                  r.riskContribQuantumPct.toFixed(2),
                  r.riskContribClassicalPct.toFixed(2),
                  r.vol.toFixed(4),
                ]),
              )}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: FINANCE_THEME.bgPlot, border: `1px solid ${FINANCE_THEME.border}`, borderRadius: '6px', padding: '10px', minHeight: `${tmH}px`, justifyContent: 'center' }}>
            {riskRows.map((r) => {
              const isH = hoverAsset === r.id;
              const qPctW = Math.max(0, (r.riskContribQuantumPct / maxRc) * 100);
              const cPctW = Math.max(0, (r.riskContribClassicalPct / maxRc) * 100);
              return (
                <div
                  key={r.id}
                  onMouseEnter={() => setHoverAsset(r.id)}
                  onMouseLeave={() => setHoverAsset(null)}
                  style={{ display: 'flex', flexDirection: 'column', gap: '3px', opacity: hoverAsset && !isH ? 0.55 : 1, cursor: 'pointer' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', fontSize: '0.62rem', fontFamily: FINANCE_THEME.fontMono }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: isH ? '#ffffff' : FINANCE_THEME.silverMid, fontWeight: 700, minWidth: 0 }}>
                      <span>{r.id}</span>
                      <AssetClassBadge label={r.assetClass || r.sector} />
                    </span>
                    <span style={{ color: FINANCE_THEME.silverMuted, whiteSpace: 'nowrap' }}>
                      <strong style={{ color: FINANCE_THEME.cyan }}>Q {r.riskContribQuantumPct.toFixed(1)}%</strong>
                      {' · '}
                      <strong style={{ color: FINANCE_THEME.oceanBright }}>C {r.riskContribClassicalPct.toFixed(1)}%</strong>
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <div style={{ height: '6px', background: 'rgba(148,163,184,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{ width: `${qPctW}%`, height: '100%', background: FINANCE_THEME.cyan, borderRadius: '3px', transition: 'width 0.25s ease' }} />
                    </div>
                    <div style={{ height: '4px', background: 'rgba(148,163,184,0.08)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{ width: `${cPctW}%`, height: '100%', background: FINANCE_THEME.oceanBright, borderRadius: '3px', opacity: 0.85, transition: 'width 0.25s ease' }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: '12px', fontSize: '0.60rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverMuted }}>
            <span><span style={{ color: FINANCE_THEME.cyan }}>■</span> Quantum Variance %</span>
            <span><span style={{ color: FINANCE_THEME.oceanBright }}>■</span> Classical Variance %</span>
          </div>
        </div>

        {/* Panel 3: Quantum vs. Classical Weights Grouped Bar Chart */}
        <div style={PANEL_STYLE}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '0.77rem', fontWeight: 700, color: FINANCE_THEME.silver }}>Quantum vs. Classical Weights</div>
              <div style={{ fontSize: '0.62rem', color: FINANCE_THEME.silverMuted }}>
                QUBO/QAOA vs. {classicalLabel}
              </div>
            </div>
            <DownloadCsvButton
              onClick={() => exportRowsToCsv(
                'portfolio_quantum_vs_classical_weights.csv',
                ['asset', 'quantum_weight_pct', 'classical_weight_pct', 'diff_pct_pts'],
                assetRows.map((r) => [
                  r.id,
                  (r.weightQuantum * 100).toFixed(2),
                  (r.weightClassical * 100).toFixed(2),
                  ((r.weightQuantum - r.weightClassical) * 100).toFixed(2),
                ]),
              )}
            />
          </div>

          <svg viewBox={`0 0 ${tmW} ${tmH}`} style={{ width: '100%', height: `${tmH}px`, background: FINANCE_THEME.bgPlot, borderRadius: '6px', border: `1px solid ${FINANCE_THEME.border}` }}>
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const py = 18 + (1 - t) * (tmH - 52);
              const val = yMaxW * t * 100;
              return (
                <g key={t}>
                  <line x1="40" y1={py} x2={tmW - 12} y2={py} stroke="rgba(148,163,184,0.14)" strokeWidth="1" />
                  <text x="35" y={py + 3} textAnchor="end" fill={FINANCE_THEME.silverDim} fontSize="9" fontFamily="ui-monospace, Menlo, monospace">
                    {val.toFixed(0)}%
                  </text>
                </g>
              );
            })}
            {assetRows.map((r, i) => {
              const plotW = tmW - 56;
              const slotW = plotW / Math.max(1, assetRows.length);
              const barW = Math.min(20, Math.max(6, (slotW - 10) * 0.45));
              const cx = 44 + i * slotW + slotW / 2;
              const baseLine = tmH - 34;
              const chartH = tmH - 52;
              const qH = (r.weightQuantum / yMaxW) * chartH;
              const cH = (r.weightClassical / yMaxW) * chartH;
              const isH = hoverAsset === r.id;
              return (
                <g
                  key={r.id}
                  onMouseEnter={() => setHoverAsset(r.id)}
                  onMouseLeave={() => setHoverAsset(null)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect x={cx - barW - 1.5} y={baseLine - Math.max(1.5, qH)} width={barW} height={Math.max(1.5, qH)} rx="2" fill={FINANCE_THEME.cyan} opacity={isH ? 1 : 0.88} />
                  <rect x={cx + 1.5} y={baseLine - Math.max(1.5, cH)} width={barW} height={Math.max(1.5, cH)} rx="2" fill={FINANCE_THEME.silverMid} opacity={isH ? 1 : 0.72} />
                  <text x={cx} y={baseLine + 14} textAnchor="middle" fill={isH ? '#ffffff' : FINANCE_THEME.silverMuted} fontSize="9.2" fontWeight="700" fontFamily="ui-monospace, Menlo, monospace">
                    {r.id}
                  </text>
                </g>
              );
            })}
            <line x1="40" y1={tmH - 34} x2={tmW - 12} y2={tmH - 34} stroke="rgba(148,163,184,0.32)" strokeWidth="1" />
          </svg>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.60rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverMuted }}>
            <div style={{ display: 'flex', gap: '12px' }}>
              <span><span style={{ color: FINANCE_THEME.cyan }}>■</span> Quantum (QUBO/QAOA)</span>
              <span><span style={{ color: FINANCE_THEME.silverMid }}>■</span> Classical Markowitz</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
