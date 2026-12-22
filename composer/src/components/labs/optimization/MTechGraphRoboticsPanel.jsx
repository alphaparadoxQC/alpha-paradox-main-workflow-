import React, { useState, useMemo } from 'react';
import {
  runCtqwAndQgnn,
  runRoboticsMotionPlanningQubo
} from '../../../quantum-engine/labs/mtech-graph-robotics-qfl';
import MetricKpiCard from '../common/MetricKpiCard';

export default function MTechGraphRoboticsPanel() {
  const [subMode, setSubMode] = useState('ctqw'); // 'ctqw' | 'robotics'
  const [graphPreset, setGraphPreset] = useState('barbell');
  const [walkTime, setWalkTime] = useState(2.4);

  const [penaltyColl, setPenaltyColl] = useState(8.0);
  const [qaoaP, setQaoaP] = useState(2);

  const ctqwRes = useMemo(() => runCtqwAndQgnn({ walkTime, graphPreset }), [walkTime, graphPreset]);
  const robRes = useMemo(() => runRoboticsMotionPlanningQubo({ penaltyCollision: penaltyColl, p: qaoaP }), [penaltyColl, qaoaP]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className={`lab-toggle-btn ${subMode === 'ctqw' ? 'active' : ''}`} onClick={() => setSubMode('ctqw')}>
              QGNN &amp; Continuous-Time Quantum Walk (CTQW)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'robotics' ? 'active' : ''}`} onClick={() => setSubMode('robotics')}>
              Multi-Robot Collision-Free Motion QUBO
            </button>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            {subMode === 'ctqw' ? (
              <>
                <select className="lab-select" value={graphPreset} onChange={(e) => setGraphPreset(e.target.value)} style={{ fontSize: '0.72rem', padding: '3px 8px' }}>
                  <option value="barbell">Barbell Graph (2 Communities + Bridge)</option>
                  <option value="ring_chords">8-Node Ring + Chords</option>
                </select>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Walk Time t: {walkTime.toFixed(1)}
                  <input type="range" min="0.4" max="4.8" step="0.2" value={walkTime} onChange={(e) => setWalkTime(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
                </label>
              </>
            ) : (
              <>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Collision Penalty: {penaltyColl}
                  <input type="range" min="2" max="12" step="1" value={penaltyColl} onChange={(e) => setPenaltyColl(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
                </label>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  QAOA p:
                  <select className="lab-select" value={qaoaP} onChange={(e) => setQaoaP(Number(e.target.value))} style={{ marginLeft: '4px', padding: '2px 6px', width: '50px' }}>
                    <option value={1}>1</option>
                    <option value={2}>2</option>
                    <option value={3}>3</option>
                  </select>
                </label>
              </>
            )}
          </div>
        </div>
      </div>

      {subMode === 'ctqw' ? (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="Quantum Walk Tunneling (Nodes 4–7)" value={`${ctqwRes.targetCommProbQt}%`} subtext="Unitary U(t) = exp(-iAt) from Node 0" highlight="cyan" />
            <MetricKpiCard label="Classical Random Walk (Nodes 4–7)" value={`${ctqwRes.targetCommProbCl}%`} subtext="Diffusive exp(-Lt) Bottleneck" highlight="amber" />
            <MetricKpiCard label="Graph Topology" value={`${ctqwRes.numNodes} Nodes`} subtext={ctqwRes.graphPreset === 'barbell' ? 'K₄–K₄ Bridge Bottleneck' : 'Small-World Ring'} highlight="neutral" />
            <MetricKpiCard label="Propagation Time" value={`t = ${ctqwRes.walkTime}`} subtext="Exact Symmetric Eigendecomposition" highlight="emerald" />
          </div>

          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">Node Occupancy Probability: CTQW (Cyan) vs. Classical Walk (Amber)</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              {ctqwRes.nodeProbabilities.map(row => (
                <div key={row.node} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.7rem', fontFamily: 'var(--lab-font-mono)' }}>
                  <span style={{ minWidth: '72px' }}>Node {row.node} (d={row.degree})</span>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <div style={{ width: `${Math.min(100, row.quantumProbPercent * 1.4)}%`, height: '6px', background: '#00e5ff', borderRadius: '2px' }} />
                    <div style={{ width: `${Math.min(100, row.classicalProbPercent * 1.4)}%`, height: '6px', background: '#f59e0b', borderRadius: '2px' }} />
                  </div>
                  <span style={{ minWidth: '110px', textAlign: 'right' }}>Q:{row.quantumProbPercent}% · C:{row.classicalProbPercent}%</span>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="QAOA Trajectory Plan" value={robRes.isCollisionFree && robRes.isOneHotValid ? 'COLLISION-FREE' : 'CONFLICT'} subtext={robRes.chosenNames.join(' + ')} highlight={robRes.isCollisionFree ? 'emerald' : 'red'} />
            <MetricKpiCard label="Total Actuator Cost" value={`${robRes.totalPathCost}`} subtext={`QUBO Energy: ${robRes.qaoa.qaoaEnergy}`} highlight="cyan" />
            <MetricKpiCard label="Greedy Shortest Path" value={robRes.greedyBaseline.collision ? 'COLLISION!' : 'SAFE'} subtext={`${robRes.greedyBaseline.paths.join(' + ')}`} highlight="red" />
            <MetricKpiCard label="QAOA Runtime" value={`${robRes.runtimeMs}ms`} subtext={`${robRes.numQubits} Qubits · Exact: ${robRes.qaoa.exactBestEnergy}`} highlight="neutral" />
          </div>

          <div className="lab-card">
            <div className="lab-card-header"><span className="lab-card-title">Candidate Trajectory Matrix &amp; Top QAOA Schedules</span></div>
            <table className="lab-table">
              <thead>
                <tr><th>Bitstring |z⟩</th><th>Selected Trajectories</th><th>Prob (%)</th><th>QUBO Energy</th></tr>
              </thead>
              <tbody>
                {robRes.qaoa.topSamples.map((s, idx) => {
                  const sel = s.bitstring.split('').map((b, i) => (b === '1' ? robRes.pathNames[i] : null)).filter(Boolean);
                  return (
                    <tr key={idx}>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)' }}>|{s.bitstring}⟩</td>
                      <td>{sel.join(' · ') || 'None'}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{s.probPercent}%</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{s.energy}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
