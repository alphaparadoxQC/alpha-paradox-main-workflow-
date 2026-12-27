import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  runBioJobApi,
  runQDockOptInBrowser,
  runQDockOptLab,
  runVinaDockingLab,
} from '../../../quantum-engine/labs/chem-flagship-engine';
import PDB_PRESETS from '../../../quantum-engine/labs/chem-pdb-presets.json';
import {
  CfCard,
  CfLineChart,
  CfQuboProblemInspector,
  ChemProvenanceBanner,
} from './ChemFlagshipPrimitives';
import BioEntityJobBuilder from './BioEntityJobBuilder';
import Mol3DViewer from './Mol3DViewer';
import { downloadCsv, downloadText, openQasmInComposer } from './chemFlagshipUtils';

const DOCKING_EXAMPLES = [
  {
    title: 'NSAID & Analgesic Panel (3 Custom Ligands)',
    summary: 'Naproxen, Diclofenac & Celecoxib — live RDKit Ro5/PAINS + QUBO',
    entities: [
      { type: 'ligand', copies: 1, label: 'Naproxen', value: 'COc1ccc2cc(C(C)C(=O)O)ccc2c1' },
      { type: 'ligand', copies: 1, label: 'Diclofenac', value: 'O=C(O)Cc1ccccc1Nc1c(Cl)cccc1Cl' },
      { type: 'ligand', copies: 1, label: 'Celecoxib', value: 'Cc1ccc(-c2cc(C(F)(F)F)nn2-c2ccc(S(N)(=O)=O)cc2)cc1' },
    ],
  },
  {
    title: 'PAINS Decoy Stress Test',
    summary: 'Curcumin + Quercetin + Warfarin (RDKit FilterCatalog live test)',
    entities: [
      { type: 'ligand', copies: 1, label: 'Curcumin', value: 'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O' },
      { type: 'ligand', copies: 1, label: 'Quercetin', value: 'O=c1c(O)c(-c2ccc(O)c(O)c2)oc2cc(O)cc(O)c12' },
      { type: 'ligand', copies: 1, label: 'Warfarin', value: 'CC(=O)CC(c1ccccc1)c1c(O)c2ccccc2oc1=O' },
    ],
  },
];

function drawDashedCylinder(viewer, a, b, color, radius = 0.06, segs = 5) {
  for (let i = 0; i < segs; i++) {
    const t0 = (i * 2) / (segs * 2 - 1);
    const t1 = (i * 2 + 1) / (segs * 2 - 1);
    viewer.addCylinder({
      start: { x: a[0] + (b[0] - a[0]) * t0, y: a[1] + (b[1] - a[1]) * t0, z: a[2] + (b[2] - a[2]) * t0 },
      end: { x: a[0] + (b[0] - a[0]) * t1, y: a[1] + (b[1] - a[1]) * t1, z: a[2] + (b[2] - a[2]) * t1 },
      radius,
      color,
      fromCap: 1,
      toCap: 1,
    });
  }
}

export default function DockingQDockOptTab() {
  const navigate = useNavigate();
  const [dockingSystem, setDockingSystem] = useState('DP_12QB_5F4L');
  const [viewerMode, setViewerMode] = useState('pocket');
  const [poseMode, setPoseMode] = useState('exact');
  const [showSurface, setShowSurface] = useState(true);
  const [flexEps, setFlexEps] = useState(true);
  const [useDc, setUseDc] = useState(false);
  const [pLayers, setPLayers] = useState(2);
  const [selectK, setSelectK] = useState(2);
  const [keepPains, setKeepPains] = useState(false);
  const [alphaAff, setAlphaAff] = useState(1.0);
  const [lamDrug, setLamDrug] = useState(0.6);
  const [lamDiv, setLamDiv] = useState(0.45);
  const [lamCard, setLamCard] = useState(2.8);
  const [shots, setShots] = useState(0);
  const [seed, setSeed] = useState(42);
  const [busy, setBusy] = useState(false);
  const [vinaBusy, setVinaBusy] = useState(false);
  const [vinaRes, setVinaRes] = useState(null);
  const [vinaSmiles, setVinaSmiles] = useState('CC(=O)Oc1ccccc1C(=O)O');
  const [receptorPdbqt, setReceptorPdbqt] = useState('');
  const [useBundled1hsg, setUseBundled1hsg] = useState(true);
  const [activeCustomTitle, setActiveCustomTitle] = useState(null);
  const [activeCustomEntities, setActiveCustomEntities] = useState(null);
  const [res, setRes] = useState(() =>
    runQDockOptInBrowser({ docking_system: 'DP_12QB_5F4L', use_flexible_epsilon: true, use_dc_terms: false, p_layers: 2, select_k: 2, keep_pains: false })
  );
  const didSyncRef = useRef(false);
  const autoTimerRef = useRef(null);

  const execute = useCallback(async (opts) => {
    setBusy(true);
    try {
      setRes(await runQDockOptLab(opts));
    } finally {
      setBusy(false);
    }
  }, []);

  const handleRunVina = useCallback(async () => {
    setVinaBusy(true);
    try {
      setVinaRes(await runVinaDockingLab({
        ligand_smiles: vinaSmiles,
        receptor_pdbqt: receptorPdbqt || null,
        use_bundled_1hsg: useBundled1hsg,
      }));
    } finally {
      setVinaBusy(false);
    }
  }, [vinaSmiles, receptorPdbqt, useBundled1hsg]);

  const rerunActive = useCallback(async (override = {}) => {
    const p = {
      p_layers: override.pLayers ?? pLayers,
      shots: override.shots ?? shots,
      select_k: override.selectK ?? selectK,
      alpha_affinity: override.alphaAff ?? alphaAff,
      lambda_drug: override.lamDrug ?? lamDrug,
      lambda_div: override.lamDiv ?? lamDiv,
      lambda_card: override.lamCard ?? lamCard,
      seed: override.seed ?? seed,
    };
    if (activeCustomEntities && activeCustomEntities.length) {
      setBusy(true);
      try {
        const rec = await runBioJobApi({
          title: activeCustomTitle || 'Custom Docking Job',
          module: 'docking_qdockopt',
          entities: activeCustomEntities,
          params: p,
        });
        if (rec?.result) setRes(rec.result);
      } finally {
        setBusy(false);
      }
      return;
    }
    execute({
      docking_system: override.dockingSystem ?? dockingSystem,
      use_flexible_epsilon: override.flexEps ?? flexEps,
      use_dc_terms: override.useDc ?? useDc,
      keep_pains: override.keepPains ?? keepPains,
      ...p,
    });
  }, [activeCustomEntities, activeCustomTitle, alphaAff, dockingSystem, execute, flexEps, keepPains, lamCard, lamDiv, lamDrug, pLayers, seed, selectK, shots, useDc]);

  // Debounced live sync so moving QUBO sliders immediately updates QUBO Graph & Solution Occurrences
  useEffect(() => {
    if (!didSyncRef.current) return undefined;
    if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
    autoTimerRef.current = setTimeout(() => {
      rerunActive();
    }, 320);
    return () => { if (autoTimerRef.current) clearTimeout(autoTimerRef.current); };
  }, [selectK, alphaAff, lamDrug, lamDiv, lamCard, pLayers, shots, seed, rerunActive]);

  useEffect(() => {
    if (didSyncRef.current) return;
    didSyncRef.current = true;
    execute({ docking_system: 'DP_12QB_5F4L', use_flexible_epsilon: true, use_dc_terms: false, p_layers: 2, select_k: 2, keep_pains: false, alpha_affinity: 1.0, lambda_drug: 0.6, lambda_div: 0.45, lambda_card: 2.8, shots: 0, seed: 42 });
  }, [execute]);

  const selectedSet = new Set(res.comparison?.[0]?.selected || []);
  const selectedRo5Fails = (res.screening_table || []).filter((l) => selectedSet.has(l.name) && !l.lipinski_pass).length;
  const shownContacts = poseMode === 'qaoa' ? (res.docking_big?.qaoa_contacts || res.docking_big?.contacts || []) : (res.docking_big?.exact_contacts || res.docking_big?.contacts || []);

  const renderScene = useCallback((viewer, $3Dmol, setHover, isDarkBg) => {
    const lblBg = isDarkBg ? 'rgba(8,12,20,0.88)' : 'rgba(255,255,255,0.92)';
    const ligPalette = {
      prop: 'elem',
      map: {
        C: isDarkBg ? '#22d3ee' : '#1d4ed8',
        N: isDarkBg ? '#0284c7' : '#0369a1',
        O: isDarkBg ? '#f87171' : '#dc2626',
        S: '#d97706',
        H: isDarkBg ? '#e2e8f0' : '#94a3b8',
      },
    };
    if (res.custom_job && (res.custom_receptor_pdb || res.custom_ligand_pdb)) {
      let ligModel = null;
      if (res.custom_receptor_pdb) {
        const rm = viewer.addModel(res.custom_receptor_pdb, 'pdb');
        rm.setStyle({}, { cartoon: { color: isDarkBg ? '#64748b' : '#94a3b8', opacity: 0.65 } });
        if (showSurface) {
          viewer.addSurface($3Dmol.SurfaceType.SES, { opacity: 0.34, color: isDarkBg ? '#475569' : '#cbd5e1' }, { model: rm });
        }
      }
      if (res.custom_ligand_pdb) {
        ligModel = viewer.addModel(res.custom_ligand_pdb, 'pdb');
        ligModel.setStyle({}, { stick: { radius: 0.24, colorscheme: ligPalette }, sphere: { scale: 0.30, colorscheme: ligPalette } });
        ligModel.setHoverable({}, true, (atom) => {
          if (!atom) return;
          setHover(`${res.custom_ligand_name || 'Custom Ligand'} · ${atom.elem} (${atom.atom})`);
        }, () => setHover(''));
      }
      if (ligModel) {
        viewer.zoomTo({ model: ligModel });
        viewer.zoom(res.custom_receptor_pdb ? 0.55 : 0.85);
      } else {
        viewer.zoomTo();
      }
      viewer.rotate(14, 'x');
      viewer.rotate(-20, 'y');
      return;
    }

    if (viewerMode === 'pocket') {
      const hsg = PDB_PRESETS['1HSG'];
      const model = viewer.addModel(hsg.pdb, 'pdb');

      viewer.setStyle({ not: { resn: 'MK1' } }, {
        cartoon: { color: isDarkBg ? '#64748b' : '#94a3b8', opacity: isDarkBg ? 0.5 : 0.62 },
      });

      viewer.setStyle(
        { within: { distance: 4.5, sel: { resn: 'MK1' } }, not: { resn: 'MK1' } },
        {
          cartoon: { color: isDarkBg ? '#94a3b8' : '#64748b', opacity: 0.6 },
          stick: { radius: 0.13, color: isDarkBg ? '#94a3b8' : '#64748b' },
        }
      );

      viewer.setStyle(
        { resn: 'MK1' },
        {
          stick: { radius: 0.24, colorscheme: ligPalette },
          sphere: { scale: 0.30, colorscheme: ligPalette },
        }
      );

      if (showSurface) {
        viewer.addSurface(
          $3Dmol.SurfaceType.SES,
          { opacity: isDarkBg ? 0.42 : 0.38, color: isDarkBg ? '#475569' : '#cbd5e1' },
          { within: { distance: 6.2, sel: { resn: 'MK1' } }, not: { resn: 'MK1' } }
        );
      }

      (hsg.hbonds || []).forEach((hb, idx) => {
        drawDashedCylinder(viewer, hb.a, hb.b, isDarkBg ? '#10b981' : '#059669', 0.055, 5);
        viewer.addLabel(`${hb.dist_a.toFixed(2)} Å`, {
          position: {
            x: (hb.a[0] + hb.b[0]) / 2 + (idx % 2 === 0 ? 0.35 : -0.45),
            y: (hb.a[1] + hb.b[1]) / 2 + (idx % 2 === 0 ? 0.42 : -0.48),
            z: (hb.a[2] + hb.b[2]) / 2,
          },
          fontSize: 9.5,
          fontColor: isDarkBg ? '#34d399' : '#047857',
          backgroundColor: lblBg,
          backgroundOpacity: 0.9,
          borderColor: isDarkBg ? 'rgba(16,185,129,0.45)' : '#a7f3d0',
          borderThickness: 0.7,
          inFront: true,
        });
      });

      model.setHoverable({}, true, (atom) => {
        if (!atom) return;
        const kind = atom.resn === 'MK1' ? 'Ligand (Indinavir)' : 'Pocket Receptor';
        setHover(`${kind} · ${atom.resn} ${atom.resi}${atom.chain} : ${atom.atom}`);
      }, () => setHover(''));

      viewer.zoomTo({ resn: 'MK1' });
      viewer.zoom(0.68);
      viewer.rotate(12, 'x');
      viewer.rotate(-18, 'y');
      return;
    }

    const db = res.docking_big || {};
    const pPts = db.pocket_points || [];
    const lPts = db.ligand_points || [];
    const contacts = poseMode === 'qaoa' ? (db.qaoa_contacts || db.contacts || []) : (db.exact_contacts || db.contacts || []);

    for (let i = 0; i < pPts.length - 1; i++) {
      viewer.addCylinder({
        start: { x: pPts[i].coords[0], y: pPts[i].coords[1], z: pPts[i].coords[2] },
        end: { x: pPts[i + 1].coords[0], y: pPts[i + 1].coords[1], z: pPts[i + 1].coords[2] },
        radius: 0.10,
        color: isDarkBg ? '#475569' : '#64748b',
        fromCap: 1,
        toCap: 1,
      });
    }
    for (let i = 0; i < lPts.length; i++) {
      for (let j = i + 1; j < lPts.length; j++) {
        viewer.addCylinder({
          start: { x: lPts[i].coords[0], y: lPts[i].coords[1], z: lPts[i].coords[2] },
          end: { x: lPts[j].coords[0], y: lPts[j].coords[1], z: lPts[j].coords[2] },
          radius: 0.14,
          color: isDarkBg ? '#0284c7' : '#1d4ed8',
          fromCap: 1,
          toCap: 1,
        });
      }
    }
    contacts.forEach((c) => {
      const a = lPts[c.lig_idx]?.coords;
      const b = pPts[c.prot_idx]?.coords;
      if (!a || !b) return;
      const col = c.kind === 'H-Bond' ? (isDarkBg ? '#10b981' : '#059669') : '#d97706';
      drawDashedCylinder(viewer, a, b, col, 0.075, 5);
      viewer.addLabel(`${c.dist_a} Å`, {
        position: { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 + 0.35, z: (a[2] + b[2]) / 2 },
        fontSize: 10,
        fontColor: c.kind === 'H-Bond' ? (isDarkBg ? '#34d399' : '#047857') : '#b45309',
        backgroundColor: lblBg,
        backgroundOpacity: 0.9,
        inFront: true,
      });
    });
    pPts.forEach((p) => {
      viewer.addSphere({ center: { x: p.coords[0], y: p.coords[1], z: p.coords[2] }, radius: 0.56, color: '#94a3b8' });
      viewer.addLabel(p.label, { position: { x: p.coords[0], y: p.coords[1] + 0.8, z: p.coords[2] }, fontSize: 11, fontColor: isDarkBg ? '#e2e8f0' : '#0f172a', backgroundColor: lblBg, inFront: true });
    });
    lPts.forEach((l) => {
      viewer.addSphere({ center: { x: l.coords[0], y: l.coords[1], z: l.coords[2] }, radius: 0.62, color: isDarkBg ? '#22d3ee' : '#1d4ed8' });
      viewer.addLabel(l.label, { position: { x: l.coords[0], y: l.coords[1] + 0.85, z: l.coords[2] }, fontSize: 11, fontColor: isDarkBg ? '#67e8f9' : '#1d4ed8', backgroundColor: lblBg, inFront: true });
    });
    setHover(`BIG ${db.pdb_id} · ${poseMode.toUpperCase()} (${contacts.length} contacts)`);
    viewer.zoomTo();
    viewer.rotate(20, 'x');
    viewer.rotate(-25, 'y');
  }, [viewerMode, showSurface, res.docking_big, poseMode, res.custom_job, res.custom_receptor_pdb, res.custom_ligand_pdb, res.custom_ligand_name]);

  return (
    <div className="chem-flagship-root">
      <ChemProvenanceBanner
        title={`Protein–Ligand Docking & QDockOpt Screening · ${res.docking_big?.system_name}`}
        executionMode={res.execution_mode}
        solverType={res.solver_type}
        datasetBadge={vinaRes?.live_vina ? vinaRes.dataset_badge : res.dataset_badge}
        seed={res.seed}
        runtimeMs={res.runtime_ms}
        fallback={res.browser_fallback}
      />

      <div className="cf-grid">
        <aside className="cf-sidebar">
          <div className="cf-sec-hd"><span>BIG Docking System</span></div>
          <div className="cf-field">
            <div className="cf-label"><span>Docking BIG System (PDB)</span></div>
            <select
              className="cf-select"
              value={dockingSystem}
              onChange={(e) => {
                const next = e.target.value;
                setDockingSystem(next);
                execute({ docking_system: next, use_flexible_epsilon: flexEps, use_dc_terms: useDc, p_layers: pLayers, shots, select_k: selectK, keep_pains: keepPains, alpha_affinity: alphaAff, lambda_drug: lamDrug, lambda_div: lamDiv, lambda_card: lamCard, seed });
              }}
            >
              <option value="DP_6QB_8SKH">6Q · PDB 8SKH (ha1/hp2)</option>
              <option value="DP_8QB_3HAC">8Q · PDB 3HAC (hd1/ar2)</option>
              <option value="DP_12QB_5F4L">12Q · PDB 5F4L (Full 12Q)</option>
            </select>
          </div>
          <label className="cf-check">
            <input type="checkbox" checked={showSurface} onChange={(e) => setShowSurface(e.target.checked)} />
            Translucent Pocket Surface (SES)
          </label>
          <label className="cf-check">
            <input type="checkbox" checked={flexEps} onChange={(e) => setFlexEps(e.target.checked)} />
            Flexible H-Bond Epsilon (e_s)
          </label>
          <label className="cf-check">
            <input type="checkbox" checked={useDc} onChange={(e) => setUseDc(e.target.checked)} />
            DC-QAOA Counter-Diabatic RY
          </label>

          <hr className="cf-hr" />
          <div className="cf-sec-hd"><span>QDockOpt Shortlist QUBO</span></div>
          <div className="cf-field">
            <div className="cf-label"><span>Shortlist Budget K</span><span>{selectK} ligands</span></div>
            <input type="range" min={1} max={4} step={1} className="cf-range" value={selectK} onChange={(e) => setSelectK(Number(e.target.value))} />
          </div>
          <label className="cf-check">
            <input
              type="checkbox"
              checked={keepPains}
              onChange={(e) => {
                const next = e.target.checked;
                setKeepPains(next);
                execute({ docking_system: dockingSystem, use_flexible_epsilon: flexEps, use_dc_terms: useDc, p_layers: pLayers, shots, select_k: selectK, keep_pains: next, alpha_affinity: alphaAff, lambda_drug: lamDrug, lambda_div: lamDiv, lambda_card: lamCard, seed });
              }}
            />
            Keep PAINS-flagged decoys in QUBO
          </label>
          <div className="cf-field">
            <div className="cf-label"><span>Affinity Weight (α)</span><span>{alphaAff.toFixed(2)}</span></div>
            <input type="range" min={0.2} max={2.5} step={0.1} className="cf-range" value={alphaAff} onChange={(e) => setAlphaAff(Number(e.target.value))} />
          </div>
          <div className="cf-field">
            <div className="cf-label"><span>Lipinski Penalty (λ_drug)</span><span>{lamDrug.toFixed(2)}</span></div>
            <input type="range" min={0} max={2.5} step={0.1} className="cf-range" value={lamDrug} onChange={(e) => setLamDrug(Number(e.target.value))} />
          </div>
          <div className="cf-field">
            <div className="cf-label"><span>Diversity Penalty (λ_div)</span><span>{lamDiv.toFixed(2)}</span></div>
            <input type="range" min={0} max={2.0} step={0.05} className="cf-range" value={lamDiv} onChange={(e) => setLamDiv(Number(e.target.value))} />
          </div>
          <div className="cf-field">
            <div className="cf-label"><span>Cardinality Penalty (λ_card)</span><span>{lamCard.toFixed(1)}</span></div>
            <input type="range" min={1.0} max={6.0} step={0.2} className="cf-range" value={lamCard} onChange={(e) => setLamCard(Number(e.target.value))} />
          </div>
          <div className="cf-field">
            <div className="cf-label"><span>QAOA Depth (p)</span><span>p = {pLayers}</span></div>
            <input type="range" min={1} max={4} step={1} className="cf-range" value={pLayers} onChange={(e) => setPLayers(Number(e.target.value))} />
          </div>
          <div className="cf-field">
            <div className="cf-label"><span>Sampling</span></div>
            <select className="cf-select" value={shots} onChange={(e) => setShots(Number(e.target.value))}>
              <option value={0}>Statevector (noiseless)</option>
              <option value={1024}>Shot-based (1024 shots)</option>
              <option value={4096}>Shot-based (4096 shots)</option>
            </select>
          </div>
          <div className="cf-field">
            <div className="cf-label"><span>Seed</span></div>
            <input type="number" className="cf-input" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} />
          </div>

          <button
            type="button"
            className="cf-btn primary"
            disabled={busy}
            onClick={() => rerunActive()}
          >
            {busy ? 'Solving BIG & QUBO…' : (activeCustomEntities ? 'Re-Run Custom QUBO' : 'Run Docking + QDockOpt')}
          </button>

          <div style={{ display: 'flex', gap: '6px' }}>
            <button type="button" className="cf-btn xs" style={{ flex: 1 }} onClick={() => openQasmInComposer(res.qasm_export, `QDockOpt_K${res.select_k}`, navigate)}>
              OpenQASM → Composer
            </button>
            <button type="button" className="cf-btn xs" onClick={() => downloadText('qdockopt_report.json', JSON.stringify(res, null, 2), 'application/json')}>
              JSON
            </button>
          </div>

          <hr className="cf-hr" />

          <div className="cf-field">
            <div className="cf-sec-hd" style={{ paddingTop: 0 }}>
              <span>Live AutoDock Vina</span>
              <span className={`cf-pill ${res.live_vina ? 'live' : 'fallback'}`}>{res.live_vina ? 'READY' : 'REF ONLY'}</span>
            </div>
            <input
              className="cf-input"
              style={{ fontFamily: 'monospace', fontSize: '10px' }}
              value={vinaSmiles}
              placeholder="Ligand SMILES..."
              onChange={(e) => setVinaSmiles(e.target.value)}
            />
            <label className="cf-btn xs" style={{ width: '100%', marginTop: '2px' }}>
              {receptorPdbqt ? 'Receptor PDBQT loaded' : 'Upload Receptor (.pdbqt)'}
              <input
                type="file"
                accept=".pdbqt,.txt"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  f.text().then(setReceptorPdbqt).catch(() => {});
                }}
              />
            </label>
            <label className="cf-check" style={{ fontSize: '10px', marginTop: '2px' }}>
              <input type="checkbox" checked={useBundled1hsg} onChange={(e) => setUseBundled1hsg(e.target.checked)} />
              Dock vs. 1HSG pocket (if no .pdbqt)
            </label>
            <button type="button" className="cf-btn xs" disabled={vinaBusy} onClick={handleRunVina}>
              {vinaBusy ? 'Docking with Vina…' : 'Run AutoDock Vina'}
            </button>
            {vinaRes && (
              <div className={`cf-job-box ${vinaRes.status === 'complete' ? 'complete' : (vinaRes.status === 'awaiting_receptor' ? 'running' : 'failed')}`}>
                <div style={{ fontWeight: 700, color: vinaRes.status === 'complete' ? '#047857' : (vinaRes.status === 'awaiting_receptor' ? '#1d4ed8' : '#b91c1c') }}>
                  {vinaRes.status === 'complete'
                    ? `LIVE VINA · ${vinaRes.ligand_name}`
                    : (vinaRes.status === 'awaiting_receptor' ? `RDKIT OK · ${vinaRes.ligand_name}` : (vinaRes.status === 'error' ? 'INVALID SMILES / ERROR' : vinaRes.status?.toUpperCase()))}
                </div>
                {vinaRes.mw && (
                  <div style={{ fontSize: '9.5px', fontFamily: 'monospace' }}>
                    {vinaRes.formula ? `${vinaRes.formula} · ` : ''}MW {vinaRes.mw} · LogP {vinaRes.logp ?? '—'}
                    {vinaRes.pains_alert ? ` · ${vinaRes.pains_alert}` : ' · Clean'}
                  </div>
                )}
                {vinaRes.best_affinity_kcal !== null && vinaRes.best_affinity_kcal !== undefined && (
                  <div>Best Affinity: <strong>{vinaRes.best_affinity_kcal} kcal/mol</strong> ({vinaRes.poses?.length || 1} pose{(vinaRes.poses?.length || 1) === 1 ? '' : 's'})</div>
                )}
                <div style={{ color: '#475569', fontSize: '9.5px' }}>{vinaRes.notes}</div>
              </div>
            )}
          </div>
        </aside>

        <div className="cf-canvas">
          <BioEntityJobBuilder
            module="docking_qdockopt"
            titleDefault="Custom Docking & QDockOpt Job"
            examples={DOCKING_EXAMPLES}
            solverParams={{ p_layers: pLayers, select_k: selectK, alpha_affinity: alphaAff, lambda_drug: lamDrug, lambda_div: lamDiv, lambda_card: lamCard, shots, seed }}
            activeCustomTitle={activeCustomTitle}
            onJobComplete={(jobRes, jobRec) => {
              setVinaRes(null);
              setRes(jobRes);
              setActiveCustomTitle(jobRec?.title || 'Custom Docking');
              setActiveCustomEntities(jobRec?.entities || null);
              setViewerMode('pocket');
            }}
            onResetToPreset={() => {
              setActiveCustomTitle(null);
              setActiveCustomEntities(null);
              execute({ docking_system: dockingSystem, use_flexible_epsilon: flexEps, use_dc_terms: useDc, p_layers: pLayers, shots, select_k: selectK, keep_pains: keepPains, alpha_affinity: alphaAff, lambda_drug: lamDrug, lambda_div: lamDiv, lambda_card: lamCard, seed });
            }}
          />

          <div className="cf-kpi-grid">
            <div className="cf-kpi">
              <div className="cf-kpi-lbl">Strongest Clean Lead</div>
              <div className="cf-kpi-val emerald">{res.verdict?.strongest_clean_lead?.split(' ')[0]}</div>
              <div className="cf-kpi-sub">{res.verdict?.strongest_clean_lead}</div>
            </div>
            <div className="cf-kpi">
              <div className="cf-kpi-lbl">Strongest Raw Binder</div>
              <div className="cf-kpi-val amber">{res.verdict?.strongest_raw?.split(' ')[0]}</div>
              <div className="cf-kpi-sub">{res.verdict?.strongest_raw_flagged ? 'Flagged (PAINS / Ro5)' : 'Clean'}</div>
            </div>
            <div className="cf-kpi">
              <div className="cf-kpi-lbl">QAOA vs. Exact Brute-Force</div>
              <div className={`cf-kpi-val ${res.solutions_agree ? 'emerald' : 'amber'}`}>{res.verdict?.agreement}</div>
              <div className="cf-kpi-sub">Infeas: {res.infeasible_mass_pct?.toFixed(1)}% · {selectedRo5Fails > 0 ? `${selectedRo5Fails} Ro5 fail` : 'All Ro5 pass'}</div>
            </div>
            <div className="cf-kpi">
              <div className="cf-kpi-lbl">BIG Clique Energy</div>
              <div className="cf-kpi-val cyan">{res.docking_big?.exact_best_energy?.toFixed(3)}</div>
              <div className="cf-kpi-sub">
                {res.docking_big?.exact_clique?.length || 0} exact / {(res.docking_big?.qaoa_contacts || []).length} QAOA ·{' '}
                {res.docking_big?.unpruned_12q
                  ? `${res.docking_big.qaoa_qubits_used}Q UNPRUNED`
                  : `${res.docking_big?.qaoa_qubits_used}Q${res.docking_big?.pruned_for_browser ? ' pruned (offline)' : ''}`}
              </div>
            </div>
          </div>

          <CfCard
            title="3D Binding-Pocket & Ligand Viewport (3Dmol.js WebGL)"
            subtitle="Real HIV-1 protease (PDB: 1HSG) molecular surface + Indinavir (MK1) H-bonds, or 3D BIG pharmacophore clique pose"
            actions={
              <>
                <button type="button" className={`cf-btn xs ${viewerMode === 'pocket' ? 'active' : ''}`} onClick={() => setViewerMode('pocket')}>
                  {res.custom_job ? 'Custom 3D Pose' : '1HSG Pocket + MK1'}
                </button>
                <button type="button" className={`cf-btn xs ${viewerMode === 'big' ? 'active' : ''}`} onClick={() => setViewerMode('big')}>
                  BIG Pharmacophore ({res.docking_big?.pdb_id})
                </button>
                {viewerMode === 'big' && (
                  <>
                    <button type="button" className={`cf-btn xs ${poseMode === 'exact' ? 'active' : ''}`} onClick={() => setPoseMode('exact')}>
                      Exact ({(res.docking_big?.exact_contacts || res.docking_big?.contacts || []).length})
                    </button>
                    <button type="button" className={`cf-btn xs ${poseMode === 'qaoa' ? 'active' : ''}`} onClick={() => setPoseMode('qaoa')}>
                      QAOA ({(res.docking_big?.qaoa_contacts || res.docking_big?.contacts || []).length})
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="cf-btn xs"
                  onClick={() => downloadCsv(`big_contacts_${res.docking_big?.pdb_id}_${poseMode}.csv`, ['pair', 'kind', 'weight', 'dist_a'], shownContacts.map((c) => [c.pair, c.kind, c.weight, c.dist_a]))}
                >
                  Download CSV
                </button>
              </>
            }
          >
            <Mol3DViewer
              renderScene={renderScene}
              height={400}
              snapshotName={`docking_${viewerMode}_${res.docking_big?.pdb_id}.png`}
              showSlab
              hudTopLeft={
                res.custom_job ? (
                  <span>CUSTOM: <strong style={{ color: '#1d4ed8' }}>{res.custom_ligand_name || 'Ligand'}</strong>{res.custom_receptor_name ? ` docked into ${res.custom_receptor_name}` : ' · RDKit 3D Conformer'}</span>
                ) : viewerMode === 'pocket' ? (
                  <span>PDB: <strong style={{ color: '#1d4ed8' }}>1HSG</strong> · HIV-1 Protease + Indinavir · <strong style={{ color: '#047857' }}>5 H-Bonds</strong></span>
                ) : (
                  <span>BIG <strong style={{ color: '#1d4ed8' }}>{res.docking_big?.pdb_id}</strong> · {poseMode.toUpperCase()} · {shownContacts.length} contacts</span>
                )
              }
              hudBottomRight={
                res.custom_job ? (
                  <>
                    <span><span style={{ color: '#1d4ed8' }}>●</span> Custom Ligand (RDKit 3D)</span>
                    {res.custom_receptor_pdb && <span><span style={{ color: '#64748b' }}>●</span> Uploaded Receptor</span>}
                  </>
                ) : viewerMode === 'pocket' ? (
                  <>
                    <span><span style={{ color: '#1d4ed8' }}>●</span> Ligand (MK1)</span>
                    <span><span style={{ color: '#64748b' }}>●</span> Pocket Surface</span>
                    <span><span style={{ color: '#059669' }}>┄</span> H-Bond (Å)</span>
                  </>
                ) : (
                  <>
                    <span><span style={{ color: '#1d4ed8' }}>●</span> Ligand</span>
                    <span><span style={{ color: '#64748b' }}>●</span> Pocket</span>
                    <span><span style={{ color: '#059669' }}>┄</span> H-Bond</span>
                    <span><span style={{ color: '#d97706' }}>┄</span> Hydroph./Ar</span>
                  </>
                )
              }
            />
          </CfCard>

          <CfCard
            title="Shortlist QUBO Convergence"
            subtitle="H(x) = α Σaᵢxᵢ + λ_drug Σvᵢxᵢ + λ_div Σsᵢⱼxᵢxⱼ + λ_card(Σxᵢ−K)²"
            actions={
              <button
                type="button"
                className="cf-btn xs"
                onClick={() => downloadCsv('qdockopt_convergence.csv', ['step', 'energy'], (res.convergence_trace || []).map((p) => [p.step, p.energy]))}
              >
                Download CSV
              </button>
            }
          >
            <CfLineChart
              xLabel="COBYLA Step"
              yLabel="⟨H_QUBO⟩"
              height={175}
              series={[
                { label: 'QAOA Expected Energy', color: '#1d4ed8', points: (res.convergence_trace || []).map((p) => ({ x: p.step, y: p.energy })) },
                { label: 'Exact Ground Energy', color: '#047857', dashed: true, points: (res.convergence_trace || []).length ? [{ x: 1, y: res.comparison?.[1]?.energy ?? 0 }, { x: res.convergence_trace[res.convergence_trace.length - 1].step, y: res.comparison?.[1]?.energy ?? 0 }] : [] },
              ]}
            />
          </CfCard>

          <CfCard
            title={
              res.custom_job
                ? `Custom Pharma Screening Table (${res.screening_table?.length || 0} Submitted Ligands · ${res.live_rdkit ? 'Live RDKit' : 'Offline'})`
                : (res.live_rdkit
                  ? `Pharma Screening Table (Live RDKit FilterCatalog + Descriptors${res.live_vina ? ' + Vina' : ' · Precomputed Vina'})`
                  : 'Pharma Screening Table (Precomputed Descriptors · Precomputed Vina Affinities)')
            }
            subtitle="Lipinski Rule-of-5 (MW ≤ 500, LogP ≤ 5, HBD ≤ 5, HBA ≤ 10), Veber filter (RotB ≤ 10, TPSA ≤ 140), and PAINS A/B/C alerts"
            actions={
              <button
                type="button"
                className="cf-btn xs"
                onClick={() => downloadCsv('qdockopt_screening_table.csv', ['name', 'smiles', 'mw', 'logp', 'hbd', 'hba', 'tpsa', 'rot_bonds', 'affinity_kcal', 'lipinski_violations', 'lipinski_pass', 'veber_pass', 'pains_alert'], (res.screening_table || []).map((l) => [l.name, l.smiles, l.mw, l.logp, l.hbd, l.hba, l.tpsa, l.rot_bonds, l.affinity_kcal, l.lipinski_violations, l.lipinski_pass, l.veber_pass, l.pains_alert || 'Clean']))}
              >
                Download CSV
              </button>
            }
          >
            <div className="cf-table-wrap">
              <table className="cf-table">
                <thead>
                  <tr>
                    <th>Ligand</th>
                    <th>MW</th>
                    <th>LogP</th>
                    <th>HBD / HBA</th>
                    <th>TPSA</th>
                    <th>Affinity</th>
                    <th>Lipinski Ro5</th>
                    <th>Veber</th>
                    <th>PAINS Alert</th>
                    <th>Shortlist</th>
                  </tr>
                </thead>
                <tbody>
                  {(res.screening_table || []).map((l) => (
                    <tr key={l.name} className={selectedSet.has(l.name) ? 'selected' : ''}>
                      <td style={{ color: '#0f172a', fontFamily: 'inherit', fontWeight: 600 }}>{l.name}</td>
                      <td>{l.mw.toFixed(1)}</td>
                      <td>{l.logp.toFixed(2)}</td>
                      <td>{l.hbd} / {l.hba}</td>
                      <td>{l.tpsa.toFixed(1)}</td>
                      <td style={{ color: '#0369a1', fontWeight: 700 }}>{l.affinity_kcal.toFixed(1)}</td>
                      <td>
                        <span className={`cf-pill ${l.lipinski_pass ? 'live' : 'danger'}`}>
                          {l.lipinski_pass ? `PASS (${l.lipinski_violations})` : `FAIL (${l.lipinski_violations})`}
                        </span>
                      </td>
                      <td>
                        <span className={`cf-pill ${l.veber_pass ? 'live' : 'fallback'}`}>
                          {l.veber_pass ? 'PASS' : 'FAIL'}
                        </span>
                      </td>
                      <td>
                        <span className={`cf-pill ${l.pains ? 'fallback' : 'ocean'}`}>
                          {l.pains ? l.pains_alert : 'Clean'}
                        </span>
                      </td>
                      <td>
                        {selectedSet.has(l.name)
                          ? <span style={{ color: l.lipinski_pass ? '#1d4ed8' : '#b45309', fontWeight: 700 }}>★ QAOA{l.lipinski_pass ? '' : ' (Ro5!)'}</span>
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CfCard>

          <CfCard
            title="QUBO Shortlist Optimization — QAOA vs. Exact Brute-Force vs. Greedy Classical"
            subtitle={`Exact BIG clique: ${(res.docking_big?.exact_clique || []).join(', ') || '—'}`}
            actions={
              <button
                type="button"
                className="cf-btn xs"
                onClick={() => downloadCsv('qdockopt_solver_comparison.csv', ['method', 'selected', 'energy', 'expected_energy', 'feasible', 'top_prob'], (res.comparison || []).map((c) => [c.method, (c.selected || []).join('|'), c.energy, c.expected_energy, c.feasible, c.top_prob]))}
              >
                Download CSV
              </button>
            }
          >
            <div className="cf-table-wrap">
              <table className="cf-table">
                <thead>
                  <tr>
                    <th>Solver</th>
                    <th>Selected Shortlist</th>
                    <th>QUBO Energy</th>
                    <th>Expected ⟨E⟩</th>
                    <th>Feasible</th>
                    <th>Top Prob</th>
                  </tr>
                </thead>
                <tbody>
                  {(res.comparison || []).map((c) => (
                    <tr key={c.method}>
                      <td style={{ color: '#0f172a', fontFamily: 'inherit', fontWeight: 600 }}>{c.method}</td>
                      <td style={{ color: '#1d4ed8', fontFamily: 'inherit', fontWeight: 600 }}>{(c.selected || []).join(', ') || '—'}</td>
                      <td>{Number(c.energy).toFixed(4)}</td>
                      <td>{Number(c.expected_energy).toFixed(4)}</td>
                      <td style={{ color: c.feasible ? '#047857' : '#b45309', fontWeight: 600 }}>{c.feasible ? 'YES' : 'NO'}</td>
                      <td>{(Number(c.top_prob) * 100).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CfCard>

          <CfQuboProblemInspector
            title={`QUBO Problem Inspector — ${res.custom_job ? 'Custom Ligands' : 'Ligand Shortlist'} (K=${res.select_k}, α=${alphaAff.toFixed(1)}, λ_d=${lamDrug.toFixed(1)}, λ_div=${lamDiv.toFixed(2)}, λ_c=${lamCard.toFixed(1)})`}
            nodes={res.qubo_graph?.nodes || []}
            edges={res.qubo_graph?.edges || []}
            histogram={res.histogram || []}
            infeasibleMassPct={res.infeasible_mass_pct || 0}
            csvPrefix="qdockopt"
          />

          <div className="cf-note">{res.notes}</div>
        </div>
      </div>
    </div>
  );
}
