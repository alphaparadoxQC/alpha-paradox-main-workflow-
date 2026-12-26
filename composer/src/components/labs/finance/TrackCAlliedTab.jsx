import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import MetricKpiCard from '../common/MetricKpiCard';
import { useCircuitStore } from '../../../stores/circuitStore';
import { qasmToCircuit } from '../../../quantum-engine/qasm-parser';
import {
  runInsuranceInBrowser,
  runInsuranceLab,
  runMacroInBrowser,
  runMacroLab,
  runSupplyChainInBrowser,
  runSupplyChainLab,
} from '../../../quantum-engine/labs/finance-track-c-engine';
import { TRACK_C_MODULES } from './financeTabs';
import { BackendBadge, ProvenanceBadge } from './FinanceBadges';
import { BarDistributionChart, MultiLineChart, QuantumCircuitSvg } from './FinanceCharts';
import { buildQaoaLayerViews } from './financeCircuitSpecs';
import QaoaControlsBar from './QaoaControlsBar';
import SolverProvenanceBanner from './SolverProvenanceBanner';
import QuboProblemInspector from './QuboProblemInspector';

export default function TrackCAlliedTab() {
  const navigate = useNavigate();
  const [mod, setMod] = useState('insurance');
  const [busy, setBusy] = useState(false);
  const [lastRunInfo, setLastRunInfo] = useState({});

  const [insP, setInsP] = useState({ lambda_freq: 2.4, pareto_alpha: 2.2, attachment: 4.0, limit: 6.0 });
  const [insD, setInsD] = useState(() => runInsuranceInBrowser());

  const [scP, setScP] = useState({ liquidity_target: 26, counterparty_cap: 16, qaoa_reps: 2, init_strategy: 'linear_ramp', optimizer: 'COBYLA', shots: 0 });
  const [scD, setScD] = useState(() => runSupplyChainInBrowser());

  const [macP, setMacP] = useState({ coupling: 0.25, shock_size: 1.0 });
  const [macD, setMacD] = useState(() => runMacroInBrowser());

  const openQasm = (qasm) => {
    if (!qasm) return;
    try { useCircuitStore.getState().loadCircuit(qasmToCircuit(qasm)); } catch { /* noop */ }
    navigate('/composer');
  };

  const run = async (fn, fb, setter, args, key = mod) => {
    setBusy(true);
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const res = await fn(args);
      setter(res);
      setLastRunInfo((prev) => ({ ...prev, [key]: { ts: new Date().toLocaleTimeString(), ms: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0), fallback: Boolean(res?.browser_fallback) } }));
    } catch {
      setter(fb(args));
      setLastRunInfo((prev) => ({ ...prev, [key]: { ts: new Date().toLocaleTimeString(), ms: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0), fallback: true } }));
    } finally {
      setBusy(false);
    }
  };
  const renderMeta = (key) => {
    if (busy) return <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.68rem', color: '#67e8f9' }}><span className="lab-spinner" /> Running…</span>;
    const info = lastRunInfo[key];
    if (!info) return null;
    return <span style={{ fontSize: '0.66rem', fontFamily: 'var(--lab-font-mono)', color: info.fallback ? '#fbbf24' : '#34d399', padding: '3px 8px', borderRadius: '10px', background: info.fallback ? 'rgba(245,158,11,0.12)' : 'rgba(16,185,129,0.12)', border: info.fallback ? '1px solid rgba(245,158,11,0.35)' : '1px solid rgba(16,185,129,0.35)' }}>✓ Updated {info.ts} · {info.ms} ms · {info.fallback ? 'OFFLINE JS' : 'FASTAPI'}</span>;
  };

  const active = mod === 'insurance' ? insD : mod === 'supply_chain' ? scD : macD;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '10px 12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {TRACK_C_MODULES.map((m) => (
              <button key={m.id} type="button" className={`lab-toggle-btn ${mod === m.id ? 'active' : ''}`} onClick={() => setMod(m.id)} style={{ textAlign: 'left', padding: '6px 10px' }}>
                <div style={{ fontSize: '0.73rem', fontWeight: 700 }}>{m.num} {m.label}</div>
                <div style={{ fontSize: '0.60rem', opacity: 0.78 }}>{m.sub}</div>
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
            <BackendBadge fallback={active.browser_fallback} />
            {active.qasm && (
              <button type="button" className="lab-btn lab-btn-secondary" style={{ fontSize: '0.65rem', padding: '4px 9px' }} onClick={() => openQasm(active.qasm)}>
                Open QASM in Composer
              </button>
            )}
          </div>
        </div>
      </div>

      {mod === 'insurance' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">#13 Insurance &amp; Actuarial Science (Cat-Bond XoL · Compound Poisson-Pareto vs. MLQAE)</span><ProvenanceBadge label={insD.data_provenance} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '10px', marginBottom: '10px' }}>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', minWidth: 0 }}>Freq λ: <strong>{insP.lambda_freq}</strong><input type="range" min="0.8" max="6" step="0.2" value={insP.lambda_freq} onChange={(e) => setInsP({ ...insP, lambda_freq: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', minWidth: 0 }}>Pareto α: <strong>{insP.pareto_alpha}</strong><input type="range" min="1.4" max="4" step="0.1" value={insP.pareto_alpha} onChange={(e) => setInsP({ ...insP, pareto_alpha: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', minWidth: 0 }}>Attachment ($M): <strong>{insP.attachment}</strong><input type="range" min="1" max="12" step="0.5" value={insP.attachment} onChange={(e) => setInsP({ ...insP, attachment: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', minWidth: 0 }}>Limit ($M): <strong>{insP.limit}</strong><input type="range" min="2" max="15" step="0.5" value={insP.limit} onChange={(e) => setInsP({ ...insP, limit: Number(e.target.value) })} style={{ width: '100%' }} /></label>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="lab-btn lab-btn-primary" disabled={busy} onClick={() => run(runInsuranceLab, runInsuranceInBrowser, setInsD, insP, 'insurance')}>
                {busy ? 'Pricing…' : 'Price XoL Layer'}
              </button>
              {renderMeta('insurance')}
            </div>
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Expected Layer Loss (MC / QAE)" value={`$${insD.metrics.expected_layer_loss_mc} / $${insD.mlqae_layer.estimate_loss}`} subtext={`RoL: ${insD.metrics.rate_on_line_pct}%`} highlight="cyan" />
            <MetricKpiCard label="Attach Prob (MC / MLQAE)" value={`${(insD.metrics.attachment_prob_mc * 100).toFixed(1)}% / ${(insD.mlqae_attach.estimate * 100).toFixed(1)}%`} subtext={`Exhaust: ${(insD.metrics.exhaustion_prob_mc * 100).toFixed(1)}%`} highlight="emerald" />
            <MetricKpiCard label="99% Aggregate VaR" value={`$${insD.metrics.var_99}M`} subtext={`Mean Agg: $${insD.metrics.expected_aggregate_loss}M`} highlight="amber" />
            <MetricKpiCard label="99% TVaR Reserve" value={`$${insD.metrics.tvar_99}M`} subtext={insD.quantum_provenance} highlight="cyan" />
          </div>
          <MultiLineChart
            title="Exceedance Probability (EP) Curve"
            subtitle="P(Aggregate Loss > x) from compound Poisson–Pareto simulation · Dashed line = 99% VaR"
            badge="CLASSICAL POISSON-PARETO MC"
            xLabel="Aggregate Loss ($M)"
            yLabel="Exceedance Prob P(L > x)"
            areaFill
            refLines={[{ x: insD.metrics.var_99, label: `VaR 99% ($${insD.metrics.var_99}M)`, color: '#f59e0b' }]}
            series={[{ label: 'EP(x)', color: '#22d3ee', points: insD.ep_curve.map((p) => ({ x: p.loss, y: p.ep_prob })), dots: true }]}
          />
        </div>
      )}

      {mod === 'supply_chain' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <SolverProvenanceBanner
            title="Module #14 · Supply-Chain LC / Invoice QUBO Provenance"
            data={scD}
            params={scP}
            lastRunInfo={lastRunInfo.supply_chain}
          />
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">#14 Supply-Chain &amp; Trade Finance (Invoice Discounting &amp; LC Routing QUBO)</span><ProvenanceBadge label={scD.data_provenance} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '10px', marginBottom: '10px' }}>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', minWidth: 0 }}>Liquidity Target ($M): <strong>{scP.liquidity_target}</strong><input type="range" min="10" max="38" step="2" value={scP.liquidity_target} onChange={(e) => setScP({ ...scP, liquidity_target: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', minWidth: 0 }}>Counterparty Cap ($M): <strong>{scP.counterparty_cap}</strong><input type="range" min="10" max="24" step="1" value={scP.counterparty_cap} onChange={(e) => setScP({ ...scP, counterparty_cap: Number(e.target.value) })} style={{ width: '100%' }} /></label>
            </div>
            <QaoaControlsBar value={scP} onChange={setScP} />
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="lab-btn lab-btn-primary" disabled={busy} onClick={() => run(runSupplyChainLab, runSupplyChainInBrowser, setScD, scP, 'supply_chain')}>
                {busy ? 'Optimizing…' : 'Optimize LC & Invoice Mix'}
              </button>
              {renderMeta('supply_chain')}
            </div>
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Exact Best Cost" value={`$${scD.exact_reference.financing_cost}M`} subtext={scD.exact_reference.selected.join(', ')} highlight="emerald" />
            <MetricKpiCard label="QAOA Best Cost" value={`$${scD.quantum_best.financing_cost}M`} subtext={`Prob ${(scD.quantum_best.probability * 100).toFixed(1)}%`} highlight="cyan" />
            <MetricKpiCard label="Greedy APR Cost" value={`$${scD.greedy_baseline.financing_cost}M`} subtext={`Raised $${scD.greedy_baseline.liquidity_raised}M`} highlight="amber" />
            <MetricKpiCard label="Liquidity Raised" value={`$${scD.exact_reference.liquidity_raised}M`} subtext={`Target $${scD.liquidity_target}M`} highlight="emerald" />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Invoice / LC Routing Candidates</span><ProvenanceBadge label={scD.quantum_provenance} /></div>
            <table className="lab-table">
              <thead><tr><th>Invoices / LCs</th><th>Liquidity</th><th>Cost</th><th>Cap Viol</th><th>Feas</th></tr></thead>
              <tbody>{scD.top_candidates.map((r) => (<tr key={r.bitstring}><td style={{ fontFamily: 'var(--lab-font-mono)' }}>{r.selected.join(', ') || '∅'}</td><td>${r.liquidity_raised}M</td><td>${r.financing_cost}M</td><td>${r.cap_violation}M</td><td style={{ color: r.feasible ? '#34d399' : '#f87171', fontWeight: 700 }}>{r.feasible ? 'YES' : 'NO'}</td></tr>))}</tbody>
            </table>
          </div>
          {scD.qasm && <QuantumCircuitSvg title="Supply-Chain LC / Invoice Routing QAOA Circuit" subtitle="Barrier-separated Ising QAOA layers (angles normalized to (−π, π])" badge={scD.quantum_provenance} qasm={scD.qasm} views={buildQaoaLayerViews(scD.qaoa, 5)} />}
          <QuboProblemInspector data={scD} moduleId="supply_chain" defaultOpen />
        </div>
      )}

      {mod === 'macro' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">#15 Macroeconomics &amp; Econometrics (Compact HHL Demo + VAR(1) Impulse Response)</span><ProvenanceBadge label={macD.quantum_provenance} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '10px', marginBottom: '10px' }}>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', minWidth: 0 }}>Cross-Equation Coupling: <strong>{macP.coupling.toFixed(2)}</strong><input type="range" min="0" max="0.85" step="0.05" value={macP.coupling} onChange={(e) => setMacP({ ...macP, coupling: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', minWidth: 0 }}>Policy Shock Size: <strong>{macP.shock_size.toFixed(1)}</strong><input type="range" min="0.4" max="3" step="0.2" value={macP.shock_size} onChange={(e) => setMacP({ ...macP, shock_size: Number(e.target.value) })} style={{ width: '100%' }} /></label>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="lab-btn lab-btn-primary" disabled={busy} onClick={() => run(runMacroLab, runMacroInBrowser, setMacD, macP, 'macro')}>
                {busy ? 'Solving…' : 'Solve DSGE Matrix & VAR(1)'}
              </button>
              {renderMeta('macro')}
            </div>
            <div style={{ marginTop: '8px', fontSize: '0.67rem', color: '#fcd34d', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: '4px', padding: '6px 9px' }}>
              <strong>Caveat:</strong> {macD.caveat}
            </div>
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Condition Number κ" value={macD.condition_number_kappa} subtext={`λ = [${macD.eigenvalues.join(', ')}]`} highlight="amber" />
            <MetricKpiCard label="HHL State Fidelity" value={macD.hhl_state_fidelity.toFixed(5)} subtext="Ideal spectral inversion" highlight="emerald" />
            <MetricKpiCard label="Exact x = A⁻¹b" value={`[${macD.classical_solution.map((v) => v.toFixed(2)).join(', ')}]`} subtext="Classical solve" highlight="cyan" />
            <MetricKpiCard label="Normalized |x⟩" value={`[${macD.hhl_normalized_solution.map((v) => v.toFixed(2)).join(', ')}]`} subtext="Quantum direction" highlight="cyan" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1rem' }}>
            <MultiLineChart title="VAR(1) Impulse Response Functions (12 Quarters)" badge="CLASSICAL" xLabel="Quarter" yLabel="Response" refLines={[{ y: 0, label: '0', color: '#64748b' }]} series={[
              { label: 'GDP', color: '#22d3ee', points: macD.irf.map((r) => ({ x: r.quarter, y: r.gdp })), dots: true },
              { label: 'Inflation', color: '#f59e0b', points: macD.irf.map((r) => ({ x: r.quarter, y: r.inflation })), dots: true },
              { label: 'Policy Rate', color: '#34d399', dashed: true, points: macD.irf.map((r) => ({ x: r.quarter, y: r.policy_rate })) },
            ]} />
            <BarDistributionChart title="Normalized Solution Comparison (HHL |x⟩ vs. Classical x/‖x‖)" badge={macD.data_provenance} xLabel="State Variable" yLabel="Amplitude" primaryLabel="HHL |x⟩" compareLabel="Classical x/‖x‖" bars={[
              { label: 'x₀ (GDP)', value: Math.abs(macD.hhl_normalized_solution[0]), compare: Math.abs(macD.classical_normalized_solution[0]), color: '#22d3ee', compareColor: '#f59e0b' },
              { label: 'x₁ (CPI)', value: Math.abs(macD.hhl_normalized_solution[1]), compare: Math.abs(macD.classical_normalized_solution[1]), color: '#22d3ee', compareColor: '#f59e0b' },
            ]} />
          </div>
        </div>
      )}
    </div>
  );
}
