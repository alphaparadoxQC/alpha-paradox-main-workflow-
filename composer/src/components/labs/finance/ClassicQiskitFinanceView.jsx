import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import LabHeader from '../common/LabHeader';
import GuidedLabDrawer from '../common/GuidedLabDrawer';
import MetricKpiCard from '../common/MetricKpiCard';
import UnifiedNavbar from '../../shared/UnifiedNavbar';
import {
  MARKET_DATASETS,
  solvePortfolioQubo,
  buildQuboAndIsing,
  analyzePenaltyAlphaSensitivity,
  solveHybridBlockDecomposition,
  computeClassicalBaselines,
  generateEfficientFrontier,
  calculateBlackScholes,
  generateQaeConvergenceData,
  simulateMlqae,
  exportFinanceCircuitToQasm,
  calculateQuantumGreeks,
  simulateCreditRisk,
  calculateExoticPayoff
} from '../../../quantum-engine/labs/finance-engine';
import { qasmToCircuit } from '../../../quantum-engine/qasm-parser';
import { useCircuitStore } from '../../../stores/circuitStore';
import { parseCustomPortfolioFile } from '../../../quantum-engine/labs/finance-custom-dataset';
import AssetClassBadge, { DiversificationTooltip } from './AssetClassBadge';
import ActiveDatasetCard from './ActiveDatasetCard';
import DownloadCsvButton from './DownloadCsvButton';
import { exportRowsToCsv, shortHash } from './financeExport';
import { exportIsingQaoaQasmJS } from '../../../quantum-engine/labs/finance-qaoa-core';
import '../../../styles/labs.css';

export default function ClassicQiskitFinanceView({ session, embedded = true }) {
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activePresetId, setActivePresetId] = useState('sp500-balanced');

  // Studio Mode: 'portfolio'(Pillar A), 'options'(Pillar B: QAE Options), or 'mlqae'(Pillar B: MLQAE Risk)
  const [activeMode, setActiveMode] = useState('portfolio');
  const [portfolioSubTab, setPortfolioSubTab] = useState('overview'); // 'overview'| 'baselines'| 'ising'| 'sensitivity'| 'blockDecomp'

  // Pillar A Configuration (Portfolio Optimization — strict single-source-of-truth switching)
  const [datasetKey, setDatasetKey] = useState('sp500');
  const [lastPresetKey, setLastPresetKey] = useState('sp500');
  const [rawUploadState, setRawUploadState] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [activeDatasetSource, setActiveDatasetSource] = useState(() => {
    const ds = MARKET_DATASETS.sp500;
    return {
      type: 'preset',
      id: ds.id,
      name: ds.name,
      fileName: null,
      hash: shortHash(ds),
      rowCount: null,
      dateRange: null,
      assets: ds.assets,
    };
  });
  const currentDataset = (activeDatasetSource.type === 'custom'
    ? (MARKET_DATASETS[activeDatasetSource.id] || {
      id: activeDatasetSource.id,
      name: activeDatasetSource.name,
      description: `Uploaded custom file: ${activeDatasetSource.fileName}`,
      assets: activeDatasetSource.assets,
      correlation: activeDatasetSource.corrMatrix,
    })
    : (MARKET_DATASETS[datasetKey] || MARKET_DATASETS.sp500));
  const [selectedAssetIndices, setSelectedAssetIndices] = useState([0, 1, 2, 3, 4]);
  const [riskAversion, setRiskAversion] = useState(0.5);
  const [budgetConstraint, setBudgetConstraint] = useState(3);
  const [penaltyAlpha, setPenaltyAlpha] = useState(2.5);
  const [depthP, setDepthP] = useState(2);
  const [optimizer, setOptimizer] = useState('COBYLA');
  const frontierContainerRef = useRef(null);
  const [frontierBoxSize, setFrontierBoxSize] = useState({ width: 520, height: 270 });
  const [hoveredFrontierPt, setHoveredFrontierPt] = useState(null);
  const [showCalLine, setShowCalLine] = useState(true);
  const [showAssetNodes, setShowAssetNodes] = useState(true);

  useEffect(() => {
    const el = frontierContainerRef.current;
    if (!el || activeMode !== 'portfolio' || portfolioSubTab !== 'overview') return;
    const measure = () => {
      const w = Math.max(320, Math.round(el.clientWidth));
      const h = Math.max(230, Math.round(el.clientHeight || 270));
      setFrontierBoxSize(prev => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [activeMode, portfolioSubTab]);
  const [warmStart, setWarmStart] = useState(true);
  const [noiseMode, setNoiseMode] = useState('ideal');

  // Pillar B Configuration (Options & QAE)
  const [spotPrice, setSpotPrice] = useState(100);
  const [strikePrice, setStrikePrice] = useState(105);
  const [volatility, setVolatility] = useState(0.20);
  const [riskFreeRate, setRiskFreeRate] = useState(0.04);
  const [maturity, setMaturity] = useState(0.5);

  // Pillar B Configuration (MLQAE Risk - Suzuki et al. 2020)
  const [mlqaeTargetProb, setMlqaeTargetProb] = useState(0.38);
  const [mlqaeShots, setMlqaeShots] = useState(150);

  // Advanced Derivatives & Risk Extensions
  const [selectedExotic, setSelectedExotic] = useState('bull-spread');
  const quantumGreeks = useMemo(() =>
    calculateQuantumGreeks(spotPrice, strikePrice, volatility, riskFreeRate, maturity, 'call'),
    [spotPrice, strikePrice, volatility, riskFreeRate, maturity]
  );
  const creditRisk = useMemo(() =>
    simulateCreditRisk(5, 0.05, 0.35, 1000000),
    []
  );
  const exoticResult = useMemo(() =>
    calculateExoticPayoff(spotPrice, strikePrice, selectedExotic),
    [spotPrice, strikePrice, selectedExotic]
  );

  // Update indices via explicit handler (strict preset vs. custom isolation)
  const applyDatasetChange = (nextKey) => {
    if (nextKey === '__custom__') return;
    const ds = MARKET_DATASETS[nextKey] || MARKET_DATASETS.sp500;
    setDatasetKey(nextKey);
    setLastPresetKey(nextKey);
    setRawUploadState(null);
    setUploadError('');
    setActiveDatasetSource({
      type: 'preset',
      id: ds.id,
      name: ds.name,
      fileName: null,
      hash: shortHash(ds),
      rowCount: null,
      dateRange: null,
      assets: ds.assets,
    });
    const nextIdx = Array.from({ length: Math.min(6, ds.assets.length) }, (_, i) => i);
    setSelectedAssetIndices(nextIdx);
    setBudgetConstraint(Math.min(3, nextIdx.length));
  };

  const applyCustomPortfolioUpload = (text, fileName, missingStrategy = 'ffill', keepAssetIds = null) => {
    const parsed = parseCustomPortfolioFile(text, fileName, { missingStrategy, maxQubits: 8 });
    MARKET_DATASETS[parsed.id] = {
      id: parsed.id,
      name: parsed.fileName,
      description: `Uploaded dataset (${parsed.rowCount} rows × ${parsed.assets.length} assets, ${parsed.dateRange})`,
      assets: parsed.assets,
      correlation: parsed.corrMatrix,
    };
    const nextIndices = (Array.isArray(keepAssetIds) && keepAssetIds.length >= 2)
      ? keepAssetIds.map((id) => parsed.assets.findIndex((a) => a.id === id)).filter((i) => i >= 0).slice(0, 8)
      : parsed.suggestedIndices;
    setRawUploadState({ text, fileName });
    setUploadError('');
    setActiveDatasetSource(parsed);
    setDatasetKey(parsed.id);
    setSelectedAssetIndices(nextIndices);
    setBudgetConstraint((prev) => Math.max(1, Math.min(prev, nextIndices.length)));
  };

  const handleCustomFileInput = (file) => {
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) {
      setUploadError('Please save Excel (.xlsx/.xls) sheets as CSV/TSV or JSON before uploading in offline browser mode.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        applyCustomPortfolioUpload(String(reader.result || ''), file.name, activeDatasetSource.missingStrategy || 'ffill', null);
      } catch (err) {
        setUploadError(String(err?.message || err));
      }
    };
    reader.readAsText(file);
  };

  // Pillar A Solvers (Single-Source-of-Truth: deterministic seed=42 shared across every tab)
  const portfolioResult = useMemo(() =>
    solvePortfolioQubo(selectedAssetIndices, budgetConstraint, riskAversion, penaltyAlpha, {
      datasetKey,
      depthP,
      optimizer,
      warmStart,
      noiseMode,
      seed: 42
    }),
    [selectedAssetIndices, budgetConstraint, riskAversion, penaltyAlpha, datasetKey, depthP, optimizer, warmStart, noiseMode]
  );

  const isingData = useMemo(() =>
    buildQuboAndIsing(datasetKey, selectedAssetIndices, budgetConstraint, riskAversion, penaltyAlpha),
    [datasetKey, selectedAssetIndices, budgetConstraint, riskAversion, penaltyAlpha]
  );

  const classicalBaselines = useMemo(() =>
    computeClassicalBaselines(datasetKey, selectedAssetIndices, budgetConstraint, riskAversion, {
      qaoaResult: portfolioResult,
      penaltyAlpha,
      depthP,
      optimizer,
      warmStart,
      noiseMode,
      seed: 42
    }),
    [datasetKey, selectedAssetIndices, budgetConstraint, riskAversion, portfolioResult, penaltyAlpha, depthP, optimizer, warmStart, noiseMode]
  );

  const sensitivityData = useMemo(() =>
    analyzePenaltyAlphaSensitivity(datasetKey, selectedAssetIndices, budgetConstraint, riskAversion, {
      depthP,
      optimizer,
      shots: 1024,
      warmStart,
      noiseMode,
      seed: 42,
      activeAlpha: penaltyAlpha,
      activeResult: portfolioResult
    }),
    [datasetKey, selectedAssetIndices, budgetConstraint, riskAversion, depthP, optimizer, warmStart, noiseMode, penaltyAlpha, portfolioResult]
  );

  const blockDecompResult = useMemo(() =>
    solveHybridBlockDecomposition(datasetKey, budgetConstraint, riskAversion),
    [datasetKey, budgetConstraint, riskAversion]
  );

  const frontierData = useMemo(() =>
    generateEfficientFrontier(selectedAssetIndices, datasetKey),
    [selectedAssetIndices, datasetKey]
  );

  // Pillar B Solvers
  const optionsData = useMemo(() =>
    generateQaeConvergenceData(spotPrice, strikePrice, volatility, riskFreeRate, maturity),
    [spotPrice, strikePrice, volatility, riskFreeRate, maturity]
  );

  const bsBenchmark = useMemo(() =>
    calculateBlackScholes(spotPrice, strikePrice, volatility, riskFreeRate, maturity, 'call'),
    [spotPrice, strikePrice, volatility, riskFreeRate, maturity]
  );

  const mlqaeResult = useMemo(() =>
    simulateMlqae(mlqaeTargetProb, [0, 1, 2, 4, 8], mlqaeShots),
    [mlqaeTargetProb, mlqaeShots]
  );

  // Toggle asset in universe (respects qubit cap for large custom CSVs)
  const handleToggleAsset = (idx) =>{
    if (selectedAssetIndices.includes(idx)) {
      if (selectedAssetIndices.length > 2) {
        const next = selectedAssetIndices.filter(i => i !== idx);
        setSelectedAssetIndices(next);
        setBudgetConstraint(prev => Math.min(prev, next.length));
      }
    } else if (selectedAssetIndices.length < 8) {
      setSelectedAssetIndices([...selectedAssetIndices, idx]);
    }
  };

  // Bridge to Composer (uses active custom dataset Ising Hamiltonian directly!)
  const handleOpenInComposer = () =>{
    let qasm;
    if (activeMode === 'portfolio' && isingData?.numVariables >= 2) {
      const gammas = Array.from({ length: depthP }, (_, i) => Number((((i + 1) / depthP) * 0.85).toFixed(4)));
      const betas = Array.from({ length: depthP }, (_, i) => Number(((1 - (i + 1) / (depthP + 1)) * 0.55).toFixed(4)));
      qasm = exportIsingQaoaQasmJS(isingData.numVariables, isingData.h, isingData.J, gammas, betas);
    } else {
      qasm = exportFinanceCircuitToQasm(activeMode, 1024, depthP, warmStart);
    }
    try {
      const circuitObj = qasmToCircuit(qasm);
      useCircuitStore.getState().loadCircuit(circuitObj);
      navigate('/composer');
    } catch {
      navigate('/composer');
    }
  };

  const handleExportPortfolioJson = () => {
    const payload = {
      dataset_source: {
        type: activeDatasetSource.type,
        name: currentDataset.name,
        file_name: activeDatasetSource.fileName,
        hash: activeDatasetSource.hash,
        row_count: activeDatasetSource.rowCount,
        date_range: activeDatasetSource.dateRange,
      },
      parameters: { budget: budgetConstraint, risk_aversion: riskAversion, penalty_alpha: penaltyAlpha, depth_p: depthP, optimizer, warm_start: warmStart },
      selected_assets: portfolioResult.selectedAssets,
      metrics: {
        expected_return_pct: portfolioResult.expectedReturn,
        volatility_pct: portfolioResult.volatility,
        sharpe_ratio: portfolioResult.sharpeRatio,
        raw_bitstring: portfolioResult.rawBitstring,
        repaired_bitstring: portfolioResult.repairedBitstring,
      },
      baselines: classicalBaselines,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `portfolio_${(activeDatasetSource.name || datasetKey).replace(/[^a-zA-Z0-9_-]/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Presets
  const presets = [
    {
      id: 'sp500-balanced',
      name: 'S&P 500 Tech Portfolio (QAOA Warm-Start)',
      config: { mode: 'portfolio', dataset: 'sp500', budget: 3, q: 0.5, alpha: 2.5, depth: 2, warm: true }
    },
    {
      id: 'nifty-bluechip',
      name: 'NIFTY 50 Bluechip (Cardin=3, α=3.5)',
      config: { mode: 'portfolio', dataset: 'nifty50', budget: 3, q: 0.6, alpha: 3.5, depth: 2, warm: true }
    },
    {
      id: 'option-pricing-qae',
      name: 'European Call Option QAE (Mode B)',
      config: { mode: 'options', spot: 100, strike: 105, vol: 0.20, r: 0.04, T: 0.5 }
    },
    {
      id: 'multi-asset-india-global',
      name: 'Multi-Asset Diversified (India + Global)',
      config: { mode: 'portfolio', dataset: 'multi_asset', budget: 3, q: 0.8, alpha: 2.5, depth: 2, warm: true }
    },
    {
      id: 'global-tail-risk',
      name: 'Global Multi-Asset CVaR Analysis',
      config: { mode: 'portfolio', dataset: 'global', budget: 2, q: 0.8, alpha: 2.5, depth: 3, warm: true }
    }
  ];

  const handleSelectPreset = (p) =>{
    setActivePresetId(p.id);
    setActiveMode(p.config.mode);
    if (p.config.mode === 'portfolio') {
      applyDatasetChange(p.config.dataset);
      setBudgetConstraint(p.config.budget);
      setRiskAversion(p.config.q);
      setPenaltyAlpha(p.config.alpha || 2.5);
      setDepthP(p.config.depth || 2);
      setWarmStart(p.config.warm !== undefined ? p.config.warm : true);
    } else {
      setSpotPrice(p.config.spot);
      setStrikePrice(p.config.strike);
      setVolatility(p.config.vol);
      setRiskFreeRate(p.config.r);
      setMaturity(p.config.T);
    }
  };

  const checklistSteps = [
    {
      id: 'step1',
      title: activeMode === 'portfolio'? 'Configure Markowitz QUBO & Penalty α': 'Configure Black-Scholes Parameters',
      desc: activeMode === 'portfolio'? 'Set budget B, risk aversion q, and verify Ising mapping.': 'Set spot, strike, and maturity parameters.',
      pass: activeMode === 'portfolio'? portfolioResult.feasible : spotPrice >0,
      hint: 'Ensure budget constraint B matches selected portfolio size.'
    },
    {
      id: 'step2',
      title: activeMode === 'portfolio'? 'Verify Feasibility & Constraint Repair': 'Option Payoff & CVaR Distribution',
      desc: activeMode === 'portfolio'? 'Verify raw vs post-repair 100% feasibility and greedy repair.': 'Verify log-normal distribution, 95% & 99% VaR, and CVaR tail risk.',
      pass: activeMode === 'portfolio'? portfolioResult.postRepairFeasibilityRate === 100 : optionsData.histogram.length >0,
      hint: 'Inspect raw vs repaired feasibility rates.'
    },
    {
      id: 'step3',
      title: activeMode === 'portfolio'? 'Benchmark Against Classical Markowitz': 'QAE Quadratic Speedup Scaling',
      desc: activeMode === 'portfolio'? 'Evaluate QAOA Sharpe ratio against classical brute force and greedy heuristic.': 'Observe O(1/N) QAE error decaying faster than Monte Carlo O(1/√N).',
      pass: activeMode === 'portfolio'? portfolioResult.sharpeRatio >0.4 : optionsData.convergenceData.length >= 5,
      hint: 'Run classical baseline comparisons.'
    }
  ];

  return (
 <div className="lab-page-container">
 {!embedded && (
 <LabHeader
        domain="Quantitative Finance"
        title="Quantum Finance & Risk Lab"
        status="ONLINE"
        drawerOpen={drawerOpen}
        onToggleDrawer={() =>setDrawerOpen(!drawerOpen)}
        onOpenComposer={handleOpenInComposer}
      />
 )}

{embedded && (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '8px 12px', marginBottom: '10px', background: '#0a0d12', border: '1px solid #1e2633', borderRadius: '6px' }}>
    <div style={{ fontSize: '0.73rem', color: '#e2e8f0', fontWeight: 700 }}>
      Preserved Classic Qiskit Finance Studio — Pillar A (Portfolio), Mode B (QAE Options, Greeks, Credit Risk &amp; Exotics), Mode C (MLQAE Risk)
    </div>
    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center', fontSize: '0.60rem', fontFamily: 'var(--lab-font-mono)' }}>
      <span style={{ padding: '2px 7px', borderRadius: '10px', background: 'rgba(59,130,246,0.14)', border: '1px solid rgba(59,130,246,0.42)', color: '#93c5fd', fontWeight: 700 }}>CLASSICAL</span>
      <span style={{ padding: '2px 7px', borderRadius: '10px', background: 'rgba(34,211,238,0.14)', border: '1px solid rgba(34,211,238,0.45)', color: '#67e8f9', fontWeight: 700 }}>QUANTUM (SIMULATED) · Statevector / Shot-based</span>
      <span style={{ padding: '2px 7px', borderRadius: '10px', background: 'rgba(245,158,11,0.14)', border: '1px solid rgba(245,158,11,0.45)', color: '#fbbf24', fontWeight: 700 }}>BROWSER FALLBACK (OFFLINE)</span>
      <button type="button" className="lab-btn lab-btn-secondary" style={{ fontSize: '0.64rem', padding: '4px 10px' }} onClick={() => setDrawerOpen((v) => !v)}>
        {drawerOpen ? 'Hide Classic Guide' : 'Classic Guided Lab'}
      </button>
    </div>
  </div>
)}
 <div className={`lab-workbench ${drawerOpen ? 'drawer-open': ''}`}>
        {/* Left Config Panel */}
 <aside className="lab-config-panel">
 <div>
 <div className="lab-section-title">
 <span>Finance Studio Mode</span>
 </div>
 <div className="lab-toggle-group">
 <button
                className={`lab-toggle-btn ${activeMode === 'portfolio'? 'active': ''}`}
                onClick={() =>setActiveMode('portfolio')}
              >
                Pillar A: Portfolio
 </button>
 <button
                className={`lab-toggle-btn ${activeMode === 'options'? 'active': ''}`}
                onClick={() =>setActiveMode('options')}
              >
                Mode B: QAE Options
 </button>
 <button
                className={`lab-toggle-btn ${activeMode === 'mlqae'? 'active': ''}`}
                onClick={() =>setActiveMode('mlqae')}
              >
                Mode C: MLQAE Risk
 </button>
 </div>
 </div>

          {activeMode === 'portfolio'&& (
 <>
              {/* Market Dataset Selection + Custom Upload */}
 <div>
 <div className="lab-section-title">
 <span>Market Dataset</span>
 <DiversificationTooltip />
 </div>
 <div className="lab-form-group" style={{ marginBottom: '8px' }}>
 <select
                    className="lab-select"
                    value={activeDatasetSource.type === 'custom' ? '__custom__' : datasetKey}
                    onChange={(e) => applyDatasetChange(e.target.value)}
                  >
                    {activeDatasetSource.type === 'custom' && (
                      <option value="__custom__">Custom: {activeDatasetSource.fileName} ({activeDatasetSource.assets.length})</option>
                    )}
 <option value="sp500">S&amp;P 500 Tech Giants (US Equities)</option>
 <option value="nifty50">NIFTY 50 Bluechip (Indian Equities)</option>
 <option value="bse_sensex">BSE SENSEX Heavyweights (India)</option>
 <option value="multi_asset">Multi-Asset Diversified (India + Global)</option>
 <option value="global">Global Multi-Asset Allocation</option>
 <option value="crypto">Digital Assets / DeFi Universe</option>
 <option value="stoxx50">EURO STOXX 50 Mega-Caps</option>
 </select>
 </div>
 <div style={{ display: 'flex', gap: '6px', marginBottom: '6px', flexWrap: 'wrap' }}>
   <label
     style={{
       flex: 1,
       textAlign: 'center',
       padding: '5px 8px',
       borderRadius: '4px',
       fontSize: '0.66rem',
       fontWeight: 700,
       fontFamily: 'var(--lab-font-mono)',
       cursor: 'pointer',
       color: '#67e8f9',
       background: 'rgba(12, 74, 110, 0.25)',
       border: '1px solid rgba(56, 189, 248, 0.42)',
     }}
   >
     Upload CSV / JSON
     <input type="file" accept=".csv,.tsv,.json,.txt,.xlsx,.xls" hidden onChange={(e) => { handleCustomFileInput(e.target.files?.[0]); e.target.value = ''; }} />
   </label>
   {activeDatasetSource.type === 'custom' && (
     <button
       type="button"
       onClick={() => applyDatasetChange(lastPresetKey || 'sp500')}
       style={{
         padding: '5px 8px',
         borderRadius: '4px',
         fontSize: '0.64rem',
         fontWeight: 700,
         fontFamily: 'var(--lab-font-mono)',
         cursor: 'pointer',
         color: '#fca5a5',
         background: 'rgba(239, 68, 68, 0.12)',
         border: '1px solid rgba(248, 113, 113, 0.42)',
       }}
     >
       Reset
     </button>
   )}
 </div>
 {uploadError && (
   <div style={{ fontSize: '0.64rem', color: '#fbbf24', marginBottom: '6px' }}>{uploadError}</div>
 )}
 <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)'}}>
                  {currentDataset.description}
 </div>
 </div>

              {/* Asset Pool Selection (with Asset Class Badges) */}
 <div>
 <div className="lab-section-title">
 <span>Asset Universe Pool</span>
 <span style={{ fontSize: '0.60rem', color: 'var(--lab-cyan)' }}>{selectedAssetIndices.length}/{currentDataset.assets.length} active</span>
 </div>
 <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', maxHeight: '210px', overflowY: 'auto'}}>
                  {currentDataset.assets.map((asset, idx) =>{
                    const isSelected = selectedAssetIndices.includes(idx);
                    return (
 <div
                        key={asset.id}
                        onClick={() =>handleToggleAsset(idx)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '6px',
                          padding: '5px 8px',
                          background: isSelected ? 'rgba(12, 74, 110, 0.22)': 'var(--lab-bg-input)',
                          border: `1px solid ${isSelected ? '#22d3ee': 'var(--lab-border)'}`,
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '0.70rem'
                        }}
                      >
 <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
   <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
     <span style={{ fontWeight: '700', color: isSelected ? '#67e8f9': 'var(--lab-text-primary)', fontFamily: 'var(--lab-font-mono)' }}>
       {asset.id}
     </span>
     <AssetClassBadge asset={asset} />
   </div>
   {asset.name && asset.name !== asset.id && (
     <span style={{ fontSize: '0.60rem', color: 'var(--lab-text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
       {asset.name}
     </span>
   )}
 </div>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-text-secondary)', fontSize: '0.62rem', whiteSpace: 'nowrap' }}>
                          {asset.expectedReturn >= 0 ? '+' : ''}{(asset.expectedReturn * 100).toFixed(2)}% / σ={(asset.volatility * 100).toFixed(2)}%
 </span>
 </div>
                    );
                  })}
 </div>
 </div>

              {/* Risk & Budget Controls */}
 <div>
 <div className="lab-section-title">
 <span>Constraints & Penalties</span>
 </div>
 <div className="lab-form-group"style={{ marginBottom: '8px'}}>
 <label className="lab-label">
 <span>Risk Aversion (q):</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)'}}>{riskAversion.toFixed(2)}</span>
 </label>
 <input
                    type="range"
                    min="0.1"
                    max="2.0"
                    step="0.1"
                    value={riskAversion}
                    onChange={(e) =>setRiskAversion(Number(e.target.value))}
                    className="lab-slider"
                  />
 </div>

 <div className="lab-form-group"style={{ marginBottom: '8px'}}>
 <label className="lab-label">
 <span>Target Budget (B):</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)'}}>
                      {budgetConstraint} Assets
 </span>
 </label>
 <input
                    type="range"
                    min="2"
                    max={Math.min(5, selectedAssetIndices.length)}
                    value={budgetConstraint}
                    onChange={(e) =>setBudgetConstraint(Number(e.target.value))}
                    className="lab-slider"
                  />
 </div>

 <div className="lab-form-group">
 <label className="lab-label">
 <span>Penalty Weight (α):</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-amber)'}}>
                      α = {penaltyAlpha.toFixed(1)}
 </span>
 </label>
 <input
                    type="range"
                    min="0.5"
                    max="6.0"
                    step="0.5"
                    value={penaltyAlpha}
                    onChange={(e) =>setPenaltyAlpha(Number(e.target.value))}
                    className="lab-slider"
                  />
 </div>
 </div>

              {/* QAOA & Solver Parameters */}
 <div>
 <div className="lab-section-title">
 <span>QAOA Solver Configuration</span>
 </div>
 <div className="lab-form-group"style={{ marginBottom: '8px'}}>
 <label className="lab-label">
 <span>QAOA Depth (p):</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)'}}>p = {depthP}</span>
 </label>
 <input
                    type="range"
                    min="1"
                    max="4"
                    value={depthP}
                    onChange={(e) =>setDepthP(Number(e.target.value))}
                    className="lab-slider"
                  />
 </div>

 <div className="lab-form-group"style={{ marginBottom: '8px'}}>
 <label className="lab-label">Classical Optimizer</label>
 <select
                    className="lab-select"
                    value={optimizer}
                    onChange={(e) =>setOptimizer(e.target.value)}
                  >
 <option value="COBYLA">COBYLA (Constrained Simplex)</option>
 <option value="Nelder-Mead">Nelder-Mead (Downhill Simplex)</option>
 <option value="L-BFGS">L-BFGS (Quasi-Newton)</option>
 </select>
 </div>

 <div style={{ display: 'flex', gap: '8px', marginTop: '6px'}}>
 <button
                    className={`lab-toggle-btn ${warmStart ? 'active': ''}`}
                    onClick={() =>setWarmStart(!warmStart)}
                    style={{ flex: 1, fontSize: '0.68rem'}}
                  >
                    {warmStart ? 'Warm-Start': 'Zero-State'}
 </button>
 <button
                    className={`lab-toggle-btn ${noiseMode === 'depolarizing'? 'active': ''}`}
                    onClick={() =>setNoiseMode(noiseMode === 'ideal'? 'depolarizing': 'ideal')}
                    style={{ flex: 1, fontSize: '0.68rem'}}
                  >
                    {noiseMode === 'depolarizing'? 'WARN: Noisy NISQ': 'Ideal State'}
 </button>
 </div>
 </div>
 </>
          )}

          {activeMode === 'options'&& (
 <>
 <div>
 <div className="lab-section-title">
 <span>Option Parameters</span>
 </div>
 <div className="lab-form-group"style={{ marginBottom: '10px'}}>
 <label className="lab-label">
 <span>Spot Price (S₀):</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)'}}>${spotPrice}</span>
 </label>
 <input
                    type="range"
                    min="50"
                    max="200"
                    value={spotPrice}
                    onChange={(e) =>setSpotPrice(Number(e.target.value))}
                    className="lab-slider"
                  />
 </div>

 <div className="lab-form-group"style={{ marginBottom: '10px'}}>
 <label className="lab-label">
 <span>Strike Price (K):</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)'}}>${strikePrice}</span>
 </label>
 <input
                    type="range"
                    min="50"
                    max="200"
                    value={strikePrice}
                    onChange={(e) =>setStrikePrice(Number(e.target.value))}
                    className="lab-slider"
                  />
 </div>

 <div className="lab-form-group"style={{ marginBottom: '10px'}}>
 <label className="lab-label">
 <span>Volatility (σ):</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)'}}>{(volatility * 100).toFixed(0)}%</span>
 </label>
 <input
                    type="range"
                    min="0.05"
                    max="0.80"
                    step="0.05"
                    value={volatility}
                    onChange={(e) =>setVolatility(Number(e.target.value))}
                    className="lab-slider"
                  />
 </div>

 <div className="lab-form-group">
 <label className="lab-label">
 <span>Maturity (T):</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)'}}>{maturity} Years</span>
 </label>
 <input
                    type="range"
                    min="0.1"
                    max="2.0"
                    step="0.1"
                    value={maturity}
                    onChange={(e) =>setMaturity(Number(e.target.value))}
                    className="lab-slider"
                  />
 </div>
 </div>
 </>
          )}

          {activeMode === 'mlqae'&& (
 <>
 <div>
 <div className="lab-section-title">
 <span>MLQAE Configuration</span>
 </div>
 <div className="lab-form-group"style={{ marginBottom: '10px'}}>
 <label className="lab-label">
 <span>Target Tail Probability (a):</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)'}}>
                      {(mlqaeTargetProb * 100).toFixed(1)}%
 </span>
 </label>
 <input
                    type="range"
                    min="0.05"
                    max="0.95"
                    step="0.01"
                    value={mlqaeTargetProb}
                    onChange={(e) =>setMlqaeTargetProb(Number(e.target.value))}
                    className="lab-slider"
                  />
 </div>

 <div className="lab-form-group"style={{ marginBottom: '10px'}}>
 <label className="lab-label">
 <span>Shots Per Grover Power:</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)'}}>
                      {mlqaeShots} shots
 </span>
 </label>
 <input
                    type="range"
                    min="50"
                    max="500"
                    step="25"
                    value={mlqaeShots}
                    onChange={(e) =>setMlqaeShots(Number(e.target.value))}
                    className="lab-slider"
                  />
 </div>

 <div style={{ background: 'var(--lab-bg-subpanel)', padding: '8px', borderRadius: '4px', fontSize: '0.68rem', color: 'var(--lab-text-secondary)'}}>
 <span>Grover Powers: </span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)'}}>
                    m ∈ {'{0, 1, 2, 4, 8}'}
 </span>
 <div style={{ marginTop: '4px', color: 'var(--lab-text-muted)'}}>
                    Maximum Likelihood reconstruction eliminates QFT ancillae.
 </div>
 </div>
 </div>
 </>
          )}

 <div style={{ marginTop: 'auto', background: 'var(--lab-bg-subpanel)', padding: '8px', borderRadius: '4px', border: '1px solid var(--lab-border)'}}>
 <span style={{ fontSize: '0.66rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)'}}>
               QUANTUM FINANCE ENGINE
 </span>
 <p style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', margin: '4px 0 0 0'}}>
              Ising cost Hamiltonian H_C, variational QAOA, constraint repair, and MLQAE.
 </p>
 </div>
 </aside>

        {/* Center Workspace */}
 <main className="lab-center-workspace">
          {activeMode === 'portfolio'? (
 <>
              {/* Active Custom Dataset Card (shown only when a custom file is uploaded) */}
              {activeDatasetSource.type === 'custom' && (
                <div style={{ marginBottom: '12px' }}>
                  <ActiveDatasetCard
                    source={activeDatasetSource}
                    maxQubits={8}
                    selectedAssetIds={selectedAssetIndices.map((i) => currentDataset.assets[i]?.id).filter(Boolean)}
                    onResetToPreset={() => applyDatasetChange(lastPresetKey || 'sp500')}
                    onChangeMissingStrategy={(strat) => {
                      if (rawUploadState) {
                        try {
                          applyCustomPortfolioUpload(
                            rawUploadState.text,
                            rawUploadState.fileName,
                            strat,
                            selectedAssetIndices.map((i) => currentDataset.assets[i]?.id).filter(Boolean),
                          );
                        } catch (err) {
                          setUploadError(String(err?.message || err));
                        }
                      }
                    }}
                    onToggleQaoaAsset={(id) => {
                      const idx = currentDataset.assets.findIndex((a) => a.id === id);
                      if (idx >= 0) handleToggleAsset(idx);
                    }}
                  />
                </div>
              )}

              {/* Top KPI Telemetry Grid */}
 <div className="lab-kpi-grid">
 <MetricKpiCard
                  label="Expected Return"
                  value={`${portfolioResult.expectedReturn >= 0 ? '+' : ''}${portfolioResult.expectedReturn.toFixed(2)}%`}
                  subtext="Annualized E[R]"
                  highlight="emerald"
                />
 <MetricKpiCard
                  label="Portfolio Volatility"
                  value={`${portfolioResult.volatility.toFixed(2)}%`}
                  subtext="Standard Deviation (σ)"
                  highlight="cyan"
                />
 <MetricKpiCard
                  label="Sharpe Ratio"
                  value={portfolioResult.sharpeRatio.toFixed(2)}
                  subtext="Rf = 4.0% Benchmark"
                  highlight="emerald"
                />
 <MetricKpiCard
                  label="Feasibility & Repair"
                  value={portfolioResult.postRepairFeasibilityRate === 100 ? '100.0% FEASIBLE': 'INFEASIBLE'}
                  subtext={`Raw QAOA: ${portfolioResult.rawFeasibilityRate.toFixed(1)}% → ${portfolioResult.postRepairFeasibilityRate.toFixed(1)}%`}
                  highlight="emerald"
                />
 </div>

              {/* Sub-Tabs Navigation */}
 <div style={{ display: 'flex', gap: '8px', marginBottom: '1.25rem', borderBottom: '1px solid var(--lab-border)', paddingBottom: '8px'}}>
 <button
                  className={`lab-toggle-btn ${portfolioSubTab === 'overview'? 'active': ''}`}
                  onClick={() =>setPortfolioSubTab('overview')}
                >
                   Efficient Frontier & Allocation
 </button>
 <button
                  className={`lab-toggle-btn ${portfolioSubTab === 'baselines'? 'active': ''}`}
                  onClick={() =>setPortfolioSubTab('baselines')}
                >
                   Classical Baselines (Markowitz vs QAOA)
 </button>
 <button
                  className={`lab-toggle-btn ${portfolioSubTab === 'ising'? 'active': ''}`}
                  onClick={() =>setPortfolioSubTab('ising')}
                >
                   QUBO & Ising Hamiltonian (h_i, J_ij)
 </button>
 <button
                  className={`lab-toggle-btn ${portfolioSubTab === 'sensitivity'? 'active': ''}`}
                  onClick={() =>setPortfolioSubTab('sensitivity')}
                >
                   Penalty (α) Sensitivity Tool
 </button>
 <button
                  className={`lab-toggle-btn ${portfolioSubTab === 'blockDecomp'? 'active': ''}`}
                  onClick={() =>setPortfolioSubTab('blockDecomp')}
                >
                   Hybrid Block Decomposition
 </button>
 </div>

              {/* Sub-Tab 1: Overview (Frontier & Allocation) */}
              {portfolioSubTab === 'overview'&& (
 <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '1.25rem'}}>
                  {/* Markowitz Efficient Frontier Plot */}
                  <div className="lab-card" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '8px' }}>
                      <span className="lab-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span>Markowitz Efficient Frontier Curve</span>
                        <span style={{
                          fontSize: '0.66rem',
                          fontFamily: 'var(--lab-font-mono)',
                          color: '#f4f4f5',
                          background: 'rgba(255, 255, 255, 0.06)',
                          border: '1px solid rgba(255, 255, 255, 0.22)',
                          borderRadius: '4px',
                          padding: '1px 6px'
                        }}>
                          {currentDataset.name}
                        </span>
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: 'auto', flexShrink: 0 }}>
                        <button
                          onClick={() => setShowCalLine(v => !v)}
                          className={`lab-toggle-btn ${showCalLine ? 'active' : ''}`}
                          style={{ fontSize: '0.65rem', padding: '2px 7px', whiteSpace: 'nowrap' }}
                          title="Toggle Capital Allocation Line (r_f = 4.0%)"
                        >
                          CAL (r_f=4%)
                        </button>
                        <button
                          onClick={() => setShowAssetNodes(v => !v)}
                          className={`lab-toggle-btn ${showAssetNodes ? 'active' : ''}`}
                          style={{ fontSize: '0.65rem', padding: '2px 7px', whiteSpace: 'nowrap' }}
                          title="Toggle individual single-asset positions"
                        >
                          Assets
                        </button>
                      </div>
                    </div>

                    <div
                      ref={frontierContainerRef}
                      style={{
                        background: '#000000',
                        border: '1px solid rgba(148, 163, 184, 0.12)',
                        borderRadius: '6px',
                        position: 'relative',
                        height: '280px',
                        width: '100%',
                        overflow: 'hidden'
                      }}
                    >
                      {(() => {
                        const W = frontierBoxSize.width;
                        const H = frontierBoxSize.height;
                        const pad = { left: 48, right: 18, top: 18, bottom: 36 };
                        const plotW = Math.max(120, W - pad.left - pad.right);
                        const plotH = Math.max(100, H - pad.top - pad.bottom);

                        const exactVol = parseFloat(classicalBaselines?.exact?.volatility);
                        const exactRet = parseFloat(classicalBaselines?.exact?.expectedReturn);
                        const exactSharpe = parseFloat(classicalBaselines?.exact?.sharpeRatio);

                        const allPts = [
                          ...(frontierData.scatterPoints || []),
                          ...(frontierData.frontierCurve || []),
                          ...(showAssetNodes ? (frontierData.assetPoints || []) : []),
                          { volatility: portfolioResult.volatility, expectedReturn: portfolioResult.expectedReturn },
                          ...(Number.isFinite(exactVol) && Number.isFinite(exactRet) ? [{ volatility: exactVol, expectedReturn: exactRet }] : [])
                        ].filter(p => Number.isFinite(p.volatility) && Number.isFinite(p.expectedReturn));

                        const rawMinV = allPts.length ? Math.min(...allPts.map(p => p.volatility)) : 10;
                        const rawMaxV = allPts.length ? Math.max(...allPts.map(p => p.volatility)) : 35;
                        const rawMinR = allPts.length ? Math.min(...allPts.map(p => p.expectedReturn), showCalLine ? 4 : Infinity) : 5;
                        const rawMaxR = allPts.length ? Math.max(...allPts.map(p => p.expectedReturn)) : 30;

                        const vSpan = Math.max(4, rawMaxV - rawMinV);
                        const rSpan = Math.max(4, rawMaxR - rawMinR);
                        const vStep = vSpan > 35 ? 10 : vSpan > 15 ? 5 : 2;
                        const rStep = rSpan > 35 ? 10 : rSpan > 15 ? 5 : 2;

                        const minV = Math.floor((rawMinV - vSpan * 0.1) / vStep) * vStep;
                        const maxV = Math.ceil((rawMaxV + vSpan * 0.12) / vStep) * vStep;
                        const minR = Math.floor((rawMinR - rSpan * 0.1) / rStep) * rStep;
                        const maxR = Math.ceil((rawMaxR + rSpan * 0.14) / rStep) * rStep;

                        const toX = (vol) => pad.left + ((vol - minV) / Math.max(1e-6, maxV - minV)) * plotW;
                        const toY = (ret) => pad.top + plotH - ((ret - minR) / Math.max(1e-6, maxR - minR)) * plotH;

                        const xTicks = [];
                        for (let v = minV; v <= maxV + 0.01; v += vStep) xTicks.push(Number(v.toFixed(1)));
                        const yTicks = [];
                        for (let r = minR; r <= maxR + 0.01; r += rStep) yTicks.push(Number(r.toFixed(1)));

                        // Build smooth SVG path for Continuous Markowitz Frontier via Catmull-Rom -> Cubic Bezier
                        const curvePts = (frontierData.frontierCurve || []).map(pt => ({
                          ...pt,
                          px: toX(pt.volatility),
                          py: toY(pt.expectedReturn)
                        }));

                        let frontierPathD = '';
                        let areaPathD = '';
                        if (curvePts.length >= 2) {
                          frontierPathD = `M ${curvePts[0].px.toFixed(2)} ${curvePts[0].py.toFixed(2)}`;
                          for (let i = 0; i < curvePts.length - 1; i++) {
                            const p0 = curvePts[Math.max(0, i - 1)];
                            const p1 = curvePts[i];
                            const p2 = curvePts[i + 1];
                            const p3 = curvePts[Math.min(curvePts.length - 1, i + 2)];
                            const cp1x = p1.px + (p2.px - p0.px) / 6;
                            const cp1y = p1.py + (p2.py - p0.py) / 6;
                            const cp2x = p2.px - (p3.px - p1.px) / 6;
                            const cp2y = p2.py - (p3.py - p1.py) / 6;
                            frontierPathD += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.px.toFixed(2)} ${p2.py.toFixed(2)}`;
                          }
                          const lastPt = curvePts[curvePts.length - 1];
                          areaPathD = `${frontierPathD} L ${lastPt.px.toFixed(2)} ${(pad.top + plotH).toFixed(2)} L ${curvePts[0].px.toFixed(2)} ${(pad.top + plotH).toFixed(2)} Z`;
                        }

                        // Sharpe color scale for Monte Carlo feasible cloud
                        const sharpes = (frontierData.scatterPoints || []).map(p => p.sharpeRatio || 0);
                        const minSh = sharpes.length ? Math.min(...sharpes) : 0;
                        const maxSh = sharpes.length ? Math.max(...sharpes) : 1;
                        const getCloudColor = (sh) => {
                          const t = Math.max(0, Math.min(1, (sh - minSh) / Math.max(0.05, maxSh - minSh)));
                          if (t < 0.45) return 'rgba(100, 116, 139, 0.45)';
                          if (t < 0.78) return 'rgba(14, 165, 233, 0.55)';
                          return 'rgba(34, 211, 238, 0.75)';
                        };

                        // Build inspectable targets list for crosshair hover tooltip
                        const inspectablePts = [
                          ...(frontierData.scatterPoints || []).map(p => ({ ...p, kind: 'Feasible Portfolio', color: '#38bdf8' })),
                          ...curvePts.map(p => ({ ...p, kind: 'Efficient Frontier', color: '#00E5FF' })),
                          ...(showAssetNodes ? (frontierData.assetPoints || []).map(p => ({ ...p, kind: `Asset (${p.id})`, color: '#94a3b8' })) : []),
                          ...(frontierData.tangencyPoint ? [{ ...frontierData.tangencyPoint, kind: 'Max-Sharpe Tangency', color: '#f59e0b' }] : []),
                          ...(frontierData.gmvPoint ? [{ ...frontierData.gmvPoint, kind: 'Min-Variance (GMV)', color: '#60a5fa' }] : []),
                          ...(Number.isFinite(exactVol) ? [{ volatility: exactVol, expectedReturn: exactRet, sharpeRatio: exactSharpe, kind: 'Classical Exact Optimum', color: '#cbd5e1' }] : []),
                          { volatility: portfolioResult.volatility, expectedReturn: portfolioResult.expectedReturn, sharpeRatio: portfolioResult.sharpeRatio, kind: 'QAOA Discrete Solution', color: '#10b981' }
                        ];

                        const handleSvgMouseMove = (e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const mx = e.clientX - rect.left;
                          const my = e.clientY - rect.top;
                          let best = null;
                          let bestD = 26 * 26;
                          for (const pt of inspectablePts) {
                            const sx = toX(pt.volatility);
                            const sy = toY(pt.expectedReturn);
                            const d2 = (mx - sx) * (mx - sx) + (my - sy) * (my - sy);
                            if (d2 < bestD) {
                              bestD = d2;
                              best = { ...pt, sx, sy };
                            }
                          }
                          setHoveredFrontierPt(best);
                        };

                        const qx = toX(portfolioResult.volatility);
                        const qy = toY(portfolioResult.expectedReturn);
                        const qaoaLabelLeft = qx > W - 155;

                        // Capital Allocation Line (r_f -> tangency -> right plot boundary)
                        const tan = frontierData.tangencyPoint;
                        const rf = frontierData.riskFreeRate || 4.0;
                        let calLine = null;
                        if (showCalLine && tan && tan.volatility > 0.1) {
                          const slope = (tan.expectedReturn - rf) / tan.volatility;
                          const xStart = Math.max(0, minV);
                          const yStart = rf + slope * xStart;
                          const xEnd = maxV;
                          const yEnd = rf + slope * xEnd;
                          calLine = { x1: toX(xStart), y1: toY(yStart), x2: toX(xEnd), y2: toY(yEnd) };
                        }

                        return (
                          <svg
                            width={W}
                            height={H}
                            viewBox={`0 0 ${W} ${H}`}
                            style={{ display: 'block', cursor: 'crosshair' }}
                            onMouseMove={handleSvgMouseMove}
                            onMouseLeave={() => setHoveredFrontierPt(null)}
                          >
                            <defs>
                              <linearGradient id="frontierAreaGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.16" />
                                <stop offset="100%" stopColor="#00E5FF" stopOpacity="0.0" />
                              </linearGradient>
                              <clipPath id="frontierPlotClip">
                                <rect x={pad.left} y={pad.top} width={plotW} height={plotH} />
                              </clipPath>
                            </defs>

                            {/* Gridlines & Ticks */}
                            {yTicks.map((rVal, idx) => {
                              const py = toY(rVal);
                              return (
                                <g key={`yt-${idx}`}>
                                  <line x1={pad.left} y1={py} x2={pad.left + plotW} y2={py} stroke="rgba(148, 163, 184, 0.09)" strokeDasharray="3 3" />
                                  <text x={pad.left - 7} y={py + 3} textAnchor="end" fill="#64748b" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                                    {rVal}%
                                  </text>
                                </g>
                              );
                            })}
                            {xTicks.map((vVal, idx) => {
                              const px = toX(vVal);
                              return (
                                <g key={`xt-${idx}`}>
                                  <line x1={px} y1={pad.top} x2={px} y2={pad.top + plotH} stroke="rgba(148, 163, 184, 0.09)" strokeDasharray="3 3" />
                                  <text x={px} y={pad.top + plotH + 14} textAnchor="middle" fill="#64748b" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                                    {vVal}%
                                  </text>
                                </g>
                              );
                            })}

                            {/* Primary Axes & Labels */}
                            <line x1={pad.left} y1={pad.top} x2={pad.left} y2={pad.top + plotH} stroke="rgba(148, 163, 184, 0.25)" strokeWidth="1" />
                            <line x1={pad.left} y1={pad.top + plotH} x2={pad.left + plotW} y2={pad.top + plotH} stroke="rgba(148, 163, 184, 0.25)" strokeWidth="1" />

                            <text
                              x={13}
                              y={pad.top + plotH / 2}
                              textAnchor="middle"
                              fill="#94a3b8"
                              fontSize="9.5"
                              fontFamily="JetBrains Mono, monospace"
                              transform={`rotate(-90, 13, ${pad.top + plotH / 2})`}
                            >
                              Expected Return μ (%)
                            </text>
                            <text
                              x={pad.left + plotW / 2}
                              y={H - 6}
                              textAnchor="middle"
                              fill="#94a3b8"
                              fontSize="9.5"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              Annualized Volatility σ (%)
                            </text>

                            <g clipPath="url(#frontierPlotClip)">
                              {/* Soft Gradient Under Frontier */}
                              {areaPathD && <path d={areaPathD} fill="url(#frontierAreaGrad)" />}

                              {/* Monte Carlo Feasible Portfolio Cloud */}
                              {(frontierData.scatterPoints || []).map((pt, i) => (
                                <circle
                                  key={i}
                                  cx={toX(pt.volatility)}
                                  cy={toY(pt.expectedReturn)}
                                  r="2.2"
                                  fill={getCloudColor(pt.sharpeRatio)}
                                />
                              ))}

                              {/* Capital Allocation Line (CAL) */}
                              {calLine && (
                                <line
                                  x1={calLine.x1}
                                  y1={calLine.y1}
                                  x2={calLine.x2}
                                  y2={calLine.y2}
                                  stroke="#f59e0b"
                                  strokeWidth="1.4"
                                  strokeDasharray="5 4"
                                  opacity="0.85"
                                />
                              )}

                              {/* Smooth Continuous Markowitz Efficient Frontier */}
                              {frontierPathD && (
                                <>
                                  <path d={frontierPathD} fill="none" stroke="rgba(0, 229, 255, 0.25)" strokeWidth="5.5" strokeLinecap="round" />
                                  <path d={frontierPathD} fill="none" stroke="#00E5FF" strokeWidth="2.4" strokeLinecap="round" />
                                </>
                              )}

                              {/* Individual Asset Markers */}
                              {showAssetNodes && (frontierData.assetPoints || []).map((asset, i) => {
                                const ax = toX(asset.volatility);
                                const ay = toY(asset.expectedReturn);
                                const flipLeft = ax > pad.left + plotW - 48;
                                return (
                                  <g key={`asset-${i}`}>
                                    <rect
                                      x={ax - 3}
                                      y={ay - 3}
                                      width="6"
                                      height="6"
                                      transform={`rotate(45 ${ax} ${ay})`}
                                      fill="#0f172a"
                                      stroke="#94a3b8"
                                      strokeWidth="1.4"
                                    />
                                    <text
                                      x={flipLeft ? ax - 7 : ax + 7}
                                      y={ay + 3}
                                      textAnchor={flipLeft ? 'end' : 'start'}
                                      fill="#94a3b8"
                                      fontSize="8.5"
                                      fontFamily="JetBrains Mono, monospace"
                                    >
                                      {asset.id}
                                    </text>
                                  </g>
                                );
                              })}

                              {/* Global Minimum Variance (GMV) Marker */}
                              {frontierData.gmvPoint && (
                                <circle
                                  cx={toX(frontierData.gmvPoint.volatility)}
                                  cy={toY(frontierData.gmvPoint.expectedReturn)}
                                  r="4.2"
                                  fill="#60a5fa"
                                  stroke="#0f172a"
                                  strokeWidth="1.5"
                                />
                              )}

                              {/* Max-Sharpe Tangency Portfolio Marker */}
                              {frontierData.tangencyPoint && (
                                <g>
                                  <circle
                                    cx={toX(frontierData.tangencyPoint.volatility)}
                                    cy={toY(frontierData.tangencyPoint.expectedReturn)}
                                    r="7.5"
                                    fill="rgba(245, 158, 11, 0.16)"
                                    stroke="#f59e0b"
                                    strokeWidth="1"
                                  />
                                  <circle
                                    cx={toX(frontierData.tangencyPoint.volatility)}
                                    cy={toY(frontierData.tangencyPoint.expectedReturn)}
                                    r="4"
                                    fill="#f59e0b"
                                    stroke="#ffffff"
                                    strokeWidth="1.2"
                                  />
                                </g>
                              )}

                              {/* Classical Exact Optimum Marker */}
                              {Number.isFinite(exactVol) && Number.isFinite(exactRet) && (
                                <rect
                                  x={toX(exactVol) - 4}
                                  y={toY(exactRet) - 4}
                                  width="8"
                                  height="8"
                                  rx="1.5"
                                  fill="#cbd5e1"
                                  stroke="#ffffff"
                                  strokeWidth="1.4"
                                />
                              )}

                              {/* QAOA Discrete Solution Highlight Pin */}
                              <g>
                                <circle cx={qx} cy={qy} r="10.5" fill="rgba(16, 185, 129, 0.22)" stroke="#10b981" strokeWidth="1" />
                                <circle cx={qx} cy={qy} r="5.5" fill="#10b981" stroke="#ffffff" strokeWidth="1.8" />
                                <g transform={`translate(${qaoaLabelLeft ? qx - 134 : qx + 12}, ${Math.max(pad.top + 2, Math.min(pad.top + plotH - 22, qy - 11))})`}>
                                  <rect
                                    width="122"
                                    height="19"
                                    rx="4"
                                    fill="rgba(0, 0, 0, 0.92)"
                                    stroke="rgba(16, 185, 129, 0.55)"
                                    strokeWidth="1"
                                  />
                                  <text
                                    x="61"
                                    y="12.5"
                                    textAnchor="middle"
                                    fill="#34d399"
                                    fontSize="9.5"
                                    fontWeight="600"
                                    fontFamily="JetBrains Mono, monospace"
                                  >
                                    QAOA (Sharpe {portfolioResult.sharpeRatio.toFixed(2)})
                                  </text>
                                </g>
                              </g>

                              {/* Interactive Hover Crosshair */}
                              {hoveredFrontierPt && (
                                <g pointerEvents="none">
                                  <line x1={hoveredFrontierPt.sx} y1={pad.top} x2={hoveredFrontierPt.sx} y2={pad.top + plotH} stroke="rgba(226, 232, 240, 0.3)" strokeDasharray="2 3" />
                                  <line x1={pad.left} y1={hoveredFrontierPt.sy} x2={pad.left + plotW} y2={hoveredFrontierPt.sy} stroke="rgba(226, 232, 240, 0.3)" strokeDasharray="2 3" />
                                  <circle cx={hoveredFrontierPt.sx} cy={hoveredFrontierPt.sy} r="5" fill={hoveredFrontierPt.color} stroke="#ffffff" strokeWidth="1.8" />
                                </g>
                              )}
                            </g>
                          </svg>
                        );
                      })()}

                      {/* Floating Hover Telemetry Tooltip */}
                      {hoveredFrontierPt && (
                        <div style={{
                          position: 'absolute',
                          top: '10px',
                          left: '58px',
                          pointerEvents: 'none',
                          background: 'rgba(0, 0, 0, 0.94)',
                          border: `1px solid ${hoveredFrontierPt.color || 'rgba(0, 229, 255, 0.4)'}`,
                          borderRadius: '6px',
                          padding: '6px 10px',
                          fontSize: '0.68rem',
                          fontFamily: 'var(--lab-font-mono)',
                          color: '#e2e8f0',
                          boxShadow: '0 6px 18px rgba(0, 0, 0, 0.55)'
                        }}>
                          <div style={{ color: hoveredFrontierPt.color, fontWeight: 700, marginBottom: '2px' }}>
                            {hoveredFrontierPt.kind}
                          </div>
                          <div style={{ display: 'flex', gap: '10px' }}>
                            <span>σ: <strong>{hoveredFrontierPt.volatility.toFixed(2)}%</strong></span>
                            <span>μ: <strong>{hoveredFrontierPt.expectedReturn.toFixed(2)}%</strong></span>
                            <span>Sharpe: <strong>{Number(hoveredFrontierPt.sharpeRatio).toFixed(2)}</strong></span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Comprehensive Legend Strip */}
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '8px',
                      fontSize: '0.68rem',
                      color: 'var(--lab-text-muted)',
                      fontFamily: 'var(--lab-font-mono)'
                    }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#22d3ee', display: 'inline-block' }} />
                        Feasible Cloud
                      </span>
                      <span style={{ color: '#00E5FF' }}>― Efficient Frontier</span>
                      {showCalLine && <span style={{ color: '#f59e0b' }}>┄ CAL / Max-Sharpe</span>}
                      <span style={{ color: '#60a5fa' }}>● GMV</span>
                      <span style={{ color: '#cbd5e1' }}>■ Classical Exact</span>
                      <span style={{ color: 'var(--lab-emerald)' }}>● QAOA Discrete</span>
                    </div>
                  </div>

                  {/* Selected Asset Allocation & Constraint Repair Card */}
 <div className="lab-card">
 <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px 8px' }}>
 <span className="lab-card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
 <span>Optimal Quantum Allocation</span>
 <DiversificationTooltip />
 </span>
 <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
   <span style={{ fontSize: '0.66rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)', whiteSpace: 'nowrap' }}>
     Budget B = {budgetConstraint}
   </span>
   <DownloadCsvButton
     label="CSV"
     onClick={() => exportRowsToCsv(
       `allocation_${(activeDatasetSource.name || datasetKey).replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`,
       ['dataset', 'ticker', 'name', 'asset_class', 'expected_return_pct', 'volatility_pct', 'weight_pct'],
       portfolioResult.selectedAssets.map((a) => [
         activeDatasetSource.fileName || currentDataset.name,
         a.id,
         a.name || a.id,
         a.assetClass || a.sector || 'Equity',
         (a.expectedReturn * 100).toFixed(2),
         (a.volatility * 100).toFixed(2),
         (100 / Math.max(1, portfolioResult.selectedAssets.length)).toFixed(2),
       ]),
     )}
   />
   <button
     type="button"
     onClick={handleExportPortfolioJson}
     style={{
       padding: '3px 7px',
       fontSize: '0.59rem',
       fontWeight: 600,
       fontFamily: 'var(--lab-font-mono)',
       color: '#cbd5e1',
       background: '#05070b',
       border: '1px solid rgba(148,163,184,0.3)',
       borderRadius: '4px',
       cursor: 'pointer',
     }}
   >
     JSON
   </button>
 </div>
 </div>

 <div style={{ display: 'flex', flexDirection: 'column', gap: '8px'}}>
                      {portfolioResult.selectedAssets.map(asset =>(
 <div
                          key={asset.id}
                          style={{
                            background: 'var(--lab-bg-subpanel)',
                            border: '1px solid var(--lab-border)',
                            borderRadius: '4px',
                            padding: '6px 10px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                          }}
                        >
 <div style={{ minWidth: 0 }}>
 <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
   <span style={{ fontWeight: '700', color: '#22d3ee', fontSize: '0.78rem', fontFamily: 'var(--lab-font-mono)' }}>
     {asset.id}
   </span>
   <AssetClassBadge asset={asset} />
 </div>
 <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)', marginTop: '2px' }}>
                              {asset.name}
 </div>
 </div>
 <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
 <div style={{ fontFamily: 'var(--lab-font-mono)', fontWeight: '600', color: 'var(--lab-emerald)', fontSize: '0.78rem'}}>
                              {asset.expectedReturn >= 0 ? '+' : ''}{(asset.expectedReturn * 100).toFixed(2)}%
 </div>
 <div style={{ fontSize: '0.62rem', color: 'var(--lab-text-muted)'}}>
                              Vol: {(asset.volatility * 100).toFixed(2)}%
 </div>
 </div>
 </div>
                      ))}

                      {/* Constraint Repair Telemetry Box */}
 <div style={{ marginTop: '6px', padding: '6px 8px', background: 'var(--lab-bg-input)', borderRadius: '4px', fontSize: '0.68rem', border: '1px solid var(--lab-border)'}}>
 <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>Sampled Raw Bitstring:</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: portfolioResult.wasRepaired ? 'var(--lab-amber)': 'var(--lab-emerald)'}}>
                            |{portfolioResult.rawBitstring}⟩
 </span>
 </div>
 <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>Post-Repair Bitstring:</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)'}}>
                            |{portfolioResult.repairedBitstring}⟩ ({portfolioResult.wasRepaired ? `Repaired ${portfolioResult.bitsRepaired} bit`: 'Valid'})
 </span>
 </div>
 <div style={{ display: 'flex', justifyContent: 'space-between'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>Feasibility Gain:</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)'}}>
                            {portfolioResult.rawFeasibilityRate.toFixed(1)}% → {portfolioResult.postRepairFeasibilityRate.toFixed(1)}% Feasible
 </span>
 </div>
 </div>
 </div>
 </div>
 </div>
              )}

              {/* Sub-Tab 2: Classical Baselines */}
              {portfolioSubTab === 'baselines'&& (
 <div className="lab-card">
 <div className="lab-card-header">
 <span className="lab-card-title">
 <span>Side-by-Side Classical vs Quantum Baselines</span>
 </span>
 <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)'}}>
                      Same Expected Returns & Covariance Matrix
 </span>
 </div>

 <p style={{ fontSize: '0.74rem', color: 'var(--lab-text-secondary)', margin: '0 0 10px 0'}}>
                    Compare Quantum QAOA against exact classical Quadratic Programming (Markowitz Brute Force) and a greedy heuristic.
 </p>

 <table className="lab-table">
 <thead>
 <tr>
 <th>Algorithm</th>
 <th>Expected Return</th>
 <th>Volatility (σ)</th>
 <th>Sharpe Ratio</th>
 <th>Feasibility</th>
 <th>Solve Time</th>
 </tr>
 </thead>
 <tbody>
 <tr>
 <td style={{ color: 'var(--lab-cyan)', fontWeight: '600'}}>
                          {classicalBaselines.qaoa.name}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)'}}>
                          {classicalBaselines.qaoa.expectedReturn}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>
                          {classicalBaselines.qaoa.volatility}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)', fontWeight: '600', color: 'var(--lab-cyan)'}}>
                          {classicalBaselines.qaoa.sharpeRatio}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)'}}>
                          {classicalBaselines.qaoa.feasibility}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>
                          {classicalBaselines.qaoa.solveTime}
 </td>
 </tr>
 <tr>
 <td>{classicalBaselines.exact.name}</td>
 <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)'}}>
                          {classicalBaselines.exact.expectedReturn}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>
                          {classicalBaselines.exact.volatility}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)', fontWeight: '600'}}>
                          {classicalBaselines.exact.sharpeRatio}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>
                          {classicalBaselines.exact.feasibility}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>
                          {classicalBaselines.exact.solveTime}
 </td>
 </tr>
 <tr>
 <td>{classicalBaselines.greedy.name}</td>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>
                          {classicalBaselines.greedy.expectedReturn}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>
                          {classicalBaselines.greedy.volatility}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>
                          {classicalBaselines.greedy.sharpeRatio}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>
                          {classicalBaselines.greedy.feasibility}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>
                          {classicalBaselines.greedy.solveTime}
 </td>
 </tr>
 </tbody>
 </table>
 </div>
              )}

              {/* Sub-Tab 3: QUBO & Ising Hamiltonian */}
              {portfolioSubTab === 'ising'&& (
 <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '1.25rem'}}>
                  {/* Pauli-Z Cost Hamiltonian Table */}
 <div className="lab-card">
 <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '6px' }}>
 <span className="lab-card-title">
 <span>Pauli-Z Cost Hamiltonian H_C</span>
 </span>
 <span style={{ fontSize: '0.66rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)'}}>
                        {isingData.pauliStrings.filter((t) => !t.pauli.includes('Z', 2)).length} linear Zᵢ + {isingData.pauliStrings.filter((t) => t.pauli.includes('Z', 2)).length} ZZ · xᵢ = (1 − Zᵢ)/2
 </span>
 </div>

 <div style={{ maxHeight: '360px', overflowY: 'auto'}}>
 <table className="lab-table">
 <thead>
 <tr>
 <th>Pauli String</th>
 <th>Coeff (Ha)</th>
 <th>Description</th>
 </tr>
 </thead>
 <tbody>
                          {isingData.pauliStrings.map((term) =>(
 <tr key={term.pauli}>
 <td style={{ fontFamily: 'var(--lab-font-mono)', color: term.pauli.includes('Z', 2) ? '#38bdf8' : '#22d3ee', fontWeight: '600'}}>
                                {term.pauli}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>
                                {Number(term.coeff).toFixed(4)}
 </td>
 <td style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)'}}>
                                {term.label}
 </td>
 </tr>
                          ))}
 </tbody>
 </table>
 </div>
 </div>

                  {/* QUBO Matrix View & Convergence */}
 <div className="lab-card">
 <div className="lab-card-header">
 <span className="lab-card-title">
 <span>QAOA Convergence Loop ({optimizer})</span>
 </span>
 <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)'}}>
                        p = {depthP}
 </span>
 </div>

 <div style={{ display: 'flex', flexDirection: 'column', gap: '8px'}}>
 <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '110px', background: 'var(--lab-bg-subpanel)', padding: '8px', borderRadius: '4px'}}>
                        {portfolioResult.convergenceTrajectory.map((step, idx) =>(
 <div
                            key={idx}
                            style={{
                              flex: 1,
                              height: `${Math.min(100, Math.max(15, (Math.abs(step.energy) / 4) * 100))}%`,
                              background: 'var(--lab-cyan)',
                              borderRadius: '2px',
                              opacity: 0.85
                            }}
                            title={`Iter ${step.iteration}: E=${step.energy}, γ=${step.gamma}, β=${step.beta}`}
                          />
                        ))}
 </div>

 <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--lab-text-muted)'}}>
 <span>Iter 1: E={portfolioResult.convergenceTrajectory[0]?.energy}</span>
 <span style={{ color: 'var(--lab-emerald)'}}>Iter 15: Converged (E={portfolioResult.quboEnergy})</span>
 </div>
 </div>
 </div>
 </div>
              )}

              {/* Sub-Tab 4: Penalty (α) Sensitivity Tool */}
              {portfolioSubTab === 'sensitivity'&& (
 <div className="lab-card">
 <div className="lab-card-header">
 <span className="lab-card-title">
 <span>Penalty Weight (α) Sensitivity Analyzer</span>
 </span>
 <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-amber)'}}>
                      Optimal Sweet Spot Identification
 </span>
 </div>

 <p style={{ fontSize: '0.74rem', color: 'var(--lab-text-secondary)', margin: '0 0 10px 0'}}>
                    If α is too low, budget constraints break (infeasible solutions). If α is too high, the penalty dominates the objective, hurting the Sharpe ratio.
 </p>

 <table className="lab-table">
 <thead>
 <tr>
 <th>Penalty (α)</th>
 <th>Feasibility Rate</th>
 <th>Sharpe Ratio</th>
 <th>Expected Return</th>
 <th>Status</th>
 </tr>
 </thead>
 <tbody>
                      {sensitivityData.map((row, idx) =>(
 <tr key={idx} style={{ background: row.isOptimal ? 'rgba(0, 229, 255, 0.08)': 'transparent'}}>
 <td style={{ fontFamily: 'var(--lab-font-mono)', fontWeight: '600', color: row.isOptimal ? 'var(--lab-cyan)': 'var(--lab-text-primary)'}}>
                            α = {row.alpha.toFixed(1)}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)', color: row.feasibilityRate >= 70 ? 'var(--lab-emerald)': 'var(--lab-amber)'}}>
                            {Number(row.feasibilityRate).toFixed(1)}%
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>
                            {Number(row.sharpeRatio).toFixed(2)}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>
                            {row.expectedReturn >= 0 ? '+' : ''}{Number(row.expectedReturn).toFixed(2)}%
 </td>
 <td style={{ fontSize: '0.72rem', color: row.isOptimal ? 'var(--lab-cyan)': 'var(--lab-text-muted)'}}>
                            {row.isOptimal ? 'Active / Sweet Spot': row.alpha < 2.0 ? 'Under-penalized': 'Over-penalized'}
 </td>
 </tr>
                      ))}
 </tbody>
 </table>
 </div>
              )}

              {/* Sub-Tab 5: Hybrid Block Decomposition */}
              {portfolioSubTab === 'blockDecomp'&& (
 <div className="lab-card">
 <div className="lab-card-header">
 <span className="lab-card-title">
 <span>Hybrid Block Decomposition (Clustered Scaling)</span>
 </span>
 <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)'}}>
                      NISQ Scalability
 </span>
 </div>

 <p style={{ fontSize: '0.74rem', color: 'var(--lab-text-secondary)', margin: '0 0 10px 0'}}>
                    Clusters correlated assets into independent sub-blocks, solves each sub-problem on NISQ-sized QAOA registers ({blockDecompResult.totalQubitsPerSubproblem} qubits), and stitches the global portfolio allocation classically.
 </p>

 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px'}}>
 <div style={{ background: 'var(--lab-bg-subpanel)', padding: '10px', borderRadius: '4px'}}>
 <div style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)'}}>Block 1 (Core Sub-problem):</div>
 <div style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)', fontWeight: '600', marginTop: '4px'}}>
                        {blockDecompResult.blockAAssets.join(', ')}
 </div>
 </div>
 <div style={{ background: 'var(--lab-bg-subpanel)', padding: '10px', borderRadius: '4px'}}>
 <div style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)'}}>Block 2 (Complementary Sub-problem):</div>
 <div style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)', fontWeight: '600', marginTop: '4px'}}>
                        {blockDecompResult.blockBAssets.join(', ')}
 </div>
 </div>
 </div>

 <div style={{ display: 'flex', gap: '12px', marginTop: '12px', fontSize: '0.74rem'}}>
 <div style={{ flex: 1, background: 'var(--lab-bg-input)', padding: '8px', borderRadius: '4px'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>Combined Expected Return: </span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)'}}>{blockDecompResult.expectedReturn >= 0 ? '+' : ''}{blockDecompResult.expectedReturn.toFixed(2)}%</span>
 </div>
 <div style={{ flex: 1, background: 'var(--lab-bg-input)', padding: '8px', borderRadius: '4px'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>Combined Sharpe Ratio: </span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)'}}>{blockDecompResult.sharpeRatio.toFixed(2)}</span>
 </div>
 <div style={{ flex: 1, background: 'var(--lab-bg-input)', padding: '8px', borderRadius: '4px'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>Tracking Error vs Exact: </span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-text-primary)'}}>{blockDecompResult.trackingErrorVsExact}</span>
 </div>
 </div>
 </div>
              )}
 </>
          ) : (
 <>
              {/* Mode B: Options & QAE KPIs */}
 <div className="lab-kpi-grid">
 <MetricKpiCard
                  label="Black-Scholes Price"
                  value={`$${bsBenchmark.price.toFixed(2)}`}
                  subtext="Exact Analytical Benchmark"
                  highlight="cyan"
                />
 <MetricKpiCard
                  label="Delta (Δ) & Gamma (Γ)"
                  value={`Δ ${bsBenchmark.delta.toFixed(2)}`}
                  subtext={`Γ = ${bsBenchmark.gamma.toFixed(3)}`}
                  highlight="emerald"
                />
 <MetricKpiCard
                  label="Value at Risk (VaR)"
                  value={`$${optionsData.var95}`}
                  subtext={`95% VaR (99% VaR: $${optionsData.var99})`}
                  highlight="amber"
                />
 <MetricKpiCard
                  label="Conditional VaR (CVaR)"
                  value={`$${optionsData.cvar95}`}
                  subtext={`95% CVaR (99% CVaR: $${optionsData.cvar99})`}
                  highlight="red"
                />
 </div>

              {/* Payoff Histogram & QAE Convergence Log-Log Chart Grid */}
 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem'}}>
                {/* Payoff Distribution Histogram */}
 <div className="lab-card">
 <div className="lab-card-header">
 <span className="lab-card-title">
 <span>Terminal Price & Payoff Distribution</span>
 </span>
 <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)'}}>
                      Strike K = ${strikePrice}
 </span>
 </div>

 <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '170px', background: '#000000', padding: '10px', borderRadius: '4px'}}>
                    {optionsData.histogram.map((bin, idx) =>(
 <div
                        key={idx}
                        style={{
                          flex: 1,
                          height: `${Math.min(100, bin.probability * 6)}%`,
                          background: bin.inTheMoney ? 'var(--lab-emerald)': 'var(--lab-border)',
                          borderRadius: '2px',
                          opacity: 0.85
                        }}
                        title={`Spot $${bin.spotPrice}: ${bin.probability}% prob, Payoff: $${bin.payoff}`}
                      />
                    ))}
 </div>

 <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--lab-text-muted)'}}>
 <span>Out of Money</span>
 <span style={{ color: 'var(--lab-emerald)'}}>In the Money (Payoff &gt; 0)</span>
 </div>
 </div>

                {/* QAE Convergence Rate Log-Log Chart */}
 <div className="lab-card">
 <div className="lab-card-header">
 <span className="lab-card-title">
 <span>Convergence: QAE O(1/N) vs Monte Carlo O(1/√N)</span>
 </span>
 <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)'}}>
                      Quadratic Speedup
 </span>
 </div>

 <table className="lab-table">
 <thead>
 <tr>
 <th>Samples (N)</th>
 <th>Monte Carlo Error</th>
 <th>QAE Error</th>
 <th>Speedup</th>
 </tr>
 </thead>
 <tbody>
                      {optionsData.convergenceData.slice(1, 6).map((row, idx) =>(
 <tr key={idx}>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>{row.samples}</td>
 <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-amber)'}}>
                            ${row.mcError}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)', fontWeight: '600'}}>
                            ${row.qaeError}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)'}}>
                            {row.speedupFactor}x Faster
 </td>
 </tr>
                      ))}
 </tbody>
 </table>
 </div>
 </div>

              {/* Quantum Greeks & Credit Risk Simulation Grid */}
 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: '1.25rem', marginTop: '1.25rem'}}>
                {/* Quantum Greeks Card */}
 <div className="lab-card">
 <div className="lab-card-header">
 <span className="lab-card-title">
 <span>Quantum Greeks Estimation (MLQAE Differentials)</span>
 </span>
 <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)'}}>
                      O(1/ε) QUADRATIC ADVANTAGE
 </span>
 </div>
 <p style={{ margin: '0 0 10px 0', fontSize: '0.71rem', color: 'var(--lab-text-secondary)'}}>
                    Computes financial price sensitivity metrics (Greeks) via finite difference perturbations over the quantum amplitude estimation engine (arxiv:1806.06893).
 </p>
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '8px'}}>
 <div style={{ background: 'var(--lab-bg-subpanel)', padding: '6px 8px', borderRadius: '4px', textAlign: 'center'}}>
 <div style={{ fontSize: '0.62rem', color: 'var(--lab-text-secondary)'}}>Delta (∂V/∂S)</div>
 <div style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)', fontWeight: 'bold'}}>{quantumGreeks.greeks.delta}</div>
 </div>
 <div style={{ background: 'var(--lab-bg-subpanel)', padding: '6px 8px', borderRadius: '4px', textAlign: 'center'}}>
 <div style={{ fontSize: '0.62rem', color: 'var(--lab-text-secondary)'}}>Gamma (∂²V/∂S²)</div>
 <div style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)', fontWeight: 'bold'}}>{quantumGreeks.greeks.gamma}</div>
 </div>
 <div style={{ background: 'var(--lab-bg-subpanel)', padding: '6px 8px', borderRadius: '4px', textAlign: 'center'}}>
 <div style={{ fontSize: '0.62rem', color: 'var(--lab-text-secondary)'}}>Vega (∂V/∂σ)</div>
 <div style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-amber)', fontWeight: 'bold'}}>{quantumGreeks.greeks.vega}</div>
 </div>
 </div>
 <div style={{ display: 'flex', justifyContent: 'space-between', background: 'var(--lab-bg-subpanel)', padding: '6px 10px', borderRadius: '4px', fontSize: '0.68rem'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>Theta: <strong style={{ color: 'var(--lab-text-primary)'}}>{quantumGreeks.greeks.theta}/day</strong></span>
 <span style={{ color: 'var(--lab-text-secondary)'}}>Rho: <strong style={{ color: 'var(--lab-text-primary)'}}>{quantumGreeks.greeks.rho}/1%</strong></span>
 </div>
 </div>

                {/* Credit Risk Gaussian Copula Card */}
 <div className="lab-card">
 <div className="lab-card-header">
 <span className="lab-card-title">
 <span>Woerner & Egger Credit Risk Engine (Gaussian Copula)</span>
 </span>
 <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)'}}>
                      {creditRisk.quantumSpeedup.speedupFactor}
 </span>
 </div>
 <p style={{ margin: '0 0 10px 0', fontSize: '0.71rem', color: 'var(--lab-text-secondary)'}}>
                    Simulates loan default probabilities via Gaussian copula latent factor model with MLQAE quadratic speedup for tail events (arxiv:1806.06893).
 </p>
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '8px'}}>
 <div style={{ background: 'var(--lab-bg-subpanel)', padding: '6px 8px', borderRadius: '4px', textAlign: 'center'}}>
 <div style={{ fontSize: '0.62rem', color: 'var(--lab-text-secondary)'}}>Expected Loss (EL)</div>
 <div style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)', fontWeight: 'bold'}}>${creditRisk.expectedLoss.toLocaleString()}</div>
 </div>
 <div style={{ background: 'var(--lab-bg-subpanel)', padding: '6px 8px', borderRadius: '4px', textAlign: 'center'}}>
 <div style={{ fontSize: '0.62rem', color: 'var(--lab-text-secondary)'}}>VaR (99% Conf.)</div>
 <div style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-amber)', fontWeight: 'bold'}}>${Math.round(creditRisk.var99).toLocaleString()}</div>
 </div>
 <div style={{ background: 'var(--lab-bg-subpanel)', padding: '6px 8px', borderRadius: '4px', textAlign: 'center'}}>
 <div style={{ fontSize: '0.62rem', color: 'var(--lab-text-secondary)'}}>CVaR / Shortfall</div>
 <div style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-red)', fontWeight: 'bold'}}>${Math.round(creditRisk.cvar99).toLocaleString()}</div>
 </div>
 </div>
 <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-secondary)', background: 'var(--lab-bg-subpanel)', padding: '6px 8px', borderRadius: '4px', marginBottom: '8px' }}>
                    Queries: Classical MC requires <strong>{creditRisk.quantumSpeedup.classicalQueries.toLocaleString()}</strong> vs Quantum MLQAE <strong>{creditRisk.quantumSpeedup.quantumQueries}</strong> queries.
 </div>
 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', background: 'var(--lab-bg-subpanel)', padding: '6px 8px', borderRadius: '4px', fontSize: '0.66rem' }}>
   <select className="lab-select" style={{ width: 'auto', fontSize: '0.64rem', padding: '2px 6px' }} value={selectedExotic} onChange={(e) => setSelectedExotic(e.target.value)}>
     <option value="bull-spread">Bull Spread</option>
     <option value="asian">Asian Avg</option>
     <option value="barrier">Barrier KO</option>
     <option value="basket">Basket</option>
     <option value="digital">Digital Call</option>
   </select>
   <span style={{ color: 'var(--lab-text-secondary)' }}>Exotic Payoff: <strong style={{ color: 'var(--lab-emerald)' }}>${exoticResult.payoff}</strong></span>
 </div>
 </div>
 </div>
 </>
          )}

          {activeMode === 'mlqae'&& (
 <>
              {/* Mode C: MLQAE KPIs */}
 <div className="lab-kpi-grid">
 <MetricKpiCard
                  label="Target Tail Amplitude"
                  value={`${(mlqaeResult.trueProbability * 100).toFixed(1)}%`}
                  subtext="True Distribution a = sin²(θ)"
                  highlight="cyan"
                />
 <MetricKpiCard
                  label="MLQAE Estimate"
                  value={`${(mlqaeResult.mlqaeEstimate * 100).toFixed(2)}%`}
                  subtext="Maximum Likelihood â"
                  highlight="emerald"
                />
 <MetricKpiCard
                  label="Estimation Error"
                  value={`${(mlqaeResult.estimationError * 100).toFixed(2)}%`}
                  subtext="|â - a| Reconstructed"
                  highlight={mlqaeResult.estimationError < 0.05 ? 'emerald': 'amber'}
                />
 <MetricKpiCard
                  label="Quantum Advantage"
                  value="Zero QFT"
                  subtext="3 Ancilla Qubits Saved"
                  highlight="emerald"
                />
 </div>

              {/* Grover Powers & Likelihood Maximization Grid */}
 <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '1.25rem'}}>
                {/* Grover Powers Table */}
 <div className="lab-card">
 <div className="lab-card-header">
 <span className="lab-card-title">
 <span>Grover Schedule Powers & Counts</span>
 </span>
 <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)'}}>
                      m_k ∈ {'{0, 1, 2, 4, 8}'}
 </span>
 </div>

 <table className="lab-table">
 <thead>
 <tr>
 <th>Grover Power (m)</th>
 <th>Rotations (2m+1)</th>
 <th>Counts / Shots</th>
 <th>Empirical P_m</th>
 </tr>
 </thead>
 <tbody>
                      {mlqaeResult.experimentalData.map((d, idx) =>(
 <tr key={idx}>
 <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)', fontWeight: '600'}}>
                            m = {d.power}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>{2 * d.power + 1} θ</td>
 <td style={{ fontFamily: 'var(--lab-font-mono)'}}>
                            {d.count1} / {d.shots}
 </td>
 <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)'}}>
                            {(d.empiricalProb * 100).toFixed(1)}%
 </td>
 </tr>
                      ))}
 </tbody>
 </table>
 <div style={{ fontSize: '0.66rem', color: 'var(--lab-text-muted)', marginTop: '8px'}}>
                    Each Grover schedule power amplifies eigenvalue phase θ by an odd factor (2m+1) for classical likelihood reconstruction.
 </div>
 </div>

                {/* Maximum Likelihood Reconstruction Info */}
 <div className="lab-card">
 <div className="lab-card-header">
 <span className="lab-card-title">
 <span>Likelihood Reconstruction Engine</span>
 </span>
 <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)'}}>
                      Suzuki et al. (2020)
 </span>
 </div>

 <div style={{ display: 'flex', flexDirection: 'column', gap: '10px'}}>
 <div style={{ background: 'var(--lab-bg-subpanel)', padding: '10px', borderRadius: '4px'}}>
 <div style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)'}}>Log-Likelihood Optimization:</div>
 <div style={{ fontSize: '0.82rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)', marginTop: '4px'}}>
                        ln L(a) = ∑ [h_k ln sin²((2m_k+1)θ) + (N_k - h_k) ln cos²((2m_k+1)θ)]
 </div>
 </div>

 <div style={{ background: 'var(--lab-bg-subpanel)', padding: '10px', borderRadius: '4px', fontSize: '0.74rem'}}>
 <div style={{ color: 'var(--lab-emerald)', fontWeight: '600', marginBottom: '4px'}}>
                        Hardware Efficiency Gains
 </div>
 <div style={{ color: 'var(--lab-text-secondary)', lineHeight: '1.4'}}>
                        Canonical QAE requires Quantum Phase Estimation (QPE) with controlled Grover operators and an inverse QFT register. MLQAE removes all ancillary evaluation qubits and deep multi-qubit controlled gates, achieving optimal Heisenberg-limited scaling directly on noisy intermediate-scale quantum (NISQ) hardware.
 </div>
 </div>
 </div>
 </div>
 </div>
 </>
          )}
 </main>
 </div>

      {drawerOpen && (
 <GuidedLabDrawer
          labName="Quantum Finance & Risk Lab"
          presets={presets}
          activePresetId={activePresetId}
          onSelectPreset={handleSelectPreset}
          onReset={() =>{
            setRiskAversion(0.5);
            setBudgetConstraint(3);
            setPenaltyAlpha(2.5);
          }}
          steps={checklistSteps}
          reportData={{
            mode: activeMode,
            dataset: datasetKey,
            portfolioResult: activeMode === 'portfolio'? portfolioResult : null,
            classicalBaselines: activeMode === 'portfolio'? classicalBaselines : null,
            optionsResult: activeMode === 'options'? {
              spotPrice,
              strikePrice,
              volatility,
              bsBenchmark,
              var95: optionsData.var95,
              cvar95: optionsData.cvar95,
              var99: optionsData.var99,
              cvar99: optionsData.cvar99
            } : null,
            mlqaeResult: activeMode === 'mlqae'? mlqaeResult : null
          }}
          onOpenComposer={handleOpenInComposer}
          onClose={() =>setDrawerOpen(false)}
        />
      )}

 {!embedded && <UnifiedNavbar session={session} />}
 </div>
  );
}
