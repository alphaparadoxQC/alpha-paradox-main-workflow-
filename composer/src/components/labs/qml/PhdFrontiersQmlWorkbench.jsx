import React, { useState, useEffect, useCallback } from 'react';
import { runLabTrack } from '../../../quantum-engine/labs/universal-labs-api';
import { useResearchArtifact } from '../common/ResearchArtifactContext';
import {
  DownloadArtifactBar,
  Heatmap2DSvg,
  ParetoFrontierSvg,
  PersistenceBarcodeAndDiagramSvg
} from '../common/OutputChartPack';
import MetricKpiCard from '../common/MetricKpiCard';

const PHD_TRACKS = [
  { id: 'generative', label: '1. QCBM & QGAN Sampling', backendTopic: 'generative' },
  { id: 'tda', label: '2. TDA Persistence Barcode', backendTopic: 'tda' },
  { id: 'chemistry', label: '3. PySCF / FCIDUMP VQE', backendTopic: 'chemistry' },
  { id: 'complexity', label: '4. Tang Dequantization', backendTopic: 'complexity' },
  { id: 'trainability', label: '5. Trainability & Aer Noise', backendTopic: 'trainability' },
  { id: 'pinn_pde', label: '6. Quantum PINN 2D PDE', backendTopic: 'pinn-pde' },
  { id: 'qnas', label: '7. Quantum NAS Pareto', backendTopic: 'qnas' },
  { id: 'xai_shapley', label: '8. Quantum Shapley (XAI)', backendTopic: 'xai-shapley' },
  { id: 'qec_pulse', label: '9. Stim QEC & DRAG Pulse', backendTopic: 'qec-pulse' }
];

export default function PhdFrontiersQmlWorkbench({ onOpenUniversalInput }) {
  const { preparedArtifact, rawInspection } = useResearchArtifact();
  const activeArtifactId = preparedArtifact?.artifact_id || rawInspection?.artifact_id || null;

  const [track, setTrack] = useState('generative');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const runTrack = useCallback(async (target = track) => {
    const spec = PHD_TRACKS.find((t) => t.id === target);
    if (!spec) return;
    setBusy(true);
    setErr(null);
    try {
      const out = await runLabTrack('phd', spec.backendTopic, { artifact_id: activeArtifactId });
      setRes(out);
    } catch (e) {
      setErr(e.message || 'FastAPI PhD Frontiers backend unavailable.');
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

  const activeMeta = PHD_TRACKS.find((t) => t.id === track);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {PHD_TRACKS.map((m) => (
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
                Upload PhD Input (.fcidump/.stim/.ply/.onnx/.h5/.pt)
              </button>
            )}
            <button type="button" className="lab-action-btn primary" onClick={() => runTrack(track)} disabled={busy} style={{ fontSize: '0.72rem', padding: '5px 12px' }}>
              {busy ? 'Running Solver...' : `Run ${activeMeta?.label}`}
            </button>
          </div>
        </div>
        {err && <div style={{ marginTop: '8px', fontSize: '0.7rem', color: '#ef4444' }}>{err}</div>}
      </div>

      {/* 18. GENERATIVE MODELING */}
      {track === 'generative' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="KL / JS Divergence" value={`${res.final_kl} / ${res.final_js}`} subtext={`MMD² Loss: ${res.final_mmd2}`} highlight="emerald" />
            <MetricKpiCard label="Wasserstein-1 Distance" value={`${res.wasserstein_distance}`} subtext="Earth Mover Metric" highlight="cyan" />
            <MetricKpiCard label="Entanglement Entropy" value={`${res.entanglement_entropy_bits} bits`} subtext="Bipartite Schmidt Entropy" highlight="amber" />
            <MetricKpiCard label="Weights Export" value=".PT / .NPY" subtext="Trained Tensor + Samples" highlight="neutral" />
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 19. TDA PERSISTENCE BARCODE & DIAGRAM */}
      {track === 'tda' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Betti Numbers" value={`β₀=${res.betti?.beta_0} β₁=${res.betti?.beta_1} β₂=${res.betti?.beta_2}`} subtext={`${res.n_points} Point Cloud Vertices`} highlight="emerald" />
            <MetricKpiCard label="Homology Features" value={`${res.persistence_pairs?.length}`} subtext="Exact Ripser VR Filtration" highlight="cyan" />
            <MetricKpiCard label="LGZ Compression" value="O(log N) Qubits" subtext="Exponential Simplicial Savings" highlight="amber" />
            <MetricKpiCard label="Runtime" value={`${res.runtime_ms}ms`} subtext={res.backend} highlight="neutral" />
          </div>
          <PersistenceBarcodeAndDiagramSvg pairs={res.persistence_pairs} />
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 20. PYSCF / FCIDUMP VQE */}
      {track === 'chemistry' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="VQE Ground Energy" value={`${res.vqe_energy_hartree} Ha`} subtext={`Exact FCI: ${res.fci_energy_hartree} Ha`} highlight="emerald" />
            <MetricKpiCard label="Chemical Accuracy ΔE" value={`${res.chem_error_kcal_mol} kcal/mol`} subtext="< 1.6 kcal/mol Chemical Precision" highlight="cyan" />
            <MetricKpiCard label="JW Spin Orbitals" value={`${res.n_qubits_jw} Qubits`} subtext={res.molecule_name} highlight="amber" />
            <MetricKpiCard label="Hartree-Fock Baseline" value={`${res.hf_energy_hartree} Ha`} subtext={`Basis: ${res.basis}`} highlight="neutral" />
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 21. TANG DEQUANTIZATION */}
      {track === 'complexity' && res && (
        <>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">FKV Sample Complexity vs Asymptotic Matrix Scaling</span></div>
            <table className="lab-table" style={{ fontSize: '0.7rem' }}>
              <thead><tr><th>Matrix Dim N</th><th>Classical Exact O(N³)</th><th>Tang Polylog Ops</th></tr></thead>
              <tbody>
                {(res.asymptotic_scaling || []).map((r) => (
                  <tr key={r.dim_N}><td>{r.dim_N}</td><td>{r.exact_svd_ops.toLocaleString()}</td><td style={{ color: 'var(--lab-emerald)', fontWeight: '700' }}>{r.tang_polylog_ops}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 22. TRAINABILITY & QISKIT-AER NOISE */}
      {track === 'trainability' && res && (
        <>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Barren Plateau Gradient Variance, Meyer-Wallach Entanglement &amp; Qiskit-Aer Fidelity (p={res.noise_p})</span></div>
            <table className="lab-table" style={{ fontSize: '0.7rem' }}>
              <thead><tr><th>Qubits</th><th>Grad Var(∂θC)</th><th>Meyer-Wallach Q</th><th>KL Expressibility</th><th>Noisy Fidelity %</th></tr></thead>
              <tbody>
                {(res.sweep || []).map((r) => (
                  <tr key={r.qubits}>
                    <td>{r.qubits}Q</td>
                    <td style={{ fontFamily: 'monospace', color: 'var(--lab-cyan)' }}>{r.grad_variance}</td>
                    <td>{r.entangling_meyer_wallach}</td>
                    <td>{r.expressibility_kl}</td>
                    <td style={{ color: r.noisy_fidelity_pct > 85 ? '#10b981' : '#f59e0b', fontWeight: '700' }}>{r.noisy_fidelity_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 23. QUANTUM PINN 2D PDE */}
      {track === 'pinn_pde' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="L₂ Residual vs FDM" value={`${res.l2_residual_vs_fdm}`} subtext={`12×12 2D Poisson Grid`} highlight="emerald" />
            <MetricKpiCard label="L₂ Error vs Exact" value={`${res.l2_residual_vs_exact}`} subtext="Chebyshev Quantum PINN" highlight="cyan" />
            <MetricKpiCard label="Runtime" value={`${res.runtime_ms}ms`} subtext={res.backend} highlight="neutral" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <Heatmap2DSvg grid={res.u_quantum_field} title="Quantum PINN 2D Solution Field u_Q(x, y)" accent="emerald" />
            <Heatmap2DSvg grid={res.u_fdm_field} title="Classical Finite Difference (FDM) Solution u_FDM(x, y)" />
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 24. QUANTUM NAS PARETO */}
      {track === 'qnas' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Winning Architecture" value={res.winner?.name} subtext={`${res.winner?.test_acc_pct}% Acc · ${res.winner?.cnot_depth} CNOTs`} highlight="emerald" />
            <MetricKpiCard label="Candidates Evaluated" value={`${res.candidates?.length}`} subtext="Pareto Non-Dominance Filter" highlight="cyan" />
          </div>
          <ParetoFrontierSvg candidates={res.candidates} />
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 25. QUANTUM SHAPLEY XAI */}
      {track === 'xai_shapley' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Prediction f(x) vs Base" value={`${res.prediction_value}`} subtext={`Baseline E[f]: ${res.base_value}`} highlight="cyan" />
            <MetricKpiCard label="Exact Coalitions" value={`${res.total_coalitions}`} subtext="Quadratic QAE Speedup" highlight="emerald" />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Quantum Shapley Waterfall Attributions φᵢ (ONNX / Custom Feature Vector)</span></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {(res.attributions || []).map((a) => (
                <div key={a.feature} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.7rem', fontFamily: 'monospace' }}>
                  <span style={{ minWidth: '60px' }}>{a.feature}</span>
                  <div style={{ flex: 1, height: '12px', background: '#0c0e13', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(100, Math.abs(a.exact_shapley) * 85)}%`, height: '100%', background: a.exact_shapley >= 0 ? '#10b981' : '#ef4444' }} />
                  </div>
                  <span style={{ minWidth: '90px', textAlign: 'right' }}>Exact: {a.exact_shapley} · QAE: {a.qae_shapley}</span>
                </div>
              ))}
            </div>
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}

      {/* 26. STIM QEC & DRAG PULSE */}
      {track === 'qec_pulse' && res && (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Pulse Fidelity" value={`${res.pulse_fidelity_pct}%`} subtext="DRAG Gaussian Envelope" highlight="emerald" />
            <MetricKpiCard label="Decoder Latency" value={`${res.decoder_latency_us} µs`} subtext="Stim Detector Sampler" highlight="cyan" />
            <MetricKpiCard label="Distances Evaluated" value={(res.distances || []).join(', ')} subtext={`${res.shots} Shots / Point`} highlight="amber" />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Logical Error Rate (LER) vs Physical Error Rate p (Stim)</span></div>
            <table className="lab-table" style={{ fontSize: '0.68rem' }}>
              <thead>
                <tr>
                  <th>Physical p</th>
                  {(res.distances || []).map((d) => <th key={d}>Distance d={d} LER</th>)}
                </tr>
              </thead>
              <tbody>
                {(res.ler_threshold_curve || []).map((row) => (
                  <tr key={row.physical_p}>
                    <td style={{ fontFamily: 'monospace' }}>{row.physical_p}</td>
                    {(res.distances || []).map((d) => <td key={d} style={{ fontFamily: 'monospace', color: 'var(--lab-emerald)' }}>{row[`ler_d${d}`]}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </>
      )}
    </div>
  );
}
