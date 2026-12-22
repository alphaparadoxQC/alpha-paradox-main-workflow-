import React, { useState, useEffect, useRef } from 'react';
import { runTfqQrlBenchmark } from '../../../quantum-engine/labs/tfq-qrl-engine';
import { runBackendTfqQrl } from '../../../quantum-engine/labs/dataset-registry';
import MetricKpiCard from '../common/MetricKpiCard';

export default function TfqQrlWorkbench() {
  const [mode, setMode] = useState('compare'); // 'reinforce' | 'dqn' | 'compare'
  const [nLayers, setNLayers] = useState(2);
  const [beta, setBeta] = useState(1.5);
  const [gamma, setGamma] = useState(0.99);
  const [episodes, setEpisodes] = useState(36);
  const [activation, setActivation] = useState('linear');
  const [res, setRes] = useState(() =>
    runTfqQrlBenchmark({ mode: 'compare', nLayers: 2, beta: 1.5, gamma: 0.99, episodes: 36, activation: 'linear' })
  );

  // Live CartPole-v1 Physics Playback
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [playbackSource, setPlaybackSource] = useState('reinforce');

  // Python Backend Verification
  const [pyRes, setPyRes] = useState(null);
  const [pyLoading, setPyLoading] = useState(false);
  const [pyError, setPyError] = useState(null);

  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      const next = runTfqQrlBenchmark({ mode, nLayers, beta, gamma, episodes, activation });
      setRes(next);
      setFrameIdx(0);
      if (mode === 'dqn') setPlaybackSource('dqn');
      else if (mode === 'reinforce') setPlaybackSource('reinforce');
    }, 80);
    return () => clearTimeout(timer);
  }, [mode, nLayers, beta, gamma, episodes, activation]);

  const activeRun = (playbackSource === 'dqn' && res.dqn) ? res.dqn : (res.reinforce || res.dqn);
  const traj = activeRun?.trajectory || [];

  useEffect(() => {
    if (!playing || traj.length === 0) return undefined;
    const id = setInterval(() => {
      setFrameIdx(prev => (prev + 1) % traj.length);
    }, 65);
    return () => clearInterval(id);
  }, [playing, traj.length]);

  const handleVerifyPython = async () => {
    setPyLoading(true);
    setPyError(null);
    try {
      const out = await runBackendTfqQrl({
        mode: mode === 'compare' ? 'reinforce' : mode,
        n_layers: nLayers,
        beta,
        gamma,
        episodes: Math.min(24, episodes)
      });
      setPyRes(out);
    } catch (e) {
      setPyError(e.message || 'Python backend unavailable.');
    } finally {
      setPyLoading(false);
    }
  };

  const frame = traj[Math.min(frameIdx, Math.max(0, traj.length - 1))] || { x: 0, theta: 0, action: 0 };
  const cartX = 180 + Math.max(-2.1, Math.min(2.1, frame.x)) * 55;
  const poleLen = 78;
  const poleX = cartX + Math.sin(frame.theta) * poleLen;
  const poleY = 122 - Math.cos(frame.theta) * poleLen;

  const rHist = res.reinforce?.rewardHistory || [];
  const dHist = res.dqn?.rewardHistory || [];
  const maxR = Math.max(40, ...rHist.map(h => h.reward), ...dHist.map(h => h.reward));
  const makePath = (pts, xFn, yFn) => pts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${xFn(pt, i).toFixed(1)},${yFn(pt).toFixed(1)}`).join(' ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button className={`lab-toggle-btn ${mode === 'compare' ? 'active' : ''}`} onClick={() => setMode('compare')}>
            Compare Both
          </button>
          <button className={`lab-toggle-btn ${mode === 'reinforce' ? 'active' : ''}`} onClick={() => setMode('reinforce')}>
            REINFORCE (Jerbi et al.)
          </button>
          <button className={`lab-toggle-btn ${mode === 'dqn' ? 'active' : ''}`} onClick={() => setMode('dqn')}>
            Q-DQN (Skolik et al.)
          </button>
        </div>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          PQC Layers L: {nLayers}
          <input type="range" min="1" max="4" step="1" value={nLayers} onChange={e => setNLayers(Number(e.target.value))} style={{ marginLeft: '6px', width: '68px' }} />
        </label>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          β: {beta.toFixed(1)}
          <input type="range" min="0.5" max="3.0" step="0.1" value={beta} onChange={e => setBeta(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
        </label>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          γ: {gamma.toFixed(2)}
          <input type="range" min="0.85" max="1.0" step="0.01" value={gamma} onChange={e => setGamma(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
        </label>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          Episodes: {episodes}
          <input type="range" min="16" max="72" step="4" value={episodes} onChange={e => setEpisodes(Number(e.target.value))} style={{ marginLeft: '6px', width: '76px' }} />
        </label>
        <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
          Q-DQN Act:
          <select className="lab-select" value={activation} onChange={e => setActivation(e.target.value)} style={{ marginLeft: '6px' }}>
            <option value="linear">linear</option>
            <option value="tanh">tanh</option>
          </select>
        </label>
        <button className="lab-action-btn" onClick={handleVerifyPython} disabled={pyLoading} style={{ fontSize: '0.7rem' }}>
          {pyLoading ? 'Verifying…' : 'Verify Python PQC'}
        </button>
      </div>

      <div className="lab-kpi-grid">
        <MetricKpiCard label="REINFORCE Best / Avg10" value={res.reinforce ? `${res.reinforce.bestReward} / ${res.reinforce.finalAvgReward}` : '—'} subtext="⟨Z₀Z₁Z₂Z₃⟩ softmax-VQC" highlight="emerald" />
        <MetricKpiCard label="Q-DQN Best / Avg10" value={res.dqn ? `${res.dqn.bestReward} / ${res.dqn.finalAvgReward}` : '—'} subtext="[⟨Z₀Z₁⟩, ⟨Z₂Z₃⟩] Huber TD" highlight="cyan" />
        <MetricKpiCard label="ReUploadingPQC Params" value={`${activeRun.nParamsTheta}θ + ${activeRun.nParamsLambda}λ`} subtext={`+ ${activeRun.nParamsOut} observable weights`} highlight="neutral" />
        <MetricKpiCard label="Exact Adjoint Diff" value="4Q Statevector" subtext="Rx(λ·s) + [Rx,Ry,Rz] + CZ Ring" highlight="amber" />
      </div>

      {pyError && <div className="lab-card" style={{ padding: '8px 12px', fontSize: '0.7rem', color: '#f87171' }}>Backend check skipped: {pyError}</div>}
      {pyRes && (
        <div className="lab-card" style={{ padding: '8px 12px', fontSize: '0.7rem', color: '#34d399', fontFamily: 'var(--lab-font-mono)' }}>
          Python NumPy Verified: ParamShift-vs-FD Error={pyRes.param_shift_vs_fd_error.toExponential(2)} · Mean={pyRes.mean_reward} · Max={pyRes.max_reward} · ⟨Z₀Z₁Z₂Z₃⟩={pyRes.probe_observables.Z0Z1Z2Z3}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">CartPole-v1 Moving-Avg(10) Return: REINFORCE (Emerald) · Q-DQN (Cyan)</span>
          </div>
          <svg viewBox="0 0 400 205" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px' }}>
            {res.reinforce && (
              <>
                <path d={makePath(rHist, (_, i) => 34 + (i / Math.max(1, rHist.length - 1)) * 348, pt => 168 - (pt.reward / maxR) * 140)} fill="none" stroke="rgba(16,185,129,0.28)" strokeWidth="1.2" />
                <path d={makePath(rHist, (_, i) => 34 + (i / Math.max(1, rHist.length - 1)) * 348, pt => 168 - (pt.avgReward / maxR) * 140)} fill="none" stroke="#10b981" strokeWidth="2.3" />
              </>
            )}
            {res.dqn && (
              <>
                <path d={makePath(dHist, (_, i) => 34 + (i / Math.max(1, dHist.length - 1)) * 348, pt => 168 - (pt.reward / maxR) * 140)} fill="none" stroke="rgba(56,189,248,0.28)" strokeWidth="1.2" />
                <path d={makePath(dHist, (_, i) => 34 + (i / Math.max(1, dHist.length - 1)) * 348, pt => 168 - (pt.avgReward / maxR) * 140)} fill="none" stroke="#38bdf8" strokeWidth="2.3" />
              </>
            )}
            <line x1="30" y1="168" x2="384" y2="168" stroke="rgba(255,255,255,0.2)" />
            <text x="12" y="34" fill="#94a3b8" fontSize="8" fontFamily="monospace">{Math.round(maxR)}</text>
            <text x="12" y="168" fill="#94a3b8" fontSize="8" fontFamily="monospace">0</text>
            <text x="206" y="192" fill="#94a3b8" fontSize="8.5" textAnchor="middle">Episodes 1 → {episodes} (Real Barto–Sutton–Anderson CartPole-v1 Physics)</text>
          </svg>
        </div>

        <div className="lab-card">
          <div className="lab-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="lab-card-title">Live Trained Policy Rollout ({activeRun.algorithm.toUpperCase()})</span>
            <div style={{ display: 'flex', gap: '4px' }}>
              {mode === 'compare' && (
                <button className="lab-action-btn" style={{ fontSize: '0.65rem', padding: '2px 6px' }} onClick={() => { setPlaybackSource(playbackSource === 'reinforce' ? 'dqn' : 'reinforce'); setFrameIdx(0); }}>
                  {playbackSource === 'reinforce' ? 'Show Q-DQN' : 'Show REINFORCE'}
                </button>
              )}
              <button className="lab-action-btn" style={{ fontSize: '0.65rem', padding: '2px 6px' }} onClick={() => setPlaying(p => !p)}>
                {playing ? 'Pause' : 'Play'}
              </button>
            </div>
          </div>
          <svg viewBox="0 0 360 175" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px' }}>
            <line x1="20" y1="138" x2="340" y2="138" stroke="rgba(148,163,184,0.35)" strokeWidth="2" />
            <line x1="48" y1="132" x2="48" y2="144" stroke="#ef4444" strokeWidth="1.5" />
            <line x1="312" y1="132" x2="312" y2="144" stroke="#ef4444" strokeWidth="1.5" />
            <rect x={cartX - 24} y="120" width="48" height="18" rx="4" fill="#38bdf8" opacity="0.9" />
            <line x1={cartX} y1="122" x2={poleX} y2={poleY} stroke="#10b981" strokeWidth="6" strokeLinecap="round" />
            <circle cx={cartX} cy="122" r="4" fill="#0f172a" stroke="#e4e4e7" strokeWidth="1.5" />
            <text x={frame.action === 1 ? cartX + 34 : cartX - 34} y="132" fill="#fbbf24" fontSize="11" textAnchor="middle" fontWeight="700">
              {frame.action === 1 ? '→' : '←'}
            </text>
            <text x="180" y="162" fill="#94a3b8" fontSize="8.5" textAnchor="middle" fontFamily="monospace">
              t={frameIdx + 1}/{traj.length} · x={frame.x.toFixed(2)}m · θ={((frame.theta * 180) / Math.PI).toFixed(1)}°
            </text>
          </svg>
          <input type="range" min="0" max={Math.max(0, traj.length - 1)} value={Math.min(frameIdx, Math.max(0, traj.length - 1))} onChange={e => { setPlaying(false); setFrameIdx(Number(e.target.value)); }} style={{ width: '100%', marginTop: '6px' }} />
        </div>
      </div>

      <div className="lab-card" style={{ padding: '10px 14px' }}>
        <div style={{ fontSize: '0.72rem', fontWeight: '600', color: '#e4e4e7', marginBottom: '6px' }}>
          Trained Input Scaling Weights λ ({activeRun.nParamsLambda} params) &amp; Observable Weights w = [{activeRun.outWeights.join(', ')}]
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {activeRun.lambdaWeights.map((lv, idx) => (
            <span key={idx} style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', padding: '2px 7px', borderRadius: '4px', background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.25)', color: '#7dd3fc' }}>
              λ[{Math.floor(idx / 4)},{idx % 4}]={lv.toFixed(2)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
