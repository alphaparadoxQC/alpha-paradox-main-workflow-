import React, { useEffect, useRef, useState } from 'react';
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

const COLORS = ['#1d4ed8', '#0369a1', '#475569', '#0284c7'];

export default function TrackAAccountingTab() {
  const navigate = useNavigate();
  const [mod, setMod] = useState('audit');
  const [busy, setBusy] = useState(false);
  const [lastRunInfo, setLastRunInfo] = useState({});
  const autoSyncedRef = useRef({});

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
    if (busy) return <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.68rem', color: '#1d4ed8' }}><span className="lab-spinner" /> Running…</span>;
    const info = lastRunInfo[key];
    if (!info) return null;
    return <span style={{ fontSize: '0.66rem', fontFamily: 'var(--lab-font-mono)', color: info.fallback ? '#b45309' : '#047857', padding: '3px 8px', borderRadius: '10px', background: info.fallback ? 'rgba(245,158,11,0.12)' : 'rgba(16,185,129,0.12)', border: info.fallback ? '1px solid rgba(245,158,11,0.35)' : '1px solid rgba(16,185,129,0.35)' }}>✓ Updated {info.ts} · {info.ms} ms · {info.fallback ? 'OFFLINE JS' : 'FASTAPI'}</span>;
  };

  const active = mod === 'audit' ? auditD : mod === 'capex' ? capD : mod === 'wc' ? wcD : mod === 'tax' ? taxD : almD;

  useEffect(() => {
    if (autoSyncedRef.current[mod]) return;
    autoSyncedRef.current[mod] = true;
    const sync = async () => {
      try {
        let res = null;
        if (mod === 'audit') res = await runAuditLab(auditP);
        else if (mod === 'capex') res = await runCapitalBudgetingLab(capP);
        else if (mod === 'wc') res = await runWorkingCapitalLab(wcP);
        else if (mod === 'tax') res = await runTaxTransferLab(taxP);
        else if (mod === 'alm') res = await runAlmLab(almP);
        if (!res || res.browser_fallback) return;
        if (mod === 'audit') setAuditD(res);
        else if (mod === 'capex') setCapD(res);
        else if (mod === 'wc') setWcD(res);
        else if (mod === 'tax') setTaxD(res);
        else if (mod === 'alm') setAlmD(res);
        setLastRunInfo((prev) => ({ ...prev, [mod]: { ts: new Date().toLocaleTimeString(), ms: 0, fallback: false } }));
      } catch { /* stay offline */ }
    };
    sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mod]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>
      <div className="fin-ide-modulebar">
        <div className="fin-ide-moduletabs" role="tablist" aria-label="Track A Modules">
          {TRACK_A_MODULES.map((m) => (
            <button key={m.id} type="button" role="tab" aria-selected={mod === m.id} className={`fin-ide-moduletab ${mod === m.id ? 'active' : ''}`} onClick={() => setMod(m.id)}>
              <span className="fin-ide-moduletab-title">{m.num} {m.label}</span>
              <span className="fin-ide-moduletab-sub">{m.sub}</span>
            </button>
          ))}
        </div>
        <div className="fin-ide-module-actions">
          <BackendBadge fallback={active.browser_fallback} />
          {active.qasm && (
            <button type="button" className="lab-btn lab-btn-secondary" style={{ fontSize: '0.64rem', padding: '4px 9px' }} onClick={() => openQasm(active.qasm)}>
              Open QASM in Composer
            </button>
          )}
        </div>
      </div>

      {mod === 'audit' && (
        <div className="fin-mod-grid">
          <aside className="fin-mod-sidebar">
            <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
              <span className="lab-card-title">#1 Auditing &amp; Forensic Accounting</span>
              <ProvenanceBadge label={auditD.data_provenance} />
            </div>
            <div style={{ fontSize: '0.64rem', color: '#475569' }}>QSVM · One-Class Quantum Kernel · Benford χ²</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Anomaly Rate</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{(auditP.anomaly_rate * 100).toFixed(0)}%</strong></span><input className="lab-slider" type="range" min="0.06" max="0.3" step="0.02" value={auditP.anomaly_rate} onChange={(e) => setAuditP({ ...auditP, anomaly_rate: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Alert Threshold</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{auditP.threshold.toFixed(2)}</strong></span><input className="lab-slider" type="range" min="0.2" max="0.8" step="0.05" value={auditP.threshold} onChange={(e) => setAuditP({ ...auditP, threshold: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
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
            <button type="button" className="lab-btn lab-btn-primary" style={{ width: '100%' }} disabled={busy} onClick={() => run(runAuditLab, runAuditInBrowser, setAuditD, auditP, 'audit')}>
              {busy ? 'Auditing…' : 'Run Forensic Audit'}
            </button>
            {renderMeta('audit')}
          </aside>
          <div className="fin-mod-canvas">
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Benford χ² Statistic" value={auditD.benford.chi2_stat} subtext={`p=${auditD.benford.p_value} · ${auditD.benford.flagged ? 'FLAGGED' : 'OK'}`} highlight={auditD.benford.flagged ? 'amber' : 'emerald'} />
            <MetricKpiCard label="4Q ZZ-QSVM ROC-AUC" value={auditD.models[0].roc_auc.toFixed(3)} subtext={`PR-AUC ${auditD.models[0].pr_auc.toFixed(3)}`} highlight="cyan" />
            <MetricKpiCard label="One-Class Quantum AUC" value={auditD.models[1].roc_auc.toFixed(3)} subtext={`F1 ${auditD.models[1].f1.toFixed(3)}`} highlight="emerald" />
            <MetricKpiCard label="Isolation Forest AUC" value={auditD.models[3].roc_auc.toFixed(3)} subtext="Classical baseline" highlight="amber" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '12px' }}>
            <BarDistributionChart title="Benford's Law First-Digit Distribution (Observed vs. Expected)" badge="CLASSICAL FORENSICS" xLabel="Leading Digit" yLabel="Share" primaryLabel="Observed" compareLabel="Benford Law" bars={auditD.benford.distribution.map((d) => ({ label: String(d.digit), value: d.observed_pct, compare: d.expected_benford_pct, color: '#1d4ed8', compareColor: '#f59e0b' }))} />
            <MultiLineChart title="ROC Comparison: Quantum vs. Classical Anomaly Detectors" subtitle="Dashed diagonal = random chance (AUC = 0.50)" badge={auditD.data_provenance} xLabel="FPR" yLabel="TPR" showDiagonal series={auditD.models.map((m, i) => ({ label: `${m.name} (${m.roc_auc.toFixed(2)})`, color: COLORS[i % COLORS.length], points: m.roc_curve.map((p) => ({ x: p.fpr, y: p.tpr })), dashed: i >= 2 }))} />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Confusion Matrix &amp; Metrics (Threshold={auditD.threshold})</span><ProvenanceBadge label="CLASSICAL vs QUANTUM" /></div>
            <div className="fin-table-wrap">
              <table className="lab-table">
                <thead><tr><th>Model</th><th>AUC</th><th>Acc</th><th>Prec</th><th>Rec</th><th>FPR</th><th>TP/FP/TN/FN</th></tr></thead>
                <tbody>{auditD.models.map((m) => (<tr key={m.name}><td>{m.name}<div style={{ fontSize: '0.57rem', color: '#64748b' }}>{m.provenance}</div></td><td>{m.roc_auc}</td><td>{m.accuracy}</td><td>{m.precision}</td><td>{m.recall}</td><td>{m.fpr}</td><td style={{ fontFamily: 'var(--lab-font-mono)' }}>{m.confusion_matrix ? `${m.confusion_matrix.tp}/${m.confusion_matrix.fp}/${m.confusion_matrix.tn}/${m.confusion_matrix.fn}` : '—'}</td></tr>))}</tbody>
              </table>
            </div>
          </div>
          </div>
        </div>
      )}

      {mod === 'capex' && (
        <div className="fin-mod-grid">
          <aside className="fin-mod-sidebar">
            <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
              <span className="lab-card-title">#2 Capital Budgeting</span>
              <ProvenanceBadge label={capD.data_provenance} />
            </div>
            <div style={{ fontSize: '0.64rem', color: '#475569' }}>Multi-Year Knapsack QUBO + QAOA</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>CapEx Year 1</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{capP.budget_y1}</strong></span><input className="lab-slider" type="range" min="6" max="18" step="1" value={capP.budget_y1} onChange={(e) => setCapP({ ...capP, budget_y1: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>CapEx Year 2</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{capP.budget_y2}</strong></span><input className="lab-slider" type="range" min="4" max="14" step="1" value={capP.budget_y2} onChange={(e) => setCapP({ ...capP, budget_y2: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Penalty α</span><strong style={{ color: '#b45309', fontFamily: 'var(--lab-font-mono)' }}>{capP.penalty_alpha}</strong></span><input className="lab-slider" type="range" min="1" max="8" step="0.5" value={capP.penalty_alpha} onChange={(e) => setCapP({ ...capP, penalty_alpha: Number(e.target.value) })} style={{ width: '100%' }} /></label>
            </div>
            <QaoaControlsBar value={capP} onChange={setCapP} />
            <button type="button" className="lab-btn lab-btn-primary" style={{ width: '100%' }} disabled={busy} onClick={() => run(runCapitalBudgetingLab, runCapitalBudgetingInBrowser, setCapD, capP, 'capex')}>
              {busy ? 'Solving…' : 'Run Capital Budgeting QAOA'}
            </button>
            {renderMeta('capex')}
          </aside>
          <div className="fin-mod-canvas">
          <SolverProvenanceBanner
            title="Module #2 · Capital Budgeting QUBO Provenance"
            data={capD}
            params={capP}
            lastRunInfo={lastRunInfo.capex}
          />
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Exact Best NPV+Shield" value={`$${capD.exact_reference.total_npv_plus_shield}M`} subtext={capD.exact_reference.selected.join(', ')} highlight="emerald" />
            <MetricKpiCard label="QAOA Best Selection" value={`$${capD.quantum_best.total_npv_plus_shield}M`} subtext={capD.quantum_best.selected.join(', ')} highlight="cyan" />
            <MetricKpiCard label="Greedy NPV/CapEx" value={`$${capD.greedy_baseline.total_npv_plus_shield}M`} subtext={capD.greedy_baseline.selected.join(', ')} highlight="amber" />
            <MetricKpiCard label="Feasible Prob" value={`${(capD.feasible_probability * 100).toFixed(1)}%`} subtext={capD.quantum_provenance} highlight="cyan" />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Top QAOA Project Mixes (Mutex P1/P5 · Dependency P4→P3)</span><ProvenanceBadge label={capD.quantum_provenance} /></div>
            <div className="fin-table-wrap">
              <table className="lab-table">
                <thead><tr><th>Projects</th><th>NPV+Shield</th><th>Y1 / Y2</th><th>Prob</th><th>Feas</th></tr></thead>
                <tbody>{capD.top_candidates.map((c) => (<tr key={c.bitstring}><td style={{ fontFamily: 'var(--lab-font-mono)' }}>{c.selected.join(', ') || '∅'}</td><td>${c.total_npv_plus_shield}M</td><td>{c.capex_y1} / {c.capex_y2}</td><td>{(c.probability * 100).toFixed(1)}%</td><td style={{ color: c.feasible ? '#047857' : '#b91c1c', fontWeight: 700 }}>{c.feasible ? 'YES' : 'NO'}</td></tr>))}</tbody>
              </table>
            </div>
          </div>
          {capD.qasm && <QuantumCircuitSvg title="Capital Budgeting QAOA Circuit" subtitle="Barrier-separated Ising QAOA layers (angles normalized to (−π, π])" badge={capD.quantum_provenance} qasm={capD.qasm} views={buildQaoaLayerViews(capD.qaoa, capD.projects?.length || 6)} />}
          <QuboProblemInspector data={capD} moduleId="capex" defaultOpen />
          </div>
        </div>
      )}

      {mod === 'wc' && (
        <div className="fin-mod-grid">
          <aside className="fin-mod-sidebar">
            <div className="lab-card-header"><span className="lab-card-title">#3 Working Capital</span><ProvenanceBadge label={wcD.data_provenance} /></div>
            <div style={{ fontSize: '0.64rem', color: '#475569' }}>CCC · AP/AR · Credit Lines</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Min Cash Buffer</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>${wcP.min_cash_buffer}M</strong></span><input className="lab-slider" type="range" min="10" max="30" step="1" value={wcP.min_cash_buffer} onChange={(e) => setWcP({ ...wcP, min_cash_buffer: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Short-Term Rate</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{(wcP.short_term_rate * 100).toFixed(1)}%</strong></span><input className="lab-slider" type="range" min="0.03" max="0.18" step="0.01" value={wcP.short_term_rate} onChange={(e) => setWcP({ ...wcP, short_term_rate: Number(e.target.value) })} style={{ width: '100%' }} /></label>
            </div>
            <QaoaControlsBar value={wcP} onChange={setWcP} />
            <button type="button" className="lab-btn lab-btn-primary" style={{ width: '100%' }} disabled={busy} onClick={() => run(runWorkingCapitalLab, runWorkingCapitalInBrowser, setWcD, wcP, 'wc')}>
              {busy ? 'Optimizing…' : 'Optimize Cash Schedule'}
            </button>
            {renderMeta('wc')}
          </aside>
          <div className="fin-mod-canvas">
          <SolverProvenanceBanner
            title="Module #3 · Working Capital QUBO Provenance"
            data={wcD}
            params={wcP}
            lastRunInfo={lastRunInfo.wc}
          />
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Optimal Policy Cost" value={`$${wcD.exact_reference.total_cost}M`} subtext={wcD.exact_reference.selected.join(', ') || 'None'} highlight="emerald" />
            <MetricKpiCard label="Cash Conversion Cycle" value={`${wcD.exact_reference.ccc_days} days`} subtext="Baseline: 58 days" highlight="cyan" />
            <MetricKpiCard label="Min Weekly Cash" value={`$${wcD.exact_reference.min_cash}M`} subtext={`Target ≥ $${wcD.min_cash_buffer}M`} highlight="emerald" />
            <MetricKpiCard label="QAOA Best" value={`${wcD.quantum_best.ccc_days} days`} subtext={`Prob ${(wcD.quantum_best.probability * 100).toFixed(1)}%`} highlight="amber" />
          </div>
          <MultiLineChart title="Weekly Liquidity Curve (Baseline vs. Optimized vs. Buffer)" badge={wcD.quantum_provenance} xLabel="Week" yLabel="Cash ($M)" series={[
            { label: 'Baseline', color: '#b91c1c', dashed: true, points: wcD.liquidity_series.map((s, i) => ({ x: i + 1, y: s.baseline })), dots: true },
            { label: 'Optimized', color: '#047857', points: wcD.liquidity_series.map((s, i) => ({ x: i + 1, y: s.optimized })), dots: true },
            { label: 'Buffer', color: '#f59e0b', dashed: true, points: wcD.liquidity_series.map((s, i) => ({ x: i + 1, y: s.buffer })) },
          ]} />
          {wcD.qasm && <QuantumCircuitSvg title="Working Capital QAOA Circuit" subtitle="Barrier-separated Ising QAOA layers (angles normalized to (−π, π])" badge={wcD.quantum_provenance} qasm={wcD.qasm} views={buildQaoaLayerViews(wcD.qaoa, 5)} />}
          <QuboProblemInspector data={wcD} moduleId="wc" defaultOpen />
          </div>
        </div>
      )}

      {mod === 'tax' && (
        <div className="fin-mod-grid">
          <aside className="fin-mod-sidebar">
            <div className="lab-card-header"><span className="lab-card-title">#4 Tax &amp; Transfer Pricing</span><ProvenanceBadge label={taxD.data_provenance} /></div>
            <div style={{ fontSize: '0.64rem', color: '#475569' }}>Discrete Rules + Arm&apos;s-Length QUBO</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Arm&apos;s-Length Cap</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{(taxP.arm_length_cap * 100).toFixed(0)}%</strong></span><input className="lab-slider" type="range" min="0.05" max="0.18" step="0.01" value={taxP.arm_length_cap} onChange={(e) => setTaxP({ ...taxP, arm_length_cap: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Pre-Tax Profit ($M)</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{taxP.pre_tax_profit}</strong></span><input className="lab-slider" type="range" min="50" max="300" step="25" value={taxP.pre_tax_profit} onChange={(e) => setTaxP({ ...taxP, pre_tax_profit: Number(e.target.value) })} style={{ width: '100%' }} /></label>
            </div>
            <QaoaControlsBar value={taxP} onChange={setTaxP} />
            <button type="button" className="lab-btn lab-btn-primary" style={{ width: '100%' }} disabled={busy} onClick={() => run(runTaxTransferLab, runTaxTransferInBrowser, setTaxD, taxP, 'tax')}>
              {busy ? 'Solving…' : 'Solve Tax Structure QUBO'}
            </button>
            {renderMeta('tax')}
          </aside>
          <div className="fin-mod-canvas">
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Statutory ETR" value={`${taxD.statutory_etr_pct}%`} subtext="Baseline rate" highlight="amber" />
            <MetricKpiCard label="Compliant Optimal ETR" value={`${taxD.exact_reference.etr_pct}%`} subtext={`Saving $${taxD.exact_reference.tax_saving}M`} highlight="emerald" />
            <MetricKpiCard label="QAOA Candidate ETR" value={`${taxD.quantum_best.etr_pct}%`} subtext={taxD.quantum_best.compliant ? 'Compliant' : 'Violation'} highlight="cyan" />
            <MetricKpiCard label="Arm's-Length Shift" value={`${(taxD.exact_reference.transfer_shift * 100).toFixed(1)}%`} subtext={`Cap ${(taxD.arm_length_cap * 100).toFixed(0)}%`} highlight="emerald" />
          </div>
          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Top Rule Allocations</span><ProvenanceBadge label={taxD.quantum_provenance} /></div>
            <div className="fin-table-wrap">
              <table className="lab-table">
                <thead><tr><th>Rules Selected</th><th>Net Tax</th><th>ETR %</th><th>Shift</th><th>Compliant</th></tr></thead>
                <tbody>{taxD.top_candidates.map((c) => (<tr key={c.bitstring}><td style={{ fontFamily: 'var(--lab-font-mono)' }}>{c.selected.join(', ') || 'None'}</td><td>${c.net_tax}M</td><td>{c.etr_pct}%</td><td>{(c.transfer_shift * 100).toFixed(1)}%</td><td style={{ color: c.compliant ? '#047857' : '#b91c1c', fontWeight: 700 }}>{c.compliant ? 'YES' : 'NO'}</td></tr>))}</tbody>
              </table>
            </div>
          </div>
          {taxD.qasm && <QuantumCircuitSvg title="Tax & Transfer Pricing QAOA Circuit" subtitle="Barrier-separated Ising QAOA layers (angles normalized to (−π, π])" badge={taxD.quantum_provenance} qasm={taxD.qasm} views={buildQaoaLayerViews(taxD.qaoa, 5)} />}
          </div>
        </div>
      )}

      {mod === 'alm' && (
        <div className="fin-mod-grid">
          <aside className="fin-mod-sidebar">
            <div className="lab-card-header"><span className="lab-card-title">#5 Banking &amp; ALM</span><ProvenanceBadge label={almD.data_provenance} /></div>
            <div style={{ fontSize: '0.64rem', color: '#475569' }}>Duration Gap · NII/EVE · MLQAE Stress</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Rate Shock (bps)</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{almP.shock_bps}</strong></span><input className="lab-slider" type="range" min="-300" max="400" step="25" value={almP.shock_bps} onChange={(e) => setAlmP({ ...almP, shock_bps: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Rate Vol (bps)</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{almP.rate_vol_bps}</strong></span><input className="lab-slider" type="range" min="30" max="200" step="10" value={almP.rate_vol_bps} onChange={(e) => setAlmP({ ...almP, rate_vol_bps: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>Curve Shift<select className="lab-select" value={almP.curve_type} onChange={(e) => setAlmP({ ...almP, curve_type: e.target.value })}><option value="parallel">Parallel</option><option value="steepener">Steepener</option><option value="inverted">Inverted</option></select></label>
            </div>
            <button type="button" className="lab-btn lab-btn-primary" style={{ width: '100%' }} disabled={busy} onClick={() => run(runAlmLab, runAlmInBrowser, setAlmD, almP, 'alm')}>
              {busy ? 'Running…' : 'Run ALM Stress Loop'}
            </button>
            {renderMeta('alm')}
          </aside>
          <div className="fin-mod-canvas">
          <SolverProvenanceBanner
            title="Module #5 · Banking & ALM Stress Provenance"
            data={almD}
            params={almP}
            lastRunInfo={lastRunInfo.alm}
          />
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Duration Gap" value={`${almD.metrics.duration_gap_years} yrs`} subtext={`Equity $${almD.metrics.equity}M`} highlight="cyan" />
            <MetricKpiCard label="EVE Delta (Gap Model)" value={`$${almD.metrics.eve_delta_gap_model}M`} subtext={`NII Δ1Y: $${almD.metrics.nii_delta_1y}M`} highlight={almD.metrics.eve_delta_gap_model < 0 ? 'amber' : 'emerald'} />
            <MetricKpiCard label="MC Stress Tail Prob" value={`${(almD.metrics.tail_prob_mc * 100).toFixed(2)}%`} subtext={`P(EVE drop > $${almD.metrics.tail_threshold_loss}M)`} highlight="cyan" />
            <MetricKpiCard label="MLQAE Tail Estimate" value={`${(almD.mlqae_stress.estimate * 100).toFixed(2)}%`} subtext={`${almD.mlqae_stress.oracle_queries} queries`} highlight="emerald" />
          </div>
          <BarDistributionChart title="Repricing Gap by Maturity Bucket (Assets vs. Liabilities)" badge="CLASSICAL BALANCE SHEET" xLabel="Tenor Bucket" yLabel="$M" primaryLabel="Assets ($M)" compareLabel="Liabilities ($M)" bars={almD.buckets.map((b) => ({ label: b.tenor, value: b.assets, compare: b.liabilities, color: '#1d4ed8', compareColor: '#f59e0b' }))} />
          <RiskComparisonPanel
            comparison={deriveAlmRiskComparison(almD, almP)}
            title="Module #5 · ALM Economic Value of Equity (EVE) Loss Distribution: Classical MC vs. Quantum QAE"
            csvPrefix="alm_eve_risk"
          />
          </div>
        </div>
      )}
    </div>
  );
}
