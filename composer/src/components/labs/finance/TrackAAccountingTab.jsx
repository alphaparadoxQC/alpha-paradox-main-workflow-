import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import MetricKpiCard from '../common/MetricKpiCard';
import { useCircuitStore } from '../../../stores/circuitStore';
import { qasmToCircuit } from '../../../quantum-engine/qasm-parser';
import {
  runAlmInBrowser,
  runAlmLab,
  runAuditInBrowser,
  runAuditLab,
  runCapitalBudgetingInBrowser,
  runCapitalBudgetingLab,
  runTaxTransferInBrowser,
  runTaxTransferLab,
  runWorkingCapitalInBrowser,
  runWorkingCapitalLab,
} from '../../../quantum-engine/labs/finance-track-a-engine';
import { TRACK_A_MODULES } from './financeTabs';
import { BackendBadge, ProvenanceBadge } from './FinanceBadges';
import { BarDistributionChart, MultiLineChart, QuantumCircuitSvg } from './FinanceCharts';
import { buildQaoaLayerViews } from './financeCircuitSpecs';
import QaoaControlsBar from './QaoaControlsBar';
import SolverProvenanceBanner from './SolverProvenanceBanner';
import QuboProblemInspector from './QuboProblemInspector';
import RiskComparisonPanel from './RiskComparisonPanel';
import { deriveAlmRiskComparison } from './financeExport';

const COLORS = ['#22d3ee', '#38bdf8', '#cbd5e1', '#0284c7'];

export default function TrackAAccountingTab() {
  const navigate = useNavigate();
  const [mod, setMod] = useState('audit');
  const [busy, setBusy] = useState(false);
  const [lastRunInfo, setLastRunInfo] = useState({});

  const [auditP, setAuditP] = useState({ anomaly_rate: 0.14, threshold: 0.5, pennylane_dataset: '' });
  const [auditD, setAuditD] = useState(() => runAuditInBrowser());

  const [capP, setCapP] = useState({ budget_y1: 12, budget_y2: 9, penalty_alpha: 3.0, qaoa_reps: 2, init_strategy: 'linear_ramp', optimizer: 'COBYLA', shots: 0 });
  const [capD, setCapD] = useState(() => runCapitalBudgetingInBrowser());

  const [wcP, setWcP] = useState({ min_cash_buffer: 20, short_term_rate: 0.09, qaoa_reps: 2, init_strategy: 'linear_ramp', optimizer: 'COBYLA', shots: 0 });
  const [wcD, setWcD] = useState(() => runWorkingCapitalInBrowser());

  const [taxP, setTaxP] = useState({ arm_length_cap: 0.14, pre_tax_profit: 100, qaoa_reps: 2, init_strategy: 'linear_ramp', optimizer: 'COBYLA', shots: 0 });
  const [taxD, setTaxD] = useState(() => runTaxTransferInBrowser());

  const [almP, setAlmP] = useState({ shock_bps: 200, rate_vol_bps: 95, curve_type: 'parallel' });
  const [almD, setAlmD] = useState(() => runAlmInBrowser());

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

  const active = mod === 'audit' ? auditD : mod === 'capex' ? capD : mod === 'wc' ? wcD : mod === 'tax' ? taxD : almD;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '10px 12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {TRACK_A_MODULES.map((m) => (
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

      {mod === 'audit' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="lab-card">
            <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
              <span className="lab-card-title">#1 Auditing &amp; Forensic Accounting (QSVM · One-Class Quantum Kernel · Benford χ²)</span>
              <ProvenanceBadge label={auditD.data_provenance} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: '10px', marginBottom: '10px' }}>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', minWidth: 0 }}>Anomaly Rate: <strong>{(auditP.anomaly_rate * 100).toFixed(0)}%</strong><input type="range" min="0.06" max="0.3" step="0.02" value={auditP.anomaly_rate} onChange={(e) => setAuditP({ ...auditP, anomaly_rate: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', minWidth: 0 }}>Alert Threshold: <strong>{auditP.threshold.toFixed(2)}</strong><input type="range" min="0.2" max="0.8" step="0.05" value={auditP.threshold} onChange={(e) => setAuditP({ ...auditP, threshold: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                Optional PennyLane .h5 Benchmark
                <select className="lab-select" value={auditP.pennylane_dataset} onChange={(e) => setAuditP({ ...auditP, pennylane_dataset: e.target.value })}>
                  <option value="">Ledger Journal (Synthetic)</option>
                  <option value="linearly-separable">linearly-separable.h5</option>
                  <option value="hidden-manifold">hidden-manifold.h5</option>
                  <option value="two-curves">two-curves.h5</option>
                  <option value="hyperplanes">hyperplanes.h5</option>
                </select>
              </label>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="lab-btn lab-btn-primary" disabled={busy} onClick={() => run(runAuditLab, runAuditInBrowser, setAuditD, auditP, 'audit')}>
                {busy ? 'Auditing…' : 'Run Forensic Audit'}
              </button>
              {renderMeta('audit')}
            </div>
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Benford χ² Statistic" value={auditD.benford.chi2_stat} subtext={`p=${auditD.benford.p_value} · ${auditD.benford.flagged ? 'FLAGGED' : 'OK'}`} highlight={auditD.benford.flagged ? 'amber' : 'emerald'} />
            <MetricKpiCard label="4Q ZZ-QSVM ROC-AUC" value={auditD.models[0].roc_auc.toFixed(3)} subtext={`PR-AUC ${auditD.models[0].pr_auc.toFixed(3)}`} highlight="cyan" />
            <MetricKpiCard label="One-Class Quantum AUC" value={auditD.models[1].roc_auc.toFixed(3)} subtext={`F1 ${auditD.models[1].f1.toFixed(3)}`} highlight="emerald" />
            <MetricKpiCard label="Isolation Forest AUC" value={auditD.models[3].roc_auc.toFixed(3)} subtext="Classical baseline" highlight="amber" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1rem' }}>
            <BarDistributionChart title="Benford's Law First-Digit Distribution (Observed vs. Expected)" badge="CLASSICAL FORENSICS" xLabel="Leading Digit" yLabel="Share" primaryLabel="Observed" compareLabel="Benford Law" bars={auditD.benford.distribution.map((d) => ({ label: String(d.digit), value: d.observed_pct, compare: d.expected_benford_pct, color: '#22d3ee', compareColor: '#f59e0b' }))} />
            <MultiLineChart title="ROC Comparison: Quantum vs. Classical Anomaly Detectors" subtitle="Dashed diagonal = random chance (AUC = 0.50)" badge={auditD.data_provenance} xLabel="FPR" yLabel="TPR" showDiagonal series={auditD.models.map((m, i) => ({ label: `${m.name} (${m.roc_auc.toFixed(2)})`, color: COLORS[i % COLORS.length], points: m.roc_curve.map((p) => ({ x: p.fpr, y: p.tpr })), dashed: i >= 2 }))} />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Confusion Matrix &amp; Metrics (Threshold={auditD.threshold})</span><ProvenanceBadge label="CLASSICAL vs QUANTUM" /></div>
            <table className="lab-table">
              <thead><tr><th>Model</th><th>AUC</th><th>Acc</th><th>Prec</th><th>Rec</th><th>FPR</th><th>TP/FP/TN/FN</th></tr></thead>
              <tbody>{auditD.models.map((m) => (<tr key={m.name}><td>{m.name}<div style={{ fontSize: '0.57rem', color: '#64748b' }}>{m.provenance}</div></td><td>{m.roc_auc}</td><td>{m.accuracy}</td><td>{m.precision}</td><td>{m.recall}</td><td>{m.fpr}</td><td style={{ fontFamily: 'var(--lab-font-mono)' }}>{m.confusion_matrix ? `${m.confusion_matrix.tp}/${m.confusion_matrix.fp}/${m.confusion_matrix.tn}/${m.confusion_matrix.fn}` : '—'}</td></tr>))}</tbody>
            </table>
          </div>
        </div>
      )}

      {mod === 'capex' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <SolverProvenanceBanner
            title="Module #2 · Capital Budgeting QUBO Provenance"
            data={capD}
            params={capP}
            lastRunInfo={lastRunInfo.capex}
          />
          <div className="lab-card">
            <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
              <span className="lab-card-title">#2 Corporate Finance &amp; Capital Budgeting (Multi-Year Knapsack QUBO + QAOA)</span>
              <ProvenanceBadge label={capD.data_provenance} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginBottom: '10px' }}>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8' }}>CapEx Year 1: <strong>{capP.budget_y1}</strong><input type="range" min="6" max="18" step="1" value={capP.budget_y1} onChange={(e) => setCapP({ ...capP, budget_y1: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8' }}>CapEx Year 2: <strong>{capP.budget_y2}</strong><input type="range" min="4" max="14" step="1" value={capP.budget_y2} onChange={(e) => setCapP({ ...capP, budget_y2: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8' }}>Penalty α: <strong>{capP.penalty_alpha}</strong><input type="range" min="1" max="8" step="0.5" value={capP.penalty_alpha} onChange={(e) => setCapP({ ...capP, penalty_alpha: Number(e.target.value) })} style={{ width: '100%' }} /></label>
            </div>
            <QaoaControlsBar value={capP} onChange={setCapP} />
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="lab-btn lab-btn-primary" disabled={busy} onClick={() => run(runCapitalBudgetingLab, runCapitalBudgetingInBrowser, setCapD, capP, 'capex')}>
                {busy ? 'Solving…' : 'Run Capital Budgeting QAOA'}
              </button>
              {renderMeta('capex')}
            </div>
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Exact Best NPV+Shield" value={`$${capD.exact_reference.total_npv_plus_shield}M`} subtext={capD.exact_reference.selected.join(', ')} highlight="emerald" />
            <MetricKpiCard label="QAOA Best Selection" value={`$${capD.quantum_best.total_npv_plus_shield}M`} subtext={capD.quantum_best.selected.join(', ')} highlight="cyan" />
            <MetricKpiCard label="Greedy NPV/CapEx" value={`$${capD.greedy_baseline.total_npv_plus_shield}M`} subtext={capD.greedy_baseline.selected.join(', ')} highlight="amber" />
            <MetricKpiCard label="Feasible Prob" value={`${(capD.feasible_probability * 100).toFixed(1)}%`} subtext={capD.quantum_provenance} highlight="cyan" />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Top QAOA Project Mixes (Mutex P1/P5 · Dependency P4→P3)</span><ProvenanceBadge label={capD.quantum_provenance} /></div>
            <table className="lab-table">
              <thead><tr><th>Projects</th><th>NPV+Shield</th><th>Y1 / Y2</th><th>Prob</th><th>Feas</th></tr></thead>
              <tbody>{capD.top_candidates.map((c) => (<tr key={c.bitstring}><td style={{ fontFamily: 'var(--lab-font-mono)' }}>{c.selected.join(', ') || '∅'}</td><td>${c.total_npv_plus_shield}M</td><td>{c.capex_y1} / {c.capex_y2}</td><td>{(c.probability * 100).toFixed(1)}%</td><td style={{ color: c.feasible ? '#34d399' : '#f87171', fontWeight: 700 }}>{c.feasible ? 'YES' : 'NO'}</td></tr>))}</tbody>
            </table>
          </div>
          {capD.qasm && <QuantumCircuitSvg title="Capital Budgeting QAOA Circuit" subtitle="Barrier-separated Ising QAOA layers (angles normalized to (−π, π])" badge={capD.quantum_provenance} qasm={capD.qasm} views={buildQaoaLayerViews(capD.qaoa, capD.projects?.length || 6)} />}
          <QuboProblemInspector data={capD} moduleId="capex" defaultOpen />
        </div>
      )}

      {mod === 'wc' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <SolverProvenanceBanner
            title="Module #3 · Working Capital QUBO Provenance"
            data={wcD}
            params={wcP}
            lastRunInfo={lastRunInfo.wc}
          />
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">#3 Working Capital &amp; Cash-Flow Optimization (CCC · AP/AR · Credit Lines)</span><ProvenanceBadge label={wcD.data_provenance} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px', marginBottom: '10px' }}>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8' }}>Min Cash Buffer: <strong>${wcP.min_cash_buffer}M</strong><input type="range" min="10" max="30" step="1" value={wcP.min_cash_buffer} onChange={(e) => setWcP({ ...wcP, min_cash_buffer: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8' }}>Short-Term Rate: <strong>{(wcP.short_term_rate * 100).toFixed(1)}%</strong><input type="range" min="0.03" max="0.18" step="0.01" value={wcP.short_term_rate} onChange={(e) => setWcP({ ...wcP, short_term_rate: Number(e.target.value) })} style={{ width: '100%' }} /></label>
            </div>
            <QaoaControlsBar value={wcP} onChange={setWcP} />
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="lab-btn lab-btn-primary" disabled={busy} onClick={() => run(runWorkingCapitalLab, runWorkingCapitalInBrowser, setWcD, wcP, 'wc')}>
                {busy ? 'Optimizing…' : 'Optimize Cash Schedule'}
              </button>
              {renderMeta('wc')}
            </div>
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Optimal Policy Cost" value={`$${wcD.exact_reference.total_cost}M`} subtext={wcD.exact_reference.selected.join(', ') || 'None'} highlight="emerald" />
            <MetricKpiCard label="Cash Conversion Cycle" value={`${wcD.exact_reference.ccc_days} days`} subtext="Baseline: 58 days" highlight="cyan" />
            <MetricKpiCard label="Min Weekly Cash" value={`$${wcD.exact_reference.min_cash}M`} subtext={`Target ≥ $${wcD.min_cash_buffer}M`} highlight="emerald" />
            <MetricKpiCard label="QAOA Best" value={`${wcD.quantum_best.ccc_days} days`} subtext={`Prob ${(wcD.quantum_best.probability * 100).toFixed(1)}%`} highlight="amber" />
          </div>
          <MultiLineChart title="Weekly Liquidity Curve (Baseline vs. Optimized vs. Buffer)" badge={wcD.quantum_provenance} xLabel="Week" yLabel="Cash ($M)" series={[
            { label: 'Baseline', color: '#f87171', dashed: true, points: wcD.liquidity_series.map((s, i) => ({ x: i + 1, y: s.baseline })), dots: true },
            { label: 'Optimized', color: '#34d399', points: wcD.liquidity_series.map((s, i) => ({ x: i + 1, y: s.optimized })), dots: true },
            { label: 'Buffer', color: '#f59e0b', dashed: true, points: wcD.liquidity_series.map((s, i) => ({ x: i + 1, y: s.buffer })) },
          ]} />
          {wcD.qasm && <QuantumCircuitSvg title="Working Capital QAOA Circuit" subtitle="Barrier-separated Ising QAOA layers (angles normalized to (−π, π])" badge={wcD.quantum_provenance} qasm={wcD.qasm} views={buildQaoaLayerViews(wcD.qaoa, 5)} />}
          <QuboProblemInspector data={wcD} moduleId="wc" defaultOpen />
        </div>
      )}

      {mod === 'tax' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">#4 Tax Planning &amp; Transfer Pricing (Discrete Rules + Arm&apos;s-Length QUBO)</span><ProvenanceBadge label={taxD.data_provenance} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px', marginBottom: '10px' }}>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8' }}>Arm&apos;s-Length Shift Cap: <strong>{(taxP.arm_length_cap * 100).toFixed(0)}%</strong><input type="range" min="0.05" max="0.18" step="0.01" value={taxP.arm_length_cap} onChange={(e) => setTaxP({ ...taxP, arm_length_cap: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8' }}>Pre-Tax Profit ($M): <strong>{taxP.pre_tax_profit}</strong><input type="range" min="50" max="300" step="25" value={taxP.pre_tax_profit} onChange={(e) => setTaxP({ ...taxP, pre_tax_profit: Number(e.target.value) })} style={{ width: '100%' }} /></label>
            </div>
            <QaoaControlsBar value={taxP} onChange={setTaxP} />
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="lab-btn lab-btn-primary" disabled={busy} onClick={() => run(runTaxTransferLab, runTaxTransferInBrowser, setTaxD, taxP, 'tax')}>
                {busy ? 'Solving…' : 'Solve Tax Structure QUBO'}
              </button>
              {renderMeta('tax')}
            </div>
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Statutory ETR" value={`${taxD.statutory_etr_pct}%`} subtext="Baseline rate" highlight="amber" />
            <MetricKpiCard label="Compliant Optimal ETR" value={`${taxD.exact_reference.etr_pct}%`} subtext={`Saving $${taxD.exact_reference.tax_saving}M`} highlight="emerald" />
            <MetricKpiCard label="QAOA Candidate ETR" value={`${taxD.quantum_best.etr_pct}%`} subtext={taxD.quantum_best.compliant ? 'Compliant' : 'Violation'} highlight="cyan" />
            <MetricKpiCard label="Arm's-Length Shift" value={`${(taxD.exact_reference.transfer_shift * 100).toFixed(1)}%`} subtext={`Cap ${(taxD.arm_length_cap * 100).toFixed(0)}%`} highlight="emerald" />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Top Rule Allocations</span><ProvenanceBadge label={taxD.quantum_provenance} /></div>
            <table className="lab-table">
              <thead><tr><th>Rules Selected</th><th>Net Tax</th><th>ETR %</th><th>Shift</th><th>Compliant</th></tr></thead>
              <tbody>{taxD.top_candidates.map((c) => (<tr key={c.bitstring}><td style={{ fontFamily: 'var(--lab-font-mono)' }}>{c.selected.join(', ') || 'None'}</td><td>${c.net_tax}M</td><td>{c.etr_pct}%</td><td>{(c.transfer_shift * 100).toFixed(1)}%</td><td style={{ color: c.compliant ? '#34d399' : '#f87171', fontWeight: 700 }}>{c.compliant ? 'YES' : 'NO'}</td></tr>))}</tbody>
            </table>
          </div>
          {taxD.qasm && <QuantumCircuitSvg title="Tax & Transfer Pricing QAOA Circuit" subtitle="Barrier-separated Ising QAOA layers (angles normalized to (−π, π])" badge={taxD.quantum_provenance} qasm={taxD.qasm} views={buildQaoaLayerViews(taxD.qaoa, 5)} />}
        </div>
      )}

      {mod === 'alm' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <SolverProvenanceBanner
            title="Module #5 · Banking & ALM Stress Provenance"
            data={almD}
            params={almP}
            lastRunInfo={lastRunInfo.alm}
          />
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">#5 Commercial Banking &amp; ALM (Duration Gap · NII/EVE · MLQAE Stress)</span><ProvenanceBadge label={almD.data_provenance} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '10px', marginBottom: '10px' }}>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', minWidth: 0 }}>Rate Shock (bps): <strong>{almP.shock_bps}</strong><input type="range" min="-300" max="400" step="25" value={almP.shock_bps} onChange={(e) => setAlmP({ ...almP, shock_bps: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', minWidth: 0 }}>Rate Vol (bps): <strong>{almP.rate_vol_bps}</strong><input type="range" min="30" max="200" step="10" value={almP.rate_vol_bps} onChange={(e) => setAlmP({ ...almP, rate_vol_bps: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', minWidth: 0 }}>Curve Shift<select className="lab-select" value={almP.curve_type} onChange={(e) => setAlmP({ ...almP, curve_type: e.target.value })}><option value="parallel">Parallel</option><option value="steepener">Steepener</option><option value="inverted">Inverted</option></select></label>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="lab-btn lab-btn-primary" disabled={busy} onClick={() => run(runAlmLab, runAlmInBrowser, setAlmD, almP, 'alm')}>
                {busy ? 'Running…' : 'Run ALM Stress Loop'}
              </button>
              {renderMeta('alm')}
            </div>
          </div>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Duration Gap" value={`${almD.metrics.duration_gap_years} yrs`} subtext={`Equity $${almD.metrics.equity}M`} highlight="cyan" />
            <MetricKpiCard label="EVE Delta (Gap Model)" value={`$${almD.metrics.eve_delta_gap_model}M`} subtext={`NII Δ1Y: $${almD.metrics.nii_delta_1y}M`} highlight={almD.metrics.eve_delta_gap_model < 0 ? 'amber' : 'emerald'} />
            <MetricKpiCard label="MC Stress Tail Prob" value={`${(almD.metrics.tail_prob_mc * 100).toFixed(2)}%`} subtext={`P(EVE drop > $${almD.metrics.tail_threshold_loss}M)`} highlight="cyan" />
            <MetricKpiCard label="MLQAE Tail Estimate" value={`${(almD.mlqae_stress.estimate * 100).toFixed(2)}%`} subtext={`${almD.mlqae_stress.oracle_queries} queries`} highlight="emerald" />
          </div>
          <BarDistributionChart title="Repricing Gap by Maturity Bucket (Assets vs. Liabilities)" badge="CLASSICAL BALANCE SHEET" xLabel="Tenor Bucket" yLabel="$M" primaryLabel="Assets ($M)" compareLabel="Liabilities ($M)" bars={almD.buckets.map((b) => ({ label: b.tenor, value: b.assets, compare: b.liabilities, color: '#22d3ee', compareColor: '#f59e0b' }))} />
          <RiskComparisonPanel
            comparison={deriveAlmRiskComparison(almD, almP)}
            title="Module #5 · ALM Economic Value of Equity (EVE) Loss Distribution: Classical MC vs. Quantum QAE"
            csvPrefix="alm_eve_risk"
          />
        </div>
      )}
    </div>
  );
}
