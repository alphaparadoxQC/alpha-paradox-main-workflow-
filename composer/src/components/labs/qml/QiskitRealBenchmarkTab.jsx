import React, { useState } from 'react';
import { runRealDatasetBenchmark } from '../../../quantum-engine/labs/qiskit-ml-engine';
import { getLocalPreparedArtifact } from '../../../quantum-engine/labs/browser-ingest';
import { runBackendQiskitMl } from '../../../quantum-engine/labs/dataset-registry';
import { useResearchArtifact } from '../common/ResearchArtifactContext';
import { ConfusionMatrixCard } from '../common/OutputChartPack';
import MetricKpiCard from '../common/MetricKpiCard';

const CLASS_COLORS = ['#38bdf8', '#f59e0b', '#10b981', '#a855f7', '#ec4899'];

function DecisionBoundarySvg({ gridObj, points = [], classNames = [], title, accent }) {
  const w = 360;
  const h = 220;
  const pad = 28;
  const grid = gridObj?.grid || [];
  const rows = grid.length;
  const cols = grid[0]?.length || 0;
  const [xMin, xMax] = gridObj?.x_range || [-1, 1];
  const [yMin, yMax] = gridObj?.y_range || [-1, 1];

  const xPos = (x) => pad + ((x - xMin) / Math.max(1e-6, xMax - xMin)) * (w - 2 * pad);
  const yPos = (y) => h - pad - ((y - yMin) / Math.max(1e-6, yMax - yMin)) * (h - 2 * pad);

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: '600', color: accent }}>{title}</span>
        <span style={{ fontSize: '0.62rem', color: 'var(--lab-text-muted)' }}>2D PCA Decision Surface</span>
      </div>
      {rows === 0 ? (
        <div style={{ fontSize: '0.7rem', color: 'var(--lab-text-muted)', padding: '36px 12px', textAlign: 'center' }}>
          Decision surface contour renders in <b>PCA 2D (2 Qubits)</b> mode. Switch Feature Mode to <b>PCA 2D</b> to compare decision regions visually.
        </div>
      ) : (
        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
          {grid.map((row, r) =>
            row.map((cls, c) => {
              const cellW = (w - 2 * pad) / cols;
              const cellH = (h - 2 * pad) / rows;
              const cx = pad + c * cellW;
              const cy = h - pad - (r + 1) * cellH;
              const fill = CLASS_COLORS[cls % CLASS_COLORS.length];
              return (
                <rect
                  key={`${r}-${c}`}
                  x={cx}
                  y={cy}
                  width={cellW + 0.6}
                  height={cellH + 0.6}
                  fill={fill}
                  fillOpacity="0.22"
                />
              );
            })
          )}
          <rect x={pad} y={pad} width={w - 2 * pad} height={h - 2 * pad} fill="none" stroke="rgba(255,255,255,0.16)" />
          {points.map((pt, i) => (
            <circle
              key={i}
              cx={xPos(pt.x)}
              cy={yPos(pt.y)}
              r={2.9}
              fill={CLASS_COLORS[pt.label % CLASS_COLORS.length]}
              stroke="#070709"
              strokeWidth="0.7"
            >
              <title>{`${classNames[pt.label] || pt.label}: (${pt.x}, ${pt.y})`}</title>
            </circle>
          ))}
        </svg>
      )}
    </div>
  );
}

function CircuitSummaryDiagram({ summary, accent, title }) {
  const [showQasm, setShowQasm] = useState(false);
  if (!summary) return null;
  const nQ = Math.max(1, summary.num_qubits || 2);
  const timeline = summary.gate_timeline || [];
  const stepSlots = Math.max(4, Math.min(18, timeline.length || 6));
  const w = 440;
  const rowH = 26;
  const h = Math.max(76, nQ * rowH + 26);
  const leftPad = 36;
  const rightPad = 16;
  const dx = (w - leftPad - rightPad) / stepSlots;

  const gateColor = (g) => {
    if (g === 'h') return '#38bdf8';
    if (g === 'cx') return '#f59e0b';
    if (g === 'rz' || g === 'p' || g === 'u') return '#a855f7';
    if (g === 'ry' || g === 'r') return '#10b981';
    return '#94a3b8';
  };

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: '600', color: accent }}>{title}</span>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '0.62rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-text-secondary)' }}>
          <span>{summary.num_qubits}Q</span>
          <span>· {summary.num_parameters} Params</span>
          <span>· Depth {summary.decomposed_depth}</span>
          <span>· CX {summary.cx_count}</span>
          {summary.qasm && (
            <button
              type="button"
              className="lab-toggle-btn"
              onClick={() => setShowQasm(s => !s)}
              style={{ fontSize: '0.58rem', padding: '2px 6px' }}
            >
              {showQasm ? 'Diagram' : 'OpenQASM'}
            </button>
          )}
        </div>
      </div>

      {showQasm && summary.qasm ? (
        <pre
          style={{
            margin: 0,
            maxHeight: '130px',
            overflow: 'auto',
            background: '#0c0e13',
            padding: '8px',
            borderRadius: '4px',
            fontSize: '0.62rem',
            color: '#cbd5e1',
            fontFamily: 'var(--lab-font-mono)'
          }}
        >
          {summary.qasm}
        </pre>
      ) : (
        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
          {Array.from({ length: nQ }, (_, q) => {
            const y = 20 + q * rowH;
            return (
              <g key={q}>
                <text x={8} y={y + 3} fill="#94a3b8" fontSize="9" fontFamily="monospace">{`q[${q}]`}</text>
                <line x1={leftPad} y1={y} x2={w - rightPad} y2={y} stroke="rgba(148,163,184,0.35)" strokeWidth="1.2" />
              </g>
            );
          })}
          {timeline.slice(0, stepSlots).map((op, idx) => {
            const x = leftPad + (idx + 0.5) * dx;
            const col = gateColor(op.gate);
            if (op.gate === 'cx' && op.qubits.length >= 2) {
              const yCtrl = 20 + op.qubits[0] * rowH;
              const yTarg = 20 + op.qubits[1] * rowH;
              return (
                <g key={idx}>
                  <line x1={x} y1={yCtrl} x2={x} y2={yTarg} stroke={col} strokeWidth="1.5" />
                  <circle cx={x} cy={yCtrl} r={3.5} fill={col} />
                  <circle cx={x} cy={yTarg} r={6} fill="none" stroke={col} strokeWidth="1.5" />
                  <line x1={x - 4} y1={yTarg} x2={x + 4} y2={yTarg} stroke={col} strokeWidth="1.4" />
                  <line x1={x} y1={yTarg - 4} x2={x} y2={yTarg + 4} stroke={col} strokeWidth="1.4" />
                </g>
              );
            }
            const q0 = op.qubits[0] ?? 0;
            const y = 20 + q0 * rowH;
            return (
              <g key={idx}>
                <rect x={x - 9} y={y - 9} width={18} height={18} rx={3} fill="#070709" stroke={col} strokeWidth="1.3" />
                <text x={x} y={y + 3} fill={col} fontSize="7.5" fontFamily="monospace" textAnchor="middle">
                  {op.gate.toUpperCase().slice(0, 3)}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      <div style={{ marginTop: '5px', fontSize: '0.6rem', color: 'var(--lab-text-muted)', fontFamily: 'var(--lab-font-mono)' }}>
        Ops: {Object.entries(summary.gate_counts || {}).map(([k, v]) => `${k.toUpperCase()}=${v}`).join(' · ')}
      </div>
    </div>
  );
}

export default function QiskitRealBenchmarkTab() {
  const { preparedArtifact, rawInspection } = useResearchArtifact();
  const customArtifactId = preparedArtifact?.artifact_id || rawInspection?.artifact_id || null;

  const [dataset, setDataset] = useState('iris');
  const [featureMode, setFeatureMode] = useState('pca_2d');
  const [ansatzType, setAnsatzType] = useState('real_amplitudes');
  const [ansatzReps, setAnsatzReps] = useState(3);
  const [zzReps, setZzReps] = useState(1);
  const [maxIter2q, setMaxIter2q] = useState(40);
  const [maxIter4q, setMaxIter4q] = useState(60);
  const [classicalKernel, setClassicalKernel] = useState('rbf');
  const [seed, setSeed] = useState(123);

  const [pairXIdx, setPairXIdx] = useState(0);
  const [pairYIdx, setPairYIdx] = useState(2);

  const [result, setResult] = useState(() =>
    runRealDatasetBenchmark({
      dataset: 'iris',
      featureMode: 'pca_2d',
      ansatzType: 'real_amplitudes',
      ansatzReps: 3,
      zzReps: 1,
      maxIter2q: 40,
      maxIter4q: 60,
      classicalKernel: 'rbf',
      seed: 123,
      runSuite: false
    })
  );
  const [busyMode, setBusyMode] = useState(null); // null | 'pair' | 'suite'
  const [statusMsg, setStatusMsg] = useState(
    'Initialized with instant browser statevector preview. Click "Run Classical vs Quantum" or "Run Full 5-Model Suite" to execute native Qiskit VQC on FastAPI.'
  );

  const buildRequestPayload = (useSuite, useArtifact) => ({
    dataset: useArtifact && customArtifactId ? 'custom' : dataset,
    artifact_id: useArtifact ? customArtifactId : null,
    feature_mode: featureMode,
    pca_components: 2,
    train_ratio: 0.8,
    scaler: 'minmax',
    zz_reps: zzReps,
    ansatz_type: ansatzType,
    ansatz_reps: ansatzReps,
    max_iter_2q: maxIter2q,
    max_iter_4q: maxIter4q,
    classical_kernel: classicalKernel,
    seed,
    run_suite: useSuite
  });

  const handleRun = async (useSuite = false, useCustomArtifact = false) => {
    setBusyMode(useSuite ? 'suite' : 'pair');
    setStatusMsg(
      useSuite
        ? 'Executing 5-model Classical SVC vs Quantum VQC suite (4D Raw + 2D PCA) via Qiskit StatevectorSampler...'
        : 'Training Classical SVC baseline & Quantum VQC side-by-side...'
    );
    try {
      if (useCustomArtifact && typeof customArtifactId === 'string' && customArtifactId.startsWith('browser_art_')) {
        throw new Error('Browser-local uploaded artifact active');
      }
      const res = await runBackendQiskitMl('real-benchmark', buildRequestPayload(useSuite, useCustomArtifact));
      setResult(res);
      setStatusMsg(
        `Python Backend [${res.backend}] completed (${res.mode}) in ${res.total_runtime_ms} ms — ${res.n_train} train / ${res.n_test} test samples.`
      );
    } catch (err) {
      const localArt = useCustomArtifact
        ? preparedArtifact?.X_raw
          ? preparedArtifact
          : getLocalPreparedArtifact(customArtifactId)
        : null;
      const customData =
        localArt?.X_raw?.length >= 8
          ? {
              name: localArt.filename || 'Uploaded CSV',
              X: localArt.X_raw,
              y: localArt.Y_raw || [],
              featureNames: localArt.feature_names,
              classNames: localArt.class_names?.length >= 2 ? localArt.class_names : ['Class 0', 'Class 1']
            }
          : null;
      const fallback = runRealDatasetBenchmark({
        dataset,
        featureMode,
        ansatzType,
        ansatzReps,
        zzReps,
        maxIter2q,
        maxIter4q,
        classicalKernel,
        seed,
        runSuite: useSuite,
        customData
      });
      setResult(fallback);
      setStatusMsg(`Backend unavailable (${err.message}) — ran browser N-qubit simulation fallback in ${fallback.total_runtime_ms} ms.`);
    } finally {
      setBusyMode(null);
    }
  };

  const eda = result?.eda || {};
  const classical = result?.classical || {};
  const quantum = result?.quantum || {};
  const classNames = eda.class_names || ['Class 0', 'Class 1', 'Class 2'];
  const featNames = eda.feature_names || ['f0', 'f1', 'f2', 'f3'];

  const accDelta = Number(
    ((quantum.test_metrics?.accuracy ?? 0) - (classical.test_metrics?.accuracy ?? 0)).toFixed(2)
  );

  const safeXIdx = Math.min(pairXIdx, Math.max(0, featNames.length - 1));
  const safeYIdx = Math.min(pairYIdx, Math.max(0, featNames.length - 1));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Custom Uploaded Artifact Strip (for user-uploaded CSV/XLSX datasets) */}
      {customArtifactId && (
        <div
          className="lab-card"
          style={{
            padding: '10px 14px',
            borderColor: 'rgba(16, 185, 129, 0.35)',
            background: 'rgba(16, 185, 129, 0.06)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px'
          }}
        >
          <div style={{ fontSize: '0.72rem', color: '#e2e8f0' }}>
            <strong style={{ color: '#34d399' }}>Custom Tabular Dataset Ready ({rawInspection?.filename || customArtifactId}):</strong>{' '}
            Benchmark Classical SVC vs Quantum VQC directly on your uploaded file.
          </div>
          <button
            type="button"
            className="lab-action-btn primary"
            disabled={!!busyMode}
            onClick={() => handleRun(false, true)}
            style={{ fontSize: '0.7rem', padding: '5px 12px' }}
          >
            {busyMode ? 'Running...' : 'Benchmark on Uploaded Dataset'}
          </button>
        </div>
      )}

      {/* Top Configuration & Run Toolbar */}
      <div className="lab-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Dataset:
              <select className="lab-select" value={dataset} onChange={(e) => setDataset(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="iris">Iris (UCI · 3 Classes, 4D)</option>
                <option value="wine">Wine (UCI · 3 Classes, Top-4D)</option>
                <option value="breast_cancer">Breast Cancer (UCI · Binary, Top-4D)</option>
                <option value="moons">Two Moons (Synthetic 2D)</option>
              </select>
            </label>

            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Feature Mode:
              <select className="lab-select" value={featureMode} onChange={(e) => setFeatureMode(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="pca_2d">PCA 2D (2 Qubits · Fast)</option>
                <option value="raw">Raw 4D Features (4 Qubits)</option>
              </select>
            </label>

            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              Classical SVC Kernel:
              <select className="lab-select" value={classicalKernel} onChange={(e) => setClassicalKernel(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="rbf">RBF (Notebook Default)</option>
                <option value="linear">Linear</option>
                <option value="poly">Polynomial (deg=3)</option>
              </select>
            </label>

            <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
              VQC Ansatz:
              <select className="lab-select" value={ansatzType} onChange={(e) => setAnsatzType(e.target.value)} style={{ marginLeft: '6px' }}>
                <option value="real_amplitudes">RealAmplitudes</option>
                <option value="efficient_su2">EfficientSU2</option>
              </select>
            </label>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="lab-action-btn primary"
              onClick={() => handleRun(false, false)}
              disabled={!!busyMode}
              style={{ fontSize: '0.72rem', padding: '6px 12px' }}
            >
              {busyMode === 'pair' ? 'Training Classical + VQC...' : 'Run Classical vs Quantum'}
            </button>
            <button
              type="button"
              className="lab-action-btn"
              onClick={() => handleRun(true, false)}
              disabled={!!busyMode}
              style={{ fontSize: '0.72rem', padding: '6px 12px', borderColor: 'rgba(124,58,237,0.4)', color: '#6d28d9' }}
            >
              {busyMode === 'suite' ? 'Running 5-Model Suite...' : 'Run Full 5-Model Suite (Cell 46)'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '8px' }}>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            ZZFeatureMap Reps: <b>{zzReps}</b>
            <input type="range" min="1" max="3" value={zzReps} onChange={(e) => setZzReps(Number(e.target.value))} style={{ marginLeft: '6px', width: '65px' }} />
          </label>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Ansatz Reps: <b>{ansatzReps}</b>
            <input type="range" min="1" max="4" value={ansatzReps} onChange={(e) => setAnsatzReps(Number(e.target.value))} style={{ marginLeft: '6px', width: '65px' }} />
          </label>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            COBYLA MaxIter (2Q PCA): <b>{maxIter2q}</b>
            <input type="range" min="15" max="100" step="5" value={maxIter2q} onChange={(e) => setMaxIter2q(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
          </label>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            COBYLA MaxIter (4Q Raw): <b>{maxIter4q}</b>
            <input type="range" min="20" max="100" step="5" value={maxIter4q} onChange={(e) => setMaxIter4q(Number(e.target.value))} style={{ marginLeft: '6px', width: '80px' }} />
          </label>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
            Seed:
            <input
              type="number"
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value) || 123)}
              className="lab-select"
              style={{ marginLeft: '6px', width: '64px', padding: '2px 6px' }}
            />
          </label>
        </div>

        <div style={{ fontSize: '0.68rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>
          {statusMsg}
        </div>
      </div>

      {/* SECTION A: SIDE-BY-SIDE CLASSICAL BASELINE VS QUANTUM VQC */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1rem' }}>
        {/* LEFT COLUMN: CLASSICAL BASELINE (SVC) */}
        <div className="lab-card" style={{ borderColor: 'rgba(56, 189, 248, 0.32)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="lab-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span className="lab-card-title" style={{ color: '#38bdf8' }}>CLASSICAL BASELINE · {classical.model_label || 'SVC'}</span>
            <span style={{ fontSize: '0.64rem', fontFamily: 'var(--lab-font-mono)', color: '#94a3b8' }}>
              {classical.feature_desc} · {classical.num_support_vectors} SVs
            </span>
          </div>

          <div className="lab-kpi-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <MetricKpiCard
              label="Classical Test Acc"
              value={`${classical.test_metrics?.accuracy ?? 0}%`}
              subtext={`Train: ${classical.train_metrics?.accuracy ?? 0}% (Gap ${classical.generalization_gap}%)`}
              highlight="cyan"
            />
            <MetricKpiCard
              label="Classical Time & F1"
              value={`${classical.runtime_ms ?? 0} ms`}
              subtext={`Macro F1: ${classical.test_metrics?.f1 ?? 0}% · Prec ${classical.test_metrics?.precision ?? 0}%`}
              highlight="emerald"
            />
          </div>

          <DecisionBoundarySvg
            gridObj={classical.decision_grid}
            points={eda.pca_2d_points}
            classNames={classNames}
            title={`SVC (${classicalKernel.toUpperCase()}) Decision Boundary`}
            accent="#38bdf8"
          />

          <div className="lab-card" style={{ background: '#070709', padding: '10px' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: '600', color: '#cbd5e1', marginBottom: '6px' }}>Classical Architecture Summary</div>
            <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', lineHeight: 1.5 }}>
              Standard Convex QP Support Vector Machine (<code>sklearn.svm.SVC</code>) over MinMax-scaled <code>[0, 1]</code> features
              (80/20 stratified split: {result.n_train} train / {result.n_test} test). Uses dual support vectors cleanly in sub-millisecond time as the classical accuracy &amp; speed yardstick.
            </div>
          </div>

          <ConfusionMatrixCard
            matrix={classical.test_metrics?.confusion_matrix || []}
            labels={classNames}
            title={`Classical SVC Test Confusion Matrix (${result.n_test} samples)`}
          />
        </div>

        {/* RIGHT COLUMN: QUANTUM VQC MODEL */}
        <div className="lab-card" style={{ borderColor: 'rgba(168, 85, 247, 0.36)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="lab-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span className="lab-card-title" style={{ color: '#c084fc' }}>QUANTUM MODEL · {quantum.model_label || 'VQC'}</span>
            <span style={{ fontSize: '0.64rem', fontFamily: 'var(--lab-font-mono)', color: '#94a3b8' }}>
              {quantum.num_qubits} Qubits · {quantum.optimizer}
            </span>
          </div>

          {(quantum.test_metrics?.accuracy ?? 0) >= 99.9 && (classical.test_metrics?.accuracy ?? 0) >= 99.9 && (
            <div style={{ padding: '5px 9px', borderRadius: '4px', background: '#f1f5f9', border: '1px solid #cbd5e1', fontSize: '0.68rem', color: '#334155' }}>
              Parity on toy dataset — no quantum advantage expected.
            </div>
          )}

          <div className="lab-kpi-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <MetricKpiCard
              label="Quantum Test Acc"
              value={`${quantum.test_metrics?.accuracy ?? 0}%`}
              subtext={`Train: ${quantum.train_metrics?.accuracy ?? 0}% (${accDelta >= 0 ? '+' : ''}${accDelta}% vs SVC)`}
              highlight={accDelta > 0 ? 'emerald' : accDelta === 0 && (quantum.test_metrics?.accuracy ?? 0) >= 99.9 ? 'cyan' : 'amber'}
            />
            <MetricKpiCard
              label="Quantum Training Time"
              value={`${((quantum.runtime_ms ?? 0) / 1000).toFixed(2)} s`}
              subtext={`${quantum.runtime_ms ?? 0} ms · F1: ${quantum.test_metrics?.f1 ?? 0}%`}
              highlight="amber"
            />
          </div>

          <DecisionBoundarySvg
            gridObj={quantum.decision_grid}
            points={eda.pca_2d_points}
            classNames={classNames}
            title={`VQC (${ansatzType}) Decision Boundary`}
            accent="#c084fc"
          />

          {/* Live COBYLA Objective Convergence Plot */}
          <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: '600', color: '#10b981' }}>Objective Function Value Against Iteration</span>
              <span style={{ fontSize: '0.62rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-text-muted)' }}>
                Final Cost: {quantum.final_loss}
              </span>
            </div>
            {(() => {
              const hist = quantum.objective_history || [];
              if (hist.length === 0) return null;
              const w = 360;
              const h = 125;
              const pad = 26;
              const costs = hist.map(d => d.cost);
              const minC = Math.min(...costs);
              const maxC = Math.max(minC + 0.05, ...costs);
              const xAt = (i) => pad + (i / Math.max(1, hist.length - 1)) * (w - 2 * pad);
              const yAt = (c) => h - pad - ((c - minC) / (maxC - minC)) * (h - 2 * pad);
              const pathD = hist.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.cost)}`).join(' ');
              return (
                <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
                  <rect x={pad} y={10} width={w - 2 * pad} height={h - pad - 10} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                  <path d={pathD} fill="none" stroke="#10b981" strokeWidth="2.1" />
                  <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8.5" textAnchor="middle">
                    {`Iteration (1 → ${hist.length}) · Max Cost ${maxC.toFixed(3)} → Min ${minC.toFixed(3)}`}
                  </text>
                </svg>
              );
            })()}
          </div>

          <CircuitSummaryDiagram
            summary={quantum.feature_map_circuit}
            accent="#38bdf8"
            title={`Feature Map Circuit: ZZFeatureMap (reps=${zzReps})`}
          />
          <CircuitSummaryDiagram
            summary={quantum.ansatz_circuit}
            accent="#10b981"
            title={`Trainable Ansatz Circuit: ${ansatzType} (reps=${ansatzReps})`}
          />

          <ConfusionMatrixCard
            matrix={quantum.test_metrics?.confusion_matrix || []}
            labels={classNames}
            title={`Quantum VQC Test Confusion Matrix (${result.n_test} samples)`}
          />
        </div>
      </div>

      {/* SECTION B: EXPLORATORY DATA ANALYSIS (PAIRWISE SCATTER + 2D PCA) */}
      <div className="lab-card" style={{ padding: '12px 14px' }}>
        <div className="lab-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <span className="lab-card-title">
            Exploratory Data Analysis (Section 1 &amp; PCA Projection) — {eda.dataset_name} ({eda.n_samples} samples, {eda.n_features_raw}D)
          </span>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {Object.entries(eda.class_counts || {}).map(([name, cnt], idx) => (
              <span
                key={name}
                style={{
                  fontSize: '0.64rem',
                  padding: '2px 8px',
                  borderRadius: '999px',
                  border: `1px solid ${CLASS_COLORS[idx % CLASS_COLORS.length]}55`,
                  color: CLASS_COLORS[idx % CLASS_COLORS.length]
                }}
              >
                {name}: {cnt}
              </span>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem', marginTop: '10px' }}>
          {/* Pairwise Feature Explorer (Notebook Cell 9 pairplot explorer) */}
          <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginBottom: '6px' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: '600', color: '#e2e8f0' }}>Pairwise MinMax [0, 1] Feature Scatter</span>
              <div style={{ display: 'flex', gap: '6px', fontSize: '0.62rem', color: 'var(--lab-text-secondary)' }}>
                <label>
                  X:
                  <select className="lab-select" value={safeXIdx} onChange={(e) => setPairXIdx(Number(e.target.value))} style={{ marginLeft: '4px', fontSize: '0.62rem' }}>
                    {featNames.map((fn, i) => <option key={i} value={i}>{fn}</option>)}
                  </select>
                </label>
                <label>
                  Y:
                  <select className="lab-select" value={safeYIdx} onChange={(e) => setPairYIdx(Number(e.target.value))} style={{ marginLeft: '4px', fontSize: '0.62rem' }}>
                    {featNames.map((fn, i) => <option key={i} value={i}>{fn}</option>)}
                  </select>
                </label>
              </div>
            </div>
            {(() => {
              const pts = eda.pairplot_samples || [];
              const w = 340;
              const h = 185;
              const pad = 26;
              return (
                <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
                  <rect x={pad} y={10} width={w - 2 * pad} height={h - pad - 10} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                  {pts.map((pt, i) => {
                    const xv = pt.feats[safeXIdx] ?? 0;
                    const yv = pt.feats[safeYIdx] ?? 0;
                    const cx = pad + xv * (w - 2 * pad);
                    const cy = h - pad - yv * (h - pad - 10);
                    return (
                      <circle key={i} cx={cx} cy={cy} r={2.8} fill={CLASS_COLORS[pt.label % CLASS_COLORS.length]} opacity={0.88}>
                        <title>{`${pt.label_name}: (${xv}, ${yv})`}</title>
                      </circle>
                    );
                  })}
                  <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8" textAnchor="middle">
                    {`${featNames[safeXIdx] || 'x'} vs ${featNames[safeYIdx] || 'y'}`}
                  </text>
                </svg>
              );
            })()}
          </div>

          {/* 2D PCA Projection Scatter (Notebook Cell 31) */}
          <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: '600', color: '#e2e8f0' }}>PCA 2-Component Projection</span>
              <span style={{ fontSize: '0.62rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)' }}>
                Var: PC1 {eda.pca_explained_variance_pct?.[0] ?? 0}% · PC2 {eda.pca_explained_variance_pct?.[1] ?? 0}%
              </span>
            </div>
            {(() => {
              const pts = eda.pca_2d_points || [];
              if (pts.length === 0) return null;
              const xs = pts.map(p => p.x);
              const ys = pts.map(p => p.y);
              const xMin = Math.min(...xs);
              const xMax = Math.max(xMin + 1e-4, ...xs);
              const yMin = Math.min(...ys);
              const yMax = Math.max(yMin + 1e-4, ...ys);
              const w = 340;
              const h = 185;
              const pad = 26;
              return (
                <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
                  <rect x={pad} y={10} width={w - 2 * pad} height={h - pad - 10} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
                  {pts.map((pt, i) => {
                    const cx = pad + ((pt.x - xMin) / (xMax - xMin)) * (w - 2 * pad);
                    const cy = h - pad - ((pt.y - yMin) / (yMax - yMin)) * (h - pad - 10);
                    return (
                      <circle key={i} cx={cx} cy={cy} r={2.8} fill={CLASS_COLORS[pt.label % CLASS_COLORS.length]} opacity={0.88}>
                        <title>{`${pt.label_name}: PC=(${pt.x}, ${pt.y})`}</title>
                      </circle>
                    );
                  })}
                  <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8" textAnchor="middle">
                    PC1 (Horizontal) vs PC2 (Vertical)
                  </text>
                </svg>
              );
            })()}
          </div>
        </div>
      </div>

      {/* SECTION C: FULL BENCHMARK TABLE & NOTEBOOK 02a REFERENCE */}
      <div className="lab-card" style={{ padding: '12px 14px' }}>
        <div className="lab-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <span className="lab-card-title">Classical vs Quantum Benchmark Matrix ({result.mode === 'suite_5_models' ? 'Full 5-Model Suite' : 'Active Comparison'})</span>
          <span style={{ fontSize: '0.64rem', color: '#34d399', fontFamily: 'var(--lab-font-mono)' }}>
            Cell 46 Header Fix Applied: Train Accuracy &amp; Test Accuracy Aligned Accurately
          </span>
        </div>

        <div style={{ overflowX: 'auto', marginTop: '8px' }}>
          <table className="lab-table" style={{ fontSize: '0.7rem' }}>
            <thead>
              <tr>
                <th>Model</th>
                <th>Paradigm</th>
                <th>Features / Qubits</th>
                <th>Kernel / Ansatz</th>
                <th>Params / SVs</th>
                <th>Train Accuracy</th>
                <th>Test Accuracy</th>
                <th>Train–Test Gap</th>
                <th>Test F1</th>
                <th>Train Time</th>
              </tr>
            </thead>
            <tbody>
              {(result.benchmark_table || []).map((row, idx) => (
                <tr key={idx}>
                  <td style={{ fontWeight: '600', color: row.paradigm === 'Classical' ? '#38bdf8' : '#c084fc' }}>{row.model}</td>
                  <td>
                    <span
                      style={{
                        fontSize: '0.62rem',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        background: row.paradigm === 'Classical' ? 'rgba(56,189,248,0.14)' : 'rgba(168,85,247,0.14)',
                        color: row.paradigm === 'Classical' ? '#38bdf8' : '#d8b4fe'
                      }}
                    >
                      {row.paradigm}
                    </span>
                  </td>
                  <td>{row.features}</td>
                  <td style={{ fontFamily: 'monospace' }}>{row.ansatz}</td>
                  <td style={{ fontFamily: 'monospace' }}>{row.num_params}</td>
                  <td style={{ fontFamily: 'monospace', color: '#e2e8f0' }}>{row.train_acc}%</td>
                  <td style={{ fontFamily: 'monospace', fontWeight: '700', color: row.test_acc >= 80 ? '#10b981' : '#f59e0b' }}>{row.test_acc}%</td>
                  <td style={{ fontFamily: 'monospace', color: 'var(--lab-text-secondary)' }}>{row.gap}%</td>
                  <td style={{ fontFamily: 'monospace' }}>{row.f1}%</td>
                  <td style={{ fontFamily: 'monospace', color: '#fbbf24' }}>
                    {row.runtime_ms < 1000 ? `${row.runtime_ms} ms` : `${row.time_sec} s`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <details style={{ marginTop: '10px', fontSize: '0.68rem', color: 'var(--lab-text-secondary)' }}>
          <summary style={{ cursor: 'pointer', color: '#94a3b8', fontWeight: '600' }}>
            Original Qiskit Tutorial 02a Reference Numbers (UCI Iris, seed=123)
          </summary>
          <div style={{ marginTop: '8px', overflowX: 'auto' }}>
            <table className="lab-table" style={{ fontSize: '0.66rem' }}>
              <thead>
                <tr>
                  <th>Notebook Model</th>
                  <th>Train Accuracy (Notebook)</th>
                  <th>Test Accuracy (Notebook)</th>
                  <th>Notebook Recorded Time</th>
                </tr>
              </thead>
              <tbody>
                {(result.notebook_reference || []).map((r, i) => (
                  <tr key={i}>
                    <td>{r.model}</td>
                    <td style={{ fontFamily: 'monospace' }}>{r.train_acc}%</td>
                    <td style={{ fontFamily: 'monospace', color: '#10b981' }}>{r.test_acc}%</td>
                    <td style={{ fontFamily: 'monospace' }}>{r.time_sec}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </div>
  );
}
