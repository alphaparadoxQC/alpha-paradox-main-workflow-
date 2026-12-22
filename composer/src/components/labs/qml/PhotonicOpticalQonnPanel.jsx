import React, { useState, useEffect, useRef } from 'react';
import { trainOpticalQonn } from '../../../quantum-engine/labs/photonic-optical-qonn';
import { runBackendPhotonicQonn } from '../../../quantum-engine/labs/dataset-registry';
import MetricKpiCard from '../common/MetricKpiCard';

export default function PhotonicOpticalQonnPanel() {
  const [gateTask, setGateTask] = useState('cnot_dual_rail');
  const [numLayers, setNumLayers] = useState(2);
  const [optimizer, setOptimizer] = useState('lbfgs');
  const [seed, setSeed] = useState(1234);

  const [res, setRes] = useState(() =>
    trainOpticalQonn({ gateTask: 'cnot_dual_rail', numLayers: 2, optimizer: 'lbfgs', maxIters: 70, seed: 1234 })
  );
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
          maxIters: optimizer === 'adam' ? 180 : 70,
          seed
        })
      );
    }, 90);
    return () => clearTimeout(timer);
  }, [gateTask, numLayers, optimizer, seed]);

  const handleTrainBrowser = (nextTask = gateTask, nextOpt = optimizer) => {
    setBackendStatus(null);
    setRes(
      trainOpticalQonn({
        gateTask: nextTask,
        numLayers,
        optimizer: nextOpt,
        maxIters: nextOpt === 'adam' ? 180 : 70,
        seed
      })
    );
  };

  const handleRunBackend = async () => {
    setIsBackendRunning(true);
    setBackendStatus(null);
    try {
      const pyRes = await runBackendPhotonicQonn({
        gateTask,
        numLayers,
        optimizer,
        maxIters: optimizer === 'adam' ? 180 : 80,
        seed
      });
      setRes({
        backend: pyRes.backend,
        taskName: pyRes.task_name,
        gateTask,
        numModes: pyRes.num_modes,
        numLayers: pyRes.num_layers,
        totalParams: pyRes.total_params,
        subspaceDim: pyRes.subspace_dim,
        finalCost: pyRes.final_cost,
        rawFinalCost: pyRes.final_cost,
        evaluations: pyRes.evaluations,
        history: pyRes.history,
        truthTable: pyRes.truth_table,
        optimizedWeights: pyRes.optimized_weights,
        gateCircuit: pyRes.gate_circuit,
        runtimeMs: pyRes.runtime_ms
      });
      setBackendStatus(`Executed on ${pyRes.backend} (Cost: ${pyRes.final_cost} in ${pyRes.evaluations} evals)`);
    } catch (err) {
      setBackendStatus(`Backend note: ${err.message} — using exact in-browser Fock subspace solver.`);
    } finally {
      setIsBackendRunning(false);
    }
  };

  const hist = res.history || [];
  const logMin = -12;
  const logMax = 0;

  return (
    <div className="lab-card" style={{ marginTop: '1.25rem' }}>
      <div className="lab-card-header">
        <span className="lab-card-title">
          Multi-Mode Optical QONN — Reck Interferometer + Kerr Gate Compiler (Steinbrecher et al. 2019)
        </span>
        <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)' }}>
          {res.backend} · Fock Subspace (N={res.numModes} Modes)
        </span>
      </div>

      <p style={{ fontSize: '0.73rem', color: 'var(--lab-text-secondary)', margin: '0 0 12px 0', lineHeight: 1.45 }}>
        Replicates PennyLane&apos;s <code>Optimizing a quantum optical neural network</code>: injects dual-rail photons via <code>FockState</code>, applies Reck (1994) triangular Beamsplitter meshes <code>BS(θ, φ)</code> + non-linear <code>Kerr(π/2)</code> gates, measures photon counts <code>⟨n̂_w⟩</code>, and converges down to <code>~10⁻¹¹</code> with bounded L-BFGS.
      </p>

      {/* Controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', marginBottom: '14px', padding: '10px 12px', background: '#08080a', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
        <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
          Optical Gate:
          <select
            className="lab-select"
            value={gateTask}
            onChange={(e) => {
              const t = e.target.value;
              setGateTask(t);
              handleTrainBrowser(t, optimizer);
            }}
            style={{ marginLeft: '6px', padding: '3px 8px' }}
          >
            <option value="cnot_dual_rail">Dual-Rail CNOT (4 Modes)</option>
            <option value="swap_dual_rail">Dual-Rail SWAP (4 Modes)</option>
            <option value="swap_single_rail">Single-Rail SWAP (2 Modes)</option>
          </select>
        </label>

        <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
          Layers:
          <input
            type="number"
            min="1"
            max="4"
            value={numLayers}
            onChange={(e) => setNumLayers(Math.max(1, Math.min(4, Number(e.target.value))))}
            style={{ width: '44px', marginLeft: '4px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '2px 4px' }}
          />
        </label>

        <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
          Optimizer:
          <select
            className="lab-select"
            value={optimizer}
            onChange={(e) => {
              const o = e.target.value;
              setOptimizer(o);
              handleTrainBrowser(gateTask, o);
            }}
            style={{ marginLeft: '6px', padding: '3px 8px' }}
          >
            <option value="lbfgs">L-BFGS (NLopt / SciPy L-BFGS-B)</option>
            <option value="adam">Adam (lr = 0.05)</option>
          </select>
        </label>

        <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
          Seed:
          <input
            type="number"
            value={seed}
            onChange={(e) => setSeed(Number(e.target.value) || 0)}
            style={{ width: '58px', marginLeft: '4px', background: 'var(--lab-bg-input)', color: '#fff', border: '1px solid var(--lab-border)', borderRadius: '4px', padding: '2px 4px' }}
          />
        </label>

        <button className="lab-action-btn primary" onClick={() => handleTrainBrowser()} style={{ fontSize: '0.74rem', padding: '6px 12px' }}>
          Optimize QONN (L-BFGS)
        </button>

        <button
          className="lab-action-btn"
          onClick={handleRunBackend}
          disabled={isBackendRunning}
          style={{ fontSize: '0.72rem', padding: '6px 10px' }}
          title="Execute on Python FastAPI SciPy L-BFGS-B optical backend"
        >
          {isBackendRunning ? 'Running SciPy L-BFGS-B...' : 'Run on Python Backend'}
        </button>
      </div>

      {backendStatus && (
        <div style={{ marginBottom: '12px', fontSize: '0.7rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>
          {backendStatus}
        </div>
      )}

      {/* KPIs */}
      <div className="lab-kpi-grid" style={{ marginBottom: '1rem' }}>
        <MetricKpiCard
          label="Optical Modes & Subspace"
          value={`${res.numModes} Modes · ${res.subspaceDim} States`}
          subtext="Exact N-Photon Conserved Fock"
          highlight="cyan"
        />
        <MetricKpiCard
          label="Final Cosine Overlap Cost"
          value={`${res.finalCost}`}
          subtext={`Converged in ${res.evaluations} evaluations`}
          highlight={res.finalCost < 1e-6 ? 'emerald' : 'amber'}
        />
        <MetricKpiCard
          label="Reck Mesh + Kerr Params"
          value={`${res.totalParams} Params`}
          subtext={`${res.numLayers}L × (${res.numModes}(${res.numModes}-1) BS + Kerr π/2)`}
          highlight="neutral"
        />
        <MetricKpiCard
          label="Optimization Runtime"
          value={`${res.runtimeMs}ms`}
          subtext={`Optimizer: ${optimizer.toUpperCase()}`}
          highlight="emerald"
        />
      </div>

      {/* Main Grid: Truth Table Verification | Log10 Cost Convergence Curve */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: '1.25rem' }}>
        <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: '600', color: '#f4f4f5', marginBottom: '8px', display: 'flex', justifyContent: 'space-between' }}>
            <span>Trained Photon-Number Truth Table (⟨n̂₀⟩..⟨n̂_{res.numModes - 1}⟩)</span>
            <span style={{ color: 'var(--lab-emerald)', fontFamily: 'monospace', fontSize: '0.68rem' }}>{res.taskName}</span>
          </div>
          <table className="lab-table">
            <thead>
              <tr>
                <th>Input Fock |x⟩</th>
                <th>QONN Output ⟨n̂⟩</th>
                <th>Target |y⟩</th>
                <th>‖Δ‖₂</th>
              </tr>
            </thead>
            <tbody>
              {res.truthTable.map((row, idx) => (
                <tr key={idx}>
                  <td style={{ fontFamily: 'var(--lab-font-mono)' }}>[{row.input.join(' ')}]</td>
                  <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)' }}>[{row.predicted.map(v => v.toFixed(2)).join(' ')}]</td>
                  <td style={{ fontFamily: 'var(--lab-font-mono)' }}>[{row.target.join(' ')}]</td>
                  <td style={{ fontFamily: 'var(--lab-font-mono)', color: row.error < 1e-3 ? 'var(--lab-emerald)' : 'var(--lab-amber)' }}>
                    {row.error}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Reck Mesh Schematic Preview */}
          <div style={{ marginTop: '10px', padding: '8px', background: '#0c0e13', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-muted)', marginBottom: '4px' }}>
              Compiled Optical Layer Sequence (Reck Triangular BS + Kerr π/2):
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', fontFamily: 'monospace', fontSize: '0.64rem' }}>
              {res.gateCircuit.slice(0, 18).map((op, i) => (
                <span
                  key={i}
                  style={{
                    padding: '2px 5px',
                    borderRadius: '3px',
                    background: op.gate === 'Kerr' ? 'rgba(239,68,68,0.14)' : 'rgba(16,185,129,0.12)',
                    color: op.gate === 'Kerr' ? '#fca5a5' : '#6ee7b7',
                    border: '1px solid rgba(255,255,255,0.08)'
                  }}
                >
                  L{op.layer}·{op.gate}({op.wires.join(',')})
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Log10 Cost Convergence Curve */}
        <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: '600', color: '#f4f4f5', marginBottom: '8px' }}>
            Log₁₀ Overlap Cost Convergence (L-BFGS vs Target 10⁻¹¹)
          </div>
          {hist.length > 0 && (() => {
            const w = 410;
            const h = 215;
            const padL = 44;
            const padR = 16;
            const padT = 14;
            const padB = 28;
            const pw = w - padL - padR;
            const ph = h - padT - padB;
            const xAt = (i) => padL + (hist.length <= 1 ? 0 : (i / (hist.length - 1)) * pw);
            const yLog = (c) => {
              const lg = Math.max(logMin, Math.min(logMax, Math.log10(Math.max(1e-12, c))));
              return padT + ((logMax - lg) / (logMax - logMin)) * ph;
            };
            const path = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yLog(d.cost).toFixed(1)}`).join(' ');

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
                <path d={path} fill="none" stroke="#10b981" strokeWidth="2.2" />
                {hist.map((d, i) => (
                  <circle key={i} cx={xAt(i)} cy={yLog(d.cost)} r={2.1} fill="#38bdf8" />
                ))}
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="9" textAnchor="middle">Iteration / Eval (1 → {hist.length})</text>
              </svg>
            );
          })()}
          <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)', marginTop: '6px' }}>
            Quasi-Newton L-BFGS curvature updates drive overlap loss below 10⁻¹¹ in ~34 evaluations vs slow linear first-order plateauing.
          </div>
        </div>
      </div>
    </div>
  );
}
