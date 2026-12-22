import React, { useState, useEffect, useRef } from 'react';
import { runTfqQuantumDataExperiment, GARMENT_PAIRS } from '../../../quantum-engine/labs/tfq-quantum-data-engine';
import { runBackendTfqQuantumData } from '../../../quantum-engine/labs/dataset-registry';
import MetricKpiCard from '../common/MetricKpiCard';

function GarmentThumbnail({ pixels, origClass, activeLabel, shortA, shortB, pcaTop3 }) {
  const size = 28;
  return (
    <div style={{
      background: '#0b0e14',
      border: '1px solid var(--lab-border)',
      borderRadius: '6px',
      padding: '6px',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '4px'
    }}>
      <svg viewBox={`0 0 ${size} ${size}`} style={{ width: '58px', height: '58px', imageRendering: 'pixelated', borderRadius: '4px', background: '#050608' }}>
        {pixels.map((val, idx) => {
          if (val <= 0.04) return null;
          const x = idx % size;
          const y = Math.floor(idx / size);
          const lum = Math.round(Math.min(255, val * 255));
          return <rect key={idx} x={x} y={y} width="1" height="1" fill={`rgb(${lum},${Math.round(lum * 0.96)},255)`} />;
        })}
      </svg>
      <div style={{ fontSize: '0.62rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-text-secondary)', textAlign: 'center' }}>
        <div>{origClass === 0 ? shortA : shortB}</div>
        <div style={{ color: activeLabel === 1 ? '#f59e0b' : '#22d3ee', fontWeight: '700' }}>
          y_active = {activeLabel}
        </div>
        <div style={{ fontSize: '0.56rem', color: '#64748b' }}>
          z₀={pcaTop3[0].toFixed(1)} z₁={pcaTop3[1].toFixed(1)}
        </div>
      </div>
    </div>
  );
}

export default function TfqQuantumDataWorkbench() {
  const [pairKey, setPairKey] = useState('0_3');
  const [labelMode, setLabelMode] = useState('stilted'); // 'stilted' | 'original'
  const [datasetDim, setDatasetDim] = useState(6);
  const [nTrotter, setNTrotter] = useState(6);
  const [gamma, setGamma] = useState(0.005);
  const [lambdav, setLambdav] = useState(1.1);
  const [labelNoise, setLabelNoise] = useState(0.05);
  const [epochs, setEpochs] = useState(150);

  const [res, setRes] = useState(() =>
    runTfqQuantumDataExperiment({
      pairKey: '0_3',
      labelMode: 'stilted',
      datasetDim: 6,
      nTrotter: 6,
      gamma: 0.005,
      lambdav: 1.1,
      labelNoise: 0.05,
      epochs: 150,
    })
  );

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
      setRes(
        runTfqQuantumDataExperiment({
          pairKey,
          labelMode,
          datasetDim,
          nTrotter,
          gamma,
          lambdav,
          labelNoise,
          epochs,
        })
      );
    }, 140);
    return () => clearTimeout(timer);
  }, [pairKey, labelMode, datasetDim, nTrotter, gamma, lambdav, labelNoise, epochs]);

  const pairInfo = GARMENT_PAIRS[pairKey] || GARMENT_PAIRS['0_3'];

  const handleRunPython11Q = async () => {
    setPyLoading(true);
    setPyError(null);
    try {
      const data = await runBackendTfqQuantumData({
        class_a: pairInfo.classA,
        class_b: pairInfo.classB,
        dataset_dim: 10,
        n_train: 320,
        n_test: 100,
        n_trotter: nTrotter,
        gamma,
        lambdav,
        label_noise: labelNoise,
        label_mode: labelMode,
        epochs: 220,
      });
      setPyRes(data);
    } catch (err) {
      setPyError(err.message || 'Python 11Q backend unavailable.');
    } finally {
      setPyLoading(false);
    }
  };

  const gapPositive = res.generalizationGapPct >= 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Controls Header */}
      <div className="lab-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--lab-text-secondary)' }}>Dataset &amp; Task:</span>
            <select className="lab-select" value={pairKey} onChange={(e) => setPairKey(e.target.value)} style={{ fontSize: '0.72rem' }}>
              <option value="0_3">Fashion-MNIST 0 vs 3 (T-shirt vs Dress)</option>
              <option value="1_7">Fashion-MNIST 1 vs 7 (Trouser vs Sneaker)</option>
            </select>
            <div style={{ display: 'flex', gap: '4px' }}>
              <button
                className={`lab-toggle-btn ${labelMode === 'stilted' ? 'active' : ''}`}
                onClick={() => setLabelMode('stilted')}
                style={{ fontSize: '0.70rem' }}
              >
                Quantum Stilted (Max g)
              </button>
              <button
                className={`lab-toggle-btn ${labelMode === 'original' ? 'active' : ''}`}
                onClick={() => setLabelMode('original')}
                style={{ fontSize: '0.70rem' }}
              >
                Original Classical Labels
              </button>
            </div>
          </div>

          <button
            className="lab-action-btn"
            onClick={handleRunPython11Q}
            disabled={pyLoading}
            style={{ fontSize: '0.70rem', padding: '6px 12px' }}
          >
            {pyLoading ? 'Running 11Q Full Fashion-MNIST...' : 'Verify 11Q Real Fashion-MNIST (Python)'}
          </button>
        </div>

        <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: '0.71rem', color: 'var(--lab-text-secondary)' }}>
            PCA Dim d={datasetDim} ({datasetDim + 1} Qubits):
            <select className="lab-select" value={datasetDim} onChange={(e) => setDatasetDim(Number(e.target.value))} style={{ marginLeft: '6px', fontSize: '0.71rem' }}>
              <option value={4}>4 PCA → 5 Qubits</option>
              <option value={6}>6 PCA → 7 Qubits</option>
              <option value={8}>8 PCA → 9 Qubits</option>
            </select>
          </label>

          <label style={{ fontSize: '0.71rem', color: 'var(--lab-text-secondary)' }}>
            Trotter Steps n={nTrotter}:
            <input type="range" min="1" max="12" step="1" value={nTrotter} onChange={(e) => setNTrotter(Number(e.target.value))} style={{ marginLeft: '6px', width: '90px' }} />
          </label>

          <label style={{ fontSize: '0.71rem', color: 'var(--lab-text-secondary)' }}>
            Classical γ={gamma.toFixed(3)}:
            <input type="range" min="0.001" max="0.025" step="0.001" value={gamma} onChange={(e) => setGamma(Number(e.target.value))} style={{ marginLeft: '6px', width: '85px' }} />
          </label>

          <label style={{ fontSize: '0.71rem', color: 'var(--lab-text-secondary)' }}>
            Stilted λ={lambdav.toFixed(2)}:
            <input type="range" min="0.2" max="3.0" step="0.1" value={lambdav} onChange={(e) => setLambdav(Number(e.target.value))} style={{ marginLeft: '6px', width: '85px' }} />
          </label>

          <label style={{ fontSize: '0.71rem', color: 'var(--lab-text-secondary)' }}>
            Noise={(labelNoise * 100).toFixed(0)}%:
            <input type="range" min="0.0" max="0.20" step="0.01" value={labelNoise} onChange={(e) => setLabelNoise(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
          </label>

          <label style={{ fontSize: '0.71rem', color: 'var(--lab-text-secondary)' }}>
            Epochs={epochs}:
            <input type="range" min="60" max="240" step="30" value={epochs} onChange={(e) => setEpochs(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
          </label>
        </div>

        {pyError && (
          <div style={{ fontSize: '0.68rem', color: '#f87171', fontFamily: 'var(--lab-font-mono)' }}>
            Backend error: {pyError}
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="lab-kpi-grid">
        <MetricKpiCard
          label="Geometric Difference g(K_C ∥ K_PQK)"
          value={res.geometricDiffG.toFixed(3)}
          subtext={`Huang Bound (λ=${lambdav.toFixed(1)}, PCA Var ${(res.totalExplainedVariance * 100).toFixed(1)}%)`}
          highlight={res.geometricDiffG >= 0.65 ? 'emerald' : 'cyan'}
        />
        <MetricKpiCard
          label={`PQK Model (${res.pqkModel.numParams}p)`}
          value={`${(res.pqkModel.finalValAcc * 100).toFixed(1)}%`}
          subtext={`Train ${(res.pqkModel.finalTrainAcc * 100).toFixed(1)}% · ${res.nQubits}Q 1-RDM (${3 * res.nQubits}d)`}
          highlight="amber"
        />
        <MetricKpiCard
          label={`Fair Classical NN (${res.classicalModel.numParams}p)`}
          value={`${(res.classicalModel.finalValAcc * 100).toFixed(1)}%`}
          subtext={`Train ${(res.classicalModel.finalTrainAcc * 100).toFixed(1)}% · ${datasetDim}d PCA Input`}
          highlight="cyan"
        />
        <MetricKpiCard
          label="Validation Generalization Gap"
          value={`${gapPositive ? '+' : ''}${res.generalizationGapPct.toFixed(1)}%`}
          subtext={`${labelMode === 'stilted' ? 'Quantum-Stilted Task' : 'Original Labels'} · ${Math.round(res.runtimeMs)}ms`}
          highlight={gapPositive ? 'emerald' : 'neutral'}
        />
      </div>

      {/* Row 1: Generalization vs Memorization Learning Curves + Live Circuit Diagram */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 0.9fr', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">
              PQK vs Fair Classical NN: Memorization vs Generalization ({labelMode === 'stilted' ? 'Stilted Labels' : 'Original Labels'})
            </span>
          </div>
          {(() => {
            const pqkH = res.pqkModel.history || [];
            const clsH = res.classicalModel.history || [];
            const w = 470, h = 215, pad = 34;
            const xAt = (ep) => pad + ((ep - 1) / Math.max(1, epochs - 1)) * (w - 2 * pad);
            const yAt = (acc) => h - pad - acc * (h - 2 * pad);
            const toPath = (arr, key) =>
              arr.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(d.epoch).toFixed(1)} ${yAt(d[key]).toFixed(1)}`).join(' ');
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={pad} y={14} width={w - 2 * pad} height={h - pad - 14} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                {[0.25, 0.5, 0.75, 1.0].map((tick) => (
                  <g key={tick}>
                    <line x1={pad} y1={yAt(tick)} x2={w - pad} y2={yAt(tick)} stroke="rgba(255,255,255,0.08)" strokeDasharray="3,3" />
                    <text x={pad - 5} y={yAt(tick) + 3} fill="#64748b" fontSize="8.5" textAnchor="end">{Math.round(tick * 100)}%</text>
                  </g>
                ))}
                <path d={toPath(pqkH, 'trainAcc')} fill="none" stroke="#f59e0b" strokeWidth="1.7" strokeOpacity="0.6" />
                <path d={toPath(pqkH, 'valAcc')} fill="none" stroke="#f59e0b" strokeWidth="2.6" strokeDasharray="5,3" />
                <path d={toPath(clsH, 'trainAcc')} fill="none" stroke="#22d3ee" strokeWidth="1.7" strokeOpacity="0.6" />
                <path d={toPath(clsH, 'valAcc')} fill="none" stroke="#22d3ee" strokeWidth="2.6" strokeDasharray="5,3" />
                <text x={w / 2} y={h - 8} fill="#94a3b8" fontSize="8.5" textAnchor="middle">
                  Amber = PQK (Solid=Train, Dashed=Val) · Cyan = Classical NN (Solid=Train, Dashed=Val)
                </text>
              </svg>
            );
          })()}
        </div>

        {/* Live Cirq U_1qb + Heisenberg Trotter V(theta)^n_trotter Schematic */}
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">
              Cirq PQK Circuit: U_1qb + V(θ)^{nTrotter} ({res.nQubits} Qubits)
            </span>
          </div>
          {(() => {
            const { nQubits, sampleThetas } = res.circuitDiagram;
            const w = 430;
            const rowH = 22;
            const h = Math.max(150, 26 + nQubits * rowH);
            const yOf = (q) => 22 + q * rowH;
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                {Array.from({ length: nQubits }, (_, q) => (
                  <g key={q}>
                    <text x={10} y={yOf(q) + 3} fill="#94a3b8" fontSize="8.5" fontFamily="monospace">q({q})</text>
                    <line x1={38} y1={yOf(q)} x2={w - 58} y2={yOf(q)} stroke="rgba(148,163,184,0.35)" strokeWidth="1.2" />
                    {/* U_1qb Wall */}
                    <rect x={46} y={yOf(q) - 7} width={22} height={14} rx="2" fill="#1e293b" stroke="#38bdf8" strokeWidth="1" />
                    <text x={57} y={yOf(q) + 3} fill="#38bdf8" fontSize="7" textAnchor="middle">X·Y·Z</text>
                    {/* Readout 1-RDM */}
                    <rect x={w - 56} y={yOf(q) - 7} width={46} height={14} rx="2" fill="#18181b" stroke="#f59e0b" strokeWidth="1" />
                    <text x={w - 33} y={yOf(q) + 3} fill="#fbbf24" fontSize="7" textAnchor="middle">⟨X,Y,Z⟩</text>
                  </g>
                ))}
                {/* Bricklayer Heisenberg Bonds */}
                {sampleThetas.slice(0, nQubits - 1).map((th, q) => {
                  const xPos = 90 + (q % 2) * 86;
                  const yTop = yOf(q);
                  const yBot = yOf(q + 1);
                  return (
                    <g key={q}>
                      <line x1={xPos + 32} y1={yTop} x2={xPos + 32} y2={yBot} stroke="#10b981" strokeWidth="2" />
                      <rect x={xPos} y={yTop - 7} width={64} height={yBot - yTop + 14} rx="4" fill="rgba(16,185,129,0.16)" stroke="#10b981" strokeWidth="1.1" />
                      <text x={xPos + 32} y={(yTop + yBot) / 2 + 3} fill="#34d399" fontSize="6.8" textAnchor="middle" fontFamily="monospace">
                        Heis({th.toFixed(2)})
                      </text>
                    </g>
                  );
                })}
                <rect x={246} y={14} width={96} height={h - 28} rx="4" fill="rgba(168,85,247,0.1)" stroke="#a855f7" strokeDasharray="3,2" />
                <text x={294} y={h / 2 - 2} fill="#c084fc" fontSize="8" textAnchor="middle" fontWeight="700">× {nTrotter} Trotter</text>
                <text x={294} y={h / 2 + 10} fill="#94a3b8" fontSize="7" textAnchor="middle">Σ XX+YY+ZZ</text>
              </svg>
            );
          })()}
        </div>
      </div>

      {/* Row 2: Kernel Eigenvalue Spectrum + 1-RDM Pauli Matrix + Fashion-MNIST PCA Samples */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
        {/* Eigenvalue Spectrum Comparison */}
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Kernel Spectrum (Top-12 Normalized Eigenvalues)</span>
          </div>
          {(() => {
            const sP = res.spectrumPqkTop12 || [];
            const sO = res.spectrumOrigTop12 || [];
            const maxE = Math.max(0.05, ...sP, ...sO);
            const w = 310, h = 175, pad = 24;
            const barW = (w - 2 * pad) / Math.max(1, sP.length);
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                {sP.map((val, idx) => {
                  const hP = (val / maxE) * (h - 2 * pad);
                  const hO = ((sO[idx] || 0) / maxE) * (h - 2 * pad);
                  const x = pad + idx * barW;
                  return (
                    <g key={idx}>
                      <rect x={x + 1} y={h - pad - hP} width={barW * 0.42} height={hP} fill="#f59e0b" opacity="0.88" />
                      <rect x={x + barW * 0.48} y={h - pad - hO} width={barW * 0.42} height={hO} fill="#22d3ee" opacity="0.88" />
                    </g>
                  );
                })}
                <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8" textAnchor="middle">Eigenmode k=1..12 (Amber=S_PQK, Cyan=S_Orig)</text>
              </svg>
            );
          })()}
        </div>

        {/* 1-RDM Pauli Matrix [nQubits x 3] */}
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">1-RDM Features [nQ × 3] (Class 1 vs Class 0)</span>
          </div>
          <div style={{ maxHeight: '190px', overflowY: 'auto' }}>
            <table className="lab-table" style={{ fontSize: '0.64rem' }}>
              <thead>
                <tr>
                  <th>Qubit</th>
                  <th>⟨X⟩ (y=1 / y=0)</th>
                  <th>⟨Y⟩ (y=1 / y=0)</th>
                  <th>⟨Z⟩ (y=1 / y=0)</th>
                </tr>
              </thead>
              <tbody>
                {res.sample1Rdm.map((row1, q) => {
                  const row0 = res.sample0Rdm[q] || { X: 0, Y: 0, Z: 0 };
                  return (
                    <tr key={q}>
                      <td style={{ fontFamily: 'var(--lab-font-mono)' }}>q{q}</td>
                      <td><span style={{ color: '#f59e0b' }}>{row1.X.toFixed(2)}</span> / <span style={{ color: '#22d3ee' }}>{row0.X.toFixed(2)}</span></td>
                      <td><span style={{ color: '#f59e0b' }}>{row1.Y.toFixed(2)}</span> / <span style={{ color: '#22d3ee' }}>{row0.Y.toFixed(2)}</span></td>
                      <td><span style={{ color: '#f59e0b' }}>{row1.Z.toFixed(2)}</span> / <span style={{ color: '#22d3ee' }}>{row0.Z.toFixed(2)}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Live 28x28 Fashion-MNIST Samples + PCA Explained Variance */}
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">28×28 Fashion-MNIST Samples &amp; PCA Variance</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
            {res.sampleImages.map((img) => (
              <GarmentThumbnail
                key={img.idx}
                pixels={img.pixels}
                origClass={img.origClass}
                activeLabel={img.activeLabel}
                shortA={res.pair.shortA}
                shortB={res.pair.shortB}
                pcaTop3={img.pcaTop3}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Optional 11-Qubit Real Zalando Fashion-MNIST Verification Card */}
      {pyRes && (
        <div className="lab-card" style={{ borderColor: 'rgba(168, 85, 247, 0.45)' }}>
          <div className="lab-card-header">
            <span className="lab-card-title" style={{ color: '#c084fc' }}>
              Python Backend 11-Qubit Real Fashion-MNIST Results ({pyRes.n_qubits} Qubits · {pyRes.n_train} Train / {pyRes.n_test} Test · {pyRes.runtime_ms}ms)
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px', fontSize: '0.72rem', fontFamily: 'var(--lab-font-mono)' }}>
            <div>g(K_C ∥ K_PQK): <strong style={{ color: '#10b981' }}>{pyRes.geometric_difference_g}</strong></div>
            <div>PCA Explained Var: <strong>{(Array.isArray(pyRes.pca_explained_variance) ? pyRes.pca_explained_variance.reduce((a, b) => a + b, 0) * 100 : (pyRes.pca_explained_variance || 0) * 100).toFixed(1)}%</strong></div>
            <div>PQK 11Q ({pyRes.pqk_model.num_params}p) Val: <strong style={{ color: '#f59e0b' }}>{pyRes.pqk_model.final_val_acc}%</strong></div>
            <div>Classical NN ({pyRes.classical_model.num_params}p) Val: <strong style={{ color: '#22d3ee' }}>{pyRes.classical_model.final_val_acc}%</strong></div>
          </div>
        </div>
      )}
    </div>
  );
}
