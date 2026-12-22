import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import LabHeader from '../../components/labs/common/LabHeader';
import GuidedLabDrawer from '../../components/labs/common/GuidedLabDrawer';
import MetricKpiCard from '../../components/labs/common/MetricKpiCard';
import UnifiedNavbar from '../../components/shared/UnifiedNavbar';
import { runGroverSearch, runQuantumKnn } from '../../quantum-engine/labs/quantum-search-engine';
import MTechLinearAlgebraPanel from '../../components/labs/algorithms/MTechLinearAlgebraPanel';
import '../../styles/labs.css';

export default function AlgorithmsLabPage({ session }) {
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('grover'); // 'grover' | 'qknn'
  const [activePresetId, setActivePresetId] = useState('grover-5q');

  // Grover state
  const [numQubits, setNumQubits] = useState(5);
  const [targetIndex, setTargetIndex] = useState(19);
  const [secondTarget, setSecondTarget] = useState('');
  const [selectedIter, setSelectedIter] = useState(null);

  // Q-kNN state
  const [kNeighbors, setKNeighbors] = useState(5);
  const [shots, setShots] = useState('analytic');
  const [querySampleIdx, setQuerySampleIdx] = useState(0);

  const groverRes = useMemo(() => {
    const marked = [targetIndex];
    if (secondTarget !== '' && !Number.isNaN(Number(secondTarget))) {
      marked.push(Number(secondTarget));
    }
    return runGroverSearch({ numQubits, markedIndices: marked });
  }, [numQubits, targetIndex, secondTarget]);

  const activeGroverIter = selectedIter !== null
    ? Math.min(selectedIter, groverRes.history.length - 1)
    : groverRes.optimalIterations;
  const activeSnapshot = groverRes.history[activeGroverIter] || groverRes.optimalSnapshot;

  const qknnRes = useMemo(() => {
    return runQuantumKnn({
      k: kNeighbors,
      shots: shots === 'analytic' ? null : Number(shots),
      querySampleIdx
    });
  }, [kNeighbors, shots, querySampleIdx]);

  const presets = [
    {
      id: 'grover-5q',
      name: 'Grover Unstructured Search (32 States · k*=4)',
      apply: () => { setActiveTab('grover'); setNumQubits(5); setTargetIndex(19); setSecondTarget(''); setSelectedIter(null); }
    },
    {
      id: 'grover-multi',
      name: 'Multi-Target Grover (M=2 · 64 States)',
      apply: () => { setActiveTab('grover'); setNumQubits(6); setTargetIndex(17); setSecondTarget('42'); setSelectedIter(null); }
    },
    {
      id: 'qknn-iris',
      name: 'Swap-Test Q-kNN on UCI Iris (k=5)',
      apply: () => { setActiveTab('qknn'); setKNeighbors(5); setShots('analytic'); setQuerySampleIdx(3); }
    }
  ];

  const steps = [
    {
      id: 's1',
      title: 'Verify Grover O(√N) Amplitude Amplification',
      desc: 'Inspect optimal iteration k* = ⌊(π/4)√(N/M)⌋ vs classical O(N) scan.',
      pass: groverRes.peakSuccessProb > 80,
      hint: 'Run Grover search with 4–6 qubits.'
    },
    {
      id: 's2',
      title: 'Observe Over-Rotation Beyond k*',
      desc: 'Step past optimal k* to observe periodic amplitude oscillation.',
      pass: activeGroverIter >= groverRes.optimalIterations,
      hint: 'Click an iteration > k* in the Grover curve.'
    },
    {
      id: 's3',
      title: 'Run Explicit 7-Qubit CSWAP Q-kNN',
      desc: 'Verify ancilla P(0) = ½ + ½|⟨ψ_q|ψ_i⟩|² against classical Euclidean k-NN.',
      pass: qknnRes.quantumAccuracy > 85,
      hint: 'Switch to Swap-Test Q-kNN tab.'
    }
  ];

  return (
    <div className="lab-page-container">
      <LabHeader
        domain="B.Tech Core Algorithms & Search"
        title="Grover Search & Swap-Test Q-kNN Lab"
        status="ONLINE"
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen(!drawerOpen)}
        onOpenComposer={() => navigate('/composer')}
      />

      <div className={`lab-workbench ${drawerOpen ? 'drawer-open' : ''}`}>
        {/* Left Sidebar */}
        <aside className="lab-config-panel">
          <div className="lab-section-title"><span>Algorithm Workbench</span></div>
          <div className="lab-toggle-group" style={{ flexDirection: 'column', gap: '4px', marginBottom: '12px' }}>
            <button
              className={`lab-toggle-btn ${activeTab === 'grover' ? 'active' : ''}`}
              onClick={() => setActiveTab('grover')}
              style={{ textAlign: 'left', padding: '7px 10px' }}
            >
              Grover Unstructured Search
            </button>
            <button
              className={`lab-toggle-btn ${activeTab === 'qknn' ? 'active' : ''}`}
              onClick={() => setActiveTab('qknn')}
              style={{ textAlign: 'left', padding: '7px 10px' }}
            >
              Swap-Test Q-kNN Classifier
            </button>
            <button
              className={`lab-toggle-btn ${activeTab === 'mtech_linalg' ? 'active' : ''}`}
              onClick={() => setActiveTab('mtech_linalg')}
              style={{ textAlign: 'left', padding: '7px 10px' }}
            >
              M.Tech: HHL · QSVT · QPCA
            </button>
          </div>

          {activeTab === 'mtech_linalg' ? (
            <div style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)', lineHeight: 1.45 }}>
              Configure matrix dimension, condition number κ, QPE clock register, and QSVT Chebyshev polynomial degree in the main workbench.
            </div>
          ) : activeTab === 'grover' ? (
            <>
              <div className="lab-form-group" style={{ marginBottom: '10px' }}>
                <label className="lab-label">Search Qubits: {numQubits} (N = {groverRes.databaseSize})</label>
                <input
                  type="range"
                  min="2"
                  max="8"
                  value={numQubits}
                  onChange={(e) => { setNumQubits(Number(e.target.value)); setSelectedIter(null); }}
                  className="lab-slider"
                />
              </div>
              <div className="lab-form-group" style={{ marginBottom: '10px' }}>
                <label className="lab-label">Marked Target State |x*⟩ (0..{groverRes.databaseSize - 1})</label>
                <input
                  type="number"
                  min="0"
                  max={groverRes.databaseSize - 1}
                  value={targetIndex}
                  onChange={(e) => { setTargetIndex(Number(e.target.value)); setSelectedIter(null); }}
                  className="lab-select"
                />
              </div>
              <div className="lab-form-group" style={{ marginBottom: '10px' }}>
                <label className="lab-label">Optional 2nd Marked State</label>
                <input
                  type="number"
                  placeholder="None"
                  min="0"
                  max={groverRes.databaseSize - 1}
                  value={secondTarget}
                  onChange={(e) => { setSecondTarget(e.target.value); setSelectedIter(null); }}
                  className="lab-select"
                />
              </div>
              <div className="lab-form-group">
                <label className="lab-label">Inspect Iteration k = {activeGroverIter} (Optimal k* = {groverRes.optimalIterations})</label>
                <input
                  type="range"
                  min="0"
                  max={groverRes.history.length - 1}
                  value={activeGroverIter}
                  onChange={(e) => setSelectedIter(Number(e.target.value))}
                  className="lab-slider"
                />
              </div>
            </>
          ) : (
            <>
              <div className="lab-form-group" style={{ marginBottom: '10px' }}>
                <label className="lab-label">Neighbors k = {kNeighbors}</label>
                <input type="range" min="1" max="11" step="2" value={kNeighbors} onChange={(e) => setKNeighbors(Number(e.target.value))} className="lab-slider" />
              </div>
              <div className="lab-form-group" style={{ marginBottom: '10px' }}>
                <label className="lab-label">Swap-Test Shot Sampling</label>
                <select className="lab-select" value={shots} onChange={(e) => setShots(e.target.value)}>
                  <option value="analytic">Analytic (Exact Statevector)</option>
                  <option value="512">512 Shots</option>
                  <option value="2048">2048 Shots</option>
                  <option value="8192">8192 Shots</option>
                </select>
              </div>
              <div className="lab-form-group">
                <label className="lab-label">Inspect Test Query Sample #{querySampleIdx}</label>
                <input type="range" min="0" max="37" value={querySampleIdx} onChange={(e) => setQuerySampleIdx(Number(e.target.value))} className="lab-slider" />
              </div>
            </>
          )}
        </aside>

        {/* Center Workspace */}
        <main className="lab-center-workspace">
          {activeTab === 'mtech_linalg' ? (
            <MTechLinearAlgebraPanel />
          ) : activeTab === 'grover' ? (
            <>
              <div className="lab-kpi-grid">
                <MetricKpiCard
                  label="Search Space (2ⁿ)"
                  value={`${groverRes.databaseSize} States`}
                  subtext={`${groverRes.numQubits} Qubits · M=${groverRes.markedCount} Marked`}
                  highlight="cyan"
                />
                <MetricKpiCard
                  label="Optimal Grover Steps (k*)"
                  value={`${groverRes.optimalIterations} Queries`}
                  subtext={`Peak P(target) = ${groverRes.peakSuccessProb}%`}
                  highlight="emerald"
                />
                <MetricKpiCard
                  label="Classical Expected Scan"
                  value={`${groverRes.classicalExpectedQueries} Queries`}
                  subtext="Unstructured O(N) Baseline"
                  highlight="amber"
                />
                <MetricKpiCard
                  label="Quadratic Speedup"
                  value={`${groverRes.speedupRatio}×`}
                  subtext={`At k=${activeGroverIter}: P=${activeSnapshot.targetProb}%`}
                  highlight="cyan"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
                <div className="lab-card">
                  <div className="lab-card-header">
                    <span className="lab-card-title">Amplitude Amplification Curve P(marked) vs. Iteration k</span>
                    <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)' }}>
                      k* = {groverRes.optimalIterations}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '165px', background: '#070709', padding: '10px', borderRadius: '6px' }}>
                    {groverRes.history.map((pt) => {
                      const isActive = pt.iter === activeGroverIter;
                      const isOpt = pt.iter === groverRes.optimalIterations;
                      return (
                        <button
                          key={pt.iter}
                          onClick={() => setSelectedIter(pt.iter)}
                          style={{
                            flex: 1,
                            height: `${Math.max(4, pt.targetProb)}%`,
                            background: isActive ? '#38bdf8' : isOpt ? '#10b981' : 'rgba(255,255,255,0.22)',
                            border: isActive ? '1px solid #fff' : 'none',
                            borderRadius: '2px 2px 0 0',
                            cursor: 'pointer'
                          }}
                          title={`k=${pt.iter}: ${pt.targetProb}% (theory: ${pt.theoreticalProb}%)`}
                        />
                      );
                    })}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', marginTop: '6px' }}>
                    Click any iteration bar to inspect statevector amplitudes (green = optimal k*, cyan = selected k={activeGroverIter}).
                  </div>
                </div>

                <div className="lab-card">
                  <div className="lab-card-header">
                    <span className="lab-card-title">Statevector Amplitudes at k = {activeGroverIter}</span>
                    <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)' }}>
                      Target: {groverRes.markedIndices.map(i => `|${i.toString(2).padStart(numQubits, '0')}⟩`).join(', ')}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '2px', height: '165px', background: '#070709', padding: '10px', borderRadius: '6px', overflowX: 'auto' }}>
                    {activeSnapshot.amplitudes.slice(0, 64).map((amp, idx) => {
                      const isMarked = groverRes.markedIndices.includes(idx);
                      return (
                        <div
                          key={idx}
                          style={{
                            flex: '1 0 3px',
                            height: `${Math.min(100, Math.max(3, Math.abs(amp) * 100))}%`,
                            background: isMarked ? '#10b981' : amp < 0 ? '#ef4444' : 'rgba(56,189,248,0.45)',
                            borderRadius: '2px'
                          }}
                          title={`|${idx}⟩: α = ${amp}`}
                        />
                      );
                    })}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', marginTop: '6px' }}>
                    Showing first {Math.min(64, groverRes.databaseSize)} basis amplitudes (green = marked target).
                  </div>
                </div>
              </div>

              <div className="lab-card" style={{ marginTop: '1.25rem' }}>
                <div className="lab-card-header">
                  <span className="lab-card-title">Classical O(N) vs. Grover O(√N) Scaling Benchmark</span>
                </div>
                <table className="lab-table">
                  <thead>
                    <tr>
                      <th>Qubits n</th>
                      <th>Database Size N = 2ⁿ</th>
                      <th>Classical Expected Queries</th>
                      <th>Grover Optimal Steps k*</th>
                      <th>Query Reduction</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groverRes.scalingCurve.map(row => (
                      <tr key={row.qubits}>
                        <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{row.qubits}</td>
                        <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{row.dbSize}</td>
                        <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-amber)' }}>{row.classicalOps}</td>
                        <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)', fontWeight: '700' }}>{row.groverOps}</td>
                        <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)' }}>{(row.classicalOps / row.groverOps).toFixed(1)}×</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <>
              <div className="lab-kpi-grid">
                <MetricKpiCard label="Swap-Test Q-kNN Acc" value={`${qknnRes.quantumAccuracy}%`} subtext={`k=${qknnRes.k} on UCI Iris`} highlight="emerald" />
                <MetricKpiCard label="Classical Euclidean k-NN" value={`${qknnRes.classicalAccuracy}%`} subtext={`${qknnRes.trainCount} Train · ${qknnRes.testCount} Test`} highlight="cyan" />
                <MetricKpiCard label="Explicit CSWAP Circuit" value={`${qknnRes.inspection.cswapVerification.totalCircuitQubits} Qubits`} subtext={`Ancilla mismatch: ${qknnRes.inspection.cswapVerification.discrepancy}`} highlight="emerald" />
                <MetricKpiCard label="Swap-Test Evaluations" value={`${qknnRes.swapCalls}`} subtext={`Runtime: ${qknnRes.runtimeMs}ms`} highlight="amber" />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
                <div className="lab-card">
                  <div className="lab-card-header">
                    <span className="lab-card-title">Query #{qknnRes.inspection.testIdx} Top-{qknnRes.k} Quantum Neighbors</span>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)', marginBottom: '8px' }}>
                    Features: [{qknnRes.inspection.features.join(', ')}] · True: <b style={{ color: '#fff' }}>{qknnRes.inspection.trueClass}</b> · Q-kNN Pred: <b style={{ color: 'var(--lab-emerald)' }}>{qknnRes.inspection.qPredClass}</b>
                  </div>
                  <table className="lab-table">
                    <thead>
                      <tr>
                        <th>Train #</th>
                        <th>Class</th>
                        <th>Swap Fidelity |⟨q|x⟩|²</th>
                        <th>Quantum Dist</th>
                      </tr>
                    </thead>
                    <tbody>
                      {qknnRes.inspection.topQuantumNeighbors.map((nb, idx) => (
                        <tr key={idx}>
                          <td style={{ fontFamily: 'var(--lab-font-mono)' }}>#{nb.idx}</td>
                          <td>{nb.className}</td>
                          <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)' }}>{nb.fidelity}</td>
                          <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{nb.dist}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="lab-card">
                  <div className="lab-card-header">
                    <span className="lab-card-title">Full 7-Qubit CSWAP Statevector Verification</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.74rem' }}>
                    <div>Joint Register: <code>1 Ancilla + {qknnRes.inspection.cswapVerification.registerQubits}Q Query + {qknnRes.inspection.cswapVerification.registerQubits}Q Train = {qknnRes.inspection.cswapVerification.totalCircuitQubits} Qubits</code></div>
                    <div>Exact Circuit P(ancilla=0): <b style={{ color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>{qknnRes.inspection.cswapVerification.circuitP0}</b></div>
                    <div>Analytical ½ + ½|⟨ψ_q|ψ_i⟩|²: <b style={{ color: 'var(--lab-emerald)', fontFamily: 'var(--lab-font-mono)' }}>{qknnRes.inspection.cswapVerification.analyticalP0}</b></div>
                    <div>Numerical Discrepancy: <b style={{ color: 'var(--lab-emerald)', fontFamily: 'var(--lab-font-mono)' }}>{qknnRes.inspection.cswapVerification.discrepancy}</b></div>
                    <div style={{ marginTop: '6px', padding: '8px', borderRadius: '4px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245,158,11,0.28)', fontSize: '0.68rem', color: '#fcd34d' }}>
                      <strong>QRAM Reality Check:</strong> {qknnRes.groverQueryAdvantage}. Without QRAM, loading N vectors takes O(N) gates; Q-kNN shines when query states arrive quantum-natively.
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </main>
      </div>

      {drawerOpen && (
        <GuidedLabDrawer
          labName="Grover Search & Swap-Test Q-kNN Lab"
          presets={presets}
          activePresetId={activePresetId}
          onSelectPreset={(p) => { setActivePresetId(p.id); p.apply(); }}
          onReset={() => presets[0].apply()}
          steps={steps}
          reportData={{ activeTab, groverRes: { optimalK: groverRes.optimalIterations, peakProb: groverRes.peakSuccessProb }, qknnAcc: qknnRes.quantumAccuracy }}
          onOpenComposer={() => navigate('/composer')}
          onClose={() => setDrawerOpen(false)}
        />
      )}

      <UnifiedNavbar session={session} />
    </div>
  );
}
