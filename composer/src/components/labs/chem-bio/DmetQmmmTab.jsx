import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  pollFePorphyrinJob,
  runDmetQmmmInBrowser,
  runDmetQmmmLab,
  runOpenMmCheck,
  submitFePorphyrinJob,
} from '../../../quantum-engine/labs/chem-flagship-engine';
import PDB_PRESETS from '../../../quantum-engine/labs/chem-pdb-presets.json';
import { CfCard, CfLineChart, ChemProvenanceBanner } from './ChemFlagshipPrimitives';
import BioEntityJobBuilder from './BioEntityJobBuilder';
import Mol3DViewer from './Mol3DViewer';
import { downloadCsv, downloadText, openQasmInComposer } from './chemFlagshipUtils';

const DMET_EXAMPLES = [
  {
    title: 'Custom Water Dimer (.xyz)',
    summary: '6 atoms · Live PySCF STO-3G RHF/MP2/CASCI + OpenMM check',
    entities: [
      {
        type: 'custom_mol',
        copies: 1,
        label: 'H2O_Dimer',
        value: '6\nWater dimer\nO 0.000 0.000 0.000\nH 0.957 0.000 0.000\nH -0.240 0.927 0.000\nO 2.850 0.000 0.000\nH 3.250 0.750 0.450\nH 3.250 -0.750 -0.450',
      },
    ],
  },
  {
    title: 'Salicylate + Fe2+ Chelate',
    summary: 'Ligand SMILES + Ion · RDKit 3D + Live PySCF CASCI',
    entities: [
      { type: 'ligand', copies: 1, label: 'Water_Ligand', value: 'O' },
      { type: 'ion', copies: 1, label: 'Fe_Center', value: 'Fe2+' },
    ],
  },
];

export default function DmetQmmmTab() {
  const navigate = useNavigate();
  const [system, setSystem] = useState('fe_porphyrin');
  const [actE, setActE] = useState(8);
  const [actO, setActO] = useState(11);
  const [embMode, setEmbMode] = useState('electrostatic');
  const [showRibbon, setShowRibbon] = useState(true);
  const [showQm, setShowQm] = useState(true);
  const [showLinks, setShowLinks] = useState(true);
  const [showSurface, setShowSurface] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feBasis, setFeBasis] = useState('cc-pvdz');
  const [feJob, setFeJob] = useState(null);
  const [openMmBusy, setOpenMmBusy] = useState(false);
  const [openMmRes, setOpenMmRes] = useState(null);
  const [activeCustomTitle, setActiveCustomTitle] = useState(null);
  const pollRef = useRef(null);
  const [res, setRes] = useState(() =>
    runDmetQmmmInBrowser({ system: 'fe_porphyrin', active_electrons: 8, active_orbitals: 11, embedding_mode: 'electrostatic' })
  );
  const didSyncRef = useRef(false);

  useEffect(() => () => {
    if (pollRef.current) clearInterval(pollRef.current);
  }, []);

  const execute = useCallback(async (opts) => {
    setBusy(true);
    try {
      setRes(await runDmetQmmmLab(opts));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (didSyncRef.current) return;
    didSyncRef.current = true;
    execute({ system: 'fe_porphyrin', active_electrons: 8, active_orbitals: 11, embedding_mode: 'electrostatic' });
  }, [execute]);

  const handleSubmitFeJob = useCallback(async () => {
    if (pollRef.current) clearInterval(pollRef.current);
    setFeJob({ status: 'QUEUED', message: `Submitting live PySCF ${feBasis} density-fit job...` });
    const submitted = await submitFePorphyrinJob({ basis: feBasis, active_electrons: actE, active_orbitals: actO });
    if (!submitted || !submitted.job_id) {
      setFeJob({ status: 'FAILED', message: 'FastAPI backend unreachable. Start FastAPI with PySCF to run live Fe-Porphyrin CASCI.' });
      return;
    }
    setFeJob(submitted);
    pollRef.current = setInterval(async () => {
      const upd = await pollFePorphyrinJob(submitted.job_id);
      if (!upd) return;
      setFeJob(upd);
      if (upd.status === 'COMPLETE' || upd.status === 'FAILED') {
        clearInterval(pollRef.current);
        pollRef.current = null;
        if (upd.status === 'COMPLETE' && upd.result) {
          setRes((prev) => ({
            ...prev,
            dataset_badge: upd.result.dataset_badge || 'LIVE PYSCF',
            solver_type: upd.result.solver_type || prev.solver_type,
            basis: upd.result.basis || prev.basis,
            spin_gap_kcal: upd.result.spin_gap_kcal,
            energies: upd.result.energies || prev.energies,
            hilbert_determinants: upd.result.hilbert_determinants || prev.hilbert_determinants,
            notes: upd.result.notes || prev.notes,
          }));
        }
      }
    }, 1500);
  }, [feBasis, actE, actO]);

  const handleRunOpenMm = useCallback(async () => {
    setOpenMmBusy(true);
    try {
      setOpenMmRes(await runOpenMmCheck());
    } finally {
      setOpenMmBusy(false);
    }
  }, []);

  const handleSystemChange = (next) => {
    setSystem(next);
    const defaults = { fe_porphyrin: [8, 11], hooh: [4, 4], h2o: [4, 4], n2: [6, 6], lih: [2, 2] };
    const [de, do_] = defaults[next] || [4, 4];
    setActE(de);
    setActO(do_);
    execute({ system: next, active_electrons: de, active_orbitals: do_, embedding_mode: embMode });
  };

  const handleActEChange = (val) => {
    const nextE = Number(val);
    setActE(nextE);
    const minO = Math.max(2, Math.ceil(nextE / 2));
    if (actO < minO) setActO(minO);
  };

  const handleActOChange = (val) => {
    const nextO = Number(val);
    setActO(nextO);
    const maxE = nextO * 2;
    if (actE > maxE) setActE(maxE);
  };

  const qmmm = res.qmmm_ref || {};
  const stats = qmmm.system_stats || {};
  const emCurve = (embMode === 'electrostatic' ? qmmm.qmmm_em_ee : qmmm.qmmm_em_me) || [];
  const maxAbsDelta = Math.max(1, ...(res.energies || []).map((e) => Math.abs(e.delta_vs_cas_mha || 0)));

  const renderScene = useCallback((viewer, $3Dmol, setHover, isDarkBg) => {
    const lblBg = isDarkBg ? 'rgba(8,12,20,0.88)' : 'rgba(255,255,255,0.92)';
    const qmPalette = {
      prop: 'elem',
      map: {
        C: isDarkBg ? '#22d3ee' : '#1d4ed8',
        N: isDarkBg ? '#0284c7' : '#0369a1',
        O: isDarkBg ? '#f87171' : '#dc2626',
        Fe: '#d97706',
        Zn: '#0284c7',
        Mg: '#059669',
        S: '#d97706',
        H: isDarkBg ? '#cbd5e1' : '#64748b',
      },
    };
    if (res.custom_job && res.custom_qm_pdb) {
      const cm = viewer.addModel(res.custom_qm_pdb, 'pdb', { keepH: true, assignBonds: true });
      cm.setStyle({}, { stick: { radius: 0.16, colorscheme: qmPalette }, sphere: { scale: 0.30, colorscheme: qmPalette } });
      if (showSurface) {
        viewer.addSurface($3Dmol.SurfaceType.SES, { opacity: 0.25, color: isDarkBg ? '#475569' : '#cbd5e1' }, { model: cm });
      }
      cm.setHoverable({}, true, (atom) => {
        if (!atom) return;
        setHover(`Custom QM Atom · ${atom.elem} #${atom.serial} (${atom.x.toFixed(2)}, ${atom.y.toFixed(2)}, ${atom.z.toFixed(2)})`);
      }, () => setHover(''));
      viewer.zoomTo({ model: cm });
      viewer.zoom(0.76);
      viewer.rotate(18, 'x');
      viewer.rotate(-24, 'y');
      return;
    }

    if (showRibbon) {
      const mmModel = viewer.addModel(PDB_PRESETS.AMYLASE_MM_BB, 'pdb');
      mmModel.setStyle({}, {
        cartoon: {
          color: isDarkBg ? '#64748b' : '#94a3b8',
          opacity: isDarkBg ? 0.62 : 0.68,
          thickness: 0.35,
        },
      });
      mmModel.setHoverable({}, true, (atom) => {
        if (!atom) return;
        setHover(`MM Environment · ${atom.resn} ${atom.resi} (Cα Ribbon)`);
      }, () => setHover(''));
      if (showSurface) {
        viewer.addSurface(
          $3Dmol.SurfaceType.SES,
          { opacity: isDarkBg ? 0.32 : 0.35, color: isDarkBg ? '#334155' : '#cbd5e1' },
          { model: mmModel, within: { distance: 12.0, sel: { x: 0, y: 0, z: 0 } } }
        );
      }
    }

    let qmModel = null;
    if (showQm) {
      qmModel = viewer.addModel(PDB_PRESETS.AMYLASE_QM_65, 'pdb');
      const qmPalette = {
        prop: 'elem',
        map: {
          C: isDarkBg ? '#22d3ee' : '#1d4ed8',
          N: isDarkBg ? '#0284c7' : '#0369a1',
          O: isDarkBg ? '#f87171' : '#dc2626',
          S: '#d97706',
          H: isDarkBg ? '#cbd5e1' : '#64748b',
        },
      };
      qmModel.setStyle({}, {
        stick: { radius: 0.24, colorscheme: qmPalette },
        sphere: { scale: 0.30, colorscheme: qmPalette },
      });
      qmModel.setHoverable({}, true, (atom) => {
        if (!atom) return;
        setHover(`QM Active Site · ${atom.resn} ${atom.resi} : ${atom.atom} (${atom.elem})`);
      }, () => setHover(''));
    }

    const qmAtoms = qmmm.qm_atoms || [];
    const links = qmmm.link_atoms || [];
    if (showLinks && links.length) {
      links.forEach((lk) => {
        const qa = qmAtoms[lk.qm_atom_idx];
        if (!qa) return;
        viewer.addSphere({
          center: { x: qa.x, y: qa.y, z: qa.z },
          radius: 0.58,
          color: '#d97706',
          opacity: 0.92,
        });
        viewer.addLabel(lk.id, {
          position: { x: qa.x, y: qa.y + 0.85, z: qa.z },
          fontSize: 10.5,
          fontColor: isDarkBg ? '#fbbf24' : '#b45309',
          backgroundColor: lblBg,
          backgroundOpacity: 0.92,
          borderColor: isDarkBg ? 'rgba(245,158,11,0.55)' : '#fcd34d',
          borderThickness: 0.8,
          inFront: true,
        });
      });
    }

    if (qmModel) {
      viewer.zoomTo({ model: qmModel });
      viewer.zoom(showRibbon ? 0.44 : 0.9);
    } else {
      viewer.zoomTo();
    }
    viewer.rotate(18, 'x');
    viewer.rotate(-24, 'y');
  }, [showRibbon, showQm, showLinks, showSurface, qmmm.qm_atoms, qmmm.link_atoms, res.custom_job, res.custom_qm_pdb]);

  return (
    <div className="chem-flagship-root">
      <ChemProvenanceBanner
        title={`DMET-CAS Active-Space Embedding & Enzyme QM/MM · ${res.system_label}`}
        executionMode={res.execution_mode}
        solverType={res.solver_type}
        datasetBadge={res.dataset_badge}
        runtimeMs={res.runtime_ms}
        fallback={res.browser_fallback}
      />

      <div className="cf-grid">
        <aside className="cf-sidebar">
          <div className="cf-sec-hd"><span>Active-Space Setup</span></div>
          <div className="cf-field">
            <div className="cf-label"><span>DMET-CAS System</span></div>
            <select className="cf-select" value={system} onChange={(e) => handleSystemChange(e.target.value)}>
              <option value="fe_porphyrin">Fe-Porphyrin (3d/4d · Ref)</option>
              <option value="hooh">HOOH (Live PySCF DMET-CAS)</option>
              <option value="h2o">H₂O (Live PySCF CASCI + MP2)</option>
              <option value="n2">N₂ Triple Bond (Live PySCF)</option>
              <option value="lih">LiH Frozen Core (Live PySCF)</option>
            </select>
          </div>
          <div className="cf-field">
            <div className="cf-label"><span>Active Electrons (n_elec)</span><span>{actE} e⁻</span></div>
            <input type="range" min={2} max={system === 'fe_porphyrin' ? 12 : (system === 'n2' ? 10 : 6)} step={2} className="cf-range" value={actE} onChange={(e) => handleActEChange(e.target.value)} />
          </div>
          <div className="cf-field">
            <div className="cf-label"><span>Active Orbitals (n_orb)</span><span>{actO} orb</span></div>
            <input type="range" min={Math.max(2, actE / 2)} max={system === 'fe_porphyrin' ? 14 : 6} step={1} className="cf-range" value={actO} onChange={(e) => handleActOChange(e.target.value)} />
          </div>
          <div className="cf-field">
            <div className="cf-label"><span>QM/MM Embedding</span></div>
            <select className="cf-select" value={embMode} onChange={(e) => setEmbMode(e.target.value)}>
              <option value="electrostatic">Electrostatic (EE · Polarized)</option>
              <option value="mechanical">Mechanical (ME · Unpolarized)</option>
            </select>
          </div>

          <button
            type="button"
            className="cf-btn primary"
            disabled={busy}
            onClick={() => execute({ system, active_electrons: actE, active_orbitals: actO, embedding_mode: embMode })}
          >
            {busy ? 'Computing Active Space…' : 'Run DMET-CAS Inspector'}
          </button>

          <hr className="cf-hr" />

          <div className="cf-field">
            <div className="cf-sec-hd" style={{ paddingTop: 0 }}>
              <span>Live PySCF Fe-Porphyrin</span>
              <span className="cf-pill cyan">DF-CASCI</span>
            </div>
            <select className="cf-select" value={feBasis} onChange={(e) => setFeBasis(e.target.value)}>
              <option value="cc-pvdz">cc-pVDZ (Full Reference Basis)</option>
              <option value="sto-3g">STO-3G (Fast M1 Live Check)</option>
            </select>
            <button
              type="button"
              className="cf-btn xs"
              disabled={feJob?.status === 'QUEUED' || feJob?.status === 'RUNNING'}
              onClick={handleSubmitFeJob}
            >
              {feJob?.status === 'QUEUED' || feJob?.status === 'RUNNING' ? 'Running Density-Fit…' : 'Run Live PySCF (Density-Fit)'}
            </button>
            {feJob && (
              <div className={`cf-job-box ${feJob.status === 'COMPLETE' ? 'complete' : (feJob.status === 'FAILED' ? 'failed' : 'running')}`}>
                <div style={{ fontWeight: 700 }}>{feJob.status}</div>
                <div style={{ fontSize: '9.5px' }}>{feJob.message}</div>
              </div>
            )}
          </div>

          <div className="cf-field">
            <div className="cf-sec-hd" style={{ paddingTop: 0 }}>
              <span>OpenMM Layer Check</span>
              <span className={`cf-pill ${res.live_openmm ? 'live' : 'fallback'}`}>{res.live_openmm ? 'LIVE' : 'OPT'}</span>
            </div>
            <button type="button" className="cf-btn xs" disabled={openMmBusy} onClick={handleRunOpenMm}>
              {openMmBusy ? 'Minimizing…' : 'OpenMM MM Check'}
            </button>
            {openMmRes && (
              <div className={`cf-job-box ${openMmRes.live_openmm ? 'complete' : ''}`}>
                <div style={{ fontWeight: 700, color: openMmRes.live_openmm ? '#047857' : '#b45309' }}>
                  {openMmRes.live_openmm ? 'LIVE OPENMM' : openMmRes.status?.toUpperCase()}
                </div>
                <div style={{ fontSize: '9.5px' }}>
                  {openMmRes.live_openmm
                    ? `ΔE = ${openMmRes.delta_kj_mol} kJ/mol (${openMmRes.n_atoms} atoms)`
                    : openMmRes.message}
                </div>
              </div>
            )}
          </div>

          <hr className="cf-hr" />

          <div className="cf-sec-hd"><span>QM/MM Viewport Layers</span></div>
          {[
            ['Protein Ribbon (α-Amylase)', showRibbon, setShowRibbon],
            ['QM Active Site (65 atoms)', showQm, setShowQm],
            ['Link Atoms (L1–L5)', showLinks, setShowLinks],
            ['Pocket Surface (SES)', showSurface, setShowSurface],
          ].map(([lbl, val, setter]) => (
            <label key={lbl} className="cf-check">
              <input type="checkbox" checked={val} onChange={(e) => setter(e.target.checked)} />
              {lbl}
            </label>
          ))}

          <div style={{ display: 'flex', gap: '6px' }}>
            <button type="button" className="cf-btn xs" style={{ flex: 1 }} onClick={() => openQasmInComposer(res.qasm_export, `DMET_CAS_${res.system}`, navigate)}>
              OpenQASM → Composer
            </button>
            <button type="button" className="cf-btn xs" onClick={() => downloadText(`dmet_qmmm_${res.system}.json`, JSON.stringify(res, null, 2), 'application/json')}>
              JSON
            </button>
          </div>

          <div className="cf-note">
            <strong style={{ color: '#0369a1' }}>Why QM/MM?</strong>{' '}
            {res.custom_job
              ? <>Live PySCF runs quantum-mechanically on your exact <strong>{res.n_atoms}-atom</strong> submitted core ({res.basis}).</>
              : <>Simulating all {(stats.total_atoms || 67992).toLocaleString('en-US')} atoms quantum-mechanically is infeasible; Amber/CP2K treats {(stats.mm_atoms || 67927).toLocaleString('en-US')} environment atoms classically (<code>{stats.mm_forcefield}</code>) and embeds only the <strong style={{ color: '#0f172a' }}>65-atom reactive core</strong> in QM (<code>{stats.qm_method}</code>).</>}
          </div>
        </aside>

        <div className="cf-canvas">
          <BioEntityJobBuilder
            module="dmet_qmmm"
            titleDefault="Custom Active-Space QM Job"
            examples={DMET_EXAMPLES}
            solverParams={{ active_electrons: actE, active_orbitals: actO, embedding_mode: embMode }}
            activeCustomTitle={activeCustomTitle}
            onJobComplete={(jobRes, jobRec) => {
              setFeJob(null);
              setOpenMmRes(null);
              setRes(jobRes);
              setActiveCustomTitle(jobRec?.title || jobRes.system_label || 'Custom QM');
              if (jobRes.active_electrons) setActE(jobRes.active_electrons);
              if (jobRes.active_orbitals) setActO(jobRes.active_orbitals);
            }}
            onResetToPreset={() => {
              setActiveCustomTitle(null);
              handleSystemChange('fe_porphyrin');
            }}
          />

          <div className="cf-kpi-grid">
            <div className="cf-kpi">
              <div className="cf-kpi-lbl">Active-Space Qubits</div>
              <div className="cf-kpi-val cyan">{res.jw_qubits}Q JW / {res.z2_qubits}Q Z₂</div>
              <div className="cf-kpi-sub">vs. {res.full_jw_qubits}Q full basis ({res.total_orbitals} MOs)</div>
            </div>
            <div className="cf-kpi">
              <div className="cf-kpi-lbl">CAS Determinants</div>
              <div className="cf-kpi-val ocean">{(res.hilbert_determinants || 0).toLocaleString('en-US')}</div>
              <div className="cf-kpi-sub">CAS({res.active_electrons}e, {res.active_orbitals}o)</div>
            </div>
            <div className="cf-kpi">
              <div className="cf-kpi-lbl">QM / Total Atoms</div>
              <div className="cf-kpi-val emerald">{stats.qm_atoms || 65} / {(stats.total_atoms || 67992).toLocaleString('en-US')}</div>
              <div className="cf-kpi-sub">{(((stats.qm_atoms || 65) / (stats.total_atoms || 67992)) * 100).toFixed(3)}% quantum region</div>
            </div>
            <div className="cf-kpi">
              <div className="cf-kpi-lbl">{res.custom_job ? 'OpenMM MM Check' : (res.spin_gap_kcal !== null ? 'Quintet–Triplet Gap' : 'QM/MM Box Size')}</div>
              <div className="cf-kpi-val amber">
                {res.custom_job
                  ? `${res.openmm_delta_kj ?? 0} kJ/mol`
                  : (res.spin_gap_kcal !== null ? `${res.spin_gap_kcal} kcal/mol` : '19.0×19.1×20.2 Å')}
              </div>
              <div className="cf-kpi-sub">
                {res.custom_job
                  ? res.basis
                  : (res.spin_gap_kcal !== null ? (res.basis || 'Fe-Porphyrin cc-pVDZ') : `${qmmm.link_atoms?.length || 5} IMOMM link atoms`)}
              </div>
            </div>
          </div>

          <CfCard
            title={
              res.custom_job
                ? `Custom Active-Space 3D Viewer — ${res.system_label} (3Dmol.js WebGL)`
                : 'Enzyme QM/MM 3D Viewer — Human Pancreatic α-Amylase (3Dmol.js WebGL)'
            }
            subtitle={
              res.custom_job
                ? `Submitted custom ${res.n_atoms}-atom geometry rendered with live PySCF active-space calculation`
                : 'Real X-ray TIM-barrel ribbon (0.0000 Å aligned) wrapping the 65-atom QM catalytic core + 5 IMOMM link atoms'
            }
            actions={
              <button
                type="button"
                className="cf-btn xs"
                onClick={() => downloadCsv('amylase_qm_65atoms.csv', ['id', 'name', 'element', 'residue', 'x', 'y', 'z', 'charge'], (qmmm.qm_atoms || []).map((a) => [a.id, a.name, a.element, a.res, a.x, a.y, a.z, a.charge]))}
              >
                Download CSV
              </button>
            }
          >
            <Mol3DViewer
              renderScene={renderScene}
              height={425}
              snapshotName="amylase_qmmm_3dmol.png"
              showSlab
              hudTopLeft={
                res.custom_job ? (
                  <span>CUSTOM QM: <strong style={{ color: '#1d4ed8' }}>{res.system_label}</strong> · {res.n_atoms} atoms · CAS({res.active_electrons}e,{res.active_orbitals}o)</span>
                ) : (
                  <span>α-Amylase QM/MM · <strong style={{ color: '#1d4ed8' }}>65 QM</strong> / 67,927 MM (0.096% QM) · <strong style={{ color: '#b45309' }}>5 IMOMM Links</strong></span>
                )
              }
              hudBottomRight={
                <>
                  <span><span style={{ color: '#1d4ed8' }}>●</span> QM Core (C/O/H)</span>
                  <span><span style={{ color: '#d97706' }}>●</span> IMOMM Link (L1–L5)</span>
                  <span><span style={{ color: '#64748b' }}>▬</span> MM Ribbon</span>
                </>
              }
            />
            <div style={{ marginTop: '10px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '7px' }}>
              {(qmmm.link_atoms || []).map((lk) => (
                <div key={lk.id} className="cf-link-card">
                  <strong style={{ color: '#b45309' }}>{lk.id}</strong> · MM {lk.mm_index} ↔ QM {lk.qm_index}
                  <div style={{ color: '#64748b', fontSize: '9.5px' }}>{lk.bond} (α={lk.alpha_imomm})</div>
                </div>
              ))}
            </div>
          </CfCard>

          <div className="cf-row-2">
            <CfCard
              title="Classical HF / MP2 vs. CASCI / VQE Energy"
              subtitle={`${res.system_label} · ${res.basis}`}
              actions={
                <button
                  type="button"
                  className="cf-btn xs"
                  onClick={() => downloadCsv(`dmet_energies_${res.system}.csv`, ['method', 'energy_ha', 'delta_vs_cas_mha'], (res.energies || []).map((e) => [e.method, e.energy_ha, e.delta_vs_cas_mha]))}
                >
                  Download CSV
                </button>
              }
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {(res.energies || []).map((e) => (
                  <div key={e.method} style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '10.5px', fontFamily: 'monospace' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <span style={{ color: '#0f172a', fontFamily: 'inherit', fontWeight: 600 }}>{e.method}</span>
                      <span style={{ color: e.delta_vs_cas_mha === 0 ? '#047857' : '#0369a1', fontWeight: 600 }}>
                        {Number(e.energy_ha).toFixed(6)} Ha ({e.delta_vs_cas_mha >= 0 ? '+' : ''}{Number(e.delta_vs_cas_mha).toFixed(2)} mHa)
                      </span>
                    </div>
                    <div className="cf-bar-track" style={{ height: '7px' }}>
                      <div style={{ width: `${e.delta_vs_cas_mha === 0 ? 100 : Math.max(8, (Math.abs(e.delta_vs_cas_mha) / maxAbsDelta) * 100)}%`, height: '100%', background: e.delta_vs_cas_mha === 0 ? '#059669' : '#1d4ed8' }} />
                    </div>
                  </div>
                ))}
              </div>
            </CfCard>

            <CfCard
              title={`Enzyme QM/MM Energy Minimization (${embMode === 'electrostatic' ? 'EE' : 'ME'})`}
              subtitle="Sampled real CP2K minimization trajectory (enzyme_qmmm_prep_cp2k/qmmm_em)"
              actions={
                <button
                  type="button"
                  className="cf-btn xs"
                  onClick={() => downloadCsv(`qmmm_em_${embMode}.csv`, ['iteration', 'energy_ha'], emCurve.map(([it, e]) => [it, e]))}
                >
                  Download CSV
                </button>
              }
            >
              <CfLineChart
                xLabel="Minimization Step"
                yLabel="E (Ha)"
                yDecimals={2}
                series={[
                  { label: embMode === 'electrostatic' ? 'Electrostatic Embedding (EE)' : 'Mechanical Embedding (ME)', color: '#1d4ed8', points: emCurve.map(([x, y]) => ({ x, y })) },
                ]}
              />
            </CfCard>
          </div>

          <CfCard
            title="DMET-CAS Localized Orbital Occupancy Table"
            subtitle={`Core doubly-occupied vs. active-space (${res.active_electrons}e, ${res.active_orbitals}o) vs. virtual orbitals`}
            actions={
              <button
                type="button"
                className="cf-btn xs"
                onClick={() => downloadCsv(`dmet_orbitals_${res.system}.csv`, ['idx', 'label', 'region', 'occupancy', 'energy_ev'], (res.orbitals || []).map((o) => [o.idx, o.label, o.region, o.occupancy, o.energy_ev]))}
              >
                Download CSV
              </button>
            }
          >
            <div className="cf-table-wrap">
              <table className="cf-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Orbital</th>
                    <th>Region</th>
                    <th>Occupancy</th>
                    <th>Energy (eV)</th>
                  </tr>
                </thead>
                <tbody>
                  {(res.orbitals || []).map((o) => (
                    <tr key={o.idx} className={o.region === 'active' ? 'selected' : ''}>
                      <td>{o.idx}</td>
                      <td style={{ color: '#0f172a', fontFamily: 'inherit', fontWeight: 500 }}>{o.label}</td>
                      <td>
                        <span className={`cf-pill ${o.region === 'active' ? 'cyan' : (o.region === 'core' ? 'live' : '')}`}>
                          {o.region}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div className="cf-bar-track" style={{ width: '70px', height: '6px' }}>
                            <div style={{ width: `${Math.min(100, (o.occupancy / 2) * 100)}%`, height: '100%', background: o.region === 'active' ? '#1d4ed8' : '#059669' }} />
                          </div>
                          <span>{Number(o.occupancy).toFixed(3)}</span>
                        </div>
                      </td>
                      <td>{Number(o.energy_ev).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CfCard>

          <div className="cf-note">{res.notes}</div>
        </div>
      </div>
    </div>
  );
}
