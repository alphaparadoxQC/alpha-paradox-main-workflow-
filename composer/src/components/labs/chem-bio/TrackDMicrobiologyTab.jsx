import React, { useState } from 'react';
import MetricKpiCard from '../common/MetricKpiCard';
import {
  runAmrMutationInBrowser,
  runAmrMutationLab,
  runEpitopeRankInBrowser,
  runEpitopeRankLab,
  runPhyloMotifInBrowser,
  runPhyloMotifLab
} from '../../../quantum-engine/labs/chem-bio-phase3-engine';

function triggerDownload(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function ModePill({ fallback, label }) {
  return (
    <span
      style={{
        fontSize: '0.62rem', fontWeight: 700, padding: '2px 8px', borderRadius: '10px',
        background: fallback ? 'rgba(245,158,11,0.16)' : 'rgba(16,185,129,0.16)',
        border: fallback ? '1px solid rgba(245,158,11,0.45)' : '1px solid rgba(16,185,129,0.45)',
        color: fallback ? '#fbbf24' : '#34d399'
      }}
    >
      {fallback ? 'BROWSER FALLBACK (OFFLINE)' : label || 'FASTAPI SCIENTIFIC BACKEND'}
    </span>
  );
}

function DistanceHeatmap({ names, matrix }) {
  if (!matrix?.length) return null;
  const n = matrix.length;
  const cell = 34;
  const labelW = 86;
  const maxD = Math.max(0.05, ...matrix.flat());
  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px', overflowX: 'auto' }}>
      <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8', marginBottom: '6px' }}>Pairwise p-Distance Matrix (FASTA Divergence)</div>
      <svg width={labelW + n * cell + 8} height={n * cell + 28} style={{ display: 'block' }}>
        {matrix.map((row, r) => (
          <g key={r}>
            <text x={labelW - 5} y={r * cell + 21} fill="#94a3b8" fontSize="8" fontFamily="monospace" textAnchor="end">{names[r]}</text>
            {row.map((val, c) => {
              const alpha = 0.1 + 0.85 * (val / maxD);
              return (
                <g key={c}>
                  <rect x={labelW + c * cell} y={r * cell} width={cell - 2} height={cell - 2} rx="3" fill={r === c ? '#1e293b' : `rgba(245,158,11,${alpha.toFixed(2)})`} />
                  <text x={labelW + c * cell + (cell - 2) / 2} y={r * cell + 20} fill={val / maxD > 0.55 ? '#0c0e13' : '#e2e8f0'} fontSize="7.5" fontFamily="monospace" textAnchor="middle">
                    {val.toFixed(2)}
                  </text>
                </g>
              );
            })}
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function TrackDMicrobiologyTab() {
  const [sub, setSub] = useState('amr');

  // D.1 AMR
  const [amrPreset, setAmrPreset] = useState('beta_lactamase_g238s');
  const [wtPdb, setWtPdb] = useState('');
  const [mutPdb, setMutPdb] = useState('');
  const [amrBusy, setAmrBusy] = useState(false);
  const [amrRes, setAmrRes] = useState(() => runAmrMutationInBrowser({ preset: 'beta_lactamase_g238s' }));

  // D.2 Phylo
  const [fastaText, setFastaText] = useState('');
  const [motifK, setMotifK] = useState(4);
  const [phyloP, setPhyloP] = useState(2);
  const [phyloBusy, setPhyloBusy] = useState(false);
  const [phyloRes, setPhyloRes] = useState(() => runPhyloMotifInBrowser({ motif_k: 4, p_layers: 2 }));

  // D.3 Epitope
  const [epText, setEpText] = useState('');
  const [epBusy, setEpBusy] = useState(false);
  const [epRes, setEpRes] = useState(() => runEpitopeRankInBrowser({ seed: 42 }));

  const runAmr = async () => {
    setAmrBusy(true);
    try {
      setAmrRes(await runAmrMutationLab({ preset: amrPreset, custom_wt_pdb: wtPdb || null, custom_mut_pdb: mutPdb || null }));
    } finally {
      setAmrBusy(false);
    }
  };

  const runPhylo = async () => {
    setPhyloBusy(true);
    try {
      setPhyloRes(await runPhyloMotifLab({ fasta_text: fastaText || null, motif_k: motifK, p_layers: phyloP }));
    } finally {
      setPhyloBusy(false);
    }
  };

  const runEp = async () => {
    setEpBusy(true);
    try {
      setEpRes(await runEpitopeRankLab({ custom_input_text: epText || null }));
    } finally {
      setEpBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button className={`lab-toggle-btn ${sub === 'amr' ? 'active' : ''}`} onClick={() => setSub('amr')}>
          D.1 AMR Screening &amp; Mutation ΔΔG
        </button>
        <button className={`lab-toggle-btn ${sub === 'phylo' ? 'active' : ''}`} onClick={() => setSub('phylo')}>
          D.2 Motif &amp; Phylogenetic Tree QUBO
        </button>
        <button className={`lab-toggle-btn ${sub === 'epitope' ? 'active' : ''}`} onClick={() => setSub('epitope')}>
          D.3 Immunology Epitope Classifier
        </button>
      </div>

      {sub === 'amr' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                Resistance Variant:
                <select className="lab-select" value={amrPreset} onChange={(e) => setAmrPreset(e.target.value)} style={{ marginLeft: '6px' }}>
                  <option value="beta_lactamase_g238s">TEM-1 β-Lactamase (WT vs G238S)</option>
                  <option value="gyrase_ser83leu">DNA Gyrase A (WT vs S83L)</option>
                </select>
              </label>
              <label className="lab-toggle-btn" style={{ cursor: 'pointer', fontSize: '0.68rem', padding: '4px 9px' }}>
                WT .pdb
                <input type="file" accept=".pdb,.txt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setWtPdb(await f.text()); }} style={{ display: 'none' }} />
              </label>
              <label className="lab-toggle-btn" style={{ cursor: 'pointer', fontSize: '0.68rem', padding: '4px 9px' }}>
                Mutant .pdb
                <input type="file" accept=".pdb,.txt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setMutPdb(await f.text()); }} style={{ display: 'none' }} />
              </label>
              <button className="lab-btn-primary" onClick={runAmr} disabled={amrBusy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
                {amrBusy ? 'Analyzing…' : 'Run AMR Screen & ΔΔG'}
              </button>
            </div>
            <ModePill fallback={amrRes.browser_fallback} label="FASTAPI QSVM + ΔΔG" />
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="QSVM (4Q ZZ) AUC" value={`${(amrRes.models.qsvm_zz_4q.roc_auc * 100).toFixed(1)}%`} subtext={`F1 ${(amrRes.models.qsvm_zz_4q.f1 * 100).toFixed(1)}%`} highlight="cyan" />
            <MetricKpiCard label="Classical RBF-SVM AUC" value={`${(amrRes.models.classical_rbf_svm.roc_auc * 100).toFixed(1)}%`} subtext={`F1 ${(amrRes.models.classical_rbf_svm.f1 * 100).toFixed(1)}%`} highlight="amber" />
            <MetricKpiCard label="Highest ΔΔG Shift" value={`${amrRes.ddg_table[0]?.ddg_kcal ?? 0} kcal/mol`} subtext={amrRes.ddg_table[0]?.scaffold} highlight={amrRes.ddg_table[0]?.resistance_flag ? 'amber' : 'emerald'} />
            <MetricKpiCard label="Runtime" value={`${amrRes.runtime_ms} ms`} subtext={`${amrRes.screening.length} compounds`} highlight="cyan" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            <div className="lab-card" style={{ padding: '12px 14px' }}>
              <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8', marginBottom: '8px' }}>
                Point-Mutation Active-Site Shift (ΔΔG = ΔG_mut − ΔG_WT)
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.68rem', fontFamily: 'monospace' }}>
                <thead>
                  <tr style={{ color: '#94a3b8', borderBottom: '1px solid var(--lab-border)', textAlign: 'left' }}>
                    <th style={{ padding: '4px 6px' }}>Scaffold</th>
                    <th style={{ padding: '4px 6px' }}>WT</th>
                    <th style={{ padding: '4px 6px' }}>Mutant</th>
                    <th style={{ padding: '4px 6px' }}>ΔΔG</th>
                  </tr>
                </thead>
                <tbody>
                  {amrRes.ddg_table.map((d) => (
                    <tr key={d.scaffold} style={{ borderBottom: '1px solid rgba(148,163,184,0.08)' }}>
                      <td style={{ padding: '4px 6px', color: '#e2e8f0' }}>{d.scaffold}</td>
                      <td style={{ padding: '4px 6px', color: '#34d399' }}>{d.dg_wt_kcal.toFixed(2)}</td>
                      <td style={{ padding: '4px 6px', color: '#fbbf24' }}>{d.dg_mut_kcal.toFixed(2)}</td>
                      <td style={{ padding: '4px 6px', color: d.resistance_flag ? '#f43f5e' : '#38bdf8', fontWeight: 700 }}>
                        {d.ddg_kcal >= 0 ? `+${d.ddg_kcal.toFixed(2)}` : d.ddg_kcal.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="lab-card" style={{ padding: '12px 14px' }}>
              <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8', marginBottom: '8px' }}>Top QSVM Antimicrobial Candidates</div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.67rem', fontFamily: 'monospace' }}>
                <thead>
                  <tr style={{ color: '#94a3b8', borderBottom: '1px solid var(--lab-border)', textAlign: 'left' }}>
                    <th style={{ padding: '4px 6px' }}>Drug</th>
                    <th style={{ padding: '4px 6px' }}>Class</th>
                    <th style={{ padding: '4px 6px' }}>Score</th>
                  </tr>
                </thead>
                <tbody>
                  {amrRes.screening.slice(0, 8).map((s) => (
                    <tr key={s.name} style={{ borderBottom: '1px solid rgba(148,163,184,0.08)' }}>
                      <td style={{ padding: '4px 6px', color: '#e2e8f0' }}>{s.name}</td>
                      <td style={{ padding: '4px 6px', color: '#94a3b8' }}>{s.class}</td>
                      <td style={{ padding: '4px 6px', color: s.qsvm_score >= 0 ? '#34d399' : '#f43f5e' }}>{s.qsvm_score.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)', fontFamily: 'monospace' }}>{amrRes.formulas.join('  |  ')}</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button className="lab-toggle-btn" onClick={() => triggerDownload('amr_qsvm.qasm', amrRes.qasm_export)}>⬇ OpenQASM</button>
              <button className="lab-toggle-btn" onClick={() => triggerDownload('amr_ddg_report.json', JSON.stringify(amrRes, null, 2), 'application/json')}>⬇ JSON</button>
            </div>
          </div>
        </>
      )}

      {sub === 'phylo' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                Motif k:
                <select className="lab-select" value={motifK} onChange={(e) => setMotifK(Number(e.target.value))} style={{ marginLeft: '6px' }}>
                  <option value={3}>3-mer</option>
                  <option value={4}>4-mer</option>
                  <option value={5}>5-mer</option>
                </select>
              </label>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                QAOA p:
                <select className="lab-select" value={phyloP} onChange={(e) => setPhyloP(Number(e.target.value))} style={{ marginLeft: '6px' }}>
                  <option value={1}>p = 1</option>
                  <option value={2}>p = 2</option>
                  <option value={3}>p = 3</option>
                </select>
              </label>
              <label className="lab-toggle-btn" style={{ cursor: 'pointer', fontSize: '0.68rem', padding: '4px 9px' }}>
                Upload .fasta
                <input type="file" accept=".fasta,.fa,.fna,.txt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setFastaText(await f.text()); }} style={{ display: 'none' }} />
              </label>
              <button className="lab-btn-primary" onClick={runPhylo} disabled={phyloBusy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
                {phyloBusy ? 'Clustering…' : 'Run Phylo QUBO'}
              </button>
            </div>
            <ModePill fallback={phyloRes.browser_fallback} label="FASTAPI QAOA PHYLO" />
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Exact Max-Cut" value={phyloRes.exact_max_cut} subtext={`${phyloRes.n_taxa} taxa · ${phyloRes.n_qubits} qubits`} highlight="emerald" />
            <MetricKpiCard label="QAOA Best / Expected" value={`${phyloRes.qaoa_cut_best} / ${phyloRes.qaoa_expected_cut}`} subtext={`Opt Prob ${(phyloRes.qaoa_opt_prob * 100).toFixed(1)}%`} highlight="cyan" />
            <MetricKpiCard label="Greedy Baseline Cut" value={phyloRes.greedy_cut} subtext="Sequential assignment" highlight="amber" />
            <MetricKpiCard label="Top Conserved Motif" value={phyloRes.top_motifs[0]?.consensus || '—'} subtext={`${((phyloRes.top_motifs[0]?.conservation ?? 0) * 100).toFixed(1)}% identity`} highlight="emerald" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            <DistanceHeatmap names={phyloRes.names} matrix={phyloRes.distance_matrix} />
            <div className="lab-card" style={{ padding: '12px 14px', fontSize: '0.7rem' }}>
              <div style={{ fontWeight: 600, color: '#38bdf8', marginBottom: '6px' }}>Clade Split &amp; UPGMA Newick Tree</div>
              <div style={{ color: '#34d399', fontFamily: 'monospace' }}>Clade A: {phyloRes.exact_split.clade_a.join(', ')}</div>
              <div style={{ color: '#fbbf24', fontFamily: 'monospace', marginTop: '3px' }}>Clade B: {phyloRes.exact_split.clade_b.join(', ')}</div>
              <div style={{ marginTop: '10px', background: '#0c0e13', padding: '8px', borderRadius: '4px', fontFamily: 'monospace', fontSize: '0.64rem', wordBreak: 'break-all' }}>
                {phyloRes.newick_upgma}
              </div>
              <div style={{ marginTop: '10px', fontWeight: 600, color: '#38bdf8' }}>Conserved Motifs</div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
                {phyloRes.top_motifs.map((m) => (
                  <span key={`${m.pos}-${m.consensus}`} style={{ fontSize: '0.64rem', fontFamily: 'monospace', padding: '2px 7px', borderRadius: '6px', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)' }}>
                    {m.consensus} @{m.pos} ({Math.round(m.conservation * 100)}%)
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)', fontFamily: 'monospace' }}>{phyloRes.formulas.join('  |  ')}</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button className="lab-toggle-btn" onClick={() => triggerDownload('phylo_maxcut.qasm', phyloRes.qasm_export)}>⬇ OpenQASM</button>
              <button className="lab-toggle-btn" onClick={() => triggerDownload('phylo_upgma.nwk', phyloRes.newick_upgma)}>⬇ Newick</button>
              <button className="lab-toggle-btn" onClick={() => triggerDownload('phylo_report.json', JSON.stringify(phyloRes, null, 2), 'application/json')}>⬇ JSON</button>
            </div>
          </div>
        </>
      )}

      {sub === 'epitope' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <label className="lab-toggle-btn" style={{ cursor: 'pointer', fontSize: '0.68rem', padding: '4px 10px' }}>
                Upload Peptides (.fasta/.csv)
                <input type="file" accept=".fasta,.fa,.csv,.txt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setEpText(await f.text()); }} style={{ display: 'none' }} />
              </label>
              <button className="lab-btn-primary" onClick={runEp} disabled={epBusy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
                {epBusy ? 'Ranking…' : 'Rank Epitopes (QSVM)'}
              </button>
            </div>
            <ModePill fallback={epRes.browser_fallback} label="FASTAPI QSVM EPITOPE" />
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="QSVM (4Q ZZ) AUC" value={`${(epRes.models.qsvm_zz_4q.roc_auc * 100).toFixed(1)}%`} subtext={`F1 ${(epRes.models.qsvm_zz_4q.f1 * 100).toFixed(1)}%`} highlight="cyan" />
            <MetricKpiCard label="Linear SVM Baseline" value={`${(epRes.models.classical_linear_svm.roc_auc * 100).toFixed(1)}%`} subtext={`F1 ${(epRes.models.classical_linear_svm.f1 * 100).toFixed(1)}%`} highlight="emerald" />
            <MetricKpiCard label="RBF-SVM Baseline" value={`${(epRes.models.classical_rbf_svm.roc_auc * 100).toFixed(1)}%`} subtext={`F1 ${(epRes.models.classical_rbf_svm.f1 * 100).toFixed(1)}%`} highlight="amber" />
            <MetricKpiCard label="Peptides Scored" value={`${epRes.n_peptides}`} subtext={`Runtime ${epRes.runtime_ms} ms`} highlight="cyan" />
          </div>

          <div className="lab-card" style={{ padding: '12px 14px', overflowX: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#f4f4f5' }}>Ranked Epitope Binding Candidates</span>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button className="lab-toggle-btn" onClick={() => triggerDownload('epitope_qsvm.qasm', epRes.qasm_export)}>⬇ OpenQASM</button>
                <button
                  className="lab-toggle-btn"
                  onClick={() => {
                    const csv = ['peptide,split,true_binder,qsvm_score,kd_hydro,net_charge,bulky_frac,moment', ...epRes.ranking.map((r) => `${r.peptide},${r.split},${r.true_binder},${r.qsvm_score},${r.hydrophobicity_kd},${r.net_charge},${r.bulky_frac},${r.moment}`)].join('\n');
                    triggerDownload('epitope_ranking.csv', csv, 'text/csv');
                  }}
                >
                  ⬇ CSV
                </button>
                <button className="lab-toggle-btn" onClick={() => triggerDownload('epitope_report.json', JSON.stringify(epRes, null, 2), 'application/json')}>⬇ JSON</button>
              </div>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.68rem', fontFamily: 'monospace' }}>
              <thead>
                <tr style={{ color: '#94a3b8', borderBottom: '1px solid var(--lab-border)', textAlign: 'left' }}>
                  <th style={{ padding: '4px 6px' }}>Peptide</th>
                  <th style={{ padding: '4px 6px' }}>Split</th>
                  <th style={{ padding: '4px 6px' }}>Binder</th>
                  <th style={{ padding: '4px 6px' }}>QSVM Score</th>
                  <th style={{ padding: '4px 6px' }}>KD Hydro</th>
                  <th style={{ padding: '4px 6px' }}>Net q</th>
                </tr>
              </thead>
              <tbody>
                {epRes.ranking.slice(0, 12).map((r) => (
                  <tr key={`${r.peptide}-${r.split}`} style={{ borderBottom: '1px solid rgba(148,163,184,0.08)' }}>
                    <td style={{ padding: '4px 6px', color: '#e2e8f0' }}>{r.peptide}</td>
                    <td style={{ padding: '4px 6px', color: r.split === 'test' ? '#fbbf24' : '#64748b' }}>{r.split}</td>
                    <td style={{ padding: '4px 6px', color: r.true_binder ? '#34d399' : '#94a3b8' }}>{r.true_binder ? 'Binder' : 'Non-binder'}</td>
                    <td style={{ padding: '4px 6px', color: r.qsvm_score >= 0 ? '#38bdf8' : '#f43f5e' }}>{r.qsvm_score.toFixed(3)}</td>
                    <td style={{ padding: '4px 6px' }}>{r.hydrophobicity_kd.toFixed(2)}</td>
                    <td style={{ padding: '4px 6px' }}>{r.net_charge.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
