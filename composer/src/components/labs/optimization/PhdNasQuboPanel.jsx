import React, { useState, useEffect, useRef } from 'react';
import { solveQuantumNasQubo, NAS_ARCH_BLOCKS } from '../../../quantum-engine/labs/phd-nas-qubo-engine';
import MetricKpiCard from '../common/MetricKpiCard';

export default function PhdNasQuboPanel() {
  const [macBudget, setMacBudget] = useState(5.5);
  const [qaoaDepth, setQaoaDepth] = useState(2);
  const [res, setRes] = useState(() => solveQuantumNasQubo({ macBudget: 5.5, qaoaDepth: 2 }));
  const firstMountRef = useRef(true);

  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      setRes(solveQuantumNasQubo({ macBudget, qaoaDepth }));
    }, 60);
    return () => clearTimeout(timer);
  }, [macBudget, qaoaDepth]);

  const handleRun = () => setRes(solveQuantumNasQubo({ macBudget, qaoaDepth }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Controls */}
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div>
            <div style={{ fontSize: '0.84rem', fontWeight: '700', color: '#f4f4f5' }}>
              PhD Frontier: Neural Architecture Search (NAS) via QUBO &amp; {res.numQubits}-Qubit QAOA
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', marginTop: '2px' }}>
              Encodes discrete layer blocks &amp; synergistic skip/attention couplings under hardware FLOPs/MACs latency penalty λ(Σcᵢxᵢ − B)² into a 6-qubit QAOA Hamiltonian.
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Compute Budget: {macBudget.toFixed(1)} GMACs
              <input type="range" min="3.0" max="8.0" step="0.5" value={macBudget} onChange={(e) => setMacBudget(Number(e.target.value))} style={{ marginLeft: '6px', width: '90px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              QAOA Depth p:
              <select className="lab-select" value={qaoaDepth} onChange={(e) => setQaoaDepth(Number(e.target.value))} style={{ marginLeft: '6px', padding: '3px 6px' }}>
                <option value={1}>p = 1</option>
                <option value={2}>p = 2</option>
                <option value={3}>p = 3</option>
              </select>
            </label>
            <button className="lab-action-btn primary" onClick={handleRun} style={{ fontSize: '0.74rem', padding: '6px 12px' }}>
              Solve QUBO NAS via QAOA
            </button>
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="lab-kpi-grid">
        <MetricKpiCard label="Global QUBO Optimal Acc" value={`${res.exactOptimal.accScore}%`} subtext={`${res.exactOptimal.totalMacs} GMACs · Energy ${res.exactOptimal.quboEnergy}`} highlight="emerald" />
        <MetricKpiCard label="Greedy Classical NAS" value={`${res.greedySolution.accScore}%`} subtext={`${res.greedySolution.totalMacs} GMACs · Energy ${res.greedySolution.quboEnergy}`} highlight="amber" />
        <MetricKpiCard label="QAOA Expected Energy" value={`${res.qaoaExpectedEnergy}`} subtext={`Opt State |${res.exactOptimal.bitstring}⟩ Prob: ${res.qaoaOptProbPct}%`} highlight="cyan" />
        <MetricKpiCard label="Search Space & Speed" value={`${res.searchSpaceSize} Archs`} subtext={`Exact 6Q QAOA in ${res.runtimeMs}ms`} highlight="neutral" />
      </div>

      {/* Main Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Discrete Search Space Blocks &amp; Optimal Choice</span>
          </div>
          <table className="lab-table" style={{ fontSize: '0.7rem' }}>
            <thead>
              <tr><th>Qubit</th><th>Layer Module</th><th>MACs</th><th>Base Gain</th><th>Selected in Q*</th></tr>
            </thead>
            <tbody>
              {NAS_ARCH_BLOCKS.map((blk, i) => {
                const picked = (res.exactOptimal.mask >> i) & 1;
                return (
                  <tr key={blk.id}>
                    <td style={{ fontFamily: 'monospace' }}>q{i}</td>
                    <td>{blk.label}</td>
                    <td style={{ fontFamily: 'monospace' }}>{blk.macs}</td>
                    <td style={{ fontFamily: 'monospace', color: 'var(--lab-cyan)' }}>+{blk.baseGain}%</td>
                    <td style={{ color: picked ? 'var(--lab-emerald)' : '#64748b', fontWeight: '700' }}>
                      {picked ? 'ACTIVE (1)' : 'OFF (0)'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Top QAOA Sampled Architectures (Exact Statevector)</span>
          </div>
          <table className="lab-table" style={{ fontSize: '0.68rem' }}>
            <thead>
              <tr><th>Bitstring</th><th>Acc Proxy</th><th>MACs</th><th>Feasible</th><th>P(z)</th></tr>
            </thead>
            <tbody>
              {res.qaoaTopCandidates.map(cand => (
                <tr key={cand.bitstring}>
                  <td style={{ fontFamily: 'monospace', color: 'var(--lab-cyan)' }}>|{cand.bitstring}⟩</td>
                  <td style={{ fontFamily: 'monospace', fontWeight: '700' }}>{cand.accScore}%</td>
                  <td style={{ fontFamily: 'monospace' }}>{cand.totalMacs}</td>
                  <td style={{ color: cand.feasible ? 'var(--lab-emerald)' : 'var(--lab-red)' }}>{cand.feasible ? 'YES' : 'OVER'}</td>
                  <td style={{ fontFamily: 'monospace' }}>{cand.probability}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
