import React, { useCallback, useEffect, useRef, useState } from 'react';
import MetricKpiCard from '../common/MetricKpiCard';
import {
  runNmrJCouplingInBrowser,
  runNmrJCouplingLab,
  runReactionBarrierInBrowser,
  runReactionBarrierLab
} from '../../../quantum-engine/labs/chem-bio-phase1-engine';

function triggerDownload(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function ModePill({ fallback, label }) {
  return (
    <span
      style={{
        fontSize: '0.62rem',
        fontWeight: 700,
        padding: '2px 8px',
        borderRadius: '10px',
        background: fallback ? 'rgba(245,158,11,0.16)' : 'rgba(16,185,129,0.16)',
        border: fallback ? '1px solid rgba(245,158,11,0.45)' : '1px solid rgba(16,185,129,0.45)',
        color: fallback ? '#fbbf24' : '#34d399'
      }}
    >
      {fallback ? 'BROWSER FALLBACK (OFFLINE)' : label || 'FASTAPI SCIENTIFIC BACKEND'}
    </span>
  );
}

function SvgSeriesPlot({ series, title, xLabel, yLabel, height = 175 }) {
  const w = 460;
  const h = height;
  const pad = { l: 46, r: 16, t: 16, b: 30 };
  const pts = series.flatMap((s) => s.points || []);
  const minX = pts.length ? Math.min(...pts.map((p) => p.x)) : 0;
  const maxX = pts.length ? Math.max(...pts.map((p) => p.x)) : 1;
  const minY = pts.length ? Math.min(...pts.map((p) => p.y)) : 0;
  const maxY = pts.length ? Math.max(...pts.map((p) => p.y)) : 1;
  const spanX = Math.max(1e-6, maxX - minX);
  const spanY = Math.max(1e-6, maxY - minY);
  const mx = (x) => pad.l + ((x - minX) / spanX) * (w - pad.l - pad.r);
  const my = (y) => h - pad.b - ((y - minY) / spanY) * (h - pad.t - pad.b);

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
        <span style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8' }}>{title}</span>
        <div style={{ display: 'flex', gap: '10px', fontSize: '0.62rem' }}>
          {series.map((s) => (
            <span key={s.label} style={{ color: s.color }}>
              ● {s.label}
            </span>
          ))}
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const yv = minY + t * spanY;
          const py = my(yv);
          return (
            <g key={`y-${t}`}>
              <line x1={pad.l} y1={py} x2={w - pad.r} y2={py} stroke="rgba(148,163,184,0.14)" />
              <text x={pad.l - 5} y={py + 3} fill="#94a3b8" fontSize="8" fontFamily="monospace" textAnchor="end">
                {Math.abs(yv) >= 100 ? yv.toFixed(0) : yv.toFixed(2)}
              </text>
            </g>
          );
        })}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const xv = minX + t * spanX;
          const px = mx(xv);
          return (
            <g key={`x-${t}`}>
              <line x1={px} y1={h - pad.b} x2={px} y2={h - pad.b + 4} stroke="#94a3b8" strokeWidth="1" />
              <text x={px} y={h - pad.b + 12} fill="#94a3b8" fontSize="7.5" fontFamily="monospace" textAnchor="middle">
                {Math.abs(spanX) >= 20 ? xv.toFixed(0) : xv.toFixed(2)}
              </text>
            </g>
          );
        })}
        {series.map((s) => {
          if (!s.points?.length) return null;
          const d = s.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${mx(p.x).toFixed(1)} ${my(p.y).toFixed(1)}`).join(' ');
          return <path key={s.label} d={d} fill="none" stroke={s.color} strokeWidth={s.dashed ? '1.6' : '2'} strokeDasharray={s.dashed ? '5 3' : undefined} />;
        })}
        <text x={w / 2} y={h - 4} fill="#94a3b8" fontSize="8.5" textAnchor="middle">{xLabel}</text>
        <text x={12} y={h / 2} fill="#94a3b8" fontSize="8.5" textAnchor="middle" transform={`rotate(-90 12 ${h / 2})`}>{yLabel}</text>
      </svg>
    </div>
  );
}

export default function TrackAChemistryTab() {
  const [sub, setSub] = useState('barrier');

  // Reaction barrier controls
  const [catalystPct, setCatalystPct] = useState(25);
  const [tempMin, setTempMin] = useState(250);
  const [tempMax, setTempMax] = useState(850);
  const [rxnBusy, setRxnBusy] = useState(false);
  const [rxnRes, setRxnRes] = useState(() =>
    runReactionBarrierInBrowser({ catalyst_reduction_pct: 25, temp_min_k: 250, temp_max_k: 850 })
  );

  // NMR controls
  const [nmrPreset, setNmrPreset] = useState('AB');
  const [dnuScale, setDnuScale] = useState(1.0);
  const [jScale, setJScale] = useState(1.0);
  const [linewidth, setLinewidth] = useState(1.2);
  const [nmrBusy, setNmrBusy] = useState(false);
  const [nmrRes, setNmrRes] = useState(() =>
    runNmrJCouplingInBrowser({ preset: 'AB', delta_nu_scale: 1.0, j_scale: 1.0, linewidth_hz: 1.2 })
  );
  const nmrReqRef = useRef(0);

  const runBarrier = async () => {
    setRxnBusy(true);
    try {
      setRxnRes(await runReactionBarrierLab({ catalyst_reduction_pct: catalystPct, temp_min_k: tempMin, temp_max_k: tempMax }));
    } finally {
      setRxnBusy(false);
    }
  };

  const executeNmr = useCallback(async (opts) => {
    const id = ++nmrReqRef.current;
    setNmrBusy(true);
    try {
      const data = await runNmrJCouplingLab({
        preset: opts.preset,
        delta_nu_scale: opts.dnuScale,
        j_scale: opts.jScale,
        linewidth_hz: opts.linewidth,
      });
      if (id === nmrReqRef.current && data) setNmrRes(data);
    } finally {
      if (id === nmrReqRef.current) setNmrBusy(false);
    }
  }, []);

  const runNmr = () => executeNmr({ preset: nmrPreset, dnuScale, jScale, linewidth });

  // Recompute immediately when the user switches spin system (AB -> ABX, etc.) or tweaks NMR sliders
  useEffect(() => {
    if (sub !== 'nmr') return undefined;
    const t = setTimeout(() => {
      executeNmr({ preset: nmrPreset, dnuScale, jScale, linewidth });
    }, 100);
    return () => clearTimeout(t);
  }, [sub, nmrPreset, dnuScale, jScale, linewidth, executeNmr]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button className={`lab-toggle-btn ${sub === 'barrier' ? 'active' : ''}`} onClick={() => setSub('barrier')}>
          A.1 Reaction Barrier &amp; Kinetics (PySCF STO-3G)
        </button>
        <button className={`lab-toggle-btn ${sub === 'nmr' ? 'active' : ''}`} onClick={() => setSub('nmr')}>
          A.2 NMR Spin–Spin J-Coupling Hamiltonian
        </button>
      </div>

      {sub === 'barrier' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }} title="Scales Eₐ × (1 − f); illustrative visualization, not a simulated transition state">
                Illustrative Catalyst Barrier Shift: <strong>{catalystPct}%</strong>
                <input type="range" min={0} max={70} value={catalystPct} onChange={(e) => setCatalystPct(Number(e.target.value))} style={{ marginLeft: '8px', verticalAlign: 'middle' }} />
              </label>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                T_min (K):
                <input type="number" className="lab-select" min={150} max={600} value={tempMin} onChange={(e) => setTempMin(Number(e.target.value) || 250)} style={{ width: '64px', marginLeft: '6px' }} />
              </label>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                T_max (K):
                <input type="number" className="lab-select" min={350} max={1500} value={tempMax} onChange={(e) => setTempMax(Number(e.target.value) || 850)} style={{ width: '64px', marginLeft: '6px' }} />
              </label>
              <button className="lab-btn-primary" onClick={runBarrier} disabled={rxnBusy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
                {rxnBusy ? 'Computing…' : 'Run Kinetics Sweep'}
              </button>
            </div>
            <ModePill fallback={rxnRes.browser_fallback} label="FASTAPI PYSCF PRESETS" />
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Uncatalyzed E_a (STO-3G)" value={`${rxnRes.uncatalyzed_barrier_kcal} kcal/mol`} subtext="H + H₂ → H₂ + H collinear UHF" highlight="amber" />
            <MetricKpiCard label="Shifted E_a (Illustrative)" value={`${rxnRes.catalyzed_barrier_kcal} kcal/mol`} subtext={`Eₐ × (1 − ${rxnRes.catalyst_reduction_pct}%) · not a TS calc`} highlight="emerald" />
            <MetricKpiCard label="H₂ Harmonic Freq (STO-3G)" value={`${rxnRes.h2_vibrational?.harmonic_freq_cm1} cm⁻¹`} subtext={`FCI PES fit (~0.756 Å); HF opt 0.712 Å = 5485 cm⁻¹ (exp. 4401)`} highlight="cyan" />
            <MetricKpiCard label="H₂ 1st Excitation (STO-3G)" value={`${rxnRes.h2_excitation_gap?.ev} eV`} subtext={`Minimal basis (~11 eV exp.) · ${rxnRes.h2_excitation_gap?.wavelength_nm} nm`} highlight="cyan" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
            <SvgSeriesPlot
              title="Reaction Coordinate Profile: H + H₂ → H₂ + H"
              xLabel="R₁ − R₂ (Å)"
              yLabel="ΔE (kcal/mol)"
              series={[
                { label: 'Uncatalyzed (UHF)', color: '#f59e0b', points: rxnRes.profile.map((p) => ({ x: p.coord_angstrom, y: p.rel_kcal_mol })) },
                { label: 'Catalyzed Pathway', color: '#10b981', points: rxnRes.profile.map((p) => ({ x: p.coord_angstrom, y: p.catalyzed_kcal_mol })) }
              ]}
            />
            <SvgSeriesPlot
              title="Simplified Eyring TST (ΔG‡ ≈ Eₐ; entropy & tunnelling neglected)"
              xLabel="Temperature (K)"
              yLabel="log₁₀ k (s⁻¹, unimolecular TST approx.)"
              series={[
                { label: 'Eyring (Uncat)', color: '#f59e0b', dashed: true, points: rxnRes.kinetics_curve.map((p) => ({ x: p.temp_k, y: p.log10_k_eyring_uncat })) },
                { label: 'Eyring (Illustrative shift)', color: '#10b981', points: rxnRes.kinetics_curve.map((p) => ({ x: p.temp_k, y: p.log10_k_eyring_cat })) }
              ]}
            />
          </div>

          <SvgSeriesPlot
            title="H₂ STO-3G Potential Energy Surface (Exact FCI vs. Hartree–Fock Baseline)"
            xLabel="Bond Length r (Å)"
            yLabel="Energy (Ha)"
            height={165}
            series={[
              { label: 'Exact FCI (Quantum Ground)', color: '#38bdf8', points: rxnRes.h2_pes.map((p) => ({ x: p.distance_angstrom, y: p.fci_hartree })) },
              { label: 'Hartree–Fock Baseline', color: '#f43f5e', dashed: true, points: rxnRes.h2_pes.map((p) => ({ x: p.distance_angstrom, y: p.hf_hartree })) }
            ]}
          />

          <div className="lab-card" style={{ padding: '12px 14px', overflowX: 'auto' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#f4f4f5', marginBottom: '8px' }}>
              Active-Space Benchmark (CAS vs Full FCI · qiskit_nature 0.8.0 + PySCF STO-3G)
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.68rem' }}>
              <thead>
                <tr style={{ color: '#94a3b8', borderBottom: '1px solid var(--lab-border)', textAlign: 'left' }}>
                  <th style={{ padding: '4px 6px' }}>Molecule</th>
                  <th style={{ padding: '4px 6px' }}>Space</th>
                  <th style={{ padding: '4px 6px' }}>HF (Ha)</th>
                  <th style={{ padding: '4px 6px' }}>E_AS (Ha)</th>
                  <th style={{ padding: '4px 6px' }}>Full FCI (Ha)</th>
                  <th style={{ padding: '4px 6px' }}>% Corr. Rec.</th>
                  <th style={{ padding: '4px 6px' }}>Err vs FCI (mHa / kcal)</th>
                  <th style={{ padding: '4px 6px' }}>JW Q / Terms</th>
                  <th style={{ padding: '4px 6px' }}>Parity-2Q / Terms</th>
                </tr>
              </thead>
              <tbody>
                {rxnRes.mapper_table.map((row) => (
                  <tr key={row.molecule} style={{ borderBottom: '1px solid rgba(148,163,184,0.1)', fontFamily: 'monospace' }}>
                    <td style={{ padding: '4px 6px', color: '#38bdf8', fontWeight: 600 }}>{row.molecule}</td>
                    <td style={{ padding: '4px 6px' }}>{row.active_space}</td>
                    <td style={{ padding: '4px 6px' }}>{Number(row.hf_hartree).toFixed(6)}</td>
                    <td style={{ padding: '4px 6px', color: '#34d399' }}>{Number(row.exact_hartree).toFixed(6)}</td>
                    <td style={{ padding: '4px 6px' }}>{row.full_fci_hartree !== null ? Number(row.full_fci_hartree).toFixed(6) : '—'}</td>
                    <td style={{ padding: '4px 6px', color: row.corr_recovered_pct === 100 ? '#34d399' : '#fbbf24' }}>
                      {row.corr_recovered_pct !== null && row.corr_recovered_pct !== undefined ? `${Number(row.corr_recovered_pct).toFixed(1)}%` : '—'}
                    </td>
                    <td style={{ padding: '4px 6px', color: row.err_vs_full_fci_mha === 0 ? '#34d399' : '#f59e0b' }}>
                      {row.err_vs_full_fci_mha !== null && row.err_vs_full_fci_mha !== undefined
                        ? `${Number(row.err_vs_full_fci_mha).toFixed(2)} mHa / ${Number(row.err_vs_full_fci_kcal).toFixed(2)} kcal`
                        : '—'}
                    </td>
                    <td style={{ padding: '4px 6px' }}>{row.jw_qubits}Q / {row.jw_terms}</td>
                    <td style={{ padding: '4px 6px', color: '#fbbf24' }}>{row.parity2q_qubits}Q / {row.parity2q_terms}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)', maxWidth: '720px' }}>
              <div><strong>Honesty Note:</strong> {rxnRes.literature_note}</div>
              <div style={{ marginTop: '3px', fontFamily: 'monospace' }}>{rxnRes.formulas.join('  |  ')}</div>
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button
                className="lab-toggle-btn"
                title="Purely classical Eyring/UHF calculation above — exported OpenQASM is a pedagogical circuit template"
                onClick={() => triggerDownload('h2_vqe_parity2q.qasm', rxnRes.qasm_export)}
              >
                ⬇ QPE/VQE Template (QASM)
              </button>
              <button
                className="lab-toggle-btn"
                onClick={() => {
                  const csv = ['coord_A,uhf_Ha,rel_kcal_mol,catalyzed_kcal_mol', ...rxnRes.profile.map((p) => `${p.coord_angstrom},${p.uhf_hartree},${p.rel_kcal_mol},${p.catalyzed_kcal_mol}`)].join('\n');
                  triggerDownload('h_h2_barrier_profile.csv', csv, 'text/csv');
                }}
              >
                ⬇ Barrier CSV
              </button>
              <button className="lab-toggle-btn" onClick={() => triggerDownload('track_a_reaction_report.json', JSON.stringify(rxnRes, null, 2), 'application/json')}>⬇ JSON Report</button>
            </div>
          </div>
        </>
      )}

      {sub === 'nmr' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                Spin System:
                <select className="lab-select" value={nmrPreset} onChange={(e) => setNmrPreset(e.target.value)} style={{ marginLeft: '6px' }}>
                  <option value="AX">AX (Weak Coupling, 2 Spins)</option>
                  <option value="AB">AB (Strong Roofing, 2 Spins)</option>
                  <option value="AMX">AMX (Vinyl-like, 3 Spins)</option>
                  <option value="ABX">ABX (Strong A/B, 3 Spins)</option>
                  <option value="AA_BB">A₂B₂-like Chain (4 Spins)</option>
                </select>
              </label>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                Δν Scale: <strong>{dnuScale.toFixed(1)}×</strong>
                <input type="range" min={0.4} max={2.5} step={0.1} value={dnuScale} onChange={(e) => setDnuScale(Number(e.target.value))} style={{ marginLeft: '6px', verticalAlign: 'middle', width: '75px' }} />
              </label>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                J Scale: <strong>{jScale.toFixed(1)}×</strong>
                <input type="range" min={0.4} max={2.5} step={0.1} value={jScale} onChange={(e) => setJScale(Number(e.target.value))} style={{ marginLeft: '6px', verticalAlign: 'middle', width: '75px' }} />
              </label>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                FWHM (Hz):
                <input type="number" className="lab-select" min={0.4} max={4} step={0.2} value={linewidth} onChange={(e) => setLinewidth(Number(e.target.value) || 1.2)} style={{ width: '58px', marginLeft: '6px' }} />
              </label>
              <button className="lab-btn-primary" onClick={runNmr} disabled={nmrBusy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
                {nmrBusy ? 'Diagonalizing…' : 'Simulate Spectrum'}
              </button>
            </div>
            <ModePill fallback={nmrRes.browser_fallback} label="FASTAPI EXACT ED" />
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Spins / Matrix Dim" value={`${nmrRes.n_spins} Spins`} subtext={`dim = 2^${nmrRes.n_spins} = ${nmrRes.dim ?? (1 << nmrRes.n_spins)}`} highlight="cyan" />
            <MetricKpiCard label="Max |J / Δν|" value={nmrRes.max_j_over_delta_nu} subtext={nmrRes.regime} highlight={nmrRes.max_j_over_delta_nu > 0.25 ? 'amber' : 'emerald'} />
            <MetricKpiCard label="Exact vs. 1st-Order MAE" value={nmrRes.quantum_vs_classical_mae} subtext={`FWHM ${nmrRes.fwhm_hz ?? linewidth} Hz (γ = HWHM ${nmrRes.hwhm_gamma_hz ?? (linewidth / 2).toFixed(2)} Hz)`} highlight="cyan" />
            <MetricKpiCard label="Observed Transitions" value={`${nmrRes.quantum_sticks?.length || 0}`} subtext={`Runtime ${nmrRes.runtime_ms} ms`} highlight="emerald" />
          </div>

          <SvgSeriesPlot
            title={`1D NMR Spectrum — ${nmrRes.preset_label}`}
            xLabel="Frequency Offset (Hz)"
            yLabel="Normalized Intensity"
            height={215}
            series={[
              { label: 'Exact (full diagonalization)', color: '#38bdf8', points: nmrRes.spectrum.map((p) => ({ x: p.freq_hz, y: p.quantum })) },
              { label: '1st-Order Classical Baseline', color: '#f59e0b', dashed: true, points: nmrRes.spectrum.map((p) => ({ x: p.freq_hz, y: p.classical })) }
            ]}
          />

          <div className="lab-card" style={{ padding: '10px 14px', overflowX: 'auto' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>
              NMR Line Table — {nmrRes.preset} ({nmrRes.n_spins} spins · {nmrRes.dim ?? (1 << nmrRes.n_spins)}×{nmrRes.dim ?? (1 << nmrRes.n_spins)} Hamiltonian · {nmrRes.quantum_sticks?.length || 0} transitions)
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.67rem', fontFamily: 'monospace' }}>
              <thead>
                <tr style={{ color: '#475569', borderBottom: '1px solid var(--lab-border)', textAlign: 'left' }}>
                  <th style={{ padding: '3px 8px' }}>#</th>
                  <th style={{ padding: '3px 8px' }}>Frequency (Hz)</th>
                  <th style={{ padding: '3px 8px' }}>Exact Intensity</th>
                </tr>
              </thead>
              <tbody>
                {(nmrRes.quantum_sticks || []).slice(0, 16).map((s, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid rgba(148,163,184,0.12)' }}>
                    <td style={{ padding: '3px 8px', color: '#64748b' }}>{idx + 1}</td>
                    <td style={{ padding: '3px 8px', color: '#0369a1' }}>{Number(s.freq_hz).toFixed(2)} Hz</td>
                    <td style={{ padding: '3px 8px', color: '#047857' }}>{Number(s.intensity).toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)', fontFamily: 'monospace' }}>
              {nmrRes.formulas.join('  |  ')}
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                className="lab-toggle-btn"
                title="Spectrum above uses classical exact diagonalization — exported OpenQASM is a pedagogical Trotter template"
                onClick={() => triggerDownload(`nmr_${nmrRes.preset}_trotter.qasm`, nmrRes.qasm_export)}
              >
                ⬇ Trotter Template (QASM)
              </button>
              <button
                className="lab-toggle-btn"
                onClick={() => {
                  const csv = ['freq_hz,quantum_intensity,classical_1st_order', ...nmrRes.spectrum.map((p) => `${p.freq_hz},${p.quantum},${p.classical}`)].join('\n');
                  triggerDownload(`nmr_${nmrRes.preset}_spectrum.csv`, csv, 'text/csv');
                }}
              >
                ⬇ Spectrum CSV
              </button>
              <button className="lab-toggle-btn" onClick={() => triggerDownload(`nmr_${nmrRes.preset}_report.json`, JSON.stringify(nmrRes, null, 2), 'application/json')}>⬇ JSON Report</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
