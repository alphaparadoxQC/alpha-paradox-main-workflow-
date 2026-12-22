import React, { useState, useEffect, useRef } from 'react';
import { runTfqGradientsExperiment } from '../../../quantum-engine/labs/tfq-gradients-engine';
import { runBackendTfqGradients } from '../../../quantum-engine/labs/dataset-registry';
import MetricKpiCard from '../common/MetricKpiCard';

export default function TfqGradientsWorkbench() {
  const [alpha, setAlpha] = useState(0.3);
  const [gridSpacing, setGridSpacing] = useState(0.01);
  const [repetitions, setRepetitions] = useState(500);
  const [noiseP, setNoiseP] = useState(0.01);
  const [differentiator, setDifferentiator] = useState('parameter_shift');
  const [observableMode, setObservableMode] = useState('pauli_x');
  const [targetOffset, setTargetOffset] = useState(0.2);
  const [learningRate, setLearningRate] = useState(0.05);
  const [fitSteps, setFitSteps] = useState(30);

  const [res, setRes] = useState(() =>
    runTfqGradientsExperiment({
      alpha: 0.3,
      gridSpacing: 0.01,
      repetitions: 500,
      noiseP: 0.01,
      differentiator: 'parameter_shift',
      observableMode: 'pauli_x',
      targetOffset: 0.2,
      learningRate: 0.05,
      fitSteps: 30,
    })
  );

  const [pyRes, setPyRes] = useState(null);
  const [pyLoading, setPyLoading] = useState(false);
  const [pyError, setPyError] = useState(null);

  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      setRes(
        runTfqGradientsExperiment({
          alpha,
          gridSpacing,
          repetitions,
          noiseP,
          differentiator,
          observableMode,
          targetOffset,
          learningRate,
          fitSteps,
        })
      );
    }, 60);
    return () => clearTimeout(timer);
  }, [alpha, gridSpacing, repetitions, noiseP, differentiator, observableMode, targetOffset, learningRate, fitSteps]);

  const handleVerifyPython = async () => {
    setPyLoading(true);
    setPyError(null);
    try {
      const data = await runBackendTfqGradients({
        alpha,
        grid_spacing: gridSpacing,
        repetitions,
        noise_p: noiseP,
        differentiator,
        observable_mode: observableMode,
        target_offset: targetOffset,
        learning_rate: learningRate,
        fit_steps: fitSteps,
      });
      setPyRes(data);
    } catch (err) {
      setPyError(err.message || 'Python TFQ Gradients backend unavailable.');
    } finally {
      setPyLoading(false);
    }
  };

  const sp = res.singlePoint;
  const sf = res.sineFit;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Live Interactive Controls */}
      <div className="lab-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--lab-text-secondary)' }}>Curriculum Track:</span>
            <select className="lab-select" value={differentiator} onChange={(e) => setDifferentiator(e.target.value)} style={{ fontSize: '0.71rem' }}>
              <option value="parameter_shift">ParameterShift (s=0.5, Unbiased)</option>
              <option value="forward_difference">ForwardDifference (ε Grid)</option>
              <option value="central_difference">CentralDifference (2ε Symmetric)</option>
              <option value="adjoint">Adjoint (Exact Analytic)</option>
            </select>

            <select className="lab-select" value={observableMode} onChange={(e) => setObservableMode(e.target.value)} style={{ fontSize: '0.71rem' }}>
              <option value="pauli_x">Observable: X (⟨Y^α|X|Y^α⟩ = sin πα)</option>
              <option value="pauli_z">Observable: Z (⟨Y^α|Z|Y^α⟩ = cos πα)</option>
              <option value="multi_xz">Multi-Obs: [X, Z] (Additive Backprop)</option>
            </select>
          </div>

          <button
            className="lab-action-btn"
            onClick={handleVerifyPython}
            disabled={pyLoading}
            style={{ fontSize: '0.70rem', padding: '6px 12px' }}
          >
            {pyLoading ? 'Running 2×2 Density Matrix...' : 'Verify Python Density Matrix (Cirq Noise)'}
          </button>
        </div>

        <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: '0.71rem', color: 'var(--lab-text-secondary)' }}>
            Probe α={alpha.toFixed(2)}:
            <input type="range" min="0.0" max="2.0" step="0.05" value={alpha} onChange={(e) => setAlpha(Number(e.target.value))} style={{ marginLeft: '6px', width: '85px' }} />
          </label>
          <label style={{ fontSize: '0.71rem', color: 'var(--lab-text-secondary)' }}>
            Grid ε={gridSpacing.toFixed(3)}:
            <input type="range" min="0.002" max="0.10" step="0.002" value={gridSpacing} onChange={(e) => setGridSpacing(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
          </label>
          <label style={{ fontSize: '0.71rem', color: 'var(--lab-text-secondary)' }}>
            Shots N={repetitions}:
            <input type="range" min="50" max="5000" step="50" value={repetitions} onChange={(e) => setRepetitions(Number(e.target.value))} style={{ marginLeft: '6px', width: '85px' }} />
          </label>
          <label style={{ fontSize: '0.71rem', color: 'var(--lab-text-secondary)' }}>
            Depolarize p={(noiseP * 100).toFixed(1)}%:
            <input type="range" min="0.0" max="0.20" step="0.005" value={noiseP} onChange={(e) => setNoiseP(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
          </label>
          <label style={{ fontSize: '0.71rem', color: 'var(--lab-text-secondary)' }}>
            Target φ={targetOffset.toFixed(2)}:
            <input type="range" min="-0.6" max="0.6" step="0.05" value={targetOffset} onChange={(e) => setTargetOffset(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
          </label>
          <label style={{ fontSize: '0.71rem', color: 'var(--lab-text-secondary)' }}>
            LR η={learningRate.toFixed(2)}:
            <input type="range" min="0.01" max="0.15" step="0.01" value={learningRate} onChange={(e) => setLearningRate(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
          </label>
          <label style={{ fontSize: '0.71rem', color: 'var(--lab-text-secondary)' }}>
            Steps={fitSteps}:
            <input type="range" min="10" max="60" step="5" value={fitSteps} onChange={(e) => setFitSteps(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
          </label>
        </div>

        {pyError && (
          <div style={{ fontSize: '0.68rem', color: '#f87171', fontFamily: 'var(--lab-font-mono)' }}>
            Backend error: {pyError}
          </div>
        )}
      </div>

      {/* KPI Metrics */}
      <div className="lab-kpi-grid">
        <MetricKpiCard
          label="Forward ⟨Y^α|O|Y^α⟩"
          value={sp.analyticFx.toFixed(4)}
          subtext={`Sampled (${repetitions} shots, p=${noiseP}): ${sp.sampledFx.toFixed(3)}`}
          highlight="cyan"
        />
        <MetricKpiCard
          label="Sweep Gradient RMSE"
          value={`PS ${res.psRmse} vs FD ${res.fdRmse}`}
          subtext={`Param-Shift ${res.varianceReductionRatio}× lower σ vs FD`}
          highlight="emerald"
        />
        <MetricKpiCard
          label="Multi-Obs Gradient Sum"
          value={sp.multiObsSumGrad.toFixed(4)}
          subtext={`∂X (${sp.multiObsXGrad.toFixed(2)}) + ∂Z (${sp.multiObsZGrad.toFixed(2)})`}
          highlight="amber"
        />
        <MetricKpiCard
          label="Sine Fit Offset φ*"
          value={sf.fittedOffset.toFixed(4)}
          subtext={`Target ${targetOffset.toFixed(2)} · MSE ${sf.finalLoss.toExponential(1)} (${res.runtimeMs}ms)`}
          highlight={Math.abs(sf.fittedOffset - targetOffset) < 0.02 ? 'emerald' : 'amber'}
        />
      </div>

      {/* Row 1: Section 2 Sweep — Forward Values + Shot-Noise Gradient Blow-Up */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Forward Pass: Analytic vs Sampled (repetitions={repetitions}, p={noiseP})</span>
          </div>
          {(() => {
            const pts = res.sweepCurve || [];
            const w = 460, h = 195, pad = 32;
            const xM = (xv) => pad + (xv / 5.0) * (w - 2 * pad);
            const yRange = observableMode === 'multi_xz' ? 1.6 : 1.15;
            const yM = (yv) => h - pad - ((yv + yRange) / (2 * yRange)) * (h - 2 * pad);
            const pA = pts.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xM(d.x).toFixed(1)} ${yM(d.analyticFx).toFixed(1)}`).join(' ');
            const pS = pts.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xM(d.x).toFixed(1)} ${yM(d.sampledFx).toFixed(1)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={pad} y={14} width={w - 2 * pad} height={h - pad - 14} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                <line x1={pad} y1={yM(0)} x2={w - pad} y2={yM(0)} stroke="rgba(255,255,255,0.15)" strokeDasharray="3,3" />
                <path d={pA} fill="none" stroke="#22d3ee" strokeWidth="2.2" />
                <path d={pS} fill="none" stroke="#f59e0b" strokeWidth="1.6" strokeOpacity="0.85" />
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">
                  x ∈ [0, 5] (Cyan=Analytic Expectation, Amber=Sampled DensityMatrix)
                </text>
              </svg>
            );
          })()}
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Gradients f&apos;(x): Finite Diff Shot-Noise Blow-Up vs Parameter-Shift</span>
          </div>
          {(() => {
            const pts = res.sweepCurve || [];
            const w = 460, h = 195, pad = 34;
            const maxG = Math.max(5.5, ...pts.map((d) => Math.max(Math.abs(d.sampledFdGrad), Math.abs(d.analyticGrad), Math.abs(d.sampledPsGrad))));
            const xM = (xv) => pad + (xv / 5.0) * (w - 2 * pad);
            const yM = (gv) => h - pad - ((gv + maxG) / (2 * maxG)) * (h - 2 * pad);
            const pA = pts.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xM(d.x).toFixed(1)} ${yM(d.analyticGrad).toFixed(1)}`).join(' ');
            const pFd = pts.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xM(d.x).toFixed(1)} ${yM(d.sampledFdGrad).toFixed(1)}`).join(' ');
            const pPs = pts.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xM(d.x).toFixed(1)} ${yM(d.sampledPsGrad).toFixed(1)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={pad} y={14} width={w - 2 * pad} height={h - pad - 14} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                <line x1={pad} y1={yM(0)} x2={w - pad} y2={yM(0)} stroke="rgba(255,255,255,0.15)" strokeDasharray="3,3" />
                <path d={pFd} fill="none" stroke="#ef4444" strokeWidth="1.3" strokeOpacity="0.82" />
                <path d={pA} fill="none" stroke="#22d3ee" strokeWidth="2.1" />
                <path d={pPs} fill="none" stroke="#10b981" strokeWidth="1.9" strokeDasharray="4,2" />
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">
                  Red=Sampled FD (σ≈{res.fdTheoreticalStd}) · Green=Sampled ParamShift (σ≈{res.psTheoreticalStd}) · Cyan=Analytic
                </text>
              </svg>
            );
          })()}
        </div>
      </div>

      {/* Row 2: Section 5 Sine Fit Curve + Training MSE Loss + Section 1/3/4 Audit Table */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 0.85fr 1.15fr', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Section 5: Fit sin(π(x + {targetOffset.toFixed(2)}))</span>
          </div>
          {(() => {
            const w = 330, h = 180, pad = 28;
            const xM = (xv) => pad + (xv / 2.0) * (w - 2 * pad);
            const yM = (yv) => h - pad - ((yv + 1.15) / 2.3) * (h - 2 * pad);
            const toP = (arr) => arr.map((y, i) => `${i === 0 ? 'M' : 'L'} ${xM(sf.x[i]).toFixed(1)} ${yM(y).toFixed(1)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={pad} y={12} width={w - 2 * pad} height={h - pad - 12} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                <path d={toP(sf.initialPredictions)} fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4,3" />
                <path d={toP(sf.targets)} fill="none" stroke="#22d3ee" strokeWidth="2.2" />
                {sf.finalPredictions.map((y, i) => (
                  <circle key={i} cx={xM(sf.x[i])} cy={yM(y)} r="2.7" fill="#10b981" />
                ))}
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8" textAnchor="middle">
                  Dashed=Initial (φ=0) · Cyan=Target · Green Dots=Fitted (φ={sf.fittedOffset})
                </text>
              </svg>
            );
          })()}
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Phase-Offset MSE Loss</span>
          </div>
          {(() => {
            const ls = sf.losses || [];
            const maxL = Math.max(0.05, ...ls);
            const w = 270, h = 180, pad = 28;
            const xM = (i) => pad + (i / Math.max(1, ls.length - 1)) * (w - 2 * pad);
            const yM = (l) => h - pad - (l / maxL) * (h - 2 * pad);
            const pL = ls.map((l, i) => `${i === 0 ? 'M' : 'L'} ${xM(i).toFixed(1)} ${yM(l).toFixed(1)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={pad} y={12} width={w - 2 * pad} height={h - pad - 12} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                <path d={pL} fill="none" stroke="#f59e0b" strokeWidth="2.3" />
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8" textAnchor="middle">
                  Step 0..{fitSteps} (Initial MSE {sf.initialLoss} → {sf.finalLoss.toExponential(1)})
                </text>
              </svg>
            );
          })()}
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Probe α={alpha.toFixed(2)} Differentiator Comparison</span>
          </div>
          <table className="lab-table" style={{ fontSize: '0.67rem' }}>
            <thead>
              <tr><th>Method / Observable</th><th>Value / Gradient</th><th>Error vs Exact</th></tr>
            </thead>
            <tbody>
              <tr>
                <td>Analytic Formula f&apos;(α)</td>
                <td style={{ color: '#22d3ee', fontWeight: '700' }}>{sp.analyticGrad}</td>
                <td>0.0000</td>
              </tr>
              <tr>
                <td>Clean Forward Diff (ε={gridSpacing})</td>
                <td>{sp.fdCleanGrad}</td>
                <td>{Math.abs(sp.fdCleanGrad - sp.analyticGrad).toFixed(4)}</td>
              </tr>
              <tr>
                <td style={{ color: '#ef4444' }}>Sampled FD ({repetitions} shots)</td>
                <td style={{ color: '#ef4444', fontWeight: '700' }}>{sp.fdSampledGrad}</td>
                <td>{Math.abs(sp.fdSampledGrad - sp.analyticGrad).toFixed(4)}</td>
              </tr>
              <tr>
                <td>Sampled Central Diff (2ε)</td>
                <td>{sp.cdSampledGrad}</td>
                <td>{Math.abs(sp.cdSampledGrad - sp.analyticGrad).toFixed(4)}</td>
              </tr>
              <tr>
                <td style={{ color: '#10b981', fontWeight: '700' }}>Sampled Param-Shift (s=0.5)</td>
                <td style={{ color: '#10b981', fontWeight: '700' }}>{sp.psSampledGrad}</td>
                <td>{Math.abs(sp.psSampledGrad - sp.analyticGrad).toFixed(4)}</td>
              </tr>
              <tr>
                <td style={{ color: '#f59e0b' }}>Noisy Adjoint (p={noiseP})</td>
                <td>{sp.adjGrad}</td>
                <td>{Math.abs(sp.adjGrad - sp.analyticGrad).toFixed(4)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Optional Python Density-Matrix Verification Banner */}
      {pyRes && (
        <div className="lab-card" style={{ borderColor: 'rgba(16, 185, 129, 0.45)' }}>
          <div className="lab-card-header">
            <span className="lab-card-title" style={{ color: '#34d399' }}>
              Python Backend 2×2 Density Matrix Verification ({pyRes.backend} · {pyRes.runtime_ms}ms)
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px', fontSize: '0.72rem', fontFamily: 'var(--lab-font-mono)' }}>
            <div>FD Sampled RMSE: <strong style={{ color: '#ef4444' }}>{pyRes.fd_rmse}</strong></div>
            <div>Param-Shift RMSE: <strong style={{ color: '#10b981' }}>{pyRes.ps_rmse}</strong></div>
            <div>Multi-Obs Sum: <strong style={{ color: '#f59e0b' }}>{pyRes.single_point.multi_obs_sum_grad}</strong></div>
            <div>Sine Fitted φ*: <strong style={{ color: '#22d3ee' }}>{pyRes.sine_fit.fitted_offset} (MSE {pyRes.sine_fit.final_loss})</strong></div>
          </div>
        </div>
      )}
    </div>
  );
}
