import React, { useState, useEffect, useRef } from 'react';
import {
  trainParityVariationalClassifier,
  trainIrisBinaryMottonenClassifier,
  trainMulticlassMarginClassifier,
  getUciIrisMulticlassData,
  verifyMottonenStatePrep
} from '../../../quantum-engine/labs/variational-classifiers';
import {
  runBackendMulticlassPennyLane,
  runBackendVariationalParity,
  runBackendVariationalIrisBinary
} from '../../../quantum-engine/labs/dataset-registry';
import DataReuploadingPanel from './DataReuploadingPanel';

function ScatterMiniPlot({ title, points, xLabel, yLabel }) {
  const w = 240;
  const h = 185;
  const pad = 26;
  const xs = points.map(p => p.x);
  const ys = points.map(p => p.y);
  const rawMinX = Math.min(...xs);
  const rawMaxX = Math.max(...xs);
  const rawMinY = Math.min(...ys);
  const rawMaxY = Math.max(...ys);
  const padX = (rawMaxX - rawMinX || 0.2) * 0.08;
  const padY = (rawMaxY - rawMinY || 0.2) * 0.08;
  const minX = rawMinX - padX;
  const maxX = rawMaxX + padX;
  const minY = rawMinY - padY;
  const maxY = rawMaxY + padY;
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '8px' }}>
      <div style={{ fontSize: '0.7rem', fontWeight: '600', color: '#f4f4f5', marginBottom: '4px', textAlign: 'center' }}>
        {title}
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <rect x={pad} y={10} width={w - pad - 10} height={h - pad - 10} fill="#0d0f14" stroke="rgba(255,255,255,0.12)" />
        {points.map((pt, i) => {
          const cx = pad + ((pt.x - minX) / spanX) * (w - pad - 16) + 3;
          const cy = h - pad - ((pt.y - minY) / spanY) * (h - pad - 16) - 3;
          const isPos = pt.label === 1;
          return (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={2.8}
              fill={isPos ? '#3b82f6' : '#ef4444'}
              stroke="#000"
              strokeWidth={0.6}
            />
          );
        })}
        <text x={w / 2} y={h - 4} fill="#94a3b8" fontSize="9" textAnchor="middle">{xLabel}</text>
        <text x={10} y={h / 2} fill="#94a3b8" fontSize="9" textAnchor="middle" transform={`rotate(-90 10 ${h / 2})`}>{yLabel}</text>
      </svg>
    </div>
  );
}

function DualAxisTrainingChart({ history, costLabel = 'Cost (Square Loss)' }) {
  if (!history || history.length === 0) return null;
  const w = 520;
  const h = 230;
  const padL = 46;
  const padR = 46;
  const padT = 16;
  const padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxCost = Math.max(0.4, ...history.map(d => d.cost));
  const minAcc = Math.min(30, ...history.map(d => d.testAcc));
  const n = history.length;

  const xPos = (i) => padL + (n <= 1 ? 0 : (i / (n - 1)) * plotW);
  const yCost = (c) => padT + plotH - (c / maxCost) * plotH;
  const yAcc = (a) => padT + plotH - ((a - minAcc) / (100 - minAcc || 1)) * plotH;

  const costPath = history.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yCost(d.cost).toFixed(1)}`).join(' ');
  const accPath = history.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yAcc(d.testAcc).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
      <rect x={padL} y={padT} width={plotW} height={plotH} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
      {[0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
        const y = padT + t * plotH;
        const cLabel = (maxCost * (1 - t)).toFixed(2);
        const aLabel = Math.round(minAcc + (100 - minAcc) * (1 - t));
        return (
          <g key={idx}>
            <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="rgba(255,255,255,0.06)" />
            <text x={padL - 6} y={y + 3} fill="#ef4444" fontSize="9" textAnchor="end" fontFamily="monospace">{cLabel}</text>
            <text x={padL + plotW + 6} y={y + 3} fill="#38bdf8" fontSize="9" textAnchor="start" fontFamily="monospace">{aLabel}%</text>
          </g>
        );
      })}
      <path d={costPath} fill="none" stroke="#ef4444" strokeWidth="2" />
      <path d={accPath} fill="none" stroke="#38bdf8" strokeWidth="2" />
      <text x={14} y={h / 2} fill="#ef4444" fontSize="10" fontWeight="600" textAnchor="middle" transform={`rotate(-90 14 ${h / 2})`}>{costLabel}</text>
      <text x={w - 12} y={h / 2} fill="#38bdf8" fontSize="10" fontWeight="600" textAnchor="middle" transform={`rotate(90 ${w - 12} ${h / 2})`}>Test Acc (%)</text>
      <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="10" textAnchor="middle">Iteration (1 → {history[n - 1]?.iter})</text>
    </svg>
  );
}

export default function VariationalClassifierWorkbench({ externalDataset = null }) {
  const [subMode, setSubMode] = useState('multiclass'); // 'parity' | 'iris_binary' | 'multiclass' | 'reuploading'
  const [layers, setLayers] = useState(6);
  const [iterations, setIterations] = useState(100);
  const batchSize = 16;
  const [margin, setMargin] = useState(0.15);
  const lr = 0.05;

  // Binary Amplitude Classifier interactive preprocessing & dataset controls
  const [irisClassPair, setIrisClassPair] = useState('0v1'); // '0v1' | '1v2' | '0v2'
  const [latentPad, setLatentPad] = useState(0.1);
  const [normDims, setNormDims] = useState([0, 1]);
  const [angleDims, setAngleDims] = useState([0, 3]);
  const [irisSeed, setIrisSeed] = useState(0);
  const [mottonenProbeVec, setMottonenProbeVec] = useState([0.53896774, 0.79503606, 0.27826503, 0.0]);
  const mottonenCheck = React.useMemo(() => verifyMottonenStatePrep(mottonenProbeVec), [mottonenProbeVec]);

  const [parityRes, setParityRes] = useState(() => trainParityVariationalClassifier({ layers: 6, iterations: 100 }));
  const [iris2Res, setIris2Res] = useState(() =>
    trainIrisBinaryMottonenClassifier({ layers: 6, iterations: 100, latentPad: 0.1, classPair: '0v1', normDims: [0, 1], angleDims: [0, 3] })
  );
  const [multiRes, setMultiRes] = useState(() => trainMulticlassMarginClassifier({ layers: 6, iterations: 100, margin: 0.15, batchSize: 16, lr: 0.05 }));

  const [isRunningBackend, setIsRunningBackend] = useState(false);
  const [backendStatus, setBackendStatus] = useState(null);
  const contourCanvasRef = useRef(null);
  const isFirstRenderRef = useRef(true);

  const clampLayers = (v) => Math.max(1, Math.min(8, Math.round(Number(v) || 1)));
  const clampIters = (v) => Math.max(5, Math.min(120, Math.round(Number(v) || 10)));

  const runActiveComputation = React.useCallback((targetMode = subMode) => {
    setBackendStatus(null);
    const L = clampLayers(layers);
    const I = clampIters(iterations);
    const useExternal = externalDataset && Array.isArray(externalDataset.X_raw) && externalDataset.X_raw.length >= 20;
    if (targetMode === 'parity') {
      setParityRes(trainParityVariationalClassifier({ layers: Math.min(6, L), iterations: I }));
    } else if (targetMode === 'iris_binary') {
      setIris2Res(
        trainIrisBinaryMottonenClassifier({
          layers: L,
          iterations: I,
          batchSize: Math.min(12, batchSize),
          lr,
          seed: irisSeed,
          latentPad,
          classPair: irisClassPair,
          normDims,
          angleDims,
          externalX: useExternal ? externalDataset.X_raw : null,
          externalY: useExternal ? externalDataset.y : null
        })
      );
    } else if (targetMode === 'multiclass') {
      setMultiRes(
        trainMulticlassMarginClassifier({
          X: useExternal ? externalDataset.X_raw : null,
          Y: useExternal ? externalDataset.y : null,
          classNames: useExternal ? externalDataset.class_names : null,
          layers: L,
          margin,
          batchSize,
          lr,
          iterations: I
        })
      );
    }
  }, [subMode, layers, iterations, margin, externalDataset, irisClassPair, latentPad, normDims, angleDims, irisSeed]);

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      runActiveComputation(subMode);
    }, 90);
    return () => clearTimeout(timer);
  }, [subMode, layers, iterations, margin, externalDataset, irisClassPair, latentPad, normDims, angleDims, irisSeed, runActiveComputation]);

  const handleRunActive = () => runActiveComputation(subMode);

  const handleRunPythonBackend = async () => {
    setIsRunningBackend(true);
    setBackendStatus(null);
    try {
      if (subMode === 'parity') {
        const res = await runBackendVariationalParity({
          num_layers: Math.min(6, clampLayers(layers)),
          iterations: clampIters(iterations),
          batch_size: 5,
          lr: 0.5,
          seed: 0
        });
        setParityRes(prev => ({
          ...prev,
          numLayers: res.num_layers,
          totalParams: res.total_params,
          history: res.history,
          finalMetrics: res.final_metrics,
          testPredictions: res.test_predictions
        }));
        setBackendStatus(`Executed on ${res.backend} (${res.total_params} params · ${res.runtime_ms} ms)`);
      } else if (subMode === 'iris_binary') {
        const res = await runBackendVariationalIrisBinary({
          num_layers: clampLayers(layers),
          iterations: clampIters(iterations),
          batch_size: 5,
          lr: 0.05,
          latent_pad: latentPad,
          class_pair: irisClassPair,
          seed: irisSeed
        });
        setIris2Res(prev => ({
          ...prev,
          numLayers: res.num_layers,
          totalParams: res.total_params,
          history: res.history,
          finalMetrics: res.final_metrics,
          decisionGrid: res.decision_grid
        }));
        setBackendStatus(
          `Executed on ${res.backend} (${res.total_params} params · Möttönen err ${res.mottonen_probe.max_error.toExponential(1)} · ${res.runtime_ms} ms)`
        );
      } else {
        const useExternal = externalDataset && Array.isArray(externalDataset.X_raw) && externalDataset.X_raw.length >= 15;
        let payloadX = useExternal ? externalDataset.X_raw : null;
        let payloadY = useExternal ? externalDataset.y : null;
        if (!payloadX) {
          const iris = getUciIrisMulticlassData(0.75, 0);
          payloadX = iris.X_orig;
          payloadY = iris.Y;
        }
        const res = await runBackendMulticlassPennyLane({
          X: payloadX,
          Y: payloadY,
          numLayers: clampLayers(layers),
          margin,
          batchSize,
          lr: 0.01,
          iterations: clampIters(iterations)
        });
        setMultiRes(prev => ({
          ...prev,
          history: res.history,
          totalParams: res.total_params,
          numQubits: res.num_qubits,
          numClasses: res.num_classes,
          finalMetrics: res.final_metrics
        }));
        setBackendStatus(`Executed on ${res.backend} (${res.total_params} params)`);
      }
    } catch (err) {
      setBackendStatus(`Backend note: ${err.message} (showing exact in-browser adjoint result)`);
    } finally {
      setIsRunningBackend(false);
    }
  };

  // Draw RdBu contour grid for Binary Iris Mottonen mode (matching PennyLane tutorial)
  useEffect(() => {
    const canvas = contourCanvasRef.current;
    if (!canvas || subMode !== 'iris_binary' || !iris2Res?.decisionGrid) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const { gridRes, min, max, values } = iris2Res.decisionGrid;
    const cw = w / gridRes;
    const ch = h / gridRes;

    ctx.clearRect(0, 0, w, h);

    const rdBuColor = (val) => {
      // val in [-1, 1]: -1 -> dark crimson (#8b1e2b), 0 -> neutral (#f1f5f9), +1 -> deep blue (#2563eb)
      const v = Math.max(-1, Math.min(1, val));
      if (v >= 0) {
        const t = v;
        const r = Math.round(241 - t * (241 - 37));
        const g = Math.round(245 - t * (245 - 99));
        const b = Math.round(249 - t * (249 - 235));
        return `rgb(${r},${g},${b})`;
      }
      const t = -v;
      const r = Math.round(241 - t * (241 - 153));
      const g = Math.round(245 - t * (245 - 27));
      const b = Math.round(249 - t * (249 - 27));
      return `rgb(${r},${g},${b})`;
    };

    for (let r = 0; r < gridRes; r++) {
      for (let c = 0; c < gridRes; c++) {
        const v = values[r][c];
        ctx.fillStyle = rdBuColor(v);
        ctx.fillRect(c * cw, r * ch, cw + 1, ch + 1);
        // Mark exact zero decision boundary f(x) ≈ 0 (dashed black contour)
        const rightDiff = c < gridRes - 1 && values[r][c] * values[r][c + 1] <= 0;
        const downDiff = r < gridRes - 1 && values[r][c] * values[r + 1][c] <= 0;
        if (rightDiff || downDiff) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.fillRect(c * cw + cw * 0.2, r * ch + ch * 0.2, Math.max(2, cw * 0.6), Math.max(2, ch * 0.6));
        }
      }
    }

    // Scatter train (circle) and validation (triangle) points
    const span = max - min || 1;
    iris2Res.preprocessing.original.forEach(pt => {
      const px = ((pt.x - min) / span) * w;
      const py = h - ((pt.y - min) / span) * h;
      ctx.fillStyle = pt.label === 1 ? '#1d4ed8' : '#b91c1c';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      if (pt.split === 'train') {
        ctx.arc(px, py, 4, 0, Math.PI * 2);
      } else {
        ctx.moveTo(px, py - 5);
        ctx.lineTo(px + 4.5, py + 3.5);
        ctx.lineTo(px - 4.5, py + 3.5);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();
    });
  }, [subMode, iris2Res]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Sub-mode Selector + Controls */}
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button
              className={`lab-toggle-btn ${subMode === 'multiclass' ? 'active' : ''}`}
              onClick={() => setSubMode('multiclass')}
            >
              Multiclass Margin Classifier (Iris 3-Class · OvA)
            </button>
            <button
              className={`lab-toggle-btn ${subMode === 'iris_binary' ? 'active' : ''}`}
              onClick={() => setSubMode('iris_binary')}
            >
              Binary Amplitude Classifier (Möttönen Iris + RdBu)
            </button>
            <button
              className={`lab-toggle-btn ${subMode === 'parity' ? 'active' : ''}`}
              onClick={() => setSubMode('parity')}
            >
              BasisState Parity Classifier (4-Qubit)
            </button>
            <button
              className={`lab-toggle-btn ${subMode === 'reuploading' ? 'active' : ''}`}
              onClick={() => setSubMode('reuploading')}
            >
              Data-Reuploading Classifier (1Q/2Q Fidelity)
            </button>
          </div>

          {subMode !== 'reuploading' && (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Layers:
              <input
                type="number"
                min="1"
                max="8"
                value={layers}
                onChange={(e) => setLayers(clampLayers(e.target.value))}
                style={{ width: '44px', marginLeft: '4px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '2px 4px' }}
              />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Iters:
              <input
                type="number"
                min="5"
                max="120"
                step="5"
                value={iterations}
                onChange={(e) => setIterations(clampIters(e.target.value))}
                style={{ width: '52px', marginLeft: '4px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '2px 4px' }}
              />
            </label>
            {subMode === 'multiclass' && (
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                Margin Δ:
                <input
                  type="number"
                  min="0.05"
                  max="0.5"
                  step="0.05"
                  value={margin}
                  onChange={(e) => setMargin(Number(e.target.value))}
                  style={{ width: '52px', marginLeft: '4px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '2px 4px' }}
                />
              </label>
            )}
            <button className="lab-action-btn primary" onClick={handleRunActive} style={{ fontSize: '0.74rem', padding: '6px 12px' }}>
              Train Variational Circuit
            </button>
            <button
              className="lab-action-btn"
              onClick={handleRunPythonBackend}
              disabled={isRunningBackend}
              style={{ fontSize: '0.72rem', padding: '6px 10px', background: 'rgba(16,185,129,0.16)', borderColor: 'rgba(16,185,129,0.4)' }}
              title="Execute on genuine PennyLane default.qubit FastAPI backend"
            >
              {isRunningBackend ? 'Running PennyLane...' : 'Run on PennyLane Backend'}
            </button>
            </div>
          )}
        </div>
        {backendStatus && (
          <div style={{ marginTop: '8px', fontSize: '0.7rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>
            {backendStatus}
          </div>
        )}
      </div>

      {/* MODE 1: MULTICLASS MARGIN CLASSIFIER */}
      {subMode === 'multiclass' && multiRes && (
        <>
          <div className="lab-kpi-grid">
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-muted)' }}>ONE-VS-ALL QNODES</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--lab-cyan)' }}>
                {multiRes.numClasses} Classes · {multiRes.numQubits} Qubits
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>
                AmplitudeEmbedding + Rot/CNOT Ring
              </div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-muted)' }}>TRAINABLE PARAMETERS</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#f4f4f5' }}>
                {multiRes.totalParams} Params
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>
                {multiRes.numClasses} × ({multiRes.numLayers}L × {multiRes.numQubits}Q × 3 + 1 bias)
              </div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-muted)' }}>TRAIN / TEST ACCURACY</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--lab-emerald)' }}>
                {multiRes.finalMetrics.trainAcc}% / {multiRes.finalMetrics.testAcc}%
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>
                Split: {multiRes.trainCount} Train · {multiRes.testCount} Test
              </div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-muted)' }}>MARGIN LOSS (Δ={multiRes.margin})</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--lab-amber)' }}>
                {multiRes.finalMetrics.cost}
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>
                Runtime: {multiRes.runtimeMs}ms (Adjoint Exact)
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: '1.25rem' }}>
            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Cost (Red) &amp; Test Accuracy (Blue) vs. Iteration</span>
                <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)' }}>
                  PennyLane tutorial_multiclass_classification
                </span>
              </div>
              <DualAxisTrainingChart history={multiRes.history} costLabel="Cost (Margin Loss)" />
              <div style={{
                marginTop: '10px',
                padding: '8px 10px',
                background: '#050507',
                borderRadius: '4px',
                border: '1px solid var(--lab-border)',
                fontFamily: 'var(--lab-font-mono)',
                fontSize: '0.66rem',
                color: '#cbd5e1',
                maxHeight: '130px',
                overflowY: 'auto'
              }}>
                <div>First X sample, original  : [{multiRes.firstSampleOriginal.join(', ')}]</div>
                <div>First X sample, normalized: [{multiRes.firstSampleNormalized.join(', ')}]</div>
                <div>Num params: {multiRes.totalParams}</div>
                {multiRes.history.filter((_, idx) => idx === 0 || (idx + 1) % 5 === 0 || idx === multiRes.history.length - 1).map(row => (
                  <div key={row.iter}>
                    Iter: {String(row.iter).padStart(3, ' ')} | Cost: {row.cost.toFixed(6)} | Acc train: {(row.trainAcc / 100).toFixed(6)} | Acc test: {(row.testAcc / 100).toFixed(6)}
                  </div>
                ))}
              </div>
            </div>

            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Test Confusion Matrix &amp; OvA Scores</span>
              </div>
              <table className="lab-table" style={{ marginBottom: '10px' }}>
                <thead>
                  <tr>
                    <th>True \ Pred</th>
                    {multiRes.classLabels.map((c, idx) => <th key={idx}>{c.split(' ')[0]}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {multiRes.confusionMatrix.map((row, rIdx) => (
                    <tr key={rIdx}>
                      <td style={{ fontWeight: '600' }}>{multiRes.classLabels[rIdx]?.split(' ')[0]}</td>
                      {row.map((cnt, cIdx) => (
                        <td key={cIdx} style={{
                          fontFamily: 'var(--lab-font-mono)',
                          color: rIdx === cIdx ? 'var(--lab-emerald)' : cnt > 0 ? 'var(--lab-red)' : 'var(--lab-text-muted)',
                          fontWeight: rIdx === cIdx ? '700' : '400'
                        }}>
                          {cnt}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)', marginBottom: '4px' }}>
                Sample Test Predictions (argmax over C One-vs-All QNode scores):
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '145px', overflowY: 'auto' }}>
                {multiRes.sampleTestPredictions.map((p, i) => (
                  <div key={i} style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.66rem',
                    fontFamily: 'var(--lab-font-mono)',
                    padding: '4px 8px',
                    background: 'var(--lab-bg-subpanel)',
                    borderRadius: '4px'
                  }}>
                    <span>#{p.sampleIndex} [{p.features.join(',')}]</span>
                    <span style={{ color: p.trueClass === p.predClass ? 'var(--lab-emerald)' : 'var(--lab-red)' }}>
                      True:{p.trueClass} Pred:{p.predClass} ({p.ovaScores.join(' / ')})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* MODE 2: BINARY IRIS MOTTONEN + RdBu CONTOUR */}
      {subMode === 'iris_binary' && iris2Res && (
        <>
          <div className="lab-kpi-grid">
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-muted)' }}>MÖTTÖNEN CIRCUIT</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--lab-cyan)' }}>
                {iris2Res.numQubits} Qubits · L={iris2Res.numLayers}
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>
                {iris2Res.totalParams} Trainable Params
              </div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-muted)' }}>TRAIN / VAL ACCURACY</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--lab-emerald)' }}>
                {iris2Res.finalMetrics.trainAcc}% / {iris2Res.finalMetrics.testAcc}%
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>
                Steps Completed: {iris2Res.history.length}
              </div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-muted)' }}>SQUARE LOSS (MSE)</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--lab-amber)' }}>
                {iris2Res.finalMetrics.cost}
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>
                Exact 2-Qubit Adjoint Adam
              </div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-muted)' }}>LATENT EMBEDDING</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#f4f4f5' }}>
                4D → 2Q Amplitudes
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>
                3-Stage Möttönen Cascade
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Live Quantum RdBu Decision Boundary Contour</span>
                <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)' }}>
                  ● Train · ▲ Val · Dark Line: f(x)=0
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', background: '#050507', padding: '10px', borderRadius: '6px' }}>
                <canvas ref={contourCanvasRef} width={340} height={260} style={{ borderRadius: '4px', maxWidth: '100%' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', fontSize: '0.64rem', color: 'var(--lab-text-secondary)', fontFamily: 'var(--lab-font-mono)' }}>
                <span style={{ color: '#ef4444' }}>−1 (Class −1)</span>
                <div style={{ flex: 1, height: '6px', margin: '0 8px', borderRadius: '3px', background: 'linear-gradient(90deg, #991b1b, #f1f5f9, #2563eb)' }} />
                <span style={{ color: '#3b82f6' }}>+1 (Class +1)</span>
              </div>
            </div>

            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Möttönen Amplitude Classifier Metrics</span>
                <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)' }}>
                  Train {iris2Res.finalMetrics.trainAcc}% · Val {iris2Res.finalMetrics.testAcc}%
                </span>
              </div>
              <DualAxisTrainingChart history={iris2Res.history} costLabel="Cost (Square Loss)" />
            </div>
          </div>

          <div className="lab-card" style={{ padding: '10px 14px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <span style={{ fontSize: '0.76rem', fontWeight: '700', color: '#f4f4f5' }}>
                Interactive Möttönen State-Prep Geometry Explorer (Updates Scatter Plots + Quantum Circuit Live)
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Dataset Pair:
                  <select
                    className="lab-select"
                    value={irisClassPair}
                    onChange={(e) => setIrisClassPair(e.target.value)}
                    style={{ marginLeft: '4px', padding: '2px 6px', fontSize: '0.7rem' }}
                  >
                    <option value="0v1">Iris 0 vs 1 (Setosa vs Versicolor)</option>
                    <option value="1v2">Iris 1 vs 2 (Overlapping Non-Linear)</option>
                    <option value="0v2">Iris 0 vs 2 (Setosa vs Virginica)</option>
                  </select>
                </label>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Latent Pad λ: {Number(latentPad).toFixed(2)}
                  <input
                    type="range"
                    min="0.02"
                    max="1.0"
                    step="0.04"
                    value={latentPad}
                    onChange={(e) => setLatentPad(Number(e.target.value))}
                    style={{ marginLeft: '6px', width: '75px' }}
                  />
                </label>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Norm Axis:
                  <select
                    className="lab-select"
                    value={`${normDims[0]}-${normDims[1]}`}
                    onChange={(e) => {
                      const [a, b] = e.target.value.split('-').map(Number);
                      setNormDims([a, b]);
                    }}
                    style={{ marginLeft: '4px', padding: '2px 6px', fontSize: '0.7rem' }}
                  >
                    <option value="0-1">dims (0, 1)</option>
                    <option value="0-2">dims (0, 2 pad)</option>
                    <option value="1-2">dims (1, 2 pad)</option>
                    <option value="0-3">dims (0, 3 pad)</option>
                  </select>
                </label>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Möttönen Angles:
                  <select
                    className="lab-select"
                    value={`${angleDims[0]}-${angleDims[1]}`}
                    onChange={(e) => {
                      const [a, b] = e.target.value.split('-').map(Number);
                      setAngleDims([a, b]);
                    }}
                    style={{ marginLeft: '4px', padding: '2px 6px', fontSize: '0.7rem' }}
                  >
                    <option value="0-3">angles (0, 3)</option>
                    <option value="0-4">angles (0, 4)</option>
                    <option value="1-3">angles (1, 3)</option>
                    <option value="0-1">angles (0, 1)</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="lab-action-btn"
                  onClick={() => setIrisSeed(s => s + 1)}
                  style={{ fontSize: '0.68rem', padding: '3px 8px' }}
                >
                  Reshuffle Split (#{irisSeed})
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
              <ScatterMiniPlot
                title={`1. Original Data (${irisClassPair === '1v2' ? 'Classes 1 vs 2' : irisClassPair === '0v2' ? 'Classes 0 vs 2' : 'Iris Classes 0 vs 1'})`}
                points={iris2Res.preprocessing.original}
                xLabel="x₀ (Scaled Feat 0)"
                yLabel="x₁ (Scaled Feat 1)"
              />
              <ScatterMiniPlot
                title={`2. Padded (λ=${iris2Res.latentPad}) & Normalized (dims ${iris2Res.normDims[0]} & ${iris2Res.normDims[1]})`}
                points={iris2Res.preprocessing.paddedNormalized}
                xLabel={`x_${iris2Res.normDims[0]} / ||x||₂`}
                yLabel={`x_${iris2Res.normDims[1]} / ||x||₂`}
              />
              <ScatterMiniPlot
                title={`3. Möttönen Feature Vectors (angles ${iris2Res.angleDims[0]} & ${iris2Res.angleDims[1]})`}
                points={iris2Res.preprocessing.angleFeatures}
                xLabel={`ang[${iris2Res.angleDims[0]}]`}
                yLabel={`ang[${iris2Res.angleDims[1]}]`}
              />
            </div>

            {/* Möttönen State-Preparation Exactness Verifier (Notebook Cell 306) */}
            <div style={{ marginTop: '12px', padding: '10px 12px', background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: '0.7rem' }}>
                <strong style={{ color: 'var(--lab-cyan)' }}>Möttönen State-Prep Circuit Check (Cell 306):</strong>{' '}
                <span style={{ color: 'var(--lab-text-secondary)' }}>Edit 4D positive vector x → verifies RY+CNOT+X cascade prepares |ψ⟩ = x/‖x‖₂</span>
              </div>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                {mottonenProbeVec.map((val, idx) => (
                  <input
                    key={idx}
                    type="number"
                    step="0.05"
                    min="0"
                    max="2"
                    value={val}
                    onChange={(e) => {
                      const next = [...mottonenProbeVec];
                      next[idx] = Math.max(0, Number(e.target.value) || 0);
                      setMottonenProbeVec(next);
                    }}
                    style={{ width: '74px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '3px 5px', fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)' }}
                  />
                ))}
              </div>
              <div style={{ width: '100%', fontFamily: 'var(--lab-font-mono)', fontSize: '0.67rem', color: '#cbd5e1', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
                <div>Target x/‖x‖: [{mottonenCheck.targetNorm.join(', ')}]</div>
                <div>Angles [β₂,±β₁/2,±β₀/2]: [{mottonenCheck.angles.join(', ')}]</div>
                <div style={{ color: 'var(--lab-emerald)' }}>Prepared |ψ⟩: [{mottonenCheck.preparedAmps.join(', ')}] (err {mottonenCheck.maxError})</div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* MODE 3: 4-QUBIT PARITY BASISSTATE CLASSIFIER */}
      {subMode === 'parity' && parityRes && (
        <>
          <div className="lab-kpi-grid">
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-muted)' }}>BASISSTATE PARITY</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--lab-cyan)' }}>
                {parityRes.numQubits} Qubits · L={parityRes.numLayers}
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>
                {parityRes.totalParams} Trainable Params
              </div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-muted)' }}>TRAIN / TEST ACCURACY</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--lab-emerald)' }}>
                {parityRes.finalMetrics.trainAcc}% / {parityRes.finalMetrics.testAcc}%
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>
                Iterations: {parityRes.history.length}
              </div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-muted)' }}>SQUARE LOSS (MSE)</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--lab-amber)' }}>
                {parityRes.finalMetrics.cost}
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>
                Nesterov Momentum Exact
              </div>
            </div>
            <div className="lab-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-muted)' }}>ENCODING</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#f4f4f5' }}>
                |x₀x₁x₂x₃⟩
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>
                Rot + CNOT Ring Layer
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '1.25rem' }}>
          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">4-Bit Parity BasisState Learning Curve</span>
              <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)' }}>
                Train {parityRes.finalMetrics.trainAcc}% · Unseen Test {parityRes.finalMetrics.testAcc}%
              </span>
            </div>
            <DualAxisTrainingChart history={parityRes.history} costLabel="Cost (Square Loss)" />
          </div>

          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">Unseen Parity Test Set Generalization</span>
              <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)' }}>{parityRes.totalParams} Params</span>
            </div>
            <table className="lab-table">
              <thead>
                <tr>
                  <th>Bitstring x</th>
                  <th>True y</th>
                  <th>Raw ⟨Z₀⟩+b</th>
                  <th>Pred</th>
                </tr>
              </thead>
              <tbody>
                {parityRes.testPredictions.map((row, idx) => (
                  <tr key={idx}>
                    <td style={{ fontFamily: 'var(--lab-font-mono)' }}>|{row.bits.join('')}⟩</td>
                    <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{row.label}</td>
                    <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{row.raw}</td>
                    <td style={{ fontFamily: 'var(--lab-font-mono)', color: row.pred === row.label ? 'var(--lab-emerald)' : 'var(--lab-red)', fontWeight: '700' }}>
                      {row.pred} {row.pred === row.label ? '✓' : '✗'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </div>
        </>
      )}

      {/* MODE 4: DATA-REUPLOADING UNIVERSAL CLASSIFIER (PEREZ-SALINAS) */}
      {subMode === 'reuploading' && (
        <DataReuploadingPanel />
      )}
    </div>
  );
}
