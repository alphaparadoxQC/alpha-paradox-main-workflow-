import React, { useState, useEffect, useRef } from 'react';
import {
  runTfqHelloManyWorlds,
  runTfqMnistReadout,
  TFQ_MNIST_4X4_PRESETS
} from '../../../quantum-engine/labs/tfq-suite-engine';
import { runBackendTfqMnist } from '../../../quantum-engine/labs/dataset-registry';
import CustomArtifactEvalStrip from '../common/CustomArtifactEvalStrip';
import MetricKpiCard from '../common/MetricKpiCard';
import TfqQuantumDataWorkbench from './TfqQuantumDataWorkbench';
import TfqGradientsWorkbench from './TfqGradientsWorkbench';
import TfqQcnnWorkbench from './TfqQcnnWorkbench';
import TfqBarrenPlateausWorkbench from './TfqBarrenPlateausWorkbench';
import TfqNoiseWorkbench from './TfqNoiseWorkbench';
import TfqResearchToolsWorkbench from './TfqResearchToolsWorkbench';
import TfqQrlWorkbench from './TfqQrlWorkbench';

export default function TfqSuiteWorkbench() {
  const [subMode, setSubMode] = useState('hello_many_worlds'); // 'hello_many_worlds' | 'mnist' | 'qcnn' | 'quantum_data' | 'gradients' | 'barren_plateaus'

  // 1. Hello Many Worlds
  const [drift, setDrift] = useState(1.15);
  const [targetBasis, setTargetBasis] = useState('x_plus_minus');
  const [hmwEpochs, setHmwEpochs] = useState(45);
  const [hmwRes, setHmwRes] = useState(() => runTfqHelloManyWorlds({ calibrationDrift: 1.15, targetBasis: 'x_plus_minus', epochs: 45 }));

  // 2. MNIST 17Q (4x4 GridQubit + Readout (-1,-1))
  const [digitPair, setDigitPair] = useState('3_6');
  const [threshold, setThreshold] = useState(0.5);
  const [entanglerMode, setEntanglerMode] = useState('xx_zz');
  const [readoutInit, setReadoutInit] = useState('minus');
  const [lossType, setLossType] = useState('hinge');
  const [mnistEpochs, setMnistEpochs] = useState(16);
  const [noiseP, setNoiseP] = useState(0.0);
  const [shots, setShots] = useState(0);
  const [showSaliency, setShowSaliency] = useState(false);
  const [customGrid, setCustomGrid] = useState([...TFQ_MNIST_4X4_PRESETS.digit_3.grid]);
  const [pyRes, setPyRes] = useState(null);
  const [pyLoading, setPyLoading] = useState(false);
  const [pyError, setPyError] = useState(null);
  const [mnistRes, setMnistRes] = useState(() => runTfqMnistReadout({ entanglerMode: 'xx_zz', threshold: 0.5, epochs: 16 }));

  const [digitA, digitB] = digitPair.split('_').map(Number);

  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      if (subMode === 'hello_many_worlds') {
        setHmwRes(runTfqHelloManyWorlds({ calibrationDrift: drift, targetBasis, epochs: hmwEpochs }));
      } else if (subMode === 'mnist') {
        setMnistRes(runTfqMnistReadout({
          customGrid,
          digitA,
          digitB,
          threshold,
          entanglerMode,
          readoutInit,
          lossType,
          epochs: mnistEpochs,
          noiseP,
          shots
        }));
      }
    }, 90);
    return () => clearTimeout(timer);
  }, [subMode, drift, targetBasis, hmwEpochs, customGrid, digitA, digitB, threshold, entanglerMode, readoutInit, lossType, mnistEpochs, noiseP, shots]);

  const handleVerifyPythonMnist = async () => {
    setPyLoading(true);
    setPyError(null);
    try {
      const res = await runBackendTfqMnist({
        digit_a: digitA,
        digit_b: digitB,
        threshold,
        entangler_mode: entanglerMode,
        readout_init: readoutInit,
        loss_type: lossType,
        noise_p: noiseP,
        shots,
        probe_grid_4x4: customGrid
      });
      setPyRes(res);
    } catch (e) {
      setPyError(e.message || 'Python backend unavailable.');
    } finally {
      setPyLoading(false);
    }
  };

  const toggleCell = (idx) => {
    setCustomGrid(prev => {
      const next = [...prev];
      next[idx] = next[idx] ? 0 : 1;
      return next;
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ fontSize: '0.72rem', color: '#92400e', background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: '6px', padding: '6px 10px' }}>
        <strong>Note:</strong> This suite is a <strong>TFQ-style re-implementation in NumPy</strong> (it does not import TensorFlow or Cirq).
      </div>
      <CustomArtifactEvalStrip tier="btech" topic="vision" label="Evaluate Uploaded Vision/Tabular Data via FastAPI" />
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button className={`lab-toggle-btn ${subMode === 'hello_many_worlds' ? 'active' : ''}`} onClick={() => setSubMode('hello_many_worlds')}>
              1. Hello Many Worlds (MLP Drift Control)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'mnist' ? 'active' : ''}`} onClick={() => setSubMode('mnist')}>
              2. TFQ MNIST 17Q (4×4 XX/ZZ + Fair NN)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'qcnn' ? 'active' : ''}`} onClick={() => setSubMode('qcnn')}>
              3. Cong–Lukin QCNN (3 Models + SPT Phase)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'quantum_data' ? 'active' : ''}`} onClick={() => setSubMode('quantum_data')}>
              4. Quantum Data (PQK · Huang et al.)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'gradients' ? 'active' : ''}`} onClick={() => setSubMode('gradients')}>
              5. Calculate Gradients (Differentiators &amp; Noise)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'barren_plateaus' ? 'active' : ''}`} onClick={() => setSubMode('barren_plateaus')}>
              6. Barren Plateaus (McClean vs Grant)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'noise' ? 'active' : ''}`} onClick={() => setSubMode('noise')}>
              7. Noise (Kraus ρ &amp; MC)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'research_tools' ? 'active' : ''}`} onClick={() => setSubMode('research_tools')}>
              8. Research Tools (XEB &amp; GAN)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'qrl' ? 'active' : ''}`} onClick={() => setSubMode('qrl')}>
              9. Quantum RL (CartPole-v1)
            </button>
          </div>
          <span style={{ fontSize: '0.68rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>
            All 9 Official TFQ Labs · Exact Statevector, Density-Matrix Kraus &amp; CartPole-v1 Engine
          </span>
        </div>
      </div>

      {/* 1. HELLO MANY WORLDS */}
      {subMode === 'hello_many_worlds' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Systematic Hardware Drift δ_err: {drift.toFixed(2)} rad
              <input type="range" min="-1.8" max="1.8" step="0.05" value={drift} onChange={(e) => setDrift(Number(e.target.value))} style={{ marginLeft: '8px', width: '110px' }} />
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Target Basis:
              <select className="lab-select" value={targetBasis} onChange={(e) => setTargetBasis(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="x_plus_minus">Cmd 0→|+⟩, Cmd 1→|−⟩ (X-Basis)</option>
                <option value="z_01">Cmd 0→|0⟩, Cmd 1→|1⟩ (Z-Basis)</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              MLP+PQC Epochs: {hmwEpochs}
              <input type="range" min="15" max="80" step="5" value={hmwEpochs} onChange={(e) => setHmwEpochs(Number(e.target.value))} style={{ marginLeft: '8px', width: '80px' }} />
            </label>
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Uncalibrated Drift Loss" value={`${hmwRes.uncalibratedLoss}`} subtext={`Uncompensated Error δ=${hmwRes.calibrationDrift}`} highlight="red" />
            <MetricKpiCard label="Hybrid MLP Compensated Loss" value={`${hmwRes.finalLoss}`} subtext="Parameter-Shift Joint Backprop" highlight="emerald" />
            <MetricKpiCard label="Cmd 0 Expectation" value={`${hmwRes.finalStates[0]?.compensatedExp}`} subtext={`Target ${hmwRes.finalStates[0]?.targetExp} (Uncal: ${hmwRes.finalStates[0]?.uncalibratedExp})`} highlight="cyan" />
            <MetricKpiCard label="Controller Runtime" value={`${hmwRes.runtimeMs}ms`} subtext="Classical MLP → Rx/Ry/Rz" highlight="neutral" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.15fr', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">X–Z Bloch Plane Calibration Recovery</span></div>
              <svg viewBox="0 0 260 230" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <circle cx="130" cy="115" r="82" fill="none" stroke="rgba(255,255,255,0.18)" />
                <line x1="40" y1="115" x2="220" y2="115" stroke="rgba(255,255,255,0.15)" strokeDasharray="3,3" />
                <line x1="130" y1="25" x2="130" y2="205" stroke="rgba(255,255,255,0.15)" strokeDasharray="3,3" />
                <text x="225" y="118" fill="#94a3b8" fontSize="9">|+⟩</text>
                <text x="22" y="118" fill="#94a3b8" fontSize="9">|−⟩</text>
                <text x="130" y="20" fill="#94a3b8" fontSize="9" textAnchor="middle">|0⟩</text>
                <text x="130" y="218" fill="#94a3b8" fontSize="9" textAnchor="middle">|1⟩</text>
                {hmwRes.finalStates.map((st, idx) => {
                  const ux = 130 + st.uncalibratedBloch.bx * 82;
                  const uz = 115 - st.uncalibratedBloch.bz * 82;
                  const cx = 130 + st.compensatedBloch.bx * 82;
                  const cz = 115 - st.compensatedBloch.bz * 82;
                  const col = idx === 0 ? '#38bdf8' : '#10b981';
                  return (
                    <g key={idx}>
                      <line x1={ux} y1={uz} x2={cx} y2={cz} stroke="#f59e0b" strokeDasharray="3,2" strokeWidth="1.2" />
                      <circle cx={ux} cy={uz} r={4.5} fill="#ef4444" stroke="#000" />
                      <circle cx={cx} cy={cz} r={6} fill={col} stroke="#fff" strokeWidth="1.2" />
                    </g>
                  );
                })}
              </svg>
              <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)', marginTop: '6px' }}>
                Red = Drifted uncalibrated qubit · Cyan/Green = Hybrid MLP-calibrated state restored to target pole.
              </div>
            </div>

            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Hybrid Loss Convergence &amp; Learned Angles</span></div>
              {(() => {
                const hist = hmwRes.history || [];
                const w = 360, h = 160, pad = 30;
                const maxL = Math.max(0.2, ...hist.map(d => d.loss));
                const path = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${pad + (i / Math.max(1, hist.length - 1)) * (w - 2 * pad)} ${h - pad - (d.loss / maxL) * (h - 2 * pad)}`).join(' ');
                return (
                  <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                    <rect x={pad} y={10} width={w - 2 * pad} height={h - pad - 10} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                    <path d={path} fill="none" stroke="#10b981" strokeWidth="2.2" />
                  </svg>
                );
              })()}
              <table className="lab-table" style={{ fontSize: '0.68rem', marginTop: '8px' }}>
                <thead>
                  <tr><th>Command</th><th>Learned Angles (α₀, α₁, α₂)</th><th>Target</th><th>Compensated</th></tr>
                </thead>
                <tbody>
                  {hmwRes.finalStates.map(row => (
                    <tr key={row.label}>
                      <td>{row.label}</td>
                      <td style={{ fontFamily: 'monospace' }}>[{row.learnedAngles.join(', ')}]</td>
                      <td style={{ fontFamily: 'monospace' }}>{row.targetExp}</td>
                      <td style={{ fontFamily: 'monospace', color: 'var(--lab-emerald)', fontWeight: '700' }}>{row.compensatedExp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* 2. TFQ MNIST 17-QUBIT (4x4 DATA + 1 READOUT) CLASSIFIER */}
      {subMode === 'mnist' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Digit Pair:
              <select className="lab-select" value={digitPair} onChange={(e) => setDigitPair(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="3_6">MNIST 3 vs 6 (Official Notebook)</option>
                <option value="0_1">MNIST 0 vs 1</option>
                <option value="3_5">MNIST 3 vs 5</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Threshold τ: {threshold.toFixed(2)}
              <input type="range" min="0.15" max="0.85" step="0.05" value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Ansatz:
              <select className="lab-select" value={entanglerMode} onChange={(e) => setEntanglerMode(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="xx_zz">XX + ZZ (32 Params, 17Q)</option>
                <option value="xx_only">XX Only (16 Params, 17Q)</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Readout Init:
              <select className="lab-select" value={readoutInit} onChange={(e) => setReadoutInit(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="minus">|−⟩ = H·X|0⟩ (TFQ Spec)</option>
                <option value="zero">|0⟩ (Symmetry Collapse)</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Loss:
              <select className="lab-select" value={lossType} onChange={(e) => setLossType(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="hinge">Hinge (y ∈ ±1)</option>
                <option value="bce">Binary Cross-Entropy</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Epochs: {mnistEpochs}
              <input type="range" min="6" max="24" step="2" value={mnistEpochs} onChange={(e) => setMnistEpochs(Number(e.target.value))} style={{ marginLeft: '6px', width: '65px' }} />
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Noise p: {noiseP.toFixed(2)}
              <input type="range" min="0" max="0.18" step="0.02" value={noiseP} onChange={(e) => setNoiseP(Number(e.target.value))} style={{ marginLeft: '6px', width: '65px' }} />
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Shots:
              <select className="lab-select" value={shots} onChange={(e) => setShots(Number(e.target.value))} style={{ marginLeft: '6px' }}>
                <option value={0}>Exact Analytic</option>
                <option value={256}>256 Shots</option>
                <option value={1024}>1024 Shots</option>
                <option value={4096}>4096 Shots</option>
              </select>
            </label>
            <button
              className="lab-action-btn"
              onClick={handleVerifyPythonMnist}
              disabled={pyLoading}
              style={{ marginLeft: 'auto', fontSize: '0.7rem', background: 'rgba(16,185,129,0.16)', borderColor: 'rgba(16,185,129,0.4)' }}
            >
              {pyLoading ? 'Running Real MNIST…' : 'Verify on Official MNIST (Python)'}
            </button>
          </div>

          {pyError && (
            <div className="lab-card" style={{ padding: '8px 12px', borderColor: 'rgba(239,68,68,0.4)', fontSize: '0.7rem', color: '#fca5a5' }}>
              Python Backend Note: {pyError}
            </div>
          )}

          <div className="lab-kpi-grid">
            <MetricKpiCard
              label="17Q Quantum Test Acc"
              value={`${mnistRes.quantumTestAcc}%`}
              subtext={`Train: ${mnistRes.quantumTrainAcc}% · 16 Data + 1 Readout (${mnistRes.totalParams}p)`}
              highlight={mnistRes.quantumTestAcc >= 80 ? 'emerald' : 'amber'}
            />
            <MetricKpiCard
              label="Fair Classical NN (37p)"
              value={`${mnistRes.fairClassicalTestAcc}%`}
              subtext="4×4 → Dense(2,ReLU) → Dense(1)"
              highlight="cyan"
            />
            <MetricKpiCard
              label={`${lossType === 'bce' ? 'BCE' : 'Hinge'} Loss & Purity`}
              value={`${mnistRes.hingeLoss}`}
              subtext={`Tr(ρ_r²): ${mnistRes.readoutPurity} · Probe Z: ${mnistRes.probeReadoutZ}`}
              highlight="amber"
            />
            <MetricKpiCard
              label="Binary Pattern Collisions"
              value={`${mnistRes.collisionStats.binary.remainingImages}/${mnistRes.collisionStats.binary.uniqueImages}`}
              subtext={`${mnistRes.collisionStats.binary.contradictingBoth} contradicting @ τ=${threshold.toFixed(2)}`}
              highlight={mnistRes.collisionStats.binary.contradictingBoth > 0 ? 'red' : 'emerald'}
            />
          </div>

          {/* Row 1: Interactive 4x4 Pixel Grid + Live Cirq GridQubit Circuit Diagram */}
          <div style={{ display: 'grid', gridTemplateColumns: '290px 1fr', gap: '1rem' }}>
            <div className="lab-card" style={{ textAlign: 'center' }}>
              <div className="lab-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="lab-card-title">Click 4×4 GridQubits (16+1Q)</span>
                <button
                  type="button"
                  className="lab-action-btn"
                  onClick={() => setShowSaliency(s => !s)}
                  style={{ fontSize: '0.62rem', padding: '2px 6px' }}
                >
                  {showSaliency ? 'Pixel Mode' : 'Weight Saliency'}
                </button>
              </div>
              <div style={{ display: 'inline-grid', gridTemplateColumns: 'repeat(4, 48px)', gap: '5px', margin: '8px auto' }}>
                {customGrid.map((val, i) => {
                  const r = Math.floor(i / 4);
                  const c = i % 4;
                  const sal = mnistRes.pixelSaliency?.[i] || 0;
                  const maxSal = Math.max(0.1, ...(mnistRes.pixelSaliency || [1]));
                  const intensity = Math.min(1, sal / maxSal);
                  const bg = showSaliency
                    ? `rgba(245, 158, 11, ${(0.12 + intensity * 0.78).toFixed(2)})`
                    : (val ? '#38bdf8' : '#111318');
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => toggleCell(i)}
                      style={{
                        width: '48px',
                        height: '48px',
                        background: bg,
                        color: showSaliency ? '#f8fafc' : (val ? '#000' : '#64748b'),
                        border: val ? '1.5px solid #38bdf8' : '1px solid rgba(255,255,255,0.16)',
                        borderRadius: '5px',
                        fontWeight: '700',
                        fontSize: '0.63rem',
                        fontFamily: 'monospace',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        lineHeight: 1.15
                      }}
                    >
                      <span>({r},{c})</span>
                      <span>{showSaliency ? `|w|${sal.toFixed(1)}` : `X=${val}`}</span>
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', marginBottom: '6px' }}>
                <button className="lab-action-btn" onClick={() => setCustomGrid([...TFQ_MNIST_4X4_PRESETS.digit_3.grid])} style={{ fontSize: '0.66rem' }}>Preset "3"</button>
                <button className="lab-action-btn" onClick={() => setCustomGrid([...TFQ_MNIST_4X4_PRESETS.digit_6.grid])} style={{ fontSize: '0.66rem' }}>Preset "6"</button>
              </div>
              <div style={{ fontSize: '0.72rem', color: mnistRes.probeReadoutZ >= 0 ? 'var(--lab-emerald)' : '#38bdf8', fontWeight: '700' }}>
                Probe Prediction: Digit "{mnistRes.probePredictedDigit}" (⟨Z⟩={mnistRes.probeReadoutZ})
              </div>
              <div style={{ fontSize: '0.63rem', color: 'var(--lab-text-secondary)', marginTop: '4px' }}>
                Runtime: {mnistRes.runtimeMs}ms · {shots ? `${shots} shots` : 'Exact Kraus'}
              </div>
            </div>

            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Live Cirq `GridQubit` Circuit (Active Data X + Star-Graph Readout Couplings)</span>
              </div>
              {(() => {
                const activeIdx = customGrid.map((v, i) => (v ? i : -1)).filter(i => i >= 0);
                const shown = activeIdx.slice(0, 6);
                const rows = 1 + shown.length;
                const svgW = 540;
                const svgH = Math.max(115, 28 + rows * 28);
                return (
                  <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                    <text x="8" y="24" fill="#10b981" fontSize="9.5" fontFamily="monospace">(-1,-1):</text>
                    <line x1="62" y1="20" x2={svgW - 14} y2="20" stroke="#334155" strokeWidth="1.2" />
                    {readoutInit === 'minus' && (
                      <>
                        <rect x="68" y="10" width="18" height="20" fill="#1e293b" stroke="#10b981" rx="3" />
                        <text x="77" y="24" fill="#f8fafc" fontSize="9" textAnchor="middle">X</text>
                        <rect x="90" y="10" width="18" height="20" fill="#1e293b" stroke="#10b981" rx="3" />
                        <text x="99" y="24" fill="#f8fafc" fontSize="9" textAnchor="middle">H</text>
                      </>
                    )}
                    {shown.map((qi, k) => {
                      const y = 48 + k * 28;
                      const r = Math.floor(qi / 4);
                      const c = qi % 4;
                      const gx1 = 128 + k * 54;
                      const gx2 = gx1 + 24;
                      return (
                        <g key={qi}>
                          <text x="8" y={y + 4} fill="#38bdf8" fontSize="9.5" fontFamily="monospace">({r},{c}):</text>
                          <line x1="62" y1={y} x2={svgW - 14} y2={y} stroke="#1e293b" strokeWidth="1.2" />
                          <rect x="74" y={y - 10} width="22" height="20" fill="#0ea5e9" rx="3" />
                          <text x="85" y={y + 3} fill="#000" fontSize="9" fontWeight="700" textAnchor="middle">X</text>
                          <line x1={gx1} y1="20" x2={gx1} y2={y} stroke="#f59e0b" strokeWidth="1.8" />
                          <rect x={gx1 - 11} y={y - 9} width="22" height="18" fill="#18181b" stroke="#f59e0b" rx="2" />
                          <text x={gx1} y={y + 3} fill="#fbbf24" fontSize="7.5" textAnchor="middle">XX</text>
                          <rect x={gx1 - 11} y="11" width="22" height="18" fill="#18181b" stroke="#f59e0b" rx="2" />
                          <text x={gx1} y="23" fill="#fbbf24" fontSize="7.5" textAnchor="middle">XX</text>
                          {entanglerMode !== 'xx_only' && (
                            <>
                              <line x1={gx2} y1="20" x2={gx2} y2={y} stroke="#a855f7" strokeWidth="1.8" />
                              <rect x={gx2 - 11} y={y - 9} width="22" height="18" fill="#18181b" stroke="#a855f7" rx="2" />
                              <text x={gx2} y={y + 3} fill="#d8b4fe" fontSize="7.5" textAnchor="middle">ZZ</text>
                              <rect x={gx2 - 11} y="11" width="22" height="18" fill="#18181b" stroke="#a855f7" rx="2" />
                              <text x={gx2} y="23" fill="#d8b4fe" fontSize="7.5" textAnchor="middle">ZZ</text>
                            </>
                          )}
                        </g>
                      );
                    })}
                    <rect x={svgW - 60} y="10" width="20" height="20" fill="#1e293b" stroke="#38bdf8" rx="3" />
                    <text x={svgW - 50} y="23" fill="#f8fafc" fontSize="8.5" textAnchor="middle">H</text>
                    <rect x={svgW - 36} y="10" width="20" height="20" fill="#10b981" rx="3" />
                    <text x={svgW - 26} y="23" fill="#000" fontSize="8.5" fontWeight="700" textAnchor="middle">⟨Z⟩</text>
                  </svg>
                );
              })()}
              <div style={{ display: 'flex', gap: '14px', alignItems: 'center', marginTop: '8px', flexWrap: 'wrap' }}>
                <div style={{ fontSize: '0.67rem', color: 'var(--lab-text-secondary)' }}>
                  Showing {Math.min(6, customGrid.filter(Boolean).length)}/{customGrid.filter(Boolean).length} active `cirq.X` data wires + `(-1,-1)` readout wire.
                </div>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginLeft: 'auto' }}>
                  <span style={{ fontSize: '0.64rem', color: '#94a3b8' }}>28×28 → 4×4 Float → 4×4 Binary (τ={threshold.toFixed(2)}):</span>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(28, 1.5px)', border: '1px solid rgba(255,255,255,0.15)' }}>
                    {(mnistRes.previewStages?.img28x28 || []).map((v, i) => (
                      <div key={i} style={{ width: '1.5px', height: '1.5px', background: `rgba(56,189,248,${v})` }} />
                    ))}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 10px)', border: '1px solid rgba(255,255,255,0.15)' }}>
                    {(mnistRes.previewStages?.img4x4Float || []).map((v, i) => (
                      <div key={i} style={{ width: '10px', height: '10px', background: `rgba(56,189,248,${v})` }} />
                    ))}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 10px)', border: '1px solid rgba(16,185,129,0.4)' }}>
                    {(mnistRes.previewStages?.img4x4Bin || []).map((v, i) => (
                      <div key={i} style={{ width: '10px', height: '10px', background: v ? '#10b981' : '#090a0d' }} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: Training Trajectory + remove_contradicting() & Fair NN / Full CNN Benchmark */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">17-Qubit Loss &amp; Test Accuracy Trajectory</span></div>
              {(() => {
                const hist = mnistRes.history || [];
                const w = 440, h = 195, pad = 34;
                const maxL = Math.max(0.5, ...hist.map(d => d.hingeLoss));
                const xAt = (i) => pad + (i / Math.max(1, hist.length - 1)) * (w - 2 * pad);
                const pL = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${h - pad - (d.hingeLoss / maxL) * (h - 2 * pad)}`).join(' ');
                const pA = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${h - pad - (d.testAcc / 100) * (h - 2 * pad)}`).join(' ');
                return (
                  <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                    <rect x={pad} y={12} width={w - 2 * pad} height={h - pad - 12} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                    <path d={pL} fill="none" stroke="#ef4444" strokeWidth="2" />
                    <path d={pA} fill="none" stroke="#10b981" strokeWidth="2.2" />
                    <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">Adam Epoch (Red=Loss, Green=17Q Test Accuracy %)</text>
                  </svg>
                );
              })()}
            </div>

            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">`remove_contradicting()` Audit &amp; Fair Classical Comparison</span></div>
              <table className="lab-table" style={{ fontSize: '0.67rem' }}>
                <thead>
                  <tr><th>Stage / Model</th><th>Unique / Params</th><th>Collisions / Purity</th><th>Test Accuracy</th></tr>
                </thead>
                <tbody>
                  <tr>
                    <td>4×4 Float Resize</td>
                    <td>{mnistRes.collisionStats.float.uniqueImages} unique</td>
                    <td>{mnistRes.collisionStats.float.contradictingBoth} both-class</td>
                    <td>{mnistRes.collisionStats.float.remainingImages} clean imgs</td>
                  </tr>
                  <tr>
                    <td>Binarized (&gt; {threshold.toFixed(2)})</td>
                    <td>{mnistRes.collisionStats.binary.uniqueImages} unique ({mnistRes.collisionStats.binary.uniqueA}/{mnistRes.collisionStats.binary.uniqueB})</td>
                    <td style={{ color: '#f59e0b', fontWeight: '700' }}>{mnistRes.collisionStats.binary.contradictingBoth} colliding</td>
                    <td>{mnistRes.collisionStats.binary.remainingImages} surviving</td>
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--lab-emerald)', fontWeight: '700' }}>17Q QNN (Browser)</td>
                    <td>{mnistRes.totalParams} params</td>
                    <td>Purity {mnistRes.readoutPurity}</td>
                    <td style={{ color: 'var(--lab-emerald)', fontWeight: '700' }}>{mnistRes.quantumTestAcc}%</td>
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--lab-cyan)', fontWeight: '700' }}>Fair Classical NN</td>
                    <td>{mnistRes.fairClassicalParams} params</td>
                    <td>4×4 ReLU MLP</td>
                    <td style={{ color: 'var(--lab-cyan)', fontWeight: '700' }}>{mnistRes.fairClassicalTestAcc}%</td>
                  </tr>
                  {pyRes && (
                    <>
                      <tr>
                        <td style={{ color: '#a855f7', fontWeight: '700' }}>Python Real MNIST 17Q</td>
                        <td>{pyRes.qnn.num_params} params ({pyRes.raw_train_filtered} imgs)</td>
                        <td>{pyRes.binary_collision_stats.contradicting_both} colliding</td>
                        <td style={{ color: '#a855f7', fontWeight: '700' }}>{pyRes.qnn.test_accuracy}%</td>
                      </tr>
                      <tr>
                        <td>Python Fair NN (37p)</td>
                        <td>37 params</td>
                        <td>{pyRes.binary_collision_stats.remaining_images} clean patterns</td>
                        <td>{pyRes.fair_nn.test_accuracy}%</td>
                      </tr>
                      {pyRes.cnn_28x28?.available && (
                        <tr>
                          <td>Python Full CNN (28×28)</td>
                          <td>{pyRes.cnn_28x28.num_params.toLocaleString()} params</td>
                          <td>Full grayscale</td>
                          <td style={{ color: '#10b981', fontWeight: '700' }}>{pyRes.cnn_28x28.test_accuracy}%</td>
                        </tr>
                      )}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* 3. TFQ CONG-LUKIN QCNN (3 MODELS + SPT PHASE SWEEP) */}
      {subMode === 'qcnn' && <TfqQcnnWorkbench />}

      {/* 4. TFQ QUANTUM DATA (HUANG ET AL. PQK & GEOMETRIC DIFFERENCE) */}
      {subMode === 'quantum_data' && <TfqQuantumDataWorkbench />}

      {/* 5. TFQ CALCULATE GRADIENTS (DIFFERENTIATORS, SHOT NOISE & SINE FIT) */}
      {subMode === 'gradients' && <TfqGradientsWorkbench />}

      {/* 6. TFQ BARREN PLATEAUS (MCCLEAN RANDOM VS GRANT IDENTITY-BLOCK) */}
      {subMode === 'barren_plateaus' && <TfqBarrenPlateausWorkbench />}

      {/* 7. TFQ NOISE (EXACT DENSITY-MATRIX KRAUS, MC CONVERGENCE & NOISY PQC) */}
      {subMode === 'noise' && <TfqNoiseWorkbench />}

      {/* 8. TFQ RESEARCH TOOLS (LINEAR XEB, GAN EMULATION & PROFILER) */}
      {subMode === 'research_tools' && <TfqResearchToolsWorkbench />}

      {/* 9. TFQ QUANTUM RL (CARTPOLE-V1 REINFORCE & Q-DQN) */}
      {subMode === 'qrl' && <TfqQrlWorkbench />}
    </div>
  );
}
