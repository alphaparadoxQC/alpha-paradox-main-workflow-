import React, { useState } from 'react';
import MetricKpiCard from '../common/MetricKpiCard';
import {
  runDiffGeoOptInBrowser,
  runDiffGeoOptLab,
  runQpeResourceEstimatorInBrowser,
  runQpeResourceEstimatorLab,
  runVibronicDynamicsInBrowser,
  runVibronicDynamicsLab,
  runXasRixsInBrowser,
  runXasRixsLab
} from '../../../quantum-engine/labs/chem-pennylane-new-engine';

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
        fontSize: '0.62rem', fontWeight: 700, padding: '2px 8px', borderRadius: '10px',
        background: fallback ? 'rgba(245,158,11,0.16)' : 'rgba(16,185,129,0.16)',
        border: fallback ? '1px solid rgba(245,158,11,0.45)' : '1px solid rgba(16,185,129,0.45)',
        color: fallback ? '#fbbf24' : '#34d399'
      }}
    >
      {fallback ? 'BROWSER FALLBACK (OFFLINE)' : label || 'FASTAPI SCIENTIFIC BACKEND'}
    </span>
  );
}

function SvgLine({ series, title, xLabel, yLabel, height = 175 }) {
  const w = 440;
  const h = height;
  const pad = { l: 46, r: 16, t: 16, b: 28 };
  const all = series.flatMap((s) => s.points || []);
  const minX = all.length ? Math.min(...all.map((p) => p.x)) : 0;
  const maxX = all.length ? Math.max(...all.map((p) => p.x)) : 1;
  const minY = all.length ? Math.min(...all.map((p) => p.y)) : 0;
  const maxY = all.length ? Math.max(...all.map((p) => p.y)) : 1;
  const mx = (x) => pad.l + ((x - minX) / Math.max(1e-6, maxX - minX)) * (w - pad.l - pad.r);
  const my = (y) => h - pad.b - ((y - minY) / Math.max(1e-6, maxY - minY)) * (h - pad.t - pad.b);

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8' }}>{title}</span>
        <div style={{ display: 'flex', gap: '8px', fontSize: '0.61rem' }}>
          {series.map((s) => <span key={s.label} style={{ color: s.color }}>● {s.label}</span>)}
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        {[0, 0.5, 1].map((t) => {
          const yv = minY + t * (maxY - minY);
          return (
            <g key={t}>
              <line x1={pad.l} y1={my(yv)} x2={w - pad.r} y2={my(yv)} stroke="rgba(148,163,184,0.14)" />
              <text x={pad.l - 5} y={my(yv) + 3} fill="#94a3b8" fontSize="7.5" fontFamily="monospace" textAnchor="end">{Math.abs(yv) >= 100 ? yv.toFixed(0) : yv.toFixed(2)}</text>
            </g>
          );
        })}
        {series.map((s) => (
          <path key={s.label} d={(s.points || []).map((p, i) => `${i === 0 ? 'M' : 'L'} ${mx(p.x).toFixed(1)} ${my(p.y).toFixed(1)}`).join(' ')} fill="none" stroke={s.color} strokeWidth={s.dashed ? '1.6' : '2.1'} strokeDasharray={s.dashed ? '4 3' : undefined} />
        ))}
        <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8" textAnchor="middle">{xLabel}</text>
        <text x={11} y={h / 2} fill="#94a3b8" fontSize="8" textAnchor="middle" transform={`rotate(-90 11 ${h / 2})`}>{yLabel}</text>
      </svg>
    </div>
  );
}

function RixsHeatmap({ map, incEv, lossEv }) {
  if (!map?.length) return null;
  const rows = map.length;
  const cols = map[0].length;
  const cell = 18;
  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px', overflowX: 'auto' }}>
      <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8', marginBottom: '6px' }}>
        2D RIXS Map (Incident {incEv?.[0]}–{incEv?.[incEv.length - 1]} eV vs. Loss {lossEv?.[0]}–{lossEv?.[lossEv.length - 1]} eV)
      </div>
      <svg width={cols * cell + 36} height={rows * cell + 24} style={{ display: 'block' }}>
        {map.map((row, r) => row.map((v, c) => (
          <rect key={`${r}-${c}`} x={28 + c * cell} y={r * cell} width={cell - 1} height={cell - 1} rx="2" fill={`rgba(16,185,129,${Math.max(0.06, v).toFixed(2)})`}>
            <title>{`Inc ${incEv?.[r]} eV, Loss ${lossEv?.[c]} eV: ${v}`}</title>
          </rect>
        )))}
        <text x={28 + (cols * cell) / 2} y={rows * cell + 15} fill="#64748b" fontSize="7.5" textAnchor="middle">Energy Loss (eV)</text>
      </svg>
    </div>
  );
}

export default function PennyLaneNewChemTab() {
  const [sub, setSub] = useState('vibronic');
  const [busy, setBusy] = useState(false);

  const [dispD, setDispD] = useState(1.4);
  const [vibCoup, setVibCoup] = useState(0.25);
  const [vibRes, setVibRes] = useState(() => runVibronicDynamicsInBrowser({ displacement_d: 1.4, vibronic_coupling: 0.25 }));

  const [xasPreset, setXasPreset] = useState('li_excess_o_kedge');
  const [broad, setBroad] = useState(0.65);
  const [oxShift, setOxShift] = useState(0.0);
  const [xasRes, setXasRes] = useState(() => runXasRixsInBrowser({ preset: 'li_excess_o_kedge' }));

  const [rePreset, setRePreset] = useState('femoco');
  const [batches, setBatches] = useState(8);
  const [precMha, setPrecMha] = useState(1.6);
  const [reRes, setReRes] = useState(() => runQpeResourceEstimatorInBrowser({ preset: 'femoco', n_batches: 8, precision_mha: 1.6 }));

  const [geoMol, setGeoMol] = useState('H2');
  const [geoInit, setGeoInit] = useState(1.45);
  const [geoRes, setGeoRes] = useState(() => runDiffGeoOptInBrowser({ molecule: 'H2', initial_bond_a: 1.45 }));

  const run = async (fn, setter) => {
    setBusy(true);
    try { setter(await fn()); } finally { setBusy(false); }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button className={`lab-toggle-btn ${sub === 'vibronic' ? 'active' : ''}`} onClick={() => setSub('vibronic')}>Vibronic Dynamics (KDC)</button>
          <button className={`lab-toggle-btn ${sub === 'xas' ? 'active' : ''}`} onClick={() => setSub('xas')}>X-Ray XAS &amp; RIXS</button>
          <button className={`lab-toggle-btn ${sub === 'qpe_re' ? 'active' : ''}`} onClick={() => setSub('qpe_re')}>Qubitized QPE &amp; GQSP Resources</button>
          <button className={`lab-toggle-btn ${sub === 'geo' ? 'active' : ''}`} onClick={() => setSub('geo')}>Diff. Geometry Opt (Forces)</button>
        </div>
        <span style={{ fontSize: '0.6rem', color: '#94a3b8', border: '1px solid var(--lab-border)', borderRadius: '10px', padding: '2px 8px' }}>
          Apache-2.0 · PennyLaneAI/qml (non-duplicate demos)
        </span>
      </div>

      {sub === 'vibronic' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>Displacement d: <strong>{dispD.toFixed(1)}</strong>
                <input type="range" min={0.3} max={2.4} step={0.1} value={dispD} onChange={(e) => setDispD(Number(e.target.value))} style={{ width: '75px', marginLeft: '5px', verticalAlign: 'middle' }} />
              </label>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>Diabatic Coupling λ/ω: <strong>{vibCoup.toFixed(2)}</strong>
                <input type="range" min={0} max={0.6} step={0.05} value={vibCoup} onChange={(e) => setVibCoup(Number(e.target.value))} style={{ width: '75px', marginLeft: '5px', verticalAlign: 'middle' }} />
              </label>
              <button className="lab-btn-primary" disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }} onClick={() => run(() => runVibronicDynamicsLab({ displacement_d: dispD, vibronic_coupling: vibCoup }), setVibRes)}>
                {busy ? 'Evolving…' : 'Run Vibronic Dynamics'}
              </button>
            </div>
            <ModePill fallback={vibRes.browser_fallback} label="FASTAPI KDC EXACT ED" />
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Huang–Rhys Factor S" value={vibRes.huang_rhys_s} subtext={`d²/2 (d=${vibRes.displacement_d})`} highlight="cyan" />
            <MetricKpiCard label="Vibronic Coupling λ/ω" value={vibRes.vibronic_coupling_ratio} subtext="Non-adiabatic transfer" highlight="amber" />
            <MetricKpiCard label="Min Excited Pop" value={`${(vibRes.min_excited_pop * 100).toFixed(1)}%`} subtext={`Hilbert dim ${vibRes.hilbert_dim}`} highlight="emerald" />
            <MetricKpiCard label="Runtime" value={`${vibRes.runtime_ms} ms`} subtext={`ω = ${vibRes.omega_cm1} cm⁻¹`} highlight="cyan" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            <SvgLine title="Wavepacket Autocorrelation |C(t)| & Electronic Pop" xLabel="Time (fs)" yLabel="Amplitude / Pop" series={[
              { label: '|C(t)|', color: '#38bdf8', points: vibRes.autocorr.map((p) => ({ x: p.t_fs, y: p.abs_c })) },
              { label: 'P_excited(t)', color: '#10b981', points: vibRes.autocorr.map((p) => ({ x: p.t_fs, y: p.p_excited })) }
            ]} />
            <SvgLine title="Vibronic KDC Spectrum vs. Franck–Condon Baseline" xLabel="Energy Offset (ν / ω)" yLabel="Normalized Intensity" series={[
              { label: 'KDC Vibronic', color: '#38bdf8', points: vibRes.spectrum.map((p) => ({ x: p.quanta, y: p.vibronic_kdc })) },
              { label: 'Franck–Condon (λ=0)', color: '#f59e0b', dashed: true, points: vibRes.spectrum.map((p) => ({ x: p.quanta, y: p.franck_condon_baseline })) }
            ]} />
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button className="lab-toggle-btn" onClick={() => triggerDownload('vibronic_kdc.qasm', vibRes.qasm_export)}>⬇ OpenQASM</button>
            <button className="lab-toggle-btn" onClick={() => triggerDownload('vibronic_kdc.json', JSON.stringify(vibRes, null, 2), 'application/json')}>⬇ JSON</button>
          </div>
        </>
      )}

      {sub === 'xas' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <select className="lab-select" value={xasPreset} onChange={(e) => setXasPreset(e.target.value)}>
                <option value="li_excess_o_kedge">Li-Excess Cathode O K-Edge (528 eV)</option>
                <option value="mn_ledge_cluster">Mn Oxide L₂,₃-Edge (640 eV)</option>
                <option value="fe_o_ligand">Fe–O Cluster K-Edge (7112 eV)</option>
              </select>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>η: <strong>{broad.toFixed(2)}</strong> eV
                <input type="range" min={0.25} max={2.0} step={0.05} value={broad} onChange={(e) => setBroad(Number(e.target.value))} style={{ width: '65px', marginLeft: '5px', verticalAlign: 'middle' }} />
              </label>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>Shift: <strong>{oxShift.toFixed(1)}</strong> eV
                <input type="range" min={-2.0} max={2.0} step={0.2} value={oxShift} onChange={(e) => setOxShift(Number(e.target.value))} style={{ width: '65px', marginLeft: '5px', verticalAlign: 'middle' }} />
              </label>
              <button className="lab-btn-primary" disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }} onClick={() => run(() => runXasRixsLab({ preset: xasPreset, broadening_ev: broad, oxidation_shift_ev: oxShift }), setXasRes)}>
                {busy ? 'Computing…' : 'Simulate XAS & RIXS'}
              </button>
            </div>
            <ModePill fallback={xasRes.browser_fallback} label="FASTAPI GREEN'S FN XAS" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            <SvgLine title={xasRes.label} xLabel="Photon Energy (eV)" yLabel="σ_A(ω) Norm." series={[
              { label: 'Green’s Fn XAS', color: '#10b981', points: xasRes.xas_curve.map((p) => ({ x: p.energy_ev, y: p.greens_fn_xas })) },
              { label: 'Sharp Sticks Ref', color: '#f59e0b', dashed: true, points: xasRes.xas_curve.map((p) => ({ x: p.energy_ev, y: p.sharp_ref })) }
            ]} />
            <RixsHeatmap map={xasRes.rixs_map} incEv={xasRes.rixs_incident_ev} lossEv={xasRes.rixs_loss_ev} />
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button className="lab-toggle-btn" onClick={() => triggerDownload('xas_greens.qasm', xasRes.qasm_export)}>⬇ OpenQASM</button>
            <button className="lab-toggle-btn" onClick={() => triggerDownload('xas_rixs.json', JSON.stringify(xasRes, null, 2), 'application/json')}>⬇ JSON</button>
          </div>
        </>
      )}

      {sub === 'qpe_re' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <select className="lab-select" value={rePreset} onChange={(e) => setRePreset(e.target.value)}>
                <option value="femoco">FeMoco Nitrogenase (76o)</option>
                <option value="p450">Cytochrome P450 (58o)</option>
                <option value="h2o">H₂O (STO-3G, 7o)</option>
                <option value="lih">LiH FreezeCore (5o)</option>
                <option value="h2">H₂ (STO-3G, 2o)</option>
              </select>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>Givens Batches: <strong>{batches}</strong>
                <input type="range" min={1} max={32} value={batches} onChange={(e) => setBatches(Number(e.target.value))} style={{ width: '65px', marginLeft: '5px', verticalAlign: 'middle' }} />
              </label>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>ε (mHa):
                <input type="number" className="lab-select" min={0.2} max={5} step={0.2} value={precMha} onChange={(e) => setPrecMha(Number(e.target.value) || 1.6)} style={{ width: '54px', marginLeft: '5px' }} />
              </label>
              <button className="lab-btn-primary" disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }} onClick={() => run(() => runQpeResourceEstimatorLab({ preset: rePreset, n_batches: batches, precision_mha: precMha }), setReRes)}>
                {busy ? 'Estimating…' : 'Estimate Fault-Tolerant Cost'}
              </button>
            </div>
            <ModePill fallback={reRes.browser_fallback} label="FASTAPI THC QPE/GQSP" />
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Total Logical Qubits" value={reRes.logical_qubits} subtext={`Sys ${reRes.qubit_breakdown.system_2N} + Anc ${reRes.logical_qubits - reRes.qubit_breakdown.system_2N}`} highlight="emerald" />
            <MetricKpiCard label="QPE Walk Steps" value={reRes.qpe_walk_steps.toLocaleString()} subtext={`λ = ${reRes.lambda_1norm}, ε = ${reRes.precision_mha} mHa`} highlight="cyan" />
            <MetricKpiCard label="Total Toffolis" value={`${reRes.total_toffolis_billions} B`} subtext={`${reRes.toffolis_per_step.toLocaleString()} / step`} highlight="amber" />
            <MetricKpiCard label="GQSP vs. Trotter-2" value={`${reRes.gqsp_vs_trotter_speedup}×`} subtext={`d=${reRes.gqsp_degree} vs ${reRes.trotter2_steps.toLocaleString()} steps`} highlight="emerald" />
          </div>
          <SvgLine title="Batched Givens Pareto Trade-Off (Logical Qubits vs. QROM Batches)" xLabel="Number of Batches (B)" yLabel="Logical Qubits" series={[
            { label: 'Logical Qubits', color: '#38bdf8', points: reRes.pareto_curve.map((p) => ({ x: p.batches, y: p.logical_qubits })) }
          ]} />
          <div style={{ display: 'flex', gap: '6px' }}>
            <button className="lab-toggle-btn" onClick={() => triggerDownload(`qpe_${reRes.preset}.qasm`, reRes.qasm_export)}>⬇ OpenQASM</button>
            <button className="lab-toggle-btn" onClick={() => triggerDownload(`qpe_re_${reRes.preset}.json`, JSON.stringify(reRes, null, 2), 'application/json')}>⬇ JSON</button>
          </div>
        </>
      )}

      {sub === 'geo' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <select className="lab-select" value={geoMol} onChange={(e) => setGeoMol(e.target.value)}>
                <option value="H2">H₂ (Ref: 0.735 Å)</option>
                <option value="HeH+">HeH⁺ (Ref: 0.770 Å)</option>
                <option value="H3+">H₃⁺ Triangle (Ref: 0.986 Å)</option>
              </select>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>Initial R: <strong>{geoInit.toFixed(2)}</strong> Å
                <input type="range" min={0.5} max={2.0} step={0.05} value={geoInit} onChange={(e) => setGeoInit(Number(e.target.value))} style={{ width: '75px', marginLeft: '5px', verticalAlign: 'middle' }} />
              </label>
              <button className="lab-btn-primary" disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }} onClick={() => run(() => runDiffGeoOptLab({ molecule: geoMol, initial_bond_a: geoInit }), setGeoRes)}>
                {busy ? 'Relaxing…' : 'Optimize Bond Length'}
              </button>
            </div>
            <ModePill fallback={geoRes.browser_fallback} label="FASTAPI PYSCF FORCES" />
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Optimized Bond R*" value={`${geoRes.optimized_bond_a} Å`} subtext={`STO-3G ref ${geoRes.sto3g_eq_reference_a} Å`} highlight="emerald" />
            <MetricKpiCard label="Final Energy" value={`${geoRes.final_energy_ha} Ha`} subtext={`${geoRes.steps_taken} gradient steps`} highlight="cyan" />
            <MetricKpiCard label="Residual Force |F|" value={`${Math.abs(geoRes.final_force_ha_per_a).toFixed(4)} Ha/Å`} subtext={geoRes.converged ? 'Converged' : 'Stopped at max steps'} highlight={geoRes.converged ? 'emerald' : 'amber'} />
            <MetricKpiCard label="Runtime" value={`${geoRes.runtime_ms} ms`} subtext={`Start R₀ = ${geoRes.initial_bond_a} Å`} highlight="cyan" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            <SvgLine title="Energy E(R) Relaxation Trajectory" xLabel="Step" yLabel="Energy (Ha)" series={[
              { label: 'E(R)', color: '#10b981', points: geoRes.trace.map((p) => ({ x: p.step, y: p.energy_hartree })) }
            ]} />
            <SvgLine title="Bond Length R Convergence" xLabel="Step" yLabel="Bond (Å)" series={[
              { label: 'R(step)', color: '#38bdf8', points: geoRes.trace.map((p) => ({ x: p.step, y: p.bond_angstrom })) }
            ]} />
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button className="lab-toggle-btn" onClick={() => triggerDownload(`geo_opt_${geoRes.molecule}.qasm`, geoRes.qasm_export)}>⬇ OpenQASM</button>
            <button className="lab-toggle-btn" onClick={() => triggerDownload(`geo_opt_${geoRes.molecule}.json`, JSON.stringify(geoRes, null, 2), 'application/json')}>⬇ JSON</button>
          </div>
        </>
      )}
    </div>
  );
}
