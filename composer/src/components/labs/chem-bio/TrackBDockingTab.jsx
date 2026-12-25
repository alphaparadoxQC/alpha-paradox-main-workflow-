import React, { useCallback, useEffect, useRef, useState } from 'react';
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

const EL_COLORS = { O: '#f43f5e', N: '#0284c7', C: '#64748b', H: '#94a3b8', S: '#ca8a04', F: '#059669', CL: '#0d9488', P: '#ea580c' };

function PocketProjectionSvg({ pocketCoords, selectedLigand, posesPerLigand }) {
  const w = 360;
  const h = 230;
  const all = [...(pocketCoords || []), ...(selectedLigand?.best_coords || [])];
  if (!all.length) return null;
  const pad = 28;
  const minX = Math.min(...all.map((p) => p.x)) - 0.9;
  const maxX = Math.max(...all.map((p) => p.x)) + 0.9;
  const minY = Math.min(...all.map((p) => p.y)) - 0.9;
  const maxY = Math.max(...all.map((p) => p.y)) + 0.9;
  const mx = (x) => pad + ((x - minX) / Math.max(1e-4, maxX - minX)) * (w - 2 * pad);
  const my = (y) => h - pad - ((y - minY) / Math.max(1e-4, maxY - minY)) * (h - 2 * pad);

  return (
    <div className="lab-card" style={{ padding: '10px 12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.73rem', fontWeight: 700, color: '#0369a1' }}>
          2D XY Docked Pose — {selectedLigand?.name || '—'}
          {selectedLigand?.is_uploaded && (
            <span style={{ marginLeft: '6px', fontSize: '0.6rem', padding: '1px 5px', borderRadius: '4px', background: '#dbeafe', color: '#1d4ed8', fontWeight: 700 }}>
              UPLOADED
            </span>
          )}
        </span>
        <div style={{ fontSize: '0.62rem', display: 'flex', gap: '8px', color: '#475569' }}>
          <span>○ Pocket ({pocketCoords?.length || 0})</span>
          <span style={{ color: '#047857' }}>● Ligand ({selectedLigand?.n_atoms || 0})</span>
          <span style={{ color: '#2563eb' }}>╌ H-Bond</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '4px' }}>
        {(selectedLigand?.hbond_pairs || []).map((hb, i) => (
          <g key={`hb-${i}`}>
            <line x1={mx(hb.px)} y1={my(hb.py)} x2={mx(hb.lx)} y2={my(hb.ly)} stroke="#2563eb" strokeWidth="1.2" strokeDasharray="3 2" opacity="0.8" />
            <text x={(mx(hb.px) + mx(hb.lx)) / 2} y={(my(hb.py) + my(hb.ly)) / 2 - 2} fill="#1d4ed8" fontSize="5.8" fontFamily="monospace" textAnchor="middle">
              {hb.dist_a}Å
            </text>
          </g>
        ))}
        {(pocketCoords || []).map((a, i) => (
          <g key={`p-${i}`}>
            <circle cx={mx(a.x)} cy={my(a.y)} r="7.5" fill="#ffffff" stroke={EL_COLORS[a.element] || '#64748b'} strokeWidth="1.7" strokeDasharray="2 2" />
            <text x={mx(a.x)} y={my(a.y) - 10} fill="#475569" fontSize="6" fontFamily="monospace" textAnchor="middle">
              {a.res || a.element}
            </text>
          </g>
        ))}
        {(selectedLigand?.best_coords || []).map((a, i) => (
          <g key={`l-${i}`}>
            <circle cx={mx(a.x)} cy={my(a.y)} r="6" fill={EL_COLORS[a.element] || '#059669'} fillOpacity="0.92" stroke="#ffffff" strokeWidth="1.1" />
            <text x={mx(a.x)} y={my(a.y) + 2.2} fill="#ffffff" fontSize="5.6" fontWeight="700" textAnchor="middle">
              {a.element}
            </text>
          </g>
        ))}
        <text x={w / 2} y={h - 6} fill="#64748b" fontSize="7" textAnchor="middle">
          X (Å) · 3D Rigid-Body Search ({posesPerLigand || 324} poses/ligand) · Offset ({(selectedLigand?.best_offset || [0, 0, 0]).join(', ')}) Å
        </text>
      </svg>
    </div>
  );
}

export default function TrackBDockingTab() {
  const [pocketPreset, setPocketPreset] = useState('serine_protease');
  const [dielectric, setDielectric] = useState(4.0);
  const [qmWeight, setQmWeight] = useState(1.0);
  const [customPdb, setCustomPdb] = useState('');
  const [customPdbName, setCustomPdbName] = useState('');
  const [customLig, setCustomLig] = useState('');
  const [customLigName, setCustomLigName] = useState('');
  const [selectedName, setSelectedName] = useState(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(() =>
    runQmmmDockingInBrowser({ pocket_preset: 'serine_protease', dielectric: 4.0, qm_weight: 1.0 })
  );
  const reqIdRef = useRef(0);
  const didMountRef = useRef(false);

  const executeDocking = useCallback(async (opts, focusUploaded = false) => {
    const id = ++reqIdRef.current;
    setBusy(true);
    try {
      const data = await runQmmmDockingLab({
        pocket_preset: opts.pocketPreset,
        custom_pdb_text: opts.customPdb || null,
        custom_ligand_text: opts.customLig || null,
        custom_ligand_filename: opts.customLigName || 'uploaded_ligand.xyz',
        dielectric: opts.dielectric,
        qm_weight: opts.qmWeight,
      });
      if (id !== reqIdRef.current || !data) return;
      setRes(data);
      if (focusUploaded && data.uploaded_ligand_names?.length) {
        setSelectedName(data.uploaded_ligand_names[0]);
      } else if (data.ranked_ligands?.length) {
        setSelectedName((prev) => (data.ranked_ligands.some((l) => l.name === prev) ? prev : data.ranked_ligands[0].name));
      }
    } finally {
      if (id === reqIdRef.current) setBusy(false);
    }
  }, []);

  // Auto-run against live FastAPI on mount and when preset/dielectric/qmWeight changes (debounced for sliders)
  useEffect(() => {
    const delay = didMountRef.current ? 180 : 0;
    didMountRef.current = true;
    const timer = setTimeout(() => {
      executeDocking({ pocketPreset, customPdb, customLig, customLigName, dielectric, qmWeight }, false);
    }, delay);
    return () => clearTimeout(timer);
  }, [pocketPreset, dielectric, qmWeight, customPdb, customLig, customLigName, executeDocking]);

  const handlePdbFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    setCustomPdbName(f.name);
    setCustomPdb(text);
    // Reset input value so re-uploading the same edited file still triggers onChange
    e.target.value = '';
  };

  const handleLigFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    setCustomLigName(f.name);
    setCustomLig(text);
    // Trigger immediate docking & auto-focus uploaded ligand pose
    executeDocking({ pocketPreset, customPdb, customLig: text, customLigName: f.name, dielectric, qmWeight }, true);
    e.target.value = '';
  };

  const handleRun = () => {
    executeDocking({ pocketPreset, customPdb, customLig, customLigName, dielectric, qmWeight }, false);
  };

  const top = res.ranked_ligands?.[0];
  const selected = res.ranked_ligands?.find((l) => l.name === selectedName) || top;
  const isFallback = Boolean(res.browser_fallback);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div
        className="lab-card"
        style={{
          padding: '10px 14px',
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px 12px',
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', flex: '1 1 auto' }}>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
            <span>Pocket Preset:</span>
            <select className="lab-select" value={pocketPreset} onChange={(e) => setPocketPreset(e.target.value)} style={{ height: '30px' }}>
              <option value="serine_protease">Serine Protease (Ser-His-Asp)</option>
              <option value="kinase_hinge">ATP Kinase Hinge (Glu-Asp-Lys)</option>
            </select>
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
            <span>ε_r: <strong>{dielectric.toFixed(1)}</strong></span>
            <input type="range" min={1.5} max={12} step={0.5} value={dielectric} onChange={(e) => setDielectric(Number(e.target.value))} style={{ width: '68px' }} />
          </label>
          <label style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
            <span>QM Pol Weight: <strong>{qmWeight.toFixed(1)}×</strong></span>
            <input type="range" min={0} max={2.5} step={0.1} value={qmWeight} onChange={(e) => setQmWeight(Number(e.target.value))} style={{ width: '68px' }} />
          </label>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', flexShrink: 0 }}>
          <label className="lab-toggle-btn" style={{ cursor: 'pointer', fontSize: '0.7rem', height: '30px', padding: '0 10px', display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap', flexShrink: 0 }}>
            Upload .pdb
            <input type="file" accept=".pdb,.txt" onChange={handlePdbFile} style={{ display: 'none' }} />
          </label>
          <label className="lab-toggle-btn" style={{ cursor: 'pointer', fontSize: '0.7rem', height: '30px', padding: '0 10px', display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap', flexShrink: 0 }}>
            Upload Ligand (.xyz/.mol/.sdf)
            <input type="file" accept=".xyz,.mol,.sdf,.pdb,.txt" onChange={handleLigFile} style={{ display: 'none' }} />
          </label>
          <button className="lab-btn-primary" onClick={handleRun} disabled={busy} style={{ height: '30px', padding: '0 14px', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap', flexShrink: 0 }}>
            {busy ? 'Docking…' : 'Run QM/MM Docking'}
          </button>
          <span
            style={{
              fontSize: '0.62rem', fontWeight: 700, padding: '3px 9px', borderRadius: '999px',
              whiteSpace: 'nowrap', flexShrink: 0,
              background: isFallback ? 'rgba(245,158,11,0.16)' : 'rgba(16,185,129,0.16)',
              border: isFallback ? '1px solid rgba(245,158,11,0.45)' : '1px solid rgba(16,185,129,0.45)',
              color: isFallback ? '#b45309' : '#047857'
            }}
          >
            {isFallback ? 'BROWSER FALLBACK (OFFLINE)' : 'CLASSICAL QM/MM PROXY (PySCF dipole + MM)'}
          </span>
        </div>
      </div>

      {(customPdb || customLig) && (
        <div style={{ fontSize: '0.68rem', color: '#0369a1', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', padding: '4px 10px', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '5px' }}>
          {customPdb && (
            <span>
              <strong>PDB:</strong> {customPdbName || 'pocket.pdb'} ({res.used_custom_pdb ? `${res.n_pocket_atoms || res.pocket_coords?.length || 0} pocket atoms active` : 'not active'})
            </span>
          )}
          {customLig && (
            <span>
              <strong>Ligand:</strong> {customLigName || 'ligand'} ({res.used_custom_ligand ? `docked: ${(res.uploaded_ligand_names || []).join(', ')}` : 'not active'})
            </span>
          )}
          <button
            className="lab-toggle-btn"
            style={{ fontSize: '0.62rem', padding: '2px 8px', marginLeft: 'auto' }}
            onClick={() => { setCustomPdb(''); setCustomPdbName(''); setCustomLig(''); setCustomLigName(''); setSelectedName(null); }}
          >
            Clear Uploads
          </button>
        </div>
      )}

      {Boolean(res.parse_warnings?.length) && (
        <div style={{ fontSize: '0.7rem', color: '#991b1b', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '5px', padding: '6px 10px', lineHeight: 1.4 }}>
          {res.parse_warnings.map((w, i) => (
            <div key={i}><strong>Upload warning:</strong> {w}</div>
          ))}
        </div>
      )}

      <div className="lab-kpi-grid">
        <MetricKpiCard label="Inspected / Top Ligand" value={selected?.name || '—'} subtext={res.pocket_label} highlight="emerald" />
        <MetricKpiCard label="ΔG_QM/MM" value={`${selected?.dg_qmmm_kcal ?? 0} kcal/mol`} subtext={`MM: ${selected?.dg_mm_kcal ?? 0} · Pol: ${selected?.e_qm_pol_kcal ?? 0}`} highlight="cyan" />
        <MetricKpiCard label="Polar H-Bond Contacts" value={`${selected?.hbonds ?? 0}`} subtext={`Min dist ${selected?.min_dist_a ?? 0} Å · Rank #${selected?.rank_qmmm ?? 1}`} highlight="emerald" />
        <MetricKpiCard label="Runtime" value={`${res.runtime_ms} ms`} subtext={`${res.ranked_ligands?.length || 0} ligands · ${res.poses_per_ligand || 324} poses ea.`} highlight="amber" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <PocketProjectionSvg pocketCoords={res.pocket_coords} selectedLigand={selected} posesPerLigand={res.poses_per_ligand} />
        <div className="lab-card" style={{ padding: '12px 14px', overflowX: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#0f172a' }}>QM/MM vs. Classical MM Binding Table (click row to inspect pose)</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                className="lab-toggle-btn"
                style={{ fontSize: '0.64rem', padding: '3px 8px' }}
                title="Docking uses classical LJ+Coulomb + PySCF dipole polarization; exported QASM is a pedagogical stub not used to compute ΔG"
                onClick={() => triggerDownload('qmmm_docking.qasm', res.qasm_export)}
              >
                ⬇ QPE Template (stub — not used to compute ΔG)
              </button>
              <button
                className="lab-toggle-btn"
                style={{ fontSize: '0.64rem', padding: '3px 8px' }}
                onClick={() => {
                  const csv = ['rank_qmmm,rank_mm,name,is_uploaded,n_atoms,dg_mm_kcal,e_lj_kcal,e_elec_kcal,e_hbond_kcal,e_qm_pol_kcal,dg_qmmm_kcal,hbonds,min_dist_a', ...res.ranked_ligands.map((l) => `${l.rank_qmmm},${l.rank_mm},${l.name},${l.is_uploaded ? 1 : 0},${l.n_atoms},${l.dg_mm_kcal},${l.e_lj_kcal},${l.e_elec_kcal},${l.e_hbond_kcal ?? 0},${l.e_qm_pol_kcal},${l.dg_qmmm_kcal},${l.hbonds},${l.min_dist_a}`)].join('\n');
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
              <tr style={{ color: '#475569', borderBottom: '1px solid #cbd5e1', textAlign: 'left' }}>
                <th style={{ padding: '4px 6px' }}>Rank (Δ)</th>
                <th style={{ padding: '4px 6px' }}>Ligand</th>
                <th style={{ padding: '4px 6px' }}>E_MM</th>
                <th style={{ padding: '4px 6px' }}>ΔE_QM-pol</th>
                <th style={{ padding: '4px 6px' }}>ΔG_QM/MM</th>
                <th style={{ padding: '4px 6px' }}>H-Bonds</th>
              </tr>
            </thead>
            <tbody>
              {(res.ranked_ligands || []).map((l) => {
                const isSel = selected?.name === l.name;
                return (
                  <tr
                    key={l.name}
                    onClick={() => setSelectedName(l.name)}
                    style={{
                      cursor: 'pointer',
                      borderBottom: '1px solid #e2e8f0',
                      background: isSel ? '#eff6ff' : l.is_uploaded ? '#f0fdf4' : 'transparent',
                    }}
                  >
                    <td style={{ padding: '5px 6px', color: l.rank_shift > 0 ? '#047857' : l.rank_shift < 0 ? '#b45309' : '#475569', fontWeight: isSel ? 700 : 400 }}>
                      #{l.rank_qmmm} ({l.rank_shift >= 0 ? `+${l.rank_shift}` : l.rank_shift})
                    </td>
                    <td style={{ padding: '5px 6px', color: '#0f172a', fontWeight: l.is_uploaded || isSel ? 700 : 500 }}>
                      {l.name}
                      {l.is_uploaded && (
                        <span style={{ marginLeft: '5px', fontSize: '0.56rem', padding: '1px 4px', borderRadius: '3px', background: '#dcfce7', color: '#166534' }}>
                          NEW
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '5px 6px', color: '#b45309' }}>{l.dg_mm_kcal.toFixed(2)}</td>
                    <td style={{ padding: '5px 6px', color: '#0369a1' }}>{l.e_qm_pol_kcal.toFixed(2)}</td>
                    <td style={{ padding: '5px 6px', color: '#047857', fontWeight: 700 }}>{l.dg_qmmm_kcal.toFixed(2)}</td>
                    <td style={{ padding: '5px 6px', color: '#334155' }}>{l.hbonds}</td>
                  </tr>
                );
              })}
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
