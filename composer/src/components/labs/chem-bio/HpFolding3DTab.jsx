import React, { useCallback, useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  HP_FOLDING_PRESETS,
  fetchPdbByIdApi,
  generateBackbonePdbApi,
  runHpFoldingInBrowser,
  runHpFoldingLab,
} from '../../../quantum-engine/labs/chem-flagship-engine';
import PDB_PRESETS from '../../../quantum-engine/labs/chem-pdb-presets.json';
import { CfCard, CfLineChart, ChemProvenanceBanner } from './ChemFlagshipPrimitives';
import BioEntityJobBuilder from './BioEntityJobBuilder';
import Mol3DViewer from './Mol3DViewer';
import { downloadCsv, downloadText, openQasmInComposer } from './chemFlagshipUtils';

const FOLDING_EXAMPLES = [
  {
    title: 'Hydrophobic Core Peptide (16 aa)',
    summary: 'MKTIIALSYIFCLVFA · Auto-mapped to HP via Kyte–Doolittle',
    entities: [{ type: 'protein', copies: 1, label: 'Hemagglutinin_SP', value: 'MKTIIALSYIFCLVFA' }],
  },
  {
    title: 'Trp-Cage Mini-Protein (20 aa)',
    summary: 'NLYIQWLKDGGPSSGRPPPS · Matches 1L2Y motif',
    entities: [{ type: 'protein', copies: 1, label: 'TrpCage', value: 'NLYIQWLKDGGPSSGRPPPS' }],
  },
  {
    title: 'Protein + DNA Complex',
    summary: 'Multi-entity folding + nucleic acid context',
    entities: [
      { type: 'protein', copies: 1, label: 'Peptide_ChainA', value: 'VLLGAKHHPPHH' },
      { type: 'dna', copies: 1, label: 'Target_DNA', value: 'ATGCGTACGTAGCT' },
    ],
  },
];

function drawDashedTube(viewer, a, b, color, radius = 0.075, segments = 5) {
  for (let i = 0; i < segments; i++) {
    const t0 = (i * 2) / (segments * 2 - 1);
    const t1 = (i * 2 + 1) / (segments * 2 - 1);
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

const KD_HP = { I: 'H', V: 'H', L: 'H', F: 'H', C: 'H', M: 'H', A: 'H' };

function toHpSequence(raw, maxLen) {
  const clean = String(raw || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, maxLen);
  if (!clean) return { raw: '', hp: '', mapped: false };
  const isHp = /^[HP]+$/.test(clean);
  const hp = isHp ? clean : [...clean].map((ch) => (KD_HP[ch] ? 'H' : 'P')).join('');
  return { raw: clean, hp, mapped: !isHp };
}

export default function HpFolding3DTab() {
  const navigate = useNavigate();
  const [sequence, setSequence] = useState('HHPPHH');
  const [chainInput, setChainInput] = useState('HHPPHH');
  const [encodingMode, setEncodingMode] = useState('compact_turn');
  const [pLayers, setPLayers] = useState(2);
  const [mixerType, setMixerType] = useState('xy_mixer');
  const [initMethod, setInitMethod] = useState('annealing');
  const [schedule, setSchedule] = useState('linear');
  const [shots, setShots] = useState(0);
  const [seed, setSeed] = useState(42);
  const [viewerMode, setViewerMode] = useState('ribbon');
  const [pdbKey, setPdbKey] = useState('1CRN');
  const [customPdbInput, setCustomPdbInput] = useState('');
  const [fetchedPdb, setFetchedPdb] = useState(null);
  const [pdbFetchMsg, setPdbFetchMsg] = useState('');
  const [activeCustomTitle, setActiveCustomTitle] = useState(null);
  const [poseMode, setPoseMode] = useState('qaoa');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(() =>
    runHpFoldingInBrowser({ sequence: 'HHPPHH', p_layers: 2, mixer_type: 'xy_mixer', init_method: 'annealing', annealing_schedule: 'linear', shots: 0, seed: 42, encoding_mode: 'compact_turn' })
  );
  const didSyncRef = useRef(false);

  const execute = useCallback(async (opts) => {
    setBusy(true);
    try {
      setRes(await runHpFoldingLab(opts));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (didSyncRef.current) return;
    didSyncRef.current = true;
    execute({ sequence: 'HHPPHH', p_layers: 2, mixer_type: 'xy_mixer', init_method: 'annealing', annealing_schedule: 'linear', shots: 0, seed: 42, encoding_mode: 'compact_turn' });
  }, [execute]);

  const activeFold = poseMode === 'native' ? res.native_fold : res.qaoa_fold;
  const maxProb = Math.max(0.05, ...(res.histogram || []).map((h) => h.prob));
  const nativeEnergy = res.native_fold?.energy ?? 0;
  const is18qSelected = encodingMode === 'enccs_18q_subspace';
  const maxChainLen = is18qSelected ? 6 : 8;
  const chainInfo = toHpSequence(chainInput, maxChainLen);

  const runChainFold = (opts = {}) => {
    const nextMax = (opts.encoding_mode || encodingMode) === 'enccs_18q_subspace' ? 6 : 8;
    const rawStr = String(opts.rawChain ?? chainInput).toUpperCase().replace(/[^A-Z]/g, '').slice(0, nextMax);
    const mapped = toHpSequence(rawStr, nextMax);
    const hpToRun = mapped.hp.length >= 4 ? mapped.hp : 'HHPPHH';
    setSequence(hpToRun);
    setFetchedPdb(null);
    setActiveCustomTitle(null);
    setViewerMode('lattice');
    setPoseMode('qaoa');
    execute({
      sequence: hpToRun,
      p_layers: opts.p_layers ?? pLayers,
      mixer_type: opts.mixer_type ?? mixerType,
      init_method: opts.init_method ?? initMethod,
      annealing_schedule: opts.annealing_schedule ?? schedule,
      shots: opts.shots ?? shots,
      seed: opts.seed ?? seed,
      encoding_mode: opts.encoding_mode ?? encodingMode,
    });
    // Also generate matching 3D backbone PDB for the sidebar sequence so Ribbon mode updates too
    generateBackbonePdbApi(rawStr || hpToRun, `Chain_${rawStr || hpToRun}`, 1).then((bb) => {
      if (bb?.pdb) {
        setRes((prev) => ({
          ...prev,
          custom_pdb: bb.pdb,
          custom_pdb_label: `${rawStr || hpToRun} (${bb.ss_meta?.length || hpToRun.length} aa)`,
          custom_pdb_source: 'GENERATED_BACKBONE',
          custom_na_pdb: null,
          ss_meta: bb.ss_meta,
        }));
      }
    }).catch(() => {});
  };

  const handleLoadRcsb = async () => {
    const code = customPdbInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (code.length !== 4) {
      setPdbFetchMsg('Enter 4-char PDB ID (e.g. 2GB1)');
      return;
    }
    setPdbFetchMsg(`Fetching ${code}…`);
    const out = await fetchPdbByIdApi(code);
    if (out?.pdb) {
      setFetchedPdb(out);
      setViewerMode('ribbon');
      setPdbFetchMsg(`Loaded ${out.pdb_id} (${out.source})`);
    } else {
      setPdbFetchMsg(out?.error || `Failed to load ${code}`);
    }
  };

  const renderScene = useCallback((viewer, _$3Dmol, setHover, isDarkBg) => {
    const lblBg = isDarkBg ? 'rgba(8,12,20,0.86)' : 'rgba(255,255,255,0.92)';
    const lblBorder = isDarkBg ? 'rgba(34,211,238,0.45)' : '#93c5fd';
    if (viewerMode === 'ribbon') {
      const pdbText = res.custom_pdb || fetchedPdb?.pdb || (PDB_PRESETS[pdbKey] || PDB_PRESETS['1CRN']).pdb;
      const model = viewer.addModel(pdbText, 'pdb');
      if (res.custom_pdb_source === 'GENERATED_BACKBONE' && res.ss_meta?.ss_string) {
        const ssStr = res.ss_meta.ss_string;
        model.selectedAtoms({}).forEach((a) => {
          const ch = ssStr[a.resi - 1];
          if (ch === 'H') {
            a.ss = 'h';
            if (ssStr[a.resi - 2] !== 'H') a.ssbegin = true;
            if (ssStr[a.resi] !== 'H') a.ssend = true;
          } else if (ch === 'E') {
            a.ss = 's';
            if (ssStr[a.resi - 2] !== 'E') a.ssbegin = true;
            if (ssStr[a.resi] !== 'E') a.ssend = true;
          } else {
            a.ss = 'c';
          }
        });
      }
      model.setStyle({}, {
        cartoon: {
          colorfunc: (atom) => {
            if (atom.ss && atom.ss[0] === 'h') return isDarkBg ? '#22d3ee' : '#1d4ed8';
            if (atom.ss && atom.ss[0] === 's') return isDarkBg ? '#38bdf8' : '#0284c7';
            return isDarkBg ? '#cbd5e1' : '#64748b';
          },
          thickness: 0.45,
          arrows: true,
        },
      });
      if (!res.custom_pdb && !fetchedPdb && pdbKey === '1CRN') {
        viewer.addStyle({ resn: 'CYS', atom: ['CB', 'SG'] }, { stick: { radius: 0.22, color: '#d97706' } });
      }
      if (res.custom_na_pdb) {
        const naModel = viewer.addModel(res.custom_na_pdb, 'pdb');
        naModel.setStyle({}, {
          stick: { radius: 0.24, color: '#d97706' },
          sphere: { scale: 0.32, color: '#059669' },
        });
      }
      model.setHoverable({}, true, (atom) => {
        if (!atom) return;
        const ss = atom.ss === 'h' ? 'α-Helix' : (atom.ss === 's' ? 'β-Sheet' : 'Coil');
        setHover(`${atom.resn} ${atom.resi} (Chain ${atom.chain}) · ${ss}`);
      }, () => setHover(''));
      viewer.zoomTo();
      viewer.rotate(18, 'x');
      viewer.rotate(-22, 'y');
      return;
    }

    const coords = activeFold?.coords || [];
    const residues = res.residues || [];
    const contacts = activeFold?.contacts || [];
    const scale = 2.0;
    const pts = coords.map((p) => [p[0] * scale, p[1] * scale, p[2] * scale]);
    if (!pts.length) return;

    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const cz = pts.reduce((s, p) => s + p[2], 0) / pts.length;
    const centered = pts.map((p) => [p[0] - cx, p[1] - cy, p[2] - cz]);

    for (let i = 0; i < centered.length - 1; i++) {
      viewer.addCylinder({
        start: { x: centered[i][0], y: centered[i][1], z: centered[i][2] },
        end: { x: centered[i + 1][0], y: centered[i + 1][1], z: centered[i + 1][2] },
        radius: 0.16,
        color: isDarkBg ? '#64748b' : '#475569',
        fromCap: 1,
        toCap: 1,
      });
    }

    contacts.forEach(([i, j]) => {
      if (!centered[i] || !centered[j]) return;
      drawDashedTube(viewer, centered[i], centered[j], isDarkBg ? '#22d3ee' : '#0369a1', 0.085, 5);
      viewer.addLabel('H–H', {
        position: {
          x: (centered[i][0] + centered[j][0]) / 2,
          y: (centered[i][1] + centered[j][1]) / 2 + 0.35,
          z: (centered[i][2] + centered[j][2]) / 2,
        },
        fontSize: 10,
        fontColor: isDarkBg ? '#22d3ee' : '#0369a1',
        backgroundColor: lblBg,
        backgroundOpacity: 0.9,
        borderThickness: 0.8,
        borderColor: lblBorder,
        inFront: true,
      });
    });

    centered.forEach((p, idx) => {
      const r = residues[idx] || { code: '?', hydrophobic: false };
      viewer.addSphere({
        center: { x: p[0], y: p[1], z: p[2] },
        radius: r.hydrophobic ? 0.54 : 0.44,
        color: r.hydrophobic ? (isDarkBg ? '#22d3ee' : '#1d4ed8') : (isDarkBg ? '#cbd5e1' : '#94a3b8'),
      });
      viewer.addLabel(`${r.code}${idx + 1}`, {
        position: { x: p[0], y: p[1] + 0.72, z: p[2] },
        fontSize: 10.5,
        fontColor: r.hydrophobic ? (isDarkBg ? '#67e8f9' : '#1d4ed8') : (isDarkBg ? '#f1f5f9' : '#0f172a'),
        backgroundColor: lblBg,
        backgroundOpacity: 0.85,
        borderColor: isDarkBg ? 'rgba(255,255,255,0.18)' : '#cbd5e1',
        borderThickness: 0.6,
        inFront: true,
      });
    });
    setHover('');
    viewer.zoomTo();
    viewer.zoom(0.86);
    viewer.rotate(24, 'x');
    viewer.rotate(56, 'y');
  }, [viewerMode, pdbKey, activeFold, res.residues, res.custom_pdb, res.custom_pdb_source, res.ss_meta, res.custom_na_pdb, fetchedPdb]);

  return (
    <div className="chem-flagship-root">
      <ChemProvenanceBanner
        title={`3D Protein Folding · ENCCS/qas2023 QUBO (${res.sequence})`}
        executionMode={res.execution_mode}
        solverType={res.solver_type}
        datasetBadge={res.dataset_badge}
        seed={res.seed}
        runtimeMs={res.runtime_ms}
        fallback={res.browser_fallback}
      />

      <div className="cf-grid">
        <aside className="cf-sidebar">
          <div className="cf-sec-hd"><span>Structure &amp; PDB</span><span>OFFLINE</span></div>
          <div className="cf-field">
            <div className="cf-label"><span>3D Ribbon PDB Preset</span></div>
            <select
              className="cf-select"
              value={res.custom_pdb ? '__custom__' : (fetchedPdb ? '__fetched__' : pdbKey)}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '__custom__' || val === '__fetched__') {
                  setViewerMode('ribbon');
                  return;
                }
                setFetchedPdb(null);
                setPdbFetchMsg('');
                setActiveCustomTitle(null);
                setRes((prev) => ({
                  ...prev,
                  custom_pdb: null,
                  custom_pdb_label: null,
                  custom_pdb_source: null,
                  custom_na_pdb: null,
                  custom_na_label: null,
                  ss_meta: null,
                }));
                setPdbKey(val);
                setViewerMode('ribbon');
              }}
            >
              {res.custom_pdb && (
                <option value="__custom__">Active: {res.custom_pdb_label || res.job_label || 'Custom'}</option>
              )}
              {!res.custom_pdb && fetchedPdb && (
                <option value="__fetched__">Fetched: {fetchedPdb.pdb_id}</option>
              )}
              <option value="1CRN">1CRN · Crambin (46 aa, α/β)</option>
              <option value="1L2Y">1L2Y · Trp-Cage (20 aa, α-Helix)</option>
            </select>
            <div style={{ display: 'flex', gap: '4px', marginTop: '4px' }}>
              <input
                className="cf-input"
                style={{ height: '24px', fontSize: '10px', fontFamily: 'monospace', textTransform: 'uppercase' }}
                placeholder="RCSB ID (e.g. 2GB1)"
                value={customPdbInput}
                onChange={(e) => setCustomPdbInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))}
                onKeyDown={(e) => { if (e.key === 'Enter') handleLoadRcsb(); }}
              />
              <button
                type="button"
                className="cf-btn xs"
                style={{ height: '24px' }}
                onClick={handleLoadRcsb}
              >
                Load
              </button>
            </div>
            {pdbFetchMsg && <div style={{ fontSize: '9.5px', color: '#0369a1', fontFamily: 'monospace' }}>{pdbFetchMsg}</div>}
          </div>
          <hr className="cf-hr" />
          <div className="cf-sec-hd"><span>Quantum HP-QAOA Solver</span></div>
          <div className="cf-field">
            <div className="cf-label"><span>QUBO Encoding Mode</span></div>
            <select
              className="cf-select"
              value={encodingMode}
              onChange={(e) => {
                const nextEnc = e.target.value;
                const nextMax = nextEnc === 'enccs_18q_subspace' ? 6 : 8;
                const nextRaw = chainInput.slice(0, nextMax);
                const nextMix = nextEnc === 'enccs_18q_subspace' ? 'xy_mixer' : mixerType;
                setEncodingMode(nextEnc);
                setChainInput(nextRaw);
                setMixerType(nextMix);
                runChainFold({ rawChain: nextRaw, mixer_type: nextMix, encoding_mode: nextEnc });
              }}
            >
              <option value="compact_turn">Compact 4–8Q Turn (Fast)</option>
              <option value="enccs_18q_subspace">Full 18Q ENCCS Subspace</option>
            </select>
          </div>
          <div className="cf-field">
            <div className="cf-label"><span>Sequence Preset (H/P)</span></div>
            <select
              className="cf-select"
              value={HP_FOLDING_PRESETS.some((p) => p.sequence === sequence) ? sequence : 'custom'}
              onChange={(e) => {
                if (e.target.value !== 'custom') {
                  const next = is18qSelected ? e.target.value.slice(0, 6) : e.target.value;
                  setChainInput(next);
                  runChainFold({ rawChain: next });
                }
              }}
            >
              {HP_FOLDING_PRESETS.map((p) => (
                <option key={p.id} value={p.sequence}>{p.label}</option>
              ))}
              <option value="custom">Custom HP / AA chain</option>
            </select>
          </div>
          <div className="cf-field">
            <div className="cf-label"><span>Chain (4–{maxChainLen} AA or H/P)</span><span>{chainInput.length} aa</span></div>
            <input
              className="cf-input"
              style={{ fontFamily: 'monospace', textTransform: 'uppercase' }}
              value={chainInput}
              placeholder="e.g. HHPPHH or MKTIIALS"
              onChange={(e) => setChainInput(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, maxChainLen))}
              onKeyDown={(e) => { if (e.key === 'Enter') runChainFold(); }}
            />
            {chainInfo.mapped && chainInfo.hp && (
              <span style={{ fontSize: '9.5px', color: '#0369a1', fontFamily: 'monospace' }}>
                Mapped HP: <strong>{chainInfo.hp}</strong>
              </span>
            )}
            {!chainInfo.mapped && /^H+$/.test(chainInfo.hp) && chainInfo.hp.length >= 4 && (
              <span style={{ fontSize: '9.5px', color: '#64748b' }}>
                All-H chain folds into the tightest compact hydrophobic cluster.
              </span>
            )}
          </div>
          <div className="cf-field">
            <div className="cf-label"><span>QAOA Depth (p)</span><span>p = {pLayers}</span></div>
            <input type="range" min={1} max={4} step={1} className="cf-range" value={pLayers} onChange={(e) => setPLayers(Number(e.target.value))} />
          </div>
          <div className="cf-field">
            <div className="cf-label"><span>Mixer Hamiltonian</span></div>
            <select
              className="cf-select"
              value={mixerType}
              disabled={is18qSelected}
              onChange={(e) => {
                const next = e.target.value;
                setMixerType(next);
                execute({ sequence, p_layers: pLayers, mixer_type: next, init_method: initMethod, annealing_schedule: schedule, shots, seed, encoding_mode: encodingMode });
              }}
            >
              <option value="xy_mixer">XY-Mixer (Constraint-Preserving)</option>
              <option value="x_mixer">Standard X-Mixer (Unconstrained)</option>
            </select>
            {is18qSelected && (
              <span style={{ fontSize: '9.5px', color: '#0369a1' }}>Exact 18Q subspace requires one-hot XY-Mixer (K₃ ring blocks).</span>
            )}
          </div>
          <div className="cf-field">
            <div className="cf-label"><span>Parameter Initialization</span></div>
            <select className="cf-select" value={initMethod} onChange={(e) => setInitMethod(e.target.value)}>
              <option value="annealing">Quantum Annealing Warm-Start</option>
              <option value="grid_search">p=1 Grid-Search Warm-Start</option>
              <option value="random">Random Angles</option>
            </select>
          </div>
          {initMethod === 'annealing' && (
            <div className="cf-field">
              <div className="cf-label"><span>Trotter Schedule</span></div>
              <select className="cf-select" value={schedule} onChange={(e) => setSchedule(e.target.value)}>
                <option value="linear">Linear Ramp</option>
                <option value="cosine">Cosine Ramp</option>
              </select>
            </div>
          )}
          <div className="cf-field">
            <div className="cf-label"><span>Sampling Mode</span></div>
            <select className="cf-select" value={shots} onChange={(e) => setShots(Number(e.target.value))}>
              <option value={0}>Statevector (noiseless)</option>
              <option value={512}>Shot-based (512 shots)</option>
              <option value={2048}>Shot-based (2048 shots)</option>
            </select>
          </div>
          <div className="cf-field">
            <div className="cf-label"><span>Random Seed</span></div>
            <input type="number" className="cf-input" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 42)} />
          </div>

          <button
            type="button"
            className="cf-btn primary"
            disabled={busy}
            onClick={() => runChainFold()}
          >
            {busy ? 'Running QAOA…' : (is18qSelected ? 'Fold (18Q XY-Subspace)' : 'Fold with QAOA')}
          </button>

          <div style={{ display: 'flex', gap: '6px' }}>
            <button type="button" className="cf-btn xs" style={{ flex: 1 }} onClick={() => openQasmInComposer(res.qasm_export, `HP_Folding_${res.sequence}`, navigate)}>
              OpenQASM → Composer
            </button>
            <button type="button" className="cf-btn xs" onClick={() => downloadText(`hp_folding_${res.sequence}.json`, JSON.stringify(res, null, 2), 'application/json')}>
              JSON
            </button>
          </div>

          <div className="cf-note">
            <strong style={{ color: '#0369a1' }}>ENCCS Coord-QUBO:</strong> {res.coord_qubo_summary?.coord_qubo_bits}Q full parity-split encoding (<code>Dn=[{res.coord_qubo_summary?.dn_cardinality_vector?.join(',')}]</code>, {res.coord_qubo_summary?.one_hot_reduction_factor}× reduction).
          </div>
        </aside>

        <div className="cf-canvas">
          <BioEntityJobBuilder
            module="hp_folding_3d"
            titleDefault="Custom Protein Folding Job"
            examples={FOLDING_EXAMPLES}
            solverParams={{ encoding_mode: encodingMode, p_layers: pLayers, mixer_type: mixerType, init_method: initMethod, annealing_schedule: schedule, shots, seed }}
            activeCustomTitle={activeCustomTitle}
            onJobComplete={(jobRes, jobRec) => {
              setFetchedPdb(null);
              setPdbFetchMsg('');
              setRes(jobRes);
              setActiveCustomTitle(jobRec?.title || jobRes.job_label || 'Custom');
              if (jobRes.sequence) setSequence(jobRes.sequence);
              if (jobRes.full_aa_sequence) setChainInput(jobRes.full_aa_sequence.slice(0, maxChainLen));
              setViewerMode('ribbon');
              setPoseMode('qaoa');
            }}
            onResetToPreset={() => {
              setActiveCustomTitle(null);
              setFetchedPdb(null);
              setSequence('HHPPHH');
              setChainInput('HHPPHH');
              setViewerMode('ribbon');
              execute({ sequence: 'HHPPHH', p_layers: pLayers, mixer_type: mixerType, init_method: initMethod, annealing_schedule: schedule, shots, seed, encoding_mode: encodingMode });
            }}
          />

          {res.custom_job && res.full_aa_sequence && (
            <div className="cf-note" style={{ borderColor: '#bae6fd', background: '#f0f9ff', color: '#0c4a6e' }}>
              <strong style={{ color: '#0369a1' }}>Custom AA → HP Map:</strong>{' '}
              <code>{res.full_aa_sequence.slice(0, 48)}{res.full_aa_sequence.length > 48 ? '…' : ''}</code> →{' '}
              <code>{res.full_hp_sequence.slice(0, 48)}{res.full_hp_sequence.length > 48 ? '…' : ''}</code>{' '}
              ({res.hydrophobic_pct}% H) · QAOA Window [{res.qaoa_window?.start}:{res.qaoa_window?.end}] = <strong>{res.qaoa_window?.aa}</strong> → <strong>{res.qaoa_window?.hp}</strong>
              {res.ss_meta && (
                <span> · 3D SS: <strong>{res.ss_meta.helix_pct}% α</strong> / <strong>{res.ss_meta.sheet_pct}% β</strong> / <strong>{res.ss_meta.coil_pct}% coil</strong> ({res.ss_meta.method})</span>
              )}
            </div>
          )}

          {is18qSelected && res.browser_fallback && (
            <div className="cf-warn">
              <strong>Offline Browser Fallback:</strong> Full 18Q ENCCS XY-subspace evolution runs on the FastAPI backend. Showing Compact 4–8Q turn preview offline.
            </div>
          )}

          <div className="cf-kpi-grid">
            <div className="cf-kpi">
              <div className="cf-kpi-lbl">Native Ground Energy</div>
              <div className="cf-kpi-val emerald">{res.native_fold?.energy?.toFixed(2)}</div>
              <div className="cf-kpi-sub">{res.native_fold?.contacts?.length || 0} H–H contacts ({res.native_fold?.total_saw_conformations} walks)</div>
            </div>
            <div className="cf-kpi">
              <div className="cf-kpi-lbl">QAOA Best Valid</div>
              <div className="cf-kpi-val cyan">{res.qaoa_fold?.energy?.toFixed(2)}</div>
              <div className="cf-kpi-sub">Expected ⟨E⟩ = {res.expected_energy?.toFixed(3)}</div>
            </div>
            <div className="cf-kpi">
              <div className="cf-kpi-lbl">Feasibility Rate</div>
              <div className={`cf-kpi-val ${res.feasibility_rate_pct >= 80 ? 'emerald' : 'amber'}`}>{res.feasibility_rate_pct?.toFixed(1)}%</div>
              <div className="cf-kpi-sub">One-hot valid: {res.one_hot_rate_pct?.toFixed(1)}%</div>
            </div>
            <div className="cf-kpi">
              <div className="cf-kpi-lbl">Active Circuit</div>
              <div className="cf-kpi-val ocean">{res.n_qubits}Q · p={res.p_layers}</div>
              <div className="cf-kpi-sub">
                {res.subspace_18q
                  ? `XY-Subspace (${res.subspace_size} states)`
                  : `${res.mixer_type === 'xy_mixer' ? 'XY-Mixer' : 'X-Mixer'} · ${res.init_method}`}
              </div>
            </div>
          </div>

          <CfCard
            title="3D Protein Structure Viewport (3Dmol.js WebGL)"
            subtitle="Switch between bundled X-ray/NMR protein ribbons and the 3D Quantum HP Lattice conformation"
            actions={
              <>
                <button type="button" className={`cf-btn xs ${viewerMode === 'ribbon' ? 'active' : ''}`} onClick={() => setViewerMode('ribbon')}>
                  3D Protein Ribbon (PDB)
                </button>
                <button type="button" className={`cf-btn xs ${viewerMode === 'lattice' ? 'active' : ''}`} onClick={() => setViewerMode('lattice')}>
                  Quantum HP Lattice (QAOA)
                </button>
                {viewerMode === 'lattice' && (
                  <>
                    <button type="button" className={`cf-btn xs ${poseMode === 'qaoa' ? 'active' : ''}`} onClick={() => setPoseMode('qaoa')}>QAOA Pose</button>
                    <button type="button" className={`cf-btn xs ${poseMode === 'native' ? 'active' : ''}`} onClick={() => setPoseMode('native')}>Exact Native</button>
                  </>
                )}
                <button
                  type="button"
                  className="cf-btn xs"
                  onClick={() => downloadCsv(`hp_coords_${res.sequence}.csv`, ['residue_idx', 'code', 'x', 'y', 'z'], (activeFold?.coords || []).map((c, i) => [i + 1, res.residues[i]?.code, c[0], c[1], c[2]]))}
                >
                  Download CSV
                </button>
              </>
            }
          >
            <Mol3DViewer
              renderScene={renderScene}
              height={405}
              snapshotName={`protein_folding_${viewerMode}_${viewerMode === 'ribbon' ? (res.custom_pdb ? (res.job_label || 'custom').replace(/[^A-Za-z0-9_-]/g, '_') : (fetchedPdb?.pdb_id || pdbKey)) : res.sequence}.png`}
              showSlab
              hudTopLeft={
                viewerMode === 'ribbon' ? (
                  <span>
                    <strong style={{ color: '#1d4ed8' }}>{res.custom_pdb_label || fetchedPdb?.label || PDB_PRESETS[pdbKey]?.label}</strong>
                    {res.custom_pdb_source === 'GENERATED_BACKBONE'
                      ? ` · Predicted Backbone (${res.ss_meta?.helix_pct ?? 0}% α, ${res.ss_meta?.sheet_pct ?? 0}% β)`
                      : (res.custom_pdb ? ' · Uploaded PDB' : (fetchedPdb ? ` · ${fetchedPdb.source}` : ' · Bundled Reference'))}
                  </span>
                ) : (
                  <span>{poseMode === 'native' ? 'Exact SAW Native' : `QAOA |${res.qaoa_fold?.bitstring}⟩`} · E = <strong style={{ color: '#047857' }}>{activeFold?.energy?.toFixed(2)}</strong> · {activeFold?.contacts?.length || 0} H–H</span>
                )
              }
              hudBottomRight={
                viewerMode === 'ribbon' ? (
                  <>
                    <span><span style={{ color: '#1d4ed8' }}>▬</span> α-Helix</span>
                    <span><span style={{ color: '#0284c7' }}>▬</span> β-Sheet</span>
                    <span><span style={{ color: '#64748b' }}>▬</span> Coil</span>
                    {!res.custom_pdb && !fetchedPdb && pdbKey === '1CRN' && <span><span style={{ color: '#d97706' }}>▬</span> S–S Bridge</span>}
                    {res.custom_na_pdb && <span><span style={{ color: '#d97706' }}>●</span> {res.custom_na_label || 'DNA/RNA'}</span>}
                  </>
                ) : (
                  <>
                    <span><span style={{ color: '#1d4ed8' }}>●</span> Hydrophobic (H)</span>
                    <span><span style={{ color: '#64748b' }}>●</span> Polar (P)</span>
                    <span><span style={{ color: '#0369a1' }}>┄</span> H–H Tube</span>
                  </>
                )
              }
            />
          </CfCard>

          <div className="cf-row-2">
            <CfCard
              title="QAOA Energy vs. Iteration"
              subtitle={`COBYLA trace (${res.mixer_type === 'xy_mixer' ? 'XY-Mixer' : 'X-Mixer'}, ${res.init_method})`}
              actions={
                <button
                  type="button"
                  className="cf-btn xs"
                  onClick={() => downloadCsv(`hp_convergence_${res.sequence}.csv`, ['step', 'energy'], (res.convergence_trace || []).map((pt) => [pt.step, pt.energy]))}
                >
                  Download CSV
                </button>
              }
            >
              <CfLineChart
                xLabel="Optimizer Step"
                yLabel="⟨H_cost⟩"
                series={[
                  { label: 'QAOA Expected Energy', color: '#1d4ed8', points: (res.convergence_trace || []).map((pt) => ({ x: pt.step, y: pt.energy })) },
                  { label: 'Exact Native Ground', color: '#047857', dashed: true, points: (res.convergence_trace || []).length ? [{ x: 1, y: nativeEnergy }, { x: res.convergence_trace[res.convergence_trace.length - 1].step, y: nativeEnergy }] : [] },
                ]}
              />
            </CfCard>

            <CfCard
              title="Sampled Conformation Histogram"
              subtitle="Top measured bitstrings flagged by valid self-avoiding-walk status"
              actions={
                <button
                  type="button"
                  className="cf-btn xs"
                  onClick={() => downloadCsv(`hp_histogram_${res.sequence}.csv`, ['bitstring', 'prob', 'energy', 'hp_energy', 'valid', 'overlaps'], (res.histogram || []).map((h) => [h.bitstring, h.prob, h.energy, h.hp_energy, h.valid, h.overlaps]))}
                >
                  Download CSV
                </button>
              }
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '220px', overflowY: 'auto', paddingRight: '4px' }}>
                {(res.histogram || []).slice(0, 10).map((h) => {
                  const isNative = h.valid && Number(h.energy) <= nativeEnergy + 1e-6;
                  return (
                    <div key={h.bitstring} className={`cf-hist-row ${h.bitstring.length > 10 ? 'wide' : ''}`}>
                      <span style={{ color: !h.valid ? '#b45309' : (isNative ? '#047857' : '#0f172a'), fontWeight: isNative ? 700 : 500 }}>
                        |{h.bitstring}⟩
                      </span>
                      <div className="cf-bar-track">
                        <div style={{ width: `${Math.max(2, (h.prob / maxProb) * 100)}%`, height: '100%', background: !h.valid ? '#d97706' : (isNative ? '#059669' : '#1d4ed8') }} />
                      </div>
                      <span style={{ textAlign: 'right', color: '#334155' }}>{(h.prob * 100).toFixed(1)}%</span>
                      <span style={{ textAlign: 'right', color: !h.valid ? '#b45309' : (isNative ? '#047857' : '#334155'), fontWeight: isNative ? 700 : 500 }}>
                        {h.valid ? `E=${h.energy}${isNative ? '★' : ''}` : 'Invalid'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </CfCard>
          </div>

          <CfCard
            title="Method Comparison — QAOA vs. Simulated Annealing vs. Exact Brute-Force"
            subtitle="Side-by-side comparison on identical HP chain sequence"
            actions={
              <button
                type="button"
                className="cf-btn xs"
                onClick={() => downloadCsv(`hp_comparison_${res.sequence}.csv`, ['method', 'best_energy', 'hp_contacts', 'expected_energy', 'feasibility_pct', 'one_hot_pct', 'runtime_ms', 'bitstring'], (res.comparison || []).map((c) => [c.method, c.best_energy, c.hp_contacts, c.expected_energy, c.feasibility_pct, c.one_hot_pct, c.runtime_ms, c.bitstring]))}
              >
                Download CSV
              </button>
            }
          >
            <div className="cf-table-wrap">
              <table className="cf-table">
                <thead>
                  <tr>
                    <th>Method</th>
                    <th>Best E</th>
                    <th>H–H Contacts</th>
                    <th>Expected ⟨E⟩</th>
                    <th>SAW Feasibility</th>
                    <th>One-Hot Valid</th>
                    <th>Runtime</th>
                    <th>State / Info</th>
                  </tr>
                </thead>
                <tbody>
                  {(res.comparison || []).map((row) => (
                    <tr key={row.method}>
                      <td style={{ color: '#0f172a', fontFamily: 'inherit', fontWeight: 600 }}>{row.method}</td>
                      <td style={{ color: '#1d4ed8', fontWeight: 700 }}>{Number(row.best_energy).toFixed(2)}</td>
                      <td>{row.hp_contacts}</td>
                      <td>{Number(row.expected_energy).toFixed(3)}</td>
                      <td style={{ color: row.feasibility_pct >= 80 ? '#047857' : '#b45309', fontWeight: 600 }}>{Number(row.feasibility_pct).toFixed(1)}%</td>
                      <td>{Number(row.one_hot_pct).toFixed(1)}%</td>
                      <td>{Number(row.runtime_ms).toFixed(2)} ms</td>
                      <td style={{ color: '#475569' }}>{row.bitstring}</td>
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
