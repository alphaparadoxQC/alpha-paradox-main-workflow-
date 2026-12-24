import React from 'react';

/**
 * Clean light-mode SVG quantum circuit diagram reflecting active QML parameters
 * (numQubits, featureMap, ansatz layers, entanglement, and Z readout).
 */
export default function QmlCircuitDiagram({
  numQubits = 4,
  featureMap = 'zz',
  layers = 2,
  entanglement = 'linear',
  modelFamily = 'vqc',
  params = [],
}) {
  const nQ = Math.max(2, Math.min(8, Number(numQubits) || 4));
  const shownLayers = Math.max(1, Math.min(4, Number(layers) || 2));
  const isKernel = modelFamily === 'pqk' || modelFamily === 'qsvc';

  const padL = 58;
  const padR = 52;
  const rowH = 34;
  const topY = 38;
  const height = topY + nQ * rowH + 10;

  const colWidth = 52;
  const fmCols = featureMap === 'zz' ? 2 : 1;
  const ansatzCols = isKernel ? 0 : shownLayers * 2;
  const totalCols = fmCols + ansatzCols + 1;
  const width = padL + totalCols * colWidth + padR;

  const wireY = (q) => topY + q * rowH;
  const colX = (c) => padL + c * colWidth + colWidth * 0.5;

  const entPairs = [];
  if (entanglement === 'full') {
    for (let i = 0; i < nQ - 1; i++) {
      entPairs.push([i, i + 1]);
    }
    if (nQ >= 3) entPairs.push([0, nQ - 1]);
  } else if (entanglement === 'circular') {
    for (let i = 0; i < nQ - 1; i++) entPairs.push([i, i + 1]);
    entPairs.push([nQ - 1, 0]);
  } else {
    for (let i = 0; i < nQ - 1; i++) entPairs.push([i, i + 1]);
  }

  return (
    <div style={{ background: '#ffffff', border: '1px solid #d8e0ea', borderRadius: '6px', padding: '10px', overflowX: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', fontSize: '11px' }}>
        <span style={{ fontWeight: 600, color: '#0f172a' }}>
          {featureMap.toUpperCase()} Feature Map {isKernel ? `→ ${modelFamily.toUpperCase()} Readout` : `→ ${shownLayers}× RealAmplitudes (${entanglement})`}
          {numQubits > 8 ? ` (showing first 8 of ${numQubits}Q)` : ''}
        </span>
        <span className="qml-ide-mono" style={{ fontSize: '10px', color: '#475569' }}>
          {numQubits} qubits · {isKernel ? 'Fidelity / 1-RDM kernel' : `${params.length || numQubits * layers * 2} θ params`}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', maxWidth: `${width}px`, height: 'auto', display: 'block' }}>
        {/* Background section bands */}
        <rect
          x={padL + 2}
          y={6}
          width={fmCols * colWidth - 4}
          height={topY + (nQ - 1) * rowH + 14}
          rx="4"
          fill="#eff6ff"
          stroke="#bfdbfe"
          strokeDasharray="3 3"
        />
        <text x={padL + (fmCols * colWidth) / 2} y={18} fontSize="8.5" fontWeight="700" fill="#1d4ed8" textAnchor="middle">
          {featureMap.toUpperCase()} ENCODE
        </text>

        {!isKernel && (
          <>
            <rect
              x={padL + fmCols * colWidth + 2}
              y={6}
              width={ansatzCols * colWidth - 4}
              height={topY + (nQ - 1) * rowH + 14}
              rx="4"
              fill="#ecfdf5"
              stroke="#a7f3d0"
              strokeDasharray="3 3"
            />
            <text x={padL + (fmCols + ansatzCols / 2) * colWidth} y={18} fontSize="8.5" fontWeight="700" fill="#047857" textAnchor="middle">
              ANSATZ ({shownLayers}{layers > shownLayers ? `/${layers}` : ''}L · {entanglement.toUpperCase()})
            </text>
          </>
        )}

        {/* Qubit labels and wires */}
        {Array.from({ length: nQ }).map((_, q) => (
          <g key={`wire-${q}`}>
            <text x={padL - 8} y={wireY(q) + 3.5} textAnchor="end" fontSize="10" fontFamily="JetBrains Mono, monospace" fill="#334155">
              q[{q}] |0⟩
            </text>
            <line x1={padL} y1={wireY(q)} x2={width - padR + 12} y2={wireY(q)} stroke="#94a3b8" strokeWidth="1.2" />
          </g>
        ))}

        {/* Feature map gates */}
        {Array.from({ length: nQ }).map((_, q) => (
          <g key={`fm-${q}`}>
            <rect x={colX(0) - 18} y={wireY(q) - 10} width="36" height="20" rx="3" fill="#2563eb" />
            <text x={colX(0)} y={wireY(q) + 3.5} textAnchor="middle" fontSize="9" fontWeight="600" fill="#ffffff" fontFamily="JetBrains Mono, monospace">
              {featureMap === 'zz' ? `H·Rz` : featureMap === 'amplitude' ? `Amp` : `Ry(x${q})`}
            </text>
          </g>
        ))}

        {featureMap === 'zz' &&
          Array.from({ length: Math.max(0, nQ - 1) }).map((_, i) => (
            <g key={`zz-ent-${i}`}>
              <line x1={colX(1)} y1={wireY(i)} x2={colX(1)} y2={wireY(i + 1)} stroke="#1d4ed8" strokeWidth="1.4" />
              <circle cx={colX(1)} cy={wireY(i)} r="3.5" fill="#1d4ed8" />
              <circle cx={colX(1)} cy={wireY(i + 1)} r="3.5" fill="#1d4ed8" />
              <text x={colX(1) + 7} y={(wireY(i) + wireY(i + 1)) / 2 + 3} fontSize="7.5" fill="#1d4ed8" fontFamily="JetBrains Mono, monospace">
                ZZ
              </text>
            </g>
          ))}

        {/* Ansatz layers */}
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
                      <rect x={colX(cRot) - 20} y={wireY(q) - 10} width="40" height="20" rx="3" fill="#059669" />
                      <text x={colX(cRot)} y={wireY(q) + 3} textAnchor="middle" fontSize="8" fontWeight="600" fill="#ffffff" fontFamily="JetBrains Mono, monospace">
                        {val}
                      </text>
                    </g>
                  );
                })}
                {entPairs.map(([a, b], ei) => {
                  const offsetX = ei === entPairs.length - 1 && (entanglement === 'circular' || (entanglement === 'full' && nQ >= 3)) ? 8 : 0;
                  const x = colX(cEnt) + offsetX;
                  return (
                    <g key={`cnot-${l}-${ei}`}>
                      <line x1={x} y1={wireY(a)} x2={x} y2={wireY(b)} stroke="#047857" strokeWidth="1.3" />
                      <circle cx={x} cy={wireY(a)} r="3.2" fill="#047857" />
                      <circle cx={x} cy={wireY(b)} r="6" fill="#ffffff" stroke="#047857" strokeWidth="1.3" />
                      <line x1={x - 3.5} y1={wireY(b)} x2={x + 3.5} y2={wireY(b)} stroke="#047857" strokeWidth="1.2" />
                      <line x1={x} y1={wireY(b) - 3.5} x2={x} y2={wireY(b) + 3.5} stroke="#047857" strokeWidth="1.2" />
                    </g>
                  );
                })}
              </g>
            );
          })}

        {/* Measurement gates */}
        {Array.from({ length: nQ }).map((_, q) => {
          const mx = colX(totalCols - 1);
          const showMeas = isKernel || q === 0;
          if (!showMeas) return null;
          return (
            <g key={`m-${q}`}>
              <rect x={mx - 12} y={wireY(q) - 10} width="24" height="20" rx="3" fill="#1e293b" stroke="#0f172a" strokeWidth="1" />
              <path d={`M ${mx - 6} ${wireY(q) + 5} A 6 6 0 0 1 ${mx + 6} ${wireY(q) + 5}`} fill="none" stroke="#ffffff" strokeWidth="1.3" />
              <line x1={mx} y1={wireY(q) + 5} x2={mx + 4} y2={wireY(q) - 4} stroke="#38bdf8" strokeWidth="1.3" />
              <text x={mx + 18} y={wireY(q) + 3.5} fontSize="9" fontWeight="600" fontFamily="JetBrains Mono, monospace" fill="#0f172a">
                {isKernel ? 'ρ' : '⟨Z⟩'}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
