import React, { useState, useMemo } from 'react';
import { runQuantumFederatedLearning } from '../../../quantum-engine/labs/mtech-graph-robotics-qfl';
import MetricKpiCard from '../common/MetricKpiCard';

export default function MTechQflPanel() {
  const [numClients, setNumClients] = useState(3);
  const [rounds, setRounds] = useState(8);
  const [eveIntercept, setEveIntercept] = useState(false);

  const qflRes = useMemo(() =>
    runQuantumFederatedLearning({ numClients, rounds, eveIntercept }),
    [numClients, rounds, eveIntercept]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div>
            <div style={{ fontSize: '0.88rem', fontWeight: '700', color: '#f4f4f5' }}>
              Privacy-Preserving Quantum Federated Learning (QFL + BB84 QKD)
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Clients train local VQCs on private data shards and aggregate FedAvg parameter deltas only when QKD QBER ≤ 11.0%.
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Clients:
              <select className="lab-select" value={numClients} onChange={(e) => setNumClients(Number(e.target.value))} style={{ marginLeft: '4px', padding: '2px 6px' }}>
                <option value={2}>2 Institutions</option>
                <option value={3}>3 Institutions</option>
                <option value={4}>4 Institutions</option>
              </select>
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Rounds: {rounds}
              <input type="range" min="4" max="12" value={rounds} onChange={(e) => setRounds(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
            </label>
            <button
              className={`lab-toggle-btn ${eveIntercept ? 'active' : ''}`}
              onClick={() => setEveIntercept(!eveIntercept)}
              style={{ borderColor: eveIntercept ? 'var(--lab-red)' : 'var(--lab-emerald)', color: eveIntercept ? 'var(--lab-red)' : 'var(--lab-emerald)' }}
            >
              {eveIntercept ? 'Eve Intercepting Gradients (ABORT)' : 'QKD Channel Secure'}
            </button>
          </div>
        </div>
      </div>

      <div className="lab-kpi-grid">
        <MetricKpiCard label="Global Federated Test Acc" value={`${qflRes.finalGlobalAcc}%`} subtext={`Aggregated across ${qflRes.numClients} local shards`} highlight="emerald" />
        <MetricKpiCard label="Isolated Solo Client Acc" value={`${qflRes.soloClientAcc}%`} subtext="No Collaboration Baseline" highlight="amber" />
        <MetricKpiCard label="QKD Channel Audits" value={`${qflRes.rounds - qflRes.abortedRounds}/${qflRes.rounds} Verified`} subtext={qflRes.eveIntercept ? 'Eve Detected (>11% QBER) -> Aborted' : 'Zero Data Leakage'} highlight={qflRes.abortedRounds > 0 ? 'red' : 'cyan'} />
        <MetricKpiCard label="Execution Time" value={`${qflRes.runtimeMs}ms`} subtext="Real VQC FedAvg Rounds" highlight="neutral" />
      </div>

      <div className="lab-card">
        <div className="lab-card-header"><span className="lab-card-title">Federated Round Telemetry &amp; QKD Channel Gate</span></div>
        <table className="lab-table">
          <thead>
            <tr><th>Round</th><th>QKD Channel QBER</th><th>Aggregation Status</th><th>Global Test Acc</th><th>Global Loss</th></tr>
          </thead>
          <tbody>
            {qflRes.roundHistory.map(row => (
              <tr key={row.round}>
                <td style={{ fontFamily: 'var(--lab-font-mono)' }}>R{row.round}</td>
                <td style={{ fontFamily: 'var(--lab-font-mono)', color: row.channelSafe ? 'var(--lab-emerald)' : 'var(--lab-red)' }}>{row.qber}%</td>
                <td style={{ color: row.channelSafe ? 'var(--lab-emerald)' : 'var(--lab-red)', fontWeight: '600' }}>
                  {row.channelSafe ? 'Encrypted FedAvg Applied' : 'ABORTED (QBER > 11%)'}
                </td>
                <td style={{ fontFamily: 'var(--lab-font-mono)', fontWeight: '700' }}>{row.globalTestAcc}%</td>
                <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{row.globalLoss}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
