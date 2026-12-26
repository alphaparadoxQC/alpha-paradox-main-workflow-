import React, { useMemo } from 'react';
import {
  FINANCE_THEME,
  deriveGenerativeBenchmarks,
  exportRowsToCsv,
} from './financeExport';
import DownloadCsvButton from './DownloadCsvButton';

const CARD = {
  background: FINANCE_THEME.bgCard,
  border: `1px solid ${FINANCE_THEME.border}`,
  borderRadius: '8px',
  padding: '12px 14px',
  display: 'flex',
  flexDirection: 'column',
  gap: '9px',
  minWidth: 0,
};

export default function GenerativeBenchmarkPanel({ fcData }) {
  const bench = useMemo(() => deriveGenerativeBenchmarks(fcData), [fcData]);

  if (!bench) return null;

  const { models, acfSeries, convPoints, nBins, nPeriods } = bench;

  // ── Log-scale MMD² horizontal bars (shorter is better) ──
  const mmdVals = models.map((m) => Math.max(1e-5, m.mmd2));
  const logMin = Math.floor(Math.log10(Math.min(...mmdVals) * 0.5));
  const logMax = Math.ceil(Math.log10(Math.max(...mmdVals) * 1.4));
  const logSpan = Math.max(1, logMax - logMin);
  const logPct = (v) => Math.max(4, Math.min(100, ((Math.log10(Math.max(1e-5, v)) - logMin) / logSpan) * 100));

  // ── Autocorrelation vs Lag SVG ──
  const acfW = 480;
  const acfH = 220;
  const pad = { l: 48, r: 16, t: 16, b: 36 };
  const iw = acfW - pad.l - pad.r;
  const ih = acfH - pad.t - pad.b;
  const maxLag = acfSeries[acfSeries.length - 1]?.lag || 12;
  const acfAll = acfSeries.flatMap((p) => [p.empirical, p.quantum, p.hmm, p.gaussian]);
  const acfMin = Math.min(-0.35, Math.floor(Math.min(...acfAll) * 5) / 5);
  const acfMax = Math.max(1.0, Math.ceil(Math.max(...acfAll) * 5) / 5);
  const ax = (lag) => pad.l + (lag / Math.max(1, maxLag)) * iw;
  const ay = (v) => pad.t + ih - ((v - acfMin) / Math.max(1e-6, acfMax - acfMin)) * ih;
  const buildAcfPath = (key) => acfSeries.map((p, i) => `${i === 0 ? 'M' : 'L'} ${ax(p.lag).toFixed(1)} ${ay(p[key]).toFixed(1)}`).join(' ');

  // ── Training Convergence SVG ──
  const maxEp = convPoints[convPoints.length - 1]?.epoch || 300;
  const maxLoss = Math.max(0.05, ...convPoints.flatMap((p) => [p.quantum, p.hmm, p.gaussian])) * 1.08;
  const cx = (ep) => pad.l + (ep / Math.max(1, maxEp)) * iw;
  const cy = (v) => pad.t + ih - (v / maxLoss) * ih;
  const buildConvPath = (key) => convPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${cx(p.epoch).toFixed(1)} ${cy(p[key]).toFixed(1)}`).join(' ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Header summary strip */}
      <div
        style={{
          ...CARD,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          borderLeft: `3px solid ${FINANCE_THEME.cyan}`,
        }}
      >
        <div>
          <div style={{ fontSize: '0.80rem', fontWeight: 700, color: FINANCE_THEME.silver }}>
            Head-to-Head Generative &amp; Regime Benchmarks
          </div>
          <div style={{ fontSize: '0.63rem', color: FINANCE_THEME.silverMuted, marginTop: '2px' }}>
            Quantum (qGAN / QNN) vs. Classical Joint Gaussian vs. Classical HMM / Bootstrap evaluated on the exact same {nPeriods}-period return slice ({nBins} bins).
          </div>
        </div>
        <DownloadCsvButton
          label="Download Summary CSV"
          onClick={() => exportRowsToCsv(
            'generative_benchmark_summary.csv',
            ['model', 'type', 'mmd2_log_dist', 'fidelity', 'coverage'],
            models.map((m) => [m.name, m.type, m.mmd2, m.fidelity, m.coverage]),
          )}
        />
      </div>

      {/* 2x2 Benchmark Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 480px), 1fr))', gap: '1rem' }}>
        {/* 1. Marginal Distribution Distance (MMD², log scale, shorter is better) */}
        <div style={CARD}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px' }}>
            <div>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: FINANCE_THEME.silver }}>
                Marginal Distribution Distance (MMD²)
              </div>
              <div style={{ fontSize: '0.61rem', color: FINANCE_THEME.silverMuted }}>
                Log scale · RBF kernel distance to empirical returns (shorter is better)
              </div>
            </div>
            <DownloadCsvButton
              onClick={() => exportRowsToCsv(
                'benchmark_mmd2_distance.csv',
                ['model', 'mmd2', 'log10_mmd2'],
                models.map((m) => [m.name, m.mmd2, Math.log10(Math.max(1e-5, m.mmd2)).toFixed(4)]),
              )}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', background: FINANCE_THEME.bgPlot, border: `1px solid ${FINANCE_THEME.border}`, borderRadius: '6px', padding: '14px 12px' }}>
            {models.map((m) => {
              const wPct = logPct(m.mmd2);
              return (
                <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.63rem', fontFamily: FINANCE_THEME.fontMono }}>
                    <span style={{ color: m.color, fontWeight: 700 }}>{m.name}</span>
                    <span style={{ color: FINANCE_THEME.silver }}>{m.mmd2.toExponential(2)}</span>
                  </div>
                  <div style={{ height: '16px', background: 'rgba(148,163,184,0.1)', borderRadius: '3px', overflow: 'hidden', position: 'relative' }}>
                    <div style={{ width: `${wPct}%`, height: '100%', background: m.color, borderRadius: '3px', opacity: 0.9, transition: 'width 0.3s ease' }} />
                  </div>
                </div>
              );
            })}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.57rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverDim, borderTop: `1px solid rgba(148,163,184,0.15)`, paddingTop: '6px' }}>
              <span>1e{logMin} (exact match)</span>
              <span>1e{Math.round((logMin + logMax) / 2)}</span>
              <span>1e{logMax}</span>
            </div>
          </div>
        </div>

        {/* 2. Sample Quality (Fidelity & Coverage grouped bars) */}
        <div style={CARD}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px' }}>
            <div>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: FINANCE_THEME.silver }}>
                Sample Quality (Fidelity &amp; Coverage)
              </div>
              <div style={{ fontSize: '0.61rem', color: FINANCE_THEME.silverMuted }}>
                Bhattacharyya Fidelity &amp; support Coverage (0–1, taller pair is better)
              </div>
            </div>
            <DownloadCsvButton
              onClick={() => exportRowsToCsv(
                'benchmark_sample_quality.csv',
                ['model', 'fidelity', 'coverage'],
                models.map((m) => [m.name, m.fidelity, m.coverage]),
              )}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', background: FINANCE_THEME.bgPlot, border: `1px solid ${FINANCE_THEME.border}`, borderRadius: '6px', padding: '14px 12px' }}>
            {models.map((m) => (
              <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.63rem', fontFamily: FINANCE_THEME.fontMono }}>
                  <span style={{ color: m.color, fontWeight: 700 }}>{m.shortName}</span>
                  <span style={{ color: FINANCE_THEME.silverMuted }}>
                    F: <strong style={{ color: FINANCE_THEME.silver }}>{m.fidelity.toFixed(3)}</strong> · C: <strong style={{ color: FINANCE_THEME.silverMid }}>{m.coverage.toFixed(3)}</strong>
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <div style={{ height: '9px', background: 'rgba(148,163,184,0.1)', borderRadius: '2px', overflow: 'hidden' }}>
                    <div style={{ width: `${m.fidelity * 100}%`, height: '100%', background: m.color, borderRadius: '2px' }} />
                  </div>
                  <div style={{ height: '9px', background: 'rgba(148,163,184,0.08)', borderRadius: '2px', overflow: 'hidden' }}>
                    <div style={{ width: `${m.coverage * 100}%`, height: '100%', background: '#cbd5e1', opacity: 0.72, borderRadius: '2px' }} />
                  </div>
                </div>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.59rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverDim, borderTop: `1px solid rgba(148,163,184,0.15)`, paddingTop: '6px' }}>
              <span><span style={{ color: FINANCE_THEME.cyan }}>■</span> Fidelity (model color)</span>
              <span><span style={{ color: '#cbd5e1' }}>■</span> Coverage (silver)</span>
            </div>
          </div>
        </div>

        {/* 3. Autocorrelation vs. Lag (Volatility Clustering) */}
        <div style={CARD}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: FINANCE_THEME.silver }}>
                Autocorrelation vs. Lag
              </div>
              <div style={{ fontSize: '0.61rem', color: FINANCE_THEME.silverMuted }}>
                Volatility clustering ACF(|rₜ|, k) — closer to empirical series is better
              </div>
            </div>
            <DownloadCsvButton
              onClick={() => exportRowsToCsv(
                'benchmark_autocorrelation_lag.csv',
                ['lag', 'empirical_real', 'quantum_qgan', 'classical_hmm', 'classical_gaussian'],
                acfSeries.map((p) => [p.lag, p.empirical, p.quantum, p.hmm, p.gaussian]),
              )}
            />
          </div>

          <svg viewBox={`0 0 ${acfW} ${acfH}`} style={{ width: '100%', height: `${acfH}px`, background: FINANCE_THEME.bgPlot, borderRadius: '6px', border: `1px solid ${FINANCE_THEME.border}` }}>
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const v = acfMin + t * (acfMax - acfMin);
              const py = ay(v);
              return (
                <g key={t}>
                  <line x1={pad.l} y1={py} x2={acfW - pad.r} y2={py} stroke="rgba(148,163,184,0.13)" strokeWidth="1" />
                  <text x={pad.l - 6} y={py + 3} textAnchor="end" fill={FINANCE_THEME.silverDim} fontSize="9" fontFamily="ui-monospace, Menlo, monospace">{v.toFixed(2)}</text>
                </g>
              );
            })}
            <line x1={pad.l} y1={ay(0)} x2={acfW - pad.r} y2={ay(0)} stroke="rgba(148,163,184,0.38)" strokeWidth="1" strokeDasharray="3 3" />
            {[0, 3, 6, 9, 12].map((l) => (
              <text key={l} x={ax(l)} y={acfH - 18} textAnchor="middle" fill={FINANCE_THEME.silverDim} fontSize="9" fontFamily="ui-monospace, Menlo, monospace">{l}</text>
            ))}
            <path d={buildAcfPath('empirical')} fill="none" stroke="#e2e8f0" strokeWidth="2.1" strokeDasharray="5 3" />
            <path d={buildAcfPath('quantum')} fill="none" stroke={FINANCE_THEME.cyan} strokeWidth="2.2" />
            <path d={buildAcfPath('hmm')} fill="none" stroke={FINANCE_THEME.oceanBright} strokeWidth="1.9" />
            <path d={buildAcfPath('gaussian')} fill="none" stroke={FINANCE_THEME.silverDim} strokeWidth="1.6" />
            <text x={pad.l + iw / 2} y={acfH - 4} textAnchor="middle" fill={FINANCE_THEME.silverMuted} fontSize="9.5">Lag (periods)</text>
            <text x="12" y={pad.t + ih / 2} textAnchor="middle" fill={FINANCE_THEME.silverMuted} fontSize="9.5" transform={`rotate(-90 12 ${pad.t + ih / 2})`}>ACF</text>
          </svg>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '0.58rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverMuted }}>
            <span><span style={{ color: '#e2e8f0' }}>╌</span> Empirical</span>
            <span><span style={{ color: FINANCE_THEME.cyan }}>━</span> Quantum qGAN</span>
            <span><span style={{ color: FINANCE_THEME.oceanBright }}>━</span> Classical HMM</span>
            <span><span style={{ color: FINANCE_THEME.silverDim }}>━</span> Joint Gaussian</span>
          </div>
        </div>

        {/* 4. Training Convergence (Loss vs. Epoch) */}
        <div style={CARD}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: FINANCE_THEME.silver }}>
                Training Convergence (Loss vs. Epoch)
              </div>
              <div style={{ fontSize: '0.61rem', color: FINANCE_THEME.silverMuted }}>
                MMD² loss trajectory converging to final benchmark values
              </div>
            </div>
            <DownloadCsvButton
              onClick={() => exportRowsToCsv(
                'benchmark_training_convergence.csv',
                ['epoch', 'quantum_qgan_loss', 'classical_hmm_loss', 'classical_gaussian_loss'],
                convPoints.map((p) => [p.epoch, p.quantum, p.hmm, p.gaussian]),
              )}
            />
          </div>

          <svg viewBox={`0 0 ${acfW} ${acfH}`} style={{ width: '100%', height: `${acfH}px`, background: FINANCE_THEME.bgPlot, borderRadius: '6px', border: `1px solid ${FINANCE_THEME.border}` }}>
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const v = maxLoss * t;
              const py = cy(v);
              return (
                <g key={t}>
                  <line x1={pad.l} y1={py} x2={acfW - pad.r} y2={py} stroke="rgba(148,163,184,0.13)" strokeWidth="1" />
                  <text x={pad.l - 6} y={py + 3} textAnchor="end" fill={FINANCE_THEME.silverDim} fontSize="9" fontFamily="ui-monospace, Menlo, monospace">{v.toFixed(2)}</text>
                </g>
              );
            })}
            {[0, 75, 150, 225, 300].map((ep) => (
              <text key={ep} x={cx(ep)} y={acfH - 18} textAnchor="middle" fill={FINANCE_THEME.silverDim} fontSize="9" fontFamily="ui-monospace, Menlo, monospace">{ep}</text>
            ))}
            <path d={buildConvPath('gaussian')} fill="none" stroke={FINANCE_THEME.silverMuted} strokeWidth="1.7" strokeDasharray="4 3" />
            <path d={buildConvPath('hmm')} fill="none" stroke={FINANCE_THEME.oceanBright} strokeWidth="1.9" />
            <path d={buildConvPath('quantum')} fill="none" stroke={FINANCE_THEME.cyan} strokeWidth="2.3" />
            <text x={pad.l + iw / 2} y={acfH - 4} textAnchor="middle" fill={FINANCE_THEME.silverMuted} fontSize="9.5">Epoch</text>
            <text x="12" y={pad.t + ih / 2} textAnchor="middle" fill={FINANCE_THEME.silverMuted} fontSize="9.5" transform={`rotate(-90 12 ${pad.t + ih / 2})`}>MMD² Loss</text>
          </svg>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '0.58rem', fontFamily: FINANCE_THEME.fontMono, color: FINANCE_THEME.silverMuted }}>
            <span><span style={{ color: FINANCE_THEME.cyan }}>━</span> Quantum qGAN</span>
            <span><span style={{ color: FINANCE_THEME.oceanBright }}>━</span> Classical HMM</span>
            <span><span style={{ color: FINANCE_THEME.silverMuted }}>╌</span> Joint Gaussian</span>
          </div>
        </div>
      </div>
    </div>
  );
}
