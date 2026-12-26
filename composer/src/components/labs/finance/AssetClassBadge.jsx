import React, { useState } from 'react';
import { FINANCE_THEME } from './financeExport';

const CLASS_STYLES = {
  Equity: { bg: '#eff6ff', border: '#93c5fd', color: '#1d4ed8' },
  'Global Equity': { bg: '#e0f2fe', border: '#7dd3fc', color: '#0369a1' },
  'Fixed Income': { bg: '#f1f5f9', border: '#cbd5e1', color: '#334155' },
  Commodity: { bg: '#fffbeb', border: '#fcd34d', color: '#b45309' },
  FX: { bg: '#ecfdf5', border: '#a7f3d0', color: '#047857' },
  Cash: { bg: '#f8fafc', border: '#cbd5e1', color: '#475569' },
  'Digital Asset': { bg: '#eff6ff', border: '#60a5fa', color: '#1e40af' },
  'Real Estate': { bg: '#f0fdfa', border: '#5eead4', color: '#0f766e' },
};

function resolveAssetClass(asset) {
  if (!asset) return 'Equity';
  const explicit = asset.assetClass || asset.asset_class;
  if (explicit && CLASS_STYLES[explicit]) return explicit;
  const s = `${asset.sector || ''} ${asset.id || ''} ${asset.name || ''}`.toUpperCase();
  if (/FIXED\s*INCOME|GSEC|BOND|TLT|TREAS/.test(s)) return 'Fixed Income';
  if (/COMMOD|GOLD|SILVER|OIL/.test(s)) return 'Commodity';
  if (/\bFX\b|USDINR|EURUSD|CURR/.test(s)) return 'FX';
  if (/CASH|LIQUID|TBILL|MONEY/.test(s)) return 'Cash';
  if (/GLOBAL|SP500|SPY|QQQ|INTL|EM_EQ/.test(s)) return 'Global Equity';
  if (/CRYPTO|DIGITAL|BTC|ETH|SOL/.test(s)) return 'Digital Asset';
  if (/REIT|REAL\s*ESTATE/.test(s)) return 'Real Estate';
  return 'Equity';
}

export default function AssetClassBadge({ label, asset }) {
  const cls = label || resolveAssetClass(asset);
  const st = CLASS_STYLES[cls] || {
    bg: '#f1f5f9',
    border: '#cbd5e1',
    color: '#334155',
  };
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '1px 6px',
        borderRadius: '3px',
        fontSize: '0.54rem',
        fontWeight: 700,
        letterSpacing: '0.03em',
        textTransform: 'uppercase',
        fontFamily: FINANCE_THEME.fontMono,
        background: st.bg,
        border: `1px solid ${st.border}`,
        color: st.color,
        whiteSpace: 'nowrap',
        lineHeight: 1.4,
      }}
    >
      {cls}
    </span>
  );
}

export function DiversificationTooltip() {
  const [open, setOpen] = useState(false);
  return (
    <span
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Why cross-asset diversification reduces risk"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '2px 7px',
          borderRadius: '10px',
          fontSize: '0.58rem',
          fontFamily: FINANCE_THEME.fontMono,
          fontWeight: 700,
          color: '#1d4ed8',
          background: '#eff6ff',
          border: '1px solid #93c5fd',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        <span>ⓘ</span>
        <span>Why diversify?</span>
      </button>
      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            right: 0,
            width: '295px',
            maxWidth: '82vw',
            zIndex: 40,
            background: '#ffffff',
            border: '1px solid #93c5fd',
            borderRadius: '6px',
            padding: '10px 12px',
            boxShadow: '0 10px 28px rgba(15, 23, 42, 0.14)',
            fontSize: '0.65rem',
            lineHeight: 1.48,
            color: '#334155',
            textAlign: 'left',
          }}
        >
          <div style={{ color: '#1d4ed8', fontWeight: 700, marginBottom: '4px', fontFamily: FINANCE_THEME.fontMono, fontSize: '0.62rem' }}>
            CROSS-ASSET DIVERSIFICATION
          </div>
          Holding only tech stocks exposes you to high pairwise correlation (+0.6 to +0.75): when one falls, all fall together.
          Mixing <strong style={{ color: '#0f172a' }}>Bonds</strong>, <strong style={{ color: '#b45309' }}>Gold</strong>, <strong style={{ color: '#047857' }}>USD/INR FX</strong>, and <strong style={{ color: '#475569' }}>Cash</strong> (low or negative correlation −0.30 to +0.08) cancels out covariance terms 2wᵢwⱼσᵢⱼ in portfolio variance wᵀΣw — cutting risk without sacrificing return per unit of risk (Sharpe ratio).
        </div>
      )}
    </span>
  );
}
