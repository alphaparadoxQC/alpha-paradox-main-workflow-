import React, { useState, useRef, useEffect } from 'react';
import {
  LOW_DEPTH_IMAGE_PRESETS,
  getLowDepthPresetImage,
  compileLowDepthFrqiCircuit,
  executeExternalLowDepthSample,
  resizeMatrixTo32x32,
  FRQI_NUM_QUBITS,
  FRQI_IMAGE_DIM
} from '../../../quantum-engine/labs/low-depth-frqi-engine';
import { fetchQmlDatasetFromSource } from '../../../quantum-engine/labs/dataset-registry';

function GrayscaleGridCanvas({ matrix, size = 210, palette = 'grayscale', interactive = false, onPaint = null }) {
  const canvasRef = useRef(null);
  const paintingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !matrix || !matrix.length) return;
    const ctx = canvas.getContext('2d');
    const N = matrix.length;
    const cell = canvas.width / N;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const val = Math.max(0, Math.min(1, matrix[r]?.[c] ?? 0));
        if (palette === 'error') {
          const rCol = Math.round(val * 245);
          const gCol = Math.round(val * 70);
          ctx.fillStyle = `rgb(${rCol},${gCol},25)`;
        } else if (palette === 'cyan') {
          const gCol = Math.round(val * 225);
          const bCol = Math.round(val * 255);
          ctx.fillStyle = `rgb(${Math.round(val * 40)},${gCol},${bCol})`;
        } else {
          const v = Math.round(val * 255);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
        }
        ctx.fillRect(c * cell, r * cell, cell + 0.6, cell + 0.6);
      }
    }
  }, [matrix, palette]);

  const paintAtEvent = (e) => {
    if (!interactive || !onPaint) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * FRQI_IMAGE_DIM);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * FRQI_IMAGE_DIM);
    if (x >= 0 && x < FRQI_IMAGE_DIM && y >= 0 && y < FRQI_IMAGE_DIM) {
      onPaint(y, x);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      width={224}
      height={224}
      onMouseDown={(e) => {
        if (!interactive) return;
        paintingRef.current = true;
        paintAtEvent(e);
      }}
      onMouseMove={(e) => {
        if (interactive && paintingRef.current) paintAtEvent(e);
      }}
      onMouseUp={() => { paintingRef.current = false; }}
      onMouseLeave={() => { paintingRef.current = false; }}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '6px',
        border: '1px solid var(--lab-border)',
        background: '#050507',
        cursor: interactive ? 'crosshair' : 'default',
        imageRendering: 'pixelated',
        display: 'block'
      }}
    />
  );
}

export default function LowDepthFrqiWorkbench() {
  const [presetId, setPresetId] = useState('digit_3');
  const [customImage, setCustomImage] = useState(() => getLowDepthPresetImage('digit_3'));
  const [depth, setDepth] = useState(4);
  const [iterations, setIterations] = useState(35);

  const [compileResult, setCompileResult] = useState(() =>
    compileLowDepthFrqiCircuit({ presetId: 'digit_3', depth: 4, iterations: 35 })
  );

  // Optional live backend low-depth dataset sample execution
  const [backendStatus, setBackendStatus] = useState(null);
  const [isLoadingBackend, setIsLoadingBackend] = useState(false);
  const [backendPayload, setBackendPayload] = useState(null);
  const [sampleIdx, setSampleIdx] = useState(0);
  const [externalExec, setExternalExec] = useState(null);

  const fileInputRef = useRef(null);
  const firstMountRef = useRef(true);

  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      setCompileResult(
        compileLowDepthFrqiCircuit({
          presetId,
          customImage,
          depth,
          iterations
        })
      );
    }, 180);
    return () => clearTimeout(timer);
  }, [depth, iterations, presetId, customImage]);

  const handleSelectPreset = (id) => {
    setPresetId(id);
    const img = getLowDepthPresetImage(id);
    setCustomImage(img);
    setExternalExec(null);
    setCompileResult(compileLowDepthFrqiCircuit({ presetId: id, customImage: img, depth, iterations }));
  };

  const handlePaintPixel = (row, col) => {
    setCustomImage(prev => {
      const next = prev.map(r => [...r]);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const rr = row + dr;
          const cc = col + dc;
          if (rr >= 0 && rr < FRQI_IMAGE_DIM && cc >= 0 && cc < FRQI_IMAGE_DIM) {
            const dist = Math.hypot(dr, dc);
            next[rr][cc] = Math.min(1, Math.max(next[rr][cc], dist === 0 ? 1.0 : 0.65));
          }
        }
      }
      return next;
    });
  };

  const handleClearCanvas = () => {
    const empty = Array.from({ length: FRQI_IMAGE_DIM }, () => new Array(FRQI_IMAGE_DIM).fill(0));
    setCustomImage(empty);
  };

  const handleCompile = (overrideDepth = depth) => {
    setExternalExec(null);
    setCompileResult(
      compileLowDepthFrqiCircuit({
        presetId,
        customImage,
        depth: overrideDepth,
        iterations
      })
    );
  };

  const handleUploadImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const off = document.createElement('canvas');
        off.width = FRQI_IMAGE_DIM;
        off.height = FRQI_IMAGE_DIM;
        const ctx = off.getContext('2d');
        ctx.drawImage(img, 0, 0, FRQI_IMAGE_DIM, FRQI_IMAGE_DIM);
        const { data } = ctx.getImageData(0, 0, FRQI_IMAGE_DIM, FRQI_IMAGE_DIM);
        const mat = [];
        for (let r = 0; r < FRQI_IMAGE_DIM; r++) {
          const row = [];
          for (let c = 0; c < FRQI_IMAGE_DIM; c++) {
            const idx = (r * FRQI_IMAGE_DIM + c) * 4;
            const lum = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
            row.push(Number(lum.toFixed(4)));
          }
          mat.push(row);
        }
        const scaled = resizeMatrixTo32x32(mat);
        setCustomImage(scaled);
        setExternalExec(null);
        setCompileResult(compileLowDepthFrqiCircuit({ customImage: scaled, depth, iterations }));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleFetchPennyLaneLowDepth = async (datasetId = 'low-depth-mnist') => {
    setIsLoadingBackend(true);
    setBackendStatus(null);
    try {
      const ds = await fetchQmlDatasetFromSource({
        source: 'low_depth_images',
        datasetId,
        maxSamples: 12,
        circuitDepth: depth >= 8 ? 8 : 4
      });
      setBackendPayload(ds);
      setSampleIdx(0);
      const exec = executeExternalLowDepthSample(
        ds.circuit_layout,
        ds.X_raw[0],
        `${datasetId} · ${ds.class_names?.[ds.y?.[0]] ?? 'Label ' + ds.y?.[0]}`
      );
      setExternalExec(exec);
      setBackendStatus(
        `Loaded ${ds.sample_count} real ${datasetId} circuits (d=${ds.depth_used}, ${ds.total_gate_count} gates) & decoded Sample #0 on ${exec.numQubits} qubits in ${exec.runtimeMs} ms`
      );
    } catch (err) {
      setBackendStatus(`Backend note: ${err.message} — using live browser 11Q Adjoint FRQI compiler.`);
    } finally {
      setIsLoadingBackend(false);
    }
  };

  const handleRunBackendSample = (idx) => {
    if (!backendPayload) return;
    const clamped = Math.max(0, Math.min(backendPayload.X_raw.length - 1, idx));
    setSampleIdx(clamped);
    const exec = executeExternalLowDepthSample(
      backendPayload.circuit_layout,
      backendPayload.X_raw[clamped],
      `${backendPayload.dataset_id} · ${backendPayload.class_names?.[backendPayload.y?.[clamped]] ?? 'Label ' + backendPayload.y?.[clamped]}`
    );
    setExternalExec(exec);
  };

  // Compute pixel absolute error matrix |target - decoded|
  const errorMatrix = compileResult.targetImage.map((row, r) =>
    row.map((v, c) => Math.min(1, Math.abs(v - (compileResult.decodedImage[r]?.[c] ?? 0)) * 2.0))
  );

  const hist = compileResult.history || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Top Controls Card */}
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div>
            <div style={{ fontSize: '0.84rem', fontWeight: '600', color: '#f4f4f5' }}>
              PennyLane 11-Qubit Low-Depth Image Circuits (Hierarchical FRQI · 2¹¹ = 2,048 Amplitudes)
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', marginTop: '2px' }}>
              Encodes 32×32 pixels into quadtree address qubits (q₁..q₁₀) + color qubit (q₀), compiles shallow RY+CNOT brickwork circuits, and decodes via inverse FRQI arccos(2¹⁰(P₀−P₁))/π.
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <select
              value={presetId}
              onChange={(e) => handleSelectPreset(e.target.value)}
              style={{ background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '4px 8px', fontSize: '0.72rem' }}
            >
              {LOW_DEPTH_IMAGE_PRESETS.map(p => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>

            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Depth d:
              <select
                value={depth}
                onChange={(e) => {
                  const nextD = Number(e.target.value);
                  setDepth(nextD);
                  handleCompile(nextD);
                }}
                style={{ marginLeft: '4px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '4px 6px', fontSize: '0.72rem' }}
              >
                <option value={2}>d = 2 (Ultra-Shallow)</option>
                <option value={4}>d = 4 (PennyLane d4)</option>
                <option value={8}>d = 8 (PennyLane d8)</option>
              </select>
            </label>

            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Steps:
              <input
                type="number"
                min="10"
                max="60"
                step="5"
                value={iterations}
                onChange={(e) => setIterations(Math.max(10, Math.min(60, Number(e.target.value))))}
                style={{ width: '48px', marginLeft: '4px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '3px 4px', fontSize: '0.72rem' }}
              />
            </label>

            <button className="lab-action-btn primary" onClick={() => handleCompile(depth)} style={{ fontSize: '0.74rem', padding: '6px 12px' }}>
              Compile 11Q FRQI Circuit
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadImage}
              style={{ display: 'none' }}
            />
            <button
              className="lab-action-btn"
              onClick={() => fileInputRef.current?.click()}
              style={{ fontSize: '0.72rem', padding: '5px 10px' }}
            >
              Upload Image
            </button>

            <button
              className="lab-action-btn"
              onClick={() => handleFetchPennyLaneLowDepth('low-depth-mnist')}
              disabled={isLoadingBackend}
              style={{ fontSize: '0.72rem', padding: '5px 10px' }}
              title="Fetch real qml.data.load('low-depth-mnist') circuit_layout & params from FastAPI backend"
            >
              {isLoadingBackend ? 'Fetching qml.data...' : 'Load PennyLane low-depth-mnist'}
            </button>
          </div>
        </div>

        {backendStatus && (
          <div style={{ marginTop: '8px', fontSize: '0.68rem', color: backendPayload ? 'var(--lab-emerald)' : 'var(--lab-amber)', background: 'rgba(255,255,255,0.03)', padding: '6px 10px', borderRadius: '4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <span>{backendStatus}</span>
            {backendPayload && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>Sample #{sampleIdx}:</span>
                <input
                  type="range"
                  min="0"
                  max={Math.max(0, (backendPayload.X_raw?.length || 1) - 1)}
                  value={sampleIdx}
                  onChange={(e) => handleRunBackendSample(Number(e.target.value))}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* KPI Metrics Row */}
      <div className="lab-kpi-grid">
        <div className="lab-card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Quantum State Fidelity</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-emerald)', fontFamily: 'monospace' }}>
            {(compileResult.finalFidelity * 100).toFixed(2)}%
          </div>
          <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>Exact Round-Trip MSE: {compileResult.exactRoundTripMse}</div>
        </div>
        <div className="lab-card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Decoded Image PSNR</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-cyan)', fontFamily: 'monospace' }}>
            {compileResult.metrics.psnrDb} dB
          </div>
          <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>Pixel MSE: {compileResult.metrics.mse}</div>
        </div>
        <div className="lab-card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>11-Qubit Gate Count</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '700', color: '#f4f4f5', fontFamily: 'monospace' }}>
            {compileResult.ryGateCount} RY · {compileResult.cnotGateCount} CX
          </div>
          <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>Depth d = {compileResult.depth} ({FRQI_NUM_QUBITS} wires)</div>
        </div>
        <div className="lab-card" style={{ padding: '10px 14px' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Adjoint Compiler Speed</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-amber)', fontFamily: 'monospace' }}>
            {compileResult.runtimeMs} ms
          </div>
          <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>2,048-amp exact statevector</div>
        </div>
      </div>

      {/* Side-by-side Image Reconstruction Showcase */}
      <div className="lab-card">
        <div className="lab-card-header">
          <span className="lab-card-title">11-Qubit Hierarchical FRQI Encoding → Shallow Circuit Execution → Pixel Decoding</span>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span style={{ fontSize: '0.66rem', color: 'var(--lab-text-muted)' }}>Click or drag on Left Canvas to draw your own digit!</span>
            <button className="lab-action-btn" onClick={handleClearCanvas} style={{ fontSize: '0.66rem', padding: '2px 8px' }}>
              Clear Drawing
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: externalExec ? 'repeat(4, minmax(0, 1fr))' : 'repeat(3, minmax(0, 1fr))', gap: '1rem', justifyItems: 'center', marginTop: '8px' }}>
          <div style={{ textAlign: 'center' }}>
            <GrayscaleGridCanvas matrix={customImage} size={200} interactive onPaint={handlePaintPixel} />
            <div style={{ fontSize: '0.72rem', fontWeight: '600', color: '#f4f4f5', marginTop: '6px' }}>1. Target 32×32 Image</div>
            <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)' }}>Paintable · Encoded on q₁..q₁₀ + q₀</div>
          </div>

          <div style={{ textAlign: 'center' }}>
            <GrayscaleGridCanvas matrix={compileResult.decodedImage} size={200} palette="cyan" />
            <div style={{ fontSize: '0.72rem', fontWeight: '600', color: 'var(--lab-cyan)', marginTop: '6px' }}>
              2. Decoded FRQI Circuit (d={compileResult.depth})
            </div>
            <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)' }}>
              Fidelity: {(compileResult.finalFidelity * 100).toFixed(2)}% · {compileResult.totalGateCount} gates
            </div>
          </div>

          <div style={{ textAlign: 'center' }}>
            <GrayscaleGridCanvas matrix={errorMatrix} size={200} palette="error" />
            <div style={{ fontSize: '0.72rem', fontWeight: '600', color: '#f97316', marginTop: '6px' }}>3. Residual Error |I − Î| (×2)</div>
            <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)' }}>
              MSE {compileResult.metrics.mse} · MAE {compileResult.metrics.mae}
            </div>
          </div>

          {externalExec && (
            <div style={{ textAlign: 'center' }}>
              <GrayscaleGridCanvas matrix={externalExec.decodedImage} size={200} palette="cyan" />
              <div style={{ fontSize: '0.72rem', fontWeight: '600', color: 'var(--lab-emerald)', marginTop: '6px' }}>
                4. qml.data PennyLane Sample
              </div>
              <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)' }}>
                {externalExec.labelName} ({externalExec.ryGateCount} RY)
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Grid: Adjoint Fidelity Optimization Curve & Circuit Gate Tape Inspector */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Reverse-Mode Adjoint FRQI Compilation Curve</span>
            <span style={{ fontSize: '0.66rem', color: 'var(--lab-emerald)', fontFamily: 'monospace' }}>F(θ) = |⟨ψ_FRQI | ψ(θ)⟩|²</span>
          </div>
          {hist.length > 0 && (() => {
            const w = 420;
            const h = 190;
            const padL = 42;
            const padR = 16;
            const padT = 14;
            const padB = 26;
            const pw = w - padL - padR;
            const ph = h - padT - padB;
            const xAt = (i) => padL + (hist.length <= 1 ? 0 : (i / (hist.length - 1)) * pw);
            const yF = (f) => padT + ph - f * ph;
            const fidPath = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yF(d.fidelity).toFixed(1)}`).join(' ');
            const lossPath = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yF(d.loss).toFixed(1)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={padL} y={padT} width={pw} height={ph} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                {[0, 0.25, 0.5, 0.75, 1].map((t, k) => {
                  const y = padT + t * ph;
                  return (
                    <g key={k}>
                      <line x1={padL} y1={y} x2={padL + pw} y2={y} stroke="rgba(255,255,255,0.06)" />
                      <text x={padL - 4} y={y + 3} fill="#94a3b8" fontSize="8" textAnchor="end" fontFamily="monospace">{(1 - t).toFixed(2)}</text>
                    </g>
                  );
                })}
                <path d={fidPath} fill="none" stroke="#10b981" strokeWidth="2.2" />
                <path d={lossPath} fill="none" stroke="#ef4444" strokeWidth="1.5" strokeDasharray="4,3" />
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">Adjoint Iteration (1 → {hist[hist.length - 1].iter})</text>
              </svg>
            );
          })()}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '20px', fontSize: '0.66rem', marginTop: '6px' }}>
            <span style={{ color: '#10b981' }}>— FRQI State Fidelity</span>
            <span style={{ color: '#ef4444' }}>- - Infidelity Loss (1 - F)</span>
          </div>
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Circuit Layout Tape (PennyLane circuit_layout_d{compileResult.depth})</span>
            <span style={{ fontSize: '0.66rem', color: 'var(--lab-cyan)', fontFamily: 'monospace' }}>
              First {compileResult.circuitLayoutPreview.length} of {compileResult.totalGateCount} ops
            </span>
          </div>
          <div style={{ maxHeight: '195px', overflowY: 'auto', fontFamily: 'monospace', fontSize: '0.68rem', background: '#070709', padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--lab-border)', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '4px 8px' }}>
            {compileResult.circuitLayoutPreview.map(([gate, wires], idx) => (
              <div key={idx} style={{ color: gate === 'CNOT' ? '#f59e0b' : '#38bdf8' }}>
                {idx}. {gate}({Array.isArray(wires) ? wires.join(',') : wires})
              </div>
            ))}
          </div>
          <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)', marginTop: '8px' }}>
            Hierarchical quadtree wire mapping pairs adjacent (rₖ, cₖ) scale bits on neighboring wires so linear CNOT chains capture 2D spatial correlations with O(d·N) gates instead of O(2ⁿ) multi-controlled rotations.
          </div>
        </div>
      </div>
    </div>
  );
}
