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
    ? { bg: '#e0f2fe', border: '#7dd3fc', color: '#0369a1' }
    : solverType.includes('QUANTUM')
      ? { bg: '#eff6ff', border: '#93c5fd', color: '#1d4ed8' }
      : { bg: '#f1f5f9', border: '#cbd5e1', color: '#334155' };

  const pill = (label, value, colors = {}) => (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '3px 9px',
        borderRadius: '4px',
        background: colors.bg || '#f8fafc',
        border: `1px solid ${colors.border || '#d8e0ea'}`,
        fontFamily: FINANCE_THEME.fontMono,
        fontSize: '0.60rem',
        lineHeight: 1.35,
        whiteSpace: 'nowrap',
      }}
    >
      <span style={{ color: '#64748b', letterSpacing: '0.04em', textTransform: 'uppercase' }}>{label}</span>
      <span style={{ color: colors.color || '#0f172a', fontWeight: 700 }}>{value}</span>
    </div>
  );

  return (
    <div
      style={{
        background: '#f8fafc',
        border: '1px solid #d8e0ea',
        borderLeft: `3px solid ${isFallback ? '#b45309' : '#1d4ed8'}`,
        borderRadius: '5px',
        padding: '9px 13px',
        display: 'flex',
        flexDirection: 'column',
        gap: '7px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: isFallback ? '#d97706' : '#059669',
              boxShadow: 'none',
              flexShrink: 0,
            }}
          />
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0f172a', letterSpacing: '0.01em' }}>
            {title || 'Solver Provenance'}
          </span>
        </div>
        {lastRunInfo && (
          <span style={{ fontSize: '0.60rem', fontFamily: FINANCE_THEME.fontMono, color: '#475569' }}>
            Last run: {lastRunInfo.ts} · {lastRunInfo.ms} ms
          </span>
        )}
      </div>

      <div style={{ display: 'flex', gap: '7px', flexWrap: 'wrap', alignItems: 'center' }}>
        {pill('Execution Path', execPath, isFallback
          ? { bg: '#fffbeb', border: '#fcd34d', color: '#b45309' }
          : { bg: '#ecfdf5', border: '#a7f3d0', color: '#047857' })}
        {pill('Solver Type', solverType, solverColors)}
        {pill('Seed', String(data?.seed ?? params?.seed ?? seed), {
          bg: '#eff6ff',
          border: '#bfdbfe',
          color: '#1e40af',
        })}
        {pill('Dataset', `${datasetSource.length > 36 ? `${datasetSource.slice(0, 34)}…` : datasetSource} · #${dataHash}`, {
          bg: '#ffffff',
          border: '#d8e0ea',
          color: '#334155',
        })}
      </div>
    </div>
  );
}
