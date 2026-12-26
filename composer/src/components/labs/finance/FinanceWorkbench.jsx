import React, { useState } from 'react';
import { FINANCE_TRACKS } from './financeTabs';
import TrackAAccountingTab from './TrackAAccountingTab';
import TrackBMarketsTab from './TrackBMarketsTab';
import TrackCAlliedTab from './TrackCAlliedTab';

export default function FinanceWorkbench({ session, onReportData }) {
  const [activeTrack, setActiveTrack] = useState('track_b');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      <div
        style={{
          padding: '12px 14px',
          background: 'linear-gradient(180deg, #080a0f 0%, #030508 100%)',
          border: '1px solid rgba(148, 163, 184, 0.24)',
          borderTop: '2px solid #22d3ee',
          borderRadius: '8px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div>
            <div style={{ fontSize: '0.90rem', fontWeight: 700, color: '#e2e8f0', letterSpacing: '0.01em' }}>
              Quantum Finance, Risk &amp; Quantitative Markets Lab — All 15 Modules + Preserved Classic Studio
            </div>
            <div style={{ fontSize: '0.69rem', color: '#94a3b8', marginTop: '2px' }}>
              Dual-Mode Suite: Track A (#1–#5 B.Com/M.Com), Track B (Preserved Classic Qiskit Finance + #6–#12 BBA/MBA + PennyLane .h5), Track C (#13–#15 Allied).
            </div>
          </div>
          <span style={{ fontSize: '0.60rem', color: '#94a3b8', border: '1px solid rgba(148,163,184,0.28)', borderRadius: '4px', padding: '2px 8px', background: '#04060a', fontFamily: 'var(--lab-font-mono, monospace)' }}>
            Apache-2.0 · qiskit-finance, portfolio_optimization_101 &amp; PennyLane Benchmarks
          </span>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '10px' }}>
          {FINANCE_TRACKS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTrack(t.id)}
              className={`lab-toggle-btn ${activeTrack === t.id ? 'active' : ''}`}
              style={{
                textAlign: 'left',
                padding: '7px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
                border: activeTrack === t.id ? '1px solid rgba(34,211,238,0.55)' : '1px solid rgba(148,163,184,0.18)',
                background: activeTrack === t.id ? 'rgba(12,74,110,0.28)' : '#04060a',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 700, color: activeTrack === t.id ? '#f8fafc' : '#cbd5e1' }}>{t.label}</span>
                <span style={{ fontSize: '0.56rem', padding: '1px 5px', borderRadius: '8px', background: 'rgba(34,211,238,0.14)', border: '1px solid rgba(34,211,238,0.32)', color: '#67e8f9' }}>
                  {t.badge}
                </span>
              </div>
              <span style={{ fontSize: '0.62rem', color: '#94a3b8' }}>{t.sub}</span>
            </button>
          ))}
        </div>
      </div>

      {activeTrack === 'track_b' && <TrackBMarketsTab session={session} onReportData={onReportData} />}
      {activeTrack === 'track_a' && <TrackAAccountingTab />}
      {activeTrack === 'track_c' && <TrackCAlliedTab />}
    </div>
  );
}
