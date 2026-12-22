import React, { useState, useEffect, useRef } from 'react';
import {
  trainOpticalQonn,
  runKerrSweep,
  QONN_NOTEBOOK_AUDITS
} from '../../../quantum-engine/labs/photonic-optical-qonn';
import { runBackendPhotonicQonn } from '../../../quantum-engine/labs/dataset-registry';
import MetricKpiCard from '../common/MetricKpiCard';

export default function PhotonicOpticalQonnPanel() {
  const [gateTask, setGateTask] = useState('cnot_dual_rail');
  const [numLayers, setNumLayers] = useState(2);
  const [optimizer, setOptimizer] = useState('lbfgs');
  const [mesh, setMesh] = useState('triangular');
  const [kerrPhi, setKerrPhi] = useState(Number((Math.PI / 2).toFixed(4)));
  const [seed, setSeed] = useState(1234);

  const [res, setRes] = useState(() =>
    trainOpticalQonn({
      gateTask: 'cnot_dual_rail',
      numLayers: 2,
      optimizer: 'lbfgs',
      mesh: 'triangular',
      kerrPhi: Math.PI / 2,
      maxIters: 70,
      seed: 1234
    })
  );
  const [kerrSweepData, setKerrSweepData] = useState(null);
  const [isBackendRunning, setIsBackendRunning] = useState(false);
  const [backendStatus, setBackendStatus] = useState(null);
  const firstMountRef = useRef(true);

  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      setBackendStatus(null);
      setRes(
        trainOpticalQonn({
          gateTask,
          numLayers,
          optimizer,
          mesh,
          kerrPhi,
          maxIters: optimizer === 'adam' ? 160 : 70,
          seed
        })
      );
    }, 90);
    return () => clearTimeout(timer);
  }, [gateTask, numLayers, optimizer, mesh, kerrPhi, seed]);

  const handleTrainBrowser = () => {
    setBackendStatus(null);
    setRes(
      trainOpticalQonn({
        gateTask,
        numLayers,
        optimizer,
        mesh,
        kerrPhi,
        maxIters: optimizer === 'adam' ? 160 : 70,
        seed
      })
    );
  };

  const handleRunKerrSweep = () => {
    const sw = runKerrSweep({ gateTask, numLayers, mesh, seed });
    setKerrSweepData(sw);
  };

  const handleRunBackend = async () => {
    setIsBackendRunning(true);
    setBackendStatus(null);
    try {
      const pyRes = await runBackendPhotonicQonn({
        gateTask,
        numLayers,
        optimizer: optimizer === 'compare' ? 'lbfgs' : optimizer,
        mesh,
        kerrPhi,
        maxIters: optimizer === 'adam' ? 160 : 80,
        seed
      });
      setRes(prev => ({
        ...prev,
        backend: pyRes.backend,
        taskName: pyRes.task_name,
        mesh: pyRes.mesh || mesh,
        kerrPhi: pyRes.kerr_phi ?? kerrPhi,
        opticalDepth: pyRes.optical_depth ?? prev.opticalDepth,
        gateTask,
        numModes: pyRes.num_modes,
        numLayers: pyRes.num_layers,
        totalParams: pyRes.total_params,
        subspaceDim: pyRes.subspace_dim,
        finalCost: pyRes.final_cost,
        rawFinalCost: pyRes.final_cost,
        meanFockFidelity: pyRes.mean_fock_fidelity ?? null,
        meanBunchingLeakage: pyRes.mean_bunching_leakage ?? prev.meanBunchingLeakage,
        evaluations: pyRes.evaluations,
        history: pyRes.history,
        truthTable: pyRes.truth_table,
        optimizedWeights: pyRes.optimized_weights,
        gateCircuit: pyRes.gate_circuit,
        runtimeMs: pyRes.runtime_ms
      }));
      setBackendStatus(`Verified on ${pyRes.backend} (${pyRes.mesh}, κ=${pyRes.kerr_phi} rad, Cost=${pyRes.final_cost} in ${pyRes.evaluations} evals)`);
    } catch (err) {
      setBackendStatus(`Backend note: ${err.message} — using exact in-browser Fock subspace solver.`);
    } finally {
      setIsBackendRunning(false);
    }
  };

  const hist = res.history || [];
  const logMin = -12;
  const logMax = 0;

  const optLabel =
    optimizer === 'adam'
      ? 'Adam'
      : optimizer === 'compare'
        ? 'Compare All'
        : 'L-BFGS';

  // Optical Waveguide Mesh SVG Layout
  const numModes = res.numModes || 4;
  const circuitOps = res.gateCircuit || [];
  const maxShownOps = Math.min(circuitOps.length, 28);
  const wgW = Math.max(460, 88 + maxShownOps * 26);
  const wgH = 44 + numModes * 28;
  const wireY = (w) => 28 + w * 28;

  return (
    <div className="lab-card" style={{ marginTop: '1.25rem' }}>
      <div className="lab-card-header">
        <span className="lab-card-title">
          Multi-Mode Optical QONN — Reck/Clements Interferometer + Kerr Gate Compiler (Steinbrecher et al. 2019)
        </span>
        <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)' }}>
          {res.backend} · {res.mesh === 'rectangular' ? 'Clements 2016' : 'Reck 1994'} · M={res.numModes} Modes
        </span>
      </div>

      <p style={{ fontSize: '0.73rem', color: 'var(--lab-text-secondary)', margin: '0 0 12px 0', lineHeight: 1.45 }}>
        Exact photon-number-conserving Fock implementation of PennyLane&apos;s <code>qonn.ipynb</code>: dual-rail <code>FockState</code> inputs pass through programmable Beamsplitter meshes <code>BS(θ, φ)</code> (Reck triangular or Clements rectangular) and tunable Kerr non-linearities <code>Kerr(κ)</code>. Set <code>κ = 0</code> to prove linear optics hits the deterministic CNOT barrier (cost = <code>0.25</code>); set <code>κ = π/2</code> to converge down to <code>~10⁻¹¹</code>.
      </p>

      {/* Controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', marginBottom: '12px', padding: '10px 12px', background: '#08080a', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
        <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
          Optical Gate:
          <select
            className="lab-select"
            value={gateTask}
            onChange={(e) => setGateTask(e.target.value)}
            style={{ marginLeft: '6px', padding: '3px 8px' }}
          >
            <option value="cnot_dual_rail">Dual-Rail CNOT (4M, N=2)</option>
            <option value="swap_dual_rail">Dual-Rail SWAP (4M · Fixed Row 2)</option>
            <option value="swap_single_rail">Single-Rail SWAP (2M, N=1)</option>
            <option value="hom_bunching_2m">HOM 2-Photon Bunching (2M, N=2)</option>
            <option value="ghz_6m_fixed">Dual-Rail GHZ Target (6M · Fixed)</option>
          </select>
        </label>

        <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
          Mesh:
          <select
            className="lab-select"
            value={mesh}
            onChange={(e) => setMesh(e.target.value)}
            style={{ marginLeft: '6px', padding: '3px 8px' }}
          >
            <option value="triangular">Reck (1994) Triangular (depth 2M−3)</option>
            <option value="rectangular">Clements (2016) Rectangular (depth M)</option>
          </select>
        </label>

        <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
          Layers:
          <input
            type="number"
            min="1"
            max={gateTask === 'ghz_6m_fixed' ? 2 : 4}
            value={numLayers}
            onChange={(e) => setNumLayers(Math.max(1, Math.min(gateTask === 'ghz_6m_fixed' ? 2 : 4, Number(e.target.value))))}
            style={{ width: '44px', marginLeft: '4px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '2px 4px' }}
          />
        </label>

        <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
          Optimizer:
          <select
            className="lab-select"
            value={optimizer}
            onChange={(e) => setOptimizer(e.target.value)}
            style={{ marginLeft: '6px', padding: '3px 8px' }}
          >
            <option value="lbfgs">L-BFGS (NLopt / SciPy L-BFGS-B)</option>
            <option value="adam">Adam (lr = 0.05)</option>
            <option value="compare">Compare (L-BFGS vs Adam vs Linear κ=0)</option>
          </select>
        </label>

        <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
          Kerr κ: <span style={{ fontFamily: 'var(--lab-font-mono)', color: kerrPhi < 0.05 ? '#f87171' : '#34d399' }}>{kerrPhi.toFixed(2)} rad</span>
          <input
            type="range"
            min="0"
            max={Math.PI.toFixed(3)}
            step="0.05"
            value={kerrPhi}
            onChange={(e) => setKerrPhi(Number(e.target.value))}
            style={{ width: '88px' }}
          />
        </label>

        <button className="lab-action-btn" onClick={() => setKerrPhi(0)} style={{ fontSize: '0.66rem', padding: '3px 7px' }}>
          κ=0 Linear
        </button>
        <button className="lab-action-btn" onClick={() => setKerrPhi(Number((Math.PI / 2).toFixed(4)))} style={{ fontSize: '0.66rem', padding: '3px 7px' }}>
          κ=π/2
        </button>

        <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
          Seed:
          <input
            type="number"
            value={seed}
            onChange={(e) => setSeed(Number(e.target.value) || 0)}
            style={{ width: '56px', marginLeft: '4px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '2px 4px' }}
          />
        </label>

        <button className="lab-action-btn primary" onClick={handleTrainBrowser} style={{ fontSize: '0.74rem', padding: '6px 12px' }}>
          Optimize QONN ({optLabel})
        </button>

        <button className="lab-action-btn" onClick={handleRunKerrSweep} style={{ fontSize: '0.7rem', padding: '6px 10px' }}>
          Sweep Kerr κ (0→π)
        </button>

        <button
          className="lab-action-btn"
          onClick={handleRunBackend}
          disabled={isBackendRunning}
          style={{ fontSize: '0.72rem', padding: '6px 10px' }}
          title="Execute on Python FastAPI SciPy L-BFGS-B optical backend"
        >
          {isBackendRunning ? 'Running SciPy L-BFGS-B...' : 'Verify Python Backend'}
        </button>
      </div>

      {kerrPhi < 0.05 && gateTask === 'cnot_dual_rail' && (
        <div style={{ marginBottom: '10px', padding: '7px 10px', borderRadius: '5px', fontSize: '0.7rem', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.35)', color: '#fca5a5' }}>
          Linear-Optics Barrier Active (κ = 0): Pure beamsplitters &amp; phase shifters cannot induce photon–photon interaction needed for a deterministic dual-rail CNOT (cost plateaus at 0.25). Increase κ toward π/2!
        </div>
      )}

      {backendStatus && (
        <div style={{ marginBottom: '10px', fontSize: '0.7rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>
          {backendStatus}
        </div>
      )}

      {/* KPIs */}
      <div className="lab-kpi-grid" style={{ marginBottom: '1rem' }}>
        <MetricKpiCard
          label="Final Cosine Overlap Cost"
          value={`${res.finalCost}`}
          subtext={`Converged in ${res.evaluations} evals (${res.runtimeMs}ms)`}
          highlight={res.rawFinalCost < 1e-6 ? 'emerald' : res.rawFinalCost > 0.1 ? 'red' : 'amber'}
        />
        <MetricKpiCard
          label="Exact Fock Fidelity P(|y⟩)"
          value={res.meanFockFidelity !== null ? `${(res.meanFockFidelity * 100).toFixed(2)}%` : 'Superposition'}
          subtext={`Bunching leakage: ${(res.meanBunchingLeakage * 100).toFixed(2)}%`}
          highlight={res.meanFockFidelity !== null && res.meanFockFidelity > 0.98 ? 'emerald' : 'cyan'}
        />
        <MetricKpiCard
          label="Optical Depth (Reck vs Clem.)"
          value={`${res.opticalDepth} layers`}
          subtext={`Reck: ${res.reckDepth} · Clements: ${res.clementsDepth}`}
          highlight="cyan"
        />
        <MetricKpiCard
          label="Modes / Subspace / Params"
          value={`${res.numModes}M · ${res.subspaceDim}D · ${res.totalParams}p`}
          subtext={`${res.numLayers}L × ${res.numModes}(${res.numModes}-1) BS + Kerr(${res.kerrPhi})`}
          highlight="neutral"
        />
      </div>

      {/* Main Grid: Truth Table Verification | Log10 Cost Convergence Curve */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '1.1rem' }}>
        <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: '600', color: '#f4f4f5', marginBottom: '8px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px' }}>
            <span>Trained Photon-Number Truth Table (⟨n̂₀⟩..⟨n̂_{res.numModes - 1}⟩)</span>
            <span style={{ color: 'var(--lab-emerald)', fontFamily: 'monospace', fontSize: '0.66rem' }}>{res.taskName}</span>
          </div>
          <table className="lab-table">
            <thead>
              <tr>
                <th>Input |x⟩</th>
                <th>Output ⟨n̂⟩</th>
                <th>Target |y⟩</th>
                <th>P(|y⟩)</th>
                <th>Bunch%</th>
                <th>‖Δ‖₂</th>
              </tr>
            </thead>
            <tbody>
              {res.truthTable.map((row, idx) => (
                <tr key={idx}>
                  <td style={{ fontFamily: 'var(--lab-font-mono)' }}>[{row.input.join(' ')}]</td>
                  <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)' }}>[{row.predicted.map(v => v.toFixed(2)).join(' ')}]</td>
                  <td style={{ fontFamily: 'var(--lab-font-mono)' }}>[{row.target.join(' ')}]</td>
                  <td style={{ fontFamily: 'var(--lab-font-mono)', color: row.targetFockProb !== null && row.targetFockProb > 0.95 ? 'var(--lab-emerald)' : '#cbd5e1' }}>
                    {row.targetFockProb !== null ? `${(row.targetFockProb * 100).toFixed(1)}%` : '—'}
                  </td>
                  <td style={{ fontFamily: 'var(--lab-font-mono)', color: row.bunchingLeakage > 0.05 ? '#f59e0b' : '#94a3b8' }}>
                    {`${(row.bunchingLeakage * 100).toFixed(1)}%`}
                  </td>
                  <td style={{ fontFamily: 'var(--lab-font-mono)', color: row.error < 1e-3 ? 'var(--lab-emerald)' : 'var(--lab-amber)' }}>
                    {row.error}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Log10 Cost Convergence Curve */}
        <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: '600', color: '#f4f4f5', marginBottom: '8px' }}>
            {res.comparison ? 'Optimizer & Barrier Comparison (log₁₀ Cost)' : `Log₁₀ Overlap Cost Convergence (${optLabel})`}
          </div>
          {hist.length > 0 && (() => {
            const w = 410, h = 210, padL = 44, padR = 16, padT = 14, padB = 30;
            const pw = w - padL - padR;
            const ph = h - padT - padB;
            const allSeries = res.comparison
              ? [res.comparison.lbfgs.history, res.comparison.adam.history, res.comparison.linearZeroKerr.history]
              : [hist];
            const maxLen = Math.max(2, ...allSeries.map(s => s.length));
            const xAt = (i) => padL + (i / (maxLen - 1)) * pw;
            const yLog = (c) => {
              const lg = Math.max(logMin, Math.min(logMax, Math.log10(Math.max(1e-12, c))));
              return padT + ((logMax - lg) / (logMax - logMin)) * ph;
            };
            const toPath = (arr) => arr.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yLog(d.cost).toFixed(1)}`).join(' ');

            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
                <rect x={padL} y={padT} width={pw} height={ph} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                {[0, -3, -6, -9, -12].map((lv, idx) => {
                  const y = yLog(Math.pow(10, lv));
                  return (
                    <g key={idx}>
                      <line x1={padL} y1={y} x2={padL + pw} y2={y} stroke="rgba(255,255,255,0.06)" />
                      <text x={padL - 5} y={y + 3} fill="#94a3b8" fontSize="8" textAnchor="end" fontFamily="monospace">1e{lv}</text>
                    </g>
                  );
                })}
                {res.comparison ? (
                  <>
                    <path d={toPath(res.comparison.linearZeroKerr.history)} fill="none" stroke="#ef4444" strokeDasharray="4,3" strokeWidth="2" />
                    <path d={toPath(res.comparison.adam.history)} fill="none" stroke="#38bdf8" strokeWidth="2" />
                    <path d={toPath(res.comparison.lbfgs.history)} fill="none" stroke="#10b981" strokeWidth="2.4" />
                  </>
                ) : (
                  <>
                    <path d={toPath(hist)} fill="none" stroke="#10b981" strokeWidth="2.2" />
                    {hist.map((d, i) => (
                      <circle key={i} cx={xAt(i)} cy={yLog(d.cost)} r={2.0} fill="#38bdf8" />
                    ))}
                  </>
                )}
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">
                  {res.comparison
                    ? `Emerald=L-BFGS (${res.comparison.lbfgs.finalCost}) · Cyan=Adam (${res.comparison.adam.finalCost}) · Red=κ=0 (${res.comparison.linearZeroKerr.finalCost})`
                    : `Iteration / Eval (1 → ${hist.length})`}
                </text>
              </svg>
            );
          })()}
        </div>
      </div>

      {/* Optical Waveguide Mesh Schematic SVG */}
      <div style={{ marginTop: '1rem', background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px', overflowX: 'auto' }}>
        <div style={{ fontSize: '0.72rem', fontWeight: '600', color: '#f4f4f5', marginBottom: '6px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <span>Live Optical Waveguide Mesh ({res.mesh === 'rectangular' ? 'Clements Rectangular' : 'Reck Triangular'} + Kerr(κ={res.kerrPhi.toFixed(2)}))</span>
          <span style={{ fontSize: '0.66rem', color: '#94a3b8' }}>Showing first {maxShownOps} of {circuitOps.length} optical elements</span>
        </div>
        <svg viewBox={`0 0 ${wgW} ${wgH}`} style={{ width: '100%', minWidth: '460px', height: 'auto', display: 'block' }}>
          {Array.from({ length: numModes }, (_, m) => (
            <g key={m}>
              <line x1="36" y1={wireY(m)} x2={wgW - 36} y2={wireY(m)} stroke="rgba(148,163,184,0.38)" strokeWidth="2" />
              <text x="10" y={wireY(m) + 3} fill="#94a3b8" fontSize="9" fontFamily="monospace">m{m}</text>
              <text x={wgW - 28} y={wireY(m) + 3} fill="#38bdf8" fontSize="8" fontFamily="monospace">⟨n̂⟩</text>
            </g>
          ))}
          {circuitOps.slice(0, maxShownOps).map((op, idx) => {
            const cx = 56 + idx * 26;
            if (op.gate === 'Kerr') {
              const wy = wireY(op.wires[0]);
              return (
                <g key={idx}>
                  <rect x={cx - 8} y={wy - 8} width="16" height="16" rx="3" fill="rgba(239,68,68,0.22)" stroke="#ef4444" strokeWidth="1" />
                  <text x={cx} y={wy + 3} fill="#fca5a5" fontSize="7" textAnchor="middle" fontFamily="monospace">K</text>
                </g>
              );
            }
            const y0 = wireY(op.wires[0]);
            const y1 = wireY(op.wires[1]);
            const mid = (y0 + y1) / 2;
            return (
              <g key={idx}>
                <line x1={cx} y1={y0} x2={cx} y2={y1} stroke="#10b981" strokeWidth="1.8" />
                <rect x={cx - 9} y={mid - 9} width="18" height="18" rx="3" fill="rgba(16,185,129,0.2)" stroke="#10b981" strokeWidth="1" />
                <text x={cx} y={mid + 2.5} fill="#6ee7b7" fontSize="6.5" textAnchor="middle" fontFamily="monospace">BS</text>
                <title>{`L${op.layer} BS(${op.wires.join(',')}) θ=${op.params[0]}, φ=${op.params[1]}`}</title>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Optional Kerr Sweep Chart */}
      {kerrSweepData && (
        <div style={{ marginTop: '1rem', background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: '600', color: '#f4f4f5', marginBottom: '6px' }}>
            Kerr Nonlinearity Sweep κ ∈ [0, π] vs. Final Overlap Cost (log₁₀)
          </div>
          {(() => {
            const w = 640, h = 155, padL = 46, padR = 20, padT = 14, padB = 30;
            const pw = w - padL - padR, ph = h - padT - padB;
            const xAt = (i) => padL + (i / Math.max(1, kerrSweepData.length - 1)) * pw;
            const yLog = (c) => {
              const lg = Math.max(-12, Math.min(0, Math.log10(Math.max(1e-12, c))));
              return padT + ((0 - lg) / 12) * ph;
            };
            const d = kerrSweepData.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yLog(pt.rawCost).toFixed(1)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
                <rect x={padL} y={padT} width={pw} height={ph} fill="#0c0e13" stroke="rgba(255,255,255,0.1)" />
                {[0, -3, -6, -9, -12].map(lv => (
                  <text key={lv} x={padL - 5} y={yLog(Math.pow(10, lv)) + 3} fill="#94a3b8" fontSize="8" textAnchor="end" fontFamily="monospace">1e{lv}</text>
                ))}
                <path d={d} fill="none" stroke="#f59e0b" strokeWidth="2.2" />
                {kerrSweepData.map((pt, i) => (
                  <g key={pt.label}>
                    <circle cx={xAt(i)} cy={yLog(pt.rawCost)} r="3.5" fill={pt.rawCost < 1e-6 ? '#10b981' : '#ef4444'} />
                    <text x={xAt(i)} y={h - 10} fill="#94a3b8" fontSize="8" textAnchor="middle" fontFamily="monospace">{pt.label}</text>
                    <title>{`κ=${pt.label}: cost=${pt.cost} (${pt.evals} evals)`}</title>
                  </g>
                ))}
              </svg>
            );
          })()}
        </div>
      )}

      {/* qonn.ipynb Audit Notes */}
      <div style={{ marginTop: '0.9rem', padding: '8px 12px', borderRadius: '6px', background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.22)', fontSize: '0.68rem', color: 'var(--lab-text-secondary)' }}>
        <strong style={{ color: '#fbbf24' }}>PennyLane qonn.ipynb Audit (2 Demo Typos Fixed):</strong>
        <ul style={{ margin: '4px 0 0 16px', padding: 0, lineHeight: 1.45 }}>
          {QONN_NOTEBOOK_AUDITS.map((a, i) => (
            <li key={i}>
              <strong style={{ color: '#e4e4e7' }}>{a.location}:</strong> {a.issue} <span style={{ color: '#34d399' }}>{a.fix}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
