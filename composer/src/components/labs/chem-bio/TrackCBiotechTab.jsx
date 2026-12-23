import React, { useState } from 'react';
import MetricKpiCard from '../common/MetricKpiCard';
import {
  runBioprocessQaoaInBrowser,
  runBioprocessQaoaLab,
  runProteinFoldingInBrowser,
  runProteinFoldingLab
} from '../../../quantum-engine/labs/chem-bio-phase2-engine';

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
      {fallback ? 'BROWSER FALLBACK (OFFLINE)' : label || 'FASTAPI QAOA'}
    </span>
  );
}

function LatticeFoldSvg({ fold, sequence }) {
  const coords = fold?.coords || [];
  const contacts = fold?.contacts || [];
  const residues = fold?.residues || [];
  if (!coords.length) return null;
  const w = 320;
  const h = 210;
  const pad = 34;
  const minX = Math.min(...coords.map((p) => p[0]));
  const maxX = Math.max(...coords.map((p) => p[0]));
  const minY = Math.min(...coords.map((p) => p[1]));
  const maxY = Math.max(...coords.map((p) => p[1]));
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const step = Math.min((w - 2 * pad) / spanX, (h - 2 * pad) / spanY);
  const ox = (w - spanX * step) / 2;
  const oy = (h - spanY * step) / 2;
  const mx = (x) => ox + (x - minX) * step;
  const my = (y) => h - oy - (y - minY) * step;

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8' }}>
          2D Lattice Optimal Fold — {sequence} (E = {fold.total_energy})
        </span>
        <div style={{ fontSize: '0.62rem', display: 'flex', gap: '8px' }}>
          <span style={{ color: '#f59e0b' }}>● Hydrophobic (H)</span>
          <span style={{ color: '#38bdf8' }}>● Polar (P)</span>
          <span style={{ color: '#10b981' }}>┄ Contact</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        {/* Non-bonded favorable contacts */}
        {contacts.map(([i, j], k) => (
          <line key={`c-${k}`} x1={mx(coords[i][0])} y1={my(coords[i][1])} x2={mx(coords[j][0])} y2={my(coords[j][1])} stroke="#10b981" strokeWidth="2" strokeDasharray="4 3" />
        ))}
        {/* Peptide backbone */}
        <polyline
          points={coords.map(([x, y]) => `${mx(x)},${my(y)}`).join(' ')}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="2.5"
        />
        {coords.map(([x, y], i) => {
          const isH = residues[i]?.hydrophobic;
          return (
            <g key={`r-${i}`}>
              <circle cx={mx(x)} cy={my(y)} r="13" fill={isH ? '#f59e0b' : '#0284c7'} stroke="#0c0e13" strokeWidth="2" />
              <text x={mx(x)} y={my(y) + 3.5} fill="#0c0e13" fontSize="9.5" fontWeight="800" textAnchor="middle">
                {residues[i]?.code || sequence[i]}
              </text>
              <text x={mx(x) + 14} y={my(y) - 9} fill="#64748b" fontSize="7" fontFamily="monospace">
                {i}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function TraceChart({ points, yKey = 'energy', title, yLabel, color = '#38bdf8' }) {
  const w = 360;
  const h = 165;
  const pad = { l: 42, r: 14, t: 14, b: 28 };
  if (!points?.length) {
    return (
      <div className="lab-card" style={{ padding: '14px', fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
        {title}: extended sequence (&gt; 6 residues) uses classical exact/SA path.
      </div>
    );
  }
  const minX = Math.min(...points.map((p) => p.step));
  const maxX = Math.max(minX + 1, ...points.map((p) => p.step));
  const minY = Math.min(...points.map((p) => p[yKey]));
  const maxY = Math.max(minY + 0.05, ...points.map((p) => p[yKey]));
  const mx = (x) => pad.l + ((x - minX) / (maxX - minX)) * (w - pad.l - pad.r);
  const my = (y) => h - pad.b - ((y - minY) / (maxY - minY)) * (h - pad.t - pad.b);
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${mx(p.step).toFixed(1)} ${my(p[yKey]).toFixed(1)}`).join(' ');
  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8', marginBottom: '6px' }}>{title}</div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        <path d={d} fill="none" stroke={color} strokeWidth="2.1" />
        <text x={pad.l - 4} y={pad.t + 6} fill="#94a3b8" fontSize="7.5" textAnchor="end">{maxY.toFixed(2)}</text>
        <text x={pad.l - 4} y={h - pad.b} fill="#94a3b8" fontSize="7.5" textAnchor="end">{minY.toFixed(2)}</text>
        <text x={w / 2} y={h - 6} fill="#94a3b8" fontSize="8" textAnchor="middle">Optimizer Step</text>
        <text x={12} y={h / 2} fill="#94a3b8" fontSize="8" textAnchor="middle" transform={`rotate(-90 12 ${h / 2})`}>{yLabel}</text>
      </svg>
    </div>
  );
}

function BitstringBars({ histogram, valueKey = 'objective', label = 'Top QAOA Bitstrings' }) {
  if (!histogram?.length) return null;
  const maxP = Math.max(0.05, ...histogram.map((h) => h.prob));
  return (
    <div className="lab-card" style={{ padding: '10px 14px' }}>
      <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8', marginBottom: '8px' }}>{label}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontFamily: 'monospace', fontSize: '0.67rem' }}>
        {histogram.map((h) => (
          <div key={h.bitstring} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ width: '68px', color: h.valid === false ? '#f43f5e' : '#e2e8f0' }}>|{h.bitstring}⟩</span>
            <div style={{ flex: 1, height: '9px', background: '#0c0e13', borderRadius: '4px', overflow: 'hidden' }}>
              <div style={{ width: `${(h.prob / maxP) * 100}%`, height: '100%', background: h.valid === false ? '#f43f5e' : '#10b981' }} />
            </div>
            <span style={{ width: '48px', textAlign: 'right', color: '#34d399' }}>{(h.prob * 100).toFixed(1)}%</span>
            <span style={{ width: '62px', textAlign: 'right', color: '#94a3b8' }}>val {h[valueKey]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TrackCBiotechTab() {
  const [sub, setSub] = useState('folding');

  // Protein folding controls
  const [seq, setSeq] = useState('HPPHPH');
  const [foldModel, setFoldModel] = useState('HP');
  const [foldP, setFoldP] = useState(2);
  const [seed, setSeed] = useState(42);
  const [foldBusy, setFoldBusy] = useState(false);
  const [foldRes, setFoldRes] = useState(() =>
    runProteinFoldingInBrowser({ sequence: 'HPPHPH', model: 'HP', p_layers: 2, seed: 42 })
  );

  // Bioprocess controls
  const [bioPreset, setBioPreset] = useState('ecoli_protein');
  const [costPenalty, setCostPenalty] = useState(1.0);
  const [bioP, setBioP] = useState(2);
  const [bioBusy, setBioBusy] = useState(false);
  const [bioRes, setBioRes] = useState(() =>
    runBioprocessQaoaInBrowser({ preset: 'ecoli_protein', cost_penalty: 1.0, p_layers: 2, seed: 42 })
  );

  const handleFastaUpload = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setSeq(await f.text());
  };

  const runFold = async () => {
    setFoldBusy(true);
    try {
      setFoldRes(await runProteinFoldingLab({ sequence: seq, model: foldModel, p_layers: foldP, seed }));
    } finally {
      setFoldBusy(false);
    }
  };

  const runBio = async () => {
    setBioBusy(true);
    try {
      setBioRes(await runBioprocessQaoaLab({ preset: bioPreset, cost_penalty: costPenalty, p_layers: bioP, seed }));
    } finally {
      setBioBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button className={`lab-toggle-btn ${sub === 'folding' ? 'active' : ''}`} onClick={() => setSub('folding')}>
          C.1 Quantum Protein Folding (HP / MJ Lattice QUBO)
        </button>
        <button className={`lab-toggle-btn ${sub === 'bioprocess' ? 'active' : ''}`} onClick={() => setSub('bioprocess')}>
          C.2 Bioprocess &amp; Fermentation Yield QAOA
        </button>
      </div>

      {sub === 'folding' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                Sequence (4–8 aa / HP):
                <input
                  type="text"
                  value={seq.startsWith('>') ? 'FASTA loaded' : seq}
                  onChange={(e) => setSeq(e.target.value)}
                  className="lab-select"
                  style={{ width: '110px', marginLeft: '6px', fontFamily: 'monospace' }}
                />
              </label>
              <label className="lab-toggle-btn" style={{ cursor: 'pointer', fontSize: '0.68rem', padding: '4px 9px' }}>
                Upload .fasta
                <input type="file" accept=".fasta,.fa,.faa,.txt" onChange={handleFastaUpload} style={{ display: 'none' }} />
              </label>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                Model:
                <select className="lab-select" value={foldModel} onChange={(e) => setFoldModel(e.target.value)} style={{ marginLeft: '6px' }}>
                  <option value="HP">HP Lattice</option>
                  <option value="MJ">Miyazawa–Jernigan</option>
                </select>
              </label>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                QAOA p:
                <select className="lab-select" value={foldP} onChange={(e) => setFoldP(Number(e.target.value))} style={{ marginLeft: '6px' }}>
                  <option value={1}>p = 1</option>
                  <option value={2}>p = 2</option>
                  <option value={3}>p = 3</option>
                </select>
              </label>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                Seed:
                <input type="number" className="lab-select" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} style={{ width: '58px', marginLeft: '6px' }} />
              </label>
              <button className="lab-btn-primary" onClick={runFold} disabled={foldBusy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
                {foldBusy ? 'Folding…' : 'Fold Sequence'}
              </button>
            </div>
            <ModePill fallback={foldRes.browser_fallback} label={foldRes.execution_mode} />
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Exact Optimal Energy" value={foldRes.optimal_fold.total_energy} subtext={`${foldRes.optimal_fold.contacts.length} contacts · ${foldRes.n_qubits}Q`} highlight="emerald" />
            <MetricKpiCard label="QAOA Expected ⟨H⟩" value={foldRes.qaoa_expected_energy} subtext={`Valid fold prob ${(foldRes.valid_fold_probability * 100).toFixed(1)}%`} highlight="cyan" />
            <MetricKpiCard label="SA Classical Baseline" value={foldRes.sa_best_energy} subtext={foldRes.sa_valid ? 'Valid self-avoiding' : 'Overlap penalty'} highlight="amber" />
            <MetricKpiCard label="Runtime" value={`${foldRes.runtime_ms} ms`} subtext={`${foldRes.model} · p=${foldRes.p_layers}`} highlight="cyan" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            <LatticeFoldSvg fold={foldRes.optimal_fold} sequence={foldRes.sequence} />
            <TraceChart points={foldRes.qaoa_trace} yKey="energy" title="QAOA Energy Convergence ⟨H_fold⟩" yLabel="Energy" color="#10b981" />
          </div>

          <BitstringBars histogram={foldRes.histogram} valueKey="energy" label="Top QAOA Fold Bitstrings (2 bits per turn: 00=R, 01=U, 10=L, 11=D)" />

          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <span style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)', fontFamily: 'monospace' }}>{foldRes.formulas.join('  |  ')}</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button className="lab-toggle-btn" onClick={() => triggerDownload(`folding_${foldRes.sequence}.qasm`, foldRes.qasm_export)}>⬇ OpenQASM</button>
              <button
                className="lab-toggle-btn"
                onClick={() => {
                  const csv = ['residue_idx,code,hydrophobic,x,y', ...foldRes.optimal_fold.residues.map((r) => `${r.idx},${r.code},${r.hydrophobic},${r.x},${r.y}`)].join('\n');
                  triggerDownload(`folding_${foldRes.sequence}_coords.csv`, csv, 'text/csv');
                }}
              >
                ⬇ Lattice CSV
              </button>
              <button className="lab-toggle-btn" onClick={() => triggerDownload(`folding_${foldRes.sequence}_report.json`, JSON.stringify(foldRes, null, 2), 'application/json')}>⬇ JSON</button>
            </div>
          </div>
        </>
      )}

      {sub === 'bioprocess' && (
        <>
          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                Bioprocess:
                <select className="lab-select" value={bioPreset} onChange={(e) => setBioPreset(e.target.value)} style={{ marginLeft: '6px' }}>
                  <option value="ecoli_protein">E. coli Recombinant Protein</option>
                  <option value="yeast_ethanol">Yeast Ethanol Fermentation</option>
                  <option value="cho_mab">CHO Cell mAb Bioreactor</option>
                </select>
              </label>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                Cost Penalty λ: <strong>{costPenalty.toFixed(1)}</strong>
                <input type="range" min={0} max={4} step={0.2} value={costPenalty} onChange={(e) => setCostPenalty(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px', verticalAlign: 'middle' }} />
              </label>
              <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                QAOA p:
                <select className="lab-select" value={bioP} onChange={(e) => setBioP(Number(e.target.value))} style={{ marginLeft: '6px' }}>
                  <option value={1}>p = 1</option>
                  <option value={2}>p = 2</option>
                  <option value={3}>p = 3</option>
                </select>
              </label>
              <button className="lab-btn-primary" onClick={runBio} disabled={bioBusy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
                {bioBusy ? 'Optimizing…' : 'Optimize Bioreactor (6Q)'}
              </button>
            </div>
            <ModePill fallback={bioRes.browser_fallback} label="FASTAPI 6Q QAOA" />
          </div>

          <div className="lab-kpi-grid">
            <MetricKpiCard label="Exhaustive Optimal Obj" value={bioRes.optimal_exhaustive.objective} subtext={`Yield ${bioRes.optimal_exhaustive.yield_val} · Cost ${bioRes.optimal_exhaustive.cost}`} highlight="emerald" />
            <MetricKpiCard label="QAOA Best / Expected" value={`${bioRes.qaoa_result.best_objective} / ${bioRes.qaoa_result.expected_objective}`} subtext={`Opt Prob ${(bioRes.qaoa_result.opt_probability * 100).toFixed(1)}% · Ratio ${bioRes.qaoa_result.approx_ratio}`} highlight="cyan" />
            <MetricKpiCard label="Greedy Baseline Obj" value={bioRes.greedy_baseline.objective} subtext={`Bitstring |${bioRes.greedy_baseline.bitstring}⟩`} highlight="amber" />
            <MetricKpiCard label="Runtime" value={`${bioRes.runtime_ms} ms`} subtext={`6 qubits = 64 recipes`} highlight="cyan" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            <TraceChart points={bioRes.qaoa_trace} yKey="objective" title="QAOA Expected Objective Trajectory" yLabel="Net Objective" color="#38bdf8" />
            <div className="lab-card" style={{ padding: '12px 14px' }}>
              <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8', marginBottom: '8px' }}>
                Optimal Bioreactor Recipe (|{bioRes.optimal_exhaustive.bitstring}⟩ vs QAOA |{bioRes.qaoa_result.best_bitstring}⟩)
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.68rem', fontFamily: 'monospace' }}>
                <thead>
                  <tr style={{ color: '#94a3b8', borderBottom: '1px solid var(--lab-border)', textAlign: 'left' }}>
                    <th style={{ padding: '4px 6px' }}>Control Lever</th>
                    <th style={{ padding: '4px 6px' }}>Exhaustive Optimal</th>
                    <th style={{ padding: '4px 6px' }}>QAOA Best</th>
                  </tr>
                </thead>
                <tbody>
                  {bioRes.optimal_exhaustive.recipe.map((r, i) => (
                    <tr key={r.lever} style={{ borderBottom: '1px solid rgba(148,163,184,0.08)' }}>
                      <td style={{ padding: '4px 6px', color: '#e2e8f0' }}>{r.lever}</td>
                      <td style={{ padding: '4px 6px', color: '#34d399' }}>{r.setting} ({r.bit})</td>
                      <td style={{ padding: '4px 6px', color: '#38bdf8' }}>{bioRes.qaoa_result.recipe[i]?.setting} ({bioRes.qaoa_result.recipe[i]?.bit})</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <BitstringBars histogram={bioRes.histogram} valueKey="objective" label="Top 8 Sampled Bioreactor Configurations" />

          <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <span style={{ fontSize: '0.64rem', color: 'var(--lab-text-secondary)', fontFamily: 'monospace' }}>{bioRes.formulas.join('  |  ')}</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button className="lab-toggle-btn" onClick={() => triggerDownload(`bioprocess_${bioRes.preset}.qasm`, bioRes.qasm_export)}>⬇ OpenQASM</button>
              <button
                className="lab-toggle-btn"
                onClick={() => {
                  const csv = ['bitstring,probability,yield,cost,objective', ...bioRes.histogram.map((h) => `${h.bitstring},${h.prob},${h.yield_val},${h.cost},${h.objective}`)].join('\n');
                  triggerDownload(`bioprocess_${bioRes.preset}_top8.csv`, csv, 'text/csv');
                }}
              >
                ⬇ CSV
              </button>
              <button className="lab-toggle-btn" onClick={() => triggerDownload(`bioprocess_${bioRes.preset}_report.json`, JSON.stringify(bioRes, null, 2), 'application/json')}>⬇ JSON</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
