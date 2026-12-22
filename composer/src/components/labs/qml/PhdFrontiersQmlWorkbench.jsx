import React, { useState, useEffect, useRef } from 'react';
import {
  trainQuantumBornMachine,
  runQuantumTdaHomology,
  runTangDequantizationComparator,
  solveDqcPde,
  runQuantumContinualLearning,
  runQuantumShapleyXai
} from '../../../quantum-engine/labs/phd-frontiers-qml-engine';
import MetricKpiCard from '../common/MetricKpiCard';

export default function PhdFrontiersQmlWorkbench() {
  const [topic, setTopic] = useState('qcbm'); // 'qcbm' | 'tda' | 'tang' | 'dqc' | 'continual' | 'xai'

  // 1. QCBM state
  const [qcbmTarget, setQcbmTarget] = useState('bars_and_stripes');
  const [qcbmLayers, setQcbmLayers] = useState(3);
  const [qcbmRes, setQcbmRes] = useState(() => trainQuantumBornMachine({ targetType: 'bars_and_stripes', layers: 3 }));

  // 2. TDA state
  const [tdaCloud, setTdaCloud] = useState('single_circle');
  const [tdaEps, setTdaEps] = useState(0.9);
  const [tdaRes, setTdaRes] = useState(() => runQuantumTdaHomology({ cloudType: 'single_circle', epsilon: 0.9 }));

  // 3. Tang Dequantization state
  const [tangRank, setTangRank] = useState(2);
  const [tangKappa, setTangKappa] = useState(2.5);
  const [tangRes, setTangRes] = useState(() => runTangDequantizationComparator({ trueRank: 2, conditionNumber: 2.5 }));

  // 4. DQC PDE state
  const [pdeType, setPdeType] = useState('damped_exp');
  const [pdeLambda, setPdeLambda] = useState(1.5);
  const [dqcRes, setDqcRes] = useState(() => solveDqcPde({ pdeType: 'damped_exp', lambdaParam: 1.5 }));

  // 5. Continual Learning state
  const [ewcLambda, setEwcLambda] = useState(32);
  const [clRes, setClRes] = useState(() => runQuantumContinualLearning({ ewcLambda: 32 }));

  // 6. XAI Shapley state
  const [xaiFeatures, setXaiFeatures] = useState(5);
  const [qaeRounds, setQaeRounds] = useState(2);
  const [xaiRes, setXaiRes] = useState(() => runQuantumShapleyXai({ numFeatures: 5, qaeRounds: 2 }));

  const firstMountRef = useRef(true);
  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      if (topic === 'qcbm') setQcbmRes(trainQuantumBornMachine({ targetType: qcbmTarget, layers: qcbmLayers }));
      else if (topic === 'tang') setTangRes(runTangDequantizationComparator({ trueRank: tangRank, conditionNumber: tangKappa }));
      else if (topic === 'dqc') setDqcRes(solveDqcPde({ pdeType, lambdaParam: pdeLambda }));
      else if (topic === 'continual') setClRes(runQuantumContinualLearning({ ewcLambda }));
      else if (topic === 'xai') setXaiRes(runQuantumShapleyXai({ numFeatures: xaiFeatures, qaeRounds }));
    }, 80);
    return () => clearTimeout(timer);
  }, [topic, qcbmTarget, qcbmLayers, tangRank, tangKappa, pdeType, pdeLambda, ewcLambda, xaiFeatures, qaeRounds]);

  const MODES = [
    { id: 'qcbm', label: '1. QCBM & QGAN Sampling' },
    { id: 'tda', label: '2. TDA & LGZ Betti Homology' },
    { id: 'tang', label: '3. Ewin Tang Dequantization' },
    { id: 'dqc', label: '4. DQC PINN PDE Solver' },
    { id: 'continual', label: '5. Continual Learning (EWC)' },
    { id: 'xai', label: '6. Quantum Shapley (XAI)' }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Topic Selector */}
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
          <div>
            <div style={{ fontSize: '0.84rem', fontWeight: '700', color: '#f4f4f5' }}>
              PhD Research Frontiers &amp; Complexity Boundaries in Quantum AI
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)' }}>
              Authentic statevector &amp; linear algebra engines covering generative sampling, persistent homology, FKV dequantization, differentiable quantum PDEs, Hilbert continual learning, and QAE Shapley attributions.
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {MODES.map(m => (
            <button
              key={m.id}
              className={`lab-toggle-btn ${topic === m.id ? 'active' : ''}`}
              onClick={() => setTopic(m.id)}
              style={{ fontSize: '0.72rem', padding: '5px 10px' }}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. QCBM & QGAN */}
      {topic === 'qcbm' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Target Distribution:
              <select className="lab-select" value={qcbmTarget} onChange={(e) => setQcbmTarget(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="bars_and_stripes">Bars &amp; Stripes (2×2 = 6/16 States)</option>
                <option value="ghz_cat">4-Qubit GHZ Cat Distribution (0000 / 1111)</option>
                <option value="iqp_bimodal">IQP Multi-Modal Binary Mixture</option>
              </select>
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Ansatz Layers: {qcbmLayers}
              <input type="range" min="1" max="5" value={qcbmLayers} onChange={(e) => setQcbmLayers(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
            </label>
            <button
              className="lab-action-btn primary"
              onClick={() => setQcbmRes(trainQuantumBornMachine({ targetType: qcbmTarget, layers: qcbmLayers }))}
              style={{ fontSize: '0.74rem', padding: '6px 12px', marginLeft: 'auto' }}
            >
              Train QCBM (MMD Loss)
            </button>
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Valid Target Mass" value={`${qcbmRes.validPatternMassPct}%`} subtext="Probability in True Support" highlight="emerald" />
            <MetricKpiCard label="Final MMD² Loss" value={`${qcbmRes.finalMmd}`} subtext="Gaussian Bitstring Kernel" highlight="cyan" />
            <MetricKpiCard label="KL Divergence vs Unif" value={`${qcbmRes.finalKl} vs ${qcbmRes.classicalUniformKl}`} subtext={`TVD: ${qcbmRes.finalTvd}`} highlight="amber" />
            <MetricKpiCard label="Circuit & Params" value={`4Q · ${qcbmRes.totalParams}P`} subtext={`Exact Born in ${qcbmRes.runtimeMs}ms`} highlight="neutral" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Born Distribution P_θ(x) vs Target Data P_data(x)</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '260px', overflowY: 'auto' }}>
                {qcbmRes.distribution.map(row => (
                  <div key={row.bitstring} style={{ display: 'grid', gridTemplateColumns: '55px 1fr 62px', alignItems: 'center', gap: '8px', fontSize: '0.68rem', fontFamily: 'monospace' }}>
                    <span style={{ color: row.isValidTarget ? 'var(--lab-emerald)' : '#64748b' }}>|{row.bitstring}⟩</span>
                    <div style={{ position: 'relative', height: '14px', background: '#0c0e13', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${Math.min(100, row.targetProb * 180)}%`, background: 'rgba(255,255,255,0.2)' }} />
                      <div style={{ position: 'absolute', top: '3px', bottom: '3px', left: 0, width: `${Math.min(100, row.qcbmProb * 180)}%`, background: row.isValidTarget ? '#10b981' : '#ef4444', borderRadius: '2px' }} />
                    </div>
                    <span style={{ textAlign: 'right', color: '#e2e8f0' }}>{(row.qcbmProb * 100).toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">MMD Loss &amp; KL Convergence</span>
              </div>
              {(() => {
                const hist = qcbmRes.history || [];
                const w = 360, h = 220, pad = 34;
                const maxM = Math.max(0.05, ...hist.map(d => d.mmd));
                const path = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${pad + (i / Math.max(1, hist.length - 1)) * (w - 2 * pad)} ${h - pad - (d.mmd / maxM) * (h - 2 * pad)}`).join(' ');
                return (
                  <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                    <rect x={pad} y={14} width={w - 2 * pad} height={h - pad - 14} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                    <path d={path} fill="none" stroke="#38bdf8" strokeWidth="2.2" />
                    <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">Adam Step (1 → {hist.length})</text>
                  </svg>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* 2. TDA & LGZ HOMOLOGY */}
      {topic === 'tda' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Point Cloud Manifold:
              <select
                className="lab-select"
                value={tdaCloud}
                onChange={(e) => {
                  const c = e.target.value;
                  setTdaCloud(c);
                  setTdaRes(runQuantumTdaHomology({ cloudType: c, epsilon: tdaEps }));
                }}
                style={{ marginLeft: '6px' }}
              >
                <option value="single_circle">Single Loop S¹ (β₁ = 1)</option>
                <option value="two_circles">Disjoint Two Circles (β₀ = 2, β₁ = 2)</option>
                <option value="figure_eight">Figure-Eight Bouquet (β₀ = 1, β₁ = 2)</option>
                <option value="clusters">3 Solid Clusters (β₀ = 3, β₁ = 0)</option>
              </select>
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Filtration Radius ε: {tdaEps.toFixed(2)}
              <input
                type="range"
                min="0.25"
                max="2.2"
                step="0.05"
                value={tdaEps}
                onChange={(e) => {
                  const ep = Number(e.target.value);
                  setTdaEps(ep);
                  setTdaRes(runQuantumTdaHomology({ cloudType: tdaCloud, epsilon: ep }));
                }}
                style={{ marginLeft: '6px', width: '130px' }}
              />
            </label>
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Betti-0 (Components)" value={`β₀ = ${tdaRes.beta0}`} subtext={`${tdaRes.points.length} 0-Simplices (Vertices)`} highlight="cyan" />
            <MetricKpiCard label="Betti-1 (Holes / Loops)" value={`β₁ = ${tdaRes.beta1}`} subtext="dim ker(Δ₁) via Jacobi" highlight="emerald" />
            <MetricKpiCard label="Simplicial Complex Size" value={`${tdaRes.classicalComplexDim} Simplices`} subtext={`${tdaRes.edges.length} Edges · ${tdaRes.triangles.length} Triangles`} highlight="amber" />
            <MetricKpiCard label="LGZ Quantum Compression" value={`${tdaRes.lgzQubitsRequired} Qubits`} subtext={`Exponential O(log N) encoding (${tdaRes.runtimeMs}ms)`} highlight="emerald" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.1fr', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Vietoris-Rips Complex (ε = {tdaRes.epsilon.toFixed(2)})</span>
              </div>
              <svg viewBox="0 0 300 220" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                {(() => {
                  const toX = (x) => 150 + x * 62;
                  const toY = (y) => 110 - y * 62;
                  return (
                    <>
                      {tdaRes.triangles.map(([a, b, c], i) => (
                        <polygon
                          key={`tri-${i}`}
                          points={`${toX(tdaRes.points[a].x)},${toY(tdaRes.points[a].y)} ${toX(tdaRes.points[b].x)},${toY(tdaRes.points[b].y)} ${toX(tdaRes.points[c].x)},${toY(tdaRes.points[c].y)}`}
                          fill="rgba(56, 189, 248, 0.22)"
                        />
                      ))}
                      {tdaRes.edges.map(([u, v], i) => (
                        <line key={`ed-${i}`} x1={toX(tdaRes.points[u].x)} y1={toY(tdaRes.points[u].y)} x2={toX(tdaRes.points[v].x)} y2={toY(tdaRes.points[v].y)} stroke="#38bdf8" strokeWidth="1.4" opacity="0.7" />
                      ))}
                      {tdaRes.points.map((pt, i) => (
                        <circle key={`pt-${i}`} cx={toX(pt.x)} cy={toY(pt.y)} r={4.2} fill="#10b981" stroke="#000" strokeWidth="1" />
                      ))}
                    </>
                  );
                })()}
              </svg>
            </div>

            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Persistent Homology Betti Sweep Across ε</span>
              </div>
              <table className="lab-table" style={{ fontSize: '0.68rem' }}>
                <thead>
                  <tr><th>Radius ε</th><th>Edges</th><th>2-Simplices</th><th>β₀ (Comp)</th><th>β₁ (Loops)</th></tr>
                </thead>
                <tbody>
                  {tdaRes.filtrationCurve.map(r => (
                    <tr key={r.epsilon}>
                      <td style={{ fontFamily: 'monospace' }}>{r.epsilon.toFixed(2)}</td>
                      <td style={{ fontFamily: 'monospace' }}>{r.edges}</td>
                      <td style={{ fontFamily: 'monospace' }}>{r.triangles}</td>
                      <td style={{ color: 'var(--lab-cyan)', fontWeight: '700' }}>{r.beta0}</td>
                      <td style={{ color: 'var(--lab-emerald)', fontWeight: '700' }}>{r.beta1}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. EWIN TANG DEQUANTIZATION */}
      {topic === 'tang' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Matrix Rank r: {tangRank}
              <input type="range" min="1" max="8" value={tangRank} onChange={(e) => setTangRank(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Condition Number κ: {tangKappa.toFixed(1)}
              <input type="range" min="1.2" max="12.0" step="0.4" value={tangKappa} onChange={(e) => setTangKappa(Number(e.target.value))} style={{ marginLeft: '6px', width: '90px' }} />
            </label>
            <button
              className="lab-action-btn primary"
              onClick={() => setTangRes(runTangDequantizationComparator({ trueRank: tangRank, conditionNumber: tangKappa }))}
              style={{ fontSize: '0.74rem', padding: '6px 12px', marginLeft: 'auto' }}
            >
              Run Tang FKV Boundary Test
            </button>
          </div>

          <div className="lab-card" style={{ borderLeft: `4px solid ${tangRes.dequantizable ? '#f59e0b' : '#10b981'}`, padding: '10px 14px' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: '700', color: tangRes.dequantizable ? 'var(--lab-amber)' : 'var(--lab-emerald)' }}>
              {tangRes.verdict}
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', marginTop: '4px' }}>
              Exact Top Singular Values: [{tangRes.exactTopSingulars.join(', ')}] · Complexity O(r⁴κ⁴ / ε² polylog N)
            </div>
          </div>

          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">FKV Length-Squared Importance Sampling Error vs Sample Budget (s of {tangRes.matrixRows} Rows)</span>
            </div>
            <table className="lab-table">
              <thead>
                <tr><th>FKV Samples (s)</th><th>Empirical Top-r Spectrum Error</th><th>Tang Poly(r, κ) / s Bound Proxy</th></tr>
              </thead>
              <tbody>
                {tangRes.sampleSweep.map(row => (
                  <tr key={row.samples}>
                    <td style={{ fontFamily: 'monospace' }}>{row.samples} rows</td>
                    <td style={{ color: row.relSpectrumErrPct < 15 ? 'var(--lab-emerald)' : 'var(--lab-amber)', fontFamily: 'monospace' }}>{row.relSpectrumErrPct}%</td>
                    <td style={{ fontFamily: 'monospace' }}>{row.tangBoundPoly}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. DQC PINN PDE SOLVER */}
      {topic === 'dqc' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Differential Equation:
              <select className="lab-select" value={pdeType} onChange={(e) => setPdeType(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="damped_exp">df/dx + λf = 0 (Linear Decay f(x)=e^-λx)</option>
                <option value="riccati">df/dx + λf² = 0 (Nonlinear Riccati)</option>
              </select>
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              λ: {pdeLambda.toFixed(1)}
              <input type="range" min="0.5" max="2.5" step="0.25" value={pdeLambda} onChange={(e) => setPdeLambda(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
            </label>
            <button
              className="lab-action-btn primary"
              onClick={() => setDqcRes(solveDqcPde({ pdeType, lambdaParam: pdeLambda }))}
              style={{ fontSize: '0.74rem', padding: '6px 12px', marginLeft: 'auto' }}
            >
              Solve PDE with Quantum PINN
            </button>
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="DQC L₂ Solution MSE" value={`${dqcRes.l2Mse}`} subtext="vs Exact Analytical f*(x)" highlight="emerald" />
            <MetricKpiCard label="Final PDE Residual" value={`${dqcRes.finalResidual}`} subtext="Chebyshev Parameter-Shift d/dx" highlight="cyan" />
            <MetricKpiCard label="Qubits & Parameters" value={`${dqcRes.numQubits}Q · ${dqcRes.totalParams}P`} subtext={`φ_k(x) = 2k·arccos(x)`} highlight="neutral" />
            <MetricKpiCard label="Compilation Time" value={`${dqcRes.runtimeMs}ms`} subtext="Pinned Boundary Handling" highlight="amber" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">DQC Quantum Solution f_Q(x) vs Exact Analytical f*(x)</span>
              </div>
              {(() => {
                const pts = dqcRes.solutionCurve || [];
                const w = 380, h = 210, pad = 34;
                const xM = (x) => pad + (x / 0.9) * (w - 2 * pad);
                const yM = (y) => h - pad - Math.max(0, Math.min(1.1, y)) * (h - 2 * pad);
                const pQ = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xM(p.x)} ${yM(p.fQuantum)}`).join(' ');
                const pE = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xM(p.x)} ${yM(p.fExact)}`).join(' ');
                return (
                  <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                    <rect x={pad} y={14} width={w - 2 * pad} height={h - pad - 14} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                    <path d={pE} fill="none" stroke="#e2e8f0" strokeWidth="1.8" strokeDasharray="5,4" />
                    <path d={pQ} fill="none" stroke="#10b981" strokeWidth="2.4" />
                    <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">x ∈ [0.0, 0.9] (Green=Quantum DQC, Dashed=Exact)</text>
                  </svg>
                );
              })()}
            </div>

            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">PDE Loss Minimization Trace</span>
              </div>
              {(() => {
                const hist = dqcRes.history || [];
                const w = 380, h = 210, pad = 34;
                const maxR = Math.max(0.2, ...hist.map(d => d.pdeResidual));
                const path = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${pad + (i / Math.max(1, hist.length - 1)) * (w - 2 * pad)} ${h - pad - (d.pdeResidual / maxR) * (h - 2 * pad)}`).join(' ');
                return (
                  <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                    <rect x={pad} y={14} width={w - 2 * pad} height={h - pad - 14} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                    <path d={path} fill="none" stroke="#38bdf8" strokeWidth="2.2" />
                    <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">Adam Collocation Steps</text>
                  </svg>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* 5. CONTINUAL LEARNING */}
      {topic === 'continual' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Quantum EWC Regularizer λ (Fubini-Study FIM): {ewcLambda}
              <input type="range" min="0" max="60" step="4" value={ewcLambda} onChange={(e) => setEwcLambda(Number(e.target.value))} style={{ marginLeft: '6px', width: '100px' }} />
            </label>
            <button
              className="lab-action-btn primary"
              onClick={() => setClRes(runQuantumContinualLearning({ ewcLambda }))}
              style={{ fontSize: '0.74rem', padding: '6px 12px', marginLeft: 'auto' }}
            >
              Run Sequential Task A → Task B Benchmark
            </button>
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Naive Task A Retention" value={`${clRes.finalNaiveA}%`} subtext={`Task B Acc: ${clRes.finalNaiveB}%`} highlight="red" />
            <MetricKpiCard label="Quantum EWC Task A" value={`${clRes.finalEwcA}%`} subtext={`Task B Acc: ${clRes.finalEwcB}%`} highlight="amber" />
            <MetricKpiCard label="Orthogonal Subspace A" value={`${clRes.finalOrthoA}%`} subtext="Zero Interference via Z₀/Z₁ Partition" highlight="emerald" />
            <MetricKpiCard label="Orthogonal Task B" value={`${clRes.finalOrthoB}%`} subtext={`Exact FIM run in ${clRes.runtimeMs}ms`} highlight="cyan" />
          </div>

          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">Task A Retention During Sequential Training on Task B</span>
            </div>
            {(() => {
              const traj = clRes.trajectory || [];
              const w = 520, h = 210, pad = 36;
              const xM = (i) => pad + (i / Math.max(1, traj.length - 1)) * (w - 2 * pad);
              const yM = (a) => h - pad - (a / 100) * (h - 2 * pad);
              const pN = traj.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xM(i)} ${yM(d.naiveA)}`).join(' ');
              const pE = traj.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xM(i)} ${yM(d.ewcA)}`).join(' ');
              const pO = traj.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xM(i)} ${yM(d.orthoA)}`).join(' ');
              return (
                <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                  <rect x={pad} y={14} width={w - 2 * pad} height={h - pad - 14} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                  <path d={pN} fill="none" stroke="#ef4444" strokeWidth="2" />
                  <path d={pE} fill="none" stroke="#f59e0b" strokeWidth="2" />
                  <path d={pO} fill="none" stroke="#10b981" strokeWidth="2.4" />
                  <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">Task B Epoch (Red=Naive Forgetting, Amber=EWC, Green=Orthogonal Subspace)</text>
                </svg>
              );
            })()}
          </div>
        </div>
      )}

      {/* 6. QUANTUM SHAPLEY XAI */}
      {topic === 'xai' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Features K (2^K Coalitions): {xaiFeatures} (2^{xaiFeatures} = {1 << xaiFeatures})
              <input type="range" min="4" max="6" value={xaiFeatures} onChange={(e) => setXaiFeatures(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              QAE Grover Rounds m: {qaeRounds}
              <input type="range" min="1" max="5" value={qaeRounds} onChange={(e) => setQaeRounds(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
            </label>
            <button
              className="lab-action-btn primary"
              onClick={() => setXaiRes(runQuantumShapleyXai({ numFeatures: xaiFeatures, qaeRounds }))}
              style={{ fontSize: '0.74rem', padding: '6px 12px', marginLeft: 'auto' }}
            >
              Compute Exact vs QAE Shapley
            </button>
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Exact Coalitions" value={`${xaiRes.totalCoalitions}`} subtext="O(2^K) Combinatorial Eval" highlight="neutral" />
            <MetricKpiCard label="QAE Coalition Queries" value={`${xaiRes.qaeQueries}`} subtext={`${xaiRes.groverSpeedupFactor}× Quadratic Reduction`} highlight="cyan" />
            <MetricKpiCard label="QAE Attribution MAE" value={`${xaiRes.meanQaeErr}`} subtext={`Classical MC MAE: ${xaiRes.meanMcErr}`} highlight="emerald" />
            <MetricKpiCard label="Execution Time" value={`${xaiRes.runtimeMs}ms`} subtext="Coalition Superposition" highlight="amber" />
          </div>

          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">Exact Shapley φᵢ vs Quantum Amplitude Estimation (QAE) &amp; Classical MC</span>
            </div>
            <table className="lab-table">
              <thead>
                <tr><th>Feature</th><th>Exact φᵢ</th><th>QAE φ̂ᵢ</th><th>Classical MC</th><th>QAE |Δ|</th></tr>
              </thead>
              <tbody>
                {xaiRes.attributions.map(row => (
                  <tr key={row.feature}>
                    <td style={{ fontWeight: '600' }}>{row.feature}</td>
                    <td style={{ fontFamily: 'monospace' }}>{row.exact}</td>
                    <td style={{ fontFamily: 'monospace', color: 'var(--lab-cyan)' }}>{row.qae}</td>
                    <td style={{ fontFamily: 'monospace', color: 'var(--lab-amber)' }}>{row.classicalMc}</td>
                    <td style={{ fontFamily: 'monospace', color: 'var(--lab-emerald)' }}>{row.qaeAbsErr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
