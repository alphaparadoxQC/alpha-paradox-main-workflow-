import React, { useState, useRef, useEffect } from 'react';
import {
  LOW_DEPTH_IMAGE_PRESETS,
  LOW_DEPTH_RGB_PRESETS,
  LOW_DEPTH_ARCHITECTURES,
  getLowDepthPresetImage,
  getLowDepthRgbPreset,
  compileLowDepthFrqiCircuit,
  compileLowDepthMcrqiCircuit,
  runLowDepthFidelityDistribution,
  trainLowDepthSo4VqcClassifier,
  executeExternalLowDepthSample,
  resizeMatrixTo32x32,
  FRQI_IMAGE_DIM,
  MCRQI_IMAGE_DIM
} from '../../../quantum-engine/labs/low-depth-frqi-engine';
import {
  fetchQmlDatasetFromSource,
  runBackendLowDepthReconstruct,
  runBackendLowDepthSo4Vqc
} from '../../../quantum-engine/labs/dataset-registry';
import CustomArtifactEvalStrip from '../common/CustomArtifactEvalStrip';

function GrayscaleGridCanvas({ matrix, size = 200, palette = 'grayscale', interactive = false, onPaint = null }) {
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
          ctx.fillStyle = `rgb(${Math.round(val * 245)},${Math.round(val * 70)},25)`;
        } else if (palette === 'cyan') {
          ctx.fillStyle = `rgb(${Math.round(val * 40)},${Math.round(val * 225)},${Math.round(val * 255)})`;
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
        display: 'block',
        margin: '0 auto'
      }}
    />
  );
}

function RgbGridCanvas({ rgbMatrix, size = 190, channelFilter = 'all' }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !rgbMatrix || !rgbMatrix.length) return;
    const ctx = canvas.getContext('2d');
    const N = rgbMatrix.length;
    const cell = canvas.width / N;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const px = rgbMatrix[r]?.[c] || [0, 0, 0];
        const R = Math.round(Math.max(0, Math.min(1, px[0] ?? 0)) * 255);
        const G = Math.round(Math.max(0, Math.min(1, px[1] ?? 0)) * 255);
        const B = Math.round(Math.max(0, Math.min(1, px[2] ?? 0)) * 255);
        if (channelFilter === 'r') ctx.fillStyle = `rgb(${R},0,0)`;
        else if (channelFilter === 'g') ctx.fillStyle = `rgb(0,${G},0)`;
        else if (channelFilter === 'b') ctx.fillStyle = `rgb(0,0,${B})`;
        else ctx.fillStyle = `rgb(${R},${G},${B})`;
        ctx.fillRect(c * cell, r * cell, cell + 0.6, cell + 0.6);
      }
    }
  }, [rgbMatrix, channelFilter]);

  return (
    <canvas
      ref={canvasRef}
      width={192}
      height={192}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '6px',
        border: '1px solid var(--lab-border)',
        background: '#050507',
        imageRendering: 'pixelated',
        display: 'block',
        margin: '0 auto'
      }}
    />
  );
}

export default function LowDepthFrqiWorkbench() {
  const [subTab, setSubTab] = useState('frqi'); // 'frqi' | 'mcrqi' | 'histogram' | 'vqc'

  // ── Shared MPS Circuit Parameters ──
  const [architecture, setArchitecture] = useState('center_sequential');
  const [depth, setDepth] = useState(4);
  const [iterations, setIterations] = useState(35);

  // ── Tab 1: Grayscale FRQI (11Q · 32x32) ──
  const [presetId, setPresetId] = useState('digit_3');
  const [customImage, setCustomImage] = useState(() => getLowDepthPresetImage('digit_3'));
  const [compileResult, setCompileResult] = useState(() =>
    compileLowDepthFrqiCircuit({ presetId: 'digit_3', depth: 4, architecture: 'center_sequential', iterations: 35 })
  );
  const [pyFrqiRes, setPyFrqiRes] = useState(null);

  // PennyLane qml.data loader
  const [selectedExternalDataset, setSelectedExternalDataset] = useState('low-depth-mnist');
  const [backendStatus, setBackendStatus] = useState(null);
  const [isLoadingBackend, setIsLoadingBackend] = useState(false);
  const [backendPayload, setBackendPayload] = useState(null);
  const [sampleIdx, setSampleIdx] = useState(0);
  const [externalExec, setExternalExec] = useState(null);

  // ── Tab 2: RGB MCRQI (11Q · 16x16x3) ──
  const [rgbPresetId, setRgbPresetId] = useState('cifar_ship');
  const [customRgb, setCustomRgb] = useState(() => getLowDepthRgbPreset('cifar_ship'));
  const [mcrqiResult, setMcrqiResult] = useState(() =>
    compileLowDepthMcrqiCircuit({ presetId: 'cifar_ship', depth: 4, architecture: 'center_sequential', iterations: 35 })
  );
  const [pyMcrqiRes, setPyMcrqiRes] = useState(null);

  // ── Tab 3: Fidelity Distribution (Digit 0 vs 1) ──
  const [histSamples, setHistSamples] = useState(8);
  const [histResult, setHistResult] = useState(null);

  // ── Tab 4: 11-Qubit SO(4) VQC Classifier ──
  const [vqcDigitPair, setVqcDigitPair] = useState('0_1');
  const [vqcPrepDepth, setVqcPrepDepth] = useState(0);
  const [vqcDepth, setVqcDepth] = useState(3);
  const [vqcEpochs, setVqcEpochs] = useState(14);
  const [vqcLossMode, setVqcLossMode] = useState('log_probs');
  const [vqcResult, setVqcResult] = useState(null);
  const [pyVqcRes, setPyVqcRes] = useState(null);

  // Python verification state
  const [pyLoading, setPyLoading] = useState(false);
  const [pyError, setPyError] = useState(null);

  const fileInputRef = useRef(null);
  const rgbInputRef = useRef(null);
  const paintTimerRef = useRef(null);

  const runFrqiCompile = (img = customImage, d = depth, arch = architecture, iters = iterations, pId = presetId) => {
    setCompileResult(
      compileLowDepthFrqiCircuit({
        presetId: pId,
        customImage: img,
        depth: d,
        architecture: arch,
        iterations: iters
      })
    );
  };

  const runMcrqiCompile = (rgb = customRgb, d = depth, arch = architecture, iters = iterations, pId = rgbPresetId) => {
    setMcrqiResult(
      compileLowDepthMcrqiCircuit({
        presetId: pId,
        customRgbImage: rgb,
        depth: d,
        architecture: arch,
        iterations: iters
      })
    );
  };

  const switchSubTab = (nextTab) => {
    setSubTab(nextTab);
    if (nextTab === 'histogram' && !histResult) {
      setHistResult(runLowDepthFidelityDistribution({ depth, architecture, samplesPerClass: histSamples, iterations: 24 }));
    } else if (nextTab === 'vqc' && !vqcResult) {
      setVqcResult(
        trainLowDepthSo4VqcClassifier({
          digitPair: vqcDigitPair,
          prepDepth: vqcPrepDepth,
          prepArchitecture: architecture,
          vqcDepth,
          epochs: vqcEpochs,
          batchSize: 8,
          samplesPerClass: 15,
          lr: 0.08,
          lossMode: vqcLossMode,
          seed: 0
        })
      );
    }
  };

  const handleSelectPreset = (id) => {
    setPresetId(id);
    const img = getLowDepthPresetImage(id);
    setCustomImage(img);
    setExternalExec(null);
    setPyFrqiRes(null);
    runFrqiCompile(img, depth, architecture, iterations, id);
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
      clearTimeout(paintTimerRef.current);
      paintTimerRef.current = setTimeout(() => runFrqiCompile(next, depth, architecture, iterations, presetId), 160);
      return next;
    });
  };

  const handleClearCanvas = () => {
    const empty = Array.from({ length: FRQI_IMAGE_DIM }, () => new Array(FRQI_IMAGE_DIM).fill(0));
    setCustomImage(empty);
    runFrqiCompile(empty, depth, architecture, iterations, presetId);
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
        const scaled = resizeMatrixTo32x32(mat, FRQI_IMAGE_DIM);
        setCustomImage(scaled);
        setExternalExec(null);
        setPyFrqiRes(null);
        runFrqiCompile(scaled, depth, architecture, iterations, presetId);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleUploadRgbImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const off = document.createElement('canvas');
        off.width = MCRQI_IMAGE_DIM;
        off.height = MCRQI_IMAGE_DIM;
        const ctx = off.getContext('2d');
        ctx.drawImage(img, 0, 0, MCRQI_IMAGE_DIM, MCRQI_IMAGE_DIM);
        const { data } = ctx.getImageData(0, 0, MCRQI_IMAGE_DIM, MCRQI_IMAGE_DIM);
        const rgb = [];
        for (let r = 0; r < MCRQI_IMAGE_DIM; r++) {
          const row = [];
          for (let c = 0; c < MCRQI_IMAGE_DIM; c++) {
            const idx = (r * MCRQI_IMAGE_DIM + c) * 4;
            row.push([
              Number((data[idx] / 255).toFixed(4)),
              Number((data[idx + 1] / 255).toFixed(4)),
              Number((data[idx + 2] / 255).toFixed(4))
            ]);
          }
          rgb.push(row);
        }
        setCustomRgb(rgb);
        setPyMcrqiRes(null);
        runMcrqiCompile(rgb, depth, architecture, iterations, rgbPresetId);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleFetchPennyLaneLowDepth = async (datasetId = selectedExternalDataset) => {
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
        `${datasetId} · ${ds.class_names?.[ds.y?.[0]] ?? 'Label ' + ds.y?.[0]}`,
        datasetId
      );
      setExternalExec(exec);
      const fidNote = ds.fidelities?.[0] !== undefined ? ` · F=${Number(ds.fidelities[0]).toFixed(4)}` : '';
      setBackendStatus(
        `Loaded ${ds.sample_count} real ${datasetId} circuits (d=${ds.depth_used}, ${ds.total_gate_count} gates) & decoded Sample #0${fidNote} on ${exec.numQubits} qubits in ${exec.runtimeMs} ms`
      );
    } catch (err) {
      setBackendStatus(`Backend note: ${err.message} — using live browser 11Q Adjoint FRQI/MCRQI compiler.`);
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
      `${backendPayload.dataset_id} · ${backendPayload.class_names?.[backendPayload.y?.[clamped]] ?? 'Label ' + backendPayload.y?.[clamped]}`,
      backendPayload.dataset_id
    );
    setExternalExec(exec);
  };

  const handleVerifyPythonReconstruct = async (mode) => {
    setPyLoading(true);
    setPyError(null);
    try {
      const out = await runBackendLowDepthReconstruct({
        mode,
        preset_id: mode === 'mcrqi' ? rgbPresetId : presetId,
        architecture,
        depth,
        iterations: Math.min(40, iterations),
        include_histogram: mode === 'frqi',
        hist_samples_per_class: 6,
        image: mode === 'mcrqi' ? customRgb : customImage
      });
      if (mode === 'mcrqi') setPyMcrqiRes(out);
      else setPyFrqiRes(out);
    } catch (e) {
      setPyError(e.message);
    } finally {
      setPyLoading(false);
    }
  };

  const handleVerifyPythonVqc = async () => {
    setPyLoading(true);
    setPyError(null);
    try {
      const [dA, dB] = vqcDigitPair === '0_7' ? [0, 7] : vqcDigitPair === '3_8' ? [3, 8] : [0, 1];
      const out = await runBackendLowDepthSo4Vqc({
        digit_a: dA,
        digit_b: dB,
        prep_depth: vqcPrepDepth,
        prep_architecture: architecture,
        vqc_depth: vqcDepth,
        epochs: vqcEpochs,
        batch_size: 8,
        samples_per_class: 15,
        lr: 0.08,
        loss_mode: vqcLossMode,
        seed: 0
      });
      setPyVqcRes(out);
    } catch (e) {
      setPyError(e.message);
    } finally {
      setPyLoading(false);
    }
  };

  const errorMatrix = compileResult.targetImage.map((row, r) =>
    row.map((v, c) => Math.min(1, Math.abs(v - (compileResult.decodedImage[r]?.[c] ?? 0)) * 2.0))
  );
  const hist = compileResult.history || [];

  const activeVqcHistory = pyVqcRes?.history
    ? pyVqcRes.history.map(h => ({
        epoch: h.epoch,
        trainLoss: h.train_loss,
        valLoss: h.val_loss,
        trainAcc: h.train_acc,
        valAcc: h.val_acc
      }))
    : (vqcResult?.history || []);
  const activeVqcFinal = activeVqcHistory[activeVqcHistory.length - 1] || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <CustomArtifactEvalStrip tier="btech" topic="vision" label="Evaluate Uploaded Images (QCNN / FRQI Batch)" />
      {/* Sub-navigation across all 4 sections of low_depth_circuits_mnist.ipynb */}
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div>
            <div style={{ fontSize: '0.84rem', fontWeight: '600', color: '#f4f4f5' }}>
              Low-Depth Quantum Image Circuits (FRQI · MCRQI · Mixed-Canonical MPS · SO(4) VQC)
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', marginTop: '2px' }}>
              Implements "Typical Machine Learning Datasets as Low-Depth Quantum Circuits" (2025): O(χ²n) MPS compression vs O(4ⁿ) exact loading, RGB MCRQI &amp; 11Q SO(4) classifier.
            </div>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button className={`lab-toggle-btn ${subTab === 'frqi' ? 'active' : ''}`} onClick={() => switchSubTab('frqi')}>
              1. FRQI Grayscale (11Q)
            </button>
            <button className={`lab-toggle-btn ${subTab === 'mcrqi' ? 'active' : ''}`} onClick={() => switchSubTab('mcrqi')}>
              2. MCRQI RGB Color (Appendix)
            </button>
            <button className={`lab-toggle-btn ${subTab === 'histogram' ? 'active' : ''}`} onClick={() => switchSubTab('histogram')}>
              3. Fidelity Histogram (0 vs 1)
            </button>
            <button className={`lab-toggle-btn ${subTab === 'vqc' ? 'active' : ''}`} onClick={() => switchSubTab('vqc')}>
              4. SO(4) VQC Classifier
            </button>
          </div>
        </div>

        {/* Shared Architecture & Depth Bar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            MPS Circuit Topology:
            <select
              value={architecture}
              onChange={(e) => {
                const nextArch = e.target.value;
                setArchitecture(nextArch);
                if (subTab === 'frqi') runFrqiCompile(customImage, depth, nextArch, iterations, presetId);
                if (subTab === 'mcrqi') runMcrqiCompile(customRgb, depth, nextArch, iterations, rgbPresetId);
              }}
              style={{ marginLeft: '5px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '4px 6px', fontSize: '0.72rem' }}
            >
              {LOW_DEPTH_ARCHITECTURES.map(a => (
                <option key={a.id} value={a.id}>{a.label}</option>
              ))}
            </select>
          </label>

          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Depth d:
            <select
              value={depth}
              onChange={(e) => {
                const nextD = Number(e.target.value);
                setDepth(nextD);
                if (subTab === 'frqi') runFrqiCompile(customImage, nextD, architecture, iterations, presetId);
                if (subTab === 'mcrqi') runMcrqiCompile(customRgb, nextD, architecture, iterations, rgbPresetId);
              }}
              style={{ marginLeft: '5px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '4px 6px', fontSize: '0.72rem' }}
            >
              <option value={2}>d = 2 (Ultra-Shallow)</option>
              <option value={4}>d = 4 (PennyLane d4)</option>
              <option value={8}>d = 8 (PennyLane d8)</option>
            </select>
          </label>

          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Adjoint Steps:
            <input
              type="number"
              min="10"
              max="60"
              step="5"
              value={iterations}
              onChange={(e) => setIterations(Math.max(10, Math.min(60, Number(e.target.value))))}
              style={{ width: '50px', marginLeft: '5px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '3px 4px', fontSize: '0.72rem' }}
            />
          </label>

          <span style={{ fontSize: '0.66rem', color: 'var(--lab-cyan)', marginLeft: 'auto', fontFamily: 'var(--lab-font-mono)' }}>
            {LOW_DEPTH_ARCHITECTURES.find(a => a.id === architecture)?.shortLabel} · Exact O(4¹⁰)={compileResult.exactO4nGates.toLocaleString()} vs Low-Depth {compileResult.totalGateCount} gates
          </span>
        </div>
      </div>

      {pyError && (
        <div className="lab-card" style={{ padding: '8px 12px', borderColor: 'rgba(239,68,68,0.4)', fontSize: '0.7rem', color: '#fca5a5' }}>
          Python Backend Note: {pyError}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: FRQI GRAYSCALE (11Q · 32x32)                                     */}
      {/* ════════════════════════════════════════════════════════════════════════ */}
      {subTab === 'frqi' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px' }}>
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

              <button className="lab-action-btn primary" onClick={() => runFrqiCompile()} style={{ fontSize: '0.74rem', padding: '6px 12px' }}>
                Compile 11Q FRQI Circuit
              </button>

              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleUploadImage} style={{ display: 'none' }} />
              <button className="lab-action-btn" onClick={() => fileInputRef.current?.click()} style={{ fontSize: '0.72rem', padding: '5px 10px' }}>
                Upload Image
              </button>

              <select
                value={selectedExternalDataset}
                onChange={(e) => setSelectedExternalDataset(e.target.value)}
                style={{ background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '4px 6px', fontSize: '0.7rem' }}
              >
                <option value="low-depth-mnist">low-depth-mnist (11Q)</option>
                <option value="low-depth-fashion-mnist">low-depth-fashion-mnist (11Q)</option>
                <option value="low-depth-cifar-10">low-depth-cifar-10 (MCRQI)</option>
              </select>
              <button
                className="lab-action-btn"
                onClick={() => handleFetchPennyLaneLowDepth(selectedExternalDataset)}
                disabled={isLoadingBackend}
                style={{ fontSize: '0.72rem', padding: '5px 10px' }}
              >
                {isLoadingBackend ? 'Fetching qml.data...' : 'Load qml.data'}
              </button>

              <button
                className="lab-action-btn"
                onClick={() => handleVerifyPythonReconstruct('frqi')}
                disabled={pyLoading}
                style={{ marginLeft: 'auto', fontSize: '0.7rem', background: 'rgba(16,185,129,0.16)', borderColor: 'rgba(16,185,129,0.4)' }}
              >
                {pyLoading ? 'Running Python...' : 'Verify on Python (NumPy Adjoint)'}
              </button>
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

          <div className="lab-kpi-grid">
            <div className="lab-card" style={{ padding: '10px 14px' }}>
              <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Quantum State Fidelity</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-emerald)', fontFamily: 'monospace' }}>
                {((pyFrqiRes?.final_fidelity ?? compileResult.finalFidelity) * 100).toFixed(2)}%
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>
                {pyFrqiRes ? `Python Adjoint (${pyFrqiRes.runtime_ms}ms)` : `Exact Round-Trip MSE: ${compileResult.exactRoundTripMse}`}
              </div>
            </div>
            <div className="lab-card" style={{ padding: '10px 14px' }}>
              <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Decoded Image PSNR</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-cyan)', fontFamily: 'monospace' }}>
                {pyFrqiRes?.psnr_db ?? compileResult.metrics.psnrDb} dB
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>Pixel MSE: {pyFrqiRes?.mse ?? compileResult.metrics.mse}</div>
            </div>
            <div className="lab-card" style={{ padding: '10px 14px' }}>
              <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Parallel Circuit Depth</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '700', color: '#f4f4f5', fontFamily: 'monospace' }}>
                {compileResult.parallelDepth} layers
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>
                vs Staircase {compileResult.staircaseParallelDepth} ({compileResult.ryGateCount} RY · {compileResult.cnotGateCount} CX)
              </div>
            </div>
            <div className="lab-card" style={{ padding: '10px 14px' }}>
              <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Adjoint Compiler Speed</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-amber)', fontFamily: 'monospace' }}>
                {pyFrqiRes?.runtime_ms ?? compileResult.runtimeMs} ms
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>
                {Math.round(compileResult.exactO4nGates / compileResult.totalGateCount).toLocaleString()}× fewer gates than O(4ⁿ)
              </div>
            </div>
          </div>

          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">11-Qubit Hierarchical FRQI Encoding → Low-Depth Circuit → Pixel Decoding</span>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <span style={{ fontSize: '0.66rem', color: 'var(--lab-text-muted)' }}>Click/drag on Left Canvas to draw your own digit!</span>
                <button className="lab-action-btn" onClick={handleClearCanvas} style={{ fontSize: '0.66rem', padding: '2px 8px' }}>
                  Clear Drawing
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: externalExec ? 'repeat(4, minmax(0, 1fr))' : 'repeat(3, minmax(0, 1fr))', gap: '1rem', justifyItems: 'center', marginTop: '8px' }}>
              <div style={{ textAlign: 'center' }}>
                <GrayscaleGridCanvas matrix={customImage} size={196} interactive onPaint={handlePaintPixel} />
                <div style={{ fontSize: '0.72rem', fontWeight: '600', color: '#f4f4f5', marginTop: '6px' }}>1. Target 32×32 Image</div>
                <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)' }}>Paintable · q₁..q₁₀ + q₀</div>
              </div>

              <div style={{ textAlign: 'center' }}>
                <GrayscaleGridCanvas matrix={pyFrqiRes?.decoded_image || compileResult.decodedImage} size={196} palette="cyan" />
                <div style={{ fontSize: '0.72rem', fontWeight: '600', color: 'var(--lab-cyan)', marginTop: '6px' }}>
                  2. Decoded Circuit ({architecture === 'center_sequential' ? 'Mixed-Canonical' : architecture}, d={compileResult.depth})
                </div>
                <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)' }}>
                  Fidelity: {((pyFrqiRes?.final_fidelity ?? compileResult.finalFidelity) * 100).toFixed(2)}% · {compileResult.totalGateCount} gates
                </div>
              </div>

              <div style={{ textAlign: 'center' }}>
                <GrayscaleGridCanvas matrix={errorMatrix} size={196} palette="error" />
                <div style={{ fontSize: '0.72rem', fontWeight: '600', color: '#f97316', marginTop: '6px' }}>3. Residual Error |I − Î| (×2)</div>
                <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)' }}>
                  MSE {compileResult.metrics.mse} · MAE {compileResult.metrics.mae}
                </div>
              </div>

              {externalExec && (
                <div style={{ textAlign: 'center' }}>
                  {externalExec.decodedRgb ? (
                    <RgbGridCanvas rgbMatrix={externalExec.decodedRgb} size={196} />
                  ) : (
                    <GrayscaleGridCanvas matrix={externalExec.decodedImage} size={196} palette="cyan" />
                  )}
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

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Reverse-Mode Adjoint FRQI Compilation Curve</span>
                <span style={{ fontSize: '0.66rem', color: 'var(--lab-emerald)', fontFamily: 'monospace' }}>F(θ) = |⟨ψ_FRQI | ψ(θ)⟩|²</span>
              </div>
              {hist.length > 0 && (() => {
                const w = 420, h = 186, padL = 42, padR = 16, padT = 14, padB = 26;
                const pw = w - padL - padR, ph = h - padT - padB;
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
                <span className="lab-card-title">Circuit Layout Tape ({architecture} d={compileResult.depth})</span>
                <span style={{ fontSize: '0.66rem', color: 'var(--lab-cyan)', fontFamily: 'monospace' }}>
                  First {compileResult.circuitLayoutPreview.length} of {compileResult.totalGateCount} ops
                </span>
              </div>
              <div style={{ maxHeight: '185px', overflowY: 'auto', fontFamily: 'monospace', fontSize: '0.68rem', background: '#070709', padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--lab-border)', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '4px 8px' }}>
                {compileResult.circuitLayoutPreview.map(([gate, wires], idx) => (
                  <div key={idx} style={{ color: gate === 'CNOT' ? '#f59e0b' : '#38bdf8' }}>
                    {idx}. {gate}({Array.isArray(wires) ? wires.join(',') : wires})
                  </div>
                ))}
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)', marginTop: '8px' }}>
                Mixed-Canonical MPS radiates gates outward from center qubit q₅ toward q₀ and q₁₀, reducing parallel depth from {compileResult.staircaseParallelDepth} to {compileResult.parallelDepth} layers.
              </div>
            </div>
          </div>
        </>
      )}

      {/* ════════════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: MCRQI RGB COLOR QUANTUM IMAGES (APPENDIX · 11Q)                  */}
      {/* ════════════════════════════════════════════════════════════════════════ */}
      {subTab === 'mcrqi' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <select
              value={rgbPresetId}
              onChange={(e) => {
                const nextId = e.target.value;
                setRgbPresetId(nextId);
                const rgb = getLowDepthRgbPreset(nextId);
                setCustomRgb(rgb);
                setPyMcrqiRes(null);
                runMcrqiCompile(rgb, depth, architecture, iterations, nextId);
              }}
              style={{ background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '4px 8px', fontSize: '0.72rem' }}
            >
              {LOW_DEPTH_RGB_PRESETS.map(p => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>

            <button className="lab-action-btn primary" onClick={() => runMcrqiCompile()} style={{ fontSize: '0.74rem', padding: '6px 12px' }}>
              Compile 11Q MCRQI RGB
            </button>

            <input ref={rgbInputRef} type="file" accept="image/*" onChange={handleUploadRgbImage} style={{ display: 'none' }} />
            <button className="lab-action-btn" onClick={() => rgbInputRef.current?.click()} style={{ fontSize: '0.72rem', padding: '5px 10px' }}>
              Upload Color Photo (→ 16×16 RGB)
            </button>

            <button
              className="lab-action-btn"
              onClick={() => handleVerifyPythonReconstruct('mcrqi')}
              disabled={pyLoading}
              style={{ marginLeft: 'auto', fontSize: '0.7rem', background: 'rgba(16,185,129,0.16)', borderColor: 'rgba(16,185,129,0.4)' }}
            >
              {pyLoading ? 'Running Python...' : 'Verify MCRQI on Python'}
            </button>
          </div>

          <div className="lab-kpi-grid">
            <div className="lab-card" style={{ padding: '10px 14px' }}>
              <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>MCRQI Register Layout</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-cyan)', fontFamily: 'monospace' }}>
                3 Color + 8 Addr = 11Q
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>8 Basis States: cos/sin(R,G,B), 1, 0 ÷ 2N</div>
            </div>
            <div className="lab-card" style={{ padding: '10px 14px' }}>
              <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>MCRQI State Fidelity</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-emerald)', fontFamily: 'monospace' }}>
                {((pyMcrqiRes?.final_fidelity ?? mcrqiResult.finalFidelity) * 100).toFixed(2)}%
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>Exact Round-Trip MSE: {mcrqiResult.exactRoundTripMse}</div>
            </div>
            <div className="lab-card" style={{ padding: '10px 14px' }}>
              <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Decoded RGB PSNR</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '700', color: '#f4f4f5', fontFamily: 'monospace' }}>
                {pyMcrqiRes?.psnr_db ?? mcrqiResult.metrics.psnrDb} dB
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>RGB MSE: {pyMcrqiRes?.mse ?? mcrqiResult.metrics.mse}</div>
            </div>
            <div className="lab-card" style={{ padding: '10px 14px' }}>
              <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Runtime &amp; Depth</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-amber)', fontFamily: 'monospace' }}>
                {pyMcrqiRes?.runtime_ms ?? mcrqiResult.runtimeMs} ms
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>Parallel Depth: {mcrqiResult.parallelDepth} ({mcrqiResult.totalGateCount} gates)</div>
            </div>
          </div>

          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">Multi-Channel Representation of Quantum Images (MCRQI): RGB &amp; Per-Channel Reconstruction</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '0.85rem', textAlign: 'center', marginTop: '8px' }}>
              <div>
                <RgbGridCanvas rgbMatrix={customRgb} size={146} />
                <div style={{ fontSize: '0.7rem', fontWeight: '600', color: '#f4f4f5', marginTop: '6px' }}>Target 16×16 RGB</div>
              </div>
              <div>
                <RgbGridCanvas rgbMatrix={pyMcrqiRes?.decoded_image || mcrqiResult.decodedRgb} size={146} />
                <div style={{ fontSize: '0.7rem', fontWeight: '600', color: 'var(--lab-cyan)', marginTop: '6px' }}>Decoded MCRQI (d={depth})</div>
              </div>
              <div>
                <RgbGridCanvas rgbMatrix={pyMcrqiRes?.decoded_image || mcrqiResult.decodedRgb} size={146} channelFilter="r" />
                <div style={{ fontSize: '0.7rem', fontWeight: '600', color: '#ef4444', marginTop: '6px' }}>Red Channel |c₀⟩</div>
              </div>
              <div>
                <RgbGridCanvas rgbMatrix={pyMcrqiRes?.decoded_image || mcrqiResult.decodedRgb} size={146} channelFilter="g" />
                <div style={{ fontSize: '0.7rem', fontWeight: '600', color: '#10b981', marginTop: '6px' }}>Green Channel |c₁⟩</div>
              </div>
              <div>
                <RgbGridCanvas rgbMatrix={pyMcrqiRes?.decoded_image || mcrqiResult.decodedRgb} size={146} channelFilter="b" />
                <div style={{ fontSize: '0.7rem', fontWeight: '600', color: '#38bdf8', marginTop: '6px' }}>Blue Channel |c₂⟩</div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ════════════════════════════════════════════════════════════════════════ */}
      {/* TAB 3: DIGIT 0 VS 1 FIDELITY HISTOGRAM (SECTION 2 OF NOTEBOOK)          */}
      {/* ════════════════════════════════════════════════════════════════════════ */}
      {subTab === 'histogram' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Samples per Digit Class: {histSamples}
              <input
                type="range"
                min="4"
                max="16"
                step="2"
                value={histSamples}
                onChange={(e) => setHistSamples(Number(e.target.value))}
                style={{ marginLeft: '8px', width: '90px' }}
              />
            </label>
            <button
              className="lab-action-btn primary"
              onClick={() => setHistResult(runLowDepthFidelityDistribution({ depth, architecture, samplesPerClass: histSamples, iterations: 24 }))}
              style={{ fontSize: '0.74rem', padding: '6px 12px' }}
            >
              Run Digit 0 vs 1 Fidelity Sweep
            </button>
            <span style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', marginLeft: 'auto' }}>
              Notebook Insight: Curved Digit "0" requires more entanglement than straight Digit "1", producing lower mean fidelity at shallow depth.
            </span>
          </div>

          {histResult && (
            <>
              <div className="lab-kpi-grid">
                <div className="lab-card" style={{ padding: '10px 14px' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Digit 0 Mean Fidelity</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: '700', color: '#38bdf8', fontFamily: 'monospace' }}>
                    {(histResult.meanFidelity0 * 100).toFixed(2)}%
                  </div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>Curved contour (higher MPS entropy)</div>
                </div>
                <div className="lab-card" style={{ padding: '10px 14px' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Digit 1 Mean Fidelity</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: '700', color: '#f59e0b', fontFamily: 'monospace' }}>
                    {(histResult.meanFidelity1 * 100).toFixed(2)}%
                  </div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>Vertical stroke (clusters closer to 1.0)</div>
                </div>
                <div className="lab-card" style={{ padding: '10px 14px' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Circuit Depth / Topology</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: '700', color: '#f4f4f5', fontFamily: 'monospace' }}>
                    d={histResult.depth} · {histResult.architecture === 'center_sequential' ? 'Mixed-MPS' : histResult.architecture}
                  </div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>{histResult.samplesPerClass * 2} total 11Q circuits compiled</div>
                </div>
                <div className="lab-card" style={{ padding: '10px 14px' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Cohort Compile Time</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-emerald)', fontFamily: 'monospace' }}>
                    {histResult.runtimeMs} ms
                  </div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>Exact Adjoint Float64</div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '1rem' }}>
                <div className="lab-card">
                  <div className="lab-card-header">
                    <span className="lab-card-title">Fidelity Distribution Histogram: Digit 0 (Blue) vs Digit 1 (Orange)</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: '185px', background: '#070709', padding: '14px 10px 8px 10px', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                    {histResult.bins.map((b, i) => {
                      const maxCnt = Math.max(1, ...histResult.bins.map(x => Math.max(x.count0, x.count1)));
                      const h0 = (b.count0 / maxCnt) * 100;
                      const h1 = (b.count1 / maxCnt) * 100;
                      return (
                        <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: '4px' }}>
                          <div style={{ width: '100%', display: 'flex', gap: '2px', alignItems: 'flex-end', height: '135px' }}>
                            <div style={{ flex: 1, height: `${Math.max(3, h0)}%`, background: 'rgba(56,189,248,0.75)', borderRadius: '2px 2px 0 0' }} title={`F∈[${b.lo},${b.hi}] Digit 0: ${b.count0}`} />
                            <div style={{ flex: 1, height: `${Math.max(3, h1)}%`, background: 'rgba(245,158,11,0.78)', borderRadius: '2px 2px 0 0' }} title={`F∈[${b.lo},${b.hi}] Digit 1: ${b.count1}`} />
                          </div>
                          <span style={{ fontSize: '0.6rem', color: '#94a3b8', fontFamily: 'monospace' }}>{b.label}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: '18px', fontSize: '0.66rem', marginTop: '6px' }}>
                    <span style={{ color: '#38bdf8' }}>■ Digit 0 (Curved Outline)</span>
                    <span style={{ color: '#f59e0b' }}>■ Digit 1 (Linear Stroke)</span>
                  </div>
                </div>

                <div className="lab-card">
                  <div className="lab-card-header">
                    <span className="lab-card-title">Highest-Fidelity Original vs Reconstructed (2×2)</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', textAlign: 'center' }}>
                    <div>
                      <GrayscaleGridCanvas matrix={histResult.bestDigit0.orig} size={104} />
                      <div style={{ fontSize: '0.64rem', color: '#e4e4e7', marginTop: '3px' }}>Original 0</div>
                    </div>
                    <div>
                      <GrayscaleGridCanvas matrix={histResult.bestDigit1.orig} size={104} />
                      <div style={{ fontSize: '0.64rem', color: '#e4e4e7', marginTop: '3px' }}>Original 1</div>
                    </div>
                    <div>
                      <GrayscaleGridCanvas matrix={histResult.bestDigit0.rec} size={104} palette="cyan" />
                      <div style={{ fontSize: '0.64rem', color: '#38bdf8', marginTop: '3px' }}>Rec 0 (F={(histResult.bestDigit0.fidelity * 100).toFixed(1)}%)</div>
                    </div>
                    <div>
                      <GrayscaleGridCanvas matrix={histResult.bestDigit1.rec} size={104} palette="cyan" />
                      <div style={{ fontSize: '0.64rem', color: '#f59e0b', marginTop: '3px' }}>Rec 1 (F={(histResult.bestDigit1.fidelity * 100).toFixed(1)}%)</div>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {/* ════════════════════════════════════════════════════════════════════════ */}
      {/* TAB 4: 11-QUBIT SO(4) VQC CLASSIFIER (SECTION 3 OF NOTEBOOK)            */}
      {/* ════════════════════════════════════════════════════════════════════════ */}
      {subTab === 'vqc' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Digit Pair:
              <select className="lab-select" value={vqcDigitPair} onChange={(e) => setVqcDigitPair(e.target.value)} style={{ marginLeft: '5px' }}>
                <option value="0_1">Digits 0 vs 1 (Notebook)</option>
                <option value="0_7">Digits 0 vs 7</option>
                <option value="3_8">Digits 3 vs 8</option>
              </select>
            </label>

            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Image State Prep:
              <select className="lab-select" value={vqcPrepDepth} onChange={(e) => setVqcPrepDepth(Number(e.target.value))} style={{ marginLeft: '5px' }}>
                <option value={0}>Exact FRQI State (F=1.0)</option>
                <option value={2}>Low-Depth d=2 State</option>
                <option value={4}>Low-Depth d=4 State (Notebook)</option>
                <option value={8}>Low-Depth d=8 State</option>
              </select>
            </label>

            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              SO(4) Depth: {vqcDepth}
              <input type="range" min="1" max="5" step="1" value={vqcDepth} onChange={(e) => setVqcDepth(Number(e.target.value))} style={{ marginLeft: '5px', width: '60px' }} />
            </label>

            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Epochs: {vqcEpochs}
              <input type="range" min="5" max="20" step="1" value={vqcEpochs} onChange={(e) => setVqcEpochs(Number(e.target.value))} style={{ marginLeft: '5px', width: '60px' }} />
            </label>

            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Loss:
              <select className="lab-select" value={vqcLossMode} onChange={(e) => setVqcLossMode(e.target.value)} style={{ marginLeft: '5px' }}>
                <option value="log_probs">NLL −log P(y) (Fixed Sharp Grad)</option>
                <option value="softmax_probs">Notebook softmax(probs(q₁₀))</option>
              </select>
            </label>

            <button
              className="lab-action-btn primary"
              onClick={() => {
                setPyVqcRes(null);
                setVqcResult(
                  trainLowDepthSo4VqcClassifier({
                    digitPair: vqcDigitPair,
                    prepDepth: vqcPrepDepth,
                    prepArchitecture: architecture,
                    vqcDepth,
                    epochs: vqcEpochs,
                    batchSize: 8,
                    samplesPerClass: 15,
                    lr: 0.08,
                    lossMode: vqcLossMode,
                    seed: 0
                  })
                );
              }}
              style={{ fontSize: '0.74rem', padding: '6px 12px' }}
            >
              Train 11Q SO(4) VQC
            </button>

            <button
              className="lab-action-btn"
              onClick={handleVerifyPythonVqc}
              disabled={pyLoading}
              style={{ marginLeft: 'auto', fontSize: '0.7rem', background: 'rgba(16,185,129,0.16)', borderColor: 'rgba(16,185,129,0.4)' }}
            >
              {pyLoading ? 'Running Python...' : 'Verify on Python (NumPy Adjoint)'}
            </button>
          </div>

          {(vqcResult || pyVqcRes) && (
            <>
              <div className="lab-kpi-grid">
                <div className="lab-card" style={{ padding: '10px 14px' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>SO(4) VQC Val Accuracy</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-emerald)', fontFamily: 'monospace' }}>
                    {activeVqcFinal.valAcc ?? '—'}%
                  </div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>
                    Train Acc: {activeVqcFinal.trainAcc ?? '—'}% ({pyVqcRes ? 'Python Adjoint' : 'Browser Adjoint'})
                  </div>
                </div>
                <div className="lab-card" style={{ padding: '10px 14px' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Trainable SO(4) Params</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-cyan)', fontFamily: 'monospace' }}>
                    {pyVqcRes?.num_params ?? vqcResult?.numParams} θ
                  </div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>
                    11 + 10 × {pyVqcRes?.vqc_depth ?? vqcResult?.vqcDepth} × 4 · Readout: probs(q₁₀)
                  </div>
                </div>
                <div className="lab-card" style={{ padding: '10px 14px' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Mean State-Prep Fidelity</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: '700', color: '#f4f4f5', fontFamily: 'monospace' }}>
                    {(((pyVqcRes?.mean_state_prep_fidelity ?? vqcResult?.meanStatePrepFidelity) || 1) * 100).toFixed(1)}%
                  </div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>
                    {vqcPrepDepth === 0 ? 'Exact FRQI States' : `Low-Depth d=${vqcPrepDepth} (${architecture})`}
                  </div>
                </div>
                <div className="lab-card" style={{ padding: '10px 14px' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>Runtime &amp; Loss</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--lab-amber)', fontFamily: 'monospace' }}>
                    {pyVqcRes?.runtime_ms ?? vqcResult?.runtimeMs} ms
                  </div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--lab-text-secondary)' }}>
                    Val Loss: {activeVqcFinal.valLoss ?? '—'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                {/* Loss Curve */}
                <div className="lab-card">
                  <div className="lab-card-header">
                    <span className="lab-card-title">Cross-Entropy Loss (Train vs Validation)</span>
                  </div>
                  {activeVqcHistory.length > 0 && (() => {
                    const w = 420, h = 185, padL = 42, padR = 14, padT = 14, padB = 26;
                    const pw = w - padL - padR, ph = h - padT - padB;
                    const maxL = Math.max(0.8, ...activeVqcHistory.map(x => Math.max(x.trainLoss, x.valLoss)));
                    const xAt = (i) => padL + (activeVqcHistory.length <= 1 ? 0 : (i / (activeVqcHistory.length - 1)) * pw);
                    const yL = (l) => padT + ph - (l / maxL) * ph;
                    const trPath = activeVqcHistory.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yL(d.trainLoss).toFixed(1)}`).join(' ');
                    const vaPath = activeVqcHistory.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yL(d.valLoss).toFixed(1)}`).join(' ');
                    return (
                      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                        <rect x={padL} y={padT} width={pw} height={ph} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                        <path d={trPath} fill="none" stroke="#38bdf8" strokeWidth="2.2" />
                        <path d={vaPath} fill="none" stroke="#f59e0b" strokeWidth="2.0" strokeDasharray="4,3" />
                        <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">Epoch (1 → {activeVqcHistory.length})</text>
                      </svg>
                    );
                  })()}
                  <div style={{ display: 'flex', justifyContent: 'center', gap: '18px', fontSize: '0.66rem', marginTop: '6px' }}>
                    <span style={{ color: '#38bdf8' }}>— Train Loss</span>
                    <span style={{ color: '#f59e0b' }}>- - Validation Loss</span>
                  </div>
                </div>

                {/* Accuracy Curve */}
                <div className="lab-card">
                  <div className="lab-card-header">
                    <span className="lab-card-title">Classification Accuracy (Train vs Validation)</span>
                  </div>
                  {activeVqcHistory.length > 0 && (() => {
                    const w = 420, h = 185, padL = 42, padR = 14, padT = 14, padB = 26;
                    const pw = w - padL - padR, ph = h - padT - padB;
                    const xAt = (i) => padL + (activeVqcHistory.length <= 1 ? 0 : (i / (activeVqcHistory.length - 1)) * pw);
                    const yA = (a) => padT + ph - (a / 100) * ph;
                    const trPath = activeVqcHistory.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yA(d.trainAcc).toFixed(1)}`).join(' ');
                    const vaPath = activeVqcHistory.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yA(d.valAcc).toFixed(1)}`).join(' ');
                    return (
                      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                        <rect x={padL} y={padT} width={pw} height={ph} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                        <path d={trPath} fill="none" stroke="#10b981" strokeWidth="2.2" />
                        <path d={vaPath} fill="none" stroke="#a855f7" strokeWidth="2.0" strokeDasharray="4,3" />
                        <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">Epoch (1 → {activeVqcHistory.length})</text>
                      </svg>
                    );
                  })()}
                  <div style={{ display: 'flex', justifyContent: 'center', gap: '18px', fontSize: '0.66rem', marginTop: '6px' }}>
                    <span style={{ color: '#10b981' }}>— Train Accuracy (%)</span>
                    <span style={{ color: '#a855f7' }}>- - Validation Accuracy (%)</span>
                  </div>
                </div>
              </div>

              {vqcResult?.samplePredictions?.length > 0 && (
                <div className="lab-card">
                  <div className="lab-card-header">
                    <span className="lab-card-title">Validation Sample Predictions (probs(q₁₀) Readout)</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: '10px', textAlign: 'center', marginTop: '6px' }}>
                    {vqcResult.samplePredictions.map((sp, i) => (
                      <div key={i} style={{ background: '#070709', padding: '8px', borderRadius: '6px', border: `1px solid ${sp.correct ? 'rgba(16,185,129,0.45)' : 'rgba(239,68,68,0.45)'}` }}>
                        <GrayscaleGridCanvas matrix={sp.image} size={74} />
                        <div style={{ fontSize: '0.68rem', fontWeight: '700', marginTop: '5px', color: sp.correct ? 'var(--lab-emerald)' : 'var(--lab-red)' }}>
                          True {sp.trueClass} · Pred {sp.predClass}
                        </div>
                        <div style={{ fontSize: '0.6rem', color: 'var(--lab-text-secondary)', fontFamily: 'monospace' }}>
                          p₀={sp.p0} · p₁={sp.p1}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
