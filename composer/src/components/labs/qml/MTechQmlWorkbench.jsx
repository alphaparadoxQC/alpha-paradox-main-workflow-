import React, { useState, useEffect, useCallback } from 'react';
import { runLabTrack } from '../../../quantum-engine/labs/universal-labs-api';
import { useResearchArtifact } from '../common/ResearchArtifactContext';
import { DownloadArtifactBar, Heatmap2DSvg } from '../common/OutputChartPack';
import MetricKpiCard from '../common/MetricKpiCard';

const MTECH_TRACKS = [
  { id: 'linalg', label: 'HHL · QSVT · QPCA', backendTopic: 'linalg' },
  { id: 'qbm', label: 'QBM & Sampling', backendTopic: 'qbm' },
  { id: 'nonconvex', label: 'Non-Convex VQA & Landscape', backendTopic: 'nonconvex-vqa' },
  { id: 'qrl', label: 'Quantum RL & GIF Rollout', backendTopic: 'qrl' },
  { id: 'qfl', label: 'Federated QFL Shards', backendTopic: 'qfl' },
  { id: 'qnlp', label: 'DisCoCat QNLP & Diagrams', backendTopic: 'qnlp' },
  { id: 'qgnn', label: 'QGNN & CTQW Walk', backendTopic: 'qgnn' },
  { id: 'qbn', label: 'Bayesian Causal DAG', backendTopic: 'qbn' },
  { id: 'timeseries', label: 'Time-Series QRC', backendTopic: 'timeseries' },
  { id: 'robotics', label: 'Robotics Motion Planning', backendTopic: 'robotics' }
];

export default function MTechQmlWorkbench({ onOpenUniversalInput }) {
  const { preparedArtifact, rawInspection } = useResearchArtifact();
  const activeArtifactId = preparedArtifact?.artifact_id || rawInspection?.artifact_id || null;

  const [track, setTrack] = useState('linalg');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [rolloutStep, setRolloutStep] = useState(0);

  const runTrack = useCallback(async (target = track) => {
    const spec = MTECH_TRACKS.find((m) => m.id === target);
    if (!spec) return;
    setBusy(true);
    setErr(null);
    try {
      const out = await runLabTrack('mtech', spec.backendTopic, { artifact_id: activeArtifactId });
      setRes(out);
      setRolloutStep(0);
    } catch (e) {
      setErr(e.message || 'FastAPI M.Tech backend unavailable.');
    } finally {
      setBusy(false);
    }
  }, [track, activeArtifactId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      runTrack(track);
    }, 30);
    return () => clearTimeout(timer);
  }, [track, activeArtifactId, runTrack]);

  const activeMeta = MTECH_TRACKS.find((m) => m.id === track);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {MTECH_TRACKS.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`lab-toggle-btn ${track === m.id ? 'active' : ''}`}
                onClick={() => {
                  setRes(null);
                  setTrack(m.id);
                }}
                style={{ fontSize: '0.68rem', padding: '5px 9px' }}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            {onOpenUniversalInput && (
              <button
                type="button"
                className="lab-action-btn"
                onClick={onOpenUniversalInput}
                style={{ fontSize: '0.7rem', padding: '5px 10px', borderColor: 'rgba(0, 229, 255, 0.45)', color: '#00e5ff' }}
              >
                Upload M.Tech Input (.mtx/.npz/.bif/.edf/.gml/.pgm)
              </button>
            )}
            <button type="button" className="lab-action-btn primary" onClick={() => runTrack(track)} disabled={busy} style={{ fontSize: '0.72rem', padding: '5px 12px' }}>
              {busy ? 'Solving...' : `Run ${activeMeta?.label}`}
            </button>
          </div>
        </div>
        {err && <div style={{ marginTop: '8px', fontSize: '0.7rem', color: '#ef4444' }}>{err}</div>}
      </div>

      {/* 8. LINEAR ALGEBRA (HHL/QSVT) */}
      {track === 'linalg' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Fidelity vs np.linalg.solve" value={`${(res.fidelity_vs_numpy * 100).toFixed(2)}%`} subtext={`Relative Error: ${res.relative_error}`} highlight="emerald" />
            <MetricKpiCard label="Condition Number κ(A)" value={`${res.condition_number}`} subtext={`${res.matrix_dim}×${res.matrix_dim} Hermitian System`} highlight="cyan" />
            <MetricKpiCard label="Eigenvalue Span" value={`${res.eigenvalues?.[0]} → ${res.eigenvalues?.[res.eigenvalues.length - 1]}`} subtext="Spectral Inversion Filter" highlight="amber" />
            <MetricKpiCard label="Runtime" value={`${res.runtime_ms}ms`} subtext={res.backend} highlight="neutral" />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Quantum State Solution Vector x_Q vs Classical Exact Solve</span></div>
            <table className="lab-table" style={{ fontSize: '0.7rem' }}>
              <thead><tr><th>Component i</th><th>Classical Exact xᵢ</th><th>Quantum HHL/QSVT x̂ᵢ</th></tr></thead>
              <tbody>
                {(res.solution_comparison || []).map((row) => (
                  <tr key={row.index}>
                    <td style={{ fontFamily: 'monospace' }}>x[{row.index}]</td>
                    <td style={{ fontFamily: 'monospace' }}>{row.exact}</td>
                    <td style={{ fontFamily: 'monospace', color: 'var(--lab-emerald)' }}>{row.quantum}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 9. QBM & SAMPLING */}
      {track === 'qbm' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="QBM KL Divergence" value={`${res.final_kl_qbm}`} subtext="Transverse-Field Density ρ = e^{-βH}/Z" highlight="emerald" />
            <MetricKpiCard label="Classical MCMC KL" value={`${res.final_kl_mcmc}`} subtext="250-step Single-Flip Gibbs Chain" highlight="red" />
            <MetricKpiCard label="Log-Likelihood" value={`${res.final_log_likelihood}`} subtext="Converged across 21 Epochs" highlight="cyan" />
            <MetricKpiCard label="Sampled Bitstrings" value={`${res.sampled_preview?.length}+`} subtext="Downloadable .txt / .csv" highlight="neutral" />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Generated Thermal Distribution P_QBM(x) vs Target Data</span></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '220px', overflowY: 'auto' }}>
              {(res.distribution || []).map((d) => (
                <div key={d.bitstring} style={{ display: 'grid', gridTemplateColumns: '60px 1fr 70px', gap: '8px', alignItems: 'center', fontSize: '0.68rem', fontFamily: 'monospace' }}>
                  <span>|{d.bitstring}⟩</span>
                  <div style={{ height: '12px', background: '#0c0e13', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(100, d.qbm_prob * 200)}%`, height: '100%', background: '#00e5ff' }} />
                  </div>
                  <span>{(d.qbm_prob * 100).toFixed(1)}%</span>
                </div>
              ))}
            </div>
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 10. NON-CONVEX VQA */}
      {track === 'nonconvex' && res && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <Heatmap2DSvg grid={res.landscape?.grid} title="2D Non-Convex VQA Loss Landscape Contour ⟨Z₀Z₁⟩(θ₀, θ₁)" accent="amber" />
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Barren Plateau Gradient Variance vs Qubits</span></div>
              <table className="lab-table" style={{ fontSize: '0.7rem' }}>
                <thead><tr><th>Qubits n</th><th>Empirical Var(∂C)</th><th>Theory 2⁻ⁿ</th></tr></thead>
                <tbody>
                  {(res.barren_plateau_scaling || []).map((b) => (
                    <tr key={b.qubits}>
                      <td>{b.qubits}Q</td>
                      <td style={{ fontFamily: 'monospace', color: 'var(--lab-cyan)' }}>{b.grad_variance}</td>
                      <td style={{ fontFamily: 'monospace', color: 'var(--lab-amber)' }}>{b.theoretical_2_minus_n}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 11. QUANTUM RL & ROLLOUT */}
      {track === 'qrl' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Quantum Avg Reward" value={`${res.quantum_final_avg}`} subtext="Grover Action Amplification" highlight="emerald" />
            <MetricKpiCard label="Classical ε-Greedy Avg" value={`${res.classical_final_avg}`} subtext={`${res.grid_size}×${res.grid_size} Gridworld`} highlight="amber" />
            <MetricKpiCard label="Rollout Path Steps" value={`${res.rollout_trajectory?.length}`} subtext="Animated .gif Export Ready" highlight="cyan" />
            <MetricKpiCard label="Runtime" value={`${res.runtime_ms}ms`} subtext="Episode Replay Built" highlight="neutral" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <Heatmap2DSvg grid={res.value_heatmap} title="Learned Q-Value Policy Heatmap" accent="emerald" />
            <div className="lab-card">
              <div className="lab-card-header" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="lab-card-title">Policy Directions &amp; Interactive Rollout Step ({rolloutStep + 1}/{res.rollout_trajectory?.length || 1})</span>
                <button type="button" className="lab-toggle-btn" onClick={() => setRolloutStep((s) => (s + 1) % Math.max(1, res.rollout_trajectory?.length || 1))} style={{ fontSize: '0.66rem', padding: '2px 8px' }}>
                  Step Agent →
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${res.grid_size}, 42px)`, gap: '4px', justifyContent: 'center', margin: '10px 0' }}>
                {(res.policy_grid || []).flatMap((row, r) =>
                  row.map((sym, c) => {
                    const cur = res.rollout_trajectory?.[rolloutStep];
                    const isAgent = cur && cur[0] === r && cur[1] === c;
                    return (
                      <div key={`${r}-${c}`} style={{ width: '42px', height: '42px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '4px', fontWeight: '700', background: isAgent ? '#facc15' : (sym === 'X' ? '#7f1d1d' : (sym === 'G' ? '#065f46' : '#0f172a')), color: isAgent ? '#000' : '#f8fafc', border: '1px solid var(--lab-border)' }}>
                        {isAgent ? '🤖' : sym}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 12. QUANTUM FEDERATED LEARNING */}
      {track === 'qfl' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Global Federated Acc" value={`${res.final_global_acc}%`} subtext={`${res.n_clients} Distributed Client Shards`} highlight="emerald" />
            <MetricKpiCard label="Comm Rounds" value={`${res.rounds_history?.length}`} subtext="FedAvg Quantum Feature Weights" highlight="cyan" />
            <MetricKpiCard label="Clients" value={(res.client_ids || []).join(', ')} subtext="Local vs Global Convergence" highlight="amber" />
            <MetricKpiCard label="Runtime" value={`${res.runtime_ms}ms`} subtext="DP Noise Benchmark" highlight="neutral" />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Privacy / Channel Noise vs Global Federated Accuracy Trade-off</span></div>
            <table className="lab-table" style={{ fontSize: '0.7rem' }}>
              <thead><tr><th>Noise p</th><th>DP Privacy Budget ε</th><th>Expected Global Acc</th></tr></thead>
              <tbody>
                {(res.privacy_noise_tradeoff || []).map((t) => (
                  <tr key={t.noise_p}>
                    <td>{t.noise_p}</td><td>{t.privacy_budget_eps}</td><td style={{ color: 'var(--lab-emerald)', fontWeight: '700' }}>{t.expected_global_acc}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 13. DISCOCAT QNLP */}
      {track === 'qnlp' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="DisCoCat Accuracy" value={`${res.accuracy_pct}%`} subtext={`${res.vocab_size} Vocabulary Words`} highlight="emerald" />
            <MetricKpiCard label="Circuit Export" value="3Q Cup Contraction" subtext="OpenQASM 2.0 Ready" highlight="cyan" />
            <MetricKpiCard label="Sentences Evaluated" value={`${res.predictions?.length}`} subtext="Pregroup Grammar Auto-Tagged" highlight="amber" />
            <MetricKpiCard label="Runtime" value={`${res.runtime_ms}ms`} subtext={res.backend} highlight="neutral" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Generated DisCoCat String Diagram (SVG)</span></div>
              <div dangerouslySetInnerHTML={{ __html: res.string_diagram_svg || '' }} />
            </div>
            <Heatmap2DSvg grid={res.similarity_matrix} title="Quantum Sentence State Similarity Matrix" />
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 14. QGNN & CTQW */}
      {track === 'qgnn' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Node Classification Acc" value={`${res.classification_report?.accuracy_pct}%`} subtext={`F1: ${res.classification_report?.f1_pct}%`} highlight="emerald" />
            <MetricKpiCard label="Graph Size" value={`${res.n_nodes} Nodes`} subtext={`CTQW Time t = ${res.evolution_time}`} highlight="cyan" />
            <MetricKpiCard label="CTQW Propagator" value="e^{-i A t}" subtext="Unitary Adjacency Walk" highlight="amber" />
            <MetricKpiCard label="Runtime" value={`${res.runtime_ms}ms`} subtext={res.backend} highlight="neutral" />
          </div>
          <Heatmap2DSvg grid={res.transition_matrix} title="CTQW Transition Probability Matrix |⟨j|e^{-iAt}|k⟩|²" />
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 15. QUANTUM BAYESIAN NETWORKS */}
      {track === 'qbn' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Exact Posterior" value={`${res.exact_posterior_pct}%`} subtext={`P(Evidence) = ${res.p_wet_pct}%`} highlight="emerald" />
            <MetricKpiCard label="Causal Nodes" value={`${res.nodes?.length}`} subtext={res.nodes?.join(' → ')} highlight="cyan" />
            <MetricKpiCard label="QAE vs MC Error" value={`${res.error_vs_shots?.[res.error_vs_shots.length - 1]?.qae_error}`} subtext="Quadratic O(1/M) Convergence" highlight="amber" />
            <MetricKpiCard label="Runtime" value={`${res.runtime_ms}ms`} subtext={res.backend} highlight="neutral" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Causal DAG Structure Diagram</span></div>
              <div dangerouslySetInnerHTML={{ __html: res.dag_svg || '' }} />
            </div>
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Amplitude Estimation vs Monte Carlo Error by Shots</span></div>
              <table className="lab-table" style={{ fontSize: '0.68rem' }}>
                <thead><tr><th>Shots</th><th>Classical MC Error</th><th>Quantum QAE Error</th></tr></thead>
                <tbody>
                  {(res.error_vs_shots || []).map((r) => (
                    <tr key={r.shots}><td>{r.shots}</td><td>{r.mc_error}</td><td style={{ color: 'var(--lab-emerald)', fontWeight: '700' }}>{r.qae_error}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 16. TIME SERIES QRC */}
      {track === 'timeseries' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="QRC Forecast RMSE" value={`${res.qrc_rmse}`} subtext={`Classical Baseline: ${res.classical_rmse}`} highlight="emerald" />
            <MetricKpiCard label="MAE / MAPE" value={`${res.qrc_mae}`} subtext={`MAPE: ${res.qrc_mape_pct}%`} highlight="cyan" />
            <MetricKpiCard label="Spin Reservoir" value={`${res.n_qubits} Qubits`} subtext="Transverse-Field Unitary + Ridge" highlight="amber" />
            <MetricKpiCard label="Runtime" value={`${res.runtime_ms}ms`} subtext={`${res.forecast?.length} Forecast Steps`} highlight="neutral" />
          </div>
          <Heatmap2DSvg grid={res.reservoir_correlation} title="Quantum Reservoir Observable Correlation Matrix" />
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 17. ROBOTICS MOTION PLANNING */}
      {track === 'robotics' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Path Length" value={`${res.path_length} units`} subtext={`${res.quantum_path?.length} Waypoints`} highlight="emerald" />
            <MetricKpiCard label="Collision Safety" value={res.collision_free ? '100% Clear' : 'Blocked'} subtext={`Grid ${res.grid_shape?.join('×')}`} highlight={res.collision_free ? 'cyan' : 'red'} />
            <MetricKpiCard label="Compute Time (Q vs A*)" value={`${res.quantum_compute_ms}ms`} subtext={`Classical A*: ${res.astar_compute_ms}ms`} highlight="amber" />
            <MetricKpiCard label="Exports Ready" value=".CSV & .PNG" subtext="Waypoints + Occupancy Map" highlight="neutral" />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Collision-Free Trajectory over Occupancy Grid (Cyan = Path, Red = Obstacle)</span></div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${res.grid_shape?.[1] || 10}, 24px)`, gap: '2px', justifyContent: 'center' }}>
              {(res.occupancy_grid || []).flatMap((row, r) =>
                row.map((cell, c) => {
                  const onPath = (res.quantum_path || []).some(([pr, pc]) => pr === r && pc === c);
                  return (
                    <div key={`${r}-${c}`} style={{ width: '24px', height: '24px', borderRadius: '3px', background: cell === 1 ? '#991b1b' : (onPath ? '#00e5ff' : '#0f172a'), border: '1px solid rgba(255,255,255,0.08)' }} title={`(${r},${c})`} />
                  );
                })
              )}
            </div>
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}
    </div>
  );
}
