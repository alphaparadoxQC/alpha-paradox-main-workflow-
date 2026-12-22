import React, { useState } from 'react';
import { runQuantumBayesianLab } from '../../../quantum-engine/labs/qiskit-ml-engine';
import { runBackendQiskitMl } from '../../../quantum-engine/labs/dataset-registry';
import MetricKpiCard from '../common/MetricKpiCard';

function BayesianDagSvg({ network, queryVar, evidence }) {
  const nodes =
    network === 'two_node'
      ? [
          { id: 'X', x: 95, y: 75, desc: 'Prior P(X=1)=0.2' },
          { id: 'Y', x: 255, y: 75, desc: 'Child P(Y|X)' }
        ]
      : [
          { id: 'B', x: 85, y: 36, desc: 'Burglary (0.001)' },
          { id: 'E', x: 255, y: 36, desc: 'Earthquake (0.002)' },
          { id: 'A', x: 170, y: 92, desc: 'Alarm P(A|B,E)' },
          { id: 'J', x: 85, y: 150, desc: 'JohnCalls P(J|A)' },
          { id: 'M', x: 255, y: 150, desc: 'MaryCalls P(M|A)' }
        ];
  const edges =
    network === 'two_node'
      ? [['X', 'Y']]
      : [['B', 'A'], ['E', 'A'], ['A', 'J'], ['A', 'M']];
  const pos = Object.fromEntries(nodes.map(n => [n.id, n]));

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: '600', color: '#38bdf8' }}>Causal Bayesian Network DAG ({nodes.length} Qubits)</span>
        <span style={{ fontSize: '0.6rem', color: 'var(--lab-text-muted)' }}>Green=Query · Amber=Evidence</span>
      </div>
      <svg viewBox="0 0 340 185" style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        {edges.map(([u, v], idx) => {
          const a = pos[u];
          const b = pos[v];
          return (
            <line key={idx} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="rgba(148,163,184,0.45)" strokeWidth="1.8" />
          );
        })}
        {nodes.map((n) => {
          const isQ = n.id === queryVar;
          const isEv = Object.prototype.hasOwnProperty.call(evidence || {}, n.id);
          const stroke = isQ ? '#10b981' : isEv ? '#f59e0b' : '#38bdf8';
          return (
            <g key={n.id}>
              <circle cx={n.x} cy={n.y} r={19} fill="#070709" stroke={stroke} strokeWidth="2.2" />
              <text x={n.x} y={n.y + 4} fill={stroke} fontSize="11" fontWeight="700" fontFamily="monospace" textAnchor="middle">
                {n.id}{isEv ? `=${evidence[n.id]}` : ''}
              </text>
              <text x={n.x} y={n.y + 30} fill="#94a3b8" fontSize="7.5" textAnchor="middle">
                {n.desc}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function QiskitBayesianTab() {
  const [network, setNetwork] = useState('two_node');
  const [cptVariant, setCptVariant] = useState('canonical_pearl');
  const [queryVar, setQueryVar] = useState('Y');
  const [queryVal, setQueryVal] = useState(0);
  const [evidenceVar, setEvidenceVar] = useState('X');
  const [evidenceVal, setEvidenceVal] = useState(1);
  const [threshold, setThreshold] = useState(0.97);
  const [seed, setSeed] = useState(42);
  const [busy, setBusy] = useState(false);

  const [res, setRes] = useState(() =>
    runQuantumBayesianLab({ network: 'two_node', cptVariant: 'canonical_pearl', queryVar: 'Y', queryVal: 0, evidence: { X: 1 }, threshold: 0.97, seed: 42 })
  );
  const [status, setStatus] = useState(
    'Initialized via browser statevector simulation. Click "Run QBayesian Inference" to run Qiskit QBayesian + Exact Classical Enumeration on FastAPI.'
  );

  const handleNetworkSwitch = (nextNet) => {
    setNetwork(nextNet);
    if (nextNet === 'two_node') {
      setQueryVar('Y');
      setQueryVal(0);
      setEvidenceVar('X');
      setEvidenceVal(1);
    } else {
      setQueryVar('B');
      setQueryVal(1);
      setEvidenceVar('J');
      setEvidenceVal(1);
    }
  };

  const handleRun = async () => {
    setBusy(true);
    const evObj = evidenceVar && evidenceVar !== queryVar ? { [evidenceVar]: evidenceVal } : {};
    try {
      const out = await runBackendQiskitMl('bayesian-inference', {
        network,
        cpt_variant: cptVariant,
        query_var: queryVar,
        query_val: queryVal,
        evidence: evObj,
        threshold,
        seed
      });
      setRes(out);
      setStatus(`Completed via [${out.backend}] (${out.execution_mode}) in ${out.total_runtime_ms} ms · converged=${String(out.converged)}.`);
    } catch (err) {
      const fb = runQuantumBayesianLab({ network, cptVariant, queryVar, queryVal, evidence: evObj, threshold, seed });
      setRes(fb);
      setStatus(`Backend unavailable (${err.message}) — running air-gapped browser statevector QBI (${fb.total_runtime_ms} ms).`);
    } finally {
      setBusy(false);
    }
  };

  const varsList = network === 'two_node' ? ['X', 'Y'] : ['B', 'E', 'A', 'J', 'M'];
  const qPost = res.quantum_posterior ?? 0;
  const cPost = res.classical_exact_posterior ?? 0;
  const topJoint = res.top_joint_states || [];
  const evLabel = Object.entries(res.evidence || {}).map(([k, v]) => `${k}=${v}`).join(', ');
  const qEntry = Object.entries(res.query || {})[0] || ['Y', 0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Simulator Notice & CPT Honesty */}
      <div className="lab-card" style={{ padding: '8px 14px', borderColor: 'rgba(245, 158, 11, 0.35)', background: 'rgba(245, 158, 11, 0.05)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
        <div style={{ fontSize: '0.68rem', color: '#fde68a' }}>
          <b>Simulator Notice ({res.execution_mode || 'classical_statevector_simulator'}):</b> Executes `QBayesian` on `StatevectorSampler` vs. exact classical $2^N$ joint enumeration. In `burglary_alarm`, you can toggle <b>Canonical Pearl CPTs</b> (`mcry(theta_A_BE)`) vs. <b>Upstream Notebook Cell 17</b> (which contains a `theta_E` argument typo in the original tutorial).
        </div>
        <span style={{ fontSize: '0.62rem', fontFamily: 'var(--lab-font-mono)', color: '#fbbf24' }}>
          seed={res.seed} · {res.num_qubits}Q · thr={res.threshold}
        </span>
      </div>

      {/* Controls */}
      <div className="lab-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Bayesian Network:
              <select className="lab-select" value={network} onChange={(e) => handleNetworkSwitch(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="two_node">Two-Node X → Y (2 Qubits)</option>
                <option value="burglary_alarm">Pearl Burglary Alarm B,E→A→J,M (5 Qubits)</option>
              </select>
            </label>
            {network === 'burglary_alarm' && (
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                CPT Mode:
                <select className="lab-select" value={cptVariant} onChange={(e) => setCptVariant(e.target.value)} style={{ marginLeft: '6px' }}>
                  <option value="canonical_pearl">Canonical Pearl CPTs (Verified)</option>
                  <option value="notebook_cell17">Upstream Notebook Cell 17 CPTs</option>
                </select>
              </label>
            )}
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Query:
              <select className="lab-select" value={queryVar} onChange={(e) => setQueryVar(e.target.value)} style={{ marginLeft: '6px' }}>
                {varsList.map(v => <option key={v} value={v}>{v}</option>)}
              </select>
              <select className="lab-select" value={queryVal} onChange={(e) => setQueryVal(Number(e.target.value))} style={{ marginLeft: '4px' }}>
                <option value={1}>= 1</option>
                <option value={0}>= 0</option>
              </select>
            </label>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Evidence:
              <select className="lab-select" value={evidenceVar} onChange={(e) => setEvidenceVar(e.target.value)} style={{ marginLeft: '6px' }}>
                {varsList.filter(v => v !== queryVar).map(v => <option key={v} value={v}>{v}</option>)}
              </select>
              <select className="lab-select" value={evidenceVal} onChange={(e) => setEvidenceVal(Number(e.target.value))} style={{ marginLeft: '4px' }}>
                <option value={1}>= 1</option>
                <option value={0}>= 0</option>
              </select>
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Threshold: <b>{threshold}</b>
              <input type="range" min="0.80" max="0.99" step="0.01" value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} style={{ marginLeft: '6px', width: '65px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Seed:
              <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} className="lab-select" style={{ marginLeft: '6px', width: '58px', padding: '2px 5px' }} />
            </label>
          </div>
          <button type="button" className="lab-action-btn primary" onClick={handleRun} disabled={busy} style={{ fontSize: '0.72rem', padding: '6px 12px' }}>
            {busy ? 'Running QBayesian...' : 'Run QBayesian vs. Exact Classical'}
          </button>
        </div>
        <div style={{ fontSize: '0.68rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>{status}</div>
      </div>

      {/* Posterior KPI Comparison */}
      <div className="lab-kpi-grid">
        <MetricKpiCard
          label={`Quantum P(${qEntry[0]}=${qEntry[1]} | ${evLabel})`}
          value={`${(qPost * 100).toFixed(2)}%`}
          subtext={`Raw prob: ${qPost} · converged=${String(res.converged)}`}
          highlight="emerald"
        />
        <MetricKpiCard
          label={`Classical Exact P(${qEntry[0]}=${qEntry[1]} | ${evLabel})`}
          value={`${(cPost * 100).toFixed(2)}%`}
          subtext={`Raw prob: ${cPost} · 2^${res.num_qubits} Joint Enumeration`}
          highlight="cyan"
        />
        <MetricKpiCard
          label="Absolute Inference Error |ΔP|"
          value={`${res.abs_error ?? 0}`}
          subtext={`Grover Threshold: ${res.threshold}`}
          highlight={res.abs_error < 0.02 ? 'emerald' : 'amber'}
        />
        <MetricKpiCard
          label="Runtime (Q vs. C Exact)"
          value={`${res.quantum_runtime_ms ?? 0} ms`}
          subtext={`Classical Exact: ${res.classical_runtime_ms ?? 0} ms · ${res.circuit_summary?.total_gates ?? 0} gates`}
          highlight="neutral"
        />
      </div>

      {/* DAG + Posterior Bars & Top Joint Bitstrings */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: '1rem' }}>
        <BayesianDagSvg network={res.network} queryVar={qEntry[0]} evidence={res.evidence} />

        <div className="lab-card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="lab-card-header">
            <span className="lab-card-title">Posterior &amp; Rejection Sampling Readout</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', marginBottom: '3px' }}>
                <span style={{ color: '#10b981' }}>Quantum QBayesian Inference</span>
                <span style={{ fontFamily: 'monospace', color: '#10b981' }}>{(qPost * 100).toFixed(3)}%</span>
              </div>
              <div style={{ height: '10px', background: '#0c0e13', borderRadius: '999px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ width: `${Math.min(100, qPost * 100)}%`, height: '100%', background: '#10b981' }} />
              </div>
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', marginBottom: '3px' }}>
                <span style={{ color: '#38bdf8' }}>Classical Exact Joint Enumeration</span>
                <span style={{ fontFamily: 'monospace', color: '#38bdf8' }}>{(cPost * 100).toFixed(3)}%</span>
              </div>
              <div style={{ height: '10px', background: '#0c0e13', borderRadius: '999px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ width: `${Math.min(100, cPost * 100)}%`, height: '100%', background: '#38bdf8' }} />
              </div>
            </div>
          </div>

          <div style={{ fontSize: '0.66rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-text-secondary)', background: '#070709', padding: '8px', borderRadius: '4px' }}>
            {Object.entries(res.rejection_distribution || {}).map(([k, v]) => (
              <div key={k}>{k}: <b>{v}</b></div>
            ))}
          </div>
        </div>
      </div>

      {/* CPT Angles Table + Joint Prior States */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: '1rem' }}>
        <div className="lab-card" style={{ padding: '12px 14px' }}>
          <div className="lab-card-header">
            <span className="lab-card-title">Amplitude Angle Encoding CPTs (θ = 2 arcsin √P)</span>
          </div>
          <div style={{ maxHeight: '190px', overflowY: 'auto', marginTop: '6px' }}>
            <table className="lab-table" style={{ fontSize: '0.66rem' }}>
              <thead>
                <tr><th>Node</th><th>Condition</th><th>P(1 | cond)</th><th>θ (radians)</th></tr>
              </thead>
              <tbody>
                {(res.cpt_table || []).map((r, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: '700', color: '#38bdf8' }}>{r.node}</td>
                    <td style={{ fontFamily: 'monospace' }}>{r.condition}</td>
                    <td style={{ fontFamily: 'monospace' }}>{r.prob}</td>
                    <td style={{ fontFamily: 'monospace', color: '#10b981' }}>{r.theta_rad}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lab-card" style={{ padding: '12px 14px' }}>
          <div className="lab-card-header">
            <span className="lab-card-title">Dominant Prior Joint Bitstrings (P &gt; 0.0001)</span>
          </div>
          <div style={{ maxHeight: '190px', overflowY: 'auto', marginTop: '6px' }}>
            <table className="lab-table" style={{ fontSize: '0.66rem' }}>
              <thead>
                <tr><th>Joint State Assignment</th><th>Exact Probability</th></tr>
              </thead>
              <tbody>
                {topJoint.map((r, i) => (
                  <tr key={i}>
                    <td style={{ fontFamily: 'monospace', color: '#e2e8f0' }}>{r.state}</td>
                    <td style={{ fontFamily: 'monospace', color: '#c084fc' }}>{r.prob}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Formula, Hyperparameters & License Footer */}
      <div className="lab-card" style={{ padding: '10px 14px', fontSize: '0.68rem', color: 'var(--lab-text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div>
          <b style={{ color: '#e2e8f0' }}>Formulas &amp; Hyperparameters:</b> Angle mapping <code>θ = 2 arcsin(√P)</code> via <code>R_Y / CR_Y / MCR_Y</code>; Posterior query <code>P(Q|E) = P(Q,E)/P(E)</code> via <code>QBayesian(threshold={res.threshold})</code> rejection sampling &amp; Grover amplitude amplification (<code>{res.num_qubits}Q</code>, depth <code>{res.circuit_summary?.decomposed_depth ?? '-'}</code>, {res.circuit_summary?.total_gates ?? '-'} gates).
        </div>
        <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)' }}>
          {res.attribution || 'Adapted from qiskit-community/qiskit-machine-learning 13_quantum_bayesian_inference.ipynb (Apache-2.0 License)'}
        </div>
      </div>
    </div>
  );
}
