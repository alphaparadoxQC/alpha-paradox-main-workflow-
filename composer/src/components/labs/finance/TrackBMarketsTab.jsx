import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import katex from 'katex';
import MetricKpiCard from '../common/MetricKpiCard';
import { useCircuitStore } from '../../../stores/circuitStore';
import { qasmToCircuit } from '../../../quantum-engine/qasm-parser';
import {
  FINANCE_PRESETS,
  runAlgoExecutionInBrowser,
  runAlgoExecutionLab,
  runCreditInBrowser,
  runCreditLab,
  runDerivativesInBrowser,
  runDerivativesLab,
  runForecastingRegimesInBrowser,
  runForecastingRegimesLab,
  runFraudAmlInBrowser,
  runFraudAmlLab,
  runPortfolioInBrowser,
  runPortfolioLab,
  runRiskInBrowser,
  runRiskLab,
} from '../../../quantum-engine/labs/finance-track-b-engine';
import ClassicQiskitFinanceView from './ClassicQiskitFinanceView';
import { TRACK_B_MODULES } from './financeTabs';
import { BackendBadge, ProvenanceBadge } from './FinanceBadges';
import { BarDistributionChart, ClusterGraphSvg, ContourPlotSvg, MatrixHeatmap, MultiLineChart, QuantumCircuitSvg, Surface3DChart } from './FinanceCharts';
import { buildDerivativesCircuitViews, buildGciCircuitViews, buildQaoaLayerViews } from './financeCircuitSpecs';
import QaoaControlsBar from './QaoaControlsBar';
import SolverProvenanceBanner from './SolverProvenanceBanner';
import PortfolioPolishPanels from './PortfolioPolishPanels';
import RiskComparisonPanel from './RiskComparisonPanel';
import GenerativeBenchmarkPanel from './GenerativeBenchmarkPanel';
import QuboProblemInspector from './QuboProblemInspector';
import ActiveDatasetCard from './ActiveDatasetCard';
import { DiversificationTooltip } from './AssetClassBadge';
import { deriveRiskComparison, shortHash } from './financeExport';
import { parseCustomPortfolioFile, sliceCustomCsvColumns } from '../../../quantum-engine/labs/finance-custom-dataset';

function downloadFile(name, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

const INSTRUMENTS = [
  { id: 'european_call', label: '03 · European Call' },
  { id: 'european_put', label: '04 · European Put' },
  { id: 'bull_spread', label: '05 · Bull Spread' },
  { id: 'basket', label: '06 · Basket (2-Asset)' },
  { id: 'asian_barrier', label: '07 · Asian Barrier' },
  { id: 'fixed_income', label: '08 · Fixed Income' },
  { id: 'qgan_call', label: '10 · qGAN Option' },
  { id: 'bernoulli_ae', label: '00 · Bernoulli QAE' },
];

const SERIES_COLORS = ['#1d4ed8', '#0369a1', '#475569', '#0284c7', '#047857', '#b45309'];

const SAMPLE_BORROWER_CSV = [
  'borrower_id,dti,utilization,late_payments,ltv,default',
  'B001,0.22,0.18,0,0.58,0',
  'B002,0.68,0.89,3,0.92,1',
  'B003,0.28,0.31,0,0.62,0',
  'B004,0.74,0.94,4,0.95,1',
  'B005,0.34,0.42,1,0.71,0',
  'B006,0.61,0.78,2,0.87,1',
  'B007,0.19,0.15,0,0.52,0',
  'B008,0.79,0.91,5,0.97,1',
  'B009,0.31,0.29,0,0.65,0',
  'B010,0.58,0.74,2,0.84,1',
  'B011,0.26,0.24,0,0.60,0',
  'B012,0.66,0.85,3,0.90,1',
  'B013,0.38,0.48,1,0.74,0',
  'B014,0.71,0.82,4,0.93,1',
  'B015,0.24,0.21,0,0.55,0',
  'B016,0.63,0.79,2,0.88,1',
  'B017,0.33,0.37,0,0.69,0',
  'B018,0.55,0.70,2,0.82,1',
  'B019,0.29,0.27,0,0.63,0',
  'B020,0.76,0.93,4,0.96,1',
  'B021,0.36,0.44,1,0.72,0',
  'B022,0.60,0.76,3,0.86,1',
  'B023,0.21,0.19,0,0.57,0',
  'B024,0.69,0.88,3,0.91,1',
].join('\n');

const SAMPLE_PRICES_CSV = [
  'Date,RELIANCE,TCS,HDFCBANK,INFY,ITC,SUNPHARMA',
  '2025-01-01,2400,3800,1650,1520,460,1780',
  '2025-02-01,2460,3750,1690,1490,472,1830',
  '2025-03-01,2520,3840,1710,1550,468,1870',
  '2025-04-01,2490,3790,1740,1510,480,1920',
  '2025-05-01,2580,3910,1760,1560,485,1960',
  '2025-06-01,2640,3960,1790,1590,492,2010',
  '2025-07-01,2600,3890,1810,1570,498,1990',
  '2025-08-01,2710,4020,1840,1630,505,2080',
  '2025-09-01,2760,4080,1860,1660,512,2130',
  '2025-10-01,2810,4050,1890,1640,518,2170',
  '2025-11-01,2870,4140,1920,1690,526,2220',
  '2025-12-01,2920,4190,1950,1720,534,2280',
].join('\n');

function detectCsvSchema(csvText) {
  const lines = String(csvText || '').trim().split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 3) return { type: 'unknown', headers: [] };
  const sep = (lines[0].match(/\t/g)?.length || 0) > (lines[0].match(/,/g)?.length || 0) ? '\t' : ',';
  const headers = lines[0].split(sep).map((h) => h.replace(/^["']|["']$/g, '').trim());
  const lower = headers.map((h) => h.toLowerCase());
  const hasDateCol = lower.some((h) => ['date', 'timestamp', 'time', 'day', 'period', 'month'].includes(h));
  const targetNames = ['default', 'is_default', 'defaulted', 'bad_loan', 'charged_off', 'loan_status', 'target', 'label', 'status', 'y'];
  const hasTargetName = lower.some((h) => targetNames.includes(h));
  const rows = lines.slice(1).map((l) => l.split(sep).map((v) => v.replace(/^["']|["']$/g, '').trim()));
  const lastIdx = headers.length - 1;
  const lastUniq = new Set(rows.map((r) => (r[lastIdx] || '').toLowerCase()).filter(Boolean));
  const lastIsBinary = lastUniq.size === 2;
  if (hasTargetName || (!hasDateCol && lastIsBinary)) return { type: 'borrower_default', headers };
  if (hasDateCol && headers.length >= 3) return { type: 'price_series', headers };
  const numericCols = headers.filter((_, j) => {
    const vals = rows.map((r) => Number(String(r[j] || '').replace(/[$,%\s]/g, '')));
    return vals.filter((v) => Number.isFinite(v) && v > 0).length / Math.max(1, rows.length) >= 0.7;
  });
  if (numericCols.length >= 2 && !lastIsBinary) return { type: 'price_series', headers };
  return { type: 'unknown', headers };
}

export default function TrackBMarketsTab({ session, onReportData }) {
  const navigate = useNavigate();
  const [moduleId, setModuleId] = useState('classic');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingCsvRoute, setPendingCsvRoute] = useState(null);
  const [lastRunInfo, setLastRunInfo] = useState({});
  const autoSyncedRef = useRef({});

  // #6 Portfolio state (Strict single-source-of-truth dataset switching)
  const [activeSolverCard, setActiveSolverCard] = useState('qaoa');
  const [rawUploadState, setRawUploadState] = useState(null);
  const [pfDatasetSource, setPfDatasetSource] = useState(() => {
    const uni = FINANCE_PRESETS.universes.sp500;
    return {
      type: 'preset',
      id: 'sp500',
      name: uni.name,
      fileName: null,
      hash: shortHash(uni),
      rowCount: null,
      dateRange: null,
      assets: uni.assets,
    };
  });
  const [pfParams, setPfParams] = useState({
    dataset_key: 'sp500',
    risk_factor: 0.5,
    budget: 3,
    penalty_alpha: 2.0,
    sector_cap: 2,
    esg_min: 60,
    tx_cost: 0.005,
    solver: 'qaoa',
    qaoa_reps: 2,
    warm_start: true,
    init_strategy: 'warm_start',
    optimizer: 'COBYLA',
    rebalance_periods: 4,
    shots: 0,
    shrinkage: 0.25,
    w_max: 0.6,
    num_clusters: 2,
    custom_csv: null,
    missing_strategy: 'ffill',
    selected_assets: null,
    custom_dataset_name: null,
  });
  const [pfData, setPfData] = useState(() => ({
    ...FINANCE_PRESETS.verified_benchmarks.portfolio_sp500,
    browser_fallback: true,
    backend_mode: 'BROWSER FALLBACK (OFFLINE)',
  }));

  // #7 Derivatives state
  const [dvParams, setDvParams] = useState({
    instrument: 'european_call',
    spot: 2.0,
    strike: 1.896,
    strike_high: 2.584,
    barrier: 2.5,
    vol: 0.4,
    r: 0.05,
    maturity: 40 / 365,
    corr_rho: 0.35,
    num_qubits: 3,
    shots_per_power: 100,
    bernoulli_p: 0.2,
  });
  const [dvData, setDvData] = useState(() => ({
    ...FINANCE_PRESETS.verified_benchmarks.derivatives_call,
    browser_fallback: true,
    backend_mode: 'BROWSER FALLBACK (OFFLINE)',
  }));

  // #8 Risk state
  const [rkParams, setRkParams] = useState({
    scenario_id: '2020_covid',
    dataset_key: 'global',
    confidence: 0.99,
    portfolio_value: 1000000,
    horizon_days: 10,
    custom_csv: null,
  });
  const [rkData, setRkData] = useState(() => ({
    ...FINANCE_PRESETS.verified_benchmarks.risk_covid,
    browser_fallback: true,
    backend_mode: 'BROWSER FALLBACK (OFFLINE)',
  }));

  // #9 Credit state
  const [crParams, setCrParams] = useState({
    threshold: 0.5,
    p_zeros: [0.15, 0.25],
    rhos: [0.1, 0.05],
    lgd: [1, 2],
    alpha: 0.05,
    capital_cap: 10.5,
    el_budget: 0.65,
    custom_csv: null,
  });
  const [riskUploadMeta, setRiskUploadMeta] = useState(null);
  const [creditUploadMeta, setCreditUploadMeta] = useState(null);
  const [crData, setCrData] = useState(() => ({
    ...FINANCE_PRESETS.verified_benchmarks.credit_default,
    browser_fallback: true,
    backend_mode: 'BROWSER FALLBACK (OFFLINE)',
  }));

  // #10 Fraud / AML state (with PennyLane HDF5 benchmark switcher)
  const [frParams, setFrParams] = useState({ threshold: 0.5, dataset_source: 'aml_synthetic' });
  const [frData, setFrData] = useState(() => runFraudAmlInBrowser());

  // #11 Algorithmic Trading & Optimal Execution state
  const [exParams, setExParams] = useState({ total_shares: 100, risk_aversion: 0.08, temp_impact: 0.04, perm_impact: 0.015, volatility: 0.25, qaoa_reps: 2, init_strategy: 'linear_ramp', optimizer: 'COBYLA', shots: 0 });
  const [exData, setExData] = useState(() => runAlgoExecutionInBrowser());

  // #12 Forecasting & Market Regime Detection state
  const [fcParams, setFcParams] = useState({ k_features: 3, redundancy_w: 0.5 });
  const [fcData, setFcData] = useState(() => runForecastingRegimesInBrowser());

  // Report current module snapshot up to GuidedLabDrawer
  useEffect(() => {
    if (!onReportData) return;
    if (moduleId === 'portfolio') onReportData({ module: 'portfolio', data: pfData });
    else if (moduleId === 'derivatives') onReportData({ module: 'derivatives', data: dvData });
    else if (moduleId === 'risk') onReportData({ module: 'risk', data: rkData });
    else if (moduleId === 'credit') onReportData({ module: 'credit', data: crData });
    else if (moduleId === 'fraud') onReportData({ module: 'fraud', data: frData });
    else if (moduleId === 'execution') onReportData({ module: 'execution', data: exData });
    else if (moduleId === 'forecasting') onReportData({ module: 'forecasting', data: fcData });
    else onReportData({ module: 'classic', data: { note: 'Classic Qiskit Finance Studio' } });
  }, [moduleId, pfData, dvData, rkData, crData, frData, exData, fcData, onReportData]);

  const execute = async (fn, fallbackFn, setter, args, key = moduleId) => {
    setBusy(true);
    setErrorMsg('');
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const payload = key === 'portfolio' && args ? { ...args, warm_start: args.init_strategy === 'warm_start' } : args;
    try {
      const res = await fn(payload);
      setter(res);
      if (res?.api_notice) setErrorMsg(`Backend notice (used offline parser): ${res.api_notice}`);
      const ms = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
      const ts = new Date().toLocaleTimeString();
      setLastRunInfo((prev) => ({ ...prev, [key]: { ts, ms, fallback: Boolean(res?.browser_fallback) } }));
      return res;
    } catch (err) {
      setErrorMsg(String(err?.message || err));
      // Do not silently revert to synthetic benchmark when a custom CSV fails validation
      if (!payload?.custom_csv) {
        try {
          const fb = fallbackFn(payload);
          setter(fb);
          const ms = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
          const ts = new Date().toLocaleTimeString();
          setLastRunInfo((prev) => ({ ...prev, [key]: { ts, ms, fallback: true } }));
          return fb;
        } catch { /* keep previous data */ }
      }
      return null;
    } finally {
      setBusy(false);
    }
  };

  // Auto-sync live FastAPI scientific backend once per visited module (silent offline fallback on Netlify)
  useEffect(() => {
    if (moduleId === 'classic' || autoSyncedRef.current[moduleId]) return;
    autoSyncedRef.current[moduleId] = true;
    const sync = async () => {
      try {
        let res = null;
        if (moduleId === 'portfolio' && !pfParams.custom_csv) res = await runPortfolioLab({ ...pfParams, warm_start: pfParams.init_strategy === 'warm_start' });
        else if (moduleId === 'derivatives') res = await runDerivativesLab(dvParams);
        else if (moduleId === 'risk' && !rkParams.custom_csv) res = await runRiskLab(rkParams);
        else if (moduleId === 'credit' && !crParams.custom_csv) res = await runCreditLab(crParams);
        else if (moduleId === 'fraud') res = await runFraudAmlLab(frParams);
        else if (moduleId === 'execution') res = await runAlgoExecutionLab(exParams);
        else if (moduleId === 'forecasting') res = await runForecastingRegimesLab(fcParams);
        if (!res || res.browser_fallback) return;
        if (moduleId === 'portfolio') setPfData(res);
        else if (moduleId === 'derivatives') setDvData(res);
        else if (moduleId === 'risk') setRkData(res);
        else if (moduleId === 'credit') setCrData(res);
        else if (moduleId === 'fraud') setFrData(res);
        else if (moduleId === 'execution') setExData(res);
        else if (moduleId === 'forecasting') setFcData(res);
        setLastRunInfo((prev) => ({ ...prev, [moduleId]: { ts: new Date().toLocaleTimeString(), ms: 0, fallback: false } }));
      } catch { /* stay on offline fallback */ }
    };
    sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleId]);

  const renderRunMeta = (key) => {
    if (busy) return <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.68rem', color: '#1d4ed8' }}><span className="lab-spinner" /> Running…</span>;
    const info = lastRunInfo[key];
    if (!info) return null;
    return (
      <span style={{ fontSize: '0.66rem', fontFamily: 'var(--lab-font-mono)', color: info.fallback ? '#b45309' : '#047857', padding: '3px 8px', borderRadius: '10px', background: info.fallback ? 'rgba(245,158,11,0.12)' : 'rgba(16,185,129,0.12)', border: info.fallback ? '1px solid rgba(245,158,11,0.35)' : '1px solid rgba(16,185,129,0.35)' }}>
        ✓ Updated {info.ts} · {info.ms} ms · {info.fallback ? 'OFFLINE JS' : 'FASTAPI'}
      </span>
    );
  };

  const handleOpenComposer = (qasm) => {
    if (!qasm) return;
    try {
      const circuitObj = qasmToCircuit(qasm);
      useCircuitStore.getState().loadCircuit(circuitObj);
      navigate('/composer');
    } catch {
      navigate('/composer');
    }
  };

  const applyParsedCustomPortfolio = (text, fileName, missingStrat = 'ffill', keepAssetIds = null) => {
    const parsed = parseCustomPortfolioFile(text, fileName, { missingStrategy: missingStrat, maxQubits: 6 });
    const chosenIds = (Array.isArray(keepAssetIds) && keepAssetIds.length >= 2)
      ? keepAssetIds.filter((id) => parsed.assets.some((a) => a.id === id)).slice(0, 6)
      : parsed.suggestedIndices.map((idx) => parsed.assets[idx].id);
    const slicedCsv = parsed.assets.length > 6 ? sliceCustomCsvColumns(parsed, chosenIds) : parsed.rawCsv;
    const nextBudget = Math.max(1, Math.min(pfParams.budget, chosenIds.length));
    const next = {
      ...pfParams,
      budget: nextBudget,
      custom_csv: slicedCsv,
      missing_strategy: missingStrat,
      selected_assets: chosenIds,
      custom_dataset_name: parsed.fileName,
    };
    setRawUploadState({ text, fileName });
    setPfDatasetSource(parsed);
    setPfParams(next);
    setErrorMsg('');
    execute(runPortfolioLab, runPortfolioInBrowser, setPfData, next, 'portfolio');
  };

  const resetPortfolioToPreset = (presetKey = pfParams.dataset_key || 'sp500') => {
    const uni = FINANCE_PRESETS.universes[presetKey] || FINANCE_PRESETS.universes.sp500;
    const maxB = presetKey === 'qiskit_4q' ? 4 : Math.min(6, uni.assets.length);
    const next = {
      ...pfParams,
      dataset_key: presetKey,
      budget: Math.min(3, maxB),
      custom_csv: null,
      selected_assets: null,
      custom_dataset_name: null,
    };
    setRawUploadState(null);
    setPfDatasetSource({
      type: 'preset',
      id: presetKey,
      name: uni.name,
      fileName: null,
      hash: shortHash(uni),
      rowCount: null,
      dateRange: null,
      assets: uni.assets,
    });
    setPfParams(next);
    setErrorMsg('');
    execute(runPortfolioLab, runPortfolioInBrowser, setPfData, next, 'portfolio');
  };

  const handleCsvUpload = (file, target) => {
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) {
      setErrorMsg('Binary Excel (.xlsx/.xls) files should be saved as CSV/TSV or uploaded via the FastAPI backend ingestion drawer.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const text = String(reader.result || '');
      const schema = detectCsvSchema(text);
      setPendingCsvRoute(null);
      setErrorMsg('');
      if (target === 'portfolio') {
        if (schema.type === 'borrower_default') {
          setPendingCsvRoute({ fileName: file.name, text, bytes: file.size, detectedType: 'borrower_default', attemptedTarget: 'portfolio' });
          return;
        }
        try {
          applyParsedCustomPortfolio(text, file.name, pfParams.missing_strategy || 'ffill', null);
        } catch (err) {
          setErrorMsg(String(err?.message || err));
        }
      } else if (target === 'risk') {
        if (schema.type === 'borrower_default') {
          setPendingCsvRoute({ fileName: file.name, text, bytes: file.size, detectedType: 'borrower_default', attemptedTarget: 'risk' });
          return;
        }
        const next = { ...rkParams, custom_csv: text };
        const res = await execute(runRiskLab, runRiskInBrowser, setRkData, next, 'risk');
        if (res && res.data_provenance === 'USER UPLOADED CSV') {
          setRkParams(next);
          setRiskUploadMeta({ fileName: file.name, hash: shortHash(text), bytes: file.size });
        }
      } else {
        if (schema.type === 'price_series') {
          setPendingCsvRoute({ fileName: file.name, text, bytes: file.size, detectedType: 'price_series', attemptedTarget: 'credit' });
          return;
        }
        const next = { ...crParams, custom_csv: text, p_zeros: null };
        const res = await execute(runCreditLab, runCreditInBrowser, setCrData, next, 'credit');
        if (res && res.scoring_data_provenance === 'USER UPLOADED CSV') {
          setCrParams(next);
          setCreditUploadMeta({ fileName: file.name, hash: shortHash(text), bytes: file.size });
        }
      }
    };
    reader.readAsText(file);
  };

  const routeUploadedCsv = async (dest) => {
    if (!pendingCsvRoute) return;
    const { fileName, text, bytes } = pendingCsvRoute;
    setPendingCsvRoute(null);
    setErrorMsg('');
    setModuleId(dest);
    autoSyncedRef.current[dest] = true;
    if (dest === 'portfolio') {
      try {
        applyParsedCustomPortfolio(text, fileName, pfParams.missing_strategy || 'ffill', null);
      } catch (err) {
        setErrorMsg(String(err?.message || err));
      }
    } else if (dest === 'risk') {
      const next = { ...rkParams, custom_csv: text };
      const res = await execute(runRiskLab, runRiskInBrowser, setRkData, next, 'risk');
      if (res && res.data_provenance === 'USER UPLOADED CSV') {
        setRkParams(next);
        setRiskUploadMeta({ fileName, hash: shortHash(text), bytes });
      }
    } else if (dest === 'credit') {
      const next = { ...crParams, custom_csv: text, p_zeros: null };
      const res = await execute(runCreditLab, runCreditInBrowser, setCrData, next, 'credit');
      if (res && res.scoring_data_provenance === 'USER UPLOADED CSV') {
        setCrParams(next);
        setCreditUploadMeta({ fileName, hash: shortHash(text), bytes });
      }
    }
  };

  const activeData =
    moduleId === 'portfolio' ? pfData
      : moduleId === 'derivatives' ? dvData
        : moduleId === 'risk' ? rkData
          : moduleId === 'credit' ? crData
            : moduleId === 'fraud' ? frData
              : moduleId === 'execution' ? exData
                : moduleId === 'forecasting' ? fcData
                  : { browser_fallback: true, backend_mode: 'BROWSER FALLBACK (OFFLINE)', module: 'classic_qiskit_finance' };
  const activeQasm = moduleId === 'portfolio' ? pfData.qasm : moduleId === 'derivatives' ? dvData.qasm : moduleId === 'credit' ? crData.gci_credit_risk?.qasm : moduleId === 'execution' ? exData.qasm : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>
      {/* Sub-module bar */}
      <div className="fin-ide-modulebar">
        <div className="fin-ide-moduletabs" role="tablist" aria-label="Track B Modules">
          {TRACK_B_MODULES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={moduleId === m.id}
              className={`fin-ide-moduletab ${moduleId === m.id ? 'active' : ''}`}
              onClick={() => setModuleId(m.id)}
            >
              <span className="fin-ide-moduletab-title">{m.num} {m.label}</span>
              <span className="fin-ide-moduletab-sub">{m.sub}</span>
            </button>
          ))}
        </div>
        <div className="fin-ide-module-actions">
          <BackendBadge fallback={activeData?.browser_fallback} />
          <button
            type="button"
            className="lab-btn lab-btn-secondary"
            style={{ fontSize: '0.64rem', padding: '4px 9px' }}
            onClick={() => downloadFile(`finance_${moduleId}_report.json`, JSON.stringify(activeData, null, 2), 'application/json')}
          >
            Export JSON
          </button>
          {activeQasm && (
            <button
              type="button"
              className="lab-btn lab-btn-secondary"
              style={{ fontSize: '0.64rem', padding: '4px 9px' }}
              onClick={() => handleOpenComposer(activeQasm)}
            >
              Open QASM in Composer
            </button>
          )}
        </div>
      </div>
      {pendingCsvRoute && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '10px 14px', borderRadius: '5px', background: '#eff6ff', border: '1px solid #93c5fd', borderLeft: '3px solid #1d4ed8', fontSize: '0.68rem', color: '#0f172a' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
            <div>
              <strong>{pendingCsvRoute.fileName}</strong> looks like a{' '}
              <strong>{pendingCsvRoute.detectedType === 'price_series' ? 'stock-price time-series CSV' : 'borrower-default classification CSV'}</strong>, not a{' '}
              {pendingCsvRoute.attemptedTarget === 'credit' ? 'borrower-default CSV (needs binary 0/1 target column such as default)' : 'stock-price CSV (needs Date + asset price columns)'}.
            </div>
            <div style={{ fontSize: '0.62rem', color: '#475569' }}>
              {pendingCsvRoute.detectedType === 'price_series'
                ? 'Open this file directly in #6 Portfolio Optimization or #8 VaR/CVaR Risk Stress — or download a sample borrower CSV to test #9 Credit Scoring.'
                : 'Open this file directly in #9 Credit Scoring — or download a sample stock-price CSV.'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            {pendingCsvRoute.detectedType === 'price_series' ? (
              <>
                <button type="button" className="lab-btn lab-btn-primary" style={{ fontSize: '0.63rem', padding: '4px 10px' }} onClick={() => routeUploadedCsv('portfolio')}>
                  → Use in #6 Portfolio
                </button>
                <button type="button" className="lab-btn lab-btn-secondary" style={{ fontSize: '0.63rem', padding: '4px 10px' }} onClick={() => routeUploadedCsv('risk')}>
                  → Use in #8 Risk (VaR/CVaR)
                </button>
                <button type="button" className="lab-btn lab-btn-secondary" style={{ fontSize: '0.63rem', padding: '4px 10px' }} onClick={() => downloadFile('sample_borrowers.csv', SAMPLE_BORROWER_CSV, 'text/csv')}>
                  Download Sample Borrower CSV
                </button>
              </>
            ) : (
              <>
                <button type="button" className="lab-btn lab-btn-primary" style={{ fontSize: '0.63rem', padding: '4px 10px' }} onClick={() => routeUploadedCsv('credit')}>
                  → Use in #9 Credit Scoring
                </button>
                <button type="button" className="lab-btn lab-btn-secondary" style={{ fontSize: '0.63rem', padding: '4px 10px' }} onClick={() => downloadFile('sample_prices.csv', SAMPLE_PRICES_CSV, 'text/csv')}>
                  Download Sample Price CSV
                </button>
              </>
            )}
            <button type="button" className="lab-btn lab-btn-secondary" style={{ fontSize: '0.62rem', padding: '4px 8px' }} onClick={() => setPendingCsvRoute(null)}>
              Dismiss
            </button>
          </div>
        </div>
      )}
      {errorMsg && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', padding: '7px 12px', borderRadius: '5px', background: '#fffbeb', border: '1px solid #fcd34d', fontSize: '0.68rem', color: '#b45309' }}>
          <span>Notice: {errorMsg}</span>
          <button type="button" style={{ background: 'none', border: 'none', color: '#b45309', fontWeight: 700, cursor: 'pointer', padding: '0 4px' }} onClick={() => setErrorMsg('')}>×</button>
        </div>
      )}

      {/* ──────────────────── PRESERVED CLASSIC QISKIT FINANCE STUDIO ──────────────────── */}
      {moduleId === 'classic' && <ClassicQiskitFinanceView session={session} embedded />}

      {/* ──────────────────── MODULE #6: PORTFOLIO & DIVERSIFICATION ──────────────────── */}
      {moduleId === 'portfolio' && (
        <div className="fin-mod-grid">
          <aside className="fin-mod-sidebar">
            <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
              <span className="lab-card-title">#6 Portfolio &amp; Diversification</span>
              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', alignItems: 'center', maxWidth: '100%', minWidth: 0 }}>
                <DiversificationTooltip />
                <ProvenanceBadge label={pfDatasetSource.type === 'custom' ? `USER FILE: ${pfDatasetSource.fileName}` : pfData.data_provenance} />
              </div>
            </div>
            <div style={{ fontSize: '0.63rem', color: '#475569' }}>Qiskit 01/02 + portfolio_optimization_101</div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                Universe
                <select
                  className="lab-select"
                  value={pfDatasetSource.type === 'custom' ? '__custom__' : pfParams.dataset_key}
                  onChange={(e) => {
                    const dk = e.target.value;
                    if (dk === '__custom__') return;
                    resetPortfolioToPreset(dk);
                  }}
                >
                  {pfDatasetSource.type === 'custom' && (
                    <option value="__custom__">Custom: {pfDatasetSource.fileName} ({pfDatasetSource.assets.length} assets)</option>
                  )}
                  {Object.values(FINANCE_PRESETS.universes).map((u) => (
                    <option key={u.id} value={u.id}>{u.name} ({u.assets.length} assets)</option>
                  ))}
                </select>
              </label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                Quantum Solver
                <select className="lab-select" value={pfParams.solver} onChange={(e) => setPfParams({ ...pfParams, solver: e.target.value })}>
                  <option value="qaoa">QAOA (Ising Cost/Mixer)</option>
                  <option value="vqe">SamplingVQE (TwoLocal Ry-CZ)</option>
                </select>
              </label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Budget B</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{pfParams.budget}</strong></span>
                <input className="lab-slider" type="range" min="1" max={pfParams.dataset_key === 'qiskit_4q' ? 4 : 5} step="1" value={Math.min(pfParams.budget, pfParams.dataset_key === 'qiskit_4q' ? 4 : 5)} onChange={(e) => setPfParams({ ...pfParams, budget: Number(e.target.value) })} style={{ width: '100%' }} />
              </label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Risk Factor q</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{pfParams.risk_factor.toFixed(2)}</strong></span>
                <input className="lab-slider" type="range" min="0.1" max="2.5" step="0.1" value={pfParams.risk_factor} onChange={(e) => setPfParams({ ...pfParams, risk_factor: Number(e.target.value) })} style={{ width: '100%' }} />
              </label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Penalty α</span><strong style={{ color: '#b45309', fontFamily: 'var(--lab-font-mono)' }}>{pfParams.penalty_alpha.toFixed(1)}</strong></span>
                <input className="lab-slider" type="range" min="0.5" max="8.0" step="0.5" value={pfParams.penalty_alpha} onChange={(e) => setPfParams({ ...pfParams, penalty_alpha: Number(e.target.value) })} style={{ width: '100%' }} />
              </label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Sector Cap</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{pfParams.sector_cap}</strong></span>
                <input className="lab-slider" type="range" min="1" max="4" step="1" value={pfParams.sector_cap} onChange={(e) => setPfParams({ ...pfParams, sector_cap: Number(e.target.value) })} style={{ width: '100%' }} />
              </label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>ESG Floor</span><strong style={{ color: '#047857', fontFamily: 'var(--lab-font-mono)' }}>{pfParams.esg_min}</strong></span>
                <input className="lab-slider" type="range" min="0" max="80" step="5" value={pfParams.esg_min} onChange={(e) => setPfParams({ ...pfParams, esg_min: Number(e.target.value) })} style={{ width: '100%' }} />
              </label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Tx Cost</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{(pfParams.tx_cost * 100).toFixed(1)}%</strong></span>
                <input className="lab-slider" type="range" min="0" max="0.03" step="0.002" value={pfParams.tx_cost} onChange={(e) => setPfParams({ ...pfParams, tx_cost: Number(e.target.value) })} style={{ width: '100%' }} />
              </label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Rebalance Periods</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{pfParams.rebalance_periods}</strong></span>
                <input className="lab-slider" type="range" min="2" max="5" step="1" value={pfParams.rebalance_periods} onChange={(e) => setPfParams({ ...pfParams, rebalance_periods: Number(e.target.value) })} style={{ width: '100%' }} />
              </label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Shrinkage δ</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{pfParams.shrinkage.toFixed(2)}</strong></span>
                <input className="lab-slider" type="range" min="0" max="1" step="0.05" value={pfParams.shrinkage} onChange={(e) => setPfParams({ ...pfParams, shrinkage: Number(e.target.value) })} style={{ width: '100%' }} />
              </label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Clusters q (Div)</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{pfParams.num_clusters}</strong></span>
                <input className="lab-slider" type="range" min="1" max="4" step="1" value={pfParams.num_clusters} onChange={(e) => setPfParams({ ...pfParams, num_clusters: Number(e.target.value) })} style={{ width: '100%' }} />
              </label>
            </div>
            <QaoaControlsBar value={pfParams} onChange={setPfParams} allowWarmStart />

            <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
              <button type="button" className="lab-btn lab-btn-primary" style={{ width: '100%' }} disabled={busy} onClick={() => execute(runPortfolioLab, runPortfolioInBrowser, setPfData, pfParams, 'portfolio')}>
                {busy ? 'Solving…' : 'Run Portfolio Optimization'}
              </button>
              <div style={{ display: 'flex', gap: '6px' }}>
                <label className="lab-btn lab-btn-secondary" style={{ flex: 1, fontSize: '0.65rem', cursor: 'pointer' }}>
                  Upload CSV/JSON
                  <input type="file" accept=".csv,.tsv,.json,.txt,.xlsx,.xls" hidden onChange={(e) => { handleCsvUpload(e.target.files?.[0], 'portfolio'); e.target.value = ''; }} />
                </label>
                <button
                  type="button"
                  className="lab-btn lab-btn-secondary"
                  style={{ flex: 1, fontSize: '0.65rem' }}
                  onClick={() => {
                    const dsTag = pfDatasetSource.type === 'custom' ? pfDatasetSource.name.replace(/[^a-zA-Z0-9_-]/g, '_') : pfParams.dataset_key;
                    const rows = [
                      `# dataset,${pfDatasetSource.fileName || pfData.dataset_name}`,
                      'name,expected_return,volatility,sharpe,provenance',
                      ...pfData.classical_baselines.map((b) => `${b.name},${b.expected_return},${b.volatility},${b.sharpe},${b.provenance}`),
                    ];
                    downloadFile(`portfolio_${dsTag}_baselines.csv`, rows.join('\n'), 'text/csv');
                  }}
                >
                  Export CSV
                </button>
              </div>
              {renderRunMeta('portfolio')}
            </div>
          </aside>

          <div className="fin-mod-canvas">
          <SolverProvenanceBanner
            title={`Module #6 · Portfolio Optimization Provenance (${pfData.quantum_solution?.selected?.join(' · ') || 'Universe'})`}
            data={pfData}
            params={pfParams}
            activeDataset={pfDatasetSource}
            solverTypeOverride={activeSolverCard === 'classical' ? 'CLASSICAL' : undefined}
            lastRunInfo={lastRunInfo.portfolio}
          />
          <ActiveDatasetCard
            source={pfDatasetSource}
            maxQubits={6}
            selectedAssetIds={pfParams.selected_assets || []}
            onResetToPreset={() => resetPortfolioToPreset(pfParams.dataset_key)}
            onChangeMissingStrategy={(strat) => {
              if (rawUploadState) {
                try {
                  applyParsedCustomPortfolio(rawUploadState.text, rawUploadState.fileName, strat, pfParams.selected_assets);
                } catch (err) {
                  setErrorMsg(String(err?.message || err));
                }
              }
            }}
            onToggleQaoaAsset={(id) => {
              if (!rawUploadState) return;
              const cur = pfParams.selected_assets || [];
              let nextIds;
              if (cur.includes(id)) {
                if (cur.length <= 2) return;
                nextIds = cur.filter((x) => x !== id);
              } else {
                if (cur.length >= 6) return;
                nextIds = [...cur, id];
              }
              try {
                applyParsedCustomPortfolio(rawUploadState.text, rawUploadState.fileName, pfParams.missing_strategy || 'ffill', nextIds);
              } catch (err) {
                setErrorMsg(String(err?.message || err));
              }
            }}
          />
          <PortfolioPolishPanels
            pfData={pfData}
            activeSolverCard={activeSolverCard}
            onSelectSolverCard={(id) => {
              setActiveSolverCard(id);
              if (id === 'qubo') setPfParams((prev) => ({ ...prev, solver: 'vqe' }));
              else if (id === 'qaoa') setPfParams((prev) => ({ ...prev, solver: 'qaoa' }));
            }}
          />

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Quantum Best Selection" value={pfData.quantum_solution.selected.join(', ') || 'None'} subtext={pfData.solver_label} highlight="cyan" />
            <MetricKpiCard label="Feasible Probability" value={`${(pfData.feasible_probability * 100).toFixed(1)}%`} subtext={`${pfData.feasible_states_count} feasible bitstrings`} highlight={pfData.feasible_probability >= 0.4 ? 'emerald' : 'amber'} />
            <MetricKpiCard label="Optimality Gap" value={pfData.optimality_gap.toFixed(4)} subtext={`Exact best: ${pfData.exact_reference.selected.join(', ')}`} highlight={Math.abs(pfData.optimality_gap) < 0.02 ? 'emerald' : 'amber'} />
            <MetricKpiCard label="Ledoit-Wolf δ / Sharpe" value={`${pfData.constraints.ledoit_wolf_delta} / ${pfData.quantum_solution.sharpe}`} subtext={`Avg ESG ${pfData.quantum_solution.avg_esg} · Turn ${pfData.quantum_solution.turnover_units}`} highlight="emerald" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1rem' }}>
            <MultiLineChart
              title="Markowitz Efficient Frontier (Sample vs. Shrunk Σ)"
              badge="CLASSICAL"
              xLabel="Annualized Volatility σ"
              yLabel="Annualized Return μ"
              series={[
                { label: 'Sample Cov QP', color: '#0284c7', points: pfData.efficient_frontier.sample.map((p) => ({ x: p.vol, y: p.ret })), dots: true },
                { label: `Shrunk Cov (δ=${pfData.constraints.shrinkage})`, color: '#047857', dashed: true, points: pfData.efficient_frontier.shrunk.map((p) => ({ x: p.vol, y: p.ret })) },
              ]}
            />
            <MultiLineChart
              title="Rolling Out-of-Sample Cumulative Wealth (Student-t Fat Tails)"
              badge="CLASSICAL · portfolio_optimization_101"
              xLabel="OOS Trading Day"
              yLabel="Growth of $1"
              series={Object.entries(pfData.backtest.wealth_curves).map(([name, pts], i) => ({
                label: name,
                color: SERIES_COLORS[i % SERIES_COLORS.length],
                points: pts.map((p) => ({ x: p.day, y: p.wealth })),
                width: name.includes('1/N') ? 2.4 : 1.7,
              }))}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
                <span className="lab-card-title">Fair Classical Baselines &amp; Stability</span>
                <ProvenanceBadge label="CLASSICAL" />
              </div>
              <table className="lab-table">
                <thead>
                  <tr><th>Strategy</th><th>Return</th><th>Vol</th><th>Sharpe</th></tr>
                </thead>
                <tbody>
                  {pfData.classical_baselines.map((b) => (
                    <tr key={b.name}>
                      <td>{b.name}<div style={{ fontSize: '0.58rem', color: '#64748b' }}>{b.note}</div></td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{(b.expected_return * 100).toFixed(1)}%</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{(b.volatility * 100).toFixed(1)}%</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', color: '#047857', fontWeight: 700 }}>{b.sharpe}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ marginTop: '8px', fontSize: '0.67rem', color: '#475569', background: 'var(--lab-bg-subpanel)', padding: '7px 9px', borderRadius: '4px' }}>
                Perturbation Weight Dispersion (±{(pfData.stability.rel_noise * 100).toFixed(0)}%·σ noise, {pfData.stability.trials} trials): Max-Sharpe <strong>{pfData.stability.dispersion_max_sharpe}</strong> vs. Ledoit-Wolf <strong>{pfData.stability.dispersion_ledoit_wolf_ms}</strong> vs. Robust MV <strong>{pfData.stability.dispersion_robust_mv}</strong> vs. 1/N <strong>0.0000</strong>.
              </div>
            </div>

            <div className="lab-card">
              <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
                <span className="lab-card-title">Top Quantum Candidate Bitstrings</span>
                <ProvenanceBadge label={pfData.quantum_provenance} />
              </div>
              <table className="lab-table">
                <thead>
                  <tr><th>Selection</th><th>Prob</th><th>Obj</th><th>ESG</th><th>Feas</th></tr>
                </thead>
                <tbody>
                  {pfData.top_candidates.map((c) => (
                    <tr key={c.bitstring}>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', fontSize: '0.66rem' }}>{c.selected.join(', ') || '∅'}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', color: '#1d4ed8' }}>{(c.probability * 100).toFixed(1)}%</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{c.objective_full.toFixed(3)}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{c.avg_esg}</td>
                      <td style={{ color: c.feasible ? '#047857' : '#b91c1c', fontWeight: 700 }}>{c.feasible ? 'YES' : 'NO'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1rem' }}>
            <ClusterGraphSvg
              title={`Diversification Graph (02) · Cost = ${pfData.diversification.objective_similarity_score}`}
              subtitle={`Selected Representatives: ${pfData.diversification.selected_representatives.join(', ')}`}
              badge={`CLASSICAL · ${pfData.diversification.qubo_binary_vars} QUBO vars (${pfData.diversification.feasible_combinations} feasible)`}
              nodes={pfData.diversification.nodes}
              edges={pfData.diversification.edges}
            />
            {(() => {
              const ids = pfData.assets.map((a) => a.id);
              const covM = pfData.cov_matrix || (() => {
                const sim = pfData.diversification.similarity_matrix || [];
                const vols = pfData.assets.map((a) => a.vol || 0.2);
                return ids.map((_, i) => ids.map((__, j) => {
                  const corr = i === j ? 1 : (2 * ((sim[i]?.[j] ?? 0.5)) - 1);
                  return Number((corr * vols[i] * vols[j]).toFixed(5));
                }));
              })();
              return (
                <MatrixHeatmap
                  title="Annualized Covariance Matrix Σ (qiskit-finance 01)"
                  subtitle="Hover any cell for exact pairwise covariance σᵢⱼ"
                  badge="CLASSICAL · VIRIDIS"
                  matrix={covM}
                  rowLabels={ids}
                  colLabels={ids}
                  colormap="viridis"
                  decimals={3}
                />
              );
            })()}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
                <span className="lab-card-title">OOS Rolling Backtest Summary</span>
                <ProvenanceBadge label="CLASSICAL" />
              </div>
              <table className="lab-table">
                <thead>
                  <tr><th>Strategy</th><th>Ann Ret</th><th>Sharpe</th><th>Max DD</th><th>Turnover</th></tr>
                </thead>
                <tbody>
                  {Object.entries(pfData.backtest.summary).map(([name, m]) => (
                    <tr key={name}>
                      <td>{name}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{(m.ann_return * 100).toFixed(1)}%</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', color: '#047857' }}>{m.sharpe}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', color: '#b91c1c' }}>{(m.max_drawdown * 100).toFixed(1)}%</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{m.avg_turnover.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pfData.qaoa?.convergence_trace?.length > 1 ? (
              <MultiLineChart
                title="Variational Optimizer Convergence Trace"
                subtitle={`${pfData.solver_label}`}
                badge={pfData.quantum_provenance}
                xLabel="Iteration"
                yLabel="Cost ⟨H_C⟩"
                areaFill
                series={[{ label: 'Energy E(θ)', color: '#1d4ed8', dots: true, points: pfData.qaoa.convergence_trace.map((pt, i) => ({ x: pt.iter ?? i + 1, y: pt.energy ?? pt.cost ?? pt })) }]}
              />
            ) : (
              <MatrixHeatmap
                title="Diversification Similarity Matrix (02)"
                subtitle="ρ_ij mapped to [0, 1] similarity weights"
                badge="CLASSICAL"
                matrix={pfData.diversification.similarity_matrix}
                rowLabels={pfData.assets.map((a) => a.id)}
                colLabels={pfData.assets.map((a) => a.id)}
                colormap="cyan"
                decimals={2}
                fixedRange={[0, 1]}
              />
            )}
          </div>
          {pfData.qasm && (
            <QuantumCircuitSvg
              title={`Quantum Optimization Circuit (${pfData.solver_label})`}
              subtitle="Barrier-separated QAOA layer schematic & live Clifford OpenQASM 2.0 circuit (angles normalized to (−π, π])"
              badge={pfData.quantum_provenance}
              qasm={pfData.qasm}
              views={pfData.solver_label?.toLowerCase().includes('qaoa') ? buildQaoaLayerViews({ reps: pfData.qaoa?.reps, gammas: pfData.qubo_ising?.gammas, betas: pfData.qubo_ising?.betas }, pfData.assets.length) : []}
            />
          )}
          <QuboProblemInspector data={pfData} moduleId="portfolio" defaultOpen />
          {pfData.multi_period?.schedule?.length > 0 && (
            <div className="lab-card">
              <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
                <span className="lab-card-title">Multi-Period Dynamic Rebalancing (dwave-portfolio-optimization · Apache-2.0)</span>
                <ProvenanceBadge label={`Tx Cost Paid: $${pfData.multi_period.total_tx_cost} · QAOA $${pfData.multi_period.final_wealth_qaoa} vs 1/N $${pfData.multi_period.final_wealth_eq}`} />
              </div>
              <table className="lab-table">
                <thead><tr><th>Period</th><th>Selected Portfolio</th><th>Turnover</th><th>Tx Cost ($)</th><th>QAOA Wealth</th><th>1/N Wealth</th></tr></thead>
                <tbody>
                  {pfData.multi_period.schedule.map((row) => (
                    <tr key={row.period}>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', fontWeight: 700 }}>{row.period}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', fontSize: '0.65rem' }}>{row.selected.join(', ')}</td>
                      <td>{row.turnover_pct}%</td>
                      <td>${row.tx_cost_paid}</td>
                      <td style={{ color: '#1d4ed8', fontWeight: 700 }}>${row.wealth_qaoa}</td>
                      <td>${row.wealth_eq}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </div>
        </div>
      )}

      {/* ──────────────────── MODULE #7: DERIVATIVES & EXOTIC OPTIONS ──────────────────── */}
      {moduleId === 'derivatives' && (
        <div className="fin-mod-grid">
          <aside className="fin-mod-sidebar">
            <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
              <span className="lab-card-title">#7 Derivatives &amp; Exotics</span>
              <ProvenanceBadge label={dvData.quantum_provenance} />
            </div>
            <div style={{ fontSize: '0.63rem', color: '#475569' }}>Qiskit Finance 00, 03–08, 10</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '4px' }}>
              {INSTRUMENTS.map((ins) => (
                <button
                  key={ins.id}
                  type="button"
                  className={`lab-toggle-btn ${dvParams.instrument === ins.id ? 'active' : ''}`}
                  style={{ fontSize: '0.67rem', padding: '5px 8px', textAlign: 'left', border: `1px solid ${dvParams.instrument === ins.id ? 'rgba(34,211,238,0.45)' : 'rgba(255,255,255,0.08)'}` }}
                  onClick={() => {
                    const next = { ...dvParams, instrument: ins.id };
                    if (ins.id === 'european_put') next.strike = 2.126;
                    else if (ins.id === 'european_call') next.strike = 1.896;
                    else if (ins.id === 'bull_spread') { next.strike = 1.438; next.strike_high = 2.584; }
                    else if (ins.id === 'basket') next.strike = 3.5;
                    else if (ins.id === 'asian_barrier') { next.strike = 3.0; next.barrier = 2.5; }
                    setDvParams(next);
                    execute(runDerivativesLab, runDerivativesInBrowser, setDvData, next);
                  }}
                >
                  {ins.label}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Spot S₀</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{dvParams.spot}</strong></span><input className="lab-slider" type="range" min="1" max="5" step="0.1" value={dvParams.spot} onChange={(e) => setDvParams({ ...dvParams, spot: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Strike K</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{dvParams.strike}</strong></span><input className="lab-slider" type="range" min="1" max="5" step="0.05" value={dvParams.strike} onChange={(e) => setDvParams({ ...dvParams, strike: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Volatility σ</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{(dvParams.vol * 100).toFixed(0)}%</strong></span><input className="lab-slider" type="range" min="0.1" max="0.9" step="0.05" value={dvParams.vol} onChange={(e) => setDvParams({ ...dvParams, vol: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Rate r</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{(dvParams.r * 100).toFixed(1)}%</strong></span><input className="lab-slider" type="range" min="0" max="0.15" step="0.01" value={dvParams.r} onChange={(e) => setDvParams({ ...dvParams, r: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Corr ρ</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{dvParams.corr_rho.toFixed(2)}</strong></span><input className="lab-slider" type="range" min="-0.8" max="0.8" step="0.05" value={dvParams.corr_rho} onChange={(e) => setDvParams({ ...dvParams, corr_rho: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Barrier B</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{dvParams.barrier.toFixed(2)}</strong></span><input className="lab-slider" type="range" min="1.8" max="3.8" step="0.1" value={dvParams.barrier} onChange={(e) => setDvParams({ ...dvParams, barrier: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Bernoulli p</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{dvParams.bernoulli_p.toFixed(2)}</strong></span><input className="lab-slider" type="range" min="0.05" max="0.9" step="0.05" value={dvParams.bernoulli_p} onChange={(e) => setDvParams({ ...dvParams, bernoulli_p: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Shots/Power</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{dvParams.shots_per_power}</strong></span><input className="lab-slider" type="range" min="40" max="500" step="20" value={dvParams.shots_per_power} onChange={(e) => setDvParams({ ...dvParams, shots_per_power: Number(e.target.value) })} style={{ width: '100%' }} /></label>
            </div>
            <button type="button" className="lab-btn lab-btn-primary" style={{ width: '100%' }} disabled={busy} onClick={() => execute(runDerivativesLab, runDerivativesInBrowser, setDvData, dvParams, 'derivatives')}>
              {busy ? 'Pricing…' : `Run ${dvData.reference_notebook}`}
            </button>
            {renderRunMeta('derivatives')}
          </aside>
          <div className="fin-mod-canvas">

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Exact Grid Payoff" value={dvData.exact_expected_payoff.toFixed(4)} subtext={`Discounted: ${dvData.discounted_value.toFixed(4)}`} highlight="cyan" />
            <MetricKpiCard label="MLQAE Estimate" value={(dvData.mlqae.estimate_payoff ?? dvData.mlqae.estimate).toFixed(4)} subtext={`${dvData.mlqae.oracle_queries} oracle queries`} highlight="emerald" />
            <MetricKpiCard label="Classical MC Payoff" value={dvData.monte_carlo_payoff.toFixed(4)} subtext={`${dvData.monte_carlo_samples.toLocaleString()} GBM paths`} highlight="cyan" />
            <MetricKpiCard label="Black-Scholes / Ref" value={dvData.black_scholes.price.toFixed(4)} subtext={`Delta: ${dvData.black_scholes.delta}`} highlight="amber" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1rem' }}>
            {dvData.instrument === 'bernoulli_ae' && dvData.extra?.canonical_qae_grid?.length > 0 ? (
              <BarDistributionChart
                title="Estimated Values — Canonical QAE Probability Distribution (00)"
                subtitle={`Folded QPE outcomes (m=3 qubits, M=8 states) · Dashed line = true amplitude a=${(dvData.extra.true_a ?? dvData.exact_expected_payoff).toFixed(2)}`}
                badge="QUANTUM (SIMULATED) · Canonical QAE"
                xLabel="Amplitude a"
                yLabel="Probability"
                primaryLabel="QPE Outcome P(a)"
                markerLines={[{ xValue: dvData.extra.true_a ?? dvData.exact_expected_payoff, label: `true a=${(dvData.extra.true_a ?? dvData.exact_expected_payoff).toFixed(2)}`, color: '#ef4444' }]}
                bars={(() => {
                  // Merge duplicates cleanly even if loaded from an older preset
                  const acc = new Map();
                  for (const g of dvData.extra.canonical_qae_grid) {
                    const key = Number(g.grid_a).toFixed(4);
                    acc.set(key, (acc.get(key) || 0) + g.prob);
                  }
                  const total = Array.from(acc.values()).reduce((a, b) => a + b, 0) || 1;
                  return Array.from(acc.entries())
                    .sort((a, b) => Number(a[0]) - Number(b[0]))
                    .map(([k, v]) => ({ label: Number(k).toFixed(3), xNum: Number(k), value: v / total, color: '#3b82f6' }));
                })()}
              />
            ) : dvData.instrument === 'fixed_income' && dvData.extra?.contour_rates ? (
              <ContourPlotSvg
                title="Interest-Rate Joint Probability Distribution (08)"
                subtitle="Correlated short-rate grid (r₁, r₂) · Quantized Viridis contour bands"
                badge="CLASSICAL · GAUSSIAN GRID"
                xVals={dvData.extra.contour_rates.x_vals}
                yVals={dvData.extra.contour_rates.y_vals}
                zMatrix={dvData.extra.contour_rates.z}
                xLabel="r₁ (%)"
                yLabel="r₂ (%)"
                levels={8}
              />
            ) : (dvData.instrument === 'basket' || dvData.instrument === 'asian_barrier') && dvData.extra?.joint_prob_3d ? (
              <Surface3DChart
                title={dvData.instrument === 'basket' ? 'Joint 2-Asset Spot Probability Surface P(S_T¹, S_T²) (06)' : '2-Step GBM Joint Probability Surface P(S₁, S₂) (07)'}
                subtitle="Interactive 3D Spectral surface · Drag to rotate azimuth & elevation"
                badge={dvData.reference_notebook}
                xVals={dvData.extra.joint_prob_3d.x_vals}
                yVals={dvData.extra.joint_prob_3d.y_vals}
                zMatrix={dvData.extra.joint_prob_3d.z}
                xLabel={dvData.instrument === 'basket' ? 'S_T¹ ($)' : 'S₁ ($)'}
                yLabel={dvData.instrument === 'basket' ? 'S_T² ($)' : 'S₂ ($)'}
                zLabel="Probability"
              />
            ) : (
              <BarDistributionChart
                title={dvData.instrument === 'qgan_call' ? 'Trained qGAN vs. Target Log-Normal Distribution (10)' : 'Spot Price at Maturity Distribution S_T ($)'}
                subtitle={`Discrete ${dvData.distribution.length}-state uncertainty model P(X)`}
                badge={dvData.instrument === 'qgan_call' ? 'QUANTUM (SIMULATED) · Statevector (noiseless)' : 'CLASSICAL'}
                xLabel="Spot Price at Maturity S_T ($)"
                yLabel="Probability"
                primaryLabel={dvData.instrument === 'qgan_call' ? 'qGAN G(θ)' : 'Probability P(S_T)'}
                compareLabel={dvData.instrument === 'qgan_call' ? 'Target Log-Normal' : undefined}
                markerLines={[
                  ...(dvData.extra?.strike !== undefined ? [{ xValue: dvData.extra.strike, label: `K=${dvData.extra.strike}`, color: '#ef4444' }] : []),
                  ...(dvData.extra?.k1 !== undefined ? [{ xValue: dvData.extra.k1, label: `K₁=${dvData.extra.k1}`, color: '#ef4444' }] : []),
                  ...(dvData.extra?.k2 !== undefined ? [{ xValue: dvData.extra.k2, label: `K₂=${dvData.extra.k2}`, color: '#f59e0b' }] : []),
                ]}
                bars={dvData.distribution.map((d) => ({
                  label: typeof d.x === 'number' ? d.x.toFixed(3) : String(d.x),
                  xNum: typeof d.x === 'number' ? d.x : undefined,
                  value: d.p,
                  compare: d.target_p,
                  color: '#3b82f6',
                  compareColor: '#f59e0b',
                }))}
              />
            )}
            <MultiLineChart
              title="Error Scaling: Classical MC O(1/√N) vs. QAE O(1/N)"
              subtitle="Log-log query complexity comparison (Fault-tolerant asymptotic theory)"
              badge="THEORY BENCHMARK"
              xLabel="Oracle Queries N (log scale)"
              yLabel="Estimation Error ε (log scale)"
              logX
              logY
              series={[
                { label: 'Classical MC O(1/√N)', color: '#f59e0b', points: dvData.convergence.map((c) => ({ x: c.queries, y: c.classical_mc_err })), dots: true },
                { label: 'QAE Heisenberg O(1/N)', color: '#047857', points: dvData.convergence.map((c) => ({ x: c.queries, y: c.qae_err })), dots: true },
              ]}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1rem' }}>
            {dvData.instrument === 'fixed_income' && dvData.extra?.cash_flows ? (
              <BarDistributionChart
                title="Fixed-Income Cashflows by Period (08)"
                subtitle="Nominal coupon / principal schedule before stochastic discounting"
                badge="CLASSICAL CASHFLOW"
                xLabel="Periods"
                yLabel="Cashflow ($)"
                primaryLabel="Cashflow ($)"
                rotateXLabels={false}
                bars={dvData.extra.cash_flows.map((cf, i) => ({ label: String(i + 1), xNum: i + 1, value: cf, color: '#3b82f6' }))}
              />
            ) : dvData.extra?.contour_payoff ? (
              <ContourPlotSvg
                title={dvData.instrument === 'asian_barrier' ? 'Payoff Function Contour with Barrier Knockout (07)' : '2D Basket Payoff Contour Surface (06)'}
                subtitle={dvData.instrument === 'asian_barrier' ? `Sharp knockout cliff at B = ${dvData.extra.barrier} · Cap at K₂ = ${dvData.extra.k2_sum}` : `Basket payoff max(0, S₁ + S₂ − ${dvData.extra.basket_strike})`}
                badge={dvData.reference_notebook}
                xVals={dvData.extra.contour_payoff.x_vals}
                yVals={dvData.extra.contour_payoff.y_vals}
                zMatrix={dvData.extra.contour_payoff.z}
                xLabel="Spot Price S₁ ($)"
                yLabel="Spot Price S₂ ($)"
                levels={8}
                refLinesX={dvData.extra.barrier !== undefined ? [{ value: dvData.extra.barrier, label: `B=${dvData.extra.barrier}`, color: '#b91c1c' }] : []}
                refLinesY={dvData.extra.barrier !== undefined ? [{ value: dvData.extra.barrier, label: `B=${dvData.extra.barrier}`, color: '#b91c1c' }] : []}
              />
            ) : dvData.extra?.heatmap ? (
              <MatrixHeatmap
                title={`2D Payoff Surface (${dvData.reference_notebook})`}
                subtitle="Hover any grid state for exact payoff f(S₁, S₂)"
                badge="CLASSICAL PAYOFF ORACLE"
                matrix={dvData.extra.heatmap}
                rowLabels={dvData.extra.axis_labels.map((v) => `S₁=${v}`)}
                colLabels={dvData.extra.axis_labels.map((v) => `S₂=${v}`)}
                colormap="viridis"
                decimals={3}
              />
            ) : (
              <MultiLineChart
                title="Payoff Function f(S_T)"
                subtitle={`${dvData.title}`}
                badge={dvData.reference_notebook}
                xLabel="Spot Price ($)"
                yLabel="Payoff ($)"
                xDecimals={dvData.instrument === 'fixed_income' ? 2 : 3}
                rotateXLabels={dvData.payoff_curve.length >= 6}
                refLines={[
                  ...(dvData.extra?.strike !== undefined ? [{ x: dvData.extra.strike, label: `K=${dvData.extra.strike}`, color: '#ef4444' }] : []),
                  ...(dvData.extra?.k1 !== undefined ? [{ x: dvData.extra.k1, label: `K₁=${dvData.extra.k1}`, color: '#ef4444' }] : []),
                  ...(dvData.extra?.k2 !== undefined ? [{ x: dvData.extra.k2, label: `K₂=${dvData.extra.k2}`, color: '#f59e0b' }] : []),
                ]}
                series={[{ label: 'Payoff f(S)', color: '#ef4444', points: dvData.payoff_curve, dots: true, width: 2.3 }]}
              />
            )}
            <div className="lab-card">
              <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
                <span className="lab-card-title">MLQAE Grover Schedule (Suzuki et al. 2020)</span>
                <ProvenanceBadge label={dvData.quantum_provenance} />
              </div>
              <table className="lab-table">
                <thead><tr><th>Power m</th><th>2m+1</th><th>Hits / Shots</th><th>Empirical</th><th>Exact</th></tr></thead>
                <tbody>
                  {dvData.mlqae.schedule.map((s) => (
                    <tr key={s.power}>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{s.power}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{s.rotations}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{s.hits} / {s.shots}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', color: '#1d4ed8' }}>{s.empirical_prob}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', color: '#047857' }}>{s.exact_prob}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ marginTop: '8px', fontSize: '0.67rem', color: '#475569' }}>
                {dvData.theory_note}
                {dvData.extra?.qgan_kl_divergence !== undefined && (
                  <div style={{ marginTop: '4px', color: '#92400e' }}>qGAN KL divergence: <strong>{dvData.extra.qgan_kl_divergence}</strong> · Target EP: <strong>{dvData.extra.target_expected_payoff}</strong></div>
                )}
                {dvData.extra?.taylor_approx_gap !== undefined && (
                  <div style={{ marginTop: '4px', color: '#92400e' }}>Taylor vs. Exact DCF gap: <strong>{dvData.extra.taylor_approx_gap}</strong> (DCF {dvData.extra.exact_dcf_value})</div>
                )}
              </div>
            </div>
          </div>
          {(dvData.instrument === 'basket' || dvData.instrument === 'asian_barrier') && (
            <MultiLineChart
              title={dvData.instrument === 'asian_barrier' ? 'Payoff Function (for S₁ = S₂) — Ramp, Cap & Knockout Cliff (07)' : 'Payoff Function vs. Sum of Spot Prices (S_T¹ + S_T²) (06)'}
              subtitle={dvData.instrument === 'asian_barrier' ? `K₁=${dvData.extra.k1_sum}, K₂=${dvData.extra.k2_sum}, Knockout 2B=${(2 * (dvData.extra.barrier || 2.5)).toFixed(2)}` : `Basket Strike K=${dvData.extra.basket_strike}`}
              badge={dvData.reference_notebook}
              xLabel="Sum of Spot Prices (S₁ + S₂)"
              yLabel="Payoff ($)"
              xDecimals={2}
              refLines={dvData.instrument === 'asian_barrier' ? [
                { x: dvData.extra.k1_sum, label: `K₁=${dvData.extra.k1_sum}`, color: '#f59e0b' },
                { x: dvData.extra.k2_sum, label: `K₂=${dvData.extra.k2_sum}`, color: '#047857' },
                { x: 2 * dvData.extra.barrier, label: `2B=${(2 * dvData.extra.barrier).toFixed(2)}`, color: '#ef4444' },
              ] : [
                { x: dvData.extra.basket_strike, label: `K=${dvData.extra.basket_strike}`, color: '#ef4444' },
              ]}
              series={[{ label: 'Payoff f(S₁+S₂)', color: '#ef4444', points: dvData.payoff_curve, width: 2.4 }]}
            />
          )}
          <QuantumCircuitSvg
            title={`Quantum Circuit Schematic — ${dvData.reference_notebook}`}
            subtitle="Clifford-styled circuit view matching Qiskit Finance tutorial architecture (switch views above)"
            badge={dvData.quantum_provenance}
            qasm={dvData.qasm}
            views={buildDerivativesCircuitViews(dvData)}
          />
          </div>
        </div>
      )}

      {/* ──────────────────── MODULE #8: RISK MANAGEMENT (VaR, CVaR & STRESS) ──────────────────── */}
      {moduleId === 'risk' && (
        <div className="fin-mod-grid">
          <aside className="fin-mod-sidebar">
            <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
              <span className="lab-card-title">#8 VaR, CVaR &amp; Stress</span>
              <ProvenanceBadge label={rkData.data_provenance} />
            </div>
            <div style={{ fontSize: '0.63rem', color: '#475569' }}>Fat-Tail Replay · MLQAE Tail</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                Stress Regime
                <select className="lab-select" value={rkParams.scenario_id} onChange={(e) => setRkParams({ ...rkParams, scenario_id: e.target.value, custom_csv: null })}>
                  {Object.values(FINANCE_PRESETS.stress_scenarios).map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Confidence α</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{(rkParams.confidence * 100).toFixed(1)}%</strong></span>
                <input className="lab-slider" type="range" min="0.9" max="0.995" step="0.005" value={rkParams.confidence} onChange={(e) => setRkParams({ ...rkParams, confidence: Number(e.target.value) })} style={{ width: '100%' }} />
              </label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Horizon (days)</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{rkParams.horizon_days}</strong></span>
                <input className="lab-slider" type="range" min="1" max="30" step="1" value={rkParams.horizon_days} onChange={(e) => setRkParams({ ...rkParams, horizon_days: Number(e.target.value) })} style={{ width: '100%' }} />
              </label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                Portfolio Notional ($)
                <input type="number" className="lab-select" value={rkParams.portfolio_value} onChange={(e) => setRkParams({ ...rkParams, portfolio_value: Math.max(1000, Number(e.target.value) || 1000000) })} />
              </label>
            </div>
            <button type="button" className="lab-btn lab-btn-primary" style={{ width: '100%' }} disabled={busy} onClick={() => execute(runRiskLab, runRiskInBrowser, setRkData, rkParams, 'risk')}>
              {busy ? 'Simulating…' : 'Run Stress & Tail Risk Analysis'}
            </button>
            <div style={{ display: 'flex', gap: '6px' }}>
              <label className="lab-btn lab-btn-secondary" style={{ flex: 1, fontSize: '0.64rem', cursor: 'pointer' }}>
                Upload Price CSV
                <input type="file" accept=".csv,.tsv,.txt" hidden onChange={(e) => { handleCsvUpload(e.target.files?.[0], 'risk'); e.target.value = ''; }} />
              </label>
              <button type="button" className="lab-btn lab-btn-secondary" style={{ fontSize: '0.64rem', padding: '5px 8px' }} onClick={() => downloadFile('sample_prices.csv', SAMPLE_PRICES_CSV, 'text/csv')}>
                Sample
              </button>
            </div>
            {riskUploadMeta && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', padding: '5px 8px', background: '#eff6ff', border: '1px solid #93c5fd', borderRadius: '4px', fontSize: '0.61rem', fontFamily: 'var(--lab-font-mono)', color: '#1d4ed8' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={riskUploadMeta.fileName}>
                  CSV: {riskUploadMeta.fileName}
                </span>
                <button
                  type="button"
                  style={{ background: 'none', border: 'none', color: '#b91c1c', fontWeight: 700, cursor: 'pointer', padding: 0, flexShrink: 0 }}
                  onClick={() => {
                    setRiskUploadMeta(null);
                    setErrorMsg('');
                    const next = { ...rkParams, custom_csv: null };
                    setRkParams(next);
                    execute(runRiskLab, runRiskInBrowser, setRkData, next, 'risk');
                  }}
                >
                  Reset
                </button>
              </div>
            )}
            {renderRunMeta('risk')}
          </aside>
          <div className="fin-mod-canvas">
          {riskUploadMeta && rkData.data_provenance === 'USER UPLOADED CSV' && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '9px 13px', background: '#eff6ff', border: '1px solid #93c5fd', borderLeft: '3px solid #1d4ed8', borderRadius: '5px', fontSize: '0.66rem', color: '#0f172a' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 12px', fontFamily: 'var(--lab-font-mono)' }}>
                <span style={{ padding: '1px 7px', borderRadius: '10px', background: '#ffffff', border: '1px solid #93c5fd', color: '#1d4ed8', fontWeight: 700, fontSize: '0.58rem' }}>
                  CUSTOM PRICE CSV ACTIVE
                </span>
                <strong>{riskUploadMeta.fileName}</strong>
                <span style={{ color: '#475569' }}>#{riskUploadMeta.hash}</span>
              </div>
              <button
                type="button"
                className="lab-btn lab-btn-secondary"
                style={{ fontSize: '0.61rem', padding: '3px 9px', color: '#b91c1c', borderColor: '#fecaca', background: '#fef2f2' }}
                onClick={() => {
                  setRiskUploadMeta(null);
                  setErrorMsg('');
                  const next = { ...rkParams, custom_csv: null };
                  setRkParams(next);
                  execute(runRiskLab, runRiskInBrowser, setRkData, next, 'risk');
                }}
              >
                Reset to Preset
              </button>
            </div>
          )}
          <SolverProvenanceBanner
            title={`Module #8 · Risk Management (VaR / CVaR) Provenance · ${rkData.scenario?.name || ''}`}
            data={rkData}
            params={rkParams}
            lastRunInfo={lastRunInfo.risk}
          />

          <div className="lab-kpi-grid">
            <MetricKpiCard label={`${(rkData.confidence * 100).toFixed(1)}% VaR (Fat-Tail)`} value={`$${rkData.metrics.selected_var.toLocaleString()}`} subtext={`Gaussian VaR: $${rkData.metrics.selected_var_gauss.toLocaleString()}`} highlight="amber" />
            <MetricKpiCard label="CVaR / Expected Shortfall" value={`$${rkData.metrics.selected_cvar.toLocaleString()}`} subtext={`Excess kurtosis: ${rkData.metrics.excess_kurtosis}`} highlight="cyan" />
            <MetricKpiCard label="Gaussian Violations" value={`${rkData.metrics.gauss_violations}`} subtext={`Expected: ${rkData.metrics.expected_violations} · Gap ${rkData.metrics.fat_tail_gap_pct}%`} highlight="amber" />
            <MetricKpiCard label="MLQAE Tail Prob / Ratio" value={`${(rkData.mlqae_tail.estimate * 100).toFixed(2)}%`} subtext={`MC/QAE queries: ${rkData.complexity.ratio}×`} highlight="emerald" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1rem' }}>
            <BarDistributionChart
              title="Loss Distribution & Tail-Zoom Region (Red ≥ VaR)"
              subtitle={`Dashed markers pinpoint ${(rkData.confidence * 100).toFixed(1)}% VaR & Expected Shortfall (CVaR)`}
              badge={rkData.data_provenance}
              xLabel="Portfolio Loss ($)"
              yLabel="Probability"
              primaryLabel="Loss Bin Prob"
              markerLines={[
                { xValue: rkData.metrics.selected_var, label: `VaR $${Math.round(rkData.metrics.selected_var / 1000)}k`, color: '#f59e0b' },
                { xValue: rkData.metrics.selected_cvar, label: `CVaR $${Math.round(rkData.metrics.selected_cvar / 1000)}k`, color: '#ef4444' },
              ]}
              bars={rkData.histogram.map((b) => {
                const k = Math.round(b.mid / 1000);
                return {
                  label: k < 0 ? `-$${Math.abs(k)}k` : `$${k}k`,
                  xNum: b.mid,
                  value: b.prob,
                  highlight: b.is_tail,
                  color: '#0369a1',
                };
              })}
            />
            <MultiLineChart
              title={`Crash Replay Equity Curve · ${rkData.scenario.name}`}
              subtitle="Sequential stress shock progression on starting notional"
              badge="BENCHMARK SYNTHETIC"
              xLabel="Shock Step"
              yLabel="Portfolio Value ($)"
              areaFill
              refLines={[{ y: rkData.portfolio_value, label: 'Start Notional', color: '#475569' }]}
              series={[{ label: 'Stressed Equity', color: '#b91c1c', points: rkData.shock_path.map((s) => ({ x: s.step, y: s.equity })), dots: true }]}
            />
          </div>
          <RiskComparisonPanel
            comparison={deriveRiskComparison(rkData)}
            title={`Module #8 · Overlapping Loss Distribution: Classical MC vs. Quantum QAE (${(rkData.confidence * 100).toFixed(1)}% Conf · ${rkData.horizon_days}d)`}
            csvPrefix="risk_var_cvar"
          />
          </div>
        </div>
      )}

      {/* ──────────────────── MODULE #9: CREDIT SCORING & LOAN PRICING ──────────────────── */}
      {moduleId === 'credit' && (
        <div className="fin-mod-grid">
          <aside className="fin-mod-sidebar">
            <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
              <span className="lab-card-title">#9 Credit &amp; Loan Pricing</span>
              <ProvenanceBadge label={crData.scoring_data_provenance} />
            </div>
            <div style={{ fontSize: '0.63rem', color: '#475569' }}>Qiskit 09 GCI · QSVM · Loan-Book QUBO</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Confidence α</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{crParams.alpha}</strong></span><input className="lab-slider" type="range" min="0.01" max="0.20" step="0.01" value={crParams.alpha} onChange={(e) => setCrParams({ ...crParams, alpha: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>RWA Cap</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{crParams.capital_cap}</strong></span><input className="lab-slider" type="range" min="5" max="15" step="0.5" value={crParams.capital_cap} onChange={(e) => setCrParams({ ...crParams, capital_cap: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>EL Budget</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{crParams.el_budget}</strong></span><input className="lab-slider" type="range" min="0.2" max="1.2" step="0.05" value={crParams.el_budget} onChange={(e) => setCrParams({ ...crParams, el_budget: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Score Threshold</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{crParams.threshold.toFixed(2)}</strong></span><input className="lab-slider" type="range" min="0.2" max="0.8" step="0.05" value={crParams.threshold} onChange={(e) => setCrParams({ ...crParams, threshold: Number(e.target.value) })} style={{ width: '100%' }} /></label>
            </div>
            <button type="button" className="lab-btn lab-btn-primary" style={{ width: '100%' }} disabled={busy} onClick={() => execute(runCreditLab, runCreditInBrowser, setCrData, crParams, 'credit')}>
              {busy ? 'Computing…' : 'Run GCI + QSVM + Loan QUBO'}
            </button>
            <div style={{ display: 'flex', gap: '6px' }}>
              <label className="lab-btn lab-btn-secondary" style={{ flex: 1, fontSize: '0.64rem', cursor: 'pointer' }}>
                Upload Borrower CSV
                <input type="file" accept=".csv,.tsv,.txt" hidden onChange={(e) => { handleCsvUpload(e.target.files?.[0], 'credit'); e.target.value = ''; }} />
              </label>
              <button type="button" className="lab-btn lab-btn-secondary" style={{ fontSize: '0.64rem', padding: '5px 8px' }} onClick={() => downloadFile('sample_borrowers.csv', SAMPLE_BORROWER_CSV, 'text/csv')}>
                Sample
              </button>
            </div>
            {creditUploadMeta && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', padding: '5px 8px', background: '#eff6ff', border: '1px solid #93c5fd', borderRadius: '4px', fontSize: '0.61rem', fontFamily: 'var(--lab-font-mono)', color: '#1d4ed8' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={creditUploadMeta.fileName}>
                  CSV: {creditUploadMeta.fileName}
                </span>
                <button
                  type="button"
                  style={{ background: 'none', border: 'none', color: '#b91c1c', fontWeight: 700, cursor: 'pointer', padding: 0, flexShrink: 0 }}
                  onClick={() => {
                    setCreditUploadMeta(null);
                    setErrorMsg('');
                    const next = { ...crParams, custom_csv: null, p_zeros: [0.15, 0.25] };
                    setCrParams(next);
                    execute(runCreditLab, runCreditInBrowser, setCrData, next, 'credit');
                  }}
                >
                  Reset
                </button>
              </div>
            )}
            {renderRunMeta('credit')}
          </aside>
          <div className="fin-mod-canvas">
          {creditUploadMeta && crData.scoring_data_provenance === 'USER UPLOADED CSV' && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '9px 13px', background: '#eff6ff', border: '1px solid #93c5fd', borderLeft: '3px solid #1d4ed8', borderRadius: '5px', fontSize: '0.66rem', color: '#0f172a' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 12px', fontFamily: 'var(--lab-font-mono)' }}>
                <span style={{ padding: '1px 7px', borderRadius: '10px', background: '#ffffff', border: '1px solid #93c5fd', color: '#1d4ed8', fontWeight: 700, fontSize: '0.58rem' }}>
                  CUSTOM BORROWER CSV ACTIVE
                </span>
                <strong>{creditUploadMeta.fileName}</strong>
                <span style={{ color: '#475569' }}>#{creditUploadMeta.hash}</span>
                <span style={{ color: '#334155' }}>Rows: <strong>{crData.dataset_stats?.n_rows ?? ((crData.dataset_stats?.n_train || 0) + (crData.dataset_stats?.n_test || 0))}</strong> (train {crData.dataset_stats?.n_train} / test {crData.dataset_stats?.n_test})</span>
                <span style={{ color: '#334155' }}>Target: <strong>{crData.dataset_stats?.target_col || 'default'}</strong> ({((crData.dataset_stats?.default_rate || 0) * 100).toFixed(1)}% default)</span>
                <span style={{ color: '#334155' }}>Features: <strong>{(crData.features || []).join(', ')}</strong></span>
              </div>
              <button
                type="button"
                className="lab-btn lab-btn-secondary"
                style={{ fontSize: '0.61rem', padding: '3px 9px', color: '#b91c1c', borderColor: '#fecaca', background: '#fef2f2' }}
                onClick={() => {
                  setCreditUploadMeta(null);
                  setErrorMsg('');
                  const next = { ...crParams, custom_csv: null, p_zeros: [0.15, 0.25] };
                  setCrParams(next);
                  execute(runCreditLab, runCreditInBrowser, setCrData, next, 'credit');
                }}
              >
                Reset to Preset
              </button>
            </div>
          )}

          <div className="lab-kpi-grid">
            <MetricKpiCard label="GCI Expected Loss (Lin / Exact)" value={`${crData.gci_credit_risk.expected_loss_linear_approx} / ${crData.gci_credit_risk.expected_loss_exact_gci}`} subtext={`Classical MC: ${crData.gci_credit_risk.expected_loss_mc}`} highlight="cyan" />
            <MetricKpiCard label="GCI VaR / CVaR" value={`${crData.gci_credit_risk.var_level} / ${crData.gci_credit_risk.cvar_level}`} subtext={`CDF(VaR) = ${crData.gci_credit_risk.cdf_at_var}`} highlight="amber" />
            <MetricKpiCard label="4Q ZZ-QSVM ROC-AUC" value={crData.models[0].roc_auc.toFixed(3)} subtext={`PR-AUC: ${crData.models[0].pr_auc.toFixed(3)} (test n=${crData.dataset_stats.n_test})`} highlight="emerald" />
            <MetricKpiCard label="Optimal Loan Book" value={crData.loan_book_qubo.optimal_classical.selected.join(', ')} subtext={`Net Margin ${crData.loan_book_qubo.optimal_classical.net_margin} · RWA ${crData.loan_book_qubo.optimal_classical.rwa}`} highlight="cyan" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1rem' }}>
            <BarDistributionChart
              title="GCI Loss PDF: Quantum LinearPauliRotations vs. Exact Conditional Default"
              badge="qiskit-finance 09"
              xLabel="Portfolio Loss L"
              yLabel="Probability"
              primaryLabel="Quantum Linear"
              compareLabel="Exact GCI"
              bars={crData.gci_credit_risk.loss_distribution.map((d) => ({
                label: `L=${d.loss}`,
                value: d.pdf_quantum_linear,
                compare: d.pdf_exact_gci,
                color: '#1d4ed8',
                compareColor: '#f59e0b',
              }))}
            />
            <MultiLineChart
              title="ROC Curves: 4-Qubit ZZ-QSVM vs. Fair Classical Baselines"
              subtitle="Dashed diagonal = random classifier (AUC = 0.50)"
              badge={crData.scoring_data_provenance}
              xLabel="False Positive Rate"
              yLabel="True Positive Rate"
              showDiagonal
              series={crData.models.map((m, i) => ({
                label: `${m.name} (${m.roc_auc.toFixed(2)})`,
                color: SERIES_COLORS[i % SERIES_COLORS.length],
                points: m.roc_curve.map((pt) => ({ x: pt.fpr, y: pt.tpr })),
                dashed: i > 0,
              }))}
            />
          </div>
          <div className="lab-card" style={{ padding: '10px 14px', background: '#f8fafc' }}>
            <div style={{ fontSize: '0.68rem', color: '#475569', marginBottom: '6px', fontWeight: 600 }}>
              Gaussian Conditional Independence (GCI) Quantum State (Egger et al. 2019 · qiskit-finance 09):
            </div>
            <div
              style={{ overflowX: 'auto', color: '#0f172a', textAlign: 'center', padding: '4px 0' }}
              dangerouslySetInnerHTML={{
                __html: katex.renderToString(
                  '|\\Psi\\rangle = \\sum_{i=0}^{2^{n_z}-1} \\sqrt{p_z^i}\\,|z_i\\rangle \\bigotimes_{k=1}^{K} \\left(\\sqrt{1 - p_k(z_i)}\\,|0\\rangle + \\sqrt{p_k(z_i)}\\,|1\\rangle\\right)',
                  { throwOnError: false, displayMode: true },
                ),
              }}
            />
          </div>
          <QuantumCircuitSvg
            title="Gaussian Conditional Independence (GCI) Credit Risk Circuit (09)"
            subtitle="Latent economic factor Z (Hadamards) coupled to loan defaults via Ry(2·offset) and CRY(slope)"
            badge="QUANTUM (SIMULATED) · Statevector (noiseless)"
            qasm={crData.gci_credit_risk?.qasm}
            views={buildGciCircuitViews(crData.gci_credit_risk)}
          />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1rem' }}>
            <div className="lab-card">
              <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
                <span className="lab-card-title">Borrower Default Classifiers (Same Split)</span>
                <ProvenanceBadge label={crData.scoring_data_provenance} />
              </div>
              <div className="fin-table-wrap">
              <table className="lab-table">
                <thead><tr><th>Model</th><th>ROC</th><th>PR</th><th>Acc</th><th>F1</th><th>FPR</th><th>TP/FP/TN/FN</th></tr></thead>
                <tbody>
                  {crData.models.map((m) => (
                    <tr key={m.name}>
                      <td>{m.name}<div style={{ fontSize: '0.57rem', color: '#64748b' }}>{m.provenance}</div></td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', color: '#047857', fontWeight: 700 }}>{m.roc_auc}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{m.pr_auc}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{m.accuracy}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{m.f1}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{m.fpr ?? '—'}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{m.confusion_matrix ? `${m.confusion_matrix.tp}/${m.confusion_matrix.fp}/${m.confusion_matrix.tn}/${m.confusion_matrix.fn}` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>

            <div className="lab-card">
              <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
                <span className="lab-card-title">Loan-Book Pricing QUBO Candidates</span>
                <ProvenanceBadge label="CLASSICAL + QUBO" />
              </div>
              <div className="fin-table-wrap">
              <table className="lab-table">
                <thead><tr><th>Loans</th><th>Net Margin</th><th>RWA</th><th>EL</th><th>Feas</th></tr></thead>
                <tbody>
                  {crData.loan_book_qubo.top_qubo_states.map((r) => (
                    <tr key={r.bitstring}>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', fontSize: '0.64rem' }}>{r.selected.join(', ') || '∅'}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', color: '#1d4ed8' }}>{r.net_margin}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{r.rwa}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{r.el}</td>
                      <td style={{ color: r.feasible ? '#047857' : '#b91c1c', fontWeight: 700 }}>{r.feasible ? 'YES' : 'NO'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* ──────────────────── MODULE #10: FRAUD DETECTION & AML ──────────────────── */}
      {moduleId === 'fraud' && (
        <div className="fin-mod-grid">
          <aside className="fin-mod-sidebar">
            <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
              <span className="lab-card-title">#10 Fraud &amp; AML</span>
              <ProvenanceBadge label={frData.data_provenance} />
            </div>
            <div style={{ fontSize: '0.63rem', color: '#475569' }}>QSVM · VQC · PennyLane .h5</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                Dataset Source (AML Graph or PennyLane .h5)
                <select className="lab-select" value={frParams.dataset_source} onChange={(e) => setFrParams({ ...frParams, dataset_source: e.target.value })}>
                  <option value="aml_synthetic">AML Payment Graph (Synthetic)</option>
                  <option value="linearly-separable">PennyLane: linearly-separable.h5</option>
                  <option value="hidden-manifold">PennyLane: hidden-manifold.h5</option>
                  <option value="two-curves">PennyLane: two-curves.h5</option>
                  <option value="hyperplanes">PennyLane: hyperplanes.h5</option>
                </select>
              </label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Alert Threshold</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{frParams.threshold.toFixed(2)}</strong></span>
                <input className="lab-slider" type="range" min="0.2" max="0.8" step="0.05" value={frParams.threshold} onChange={(e) => setFrParams({ ...frParams, threshold: Number(e.target.value) })} style={{ width: '100%' }} />
              </label>
            </div>
            <button type="button" className="lab-btn lab-btn-primary" style={{ width: '100%' }} disabled={busy} onClick={() => execute(runFraudAmlLab, runFraudAmlInBrowser, setFrData, frParams, 'fraud')}>
              {busy ? 'Running QSVM & VQC…' : 'Run Fraud / AML Benchmark'}
            </button>
            {renderRunMeta('fraud')}
          </aside>
          <div className="fin-mod-canvas">
          <div className="lab-kpi-grid">
            {frData.models.map((m) => (
              <MetricKpiCard key={m.name} label={`${m.name} ROC-AUC`} value={m.roc_auc.toFixed(3)} subtext={`PR-AUC ${m.pr_auc.toFixed(3)} · F1 ${m.f1.toFixed(2)}`} highlight={m.provenance.includes('QUANTUM') ? 'cyan' : 'emerald'} />
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1rem' }}>
            <MultiLineChart title="ROC Curves: 4Q ZZ-QSVM & VQC vs. Classical Baselines" subtitle="Dashed diagonal = random chance (AUC = 0.50)" badge={frData.data_provenance} xLabel="False Positive Rate" yLabel="True Positive Rate" showDiagonal series={frData.models.map((m, i) => ({ label: `${m.name} (${m.roc_auc.toFixed(2)})`, color: SERIES_COLORS[i % SERIES_COLORS.length], points: m.roc_curve.map((p) => ({ x: p.fpr, y: p.tpr })), dashed: i >= 2 }))} />
            <div className="lab-card">
              <div className="lab-card-header"><span className="lab-card-title">Model Table (Identical Split)</span><ProvenanceBadge label="CLASSICAL vs QUANTUM" /></div>
              <table className="lab-table">
                <thead><tr><th>Model</th><th>ROC</th><th>PR</th><th>Prec</th><th>Rec</th><th>FPR</th><th>TP/FP/TN/FN</th></tr></thead>
                <tbody>{frData.models.map((m) => (<tr key={m.name}><td>{m.name}<div style={{ fontSize: '0.57rem', color: '#64748b' }}>{m.provenance}</div></td><td>{m.roc_auc}</td><td>{m.pr_auc}</td><td>{m.precision}</td><td>{m.recall}</td><td>{m.fpr ?? '—'}</td><td style={{ fontFamily: 'var(--lab-font-mono)' }}>{m.confusion_matrix ? `${m.confusion_matrix.tp}/${m.confusion_matrix.fp}/${m.confusion_matrix.tn}/${m.confusion_matrix.fn}` : '—'}</td></tr>))}</tbody>
              </table>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* ──────────────────── MODULE #11: ALGORITHMIC TRADING & EXECUTION ──────────────────── */}
      {moduleId === 'execution' && (
        <div className="fin-mod-grid">
          <aside className="fin-mod-sidebar">
            <div className="lab-card-header"><span className="lab-card-title">#11 Algo Execution</span><ProvenanceBadge label={exData.data_provenance} /></div>
            <div style={{ fontSize: '0.63rem', color: '#475569' }}>QAOA vs. TWAP / VWAP / Almgren–Chriss</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Order Shares</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{exParams.total_shares}</strong></span><input className="lab-slider" type="range" min="50" max="500" step="25" value={exParams.total_shares} onChange={(e) => setExParams({ ...exParams, total_shares: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Risk Aversion λ</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{exParams.risk_aversion}</strong></span><input className="lab-slider" type="range" min="0.01" max="0.3" step="0.01" value={exParams.risk_aversion} onChange={(e) => setExParams({ ...exParams, risk_aversion: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Temp Impact η</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{exParams.temp_impact}</strong></span><input className="lab-slider" type="range" min="0.01" max="0.2" step="0.01" value={exParams.temp_impact} onChange={(e) => setExParams({ ...exParams, temp_impact: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Volatility σ</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{(exParams.volatility * 100).toFixed(0)}%</strong></span><input className="lab-slider" type="range" min="0.1" max="0.6" step="0.05" value={exParams.volatility} onChange={(e) => setExParams({ ...exParams, volatility: Number(e.target.value) })} style={{ width: '100%' }} /></label>
            </div>
            <QaoaControlsBar value={exParams} onChange={setExParams} />
            <button type="button" className="lab-btn lab-btn-primary" style={{ width: '100%' }} disabled={busy} onClick={() => execute(runAlgoExecutionLab, runAlgoExecutionInBrowser, setExData, exParams, 'execution')}>
              {busy ? 'Optimizing…' : 'Optimize Execution Schedule'}
            </button>
            {renderRunMeta('execution')}
          </aside>
          <div className="fin-mod-canvas">
          <SolverProvenanceBanner
            title="Module #11 · Optimal Execution QUBO Provenance"
            data={exData}
            params={exParams}
            lastRunInfo={lastRunInfo.execution}
          />
          <div className="lab-kpi-grid">
            {exData.costs.map((c) => (
              <MetricKpiCard
                key={c.strategy}
                label={c.strategy}
                value={c.total.toFixed(2)}
                subtext={c.strategy.includes('QAOA') ? `Temp ${c.temp} · Var ${c.var_risk} · Gap ${(exData.optimality_gap ?? 0).toFixed(2)}` : `Temp ${c.temp} · Var ${c.var_risk}`}
                highlight={c.provenance.includes('QUANTUM') ? 'cyan' : 'emerald'}
              />
            ))}
          </div>
          {exData.qaoa?.optimizer_note && (
            <div style={{ fontSize: '0.66rem', color: '#92400e', background: '#fffbeb', border: '1px solid rgba(245,158,11,0.3)', borderRadius: '5px', padding: '6px 10px' }}>
              {exData.qaoa.optimizer_note}
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1rem' }}>
            <MultiLineChart title="Trade Slice Schedules Across 5 Execution Slots" subtitle="Hover any time slot to compare TWAP / VWAP / Almgren–Chriss / QAOA shares" badge={exData.quantum_provenance} xLabel="Time Slot" yLabel="Shares Executed" series={[
              { label: 'TWAP', color: '#0284c7', dashed: true, points: exData.slices.map((s, i) => ({ x: i + 1, y: s.twap })), dots: true },
              { label: 'VWAP', color: '#f59e0b', dashed: true, points: exData.slices.map((s, i) => ({ x: i + 1, y: s.vwap })), dots: true },
              { label: 'Almgren-Chriss', color: '#047857', points: exData.slices.map((s, i) => ({ x: i + 1, y: s.almgren_chriss })), dots: true },
              { label: 'QAOA Slicer', color: '#1d4ed8', points: exData.slices.map((s, i) => ({ x: i + 1, y: s.qaoa })), dots: true },
            ]} />
            {exData.qaoa?.convergence_trace?.length > 1 ? (
              <MultiLineChart
                title="QAOA Energy Convergence Trace"
                subtitle={`p=${exData.qaoa.reps} · ${exData.qaoa.init_strategy} · ${exData.qaoa.optimizer} · γ∈[0,π], β∈[0,π/2]`}
                badge={exData.quantum_provenance}
                xLabel="Iteration"
                yLabel="Best Cost ⟨H_C⟩"
                areaFill
                series={[{ label: 'Best Cost ⟨H_C⟩', color: '#1d4ed8', dots: true, points: exData.qaoa.convergence_trace.map((v, i) => ({ x: i + 1, y: v })) }]}
              />
            ) : null}
          </div>
          {exData.top_schedules?.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1rem' }}>
              <BarDistributionChart
                title="Top QAOA Execution Schedule Probabilities"
                subtitle={`Discrete optimum: ${exData.exact_best?.bitstring || '—'} (cost ${exData.exact_best?.total?.toFixed?.(2) ?? '—'})`}
                badge={exData.quantum_provenance}
                xLabel="Schedule Bitstring (1=Aggressive, 0=Passive)"
                yLabel="Probability"
                primaryLabel="Sampled Prob"
                bars={exData.top_schedules.map((s) => ({ label: s.bitstring, value: s.probability, color: s.is_optimal ? '#34d399' : '#38bdf8' }))}
              />
              <div className="lab-card">
                <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
                  <span className="lab-card-title">Candidate Execution Schedules &amp; Optimal QAOA Angles</span>
                  <ProvenanceBadge label={exData.quantum_provenance} />
                </div>
                <table className="lab-table">
                  <thead><tr><th>Bits</th><th>Slices (T1–T5)</th><th>Temp</th><th>Var</th><th>Total</th><th>Prob</th><th>Opt</th></tr></thead>
                  <tbody>
                    {exData.top_schedules.map((s) => (
                      <tr key={s.bitstring}>
                        <td style={{ fontFamily: 'var(--lab-font-mono)', fontSize: '0.65rem' }}>{s.bitstring}</td>
                        <td style={{ fontFamily: 'var(--lab-font-mono)', fontSize: '0.63rem' }}>{s.slices.join(', ')}</td>
                        <td>{s.temp}</td>
                        <td>{s.var_risk}</td>
                        <td style={{ color: '#1d4ed8', fontWeight: 700 }}>{s.total}</td>
                        <td>{(s.probability * 100).toFixed(1)}%</td>
                        <td style={{ color: s.is_optimal ? '#34d399' : '#94a3b8', fontWeight: 700 }}>{s.is_optimal ? 'YES' : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div style={{ marginTop: '8px', display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '0.64rem', fontFamily: 'var(--lab-font-mono)', color: '#334155', background: 'rgba(15,23,42,0.65)', padding: '6px 9px', borderRadius: '4px' }}>
                  <span><strong>γ:</strong> [{(exData.qaoa?.gammas || []).map((v) => Number(v).toFixed(3)).join(', ')}]</span>
                  <span><strong>β:</strong> [{(exData.qaoa?.betas || []).map((v) => Number(v).toFixed(3)).join(', ')}]</span>
                  {exData.qaoa?.energy_scale !== undefined && <span style={{ color: '#475569' }}>scale: {exData.qaoa.energy_scale}</span>}
                </div>
              </div>
            </div>
          )}
          {exData.qasm && (
            <QuantumCircuitSvg
              title="QAOA Execution Schedule Circuit"
              subtitle="Normalized execution-cost Ising Hamiltonian (barrier-separated layers; angles wrapped strictly to (−π, π])"
              badge={exData.quantum_provenance}
              qasm={exData.qasm}
              views={buildQaoaLayerViews(exData.qaoa, 5, 'q')}
            />
          )}
          <QuboProblemInspector data={exData} moduleId="execution" defaultOpen />
          </div>
        </div>
      )}

      {/* ──────────────────── MODULE #12: FORECASTING & MARKET REGIMES ──────────────────── */}
      {moduleId === 'forecasting' && (
        <div className="fin-mod-grid">
          <aside className="fin-mod-sidebar">
            <div className="lab-card-header"><span className="lab-card-title">#12 Forecasting &amp; Regimes</span><ProvenanceBadge label={fcData.data_provenance} /></div>
            <div style={{ fontSize: '0.63rem', color: '#475569' }}>QUBO FS + 3Q qGAN Stress</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Select k Features</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{fcParams.k_features}</strong></span><input className="lab-slider" type="range" min="1" max="5" step="1" value={fcParams.k_features} onChange={(e) => setFcParams({ ...fcParams, k_features: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: '0.66rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Redundancy Weight</span><strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{fcParams.redundancy_w.toFixed(1)}</strong></span><input className="lab-slider" type="range" min="0" max="1.5" step="0.1" value={fcParams.redundancy_w} onChange={(e) => setFcParams({ ...fcParams, redundancy_w: Number(e.target.value) })} style={{ width: '100%' }} /></label>
            </div>
            <button type="button" className="lab-btn lab-btn-primary" style={{ width: '100%' }} disabled={busy} onClick={() => execute(runForecastingRegimesLab, runForecastingRegimesInBrowser, setFcData, fcParams, 'forecasting')}>
              {busy ? 'Running…' : 'Run Feature Selection & qGAN Stress'}
            </button>
            {renderRunMeta('forecasting')}
          </aside>
          <div className="fin-mod-canvas">
          <SolverProvenanceBanner
            title="Module #12 · Forecasting & Market Regimes Provenance"
            data={fcData}
            params={fcParams}
            lastRunInfo={lastRunInfo.forecasting}
          />
          <div className="lab-kpi-grid">
            <MetricKpiCard label="QUBO Selected Indicators" value={fcData.qubo_selected.join(', ')} subtext={`MI - λ·Red Score: ${fcData.qubo_score}`} highlight="cyan" />
            <MetricKpiCard label="Classical Top-k MI" value={fcData.classical_mi_selected.join(', ')} subtext="Ignores correlation redundancy" highlight="amber" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '12px' }}>
            <BarDistributionChart title="3-Qubit Trained qGAN Synthetic Distribution (Qiskit 10)" badge={fcData.quantum_provenance} xLabel="Return Bin" yLabel="Probability" primaryLabel="qGAN Prob" bars={fcData.qgan_distribution.map((d) => ({ label: `B${d.bin}`, value: d.qgan_prob, color: '#1d4ed8' }))} />
            <MultiLineChart title="Market Regime Return Timeline (Calm vs. Stress)" badge={fcData.data_provenance} xLabel="Period" yLabel="Return (%)" refLines={[{ y: 0, label: '0%', color: '#64748b' }]} series={[{ label: 'Return %', color: '#f59e0b', points: fcData.regime_timeline.map((r) => ({ x: r.t, y: r.ret_pct })), dots: true }]} />
          </div>
          <GenerativeBenchmarkPanel fcData={fcData} />
          </div>
        </div>
      )}
    </div>
  );
}
