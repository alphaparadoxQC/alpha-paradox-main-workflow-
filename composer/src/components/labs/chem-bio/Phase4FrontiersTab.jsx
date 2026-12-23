import React, { useState } from 'react';
import MetricKpiCard from '../common/MetricKpiCard';
import {
  runEnzymeTunnelingInBrowser,
  runEnzymeTunnelingLab,
  runExcitonLindbladInBrowser,
  runExcitonLindbladLab,
  runFbaKnockoutInBrowser,
  runFbaKnockoutLab,
  runLatticeExplorerInBrowser,
  runLatticeExplorerLab,
  runOrganometallicsStInBrowser,
  runOrganometallicsStLab
} from '../../../quantum-engine/labs/chem-bio-phase4-engine';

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

function MultiLineSvg({ series, title, xLabel, yLabel, height = 180 }) {
  const w = 440;
  const h = height;
  const pad = { l: 44, r: 16, t: 16, b: 28 };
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
        <div style={{ display: 'flex', gap: '8px', fontSize: '0.61rem', flexWrap: 'wrap' }}>
          {series.map((s) => (
            <span key={s.label} style={{ color: s.color }}>● {s.label}</span>
          ))}
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        {[0, 0.5, 1].map((t) => {
          const yv = minY + t * (maxY - minY);
          const py = my(yv);
          return (
            <g key={t}>
              <line x1={pad.l} y1={py} x2={w - pad.r} y2={py} stroke="rgba(148,163,184,0.14)" />
              <text x={pad.l - 5} y={py + 3} fill="#94a3b8" fontSize="7.5" fontFamily="monospace" textAnchor="end">{yv.toFixed(2)}</text>
            </g>
          );
        })}
        {series.map((s) => (
          <path
            key={s.label}
            d={(s.points || []).map((p, i) => `${i === 0 ? 'M' : 'L'} ${mx(p.x).toFixed(1)} ${my(p.y).toFixed(1)}`).join(' ')}
            fill="none"
            stroke={s.color}
            strokeWidth={s.dashed ? '1.6' : '2.1'}
            strokeDasharray={s.dashed ? '4 3' : undefined}
          />
        ))}
        <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8" textAnchor="middle">{xLabel}</text>
        <text x={11} y={h / 2} fill="#94a3b8" fontSize="8" textAnchor="middle" transform={`rotate(-90 11 ${h / 2})`}>{yLabel}</text>
      </svg>
    </div>
  );
}

export default function Phase4FrontiersTab() {
  const [sub, setSub] = useState('org');

  // A.3 Organometallics
  const [orgPreset, setOrgPreset] = useState('carbenes_ch2');
  const [deltaEv, setDeltaEv] = useState(1.2);
  const [hundJ, setHundJ] = useState(1.5);
  const [fcidumpText, setFcidumpText] = useState('');
  const [orgRes, setOrgRes] = useState(() => runOrganometallicsStInBrowser({ preset: 'carbenes_ch2' }));

  // A.4 Lattice
  const [latModel, setLatModel] = useState('fermi_hubbard');
  const [latRes, setLatRes] = useState(() => runLatticeExplorerInBrowser({ model: 'fermi_hubbard' }));

  // C.4 Tunneling
  const [barrier, setBarrier] = useState(12);
  const [widthA, setWidthA] = useState(0.65);
  const [tunRes, setTunRes] = useState(() => runEnzymeTunnelingInBrowser({ barrier_kcal: 12, width_a: 0.65 }));

  // D.4 FBA
  const [koPen, setKoPen] = useState(0.25);
  const [fbaRes, setFbaRes] = useState(() => runFbaKnockoutInBrowser({ ko_penalty: 0.25 }));

  // Bio-Hook Lindblad
  const [deph, setDeph] = useState(2.0);
  const [excRes, setExcRes] = useState(() => runExcitonLindbladInBrowser({ dephasing_rate: 2.0 }));

  const [busy, setBusy] = useState(false);

  const runAction = async (fn, setter) => {
    setBusy(true);
    try { setter(await fn()); } finally { setBusy(false); }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        <button className={`lab-toggle-btn ${sub === 'org' ? 'active' : ''}`} onClick={() => setSub('org')}>A.3 Organometallics S–T Gap</button>
        <button className={`lab-toggle-btn ${sub === 'lat' ? 'active' : ''}`} onClick={() => setSub('lat')}>A.4 Lattices &amp; Deuteron EFT</button>
        <button className={`lab-toggle-btn ${sub === 'tun' ? 'active' : ''}`} onClick={() => setSub('tun')}>C.4 Enzyme Tunneling (KIE)</button>
        <button className={`lab-toggle-btn ${sub === 'fba' ? 'active' : ''}`} onClick={() => setSub('fba')}>D.4 FBA Knockout QAOA</button>
        <button className={`lab-toggle-btn ${sub === 'exc' ? 'active' : ''}`} onClick={() => setSub('exc')}>Bio · FMO Lindblad ENAQT</button>
      </div>

      {sub === 'org' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <select className="lab-select" value={orgPreset} onChange={(e) => setOrgPreset(e.target.value)}>
                <option value="carbenes_ch2">Methylene CH₂ (CASCI 2e,2o)</option>
                <option value="o2_diradical">Dioxygen O₂ (CASCI 2e,2o)</option>
                <option value="fe_s_model">[Fe-S] / d² Ligand-Field Model</option>
              </select>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>Δ_o: <strong>{deltaEv.toFixed(1)}</strong> eV
                <input type="range" min={0.2} max={3.0} step={0.1} value={deltaEv} onChange={(e) => setDeltaEv(Number(e.target.value))} style={{ width: '65px', marginLeft: '5px', verticalAlign: 'middle' }} />
              </label>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>J_H: <strong>{hundJ.toFixed(1)}</strong> eV
                <input type="range" min={0.5} max={2.5} step={0.1} value={hundJ} onChange={(e) => setHundJ(Number(e.target.value))} style={{ width: '65px', marginLeft: '5px', verticalAlign: 'middle' }} />
              </label>
              <label className="lab-toggle-btn" style={{ cursor: 'pointer', fontSize: '0.68rem', padding: '4px 9px' }}>
                .fcidump
                <input type="file" accept=".fcidump,.txt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setFcidumpText(await f.text()); }} style={{ display: 'none' }} />
              </label>
              <button className="lab-btn-primary" disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}
                onClick={() => runAction(() => runOrganometallicsStLab({ preset: orgPreset, ligand_field_ev: deltaEv, hund_j_ev: hundJ, custom_fcidump_text: fcidumpText || null }), setOrgRes)}>
                {busy ? 'Computing…' : 'Compute S–T Gap'}
              </button>
            </div>
            <ModePill fallback={orgRes.browser_fallback} label={orgRes.execution_mode} />
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Ground Spin State" value={orgRes.ground_spin_state} subtext={orgRes.label} highlight="emerald" />
            <MetricKpiCard label="ΔE_ST (CASCI)" value={`${orgRes.gap_st_cas_kcal} kcal/mol`} subtext={`${orgRes.gap_st_cas} ${orgRes.unit}`} highlight="cyan" />
            <MetricKpiCard label="ΔE_ST (Single-Ref HF)" value={`${orgRes.gap_st_hf_kcal} kcal/mol`} subtext={`${orgRes.gap_st_hf} ${orgRes.unit}`} highlight="amber" />
            <MetricKpiCard label="Runtime" value={`${orgRes.runtime_ms} ms`} subtext="Active space (2e,2o)" highlight="cyan" />
          </div>
          <MultiLineSvg
            title="High-Spin ↔ Low-Spin Ligand-Field Crossover (d² Model)"
            xLabel="Crystal-Field Splitting Δ_o (eV)"
            yLabel="Energy (eV)"
            series={[
              { label: 'Singlet (Low-Spin)', color: '#38bdf8', points: orgRes.crossover_curve.map((p) => ({ x: p.delta_ev, y: p.e_singlet_ev })) },
              { label: 'Triplet (High-Spin)', color: '#f59e0b', dashed: true, points: orgRes.crossover_curve.map((p) => ({ x: p.delta_ev, y: p.e_triplet_ev })) }
            ]}
          />
          <div style={{ display: 'flex', gap: '6px' }}>
            <button className="lab-toggle-btn" onClick={() => triggerDownload('casci_st.qasm', orgRes.qasm_export)}>⬇ OpenQASM</button>
            <button className="lab-toggle-btn" onClick={() => triggerDownload('organometallics_st.json', JSON.stringify(orgRes, null, 2), 'application/json')}>⬇ JSON</button>
          </div>
        </>
      )}

      {sub === 'lat' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <select className="lab-select" value={latModel} onChange={(e) => setLatModel(e.target.value)}>
                <option value="fermi_hubbard">2-Site Fermi–Hubbard (U/t Sweep)</option>
                <option value="heisenberg">4-Site Open Heisenberg (J Sweep)</option>
                <option value="ising">4-Site TFIM (h/J Sweep)</option>
                <option value="deuteron">2-Qubit Deuteron EFT (VQE θ Curve)</option>
              </select>
              <button className="lab-btn-primary" disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}
                onClick={() => runAction(() => runLatticeExplorerLab({ model: latModel }), setLatRes)}>
                {busy ? 'Sweeping…' : 'Run Model Sweep'}
              </button>
            </div>
            <ModePill fallback={latRes.browser_fallback} label="FASTAPI QISKIT-NATURE PRESETS" />
          </div>
          <div className="lab-kpi-grid">
            {Object.entries(latRes.all_presets_summary || {}).map(([k, v]) => (
              <MetricKpiCard key={k} label={k} value={`${v.ground_energy}`} subtext={`${v.qubits}Q · ${v.pauli_terms} Pauli terms`} highlight="cyan" />
            ))}
          </div>
          <MultiLineSvg
            title={latRes.title}
            xLabel={latRes.x_label}
            yLabel="Energy"
            series={[
              { label: 'Quantum Exact / VQE', color: '#10b981', points: latRes.sweep.map((p) => ({ x: p.param, y: p.quantum_exact })) },
              { label: 'Classical / Exact Ref', color: '#f59e0b', dashed: true, points: latRes.sweep.map((p) => ({ x: p.param, y: p.classical_baseline })) }
            ]}
          />
          <div style={{ display: 'flex', gap: '6px' }}>
            <button className="lab-toggle-btn" onClick={() => triggerDownload(`lattice_${latRes.model}.qasm`, latRes.qasm_export)}>⬇ OpenQASM</button>
            <button className="lab-toggle-btn" onClick={() => triggerDownload(`lattice_${latRes.model}.json`, JSON.stringify(latRes, null, 2), 'application/json')}>⬇ JSON</button>
          </div>
        </>
      )}

      {sub === 'tun' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>Barrier V₀: <strong>{barrier}</strong> kcal/mol
                <input type="range" min={5} max={24} value={barrier} onChange={(e) => setBarrier(Number(e.target.value))} style={{ width: '75px', marginLeft: '5px', verticalAlign: 'middle' }} />
              </label>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>Width w: <strong>{widthA.toFixed(2)}</strong> Å
                <input type="range" min={0.35} max={1.2} step={0.05} value={widthA} onChange={(e) => setWidthA(Number(e.target.value))} style={{ width: '75px', marginLeft: '5px', verticalAlign: 'middle' }} />
              </label>
              <button className="lab-btn-primary" disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}
                onClick={() => runAction(() => runEnzymeTunnelingLab({ barrier_kcal: barrier, width_a: widthA }), setTunRes)}>
                {busy ? 'Integrating…' : 'Compute WKB & KIE'}
              </button>
            </div>
            <ModePill fallback={tunRes.browser_fallback} label="FASTAPI SCIPY WKB" />
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Quantum KIE (k_H / k_D)" value={tunRes.kie_quantum_at_t} subtext={`at ${tunRes.temp_k} K (WKB)`} highlight="emerald" />
            <MetricKpiCard label="Classical ZPE KIE Limit" value={tunRes.kie_classical_at_t} subtext="No tunneling" highlight="amber" />
            <MetricKpiCard label="H Tunneling Boost" value={`${tunRes.tunnel_enhancement_h}×`} subtext="k_quantum / k_Arrhenius" highlight="cyan" />
            <MetricKpiCard label="Runtime" value={`${tunRes.runtime_ms} ms`} subtext={`w=${tunRes.width_a} Å, V₀=${tunRes.barrier_kcal}`} highlight="cyan" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            <MultiLineSvg
              title="Double-Well Enzyme Reaction Barrier"
              xLabel="Proton Coordinate (Å)"
              yLabel="V(x) (kcal/mol)"
              series={[{ label: 'Potential V(x)', color: '#38bdf8', points: tunRes.potential_profile.map((p) => ({ x: p.x_angstrom, y: p.v_kcal })) }]}
            />
            <MultiLineSvg
              title="Kinetic Isotope Effect (H/D) vs. Temperature"
              xLabel="Temperature (K)"
              yLabel="KIE (k_H / k_D)"
              series={[
                { label: 'Quantum WKB', color: '#10b981', points: tunRes.kie_curve.map((p) => ({ x: p.temp_k, y: p.kie_quantum })) },
                { label: 'Classical Limit', color: '#f59e0b', dashed: true, points: tunRes.kie_curve.map((p) => ({ x: p.temp_k, y: p.kie_classical })) }
              ]}
            />
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button className="lab-toggle-btn" onClick={() => triggerDownload('enzyme_tunneling.qasm', tunRes.qasm_export)}>⬇ OpenQASM</button>
            <button className="lab-toggle-btn" onClick={() => triggerDownload('enzyme_kie.json', JSON.stringify(tunRes, null, 2), 'application/json')}>⬇ JSON</button>
          </div>
        </>
      )}

      {sub === 'fba' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>KO Penalty λ: <strong>{koPen.toFixed(2)}</strong>
                <input type="range" min={0} max={1.2} step={0.05} value={koPen} onChange={(e) => setKoPen(Number(e.target.value))} style={{ width: '75px', marginLeft: '5px', verticalAlign: 'middle' }} />
              </label>
              <button className="lab-btn-primary" disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}
                onClick={() => runAction(() => runFbaKnockoutLab({ ko_penalty: koPen }), setFbaRes)}>
                {busy ? 'Solving LP+QAOA…' : 'Optimize Gene Knockouts'}
              </button>
            </div>
            <ModePill fallback={fbaRes.browser_fallback} label="FASTAPI QAOA + HiGHS LP" />
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Wild-Type Product Flux" value={fbaRes.wt_product_flux} subtext="No knockouts" highlight="amber" />
            <MetricKpiCard label="Optimal Knockout Flux" value={fbaRes.optimal_exhaustive.product_flux} subtext={`Obj ${fbaRes.optimal_exhaustive.objective} |${fbaRes.optimal_exhaustive.bitstring}⟩`} highlight="emerald" />
            <MetricKpiCard label="QAOA Best / Expected" value={`${fbaRes.qaoa_result.best_objective} / ${fbaRes.qaoa_result.expected_objective}`} subtext={`Opt Prob ${(fbaRes.qaoa_result.opt_probability * 100).toFixed(1)}%`} highlight="cyan" />
            <MetricKpiCard label="Greedy Baseline" value={fbaRes.greedy_baseline.objective} subtext={`|${fbaRes.greedy_baseline.bitstring}⟩`} highlight="amber" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            <MultiLineSvg
              title="5Q QAOA Metabolic Objective Convergence"
              xLabel="Optimizer Step"
              yLabel="Objective"
              series={[{ label: 'QAOA Expected', color: '#10b981', points: fbaRes.qaoa_trace.map((p) => ({ x: p.step, y: p.objective })) }]}
            />
            <div className="lab-card" style={{ padding: '12px 14px', fontFamily: 'monospace', fontSize: '0.68rem' }}>
              <div style={{ fontWeight: 600, color: '#38bdf8', marginBottom: '6px' }}>Optimal Minimal Gene Knockout Plan</div>
              {fbaRes.optimal_exhaustive.knockouts.map((k) => (
                <div key={k.gene} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid rgba(148,163,184,0.08)' }}>
                  <span>{k.gene} — <span style={{ color: '#94a3b8' }}>{k.pathway}</span></span>
                  <span style={{ color: k.knockout ? '#f43f5e' : '#34d399', fontWeight: 700 }}>{k.knockout ? 'KNOCKOUT' : 'KEEP'}</span>
                </div>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button className="lab-toggle-btn" onClick={() => triggerDownload('fba_knockout.qasm', fbaRes.qasm_export)}>⬇ OpenQASM</button>
            <button className="lab-toggle-btn" onClick={() => triggerDownload('fba_report.json', JSON.stringify(fbaRes, null, 2), 'application/json')}>⬇ JSON</button>
          </div>
        </>
      )}

      {sub === 'exc' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>Dephasing γ_deph: <strong>{deph.toFixed(1)}</strong> ps⁻¹
                <input type="range" min={0} max={35} step={0.5} value={deph} onChange={(e) => setDeph(Number(e.target.value))} style={{ width: '90px', marginLeft: '5px', verticalAlign: 'middle' }} />
              </label>
              <button className="lab-btn-primary" disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}
                onClick={() => runAction(() => runExcitonLindbladLab({ dephasing_rate: deph }), setExcRes)}>
                {busy ? 'Evolving…' : 'Simulate Lindblad ENAQT'}
              </button>
            </div>
            <ModePill fallback={excRes.browser_fallback} label="FASTAPI LINDBLAD RK4" />
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Sink Transfer Efficiency" value={`${(excRes.sink_efficiency * 100).toFixed(1)}%`} subtext={`γ_deph = ${excRes.dephasing_rate} ps⁻¹`} highlight="emerald" />
            <MetricKpiCard label="Coherent Only (γ=0)" value={`${(excRes.coherent_efficiency * 100).toFixed(1)}%`} subtext="Unitary limit" highlight="amber" />
            <MetricKpiCard label="ENAQT Peak Efficiency" value={`${(excRes.enaqt_peak.sink_efficiency * 100).toFixed(1)}%`} subtext={`at γ = ${excRes.enaqt_peak.dephasing_ps_inv} ps⁻¹`} highlight="cyan" />
            <MetricKpiCard label="Runtime" value={`${excRes.runtime_ms} ms`} subtext="FMO 3-site + sink" highlight="cyan" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            <MultiLineSvg
              title="Exciton Site Populations vs. Time"
              xLabel="Time (ps)"
              yLabel="Population"
              series={[
                { label: 'Site 1', color: '#38bdf8', points: excRes.trajectory.map((p) => ({ x: p.t_ps, y: p.site1 })) },
                { label: 'Site 2', color: '#a78bfa', points: excRes.trajectory.map((p) => ({ x: p.t_ps, y: p.site2 })) },
                { label: 'Site 3', color: '#f59e0b', points: excRes.trajectory.map((p) => ({ x: p.t_ps, y: p.site3 })) },
                { label: 'Sink', color: '#10b981', points: excRes.trajectory.map((p) => ({ x: p.t_ps, y: p.sink })) }
              ]}
            />
            <MultiLineSvg
              title="Environment-Assisted Quantum Transport (ENAQT)"
              xLabel="Dephasing Rate γ_deph (ps⁻¹)"
              yLabel="Sink Efficiency"
              series={[{ label: 'Transfer Efficiency', color: '#10b981', points: excRes.enaqt_curve.map((p) => ({ x: p.dephasing_ps_inv, y: p.sink_efficiency })) }]}
            />
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button className="lab-toggle-btn" onClick={() => triggerDownload('fmo_exciton.qasm', excRes.qasm_export)}>⬇ OpenQASM</button>
            <button className="lab-toggle-btn" onClick={() => triggerDownload('fmo_exciton.json', JSON.stringify(excRes, null, 2), 'application/json')}>⬇ JSON</button>
          </div>
        </>
      )}
    </div>
  );
}
