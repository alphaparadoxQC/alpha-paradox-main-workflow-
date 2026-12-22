import React, { useState } from 'react';
import { runTorchQganLab } from '../../../quantum-engine/labs/qiskit-ml-engine';
import { runBackendQiskitMl } from '../../../quantum-engine/labs/dataset-registry';
import MetricKpiCard from '../common/MetricKpiCard';

function DensityHeatmapCard({ grid = [], title, accent, diverge = false }) {
  const cols = grid[0]?.length || 1;
  const maxAbs = diverge
    ? Math.max(0.02, ...grid.flat().map(Math.abs))
    : Math.max(0.02, ...grid.flat());

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ fontSize: '0.7rem', fontWeight: '600', color: accent, marginBottom: '6px', textAlign: 'center' }}>{title}</div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: '3px' }}>
        {grid.flatMap((row, r) =>
          row.map((val, c) => {
            let bg;
            if (diverge) {
              const alpha = Math.min(0.9, 0.15 + 0.75 * (Math.abs(val) / maxAbs));
              bg = val >= 0 ? `rgba(16, 185, 129, ${alpha})` : `rgba(239, 68, 68, ${alpha})`;
            } else {
              const alpha = Math.min(0.95, 0.1 + 0.85 * (val / maxAbs));
              bg = `rgba(56, 189, 248, ${alpha})`;
            }
            return (
              <div
                key={`${r}-${c}`}
                title={`(${r},${c}): ${val}`}
                style={{
                  aspectRatio: '1 / 1',
                  background: bg,
                  borderRadius: '3px',
                  border: '1px solid rgba(255,255,255,0.08)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: cols <= 4 ? '0.62rem' : '0.46rem',
                  fontFamily: 'monospace',
                  color: '#f8fafc'
                }}
              >
                {cols <= 4 ? val.toFixed(3) : val.toFixed(2)}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function QiskitTorchQganTab() {
  const [gridBins, setGridBins] = useState(4);
  const [distribution, setDistribution] = useState('gaussian');
  const [ansatzReps, setAnsatzReps] = useState(3);
  const [nEpochs, setNEpochs] = useState(20);
  const [lr, setLr] = useState(0.015);
  const [seed, setSeed] = useState(123456);
  const [busy, setBusy] = useState(false);

  const [res, setRes] = useState(() =>
    runTorchQganLab({ gridBins: 4, distribution: 'gaussian', ansatzReps: 3, nEpochs: 20, lr: 0.015, seed: 123456 })
  );
  const [status, setStatus] = useState(
    'Initialized via browser Born statevector simulator. Click "Train PyTorch qGAN" to run SamplerQNN + TorchConnector against Classical MLP on FastAPI.'
  );

  const handleRun = async () => {
    setBusy(true);
    try {
      const out = await runBackendQiskitMl('torch-qgan', {
        grid_bins: gridBins,
        distribution,
        ansatz_reps: ansatzReps,
        n_epochs: nEpochs,
        lr,
        seed
      });
      setRes(out);
      setStatus(`Completed via [${out.backend}] (${out.execution_mode}) in ${out.runtime_ms} ms — ${out.num_qubits}Q, seed=${out.seed}.`);
    } catch (err) {
      const fb = runTorchQganLab({ gridBins, distribution, ansatzReps, nEpochs, lr, seed });
      setRes(fb);
      setStatus(`Backend unavailable (${err.message}) — running air-gapped browser Born simulator (${fb.runtime_ms} ms).`);
    } finally {
      setBusy(false);
    }
  };

  const qData = res.quantum || {};
  const cData = res.classical || {};
  const hist = res.history || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Simulator Honesty & Trade-off Banner */}
      <div className="lab-card" style={{ padding: '8px 14px', borderColor: 'rgba(245, 158, 11, 0.35)', background: 'rgba(245, 158, 11, 0.05)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
        <div style={{ fontSize: '0.68rem', color: '#fde68a' }}>
          <b>Simulator Notice ({res.execution_mode || 'classical_statevector_simulator'}):</b> Runs exact classical statevector simulation (`SamplerQNN`), not real QPU hardware. Lower interactive defaults (`4×4 = 4Q`, `20` epochs) train quickly on laptops; higher resolution (`8×8 = 6Q`) and `50` epochs yield lower KL divergence.
        </div>
        <span style={{ fontSize: '0.62rem', fontFamily: 'var(--lab-font-mono)', color: '#fbbf24' }}>
          seed={res.seed} · {res.num_qubits}Q · reps={res.ansatz_reps}
        </span>
      </div>

      {/* Controls */}
      <div className="lab-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Target Distribution:
              <select className="lab-select" value={distribution} onChange={(e) => setDistribution(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="gaussian">Isotropic 2D Gaussian N(0, I)</option>
                <option value="bimodal">Symmetric 2-Peak Mixture</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Grid Resolution:
              <select className="lab-select" value={gridBins} onChange={(e) => setGridBins(Number(e.target.value))} style={{ marginLeft: '6px' }}>
                <option value={4}>4×4 Bins (4 Qubits · Fast Default)</option>
                <option value={8}>8×8 Bins (6 Qubits · Notebook 04)</option>
              </select>
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              EfficientSU2 Reps: <b>{ansatzReps}</b>
              <input type="range" min="1" max="6" value={ansatzReps} onChange={(e) => setAnsatzReps(Number(e.target.value))} style={{ marginLeft: '6px', width: '65px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Epochs: <b>{nEpochs}</b>
              <input type="range" min="10" max="50" step="5" value={nEpochs} onChange={(e) => setNEpochs(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Adam LR: <b>{lr}</b>
              <input type="range" min="0.005" max="0.04" step="0.005" value={lr} onChange={(e) => setLr(Number(e.target.value))} style={{ marginLeft: '6px', width: '65px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Seed:
              <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 123456)} className="lab-select" style={{ marginLeft: '6px', width: '72px', padding: '2px 5px' }} />
            </label>
          </div>
          <button type="button" className="lab-action-btn primary" onClick={handleRun} disabled={busy} style={{ fontSize: '0.72rem', padding: '6px 12px' }}>
            {busy ? 'Training PyTorch qGAN...' : 'Train PyTorch qGAN vs. Classical MLP'}
          </button>
        </div>
        <div style={{ fontSize: '0.68rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>{status}</div>
      </div>

      {/* KPI Cards comparing Quantum vs Classical fairly */}
      <div className="lab-kpi-grid">
        <MetricKpiCard label="Quantum KL Divergence" value={`${qData.kl_divergence ?? 0}`} subtext={`Params: ${qData.num_params ?? 0} θ · ${res.num_qubits}Q EfficientSU2`} highlight="emerald" />
        <MetricKpiCard label="Classical MLP KL Div" value={`${cData.kl_divergence ?? 0}`} subtext={`Params: ${cData.num_params ?? 0} · Softmax Baseline`} highlight="cyan" />
        <MetricKpiCard label="Max CDF Residual ‖ΔF‖∞" value={`${qData.max_cdf_error ?? 0}`} subtext={`Classical Baseline: ${cData.max_cdf_error ?? 0}`} highlight="amber" />
        <MetricKpiCard label="Runtime & Backend" value={`${res.runtime_ms ?? 0} ms`} subtext={`${res.backend} · ${res.n_epochs} epochs`} highlight="neutral" />
      </div>

      {/* Loss + Relative Entropy Charts */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Adversarial Loss: Quantum Generator (Blue) vs. Discriminator (Pink)</span>
          </div>
          {hist.length > 0 && (() => {
            const w = 380;
            const h = 195;
            const pad = 28;
            const allV = hist.flatMap(d => [d.gen_loss, d.disc_loss]);
            const minV = Math.min(...allV);
            const maxV = Math.max(minV + 0.05, ...allV);
            const xAt = (i) => pad + (i / Math.max(1, hist.length - 1)) * (w - 2 * pad);
            const yAt = (v) => h - pad - ((v - minV) / (maxV - minV)) * (h - 2 * pad);
            const pG = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.gen_loss)}`).join(' ');
            const pD = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.disc_loss)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={pad} y={12} width={w - 2 * pad} height={h - pad - 12} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                <path d={pD} fill="none" stroke="#ec4899" strokeWidth="1.9" />
                <path d={pG} fill="none" stroke="#38bdf8" strokeWidth="2.1" />
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">
                  {`Epoch (1 → ${hist.length}) · L_adv = −Σ w [y log D + (1−y) log(1−D)]`}
                </text>
              </svg>
            );
          })()}
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Relative Entropy D_KL(p_gen ‖ p_real): Quantum (Green) vs. Classical MLP (Cyan)</span>
          </div>
          {hist.length > 0 && (() => {
            const w = 380;
            const h = 195;
            const pad = 28;
            const allV = hist.flatMap(d => [d.kl_quantum, d.kl_classical]);
            const minV = 0;
            const maxV = Math.max(0.2, ...allV);
            const xAt = (i) => pad + (i / Math.max(1, hist.length - 1)) * (w - 2 * pad);
            const yAt = (v) => h - pad - ((v - minV) / (maxV - minV)) * (h - 2 * pad);
            const pQ = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.kl_quantum)}`).join(' ');
            const pC = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.kl_classical)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={pad} y={12} width={w - 2 * pad} height={h - pad - 12} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                <path d={pC} fill="none" stroke="#38bdf8" strokeDasharray="4,3" strokeWidth="1.8" />
                <path d={pQ} fill="none" stroke="#10b981" strokeWidth="2.3" />
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">
                  {`Final D_KL — Quantum: ${qData.kl_divergence} | Classical: ${cData.kl_divergence}`}
                </text>
              </svg>
            );
          })()}
        </div>
      </div>

      {/* Density & CDF Residual Heatmaps */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
        <DensityHeatmapCard grid={res.real_prob_grid} title="Target PMF p_real(x, y)" accent="#38bdf8" />
        <DensityHeatmapCard grid={qData.prob_grid} title="Quantum qGAN PMF p_gen(x, y)" accent="#10b981" />
        <DensityHeatmapCard grid={cData.prob_grid} title="Classical MLP PMF p_cls(x, y)" accent="#c084fc" />
        <DensityHeatmapCard grid={res.cdf_diff_grid} title="CDF Residual (F_real − F_gen)" accent="#f59e0b" diverge />
      </div>

      {/* Formula, Hyperparameters & License Footer */}
      <div className="lab-card" style={{ padding: '10px 14px', fontSize: '0.68rem', color: 'var(--lab-text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div>
          <b style={{ color: '#e2e8f0' }}>Formulas &amp; Hyperparameters:</b> Generator = <code>H^{res.num_qubits} + EfficientSU2(reps={res.ansatz_reps})</code> ({qData.num_params} params) vs Classical MLP ({cData.num_params} params); Discriminator = <code>Linear(2→20)→LeakyReLU(0.2)→Linear(20→1)→σ</code>; Optimizers = <code>Adam(lr={res.lr}, β₁=0.7, β₂=0.999, wd=0.005)</code>; Metrics = <code>D_KL(p_gen‖p_real)</code> &amp; <code>‖F_real−F_gen‖∞</code>.
        </div>
        <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>
          {res.attribution || 'Adapted from qiskit-community/qiskit-machine-learning 04_torch_qgan.ipynb (Apache-2.0 License)'}
        </div>
      </div>
    </div>
  );
}
