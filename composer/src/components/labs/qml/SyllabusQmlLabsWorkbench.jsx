import React, { useState } from 'react';
import {
  runSyllabusHealthcareQcnn,
  runSyllabusPerceptron,
  runSyllabusQft,
  runSyllabusQiskitIntro,
  runSyllabusShor,
  toPct
} from '../../../utils/qmlApi';

const LAB_TABS = [
  { id: 'shor', label: "1. Shor's Algorithm (SRM)" },
  { id: 'qft', label: '2. QFT Lab (Amrita)' },
  { id: 'perceptron', label: '3. Quantum Perceptron (DBATU)' },
  { id: 'healthcare_qcnn', label: '4. Healthcare QCNN (SRM)' },
  { id: 'qiskit_intro', label: '5. Guided Qiskit Intro (SRM)' }
];

const cardStyle = {
  background: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: '8px',
  padding: '14px 16px',
  color: '#0f172a'
};

const btnPrimary = {
  background: '#0f172a',
  color: '#ffffff',
  border: '1px solid #0f172a',
  borderRadius: '6px',
  padding: '7px 14px',
  fontSize: '0.78rem',
  fontWeight: 600,
  cursor: 'pointer'
};

const selectStyle = {
  border: '1px solid #cbd5e1',
  borderRadius: '6px',
  padding: '5px 8px',
  fontSize: '0.78rem',
  color: '#0f172a',
  background: '#ffffff'
};

function Badge({ text, tone = 'green' }) {
  const map = {
    green: { bg: '#ecfdf5', bd: '#6ee7b7', fg: '#065f46' },
    blue: { bg: '#eff6ff', bd: '#93c5fd', fg: '#1e40af' },
    amber: { bg: '#fffbeb', bd: '#fcd34d', fg: '#92400e' }
  };
  const c = map[tone] || map.green;
  return (
    <span style={{
      fontSize: '0.64rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px',
      background: c.bg, border: `1px solid ${c.bd}`, color: c.fg, whiteSpace: 'nowrap'
    }}>
      {text}
    </span>
  );
}

export default function SyllabusQmlLabsWorkbench() {
  const [subTab, setSubTab] = useState('shor');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // 1. Shor
  const [shorN, setShorN] = useState(15);
  const [shorA, setShorA] = useState(7);
  const [shorQ, setShorQ] = useState(6);
  const [shorRes, setShorRes] = useState(null);

  // 2. QFT
  const [qftN, setQftN] = useState(3);
  const [qftInput, setQftInput] = useState('basis_1');
  const [qftBasis, setQftBasis] = useState(1);
  const [qftRes, setQftRes] = useState(null);

  // 3. Quantum Perceptron
  const [pTask, setPTask] = useState('xor');
  const [pEpochs, setPEpochs] = useState(40);
  const [pRes, setPRes] = useState(null);

  // 4. Healthcare QCNN
  const [hcSamples, setHcSamples] = useState(160);
  const [hcEpochs, setHcEpochs] = useState(25);
  const [hcRes, setHcRes] = useState(null);

  // 5. Guided Qiskit Intro
  const [qkPreset, setQkPreset] = useState('bell_phi_plus');
  const [qkRes, setQkRes] = useState(null);
  const [copied, setCopied] = useState(false);

  const runAction = async (fn, setter) => {
    setError('');
    setBusy(true);
    try {
      const out = await fn();
      setter(out);
    } catch (e) {
      setError(e.message || 'Backend request failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', color: '#0f172a' }}>
      {/* Header */}
      <div style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: '0.96rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>QML Syllabus Labs (5 Guided Quantum Labs)</span>
            <Badge text="BACKEND EXACT · PENNYLANE" tone="green" />
          </div>
          <div style={{ fontSize: '0.76rem', color: '#475569', marginTop: '2px' }}>
            Closes every missing quantum/QML experiment from the syllabus gap report — Shor, QFT, Quantum Perceptron, Healthcare QCNN, and Guided Qiskit Intro.
          </div>
        </div>
      </div>

      {/* Sub-tabs */}
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        {LAB_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => { setSubTab(t.id); setError(''); }}
            style={{
              padding: '7px 12px',
              borderRadius: '6px',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
              background: subTab === t.id ? '#0f172a' : '#f1f5f9',
              color: subTab === t.id ? '#ffffff' : '#334155',
              border: `1px solid ${subTab === t.id ? '#0f172a' : '#cbd5e1'}`
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', color: '#991b1b', padding: '10px 12px', borderRadius: '6px', fontSize: '0.76rem' }}>
          <strong>Notice:</strong> {error}
        </div>
      )}

      {/* 1. SHOR */}
      {subTab === 'shor' && (
        <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', fontSize: '0.78rem' }}>
              <label>N:
                <select style={{ ...selectStyle, marginLeft: '6px' }} value={shorN} onChange={(e) => {
                  const nv = Number(e.target.value);
                  setShorN(nv);
                  setShorA(nv === 15 ? 7 : nv === 21 ? 2 : nv === 33 ? 5 : 2);
                }}>
                  <option value={15}>15 (3 × 5)</option>
                  <option value={21}>21 (3 × 7)</option>
                  <option value={33}>33 (3 × 11)</option>
                  <option value={35}>35 (5 × 7)</option>
                </select>
              </label>
              <label>Base a:
                <input type="number" min={2} max={shorN - 1} value={shorA} onChange={(e) => setShorA(Number(e.target.value))} style={{ ...selectStyle, width: '64px', marginLeft: '6px' }} />
              </label>
              <label>Counting qubits:
                <select style={{ ...selectStyle, marginLeft: '6px' }} value={shorQ} onChange={(e) => setShorQ(Number(e.target.value))}>
                  <option value={5}>5</option>
                  <option value={6}>6</option>
                  <option value={7}>7</option>
                  <option value={8}>8</option>
                </select>
              </label>
            </div>
            <button style={btnPrimary} disabled={busy} onClick={() => runAction(() => runSyllabusShor({ N: shorN, a: shorA, counting_qubits: shorQ }), setShorRes)}>
              {busy ? 'Factoring...' : "Run Shor's Algorithm"}
            </button>
          </div>

          {!shorRes ? (
            <div style={{ fontSize: '0.78rem', color: '#64748b', padding: '20px 0', textAlign: 'center' }}>
              Click <strong>Run Shor&apos;s Algorithm</strong> to simulate quantum period-finding (QPE/IQFT) + continued-fraction factoring.
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '0.82rem', background: shorRes.factors ? '#ecfdf5' : '#fffbeb', border: `1px solid ${shorRes.factors ? '#6ee7b7' : '#fcd34d'}`, padding: '10px 12px', borderRadius: '6px' }}>
                <span><strong>Factors:</strong> {shorRes.factors ? `${shorRes.factors[0]} × ${shorRes.factors[1]} = ${shorRes.N}` : 'Retry with another base a'}</span>
                {shorRes.exact_period && <span>· <strong>True Period r:</strong> {shorRes.exact_period}</span>}
                {shorRes.recovered_period && <span>· <strong>Recovered r:</strong> {shorRes.recovered_period}</span>}
                <span>· <strong>Time:</strong> {shorRes.runtime_ms} ms</span>
              </div>

              <div style={{ fontSize: '0.75rem', color: '#334155', lineHeight: 1.55 }}>
                {shorRes.steps.map((s, i) => <div key={i}>{s}</div>)}
              </div>

              {shorRes.histogram?.length > 0 && (
                <div>
                  <div style={{ fontSize: '0.74rem', fontWeight: 600, marginBottom: '6px' }}>IQFT Measurement Histogram (Top Peaks)</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    {shorRes.histogram.slice(0, 8).map((row) => (
                      <div key={row.outcome} style={{ display: 'grid', gridTemplateColumns: '85px 1fr 130px', gap: '8px', alignItems: 'center', fontSize: '0.72rem' }}>
                        <code style={{ color: '#0f172a' }}>|{row.outcome}⟩</code>
                        <div style={{ background: '#e2e8f0', height: '14px', borderRadius: '4px', overflow: 'hidden' }}>
                          <div style={{ width: `${Math.min(100, row.probability * 100 * 2)}%`, height: '100%', background: '#0284c7' }} />
                        </div>
                        <span style={{ color: '#475569', textAlign: 'right' }}>
                          {(row.probability * 100).toFixed(1)}% · r≈{row.cf_denominator}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 2. QFT */}
      {subTab === 'qft' && (
        <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', fontSize: '0.78rem' }}>
              <label>Qubits:
                <select style={{ ...selectStyle, marginLeft: '6px' }} value={qftN} onChange={(e) => setQftN(Number(e.target.value))}>
                  <option value={2}>2 (4 states)</option>
                  <option value={3}>3 (8 states)</option>
                  <option value={4}>4 (16 states)</option>
                </select>
              </label>
              <label>Input State:
                <select style={{ ...selectStyle, marginLeft: '6px' }} value={qftInput} onChange={(e) => setQftInput(e.target.value)}>
                  <option value="basis_1">Computational Basis |k⟩</option>
                  <option value="superposition">Uniform Superposition H⊗n|0⟩</option>
                  <option value="bell">Bell Entangled Pair</option>
                </select>
              </label>
              {qftInput === 'basis_1' && (
                <label>k:
                  <input type="number" min={0} max={(1 << qftN) - 1} value={qftBasis} onChange={(e) => setQftBasis(Number(e.target.value))} style={{ ...selectStyle, width: '60px', marginLeft: '6px' }} />
                </label>
              )}
            </div>
            <button style={btnPrimary} disabled={busy} onClick={() => runAction(() => runSyllabusQft({ n_qubits: qftN, input_state: qftInput, basis_index: qftBasis, include_inverse: true }), setQftRes)}>
              {busy ? 'Computing QFT...' : 'Run QFT & Inverse Check'}
            </button>
          </div>

          {!qftRes ? (
            <div style={{ fontSize: '0.78rem', color: '#64748b', padding: '20px 0', textAlign: 'center' }}>
              Click <strong>Run QFT &amp; Inverse Check</strong> to inspect output amplitudes, phases, and exact round-trip fidelity.
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '0.78rem', background: '#f8fafc', border: '1px solid #e2e8f0', padding: '8px 12px', borderRadius: '6px' }}>
                <span><strong>Round-Trip Fidelity (QFT†·QFT):</strong> {qftRes.roundtrip_fidelity}</span>
                <span><strong>QFT Gates:</strong> {qftRes.gate_counts.total_qft_gates} ({qftRes.gate_counts.hadamard} H + {qftRes.gate_counts.controlled_phase} CP + {qftRes.gate_counts.swap} SWAP)</span>
                <span><strong>Classical FFT ops:</strong> ~{qftRes.gate_counts.classical_fft_ops}</span>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.74rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #cbd5e1', textAlign: 'left' }}>
                      <th style={{ padding: '6px' }}>Basis</th>
                      <th style={{ padding: '6px' }}>Input Prob</th>
                      <th style={{ padding: '6px' }}>QFT Prob</th>
                      <th style={{ padding: '6px' }}>Phase (×π rad)</th>
                      <th style={{ padding: '6px' }}>Amplitude (a + bi)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {qftRes.states.map((st) => (
                      <tr key={st.basis} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '5px 6px', fontFamily: 'monospace', fontWeight: 600 }}>{st.basis}</td>
                        <td style={{ padding: '5px 6px' }}>{(st.input_prob * 100).toFixed(1)}%</td>
                        <td style={{ padding: '5px 6px' }}>{(st.qft_prob * 100).toFixed(1)}%</td>
                        <td style={{ padding: '5px 6px', color: '#0369a1', fontWeight: 600 }}>{st.qft_phase_pi.toFixed(3)}π</td>
                        <td style={{ padding: '5px 6px', fontFamily: 'monospace', color: '#475569' }}>{st.qft_real} {st.qft_imag >= 0 ? '+' : '−'} {Math.abs(st.qft_imag)}i</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* 3. QUANTUM PERCEPTRON */}
      {subTab === 'perceptron' && (
        <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', fontSize: '0.78rem' }}>
              <label>Logic Task:
                <select style={{ ...selectStyle, marginLeft: '6px' }} value={pTask} onChange={(e) => setPTask(e.target.value)}>
                  <option value="xor">XOR (Non-linear — Classic Perceptron Fails!)</option>
                  <option value="and">AND (Linear)</option>
                  <option value="or">OR (Linear)</option>
                  <option value="nand">NAND (Linear)</option>
                </select>
              </label>
              <label>Epochs:
                <input type="number" min={10} max={100} value={pEpochs} onChange={(e) => setPEpochs(Number(e.target.value))} style={{ ...selectStyle, width: '64px', marginLeft: '6px' }} />
              </label>
            </div>
            <button style={btnPrimary} disabled={busy} onClick={() => runAction(() => runSyllabusPerceptron({ task: pTask, epochs: pEpochs }), setPRes)}>
              {busy ? 'Training...' : 'Train Quantum Perceptron'}
            </button>
          </div>

          {!pRes ? (
            <div style={{ fontSize: '0.78rem', color: '#64748b', padding: '20px 0', textAlign: 'center' }}>
              Click <strong>Train Quantum Perceptron</strong> to train a real 2-qubit PennyLane perceptron side by side against a classical single-layer perceptron.
            </div>
          ) : (
            <>
              <div style={{ background: pRes.quantum_accuracy > pRes.classical_accuracy ? '#ecfdf5' : '#f8fafc', border: `1px solid ${pRes.quantum_accuracy > pRes.classical_accuracy ? '#6ee7b7' : '#cbd5e1'}`, padding: '10px 12px', borderRadius: '6px', fontSize: '0.78rem' }}>
                <strong>{pRes.takeaway}</strong> ({pRes.runtime_ms} ms)
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #cbd5e1', textAlign: 'left' }}>
                    <th style={{ padding: '6px' }}>x₀</th>
                    <th style={{ padding: '6px' }}>x₁</th>
                    <th style={{ padding: '6px' }}>True</th>
                    <th style={{ padding: '6px' }}>Quantum ⟨Z₀⟩</th>
                    <th style={{ padding: '6px' }}>Quantum Pred</th>
                    <th style={{ padding: '6px' }}>Classical Pred</th>
                  </tr>
                </thead>
                <tbody>
                  {pRes.truth_table.map((r, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '5px 6px' }}>{r.x0}</td>
                      <td style={{ padding: '5px 6px' }}>{r.x1}</td>
                      <td style={{ padding: '5px 6px', fontWeight: 700 }}>{r.true_label}</td>
                      <td style={{ padding: '5px 6px', fontFamily: 'monospace' }}>{r.quantum_expectation_z}</td>
                      <td style={{ padding: '5px 6px', fontWeight: 600, color: r.quantum_ok ? '#059669' : '#dc2626' }}>{r.quantum_pred} {r.quantum_ok ? '✓' : '✗'}</td>
                      <td style={{ padding: '5px 6px', fontWeight: 600, color: r.classical_ok ? '#059669' : '#dc2626' }}>{r.classical_pred} {r.classical_ok ? '✓' : '✗'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      )}

      {/* 4. HEALTHCARE QCNN */}
      {subTab === 'healthcare_qcnn' && (
        <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', fontSize: '0.78rem' }}>
              <label>Biopsy samples:
                <select style={{ ...selectStyle, marginLeft: '6px' }} value={hcSamples} onChange={(e) => setHcSamples(Number(e.target.value))}>
                  <option value={120}>120 (Fast)</option>
                  <option value={160}>160 (Balanced)</option>
                  <option value={240}>240 (Detailed)</option>
                </select>
              </label>
              <label>Epochs:
                <select style={{ ...selectStyle, marginLeft: '6px' }} value={hcEpochs} onChange={(e) => setHcEpochs(Number(e.target.value))}>
                  <option value={15}>15</option>
                  <option value={25}>25</option>
                  <option value={35}>35</option>
                </select>
              </label>
            </div>
            <button style={btnPrimary} disabled={busy} onClick={() => runAction(() => runSyllabusHealthcareQcnn({ n_samples: hcSamples, epochs: hcEpochs }), setHcRes)}>
              {busy ? 'Training 4Q QCNN...' : 'Run Healthcare QCNN'}
            </button>
          </div>

          <div style={{ fontSize: '0.72rem', color: '#475569' }}>
            Uses <strong>real Wisconsin Breast Cancer tumor biopsies</strong> (positive class = Malignant). Preprocessed with StandardScaler + 4-component PCA fit strictly on the training split. Educational research demo — not for clinical diagnosis.
          </div>

          {hcRes && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                <div style={{ background: '#eff6ff', border: '1px solid #93c5fd', borderRadius: '6px', padding: '10px 12px', fontSize: '0.76rem' }}>
                  <div style={{ fontWeight: 700, color: '#1e3a8a', marginBottom: '4px' }}>4-Qubit PennyLane QCNN</div>
                  <div>Accuracy: <strong>{toPct(hcRes.quantum.accuracy)}</strong></div>
                  <div>Malignant Recall (Sensitivity): <strong>{toPct(hcRes.quantum.sensitivity_malignant)}</strong></div>
                  <div>Benign Specificity: <strong>{toPct(hcRes.quantum.specificity_benign)}</strong></div>
                  <div>F1: <strong>{toPct(hcRes.quantum.f1)}</strong> · ROC-AUC: <strong>{toPct(hcRes.quantum.roc_auc)}</strong></div>
                  <div style={{ color: '#475569', marginTop: '4px' }}>Runtime: {hcRes.quantum.runtime_ms} ms</div>
                </div>
                <div style={{ background: '#ecfdf5', border: '1px solid #6ee7b7', borderRadius: '6px', padding: '10px 12px', fontSize: '0.76rem' }}>
                  <div style={{ fontWeight: 700, color: '#065f46', marginBottom: '4px' }}>{hcRes.classical.model}</div>
                  <div>Accuracy: <strong>{toPct(hcRes.classical.accuracy)}</strong></div>
                  <div>Malignant Recall (Sensitivity): <strong>{toPct(hcRes.classical.sensitivity_malignant)}</strong></div>
                  <div>F1: <strong>{toPct(hcRes.classical.f1)}</strong> · ROC-AUC: <strong>{toPct(hcRes.classical.roc_auc)}</strong></div>
                  <div style={{ color: '#475569', marginTop: '4px' }}>Runtime: {hcRes.classical.runtime_ms} ms</div>
                </div>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#334155' }}>
                <strong>Test Confusion Matrix (N={hcRes.test_n}):</strong> TN={hcRes.quantum.confusion_matrix.tn}, FP={hcRes.quantum.confusion_matrix.fp}, FN={hcRes.quantum.confusion_matrix.fn}, TP={hcRes.quantum.confusion_matrix.tp} · PCA retained variance: <strong>{toPct(hcRes.pca_explained_variance)}</strong>
              </div>
            </>
          )}
        </div>
      )}

      {/* 5. GUIDED QISKIT INTRO */}
      {subTab === 'qiskit_intro' && (
        <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <select style={selectStyle} value={qkPreset} onChange={(e) => setQkPreset(e.target.value)}>
              <option value="single_h">Hadamard Superposition (1 Qubit)</option>
              <option value="pauli_x">Pauli-X Bit Flip (1 Qubit)</option>
              <option value="phase_s">Superposition + Phase S (1 Qubit)</option>
              <option value="bell_phi_plus">Bell State |Φ⁺⟩ (2 Qubits, Entangled)</option>
              <option value="ghz_3">GHZ State (3 Qubits, Entangled)</option>
            </select>
            <button style={btnPrimary} disabled={busy} onClick={() => runAction(() => runSyllabusQiskitIntro({ preset: qkPreset }), setQkRes)}>
              {busy ? 'Simulating...' : 'Run Gate Lesson'}
            </button>
          </div>

          {!qkRes ? (
            <div style={{ fontSize: '0.78rem', color: '#64748b', padding: '20px 0', textAlign: 'center' }}>
              Pick a gate lesson and click <strong>Run Gate Lesson</strong> to see exact statevector probabilities, Bloch vectors, and copyable Qiskit Python code.
            </div>
          ) : (
            <>
              <div style={{ fontSize: '0.8rem', color: '#334155' }}>
                <strong>{qkRes.title}:</strong> {qkRes.description}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
                <div>
                  <div style={{ fontSize: '0.74rem', fontWeight: 600, marginBottom: '6px' }}>Measurement Probabilities</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    {qkRes.probabilities.map((p) => (
                      <div key={p.basis} style={{ display: 'grid', gridTemplateColumns: '64px 1fr 56px', gap: '8px', alignItems: 'center', fontSize: '0.72rem' }}>
                        <code>{p.basis}</code>
                        <div style={{ background: '#e2e8f0', height: '14px', borderRadius: '4px', overflow: 'hidden' }}>
                          <div style={{ width: `${p.probability * 100}%`, height: '100%', background: '#0f766e' }} />
                        </div>
                        <span style={{ textAlign: 'right' }}>{(p.probability * 100).toFixed(1)}%</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.74rem', fontWeight: 600, marginBottom: '6px' }}>Per-Qubit Bloch Vectors</div>
                  {qkRes.bloch_vectors.map((b) => (
                    <div key={b.qubit} style={{ fontSize: '0.74rem', padding: '5px 8px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '5px', marginBottom: '5px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span><strong>q{b.qubit}:</strong> ({b.x}, {b.y}, {b.z}) · |r|={b.length}</span>
                      {b.is_entangled && <Badge text="Entangled" tone="amber" />}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: 600 }}>Matching Runnable Qiskit Python Code</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(qkRes.qiskit_code);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                    style={{ fontSize: '0.68rem', padding: '3px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer', color: '#0f172a' }}
                  >
                    {copied ? 'Copied ✓' : 'Copy Code'}
                  </button>
                </div>
                <pre style={{ background: '#0f172a', color: '#e2e8f0', padding: '10px 12px', borderRadius: '6px', fontSize: '0.72rem', overflowX: 'auto', margin: 0 }}>
                  {qkRes.qiskit_code}
                </pre>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
