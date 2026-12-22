import React, { useState, useMemo } from 'react';
import {
  runQbmVsRbm,
  runQuantumReinforcementLearning,
  runQnlpDiscocatClassifier,
  runQuantumBayesianNetwork,
  runQuantumReservoirForecasting
} from '../../../quantum-engine/labs/mtech-probabilistic-nlp-engine';
import MetricKpiCard from '../common/MetricKpiCard';
import TfqQrlWorkbench from './TfqQrlWorkbench';

export default function MTechQmlWorkbench() {
  const [mtechMode, setMtechMode] = useState('qbm'); // 'qbm' | 'qrl' | 'qnlp' | 'qbn' | 'qrc'
  const [qrlVariant, setQrlVariant] = useState('grover'); // 'grover' | 'cartpole_pqc'

  // QBM params
  const [gammaT, setGammaT] = useState(1.1);
  const [betaInv, setBetaInv] = useState(1.4);

  // QRL params
  const [episodes, setEpisodes] = useState(40);

  // QBN params
  const [pRain, setPRain] = useState(0.15);

  // QRC params
  const [coupling, setCoupling] = useState(0.85);

  const qbmRes = useMemo(() => runQbmVsRbm({ gammaTransverse: gammaT, betaInvTemp: betaInv }), [gammaT, betaInv]);
  const qrlRes = useMemo(() => runQuantumReinforcementLearning({ episodes }), [episodes]);
  const qnlpRes = useMemo(() => runQnlpDiscocatClassifier({ epochs: 35, lr: 0.25 }), []);
  const qbnRes = useMemo(() => runQuantumBayesianNetwork({ pRain }), [pRain]);
  const qrcRes = useMemo(() => runQuantumReservoirForecasting({ coupling }), [coupling]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button className={`lab-toggle-btn ${mtechMode === 'qbm' ? 'active' : ''}`} onClick={() => setMtechMode('qbm')}>
              Quantum Boltzmann (QBM vs. MCMC)
            </button>
            <button className={`lab-toggle-btn ${mtechMode === 'qrl' ? 'active' : ''}`} onClick={() => setMtechMode('qrl')}>
              Quantum RL (Grover Policy)
            </button>
            <button className={`lab-toggle-btn ${mtechMode === 'qnlp' ? 'active' : ''}`} onClick={() => setMtechMode('qnlp')}>
              QNLP (DisCoCat Grammar)
            </button>
            <button className={`lab-toggle-btn ${mtechMode === 'qbn' ? 'active' : ''}`} onClick={() => setMtechMode('qbn')}>
              Quantum Bayesian Nets (QAE)
            </button>
            <button className={`lab-toggle-btn ${mtechMode === 'qrc' ? 'active' : ''}`} onClick={() => setMtechMode('qrc')}>
              Quantum Reservoir (QRC)
            </button>
          </div>
        </div>
      </div>

      {/* 1. QBM vs RBM MCMC */}
      {mtechMode === 'qbm' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Transverse Tunneling Γ: {gammaT.toFixed(2)}
              <input type="range" min="0.1" max="2.5" step="0.1" value={gammaT} onChange={(e) => setGammaT(Number(e.target.value))} style={{ marginLeft: '8px', width: '90px' }} />
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Inverse Temp β: {betaInv.toFixed(2)}
              <input type="range" min="0.5" max="2.5" step="0.1" value={betaInv} onChange={(e) => setBetaInv(Number(e.target.value))} style={{ marginLeft: '8px', width: '90px' }} />
            </label>
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="QBM KL-Divergence" value={`${qbmRes.qbmKlDivergence}`} subtext="Transverse-Field Density ρ = e^{-βH}/Z" highlight="emerald" />
            <MetricKpiCard label="Classical MCMC KL" value={`${qbmRes.mcmcKlDivergence}`} subtext="200-step Single-Flip Gibbs Chain" highlight="red" />
            <MetricKpiCard label="Mode |0011⟩ Capture" value={`${qbmRes.mode0011Prob.qbm}% vs ${qbmRes.mode0011Prob.mcmc}%`} subtext="Target: 45.0% (QBM vs MCMC)" highlight="cyan" />
            <MetricKpiCard label="Mode |1100⟩ Capture" value={`${qbmRes.mode1100Prob.qbm}% vs ${qbmRes.mode1100Prob.mcmc}%`} subtext="Target: 45.0% (Tunneling avoids trap)" highlight="emerald" />
          </div>

          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">Bimodal Thermal Distribution: QBM Tunneling (Cyan) vs. Classical Gibbs MCMC (Amber)</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {qbmRes.distributions.filter(d => d.target > 2 || d.qbm > 2 || d.mcmc > 2).map(d => (
                <div key={d.state} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)' }}>
                  <span style={{ minWidth: '58px' }}>|{d.state}⟩</span>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <div style={{ width: `${Math.min(100, d.qbm)}%`, height: '6px', background: '#00e5ff', borderRadius: '2px' }} title={`QBM: ${d.qbm}%`} />
                    <div style={{ width: `${Math.min(100, d.mcmc)}%`, height: '6px', background: '#f59e0b', borderRadius: '2px' }} title={`MCMC: ${d.mcmc}%`} />
                  </div>
                  <span style={{ minWidth: '140px', textAlign: 'right', color: 'var(--lab-text-secondary)' }}>
                    T:{d.target}% · Q:{d.qbm}% · M:{d.mcmc}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* 2. QRL */}
      {mtechMode === 'qrl' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button className={`lab-toggle-btn ${qrlVariant === 'grover' ? 'active' : ''}`} onClick={() => setQrlVariant('grover')}>
                Grover Policy (4×4 Gridworld)
              </button>
              <button className={`lab-toggle-btn ${qrlVariant === 'cartpole_pqc' ? 'active' : ''}`} onClick={() => setQrlVariant('cartpole_pqc')}>
                TFQ ReUploadingPQC (CartPole-v1: REINFORCE &amp; Q-DQN)
              </button>
            </div>
            {qrlVariant === 'grover' && (
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                Training Episodes: {episodes}
                <input type="range" min="20" max="80" step="10" value={episodes} onChange={(e) => setEpisodes(Number(e.target.value))} style={{ marginLeft: '8px', width: '100px' }} />
              </label>
            )}
          </div>
          {qrlVariant === 'cartpole_pqc' ? (
            <TfqQrlWorkbench />
          ) : (
            <>
              <div className="lab-kpi-grid">
                <MetricKpiCard label="QRL Avg Episode Return" value={`${qrlRes.quantumFinalAvg}`} subtext="Grover Action-Amplitude Amplification" highlight="emerald" />
                <MetricKpiCard label="Classical ε-Greedy Avg" value={`${qrlRes.classicalFinalAvg}`} subtext="4×4 Hazard Gridworld MDP" highlight="amber" />
                <MetricKpiCard label="Action Hilbert Space" value="4 Actions (2Q)" subtext="1 Grover reflection concentrates optimal Q" highlight="cyan" />
                <MetricKpiCard label="Episodes Evaluated" value={`${qrlRes.episodes}`} subtext="Goal +10 · Hazard -5 · Step -0.2" highlight="neutral" />
              </div>
              <div className="lab-card">
                <div className="lab-card-header">
                  <span className="lab-card-title">Cumulative Mean Reward: Quantum RL (Emerald) vs. Classical ε-Greedy (Amber)</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: '3px', height: '130px', background: '#070709', padding: '10px', borderRadius: '6px' }}>
                  {qrlRes.quantumHistory.map((qPt, idx) => {
                    const cPt = qrlRes.classicalHistory[idx];
                    const qH = Math.max(4, Math.min(100, (qPt.avgReward + 6) * 6.5));
                    const cH = Math.max(4, Math.min(100, (cPt.avgReward + 6) * 6.5));
                    return (
                      <div key={idx} style={{ flex: 1, display: 'flex', gap: '1px', alignItems: 'flex-end', height: '100%' }}>
                        <div style={{ flex: 1, height: `${qH}%`, background: '#10b981', borderRadius: '2px 2px 0 0' }} title={`Ep ${qPt.episode} QRL Avg: ${qPt.avgReward}`} />
                        <div style={{ flex: 1, height: `${cH}%`, background: '#f59e0b', borderRadius: '2px 2px 0 0' }} title={`Ep ${cPt.episode} Classical Avg: ${cPt.avgReward}`} />
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </>
      )}

      {/* 3. QNLP DisCoCat */}
      {mtechMode === 'qnlp' && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="DisCoCat Circuit" value={`${qnlpRes.numQubits} Qubits`} subtext="Subject + Verb Hub + Object (Bell Cups)" highlight="cyan" />
            <MetricKpiCard label="Train / Held-Out Acc" value={`${qnlpRes.finalTrainAcc}% / ${qnlpRes.finalTestAcc}%`} subtext="Compositional Grammar Classification" highlight="emerald" />
            <MetricKpiCard label="Vocabulary Params" value={`${qnlpRes.vocabSize} Words`} subtext="Parameter-Shift Trained Word Angles" highlight="neutral" />
            <MetricKpiCard label="Semantic Classes" value="Food vs. Tech" subtext="⟨Z_verb⟩ Readout Probability" highlight="cyan" />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">DisCoCat Sentence Predictions</span></div>
            <table className="lab-table">
              <thead>
                <tr><th>Sentence (SVO Grammar)</th><th>True Domain</th><th>P(Tech)</th><th>Predicted</th></tr>
              </thead>
              <tbody>
                {qnlpRes.predictions.map((row, idx) => (
                  <tr key={idx}>
                    <td>{row.text}</td>
                    <td>{row.trueDomain}</td>
                    <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{row.probTech}</td>
                    <td style={{ color: row.trueDomain === row.predDomain ? 'var(--lab-emerald)' : 'var(--lab-red)', fontWeight: '700' }}>
                      {row.predDomain}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* 4. Quantum Bayesian Network */}
      {mtechMode === 'qbn' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Prior P(Rain = 1): {(pRain * 100).toFixed(0)}%
              <input type="range" min="0.05" max="0.5" step="0.05" value={pRain} onChange={(e) => setPRain(Number(e.target.value))} style={{ marginLeft: '8px', width: '100px' }} />
            </label>
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Exact P(Rain | Wet)" value={`${qbnRes.exactPosteriorPercent}%`} subtext="3-Qubit Controlled-Rotation DAG" highlight="emerald" />
            <MetricKpiCard label="Monte Carlo Estimate" value={`${qbnRes.mcPosteriorPercent}%`} subtext={`${qbnRes.wetAccepts}/${qbnRes.mcShots} Accepted Samples`} highlight="amber" />
            <MetricKpiCard label="QAE vs. MC Queries (ε=0.01)" value={`${qbnRes.qaeQueriesNeeded} vs ${qbnRes.mcQueriesNeeded}`} subtext={qbnRes.qaeSpeedupAt1PctErr} highlight="cyan" />
            <MetricKpiCard label="Joint Basis States" value="8 States (3Q)" subtext="|Rain, Sprinkler, WetGrass⟩" highlight="neutral" />
          </div>
        </>
      )}

      {/* 5. QRC Time Series */}
      {mtechMode === 'qrc' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Reservoir Spin Coupling J: {coupling}
              <input type="range" min="0.2" max="1.4" step="0.05" value={coupling} onChange={(e) => setCoupling(Number(e.target.value))} style={{ marginLeft: '8px', width: '100px' }} />
            </label>
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="QRC Test RMSE" value={`${qrcRes.qrcRmse}`} subtext={`${qrcRes.numQubits}Q Unitary Spin Reservoir + Ridge`} highlight="emerald" />
            <MetricKpiCard label="Classical Lag-1 RMSE" value={`${qrcRes.classicalRmse}`} subtext="Persistence Baseline" highlight="amber" />
            <MetricKpiCard label="Train / Test Horizon" value={`${qrcRes.trainSteps} / ${qrcRes.testSteps}`} subtext="Nonlinear Chirp Series" highlight="cyan" />
            <MetricKpiCard label="Readout Features" value="⟨Z₀⟩, ⟨Z₁⟩, ⟨Z₂⟩, ⟨Z₀Z₁⟩" subtext="Closed-form Ridge Inversion" highlight="neutral" />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Multi-Step Test Forecast: Actual vs. QRC Prediction</span></div>
            <table className="lab-table">
              <thead>
                <tr><th>Step t</th><th>Actual y(t)</th><th>QRC Prediction</th><th>Classical Lag-1</th></tr>
              </thead>
              <tbody>
                {qrcRes.forecast.slice(0, 8).map(row => (
                  <tr key={row.t}>
                    <td style={{ fontFamily: 'var(--lab-font-mono)' }}>t={row.t}</td>
                    <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{row.actual}</td>
                    <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)', fontWeight: '700' }}>{row.qrcPred}</td>
                    <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-amber)' }}>{row.classicalPred}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
