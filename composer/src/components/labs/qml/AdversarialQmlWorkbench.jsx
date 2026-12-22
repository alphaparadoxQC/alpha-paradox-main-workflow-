import React, { useState, useRef, useEffect } from 'react';
import {
  PLUS_MINUS_CLASSES,
  runAdversarialQmlExperiment
} from '../../../quantum-engine/labs/adversarial-qml-engine';
import { runBackendAdversarialQml } from '../../../quantum-engine/labs/dataset-registry';
import CustomArtifactEvalStrip from '../common/CustomArtifactEvalStrip';
import MetricKpiCard from '../common/MetricKpiCard';

function Pixel16Canvas({ matrix, size = 92, mode = 'gray' }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !matrix || !matrix.length) return;
    const ctx = canvas.getContext('2d');
    const N = matrix.length;
    const cell = canvas.width / N;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const v = matrix[r]?.[c] ?? 0;
        if (mode === 'delta') {
          // Signed perturbation heatmap: positive = cyan/blue, negative = red/amber
          const mag = Math.min(1, Math.abs(v) * 6.5);
          if (v >= 0) ctx.fillStyle = `rgb(${Math.round(mag * 40)},${Math.round(mag * 210)},${Math.round(mag * 255)})`;
          else ctx.fillStyle = `rgb(${Math.round(mag * 245)},${Math.round(mag * 75)},25)`;
        } else {
          const g = Math.round(Math.max(0, Math.min(1, v)) * 255);
          ctx.fillStyle = `rgb(${g},${g},${g})`;
        }
        ctx.fillRect(c * cell, r * cell, cell + 0.5, cell + 0.5);
      }
    }
  }, [matrix, mode]);

  return (
    <canvas
      ref={ref}
      width={128}
      height={128}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '4px',
        border: '1px solid var(--lab-border)',
        background: '#050507',
        imageRendering: 'pixelated',
        display: 'block',
        margin: '0 auto'
      }}
    />
  );
}

export default function AdversarialQmlWorkbench() {
  const [numQubits, setNumQubits] = useState(6);
  const [numLayers, setNumLayers] = useState(10);
  const [attackType, setAttackType] = useState('pgd');
  const [epsilon, setEpsilon] = useState(0.12);
  const [pgdIters, setPgdIters] = useState(6);
  const [lipschitzLambda, setLipschitzLambda] = useState(0.002);

  const [result, setResult] = useState(() =>
    runAdversarialQmlExperiment({
      numQubits: 6,
      numLayers: 10,
      epochs: 6,
      retrainEpochs: 3,
      attackType: 'pgd',
      epsilon: 0.12,
      alpha: 0.03,
      pgdIters: 6,
      lipschitzLambda: 0.002,
      seed: 1337
    })
  );
  const [pyRes, setPyRes] = useState(null);
  const [pyLoading, setPyLoading] = useState(false);
  const [pyError, setPyError] = useState(null);

  const runBrowser = (overrides = {}) => {
    setPyRes(null);
    setPyError(null);
    const q = overrides.numQubits ?? numQubits;
    const l = overrides.numLayers ?? numLayers;
    const at = overrides.attackType ?? attackType;
    const eps = overrides.epsilon ?? epsilon;
    const iters = overrides.pgdIters ?? pgdIters;
    const lip = overrides.lipschitzLambda ?? lipschitzLambda;
    setResult(
      runAdversarialQmlExperiment({
        numQubits: q,
        numLayers: l,
        epochs: 6,
        retrainEpochs: 3,
        attackType: at,
        epsilon: eps,
        alpha: Number((eps / 4).toFixed(4)),
        pgdIters: iters,
        lipschitzLambda: lip,
        seed: 1337
      })
    );
  };

  const handleVerifyPython = async () => {
    setPyLoading(true);
    setPyError(null);
    try {
      const out = await runBackendAdversarialQml({
        num_qubits: numQubits,
        num_layers: Math.min(16, numLayers),
        epochs: 6,
        retrain_epochs: 3,
        attack_type: attackType,
        epsilon,
        alpha: Number((epsilon / 4).toFixed(4)),
        pgd_iters: pgdIters,
        lipschitz_lambda: lipschitzLambda,
        seed: 1337
      });
      setPyRes(out);
    } catch (e) {
      setPyError(e.message || 'Python backend unavailable.');
    } finally {
      setPyLoading(false);
    }
  };

  const qmlBenign = pyRes?.qml_benign_acc ?? result.qmlBenignAcc;
  const qmlAdvBefore = pyRes?.qml_adv_acc_before ?? result.qmlAdvAccBefore;
  const qmlAdvTransfer = pyRes?.qml_adv_acc_transfer ?? result.qmlAdvAccTransfer;
  const qmlAdvFresh = pyRes?.qml_adv_acc_fresh ?? result.qmlAdvAccFresh;
  const mlpBenign = pyRes?.classical_mlp_benign_acc ?? result.classicalMlpBenignAcc;
  const mlpAdv = pyRes?.classical_mlp_adv_acc ?? result.classicalMlpAdvAcc;
  const weightNorm = pyRes?.weight_l2_norm ?? result.weightL2Norm;
  const runtimeMs = pyRes?.runtime_ms ?? result.runtimeMs;

  const visSamples = pyRes?.visual_samples
    ? pyRes.visual_samples.map(v => ({
        classId: v.class_id,
        symbol: v.symbol,
        name: v.name,
        cleanImage: v.clean_image,
        perturbation: v.perturbation,
        advImage: v.adv_image,
        benignPred: v.benign_pred,
        advPredBefore: v.adv_pred_before,
        advPredAfter: v.adv_pred_after
      }))
    : result.visualSamples;

  const hist = pyRes?.history
    ? pyRes.history.map(h => ({
        phase: h.phase,
        epoch: h.epoch,
        trainLoss: h.train_loss,
        valLoss: h.val_loss,
        trainAcc: h.train_acc,
        valAcc: h.val_acc
      }))
    : result.history;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <CustomArtifactEvalStrip tier="btech" topic="vision" label="Train & Segment Uploaded Vision Batch" />
      {/* Header & Controls */}
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div>
            <div style={{ fontSize: '0.84rem', fontWeight: '600', color: '#f4f4f5' }}>
              Adversarial Attacks &amp; Robustness for QML (PlusMinus 16×16 · StronglyEntanglingLayers)
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', marginTop: '2px' }}>
              Wendlinger, Tscharke &amp; Debus: White-box PGD / FGSM input-gradient attacks ∇ₓℒ, Fixed Adversarial Retraining, Lipschitz Regularization &amp; Classical MLP benchmark.
            </div>
          </div>
          <span style={{ fontSize: '0.66rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>
            Single-Pass Adjoint: ∇wℒ + ∇bℒ + ∇ₓℒ ({pyRes ? 'Python NumPy' : 'Browser Float64'})
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Circuit:
            <select
              className="lab-select"
              value={`${numQubits}_${numLayers}`}
              onChange={(e) => {
                const [q, l] = e.target.value.split('_').map(Number);
                setNumQubits(q);
                setNumLayers(l);
                runBrowser({ numQubits: q, numLayers: l });
              }}
              style={{ marginLeft: '5px' }}
            >
              <option value="4_8">4Q × 8L (Fast)</option>
              <option value="6_10">6Q × 10L (Balanced)</option>
              <option value="8_16">8Q × 16L (Re-Upload)</option>
              <option value="8_32">8Q × 32L (Notebook 3× Re-Upload)</option>
            </select>
          </label>

          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Attack:
            <select
              className="lab-select"
              value={attackType}
              onChange={(e) => {
                const at = e.target.value;
                setAttackType(at);
                runBrowser({ attackType: at });
              }}
              style={{ marginLeft: '5px' }}
            >
              <option value="pgd">PGD (Multi-Step L∞)</option>
              <option value="fgsm">FGSM (Single-Step L∞)</option>
            </select>
          </label>

          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Perturbation ε: {epsilon.toFixed(2)}
            <input
              type="range"
              min="0.02"
              max="0.22"
              step="0.02"
              value={epsilon}
              onChange={(e) => setEpsilon(Number(e.target.value))}
              style={{ marginLeft: '6px', width: '75px' }}
            />
          </label>

          {attackType === 'pgd' && (
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              PGD Iters: {pgdIters}
              <input
                type="range"
                min="2"
                max="12"
                step="2"
                value={pgdIters}
                onChange={(e) => setPgdIters(Number(e.target.value))}
                style={{ marginLeft: '6px', width: '55px' }}
              />
            </label>
          )}

          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Lipschitz λ‖W‖²: {lipschitzLambda.toFixed(3)}
            <input
              type="range"
              min="0"
              max="0.02"
              step="0.002"
              value={lipschitzLambda}
              onChange={(e) => setLipschitzLambda(Number(e.target.value))}
              style={{ marginLeft: '6px', width: '70px' }}
            />
          </label>

          <button className="lab-action-btn primary" onClick={() => runBrowser()} style={{ fontSize: '0.74rem', padding: '6px 12px' }}>
            Run Attack &amp; Defense
          </button>

          <button
            className="lab-action-btn"
            onClick={handleVerifyPython}
            disabled={pyLoading}
            style={{ marginLeft: 'auto', fontSize: '0.7rem', background: 'rgba(16,185,129,0.16)', borderColor: 'rgba(16,185,129,0.4)' }}
          >
            {pyLoading ? 'Running Python...' : 'Verify on Python (NumPy Adjoint)'}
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
          label="Clean Benign Accuracy"
          value={`${qmlBenign}% QML · ${mlpBenign}% MLP`}
          subtext={`${numQubits}Q StronglyEntanglingLayers (${result.numParams} params)`}
          highlight="cyan"
        />
        <MetricKpiCard
          label={`Under ${attackType.toUpperCase()} (ε=${epsilon.toFixed(2)})`}
          value={`${qmlAdvBefore}% QML · ${mlpAdv}% MLP`}
          subtext="Clean models before defense"
          highlight="red"
        />
        <MetricKpiCard
          label="After Adversarial Retrain"
          value={`${qmlAdvTransfer}% Transfer · ${qmlAdvFresh}% Fresh`}
          subtext="Fixes notebook gen_batches(num_train) skip bug"
          highlight="emerald"
        />
        <MetricKpiCard
          label="Lipschitz Norm ‖W‖₂"
          value={`${weightNorm}`}
          subtext={`λ=${lipschitzLambda.toFixed(3)} · Runtime ${runtimeMs} ms`}
          highlight="amber"
        />
      </div>

      {/* 4-Class PlusMinus Adversarial Sample Grid */}
      <div className="lab-card">
        <div className="lab-card-header">
          <span className="lab-card-title">PlusMinus (16×16) Visual Attack &amp; Defense Audit: Clean x → Perturbation δ (×6.5) → Attacked x + δ</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.9rem', marginTop: '6px' }}>
          {visSamples.map((s) => {
            const benignOk = s.benignPred === s.classId;
            const advBeforeOk = s.advPredBefore === s.classId;
            const advAfterOk = s.advPredAfter === s.classId;
            return (
              <div key={s.classId} style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px', textAlign: 'center' }}>
                <div style={{ fontSize: '0.74rem', fontWeight: '700', color: '#f4f4f5', marginBottom: '6px' }}>
                  True: {s.name}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', alignItems: 'center' }}>
                  <div>
                    <Pixel16Canvas matrix={s.cleanImage} size={68} mode="gray" />
                    <div style={{ fontSize: '0.58rem', color: 'var(--lab-text-secondary)', marginTop: '3px' }}>Clean x</div>
                  </div>
                  <div>
                    <Pixel16Canvas matrix={s.perturbation} size={68} mode="delta" />
                    <div style={{ fontSize: '0.58rem', color: '#38bdf8', marginTop: '3px' }}>Noise δ</div>
                  </div>
                  <div>
                    <Pixel16Canvas matrix={s.advImage} size={68} mode="gray" />
                    <div style={{ fontSize: '0.58rem', color: '#f59e0b', marginTop: '3px' }}>x + δ</div>
                  </div>
                </div>
                <div style={{ fontSize: '0.64rem', fontFamily: 'var(--lab-font-mono)', marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <span style={{ color: benignOk ? 'var(--lab-emerald)' : 'var(--lab-red)' }}>
                    Benign Pred: {PLUS_MINUS_CLASSES[s.benignPred]?.symbol}
                  </span>
                  <span style={{ color: advBeforeOk ? 'var(--lab-emerald)' : 'var(--lab-red)' }}>
                    Attacked: {PLUS_MINUS_CLASSES[s.advPredBefore]?.symbol}
                  </span>
                  <span style={{ color: advAfterOk ? 'var(--lab-emerald)' : 'var(--lab-amber)' }}>
                    Retrained: {PLUS_MINUS_CLASSES[s.advPredAfter]?.symbol}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Dual Charts: Training + Retraining Curve & Epsilon Sweep QML vs Classical */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Clean Training → Adversarial Retraining Accuracy (%)</span>
          </div>
          {hist.length > 0 && (() => {
            const w = 440, h = 190, padL = 38, padR = 14, padT = 14, padB = 26;
            const pw = w - padL - padR, ph = h - padT - padB;
            const xAt = (i) => padL + (hist.length <= 1 ? 0 : (i / (hist.length - 1)) * pw);
            const yA = (a) => padT + ph - (a / 100) * ph;
            const trPath = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yA(d.trainAcc).toFixed(1)}`).join(' ');
            const vaPath = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yA(d.valAcc).toFixed(1)}`).join(' ');
            const retrainStart = hist.findIndex(d => d.phase === 'adv_retrain');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={padL} y={padT} width={pw} height={ph} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                {retrainStart > 0 && (
                  <line x1={xAt(retrainStart)} y1={padT} x2={xAt(retrainStart)} y2={padT + ph} stroke="#f59e0b" strokeDasharray="3,3" />
                )}
                <path d={trPath} fill="none" stroke="#10b981" strokeWidth="2.2" />
                <path d={vaPath} fill="none" stroke="#38bdf8" strokeWidth="2.0" strokeDasharray="4,3" />
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">Epochs (Clean → Adversarial Retraining Split)</text>
              </svg>
            );
          })()}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '18px', fontSize: '0.66rem', marginTop: '6px' }}>
            <span style={{ color: '#10b981' }}>— Train Acc</span>
            <span style={{ color: '#38bdf8' }}>- - Validation Acc</span>
            <span style={{ color: '#f59e0b' }}>┆ Adv Retraining Start</span>
          </div>
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Robustness Sweep ε ∈ [0, 0.16]: QML vs Classical MLP</span>
          </div>
          {result.epsilonSweep?.length > 0 && (() => {
            const sw = result.epsilonSweep;
            const w = 440, h = 190, padL = 38, padR = 14, padT = 14, padB = 26;
            const pw = w - padL - padR, ph = h - padT - padB;
            const xAt = (i) => padL + (i / (sw.length - 1)) * pw;
            const yA = (a) => padT + ph - (a / 100) * ph;
            const cQmlPath = sw.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yA(d.cleanQmlAcc).toFixed(1)}`).join(' ');
            const dQmlPath = sw.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yA(d.defendedQmlAcc).toFixed(1)}`).join(' ');
            const mlpPath = sw.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yA(d.classicalMlpAcc).toFixed(1)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={padL} y={padT} width={pw} height={ph} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                <path d={cQmlPath} fill="none" stroke="#38bdf8" strokeWidth="2.0" />
                <path d={dQmlPath} fill="none" stroke="#10b981" strokeWidth="2.4" />
                <path d={mlpPath} fill="none" stroke="#ef4444" strokeWidth="2.0" strokeDasharray="4,3" />
                {sw.map((d, i) => (
                  <text key={i} x={xAt(i)} y={h - 6} fill="#94a3b8" fontSize="8" textAnchor="middle" fontFamily="monospace">{d.epsilon.toFixed(2)}</text>
                ))}
              </svg>
            );
          })()}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '16px', fontSize: '0.66rem', marginTop: '6px' }}>
            <span style={{ color: '#10b981' }}>— Defended QML</span>
            <span style={{ color: '#38bdf8' }}>— Clean QML</span>
            <span style={{ color: '#ef4444' }}>- - Classical MLP (256→16→4)</span>
          </div>
        </div>
      </div>

      {/* Pedagogical Audit Note */}
      <div className="lab-card" style={{ padding: '10px 14px', fontSize: '0.7rem', color: 'var(--lab-text-secondary)', lineHeight: 1.5 }}>
        <strong style={{ color: 'var(--lab-amber)' }}>Notebook Bug Fixed &amp; Lipschitz Insight:</strong> In PennyLane&apos;s original <code>tutorial_adversarial_attacks_QML.ipynb</code> retraining loop, <code>gen_batches(num_train, num_batches)</code> still used <code>num_train = 200</code> after concatenating <code>adv_dataset</code>, so the adversarial examples at indices <code>200..219</code> were never sampled! Our engine shuffles over the full union <code>X_train ∪ X_adv</code> and also adds Wendlinger et al.&apos;s <code>λ‖W‖₂²</code> Lipschitz weight regularizer to suppress input sensitivity <code>‖∇ₓℒ‖</code>.
      </div>
    </div>
  );
}
