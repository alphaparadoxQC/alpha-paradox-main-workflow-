import React from 'react';

const baseStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  fontSize: '0.60rem',
  fontWeight: 700,
  letterSpacing: '0.02em',
  padding: '2px 7px',
  borderRadius: '10px',
  fontFamily: 'var(--lab-font-mono, monospace)',
  whiteSpace: 'nowrap',
  lineHeight: 1.35,
};

export function BackendBadge({ fallback }) {
  return (
    <span
      style={{
        ...baseStyle,
        background: fallback ? 'rgba(245,158,11,0.14)' : 'rgba(16,185,129,0.14)',
        border: fallback ? '1px solid rgba(245,158,11,0.45)' : '1px solid rgba(16,185,129,0.45)',
        color: fallback ? '#fbbf24' : '#34d399',
      }}
    >
      {fallback ? 'BROWSER FALLBACK (OFFLINE)' : 'FASTAPI SCIENTIFIC BACKEND'}
    </span>
  );
}

export function ProvenanceBadge({ label }) {
  const upper = String(label || 'CLASSICAL').toUpperCase();
  let bg = 'rgba(148,163,184,0.14)';
  let border = 'rgba(148,163,184,0.4)';
  let color = '#cbd5e1';

  if (upper.includes('HARDWARE')) {
    bg = 'rgba(2,132,199,0.22)';
    border = 'rgba(56,189,248,0.58)';
    color = '#7dd3fc';
  } else if (upper.includes('QUANTUM')) {
    bg = 'rgba(34,211,238,0.14)';
    border = 'rgba(34,211,238,0.45)';
    color = '#67e8f9';
  } else if (upper.includes('SYNTHETIC')) {
    bg = 'rgba(245,158,11,0.12)';
    border = 'rgba(245,158,11,0.42)';
    color = '#fcd34d';
  } else if (upper.includes('USER UPLOADED')) {
    bg = 'rgba(16,185,129,0.14)';
    border = 'rgba(16,185,129,0.45)';
    color = '#6ee7b7';
  } else if (upper.includes('CLASSICAL')) {
    bg = 'rgba(59,130,246,0.14)';
    border = 'rgba(59,130,246,0.42)';
    color = '#93c5fd';
  }

  return (
    <span style={{ ...baseStyle, background: bg, border: `1px solid ${border}`, color }}>
      {label}
    </span>
  );
}
