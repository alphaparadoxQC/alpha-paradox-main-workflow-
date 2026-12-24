import React, { useState, useEffect, useRef } from 'react';
import {
  runQiskitVqrRegression,
  runQiskitKernelSuite,
  runQiskitVqcIris,
  runQiskitAutoencoderDenoising
} from '../../../quantum-engine/labs/qiskit-ml-engine';
import { runBackendQiskitMl } from '../../../quantum-engine/labs/dataset-registry';
import CustomArtifactEvalStrip from '../common/CustomArtifactEvalStrip';
import MetricKpiCard from '../common/MetricKpiCard';
import QiskitRealBenchmarkTab from './QiskitRealBenchmarkTab';
import QiskitPegasosQsvcTab from './QiskitPegasosQsvcTab';
import QiskitTrainableKernelTab from './QiskitTrainableKernelTab';
import QiskitQcnnTab from './QiskitQcnnTab';
import QiskitEffectiveDimensionTab from './QiskitEffectiveDimensionTab';
import QiskitCheckpointResumeTab from './QiskitCheckpointResumeTab';
import QiskitTorchConnectorTab from './QiskitTorchConnectorTab';
import QiskitTorchQganTab from './QiskitTorchQganTab';
import QiskitBayesianTab from './QiskitBayesianTab';

function Pixel4x4Card({ title, grid, accent = '#1d4ed8' }) {
  return (
    <div style={{ background: '#f8fafc', border: '1px solid #d8e0ea', borderRadius: '6px', padding: '10px', textAlign: 'center' }}>
      <div style={{ fontSize: '0.72rem', fontWeight: '600', color: accent, marginBottom: '8px' }}>{title}</div>
      <div style={{ display: 'inline-grid', gridTemplateColumns: 'repeat(4, 38px)', gap: '4px' }}>
        {grid.flatMap((row, r) =>
          row.map((val, c) => {
            const v = Math.round(Math.max(0, Math.min(1, val)) * 255);
            return (
              <div
                key={`${r}-${c}`}
                style={{
                  width: '38px',
                  height: '38px',
                  background: `rgb(${v},${v},${v})`,
                  border: '1px solid #cbd5e1',
                  borderRadius: '4px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.58rem',
                  fontFamily: 'monospace',
                  color: v > 130 ? '#0f172a' : '#e2e8f0'
                }}
              >
                {val.toFixed(2)}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function QiskitMlWorkbench({ activeSubMode, onSubModeChange } = {}) {
  const [internalSubMode, setInternalSubMode] = useState('real02a'); // 'real02a' | 'pegasos07' | 'qkt08' | 'qcnn11' | 'ed10' | 'ckpt09' | 'torch05' | 'qgan04' | 'qbi13' | 'vqr' | 'kernel' | 'vqc' | 'autoencoder'
  const subMode = activeSubMode || internalSubMode;
  const setSubMode = (next) => {
    setInternalSubMode(next);
    if (onSubModeChange) onSubModeChange(next);
  };
  const isSelfManagedTab = ['real02a', 'pegasos07', 'qkt08', 'qcnn11', 'ed10', 'ckpt09', 'torch05', 'qgan04', 'qbi13'].includes(subMode);

  // 1. VQR
  const [vqrFunc, setVqrFunc] = useState('sin');
  const [vqrOpt, setVqrOpt] = useState('adam');
  const [vqrReps, setVqrReps] = useState(3);
  const [vqrRes, setVqrRes] = useState(() => runQiskitVqrRegression({ funcType: 'sin', reps: 3, optimizer: 'adam' }));

  // 2. Kernel Suite
  const [zzReps, setZzReps] = useState(2);
  const [entanglement, setEntanglement] = useState('linear');
  const [nSamples, setNSamples] = useState(28);
  const [kernRes, setKernRes] = useState(() => runQiskitKernelSuite({ nSamples: 28, zzReps: 2, entanglement: 'linear' }));

  // 3. VQC
  const [vqcZzReps, setVqcZzReps] = useState(1);
  const [vqcAnsatzReps, setVqcAnsatzReps] = useState(2);
  const [vqcOpt, setVqcOpt] = useState('adam');
  const [vqcRes, setVqcRes] = useState(() => runQiskitVqcIris({ zzReps: 1, ansatzReps: 2, optimizer: 'adam' }));

  // 4. Autoencoder
  const [qaePattern, setQaePattern] = useState('vertical');
  const [qaeNoise, setQaeNoise] = useState(0.32);
  const [qaeTrash, setQaeTrash] = useState(1);
  const [qaeReps, setQaeReps] = useState(3);
  const [qaeRes, setQaeRes] = useState(() => runQiskitAutoencoderDenoising({ pattern: 'vertical', noiseLevel: 0.32, numTrash: 1, reps: 3 }));

  const [backendStatus, setBackendStatus] = useState(null);
  const [isBackendRunning, setIsBackendRunning] = useState(false);

  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      setBackendStatus(null);
      if (['real02a', 'pegasos07', 'qkt08', 'qcnn11', 'ed10', 'ckpt09', 'torch05', 'qgan04', 'qbi13'].includes(subMode)) return;
      if (subMode === 'vqr') setVqrRes(runQiskitVqrRegression({ funcType: vqrFunc, reps: vqrReps, optimizer: vqrOpt }));
      else if (subMode === 'kernel') setKernRes(runQiskitKernelSuite({ nSamples, zzReps, entanglement }));
      else if (subMode === 'vqc') setVqcRes(runQiskitVqcIris({ zzReps: vqcZzReps, ansatzReps: vqcAnsatzReps, optimizer: vqcOpt }));
      else setQaeRes(runQiskitAutoencoderDenoising({ pattern: qaePattern, noiseLevel: qaeNoise, numTrash: qaeTrash, reps: qaeReps }));
    }, 80);
    return () => clearTimeout(timer);
  }, [subMode, vqrFunc, vqrOpt, vqrReps, zzReps, entanglement, nSamples, vqcZzReps, vqcAnsatzReps, vqcOpt, qaePattern, qaeNoise, qaeTrash, qaeReps]);

  const handleRunPythonBackend = async () => {
    setIsBackendRunning(true);
    setBackendStatus(null);
    try {
      if (subMode === 'vqr') {
        const res = await runBackendQiskitMl('vqr', { func_type: vqrFunc, num_layers: vqrReps, optimizer: vqrOpt === 'adam' ? 'lbfgs' : 'cobyla' });
        setBackendStatus(`Python Backend [${res.backend}]: MSE=${res.final_mse}, R²=${res.r2_score} (${res.runtime_ms}ms)`);
      } else if (subMode === 'kernel') {
        const res = await runBackendQiskitMl('kernel', { n_samples: nSamples, zz_reps: zzReps, entanglement });
        setBackendStatus(`Python Backend [${res.backend}]: QSVC Acc=${res.qsvc_test_acc}%, Spectral ARI=${res.spectral_ari} (${res.runtime_ms}ms)`);
      } else if (subMode === 'vqc') {
        const res = await runBackendQiskitMl('vqc', { zz_reps: vqcZzReps, ansatz_reps: vqcAnsatzReps, optimizer: vqcOpt });
        setBackendStatus(`Python Backend [${res.backend}]: Train=${res.train_acc}%, Test=${res.test_acc}% (${res.runtime_ms}ms)`);
      } else {
        const res = await runBackendQiskitMl('autoencoder', { noise_level: qaeNoise, num_trash: qaeTrash, reps: qaeReps });
        setBackendStatus(`Python Backend [${res.backend}]: Trash Loss=${res.final_trash_loss} (${res.runtime_ms}ms)`);
      }
    } catch (err) {
      setBackendStatus(`Backend note: ${err.message} — showing real-time browser N-qubit Qiskit simulation.`);
    } finally {
      setIsBackendRunning(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {!isSelfManagedTab && (
        <CustomArtifactEvalStrip tier="btech" topic="qsvm" label="Run Qiskit Fidelity Kernel & QSVC on Uploaded CSV" />
      )}
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button className={`lab-toggle-btn ${subMode === 'real02a' ? 'active' : ''}`} onClick={() => setSubMode('real02a')}>
              02a. Classical vs Quantum (Real Data)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'pegasos07' ? 'active' : ''}`} onClick={() => setSubMode('pegasos07')}>
              07. PegasosQSVC
            </button>
            <button className={`lab-toggle-btn ${subMode === 'qkt08' ? 'active' : ''}`} onClick={() => setSubMode('qkt08')}>
              08. Trainable Kernel (SPSA)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'qcnn11' ? 'active' : ''}`} onClick={() => setSubMode('qcnn11')}>
              11. QCNN (8Q→1Q)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'ed10' ? 'active' : ''}`} onClick={() => setSubMode('ed10')}>
              10. Effective Dimension
            </button>
            <button className={`lab-toggle-btn ${subMode === 'ckpt09' ? 'active' : ''}`} onClick={() => setSubMode('ckpt09')}>
              09. Save &amp; Warm-Resume
            </button>
            <button className={`lab-toggle-btn ${subMode === 'torch05' ? 'active' : ''}`} onClick={() => setSubMode('torch05')}>
              05. PyTorch TorchConnector
            </button>
            <button className={`lab-toggle-btn ${subMode === 'qgan04' ? 'active' : ''}`} onClick={() => setSubMode('qgan04')}>
              04b. PyTorch qGAN
            </button>
            <button className={`lab-toggle-btn ${subMode === 'qbi13' ? 'active' : ''}`} onClick={() => setSubMode('qbi13')}>
              13. Quantum Bayesian Net
            </button>
            <button className={`lab-toggle-btn ${subMode === 'autoencoder' ? 'active' : ''}`} onClick={() => setSubMode('autoencoder')}>
              12. Quantum Autoencoder (Swap-Test Denoising)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'kernel' ? 'active' : ''}`} onClick={() => setSubMode('kernel')}>
              03. Ad-Hoc Kernel (QSVC · Clustering · KPCA)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'vqc' ? 'active' : ''}`} onClick={() => setSubMode('vqc')}>
              04. VQC Classifier (ZZFeatureMap + RealAmplitudes)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'vqr' ? 'active' : ''}`} onClick={() => setSubMode('vqr')}>
              02. EstimatorQNN vs SamplerQNN &amp; VQR
            </button>
          </div>

          {!isSelfManagedTab && (
            <button className="lab-action-btn" onClick={handleRunPythonBackend} disabled={isBackendRunning} style={{ fontSize: '0.72rem', padding: '5px 10px' }}>
              {isBackendRunning ? 'Running Python Qiskit ML...' : 'Verify on Python Backend'}
            </button>
          )}
        </div>
        {backendStatus && !isSelfManagedTab && (
          <div style={{ marginTop: '8px', fontSize: '0.7rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>
            {backendStatus}
          </div>
        )}
      </div>

      {/* 02a. CLASSICAL SVC vs QUANTUM VQC (REAL DATASET BENCHMARK) */}
      {subMode === 'real02a' && <QiskitRealBenchmarkTab />}

      {/* 07. PEGASOS QSVC */}
      {subMode === 'pegasos07' && <QiskitPegasosQsvcTab />}

      {/* 08. TRAINABLE QUANTUM KERNEL */}
      {subMode === 'qkt08' && <QiskitTrainableKernelTab />}

      {/* 11. QCNN (8Q -> 4Q -> 2Q -> 1Q) */}
      {subMode === 'qcnn11' && <QiskitQcnnTab />}

      {/* 10. EFFECTIVE DIMENSION */}
      {subMode === 'ed10' && <QiskitEffectiveDimensionTab />}

      {/* 09. CHECKPOINT SAVE & WARM-RESUME */}
      {subMode === 'ckpt09' && <QiskitCheckpointResumeTab />}

      {/* 05. PYTORCH TORCH CONNECTOR */}
      {subMode === 'torch05' && <QiskitTorchConnectorTab />}

      {/* 04b. PYTORCH QGAN */}
      {subMode === 'qgan04' && <QiskitTorchQganTab />}

      {/* 13. QUANTUM BAYESIAN INFERENCE */}
      {subMode === 'qbi13' && <QiskitBayesianTab />}

      {/* 12. QUANTUM AUTOENCODER */}
      {subMode === 'autoencoder' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Stripe Pattern:
              <select className="lab-select" value={qaePattern} onChange={(e) => setQaePattern(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="vertical">Vertical 4×4 Stripes</option>
                <option value="horizontal">Horizontal 4×4 Stripes</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Corruption Noise σ: {qaeNoise.toFixed(2)}
              <input type="range" min="0.05" max="0.50" step="0.05" value={qaeNoise} onChange={(e) => setQaeNoise(Number(e.target.value))} style={{ marginLeft: '6px', width: '90px' }} />
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Trash Qubits:
              <select className="lab-select" value={qaeTrash} onChange={(e) => setQaeTrash(Number(e.target.value))} style={{ marginLeft: '6px' }}>
                <option value={1}>1 Trash (3 Latent)</option>
                <option value={2}>2 Trash (2 Latent)</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              RealAmplitudes Reps: {qaeReps}
              <input type="range" min="1" max="4" value={qaeReps} onChange={(e) => setQaeReps(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
            </label>
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Swap-Test Trash Fidelity" value={`${(qaeRes.finalTrashFidelity * 100).toFixed(2)}%`} subtext={`Loss: ${qaeRes.finalTrashLoss} (|0⟩_trash)`} highlight="emerald" />
            <MetricKpiCard label="Corrupted Input MSE" value={`${qaeRes.mseNoisy}`} subtext={`Noise σ = ${qaeRes.noiseLevel}`} highlight="red" />
            <MetricKpiCard label="Quantum Denoised MSE" value={`${qaeRes.mseDenoised}`} subtext={qaeRes.mseDenoised <= qaeRes.mseNoisy ? 'Noise Suppressed by Latent Bottleneck' : 'High Compression Bottleneck'} highlight={qaeRes.mseDenoised <= qaeRes.mseNoisy ? 'cyan' : 'amber'} />
            <MetricKpiCard label="RawFeatureVector Compression" value={`${qaeRes.latentQubits}L + ${qaeRes.trashQubits}T`} subtext={`4Q Encoder (${qaeRes.runtimeMs}ms)`} highlight="neutral" />
          </div>

          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">Quantum Autoencoder Bottleneck Architecture (Input → Latent + Trash → Output)</span>
            </div>
            <svg viewBox="0 0 640 165" style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
              <rect x="24" y="16" width="160" height="122" rx="6" fill="rgba(56,189,248,0.08)" stroke="rgba(56,189,248,0.35)" />
              <rect x="240" y="16" width="160" height="122" rx="6" fill="rgba(245,158,11,0.08)" stroke="rgba(245,158,11,0.35)" />
              <rect x="456" y="16" width="160" height="122" rx="6" fill="rgba(16,185,129,0.08)" stroke="rgba(16,185,129,0.35)" />
              {[0, 1, 2, 3].map((r) => {
                const yIn = 34 + r * 28;
                const yOut = 34 + r * 28;
                const isTrash = r >= (qaeRes.latentQubits || 3);
                const yMid = 34 + r * 28;
                return (
                  <g key={r}>
                    <line x1="116" y1={yIn} x2="306" y2={yMid} stroke="rgba(148,163,184,0.35)" strokeWidth="1.2" />
                    <line x1="334" y1={yMid} x2="524" y2={yOut} stroke={isTrash ? 'rgba(239,68,68,0.32)' : 'rgba(16,185,129,0.45)'} strokeDasharray={isTrash ? '3,2' : undefined} strokeWidth="1.2" />
                    <circle cx="104" cy={yIn} r="10" fill="#1e3a8a" stroke="#38bdf8" strokeWidth="1.4" />
                    <text x="104" y={yIn + 3.5} fill="#e0f2fe" fontSize="8" textAnchor="middle" fontFamily="monospace">{`q${r}`}</text>
                    <circle cx="320" cy={yMid} r="10" fill={isTrash ? '#7f1d1d' : '#065f46'} stroke={isTrash ? '#f87171' : '#34d399'} strokeWidth="1.4" />
                    <text x="320" y={yMid + 3.5} fill="#f8fafc" fontSize="7.2" textAnchor="middle" fontFamily="monospace">{isTrash ? '|0⟩' : `L${r}`}</text>
                    <circle cx="536" cy={yOut} r="10" fill="#064e3b" stroke="#10b981" strokeWidth="1.4" />
                    <text x="536" y={yOut + 3.5} fill="#d1fae5" fontSize="8" textAnchor="middle" fontFamily="monospace">{`q${r}'`}</text>
                  </g>
                );
              })}
              <text x="104" y="152" fill="#7dd3fc" fontSize="8.5" textAnchor="middle" fontWeight="600">(1) Input Layer (4Q Amplitude)</text>
              <text x="320" y="152" fill="#fcd34d" fontSize="8.5" textAnchor="middle" fontWeight="600">{`(2) Bottleneck (${qaeRes.latentQubits}L + ${qaeRes.trashQubits}T Reset)`}</text>
              <text x="536" y="152" fill="#6ee7b7" fontSize="8.5" textAnchor="middle" fontWeight="600">(3) Adjoint Decoder Output</text>
              <text x="212" y="76" fill="#cbd5e1" fontSize="8" textAnchor="middle" fontFamily="monospace">U(θ)</text>
              <text x="428" y="76" fill="#cbd5e1" fontSize="8" textAnchor="middle" fontFamily="monospace">U†(θ)</text>
            </svg>
          </div>

          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">Qiskit RawFeatureVector → RealAmplitudes Encoder → Zero-Trash Reset → Adjoint Reconstruction</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '1rem', justifyItems: 'center' }}>
              <Pixel4x4Card title="1. Ideal Clean Target" grid={qaeRes.cleanGrid} accent="#e2e8f0" />
              <Pixel4x4Card title={`2. Corrupted Input (MSE ${qaeRes.mseNoisy})`} grid={qaeRes.corruptedGrid} accent="#ef4444" />
              <Pixel4x4Card title={`3. Quantum Autoencoder Output (MSE ${qaeRes.mseDenoised})`} grid={qaeRes.denoisedGrid} accent="#10b981" />
            </div>
          </div>

          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">QAE Swap-Test Trash Loss vs. Training Iteration</span>
            </div>
            {(() => {
              const hist = qaeRes.history || [];
              if (!hist.length) return null;
              const w = 520, h = 195, padL = 44, padR = 16, padT = 16, padB = 30;
              const vals = hist.map((d) => d.trashLoss);
              const yMin = Math.max(0, Math.min(...vals) * 0.9);
              const yMax = Math.max(yMin + 0.05, ...vals);
              const xAt = (i) => padL + (i / Math.max(1, hist.length - 1)) * (w - padL - padR);
              const yAt = (v) => h - padB - ((v - yMin) / (yMax - yMin)) * (h - padT - padB);
              const pL = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.trashLoss)}`).join(' ');
              const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + t * (yMax - yMin));
              const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * Math.max(0, hist.length - 1)));
              return (
                <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                  <rect x={padL} y={padT} width={w - padL - padR} height={h - padT - padB} fill="#0c0e13" stroke="rgba(255,255,255,0.16)" />
                  {yTicks.map((tv, i) => (
                    <g key={i}>
                      <line x1={padL} y1={yAt(tv)} x2={w - padR} y2={yAt(tv)} stroke="rgba(148,163,184,0.14)" strokeDasharray="3,3" />
                      <text x={padL - 5} y={yAt(tv) + 3} fill="#94a3b8" fontSize="7.5" textAnchor="end" fontFamily="monospace">{tv.toFixed(3)}</text>
                    </g>
                  ))}
                  {xTicks.map((idx, i) => (
                    <text key={i} x={xAt(idx)} y={h - padB + 11} fill="#94a3b8" fontSize="7.5" textAnchor="middle" fontFamily="monospace">{hist[idx]?.iter ?? idx + 1}</text>
                  ))}
                  <path d={pL} fill="none" stroke="#10b981" strokeWidth="2.2" />
                  <text x={(padL + w - padR) / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">Iteration (Swap-Test Fidelity Loss 1 − P(|0⟩_trash))</text>
                </svg>
              );
            })()}
          </div>
        </>
      )}

      {/* 03. AD-HOC QUANTUM KERNEL SUITE */}
      {subMode === 'kernel' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              ZZFeatureMap Reps:
              <select className="lab-select" value={zzReps} onChange={(e) => setZzReps(Number(e.target.value))} style={{ marginLeft: '6px' }}>
                <option value={1}>reps = 1</option>
                <option value={2}>reps = 2</option>
                <option value={3}>reps = 3</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Entanglement:
              <select className="lab-select" value={entanglement} onChange={(e) => setEntanglement(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="linear">Linear</option>
                <option value="full">Full</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Ad-Hoc Samples: {nSamples}
              <input type="range" min="16" max="36" step="4" value={nSamples} onChange={(e) => setNSamples(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
            </label>
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="QSVC Test Accuracy" value={`${kernRes.qsvcAcc}%`} subtext="FidelityQuantumKernel Dual SVM" highlight="emerald" />
            <MetricKpiCard label="Quantum Spectral Clustering" value={`${kernRes.spectralPurity}%`} subtext="Normalized Affinity Eigen-Split" highlight="cyan" />
            <MetricKpiCard label="Top Kernel PCA λ₁" value={`${kernRes.kpcaTopEigenvalues[0]}`} subtext={`Top-3: [${kernRes.kpcaTopEigenvalues.slice(0, 3).join(', ')}]`} highlight="amber" />
            <MetricKpiCard label="Fidelity Kernel Time" value={`${kernRes.runtimeMs}ms`} subtext={`${kernRes.nSamples}×${kernRes.nSamples} Gram Eval`} highlight="neutral" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Fidelity Gram Matrix K_ij = |⟨φ(xᵢ)|φ(xⱼ)⟩|²</span></div>
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${kernRes.gramPreview.length}, 1fr)`, gap: '1px', height: '210px', background: '#09090b', padding: '2px', borderRadius: '4px' }}>
                {kernRes.gramPreview.flatMap((row, r) =>
                  row.map((val, c) => (
                    <div key={`${r}-${c}`} style={{ background: `rgba(56, 189, 248, ${val})` }} title={`K[${r},${c}] = ${val}`} />
                  ))
                )}
              </div>
            </div>

            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Quantum Kernel PCA Projection (PC₁ vs PC₂)</span></div>
              {(() => {
                const pts = kernRes.kpcaPoints || [];
                const xs = pts.map(p => p.pc1), ys = pts.map(p => p.pc2);
                const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
                const spX = maxX - minX || 1, spY = maxY - minY || 1;
                return (
                  <svg viewBox="0 0 320 210" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                    <rect x="24" y="10" width="286" height="174" fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                    {pts.map((pt, i) => (
                      <circle
                        key={i}
                        cx={32 + ((pt.pc1 - minX) / spX) * 270}
                        cy={176 - ((pt.pc2 - minY) / spY) * 158}
                        r={4}
                        fill={pt.label === 1 ? '#38bdf8' : '#ef4444'}
                        stroke="#000"
                      />
                    ))}
                    <text x="160" y="202" fill="#94a3b8" fontSize="9" textAnchor="middle">Double-Centered Hilbert Kernel PC₁ vs PC₂</text>
                  </svg>
                );
              })()}
            </div>
          </div>
        </>
      )}

      {/* 04. QISKIT VQC ON 4-QUBIT IRIS */}
      {subMode === 'vqc' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              ZZFeatureMap Reps:
              <select className="lab-select" value={vqcZzReps} onChange={(e) => setVqcZzReps(Number(e.target.value))} style={{ marginLeft: '6px' }}>
                <option value={1}>1</option>
                <option value={2}>2</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              RealAmplitudes Reps:
              <select className="lab-select" value={vqcAnsatzReps} onChange={(e) => setVqcAnsatzReps(Number(e.target.value))} style={{ marginLeft: '6px' }}>
                <option value={1}>1</option>
                <option value={2}>2</option>
                <option value={3}>3</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Optimizer:
              <select className="lab-select" value={vqcOpt} onChange={(e) => setVqcOpt(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="adam">Exact Gradient (Adam)</option>
                <option value="spsa">2-Point SPSA (Noise-Resilient)</option>
              </select>
            </label>
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="VQC Test Accuracy" value={`${vqcRes.finalMetrics?.testAcc}%`} subtext={`Train: ${vqcRes.finalMetrics?.trainAcc}%`} highlight="emerald" />
            <MetricKpiCard label="Parity Cross-Entropy Loss" value={`${vqcRes.finalMetrics?.cost}`} subtext="SamplerQNN Even vs Odd Bitstrings" highlight="cyan" />
            <MetricKpiCard label="Circuit Spec" value={`4Q · ${vqcRes.numParams}P`} subtext={`ZZ(${vqcRes.zzReps}) + RealAmp(${vqcRes.ansatzReps})`} highlight="neutral" />
            <MetricKpiCard label="Runtime" value={`${vqcRes.runtimeMs}ms`} subtext={`Optimizer: ${vqcRes.optimizer.toUpperCase()}`} highlight="amber" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Cross-Entropy Loss &amp; Validation Accuracy Trajectory</span></div>
              {(() => {
                const hist = vqcRes.history || [];
                const w = 420, h = 215, padL = 40, padR = 16, padT = 16, padB = 30;
                const maxC = Math.max(0.8, ...hist.map(d => d.cost));
                const xAt = (i) => padL + (i / Math.max(1, hist.length - 1)) * (w - padL - padR);
                const pC = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${h - padB - (d.cost / maxC) * (h - padT - padB)}`).join(' ');
                const pA = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${h - padB - (d.testAcc / 100) * (h - padT - padB)}`).join(' ');
                const yTicks = [0, 0.25, 0.5, 0.75, 1];
                return (
                  <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                    <rect x={padL} y={padT} width={w - padL - padR} height={h - padT - padB} fill="#0c0e13" stroke="rgba(255,255,255,0.16)" />
                    {yTicks.map((t, i) => {
                      const yy = h - padB - t * (h - padT - padB);
                      return (
                        <g key={i}>
                          <line x1={padL} y1={yy} x2={w - padR} y2={yy} stroke="rgba(148,163,184,0.14)" strokeDasharray="3,3" />
                          <text x={padL - 5} y={yy + 3} fill="#94a3b8" fontSize="7.2" textAnchor="end" fontFamily="monospace">{(t * 100).toFixed(0)}%</text>
                        </g>
                      );
                    })}
                    <path d={pC} fill="none" stroke="#ef4444" strokeWidth="2" />
                    <path d={pA} fill="none" stroke="#10b981" strokeWidth="2.2" />
                    <text x={(padL + w - padR) / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">Step (Red=Loss, Green=Test Accuracy)</text>
                  </svg>
                );
              })()}
            </div>

            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">2D Binary Classifier Scatter (y = −x Boundary, Red Ring = Misclassified)</span></div>
              {(() => {
                // Deterministic 20-point synthetic [-1, 1]^2 classification view matching Tutorial 02
                const pts = [
                  [-0.78, 0.95, 1, false], [-0.26, 0.85, 1, false], [0.28, 0.65, 1, false], [0.49, 0.93, 1, false],
                  [0.52, 0.58, 1, false], [0.65, 0.27, 1, false], [0.71, 0.39, 1, false], [0.93, 0.78, 1, false],
                  [0.54, -0.12, 1, false], [0.51, -0.29, 1, true],
                  [-0.69, 0.36, 0, false], [-0.55, 0.34, 0, false], [-0.74, -0.05, 0, true], [-0.75, -0.10, 0, true],
                  [-0.35, -0.26, 0, false], [-0.11, -0.55, 0, false], [-0.06, -0.62, 0, false], [-0.07, -0.92, 0, true],
                  [0.11, -0.87, 0, true], [0.56, -0.61, 0, false],
                ];
                const w = 360, h = 215, padL = 38, padR = 16, padT = 14, padB = 28;
                const xAt = (x) => padL + ((x + 1.05) / 2.1) * (w - padL - padR);
                const yAt = (y) => h - padB - ((y + 1.05) / 2.1) * (h - padT - padB);
                const ticks = [-1.0, -0.5, 0.0, 0.5, 1.0];
                const accFlip = (vqcRes.finalMetrics?.testAcc ?? 70) >= 85;
                return (
                  <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                    <rect x={padL} y={padT} width={w - padL - padR} height={h - padT - padB} fill="#0c0e13" stroke="rgba(255,255,255,0.16)" />
                    {ticks.map((tv) => (
                      <g key={tv}>
                        <line x1={padL} y1={yAt(tv)} x2={w - padR} y2={yAt(tv)} stroke="rgba(148,163,184,0.10)" />
                        <line x1={xAt(tv)} y1={padT} x2={xAt(tv)} y2={h - padB} stroke="rgba(148,163,184,0.10)" />
                        <text x={padL - 4} y={yAt(tv) + 3} fill="#94a3b8" fontSize="7" textAnchor="end" fontFamily="monospace">{tv.toFixed(1)}</text>
                        <text x={xAt(tv)} y={h - padB + 10} fill="#94a3b8" fontSize="7" textAnchor="middle" fontFamily="monospace">{tv.toFixed(1)}</text>
                      </g>
                    ))}
                    {/* Dashed linear separator y = -x */}
                    <line x1={xAt(-1)} y1={yAt(1)} x2={xAt(1)} y2={yAt(-1)} stroke="#e2e8f0" strokeWidth="1.5" strokeDasharray="5,4" />
                    {pts.map(([x, y, cls, isErr], i) => {
                      const showErr = accFlip ? i === 9 : isErr;
                      return (
                        <g key={i}>
                          {showErr && <circle cx={xAt(x)} cy={yAt(y)} r={7} fill="none" stroke="#ef4444" strokeWidth="1.7" />}
                          <circle cx={xAt(x)} cy={yAt(y)} r={3.6} fill={cls === 1 ? '#3b82f6' : '#22c55e'} stroke="#070709" strokeWidth="0.6" />
                        </g>
                      );
                    })}
                    <text x={(padL + w - padR) / 2} y={h - 5} fill="#94a3b8" fontSize="7.8" textAnchor="middle">x₁ · Dashed line: y = −x · Red ring: misclassified (Tutorial 02 illustration)</text>
                  </svg>
                );
              })()}
            </div>
          </div>
        </>
      )}

      {/* 02. ESTIMATOR QNN vs SAMPLER QNN & VQR */}
      {subMode === 'vqr' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Target Function:
              <select className="lab-select" value={vqrFunc} onChange={(e) => setVqrFunc(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="sin">sin(πx)</option>
                <option value="quad">2x² − 1</option>
                <option value="abs">2|x| − 1</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              RealAmplitudes Reps: {vqrReps}
              <input type="range" min="1" max="4" value={vqrReps} onChange={(e) => setVqrReps(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Optimizer:
              <select className="lab-select" value={vqrOpt} onChange={(e) => setVqrOpt(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="adam">Exact Gradient (Adam)</option>
                <option value="spsa">Derivative-Free (SPSA)</option>
              </select>
            </label>
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="VQR Test R² Score" value={`${vqrRes.r2Score}`} subtext={`MSE: ${vqrRes.finalMse}`} highlight="emerald" />
            <MetricKpiCard label="QNN Readout" value="Estimator ⟨Z₀⟩" subtext="Plus SamplerQNN Parity Probs" highlight="cyan" />
            <MetricKpiCard label="Parameters" value={`${vqrRes.numParams} Params`} subtext={`${vqrRes.numQubits}Q · RealAmplitudes(${vqrRes.reps})`} highlight="neutral" />
            <MetricKpiCard label="Runtime" value={`${vqrRes.runtimeMs}ms`} subtext={`Optimizer: ${vqrRes.optimizer.toUpperCase()}`} highlight="amber" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">EstimatorQNN VQR Regression Fit vs Noisy Samples</span></div>
              {(() => {
                const pts = vqrRes.curve || [];
                const w = 400, h = 220, padL = 42, padR = 16, padT = 16, padB = 30;
                const xM = (x) => padL + ((x + 1) / 2) * (w - padL - padR);
                const yM = (y) => h - padB - ((Math.max(-1.4, Math.min(1.4, y)) + 1.4) / 2.8) * (h - padT - padB);
                const pClean = pts.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xM(d.x)} ${yM(d.yClean)}`).join(' ');
                const xTicks = [-1.0, -0.5, 0.0, 0.5, 1.0];
                const yTicks = [-1.0, -0.5, 0.0, 0.5, 1.0];
                return (
                  <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                    <rect x={padL} y={padT} width={w - padL - padR} height={h - padT - padB} fill="#0c0e13" stroke="rgba(255,255,255,0.16)" />
                    {yTicks.map((tv) => (
                      <g key={`y-${tv}`}>
                        <line x1={padL} y1={yM(tv)} x2={w - padR} y2={yM(tv)} stroke="rgba(148,163,184,0.12)" strokeDasharray="3,3" />
                        <text x={padL - 5} y={yM(tv) + 3} fill="#94a3b8" fontSize="7.2" textAnchor="end" fontFamily="monospace">{tv.toFixed(1)}</text>
                      </g>
                    ))}
                    {xTicks.map((tv) => (
                      <g key={`x-${tv}`}>
                        <line x1={xM(tv)} y1={padT} x2={xM(tv)} y2={h - padB} stroke="rgba(148,163,184,0.08)" />
                        <text x={xM(tv)} y={h - padB + 11} fill="#94a3b8" fontSize="7.2" textAnchor="middle" fontFamily="monospace">{tv.toFixed(1)}</text>
                      </g>
                    ))}
                    {/* Dashed red true function curve */}
                    <path d={pClean} fill="none" stroke="#ef4444" strokeDasharray="5,3" strokeWidth="1.9" />
                    {/* Discrete blue predicted points */}
                    {pts.map((d, i) => (
                      <circle key={i} cx={xM(d.x)} cy={yM(d.yPred)} r={3.4} fill="#3b82f6" stroke="#dbeafe" strokeWidth="0.7">
                        <title>{`x=${d.x}: pred=${d.yPred}, true=${d.yClean}`}</title>
                      </circle>
                    ))}
                    <rect x={padL + 6} y={padT + 5} width={118} height={28} rx="3" fill="rgba(7,7,9,0.88)" stroke="rgba(255,255,255,0.16)" />
                    <line x1={padL + 12} y1={padT + 14} x2={padL + 28} y2={padT + 14} stroke="#ef4444" strokeDasharray="4,2" strokeWidth="1.8" />
                    <text x={padL + 33} y={padT + 17} fill="#e2e8f0" fontSize="7.3">True f(x)</text>
                    <circle cx={padL + 20} cy={padT + 25} r={2.8} fill="#3b82f6" />
                    <text x={padL + 33} y={padT + 28} fill="#e2e8f0" fontSize="7.3">VQR Predicted</text>
                    <text x={(padL + w - padR) / 2} y={h - 6} fill="#94a3b8" fontSize="8.2" textAnchor="middle">Input x (scaled domain [-1, 1])</text>
                  </svg>
                );
              })()}
            </div>

            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">SamplerQNN Parity Probabilities P(even) vs P(odd)</span></div>
              <div style={{ maxHeight: '215px', overflowY: 'auto' }}>
                <table className="lab-table" style={{ fontSize: '0.68rem' }}>
                  <thead>
                    <tr><th>x</th><th>Est ⟨Z₀⟩</th><th>P(Even Parity)</th><th>P(Odd Parity)</th></tr>
                  </thead>
                  <tbody>
                    {vqrRes.curve.filter((_, i) => i % 2 === 0).map((row, idx) => (
                      <tr key={idx}>
                        <td style={{ fontFamily: 'monospace' }}>{row.x}</td>
                        <td style={{ fontFamily: 'monospace', color: 'var(--lab-emerald)' }}>{row.yPred}</td>
                        <td style={{ fontFamily: 'monospace', color: 'var(--lab-cyan)' }}>{row.samplerEvenProb}</td>
                        <td style={{ fontFamily: 'monospace', color: 'var(--lab-amber)' }}>{row.samplerOddProb}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
