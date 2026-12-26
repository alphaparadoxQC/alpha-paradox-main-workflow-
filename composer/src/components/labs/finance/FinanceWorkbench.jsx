import React, { useState } from 'react';
import { FINANCE_TRACKS } from './financeTabs';
import TrackAAccountingTab from './TrackAAccountingTab';
import TrackBMarketsTab from './TrackBMarketsTab';
import TrackCAlliedTab from './TrackCAlliedTab';

export default function FinanceWorkbench({ session, onReportData }) {
  const [activeTrack, setActiveTrack] = useState('track_b');

  return (
    <div className="fin-ide-shell">
      <div className="fin-ide-suite-header">
        <div>
          <div className="fin-ide-suite-title">
            Quantum Finance, Risk &amp; Quantitative Markets Lab — All 15 Modules + Preserved Classic Studio
          </div>
          <div className="fin-ide-suite-sub">
            Dual-Mode Suite: Track A (#1–#5 B.Com/M.Com), Track B (Preserved Classic Qiskit Finance + #6–#12 BBA/MBA + PennyLane .h5), Track C (#13–#15 Allied).
          </div>
        </div>
        <span className="fin-ide-suite-meta">
          Apache-2.0 · qiskit-finance, portfolio_optimization_101 &amp; PennyLane Benchmarks
        </span>
      </div>

      <nav className="fin-ide-suitebar" aria-label="Finance Lab Tracks">
        {FINANCE_TRACKS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTrack(t.id)}
            className={`fin-ide-suitetab ${activeTrack === t.id ? 'active' : ''}`}
          >
            <span className="fin-ide-suitetab-row">
              <span className="fin-ide-suitetab-title">{t.label}</span>
              <span className="fin-ide-suitetab-badge">{t.badge}</span>
            </span>
            <span className="fin-ide-suitetab-sub">{t.sub}</span>
          </button>
        ))}
      </nav>

      <div className="fin-ide-body">
        {activeTrack === 'track_b' && <TrackBMarketsTab session={session} onReportData={onReportData} />}
        {activeTrack === 'track_a' && <TrackAAccountingTab />}
        {activeTrack === 'track_c' && <TrackCAlliedTab />}
      </div>
    </div>
  );
}
