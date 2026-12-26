import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ProvenanceBadge } from './FinanceBadges';
import { exportRowsToCsv, slugifyFilename } from './financeExport';
import DownloadCsvButton from './DownloadCsvButton';

// ---------------------------------------------------------------------------
// Shared Sizing, Formatting & Colormap Helpers
// ---------------------------------------------------------------------------

function useMeasureWidth(fallback = 540) {
  const ref = useRef(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const update = () => {
      const w = Math.round(el.clientWidth);
      if (w >= 180) setWidth((prev) => (Math.abs(prev - w) > 2 ? w : prev));
    };
    update();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

function fmtTick(v) {
  if (!Number.isFinite(v)) return '0';
  const av = Math.abs(v);
  if (av === 0) return '0';
  if (av >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (av >= 1e4) return `${(v / 1e3).toFixed(0)}k`;
  if (av >= 1e3) return `${(v / 1e3).toFixed(1)}k`;
  if (av >= 100) return v.toFixed(0);
  if (av >= 10) return v.toFixed(1);
  if (av >= 1) return v.toFixed(2);
  if (av >= 0.01) return v.toFixed(2);
  if (av >= 0.001) return v.toFixed(3);
  return v.toExponential(1);
}

function fmtTooltip(v) {
  if (!Number.isFinite(v)) return String(v);
  const av = Math.abs(v);
  if (av >= 1e4) return v.toLocaleString(undefined, { maximumFractionDigits: 1 });
  if (av >= 10) return v.toFixed(2);
  if (av >= 0.001 || av === 0) return v.toFixed(4);
  return v.toExponential(3);
}

function niceStep(range, targetTicks = 5) {
  if (range <= 0 || !Number.isFinite(range)) return 1;
  const rough = range / Math.max(2, targetTicks);
  const exp = Math.floor(Math.log10(rough));
  const f = rough / Math.pow(10, exp);
  let nf = 1;
  if (f <= 1.2) nf = 1;
  else if (f <= 2.2) nf = 2;
  else if (f <= 3.0) nf = 2.5;
  else if (f <= 6.5) nf = 5;
  else nf = 10;
  return nf * Math.pow(10, exp);
}

function niceTicks(minV, maxV, target = 5) {
  if (!Number.isFinite(minV) || !Number.isFinite(maxV)) return [0, 1];
  if (Math.abs(maxV - minV) < 1e-12) {
    const c = minV;
    return [c - 0.5, c, c + 0.5];
  }
  const step = niceStep(maxV - minV, target);
  const start = Math.floor(minV / step) * step;
  const end = Math.ceil(maxV / step) * step;
  const out = [];
  for (let v = start; v <= end + step * 0.01 && out.length < 14; v += step) {
    out.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(10)));
  }
  return out;
}

// Perceptually uniform Ocean-Cyan-Silver scientific stops (zero purple/violet)
const VIRIDIS_STOPS = [
  [5, 28, 56],
  [12, 74, 110],
  [6, 148, 186],
  [34, 211, 238],
  [226, 232, 240],
];

function sampleColormap(t, cmap = 'viridis') {
  const c = Math.max(0, Math.min(1, t));
  if (cmap === 'diverging') {
    // Rose (#f43f5e) -> Deep Slate (#1e293b) -> Emerald (#10b981)
    if (c < 0.5) {
      const u = c * 2;
      const r = Math.round(244 + (30 - 244) * u);
      const g = Math.round(63 + (41 - 63) * u);
      const b = Math.round(94 + (59 - 94) * u);
      return `rgb(${r},${g},${b})`;
    }
    const u = (c - 0.5) * 2;
    const r = Math.round(30 + (16 - 30) * u);
    const g = Math.round(41 + (185 - 41) * u);
    const b = Math.round(59 + (129 - 59) * u);
    return `rgb(${r},${g},${b})`;
  }
  if (cmap === 'cyan') {
    const r = Math.round(12 + (34 - 12) * c);
    const g = Math.round(26 + (211 - 26) * c);
    const b = Math.round(44 + (238 - 44) * c);
    return `rgb(${r},${g},${b})`;
  }
  const scaled = c * (VIRIDIS_STOPS.length - 1);
  const idx = Math.min(VIRIDIS_STOPS.length - 2, Math.floor(scaled));
  const f = scaled - idx;
  const a = VIRIDIS_STOPS[idx];
  const b = VIRIDIS_STOPS[idx + 1];
  const r = Math.round(a[0] + (b[0] - a[0]) * f);
  const g = Math.round(a[1] + (b[1] - a[1]) * f);
  const bl = Math.round(a[2] + (b[2] - a[2]) * f);
  return `rgb(${r},${g},${bl})`;
}

const CARD_STYLE = {
  background: 'linear-gradient(180deg, #080a0f 0%, #05070b 100%)',
  border: '1px solid rgba(148, 163, 184, 0.24)',
  borderRadius: '8px',
  padding: '12px 14px',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.03)',
  position: 'relative',
  minWidth: 0,
};

const TOOLTIP_STYLE = {
  position: 'absolute',
  pointerEvents: 'none',
  background: 'rgba(9, 13, 20, 0.96)',
  border: '1px solid rgba(56, 189, 248, 0.45)',
  borderRadius: '6px',
  padding: '6px 9px',
  fontSize: '0.67rem',
  fontFamily: 'var(--lab-font-mono, monospace)',
  color: '#e2e8f0',
  boxShadow: '0 8px 24px rgba(0,0,0,0.55)',
  zIndex: 12,
  whiteSpace: 'nowrap',
};

function starPath(cx, cy, outerR, innerR) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + r * Math.cos(ang)).toFixed(1)},${(cy + r * Math.sin(ang)).toFixed(1)}`);
  }
  return `M ${pts.join(' L ')} Z`;
}

// ---------------------------------------------------------------------------
// 1. MultiLineChart (Publication-grade, ResizeObserver, Crosshair & Tooltips)
// ---------------------------------------------------------------------------

export function MultiLineChart({
  title,
  subtitle = null,
  series = [],
  xLabel = '',
  yLabel = '',
  height = 240,
  badge = null,
  logX = false,
  logY = false,
  showDiagonal = false,
  refLines = [],
  areaFill = false,
  xDecimals = null,
  yDecimals = null,
  rotateXLabels = false,
}) {
  const [boxRef, rawW] = useMeasureWidth(540);
  const [hover, setHover] = useState(null);
  const w = Math.max(300, rawW - 2);
  const h = height;
  const pad = { l: 58, r: 20, t: 18, b: rotateXLabels ? 52 : 40 };
  const innerW = Math.max(60, w - pad.l - pad.r);
  const innerH = Math.max(60, h - pad.t - pad.b);

  const tx = (x) => (logX ? Math.log10(Math.max(x, 1e-9)) : x);
  const ty = (y) => (logY ? Math.log10(Math.max(y, 1e-9)) : y);

  const { minX, maxX, minY, maxY, xTicks, yTicks } = useMemo(() => {
    const ftx = (x) => (logX ? Math.log10(Math.max(x, 1e-9)) : x);
    const fty = (y) => (logY ? Math.log10(Math.max(y, 1e-9)) : y);
    const pts = series.flatMap((s) => (s.points || []).map((p) => ({ x: ftx(p.x), y: fty(p.y) })));
    const extraX = refLines.filter((r) => r.x !== undefined).map((r) => ftx(r.x));
    const extraY = refLines.filter((r) => r.y !== undefined).map((r) => fty(r.y));
    let loX = pts.length ? Math.min(...pts.map((p) => p.x), ...extraX) : 0;
    let hiX = pts.length ? Math.max(...pts.map((p) => p.x), ...extraX) : 1;
    let loY = pts.length ? Math.min(...pts.map((p) => p.y), ...extraY) : 0;
    let hiY = pts.length ? Math.max(...pts.map((p) => p.y), ...extraY) : 1;
    if (showDiagonal) {
      loX = Math.min(loX, 0); hiX = Math.max(hiX, 1);
      loY = Math.min(loY, 0); hiY = Math.max(hiY, 1);
    }
    const yt = logY
      ? Array.from({ length: Math.max(2, Math.ceil(hiY) - Math.floor(loY) + 1) }, (_, i) => Math.floor(loY) + i)
      : niceTicks(loY, hiY, 5);
    const xt = logX
      ? Array.from({ length: Math.max(2, Math.ceil(hiX) - Math.floor(loX) + 1) }, (_, i) => Math.floor(loX) + i)
      : niceTicks(loX, hiX, 6);
    const yLo = logY ? Math.min(...yt) : Math.min(loY, yt[0]);
    const yHi = logY ? Math.max(...yt) : Math.max(hiY, yt[yt.length - 1]);
    const xLo = logX ? Math.min(...xt) : Math.min(loX, xt[0]);
    const xHi = logX ? Math.max(...xt) : Math.max(hiX, xt[xt.length - 1]);
    const yPad = logY ? 0 : (yHi - yLo) * 0.04 || 0.05;
    return {
      minX: xLo,
      maxX: xHi === xLo ? xLo + 1 : xHi,
      minY: yLo - yPad * 0.25,
      maxY: yHi + yPad,
      xTicks: xt,
      yTicks: yt,
    };
  }, [series, refLines, showDiagonal, logX, logY]);

  const mx = (x) => pad.l + ((tx(x) - minX) / Math.max(1e-9, maxX - minX)) * innerW;
  const my = (y) => pad.t + innerH - ((ty(y) - minY) / Math.max(1e-9, maxY - minY)) * innerH;

  const handleMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * w;
    if (px < pad.l || px > w - pad.r) {
      setHover(null);
      return;
    }
    const targetTx = minX + ((px - pad.l) / innerW) * (maxX - minX);
    let bestPt = null;
    let bestDist = Infinity;
    const rows = [];
    for (const s of series) {
      if (!s.points?.length) continue;
      let nearest = s.points[0];
      let dMin = Math.abs(tx(nearest.x) - targetTx);
      for (const p of s.points) {
        const d = Math.abs(tx(p.x) - targetTx);
        if (d < dMin) {
          dMin = d;
          nearest = p;
        }
      }
      rows.push({ label: s.label, color: s.color, x: nearest.x, y: nearest.y });
      if (dMin < bestDist) {
        bestDist = dMin;
        bestPt = nearest;
      }
    }
    if (bestPt) {
      setHover({
        svgX: mx(bestPt.x),
        xPx: e.clientX - rect.left,
        yPx: e.clientY - rect.top,
        boxW: rect.width,
        xVal: bestPt.x,
        rows,
      });
    }
  };

  const gradId = `area-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const primary = series[0];

  return (
    <div style={CARD_STYLE}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#f1f5f9', letterSpacing: '0.01em' }}>{title}</span>
            {badge && <ProvenanceBadge label={badge} />}
          </div>
          {subtitle && <span style={{ fontSize: '0.64rem', color: '#94a3b8' }}>{subtitle}</span>}
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '0.64rem', alignItems: 'center' }}>
          {series.map((s) => (
            <span key={s.label} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#cbd5e1' }}>
              <svg width="16" height="8" aria-hidden="true">
                <line x1="0" y1="4" x2="16" y2="4" stroke={s.color} strokeWidth={s.width || 2} strokeDasharray={s.dashed ? '4 2' : undefined} />
                {s.dots && <circle cx="8" cy="4" r="2.2" fill={s.color} />}
              </svg>
              <span>{s.label}</span>
            </span>
          ))}
          <DownloadCsvButton
            onClick={() => {
              const headers = ['series', xLabel || 'x', yLabel || 'y'];
              const rows = series.flatMap((s) => (s.points || []).map((p) => [s.label, p.x, p.y]));
              exportRowsToCsv(slugifyFilename(title), headers, rows);
            }}
          />
        </div>
      </div>

      <div ref={boxRef} style={{ position: 'relative', width: '100%' }}>
        <svg
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          style={{ width: '100%', height: `${h}px`, display: 'block', background: '#0c1118', borderRadius: '6px' }}
          onMouseMove={handleMove}
          onMouseLeave={() => setHover(null)}
        >
          <defs>
            {primary && (
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={primary.color} stopOpacity="0.22" />
                <stop offset="100%" stopColor={primary.color} stopOpacity="0.01" />
              </linearGradient>
            )}
          </defs>

          {/* Gridlines & Y ticks */}
          {yTicks.map((tVal) => {
            const raw = logY ? Math.pow(10, tVal) : tVal;
            const py = my(raw);
            if (py < pad.t - 2 || py > pad.t + innerH + 2) return null;
            const lbl = yDecimals !== null ? raw.toFixed(yDecimals) : fmtTick(raw);
            return (
              <g key={`y-${tVal}`}>
                <line x1={pad.l} y1={py} x2={w - pad.r} y2={py} stroke="rgba(148,163,184,0.14)" strokeWidth="1" />
                <line x1={pad.l - 4} y1={py} x2={pad.l} y2={py} stroke="#64748b" strokeWidth="1" />
                <text x={pad.l - 8} y={py + 3.5} fill="#94a3b8" fontSize="10" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace" textAnchor="end">
                  {lbl}
                </text>
              </g>
            );
          })}

          {/* Gridlines & X ticks */}
          {xTicks.map((tVal) => {
            const raw = logX ? Math.pow(10, tVal) : tVal;
            const px = mx(raw);
            if (px < pad.l - 2 || px > w - pad.r + 2) return null;
            const lbl = xDecimals !== null ? raw.toFixed(xDecimals) : fmtTick(raw);
            return (
              <g key={`x-${tVal}`}>
                <line x1={px} y1={pad.t} x2={px} y2={pad.t + innerH} stroke="rgba(148,163,184,0.08)" strokeWidth="1" />
                <line x1={px} y1={pad.t + innerH} x2={px} y2={pad.t + innerH + 4} stroke="#64748b" strokeWidth="1" />
                <text
                  x={px}
                  y={pad.t + innerH + (rotateXLabels ? 10 : 16)}
                  fill="#94a3b8"
                  fontSize="10"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  textAnchor={rotateXLabels ? 'end' : 'middle'}
                  transform={rotateXLabels ? `rotate(-38 ${px} ${pad.t + innerH + 10})` : undefined}
                >
                  {lbl}
                </text>
              </g>
            );
          })}

          {/* Plot frame */}
          <rect x={pad.l} y={pad.t} width={innerW} height={innerH} fill="none" stroke="rgba(148,163,184,0.28)" strokeWidth="1" />

          {/* Diagonal chance baseline for ROC curves */}
          {showDiagonal && (
            <line x1={mx(0)} y1={my(0)} x2={mx(1)} y2={my(1)} stroke="rgba(148,163,184,0.45)" strokeWidth="1.2" strokeDasharray="5 4" />
          )}

          {/* Reference marker lines */}
          {refLines.map((rl, idx) => {
            const col = rl.color || '#f87171';
            if (rl.x !== undefined) {
              const px = mx(rl.x);
              return (
                <g key={`refx-${idx}`}>
                  <line x1={px} y1={pad.t} x2={px} y2={pad.t + innerH} stroke={col} strokeWidth="1.5" strokeDasharray={rl.dashed === false ? undefined : '5 3'} />
                  {rl.label && (
                    <text x={Math.min(w - pad.r - 4, Math.max(pad.l + 4, px + 4))} y={pad.t + 12 + idx * 12} fill={col} fontSize="9.5" fontFamily="ui-monospace, monospace" fontWeight="700">
                      {rl.label}
                    </text>
                  )}
                </g>
              );
            }
            if (rl.y !== undefined) {
              const py = my(rl.y);
              return (
                <g key={`refy-${idx}`}>
                  <line x1={pad.l} y1={py} x2={w - pad.r} y2={py} stroke={col} strokeWidth="1.2" strokeDasharray={rl.dashed === false ? undefined : '4 3'} />
                  {rl.label && (
                    <text x={w - pad.r - 4} y={Math.max(pad.t + 10, py - 4)} fill={col} fontSize="9.5" fontFamily="ui-monospace, monospace" textAnchor="end" fontWeight="700">
                      {rl.label}
                    </text>
                  )}
                </g>
              );
            }
            return null;
          })}

          {/* Optional area fill */}
          {areaFill && primary?.points?.length > 1 && (
            <path
              d={[
                `M ${mx(primary.points[0].x).toFixed(1)} ${(pad.t + innerH).toFixed(1)}`,
                ...primary.points.map((p) => `L ${mx(p.x).toFixed(1)} ${my(p.y).toFixed(1)}`),
                `L ${mx(primary.points[primary.points.length - 1].x).toFixed(1)} ${(pad.t + innerH).toFixed(1)} Z`,
              ].join(' ')}
              fill={`url(#${gradId})`}
            />
          )}

          {/* Lines & Dots */}
          {series.map((s) => {
            if (!s.points?.length) return null;
            const d = s.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${mx(p.x).toFixed(1)} ${my(p.y).toFixed(1)}`).join(' ');
            return (
              <g key={s.label}>
                <path d={d} fill="none" stroke={s.color} strokeWidth={s.width || 2.1} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? '6 3.5' : undefined} />
                {s.dots && s.points.map((p, i) => (
                  <circle key={i} cx={mx(p.x)} cy={my(p.y)} r="3.2" fill={s.color} stroke="#0c1118" strokeWidth="1" />
                ))}
              </g>
            );
          })}

          {/* Hover Crosshair */}
          {hover && (
            <g>
              <line x1={hover.svgX} y1={pad.t} x2={hover.svgX} y2={pad.t + innerH} stroke="rgba(226,232,240,0.45)" strokeWidth="1" strokeDasharray="3 3" />
              {hover.rows.map((r) => (
                <circle key={r.label} cx={mx(r.x)} cy={my(r.y)} r="4.5" fill={r.color} stroke="#ffffff" strokeWidth="1.4" />
              ))}
            </g>
          )}

          {/* Axis Labels */}
          <text x={pad.l + innerW / 2} y={h - 6} fill="#cbd5e1" fontSize="11" fontWeight="500" textAnchor="middle">{xLabel}</text>
          <text x={15} y={pad.t + innerH / 2} fill="#cbd5e1" fontSize="11" fontWeight="500" textAnchor="middle" transform={`rotate(-90 15 ${pad.t + innerH / 2})`}>{yLabel}</text>
        </svg>

        {hover && (
          <div
            style={{
              ...TOOLTIP_STYLE,
              left: hover.xPx > hover.boxW * 0.62 ? undefined : `${Math.min(hover.boxW - 140, hover.xPx + 14)}px`,
              right: hover.xPx > hover.boxW * 0.62 ? `${Math.max(8, hover.boxW - hover.xPx + 14)}px` : undefined,
              top: `${Math.max(8, Math.min(h - 90, hover.yPx - 12))}px`,
            }}
          >
            <div style={{ color: '#94a3b8', marginBottom: '3px', borderBottom: '1px solid rgba(148,163,184,0.2)', paddingBottom: '2px' }}>
              {xLabel || 'x'}: <strong style={{ color: '#f8fafc' }}>{fmtTooltip(hover.xVal)}</strong>
            </div>
            {hover.rows.map((r) => (
              <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', lineHeight: 1.45 }}>
                <span style={{ color: r.color }}>● {r.label}</span>
                <strong>{fmtTooltip(r.y)}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. BarDistributionChart (Crisp histograms, markerLines, legends & hover)
// ---------------------------------------------------------------------------

export function BarDistributionChart({
  title,
  subtitle = null,
  bars = [],
  xLabel = '',
  yLabel = '',
  height = 240,
  badge = null,
  markerLines = [],
  primaryLabel = null,
  compareLabel = null,
  rotateXLabels = 'auto',
}) {
  const [boxRef, rawW] = useMeasureWidth(540);
  const [hoverIdx, setHoverIdx] = useState(null);
  const w = Math.max(300, rawW - 2);
  const h = height;
  const shouldRotate = rotateXLabels === 'auto'
    ? bars.length >= 6 && bars.some((b) => String(b.label).length >= 5)
    : Boolean(rotateXLabels);
  const pad = { l: 56, r: 20, t: 22, b: shouldRotate ? 56 : 40 };
  const innerW = Math.max(60, w - pad.l - pad.r);
  const innerH = Math.max(60, h - pad.t - pad.b);

  const rawMax = Math.max(1e-6, ...bars.map((b) => Math.max(b.value || 0, b.compare || 0)));
  const yTicks = niceTicks(0, rawMax * 1.06, 5);
  const maxY = Math.max(rawMax * 1.06, yTicks[yTicks.length - 1] || 1);
  const bw = innerW / Math.max(1, bars.length);

  // Interpolate data-space markerLines (e.g., Strike K or true amplitude a=0.20)
  const numericXs = bars.map((b) => (b.xNum !== undefined ? b.xNum : Number(String(b.label).replace(/[^0-9.-]/g, ''))));
  const allNumeric = bars.length >= 2 && numericXs.every((v) => Number.isFinite(v));
  const resolveMarkerFrac = (m) => {
    if (m.frac !== undefined) return Math.max(0, Math.min(1, m.frac));
    if (m.xValue !== undefined && allNumeric) {
      const lo = numericXs[0];
      const hi = numericXs[numericXs.length - 1];
      if (hi > lo) {
        // Place relative to bar centers
        const norm = (m.xValue - lo) / (hi - lo);
        const barCenterFrac = (0.5 + norm * (bars.length - 1)) / bars.length;
        return Math.max(0, Math.min(1, barCenterFrac));
      }
    }
    return null;
  };

  const hovered = hoverIdx !== null ? bars[hoverIdx] : null;
  const hasCompare = bars.some((b) => b.compare !== undefined);

  return (
    <div style={CARD_STYLE}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#f1f5f9' }}>{title}</span>
            {badge && <ProvenanceBadge label={badge} />}
          </div>
          {subtitle && <span style={{ fontSize: '0.64rem', color: '#94a3b8' }}>{subtitle}</span>}
        </div>
        <div style={{ display: 'flex', gap: '10px', fontSize: '0.64rem', color: '#cbd5e1', alignItems: 'center', flexWrap: 'wrap' }}>
          {primaryLabel && <span><span style={{ color: bars[0]?.color || '#38bdf8' }}>■</span> {primaryLabel}</span>}
          {hasCompare && compareLabel && <span><span style={{ color: bars[0]?.compareColor || '#f59e0b' }}>■</span> {compareLabel}</span>}
          <DownloadCsvButton
            onClick={() => {
              const headers = hasCompare
                ? [xLabel || 'label', primaryLabel || yLabel || 'value', compareLabel || 'baseline']
                : [xLabel || 'label', primaryLabel || yLabel || 'value'];
              const rows = bars.map((b) => (hasCompare ? [b.label, b.value, b.compare ?? ''] : [b.label, b.value]));
              exportRowsToCsv(slugifyFilename(title), headers, rows);
            }}
          />
        </div>
      </div>

      <div ref={boxRef} style={{ position: 'relative', width: '100%' }}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: `${h}px`, display: 'block', background: '#0c1118', borderRadius: '6px' }}>
          {yTicks.map((tv) => {
            const py = pad.t + innerH - (tv / maxY) * innerH;
            if (py < pad.t - 2) return null;
            return (
              <g key={tv}>
                <line x1={pad.l} y1={py} x2={w - pad.r} y2={py} stroke="rgba(148,163,184,0.14)" strokeWidth="1" />
                <line x1={pad.l - 4} y1={py} x2={pad.l} y2={py} stroke="#64748b" strokeWidth="1" />
                <text x={pad.l - 8} y={py + 3.5} fill="#94a3b8" fontSize="10" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace" textAnchor="end">
                  {fmtTick(tv)}
                </text>
              </g>
            );
          })}

          {bars.map((b, i) => {
            const slotX = pad.l + i * bw;
            const gap = b.compare !== undefined ? 2 : Math.min(8, bw * 0.16);
            const barW = Math.max(3, b.compare !== undefined ? (bw - 6) * 0.48 : bw - gap);
            const x0 = slotX + (bw - (b.compare !== undefined ? barW * 2 + 2 : barW)) / 2;
            const bh = ((b.value || 0) / maxY) * innerH;
            const ch = b.compare !== undefined ? ((b.compare || 0) / maxY) * innerH : 0;
            const showLbl = bars.length <= 12 || i % Math.ceil(bars.length / 9) === 0;
            const isHover = hoverIdx === i;
            const fill1 = b.highlight ? '#ef4444' : b.color || '#3b82f6';
            const fill2 = b.compareColor || '#f59e0b';
            return (
              <g
                key={i}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                style={{ cursor: 'crosshair' }}
              >
                <rect x={slotX} y={pad.t} width={bw} height={innerH} fill={isHover ? 'rgba(148,163,184,0.08)' : 'transparent'} />
                <rect
                  x={x0}
                  y={pad.t + innerH - Math.max(1.5, bh)}
                  width={barW}
                  height={Math.max(1.5, bh)}
                  fill={fill1}
                  rx="2"
                  opacity={isHover ? 1 : 0.88}
                  stroke={isHover ? '#e2e8f0' : 'none'}
                  strokeWidth="1"
                />
                {b.compare !== undefined && (
                  <rect
                    x={x0 + barW + 2}
                    y={pad.t + innerH - Math.max(1.5, ch)}
                    width={barW}
                    height={Math.max(1.5, ch)}
                    fill={fill2}
                    rx="2"
                    opacity={isHover ? 1 : 0.82}
                    stroke={isHover ? '#e2e8f0' : 'none'}
                    strokeWidth="1"
                  />
                )}
                {showLbl && (
                  <text
                    x={slotX + bw / 2}
                    y={pad.t + innerH + (shouldRotate ? 10 : 16)}
                    fill={isHover ? '#f8fafc' : '#94a3b8'}
                    fontSize="9.5"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    textAnchor={shouldRotate ? 'end' : 'middle'}
                    transform={shouldRotate ? `rotate(-40 ${slotX + bw / 2} ${pad.t + innerH + 10})` : undefined}
                  >
                    {b.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Frame */}
          <rect x={pad.l} y={pad.t} width={innerW} height={innerH} fill="none" stroke="rgba(148,163,184,0.28)" strokeWidth="1" />

          {/* Vertical marker lines */}
          {markerLines.map((m, idx) => {
            const frac = resolveMarkerFrac(m);
            if (frac === null) return null;
            const px = pad.l + frac * innerW;
            const col = m.color || '#ef4444';
            return (
              <g key={idx}>
                <line x1={px} y1={pad.t} x2={px} y2={pad.t + innerH} stroke={col} strokeWidth="1.8" strokeDasharray="5 3" />
                {m.label && (
                  <g>
                    <rect x={Math.min(w - pad.r - 68, Math.max(pad.l + 2, px + 3))} y={pad.t + 3 + idx * 16} width="64" height="14" rx="3" fill="rgba(9,13,20,0.9)" stroke={col} strokeWidth="0.7" />
                    <text x={Math.min(w - pad.r - 36, Math.max(pad.l + 34, px + 35))} y={pad.t + 13 + idx * 16} fill={col} fontSize="8.8" fontFamily="ui-monospace, monospace" textAnchor="middle" fontWeight="700">
                      {m.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          <text x={pad.l + innerW / 2} y={h - 6} fill="#cbd5e1" fontSize="11" fontWeight="500" textAnchor="middle">{xLabel}</text>
          <text x={15} y={pad.t + innerH / 2} fill="#cbd5e1" fontSize="11" fontWeight="500" textAnchor="middle" transform={`rotate(-90 15 ${pad.t + innerH / 2})`}>{yLabel}</text>
        </svg>

        {hovered && hoverIdx !== null && (
          <div
            style={{
              ...TOOLTIP_STYLE,
              left: hoverIdx > bars.length * 0.62 ? undefined : `${Math.min(w - 130, pad.l + (hoverIdx + 0.5) * bw + 12)}px`,
              right: hoverIdx > bars.length * 0.62 ? `${Math.max(8, w - (pad.l + (hoverIdx + 0.5) * bw) + 12)}px` : undefined,
              top: '12px',
            }}
          >
            <div style={{ color: '#94a3b8', marginBottom: '2px' }}>{xLabel || 'Bin'}: <strong style={{ color: '#f8fafc' }}>{hovered.label}</strong></div>
            <div style={{ color: hovered.highlight ? '#f87171' : hovered.color || '#38bdf8' }}>
              {primaryLabel || yLabel || 'Value'}: <strong>{fmtTooltip(hovered.value)}</strong>
            </div>
            {hovered.compare !== undefined && (
              <div style={{ color: hovered.compareColor || '#f59e0b' }}>
                {compareLabel || 'Baseline'}: <strong>{fmtTooltip(hovered.compare)}</strong>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. MatrixHeatmap (Viridis / Diverging / Cyan + Colorbar + Hover Tooltip)
// ---------------------------------------------------------------------------

export function MatrixHeatmap({
  title,
  subtitle = null,
  matrix = [],
  rowLabels = [],
  colLabels = [],
  badge = null,
  colormap = 'viridis',
  decimals = 3,
  fixedRange = null,
}) {
  const [hoverCell, setHoverCell] = useState(null);
  const flat = matrix.flat().filter((v) => Number.isFinite(v));
  const minV = fixedRange ? fixedRange[0] : (flat.length ? Math.min(...flat) : 0);
  const maxV = fixedRange ? fixedRange[1] : (flat.length ? Math.max(...flat) : 1);
  const span = Math.max(1e-9, maxV - minV);
  const cbGrad = [0, 0.25, 0.5, 0.75, 1].map((t) => `${sampleColormap(1 - t, colormap)} ${Math.round(t * 100)}%`).join(', ');

  return (
    <div style={CARD_STYLE}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px', gap: '6px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#f1f5f9' }}>{title}</span>
            {badge && <ProvenanceBadge label={badge} />}
          </div>
          {subtitle && <span style={{ fontSize: '0.64rem', color: '#94a3b8' }}>{subtitle}</span>}
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {hoverCell && (
            <span style={{ fontSize: '0.66rem', fontFamily: 'var(--lab-font-mono, monospace)', color: '#67e8f9', background: 'rgba(34,211,238,0.12)', padding: '2px 7px', borderRadius: '4px', border: '1px solid rgba(34,211,238,0.35)' }}>
              ({rowLabels[hoverCell.i]}, {colLabels[hoverCell.j]}) = {fmtTooltip(matrix[hoverCell.i][hoverCell.j])}
            </span>
          )}
          <DownloadCsvButton
            onClick={() => {
              const headers = ['row', ...colLabels];
              const rows = matrix.map((row, i) => [rowLabels[i], ...row]);
              exportRowsToCsv(slugifyFilename(title), headers, rows);
            }}
          />
        </div>
      </div>

      <div style={{ display: 'flex', gap: '12px', alignItems: 'stretch', overflowX: 'auto' }}>
        <table style={{ flex: 1, borderCollapse: 'separate', borderSpacing: '2px', fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono, monospace)', background: '#0c1118', padding: '6px', borderRadius: '6px' }}>
          <thead>
            <tr>
              <th style={{ padding: '4px 6px' }} />
              {colLabels.map((c) => (
                <th key={c} style={{ padding: '4px 6px', color: '#cbd5e1', fontWeight: 600, fontSize: '0.66rem', textAlign: 'center' }}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.map((row, i) => (
              <tr key={i}>
                <td style={{ padding: '4px 6px', color: '#cbd5e1', fontWeight: 600, fontSize: '0.66rem', whiteSpace: 'nowrap', textAlign: 'right' }}>{rowLabels[i]}</td>
                {row.map((v, j) => {
                  const t = (v - minV) / span;
                  const bg = sampleColormap(t, colormap);
                  const isLight = colormap === 'viridis' ? t > 0.62 : colormap === 'cyan' ? t > 0.55 : false;
                  const isH = hoverCell?.i === i && hoverCell?.j === j;
                  return (
                    <td
                      key={j}
                      onMouseEnter={() => setHoverCell({ i, j })}
                      onMouseLeave={() => setHoverCell(null)}
                      style={{
                        padding: '10px 6px',
                        textAlign: 'center',
                        background: bg,
                        color: isLight ? '#0f172a' : '#f8fafc',
                        borderRadius: '3px',
                        fontWeight: 700,
                        outline: isH ? '2px solid #f8fafc' : 'none',
                        cursor: 'crosshair',
                        minWidth: '48px',
                      }}
                    >
                      {typeof v === 'number' ? v.toFixed(decimals) : v}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        {/* Vertical colorbar */}
        <div style={{ display: 'flex', gap: '5px', alignItems: 'stretch', padding: '18px 0 8px' }}>
          <div style={{ width: '12px', borderRadius: '3px', background: `linear-gradient(to bottom, ${cbGrad})`, border: '1px solid rgba(148,163,184,0.35)' }} />
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', fontSize: '0.60rem', fontFamily: 'var(--lab-font-mono, monospace)', color: '#94a3b8' }}>
            <span>{fmtTick(maxV)}</span>
            <span>{fmtTick((minV + maxV) * 0.5)}</span>
            <span>{fmtTick(minV)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. ClusterGraphSvg (Axes, Grid, Green Edges, Red Star Representatives)
// ---------------------------------------------------------------------------

export function ClusterGraphSvg({ title, subtitle = null, nodes = [], edges = [], badge = null, height = 240 }) {
  const [boxRef, rawW] = useMeasureWidth(460);
  const [hoverNode, setHoverNode] = useState(null);
  const w = Math.max(280, rawW - 2);
  const h = height;
  const pad = { l: 48, r: 22, t: 18, b: 36 };
  const innerW = Math.max(60, w - pad.l - pad.r);
  const innerH = Math.max(60, h - pad.t - pad.b);

  const xs = nodes.map((n) => n.x);
  const ys = nodes.map((n) => n.y);
  const rawMinX = xs.length ? Math.min(...xs) : -1;
  const rawMaxX = xs.length ? Math.max(...xs) : 1;
  const rawMinY = ys.length ? Math.min(...ys) : -1;
  const rawMaxY = ys.length ? Math.max(...ys) : 1;
  const spanX = Math.max(0.18, rawMaxX - rawMinX);
  const spanY = Math.max(0.18, rawMaxY - rawMinY);
  const padX = spanX * 0.24;
  const padY = spanY * 0.28;
  const minX = rawMinX - padX;
  const maxX = rawMaxX + padX * 1.6;
  const minY = rawMinY - padY;
  const maxY = rawMaxY + padY;
  const px = (x) => pad.l + ((x - minX) / Math.max(1e-6, maxX - minX)) * innerW;
  const py = (y) => pad.t + innerH - ((y - minY) / Math.max(1e-6, maxY - minY)) * innerH;
  const xTicks = niceTicks(minX, maxX, 5);
  const yTicks = niceTicks(minY, maxY, 5);
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));

  return (
    <div style={CARD_STYLE}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px', gap: '6px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#f1f5f9' }}>{title}</span>
            {badge && <ProvenanceBadge label={badge} />}
          </div>
          {subtitle && <span style={{ fontSize: '0.64rem', color: '#94a3b8' }}>{subtitle}</span>}
        </div>
        <div style={{ display: 'flex', gap: '10px', fontSize: '0.62rem', color: '#cbd5e1', alignItems: 'center', flexWrap: 'wrap' }}>
          <span><span style={{ color: '#ef4444' }}>★</span> Rep</span>
          <span><span style={{ color: '#38bdf8' }}>●</span> Asset</span>
          <span><span style={{ color: '#22c55e' }}>―</span> Similarity edge</span>
          <DownloadCsvButton
            onClick={() => {
              const headers = ['type', 'id_or_from', 'to', 'x_or_similarity', 'y', 'is_representative'];
              const rows = [
                ...nodes.map((n) => ['NODE', n.id, n.cluster_rep || '', n.x, n.y, n.is_representative ? 'YES' : 'NO']),
                ...edges.map((e) => ['EDGE', e.from, e.to, e.similarity ?? '', '', '']),
              ];
              exportRowsToCsv(slugifyFilename(title), headers, rows);
            }}
          />
        </div>
      </div>

      <div ref={boxRef} style={{ position: 'relative', width: '100%' }}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: `${h}px`, display: 'block', background: '#0c1118', borderRadius: '6px' }}>
          {yTicks.map((tv) => {
            const cy = py(tv);
            if (cy < pad.t || cy > pad.t + innerH) return null;
            return (
              <g key={`gy-${tv}`}>
                <line x1={pad.l} y1={cy} x2={w - pad.r} y2={cy} stroke="rgba(148,163,184,0.14)" />
                <text x={pad.l - 7} y={cy + 3.5} fill="#94a3b8" fontSize="9.5" fontFamily="ui-monospace, monospace" textAnchor="end">{tv.toFixed(1)}</text>
              </g>
            );
          })}
          {xTicks.map((tv) => {
            const cx = px(tv);
            if (cx < pad.l || cx > w - pad.r) return null;
            return (
              <g key={`gx-${tv}`}>
                <line x1={cx} y1={pad.t} x2={cx} y2={pad.t + innerH} stroke="rgba(148,163,184,0.12)" />
                <text x={cx} y={pad.t + innerH + 15} fill="#94a3b8" fontSize="9.5" fontFamily="ui-monospace, monospace" textAnchor="middle">{tv.toFixed(1)}</text>
              </g>
            );
          })}
          <rect x={pad.l} y={pad.t} width={innerW} height={innerH} fill="none" stroke="rgba(148,163,184,0.3)" />

          {edges.map((e, i) => {
            const a = byId[e.from]; const b = byId[e.to];
            if (!a || !b) return null;
            const mxMid = (px(a.x) + px(b.x)) / 2;
            const myMid = (py(a.y) + py(b.y)) / 2;
            return (
              <g key={i}>
                <line x1={px(a.x)} y1={py(a.y)} x2={px(b.x)} y2={py(b.y)} stroke="#22c55e" strokeWidth="2.2" opacity="0.82" />
                {e.similarity !== undefined && (
                  <text x={mxMid} y={myMid - 4} fill="#86efac" fontSize="8.8" fontFamily="ui-monospace, monospace" textAnchor="middle">
                    {Number(e.similarity).toFixed(2)}
                  </text>
                )}
              </g>
            );
          })}

          {nodes.map((n, idx) => {
            const cx = px(n.x); const cy = py(n.y);
            const isH = hoverNode?.id === n.id;
            const dy = idx % 2 === 0 ? -13 : 17;
            return (
              <g
                key={n.id}
                onMouseEnter={() => setHoverNode(n)}
                onMouseLeave={() => setHoverNode(null)}
                style={{ cursor: 'pointer' }}
              >
                <circle cx={cx} cy={cy} r={isH ? 13 : 10} fill="#38bdf8" stroke="#0c1118" strokeWidth="2" opacity="0.92" />
                {n.is_representative && (
                  <path d={starPath(cx, cy, isH ? 11 : 8.5, isH ? 4.8 : 3.8)} fill="#ef4444" stroke="#fff" strokeWidth="0.9" />
                )}
                <text x={cx + 12} y={cy + (nodes.length <= 2 ? 4 : dy * 0.35)} fill={n.is_representative ? '#fca5a5' : '#e2e8f0'} fontSize="9.8" fontFamily="ui-monospace, monospace" fontWeight="700">
                  {n.id}{n.index !== undefined ? ` (${n.index})` : ` (${idx})`}
                </text>
              </g>
            );
          })}

          <text x={pad.l + innerW / 2} y={h - 6} fill="#94a3b8" fontSize="10" textAnchor="middle">Embedding X</text>
          <text x={14} y={pad.t + innerH / 2} fill="#94a3b8" fontSize="10" textAnchor="middle" transform={`rotate(-90 14 ${pad.t + innerH / 2})`}>Embedding Y</text>
        </svg>

        {hoverNode && (
          <div style={{ ...TOOLTIP_STYLE, right: '10px', top: '10px' }}>
            <div style={{ color: '#f8fafc', fontWeight: 700 }}>{hoverNode.id}</div>
            <div style={{ color: hoverNode.is_representative ? '#fca5a5' : '#67e8f9' }}>
              {hoverNode.is_representative ? '★ Cluster Representative' : `● Assigned → ${hoverNode.cluster_rep || 'Rep'}`}
            </div>
            <div style={{ color: '#94a3b8' }}>({hoverNode.x.toFixed(2)}, {hoverNode.y.toFixed(2)})</div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. QuantumCircuitSvg (Qiskit `mpl` Clifford Dark-Mode Style Renderer)
// ---------------------------------------------------------------------------

function gateColor(name) {
  const n = name.toLowerCase();
  if (n === 'h' || n === 'x' || n === 'cx' || n === 'cnot') return { bg: '#3b82f6', border: '#60a5fa', text: '#0b1120' };
  if (n === 'cz' || n === 'measure' || n === 'm') return { bg: '#0d9488', border: '#2dd4bf', text: '#041016' };
  if (['ry', 'rz', 'rx', 'r', 'p', 'cp', 's', 'sdg', 't', 'cry'].includes(n)) return { bg: '#0284c7', border: '#38bdf8', text: '#f8fafc' };
  return { bg: '#1e293b', border: '#64748b', text: '#f1f5f9' };
}

function parseQasmGates(qasm) {
  if (!qasm) return { nQ: 0, gates: [] };
  const lines = qasm.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('//') && !l.startsWith('OPENQASM') && !l.startsWith('include') && !l.startsWith('creg'));
  let nQ = 0;
  const gates = [];
  for (const line of lines) {
    const mReg = line.match(/^qreg\s+\w+\[(\d+)\];?/);
    if (mReg) { nQ = Math.max(nQ, Number(mReg[1])); continue; }
    if (line.startsWith('barrier')) {
      gates.push({ name: 'BARRIER', targets: [], controls: [], param: '' });
      continue;
    }
    const mMeas = line.match(/^measure\s+\w+\[(\d+)\]\s*->\s*\w+\[(\d+)\];?/);
    if (mMeas) { gates.push({ name: 'M', targets: [Number(mMeas[1])], controls: [], param: '' }); continue; }
    const m2p = line.match(/^([a-zA-Z0-9_]+)\(([^)]+)\)\s+\w+\[(\d+)\]\s*,\s*\w+\[(\d+)\];?/);
    if (m2p) {
      const pRaw = Number(m2p[2]);
      gates.push({ name: m2p[1].toUpperCase(), controls: [Number(m2p[3])], targets: [Number(m2p[4])], param: Number.isFinite(pRaw) ? pRaw.toFixed(2) : m2p[2] });
      continue;
    }
    const m2 = line.match(/^([a-zA-Z0-9_]+)\s+\w+\[(\d+)\]\s*,\s*\w+\[(\d+)\];?/);
    if (m2) {
      gates.push({ name: m2[1].toUpperCase(), controls: [Number(m2[2])], targets: [Number(m2[3])], param: '' });
      continue;
    }
    const m1p = line.match(/^([a-zA-Z0-9_]+)\(([^)]+)\)\s+\w+\[(\d+)\];?/);
    if (m1p) {
      const pRaw = Number(m1p[2]);
      gates.push({ name: m1p[1].toUpperCase(), controls: [], targets: [Number(m1p[3])], param: Number.isFinite(pRaw) ? pRaw.toFixed(2) : m1p[2] });
      continue;
    }
    const m1 = line.match(/^([a-zA-Z0-9_]+)\s+\w+\[(\d+)\];?/);
    if (m1) {
      gates.push({ name: m1[1].toUpperCase(), controls: [], targets: [Number(m1[2])], param: '' });
    }
  }
  return { nQ, gates };
}

function packColumns(gates, nQ) {
  const nextCol = new Array(Math.max(1, nQ)).fill(0);
  const placed = [];
  const barriers = [];
  for (const g of gates) {
    if (g.name === 'BARRIER') {
      const col = Math.max(0, ...nextCol);
      barriers.push(col);
      nextCol.fill(col + 1);
      continue;
    }
    const all = [...(g.controls || []), ...(g.targets || [])];
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    let col = 0;
    for (let q = lo; q <= hi; q++) col = Math.max(col, nextCol[q] || 0);
    placed.push({ ...g, col });
    for (let q = lo; q <= hi; q++) nextCol[q] = col + 1;
  }
  return { placed, barriers, numCols: Math.max(1, ...nextCol) };
}

function CircuitRows({ wireLabels, gates, maxColsPerRow = 18 }) {
  const nQ = wireLabels.length;
  const { placed, barriers, numCols } = useMemo(() => packColumns(gates, nQ), [gates, nQ]);
  const [hoverGate, setHoverGate] = useState(null);

  const rowH = 38;
  const hasWide = gates.some((g) => g.wide);
  const colW = hasWide ? 84 : 52;
  const labelW = 68;
  const rowCount = Math.max(1, Math.ceil(numCols / maxColsPerRow));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', overflowX: 'auto', position: 'relative' }}>
      {Array.from({ length: rowCount }, (_, rIdx) => {
        const cStart = rIdx * maxColsPerRow;
        const cEnd = Math.min(numCols, cStart + maxColsPerRow);
        const rowCols = cEnd - cStart;
        const svgW = labelW + rowCols * colW + 24;
        const svgH = nQ * rowH + 22;
        const rowGates = placed.filter((g) => g.col >= cStart && g.col < cEnd);
        const rowBarriers = barriers.filter((bc) => bc >= cStart && bc < cEnd);

        return (
          <svg key={rIdx} width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`} style={{ display: 'block', background: '#0c1118', borderRadius: '6px', border: '1px solid rgba(51,65,85,0.4)' }}>
            {/* Wires & labels */}
            {wireLabels.map((lbl, q) => {
              const cy = 18 + q * rowH + rowH / 2 - 8;
              return (
                <g key={lbl}>
                  <text x={labelW - 10} y={cy + 4} fill="#cbd5e1" fontSize="11" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace" textAnchor="end" fontWeight="600">
                    {lbl}
                  </text>
                  <line x1={labelW} y1={cy} x2={svgW - 14} y2={cy} stroke="#475569" strokeWidth="1.6" />
                </g>
              );
            })}

            {/* Layer Barriers */}
            {rowBarriers.map((bc) => {
              const bx = labelW + (bc - cStart + 0.5) * colW;
              return (
                <line key={`bar-${bc}`} x1={bx} y1={10} x2={bx} y2={svgH - 10} stroke="rgba(148,163,184,0.45)" strokeWidth="1.4" strokeDasharray="4 4" />
              );
            })}

            {/* Gates */}
            {rowGates.map((g, gi) => {
              const cx = labelW + (g.col - cStart + 0.5) * colW;
              const style = gateColor(g.name);
              const tqs = g.targets || [];
              const cqs = g.controls || [];
              const yOf = (q) => 18 + q * rowH + rowH / 2 - 8;

              // Controlled-gate connector
              const allQ = [...cqs, ...tqs];
              const yMin = Math.min(...allQ.map(yOf));
              const yMax = Math.max(...allQ.map(yOf));

              // Multi-qubit block gate (e.g., P(X), F, ECD, IQFT_dg, cmp)
              if (tqs.length > 1) {
                const lo = Math.min(...tqs);
                const hi = Math.max(...tqs);
                const yTop = yOf(lo) - 14;
                const bH = yOf(hi) - yOf(lo) + 28;
                const bW = g.wide ? 66 : 46;
                return (
                  <g key={gi} onMouseEnter={() => setHoverGate(g)} onMouseLeave={() => setHoverGate(null)} style={{ cursor: 'pointer' }}>
                    {cqs.length > 0 && <line x1={cx} y1={yMin} x2={cx} y2={yMax} stroke={style.border} strokeWidth="1.8" />}
                    {cqs.map((cq) => <circle key={cq} cx={cx} cy={yOf(cq)} r="4.2" fill={style.border} />)}
                    <rect x={cx - bW / 2} y={yTop} width={bW} height={bH} rx="5" fill={g.color || '#172554'} stroke={g.stroke || '#38bdf8'} strokeWidth="1.5" />
                    <text x={cx} y={yTop + bH / 2 + 4} fill={g.textColor || '#f1f5f9'} fontSize="11" fontFamily="ui-monospace, monospace" textAnchor="middle" fontWeight="700">
                      {g.name}
                    </text>
                    {tqs.map((tq, k) => (
                      <text key={tq} x={cx - bW / 2 + 6} y={yOf(tq) + 3} fill="#94a3b8" fontSize="8" fontFamily="ui-monospace, monospace">{k}</text>
                    ))}
                  </g>
                );
              }

              const tq = tqs[0] ?? 0;
              const ty = yOf(tq);

              if (g.name === 'CX' || g.name === 'CNOT') {
                return (
                  <g key={gi} onMouseEnter={() => setHoverGate(g)} onMouseLeave={() => setHoverGate(null)} style={{ cursor: 'pointer' }}>
                    <line x1={cx} y1={yMin} x2={cx} y2={yMax} stroke="#60a5fa" strokeWidth="1.8" />
                    {cqs.map((cq) => <circle key={cq} cx={cx} cy={yOf(cq)} r="4.5" fill="#60a5fa" />)}
                    <circle cx={cx} cy={ty} r="10.5" fill="#0c1118" stroke="#60a5fa" strokeWidth="2" />
                    <line x1={cx - 6} y1={ty} x2={cx + 6} y2={ty} stroke="#60a5fa" strokeWidth="2" />
                    <line x1={cx} y1={ty - 6} x2={cx} y2={ty + 6} stroke="#60a5fa" strokeWidth="2" />
                  </g>
                );
              }
              if (g.name === 'CZ') {
                return (
                  <g key={gi} onMouseEnter={() => setHoverGate(g)} onMouseLeave={() => setHoverGate(null)} style={{ cursor: 'pointer' }}>
                    <line x1={cx} y1={yMin} x2={cx} y2={yMax} stroke="#2dd4bf" strokeWidth="1.8" />
                    {cqs.map((cq) => <circle key={cq} cx={cx} cy={yOf(cq)} r="4.5" fill="#2dd4bf" />)}
                    <circle cx={cx} cy={ty} r="4.5" fill="#2dd4bf" />
                  </g>
                );
              }
              if (g.name === 'M') {
                return (
                  <g key={gi} onMouseEnter={() => setHoverGate(g)} onMouseLeave={() => setHoverGate(null)} style={{ cursor: 'pointer' }}>
                    <rect x={cx - 14} y={ty - 13} width="28" height="26" rx="4" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.3" />
                    <path d={`M ${cx - 8} ${ty + 5} A 8 8 0 0 1 ${cx + 8} ${ty + 5}`} fill="none" stroke="#e2e8f0" strokeWidth="1.4" />
                    <line x1={cx} y1={ty + 6} x2={cx + 6} y2={ty - 6} stroke="#34d399" strokeWidth="1.6" />
                  </g>
                );
              }

              const bW = g.name.length >= 6 || g.wide ? 62 : g.param ? 42 : 30;
              return (
                <g key={gi} onMouseEnter={() => setHoverGate(g)} onMouseLeave={() => setHoverGate(null)} style={{ cursor: 'pointer' }}>
                  {cqs.length > 0 && <line x1={cx} y1={yMin} x2={cx} y2={yMax} stroke={style.border} strokeWidth="1.8" />}
                  {cqs.map((cq) => <circle key={cq} cx={cx} cy={yOf(cq)} r="4.2" fill={style.border} />)}
                  <rect x={cx - bW / 2} y={ty - 14} width={bW} height="28" rx="4" fill={g.color || style.bg} stroke={g.stroke || style.border} strokeWidth="1.2" />
                  <text x={cx} y={g.param ? ty - 1 : ty + 4} fill={g.textColor || style.text} fontSize={g.name.length > 5 ? '8.5' : '10.5'} fontFamily="ui-monospace, monospace" textAnchor="middle" fontWeight="800">
                    {g.name}
                  </text>
                  {g.param && (
                    <text x={cx} y={ty + 10} fill={g.textColor || style.text} fontSize={g.param.length > 6 ? '6.8' : '7.8'} fontFamily="ui-monospace, monospace" textAnchor="middle" fontWeight="600">
                      {g.param}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        );
      })}
      {hoverGate && (
        <div style={{ fontSize: '0.64rem', fontFamily: 'ui-monospace, monospace', color: '#94a3b8' }}>
          Gate: <strong style={{ color: '#e2e8f0' }}>{hoverGate.name}</strong>{hoverGate.param ? `(${hoverGate.param})` : ''} · target: [{hoverGate.targets.join(',')}] {hoverGate.controls?.length ? `· ctrl: [${hoverGate.controls.join(',')}]` : ''}
        </div>
      )}
    </div>
  );
}

export function QuantumCircuitSvg({ title, subtitle = null, badge = null, qasm = null, views = null }) {
  const parsed = useMemo(() => parseQasmGates(qasm), [qasm]);
  const allViews = useMemo(() => {
    const list = views ? [...views] : [];
    if (qasm && parsed.gates.length > 0 && !list.some((v) => v.id === 'qasm')) {
      list.push({
        id: 'qasm',
        label: `OpenQASM (${parsed.gates.length} gates)`,
        wireLabels: Array.from({ length: parsed.nQ }, (_, q) => `q_${q}`),
        gates: parsed.gates,
        maxColsPerRow: 18,
      });
    }
    return list;
  }, [views, qasm, parsed]);

  const [activeId, setActiveId] = useState(allViews[0]?.id || 'qasm');
  const current = allViews.find((v) => v.id === activeId) || allViews[0];
  if (!current) return null;

  return (
    <div style={CARD_STYLE}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#f1f5f9' }}>{title}</span>
            {badge && <ProvenanceBadge label={badge} />}
          </div>
          {subtitle && <span style={{ fontSize: '0.64rem', color: '#94a3b8' }}>{subtitle}</span>}
        </div>
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', alignItems: 'center' }}>
          {allViews.length > 1 && allViews.map((v) => (
            <button
              key={v.id}
              type="button"
              className={`lab-toggle-btn ${current.id === v.id ? 'active' : ''}`}
              style={{ fontSize: '0.62rem', padding: '3px 8px' }}
              onClick={() => setActiveId(v.id)}
            >
              {v.label}
            </button>
          ))}
          <DownloadCsvButton
            onClick={() => {
              const headers = ['gate_index', 'gate', 'param', 'controls', 'targets'];
              const rows = (current.gates || []).map((g, idx) => [idx, g.name, g.param || '', (g.controls || []).join(';'), (g.targets || []).join(';')]);
              exportRowsToCsv(slugifyFilename(title, 'circuit'), headers, rows);
            }}
          />
        </div>
      </div>
      <CircuitRows wireLabels={current.wireLabels} gates={current.gates} maxColsPerRow={current.maxColsPerRow || 18} />
      <div style={{ marginTop: '6px', display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '0.60rem', color: '#94a3b8', fontFamily: 'ui-monospace, monospace' }}>
        <span><span style={{ color: '#60a5fa' }}>■</span> H / CNOT</span>
        <span><span style={{ color: '#38bdf8' }}>■</span> Ry / Rz / P / S†</span>
        <span><span style={{ color: '#2dd4bf' }}>■</span> CZ</span>
        <span><span style={{ color: '#38bdf8' }}>■</span> Oracle / Unitary Block</span>
        <span><span style={{ color: '#34d399' }}>◴</span> Measurement</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. ContourPlotSvg (Quantized Viridis Filled Contour + Colorbar + Hover)
// ---------------------------------------------------------------------------

const SPECTRAL_STOPS = [
  [12, 74, 110],
  [2, 132, 199],
  [6, 182, 212],
  [52, 211, 153],
  [226, 232, 240],
  [253, 224, 71],
  [251, 146, 60],
  [239, 68, 68],
];

function sampleSpectral(t) {
  const c = Math.max(0, Math.min(1, t));
  const sc = c * (SPECTRAL_STOPS.length - 1);
  const idx = Math.min(SPECTRAL_STOPS.length - 2, Math.floor(sc));
  const f = sc - idx;
  const a = SPECTRAL_STOPS[idx];
  const b = SPECTRAL_STOPS[idx + 1];
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(a[2] + (b[2] - a[2]) * f)})`;
}

export function ContourPlotSvg({
  title,
  subtitle = null,
  xVals = [],
  yVals = [],
  zMatrix = [],
  xLabel = '',
  yLabel = '',
  badge = null,
  levels = 8,
  height = 285,
  refLinesX = [],
  refLinesY = [],
}) {
  const [boxRef, rawW] = useMeasureWidth(540);
  const [hover, setHover] = useState(null);
  const nx = xVals.length;
  const ny = yVals.length;
  const w = Math.max(320, rawW - 2);
  const h = height;
  const cbW = 58;
  const pad = { l: 54, r: cbW + 16, t: 18, b: 42 };
  const innerW = Math.max(80, w - pad.l - pad.r);
  const innerH = Math.max(80, h - pad.t - pad.b);

  const flat = zMatrix.flat().filter((v) => Number.isFinite(v));
  const minZ = flat.length ? Math.min(...flat) : 0;
  const maxZ = flat.length ? Math.max(...flat) : 1;
  const spanZ = Math.max(1e-9, maxZ - minZ);
  const xMin = xVals[0] ?? 0;
  const xMax = xVals[nx - 1] ?? 1;
  const yMin = yVals[0] ?? 0;
  const yMax = yVals[ny - 1] ?? 1;
  const xTicks = niceTicks(xMin, xMax, 6);
  const yTicks = niceTicks(yMin, yMax, 5);
  const mx = (x) => pad.l + ((x - xMin) / Math.max(1e-9, xMax - xMin)) * innerW;
  const my = (y) => pad.t + innerH - ((y - yMin) / Math.max(1e-9, yMax - yMin)) * innerH;
  const cw = innerW / Math.max(1, nx);
  const ch = innerH / Math.max(1, ny);

  const bandColor = (v) => {
    const t = (v - minZ) / spanZ;
    const q = Math.min(levels - 1, Math.floor(t * levels)) / Math.max(1, levels - 1);
    return sampleColormap(q, 'viridis');
  };

  return (
    <div style={CARD_STYLE}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px', gap: '6px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#f1f5f9' }}>{title}</span>
            {badge && <ProvenanceBadge label={badge} />}
          </div>
          {subtitle && <span style={{ fontSize: '0.64rem', color: '#94a3b8' }}>{subtitle}</span>}
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {hover && (
            <span style={{ fontSize: '0.65rem', fontFamily: 'ui-monospace, monospace', color: '#67e8f9', background: 'rgba(34,211,238,0.12)', padding: '2px 7px', borderRadius: '4px', border: '1px solid rgba(34,211,238,0.35)' }}>
              ({fmtTick(hover.x)}, {fmtTick(hover.y)}) → {fmtTooltip(hover.z)}
            </span>
          )}
          <DownloadCsvButton
            onClick={() => {
              const headers = [xLabel || 'x', ...yVals.map((yv) => `${yLabel || 'y'}=${yv}`)];
              const rows = zMatrix.map((row, i) => [xVals[i], ...row]);
              exportRowsToCsv(slugifyFilename(title), headers, rows);
            }}
          />
        </div>
      </div>

      <div ref={boxRef} style={{ position: 'relative', width: '100%' }}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: `${h}px`, display: 'block', background: '#0c1118', borderRadius: '6px' }}>
          {/* Quantized filled contour cells (zMatrix[i][j] = value at xVals[i], yVals[j]) */}
          {nx > 0 && ny > 0 && zMatrix.map((row, i) =>
            row.map((val, j) => {
              const cx = pad.l + i * cw;
              const cy = pad.t + innerH - (j + 1) * ch;
              const isH = hover && hover.i === i && hover.j === j;
              return (
                <rect
                  key={`${i}-${j}`}
                  x={cx}
                  y={cy}
                  width={cw + 0.6}
                  height={ch + 0.6}
                  fill={bandColor(val)}
                  stroke={isH ? '#ffffff' : 'none'}
                  strokeWidth={isH ? 1.5 : 0}
                  onMouseEnter={() => setHover({ i, j, x: xVals[i], y: yVals[j], z: val })}
                  onMouseLeave={() => setHover(null)}
                  style={{ cursor: 'crosshair' }}
                />
              );
            })
          )}

          {/* Subtle gridlines over contour */}
          {xTicks.map((tv) => {
            const px = mx(tv);
            if (px < pad.l - 1 || px > pad.l + innerW + 1) return null;
            return (
              <g key={`cx-${tv}`} style={{ pointerEvents: 'none' }}>
                <line x1={px} y1={pad.t} x2={px} y2={pad.t + innerH} stroke="rgba(255,255,255,0.12)" strokeWidth="0.7" />
                <text x={px} y={pad.t + innerH + 15} fill="#cbd5e1" fontSize="9.8" fontFamily="ui-monospace, monospace" textAnchor="middle">{fmtTick(tv)}</text>
              </g>
            );
          })}
          {yTicks.map((tv) => {
            const py = my(tv);
            if (py < pad.t - 1 || py > pad.t + innerH + 1) return null;
            return (
              <g key={`cy-${tv}`} style={{ pointerEvents: 'none' }}>
                <line x1={pad.l} y1={py} x2={pad.l + innerW} y2={py} stroke="rgba(255,255,255,0.12)" strokeWidth="0.7" />
                <text x={pad.l - 7} y={py + 3.5} fill="#cbd5e1" fontSize="9.8" fontFamily="ui-monospace, monospace" textAnchor="end">{fmtTick(tv)}</text>
              </g>
            );
          })}

          {/* Optional barrier reference lines */}
          {refLinesX.map((rx, k) => {
            const px = mx(rx.value);
            return px >= pad.l && px <= pad.l + innerW ? (
              <g key={`rx-${k}`} style={{ pointerEvents: 'none' }}>
                <line x1={px} y1={pad.t} x2={px} y2={pad.t + innerH} stroke={rx.color || '#f87171'} strokeWidth="1.5" strokeDasharray="5 3" />
                {rx.label && <text x={Math.min(pad.l + innerW - 4, px + 3)} y={pad.t + 12} fill={rx.color || '#fca5a5'} fontSize="8.8" fontFamily="ui-monospace, monospace" fontWeight="700">{rx.label}</text>}
              </g>
            ) : null;
          })}
          {refLinesY.map((ry, k) => {
            const py = my(ry.value);
            return py >= pad.t && py <= pad.t + innerH ? (
              <g key={`ry-${k}`} style={{ pointerEvents: 'none' }}>
                <line x1={pad.l} y1={py} x2={pad.l + innerW} y2={py} stroke={ry.color || '#f87171'} strokeWidth="1.5" strokeDasharray="5 3" />
                {ry.label && <text x={pad.l + 4} y={Math.max(pad.t + 10, py - 4)} fill={ry.color || '#fca5a5'} fontSize="8.8" fontFamily="ui-monospace, monospace" fontWeight="700">{ry.label}</text>}
              </g>
            ) : null;
          })}

          <rect x={pad.l} y={pad.t} width={innerW} height={innerH} fill="none" stroke="rgba(226,232,240,0.45)" strokeWidth="1" style={{ pointerEvents: 'none' }} />

          {/* Discrete banded Viridis colorbar */}
          {Array.from({ length: levels }, (_, lv) => {
            const bh = innerH / levels;
            const by = pad.t + innerH - (lv + 1) * bh;
            const q = lv / Math.max(1, levels - 1);
            return (
              <rect key={lv} x={pad.l + innerW + 12} y={by} width="13" height={bh + 0.5} fill={sampleColormap(q, 'viridis')} />
            );
          })}
          <rect x={pad.l + innerW + 12} y={pad.t} width="13" height={innerH} fill="none" stroke="rgba(226,232,240,0.45)" strokeWidth="0.9" />
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const py = pad.t + innerH - t * innerH;
            return (
              <text key={t} x={pad.l + innerW + 29} y={py + 3} fill="#94a3b8" fontSize="8.8" fontFamily="ui-monospace, monospace">
                {fmtTick(minZ + t * spanZ)}
              </text>
            );
          })}

          <text x={pad.l + innerW / 2} y={h - 6} fill="#cbd5e1" fontSize="11" fontWeight="500" textAnchor="middle">{xLabel}</text>
          <text x={15} y={pad.t + innerH / 2} fill="#cbd5e1" fontSize="11" fontWeight="500" textAnchor="middle" transform={`rotate(-90 15 ${pad.t + innerH / 2})`}>{yLabel}</text>
        </svg>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 7. Surface3DChart (Interactive Drag-to-Rotate Spectral 3D Surface SVG)
// ---------------------------------------------------------------------------

export function Surface3DChart({
  title,
  subtitle = 'Drag chart to rotate 3D view',
  xVals = [],
  yVals = [],
  zMatrix = [],
  xLabel = 'S₁',
  yLabel = 'S₂',
  zLabel = 'Probability',
  badge = null,
  height = 290,
}) {
  const [boxRef, rawW] = useMeasureWidth(540);
  const [angles, setAngles] = useState({ az: -0.68, el: 0.48 });
  const dragRef = useRef(null);
  const w = Math.max(320, rawW - 2);
  const h = height;

  const nx = xVals.length;
  const ny = yVals.length;
  const flat = zMatrix.flat().filter((v) => Number.isFinite(v));
  const minZ = 0;
  const maxZ = Math.max(1e-6, flat.length ? Math.max(...flat) : 1);
  const xMin = xVals[0] ?? 0; const xMax = xVals[nx - 1] ?? 1;
  const yMin = yVals[0] ?? 0; const yMax = yVals[ny - 1] ?? 1;

  const project = (xn, yn, zn) => {
    const { az, el } = angles;
    const x1 = xn * Math.cos(az) - yn * Math.sin(az);
    const y1 = xn * Math.sin(az) + yn * Math.cos(az);
    const y2 = y1 * Math.cos(el) - zn * Math.sin(el);
    const z2 = y1 * Math.sin(el) + zn * Math.cos(el);
    const scale = Math.min(w, h) * 0.46;
    const persp = 3.6 / (3.6 - y2 * 0.55);
    return {
      sx: w * 0.5 + x1 * scale * persp,
      sy: h * 0.56 - z2 * scale * persp * 0.92,
      depth: y2,
    };
  };

  const toN = (v, lo, hi) => -0.75 + ((v - lo) / Math.max(1e-9, hi - lo)) * 1.5;

  const quads = useMemo(() => {
    if (nx < 2 || ny < 2) return [];
    const list = [];
    for (let i = 0; i < nx - 1; i++) {
      for (let j = 0; j < ny - 1; j++) {
        const z00 = zMatrix[i]?.[j] ?? 0;
        const z10 = zMatrix[i + 1]?.[j] ?? 0;
        const z11 = zMatrix[i + 1]?.[j + 1] ?? 0;
        const z01 = zMatrix[i]?.[j + 1] ?? 0;
        const x0 = toN(xVals[i], xMin, xMax); const x1 = toN(xVals[i + 1], xMin, xMax);
        const y0 = toN(yVals[j], yMin, yMax); const y1 = toN(yVals[j + 1], yMin, yMax);
        const p0 = project(x0, y0, (z00 / maxZ) * 1.05 - 0.35);
        const p1 = project(x1, y0, (z10 / maxZ) * 1.05 - 0.35);
        const p2 = project(x1, y1, (z11 / maxZ) * 1.05 - 0.35);
        const p3 = project(x0, y1, (z01 / maxZ) * 1.05 - 0.35);
        const zAvg = 0.25 * (z00 + z10 + z11 + z01);
        const depth = 0.25 * (p0.depth + p1.depth + p2.depth + p3.depth);
        list.push({
          pts: `${p0.sx.toFixed(1)},${p0.sy.toFixed(1)} ${p1.sx.toFixed(1)},${p1.sy.toFixed(1)} ${p2.sx.toFixed(1)},${p2.sy.toFixed(1)} ${p3.sx.toFixed(1)},${p3.sy.toFixed(1)}`,
          depth,
          color: sampleSpectral(zAvg / maxZ),
          zAvg,
        });
      }
    }
    return list.sort((a, b) => b.depth - a.depth);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nx, ny, zMatrix, xVals, yVals, angles, w, h, maxZ]);

  const baseCorners = [
    project(-0.75, -0.75, -0.35),
    project(0.75, -0.75, -0.35),
    project(0.75, 0.75, -0.35),
    project(-0.75, 0.75, -0.35),
  ];
  const zTopRight = project(0.75, 0.75, 0.7);
  const xLabelPos = project(0, -0.96, -0.35);
  const yLabelPos = project(0.98, 0, -0.35);
  const zLabelPos = project(0.92, 0.75, 0.22);

  return (
    <div style={CARD_STYLE}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px', gap: '6px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#f1f5f9' }}>{title}</span>
            {badge && <ProvenanceBadge label={badge} />}
          </div>
          {subtitle && <span style={{ fontSize: '0.64rem', color: '#94a3b8' }}>{subtitle}</span>}
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="lab-btn lab-btn-secondary" style={{ fontSize: '0.60rem', padding: '2px 7px' }} onClick={() => setAngles({ az: -0.68, el: 0.48 })}>
            Reset 3D
          </button>
          <DownloadCsvButton
            onClick={() => {
              const headers = [xLabel || 'x', ...yVals.map((yv) => `${yLabel || 'y'}=${yv}`)];
              const rows = zMatrix.map((row, i) => [xVals[i], ...row]);
              exportRowsToCsv(slugifyFilename(title), headers, rows);
            }}
          />
        </div>
      </div>

      <div ref={boxRef} style={{ position: 'relative', width: '100%' }}>
        <svg
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          style={{ width: '100%', height: `${h}px`, display: 'block', background: '#0c1118', borderRadius: '6px', cursor: 'grab', userSelect: 'none' }}
          onPointerDown={(e) => {
            dragRef.current = { x: e.clientX, y: e.clientY, az: angles.az, el: angles.el };
          }}
          onPointerMove={(e) => {
            if (!dragRef.current) return;
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            setAngles({
              az: dragRef.current.az + dx * 0.009,
              el: Math.max(0.12, Math.min(1.3, dragRef.current.el + dy * 0.008)),
            });
          }}
          onPointerUp={() => { dragRef.current = null; }}
          onPointerLeave={() => { dragRef.current = null; }}
        >
          {/* Base grid */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const c = -0.75 + t * 1.5;
            const a1 = project(c, -0.75, -0.35); const a2 = project(c, 0.75, -0.35);
            const b1 = project(-0.75, c, -0.35); const b2 = project(0.75, c, -0.35);
            return (
              <g key={t}>
                <line x1={a1.sx} y1={a1.sy} x2={a2.sx} y2={a2.sy} stroke="rgba(148,163,184,0.16)" strokeWidth="0.9" />
                <line x1={b1.sx} y1={b1.sy} x2={b2.sx} y2={b2.sy} stroke="rgba(148,163,184,0.16)" strokeWidth="0.9" />
              </g>
            );
          })}
          {/* Base & vertical frame */}
          <polygon points={baseCorners.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ')} fill="none" stroke="rgba(148,163,184,0.45)" strokeWidth="1" />
          <line x1={baseCorners[2].sx} y1={baseCorners[2].sy} x2={zTopRight.sx} y2={zTopRight.sy} stroke="rgba(148,163,184,0.45)" strokeWidth="1" />
          {[0, 0.5, 1].map((t) => {
            const pt = project(0.75, 0.75, -0.35 + t * 1.05);
            return <text key={t} x={pt.sx + 6} y={pt.sy + 3} fill="#94a3b8" fontSize="8.8" fontFamily="ui-monospace, monospace">{fmtTick(minZ + t * maxZ)}</text>;
          })}

          {/* Surface quads (painter sorted) */}
          {quads.map((q, idx) => (
            <polygon key={idx} points={q.pts} fill={q.color} stroke="rgba(12,17,24,0.45)" strokeWidth="0.7" opacity="0.95" />
          ))}

          {/* Axis Labels */}
          <text x={xLabelPos.sx} y={xLabelPos.sy} fill="#cbd5e1" fontSize="10" textAnchor="middle" fontWeight="600">{xLabel} [{fmtTick(xMin)}–{fmtTick(xMax)}]</text>
          <text x={yLabelPos.sx} y={yLabelPos.sy} fill="#cbd5e1" fontSize="10" textAnchor="middle" fontWeight="600">{yLabel} [{fmtTick(yMin)}–{fmtTick(yMax)}]</text>
          <text x={zLabelPos.sx + 36} y={zLabelPos.sy} fill="#cbd5e1" fontSize="9.5" textAnchor="middle" fontWeight="600" transform={`rotate(-90 ${zLabelPos.sx + 36} ${zLabelPos.sy})`}>{zLabel}</text>
        </svg>
      </div>
    </div>
  );
}
