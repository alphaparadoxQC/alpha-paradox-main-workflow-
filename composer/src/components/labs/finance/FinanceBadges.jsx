import React from 'react';

const baseStyle = {
  display: 'inline-block',
  fontSize: '0.60rem',
  fontWeight: 700,
  letterSpacing: '0.02em',
  padding: '2px 7px',
  borderRadius: '10px',
  fontFamily: 'var(--lab-font-mono, monospace)',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  maxWidth: '100%',
  lineHeight: 1.35,
  verticalAlign: 'middle',
};

export function BackendBadge({ fallback }) {
  return (
    <span
      style={{
        ...baseStyle,
        background: fallback ? '#fffbeb' : '#ecfdf5',
        border: fallback ? '1px solid #fcd34d' : '1px solid #a7f3d0',
        color: fallback ? '#b45309' : '#047857',
      }}
    >
      {fallback ? 'BROWSER FALLBACK (OFFLINE)' : 'FASTAPI SCIENTIFIC BACKEND'}
    </span>
  );
}

export function ProvenanceBadge({ label }) {
  const upper = String(label || 'CLASSICAL').toUpperCase();
  let bg = '#f1f5f9';
  let border = '#cbd5e1';
  let color = '#334155';

  if (upper.includes('HARDWARE')) {
    bg = '#e0f2fe';
    border = '#7dd3fc';
    color = '#0369a1';
  } else if (upper.includes('QUANTUM')) {
    bg = '#eff6ff';
    border = '#93c5fd';
    color = '#1d4ed8';
  } else if (upper.includes('SYNTHETIC')) {
    bg = '#fffbeb';
    border = '#fcd34d';
    color = '#b45309';
  } else if (upper.includes('USER UPLOADED')) {
    bg = '#ecfdf5';
    border = '#a7f3d0';
    color = '#047857';
  } else if (upper.includes('CLASSICAL')) {
    bg = '#eff6ff';
    border = '#bfdbfe';
    color = '#1e40af';
  }

  return (
    <span title={label} style={{ ...baseStyle, background: bg, border: `1px solid ${border}`, color }}>
      {label}
    </span>
  );
}
