import React, { useMemo, useState } from 'react';
import {
  applyAnsatz,
  computeReducedDensityMatrix1Q,
  encodeFeatures,
  measureExpectationZ,
} from '../../../quantum-engine/labs/qml-engine';

/**
 * Live data-driven quantum circuit diagram reflecting:
 *  - Active dataset sample vector x[0..nQ-1] (with sample selector stepper)
 *  - Feature map encoding angles (ZZ / Angle Ry / Amplitude / Basis)
 *  - Ansatz layers, entanglement topology, and live trained weights theta[i]
 *  - Depolarizing noise channel indicator
 *  - Real computed per-qubit expectation <Z_i> or 1-RDM Bloch readout values
 *  - Live PQK (gamma, lambda) / QSVC kernel readout block
 */
export default function QmlCircuitDiagram({
  numQubits = 4,
  featureMap = 'zz',
  layers = 2,
  entanglement = 'linear',
  modelFamily = 'vqc',
  params = [],
  dataset = null,
  datasetLabel = 'moons',
  kernelGamma = 1.4,
  kernelLambda = 0.05,
  noiseMode = 'ideal',
}) {
  const [sampleIdx, setSampleIdx] = useState(0);
  const totalSamples = dataset?.X?.length || 0;
  const safeIdx = totalSamples > 0 ? sampleIdx % totalSamples : 0;

  const activeSample = useMemo(() => {
    const raw = dataset?.X?.[safeIdx] || [];
    return Array.from({ length: Math.min(8, Math.max(2, Number(numQubits) || 4)) }, (_, q) =>
      Number.isFinite(Number(raw[q])) ? Number(raw[q]) : 0
    );
  }, [dataset, safeIdx, numQubits]);

  const activeLabel = dataset?.y?.[safeIdx];
  const nQ = Math.max(2, Math.min(8, Number(numQubits) || 4));
  const shownLayers = Math.max(1, Math.min(4, Number(layers) || 2));
  const isKernel = modelFamily === 'pqk' || modelFamily === 'qsvc';
  const noiseLevel = noiseMode === 'depolarizing' ? 0.05 : 0;

  // Evaluate the REAL live quantum statevector for the selected sample
  const liveTelemetry = useMemo(() => {
    const simQ = Math.min(nQ, 8);
    const enc = encodeFeatures(activeSample.slice(0, simQ), featureMap, simQ);
    const state = isKernel
      ? enc
      : applyAnsatz(
          enc,
          params.length ? params : Array(layers * simQ * 2).fill(0),
          layers,
          entanglement,
          simQ
        );
    const zVals = [];
    const purities = [];
    for (let q = 0; q < simQ; q++) {
      const rdm = computeReducedDensityMatrix1Q(state, q, simQ);
      const z = rdm.rho00 - rdm.rho11;
      const damp = noiseLevel > 0 ? 1 - noiseLevel * 0.4 : 1;
      const zd = z * damp;
      const bx = 2 * rdm.rho01_re * damp;
      const by = -2 * rdm.rho01_im * damp;
      const purity = Math.min(1, 0.5 * (1 + bx * bx + by * by + zd * zd));
      zVals.push(zd);
      purities.push(purity);
    }
    const z0 = measureExpectationZ(state, noiseLevel, simQ);
    const prob1 = Math.max(0, Math.min(1, (z0 + 1) / 2));
    return { zVals, purities, z0, prob1 };
  }, [activeSample, nQ, featureMap, isKernel, params, layers, entanglement, noiseLevel]);

  // SVG layout math
  const padL = 86;
  const padR = isKernel ? 124 : 96;
  const rowH = 38;
  const topY = 40;
  const height = topY + nQ * rowH + 14;

  const colWidth = 62;
  const fmCols = featureMap === 'zz' ? 3 : 1;
  const ansatzCols = isKernel ? 0 : shownLayers * 2;
  const noiseCol = noiseLevel > 0 ? 1 : 0;
  const totalCols = fmCols + ansatzCols + noiseCol + 1;
  const width = padL + totalCols * colWidth + padR;

  const wireY = (q) => topY + q * rowH;
  const colX = (c) => padL + c * colWidth + colWidth * 0.5;

  const entPairs = [];
  if (entanglement === 'full') {
    for (let i = 0; i < nQ - 1; i++) entPairs.push([i, i + 1]);
    if (nQ >= 3) entPairs.push([0, nQ - 1]);
  } else if (entanglement === 'circular') {
    for (let i = 0; i < nQ - 1; i++) entPairs.push([i, i + 1]);
    entPairs.push([nQ - 1, 0]);
  } else {
    for (let i = 0; i < nQ - 1; i++) entPairs.push([i, i + 1]);
  }

  return (
    <div style={{ background: '#ffffff', border: '1px solid #d8e0ea', borderRadius: '6px', padding: '10px 12px', overflowX: 'auto' }}>
      {/* Live Header + Sample Selector */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px', fontSize: '11px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <strong style={{ color: '#0f172a' }}>
            {featureMap.toUpperCase()} Feature Map{' '}
            {modelFamily === 'pqk'
              ? `→ 1-RDM PQK (γ=${kernelGamma.toFixed(1)}, λ=${kernelLambda.toFixed(2)})`
              : modelFamily === 'qsvc'
                ? `→ Fidelity QSVC (λ=${kernelLambda.toFixed(2)})`
                : `→ ${shownLayers}× RealAmplitudes (${entanglement})`}
          </strong>
          <span className="qml-ide-pill info qml-ide-mono">{datasetLabel}</span>
          {activeLabel !== undefined && (
            <span className={`qml-ide-pill ${activeLabel === 1 ? 'fallback' : 'live'} qml-ide-mono`}>
              Sample #{safeIdx + 1} · y={activeLabel}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <span style={{ fontSize: '10px', color: '#475569' }}>Live Sample:</span>
          <button
            type="button"
            className="qml-ide-btn xs"
            disabled={totalSamples <= 1}
            onClick={() => setSampleIdx((i) => (i - 1 + totalSamples) % totalSamples)}
          >
            Prev
          </button>
          <span className="qml-ide-mono" style={{ fontSize: '10px', color: '#0f172a', minWidth: '40px', textAlign: 'center' }}>
            {totalSamples > 0 ? `${safeIdx + 1}/${totalSamples}` : '0/0'}
          </span>
          <button
            type="button"
            className="qml-ide-btn xs"
            disabled={totalSamples <= 1}
            onClick={() => setSampleIdx((i) => (i + 1) % totalSamples)}
          >
            Next
          </button>
        </div>
      </div>

      {/* Input Vector Strip */}
      <div className="qml-ide-mono" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px', padding: '5px 8px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '4px', fontSize: '10px', color: '#334155' }}>
        <strong style={{ color: '#1d4ed8' }}>x = [</strong>
        {activeSample.map((v, i) => (
          <span key={i}>
            <span style={{ color: '#64748b' }}>x{i}:</span>{' '}
            <strong style={{ color: '#0f172a' }}>{v.toFixed(3)}</strong>
            {i < activeSample.length - 1 ? ',' : ''}
          </span>
        ))}
        <strong style={{ color: '#1d4ed8' }}>]</strong>
        {!isKernel && (
          <span style={{ marginLeft: 'auto', color: '#047857', fontWeight: 600 }}>
            Live ⟨Z₀⟩ = {liveTelemetry.z0.toFixed(3)} · P(y=1) = {(liveTelemetry.prob1 * 100).toFixed(1)}%
          </span>
        )}
      </div>

      {/* Circuit SVG */}
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', maxWidth: `${Math.max(width, 620)}px`, height: 'auto', display: 'block' }}>
        {/* Encode Band */}
        <rect
          x={padL + 2}
          y={6}
          width={fmCols * colWidth - 4}
          height={topY + (nQ - 1) * rowH + 16}
          rx="5"
          fill="#eff6ff"
          stroke="#93c5fd"
          strokeDasharray="3 3"
        />
        <text x={padL + (fmCols * colWidth) / 2} y={19} fontSize="8.5" fontWeight="700" fill="#1d4ed8" textAnchor="middle">
          LIVE {featureMap.toUpperCase()} ENCODING (Sample #{safeIdx + 1})
        </text>

        {/* Ansatz Band */}
        {!isKernel && (
          <>
            <rect
              x={padL + fmCols * colWidth + 2}
              y={6}
              width={ansatzCols * colWidth - 4}
              height={topY + (nQ - 1) * rowH + 16}
              rx="5"
              fill="#ecfdf5"
              stroke="#6ee7b7"
              strokeDasharray="3 3"
            />
            <text x={padL + (fmCols + ansatzCols / 2) * colWidth} y={19} fontSize="8.5" fontWeight="700" fill="#047857" textAnchor="middle">
              TRAINABLE ANSATZ ({shownLayers}{layers > shownLayers ? `/${layers}` : ''}L · {entanglement.toUpperCase()})
            </text>
          </>
        )}

        {/* Noise Band */}
        {noiseLevel > 0 && (
          <>
            <rect
              x={padL + (fmCols + ansatzCols) * colWidth + 2}
              y={6}
              width={colWidth - 4}
              height={topY + (nQ - 1) * rowH + 16}
              rx="5"
              fill="#fffbeb"
              stroke="#fcd34d"
              strokeDasharray="3 3"
            />
            <text x={colX(fmCols + ansatzCols)} y={19} fontSize="8" fontWeight="700" fill="#b45309" textAnchor="middle">
              NOISE 5%
            </text>
          </>
        )}

        {/* Qubit labels and wires */}
        {Array.from({ length: nQ }).map((_, q) => (
          <g key={`wire-${q}`}>
            <text x={padL - 8} y={wireY(q) - 2} textAnchor="end" fontSize="9.5" fontWeight="600" fontFamily="JetBrains Mono, monospace" fill="#0f172a">
              q[{q}] |0⟩
            </text>
            <text x={padL - 8} y={wireY(q) + 9} textAnchor="end" fontSize="8" fontFamily="JetBrains Mono, monospace" fill="#2563eb">
              x{q}={activeSample[q]?.toFixed(2)}
            </text>
            <line x1={padL} y1={wireY(q)} x2={width - padR + 10} y2={wireY(q)} stroke="#94a3b8" strokeWidth="1.25" />
          </g>
        ))}

        {/* Feature Map Gates with REAL live angles */}
        {featureMap === 'zz' ? (
          <>
            {Array.from({ length: nQ }).map((_, q) => (
              <g key={`h-${q}`}>
                <rect x={colX(0) - 17} y={wireY(q) - 11} width="34" height="22" rx="3" fill="#1e40af" />
                <text x={colX(0)} y={wireY(q) + 3.5} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#ffffff" fontFamily="JetBrains Mono, monospace">
                  H
                </text>
              </g>
            ))}
            {Array.from({ length: nQ }).map((_, q) => {
              const ang = (2 * activeSample[q]).toFixed(2);
              return (
                <g key={`rz-${q}`}>
                  <rect x={colX(1) - 26} y={wireY(q) - 11} width="52" height="22" rx="3" fill="#2563eb" />
                  <text x={colX(1)} y={wireY(q) + 3} textAnchor="middle" fontSize="8" fontWeight="600" fill="#ffffff" fontFamily="JetBrains Mono, monospace">
                    Rz({ang})
                  </text>
                </g>
              );
            })}
            {Array.from({ length: Math.max(0, nQ - 1) }).map((_, i) => {
              const zzAng = (2 * (Math.PI - activeSample[i]) * (Math.PI - activeSample[i + 1]));
              const zzWrapped = ((((zzAng + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI).toFixed(2);
              const x = colX(2) + (i % 2 === 1 ? 8 : -8);
              return (
                <g key={`zz-${i}`}>
                  <line x1={x} y1={wireY(i)} x2={x} y2={wireY(i + 1)} stroke="#1d4ed8" strokeWidth="1.5" />
                  <circle cx={x} cy={wireY(i)} r="3.6" fill="#1d4ed8" />
                  <circle cx={x} cy={wireY(i + 1)} r="3.6" fill="#1d4ed8" />
                  <rect x={x - 16} y={(wireY(i) + wireY(i + 1)) / 2 - 7} width="32" height="14" rx="2" fill="#eff6ff" stroke="#93c5fd" strokeWidth="0.8" />
                  <text x={x} y={(wireY(i) + wireY(i + 1)) / 2 + 2.8} fontSize="7" fontWeight="700" fill="#1e3a8a" textAnchor="middle" fontFamily="JetBrains Mono, monospace">
                    {zzWrapped}
                  </text>
                </g>
              );
            })}
          </>
        ) : (
          Array.from({ length: nQ }).map((_, q) => {
            const label =
              featureMap === 'angle'
                ? `Ry(${(activeSample[q] * Math.PI).toFixed(2)})`
                : featureMap === 'basis'
                  ? (activeSample[q] >= 0 ? 'X' : 'I')
                  : `Amp(${activeSample[q].toFixed(2)})`;
            return (
              <g key={`fm-${q}`}>
                <rect x={colX(0) - 27} y={wireY(q) - 11} width="54" height="22" rx="3" fill="#2563eb" />
                <text x={colX(0)} y={wireY(q) + 3} textAnchor="middle" fontSize="8" fontWeight="600" fill="#ffffff" fontFamily="JetBrains Mono, monospace">
                  {label}
                </text>
              </g>
            );
          })
        )}

        {/* Ansatz Layers with LIVE theta weights */}
        {!isKernel &&
          Array.from({ length: shownLayers }).map((_, l) => {
            const cRot = fmCols + l * 2;
            const cEnt = cRot + 1;
            return (
              <g key={`layer-${l}`}>
                {Array.from({ length: nQ }).map((_, q) => {
                  const pIdx = l * nQ * 2 + q;
                  const val = typeof params[pIdx] === 'number' ? params[pIdx].toFixed(2) : `θ${pIdx}`;
                  return (
                    <g key={`ry-${l}-${q}`}>
                      <rect x={colX(cRot) - 25} y={wireY(q) - 11} width="50" height="22" rx="3" fill="#059669" />
                      <text x={colX(cRot)} y={wireY(q) + 3} textAnchor="middle" fontSize="8" fontWeight="600" fill="#ffffff" fontFamily="JetBrains Mono, monospace">
                        Ry({val})
                      </text>
                    </g>
                  );
                })}
                {entPairs.map(([a, b], ei) => {
                  const offsetX = ei === entPairs.length - 1 && (entanglement === 'circular' || (entanglement === 'full' && nQ >= 3)) ? 10 : 0;
                  const x = colX(cEnt) + offsetX;
                  return (
                    <g key={`cnot-${l}-${ei}`}>
                      <line x1={x} y1={wireY(a)} x2={x} y2={wireY(b)} stroke="#047857" strokeWidth="1.4" />
                      <circle cx={x} cy={wireY(a)} r="3.4" fill="#047857" />
                      <circle cx={x} cy={wireY(b)} r="6" fill="#ffffff" stroke="#047857" strokeWidth="1.4" />
                      <line x1={x - 3.5} y1={wireY(b)} x2={x + 3.5} y2={wireY(b)} stroke="#047857" strokeWidth="1.2" />
                      <line x1={x} y1={wireY(b) - 3.5} x2={x} y2={wireY(b) + 3.5} stroke="#047857" strokeWidth="1.2" />
                    </g>
                  );
                })}
              </g>
            );
          })}

        {/* Depolarizing Noise Gates */}
        {noiseLevel > 0 &&
          Array.from({ length: nQ }).map((_, q) => {
            const nx = colX(fmCols + ansatzCols);
            return (
              <g key={`noise-${q}`}>
                <rect x={nx - 19} y={wireY(q) - 10} width="38" height="20" rx="3" fill="#fef3c7" stroke="#d97706" strokeWidth="1.2" />
                <text x={nx} y={wireY(q) + 3} textAnchor="middle" fontSize="8" fontWeight="700" fill="#92400e" fontFamily="JetBrains Mono, monospace">
                  E(p)
                </text>
              </g>
            );
          })}

        {/* Measurement / Live Readout Column */}
        {Array.from({ length: nQ }).map((_, q) => {
          const mx = colX(totalCols - 1);
          const showMeas = isKernel || q === 0;
          const zVal = liveTelemetry.zVals[q] ?? 0;
          const purity = liveTelemetry.purities[q] ?? 1;
          return (
            <g key={`m-${q}`}>
              {showMeas && (
                <>
                  <rect x={mx - 12} y={wireY(q) - 11} width="24" height="22" rx="3" fill="#1e293b" stroke="#0f172a" strokeWidth="1" />
                  <path d={`M ${mx - 6} ${wireY(q) + 5} A 6 6 0 0 1 ${mx + 6} ${wireY(q) + 5}`} fill="none" stroke="#ffffff" strokeWidth="1.3" />
                  <line x1={mx} y1={wireY(q) + 5} x2={mx + 4} y2={wireY(q) - 4} stroke="#38bdf8" strokeWidth="1.3" />
                  <text x={mx + 18} y={wireY(q) - 1} fontSize="8" fontWeight="600" fontFamily="JetBrains Mono, monospace" fill="#0f172a">
                    {isKernel ? `⟨Z⟩=${zVal.toFixed(2)}` : `⟨Z⟩=${zVal.toFixed(3)}`}
                  </text>
                  <text x={mx + 18} y={wireY(q) + 9} fontSize="7.3" fontFamily="JetBrains Mono, monospace" fill="#0369a1">
                    {isKernel ? `Tr(ρ²)=${purity.toFixed(2)}` : `P(1)=${(liveTelemetry.prob1 * 100).toFixed(0)}%`}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
