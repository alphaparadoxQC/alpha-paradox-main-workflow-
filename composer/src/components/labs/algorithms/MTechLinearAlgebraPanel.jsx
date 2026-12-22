import React, { useState, useMemo } from 'react';
import {
  solveHhlLinearSystem,
  runQsvtAndQpca
} from '../../../quantum-engine/labs/mtech-linear-algebra-engine';
import MetricKpiCard from '../common/MetricKpiCard';

export default function MTechLinearAlgebraPanel() {
  const [subMode, setSubMode] = useState('hhl'); // 'hhl' | 'qsvt'
  const [matrixSize, setMatrixSize] = useState(4);
  const [conditionScale, setConditionScale] = useState(1.2);
  const [clockQubits, setClockQubits] = useState(5);

  const [polyDegree, setPolyDegree] = useState(7);
  const [threshold, setThreshold] = useState(0.25);

  const hhlRes = useMemo(() =>
    solveHhlLinearSystem({ matrixSize, conditionScale, clockQubits }),
    [matrixSize, conditionScale, clockQubits]
  );

  const qsvtRes = useMemo(() =>
    runQsvtAndQpca({ degree: polyDegree, threshold }),
    [polyDegree, threshold]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="lab-card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className={`lab-toggle-btn ${subMode === 'hhl' ? 'active' : ''}`} onClick={() => setSubMode('hhl')}>
              HHL Linear Solver (Ax = b)
            </button>
            <button className={`lab-toggle-btn ${subMode === 'qsvt' ? 'active' : ''}`} onClick={() => setSubMode('qsvt')}>
              QSVT Spectral Filter &amp; QPCA
            </button>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            {subMode === 'hhl' ? (
              <>
                <select className="lab-select" value={matrixSize} onChange={(e) => setMatrixSize(Number(e.target.value))} style={{ fontSize: '0.72rem', padding: '3px 8px' }}>
                  <option value={2}>2×2 Hermitian</option>
                  <option value={4}>4×4 Laplacian</option>
                </select>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Condition Scale: {conditionScale.toFixed(1)}
                  <input type="range" min="0.5" max="3.0" step="0.25" value={conditionScale} onChange={(e) => setConditionScale(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
                </label>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  QPE Clock Qubits: {clockQubits}
                  <input type="range" min="3" max="7" value={clockQubits} onChange={(e) => setClockQubits(Number(e.target.value))} style={{ marginLeft: '6px', width: '65px' }} />
                </label>
              </>
            ) : (
              <>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Chebyshev Degree d: {polyDegree}
                  <input type="range" min="3" max="15" step="2" value={polyDegree} onChange={(e) => setPolyDegree(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
                </label>
                <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                  Singular Value Threshold: {threshold}
                  <input type="range" min="0.1" max="0.6" step="0.05" value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
                </label>
              </>
            )}
          </div>
        </div>
      </div>

      {subMode === 'hhl' ? (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="State Fidelity |⟨x_HHL|x_exact⟩|²" value={`${hhlRes.stateFidelityPercent}%`} subtext={`${hhlRes.totalHhlQubits} Total Qubits (${hhlRes.clockQubits} QPE)`} highlight="emerald" />
            <MetricKpiCard label="Condition Number κ" value={`${hhlRes.conditionNumber}`} subtext={`λ ∈ [${Math.min(...hhlRes.eigenvalues)}, ${Math.max(...hhlRes.eigenvalues)}]`} highlight="cyan" />
            <MetricKpiCard label="Ancilla Post-Select P(1)" value={`${hhlRes.postSelectionProbPercent}%`} subtext="Scales as O(1/κ²) without Amp. Amp." highlight="amber" />
            <MetricKpiCard label="Classical Exact Runtime" value={`${hhlRes.classicalRuntimeMs}ms`} subtext="Gaussian Elimination O(N³)" highlight="neutral" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Normalized Solution State |x⟩: HHL vs. Classical A⁻¹b</span>
              </div>
              <table className="lab-table">
                <thead>
                  <tr><th>Basis |i⟩</th><th>Classical x_i / ||x||</th><th>HHL |x⟩ Amplitude</th><th>Error</th></tr>
                </thead>
                <tbody>
                  {hhlRes.xClassicalUnit.map((val, idx) => (
                    <tr key={idx}>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>|{idx.toString(2).padStart(Math.log2(hhlRes.matrixSize), '0')}⟩</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{val}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)', fontWeight: '700' }}>{hhlRes.xHhlUnit[idx]}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{Math.abs(val - hhlRes.xHhlUnit[idx]).toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ marginTop: '10px', padding: '8px', borderRadius: '4px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245,158,11,0.28)', fontSize: '0.68rem', color: '#fcd34d' }}>
                <strong>HHL &amp; QRAM Reality Check:</strong> Exponential O(log N) speedup requires sparse A, bounded condition number κ, QRAM loading of |b⟩, and outputs a quantum state |x⟩ (not full classical vector readout).
              </div>
            </div>

            <div className="lab-card">
              <div className="lab-card-header">
                <span className="lab-card-title">Condition Number κ Bottleneck (Post-Selection O(1/κ²))</span>
              </div>
              <table className="lab-table">
                <thead>
                  <tr><th>Condition κ</th><th>Post-Select P(anc=1)</th><th>Amp. Amp. Repeats</th></tr>
                </thead>
                <tbody>
                  {hhlRes.kappaSweep.map(row => (
                    <tr key={row.kappa}>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>κ = {row.kappa}</td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', color: row.postSelectionProbPercent < 1 ? 'var(--lab-red)' : 'var(--lab-emerald)' }}>
                        {row.postSelectionProbPercent}%
                      </td>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>{row.amplitudeAmpSteps}×</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="lab-kpi-grid">
            <MetricKpiCard label="QPCA Top-2 Variance" value={`${qsvtRes.top2VariancePercent}%`} subtext={`Eigenvalues: [${qsvtRes.eigenvalues.join(', ')}]`} highlight="emerald" />
            <MetricKpiCard label="QSVT Chebyshev Degree" value={`d = ${qsvtRes.degree}`} subtext="Quantum Signal Processing Phases" highlight="cyan" />
            <MetricKpiCard label="Singular Cutoff" value={`σ_th = ${qsvtRes.threshold}`} subtext="Low-rank Denoising Step Filter" highlight="amber" />
            <MetricKpiCard label="Unification Scope" value="HHL + QPCA + Search" subtext="Subsumed under QSVT Framework" highlight="neutral" />
          </div>

          <div className="lab-card">
            <div className="lab-card-header">
              <span className="lab-card-title">QSVT Chebyshev Polynomial Approximation of Step Filter f(σ)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '130px', background: '#070709', padding: '10px', borderRadius: '6px' }}>
              {qsvtRes.qsvtSpectrum.map((pt, idx) => (
                <div key={idx} style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%', gap: '2px' }}>
                  <div
                    style={{
                      width: '100%',
                      height: `${Math.max(3, Math.min(100, pt.qsvtPoly * 95))}%`,
                      background: pt.targetFilter > 0.5 ? '#10b981' : '#38bdf8',
                      borderRadius: '2px 2px 0 0'
                    }}
                    title={`σ=${pt.sigma}: Target=${pt.targetFilter}, QSVT=${pt.qsvtPoly}`}
                  />
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
