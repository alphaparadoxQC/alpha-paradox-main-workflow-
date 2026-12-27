import React from 'react';
import { calculateFciEnergy } from '../../../quantum-engine/labs/chemistry-engine';

function downloadCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Light-theme scientific bottom output panel tabs for the Molecular Workbench.
 */
export default function ChemistryOutputTabs({
  activeTab,
  onTabChange,
  mol,
  bondLength,
  onBondLengthChange,
  displayEnergy,
  backendSimMeta,
  isSimulating,
  currentIter,
  maxIter,
  optimizer,
  ansatz,
  liveConvergence,
  workflowResult,
  exactFciRef,
  pesData,
  vibFreq,
  pauliDecomp,
  qwcGroups,
  simOptsMemo,
  relaxResult,
  relaxBusy,
  onRunRelax,
  frameIdx,
  onSelectFrame,
  freqResult,
  freqBusy,
  freqParams,
  onFreqParamsChange,
  onRunFreq,
  selectedModeIdx,
  onSelectMode,
  isVibPlaying,
  onToggleVibPlay,
  runHistory,
  onReloadHistory,
}) {
  const tabs = [
    { id: 'vqe', label: 'VQE Convergence' },
    { id: 'matrix', label: `Hamiltonian Matrix${backendSimMeta?.matrix_dim ? ` (${backendSimMeta.matrix_dim}×${backendSimMeta.matrix_dim})` : ''}` },
    { id: 'opt', label: `Optimization${relaxResult?.steps?.length ? ` (${relaxResult.steps.length})` : ''}` },
    { id: 'pes', label: 'PES Scan' },
    { id: 'ir', label: `IR & Frequencies${freqResult?.modes?.length ? ` (${freqResult.modes.length})` : ''}` },
    { id: 'pauli', label: `Pauli Terms (${backendSimMeta?.pauli_count ?? pauliDecomp.length})` },
    { id: 'history', label: `Job History (${runHistory.length})` },
  ];

  const vqePts =
    liveConvergence.length > 0
      ? liveConvergence
      : (workflowResult?.energies?.convergenceHistory || []).map((e, idx) => ({
          iteration: idx + 1,
          energy: e,
          error_mHa: Math.abs(e - exactFciRef) * 1000,
          withinChemicalAccuracy: Math.abs(e - exactFciRef) * 1000 <= 1.6,
        }));

  const displayPauli =
    backendSimMeta && Array.isArray(backendSimMeta.pauli_terms) && backendSimMeta.pauli_terms.length > 0
      ? backendSimMeta.pauli_terms
      : pauliDecomp;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div className="chem-ide-tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`chem-ide-tab ${activeTab === t.id ? 'active' : ''}`}
            onClick={() => onTabChange(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="chem-ide-output-body">
        {/* 1. VQE Convergence (publication-grade SVG line + reference plot) */}
        {activeTab === 'vqe' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ color: '#475569' }}>
                {isSimulating
                  ? `Optimizing ${ansatz} with ${optimizer} (evaluation ${currentIter}/${maxIter})`
                  : backendSimMeta
                    ? (
                      <>
                        {ansatz} ({optimizer}) · <strong>E_VQE ({backendSimMeta.cas_notation})</strong>:{' '}
                        <span className="chem-ide-mono" style={{ color: '#047857', fontWeight: 700 }}>{displayEnergy(backendSimMeta.total_energy)}</span>
                        {' · '}<strong>Ref FCI ({backendSimMeta.cas_notation})</strong>:{' '}
                        <span className="chem-ide-mono" style={{ color: '#0f172a', fontWeight: 600 }}>{displayEnergy(exactFciRef)}</span>
                        {typeof backendSimMeta.hf_energy_ha === 'number' && (
                          <>
                            {' · '}ΔE_corr ={' '}
                            <span className="chem-ide-mono" style={{ color: '#0369a1', fontWeight: 600 }}>
                              {((backendSimMeta.total_energy - backendSimMeta.hf_energy_ha) * 1000).toFixed(2)} mHa
                            </span>
                          </>
                        )}
                      </>
                    )
                    : (
                      <>
                        {ansatz} ansatz, {optimizer} optimizer · Ref FCI:{' '}
                        <strong className="chem-ide-mono" style={{ color: '#0f172a' }}>{displayEnergy(exactFciRef)}</strong>
                      </>
                    )}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  className="chem-ide-btn xs"
                  disabled={!vqePts.length}
                  onClick={() => downloadCsv('vqe_convergence.csv', ['iteration', 'energy_ha', 'error_mha', 'within_chem_acc'], vqePts.map((p, i) => [p.iteration ?? i + 1, p.energy, p.error_mHa ?? '', p.withinChemicalAccuracy ?? '']))}
                >
                  Download CSV
                </button>
                {backendSimMeta ? (
                  <span className="chem-ide-pill live">{backendSimMeta.solver_mode === 'QISKIT_NATURE_VQE_STATEVECTOR' ? 'Qiskit Nature · VQE' : 'Exact Eigensolver'}</span>
                ) : (
                  <span className="chem-ide-pill fallback">Estimate</span>
                )}
              </div>
            </div>

            <div style={{ background: '#ffffff', border: '1px solid var(--ide-border)', borderRadius: '4px', padding: '8px 10px' }}>
              {vqePts.length === 0 ? (
                <div style={{ height: '132px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', fontSize: '11px' }}>
                  Run VQE to record energy evaluations against the exact reference.
                </div>
              ) : (
                <svg viewBox="0 0 660 140" style={{ width: '100%', height: '136px', display: 'block' }}>
                  {(() => {
                    const padL = 72, padR = 20, padT = 14, padB = 26;
                    const pw = 660 - padL - padR;
                    const ph = 140 - padT - padB;
                    const ys = vqePts.map((p) => Number(p.energy));
                    const minY = Math.min(...ys, exactFciRef);
                    const maxY = Math.max(...ys, exactFciRef + 1e-4);
                    const spanY = Math.max(1e-5, maxY - minY);
                    const yLo = minY - spanY * 0.1;
                    const yHi = maxY + spanY * 0.12;
                    const gx = (i) => padL + (vqePts.length <= 1 ? pw / 2 : (i / (vqePts.length - 1)) * pw);
                    const gy = (e) => padT + ((yHi - e) / (yHi - yLo)) * ph;
                    const linePath = vqePts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${gx(i).toFixed(1)} ${gy(Number(p.energy)).toFixed(1)}`).join(' ');
                    const fciY = gy(exactFciRef);
                    const midE = (yLo + yHi) / 2;
                    return (
                      <>
                        {[yHi, midE, yLo].map((tick, ti) => (
                          <g key={ti}>
                            <line x1={padL} y1={gy(tick)} x2={padL + pw} y2={gy(tick)} stroke="#e2e8f0" strokeWidth="1" />
                            <text x={padL - 6} y={gy(tick) + 3} textAnchor="end" fontSize="9.5" fill="#64748b" fontFamily="JetBrains Mono, monospace">
                              {tick.toFixed(4)}
                            </text>
                          </g>
                        ))}
                        <line x1={padL} y1={padT} x2={padL} y2={padT + ph} stroke="#94a3b8" strokeWidth="1" />
                        <line x1={padL} y1={padT + ph} x2={padL + pw} y2={padT + ph} stroke="#94a3b8" strokeWidth="1" />
                        <line x1={padL} y1={fciY} x2={padL + pw} y2={fciY} stroke="#059669" strokeWidth="1.2" strokeDasharray="4 3" />
                        <text x={padL + pw - 2} y={Math.max(padT + 9, fciY - 4)} textAnchor="end" fontSize="9" fill="#047857" fontFamily="JetBrains Mono, monospace">
                          {backendSimMeta?.cas_notation ? `Ref FCI (${backendSimMeta.cas_notation})` : 'Ref FCI'}
                        </text>
                        <path d={linePath} fill="none" stroke="#1d4ed8" strokeWidth="2" />
                        {vqePts.map((p, i) => (
                          <circle key={i} cx={gx(i)} cy={gy(Number(p.energy))} r="3" fill={backendSimMeta && p.withinChemicalAccuracy ? '#059669' : '#1d4ed8'} stroke="#ffffff" strokeWidth="1">
                            <title>{`Evaluation ${p.iteration || i + 1}: ${Number(p.energy).toFixed(6)} Ha (error ${Number(p.error_mHa || 0).toFixed(3)} mHa)`}</title>
                          </circle>
                        ))}
                        <text x={padL + pw / 2} y="136" textAnchor="middle" fontSize="9.5" fill="#475569">
                          Optimizer Evaluation
                        </text>
                        <text x="14" y={padT + ph / 2} textAnchor="middle" fontSize="9.5" fill="#475569" transform={`rotate(-90 14 ${padT + ph / 2})`}>
                          Energy (Ha)
                        </text>
                      </>
                    );
                  })()}
                </svg>
              )}
            </div>

            {backendSimMeta && (() => {
              const errMha = typeof backendSimMeta.active_space_error_mha === 'number'
                ? backendSimMeta.active_space_error_mha
                : Math.abs(backendSimMeta.total_energy - backendSimMeta.exact_total_energy) * 1000;
              const passChem = errMha <= 1.6;
              const isSmallSpace = (backendSimMeta.num_qubits || 0) <= 4;
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      gap: '8px',
                      padding: '6px 10px',
                      borderRadius: '4px',
                      background: '#ecfdf5',
                      border: '1px solid #a7f3d0',
                      fontSize: '10.5px',
                      color: '#065f46',
                    }}
                    className="chem-ide-mono"
                  >
                    <span>
                      E_el {backendSimMeta.electronic_energy.toFixed(6)} + E_nuc {backendSimMeta.nuclear_repulsion_energy.toFixed(6)} + E_core {backendSimMeta.frozen_core_energy.toFixed(6)} = <strong>E_total {backendSimMeta.total_energy.toFixed(6)} Ha</strong>
                      {typeof backendSimMeta.hf_energy_ha === 'number' && (
                        <> · ΔE_corr (VQE − HF) = <strong>{((backendSimMeta.total_energy - backendSimMeta.hf_energy_ha) * 1000).toFixed(2)} mHa</strong></>
                      )}
                    </span>
                    <span>{backendSimMeta.cas_notation} · {backendSimMeta.num_qubits} qubits ({backendSimMeta.mapper})</span>
                  </div>

                  {/* Ansatz, Mapping & Active-Space Chemical Accuracy Disclosure Strip */}
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: '6px 12px',
                      padding: '6px 10px',
                      borderRadius: '4px',
                      background: '#f8fafc',
                      border: '1px solid var(--ide-border)',
                      fontSize: '10px',
                      color: '#334155',
                    }}
                    className="chem-ide-mono"
                  >
                    <span><strong>Mapper:</strong> {backendSimMeta.mapper} · {backendSimMeta.pauli_count ?? (pauliDecomp?.length || 0)} Pauli terms</span>
                    <span>
                      <strong>Ansatz:</strong> {backendSimMeta.ansatz_name || ansatz}
                      {backendSimMeta.parameter_count ? ` · ${backendSimMeta.parameter_count} params` : ''}
                      {backendSimMeta.circuit_depth ? ` · depth ${backendSimMeta.circuit_depth}` : ''}
                      {backendSimMeta.gate_count_total ? ` · ${backendSimMeta.gate_count_1q ?? 0} 1Q / ${backendSimMeta.gate_count_2q ?? 0} 2Q CNOTs` : ''}
                    </span>
                    <span><strong>Optimizer:</strong> {backendSimMeta.optimizer_used || optimizer}</span>
                    <span><strong>Sim Mode:</strong> {backendSimMeta.simulation_mode || 'Noiseless statevector'}</span>
                    <span title="Measured against exact diagonalization inside the active space — not full-molecule FCI">
                      <strong>|E_VQE − E_FCI(AS)|:</strong> {errMha.toFixed(3)} mHa{' '}
                      <span
                        style={{
                          padding: '1px 5px',
                          borderRadius: '999px',
                          fontWeight: 700,
                          fontSize: '9px',
                          background: passChem ? '#dcfce7' : '#fef3c7',
                          color: passChem ? '#166534' : '#92400e',
                          border: `1px solid ${passChem ? '#86efac' : '#fcd34d'}`,
                        }}
                      >
                        {passChem ? '≤ 1.6 mHa (AS)' : '> 1.6 mHa (AS)'}
                      </span>
                    </span>
                  </div>

                  {isSmallSpace && (
                    <div style={{ fontSize: '10px', color: '#64748b', fontStyle: 'italic', paddingLeft: '2px' }}>
                      {backendSimMeta.small_active_space_note || 'Small educational active space (exact classical diagonalization is instant on a laptop).'}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {/* 2. Hamiltonian Matrix Heatmap */}
        {activeTab === 'matrix' && (
          <div>
            {backendSimMeta && Array.isArray(backendSimMeta.hamiltonian_matrix) && backendSimMeta.hamiltonian_matrix.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, auto) minmax(200px, 1fr)', gap: '12px', alignItems: 'start' }}>
                <div style={{ overflowX: 'auto', background: '#f8fafc', border: '1px solid var(--ide-border)', borderRadius: '4px', padding: '8px' }}>
                  {(() => {
                    const mat = backendSimMeta.hamiltonian_matrix;
                    const n = mat.length;
                    const cell = Math.max(15, Math.min(40, Math.floor(220 / n)));
                    const maxAbs = Math.max(1e-6, ...mat.flat().map((v) => Math.abs(v)));
                    return (
                      <svg width={n * cell + 36} height={n * cell + 22} style={{ display: 'block' }}>
                        {mat.map((row, r) => (
                          <g key={r}>
                            <text x={30} y={r * cell + cell * 0.65} fill="#475569" fontSize="7.5" fontFamily="JetBrains Mono, monospace" textAnchor="end">
                              |{r.toString(2).padStart(Math.min(4, backendSimMeta.num_qubits), '0')}⟩
                            </text>
                            {row.map((val, c) => {
                              const mag = Math.min(1, Math.abs(val) / maxAbs);
                              const fill =
                                r === c
                                  ? `rgba(4,120,87,${(0.14 + 0.58 * mag).toFixed(2)})`
                                  : val === 0
                                    ? '#eef2f6'
                                    : `rgba(29,78,216,${(0.18 + 0.65 * mag).toFixed(2)})`;
                              return (
                                <g key={c}>
                                  <rect x={34 + c * cell} y={r * cell} width={cell - 1} height={cell - 1} rx="1.5" fill={fill}>
                                    <title>{`H[${r},${c}] = ${val.toFixed(4)} Ha`}</title>
                                  </rect>
                                  {cell >= 30 && (
                                    <text x={34 + c * cell + (cell - 1) / 2} y={r * cell + cell * 0.62} fill={mag > 0.55 ? '#ffffff' : '#0f172a'} fontSize="6.5" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
                                      {val.toFixed(2)}
                                    </text>
                                  )}
                                </g>
                              );
                            })}
                          </g>
                        ))}
                        <text x={34 + (n * cell) / 2} y={n * cell + 14} fill="#64748b" fontSize="8" textAnchor="middle">
                          Diagonal (green) · Coupling (blue)
                        </text>
                      </svg>
                    );
                  })()}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ background: '#f8fafc', border: '1px solid var(--ide-border)', borderRadius: '4px', padding: '8px 10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <span style={{ color: '#0f172a', fontWeight: 600, fontSize: '11px' }}>Eigenvalues (Ha)</span>
                      <button
                        type="button"
                        className="chem-ide-btn xs"
                        onClick={() => downloadCsv('hamiltonian_eigenvalues.csv', ['state', 'energy_ha'], (backendSimMeta.eigenvalues_total || []).map((ev, i) => [`E${i}`, ev]))}
                      >
                        Download CSV
                      </button>
                    </div>
                    <table className="chem-ide-table">
                      <tbody>
                        {(backendSimMeta.eigenvalues_total || []).slice(0, 6).map((ev, i) => (
                          <tr key={i}>
                            <td style={{ color: i === 0 ? '#047857' : '#475569', fontWeight: i === 0 ? 700 : 400 }}>
                              E{i} {i === 0 ? '(ground)' : ''}
                            </td>
                            <td style={{ textAlign: 'right', color: i === 0 ? '#047857' : '#0f172a', fontWeight: i === 0 ? 700 : 400 }}>
                              {ev.toFixed(6)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div style={{ background: '#f8fafc', border: '1px solid var(--ide-border)', borderRadius: '4px', padding: '8px 10px' }}>
                    <div style={{ color: '#0f172a', fontWeight: 600, fontSize: '11px', marginBottom: '4px' }}>Ground State Probabilities</div>
                    {(backendSimMeta.ground_state_probs || []).slice(0, 5).map((gp) => (
                      <div key={gp.basis} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', fontSize: '10.5px' }} className="chem-ide-mono">
                        <span style={{ width: '48px' }}>|{gp.basis}⟩</span>
                        <div style={{ flex: 1, height: '7px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
                          <div style={{ width: `${Math.min(100, gp.prob * 100)}%`, height: '100%', background: '#059669' }} />
                        </div>
                        <span style={{ width: '42px', textAlign: 'right', color: '#047857' }}>{(gp.prob * 100).toFixed(1)}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '11.5px', background: '#f8fafc', border: '1px dashed var(--ide-border)', borderRadius: '4px' }}>
                Click <strong>Run VQE</strong> to construct the mapped qubit Hamiltonian matrix, eigenvalues, and ground-state probabilities.
              </div>
            )}
          </div>
        )}

        {/* 3. Optimization Trajectory */}
        {activeTab === 'opt' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '11px', color: '#475569' }}>
                {relaxResult
                  ? `${relaxResult.optimizer_used} · ${relaxResult.num_steps} steps · ΔE = ${relaxResult.delta_energy_kcal ?? 0} kcal/mol`
                  : 'Analytical-gradient geometry optimization (PySCF BFGS when live, classical force-field fallback offline).'}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {relaxResult && (
                  <span className={`chem-ide-pill ${relaxResult.browser_fallback ? 'fallback' : 'live'}`}>
                    {!relaxResult.browser_fallback
                      ? 'PySCF · BFGS'
                      : relaxResult.fallback_reason === 'backend_limit'
                        ? 'Force-Field (Cap Fallback)'
                        : 'Force-Field (Offline)'}
                  </span>
                )}
                <button type="button" className="chem-ide-btn xs" disabled={!relaxResult?.steps?.length} onClick={() => downloadCsv('geometry_opt_trajectory.csv', ['step', 'energy_ha', 'delta_e_kcal', 'grad_norm'], (relaxResult?.steps || []).map((s) => [s.step, s.energy_ha, ((s.energy_ha - relaxResult.initial_energy_ha) * 627.509).toFixed(4), s.grad_norm]))}>
                  Download CSV
                </button>
                <button type="button" className="chem-ide-btn primary xs" disabled={relaxBusy} onClick={onRunRelax}>
                  {relaxBusy ? 'Optimizing…' : 'Optimize Geometry'}
                </button>
              </div>
            </div>

            {relaxResult?.browser_fallback && (
              <div
                style={{
                  padding: '6px 10px',
                  borderRadius: '4px',
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  color: '#92400e',
                  fontSize: '10.5px',
                  lineHeight: 1.4,
                }}
              >
                {relaxResult.fallback_reason === 'backend_limit'
                  ? 'Live FastAPI PySCF backend rejected this molecule due to an interactive size or validation limit, so the browser ran a classical bond/angle force-field relaxation instead (energies are relative MM strain, not ab initio RHF/UHF).'
                  : relaxResult.note}
                {relaxResult.error_message && (
                  <span style={{ display: 'block', marginTop: '2px', color: '#b45309', opacity: 0.9 }} className="chem-ide-mono">
                    {relaxResult.fallback_reason === 'backend_limit' ? 'Backend limit' : 'Backend status'}: {relaxResult.error_message}
                  </span>
                )}
              </div>
            )}

            {!relaxResult?.browser_fallback && relaxResult?.note && (
              <div
                style={{
                  padding: '6px 10px',
                  borderRadius: '4px',
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  color: '#1e40af',
                  fontSize: '10.5px',
                  lineHeight: 1.4,
                }}
              >
                {relaxResult.note}
              </div>
            )}

            {relaxResult?.steps?.length ? (
              <div style={{ maxHeight: '160px', overflowY: 'auto', border: '1px solid var(--ide-border)', borderRadius: '4px' }}>
                <table className="chem-ide-table">
                  <thead>
                    <tr>
                      <th>Step</th>
                      <th>{relaxResult.browser_fallback ? 'Strain Energy (Ha)' : 'Energy (Ha)'}</th>
                      <th>ΔE (kcal/mol)</th>
                      <th>Gradient norm (Ha/Bohr)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {relaxResult.steps.map((st, idx) => (
                      <tr key={st.step} className={`clickable ${frameIdx === idx ? 'selected' : ''}`} onClick={() => onSelectFrame(idx)}>
                        <td>{st.step}</td>
                        <td>{st.energy_ha.toFixed(8)}</td>
                        <td style={{ color: st.energy_ha <= relaxResult.initial_energy_ha ? '#047857' : '#b45309' }}>
                          {((st.energy_ha - relaxResult.initial_energy_ha) * 627.509).toFixed(3)}
                        </td>
                        <td>{st.grad_norm.toFixed(6)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : relaxBusy ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#1d4ed8', fontSize: '11.5px', background: '#eff6ff', border: '1px dashed #93c5fd', borderRadius: '4px' }}>
                Running PySCF analytical-gradient BFGS optimization (up to ~22s interactive budget for larger molecules)…
              </div>
            ) : (
              <div style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontSize: '11.5px', background: '#f8fafc', border: '1px dashed var(--ide-border)', borderRadius: '4px' }}>
                No optimization trajectory yet. Click <strong>Optimize Geometry</strong> to run relaxation.
              </div>
            )}
          </div>
        )}

        {/* 4. PES Dissociation Scan */}
        {activeTab === 'pes' && (
          <div style={{ background: '#ffffff', border: '1px solid var(--ide-border)', borderRadius: '4px', padding: '8px 10px' }}>
            <svg viewBox="0 0 640 135" style={{ width: '100%', height: '126px', display: 'block' }}>
              <line x1="56" y1="16" x2="625" y2="16" stroke="#e2e8f0" />
              <line x1="56" y1="68" x2="625" y2="68" stroke="#e2e8f0" />
              <line x1="56" y1="118" x2="625" y2="118" stroke="#94a3b8" />
              {pesData.length > 1 && (() => {
                const minE = Math.min(...pesData.map((p) => p.fciEnergy));
                const maxE = Math.max(...pesData.map((p) => p.fciEnergy));
                const eRange = maxE - minE || 1;
                const minR = pesData[0].R;
                const maxR = pesData[pesData.length - 1].R;
                const rRange = maxR - minR || 1;
                const gx = (r) => 56 + ((r - minR) / rRange) * 569;
                const gy = (e) => 114 - ((e - minE) / eRange) * 94;
                const d = pesData.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${gx(pt.R).toFixed(1)} ${gy(pt.fciEnergy).toFixed(1)}`).join(' ');
                const curE = calculateFciEnergy(mol, bondLength, simOptsMemo);
                return (
                  <>
                    <path d={d} fill="none" stroke="#1d4ed8" strokeWidth="2.2" />
                    <line x1={gx(mol.eqBondLength || 1.0)} y1="16" x2={gx(mol.eqBondLength || 1.0)} y2="118" stroke="#059669" strokeDasharray="4 3" strokeWidth="1.2" />
                    <circle cx={gx(bondLength)} cy={gy(curE)} r="4.5" fill="#1d4ed8" stroke="#ffffff" strokeWidth="1.5" />
                    <text x={gx(bondLength)} y={Math.max(12, gy(curE) - 9)} fill="#0f172a" fontSize="9.5" textAnchor="middle" fontFamily="JetBrains Mono, monospace">
                      {bondLength.toFixed(2)} Å · {curE.toFixed(4)} Ha
                    </text>
                  </>
                );
              })()}
            </svg>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '6px', fontSize: '11px' }}>
              <span className="chem-ide-mono" style={{ color: '#334155', whiteSpace: 'nowrap' }}>Bond R = {bondLength.toFixed(2)} Å</span>
              <input type="range" min={0.4} max={3.0} step={0.02} className="chem-ide-slider" value={bondLength} onChange={(e) => onBondLengthChange(parseFloat(e.target.value))} />
              <span className="chem-ide-mono" style={{ color: '#475569', whiteSpace: 'nowrap' }}>ω_e: {vibFreq?.vibrationalFreq_cm1 ?? '—'} cm⁻¹</span>
              <button
                type="button"
                className="chem-ide-btn xs"
                disabled={!pesData.length}
                onClick={() => downloadCsv('pes_scan.csv', ['R_angstrom', 'hf_energy_ha', 'fci_energy_ha'], pesData.map((p) => [p.R, p.hfEnergy ?? '', p.fciEnergy]))}
              >
                Download CSV
              </button>
            </div>
          </div>
        )}

        {/* 5. IR Spectrum & Normal Modes */}
        {activeTab === 'ir' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', fontSize: '11px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', color: '#475569' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  Scale
                  <input type="number" step="0.01" min="0.8" max="1.15" className="chem-ide-input chem-ide-mono" style={{ width: '56px' }} value={freqParams.scaleFactor} onChange={(e) => onFreqParamsChange({ ...freqParams, scaleFactor: parseFloat(e.target.value) || 1.0 })} />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  FWHM (cm⁻¹)
                  <input type="number" step="5" min="5" max="180" className="chem-ide-input chem-ide-mono" style={{ width: '54px' }} value={freqParams.peakWidth} onChange={(e) => onFreqParamsChange({ ...freqParams, peakWidth: parseFloat(e.target.value) || 40 })} />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  Amplitude
                  <input type="number" step="0.2" min="0.2" max="3.0" className="chem-ide-input chem-ide-mono" style={{ width: '50px' }} value={freqParams.amplitude} onChange={(e) => onFreqParamsChange({ ...freqParams, amplitude: parseFloat(e.target.value) || 1.0 })} />
                </label>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                {freqResult && (
                  <span className={`chem-ide-pill ${freqResult.browser_fallback ? 'fallback' : 'live'}`}>
                    {!freqResult.browser_fallback
                      ? 'PySCF · Hessian'
                      : freqResult.fallback_reason === 'backend_limit'
                        ? 'FF Hessian (Cap Fallback)'
                        : 'FF Hessian (Offline)'}
                  </span>
                )}
                <button type="button" className="chem-ide-btn xs" disabled={!freqResult?.modes?.length} onClick={() => downloadCsv('ir_modes.csv', ['mode', 'freq_cm1', 'scaled_freq_cm1', 'ir_intensity_proxy', 'imaginary'], (freqResult?.modes || []).map((m) => [m.mode, m.freq_cm1, m.scaled_freq_cm1, m.ir_intensity_proxy, m.is_imaginary]))}>
                  Download CSV
                </button>
                <button type="button" className={`chem-ide-btn xs ${isVibPlaying ? 'active' : ''}`} disabled={!freqResult?.modes?.length} onClick={onToggleVibPlay}>
                  {isVibPlaying ? 'Pause' : 'Animate'}
                </button>
                <button type="button" className="chem-ide-btn primary xs" disabled={freqBusy} onClick={() => onRunFreq()}>
                  {freqBusy ? 'Computing…' : 'Calculate IR'}
                </button>
              </div>
            </div>

            {freqResult?.browser_fallback && (
              <div
                style={{
                  padding: '6px 10px',
                  borderRadius: '4px',
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  color: '#92400e',
                  fontSize: '10.5px',
                  lineHeight: 1.4,
                }}
              >
                {freqResult.fallback_reason === 'backend_limit'
                  ? 'Live FastAPI PySCF backend rejected this molecule due to an interactive Hessian size or validation limit, so the browser used a classical force-field normal-mode approximation instead.'
                  : freqResult.note}
                {freqResult.error_message && (
                  <span style={{ display: 'block', marginTop: '2px', color: '#b45309', opacity: 0.9 }} className="chem-ide-mono">
                    {freqResult.fallback_reason === 'backend_limit' ? 'Backend limit' : 'Backend status'}: {freqResult.error_message}
                  </span>
                )}
              </div>
            )}

            {freqResult?.modes?.length ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 0.9fr) minmax(260px, 1.1fr)', gap: '10px' }}>
                <div style={{ maxHeight: '150px', overflowY: 'auto', border: '1px solid var(--ide-border)', borderRadius: '4px' }}>
                  <table className="chem-ide-table">
                    <thead>
                      <tr>
                        <th>Mode</th>
                        <th>Freq (cm⁻¹)</th>
                        <th>Scaled</th>
                        <th>IR Intensity</th>
                      </tr>
                    </thead>
                    <tbody>
                      {freqResult.modes.map((m, i) => (
                        <tr key={m.mode} className={`clickable ${selectedModeIdx === i ? 'selected' : ''}`} onClick={() => onSelectMode(i)}>
                          <td>{m.mode}</td>
                          <td style={{ color: m.is_imaginary ? '#b91c1c' : '#0f172a' }}>{m.freq_cm1.toFixed(1)}{m.is_imaginary ? 'i' : ''}</td>
                          <td>{m.scaled_freq_cm1.toFixed(1)}</td>
                          <td style={{ color: '#1d4ed8' }}>{m.ir_intensity_proxy.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div style={{ background: '#ffffff', border: '1px solid var(--ide-border)', borderRadius: '4px', padding: '6px 8px' }}>
                  <div style={{ fontSize: '10px', color: '#475569', marginBottom: '2px', fontWeight: 500 }}>
                    {freqResult.browser_fallback ? 'Force-Field IR Spectrum (Lorentzian broadened)' : 'Harmonic IR Spectrum (Lorentzian broadened)'}
                  </div>
                  <svg viewBox="0 0 420 120" style={{ width: '100%', height: '114px', display: 'block' }}>
                    <line x1="30" y1="14" x2="408" y2="14" stroke="#94a3b8" strokeWidth="1" />
                    <line x1="30" y1="56" x2="408" y2="56" stroke="#e2e8f0" />
                    <line x1="30" y1="98" x2="408" y2="98" stroke="#e2e8f0" />
                    {(() => {
                      const wn = freqResult.spectrum?.wavenumbers || [];
                      const iv = freqResult.spectrum?.intensities_normalized || [];
                      if (!wn.length) return null;
                      const minW = wn[0], maxW = wn[wn.length - 1];
                      const gx = (w) => 30 + ((w - minW) / Math.max(1, maxW - minW)) * 378;
                      const gy = (v) => 16 + v * 78;
                      const d = wn.map((w, i) => `${i === 0 ? 'M' : 'L'} ${gx(w).toFixed(1)} ${gy(iv[i] || 0).toFixed(1)}`).join(' ');
                      return (
                        <>
                          <path d={d} fill="none" stroke={freqResult.browser_fallback ? '#b45309' : '#1d4ed8'} strokeWidth="1.8" />
                          {[250, 500, 1000, 1500, 2000, 3000, 4000, 5000].filter((t) => t >= minW && t <= maxW).map((t) => (
                            <text key={t} x={gx(t)} y="113" fill="#64748b" fontSize="8" fontFamily="JetBrains Mono, monospace" textAnchor="middle">{t}</text>
                          ))}
                          <text x="12" y="56" fill="#64748b" fontSize="8" textAnchor="middle" transform="rotate(-90 12 56)">T</text>
                        </>
                      );
                    })()}
                  </svg>
                </div>
              </div>
            ) : (
              <div style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontSize: '11.5px', background: '#f8fafc', border: '1px dashed var(--ide-border)', borderRadius: '4px' }}>
                Click <strong>Calculate IR</strong> to run harmonic vibrational analysis (up to 8 atoms on PySCF, up to 12 atoms offline).
              </div>
            )}
          </div>
        )}

        {/* 6. Pauli Terms & QWC Cliques */}
        {activeTab === 'pauli' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '6px' }}>
              {[
                ['Pauli Terms', backendSimMeta?.pauli_count ?? pauliDecomp.length, '#1d4ed8'],
                ['QWC Groups', qwcGroups.groupCount, '#047857'],
                ['Shot Reduction', `${qwcGroups.savingsPercent}%`, '#b45309'],
                ['Grouped Shots', qwcGroups.groupedShots?.toLocaleString() || '—', '#0f172a'],
              ].map(([k, v, c]) => (
                <div key={k} style={{ background: '#f8fafc', border: '1px solid var(--ide-border)', borderRadius: '4px', padding: '6px 8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '9.5px', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>{k}</div>
                  <div className="chem-ide-mono" style={{ fontSize: '13.5px', fontWeight: 700, color: c }}>{v}</div>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="chem-ide-btn xs"
                disabled={!displayPauli.length}
                onClick={() => downloadCsv('pauli_terms.csv', ['pauli', 'coeff'], displayPauli.map((t) => [t.pauli, t.coeff]))}
              >
                Download CSV
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
              {displayPauli.slice(0, 24).map((t, idx) => (
                <span
                  key={idx}
                  className="chem-ide-mono"
                  style={{
                    fontSize: '10.5px',
                    padding: '2px 7px',
                    borderRadius: '3px',
                    background: '#f8fafc',
                    border: '1px solid var(--ide-border)',
                    color: '#0f172a',
                  }}
                >
                  <strong style={{ color: '#1d4ed8' }}>{t.pauli}</strong>{' '}
                  {Number(t.coeff) >= 0 ? '+' : ''}
                  {Number(t.coeff).toFixed(4)}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 7. Session Job History */}
        {activeTab === 'history' && (
          <div style={{ maxHeight: '175px', overflowY: 'auto', border: '1px solid var(--ide-border)', borderRadius: '4px' }}>
            {runHistory.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontSize: '11.5px' }}>
                No calculations recorded in this session yet.
              </div>
            ) : (
              <table className="chem-ide-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Molecule</th>
                    <th>Task</th>
                    <th>Engine</th>
                    <th>Result</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {runHistory.map((job) => (
                    <tr key={job.id} className="clickable" onClick={() => onReloadHistory && onReloadHistory(job)}>
                      <td>{job.id}</td>
                      <td>{job.molecule}</td>
                      <td>{job.jobType}</td>
                      <td style={{ color: job.fallback ? '#b45309' : '#047857' }}>{job.mode}</td>
                      <td>{job.result}</td>
                      <td style={{ color: '#64748b' }}>{job.timestamp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
