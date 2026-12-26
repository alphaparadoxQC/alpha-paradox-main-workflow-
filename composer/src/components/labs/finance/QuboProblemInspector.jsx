import React, { useMemo, useState } from 'react';
import {
  FINANCE_THEME,
  deriveQuboProblem,
  exportRowsToCsv,
} from './financeExport';
import DownloadCsvButton from './DownloadCsvButton';

// Deterministic lightweight force-directed relaxation layout in SVG coordinates
function computeForceLayout(nodes, edges, w = 440, h = 290) {
  const n = nodes.length;
  if (!n) return [];
  const cx = w / 2;
  const cy = h / 2;
  const radius = Math.min(w, h) * 0.34;
  const pos = nodes.map((_, i) => {
    const ang = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { x: cx + radius * Math.cos(ang), y: cy + radius * Math.sin(ang) };
  });

  // Gentle Fruchterman-Reingold-inspired relaxation respecting edge weights
  for (let step = 0; step < 36; step++) {
    const disp = pos.map(() => ({ dx: 0, dy: 0 }));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const vx = pos[i].x - pos[j].x;
        const vy = pos[i].y - pos[j].y;
        const dist = Math.hypot(vx, vy) || 1;
        const rep = 4200 / (dist * dist);
        disp[i].dx += (vx / dist) * rep;
        disp[i].dy += (vy / dist) * rep;
        disp[j].dx -= (vx / dist) * rep;
        disp[j].dy -= (vy / dist) * rep;
      }
    }
    for (const e of edges) {
      const vx = pos[e.from].x - pos[e.to].x;
      const vy = pos[e.from].y - pos[e.to].y;
      const dist = Math.hypot(vx, vy) || 1;
      const ideal = Math.max(76, 150 - e.norm * 55);
      const att = (dist - ideal) * 0.08 * (0.6 + e.norm * 0.5);
      disp[e.from].dx -= (vx / dist) * att;
      disp[e.from].dy -= (vy / dist) * att;
      disp[e.to].dx += (vx / dist) * att;
      disp[e.to].dy += (vy / dist) * att;
    }
    for (let i = 0; i < n; i++) {
      // Keep centered gently
      disp[i].dx += (cx - pos[i].x) * 0.04;
      disp[i].dy += (cy - pos[i].y) * 0.04;
      pos[i].x = Math.max(46, Math.min(w - 46, pos[i].x + Math.max(-8, Math.min(8, disp[i].dx))));
      pos[i].y = Math.max(38, Math.min(h - 38, pos[i].y + Math.max(-8, Math.min(8, disp[i].dy))));
    }
  }
  return pos;
}

export default function QuboProblemInspector({ data, moduleId, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const [hoverNode, setHoverNode] = useState(null);
  const [hoverSample, setHoverSample] = useState(null);

  const problem = useMemo(() => deriveQuboProblem(data, moduleId), [data, moduleId]);

  const gW = 440;
  const gH = 290;
  const positions = useMemo(
    () => (problem ? computeForceLayout(problem.nodes, problem.edges, gW, gH) : []),
    [problem],
  );

  if (!problem) return null;

  const { title, constraintNotes, nodes, edges, samples, groundEnergy, warnings } = problem;
  const hasWarnings = warnings.length > 0;

  // Histogram coordinates
  const hW = 440;
  const hH = 290;
  const pad = { l: 48, r: 22, t: 22, b: 44 };
  const iw = hW - pad.l - pad.r;
  const ih = hH - pad.t - pad.b;

  const energies = samples.map((s) => s.energy);
  const minE = Math.min(...energies);
  const maxE = Math.max(...energies);
  const spanE = Math.max(1e-4, maxE - minE);
  const maxOcc = Math.max(10, ...samples.map((s) => s.occurrences));

  const ex = (e) => (Math.abs(maxE - minE) < 1e-6 ? pad.l + iw / 2 : pad.l + ((e - minE) / spanE) * iw);

  return (
    <div
      style={{
        background: FINANCE_THEME.bgCard,
        border: `1px solid ${hasWarnings ? 'rgba(245, 158, 11, 0.42)' : FINANCE_THEME.borderStrong}`,
        borderRadius: '8px',
        overflow: 'hidden',
      }}
    >
      {/* Collapsible Drawer Header */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          width: '100%',
          background: 'linear-gradient(90deg, #05080e 0%, #09101a 100%)',
          border: 'none',
          borderBottom: open ? `1px solid ${FINANCE_THEME.border}` : 'none',
          padding: '10px 14px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px',
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span
            style={{
              fontFamily: FINANCE_THEME.fontMono,
              fontSize: '0.66rem',
              fontWeight: 700,
              color: FINANCE_THEME.cyan,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
            }}
          >
            {open ? '▾' : '▸'} Problem Inspector
          </span>
          <span style={{ fontSize: '0.73rem', fontWeight: 700, color: FINANCE_THEME.silver }}>
            {title}
          </span>
          {constraintNotes.map((c) => (
            <span
              key={c}
              style={{
                fontSize: '0.57rem',
                fontFamily: FINANCE_THEME.fontMono,
                color: FINANCE_THEME.silverMuted,
                background: 'rgba(148,163,184,0.08)',
                border: `1px solid ${FINANCE_THEME.border}`,
                borderRadius: '3px',
                padding: '1px 6px',
              }}
            >
              {c}
            </span>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              fontSize: '0.59rem',
              fontFamily: FINANCE_THEME.fontMono,
              fontWeight: 700,
              padding: '2px 8px',
              borderRadius: '10px',
              background: hasWarnings ? 'rgba(245, 158, 11, 0.14)' : 'rgba(16, 185, 129, 0.14)',
              border: `1px solid ${hasWarnings ? 'rgba(245, 158, 11, 0.45)' : 'rgba(16, 185, 129, 0.45)'}`,
              color: hasWarnings ? FINANCE_THEME.amber : FINANCE_THEME.emerald,
            }}
          >
            {hasWarnings ? `⚠ ${warnings.length} Infeasible Sample${warnings.length > 1 ? 's' : ''}` : '✓ No Warnings'}
          </span>
          <span style={{ fontSize: '0.60rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverDim }}>
            {open ? 'Hide' : 'Inspect QUBO Graph & Histogram'}
          </span>
        </div>
      </button>

      {open && (
        <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* Infeasible Constraint Violation Warning Banner */}
          {hasWarnings && (
            <div
              style={{
                background: 'rgba(245, 158, 11, 0.09)',
                border: '1px solid rgba(245, 158, 11, 0.42)',
                borderLeft: `3px solid ${FINANCE_THEME.amber}`,
                borderRadius: '6px',
                padding: '8px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div style={{ fontSize: '0.68rem', fontWeight: 700, color: FINANCE_THEME.amber }}>
                ⚠ Constraint Violation Warning — {warnings.length} sampled candidate bitstring(s) violated hard problem constraints
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '0.61rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverMid }}>
                {warnings.slice(0, 4).map((w) => (
                  <div key={w.bitstring}>
                    <span style={{ color: '#f87171' }}>[{w.bitstring}]</span> ({w.occurrences} occ · E={w.energy.toFixed(2)}): {w.reason}
                  </div>
                ))}
                {warnings.length > 4 && (
                  <div style={{ color: FINANCE_THEME.silverDim }}>+ {warnings.length - 4} more infeasible sample(s) flagged in red on the histogram.</div>
                )}
              </div>
            </div>
          )}

          {/* Side-by-Side Views: Force-Directed Graph + Energy Histogram */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1rem' }}>
            {/* View 1: Source QUBO Force-Directed Graph */}
            <div
              style={{
                background: FINANCE_THEME.bgPlot,
                border: `1px solid ${FINANCE_THEME.border}`,
                borderRadius: '6px',
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                position: 'relative',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                <span style={{ fontSize: '0.73rem', fontWeight: 700, color: FINANCE_THEME.silver }}>
                  Source — QUBO Force-Directed Graph
                </span>
                <DownloadCsvButton
                  onClick={() => exportRowsToCsv(
                    `qubo_graph_${moduleId}.csv`,
                    ['record_type', 'id_or_from', 'to', 'weight_or_bias', 'selected_x_i', 'degree'],
                    [
                      ...nodes.map((n) => ['NODE', n.id, '', n.bias, n.solution, n.degree]),
                      ...edges.map((e) => ['EDGE', nodes[e.from].id, nodes[e.to].id, e.weight.toFixed(4), '', '']),
                    ],
                  )}
                />
              </div>

              <div style={{ position: 'relative' }}>
                <svg viewBox={`0 0 ${gW} ${gH}`} style={{ width: '100%', height: `${gH}px`, display: 'block', background: '#030509', borderRadius: '5px' }}>
                  {/* Constraint coupling edges */}
                  {edges.map((e, i) => {
                    const p1 = positions[e.from];
                    const p2 = positions[e.to];
                    if (!p1 || !p2) return null;
                    const active = hoverNode === e.from || hoverNode === e.to;
                    const bothSelected = nodes[e.from].solution === 1 && nodes[e.to].solution === 1;
                    const strokeColor = e.weight < 0
                      ? '#38bdf8' // negative coupling encourages same selection (ocean blue)
                      : bothSelected
                        ? '#f87171' // positive penalty coupling between two selected vars (red)
                        : '#cbd5e1'; // neutral constraint edge (silver)
                    return (
                      <line
                        key={i}
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke={strokeColor}
                        strokeWidth={active ? 2.2 + e.norm * 2.2 : 0.9 + e.norm * 2.0}
                        opacity={hoverNode !== null ? (active ? 0.95 : 0.16) : (bothSelected ? 0.78 : 0.36)}
                      />
                    );
                  })}

                  {/* Nodes: outer ring encodes bias sign (+ / 0 / -), inner fill encodes x_i = 1 vs 0 */}
                  {nodes.map((node, i) => {
                    const p = positions[i];
                    if (!p) return null;
                    const isSelected = node.solution === 1;
                    const isH = hoverNode === i;
                    const ringColor = node.bias > 0.05 ? '#fbbf24' : node.bias < -0.05 ? '#38bdf8' : '#94a3b8';
                    return (
                      <g
                        key={node.id}
                        onMouseEnter={() => setHoverNode(i)}
                        onMouseLeave={() => setHoverNode(null)}
                        style={{ cursor: 'pointer' }}
                      >
                        {isH && <circle cx={p.x} cy={p.y} r="24" fill="rgba(34, 211, 238, 0.16)" />}
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={isH ? 19 : 16}
                          fill="#05070b"
                          stroke={ringColor}
                          strokeWidth={isH ? 3 : 2.3}
                        />
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={isH ? 11.5 : 9.5}
                          fill={isSelected ? FINANCE_THEME.cyan : '#0f172a'}
                          stroke={isSelected ? '#e0f2fe' : '#475569'}
                          strokeWidth="1.2"
                        />
                        <text
                          x={p.x}
                          y={p.y + 3.5}
                          textAnchor="middle"
                          fill={isSelected ? '#041018' : FINANCE_THEME.silverMuted}
                          fontSize="9"
                          fontWeight="800"
                          fontFamily="ui-monospace, Menlo, monospace"
                        >
                          {node.solution}
                        </text>
                        <text
                          x={p.x}
                          y={p.y + 28}
                          textAnchor="middle"
                          fill={isH ? '#ffffff' : FINANCE_THEME.silverMid}
                          fontSize="9.2"
                          fontWeight="700"
                          fontFamily="ui-monospace, Menlo, monospace"
                        >
                          {node.id}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {hoverNode !== null && nodes[hoverNode] && (
                  <div
                    style={{
                      position: 'absolute',
                      bottom: '8px',
                      left: '8px',
                      background: 'rgba(5, 7, 11, 0.96)',
                      border: `1px solid ${FINANCE_THEME.borderCyan}`,
                      borderRadius: '5px',
                      padding: '6px 9px',
                      fontSize: '0.60rem',
                      fontFamily: FINANCE_THEME.fontMono,
                      color: FINANCE_THEME.silver,
                      lineHeight: 1.5,
                    }}
                  >
                    <div><strong>VARIABLE:</strong> {nodes[hoverNode].id}</div>
                    <div><strong>BIAS (hᵢ/Qᵢᵢ):</strong> {nodes[hoverNode].bias}</div>
                    <div><strong>SOLUTION (xᵢ):</strong> <span style={{ color: nodes[hoverNode].solution ? FINANCE_THEME.cyan : FINANCE_THEME.silverMuted }}>{nodes[hoverNode].solution}</span></div>
                    <div><strong>DEGREE:</strong> {nodes[hoverNode].degree} couplings</div>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '0.58rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverMuted }}>
                <span><span style={{ color: FINANCE_THEME.cyan }}>●</span> xᵢ = 1 (Selected)</span>
                <span><span style={{ color: '#475569' }}>●</span> xᵢ = 0</span>
                <span><span style={{ color: '#38bdf8' }}>◯</span> Bias −</span>
                <span><span style={{ color: '#fbbf24' }}>◯</span> Bias +</span>
                <span><span style={{ color: '#cbd5e1' }}>―</span> Coupling</span>
              </div>
            </div>

            {/* View 2: Solution Occurrences / Energy Histogram */}
            <div
              style={{
                background: FINANCE_THEME.bgPlot,
                border: `1px solid ${FINANCE_THEME.border}`,
                borderRadius: '6px',
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                <span style={{ fontSize: '0.73rem', fontWeight: 700, color: FINANCE_THEME.silver }}>
                  Source — Samples · Energy Histogram
                </span>
                <DownloadCsvButton
                  onClick={() => exportRowsToCsv(
                    `qubo_energy_histogram_${moduleId}.csv`,
                    ['bitstring', 'selected', 'energy', 'probability', 'occurrences_per_500', 'feasible', 'is_ground_state', 'violation_reason'],
                    samples.map((s) => [s.bitstring, s.selected.join(';'), s.energy, s.probability, s.occurrences, s.feasible ? 'YES' : 'NO', s.isGround ? 'YES' : 'NO', s.reason]),
                  )}
                />
              </div>

              <div style={{ position: 'relative' }}>
                <svg viewBox={`0 0 ${hW} ${hH}`} style={{ width: '100%', height: `${hH}px`, display: 'block', background: '#030509', borderRadius: '5px' }}>
                  {/* Horizontal gridlines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                    const occVal = maxOcc * t;
                    const py = pad.t + ih - t * ih;
                    return (
                      <g key={t}>
                        <line x1={pad.l} y1={py} x2={hW - pad.r} y2={py} stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
                        <text x={pad.l - 7} y={py + 3} textAnchor="end" fill={FINANCE_THEME.silverDim} fontSize="9" fontFamily="ui-monospace, Menlo, monospace">
                          {Math.round(occVal)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Ground-state energy marker */}
                  <line
                    x1={ex(groundEnergy)}
                    y1={pad.t}
                    x2={ex(groundEnergy)}
                    y2={pad.t + ih}
                    stroke={FINANCE_THEME.emerald}
                    strokeWidth="1.2"
                    strokeDasharray="4 3"
                    opacity="0.7"
                  />

                  {/* Energy occurrence stacks (dot-column style inspired by D-Wave Problem Inspector) */}
                  {samples.map((s, idx) => {
                    const cx = ex(s.energy);
                    const barH = Math.max(8, (s.occurrences / maxOcc) * ih);
                    const nDots = Math.max(1, Math.min(22, Math.round(barH / 9.5)));
                    const colColor = !s.feasible
                      ? FINANCE_THEME.red
                      : s.isGround
                        ? FINANCE_THEME.emerald
                        : FINANCE_THEME.oceanBright;
                    const isH = hoverSample === idx;
                    return (
                      <g
                        key={s.bitstring}
                        onMouseEnter={() => setHoverSample(idx)}
                        onMouseLeave={() => setHoverSample(null)}
                        style={{ cursor: 'pointer' }}
                      >
                        <rect
                          x={cx - 8}
                          y={pad.t + ih - barH}
                          width="16"
                          height={barH}
                          fill={colColor}
                          fillOpacity={isH ? 0.25 : 0.08}
                          rx="3"
                        />
                        {Array.from({ length: nDots }, (_, d) => {
                          const cy = pad.t + ih - 5 - d * (barH / nDots);
                          return (
                            <circle
                              key={d}
                              cx={cx}
                              cy={cy}
                              r={isH ? 4.3 : 3.6}
                              fill={colColor}
                              fillOpacity={d === nDots - 1 ? 1 : 0.85}
                              stroke="#030509"
                              strokeWidth="0.8"
                            />
                          );
                        })}
                      </g>
                    );
                  })}

                  {/* X ticks */}
                  {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                    const v = minE + t * spanE;
                    return (
                      <text key={t} x={pad.l + t * iw} y={pad.t + ih + 16} textAnchor="middle" fill={FINANCE_THEME.silverDim} fontSize="9" fontFamily="ui-monospace, Menlo, monospace">
                        {v.toFixed(2)}
                      </text>
                    );
                  })}

                  <rect x={pad.l} y={pad.t} width={iw} height={ih} fill="none" stroke="rgba(148,163,184,0.3)" strokeWidth="1" />
                  <text x={pad.l + iw / 2} y={hH - 8} textAnchor="middle" fill={FINANCE_THEME.silverMid} fontSize="9.8" fontWeight="600">ENERGY (SOURCE)</text>
                  <text x="14" y={pad.t + ih / 2} textAnchor="middle" fill={FINANCE_THEME.silverMid} fontSize="9.8" fontWeight="600" transform={`rotate(-90 14 ${pad.t + ih / 2})`}>SOLUTION OCCURRENCES</text>
                </svg>

                {hoverSample !== null && samples[hoverSample] && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '8px',
                      right: '8px',
                      background: 'rgba(5, 7, 11, 0.96)',
                      border: `1px solid ${samples[hoverSample].feasible ? FINANCE_THEME.borderCyan : 'rgba(248,113,113,0.55)'}`,
                      borderRadius: '5px',
                      padding: '6px 9px',
                      fontSize: '0.60rem',
                      fontFamily: FINANCE_THEME.fontMono,
                      color: FINANCE_THEME.silver,
                      lineHeight: 1.45,
                    }}
                  >
                    <div><strong>[{samples[hoverSample].bitstring}]</strong> · {samples[hoverSample].selected.join(', ') || '∅'}</div>
                    <div>Energy: <strong>{samples[hoverSample].energy.toFixed(3)}</strong> · {samples[hoverSample].occurrences}/500 ({(samples[hoverSample].probability * 100).toFixed(1)}%)</div>
                    <div style={{ color: samples[hoverSample].feasible ? FINANCE_THEME.emerald : FINANCE_THEME.red }}>
                      {samples[hoverSample].feasible ? (samples[hoverSample].isGround ? '★ Ground-State Feasible' : '✓ Feasible') : `⚠ ${samples[hoverSample].reason}`}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '0.58rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverMuted }}>
                <span><span style={{ color: FINANCE_THEME.emerald }}>●</span> Ground State (Feasible)</span>
                <span><span style={{ color: FINANCE_THEME.oceanBright }}>●</span> Feasible Sample</span>
                <span><span style={{ color: FINANCE_THEME.red }}>●</span> Infeasible Violation</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
