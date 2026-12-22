import React, { useState, useEffect, useRef } from 'react';
import {
  trainDataReuploadingClassifier,
  runDataReuploadingDepthSweep,
  DATA_REUPLOADING_NOTEBOOK_AUDITS
} from '../../../quantum-engine/labs/data-reuploading-classifier';
import { runBackendDataReuploading } from '../../../quantum-engine/labs/dataset-registry';
import CustomArtifactEvalStrip from '../common/CustomArtifactEvalStrip';

const CLASS_COLORS = ['#ef4444', '#38bdf8', '#10b981', '#f59e0b'];

function BlochSphereSvg({ blochPoints, targetBloch, numQubits }) {
  const w = 290;
  const h = 240;
  const cx = w / 2;
  const cy = h / 2;
  const R = 84;
  const proj = (bx, by, bz) => ({
    px: cx + R * (by * 0.88 - bx * 0.48),
    py: cy - R * (bz * 0.92 - bx * 0.28 - by * 0.14)
  });
  const pX = proj(1.15, 0, 0);
  const pY = proj(0, 1.15, 0);
  const pZ = proj(0, 0, 1.15);
  const pZn = proj(0, 0, -1.15);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
      <circle cx={cx} cy={cy} r={R} fill="rgba(56,189,248,0.03)" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
      <ellipse cx={cx} cy={cy} rx={R * 0.96} ry={R * 0.3} fill="none" stroke="rgba(255,255,255,0.14)" strokeDasharray="3,3" />
      <ellipse cx={cx} cy={cy} rx={R * 0.35} ry={R * 0.95} fill="none" stroke="rgba(255,255,255,0.1)" strokeDasharray="3,3" />
      <line x1={cx} y1={cy} x2={pX.px} y2={pX.py} stroke="rgba(255,255,255,0.25)" />
      <line x1={cx} y1={cy} x2={pY.px} y2={pY.py} stroke="rgba(255,255,255,0.25)" />
      <line x1={pZn.px} y1={pZn.py} x2={pZ.px} y2={pZ.py} stroke="rgba(255,255,255,0.3)" />
      <text x={pZ.px} y={pZ.py - 4} fill="#94a3b8" fontSize="9" textAnchor="middle">|0⟩ (+Z)</text>
      <text x={pZn.px} y={pZn.py + 10} fill="#94a3b8" fontSize="9" textAnchor="middle">|1⟩ (−Z)</text>
      <text x={pX.px - 6} y={pX.py + 10} fill="#64748b" fontSize="8">X</text>
      <text x={pY.px + 6} y={pY.py + 3} fill="#64748b" fontSize="8">Y</text>
      {blochPoints.map((pt, i) => {
        const { px, py } = proj(pt.bx, pt.by, pt.bz);
        return (
          <circle key={i} cx={px} cy={py} r={3.2} fill={CLASS_COLORS[pt.label % CLASS_COLORS.length]} opacity={0.82} stroke="#000" strokeWidth={0.5} />
        );
      })}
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

function MiniScatter({ title, points, colorFn, isCircle }) {
  const s = 128;
  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '6px', textAlign: 'center' }}>
      <div style={{ fontSize: '0.66rem', color: '#e4e4e7', marginBottom: '4px', fontWeight: '600' }}>{title}</div>
      <svg viewBox={`0 0 ${s} ${s}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        {isCircle && (
          <circle cx={s / 2} cy={s / 2} r={Math.sqrt(2 / Math.PI) * (s / 2)} fill="none" stroke="rgba(255,255,255,0.3)" strokeDasharray="3,2" />
        )}
        {points.map((pt, i) => (
          <circle
            key={i}
            cx={((pt.x[0] + 1) / 2) * s}
            cy={((1 - pt.x[1]) / 2) * s}
            r={2.4}
            fill={CLASS_COLORS[colorFn(pt, i) % CLASS_COLORS.length]}
            opacity={0.88}
          />
        ))}
      </svg>
    </div>
  );
}

export default function DataReuploadingPanel() {
  const [datasetId, setDatasetId] = useState('circle');
  const [numQubits, setNumQubits] = useState(1);
  const [numLayers, setNumLayers] = useState(4);
  const [mode, setMode] = useState('affine');
  const [optimizer, setOptimizer] = useState('adam');
  const [lossType, setLossType] = useState('notebook_single');
  const [iterations, setIterations] = useState(48);
  const [lr, setLr] = useState(0.08);
  const [seed, setSeed] = useState(42);

  const [result, setResult] = useState(() =>
    trainDataReuploadingClassifier({
      datasetId: 'circle',
      numQubits: 1,
      numLayers: 4,
      mode: 'affine',
      optimizer: 'adam',
      lossType: 'notebook_single',
      iterations: 48,
      lr: 0.08,
      seed: 42
    })
  );
  const [depthSweep, setDepthSweep] = useState(null);
  const [pyRes, setPyRes] = useState(null);
  const [pyLoading, setPyLoading] = useState(false);
  const [pyError, setPyError] = useState(null);

  const contourCanvasRef = useRef(null);
  const firstMountRef = useRef(true);

  const handleTrain = () => {
    setResult(
      trainDataReuploadingClassifier({ datasetId, numQubits, numLayers, mode, optimizer, lossType, iterations, lr, seed })
    );
  };

  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      setResult(
        trainDataReuploadingClassifier({ datasetId, numQubits, numLayers, mode, optimizer, lossType, iterations, lr, seed })
      );
    }, 85);
    return () => clearTimeout(timer);
  }, [datasetId, numQubits, numLayers, mode, optimizer, lossType, iterations, lr, seed]);

  const handleDepthSweep = () => {
    setDepthSweep(runDataReuploadingDepthSweep({ datasetId, numQubits, mode, seed }));
  };

  const handleVerifyPython = async () => {
    setPyLoading(true);
    setPyError(null);
    try {
      const out = await runBackendDataReuploading({
        dataset_id: datasetId,
        num_qubits: numQubits,
        num_layers: numLayers,
        mode,
        optimizer,
        loss_type: lossType,
        iterations: Math.min(40, iterations),
        seed
      });
      setPyRes(out);
    } catch (e) {
      setPyError(e.message || 'Python backend unavailable.');
    } finally {
      setPyLoading(false);
    }
  };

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
          const v = Math.max(-1, Math.min(1, scores[r][c]));
          ctx.fillStyle = v >= 0 ? `rgba(56, 189, 248, ${0.15 + v * 0.55})` : `rgba(239, 68, 68, ${0.15 + (-v) * 0.55})`;
        } else {
          const cls = classes[r][c];
          const conf = Math.min(1, Math.max(0.2, scores[r][c]));
          const rgb = cls === 0 ? '239, 68, 68' : cls === 1 ? '56, 189, 248' : '16, 185, 129';
          ctx.fillStyle = `rgba(${rgb}, ${0.18 + conf * 0.45})`;
        }
        ctx.fillRect(c * cw, r * ch, cw + 1, ch + 1);
      }
    }

    const toPx = (x, y) => ({ px: ((x + 1) / 2) * w, py: ((1 - y) / 2) * h });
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
  const initM = result.initialMetrics || {};
  const maxCost = Math.max(0.4, ...hist.map(h => Math.max(h.cost, h.testCost ?? 0)));
  const spectrum = result.fourierSpectrum || [];
  const maxAmp = Math.max(0.25, ...spectrum.map(s => s.amplitude));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <CustomArtifactEvalStrip tier="btech" topic="qsvm" label="Fit & Benchmark Uploaded Tabular Data" />
      {/* Controls */}
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ fontSize: '0.82rem', fontWeight: '600', color: '#f4f4f5' }}>
          PennyLane Data-Reuploading Universal Classifier (Pérez-Salinas et al., 2020)
        </div>
        <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', margin: '2px 0 10px 0' }}>
          Re-uploads 2D features across L layers with exact Hermitian density-matrix fidelity loss, Bloch separation, Fourier harmonic spectrum, and Universal Approximation depth sweep.
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <select className="lab-select" value={datasetId} onChange={(e) => setDatasetId(e.target.value)} style={{ fontSize: '0.72rem' }}>
            <option value="circle">Circle Inside vs Outside (Binary)</option>
            <option value="annulus">Concentric Rings / Annulus (3-Class)</option>
            <option value="sectors">Spiral Pinwheel Sectors (3-Class)</option>
            <option value="checkerboard">4-Quadrant XOR Checkerboard</option>
          </select>

          <select className="lab-select" value={numQubits} onChange={(e) => setNumQubits(Number(e.target.value))} style={{ fontSize: '0.72rem' }}>
            <option value={1}>1 Qubit (Universal)</option>
            <option value={2}>2 Qubits (Exact CZ Entangled)</option>
          </select>

          <select className="lab-select" value={mode} onChange={(e) => setMode(e.target.value)} style={{ fontSize: '0.72rem' }}>
            <option value="affine">Affine Rot(w·x + θ)</option>
            <option value="alternating">Alternating Rot(θ)·Rot(x)</option>
          </select>

          <select className="lab-select" value={optimizer} onChange={(e) => setOptimizer(e.target.value)} style={{ fontSize: '0.72rem' }}>
            <option value="adam">Adam Optimizer</option>
            <option value="lbfgs">L-BFGS (Quasi-Newton)</option>
          </select>

          <select className="lab-select" value={lossType} onChange={(e) => setLossType(e.target.value)} style={{ fontSize: '0.72rem' }}>
            <option value="notebook_single">Notebook Loss (1 − F_y)²</option>
            <option value="all_class_mse">All-Class MSE ∑(F_c − y_c)²</option>
          </select>

          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            L: {numLayers}
            <input type="range" min="1" max="8" step="1" value={numLayers} onChange={(e) => setNumLayers(Number(e.target.value))} style={{ marginLeft: '6px', width: '68px' }} />
          </label>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Steps: {iterations}
            <input type="range" min="15" max="90" step="5" value={iterations} onChange={(e) => setIterations(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
          </label>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            LR: {lr.toFixed(2)}
            <input type="range" min="0.02" max="0.2" step="0.01" value={lr} onChange={(e) => setLr(Number(e.target.value))} style={{ marginLeft: '6px', width: '66px' }} />
          </label>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Seed:
            <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 0)} style={{ width: '50px', marginLeft: '4px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '2px 4px' }} />
          </label>

          <button className="lab-action-btn primary" onClick={handleTrain} style={{ fontSize: '0.72rem', padding: '5px 10px' }}>
            Retrain ({optimizer.toUpperCase()})
          </button>
          <button className="lab-action-btn" onClick={handleDepthSweep} style={{ fontSize: '0.7rem', padding: '5px 10px' }}>
            Sweep Depth (L=1..6)
          </button>
          <button className="lab-action-btn" onClick={handleVerifyPython} disabled={pyLoading} style={{ fontSize: '0.7rem', padding: '5px 10px' }}>
            {pyLoading ? 'Verifying…' : 'Verify Python'}
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="lab-kpi-grid">
        <div className="lab-card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Test Accuracy (Init → Trained)</div>
          <div style={{ fontSize: '1.2rem', fontWeight: '700', color: 'var(--lab-emerald)', fontFamily: 'monospace' }}>
            {initM.acc ?? 0}% → {last.testAcc ?? 0}%
          </div>
          <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>Train: {last.trainAcc ?? 0}% ({result.numClasses} classes)</div>
        </div>
        <div className="lab-card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Mean Target Fidelity</div>
          <div style={{ fontSize: '1.2rem', fontWeight: '700', color: 'var(--lab-cyan)', fontFamily: 'monospace' }}>
            {((last.meanTargetFidelity ?? 0) * 100).toFixed(1)}%
          </div>
          <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>⟨t_y | ρ_out(x) | t_y⟩</div>
        </div>
        <div className="lab-card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Circuit Width &amp; Params</div>
          <div style={{ fontSize: '1.2rem', fontWeight: '700', color: '#f4f4f5', fontFamily: 'monospace' }}>
            {result.numQubits}Q · L={result.numLayers}
          </div>
          <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>{result.totalParams} trainable ({result.optimizer.toUpperCase()})</div>
        </div>
        <div className="lab-card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Train / Test Loss &amp; Runtime</div>
          <div style={{ fontSize: '1.2rem', fontWeight: '700', color: 'var(--lab-amber)', fontFamily: 'monospace' }}>
            {last.cost ?? 0} / {last.testCost ?? 0}
          </div>
          <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>Compiled in {result.runtimeMs} ms</div>
        </div>
      </div>

      {pyError && <div className="lab-card" style={{ padding: '8px 12px', fontSize: '0.7rem', color: '#f87171' }}>Backend check skipped: {pyError}</div>}
      {pyRes && (
        <div className="lab-card" style={{ padding: '8px 12px', fontSize: '0.7rem', color: '#34d399', fontFamily: 'var(--lab-font-mono)' }}>
          Python NumPy Verified ({pyRes.backend}): Init {pyRes.initial_test_acc}% → Train {pyRes.train_acc}% / Test {pyRes.test_acc}% · Fid={(pyRes.mean_test_fidelity * 100).toFixed(1)}% · Loss={pyRes.test_loss}
        </div>
      )}

      {/* Main 3-Panel Grid: Decision Contour | Bloch Sphere | Training Curve */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.15fr', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">2D Input Space Decision Boundary</span>
            <span style={{ fontSize: '0.66rem', color: 'var(--lab-cyan)', fontFamily: 'monospace' }}>{result.datasetId}</span>
          </div>
          <canvas ref={contourCanvasRef} width={260} height={260} style={{ width: '100%', height: 'auto', borderRadius: '6px', border: '1px solid var(--lab-border)', display: 'block' }} />
          <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)', marginTop: '6px', display: 'flex', justifyContent: 'space-between' }}>
            <span>● Train · ▲ Test</span>
            <span>Dashed = analytic circle</span>
          </div>
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Bloch Sphere Separation (Wire 0)</span>
            <span style={{ fontSize: '0.66rem', color: 'var(--lab-emerald)', fontFamily: 'monospace' }}>Hermitian Overlap</span>
          </div>
          <BlochSphereSvg blochPoints={result.blochPoints} targetBloch={result.targetBloch} numQubits={result.numQubits} />
          <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)', marginTop: '6px' }}>
            Target rings mark {result.targetBloch.map(t => t.label).join(', ')}.
          </div>
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Train/Test Loss &amp; Accuracy Trajectory</span>
            <span style={{ fontSize: '0.66rem', color: 'var(--lab-amber)', fontFamily: 'monospace' }}>{result.optimizer.toUpperCase()}</span>
          </div>
          {hist.length > 0 && (() => {
            const w = 360, h = 225, padL = 38, padR = 38, padT = 14, padB = 26;
            const pw = w - padL - padR, ph = h - padT - padB;
            const xAt = (i) => padL + (hist.length <= 1 ? 0 : (i / (hist.length - 1)) * pw);
            const yC = (c) => padT + ph - (c / maxCost) * ph;
            const yA = (a) => padT + ph - (a / 100) * ph;
            const toP = (arr, fn) => arr.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${fn(d).toFixed(1)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={padL} y={padT} width={pw} height={ph} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                {[0, 0.25, 0.5, 0.75, 1].map((t, k) => (
                  <g key={k}>
                    <line x1={padL} y1={padT + t * ph} x2={padL + pw} y2={padT + t * ph} stroke="rgba(255,255,255,0.06)" />
                    <text x={padL - 4} y={padT + t * ph + 3} fill="#ef4444" fontSize="8" textAnchor="end" fontFamily="monospace">{(maxCost * (1 - t)).toFixed(2)}</text>
                    <text x={padL + pw + 4} y={padT + t * ph + 3} fill="#38bdf8" fontSize="8" textAnchor="start" fontFamily="monospace">{Math.round(100 * (1 - t))}%</text>
                  </g>
                ))}
                <path d={toP(hist, d => yC(d.cost))} fill="none" stroke="#ef4444" strokeWidth="1.8" />
                <path d={toP(hist, d => yC(d.testCost ?? d.cost))} fill="none" stroke="#f59e0b" strokeDasharray="3,2" strokeWidth="1.4" />
                <path d={toP(hist, d => yA(d.testAcc))} fill="none" stroke="#38bdf8" strokeWidth="2" />
                <path d={toP(hist, d => yA((d.meanTargetFidelity || 0) * 100))} fill="none" stroke="#10b981" strokeWidth="1.6" strokeDasharray="4,3" />
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">Step 0 → {hist[hist.length - 1].iter}</text>
              </svg>
            );
          })()}
          <div style={{ display: 'flex', justifyContent: 'space-around', fontSize: '0.64rem', marginTop: '6px', color: 'var(--lab-text-secondary)' }}>
            <span style={{ color: '#ef4444' }}>— Train</span>
            <span style={{ color: '#f59e0b' }}>- - Test</span>
            <span style={{ color: '#38bdf8' }}>— Acc</span>
            <span style={{ color: '#10b981' }}>- - Fid</span>
          </div>
        </div>
      </div>

      {/* Notebook 3-Panel Comparison + Fourier Expressivity Spectrum */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">PennyLane Notebook 3-Panel Comparison (Test Set)</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
            <MiniScatter title={`Random Init (${initM.acc ?? 0}%)`} points={result.testPoints} colorFn={(_, i) => result.blochPoints[i]?.initPred ?? 0} isCircle={result.datasetId === 'circle'} />
            <MiniScatter title={`After Training (${last.testAcc ?? 0}%)`} points={result.testPoints} colorFn={(_, i) => result.blochPoints[i]?.pred ?? 0} isCircle={result.datasetId === 'circle'} />
            <MiniScatter title="True Test Labels" points={result.testPoints} colorFn={(pt) => pt.label} isCircle={result.datasetId === 'circle'} />
          </div>
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">1D Fourier Harmonic Spectrum (x₂ = 0 Slice · Schuld 2021)</span>
          </div>
          <svg viewBox="0 0 320 155" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px' }}>
            {spectrum.map((s, i) => {
              const slot = 276 / Math.max(1, spectrum.length);
              const bx = 26 + i * slot;
              const bw = Math.max(8, slot - 8);
              const bh = (s.amplitude / maxAmp) * 105;
              const insideBound = s.freq <= result.numLayers;
              return (
                <g key={s.freq}>
                  <rect x={bx} y={126 - bh} width={bw} height={bh} rx="2" fill={insideBound ? '#38bdf8' : 'rgba(148,163,184,0.35)'} />
                  <text x={bx + bw / 2} y="139" fill="#94a3b8" fontSize="8" textAnchor="middle" fontFamily="monospace">ω={s.freq}</text>
                  <title>{`Frequency ω=${s.freq}: |c_ω|=${s.amplitude}`}</title>
                </g>
              );
            })}
            <line x1="22" y1="126" x2="306" y2="126" stroke="rgba(255,255,255,0.2)" />
            <text x="160" y="151" fill="#94a3b8" fontSize="7.5" textAnchor="middle">Cyan = harmonics ω ≤ L={result.numLayers} (re-uploading bandwidth)</text>
          </svg>
        </div>
      </div>

      {/* Depth Capacity Sweep (Universal Approximation Theorem) */}
      {depthSweep && (
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Universal Approximation Depth Sweep (L = 1 → 6, {numQubits}Q {mode})</span>
          </div>
          <svg viewBox="0 0 600 145" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px' }}>
            {depthSweep.map((row, idx) => {
              const slot = 520 / depthSweep.length;
              const bx = 48 + idx * slot;
              const bw = slot * 0.48;
              const hT = (row.testAcc / 100) * 96;
              return (
                <g key={row.layers}>
                  <rect x={bx} y={114 - hT} width={bw} height={hT} rx="3" fill={row.testAcc >= 85 ? '#10b981' : '#38bdf8'} />
                  <text x={bx + bw / 2} y={108 - hT} fill="#e4e4e7" fontSize="8.5" textAnchor="middle" fontFamily="monospace">{row.testAcc}%</text>
                  <text x={bx + bw / 2} y="130" fill="#94a3b8" fontSize="8.5" textAnchor="middle" fontFamily="monospace">L={row.layers} ({row.params}p)</text>
                </g>
              );
            })}
            <line x1="36" y1="114" x2="578" y2="114" stroke="rgba(255,255,255,0.2)" />
          </svg>
        </div>
      )}

      {/* Notebook Audit Card */}
      <div style={{ padding: '8px 12px', borderRadius: '6px', background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.22)', fontSize: '0.68rem', color: 'var(--lab-text-secondary)' }}>
        <strong style={{ color: '#fbbf24' }}>tutorial_data_reuploading_classifier.ipynb Audit (3 Issues Caught &amp; Fixed):</strong>
        <ul style={{ margin: '4px 0 0 16px', padding: 0, lineHeight: 1.45 }}>
          {DATA_REUPLOADING_NOTEBOOK_AUDITS.map((a, i) => (
            <li key={i}>
              <strong style={{ color: '#e4e4e7' }}>{a.location}:</strong> {a.issue} <span style={{ color: '#34d399' }}>{a.fix}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
