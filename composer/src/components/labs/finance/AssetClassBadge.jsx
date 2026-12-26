import React, { useState } from 'react';
import { FINANCE_THEME } from './financeExport';

const CLASS_STYLES = {
  Equity: { bg: 'rgba(2, 132, 199, 0.16)', border: 'rgba(56, 189, 248, 0.42)', color: '#7dd3fc' },
  'Global Equity': { bg: 'rgba(34, 211, 238, 0.14)', border: 'rgba(34, 211, 238, 0.46)', color: '#67e8f9' },
  'Fixed Income': { bg: 'rgba(148, 163, 184, 0.14)', border: 'rgba(203, 213, 225, 0.42)', color: '#e2e8f0' },
  Commodity: { bg: 'rgba(245, 158, 11, 0.14)', border: 'rgba(251, 191, 36, 0.45)', color: '#fcd34d' },
  FX: { bg: 'rgba(16, 185, 129, 0.14)', border: 'rgba(52, 211, 153, 0.42)', color: '#6ee7b7' },
  Cash: { bg: 'rgba(100, 116, 139, 0.18)', border: 'rgba(148, 163, 184, 0.46)', color: '#cbd5e1' },
  'Digital Asset': { bg: 'rgba(3, 105, 161, 0.24)', border: 'rgba(56, 189, 248, 0.5)', color: '#bae6fd' },
  'Real Estate': { bg: 'rgba(15, 118, 110, 0.2)', border: 'rgba(45, 212, 191, 0.45)', color: '#99f6e4' },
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
    bg: 'rgba(148, 163, 184, 0.12)',
    border: 'rgba(148, 163, 184, 0.34)',
    color: '#cbd5e1',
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
          color: FINANCE_THEME.cyanLight,
          background: 'rgba(12, 74, 110, 0.25)',
          border: '1px solid rgba(56, 189, 248, 0.4)',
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
            background: '#05080f',
            border: `1px solid ${FINANCE_THEME.borderCyan}`,
            borderRadius: '6px',
            padding: '10px 12px',
            boxShadow: '0 10px 28px rgba(0, 0, 0, 0.78)',
            fontSize: '0.65rem',
            lineHeight: 1.48,
            color: FINANCE_THEME.silverMid,
            textAlign: 'left',
          }}
        >
          <div style={{ color: FINANCE_THEME.cyan, fontWeight: 700, marginBottom: '4px', fontFamily: FINANCE_THEME.fontMono, fontSize: '0.62rem' }}>
            CROSS-ASSET DIVERSIFICATION
          </div>
          Holding only tech stocks exposes you to high pairwise correlation (+0.6 to +0.75): when one falls, all fall together.
          Mixing <strong style={{ color: '#e2e8f0' }}>Bonds</strong>, <strong style={{ color: '#fcd34d' }}>Gold</strong>, <strong style={{ color: '#6ee7b7' }}>USD/INR FX</strong>, and <strong style={{ color: '#cbd5e1' }}>Cash</strong> (low or negative correlation −0.30 to +0.08) cancels out covariance terms 2wᵢwⱼσᵢⱼ in portfolio variance wᵀΣw — cutting risk without sacrificing return per unit of risk (Sharpe ratio).
        </div>
      )}
    </span>
  );
}
