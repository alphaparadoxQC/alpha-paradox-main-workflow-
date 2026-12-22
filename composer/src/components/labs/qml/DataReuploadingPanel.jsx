import React, { useState, useEffect, useRef } from 'react';
import { trainDataReuploadingClassifier } from '../../../quantum-engine/labs/data-reuploading-classifier';

const CLASS_COLORS = ['#ef4444', '#38bdf8', '#10b981', '#f59e0b'];

function BlochSphereSvg({ blochPoints, targetBloch, numQubits }) {
  const w = 290;
  const h = 250;
  const cx = w / 2;
  const cy = h / 2;
  const R = 88;

  // Isometric 3D -> 2D projection of (bx, by, bz)
  const proj = (bx, by, bz) => {
    const px = cx + R * (by * 0.88 - bx * 0.48);
    const py = cy - R * (bz * 0.92 - bx * 0.28 - by * 0.14);
    return { px, py };
  };

  const pX = proj(1.15, 0, 0);
  const pY = proj(0, 1.15, 0);
  const pZ = proj(0, 0, 1.15);
  const pZn = proj(0, 0, -1.15);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
      {/* Outer sphere & equatorial ellipse */}
      <circle cx={cx} cy={cy} r={R} fill="rgba(56,189,248,0.03)" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
      <ellipse cx={cx} cy={cy} rx={R * 0.96} ry={R * 0.3} fill="none" stroke="rgba(255,255,255,0.14)" strokeDasharray="3,3" />
      <ellipse cx={cx} cy={cy} rx={R * 0.35} ry={R * 0.95} fill="none" stroke="rgba(255,255,255,0.1)" strokeDasharray="3,3" />

      {/* Axes */}
      <line x1={cx} y1={cy} x2={pX.px} y2={pX.py} stroke="rgba(255,255,255,0.25)" strokeWidth="1" />
      <line x1={cx} y1={cy} x2={pY.px} y2={pY.py} stroke="rgba(255,255,255,0.25)" strokeWidth="1" />
      <line x1={pZn.px} y1={pZn.py} x2={pZ.px} y2={pZ.py} stroke="rgba(255,255,255,0.3)" strokeWidth="1" />

      <text x={pZ.px} y={pZ.py - 4} fill="#94a3b8" fontSize="9" textAnchor="middle">|0⟩ (+Z)</text>
      <text x={pZn.px} y={pZn.py + 10} fill="#94a3b8" fontSize="9" textAnchor="middle">|1⟩ (-Z)</text>
      <text x={pX.px - 6} y={pX.py + 10} fill="#64748b" fontSize="8">X</text>
      <text x={pY.px + 6} y={pY.py + 3} fill="#64748b" fontSize="8">Y</text>

      {/* Mapped Test Quantum States */}
      {blochPoints.map((pt, i) => {
        const { px, py } = proj(pt.bx, pt.by, pt.bz);
        return (
          <circle
            key={i}
            cx={px}
            cy={py}
            r={3.2}
            fill={CLASS_COLORS[pt.label % CLASS_COLORS.length]}
            opacity={0.82}
            stroke="#000"
            strokeWidth={0.5}
          />
        );
      })}

      {/* Target Class States */}
      {numQubits === 1 && targetBloch.map((t, c) => {
        const { px, py } = proj(t.bx, t.by, t.bz);
        return (
          <g key={`target-${c}`}>
            <circle cx={px} cy={py} r={6.5} fill="none" stroke={CLASS_COLORS[c % CLASS_COLORS.length]} strokeWidth="2" />
            <circle cx={px} cy={py} r={2.2} fill="#fff" />
          </g>
        );
      })}
    </svg>
  );
}

export default function DataReuploadingPanel() {
  const [datasetId, setDatasetId] = useState('circle');
  const [numQubits, setNumQubits] = useState(1);
  const [numLayers, setNumLayers] = useState(5);
  const [mode, setMode] = useState('affine');
  const [iterations, setIterations] = useState(60);

  const [result, setResult] = useState(() =>
    trainDataReuploadingClassifier({ datasetId: 'circle', numQubits: 1, numLayers: 5, mode: 'affine', iterations: 60 })
  );

  const contourCanvasRef = useRef(null);
  const firstMountRef = useRef(true);

  const handleTrain = () => {
    setResult(
      trainDataReuploadingClassifier({
        datasetId,
        numQubits,
        numLayers,
        mode,
        iterations
      })
    );
  };

  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      setResult(
        trainDataReuploadingClassifier({
          datasetId,
          numQubits,
          numLayers,
          mode,
          iterations
        })
      );
    }, 80);
    return () => clearTimeout(timer);
  }, [datasetId, numQubits, numLayers, mode, iterations]);

  useEffect(() => {
    const canvas = contourCanvasRef.current;
    if (!canvas || !result?.decisionGrid) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const { gridRes, scores, classes } = result.decisionGrid;
    const cw = w / gridRes;
    const ch = h / gridRes;

    ctx.clearRect(0, 0, w, h);

    for (let r = 0; r < gridRes; r++) {
      for (let c = 0; c < gridRes; c++) {
        if (result.numClasses === 2) {
          const v = Math.max(-1, Math.min(1, scores[r][c])); // +1 -> blue, -1 -> red
          if (v >= 0) {
            ctx.fillStyle = `rgba(56, 189, 248, ${0.15 + v * 0.55})`;
          } else {
            ctx.fillStyle = `rgba(239, 68, 68, ${0.15 + (-v) * 0.55})`;
          }
        } else {
          const cls = classes[r][c];
          const conf = Math.min(1, Math.max(0.2, scores[r][c]));
          const rgb = cls === 0 ? '239, 68, 68' : cls === 1 ? '56, 189, 248' : '16, 185, 129';
          ctx.fillStyle = `rgba(${rgb}, ${0.18 + conf * 0.45})`;
        }
        ctx.fillRect(c * cw, r * ch, cw + 1, ch + 1);
      }
    }

    const toPx = (x, y) => ({
      px: ((x + 1) / 2) * w,
      py: ((1 - y) / 2) * h
    });

    // Draw reference boundary for Circle
    if (result.datasetId === 'circle') {
      const rRad = Math.sqrt(2 / Math.PI) * (w / 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, rRad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    result.trainPoints.forEach(pt => {
      const { px, py } = toPx(pt.x[0], pt.x[1]);
      ctx.fillStyle = CLASS_COLORS[pt.label % CLASS_COLORS.length];
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    result.testPoints.forEach(pt => {
      const { px, py } = toPx(pt.x[0], pt.x[1]);
      ctx.fillStyle = CLASS_COLORS[pt.label % CLASS_COLORS.length];
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(px, py - 4.2);
      ctx.lineTo(px + 3.8, py + 3.2);
      ctx.lineTo(px - 3.8, py + 3.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  }, [result]);

  const hist = result.history || [];
  const last = result.finalMetrics || {};
  const maxCost = Math.max(0.5, ...hist.map(h => h.cost));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Controls */}
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: '600', color: '#f4f4f5' }}>
              PennyLane Data-Reuploading Universal Classifier (Pérez-Salinas et al., 2020)
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', marginTop: '2px' }}>
              Re-uploads 2D features across L layers of Rot(wₗ ⊙ x + θₗ) and minimizes Hermitian density-matrix Fidelity Loss on the Bloch sphere.
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <select
              value={datasetId}
              onChange={(e) => setDatasetId(e.target.value)}
              style={{ background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '4px 8px', fontSize: '0.72rem' }}
            >
              <option value="circle">Circle Inside vs Outside (Binary)</option>
              <option value="annulus">Concentric Rings / Annulus (3-Class)</option>
              <option value="sectors">Spiral Pinwheel Sectors (3-Class)</option>
              <option value="checkerboard">4-Quadrant XOR Checkerboard</option>
            </select>

            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Qubits:
              <select
                value={numQubits}
                onChange={(e) => setNumQubits(Number(e.target.value))}
                style={{ marginLeft: '4px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '3px 6px', fontSize: '0.72rem' }}
              >
                <option value={1}>1 Qubit (Universal)</option>
                <option value={2}>2 Qubits (CZ Entangled)</option>
              </select>
            </label>

            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Layers L:
              <input
                type="number"
                min="1"
                max="8"
                value={numLayers}
                onChange={(e) => setNumLayers(Math.max(1, Math.min(8, Number(e.target.value))))}
                style={{ width: '44px', marginLeft: '4px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '3px 4px', fontSize: '0.72rem' }}
              />
            </label>

            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Upload Mode:
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                style={{ marginLeft: '4px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '3px 6px', fontSize: '0.72rem' }}
              >
                <option value="affine">Affine Rot(w·x + θ)</option>
                <option value="alternating">Alternating Rot(θ)·Rot(x)</option>
              </select>
            </label>

            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Steps:
              <input
                type="number"
                min="15"
                max="100"
                step="5"
                value={iterations}
                onChange={(e) => setIterations(Math.max(15, Math.min(100, Number(e.target.value))))}
                style={{ width: '48px', marginLeft: '4px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '3px 4px', fontSize: '0.72rem' }}
              />
            </label>

            <button className="lab-action-btn primary" onClick={handleTrain} style={{ fontSize: '0.74rem', padding: '6px 12px' }}>
              Train Re-Uploading Circuit
            </button>
          </div>
        </div>
      </div>

      {/* KPI Row */}
      <div className="lab-kpi-grid">
        <div className="lab-card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Test Accuracy</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-emerald)', fontFamily: 'monospace' }}>{last.testAcc ?? 0}%</div>
          <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>Train: {last.trainAcc ?? 0}% ({result.numClasses} classes)</div>
        </div>
        <div className="lab-card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Mean Target Fidelity</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-cyan)', fontFamily: 'monospace' }}>
            {((last.meanTargetFidelity ?? 0) * 100).toFixed(1)}%
          </div>
          <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>⟨t_y | ρ_out(x) | t_y⟩</div>
        </div>
        <div className="lab-card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Circuit Width & Params</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '700', color: '#f4f4f5', fontFamily: 'monospace' }}>
            {result.numQubits}Q · L={result.numLayers}
          </div>
          <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>{result.totalParams} trainable parameters</div>
        </div>
        <div className="lab-card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Fidelity Loss & Time</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-amber)', fontFamily: 'monospace' }}>{last.cost ?? 0}</div>
          <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>Compiled in {result.runtimeMs} ms</div>
        </div>
      </div>

      {/* Main 3-Panel Grid: Decision Contour | Bloch Sphere Embedding | Fidelity Training Curve */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.15fr', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">2D Input Space Decision Boundary</span>
            <span style={{ fontSize: '0.66rem', color: 'var(--lab-cyan)', fontFamily: 'monospace' }}>{result.datasetId}</span>
          </div>
          <canvas
            ref={contourCanvasRef}
            width={260}
            height={260}
            style={{ width: '100%', height: 'auto', borderRadius: '6px', border: '1px solid var(--lab-border)', display: 'block' }}
          />
          <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)', marginTop: '6px', display: 'flex', justifyContent: 'space-between' }}>
            <span>● Train points · ▲ Test points</span>
            <span>Dashed = True analytic circle</span>
          </div>
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Bloch Sphere Target Separation (Wire 0)</span>
            <span style={{ fontSize: '0.66rem', color: 'var(--lab-emerald)', fontFamily: 'monospace' }}>Hermitian Overlap</span>
          </div>
          <BlochSphereSvg
            blochPoints={result.blochPoints}
            targetBloch={result.targetBloch}
            numQubits={result.numQubits}
          />
          <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)', marginTop: '6px' }}>
            Target rings highlight ideal class states {result.targetBloch.map(t => t.label).join(', ')}. Non-linear classes are pulled onto distinct hemispheres via re-uploading!
          </div>
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Fidelity Cost & Test Accuracy Trajectory</span>
            <span style={{ fontSize: '0.66rem', color: 'var(--lab-amber)', fontFamily: 'monospace' }}>Adam Optimizer</span>
          </div>
          {hist.length > 0 && (() => {
            const w = 360;
            const h = 230;
            const padL = 38;
            const padR = 38;
            const padT = 14;
            const padB = 26;
            const pw = w - padL - padR;
            const ph = h - padT - padB;
            const xAt = (i) => padL + (hist.length <= 1 ? 0 : (i / (hist.length - 1)) * pw);
            const yC = (c) => padT + ph - (c / maxCost) * ph;
            const yA = (a) => padT + ph - (a / 100) * ph;
            const costPath = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yC(d.cost).toFixed(1)}`).join(' ');
            const accPath = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yA(d.testAcc).toFixed(1)}`).join(' ');
            const fidPath = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yA((d.meanTargetFidelity || 0) * 100).toFixed(1)}`).join(' ');

            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={padL} y={padT} width={pw} height={ph} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                {[0, 0.25, 0.5, 0.75, 1].map((t, k) => {
                  const y = padT + t * ph;
                  return (
                    <g key={k}>
                      <line x1={padL} y1={y} x2={padL + pw} y2={y} stroke="rgba(255,255,255,0.06)" />
                      <text x={padL - 4} y={y + 3} fill="#ef4444" fontSize="8" textAnchor="end" fontFamily="monospace">{(maxCost * (1 - t)).toFixed(2)}</text>
                      <text x={padL + pw + 4} y={y + 3} fill="#38bdf8" fontSize="8" textAnchor="start" fontFamily="monospace">{Math.round(100 * (1 - t))}%</text>
                    </g>
                  );
                })}
                <path d={costPath} fill="none" stroke="#ef4444" strokeWidth="1.8" />
                <path d={accPath} fill="none" stroke="#38bdf8" strokeWidth="2" />
                <path d={fidPath} fill="none" stroke="#10b981" strokeWidth="1.6" strokeDasharray="4,3" />
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">Adam Step (1 → {hist[hist.length - 1].iter})</text>
              </svg>
            );
          })()}
          <div style={{ display: 'flex', justifyContent: 'space-around', fontSize: '0.66rem', marginTop: '6px', color: 'var(--lab-text-secondary)' }}>
            <span style={{ color: '#ef4444' }}>— Fidelity Cost</span>
            <span style={{ color: '#38bdf8' }}>— Test Acc (%)</span>
            <span style={{ color: '#10b981' }}>- - Mean Fidelity</span>
          </div>
        </div>
      </div>
    </div>
  );
}
