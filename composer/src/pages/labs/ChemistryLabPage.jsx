import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import LabHeader from '../../components/labs/common/LabHeader';
import GuidedLabDrawer from '../../components/labs/common/GuidedLabDrawer';
import UnifiedNavbar from '../../components/shared/UnifiedNavbar';
import PeriodicTableWorkbench from '../../components/labs/chemistry/PeriodicTableWorkbench';
import ChemistryExportModal from '../../components/labs/chemistry/ChemistryExportModal';
import ChemistryViewport3D from '../../components/labs/chemistry/ChemistryViewport3D';
import SurfaceDialogModal from '../../components/labs/chemistry/SurfaceDialogModal';
import CoordEditorModal from '../../components/labs/chemistry/CoordEditorModal';
import ChemistryOutputTabs from '../../components/labs/chemistry/ChemistryOutputTabs';
import {
  fetchFrequencies,
  fetchOrbitals,
  fetchRelaxGeometry,
  fetchSurfaceCube,
  formatAtomsToXyz,
} from '../../components/labs/chemistry/ChemistryApiClient';
import { parseGaussianCube } from '../../quantum-engine/labs/cubeParser';
import {
  BASIS_SETS,
  BENCHMARK_MOLECULES,
  CHEMISTRY_WORKFLOWS,
  MOLECULES,
  PERIODIC_MAP,
  SOLVENT_ENVIRONMENTS,
  calculateExcitedStatesVqd,
  calculateFciEnergy,
  calculateHfEnergy,
  calculateVibrationalFrequency,
  computeQwcMeasurementGroups,
  convertEnergyUnits,
  exportVqeCircuitToQasm,
  generateChemistryNotebookJson,
  getMolecule,
  getPauliDecomposition,
  isolateActiveSpace,
  parseSmilesToMolecule,
  parseXyzToMolecule,
  runChemistryWorkflow,
  simulateVqeConvergence,
  sweepPes,
} from '../../quantum-engine/labs/chemistry-engine';
import { qasmToCircuit } from '../../quantum-engine/qasm-parser';
import { useCircuitStore } from '../../stores/circuitStore';
import useNotebookStore from '../../stores/notebookStore';
import { inspectUploadedFiles, runLabTrack } from '../../quantum-engine/labs/universal-labs-api';
import { DownloadArtifactBar } from '../../components/labs/common/OutputChartPack';
import ChemBioWorkbench from '../../components/labs/chem-bio/ChemBioWorkbench';
import { CHEM_BIO_TABS } from '../../components/labs/chem-bio/chemBioTabs';
import '../../styles/labs.css';
import '../../styles/chemistry-ide.css';

const QUICK_SMALL_PRESETS = ['H2', 'H2O', 'HeHPlus', 'LiH', 'CH4', 'NH3', 'CO'];

function triggerDownload(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function EyeIcon({ visible }) {
  return visible ? (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8z" />
      <circle cx="8" cy="8" r="2" />
    </svg>
  ) : (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d="M2 2l12 12M6.2 4A6.2 6.2 0 0 1 8 3.5c4.1 0 6.5 4.5 6.5 4.5a11 11 0 0 1-2 2.6M4 5.5A11 11 0 0 0 1.5 8S3.9 12.5 8 12.5c1.1 0 2.1-.3 3-.7" />
    </svg>
  );
}

function LockIcon({ locked }) {
  return locked ? (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
      <rect x="3.5" y="7" width="9" height="6.5" rx="1.2" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  ) : (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
      <rect x="3.5" y="7" width="9" height="6.5" rx="1.2" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 4.7-1.2" />
    </svg>
  );
}

export default function ChemistryLabPage({ session }) {
  const navigate = useNavigate();
  const [suiteTab, setSuiteTab] = useState('core_vqe');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [periodicWorkbenchOpen, setPeriodicWorkbenchOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [surfaceDialogOpen, setSurfaceDialogOpen] = useState(false);
  const [coordEditorOpen, setCoordEditorOpen] = useState(false);

  const [selectedMoleculeId, setSelectedMoleculeId] = useState('H2O');
  const [customMolecule, setCustomMolecule] = useState(null);
  const [smilesInput, setSmilesInput] = useState('O');
  const [smilesError, setSmilesError] = useState(null);
  const fileInputRef = useRef(null);

  const mol = useMemo(() => {
    if (selectedMoleculeId === 'custom' && customMolecule) return customMolecule;
    return getMolecule(selectedMoleculeId) || MOLECULES.H2O || BENCHMARK_MOLECULES.Aspirin;
  }, [selectedMoleculeId, customMolecule]);

  const [netCharge, setNetCharge] = useState(0);
  const [spinMultiplicity, setSpinMultiplicity] = useState(1);
  const [hfMethod, setHfMethod] = useState('RHF');
  const [basisSet, setBasisSet] = useState('STO-3G');
  const [solvent, setSolvent] = useState('vacuum');
  const [bondLength, setBondLength] = useState(mol.eqBondLength || 0.96);
  const [activeWorkflow, setActiveWorkflow] = useState('ground_state');
  const [casElectrons, setCasElectrons] = useState(mol.activeElectrons || 4);
  const [casOrbitals, setCasOrbitals] = useState(mol.activeOrbitals || 4);
  const [qubitTapering, setQubitTapering] = useState(true);
  const [fermionMapper, setFermionMapper] = useState('parity');
  const [ansatz, setAnsatz] = useState('UCCSD');
  const [optimizer, setOptimizer] = useState('SLSQP');
  const [hardwareBackend, setHardwareBackend] = useState('gpu_mps');
  const [energyUnit, setEnergyUnit] = useState('hartrees');
  const [maxIter] = useState(25);

  const [inspectorTab, setInspectorTab] = useState('orbitals');
  const [outputTab, setOutputTab] = useState('vqe');

  const [backendSimMeta, setBackendSimMeta] = useState(null);
  const [backendSimError, setBackendSimError] = useState(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simPhase, setSimPhase] = useState('idle');
  const [currentIter, setCurrentIter] = useState(0);
  const [liveEnergy, setLiveEnergy] = useState(null);
  const [liveConvergence, setLiveConvergence] = useState([]);
  const simIntervalRef = useRef(null);

  const [pyChemRes, setPyChemRes] = useState(null);
  const [pyChemBusy, setPyChemBusy] = useState(false);

  const [orbitalsData, setOrbitalsData] = useState(null);
  const [orbitalsBusy, setOrbitalsBusy] = useState(false);
  const [selectedMoIdx, setSelectedMoIdx] = useState(null);

  const [cubeMeta, setCubeMeta] = useState(null);
  const [cubeParsed, setCubeParsed] = useState(null);
  const [surfaceBusy, setSurfaceBusy] = useState(false);
  const [surfaceConfig, setSurfaceConfig] = useState({
    surfaceType: 'mo',
    moIndex: null,
    spinChannel: 'alpha',
    colorBy: 'none',
    colormap: 'balance',
    phasePalette: 'red_blue',
    resolution: 'low',
    isovalue: 0.03,
    smoothing: 1,
    opacity: 0.65,
    style: 'solid',
  });

  const [freqResult, setFreqResult] = useState(null);
  const [freqBusy, setFreqBusy] = useState(false);
  const [freqParams, setFreqParams] = useState({ scaleFactor: 1.0, peakWidth: 40, amplitude: 1.0 });
  const [selectedModeIdx, setSelectedModeIdx] = useState(0);
  const [isVibPlaying, setIsVibPlaying] = useState(false);
  const [vibPhase, setVibPhase] = useState(0);

  const [relaxResult, setRelaxResult] = useState(null);
  const [relaxBusy, setRelaxBusy] = useState(false);
  const [frameIdx, setFrameIdx] = useState(0);
  const [isPlayingFrames, setIsPlayingFrames] = useState(false);

  const [runHistory, setRunHistory] = useState([]);
  const jobCounterRef = useRef(1);
  const initFetchedRef = useRef(false);
  const orbReqIdRef = useRef(0);

  const [display, setDisplay] = useState({
    style: 'ball_stick',
    surfaces: true,
    labels: false,
    partialCharges: false,
    dipole: false,
    closeContacts: true,
    vibVectors: true,
    axes: true,
  });
  const [viewConfig, setViewConfig] = useState({
    atomScale: 1.0,
    bondScale: 1.0,
    opacity: 1.0,
    showMultipleBonds: true,
    showHydrogens: true,
  });
  const [splitMode, setSplitMode] = useState('single');
  const [rotX, setRotX] = useState(0.28);
  const [rotY, setRotY] = useState(-0.36);
  const [zoom, setZoom] = useState(1.0);
  const [autoRotate, setAutoRotate] = useState(false);
  const [hoveredAtomIdx, setHoveredAtomIdx] = useState(null);
  const [selectedAtomIdx, setSelectedAtomIdx] = useState(null);
  const [layerState, setLayerState] = useState({
    molecule: { visible: true, locked: false },
    surface: { visible: true, locked: false },
  });

  const pushHistory = (jobType, mode, result, fallback = false) => {
    const id = jobCounterRef.current++;
    const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setRunHistory((prev) => [{ id, molecule: mol.formula || mol.name, jobType, mode, result, fallback, timestamp: ts }, ...prev.slice(0, 29)]);
  };

  const simOptsMemo = useMemo(() => ({
    basisSet,
    solvent,
    casElectrons,
    casOrbitals,
    charge: netCharge,
    multiplicity: spinMultiplicity,
    qubitTapering,
    fermionMapper,
    ansatz,
    optimizer,
    hardwareBackend,
  }), [basisSet, solvent, casElectrons, casOrbitals, netCharge, spinMultiplicity, qubitTapering, fermionMapper, ansatz, optimizer, hardwareBackend]);

  const workflowResult = useMemo(
    () => runChemistryWorkflow(mol, activeWorkflow, { ...simOptsMemo, bondLength }),
    [mol, activeWorkflow, bondLength, simOptsMemo]
  );

  // Auto-load real PySCF orbitals for initial H2O once on mount (quiet fallback if offline)
  useEffect(() => {
    if (initFetchedRef.current) return;
    initFetchedRef.current = true;
    const initMol = MOLECULES.H2O;
    if (!initMol?.atoms) return;
    fetchOrbitals({
      atoms_xyz: formatAtomsToXyz(initMol.atoms, initMol.name),
      preset: 'H2O',
      basis: 'sto3g',
      charge: 0,
      spin: 0,
      method: 'RHF',
    }).then((data) => {
      if (!data) return;
      setOrbitalsData(data);
      if (typeof data.homo_index === 'number' && data.homo_index >= 0) {
        setSelectedMoIdx(data.homo_index);
        setSurfaceConfig((sc) => ({ ...sc, moIndex: data.homo_index }));
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!autoRotate) return undefined;
    let raf;
    const tick = () => {
      if (hoveredAtomIdx === null) setRotY((y) => y + 0.005);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoRotate, hoveredAtomIdx]);

  useEffect(() => {
    if (!isVibPlaying) return undefined;
    let raf;
    const tick = () => {
      setVibPhase((p) => p + 0.12);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isVibPlaying]);

  useEffect(() => {
    if (!isPlayingFrames || !relaxResult?.steps?.length) return undefined;
    const id = setInterval(() => {
      setFrameIdx((idx) => (idx + 1) % relaxResult.steps.length);
    }, 320);
    return () => clearInterval(id);
  }, [isPlayingFrames, relaxResult]);

  useEffect(() => () => {
    if (simIntervalRef.current) clearInterval(simIntervalRef.current);
  }, []);

  const activeSpaceInfo = useMemo(
    () => isolateActiveSpace(mol, { casElectrons, casOrbitals, qubitTapering, basisSet }),
    [mol, casElectrons, casOrbitals, qubitTapering, basisSet]
  );

  const mapperLabel = fermionMapper === 'bravyi_kitaev' ? 'Bravyi-Kitaev' : fermionMapper === 'parity' ? 'Parity' : 'Jordan-Wigner';
  const pauliDecomp = useMemo(
    () => getPauliDecomposition(mol, bondLength, mapperLabel, simOptsMemo),
    [mol, bondLength, mapperLabel, simOptsMemo]
  );
  const qwcGroups = useMemo(
    () => computeQwcMeasurementGroups(mol, bondLength, mapperLabel, simOptsMemo),
    [mol, bondLength, mapperLabel, simOptsMemo]
  );
  const pesData = useMemo(
    () => (outputTab === 'pes' || activeWorkflow === 'pes_dissociation' ? sweepPes(mol, 24, simOptsMemo) : []),
    [mol, outputTab, activeWorkflow, simOptsMemo]
  );
  const vibFreq = useMemo(() => calculateVibrationalFrequency(mol, simOptsMemo), [mol, simOptsMemo]);
  const excitedStatesData = useMemo(
    () => (activeWorkflow === 'excited_states' ? calculateExcitedStatesVqd(mol, bondLength, 2.5, simOptsMemo) : null),
    [mol, bondLength, activeWorkflow, simOptsMemo]
  );

  const displayAtoms = useMemo(() => {
    if (relaxResult?.steps?.length && relaxResult.steps[frameIdx]?.atoms) {
      return relaxResult.steps[frameIdx].atoms;
    }
    return mol.atoms || [];
  }, [mol, relaxResult, frameIdx]);

  const atomsPayloadXyz = (overrideMol = null) => {
    const src = overrideMol || { ...mol, atoms: displayAtoms };
    return formatAtomsToXyz(src.atoms || [], src.name || src.formula || 'Molecule');
  };

  const presetKeyForApi = (m) => {
    const id = String(m?.id || '').toUpperCase();
    if (['H2', 'H2O', 'LIH', 'CH4', 'NH3', 'CO', 'O2'].includes(id)) return id;
    if (id === 'HEHPLUS' || id === 'HEH+') return 'HEH+';
    return null;
  };

  const handleRunOrbitals = async (overrideMol = null) => {
    const reqId = ++orbReqIdRef.current;
    const targetMol = overrideMol || mol;
    const targetAtoms = targetMol.atoms || displayAtoms;
    // Skip doomed PySCF SCF calls for large macromolecules (>36 atoms) and return instant offline estimate
    if (targetAtoms.length > 36) {
      setOrbitalsBusy(false);
      const data = await fetchOrbitals({
        atoms: targetAtoms,
        preset: presetKeyForApi(targetMol) || String(targetMol?.id || 'custom'),
        basis: basisSet.toLowerCase(),
        charge: netCharge,
        spin: Math.max(0, spinMultiplicity - 1),
        method: hfMethod,
      });
      if (reqId !== orbReqIdRef.current) return;
      setOrbitalsData(data);
      return;
    }
    setOrbitalsBusy(true);
    const data = await fetchOrbitals({
      atoms: targetAtoms,
      atoms_xyz: atomsPayloadXyz(targetMol),
      preset: presetKeyForApi(targetMol) || String(targetMol?.id || 'H2O'),
      basis: basisSet.toLowerCase(),
      charge: netCharge,
      spin: Math.max(0, spinMultiplicity - 1),
      method: hfMethod,
    });
    if (reqId !== orbReqIdRef.current) return;
    setOrbitalsData(data);
    setOrbitalsBusy(false);
    if (typeof data.homo_index === 'number' && data.homo_index >= 0) {
      setSelectedMoIdx(data.homo_index);
      setSurfaceConfig((sc) => ({ ...sc, moIndex: data.homo_index }));
    }
    pushHistory(
      `Orbitals (${data.method || hfMethod})`,
      data.browser_fallback ? (data.execution_mode === 'BROWSER_PRESET_FALLBACK' ? 'Offline preset' : 'FF estimate') : `PySCF ${data.method || hfMethod}`,
      data.total_energy ? `${Number(data.total_energy).toFixed(5)} Ha` : `${data.mo_table?.length || 0} MOs`,
      Boolean(data.browser_fallback)
    );
  };

  const handleCalculateSurface = async (override = {}) => {
    const cfg = { ...surfaceConfig, ...override };
    setSurfaceBusy(true);
    const data = await fetchSurfaceCube({
      atoms: displayAtoms,
      atoms_xyz: atomsPayloadXyz(),
      preset: presetKeyForApi(mol) || String(mol?.id || 'H2O'),
      basis: basisSet.toLowerCase(),
      charge: netCharge,
      spin: Math.max(0, spinMultiplicity - 1),
      surface_type: cfg.surfaceType,
      mo_index: cfg.surfaceType === 'mo' ? cfg.moIndex : null,
      spin_channel: cfg.spinChannel,
      resolution: cfg.resolution,
    });
    setCubeMeta(data);
    if (data.cube_text) {
      setCubeParsed(parseGaussianCube(data.cube_text));
      setDisplay((d) => ({ ...d, surfaces: true }));
      setLayerState((ls) => ({ ...ls, surface: { ...ls.surface, visible: true } }));
    } else {
      setCubeParsed(null);
    }
    setSurfaceBusy(false);
    pushHistory(
      `Surface (${cfg.surfaceType.toUpperCase()})`,
      data.browser_fallback ? 'Promol. preview' : 'PySCF cubegen',
      data.grid_shape?.length ? `${data.grid_shape.join('x')} · ${data.mo_label || cfg.surfaceType}` : 'Unavailable',
      Boolean(data.browser_fallback)
    );
  };

  const handleRunFrequencies = async (overrideParams = null) => {
    const fp = overrideParams || freqParams;
    setFreqBusy(true);
    setOutputTab('ir');
    const data = await fetchFrequencies({
      atoms: displayAtoms,
      atoms_xyz: atomsPayloadXyz(),
      preset: presetKeyForApi(mol) || String(mol?.id || 'H2O'),
      basis: basisSet.toLowerCase(),
      charge: netCharge,
      spin: Math.max(0, spinMultiplicity - 1),
      peak_width: fp.peakWidth,
      scale_factor: fp.scaleFactor,
    });
    setFreqResult(data);
    setSelectedModeIdx(0);
    setFreqBusy(false);
    pushHistory(
      'IR Frequencies',
      data.browser_fallback ? 'FF Hessian (offline)' : 'PySCF Hessian',
      data.modes?.length ? `${data.modes.length} modes` : 'Cap >8 atoms',
      Boolean(data.browser_fallback)
    );
  };

  const handleRunRelax = async () => {
    const atomCount = displayAtoms.length;
    setRelaxBusy(true);
    setOutputTab('opt');
    const data = await fetchRelaxGeometry({
      atoms: displayAtoms,
      atoms_xyz: atomsPayloadXyz(),
      preset: presetKeyForApi(mol) || String(mol?.id || 'H2O'),
      basis: basisSet.toLowerCase(),
      charge: netCharge,
      spin: Math.max(0, spinMultiplicity - 1),
      max_steps: 15,
    });
    if (atomCount > 24 && data?.browser_fallback && !data.error_message) {
      data.note = `Molecule has ${atomCount} atoms (interactive PySCF optimization limit is 24 atoms). Showing local classical force-field relaxation.`;
    }
    setRelaxResult(data);
    setFrameIdx(data.steps?.length ? data.steps.length - 1 : 0);
    setRelaxBusy(false);
    pushHistory(
      'Geometry Opt',
      data.browser_fallback ? 'FF relax (offline)' : 'PySCF BFGS',
      data.steps?.length ? `${data.num_steps} steps · ${data.delta_energy_kcal ?? 0} kcal` : 'Unavailable',
      Boolean(data.browser_fallback)
    );
  };

  const handleRunSimulation = async (overrideMol = null, overrideBond = null) => {
    if (simIntervalRef.current) clearInterval(simIntervalRef.current);
    const activeMol = overrideMol && overrideMol.atoms ? overrideMol : mol;
    const activeBond = typeof overrideBond === 'number' ? overrideBond : bondLength;
    const reqActiveE = overrideMol ? (overrideMol.activeElectrons || casElectrons) : casElectrons;
    const reqActiveO = overrideMol ? (overrideMol.activeOrbitals || casOrbitals) : casOrbitals;

    setIsSimulating(true);
    setSimPhase('integrals');
    setCurrentIter(0);
    setLiveConvergence([]);
    setBackendSimError(null);

    const simOpts = { ...simOptsMemo, casElectrons: reqActiveE, casOrbitals: reqActiveO };
    let targetFci = calculateFciEnergy(activeMol, activeBond, simOpts);
    let backendMeta = null;

    const eqB = Number(activeMol.eqBondLength || 1.0);
    const scale = eqB > 0 ? Number(activeBond || eqB) / eqB : 1.0;
    const payload = JSON.stringify({
      atoms: (activeMol.atoms || []).map((a) => ({ element: a.element, x: a.x, y: a.y, z: a.z })),
      basis: basisSet.toLowerCase(),
      charge: netCharge,
      spin: Math.max(0, spinMultiplicity - 1),
      active_electrons: reqActiveE,
      active_orbitals: reqActiveO,
      bond_scale: scale,
      mapper: fermionMapper,
      qubit_tapering: qubitTapering,
      optimizer,
      max_iter: maxIter,
    });

    const activeAtomCount = (activeMol.atoms || []).length;
    if (activeAtomCount > 36) {
      setBackendSimMeta(null);
      setBackendSimError(`PySCF SCF/VQE cap is 36 atoms (${activeAtomCount} loaded — using offline estimate).`);
    } else {
      const urls =
        typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
          ? ['/api/chemistry/simulate', 'http://127.0.0.1:8000/api/chemistry/simulate']
          : ['/api/chemistry/simulate'];

      for (const url of urls) {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 35000) : null;
        try {
          const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller?.signal, body: payload });
          if (timer) clearTimeout(timer);
          if (r.ok) {
            const data = await r.json();
            if (data?.converged && typeof data.total_energy === 'number') {
              backendMeta = data;
              setBackendSimMeta(data);
              setBackendSimError(null);
              targetFci = data.exact_total_energy ?? data.casci_energy_ha;
              break;
            }
          } else {
            const errJson = await r.json().catch(() => null);
            const msg = errJson?.detail || `HTTP ${r.status}`;
            setBackendSimError(String(msg).slice(0, 140));
            if (r.status === 400 || r.status === 422) break;
          }
        } catch (err) {
          if (timer) clearTimeout(timer);
          if (err?.name === 'AbortError') {
            setBackendSimError('PySCF simulation timed out (35s) — using offline estimate.');
            break;
          }
          setBackendSimError(err?.message || 'Backend unreachable');
        }
      }
    }

    if (!backendMeta) setBackendSimMeta(null);

    const trace =
      backendMeta && Array.isArray(backendMeta.vqe_convergence) && backendMeta.vqe_convergence.length
        ? backendMeta.vqe_convergence.map((pt, i) => ({
            iteration: pt.iteration || i + 1,
            energy: Number(pt.energy),
            error_mHa: Number(pt.error_mHa ?? Math.abs(pt.energy - targetFci) * 1000),
            withinChemicalAccuracy: Boolean(pt.withinChemicalAccuracy ?? Math.abs(pt.energy - targetFci) * 1000 <= 1.6),
          }))
        : simulateVqeConvergence(activeMol, activeBond, optimizer, Math.min(14, maxIter), simOpts);

    setSimPhase('optimizing');
    const history = [];
    let idx = 0;
    simIntervalRef.current = setInterval(() => {
      if (idx >= trace.length) {
        clearInterval(simIntervalRef.current);
        simIntervalRef.current = null;
        setSimPhase('converged');
        setIsSimulating(false);
        const finalE = backendMeta?.total_energy ?? history[history.length - 1]?.energy ?? targetFci;
        setLiveEnergy(finalE);
        pushHistory(
          'VQE Energy',
          backendMeta ? 'Qiskit Nature' : 'Offline estimate',
          `${finalE.toFixed(6)} Ha`,
          !backendMeta
        );
        return;
      }
      const pt = trace[idx++];
      history.push(pt);
      setCurrentIter(pt.iteration);
      setLiveEnergy(pt.energy);
      setLiveConvergence([...history]);
    }, 50);
  };

  const handleStopSimulation = () => {
    if (simIntervalRef.current) clearInterval(simIntervalRef.current);
    simIntervalRef.current = null;
    setIsSimulating(false);
    setSimPhase('converged');
  };

  const handleSelectMolecule = (id) => {
    const nextMol = getMolecule(id) || MOLECULES.H2O || BENCHMARK_MOLECULES.Aspirin;
    setSelectedMoleculeId(id);
    setBondLength(nextMol.eqBondLength || 1.0);
    setCasElectrons(nextMol.activeElectrons || nextMol.activeSpace?.electrons || 4);
    setCasOrbitals(nextMol.activeOrbitals || nextMol.activeSpace?.orbitals || 4);
    if (nextMol.smiles) setSmilesInput(nextMol.smiles);
    setSelectedAtomIdx(null);
    setCurrentIter(0);
    setSimPhase('idle');
    setLiveEnergy(null);
    setLiveConvergence([]);
    setBackendSimMeta(null);
    setBackendSimError(null);
    setOrbitalsData(null);
    setCubeMeta(null);
    setCubeParsed(null);
    setFreqResult(null);
    setRelaxResult(null);
    setFrameIdx(0);
    setIsPlayingFrames(false);
    setIsVibPlaying(false);
    // Check atom cap before firing auto-orbitals fetch
    if ((nextMol.atoms || []).length > 36) {
      const reqId = ++orbReqIdRef.current;
      setOrbitalsBusy(false);
      fetchOrbitals({
        atoms: nextMol.atoms || [],
        preset: presetKeyForApi(nextMol) || String(nextMol?.id || 'custom'),
        basis: basisSet.toLowerCase(),
        charge: netCharge,
        spin: Math.max(0, spinMultiplicity - 1),
        method: hfMethod,
      }).then((data) => {
        if (reqId === orbReqIdRef.current && data) setOrbitalsData(data);
      }).catch(() => {});
      return;
    }
    // Immediately fetch real PySCF orbitals for the newly selected molecule
    const reqId = ++orbReqIdRef.current;
    setOrbitalsBusy(true);
    fetchOrbitals({
      atoms: nextMol.atoms || [],
      atoms_xyz: atomsPayloadXyz(nextMol),
      preset: presetKeyForApi(nextMol) || String(nextMol?.id || 'H2O'),
      basis: basisSet.toLowerCase(),
      charge: netCharge,
      spin: Math.max(0, spinMultiplicity - 1),
      method: hfMethod,
    }).then((data) => {
      if (reqId !== orbReqIdRef.current || !data) return;
      setOrbitalsData(data);
      setOrbitalsBusy(false);
      if (typeof data.homo_index === 'number' && data.homo_index >= 0) {
        setSelectedMoIdx(data.homo_index);
        setSurfaceConfig((sc) => ({ ...sc, moIndex: data.homo_index }));
      }
    }).catch(() => {
      if (reqId === orbReqIdRef.current) setOrbitalsBusy(false);
    });
  };

  const handleParseSmiles = () => {
    if (!smilesInput.trim()) return;
    try {
      setSmilesError(null);
      setBackendSimMeta(null);
      setBackendSimError(null);
      const parsedMol = parseSmilesToMolecule(smilesInput.trim(), { charge: netCharge });
      setCustomMolecule(parsedMol);
      setSelectedMoleculeId('custom');
      setBondLength(parsedMol.eqBondLength || 1.4);
      setRelaxResult(null);
      setFreqResult(null);
      setCubeParsed(null);
      setOrbitalsData(null);
      handleRunSimulation(parsedMol, parsedMol.eqBondLength || 1.4);
      handleRunOrbitals(parsedMol);
    } catch (err) {
      setSmilesError(`Invalid SMILES: ${err.message}`);
    }
  };

  const handleApplyCoords = (newAtoms) => {
    const counts = {};
    let totalZ = 0;
    newAtoms.forEach((a) => {
      counts[a.element] = (counts[a.element] || 0) + 1;
      totalZ += PERIODIC_MAP[a.element]?.z || 6;
    });
    const formula = Object.entries(counts).map(([el, c]) => `${el}${c > 1 ? c : ''}`).join('');
    const editedMol = {
      ...mol,
      id: `custom-${Date.now().toString(36)}`,
      name: `${mol.name || formula} (edited)`,
      formula,
      electronCount: Math.max(0, totalZ - netCharge),
      charge: netCharge,
      atoms: newAtoms.map((a) => ({ ...a, radius: a.element === 'H' ? 6 : 10, color: PERIODIC_MAP[a.element]?.color || '#64748b' })),
      bonds: [],
      bondOrders: [],
      isCustom: true,
    };
    setCustomMolecule(editedMol);
    setSelectedMoleculeId('custom');
    setBackendSimMeta(null);
    setRelaxResult(null);
    setCubeParsed(null);
    handleRunOrbitals(editedMol);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    setPyChemBusy(true);
    try {
      const insp = await inspectUploadedFiles([file], { modalityHint: 'chem_bio' });
      const pyRes = await runLabTrack('phd', 'chemistry', { artifact_id: insp.artifact_id, basis: basisSet.toLowerCase() });
      setPyChemRes(pyRes);
    } catch {
      // Browser XYZ/SDF parser continues below
    } finally {
      setPyChemBusy(false);
    }
    if (['.pdb', '.fcidump', '.hdf5', '.h5', '.fasta'].some((ext) => lower.endsWith(ext))) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = ev.target?.result;
        if (!text) return;
        let parsedMol;
        if (lower.endsWith('.xyz')) {
          parsedMol = parseXyzToMolecule(text);
        } else if (lower.endsWith('.smi')) {
          const first = String(text).trim().split(/\r?\n/)[0]?.split(/\s+/)[0];
          parsedMol = parseSmilesToMolecule(first || 'O', { charge: netCharge });
        } else {
          const lines = String(text).split(/\r?\n/);
          const nAtoms = parseInt((lines[3] || '').slice(0, 3).trim(), 10);
          const nBonds = parseInt((lines[3] || '').slice(3, 6).trim(), 10);
          if (Number.isNaN(nAtoms) || nAtoms <= 0) throw new Error('Unsupported structure file format.');
          const parsedAtoms = [];
          for (let i = 4; i < Math.min(lines.length, 4 + nAtoms); i++) {
            const p = (lines[i] || '').trim().split(/\s+/);
            if (p.length >= 4) {
              const elem = p[3].charAt(0).toUpperCase() + p[3].slice(1).toLowerCase();
              parsedAtoms.push({ element: elem, x: parseFloat(p[0]) || 0, y: parseFloat(p[1]) || 0, z: parseFloat(p[2]) || 0 });
            }
          }
          const parsedBonds = [];
          const parsedOrders = [];
          for (let j = 4 + nAtoms; j < Math.min(lines.length, 4 + nAtoms + (nBonds || 0)); j++) {
            const ln = lines[j] || '';
            const a1 = parseInt(ln.slice(0, 3).trim(), 10) - 1;
            const a2 = parseInt(ln.slice(3, 6).trim(), 10) - 1;
            const ord = parseInt(ln.slice(6, 9).trim(), 10) || 1;
            if (a1 >= 0 && a2 >= 0 && a1 < parsedAtoms.length && a2 < parsedAtoms.length) {
              parsedBonds.push([a1, a2]);
              parsedOrders.push(ord === 4 ? 1.5 : ord);
            }
          }
          const counts = {};
          parsedAtoms.forEach((a) => { counts[a.element] = (counts[a.element] || 0) + 1; });
          parsedMol = {
            id: `custom-${Date.now().toString(36)}`,
            name: file.name.replace(/\.[^/.]+$/, ''),
            formula: Object.entries(counts).map(([el, c]) => `${el}${c > 1 ? c : ''}`).join(''),
            electronCount: parsedAtoms.reduce((s, a) => s + (PERIODIC_MAP[a.element]?.z || 6), 0),
            eqBondLength: 1.4,
            activeElectrons: 4,
            activeOrbitals: 4,
            atoms: parsedAtoms,
            bonds: parsedBonds,
            bondOrders: parsedOrders,
            isCustom: true,
          };
        }
        setCustomMolecule(parsedMol);
        setSelectedMoleculeId('custom');
        setRelaxResult(null);
        setCubeParsed(null);
        handleRunOrbitals(parsedMol);
      } catch (err) {
        setSmilesError(`File error: ${err.message}`);
      }
    };
    reader.readAsText(file);
  };

  const handleOpenInNotebook = () => {
    const nb = generateChemistryNotebookJson(mol, {
      bondLength,
      basis: basisSet.toLowerCase(),
      basisSet,
      solvent,
      activeElectrons: casElectrons,
      activeOrbitals: casOrbitals,
      charge: netCharge,
      spin: Math.max(0, spinMultiplicity - 1),
      ansatz,
      optimizer,
      hardwareBackend,
      activeSpace: activeSpaceInfo.casNotation,
    });
    useNotebookStore.getState().fromIpynb(nb);
    navigate('/lab');
  };

  const handleOpenInComposer = () => {
    const qasm = exportVqeCircuitToQasm(mol.id || 'custom', ansatz, bondLength);
    const circ = qasmToCircuit(qasm);
    circ.name = `${mol.name || mol.formula} (${ansatz})`;
    useCircuitStore.getState().setCircuit(circ);
    navigate('/composer');
  };

  const displayEnergy = (haVal) => {
    if (haVal === undefined || haVal === null || Number.isNaN(haVal)) return '—';
    const conv = convertEnergyUnits(haVal);
    switch (energyUnit) {
      case 'kcal_mol': return `${conv.kcal_mol?.toFixed(2) ?? '—'} kcal/mol`;
      case 'eV': return `${conv.eV?.toFixed(3) ?? '—'} eV`;
      case 'kJ_mol': return `${conv.kJ_mol?.toFixed(2) ?? '—'} kJ/mol`;
      default: return `${Number(haVal).toFixed(6)} Ha`;
    }
  };

  const exactFciRef = backendSimMeta?.exact_total_energy ?? workflowResult?.energies?.baselines?.exactFci_Ha ?? mol.fciGroundEnergy_Ha ?? 0;
  const activeGroundEnergy = backendSimMeta?.total_energy ?? liveEnergy ?? workflowResult?.energies?.vqeGround_Ha ?? exactFciRef;
  const activeBasisRaw = String(backendSimMeta?.basis || orbitalsData?.basis || basisSet || 'sto3g').toUpperCase();
  const displayBasisLabel = activeBasisRaw === 'STO3G' ? 'STO-3G' : activeBasisRaw === '631G' ? '6-31G' : activeBasisRaw;
  const activeMethodLabel = orbitalsData?.method || 'HF';
  const activeCasNotation = backendSimMeta?.cas_notation || activeSpaceInfo.casNotation;
  const activeQubits = backendSimMeta?.num_qubits ?? activeSpaceInfo.activeQubits;
  const fallbackMapperDisplay = fermionMapper === 'bravyi_kitaev'
    ? 'Bravyi-Kitaev'
    : fermionMapper === 'parity'
      ? (qubitTapering ? 'Parity + Z2 reduction' : 'Parity')
      : 'Jordan–Wigner';
  const activeMapperLabel = backendSimMeta?.mapper || fallbackMapperDisplay;
  const activeHfEnergy = backendSimMeta?.hf_energy_ha ?? orbitalsData?.total_energy ?? null;
  const deltaECorrMHa = backendSimMeta && typeof activeHfEnergy === 'number'
    ? (backendSimMeta.total_energy - activeHfEnergy) * 1000
    : null;
  const activeDipole = orbitalsData?.dipole_debye ?? (
    typeof backendSimMeta?.dipole_debye === 'number'
      ? { x: 0, y: 0, z: backendSimMeta.dipole_debye, total: backendSimMeta.dipole_debye }
      : { x: 0, y: 0, z: Number(mol.dipole_Debye || 0), total: Number(mol.dipole_Debye || 0) }
  );
  const activeGapEv = orbitalsData?.homo_lumo_gap_ev ?? backendSimMeta?.homo_lumo_gap_ev ?? workflowResult?.properties?.homoLumoGap_eV ?? mol.homoLumoGap_eV;
  const hasLiveGap = Boolean((orbitalsData && !orbitalsData.browser_fallback) || backendSimMeta?.homo_lumo_gap_ev !== undefined);
  const gapLabel = hasLiveGap ? `${activeMethodLabel}/${displayBasisLabel} orbital gap` : 'Est. gap (offline)';
  const gapTooltip = hasLiveGap
    ? 'Koopmans HOMO–LUMO gap; typically larger than the experimental optical gap'
    : 'Offline preset estimate while live PySCF orbitals are unavailable or loading';
  const isChemAcc = backendSimMeta ? Boolean(backendSimMeta.chemical_accuracy_achieved) : false;
  const isLiveBackend = Boolean(backendSimMeta || (orbitalsData && !orbitalsData.browser_fallback));
  const hasExplicitHydrogens = displayAtoms.some((a) => String(a.element || '').toUpperCase() === 'H');
  const activeCloseContacts = (orbitalsData?.close_contacts || []).map((cc) => {
    if (cc.kind === 'H-bond' && (!viewConfig.showHydrogens || !hasExplicitHydrogens)) {
      return null;
    }
    return cc;
  }).filter(Boolean);
  const optLimitNote = displayAtoms.length > 36
    ? `PySCF SCF cap: 36 atoms (offline estimate)`
    : displayAtoms.length > 24
      ? `Opt cap: 24 atoms (FF fallback)`
      : displayAtoms.length > 8
        ? `IR cap: 8 atoms · BFGS ≤ 24`
        : null;
  const optLimitTooltip = displayAtoms.length > 36
    ? `Full PySCF SCF/VQE/orbitals are capped at 36 atoms (${displayAtoms.length} loaded). Use a smaller fragment or Track B.3 Docking for large ligands.`
    : displayAtoms.length > 24
      ? `Interactive PySCF optimization limit is 24 atoms (${displayAtoms.length} loaded — will use force-field fallback).`
      : displayAtoms.length > 8
        ? `PySCF analytical Hessian IR limit is 8 atoms (${displayAtoms.length} loaded); BFGS optimization supports up to 24 atoms.`
        : '';

  const activeVibMode = freqResult?.modes?.[selectedModeIdx] || null;

  return (
    <div className="chem-ide-root">
      <LabHeader
        domain="Quantum Chemistry"
        title="Molecular Workbench"
        status="READY"
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
        extraActions={
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
            <button type="button" className="chem-ide-btn" onClick={() => setPeriodicWorkbenchOpen(true)}>Periodic Table</button>
            <button type="button" className="chem-ide-btn" onClick={handleOpenInNotebook}>Notebook</button>
            <button type="button" className="chem-ide-btn" onClick={handleOpenInComposer}>Composer</button>
            <button type="button" className="chem-ide-btn" onClick={() => setExportModalOpen(true)}>Export</button>
          </div>
        }
      />

      {/* Unified Module Bar */}
      <div className="chem-ide-suitebar">
        <button type="button" className={`chem-ide-suitetab ${suiteTab === 'core_vqe' ? 'active' : ''}`} onClick={() => setSuiteTab('core_vqe')}>
          <span className="chem-ide-suitetab-title">Electronic Structure</span>
          <span className="chem-ide-suitetab-sub">3D · Orbitals · VQE · IR</span>
        </button>
        {CHEM_BIO_TABS.map((t) => (
          <button key={t.id} type="button" className={`chem-ide-suitetab ${suiteTab === t.id ? 'active' : ''}`} onClick={() => setSuiteTab(t.id)}>
            <span className="chem-ide-suitetab-title">{t.label}</span>
            <span className="chem-ide-suitetab-sub">{t.sub}</span>
          </button>
        ))}
      </div>

      {suiteTab !== 'core_vqe' ? (
        <div
          className="chem-ide-embedded-tracks"
          style={{
            padding: '12px 16px 36px',
            maxWidth: '1480px',
            width: '100%',
            margin: '0 auto',
            boxSizing: 'border-box',
          }}
        >
          <ChemBioWorkbench activeTab={suiteTab} onTabChange={setSuiteTab} hideTabBar />
        </div>
      ) : (
        <>
          {/* Compact Top Action Toolbar */}
          <div className="chem-ide-toolbar">
            <div className="chem-ide-tb-group">
              <button type="button" className="chem-ide-btn primary" disabled={isSimulating} onClick={() => handleRunSimulation()}>
                {isSimulating ? `Running VQE (${currentIter}/${maxIter})` : 'Run VQE'}
              </button>
              {isSimulating && (
                <button type="button" className="chem-ide-btn danger" onClick={handleStopSimulation}>Stop</button>
              )}
              <button type="button" className="chem-ide-btn" disabled={orbitalsBusy} onClick={() => handleRunOrbitals()}>
                {orbitalsBusy ? 'Calculating SCF…' : 'Orbitals'}
              </button>
              <button type="button" className={`chem-ide-btn ${surfaceDialogOpen ? 'active' : ''}`} onClick={() => setSurfaceDialogOpen((v) => !v)}>
                Surfaces
              </button>
              <span className="chem-ide-tb-sep" />
              <button type="button" className="chem-ide-btn" disabled={relaxBusy} onClick={handleRunRelax}>
                {relaxBusy ? 'Optimizing…' : 'Optimize'}
              </button>
              <button type="button" className="chem-ide-btn" disabled={freqBusy} onClick={() => handleRunFrequencies()}>
                {freqBusy ? 'Computing Hessian…' : 'Frequencies'}
              </button>
              <button type="button" className="chem-ide-btn" onClick={() => setCoordEditorOpen(true)}>
                Coordinates
              </button>
            </div>

            <div className="chem-ide-tb-group">
              <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 600 }}>VIEW</span>
              {[['single', 'Single'], ['split_h', 'Split H'], ['split_v', 'Split V']].map(([id, lbl]) => (
                <button key={id} type="button" className={`chem-ide-btn xs ${splitMode === id ? 'active' : ''}`} onClick={() => setSplitMode(id)}>
                  {lbl}
                </button>
              ))}
              <span className="chem-ide-tb-sep" />
              <select className="chem-ide-select" value={energyUnit} onChange={(e) => setEnergyUnit(e.target.value)} title="Energy unit">
                <option value="hartrees">Ha</option>
                <option value="kcal_mol">kcal/mol</option>
                <option value="eV">eV</option>
                <option value="kJ_mol">kJ/mol</option>
              </select>
              <button type="button" className="chem-ide-btn xs" onClick={() => triggerDownload(`${mol.formula || 'molecule'}.qasm`, exportVqeCircuitToQasm(mol.id || 'custom', ansatz, bondLength))}>
                QASM
              </button>
              <button type="button" className="chem-ide-btn xs" onClick={() => triggerDownload(`${String(mol.id || 'molecule').replace(/[^a-zA-Z0-9_-]/g, '_')}_results.json`, JSON.stringify({
                molecule: mol.formula,
                id: mol.id,
                atom_count: displayAtoms.length,
                explicit_hydrogens: displayAtoms.filter((a) => String(a.element || '').toUpperCase() === 'H').length,
                electron_count: orbitalsData?.total_electrons ?? backendSimMeta?.total_electrons ?? activeSpaceInfo.totalElectrons,
                charge: netCharge,
                basisSet: displayBasisLabel,
                activeSpace: activeCasNotation,
                activeQubits,
                provenance: backendSimMeta || (orbitalsData && !orbitalsData.browser_fallback) ? 'FASTAPI SCIENTIFIC BACKEND' : 'BROWSER FALLBACK (OFFLINE)',
                backendSimMeta,
                orbitalsData,
                freqResult,
              }, null, 2), 'application/json')}>
                JSON
              </button>
            </div>
          </div>

          {/* Calculation Status Strip */}
          <div className="chem-ide-statusbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px 10px', flexWrap: 'wrap', minWidth: 0 }}>
              <span className={`chem-ide-pill ${isLiveBackend ? 'live' : orbitalsBusy ? 'running' : 'fallback'}`}>
                {backendSimMeta
                  ? 'PySCF · Qiskit Nature'
                  : orbitalsData && !orbitalsData.browser_fallback
                    ? `PySCF · ${orbitalsData.method}`
                    : orbitalsBusy
                      ? 'Computing PySCF…'
                      : 'Offline Estimate'}
              </span>
              <span className="chem-ide-mono" style={{ color: '#0f172a', whiteSpace: 'nowrap' }}>
                <strong>{mol.formula || mol.name}</strong> · {displayAtoms.length} atoms · {displayBasisLabel} · {activeCasNotation} · {activeQubits} qubits ({activeMapperLabel})
              </span>
              {backendSimMeta ? (
                <span className="chem-ide-mono" style={{ color: '#475569' }}>
                  E_VQE ({activeCasNotation}) = <strong style={{ color: '#047857' }}>{backendSimMeta.total_energy.toFixed(6)} Ha</strong>
                  {' · '}Ref FCI = <strong style={{ color: '#0f172a' }}>{backendSimMeta.exact_total_energy.toFixed(6)} Ha</strong>
                  {deltaECorrMHa !== null && (
                    <>
                      {' · '}ΔE_corr = <strong style={{ color: deltaECorrMHa <= 0 ? '#0369a1' : '#b45309' }}>{deltaECorrMHa.toFixed(2)} mHa</strong>
                    </>
                  )}
                </span>
              ) : orbitalsData && !orbitalsData.browser_fallback ? (
                <span className="chem-ide-mono" style={{ color: '#475569', whiteSpace: 'nowrap' }}>
                  E({orbitalsData.method}) = <strong style={{ color: '#0f172a' }}>{orbitalsData.total_energy.toFixed(6)} Ha</strong>
                </span>
              ) : backendSimError ? (
                <span style={{ color: '#b45309' }}>{backendSimError}</span>
              ) : isSimulating ? (
                <span style={{ color: '#1d4ed8' }}>Stage: {simPhase}</span>
              ) : optLimitNote ? (
                <span style={{ color: '#b45309', whiteSpace: 'nowrap', fontSize: '10.5px', cursor: 'help' }} title={optLimitTooltip}>{optLimitNote}</span>
              ) : null}
            </div>
            <div className="chem-ide-mono" style={{ display: 'flex', alignItems: 'center', gap: '12px', color: '#475569', whiteSpace: 'nowrap', flexShrink: 0 }}>
              <span title={gapTooltip} style={{ cursor: 'help', borderBottom: '1px dotted #94a3b8' }}>
                {gapLabel}: <strong style={{ color: '#0f172a' }}>{orbitalsBusy && !hasLiveGap ? '…' : activeGapEv !== undefined ? `${Number(activeGapEv).toFixed(2)} eV` : '—'}</strong>
              </span>
              <span>Dipole: <strong style={{ color: '#0f172a' }}>{orbitalsBusy && !hasLiveGap ? '…' : activeDipole?.total !== undefined ? `${Number(activeDipole.total).toFixed(2)} D` : '—'}</strong></span>
            </div>
          </div>

          {/* 3-Pane Light Scientific Workbench */}
          <div className="chem-ide-shell">
            {/* Left Dock */}
            <aside className="chem-ide-dock left">
              <div className="chem-ide-section">
                <div className="chem-ide-section-hd">
                  <span>Structure</span>
                  <span className="chem-ide-mono" style={{ color: '#1d4ed8' }}>{mol.formula}</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px', marginBottom: '6px' }}>
                  {QUICK_SMALL_PRESETS.map((id) => {
                    const m = MOLECULES[id];
                    if (!m) return null;
                    return (
                      <button key={id} type="button" className={`chem-ide-btn xs ${selectedMoleculeId === id ? 'active' : ''}`} onClick={() => handleSelectMolecule(id)}>
                        {m.formula || id}
                      </button>
                    );
                  })}
                </div>
                <div className="chem-ide-preset-grid" style={{ marginBottom: '6px' }}>
                  {Object.values(BENCHMARK_MOLECULES).map((bMol) => (
                    <button
                      key={bMol.id}
                      type="button"
                      className={`chem-ide-preset-btn ${String(selectedMoleculeId).toLowerCase() === String(bMol.id).toLowerCase() ? 'active' : ''}`}
                      onClick={() => handleSelectMolecule(bMol.id)}
                    >
                      <div style={{ fontSize: '11px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{bMol.name.split(' ')[0]}</div>
                      <div className="chem-ide-mono" style={{ fontSize: '9.5px', color: '#64748b' }}>{bMol.formula}</div>
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <input
                    className="chem-ide-input chem-ide-mono"
                    style={{ flex: 1 }}
                    placeholder="SMILES (e.g. CCO)"
                    value={smilesInput}
                    onChange={(e) => setSmilesInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleParseSmiles(); }}
                  />
                  <button type="button" className="chem-ide-btn xs primary" onClick={handleParseSmiles}>Load</button>
                </div>
                {smilesError && <div style={{ color: '#b91c1c', fontSize: '10px', marginTop: '4px' }}>{smilesError}</div>}
                <div
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    marginTop: '6px',
                    padding: '6px 8px',
                    border: '1px dashed #cbd5e1',
                    borderRadius: '4px',
                    textAlign: 'center',
                    fontSize: '10.5px',
                    color: '#475569',
                    cursor: 'pointer',
                    background: '#ffffff',
                  }}
                >
                  <input ref={fileInputRef} type="file" accept=".xyz,.mol,.sdf,.smi,.pdb,.fasta,.fcidump,.hdf5,.h5" style={{ display: 'none' }} onChange={handleFileUpload} />
                  {pyChemBusy ? 'Uploading file…' : 'Import .xyz, .mol, .sdf, .smi, .pdb, .fasta'}
                </div>
                {pyChemRes && (
                  <div style={{ marginTop: '6px' }}>
                    <DownloadArtifactBar runId={pyChemRes.run_id} availableExports={pyChemRes.available_exports} label="Exports" />
                  </div>
                )}
              </div>

              <div className="chem-ide-section">
                <div className="chem-ide-section-hd"><span>Display Style</span></div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginBottom: '6px' }}>
                  {[['ball_stick', 'Ball & Stick'], ['stick', 'Stick'], ['wireframe', 'Wireframe'], ['vdw', 'VdW Spheres']].map(([id, lbl]) => (
                    <button key={id} type="button" className={`chem-ide-btn xs ${display.style === id ? 'active' : ''}`} style={{ justifyContent: 'center' }} onClick={() => setDisplay((d) => ({ ...d, style: id }))}>
                      {lbl}
                    </button>
                  ))}
                </div>
                {[
                  ['surfaces', 'Isosurface (MO / ESP)'],
                  ['labels', 'Atom Labels'],
                  ['partialCharges', 'Mulliken Charges'],
                  ['dipole', 'Dipole Vector'],
                  ['closeContacts', (!viewConfig.showHydrogens || !hasExplicitHydrogens) ? 'Short Contacts (H-bonds hidden)' : 'H-Bonds & Short Contacts'],
                  ['vibVectors', 'Mode Vectors'],
                  ['axes', 'Coordinate Axes'],
                ].map(([key, lbl]) => (
                  <div key={key} className="chem-ide-checkrow">
                    <label>
                      <input type="checkbox" checked={Boolean(display[key])} onChange={(e) => setDisplay((d) => ({ ...d, [key]: e.target.checked }))} />
                      <span>{lbl}</span>
                    </label>
                  </div>
                ))}
              </div>

              <div className="chem-ide-section">
                <div className="chem-ide-section-hd"><span>View Settings</span></div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  <div className="chem-ide-slider-row">
                    <span>Atom scale</span>
                    <input type="range" min="0.5" max="1.6" step="0.05" className="chem-ide-slider" value={viewConfig.atomScale} onChange={(e) => setViewConfig((v) => ({ ...v, atomScale: parseFloat(e.target.value) }))} />
                    <span>{viewConfig.atomScale.toFixed(2)}</span>
                  </div>
                  <div className="chem-ide-slider-row">
                    <span>Bond scale</span>
                    <input type="range" min="0.4" max="1.8" step="0.05" className="chem-ide-slider" value={viewConfig.bondScale} onChange={(e) => setViewConfig((v) => ({ ...v, bondScale: parseFloat(e.target.value) }))} />
                    <span>{viewConfig.bondScale.toFixed(2)}</span>
                  </div>
                  <div className="chem-ide-slider-row">
                    <span>Opacity</span>
                    <input type="range" min="0.3" max="1.0" step="0.05" className="chem-ide-slider" value={viewConfig.opacity} onChange={(e) => setViewConfig((v) => ({ ...v, opacity: parseFloat(e.target.value) }))} />
                    <span>{Math.round(viewConfig.opacity * 100)}%</span>
                  </div>
                  <div className="chem-ide-checkrow">
                    <label>
                      <input type="checkbox" checked={viewConfig.showMultipleBonds} onChange={(e) => setViewConfig((v) => ({ ...v, showMultipleBonds: e.target.checked }))} />
                      <span>Multiple bonds</span>
                    </label>
                  </div>
                  <div className="chem-ide-checkrow">
                    <label>
                      <input type="checkbox" checked={viewConfig.showHydrogens} onChange={(e) => setViewConfig((v) => ({ ...v, showHydrogens: e.target.checked }))} />
                      <span>Show hydrogens</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="chem-ide-section" style={{ borderBottom: 'none' }}>
                <div className="chem-ide-section-hd">
                  <span>Layers</span>
                  <button type="button" className="chem-ide-layer-icon" title="Add Surface" onClick={() => setSurfaceDialogOpen(true)}>
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M6 1.5v9M1.5 6h9" /></svg>
                  </button>
                </div>
                <div className={`chem-ide-layer-row ${selectedAtomIdx !== null ? 'active' : ''}`}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500 }}>
                    {mol.formula || mol.name}
                  </span>
                  <div style={{ display: 'flex', gap: '2px' }}>
                    <button type="button" className="chem-ide-layer-icon" title={layerState.molecule.visible ? 'Hide' : 'Show'} onClick={() => setLayerState((ls) => ({ ...ls, molecule: { ...ls.molecule, visible: !ls.molecule.visible } }))}>
                      <EyeIcon visible={layerState.molecule.visible} />
                    </button>
                    <button type="button" className="chem-ide-layer-icon" title={layerState.molecule.locked ? 'Unlock' : 'Lock'} onClick={() => setLayerState((ls) => ({ ...ls, molecule: { ...ls.molecule, locked: !ls.molecule.locked } }))}>
                      <LockIcon locked={layerState.molecule.locked} />
                    </button>
                  </div>
                </div>
                {cubeMeta && (
                  <div className="chem-ide-layer-row active">
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '10.5px' }}>
                      {cubeMeta.mo_label || cubeMeta.surface_type.toUpperCase()} ({cubeMeta.resolution})
                    </span>
                    <div style={{ display: 'flex', gap: '2px' }}>
                      <button type="button" className="chem-ide-layer-icon" title={layerState.surface.visible ? 'Hide surface' : 'Show surface'} onClick={() => setLayerState((ls) => ({ ...ls, surface: { ...ls.surface, visible: !ls.surface.visible } }))}>
                        <EyeIcon visible={layerState.surface.visible} />
                      </button>
                      <button type="button" className="chem-ide-layer-icon" title="Remove surface" onClick={() => { setCubeMeta(null); setCubeParsed(null); }}>
                        <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M2 2l8 8M10 2l-8 8" /></svg>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </aside>

            {/* Center Pane */}
            <main className="chem-ide-center">
              <div className="chem-ide-viewport-bar">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '11px' }}>
                  <span style={{ color: '#0f172a', fontWeight: 600 }}>{mol.name || mol.formula}</span>
                  <span style={{ color: '#64748b' }}>{displayAtoms.length} atoms</span>
                  {(hoveredAtomIdx !== null || selectedAtomIdx !== null) && (() => {
                    const idx = hoveredAtomIdx !== null ? hoveredAtomIdx : selectedAtomIdx;
                    const a = displayAtoms[idx];
                    if (!a) return null;
                    return (
                      <span className="chem-ide-pill info chem-ide-mono">
                        {a.element}{idx + 1} ({Number(a.x).toFixed(2)}, {Number(a.y).toFixed(2)}, {Number(a.z).toFixed(2)}) Å
                      </span>
                    );
                  })()}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <button type="button" className="chem-ide-btn xs" onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}>Zoom -</button>
                  <span className="chem-ide-mono" style={{ fontSize: '10px', color: '#475569', width: '36px', textAlign: 'center' }}>{zoom.toFixed(1)}x</span>
                  <button type="button" className="chem-ide-btn xs" onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.15).toFixed(2))))}>+</button>
                  <button type="button" className={`chem-ide-btn xs ${autoRotate ? 'active' : ''}`} onClick={() => setAutoRotate((a) => !a)}>Rotate</button>
                  <button type="button" className="chem-ide-btn xs" onClick={() => { setRotX(0.28); setRotY(-0.36); setZoom(1.0); setSelectedAtomIdx(null); }}>Reset</button>
                </div>
              </div>

              <ChemistryViewport3D
                atoms={layerState.molecule.visible ? displayAtoms : []}
                bonds={relaxResult?.steps?.length ? [] : (mol.bonds || [])}
                bondOrders={mol.bondOrders || []}
                display={display}
                viewConfig={viewConfig}
                cubeParsed={cubeParsed}
                surfaceConfig={surfaceConfig}
                surfaceVisible={layerState.surface.visible}
                mullikenCharges={orbitalsData?.mulliken_charges || []}
                dipoleVec={activeDipole}
                closeContacts={activeCloseContacts}
                vibMode={activeVibMode}
                vibPhase={vibPhase}
                vibAmplitude={freqParams.amplitude}
                rotX={rotX}
                rotY={rotY}
                zoom={zoom}
                splitMode={splitMode}
                molLabel={`${mol.formula} · ${display.style.replace('_', ' ')}`}
                hoveredAtomIdx={hoveredAtomIdx}
                selectedAtomIdx={selectedAtomIdx}
                onHoverAtom={setHoveredAtomIdx}
                onClickAtom={(idx) => {
                  if (!layerState.molecule.locked) setSelectedAtomIdx((prev) => (prev === idx ? null : idx));
                }}
                onDrag={(dx, dy) => {
                  if (layerState.molecule.locked) return;
                  setRotY((y) => y + dx * 0.013);
                  setRotX((x) => Math.max(-Math.PI / 2, Math.min(Math.PI / 2, x + dy * 0.013)));
                }}
                onWheelZoom={(f) => setZoom((z) => Math.max(0.5, Math.min(2.6, Number((z * f).toFixed(3)))))}
              />

              {/* Frame Scrubber */}
              <div className="chem-ide-scrubber">
                <button
                  type="button"
                  className="chem-ide-btn xs"
                  disabled={!relaxResult?.steps?.length && !freqResult?.modes?.length}
                  onClick={() => {
                    if (relaxResult?.steps?.length) setIsPlayingFrames((p) => !p);
                    else if (freqResult?.modes?.length) setIsVibPlaying((p) => !p);
                  }}
                >
                  {isPlayingFrames || isVibPlaying ? 'Pause' : 'Play'}
                </button>
                <span>Frame</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, (relaxResult?.steps?.length || 1) - 1)}
                  step={1}
                  disabled={!relaxResult?.steps?.length}
                  className="chem-ide-slider"
                  style={{ maxWidth: '180px' }}
                  value={frameIdx}
                  onChange={(e) => setFrameIdx(parseInt(e.target.value, 10))}
                />
                <span>
                  {relaxResult?.steps?.length
                    ? `${frameIdx + 1} / ${relaxResult.steps.length}  (E = ${relaxResult.steps[frameIdx]?.energy_ha?.toFixed(6)} Ha)`
                    : activeVibMode
                      ? `Mode ${activeVibMode.mode} · ${activeVibMode.freq_cm1.toFixed(1)} cm⁻¹`
                      : '1 / 1'}
                </span>
              </div>

              <ChemistryOutputTabs
                activeTab={outputTab}
                onTabChange={setOutputTab}
                mol={mol}
                bondLength={bondLength}
                onBondLengthChange={setBondLength}
                displayEnergy={displayEnergy}
                backendSimMeta={backendSimMeta}
                isSimulating={isSimulating}
                currentIter={currentIter}
                maxIter={maxIter}
                optimizer={optimizer}
                ansatz={ansatz}
                liveConvergence={liveConvergence}
                workflowResult={workflowResult}
                exactFciRef={exactFciRef}
                pesData={pesData}
                vibFreq={vibFreq}
                pauliDecomp={pauliDecomp}
                qwcGroups={qwcGroups}
                simOptsMemo={simOptsMemo}
                relaxResult={relaxResult}
                relaxBusy={relaxBusy}
                onRunRelax={handleRunRelax}
                frameIdx={frameIdx}
                onSelectFrame={(idx) => { setFrameIdx(idx); setIsPlayingFrames(false); }}
                freqResult={freqResult}
                freqBusy={freqBusy}
                freqParams={freqParams}
                onFreqParamsChange={setFreqParams}
                onRunFreq={handleRunFrequencies}
                selectedModeIdx={selectedModeIdx}
                onSelectMode={(i) => { setSelectedModeIdx(i); setIsVibPlaying(true); }}
                isVibPlaying={isVibPlaying}
                onToggleVibPlay={() => setIsVibPlaying((p) => !p)}
                runHistory={runHistory}
                onReloadHistory={(job) => {
                  if (job.jobType.includes('IR')) setOutputTab('ir');
                  else if (job.jobType.includes('Opt')) setOutputTab('opt');
                  else if (job.jobType.includes('Orbitals')) setInspectorTab('orbitals');
                  else if (job.jobType.includes('Surface')) setSurfaceDialogOpen(true);
                  else setOutputTab('vqe');
                }}
              />
            </main>

            {/* Right Inspector Dock */}
            <aside className="chem-ide-dock right">
              <div className="chem-ide-tabs">
                {[['orbitals', 'Orbitals'], ['properties', 'Properties'], ['setup', 'Parameters']].map(([id, lbl]) => (
                  <button key={id} type="button" className={`chem-ide-tab ${inspectorTab === id ? 'active' : ''}`} onClick={() => setInspectorTab(id)}>
                    {lbl}
                  </button>
                ))}
              </div>

              {inspectorTab === 'orbitals' && (
                <div style={{ display: 'flex', flexDirection: 'column', background: '#ffffff', flex: 1, minHeight: 0 }}>
                  <div className="chem-ide-section" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', background: '#f8fafc' }}>
                    <span className={`chem-ide-pill ${orbitalsData ? (orbitalsData.browser_fallback ? 'fallback' : 'live') : 'info'}`}>
                      {orbitalsData
                        ? orbitalsData.browser_fallback
                          ? (orbitalsData.execution_mode === 'BROWSER_PRESET_FALLBACK'
                            ? `Offline preset · ${orbitalsData.total_electrons}e⁻`
                            : `FF est · ${orbitalsData.total_electrons}e⁻ · HOMO #${(orbitalsData.homo_index ?? 0) + 1} / ${orbitalsData.num_basis ?? orbitalsData.mo_table.length} MOs`)
                          : `${orbitalsData.method} · ${orbitalsData.total_electrons}e⁻ · HOMO #${(orbitalsData.homo_index ?? 0) + 1} / ${orbitalsData.mo_table.length} MOs`
                        : 'Not run'}
                    </span>
                    <button type="button" className="chem-ide-btn xs primary" disabled={orbitalsBusy} onClick={() => handleRunOrbitals()}>
                      {orbitalsBusy ? 'Running…' : 'Calculate'}
                    </button>
                  </div>

                  <div style={{ maxHeight: '420px', overflowY: 'auto' }}>
                    {orbitalsData?.mo_table?.length ? (
                      <table className="chem-ide-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Orbital</th>
                            <th>Energy (eV)</th>
                            <th>Occ</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(() => {
                            const full = orbitalsData.mo_table;
                            const hIdx = typeof orbitalsData.homo_index === 'number' ? orbitalsData.homo_index : Math.floor(full.length / 2);
                            const slice = full.length > 40
                              ? full.filter((m) => m.index >= hIdx - 12 && m.index <= hIdx + 12)
                              : full;
                            return [...slice].reverse();
                          })().map((m) => {
                            const isSel = selectedMoIdx === m.index && (orbitalsData.method !== 'UHF' || m.spin === surfaceConfig.spinChannel);
                            const cls = `clickable ${isSel ? 'selected' : ''} ${m.label === 'HOMO' ? 'homo' : m.label === 'LUMO' ? 'lumo' : ''}`;
                            return (
                              <tr
                                key={`${m.spin}-${m.index}`}
                                className={cls}
                                onClick={() => {
                                  setSelectedMoIdx(m.index);
                                  setSurfaceConfig((sc) => ({
                                    ...sc,
                                    surfaceType: 'mo',
                                    moIndex: m.index,
                                    spinChannel: m.spin === 'beta' ? 'beta' : 'alpha',
                                  }));
                                }}
                              >
                                <td style={{ color: '#64748b' }}>{m.index + 1}</td>
                                <td>
                                  <span style={{ fontWeight: m.label === 'HOMO' || m.label === 'LUMO' ? 700 : 500 }}>{m.label}</span>
                                  {orbitalsData.method === 'UHF' && (
                                    <span style={{ marginLeft: '3px', fontSize: '9px', color: m.spin === 'alpha' ? '#1d4ed8' : '#b45309' }}>
                                      {m.spin === 'alpha' ? 'α' : 'β'}
                                    </span>
                                  )}
                                </td>
                                <td>{Number(m.energy_ev).toFixed(3)}</td>
                                <td>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                    <div style={{ width: '36px', height: '7px', background: '#e2e8f0', borderRadius: '2px', overflow: 'hidden' }}>
                                      <div style={{ width: `${m.status_pct}%`, height: '100%', background: m.occ > 0 ? '#059669' : '#94a3b8' }} />
                                    </div>
                                    <span style={{ fontSize: '9.5px', color: '#475569' }}>{Math.round(m.status_pct)}%</span>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <div style={{ padding: '20px 14px', textAlign: 'center', color: '#64748b', fontSize: '11.5px', lineHeight: 1.5 }}>
                        Click <strong>Calculate</strong> to compute molecular orbitals, Mulliken charges, and dipole moment via PySCF.
                      </div>
                    )}
                  </div>

                  <div className="chem-ide-section" style={{ borderTop: '1px solid var(--ide-border)', borderBottom: 'none', background: '#f8fafc', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '10.5px', color: '#475569' }}>Quality</span>
                    <select className="chem-ide-select" style={{ flex: 1 }} value={surfaceConfig.resolution} onChange={(e) => setSurfaceConfig((sc) => ({ ...sc, resolution: e.target.value }))}>
                      <option value="low">Low (24³)</option>
                      <option value="medium">Medium (36³)</option>
                      <option value="high">High (48³)</option>
                    </select>
                    <button type="button" className="chem-ide-btn primary xs" disabled={surfaceBusy} onClick={() => handleCalculateSurface({ surfaceType: 'mo', moIndex: selectedMoIdx })}>
                      {surfaceBusy ? '…' : 'Render'}
                    </button>
                  </div>
                </div>
              )}

              {inspectorTab === 'properties' && (
                <div style={{ background: '#ffffff', flex: 1 }}>
                  <div className="chem-ide-section">
                    <div className="chem-ide-section-hd"><span>Energy Components</span></div>
                    <table className="chem-ide-table">
                      <tbody>
                        <tr><td style={{ color: '#475569' }}>Active space</td><td style={{ textAlign: 'right', color: '#0f172a', fontWeight: 600 }}>{activeCasNotation} · {activeQubits} qubits ({activeMapperLabel})</td></tr>
                        <tr><td style={{ color: '#475569' }}>Electronic (E_el)</td><td style={{ textAlign: 'right' }}>{backendSimMeta ? `${backendSimMeta.electronic_energy.toFixed(6)} Ha` : (orbitalsData && orbitalsData.electronic_energy !== 0) ? `${orbitalsData.electronic_energy.toFixed(6)} Ha` : '—'}</td></tr>
                        <tr><td style={{ color: '#475569' }}>Nuclear repulsion (E_nuc)</td><td style={{ textAlign: 'right' }}>{backendSimMeta ? `${backendSimMeta.nuclear_repulsion_energy.toFixed(6)} Ha` : (orbitalsData && orbitalsData.nuclear_repulsion_energy !== 0) ? `${orbitalsData.nuclear_repulsion_energy.toFixed(6)} Ha` : '—'}</td></tr>
                        <tr><td style={{ color: '#475569' }}>Frozen core (E_core)</td><td style={{ textAlign: 'right' }}>{backendSimMeta ? `${backendSimMeta.frozen_core_energy.toFixed(6)} Ha` : '0.000000 Ha'}</td></tr>
                        <tr><td style={{ color: '#047857', fontWeight: 700 }}>E_total (E_el+E_nuc+E_core)</td><td style={{ textAlign: 'right', color: '#047857', fontWeight: 700 }}>{displayEnergy(activeGroundEnergy)}</td></tr>
                        <tr><td style={{ color: '#475569', cursor: 'help' }} title={gapTooltip}>{gapLabel}</td><td style={{ textAlign: 'right' }} title={gapTooltip}>{activeGapEv !== undefined ? `${Number(activeGapEv).toFixed(3)} eV` : '—'}</td></tr>
                        <tr><td style={{ color: '#475569' }}>Dipole (x, y, z)</td><td style={{ textAlign: 'right', fontSize: '9.5px' }}>{activeDipole ? `${Number(activeDipole.x).toFixed(2)}, ${Number(activeDipole.y).toFixed(2)}, ${Number(activeDipole.z).toFixed(2)} D` : '—'}</td></tr>
                        <tr><td style={{ color: '#475569' }}>Dipole magnitude</td><td style={{ textAlign: 'right', color: '#1d4ed8', fontWeight: 600 }}>{activeDipole?.total !== undefined ? `${Number(activeDipole.total).toFixed(3)} D` : '—'}</td></tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="chem-ide-section">
                    <div className="chem-ide-section-hd"><span>Method Comparison</span></div>
                    {(() => {
                      const exactVal = backendSimMeta?.exact_total_energy ?? exactFciRef;
                      const hfVal = backendSimMeta?.hf_energy_ha ?? calculateHfEnergy(mol, bondLength, simOptsMemo);
                      const dftVal = backendSimMeta?.dft_energy_ha ?? (exactVal + 0.34 * (hfVal - exactVal));
                      const corrMHa = (activeGroundEnergy - hfVal) * 1000;
                      return (
                        <table className="chem-ide-table">
                          <thead><tr><th>Method</th><th>Energy</th><th>vs. FCI (mHa)</th></tr></thead>
                          <tbody>
                            <tr><td style={{ color: '#1d4ed8', fontWeight: 600 }}>E_VQE ({activeCasNotation})</td><td>{displayEnergy(activeGroundEnergy)}</td><td>{(Math.abs(activeGroundEnergy - exactVal) * 1000).toFixed(2)}</td></tr>
                            <tr><td>Ref FCI ({activeCasNotation})</td><td>{displayEnergy(exactVal)}</td><td>0.00</td></tr>
                            <tr><td style={{ color: '#475569' }}>Hartree–Fock ({displayBasisLabel})</td><td>{displayEnergy(hfVal)}</td><td style={{ color: '#b45309' }}>{((hfVal - exactVal) * 1000).toFixed(1)}</td></tr>
                            <tr><td style={{ color: '#0369a1', fontWeight: 600 }}>ΔE_corr (VQE − HF)</td><td colSpan={2} style={{ textAlign: 'right', color: corrMHa <= 0 ? '#0369a1' : '#b45309', fontWeight: 600 }}>{corrMHa.toFixed(2)} mHa {corrMHa < 0 ? 'recovered' : ''}</td></tr>
                            <tr><td style={{ color: '#475569' }}>DFT (est.)</td><td>{displayEnergy(dftVal)}</td><td style={{ color: '#b45309' }}>{((dftVal - exactVal) * 1000).toFixed(1)}</td></tr>
                          </tbody>
                        </table>
                      );
                    })()}
                    <div
                      style={{
                        marginTop: '6px',
                        padding: '5px 8px',
                        borderRadius: '4px',
                        fontSize: '10.5px',
                        background: backendSimMeta && isChemAcc ? '#ecfdf5' : '#fffbeb',
                        border: `1px solid ${backendSimMeta && isChemAcc ? '#a7f3d0' : '#fde68a'}`,
                        color: backendSimMeta && isChemAcc ? '#065f46' : '#92400e',
                      }}
                    >
                      {!backendSimMeta
                        ? 'Run VQE to verify energy error against exact diagonalization.'
                        : isChemAcc
                          ? `Within chemical accuracy: ${(Math.abs(backendSimMeta.total_energy - backendSimMeta.exact_total_energy) * 1000).toFixed(3)} mHa (< 1.6 mHa).`
                          : `Current VQE error: ${(Math.abs(backendSimMeta.total_energy - backendSimMeta.exact_total_energy) * 1000).toFixed(3)} mHa.`}
                    </div>
                  </div>

                  {orbitalsData?.mulliken_charges?.length > 0 && (
                    <div className="chem-ide-section">
                      <div className="chem-ide-section-hd"><span>Mulliken Charges</span></div>
                      <table className="chem-ide-table">
                        <tbody>
                          {orbitalsData.mulliken_charges.map((mc) => (
                            <tr key={mc.atom_idx}>
                              <td>{mc.element}{mc.atom_idx + 1}</td>
                              <td style={{ textAlign: 'right', color: mc.charge < 0 ? '#b91c1c' : '#1d4ed8' }}>
                                {mc.charge >= 0 ? '+' : ''}{mc.charge.toFixed(4)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {orbitalsData?.close_contacts?.length > 0 && (
                    <div className="chem-ide-section">
                      <div className="chem-ide-section-hd"><span>Close Contacts</span></div>
                      <table className="chem-ide-table">
                        <tbody>
                          {orbitalsData.close_contacts.slice(0, 6).map((c, i) => (
                            <tr key={i}>
                              <td>{c.elements} ({c.i + 1}–{c.j + 1})</td>
                              <td style={{ color: c.kind === 'H-bond' ? '#0369a1' : '#b45309' }}>{c.kind}</td>
                              <td style={{ textAlign: 'right' }}>{c.dist_ang.toFixed(2)} Å</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {activeWorkflow === 'excited_states' && excitedStatesData && (
                    <div className="chem-ide-section">
                      <div className="chem-ide-section-hd"><span>Excited States (VQD)</span></div>
                      <div className="chem-ide-mono" style={{ fontSize: '10.5px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                        <div>S0: {excitedStatesData.groundStateEnergy.toFixed(4)} Ha</div>
                        <div>S1: {excitedStatesData.excitedStateEnergy.toFixed(4)} Ha</div>
                        <div style={{ color: '#047857' }}>dE: {excitedStatesData.deltaE_eV.toFixed(2)} eV</div>
                        <div style={{ color: '#1d4ed8' }}>Peak: {excitedStatesData.absorptionWavelength_nm} nm</div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {inspectorTab === 'setup' && (
                <div style={{ background: '#ffffff', flex: 1 }}>
                  <div className="chem-ide-section">
                    <div className="chem-ide-section-hd"><span>Workflow</span></div>
                    <select className="chem-ide-select" style={{ width: '100%' }} value={activeWorkflow} onChange={(e) => setActiveWorkflow(e.target.value)}>
                      {CHEMISTRY_WORKFLOWS.map((wf) => <option key={wf.id} value={wf.id}>{wf.title || wf.name}</option>)}
                    </select>
                  </div>

                  <div className="chem-ide-section">
                    <div className="chem-ide-section-hd"><span>Electronic Structure</span></div>
                    <div className="chem-ide-form-grid">
                      <span className="chem-ide-form-label">SCF Method</span>
                      <select className="chem-ide-select" value={hfMethod} onChange={(e) => setHfMethod(e.target.value)}>
                        <option value="RHF">RHF (Restricted)</option>
                        <option value="UHF">UHF (Unrestricted)</option>
                      </select>
                      <span className="chem-ide-form-label">Basis set</span>
                      <select className="chem-ide-select" value={basisSet} onChange={(e) => setBasisSet(e.target.value)}>
                        {BASIS_SETS.map((bs) => <option key={bs.id} value={bs.id}>{bs.name || bs.label}</option>)}
                      </select>
                      <span className="chem-ide-form-label">Solvent</span>
                      <select className="chem-ide-select" value={solvent} onChange={(e) => setSolvent(e.target.value)}>
                        {SOLVENT_ENVIRONMENTS.map((s) => <option key={s.id} value={s.id}>{s.name || s.label}</option>)}
                      </select>
                      <span className="chem-ide-form-label">Charge</span>
                      <input type="number" min={-4} max={4} className="chem-ide-input" value={netCharge} onChange={(e) => setNetCharge(parseInt(e.target.value, 10) || 0)} />
                      <span className="chem-ide-form-label">Multiplicity</span>
                      <select className="chem-ide-select" value={spinMultiplicity} onChange={(e) => setSpinMultiplicity(parseInt(e.target.value, 10))}>
                        <option value={1}>1 (Singlet)</option>
                        <option value={2}>2 (Doublet)</option>
                        <option value={3}>3 (Triplet)</option>
                        <option value={4}>4 (Quartet)</option>
                      </select>
                    </div>
                  </div>

                  <div className="chem-ide-section">
                    <div className="chem-ide-section-hd">
                      <span>Active Space</span>
                      <span className="chem-ide-mono" style={{ color: '#1d4ed8' }}>CAS({casElectrons}e, {casOrbitals}o)</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                      <div className="chem-ide-slider-row">
                        <span>Electrons</span>
                        <input type="range" min={2} max={8} step={2} className="chem-ide-slider" value={casElectrons} onChange={(e) => setCasElectrons(parseInt(e.target.value, 10))} />
                        <span>{casElectrons}</span>
                      </div>
                      <div className="chem-ide-slider-row">
                        <span>Orbitals</span>
                        <input type="range" min={2} max={8} step={1} className="chem-ide-slider" value={casOrbitals} onChange={(e) => setCasOrbitals(parseInt(e.target.value, 10))} />
                        <span>{casOrbitals}</span>
                      </div>
                      <div className="chem-ide-checkrow">
                        <label>
                          <input type="checkbox" checked={qubitTapering} onChange={(e) => setQubitTapering(e.target.checked)} />
                          <span>Two-qubit parity reduction</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="chem-ide-section">
                    <div className="chem-ide-section-hd"><span>Quantum Solver</span></div>
                    <div className="chem-ide-form-grid">
                      <span className="chem-ide-form-label">Mapping</span>
                      <select className="chem-ide-select" value={fermionMapper} onChange={(e) => setFermionMapper(e.target.value)}>
                        <option value="parity">Parity (2Q reduced)</option>
                        <option value="jordan_wigner">Jordan-Wigner</option>
                        <option value="bravyi_kitaev">Bravyi-Kitaev</option>
                      </select>
                      <span className="chem-ide-form-label">Ansatz</span>
                      <select className="chem-ide-select" value={ansatz} onChange={(e) => setAnsatz(e.target.value)}>
                        <option value="UCCSD">UCCSD</option>
                        <option value="HEA">Hardware-efficient</option>
                        <option value="ADAPT-VQE">ADAPT-VQE</option>
                      </select>
                      <span className="chem-ide-form-label">Optimizer</span>
                      <select className="chem-ide-select" value={optimizer} onChange={(e) => setOptimizer(e.target.value)}>
                        <option value="SLSQP">SLSQP (noiseless)</option>
                        <option value="COBYLA">COBYLA (shot/noise-safe)</option>
                        <option value="SPSA">SPSA (shot/noise-safe)</option>
                        <option value="Adam">Adam</option>
                      </select>
                      <span style={{ gridColumn: '1 / -1', fontSize: '9.5px', color: '#64748b', lineHeight: 1.35, marginTop: '-2px' }}>
                        <em>SLSQP:</em> Best for noiseless statevector simulators; use <strong>COBYLA</strong> or <strong>SPSA</strong> for shot-based/noisy runs.
                      </span>
                      <span className="chem-ide-form-label">Simulator</span>
                      <select className="chem-ide-select" value={hardwareBackend} onChange={(e) => setHardwareBackend(e.target.value)}>
                        <option value="gpu_mps">Statevector</option>
                        <option value="tensor_mps">Tensor network</option>
                        <option value="vqpu">Virtual QPU</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </aside>
          </div>

          <SurfaceDialogModal
            isOpen={surfaceDialogOpen}
            onClose={() => setSurfaceDialogOpen(false)}
            config={surfaceConfig}
            onChange={setSurfaceConfig}
            onCalculate={() => handleCalculateSurface()}
            isCalculating={surfaceBusy}
            moTable={orbitalsData?.mo_table || []}
            cubeMeta={cubeMeta}
            method={orbitalsData?.method || hfMethod}
            relaxStepsCount={relaxResult?.steps?.length || 0}
            frameIdx={frameIdx}
            onFrameChange={(idx) => { setFrameIdx(idx); setIsPlayingFrames(false); }}
            isPlayingFrames={isPlayingFrames}
            onTogglePlayFrames={() => setIsPlayingFrames((p) => !p)}
          />

          <CoordEditorModal
            isOpen={coordEditorOpen}
            onClose={() => setCoordEditorOpen(false)}
            atoms={displayAtoms}
            moleculeName={mol.name || mol.formula}
            onApply={handleApplyCoords}
          />
        </>
      )}

      <ChemistryExportModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        molecule={mol}
        bondLength={bondLength}
        workflowResult={workflowResult}
        backendSimMeta={backendSimMeta}
        orbitalsData={orbitalsData}
        activeQubits={activeQubits}
        activeAtoms={displayAtoms}
        config={{ basisSet, solvent, casElectrons, casOrbitals, charge: netCharge, multiplicity: spinMultiplicity, qubitTapering, fermionMapper, ansatz, optimizer, hardwareBackend }}
      />
      <PeriodicTableWorkbench
        isOpen={periodicWorkbenchOpen}
        onClose={() => setPeriodicWorkbenchOpen(false)}
        onSelectElement={(el) => {
          const newMol = parseSmilesToMolecule(el.symbol === 'H' ? '[H][H]' : el.symbol === 'O' ? 'O' : 'C');
          setCustomMolecule(newMol);
          setSelectedMoleculeId('custom');
          setPeriodicWorkbenchOpen(false);
        }}
        onSynthesizeAndRun={(newMol) => {
          setCustomMolecule(newMol);
          setSelectedMoleculeId('custom');
          setPeriodicWorkbenchOpen(false);
        }}
      />

      {drawerOpen && (
        <GuidedLabDrawer
          isOpen={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          labId="chemistry"
          labName="Molecular Workbench"
          session={session}
          steps={[
            { title: 'Select preset or import structure file', pass: Boolean(mol?.formula) },
            { title: 'Run PySCF orbitals or VQE energy', pass: Boolean(backendSimMeta || orbitalsData) },
            { title: 'Generate surface, optimization, or IR modes', pass: Boolean(cubeMeta || freqResult || relaxResult || suiteTab !== 'core_vqe') },
            { title: 'Export QASM, JSON, or XYZ output', pass: runHistory.length > 0 },
          ]}
          reportData={{
            molecule: mol?.formula || 'custom',
            basisSet,
            activeSpace: activeSpaceInfo.casNotation,
            groundEnergy_Ha: Number(activeGroundEnergy?.toFixed?.(6) ?? 0),
          }}
        />
      )}

      <UnifiedNavbar session={session} />
    </div>
  );
}
