import React from 'react';
import { FINANCE_THEME, shortHash } from './financeExport';

function inferSolverType(data, fallbackLabel = '') {
  const txt = `${data?.quantum_provenance || ''} ${data?.solver_label || ''} ${fallbackLabel}`.toUpperCase();
  if (txt.includes('HARDWARE') || txt.includes('QPU')) return 'QUANTUM (HARDWARE)';
  if (txt.includes('QUANTUM') || txt.includes('QAOA') || txt.includes('VQE') || txt.includes('QAE') || txt.includes('QSVM') || txt.includes('QGAN')) {
    return 'QUANTUM (SIMULATED)';
  }
  return 'CLASSICAL';
}

export default function SolverProvenanceBanner({
  data,
  title,
  params = null,
  seed = 42,
  solverTypeOverride = null,
  lastRunInfo = null,
  activeDataset = null,
}) {
  const isFallback = data?.browser_fallback !== false;
  const execPath = isFallback ? 'BROWSER FALLBACK (OFFLINE)' : 'FASTAPI SCIENTIFIC BACKEND';
  const solverType = solverTypeOverride || inferSolverType(data);
  const isCustom = activeDataset?.type === 'custom';
  const datasetSource = isCustom
    ? `USER FILE: ${activeDataset.fileName || activeDataset.name}`
    : (data?.dataset_name || data?.data_source || data?.data_provenance || data?.scoring_data_provenance || 'BENCHMARK SYNTHETIC');
  const hashPayload = {
    module: data?.module,
    dataset: datasetSource,
    seed: data?.seed ?? params?.seed ?? seed,
    params,
  };
  const dataHash = isCustom && activeDataset?.hash ? activeDataset.hash : shortHash(hashPayload);

  const solverColors = solverType === 'QUANTUM (HARDWARE)'
    ? { bg: 'rgba(2, 132, 199, 0.24)', border: 'rgba(56, 189, 248, 0.6)', color: '#7dd3fc' }
    : solverType.includes('QUANTUM')
      ? { bg: 'rgba(34, 211, 238, 0.14)', border: 'rgba(34, 211, 238, 0.48)', color: '#67e8f9' }
      : { bg: 'rgba(148, 163, 184, 0.14)', border: 'rgba(148, 163, 184, 0.42)', color: '#e2e8f0' };

  const pill = (label, value, colors = {}) => (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '3px 9px',
        borderRadius: '4px',
        background: colors.bg || 'rgba(15, 23, 42, 0.72)',
        border: `1px solid ${colors.border || FINANCE_THEME.border}`,
        fontFamily: FINANCE_THEME.fontMono,
        fontSize: '0.60rem',
        lineHeight: 1.35,
        whiteSpace: 'nowrap',
      }}
    >
      <span style={{ color: FINANCE_THEME.silverDim, letterSpacing: '0.04em', textTransform: 'uppercase' }}>{label}</span>
      <span style={{ color: colors.color || FINANCE_THEME.silver, fontWeight: 700 }}>{value}</span>
    </div>
  );

  return (
    <div
      style={{
        background: 'linear-gradient(90deg, #04070d 0%, #080d16 55%, #050a12 100%)',
        border: `1px solid ${FINANCE_THEME.borderStrong}`,
        borderLeft: `3px solid ${isFallback ? FINANCE_THEME.amber : FINANCE_THEME.cyan}`,
        borderRadius: '6px',
        padding: '10px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: isFallback ? FINANCE_THEME.amber : FINANCE_THEME.emerald,
              boxShadow: `0 0 8px ${isFallback ? 'rgba(251,191,36,0.6)' : 'rgba(52,211,153,0.65)'}`,
              flexShrink: 0,
            }}
          />
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: FINANCE_THEME.silver, letterSpacing: '0.02em' }}>
            {title || 'Solver Provenance'}
          </span>
        </div>
        {lastRunInfo && (
          <span style={{ fontSize: '0.60rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverMuted }}>
            Last run: {lastRunInfo.ts} · {lastRunInfo.ms} ms
          </span>
        )}
      </div>

      <div style={{ display: 'flex', gap: '7px', flexWrap: 'wrap', alignItems: 'center' }}>
        {pill('Execution Path', execPath, isFallback
          ? { bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.45)', color: '#fbbf24' }
          : { bg: 'rgba(16,185,129,0.12)', border: 'rgba(16,185,129,0.45)', color: '#34d399' })}
        {pill('Solver Type', solverType, solverColors)}
        {pill('Seed', String(data?.seed ?? params?.seed ?? seed), {
          bg: 'rgba(12, 74, 110, 0.24)',
          border: 'rgba(56, 189, 248, 0.32)',
          color: '#bae6fd',
        })}
        {pill('Dataset', `${datasetSource.length > 36 ? `${datasetSource.slice(0, 34)}…` : datasetSource} · #${dataHash}`, {
          bg: 'rgba(148,163,184,0.08)',
          border: 'rgba(148,163,184,0.28)',
          color: '#cbd5e1',
        })}
      </div>
    </div>
  );
}
