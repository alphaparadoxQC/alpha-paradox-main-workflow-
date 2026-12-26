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
        color: '#1e293b',
        background: '#ffffff',
        border: '1px solid #d8e0ea',
        borderRadius: '4px',
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        flexShrink: 0,
        transition: 'background 0.14s ease, border-color 0.14s ease, color 0.14s ease',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = '#eff6ff';
        e.currentTarget.style.borderColor = '#93c5fd';
        e.currentTarget.style.color = '#1d4ed8';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = '#ffffff';
        e.currentTarget.style.borderColor = '#d8e0ea';
        e.currentTarget.style.color = '#1e293b';
      }}
    >
      <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M8 2v8m0 0l-3-3m3 3l3-3M2.5 12.5v1h11v-1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>{label}</span>
    </button>
  );
}
