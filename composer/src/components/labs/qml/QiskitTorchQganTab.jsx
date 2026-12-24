import React, { useState } from 'react';
import { runTorchQganLab } from '../../../quantum-engine/labs/qiskit-ml-engine';
import { runBackendQiskitMl } from '../../../quantum-engine/labs/dataset-registry';
import MetricKpiCard from '../common/MetricKpiCard';

// Coolwarm diverging colormap matching matplotlib's cm.coolwarm
function coolwarmRgb(t) {
  const x = Math.max(0, Math.min(1, t));
  if (x <= 0.5) {
    const u = x * 2;
    return [
      Math.round(59 + (221 - 59) * u),
      Math.round(76 + (221 - 76) * u),
      Math.round(192 + (221 - 192) * u),
    ];
  }
  const u = (x - 0.5) * 2;
  return [
    Math.round(221 + (180 - 221) * u),
    Math.round(221 + (4 - 221) * u),
    Math.round(221 + (38 - 221) * u),
  ];
}

function Surface3DPlot({ grid = [], title, accent = '#38bdf8', diverge = false, yaw = -0.68, pitch = 0.52 }) {
  const rows = grid.length;
  const cols = grid[0]?.length || 0;
  if (!rows || !cols) {
    return (
      <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '12px', textAlign: 'center', fontSize: '0.66rem', color: '#94a3b8' }}>
        {title} (no data)
      </div>
    );
  }

  const flat = grid.flat();
  const rawMin = Math.min(...flat);
  const rawMax = Math.max(...flat);
  const zMin = diverge ? Math.min(rawMin, -0.02) : 0;
  const zMax = diverge ? Math.max(rawMax, 0.02) : Math.max(rawMax, 0.01);
  const zSpan = Math.max(1e-5, zMax - zMin);

  const w = 310;
  const h = 225;
  const cx = 136;
  const cy = 134;
  const scaleXY = 46;
  const scaleZ = 76;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);

  const proj = (x, y, zNorm) => {
    // x, y in [-1, 1], zNorm in [0, 1]
    const rx = x * cosY - y * sinY;
    const ry = x * sinY + y * cosY;
    const px = cx + rx * scaleXY * 1.45;
    const py = cy + ry * scaleXY * sinP - (zNorm - 0.12) * scaleZ * cosP;
    return [px, py, ry];
  };

  // Build quad faces from grid vertices
  const quads = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const gx0 = -1 + (2 * c) / Math.max(1, cols - 1);
      const gx1 = -1 + (2 * (c + 1)) / Math.max(1, cols - 1);
      const gy0 = -1 + (2 * r) / Math.max(1, rows - 1);
      const gy1 = -1 + (2 * (r + 1)) / Math.max(1, rows - 1);

      const v00 = grid[r][c];
      const v10 = grid[r][c + 1];
      const v11 = grid[r + 1][c + 1];
      const v01 = grid[r + 1][c];
      const vAvg = (v00 + v10 + v11 + v01) / 4;

      const p00 = proj(gx0, gy0, (v00 - zMin) / zSpan);
      const p10 = proj(gx1, gy0, (v10 - zMin) / zSpan);
      const p11 = proj(gx1, gy1, (v11 - zMin) / zSpan);
      const p01 = proj(gx0, gy1, (v01 - zMin) / zSpan);
      const depth = (p00[2] + p10[2] + p11[2] + p01[2]) / 4;

      const t = diverge
        ? 0.5 + 0.5 * (vAvg / Math.max(0.01, Math.abs(zMin), Math.abs(zMax)))
        : (vAvg - zMin) / zSpan;
      const [cr, cg, cb] = coolwarmRgb(t);
      quads.push({
        depth,
        points: `${p00[0].toFixed(1)},${p00[1].toFixed(1)} ${p10[0].toFixed(1)},${p10[1].toFixed(1)} ${p11[0].toFixed(1)},${p11[1].toFixed(1)} ${p01[0].toFixed(1)},${p01[1].toFixed(1)}`,
        fill: `rgb(${cr},${cg},${cb})`,
        val: vAvg,
      });
    }
  }
  quads.sort((a, b) => a.depth - b.depth);

  // Base box edges for [-2, 2] x [-2, 2]
  const b00 = proj(-1, -1, 0);
  const b10 = proj(1, -1, 0);
  const b11 = proj(1, 1, 0);
  const b01 = proj(-1, 1, 0);
  const t01 = proj(-1, 1, 1);
  const t00 = proj(-1, -1, 1);
  const t10 = proj(1, -1, 1);

  const gradId = `cw_${title.replace(/[^a-zA-Z0-9]/g, '')}`;
  const zTicks = [zMin, (zMin + zMax) / 2, zMax];

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '8px' }}>
      <div style={{ fontSize: '0.7rem', fontWeight: 600, color: accent, marginBottom: '4px', textAlign: 'center' }}>{title}</div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="rgb(59,76,192)" />
            <stop offset="50%" stopColor="rgb(221,221,221)" />
            <stop offset="100%" stopColor="rgb(180,4,38)" />
          </linearGradient>
        </defs>

        {/* Wireframe back box */}
        <path
          d={`M ${b00[0]},${b00[1]} L ${b10[0]},${b10[1]} L ${b11[0]},${b11[1]} L ${b01[0]},${b01[1]} Z M ${b00[0]},${b00[1]} L ${t00[0]},${t00[1]} M ${b10[0]},${b10[1]} L ${t10[0]},${t10[1]} M ${b01[0]},${b01[1]} L ${t01[0]},${t01[1]}`}
          fill="none"
          stroke="rgba(148,163,184,0.22)"
          strokeWidth="0.9"
        />

        {/* [-2, 2] X/Y axis ticks */}
        <text x={b01[0] - 6} y={b01[1] + 10} fill="#94a3b8" fontSize="7.2" textAnchor="end" fontFamily="monospace">-2</text>
        <text x={(b01[0] + b11[0]) / 2} y={(b01[1] + b11[1]) / 2 + 13} fill="#cbd5e1" fontSize="7.5" textAnchor="middle" fontFamily="monospace">x ∈ [-2, 2]</text>
        <text x={b11[0] + 4} y={b11[1] + 10} fill="#94a3b8" fontSize="7.2" fontFamily="monospace">2</text>
        <text x={b10[0] + 6} y={b10[1] + 4} fill="#94a3b8" fontSize="7.2" fontFamily="monospace">y=2</text>

        {/* Sorted 3D surface polygons */}
        {quads.map((q, idx) => (
          <polygon key={idx} points={q.points} fill={q.fill} stroke="rgba(15,23,42,0.38)" strokeWidth="0.55">
            <title>{`val ≈ ${q.val.toFixed(4)}`}</title>
          </polygon>
        ))}

        {/* Z-axis tick labels */}
        {zTicks.map((zv, idx) => {
          const zp = proj(-1, -1, (zv - zMin) / zSpan);
          return (
            <text key={idx} x={zp[0] - 5} y={zp[1] + 3} fill="#94a3b8" fontSize="6.8" textAnchor="end" fontFamily="monospace">
              {zv.toFixed(2)}
            </text>
          );
        })}

        {/* Colorbar */}
        <rect x={264} y={24} width={11} height={162} rx="2" fill={`url(#${gradId})`} stroke="rgba(255,255,255,0.22)" strokeWidth="0.6" />
        <text x={279} y={29} fill="#cbd5e1" fontSize="6.8" fontFamily="monospace">{zMax.toFixed(2)}</text>
        <text x={279} y={108} fill="#94a3b8" fontSize="6.8" fontFamily="monospace">{((zMin + zMax) / 2).toFixed(2)}</text>
        <text x={279} y={187} fill="#cbd5e1" fontSize="6.8" fontFamily="monospace">{zMin.toFixed(2)}</text>
      </svg>
    </div>
  );
}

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
                  color: '#f8fafc',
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

function buildLinearCdfFallback(pmfGrid = []) {
  const rows = pmfGrid.length;
  const cols = pmfGrid[0]?.length || 0;
  let acc = 0;
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => {
      acc += Number(pmfGrid[r][c] || 0);
      return Number(acc.toFixed(4));
    })
  );
}

export default function QiskitTorchQganTab() {
  const [gridBins, setGridBins] = useState(4);
  const [distribution, setDistribution] = useState('gaussian');
  const [ansatzReps, setAnsatzReps] = useState(3);
  const [nEpochs, setNEpochs] = useState(20);
  const [lr, setLr] = useState(0.015);
  const [seed, setSeed] = useState(123456);
  const [surfaceView, setSurfaceView] = useState('3d');
  const [yaw, setYaw] = useState(-0.68);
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
        seed,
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

  const genCdfGrid = res.gen_cdf_grid || qData.cdf_grid || buildLinearCdfFallback(qData.prob_grid || []);
  const realCdfGrid = res.real_cdf_grid || buildLinearCdfFallback(res.real_prob_grid || []);
  const diffCdfGrid =
    res.cdf_diff_grid ||
    realCdfGrid.map((row, r) => row.map((v, c) => Number((v - (genCdfGrid[r]?.[c] || 0)).toFixed(4))));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Simulator Honesty & Trade-off Banner */}
      <div className="lab-card" style={{ padding: '8px 14px', borderColor: 'rgba(245, 158, 11, 0.35)', background: 'rgba(245, 158, 11, 0.05)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
        <div style={{ fontSize: '0.68rem', color: '#fde68a' }}>
          <b>Simulator Notice ({res.execution_mode || 'classical_statevector_simulator'}):</b> Runs exact classical statevector simulation (<code>SamplerQNN</code>), not real QPU hardware. Lower interactive defaults (<code>4×4 = 4Q</code>, <code>20</code> epochs) train quickly on laptops; higher resolution (<code>8×8 = 6Q</code>) and <code>50</code> epochs yield lower KL divergence.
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

      {/* KPI Cards */}
      <div className="lab-kpi-grid">
        <MetricKpiCard label="Quantum KL Divergence" value={`${qData.kl_divergence ?? 0}`} subtext={`Params: ${qData.num_params ?? 0} θ · ${res.num_qubits}Q EfficientSU2`} highlight="emerald" />
        <MetricKpiCard label="Classical MLP KL Div" value={`${cData.kl_divergence ?? 0}`} subtext={`Params: ${cData.num_params ?? 0} · Softmax Baseline`} highlight="cyan" />
        <MetricKpiCard label="Max CDF Residual ‖ΔF‖∞" value={`${qData.max_cdf_error ?? 0}`} subtext={`Classical Baseline: ${cData.max_cdf_error ?? 0}`} highlight="amber" />
        <MetricKpiCard label="Runtime & Backend" value={`${res.runtime_ms ?? 0} ms`} subtext={`${res.backend} · ${res.n_epochs} epochs`} highlight="neutral" />
      </div>

      {/* Loss + Relative Entropy Charts with axis ticks, gridlines & legends */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Adversarial Loss: Generator vs. Discriminator</span>
          </div>
          {hist.length > 0 && (() => {
            const w = 400;
            const h = 215;
            const padL = 42, padR = 16, padT = 16, padB = 30;
            const allV = hist.flatMap((d) => [d.gen_loss, d.disc_loss]);
            const minV = Math.min(...allV);
            const maxV = Math.max(minV + 0.05, ...allV);
            const xAt = (i) => padL + (i / Math.max(1, hist.length - 1)) * (w - padL - padR);
            const yAt = (v) => h - padB - ((v - minV) / (maxV - minV)) * (h - padT - padB);
            const pG = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.gen_loss)}`).join(' ');
            const pD = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.disc_loss)}`).join(' ');
            const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minV + t * (maxV - minV));
            const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * Math.max(0, hist.length - 1)));
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={padL} y={padT} width={w - padL - padR} height={h - padT - padB} fill="#0c0e13" stroke="rgba(255,255,255,0.16)" />
                {yTicks.map((tv, i) => (
                  <g key={i}>
                    <line x1={padL} y1={yAt(tv)} x2={w - padR} y2={yAt(tv)} stroke="rgba(148,163,184,0.14)" strokeDasharray="3,3" />
                    <text x={padL - 5} y={yAt(tv) + 3} fill="#94a3b8" fontSize="7.5" textAnchor="end" fontFamily="monospace">{tv.toFixed(2)}</text>
                  </g>
                ))}
                {xTicks.map((idx, i) => (
                  <g key={i}>
                    <line x1={xAt(idx)} y1={padT} x2={xAt(idx)} y2={h - padB} stroke="rgba(148,163,184,0.10)" />
                    <text x={xAt(idx)} y={h - padB + 11} fill="#94a3b8" fontSize="7.5" textAnchor="middle" fontFamily="monospace">{idx + 1}</text>
                  </g>
                ))}
                <path d={pD} fill="none" stroke="#ec4899" strokeWidth="1.9" />
                <path d={pG} fill="none" stroke="#38bdf8" strokeWidth="2.1" />
                {/* Legend Box */}
                <rect x={w - padR - 118} y={padT + 6} width={112} height={32} rx="3" fill="rgba(7,7,9,0.88)" stroke="rgba(255,255,255,0.18)" />
                <line x1={w - padR - 110} y1={padT + 16} x2={w - padR - 95} y2={padT + 16} stroke="#38bdf8" strokeWidth="2" />
                <text x={w - padR - 90} y={padT + 19} fill="#e2e8f0" fontSize="7.5">generator loss</text>
                <line x1={w - padR - 110} y1={padT + 29} x2={w - padR - 95} y2={padT + 29} stroke="#ec4899" strokeWidth="2" />
                <text x={w - padR - 90} y={padT + 32} fill="#e2e8f0" fontSize="7.5">discriminator loss</text>
                <text x={(padL + w - padR) / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">Iteration</text>
                <text x={11} y={(padT + h - padB) / 2} fill="#94a3b8" fontSize="8" textAnchor="middle" transform={`rotate(-90 11 ${(padT + h - padB) / 2})`}>Loss</text>
              </svg>
            );
          })()}
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Relative Entropy D_KL(p_gen ‖ p_real)</span>
          </div>
          {hist.length > 0 && (() => {
            const w = 400;
            const h = 215;
            const padL = 42, padR = 16, padT = 16, padB = 30;
            const allV = hist.flatMap((d) => [d.kl_quantum, d.kl_classical]);
            const minV = 0;
            const maxV = Math.max(0.2, ...allV);
            const xAt = (i) => padL + (i / Math.max(1, hist.length - 1)) * (w - padL - padR);
            const yAt = (v) => h - padB - ((v - minV) / (maxV - minV)) * (h - padT - padB);
            const pQ = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.kl_quantum)}`).join(' ');
            const pC = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.kl_classical)}`).join(' ');
            const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minV + t * (maxV - minV));
            const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * Math.max(0, hist.length - 1)));
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={padL} y={padT} width={w - padL - padR} height={h - padT - padB} fill="#0c0e13" stroke="rgba(255,255,255,0.16)" />
                {yTicks.map((tv, i) => (
                  <g key={i}>
                    <line x1={padL} y1={yAt(tv)} x2={w - padR} y2={yAt(tv)} stroke="rgba(148,163,184,0.14)" strokeDasharray="3,3" />
                    <text x={padL - 5} y={yAt(tv) + 3} fill="#94a3b8" fontSize="7.5" textAnchor="end" fontFamily="monospace">{tv.toFixed(2)}</text>
                  </g>
                ))}
                {xTicks.map((idx, i) => (
                  <g key={i}>
                    <line x1={xAt(idx)} y1={padT} x2={xAt(idx)} y2={h - padB} stroke="rgba(148,163,184,0.10)" />
                    <text x={xAt(idx)} y={h - padB + 11} fill="#94a3b8" fontSize="7.5" textAnchor="middle" fontFamily="monospace">{idx + 1}</text>
                  </g>
                ))}
                <path d={pC} fill="none" stroke="#38bdf8" strokeDasharray="4,3" strokeWidth="1.8" />
                <path d={pQ} fill="none" stroke="#10b981" strokeWidth="2.3" />
                <rect x={w - padR - 122} y={padT + 6} width={116} height={32} rx="3" fill="rgba(7,7,9,0.88)" stroke="rgba(255,255,255,0.18)" />
                <line x1={w - padR - 114} y1={padT + 16} x2={w - padR - 99} y2={padT + 16} stroke="#10b981" strokeWidth="2.1" />
                <text x={w - padR - 94} y={padT + 19} fill="#e2e8f0" fontSize="7.5">{`Quantum (${qData.kl_divergence})`}</text>
                <line x1={w - padR - 114} y1={padT + 29} x2={w - padR - 99} y2={padT + 29} stroke="#38bdf8" strokeWidth="1.8" strokeDasharray="3,2" />
                <text x={w - padR - 94} y={padT + 32} fill="#e2e8f0" fontSize="7.5">{`Classical (${cData.kl_divergence})`}</text>
                <text x={(padL + w - padR) / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">Iteration</text>
                <text x={11} y={(padT + h - padB) / 2} fill="#94a3b8" fontSize="8" textAnchor="middle" transform={`rotate(-90 11 ${(padT + h - padB) / 2})`}>Relative entropy</text>
              </svg>
            );
          })()}
        </div>
      </div>

      {/* 3D Surface / 2D Heatmap Switcher */}
      <div className="lab-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <span className="lab-card-title" style={{ color: '#e2e8f0' }}>
            2D PDF &amp; 3-Panel CDF Comparison ({surfaceView === '3d' ? 'Isometric 3D Surface Plots' : '2D Grid Heatmaps'})
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {surfaceView === '3d' && (
              <label style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                Rotate Azimuth:
                <input type="range" min="-1.6" max="1.6" step="0.05" value={yaw} onChange={(e) => setYaw(Number(e.target.value))} style={{ width: '80px' }} />
              </label>
            )}
            <div style={{ display: 'flex', gap: '4px' }}>
              <button type="button" className={`lab-toggle-btn ${surfaceView === '3d' ? 'active' : ''}`} style={{ fontSize: '0.66rem', padding: '3px 9px' }} onClick={() => setSurfaceView('3d')}>
                3D Surfaces
              </button>
              <button type="button" className={`lab-toggle-btn ${surfaceView === '2d' ? 'active' : ''}`} style={{ fontSize: '0.66rem', padding: '3px 9px' }} onClick={() => setSurfaceView('2d')}>
                2D Heatmaps
              </button>
            </div>
          </div>
        </div>

        {surfaceView === '3d' ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px' }}>
            <Surface3DPlot grid={qData.prob_grid || []} title="Generated PDF p_gen(x, y)" accent="#10b981" yaw={yaw} />
            <Surface3DPlot grid={genCdfGrid} title="Generated CDF F_gen(x, y)" accent="#38bdf8" yaw={yaw} />
            <Surface3DPlot grid={realCdfGrid} title="True CDF F_real(x, y)" accent="#c084fc" yaw={yaw} />
            <Surface3DPlot grid={diffCdfGrid} title="Difference between CDFs (F_real − F_gen)" accent="#f59e0b" diverge yaw={yaw} />
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
            <DensityHeatmapCard grid={res.real_prob_grid} title="Target PMF p_real(x, y)" accent="#38bdf8" />
            <DensityHeatmapCard grid={qData.prob_grid} title="Quantum qGAN PMF p_gen(x, y)" accent="#10b981" />
            <DensityHeatmapCard grid={cData.prob_grid} title="Classical MLP PMF p_cls(x, y)" accent="#c084fc" />
            <DensityHeatmapCard grid={diffCdfGrid} title="CDF Residual (F_real − F_gen)" accent="#f59e0b" diverge />
          </div>
        )}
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
