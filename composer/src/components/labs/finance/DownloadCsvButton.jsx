import React from 'react';
import { FINANCE_THEME } from './financeExport';

export default function DownloadCsvButton({
  onClick,
  label = 'Download CSV',
  title = 'Export raw plot data as CSV',
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        padding: '3px 8px',
        fontSize: '0.60rem',
        fontWeight: 600,
        fontFamily: FINANCE_THEME.fontMono,
        letterSpacing: '0.02em',
        color: FINANCE_THEME.silverMid,
        background: 'rgba(12, 74, 110, 0.22)',
        border: '1px solid rgba(56, 189, 248, 0.34)',
        borderRadius: '4px',
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        transition: 'background 0.15s ease, border-color 0.15s ease, color 0.15s ease',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = 'rgba(34, 211, 238, 0.16)';
        e.currentTarget.style.borderColor = 'rgba(34, 211, 238, 0.65)';
        e.currentTarget.style.color = '#f8fafc';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'rgba(12, 74, 110, 0.22)';
        e.currentTarget.style.borderColor = 'rgba(56, 189, 248, 0.34)';
        e.currentTarget.style.color = FINANCE_THEME.silverMid;
      }}
    >
      <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M8 2v8m0 0l-3-3m3 3l3-3M2.5 12.5v1h11v-1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>{label}</span>
    </button>
  );
}
