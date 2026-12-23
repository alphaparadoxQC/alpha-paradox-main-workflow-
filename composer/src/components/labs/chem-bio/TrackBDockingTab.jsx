import React, { useState } from 'react';
import MetricKpiCard from '../common/MetricKpiCard';
import {
  runQmmmDockingInBrowser,
  runQmmmDockingLab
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

const EL_COLORS = { O: '#f43f5e', N: '#38bdf8', C: '#94a3b8', H: '#e2e8f0', S: '#facc15', F: '#34d399', CL: '#10b981', P: '#fb923c' };

function PocketProjectionSvg({ pocketCoords, topLigand }) {
  const w = 360;
  const h = 220;
  const all = [...(pocketCoords || []), ...(topLigand?.best_coords || [])];
  if (!all.length) return null;
  const pad = 28;
  const minX = Math.min(...all.map((p) => p.x)) - 0.8;
  const maxX = Math.max(...all.map((p) => p.x)) + 0.8;
  const minY = Math.min(...all.map((p) => p.y)) - 0.8;
  const maxY = Math.max(...all.map((p) => p.y)) + 0.8;
  const mx = (x) => pad + ((x - minX) / Math.max(1e-4, maxX - minX)) * (w - 2 * pad);
  const my = (y) => h - pad - ((y - minY) / Math.max(1e-4, maxY - minY)) * (h - 2 * pad);

  return (
    <div style={{ background: '#070709', border: '1px solid var(--lab-border)', borderRadius: '6px', padding: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.73rem', fontWeight: 600, color: '#38bdf8' }}>
          2D XY Pocket Pose Projection — {topLigand?.name || 'Top Ligand'}
        </span>
        <div style={{ fontSize: '0.62rem', display: 'flex', gap: '8px' }}>
          <span style={{ color: '#94a3b8' }}>○ Pocket Atom</span>
          <span style={{ color: '#34d399' }}>● Docked Ligand</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#0c0e13', borderRadius: '4px' }}>
        {(pocketCoords || []).map((a, i) => (
          <g key={`p-${i}`}>
            <circle cx={mx(a.x)} cy={my(a.y)} r="8" fill="none" stroke={EL_COLORS[a.element] || '#94a3b8'} strokeWidth="1.8" strokeDasharray="2 2" />
            <text x={mx(a.x)} y={my(a.y) - 11} fill="#94a3b8" fontSize="6.5" fontFamily="monospace" textAnchor="middle">
              {a.res || a.element}
            </text>
          </g>
        ))}
        {(topLigand?.best_coords || []).map((a, i) => (
          <g key={`l-${i}`}>
            <circle cx={mx(a.x)} cy={my(a.y)} r="6" fill={EL_COLORS[a.element] || '#34d399'} fillOpacity="0.9" stroke="#0c0e13" strokeWidth="1" />
            <text x={mx(a.x)} y={my(a.y) + 2.5} fill="#0c0e13" fontSize="6" fontWeight="700" textAnchor="middle">
              {a.element}
            </text>
          </g>
        ))}
        <text x={w / 2} y={h - 6} fill="#64748b" fontSize="7.5" textAnchor="middle">X (Å) — Rigid-Grid Centroid Search</text>
      </svg>
    </div>
  );
}

export default function TrackBDockingTab() {
  const [pocketPreset, setPocketPreset] = useState('serine_protease');
  const [dielectric, setDielectric] = useState(4.0);
  const [qmWeight, setQmWeight] = useState(1.0);
  const [customPdb, setCustomPdb] = useState('');
  const [customLig, setCustomLig] = useState('');
  const [customLigName, setCustomLigName] = useState('uploaded_ligand.xyz');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(() =>
    runQmmmDockingInBrowser({ pocket_preset: 'serine_protease', dielectric: 4.0, qm_weight: 1.0 })
  );

  const handlePdbFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setCustomPdb(await f.text());
  };

  const handleLigFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setCustomLigName(f.name);
    setCustomLig(await f.text());
  };

  const handleRun = async () => {
    setBusy(true);
    try {
      setRes(await runQmmmDockingLab({
        pocket_preset: pocketPreset,
        custom_pdb_text: customPdb || null,
        custom_ligand_text: customLig || null,
        custom_ligand_filename: customLigName,
        dielectric,
        qm_weight: qmWeight
      }));
    } finally {
      setBusy(false);
    }
  };

  const top = res.ranked_ligands?.[0];
  const isFallback = Boolean(res.browser_fallback);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            Pocket Preset:
            <select className="lab-select" value={pocketPreset} onChange={(e) => setPocketPreset(e.target.value)} style={{ marginLeft: '6px' }}>
              <option value="serine_protease">Serine Protease (Ser-His-Asp)</option>
              <option value="kinase_hinge">ATP Kinase Hinge (Glu-Asp-Lys)</option>
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            ε_r: <strong>{dielectric.toFixed(1)}</strong>
            <input type="range" min={1.5} max={12} step={0.5} value={dielectric} onChange={(e) => setDielectric(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px', verticalAlign: 'middle' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
            QM Pol Weight: <strong>{qmWeight.toFixed(1)}×</strong>
            <input type="range" min={0} max={2.5} step={0.1} value={qmWeight} onChange={(e) => setQmWeight(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px', verticalAlign: 'middle' }} />
          </label>
          <label className="lab-toggle-btn" style={{ cursor: 'pointer', fontSize: '0.68rem', padding: '4px 9px' }}>
            Upload .pdb
            <input type="file" accept=".pdb,.txt" onChange={handlePdbFile} style={{ display: 'none' }} />
          </label>
          <label className="lab-toggle-btn" style={{ cursor: 'pointer', fontSize: '0.68rem', padding: '4px 9px' }}>
            Upload Ligand (.xyz/.mol/.sdf)
            <input type="file" accept=".xyz,.mol,.sdf,.txt" onChange={handleLigFile} style={{ display: 'none' }} />
          </label>
          <button className="lab-btn-primary" onClick={handleRun} disabled={busy} style={{ padding: '6px 14px', fontSize: '0.74rem' }}>
            {busy ? 'Docking…' : 'Run QM/MM Docking'}
          </button>
        </div>
        <span
          style={{
            fontSize: '0.62rem', fontWeight: 700, padding: '2px 8px', borderRadius: '10px',
            background: isFallback ? 'rgba(245,158,11,0.16)' : 'rgba(16,185,129,0.16)',
            border: isFallback ? '1px solid rgba(245,158,11,0.45)' : '1px solid rgba(16,185,129,0.45)',
            color: isFallback ? '#fbbf24' : '#34d399'
          }}
        >
          {isFallback ? 'BROWSER FALLBACK (OFFLINE)' : res.execution_mode}
        </span>
      </div>

      {(customPdb || customLig) && (
        <div style={{ fontSize: '0.66rem', color: '#38bdf8', display: 'flex', gap: '12px', alignItems: 'center' }}>
          {customPdb && <span>Custom PDB loaded ({customPdb.split('\n').length} lines)</span>}
          {customLig && <span>Custom ligand loaded: {customLigName}</span>}
          <button className="lab-toggle-btn" style={{ fontSize: '0.62rem', padding: '2px 8px' }} onClick={() => { setCustomPdb(''); setCustomLig(''); }}>Clear Uploads</button>
        </div>
      )}

      <div className="lab-kpi-grid">
        <MetricKpiCard label="Top Docked Ligand" value={top?.name || '—'} subtext={res.pocket_label} highlight="emerald" />
        <MetricKpiCard label="Best ΔG_QM/MM" value={`${top?.dg_qmmm_kcal ?? 0} kcal/mol`} subtext={`MM: ${top?.dg_mm_kcal ?? 0} · Pol: ${top?.e_qm_pol_kcal ?? 0}`} highlight="cyan" />
        <MetricKpiCard label="Polar H-Bond Contacts" value={`${top?.hbonds ?? 0}`} subtext={`Min dist ${top?.min_dist_a ?? 0} Å`} highlight="emerald" />
        <MetricKpiCard label="Runtime" value={`${res.runtime_ms} ms`} subtext={`${res.ranked_ligands?.length || 0} ligands scored`} highlight="amber" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <PocketProjectionSvg pocketCoords={res.pocket_coords} topLigand={top} />
        <div className="lab-card" style={{ padding: '12px 14px', overflowX: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#f4f4f5' }}>QM/MM vs. Classical MM Binding Table (kcal/mol)</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button className="lab-toggle-btn" style={{ fontSize: '0.64rem', padding: '3px 8px' }} onClick={() => triggerDownload('qmmm_docking.qasm', res.qasm_export)}>⬇ OpenQASM</button>
              <button
                className="lab-toggle-btn"
                style={{ fontSize: '0.64rem', padding: '3px 8px' }}
                onClick={() => {
                  const csv = ['rank_qmmm,rank_mm,name,dg_mm_kcal,e_lj_kcal,e_elec_kcal,e_qm_pol_kcal,dg_qmmm_kcal,hbonds,min_dist_a', ...res.ranked_ligands.map((l) => `${l.rank_qmmm},${l.rank_mm},${l.name},${l.dg_mm_kcal},${l.e_lj_kcal},${l.e_elec_kcal},${l.e_qm_pol_kcal},${l.dg_qmmm_kcal},${l.hbonds},${l.min_dist_a}`)].join('\n');
                  triggerDownload('qmmm_docking_ranking.csv', csv, 'text/csv');
                }}
              >
                ⬇ CSV
              </button>
              <button className="lab-toggle-btn" style={{ fontSize: '0.64rem', padding: '3px 8px' }} onClick={() => triggerDownload('qmmm_docking_report.json', JSON.stringify(res, null, 2), 'application/json')}>⬇ JSON</button>
            </div>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.68rem', fontFamily: 'monospace' }}>
            <thead>
              <tr style={{ color: '#94a3b8', borderBottom: '1px solid var(--lab-border)', textAlign: 'left' }}>
                <th style={{ padding: '4px 6px' }}>Rank (Δ)</th>
                <th style={{ padding: '4px 6px' }}>Ligand</th>
                <th style={{ padding: '4px 6px' }}>E_MM</th>
                <th style={{ padding: '4px 6px' }}>ΔE_QM-pol</th>
                <th style={{ padding: '4px 6px' }}>ΔG_QM/MM</th>
                <th style={{ padding: '4px 6px' }}>H-Bonds</th>
              </tr>
            </thead>
            <tbody>
              {(res.ranked_ligands || []).map((l) => (
                <tr key={l.name} style={{ borderBottom: '1px solid rgba(148,163,184,0.08)' }}>
                  <td style={{ padding: '4px 6px', color: l.rank_shift > 0 ? '#34d399' : l.rank_shift < 0 ? '#f59e0b' : '#94a3b8' }}>
                    #{l.rank_qmmm} ({l.rank_shift >= 0 ? `+${l.rank_shift}` : l.rank_shift})
                  </td>
                  <td style={{ padding: '4px 6px', color: '#e2e8f0' }}>{l.name}</td>
                  <td style={{ padding: '4px 6px', color: '#fbbf24' }}>{l.dg_mm_kcal.toFixed(2)}</td>
                  <td style={{ padding: '4px 6px', color: '#38bdf8' }}>{l.e_qm_pol_kcal.toFixed(2)}</td>
                  <td style={{ padding: '4px 6px', color: '#34d399', fontWeight: 700 }}>{l.dg_qmmm_kcal.toFixed(2)}</td>
                  <td style={{ padding: '4px 6px' }}>{l.hbonds}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="lab-card" style={{ padding: '9px 14px', fontSize: '0.64rem', color: 'var(--lab-text-secondary)', fontFamily: 'monospace' }}>
        {res.formulas.join('  |  ')}
      </div>
    </div>
  );
}
