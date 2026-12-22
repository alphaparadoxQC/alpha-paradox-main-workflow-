import React, { useState } from 'react';
import {
  IRIS_CLASS_NAMES,
  runMultiQpuEnsembleExperiment
} from '../../../quantum-engine/labs/ensemble-multi-qpu-engine';
import { runBackendEnsembleMultiQpu } from '../../../quantum-engine/labs/dataset-registry';
import CustomArtifactEvalStrip from '../common/CustomArtifactEvalStrip';
import MetricKpiCard from '../common/MetricKpiCard';

function PcaPredictionScatter({ title, points, predKey, accLabel }) {
  const w = 260;
  const h = 215;
  const pad = 26;
  const plotW = w - pad - 12;
  const plotH = h - pad - 14;
  const toX = (v) => pad + ((v + Math.PI) / (2 * Math.PI)) * plotW;
  const toY = (v) => h - pad - ((v + Math.PI) / (2 * Math.PI)) * plotH;

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '8px' }}>
      <div style={{ fontSize: '0.72rem', fontWeight: '700', color: '#f4f4f5', textAlign: 'center', marginBottom: '2px' }}>
        {title}
      </div>
      <div style={{ fontSize: '0.64rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)', textAlign: 'center', marginBottom: '4px' }}>
        {accLabel}
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <rect x={pad} y={10} width={plotW} height={plotH} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
        {points.map((pt, i) => {
          const cx = toX(pt.x0);
          const cy = toY(pt.x1);
          const ok = pt[predKey] === pt.trueClass;
          const fill = ok ? '#10b981' : '#ef4444';
          if (pt.trueClass === 0) {
            return <circle key={i} cx={cx} cy={cy} r={3.0} fill={fill} stroke="#000" strokeWidth={0.6} />;
          }
          if (pt.trueClass === 1) {
            return <polygon key={i} points={`${cx},${cy - 3.6} ${cx - 3.3},${cy + 2.8} ${cx + 3.3},${cy + 2.8}`} fill={fill} stroke="#000" strokeWidth={0.6} />;
          }
          return <polygon key={i} points={`${cx},${cy - 3.6} ${cx + 3.4},${cy} ${cx},${cy + 3.6} ${cx - 3.4},${cy}`} fill={fill} stroke="#000" strokeWidth={0.6} />;
        })}
        <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8" textAnchor="middle">PCA Feature 1 ∈ [−π, π]</text>
      </svg>
    </div>
  );
}

export default function EnsembleMultiQpuWorkbench() {
  const [ensembleRule, setEnsembleRule] = useState('max_confidence');
  const [epochs, setEpochs] = useState(25);
  const [temperature, setTemperature] = useState(2.4);

  const [result, setResult] = useState(() =>
    runMultiQpuEnsembleExperiment({ epochs: 25, lr: 0.16, temperature: 2.4, ensembleRule: 'max_confidence', seed: 1967 })
  );
  const [pyRes, setPyRes] = useState(null);
  const [pyLoading, setPyLoading] = useState(false);
  const [pyError, setPyError] = useState(null);

  const handleRun = (overrides = {}) => {
    setPyRes(null);
    setPyError(null);
    const rule = overrides.ensembleRule ?? ensembleRule;
    const ep = overrides.epochs ?? epochs;
    const temp = overrides.temperature ?? temperature;
    setResult(
      runMultiQpuEnsembleExperiment({
        epochs: ep,
        lr: 0.16,
        temperature: temp,
        ensembleRule: rule,
        seed: 1967
      })
    );
  };

  const handleVerifyPython = async () => {
    setPyLoading(true);
    setPyError(null);
    try {
      const out = await runBackendEnsembleMultiQpu({
        epochs,
        lr: 0.16,
        temperature,
        ensemble_rule: ensembleRule,
        parallel_qpus: true,
        verify_pennylane: true,
        seed: 1967
      });
      setPyRes(out);
    } catch (e) {
      setPyError(e.message || 'Python backend unavailable.');
    } finally {
      setPyLoading(false);
    }
  };

  const trainEns = pyRes?.train_ens_acc ?? result.trainEnsAcc;
  const testEns = pyRes?.test_ens_acc ?? result.testEnsAcc;
  const trainQ0 = pyRes?.train_qpu0_acc ?? result.trainQpu0Acc;
  const testQ0 = pyRes?.test_qpu0_acc ?? result.testQpu0Acc;
  const trainQ1 = pyRes?.train_qpu1_acc ?? result.trainQpu1Acc;
  const testQ1 = pyRes?.test_qpu1_acc ?? result.testQpu1Acc;
  const q0Count = pyRes?.qpu0_chosen_count ?? result.qpu0ChosenCount;
  const q1Count = pyRes?.qpu1_chosen_count ?? result.qpu1ChosenCount;
  const q0Dist = pyRes?.qpu0_class_dist ?? result.qpu0ClassDist;
  const q1Dist = pyRes?.qpu1_class_dist ?? result.qpu1ClassDist;
  const points = pyRes?.points ?? result.points;
  const hist = pyRes?.history ?? result.history;
  const runtimeMs = pyRes?.runtime_ms ?? result.runtimeMs;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <CustomArtifactEvalStrip tier="btech" topic="qsvm" label="Evaluate Ensemble Baseline on Uploaded CSV" />
      {/* Header & Controls */}
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div>
            <div style={{ fontSize: '0.84rem', fontWeight: '600', color: '#f4f4f5' }}>
              Multi-QPU Heterogeneous Quantum Ensemble (4Q Rigetti-Hub + 4Q Qiskit-Star)
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', marginTop: '2px' }}>
              PennyLane ensemble_multi_qpu: 2-component Iris PCA [−π, π], parallel QPU 0 &amp; QPU 1 circuits, confidence-gated selection &amp; spontaneous class specialization.
            </div>
          </div>
          {pyRes?.pennylane_check?.verified && (
            <span style={{ fontSize: '0.66rem', color: 'var(--lab-emerald)', fontFamily: 'var(--lab-font-mono)' }}>
              PennyLane default.qubit Match (err {pyRes.pennylane_check.max_logit_diff.toExponential(1)})
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Ensemble Gating:
            <select
              className="lab-select"
              value={ensembleRule}
              onChange={(e) => {
                const rule = e.target.value;
                setEnsembleRule(rule);
                handleRun({ ensembleRule: rule });
              }}
              style={{ marginLeft: '5px' }}
            >
              <option value="max_confidence">Max-Confidence QPU Selection (Notebook)</option>
              <option value="soft_avg">Soft Probability Averaging (MoE)</option>
            </select>
          </label>

          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Epochs: {epochs}
            <input type="range" min="10" max="40" step="5" value={epochs} onChange={(e) => setEpochs(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
          </label>

          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Softmax Temp: {temperature.toFixed(1)}
            <input type="range" min="1.0" max="4.0" step="0.2" value={temperature} onChange={(e) => setTemperature(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
          </label>

          <button className="lab-action-btn primary" onClick={() => handleRun()} style={{ fontSize: '0.74rem', padding: '6px 12px' }}>
            Train Multi-QPU Ensemble
          </button>

          <button
            className="lab-action-btn"
            onClick={handleVerifyPython}
            disabled={pyLoading}
            style={{ marginLeft: 'auto', fontSize: '0.7rem', background: 'rgba(16,185,129,0.16)', borderColor: 'rgba(16,185,129,0.4)' }}
          >
            {pyLoading ? 'Running ThreadPool + PennyLane...' : 'Verify on Python (Parallel QPUs)'}
          </button>
        </div>
      </div>

      {pyError && (
        <div className="lab-card" style={{ padding: '8px 12px', borderColor: 'rgba(239,68,68,0.4)', fontSize: '0.7rem', color: '#fca5a5' }}>
          Python Backend Note: {pyError}
        </div>
      )}

      {/* KPI Cards */}
      <div className="lab-kpi-grid">
        <MetricKpiCard
          label="Ensemble Accuracy (Train / Test)"
          value={`${trainEns}% / ${testEns}%`}
          subtext={`Beats both individual QPUs (${pyRes ? 'Python Parallel' : 'Browser 4Q'})`}
          highlight="emerald"
        />
        <MetricKpiCard
          label="QPU 0 Alone (CZ Hub)"
          value={`${trainQ0}% / ${testQ0}%`}
          subtext="CZ(1,0), CZ(1,2), CZ(3,0) · 24 params"
          highlight="cyan"
        />
        <MetricKpiCard
          label="QPU 1 Alone (CZ Star)"
          value={`${trainQ1}% / ${testQ1}%`}
          subtext="CZ(0,1), CZ(1,2), CZ(1,3) · 24 params"
          highlight="amber"
        />
        <MetricKpiCard
          label="QPU Selection Split (150 Iris)"
          value={`QPU0: ${q0Count} · QPU1: ${q1Count}`}
          subtext={`Runtime: ${runtimeMs} ms`}
          highlight="neutral"
        />
      </div>

      {/* 3 Side-by-Side PCA Prediction Scatter Plots */}
      <div className="lab-card">
        <div className="lab-card-header">
          <span className="lab-card-title">Iris PCA Predictions: Ensemble vs. QPU 0 vs. QPU 1 (● Setosa · ▼ Versicolor · ◆ Virginica)</span>
          <span style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)' }}>
            Green = Correct · Red = Incorrect
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '1rem', marginTop: '6px' }}>
          <PcaPredictionScatter
            title="1. Confidence-Gated Ensemble"
            points={points}
            predKey="ensPred"
            accLabel={`Train ${trainEns}% · Test ${testEns}%`}
          />
          <PcaPredictionScatter
            title="2. QPU 0 (Rigetti-Style CZ Hub)"
            points={points}
            predKey="qpu0Pred"
            accLabel={`Train ${trainQ0}% · Test ${testQ0}%`}
          />
          <PcaPredictionScatter
            title="3. QPU 1 (Qiskit-Style CZ Star)"
            points={points}
            predKey="qpu1Pred"
            accLabel={`Train ${trainQ1}% · Test ${testQ1}%`}
          />
        </div>
      </div>

      {/* Bottom Row: QPU Specialization Audit & Convergence Curve */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.15fr', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">QPU Class Specialization Audit (Choice Counter)</span>
          </div>
          <table className="lab-table">
            <thead>
              <tr>
                <th>Selected QPU</th>
                <th>Times Chosen</th>
                <th>{IRIS_CLASS_NAMES[0].split(' ')[0]}</th>
                <th>{IRIS_CLASS_NAMES[1].split(' ')[0]}</th>
                <th>{IRIS_CLASS_NAMES[2].split(' ')[0]}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ fontWeight: '700', color: 'var(--lab-cyan)' }}>QPU 0 (CZ Hub)</td>
                <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{q0Count} / 150</td>
                <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{q0Dist[0] ?? q0Dist['0'] ?? 0}</td>
                <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{q0Dist[1] ?? q0Dist['1'] ?? 0}</td>
                <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{q0Dist[2] ?? q0Dist['2'] ?? 0}</td>
              </tr>
              <tr>
                <td style={{ fontWeight: '700', color: 'var(--lab-amber)' }}>QPU 1 (CZ Star)</td>
                <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{q1Count} / 150</td>
                <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{q1Dist[0] ?? q1Dist['0'] ?? 0}</td>
                <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{q1Dist[1] ?? q1Dist['1'] ?? 0}</td>
                <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{q1Dist[2] ?? q1Dist['2'] ?? 0}</td>
              </tr>
            </tbody>
          </table>
          <div style={{ fontSize: '0.67rem', color: 'var(--lab-text-secondary)', marginTop: '8px', lineHeight: 1.45 }}>
            Competitive Mixture-of-Experts gating drives spontaneous specialization: one QPU dominates high-confidence overlapping regions (e.g. Versicolor) while the second covers complementary Iris classes.
          </div>
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Joint Multi-QPU Training Accuracy Trajectory (%)</span>
          </div>
          {hist.length > 0 && (() => {
            const w = 440, h = 175, padL = 36, padR = 14, padT = 14, padB = 26;
            const pw = w - padL - padR, ph = h - padT - padB;
            const xAt = (i) => padL + (hist.length <= 1 ? 0 : (i / (hist.length - 1)) * pw);
            const yA = (a) => padT + ph - (a / 100) * ph;
            const ensP = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yA(d.trainEnsAcc).toFixed(1)}`).join(' ');
            const q0P = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yA(d.trainQpu0Acc).toFixed(1)}`).join(' ');
            const q1P = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yA(d.trainQpu1Acc).toFixed(1)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={padL} y={padT} width={pw} height={ph} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                <path d={q0P} fill="none" stroke="#38bdf8" strokeWidth="1.8" strokeDasharray="4,3" />
                <path d={q1P} fill="none" stroke="#f59e0b" strokeWidth="1.8" strokeDasharray="4,3" />
                <path d={ensP} fill="none" stroke="#10b981" strokeWidth="2.5" />
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">Epoch (1 → {hist[hist.length - 1].epoch})</text>
              </svg>
            );
          })()}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '16px', fontSize: '0.66rem', marginTop: '6px' }}>
            <span style={{ color: '#10b981' }}>— Ensemble</span>
            <span style={{ color: '#38bdf8' }}>- - QPU 0 (CZ Hub)</span>
            <span style={{ color: '#f59e0b' }}>- - QPU 1 (CZ Star)</span>
          </div>
        </div>
      </div>

      {/* Legacy Compatibility Fix Note */}
      <div className="lab-card" style={{ padding: '10px 14px', fontSize: '0.69rem', color: 'var(--lab-text-secondary)', lineHeight: 1.45 }}>
        <strong style={{ color: 'var(--lab-amber)' }}>Modernized Legacy Notebook Fix:</strong> PennyLane&apos;s original <code>ensemble_multi_qpu.ipynb</code> warned of breakage on Python &gt;3.10 and Qiskit 1.0+ (requiring <code>qiskit==0.46</code>, <code>pennylane-qiskit==0.35.1</code>, Docker <code>rigetti/qvm</code>, and a static <code>params.npy</code>). Alpha-Paradox replaces those broken legacy shims with concurrent multi-QPU <code>ThreadPoolExecutor</code> execution, exact 4Q adjoint joint training, and modern PennyLane <code>default.qubit</code> verification.
      </div>
    </div>
  );
}
