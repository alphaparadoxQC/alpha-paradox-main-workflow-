import React, { useState } from 'react';
import { FINANCE_THEME } from './financeExport';
import AssetClassBadge from './AssetClassBadge';

export default function ActiveDatasetCard({
  source,
  onResetToPreset,
  onChangeMissingStrategy,
  selectedAssetIds = [],
  onToggleQaoaAsset,
  maxQubits = 6,
}) {
  const [schemaOpen, setSchemaOpen] = useState(false);

  if (!source || source.type !== 'custom') return null;

  const totalAssets = source.assets?.length || 0;
  const exceedsLimit = totalAssets > maxQubits;
  const corr = source.corrMatrix || [];

  const cellColor = (v) => {
    const c = Math.max(-1, Math.min(1, Number(v) || 0));
    if (c >= 0.7) return 'rgba(34, 211, 238, 0.42)';
    if (c >= 0.3) return 'rgba(2, 132, 199, 0.32)';
    if (c <= -0.15) return 'rgba(16, 185, 129, 0.28)';
    return 'rgba(148, 163, 184, 0.12)';
  };

  return (
    <div
      style={{
        background: 'linear-gradient(180deg, #06101b 0%, #05080f 100%)',
        border: '1px solid rgba(34, 211, 238, 0.42)',
        borderLeft: '3px solid #22d3ee',
        borderRadius: '7px',
        padding: '10px 13px',
        display: 'flex',
        flexDirection: 'column',
        gap: '9px',
      }}
    >
      {/* Top summary row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
          <span
            style={{
              padding: '2px 7px',
              borderRadius: '10px',
              fontSize: '0.57rem',
              fontWeight: 700,
              fontFamily: FINANCE_THEME.fontMono,
              background: 'rgba(34, 211, 238, 0.15)',
              border: '1px solid rgba(34, 211, 238, 0.5)',
              color: FINANCE_THEME.cyanLight,
              whiteSpace: 'nowrap',
            }}
          >
            CUSTOM DATASET ACTIVE
          </span>
          <strong style={{ fontSize: '0.78rem', color: '#f8fafc', fontFamily: FINANCE_THEME.fontMono }}>
            {source.fileName || source.name}
          </strong>
          <span style={{ fontSize: '0.60rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverMuted }}>
            #{source.hash}
          </span>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => setSchemaOpen((v) => !v)}
            style={{
              padding: '4px 9px',
              fontSize: '0.61rem',
              fontWeight: 600,
              fontFamily: FINANCE_THEME.fontMono,
              color: schemaOpen ? FINANCE_THEME.cyanLight : FINANCE_THEME.silverMid,
              background: schemaOpen ? 'rgba(12, 74, 110, 0.38)' : '#04060a',
              border: `1px solid ${schemaOpen ? FINANCE_THEME.cyan : FINANCE_THEME.borderStrong}`,
              borderRadius: '4px',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {schemaOpen ? '▾ Hide Schema & Correlation' : '▸ Data Quality & Schema Preview'}
          </button>
          <button
            type="button"
            onClick={onResetToPreset}
            style={{
              padding: '4px 9px',
              fontSize: '0.61rem',
              fontWeight: 700,
              fontFamily: FINANCE_THEME.fontMono,
              color: '#fca5a5',
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(248, 113, 113, 0.45)',
              borderRadius: '4px',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Reset to Preset
          </button>
        </div>
      </div>

      {/* Metadata pills */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '7px' }}>
        {[
          { k: 'File Name', v: source.fileName || source.name },
          { k: 'Rows Parsed', v: `${source.rowCount} / ${source.rawRowCount}` },
          { k: 'Assets Detected', v: `${totalAssets} assets` },
          { k: 'Date Range', v: source.dateRange || '—' },
        ].map((item) => (
          <div
            key={item.k}
            style={{
              background: '#030509',
              border: `1px solid ${FINANCE_THEME.border}`,
              borderRadius: '5px',
              padding: '6px 9px',
              minWidth: 0,
            }}
          >
            <div style={{ fontSize: '0.55rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverDim, textTransform: 'uppercase' }}>
              {item.k}
            </div>
            <div style={{ fontSize: '0.67rem', fontFamily: FINANCE_THEME.fontMono, fontWeight: 700, color: FINANCE_THEME.silver, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {item.v}
            </div>
          </div>
        ))}
      </div>

      {/* Non-blocking K-asset QAOA selector when N > maxQubits */}
      {exceedsLimit && (
        <div
          style={{
            background: 'rgba(245, 158, 11, 0.08)',
            border: '1px solid rgba(245, 158, 11, 0.38)',
            borderRadius: '5px',
            padding: '8px 10px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ fontSize: '0.64rem', color: FINANCE_THEME.amber, fontWeight: 700 }}>
            Hybrid Pre-Filter Active — {totalAssets} assets uploaded (browser QAOA qubit cap: {maxQubits})
          </div>
          <div style={{ fontSize: '0.60rem', color: FINANCE_THEME.silverMuted }}>
            All {totalAssets} uploaded assets stay visible below. Select up to {maxQubits} assets to optimize inside QAOA (default: top Sharpe-ranked subset).
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
            {source.assets.map((a) => {
              const active = selectedAssetIds.includes(a.id);
              const disabled = !active && selectedAssetIds.length >= maxQubits;
              return (
                <button
                  key={a.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onToggleQaoaAsset?.(a.id)}
                  style={{
                    padding: '3px 8px',
                    borderRadius: '4px',
                    fontSize: '0.60rem',
                    fontFamily: FINANCE_THEME.fontMono,
                    fontWeight: 700,
                    cursor: disabled ? 'not-allowed' : 'pointer',
                    opacity: disabled ? 0.45 : 1,
                    background: active ? 'rgba(34, 211, 238, 0.2)' : '#04060a',
                    border: `1px solid ${active ? FINANCE_THEME.cyan : FINANCE_THEME.border}`,
                    color: active ? '#f8fafc' : FINANCE_THEME.silverMuted,
                  }}
                >
                  {active ? '✓ ' : ''}{a.id}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Inline Data Quality & Schema Preview */}
      {schemaOpen && (
        <div
          style={{
            background: '#030509',
            border: `1px solid ${FINANCE_THEME.border}`,
            borderRadius: '6px',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ fontSize: '0.64rem', color: FINANCE_THEME.silverMid, fontFamily: FINANCE_THEME.fontMono }}>
              Missing values: <strong>{source.filledCells}</strong> forward-filled · <strong>{source.droppedRows}</strong> row(s) dropped · Freq: <strong>{source.annFactor === 12 ? 'Monthly' : source.annFactor === 52 ? 'Weekly' : 'Daily'} (×{source.annFactor})</strong>
            </div>
            {onChangeMissingStrategy && (
              <div style={{ display: 'flex', gap: '5px', alignItems: 'center', fontSize: '0.60rem', fontFamily: FINANCE_THEME.fontMono }}>
                <span style={{ color: FINANCE_THEME.silverDim }}>Missing Strategy:</span>
                {['ffill', 'drop'].map((strat) => (
                  <button
                    key={strat}
                    type="button"
                    onClick={() => onChangeMissingStrategy(strat)}
                    style={{
                      padding: '2px 8px',
                      borderRadius: '3px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: source.missingStrategy === strat ? 'rgba(34, 211, 238, 0.2)' : '#080c14',
                      border: `1px solid ${source.missingStrategy === strat ? FINANCE_THEME.cyan : FINANCE_THEME.border}`,
                      color: source.missingStrategy === strat ? '#f8fafc' : FINANCE_THEME.silverMuted,
                    }}
                  >
                    {strat === 'ffill' ? 'Forward-Fill' : 'Drop Rows'}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Parsed Columns Table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="lab-table" style={{ margin: 0, fontSize: '0.62rem' }}>
              <thead>
                <tr>
                  <th>Asset / Column</th>
                  <th>Asset Class</th>
                  <th style={{ textAlign: 'right' }}>Ann. Return (μ)</th>
                  <th style={{ textAlign: 'right' }}>Ann. Vol (σ)</th>
                  <th style={{ textAlign: 'right' }}>Missing Cells</th>
                  <th style={{ textAlign: 'center' }}>In QAOA</th>
                </tr>
              </thead>
              <tbody>
                {source.assets.map((a) => {
                  const inQaoa = selectedAssetIds.length ? selectedAssetIds.includes(a.id) : true;
                  return (
                    <tr key={a.id}>
                      <td style={{ fontFamily: FINANCE_THEME.fontMono, fontWeight: 700, color: FINANCE_THEME.silver }}>{a.id}</td>
                      <td><AssetClassBadge label={a.assetClass} /></td>
                      <td style={{ textAlign: 'right', fontFamily: FINANCE_THEME.fontMono, color: a.mu >= 0 ? FINANCE_THEME.emerald : FINANCE_THEME.red }}>
                        {(a.mu * 100).toFixed(2)}%
                      </td>
                      <td style={{ textAlign: 'right', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverMid }}>
                        {(a.vol * 100).toFixed(2)}%
                      </td>
                      <td style={{ textAlign: 'right', fontFamily: FINANCE_THEME.fontMono, color: a.missingCount > 0 ? FINANCE_THEME.amber : FINANCE_THEME.silverDim }}>
                        {a.missingCount || 0}
                      </td>
                      <td style={{ textAlign: 'center', fontFamily: FINANCE_THEME.fontMono, color: inQaoa ? FINANCE_THEME.cyan : FINANCE_THEME.silverDim }}>
                        {inQaoa ? 'YES' : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Computed Correlation Matrix Preview */}
          {corr.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <div style={{ fontSize: '0.60rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverMuted, marginBottom: '4px' }}>
                Computed Pairwise Correlation Matrix (ρᵢⱼ)
              </div>
              <table style={{ borderCollapse: 'separate', borderSpacing: '2px', fontSize: '0.59rem', fontFamily: FINANCE_THEME.fontMono }}>
                <thead>
                  <tr>
                    <th />
                    {source.assets.map((a) => (
                      <th key={a.id} style={{ padding: '3px 6px', color: FINANCE_THEME.silverMid }}>{a.id}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {corr.map((row, i) => (
                    <tr key={source.assets[i]?.id || i}>
                      <td style={{ padding: '3px 6px', color: FINANCE_THEME.silverMid, fontWeight: 700, textAlign: 'right' }}>{source.assets[i]?.id}</td>
                      {row.map((v, j) => (
                        <td
                          key={j}
                          style={{
                            padding: '4px 7px',
                            borderRadius: '3px',
                            textAlign: 'center',
                            background: cellColor(v),
                            color: '#f8fafc',
                            minWidth: '46px',
                          }}
                        >
                          {Number(v).toFixed(2)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
