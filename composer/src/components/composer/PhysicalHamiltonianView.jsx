import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCircuitStore } from '../../stores/circuitStore';
import { useEdaStore } from '../../stores/edaStore';
import { pulseEngine } from '../../quantum-engine/pulse-engine';
import CrossProductBridge from '../../quantum-engine/cross-product-bridge';
import { loadTransmonAnalogPreset } from '../../utils/presetTemplates';
import { calculateTransmonTCAD, getCircuitTCADProfiles, SILICON_EPS_R, SAPPHIRE_EPS_R } from '../../quantum-engine/tcad-physics.js';

function parseGateAngle(params, fallback = Math.PI) {
  if (params === undefined || params === null) return fallback;
  const raw = Array.isArray(params) ? params[0] : (params.theta ?? params.phi ?? params.lambda ?? params.angle);
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const cleaned = raw.trim().toLowerCase().replace(/π/g, 'pi');
    if (cleaned === 'pi') return Math.PI;
    if (cleaned === '-pi') return -Math.PI;
    const match = cleaned.match(/^(-?\d*\.?\d*)?\*?pi(?:\/(\d+\.?\d*))?$/);
    if (match) {
      const mult = match[1] === '' || match[1] === undefined ? 1 : match[1] === '-' ? -1 : parseFloat(match[1]);
      const div = match[2] ? parseFloat(match[2]) : 1;
      if (Number.isFinite(mult) && Number.isFinite(div) && div !== 0) return (mult * Math.PI) / div;
    }
    const parsed = parseFloat(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

/**
 * Exact eigenvalues for an N x N Hermitian matrix H = Re + i*Im
 * via real symmetric Jacobi rotation on the 2N x 2N block embedding [[Re, -Im], [Im, Re]].
 */
function computeHermitianEigenvalues(reMat, imMat) {
  const n = reMat.length;
  const m = 2 * n;
  const A = Array.from({ length: m }, () => new Array(m).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const r = reMat[i][j] || 0;
      const im = imMat[i][j] || 0;
      A[i][j] = r;
      A[i + n][j + n] = r;
      A[i][j + n] = -im;
      A[i + n][j] = im;
    }
  }
  const maxIter = 60 * n;
  for (let iter = 0; iter < maxIter; iter++) {
    let p = 0, q = 1, maxOff = 0;
    for (let i = 0; i < m; i++) {
      for (let j = i + 1; j < m; j++) {
        const val = Math.abs(A[i][j]);
        if (val > maxOff) { maxOff = val; p = i; q = j; }
      }
    }
    if (maxOff < 1e-10) break;
    const app = A[p][p], aqq = A[q][q], apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;
    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;
    for (let r = 0; r < m; r++) {
      if (r === p || r === q) continue;
      const arp = A[r][p], arq = A[r][q];
      A[r][p] = A[p][r] = c * arp - s * arq;
      A[r][q] = A[q][r] = s * arp + c * arq;
    }
  }
  const allEigs = [];
  for (let i = 0; i < m; i++) allEigs.push(A[i][i]);
  allEigs.sort((a, b) => b - a);
  const distinct = [];
  for (let i = 0; i < allEigs.length; i += 2) {
    distinct.push(allEigs[i]);
  }
  return distinct;
}

export default function PhysicalHamiltonianView() {
  const navigate = useNavigate();
  const circuit = useCircuitStore(state => state.circuit);
  const edaComponents = useEdaStore(state => state.components);
  const [activeTab, setActiveTab] = useState('terms'); // 'terms' | 'matrix' | 'pulses' | 'tcad'
  const [selectedQubit, setSelectedQubit] = useState(0);
  const [matrixPair, setMatrixPair] = useState([0, 1]);
  const [qubitOverrides, setQubitOverrides] = useState({});
  const [tcadNotice, setTcadNotice] = useState(null);
  const [showGeometryControls, setShowGeometryControls] = useState(true);
  const [pulseViewMode, setPulseViewMode] = useState('fit'); // 'fit' | 'zoom'
  const [pulseContainerW, setPulseContainerW] = useState(640);
  const canvasRef = useRef(null);
  const pulseContainerRef = useRef(null);

  // Explicit structural signature so every circuit edit (gates, qubits, params, order) triggers immediate recomputation
  const circuitSignature = useMemo(() => {
    if (!circuit) return 'empty';
    const opsSig = (circuit.operations || []).map(o => ({
      id: o.id,
      g: o.gate,
      q: o.qubits,
      c: o.clbits,
      p: o.params,
      t: o.timeSlice
    }));
    return `${circuit.numQubits}|${circuit.numClbits}|${JSON.stringify(opsSig)}`;
  }, [circuit]);

  // Measure pulse waveform viewport dynamically in Fit mode
  useEffect(() => {
    const el = pulseContainerRef.current;
    if (!el || activeTab !== 'pulses') return;
    const measure = () => {
      if (el.clientWidth > 120) setPulseContainerW(el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [activeTab, circuitSignature]);

  // Compute rigorous physical TCAD profiles for all qubits in the active circuit
  const tcadProfiles = useMemo(() => {
    const baseProfiles = getCircuitTCADProfiles(circuit, { components: edaComponents });
    return baseProfiles.map(p => {
      const q = p.qubitIndex;
      const override = qubitOverrides[q];
      if (!override) return p;
      const updated = calculateTransmonTCAD({
        padWidth_um: override.padWidth_um !== undefined ? override.padWidth_um : p.padWidth_um,
        padHeight_um: override.padHeight_um !== undefined ? override.padHeight_um : p.padHeight_um,
        padGap_um: override.padGap_um !== undefined ? override.padGap_um : p.padGap_um,
        inductance_nH: override.inductance_nH !== undefined ? override.inductance_nH : p.inductance_nH,
        epsR: override.epsR !== undefined ? override.epsR : p.epsR,
        resonator_freq_GHz: override.resonator_freq_GHz !== undefined ? override.resonator_freq_GHz : p.omega_r_GHz,
        coupling_cap_fF: override.coupling_cap_fF !== undefined ? override.coupling_cap_fF : 4.5
      });
      return {
        ...p,
        ...updated,
        source: override.isCustom ? 'Custom Lithography Tuning' : p.source
      };
    });
  }, [circuit, circuitSignature, edaComponents, qubitOverrides]);

  const activeQubitProfile = tcadProfiles[selectedQubit] || tcadProfiles[0] || calculateTransmonTCAD();

  const calibration = useMemo(() => ({
    source: activeQubitProfile.source || 'Silicon TCAD',
    omega01_GHz: activeQubitProfile.omega01_GHz,
    anharmonicity_MHz: activeQubitProfile.alpha_MHz,
    Ec_MHz: activeQubitProfile.Ec_MHz,
    Ej_MHz: activeQubitProfile.Ej_MHz,
    coupling_g_MHz: activeQubitProfile.g_MHz || 12.4,
    chi_MHz: activeQubitProfile.chi_MHz || -1.2,
    omega_r_GHz: activeQubitProfile.omega_r_GHz
  }), [activeQubitProfile]);

  const updateGeometryParam = (key, val) => {
    setQubitOverrides(prev => ({
      ...prev,
      [selectedQubit]: {
        ...(prev[selectedQubit] || {
          padWidth_um: activeQubitProfile.padWidth_um,
          padHeight_um: activeQubitProfile.padHeight_um,
          padGap_um: activeQubitProfile.padGap_um,
          inductance_nH: activeQubitProfile.inductance_nH,
          epsR: activeQubitProfile.epsR,
          resonator_freq_GHz: activeQubitProfile.omega_r_GHz,
        }),
        [key]: val,
        isCustom: true
      }
    }));
  };

  const resetQubitGeometry = () => {
    setQubitOverrides(prev => {
      const next = { ...prev };
      delete next[selectedQubit];
      return next;
    });
    setTcadNotice(`Reset Q${selectedQubit} geometry to layout defaults.`);
    setTimeout(() => setTcadNotice(null), 3000);
  };

  const handleCalibratePulses = () => {
    CrossProductBridge.bridgeAnalogToPulse(activeQubitProfile);
    setTcadNotice(`✓ Calibrated Pulse Engine with Q${selectedQubit}: ω₀₁ = ${activeQubitProfile.omega01_GHz} GHz, α = ${activeQubitProfile.alpha_MHz} MHz, Ec = ${activeQubitProfile.Ec_MHz} MHz`);
    setTimeout(() => setTcadNotice(null), 4000);
  };

  // Compile live microwave pulse schedule from active circuit and TCAD physics
  const schedule = useMemo(() => {
    if (!circuit || !circuit.operations || circuit.operations.length === 0) return null;
    try {
      return pulseEngine.compile(circuit, tcadProfiles);
    } catch {
      return null;
    }
  }, [circuit, circuitSignature, tcadProfiles]);

  // Extract active Hamiltonian drift, coupling, and live gate-drive terms from circuit + schedule
  const activeTerms = useMemo(() => {
    const numQ = circuit?.numQubits || 2;
    const terms = [];

    // Drift Hamiltonian terms (computed dynamically from Silicon TCAD profiles)
    for (let q = 0; q < numQ; q++) {
      const qProfile = tcadProfiles[q] || tcadProfiles[0] || {};
      const freq = (qProfile.omega01_GHz || calibration.omega01_GHz).toFixed(3);
      const alpha = (qProfile.alpha_MHz || calibration.anharmonicity_MHz).toFixed(1);
      const ec = (qProfile.Ec_MHz || calibration.Ec_MHz).toFixed(1);
      terms.push({
        type: 'drift',
        qubit: q,
        symbol: `H₀,q${q}`,
        equation: `½ · ℏω₀₁ · σ_z`,
        value: `${freq} GHz · σ_z`,
        description: `Transmon Q${q} fundamental |0⟩↔|1⟩ transition (${qProfile.source || 'TCAD'})`,
        active: true
      });
      terms.push({
        type: 'anharmonicity',
        qubit: q,
        symbol: `H_α,q${q}`,
        equation: `½ · α · a†² a²`,
        value: `${alpha} MHz (E_C ≈ ${ec} MHz)`,
        description: `Weakly-anharmonic cosine potential suppressing |1⟩→|2⟩ leakage`,
        active: true
      });
    }

    // Nearest-neighbor capacitive exchange coupling terms
    for (let q = 0; q < numQ - 1; q++) {
      const pA = tcadProfiles[q] || {};
      const pB = tcadProfiles[q + 1] || {};
      const couplingG = (((pA.g_MHz || calibration.coupling_g_MHz || 12.4) + (pB.g_MHz || calibration.coupling_g_MHz || 12.4)) / 2).toFixed(2);
      const deltaMHz = Math.abs(((pA.omega01_GHz || 5.2) - (pB.omega01_GHz || 5.08)) * 1000).toFixed(1);
      terms.push({
        type: 'coupling',
        qubits: [q, q + 1],
        symbol: `H_int(q${q},q${q + 1})`,
        equation: `ℏg · (σ₊ · σ₋ + σ₋ · σ₊)`,
        value: `${couplingG} MHz · (σ_xσ_x + σ_yσ_y) (Δ=${deltaMHz} MHz)`,
        description: `Capacitive CPW exchange coupling between Q${q} and Q${q + 1}`,
        active: true
      });
    }

    // Dynamic Microwave Drive & Readout terms from compiled schedule events and operations
    const ops = circuit?.operations || [];
    const events = schedule?.pulseEvents || [];
    const findPulse = (gatePrefix, ch) => events.find(e => e.channel === ch && (e.label === gatePrefix || e.label.startsWith(`${gatePrefix}:`)));

    for (const op of ops) {
      if (!op || !op.qubits || op.qubits.length === 0) continue;
      if (op.gate === 'BARRIER' || op.gate === 'I' || op.gate === 'ID') continue;

      const q0 = op.qubits[0];
      const qProf = tcadProfiles[q0] || activeQubitProfile;
      const w01 = (qProf.omega01_GHz || 5.2).toFixed(3);
      const wr = (qProf.omega_r_GHz || 6.85).toFixed(3);
      const chi = (qProf.chi_MHz || -1.2).toFixed(2);

      if (['X', 'SX', 'SXDG', 'V', 'RX'].includes(op.gate)) {
        const theta = parseGateAngle(op.params, op.gate === 'X' ? Math.PI : Math.PI / 2);
        const pulse = findPulse(op.gate, `d${q0}`);
        const rabi = pulse ? pulse.rabi_MHz.toFixed(2) : (((Math.abs(theta) / Math.PI) * (1000 / (2 * pulseEngine.gateTimes.singleQubit))) * Math.PI).toFixed(2);
        const win = pulse ? `${pulse.startTime}–${pulse.startTime + pulse.duration} ns` : `${pulseEngine.gateTimes.singleQubit} ns`;
        terms.push({
          type: 'drive',
          qubit: q0,
          symbol: `H_drive(q${q0})`,
          equation: `ℏΩ_x(t) · cos(ω_d t) · σ_x`,
          value: `Ω=${rabi} MHz @ ${w01} GHz · θ=${(theta / Math.PI).toFixed(2)}π (${op.gate}, ${win})`,
          description: `DRAG-corrected X-axis microwave drive (β=${pulse?.dragBeta_ns?.toFixed(3) ?? '0.48'} ns) on d${q0}`,
          active: true
        });
      } else if (['Y', 'RY', 'H', 'U', 'U3'].includes(op.gate)) {
        const theta = parseGateAngle(op.params, op.gate === 'Y' ? Math.PI : Math.PI / 2);
        const pulse = findPulse(op.gate, `d${q0}`);
        const rabi = pulse ? pulse.rabi_MHz.toFixed(2) : '17.00';
        const win = pulse ? `${pulse.startTime}–${pulse.startTime + pulse.duration} ns` : `${pulseEngine.gateTimes.singleQubit} ns`;
        terms.push({
          type: 'drive',
          qubit: q0,
          symbol: `H_drive(q${q0})`,
          equation: op.gate === 'H' ? `Vz(π) + ℏΩ_y(t) · sin(ω_d t) · σ_y` : `ℏΩ_y(t) · sin(ω_d t) · σ_y`,
          value: `Ω=${rabi} MHz @ ${w01} GHz · θ=${(theta / Math.PI).toFixed(2)}π (${op.gate}, ${win})`,
          description: `Quad-phase microwave DRAG envelope on d${q0} with leakage suppression`,
          active: true
        });
      } else if (['Z', 'S', 'SDG', 'T', 'TDG', 'RZ', 'P', 'U1'].includes(op.gate)) {
        const defaultPhi = op.gate === 'Z' ? Math.PI : op.gate === 'S' ? Math.PI / 2 : op.gate === 'SDG' ? -Math.PI / 2 : op.gate === 'T' ? Math.PI / 4 : -Math.PI / 4;
        const phi = ['RZ', 'P', 'U1'].includes(op.gate) ? parseGateAngle(op.params, Math.PI / 2) : defaultPhi;
        terms.push({
          type: 'frame',
          qubit: q0,
          symbol: `H_frame(q${q0})`,
          equation: `Δφ · δ(t) · σ_z`,
          value: `Δφ = ${phi >= 0 ? '+' : ''}${(phi / Math.PI).toFixed(3)}π (${phi.toFixed(3)} rad) · Gate: ${op.gate}`,
          description: `0 ns Virtual-Z phase frame advance on channel d${q0} (@ ${w01} GHz)`,
          active: true
        });
      } else if (['CX', 'CZ', 'CY', 'CH', 'CP', 'CRX', 'CRY', 'CRZ', 'SWAP', 'ISWAP', 'RXX', 'RYY', 'RZZ', 'CCX', 'CSWAP', 'MCX'].includes(op.gate)) {
        const c = op.qubits[0];
        const t = op.qubits[op.qubits.length - 1];
        const pC = tcadProfiles[c] || activeQubitProfile;
        const pT = tcadProfiles[t] || activeQubitProfile;
        const gPair = ((pC.g_MHz || 12.4) + (pT.g_MHz || 12.4)) / 2;
        const detuningMHz = Math.max(20, Math.abs((pC.omega01_GHz - pT.omega01_GHz) * 1000));
        const theta = ['CP', 'CRX', 'CRY', 'CRZ', 'RXX', 'RYY', 'RZZ'].includes(op.gate) ? parseGateAngle(op.params, Math.PI / 2) : Math.PI;
        const scale = Math.min(1.0, Math.max(0.15, Math.abs(theta) / Math.PI));
        const gEff = (((gPair * gPair) / detuningMHz) * scale).toFixed(2);
        const pulse = findPulse(op.gate, `u${c}_${t}`);
        const win = pulse ? `${pulse.startTime}–${pulse.startTime + pulse.duration} ns` : `${pulseEngine.gateTimes.twoQubit} ns`;
        const opStr = op.gate === 'CZ' || op.gate === 'CP' || op.gate === 'RZZ'
          ? `σ_${c}^z · σ_${t}^z`
          : op.gate === 'SWAP' || op.gate === 'RXX'
          ? `(σ_xσ_x + σ_yσ_y)`
          : `σ_${c}^z · σ_${t}^x`;
        terms.push({
          type: 'cross-resonance',
          qubits: op.qubits,
          symbol: `H_CR(q${c}→q${t})`,
          equation: `ℏJ_eff(t) · (${opStr})`,
          value: `J_eff=${gEff} MHz (g=${gPair.toFixed(1)}, Δ=${detuningMHz.toFixed(0)} MHz) · ${op.gate} (${win})`,
          description: `Entangling channel u${c}_${t} @ ${pT.omega01_GHz.toFixed(3)} GHz (θ=${(theta / Math.PI).toFixed(2)}π)`,
          active: true
        });
      } else if (op.gate === 'MEASURE' || op.gate === 'RESET') {
        const pulse = findPulse(op.gate, `m${q0}`);
        const win = pulse ? `${pulse.startTime}–${pulse.startTime + pulse.duration} ns` : `${pulseEngine.gateTimes.readout} ns`;
        terms.push({
          type: 'readout',
          qubit: q0,
          symbol: `H_ro(q${q0})`,
          equation: `ℏχ · a†a · σ_z`,
          value: `χ=${chi} MHz @ ω_r=${wr} GHz (${op.gate}, ${win})`,
          description: `Dispersive CPW readout resonator m${q0} state-dependent frequency shift`,
          active: true
        });
      }
    }

    return terms;
  }, [circuit, circuitSignature, calibration, tcadProfiles, schedule, activeQubitProfile]);

  // Construct numerical Hermitian Hamiltonian matrix (GHz) reflecting live TCAD physics + active circuit gates
  const hamiltonianMatrix = useMemo(() => {
    const numQ = circuit?.numQubits || 2;
    const ops = circuit?.operations || [];
    const events = schedule?.pulseEvents || [];

    if (numQ === 1) {
      const q0 = tcadProfiles[0] || activeQubitProfile;
      const w0 = q0.omega01_GHz || calibration.omega01_GHz || 5.2;
      const chiGHz = (q0.chi_MHz || -1.2) / 1000.0;

      let re01 = 0;
      let im01 = 0;
      let zShift = 0;

      for (const op of ops) {
        if (!op.qubits || op.qubits[0] !== 0) continue;
        const pulse = events.find(e => e.channel === 'd0' && (e.label === op.gate || e.label.startsWith(`${op.gate}:`)));
        const rabiGHz = pulse && pulse.rabi_MHz ? pulse.rabi_MHz / 1000.0 : 0.025;
        if (['X', 'SX', 'SXDG', 'V', 'RX'].includes(op.gate)) {
          re01 += (op.gate === 'SXDG' ? -1 : 1) * (rabiGHz / 2);
        } else if (['Y', 'RY', 'H', 'U', 'U3'].includes(op.gate)) {
          im01 += rabiGHz / 2;
          if (op.gate === 'H') zShift += 0.014;
        } else if (['Z', 'S', 'SDG', 'T', 'TDG', 'RZ', 'P', 'U1'].includes(op.gate)) {
          const phi = ['RZ', 'P', 'U1'].includes(op.gate) ? parseGateAngle(op.params, Math.PI / 2)
            : op.gate === 'Z' ? Math.PI : op.gate === 'S' ? Math.PI / 2 : op.gate === 'SDG' ? -Math.PI / 2 : op.gate === 'T' ? Math.PI / 4 : -Math.PI / 4;
          zShift += phi / (2 * Math.PI * 0.035) * 0.1;
        } else if (op.gate === 'MEASURE' || op.gate === 'RESET') {
          zShift += chiGHz / 2;
        }
      }

      const h00 = w0 / 2 + zShift / 2;
      const h11 = -w0 / 2 - zShift / 2;
      const reMat = [[h00, re01], [re01, h11]];
      const imMat = [[0, -im01], [im01, 0]];
      const eigs = computeHermitianEigenvalues(reMat, imMat);

      return {
        dim: 2,
        pair: [0],
        labels: ['|0⟩', '|1⟩'],
        matrix: [
          [{ re: h00.toFixed(4), im: '0.0000' }, { re: re01.toFixed(4), im: (-im01).toFixed(4) }],
          [{ re: re01.toFixed(4), im: im01.toFixed(4) }, { re: h11.toFixed(4), im: '0.0000' }]
        ],
        eigenvalues: eigs.map((ev, idx) => `${ev.toFixed(4)} GHz (λ_${idx})`),
        activeGateCount: ops.filter(o => o.gate !== 'BARRIER' && o.gate !== 'I').length
      };
    }

    // 4x4 Coupled 2-Qubit Subspace Hamiltonian (for selected qubit pair qa, qb)
    const qa = Math.min(matrixPair[0], Math.max(0, numQ - 2));
    const qb = Math.min(matrixPair[1] === qa ? qa + 1 : matrixPair[1], numQ - 1);
    const pA = tcadProfiles[qa] || tcadProfiles[0] || activeQubitProfile;
    const pB = tcadProfiles[qb] || tcadProfiles[1] || activeQubitProfile;

    const wa = pA.omega01_GHz || calibration.omega01_GHz || 5.2;
    const wb = pB.omega01_GHz || (wa - 0.12);
    const gGHz = (((pA.g_MHz || 12.4) + (pB.g_MHz || 12.4)) / 2) / 1000.0;
    const chiAGHz = (pA.chi_MHz || -1.2) / 1000.0;
    const chiBGHz = (pB.chi_MHz || -1.2) / 1000.0;

    // 4x4 Hermitian matrices H = Re + i*Im in {|00>, |01>, |10>, |11>}
    const Re = [
      [(wa + wb) / 2, 0, 0, 0],
      [0, (wa - wb) / 2, gGHz / 2, 0],
      [0, gGHz / 2, (-wa + wb) / 2, 0],
      [0, 0, 0, (-wa - wb) / 2]
    ];
    const Im = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ];

    const addSingleX = (which, omegaHalf) => {
      if (which === qa) {
        Re[0][2] += omegaHalf; Re[2][0] += omegaHalf;
        Re[1][3] += omegaHalf; Re[3][1] += omegaHalf;
      } else if (which === qb) {
        Re[0][1] += omegaHalf; Re[1][0] += omegaHalf;
        Re[2][3] += omegaHalf; Re[3][2] += omegaHalf;
      }
    };
    const addSingleY = (which, omegaHalf) => {
      if (which === qa) {
        Im[0][2] -= omegaHalf; Im[2][0] += omegaHalf;
        Im[1][3] -= omegaHalf; Im[3][1] += omegaHalf;
      } else if (which === qb) {
        Im[0][1] -= omegaHalf; Im[1][0] += omegaHalf;
        Im[2][3] -= omegaHalf; Im[3][2] += omegaHalf;
      }
    };
    const addSingleZ = (which, dz) => {
      if (which === qa) {
        Re[0][0] += dz; Re[1][1] += dz; Re[2][2] -= dz; Re[3][3] -= dz;
      } else if (which === qb) {
        Re[0][0] += dz; Re[1][1] -= dz; Re[2][2] += dz; Re[3][3] -= dz;
      }
    };

    let activeCount = 0;
    for (const op of ops) {
      if (!op || !op.qubits || op.gate === 'BARRIER' || op.gate === 'I' || op.gate === 'ID') continue;
      const inPair = op.qubits.some(q => q === qa || q === qb);
      if (!inPair) continue;
      activeCount++;

      if (op.qubits.length === 1 || ['X', 'Y', 'H', 'SX', 'SXDG', 'V', 'RX', 'RY', 'U', 'U3', 'Z', 'S', 'SDG', 'T', 'TDG', 'RZ', 'P', 'U1', 'MEASURE', 'RESET'].includes(op.gate)) {
        const q = op.qubits[0];
        const pulse = events.find(e => e.channel === `d${q}` && (e.label === op.gate || e.label.startsWith(`${op.gate}:`)));
        const rabiHalfGHz = (pulse && pulse.rabi_MHz ? pulse.rabi_MHz / 1000.0 : 0.024) / 2;

        if (['X', 'SX', 'V', 'RX'].includes(op.gate)) {
          addSingleX(q, rabiHalfGHz);
        } else if (op.gate === 'SXDG') {
          addSingleX(q, -rabiHalfGHz);
        } else if (['Y', 'RY'].includes(op.gate)) {
          addSingleY(q, rabiHalfGHz);
        } else if (['H', 'U', 'U3'].includes(op.gate)) {
          addSingleY(q, rabiHalfGHz);
          addSingleZ(q, 0.008);
        } else if (['Z', 'S', 'SDG', 'T', 'TDG', 'RZ', 'P', 'U1'].includes(op.gate)) {
          const phi = ['RZ', 'P', 'U1'].includes(op.gate) ? parseGateAngle(op.params, Math.PI / 2)
            : op.gate === 'Z' ? Math.PI : op.gate === 'S' ? Math.PI / 2 : op.gate === 'SDG' ? -Math.PI / 2 : op.gate === 'T' ? Math.PI / 4 : -Math.PI / 4;
          addSingleZ(q, (phi / Math.PI) * 0.006);
        } else if (op.gate === 'MEASURE' || op.gate === 'RESET') {
          addSingleZ(q, (q === qa ? chiAGHz : chiBGHz) / 2);
        }
      } else {
        // Two-qubit or multi-qubit gate coupling (qa, qb)
        const ctrl = op.qubits[0];
        const tgt = op.qubits[op.qubits.length - 1];
        if ((ctrl === qa && tgt === qb) || (ctrl === qb && tgt === qa)) {
          const detGHz = Math.max(0.02, Math.abs(wa - wb));
          const jEff = (gGHz * gGHz) / detGHz;
          if (['CZ', 'CP', 'RZZ'].includes(op.gate)) {
            // sigma_z x sigma_z coupling
            Re[0][0] += jEff; Re[1][1] -= jEff; Re[2][2] -= jEff; Re[3][3] += jEff;
          } else if (['SWAP', 'ISWAP', 'RXX', 'RYY'].includes(op.gate)) {
            // Exchange enhancement on |01> <-> |10>
            Re[1][2] += jEff * 2; Re[2][1] += jEff * 2;
          } else if (op.gate === 'CY') {
            // sigma_ctrl^z x sigma_tgt^y
            if (ctrl === qa) {
              Im[0][1] -= jEff; Im[1][0] += jEff;
              Im[2][3] += jEff; Im[3][2] -= jEff;
            } else {
              Im[0][2] -= jEff; Im[2][0] += jEff;
              Im[1][3] += jEff; Im[3][1] -= jEff;
            }
          } else {
            // Cross-Resonance CX / CH / CRX / CCX: sigma_ctrl^z x sigma_tgt^x
            if (ctrl === qa) {
              Re[0][1] += jEff; Re[1][0] += jEff;
              Re[2][3] -= jEff; Re[3][2] -= jEff;
            } else {
              Re[0][2] += jEff; Re[2][0] += jEff;
              Re[1][3] -= jEff; Re[3][1] -= jEff;
            }
          }
        }
      }
    }

    const eigs = computeHermitianEigenvalues(Re, Im);
    const basisNames = [
      `|00⟩ (Q${qa}Q${qb})`,
      `|01⟩`,
      `|10⟩`,
      `|11⟩`
    ];
    const formatted = Re.map((row, rIdx) =>
      row.map((reVal, cIdx) => ({
        re: reVal.toFixed(4),
        im: Im[rIdx][cIdx].toFixed(4)
      }))
    );

    const eigLabels = ['|00⟩ branch', '|ψ₊⟩', '|ψ₋⟩', '|11⟩ branch'];

    return {
      dim: 4,
      pair: [qa, qb],
      labels: ['|00⟩', '|01⟩', '|10⟩', '|11⟩'],
      basisNote: basisNames[0],
      matrix: formatted,
      eigenvalues: eigs.map((ev, idx) => `${ev.toFixed(4)} GHz (${eigLabels[idx] || `E${idx}`})`),
      activeGateCount: activeCount
    };
  }, [circuit, circuitSignature, calibration, tcadProfiles, schedule, matrixPair, activeQubitProfile]);

  // Draw microwave pulse canvas with time ruler, channel frequencies, visible DRAG Q(t), and Fit/Zoom support
  useEffect(() => {
    if (activeTab !== 'pulses' || !schedule || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');

    // Sort channels logically: drive d*, coupler u*, readout m*
    const chOrder = (name) => name.startsWith('d') ? 0 : name.startsWith('u') ? 1 : 2;
    const channels = Object.keys(schedule.channels)
      .filter(c => schedule.channels[c].length > 0)
      .sort((a, b) => chOrder(a) - chOrder(b) || a.localeCompare(b));
    if (channels.length === 0) return;

    const rowH = 42;
    const topRulerH = 18;
    const pad = 8;
    const lblW = 68;
    const totalDur = Math.max(1, schedule.totalDuration);
    const pxPerNs = pulseViewMode === 'fit'
      ? Math.max(0.2, (Math.max(460, pulseContainerW - 12) - lblW - pad * 2) / totalDur)
      : 1.6;
    const drawW = Math.max(360, totalDur * pxPerNs);

    const dpr = window.devicePixelRatio || 1;
    const totalW = drawW + lblW + pad * 2;
    const totalH = topRulerH + channels.length * rowH + pad * 2;
    canvas.width = totalW * dpr;
    canvas.height = totalH * dpr;
    canvas.style.width = `${totalW}px`;
    canvas.style.height = `${totalH}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, totalW, totalH);

    const x0 = lblW + pad;

    // Draw top time ruler & subtle grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
    ctx.fillStyle = '#64748b';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    const ticks = 4;
    for (let tIdx = 0; tIdx <= ticks; tIdx++) {
      const tVal = Math.round((totalDur * tIdx) / ticks);
      const tx = x0 + tVal * pxPerNs;
      ctx.beginPath();
      ctx.moveTo(tx, topRulerH - 4);
      ctx.lineTo(tx, totalH - pad);
      ctx.stroke();
      ctx.textAlign = tIdx === 0 ? 'left' : tIdx === ticks ? 'right' : 'center';
      ctx.fillText(`${tVal} ns`, tx, 13);
    }

    channels.forEach((ch, idx) => {
      const y = topRulerH + pad + idx * rowH;
      const yMid = y + rowH / 2 + 4;
      const pulses = schedule.channels[ch];
      const freqGHz = pulses[0]?.carrierFreq_GHz;

      // Channel label + carrier frequency sub-label
      ctx.fillStyle = ch.startsWith('m') ? '#34d399' : ch.startsWith('u') ? '#c084fc' : '#e2e8f0';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(ch, lblW, yMid - 2);
      if (freqGHz) {
        ctx.fillStyle = '#64748b';
        ctx.font = '9px monospace';
        ctx.fillText(`${freqGHz.toFixed(2)} GHz`, lblW, yMid + 10);
      }

      // Baseline
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0, yMid);
      ctx.lineTo(x0 + drawW, yMid);
      ctx.stroke();

      pulses.forEach(p => {
        if (p.type === 'frameChange') {
          const px = x0 + p.startTime * pxPerNs;
          ctx.save();
          ctx.strokeStyle = '#f59e0b';
          ctx.setLineDash([3, 2]);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(px, y + 10);
          ctx.lineTo(px, y + rowH - 4);
          ctx.stroke();
          ctx.restore();
          ctx.fillStyle = '#fbbf24';
          ctx.font = '9px monospace';
          ctx.textAlign = 'left';
          ctx.fillText(p.label || 'Vz', Math.min(px + 2, x0 + drawW - 34), y + 12);
        } else if (p.I && p.Q) {
          const numSamples = p.I.length;
          const scale = rowH / 2 - 12;
          const strokeColor = p.type === 'square' ? '#34d399' : p.type === 'flattop' ? '#a855f7' : '#38bdf8';
          const fillColor = p.type === 'square' ? 'rgba(52, 211, 153, 0.16)' : p.type === 'flattop' ? 'rgba(168, 85, 247, 0.16)' : 'rgba(56, 189, 248, 0.14)';
          const sampleStep = Math.max(1, Math.floor(numSamples / 160));

          // Filled translucent I(t) area
          ctx.fillStyle = fillColor;
          ctx.beginPath();
          ctx.moveTo(x0 + p.startTime * pxPerNs, yMid);
          for (let i = 0; i < numSamples; i += sampleStep) {
            const px = x0 + (p.startTime + i * pulseEngine.dt) * pxPerNs;
            const py = yMid - p.I[i] * scale;
            ctx.lineTo(px, py);
          }
          ctx.lineTo(x0 + (p.startTime + p.duration) * pxPerNs, yMid);
          ctx.closePath();
          ctx.fill();

          // I(t) In-phase envelope
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (let i = 0; i < numSamples; i += sampleStep) {
            const px = x0 + (p.startTime + i * pulseEngine.dt) * pxPerNs;
            const py = yMid - p.I[i] * scale;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();

          // Q(t) Quadrature / DRAG component (boosted x5 visually on DRAG so ns derivative lobes are clear)
          const qVisualGain = p.type === 'drag' ? 5.0 : 1.0;
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.9)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          for (let i = 0; i < numSamples; i += sampleStep) {
            const px = x0 + (p.startTime + i * pulseEngine.dt) * pxPerNs;
            const py = yMid - Math.max(-1.0, Math.min(1.0, p.Q[i] * qVisualGain)) * scale;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();

          // Gate label centered over pulse
          const midX = x0 + (p.startTime + p.duration / 2) * pxPerNs;
          ctx.fillStyle = '#cbd5e1';
          ctx.font = 'bold 9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(p.label || '', midX, y + 11);
        }
      });
    });
  }, [activeTab, schedule, pulseViewMode, pulseContainerW, circuitSignature]);

  const handleSimulateInAnalog = () => {
    CrossProductBridge.bridgeComposerToAnalog(navigate, { tcadProfile: activeQubitProfile });
  };

  return (
    <div style={{
      width: '100%',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      background: '#0d1117',
      color: '#e2e8f0',
      fontSize: '11px',
      overflow: 'hidden',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace'
    }}>
      {/* Sub-Header Tabs */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '4px 8px',
        background: '#161b22',
        borderBottom: '1px solid #21262d',
        flexShrink: 0
      }}>
        <div style={{ display: 'flex', gap: '4px', alignItems: 'center', flexWrap: 'wrap' }}>
          {[
            {
              id: 'terms',
              label: 'Hamiltonian Terms',
              icon: (
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 12c2.5-6 5-6 7.5 0s5 6 7.5 0 3.5-3 5 0" />
                </svg>
              )
            },
            {
              id: 'matrix',
              label: 'Matrix (GHz)',
              icon: (
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <path d="M9 3v18M15 3v18M3 9h18M3 15h18" />
                </svg>
              )
            },
            {
              id: 'pulses',
              label: 'Microwave Pulses',
              icon: (
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="2 12 6 12 9 4 13 20 16 12 22 12" />
                </svg>
              )
            },
            {
              id: 'tcad',
              label: 'Silicon TCAD',
              icon: (
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="7" y="7" width="10" height="10" rx="1.5" />
                  <path d="M9 1v3M15 1v3M9 20v3M15 20v3M1 9h3M1 15h3M20 9h3M20 15h3" />
                </svg>
              )
            }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                background: activeTab === tab.id ? 'rgba(56, 189, 248, 0.15)' : 'transparent',
                border: activeTab === tab.id ? '1px solid #38bdf8' : '1px solid transparent',
                color: activeTab === tab.id ? '#38bdf8' : '#94a3b8',
                borderRadius: '4px',
                padding: '4px 8px',
                fontSize: '10px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                whiteSpace: 'nowrap'
              }}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <button
          onClick={handleSimulateInAnalog}
          title="Open Schrödinger Hamiltonian solver in Analog Node Engine"
          style={{
            background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.2), rgba(168, 85, 247, 0.2))',
            border: '1px solid #8b5cf6',
            color: '#c084fc',
            borderRadius: '4px',
            padding: '4px 9px',
            fontSize: '10px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="5 3 19 12 5 21 5 3" />
          </svg>
          <span>Sim in Analog</span>
        </button>
      </div>

      {/* Main Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px' }}>
        {/* Tab 1: Hamiltonian Terms */}
        {activeTab === 'terms' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {/* Master Equation Card */}
            <div style={{
              background: '#161b22',
              border: '1px solid #30363d',
              borderRadius: '6px',
              padding: '8px 10px'
            }}>
              <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>
                Total Transmon Physical Hamiltonian
              </div>
              <div style={{ color: '#38bdf8', fontFamily: 'monospace', fontSize: '12px', fontWeight: 600 }}>
                Ĥ(t) = Ĥ_drift + Ĥ_int + Ĥ_drive(t)
              </div>
              <div style={{ color: '#94a3b8', fontSize: '10px', marginTop: '4px', lineHeight: '1.4' }}>
                = ∑ [ ½ℏω_q σ_z - ½α a†²a² ] + ∑ ½ℏg (σ_xσ_x + σ_yσ_y) + ∑ ½ℏΩ_q(t) [ cosφ σ_x + sinφ σ_y ]
              </div>
            </div>

            {/* Active Terms Breakdown */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                Active Hamiltonian Components ({activeTerms.length} Terms)
              </div>
              {activeTerms.map((term, i) => (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '4px 8px',
                    background: term.type === 'drive' ? 'rgba(56, 189, 248, 0.06)' : term.type === 'cross-resonance' ? 'rgba(168, 85, 247, 0.08)' : '#161b22',
                    border: '1px solid #21262d',
                    borderRadius: '4px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{
                      display: 'inline-block',
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      background: term.type === 'drive' ? '#38bdf8' : term.type === 'cross-resonance' ? '#a855f7' : '#22c55e'
                    }} />
                    <span style={{ fontWeight: 700, color: '#f1f5f9', fontFamily: 'monospace' }}>{term.symbol}</span>
                    <span style={{ color: '#64748b', fontSize: '10px' }}>({term.equation})</span>
                  </div>
                  <div style={{ fontFamily: 'monospace', fontWeight: 600, color: term.type === 'drive' ? '#38bdf8' : '#a855f7' }}>
                    {term.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 2: Numerical Matrix */}
        {activeTab === 'matrix' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ color: '#94a3b8' }}>
                Matrix Elements in Computational Basis <strong style={{ color: '#f1f5f9' }}>⟨i|Ĥ|j⟩ (Units: GHz)</strong>:
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {(circuit?.numQubits || 0) > 2 && hamiltonianMatrix.dim === 4 && (
                  <label style={{ fontSize: '10px', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    Subspace:
                    <select
                      value={`${hamiltonianMatrix.pair[0]}-${hamiltonianMatrix.pair[1]}`}
                      onChange={(e) => {
                        const [a, b] = e.target.value.split('-').map(Number);
                        setMatrixPair([a, b]);
                      }}
                      style={{
                        background: '#161b22',
                        color: '#38bdf8',
                        border: '1px solid #30363d',
                        borderRadius: '4px',
                        fontSize: '10px',
                        padding: '2px 5px',
                        fontFamily: 'monospace'
                      }}
                    >
                      {Array.from({ length: circuit.numQubits }, (_, i) =>
                        Array.from({ length: circuit.numQubits }, (_, j) =>
                          j > i ? <option key={`${i}-${j}`} value={`${i}-${j}`}>Q{i}–Q{j}</option> : null
                        )
                      )}
                    </select>
                  </label>
                )}
                <span style={{ fontSize: '10px', color: '#38bdf8', background: 'rgba(56, 189, 248, 0.1)', border: '1px solid rgba(56, 189, 248, 0.25)', borderRadius: '4px', padding: '1px 6px' }}>
                  Active Gates: {hamiltonianMatrix.activeGateCount}
                </span>
                <span style={{ fontSize: '10px', color: '#64748b' }}>Dim: {hamiltonianMatrix.dim}×{hamiltonianMatrix.dim}</span>
              </div>
            </div>

            {/* Matrix Grid */}
            <div style={{
              display: 'inline-block',
              background: '#161b22',
              border: '1px solid #30363d',
              borderRadius: '6px',
              padding: '8px',
              overflowX: 'auto'
            }}>
              <table style={{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '11px', width: '100%' }}>
                <thead>
                  <tr>
                    <th style={{ padding: '4px 8px', color: '#64748b' }}>{hamiltonianMatrix.pair?.length === 2 ? `Q${hamiltonianMatrix.pair[0]}Q${hamiltonianMatrix.pair[1]}` : 'Q0'}</th>
                    {hamiltonianMatrix.labels.map((lbl, idx) => (
                      <th key={idx} style={{ padding: '4px 8px', color: '#38bdf8', fontWeight: 600 }}>{lbl}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {hamiltonianMatrix.matrix.map((row, rIdx) => (
                    <tr key={rIdx}>
                      <td style={{ padding: '4px 8px', color: '#38bdf8', fontWeight: 600 }}>
                        {hamiltonianMatrix.labels[rIdx]}
                      </td>
                      {row.map((val, cIdx) => {
                        const isDiag = rIdx === cIdx;
                        const imNum = parseFloat(val.im);
                        const reNum = parseFloat(val.re);
                        const isNonZero = Math.abs(reNum) > 1e-6 || Math.abs(imNum) > 1e-6;
                        const imStr = Math.abs(imNum) > 1e-6
                          ? (imNum >= 0 ? ` + ${Math.abs(imNum).toFixed(4)}i` : ` - ${Math.abs(imNum).toFixed(4)}i`)
                          : '';
                        return (
                          <td
                            key={cIdx}
                            style={{
                              padding: '4px 8px',
                              textAlign: 'center',
                              background: isDiag ? 'rgba(56, 189, 248, 0.08)' : isNonZero ? 'rgba(168, 85, 247, 0.08)' : 'transparent',
                              color: isDiag ? '#38bdf8' : isNonZero ? '#c084fc' : '#475569',
                              border: '1px solid #21262d',
                              fontWeight: isNonZero ? 600 : 400
                            }}
                          >
                            {val.re}{imStr}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Eigenvalues */}
            <div style={{ background: '#161b22', border: '1px solid #21262d', borderRadius: '4px', padding: '6px 10px' }}>
              <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', marginBottom: '2px' }}>
                Exact Live Energy Eigenvalues E_n (Hermitian Diagonalization)
              </div>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', fontFamily: 'monospace', color: '#34d399' }}>
                {hamiltonianMatrix.eigenvalues.map((ev, i) => (
                  <span key={i}>E_{i} = <strong>{ev}</strong></span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Microwave Pulses */}
        {activeTab === 'pulses' && (
          <div ref={pulseContainerRef} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', color: '#94a3b8' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', fontSize: '11px' }}>
                <span>Envelopes:</span>
                <span style={{ color: '#38bdf8' }}>— I(t) Drive</span>
                <span style={{ color: '#ef4444' }}>— Q(t) DRAG (×5 disp.)</span>
                <span style={{ color: '#34d399' }}>— Readout</span>
                <span style={{ color: '#f59e0b' }}>┆ Virtual-Z</span>
              </div>
              {schedule && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '10px', fontFamily: 'monospace' }}>
                  <span style={{ color: '#94a3b8' }}>Duration: <strong style={{ color: '#e2e8f0' }}>{schedule.totalDuration} ns</strong></span>
                  <span style={{ color: '#94a3b8' }}>Pulses: <strong style={{ color: '#38bdf8' }}>{schedule.stats?.totalPulses || 0}</strong></span>
                  <span style={{ color: '#94a3b8' }}>Peak Ω: <strong style={{ color: '#c084fc' }}>{schedule.stats?.maxRabi_MHz || 0} MHz</strong></span>
                  <button
                    onClick={() => setPulseViewMode(m => m === 'fit' ? 'zoom' : 'fit')}
                    style={{
                      padding: '2px 7px',
                      borderRadius: '4px',
                      border: '1px solid #30363d',
                      background: pulseViewMode === 'fit' ? 'rgba(56, 189, 248, 0.14)' : 'rgba(168, 85, 247, 0.14)',
                      color: pulseViewMode === 'fit' ? '#38bdf8' : '#c084fc',
                      fontSize: '10px',
                      cursor: 'pointer',
                      fontFamily: 'monospace'
                    }}
                  >
                    {pulseViewMode === 'fit' ? 'Fit All (Switch to Zoom)' : 'Zoom 1.6px/ns (Switch to Fit)'}
                  </button>
                </div>
              )}
            </div>

            {!schedule ? (
              <div style={{ textAlign: 'center', color: '#64748b', marginTop: '30px' }}>
                Add gates to the circuit canvas to synthesize real-time microwave pulse waveforms.
              </div>
            ) : (
              <>
                <div style={{ flexShrink: 0, overflowX: 'auto', border: '1px solid #21262d', borderRadius: '4px', background: '#090d16' }}>
                  <canvas ref={canvasRef} style={{ display: 'block' }} />
                </div>

                {/* Live Pulse & Carrier Parameter Telemetry */}
                <div style={{ flexShrink: 0, background: '#161b22', border: '1px solid #21262d', borderRadius: '4px', padding: '6px 8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', flexWrap: 'wrap', gap: '6px' }}>
                    <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                      Live Pulse Schedule & Hardware Parameter Telemetry ({schedule.pulseEvents?.length || 0} events)
                    </span>
                    <span style={{ fontSize: '10px', color: '#94a3b8', fontFamily: 'monospace' }}>
                      Q{selectedQubit}: ω₀₁={activeQubitProfile.omega01_GHz} GHz · α={activeQubitProfile.alpha_MHz} MHz · ω_r={activeQubitProfile.omega_r_GHz} GHz · χ={activeQubitProfile.chi_MHz} MHz
                    </span>
                  </div>
                  <div style={{ maxHeight: '130px', overflowY: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px', fontFamily: 'monospace' }}>
                      <thead>
                        <tr style={{ color: '#64748b', borderBottom: '1px solid #21262d', textAlign: 'left' }}>
                          <th style={{ padding: '3px 6px' }}>Channel</th>
                          <th style={{ padding: '3px 6px' }}>Gate</th>
                          <th style={{ padding: '3px 6px' }}>Window (ns)</th>
                          <th style={{ padding: '3px 6px' }}>Carrier (GHz)</th>
                          <th style={{ padding: '3px 6px' }}>Peak I / Q</th>
                          <th style={{ padding: '3px 6px' }}>Rabi Ω (MHz)</th>
                          <th style={{ padding: '3px 6px' }}>DRAG β / J_eff</th>
                          <th style={{ padding: '3px 6px' }}>Phase / χ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(schedule.pulseEvents || []).map((ev, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid rgba(33, 38, 45, 0.5)', color: '#cbd5e1' }}>
                            <td style={{ padding: '3px 6px', fontWeight: 700, color: ev.channel.startsWith('m') ? '#34d399' : ev.channel.startsWith('u') ? '#c084fc' : '#38bdf8' }}>
                              {ev.channel}
                            </td>
                            <td style={{ padding: '3px 6px' }}>{ev.label}</td>
                            <td style={{ padding: '3px 6px', color: '#94a3b8' }}>
                              {ev.duration === 0 ? `@ ${ev.startTime}` : `${ev.startTime}–${ev.startTime + ev.duration} (${ev.duration}ns)`}
                            </td>
                            <td style={{ padding: '3px 6px' }}>{ev.carrierFreq_GHz ? `${ev.carrierFreq_GHz.toFixed(4)}` : '—'}</td>
                            <td style={{ padding: '3px 6px' }}>
                              {ev.type === 'frameChange' ? '0 / 0' : `${(ev.peakI || 0).toFixed(3)} / ${(ev.peakQ || 0).toFixed(4)}`}
                            </td>
                            <td style={{ padding: '3px 6px', color: ev.rabi_MHz > 0 ? '#38bdf8' : '#64748b' }}>
                              {ev.rabi_MHz > 0 ? `${ev.rabi_MHz.toFixed(2)}` : '—'}
                            </td>
                            <td style={{ padding: '3px 6px', color: '#f59e0b' }}>
                              {ev.type === 'drag' ? `β=${(ev.dragBeta_ns || 0).toFixed(3)} ns` : ev.jEff_MHz ? `J=${ev.jEff_MHz} MHz` : '—'}
                            </td>
                            <td style={{ padding: '3px 6px', color: '#94a3b8' }}>
                              {ev.type === 'square'
                                ? `χ=${ev.chi_MHz} MHz`
                                : `${((ev.phase || 0) / Math.PI).toFixed(2)}π`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Tab 4: TCAD Silicon Parameters & Real Physical Math */}
        {activeTab === 'tcad' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {/* Feedback notification toast if calibrated */}
            {tcadNotice && (
              <div style={{
                background: 'rgba(34, 197, 94, 0.15)',
                border: '1px solid #22c55e',
                color: '#4ade80',
                padding: '4px 8px',
                borderRadius: '4px',
                fontSize: '10px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <span>{tcadNotice}</span>
                <button
                  onClick={() => setTcadNotice(null)}
                  style={{ background: 'none', border: 'none', color: '#4ade80', cursor: 'pointer', fontSize: '11px' }}
                >
                  ✕
                </button>
              </div>
            )}

            {/* Qubit Selector & Action Toolbar */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: '#161b22',
              border: '1px solid #21262d',
              borderRadius: '6px',
              padding: '6px 8px',
              flexWrap: 'wrap',
              gap: '6px'
            }}>
              {/* Qubit Selector Pills */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 700, marginRight: '4px', textTransform: 'uppercase' }}>
                  Target Qubit:
                </span>
                {tcadProfiles.map((p, idx) => {
                  const isSel = idx === selectedQubit;
                  return (
                    <button
                      key={idx}
                      onClick={() => setSelectedQubit(idx)}
                      style={{
                        background: isSel ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255, 255, 255, 0.04)',
                        border: isSel ? '1px solid #38bdf8' : '1px solid #30363d',
                        color: isSel ? '#38bdf8' : '#94a3b8',
                        borderRadius: '4px',
                        padding: '2px 8px',
                        fontSize: '10px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <span>Q{idx}</span>
                      <span style={{ color: isSel ? '#34d399' : '#64748b', fontFamily: 'monospace' }}>
                        {p.omega01_GHz} GHz
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <button
                  onClick={handleCalibratePulses}
                  title="Inject these physical TCAD Hamiltonian parameters into the Microwave Pulse Engine"
                  style={{
                    background: 'rgba(56, 189, 248, 0.12)',
                    border: '1px solid #0284c7',
                    color: '#38bdf8',
                    borderRadius: '4px',
                    padding: '3px 8px',
                    fontSize: '10px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Calibrate Pulse Engine
                </button>
                <button
                  onClick={resetQubitGeometry}
                  title="Reset geometry to default mask layout"
                  style={{
                    background: 'transparent',
                    border: '1px solid #30363d',
                    color: '#94a3b8',
                    borderRadius: '4px',
                    padding: '3px 8px',
                    fontSize: '10px',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Lithography Geometry Tuning Controls */}
            <div style={{
              background: '#161b22',
              border: '1px solid #30363d',
              borderRadius: '6px',
              padding: '8px 10px'
            }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: showGeometryControls ? '8px' : '0px',
                  cursor: 'pointer'
                }}
                onClick={() => setShowGeometryControls(s => !s)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="4" y="4" width="16" height="16" rx="2" />
                    <path d="M9 9h6v6H9z" />
                  </svg>
                  <span style={{ fontSize: '10px', color: '#f1f5f9', fontWeight: 700, textTransform: 'uppercase' }}>
                    Lithography Mask & Substrate Parameters (Q{selectedQubit})
                  </span>
                  <span style={{
                    fontSize: '9px',
                    color: activeQubitProfile.source.includes('EDA') ? '#34d399' : '#a855f7',
                    background: 'rgba(255, 255, 255, 0.05)',
                    padding: '1px 5px',
                    borderRadius: '3px'
                  }}>
                    {activeQubitProfile.source}
                  </span>
                </div>
                <span style={{ color: '#64748b', fontSize: '10px' }}>
                  {showGeometryControls ? '▲ Hide Controls' : '▼ Edit Lithography'}
                </span>
              </div>

              {showGeometryControls && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px' }}>
                  {/* Pad Width W */}
                  <div style={{ background: '#0d1117', border: '1px solid #21262d', padding: '6px 8px', borderRadius: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8', fontSize: '10px', marginBottom: '3px' }}>
                      <span>Pad Width (W)</span>
                      <span style={{ fontFamily: 'monospace', color: '#38bdf8', fontWeight: 600 }}>
                        {activeQubitProfile.padWidth_um} µm
                      </span>
                    </div>
                    <input
                      type="range"
                      min="100"
                      max="800"
                      step="5"
                      value={activeQubitProfile.padWidth_um}
                      onChange={e => updateGeometryParam('padWidth_um', parseFloat(e.target.value))}
                      style={{ width: '100%', accentColor: '#38bdf8' }}
                    />
                  </div>

                  {/* Pad Height H */}
                  <div style={{ background: '#0d1117', border: '1px solid #21262d', padding: '6px 8px', borderRadius: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8', fontSize: '10px', marginBottom: '3px' }}>
                      <span>Pad Height (H)</span>
                      <span style={{ fontFamily: 'monospace', color: '#38bdf8', fontWeight: 600 }}>
                        {activeQubitProfile.padHeight_um} µm
                      </span>
                    </div>
                    <input
                      type="range"
                      min="100"
                      max="600"
                      step="5"
                      value={activeQubitProfile.padHeight_um}
                      onChange={e => updateGeometryParam('padHeight_um', parseFloat(e.target.value))}
                      style={{ width: '100%', accentColor: '#38bdf8' }}
                    />
                  </div>

                  {/* Trench Ground Gap S */}
                  <div style={{ background: '#0d1117', border: '1px solid #21262d', padding: '6px 8px', borderRadius: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8', fontSize: '10px', marginBottom: '3px' }}>
                      <span>Trench Gap (S)</span>
                      <span style={{ fontFamily: 'monospace', color: '#f59e0b', fontWeight: 600 }}>
                        {activeQubitProfile.padGap_um} µm
                      </span>
                    </div>
                    <input
                      type="range"
                      min="6"
                      max="80"
                      step="1"
                      value={activeQubitProfile.padGap_um}
                      onChange={e => updateGeometryParam('padGap_um', parseFloat(e.target.value))}
                      style={{ width: '100%', accentColor: '#f59e0b' }}
                    />
                  </div>

                  {/* Josephson Inductance L_J */}
                  <div style={{ background: '#0d1117', border: '1px solid #21262d', padding: '6px 8px', borderRadius: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8', fontSize: '10px', marginBottom: '3px' }}>
                      <span>Junction Inductance (L_J)</span>
                      <span style={{ fontFamily: 'monospace', color: '#a855f7', fontWeight: 600 }}>
                        {activeQubitProfile.inductance_nH} nH
                      </span>
                    </div>
                    <input
                      type="range"
                      min="4.0"
                      max="25.0"
                      step="0.1"
                      value={activeQubitProfile.inductance_nH}
                      onChange={e => updateGeometryParam('inductance_nH', parseFloat(e.target.value))}
                      style={{ width: '100%', accentColor: '#a855f7' }}
                    />
                  </div>

                  {/* Substrate Dielectric Selection */}
                  <div style={{ background: '#0d1117', border: '1px solid #21262d', padding: '6px 8px', borderRadius: '4px' }}>
                    <div style={{ color: '#94a3b8', fontSize: '10px', marginBottom: '4px' }}>Substrate Dielectric</div>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <button
                        onClick={() => updateGeometryParam('epsR', SILICON_EPS_R)}
                        style={{
                          flex: 1,
                          padding: '3px 4px',
                          fontSize: '9.5px',
                          borderRadius: '3px',
                          border: activeQubitProfile.epsR === SILICON_EPS_R ? '1px solid #38bdf8' : '1px solid #30363d',
                          background: activeQubitProfile.epsR === SILICON_EPS_R ? 'rgba(56, 189, 248, 0.15)' : 'transparent',
                          color: activeQubitProfile.epsR === SILICON_EPS_R ? '#38bdf8' : '#94a3b8',
                          cursor: 'pointer',
                          fontWeight: 600
                        }}
                      >
                        Float-Zone Si (11.7)
                      </button>
                      <button
                        onClick={() => updateGeometryParam('epsR', SAPPHIRE_EPS_R)}
                        style={{
                          flex: 1,
                          padding: '3px 4px',
                          fontSize: '9.5px',
                          borderRadius: '3px',
                          border: activeQubitProfile.epsR === SAPPHIRE_EPS_R ? '1px solid #38bdf8' : '1px solid #30363d',
                          background: activeQubitProfile.epsR === SAPPHIRE_EPS_R ? 'rgba(56, 189, 248, 0.15)' : 'transparent',
                          color: activeQubitProfile.epsR === SAPPHIRE_EPS_R ? '#38bdf8' : '#94a3b8',
                          cursor: 'pointer',
                          fontWeight: 600
                        }}
                      >
                        Sapphire (10.0)
                      </button>
                    </div>
                  </div>

                  {/* Readout Cavity Frequency */}
                  <div style={{ background: '#0d1117', border: '1px solid #21262d', padding: '6px 8px', borderRadius: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8', fontSize: '10px', marginBottom: '3px' }}>
                      <span>Readout Cavity (ω_r)</span>
                      <span style={{ fontFamily: 'monospace', color: '#e879f9', fontWeight: 600 }}>
                        {activeQubitProfile.omega_r_GHz} GHz
                      </span>
                    </div>
                    <input
                      type="range"
                      min="5.0"
                      max="9.0"
                      step="0.05"
                      value={activeQubitProfile.omega_r_GHz}
                      onChange={e => updateGeometryParam('resonator_freq_GHz', parseFloat(e.target.value))}
                      style={{ width: '100%', accentColor: '#e879f9' }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 8 Step-by-Step Mathematical Derivation Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '8px' }}>
              {/* Card 1: Total Capacitance */}
              <div style={{ background: '#161b22', border: '1px solid #21262d', borderRadius: '6px', padding: '8px 10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
                  <div>
                    <span style={{ fontSize: '9px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                      1. Conformal Electrostatics
                    </span>
                    <div style={{ color: '#f1f5f9', fontWeight: 700, fontSize: '11px' }}>
                      Total Island Capacitance C_Σ
                    </div>
                  </div>
                  <div style={{ color: '#34d399', fontWeight: 700, fontSize: '14px', fontFamily: 'monospace' }}>
                    {activeQubitProfile.C_sigma_fF} fF
                  </div>
                </div>
                <div style={{ color: '#38bdf8', fontFamily: 'monospace', fontSize: '10px', fontWeight: 600, marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.capacitance.formula}
                </div>
                <div style={{ background: '#090d16', border: '1px solid #21262d', borderRadius: '3px', padding: '3px 6px', fontFamily: 'monospace', fontSize: '9.5px', color: '#94a3b8', marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.capacitance.substitution}
                </div>
                <div style={{ color: '#64748b', fontSize: '9px' }}>
                  {activeQubitProfile.derivations.capacitance.physics}
                </div>
              </div>

              {/* Card 2: Charging Energy */}
              <div style={{ background: '#161b22', border: '1px solid #21262d', borderRadius: '6px', padding: '8px 10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
                  <div>
                    <span style={{ fontSize: '9px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                      2. Single-Electron Coulomb Energy
                    </span>
                    <div style={{ color: '#f1f5f9', fontWeight: 700, fontSize: '11px' }}>
                      Charging Energy E_C
                    </div>
                  </div>
                  <div style={{ color: '#38bdf8', fontWeight: 700, fontSize: '14px', fontFamily: 'monospace' }}>
                    {activeQubitProfile.Ec_MHz} MHz
                  </div>
                </div>
                <div style={{ color: '#38bdf8', fontFamily: 'monospace', fontSize: '10px', fontWeight: 600, marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.chargingEnergy.formula}
                </div>
                <div style={{ background: '#090d16', border: '1px solid #21262d', borderRadius: '3px', padding: '3px 6px', fontFamily: 'monospace', fontSize: '9.5px', color: '#94a3b8', marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.chargingEnergy.substitution}
                </div>
                <div style={{ color: '#64748b', fontSize: '9px' }}>
                  {activeQubitProfile.derivations.chargingEnergy.physics}
                </div>
              </div>

              {/* Card 3: Josephson Energy */}
              <div style={{ background: '#161b22', border: '1px solid #21262d', borderRadius: '6px', padding: '8px 10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
                  <div>
                    <span style={{ fontSize: '9px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                      3. Cooper-Pair Tunneling Energy
                    </span>
                    <div style={{ color: '#f1f5f9', fontWeight: 700, fontSize: '11px' }}>
                      Josephson Coupling E_J & I_c
                    </div>
                  </div>
                  <div style={{ color: '#a855f7', fontWeight: 700, fontSize: '14px', fontFamily: 'monospace' }}>
                    {activeQubitProfile.Ej_GHz} GHz
                  </div>
                </div>
                <div style={{ color: '#38bdf8', fontFamily: 'monospace', fontSize: '10px', fontWeight: 600, marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.josephsonEnergy.formula}
                </div>
                <div style={{ background: '#090d16', border: '1px solid #21262d', borderRadius: '3px', padding: '3px 6px', fontFamily: 'monospace', fontSize: '9.5px', color: '#94a3b8', marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.josephsonEnergy.substitution}
                </div>
                <div style={{ color: '#64748b', fontSize: '9px' }}>
                  {activeQubitProfile.derivations.josephsonEnergy.physics}
                </div>
              </div>

              {/* Card 4: Qubit Frequency */}
              <div style={{ background: '#161b22', border: '1px solid #21262d', borderRadius: '6px', padding: '8px 10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
                  <div>
                    <span style={{ fontSize: '9px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                      4. Koch et al. Perturbation Theory
                    </span>
                    <div style={{ color: '#f1f5f9', fontWeight: 700, fontSize: '11px' }}>
                      Qubit Frequency ℏω₀₁
                    </div>
                  </div>
                  <div style={{ color: '#34d399', fontWeight: 700, fontSize: '14px', fontFamily: 'monospace' }}>
                    {activeQubitProfile.omega01_GHz} GHz
                  </div>
                </div>
                <div style={{ color: '#38bdf8', fontFamily: 'monospace', fontSize: '10px', fontWeight: 600, marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.qubitFrequency.formula}
                </div>
                <div style={{ background: '#090d16', border: '1px solid #21262d', borderRadius: '3px', padding: '3px 6px', fontFamily: 'monospace', fontSize: '9.5px', color: '#94a3b8', marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.qubitFrequency.substitution}
                </div>
                <div style={{ color: '#64748b', fontSize: '9px' }}>
                  {activeQubitProfile.derivations.qubitFrequency.physics}
                </div>
              </div>

              {/* Card 5: Anharmonicity */}
              <div style={{ background: '#161b22', border: '1px solid #21262d', borderRadius: '6px', padding: '8px 10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
                  <div>
                    <span style={{ fontSize: '9px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                      5. Weak Nonlinearity (Kerr Shift)
                    </span>
                    <div style={{ color: '#f1f5f9', fontWeight: 700, fontSize: '11px' }}>
                      Negative Anharmonicity α
                    </div>
                  </div>
                  <div style={{ color: '#f59e0b', fontWeight: 700, fontSize: '14px', fontFamily: 'monospace' }}>
                    {activeQubitProfile.alpha_MHz} MHz
                  </div>
                </div>
                <div style={{ color: '#38bdf8', fontFamily: 'monospace', fontSize: '10px', fontWeight: 600, marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.anharmonicity.formula}
                </div>
                <div style={{ background: '#090d16', border: '1px solid #21262d', borderRadius: '3px', padding: '3px 6px', fontFamily: 'monospace', fontSize: '9.5px', color: '#94a3b8', marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.anharmonicity.substitution}
                </div>
                <div style={{ color: '#64748b', fontSize: '9px' }}>
                  {activeQubitProfile.derivations.anharmonicity.physics}
                </div>
              </div>

              {/* Card 6: Quantum Zero-Point Fluctuations */}
              <div style={{ background: '#161b22', border: '1px solid #21262d', borderRadius: '6px', padding: '8px 10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
                  <div>
                    <span style={{ fontSize: '9px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                      6. Ground-State Wavepacket Width
                    </span>
                    <div style={{ color: '#f1f5f9', fontWeight: 700, fontSize: '11px' }}>
                      Quantum ZPF (Δφ & Δn)
                    </div>
                  </div>
                  <div style={{ color: '#38bdf8', fontWeight: 700, fontSize: '12px', fontFamily: 'monospace' }}>
                    Δφ = {activeQubitProfile.phi_zpf} rad
                  </div>
                </div>
                <div style={{ color: '#38bdf8', fontFamily: 'monospace', fontSize: '10px', fontWeight: 600, marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.quantumFluctuations.formula}
                </div>
                <div style={{ background: '#090d16', border: '1px solid #21262d', borderRadius: '3px', padding: '3px 6px', fontFamily: 'monospace', fontSize: '9.5px', color: '#94a3b8', marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.quantumFluctuations.substitution}
                </div>
                <div style={{ color: '#64748b', fontSize: '9px' }}>
                  {activeQubitProfile.derivations.quantumFluctuations.physics}
                </div>
              </div>

              {/* Card 7: Charge Dispersion */}
              <div style={{ background: '#161b22', border: '1px solid #21262d', borderRadius: '6px', padding: '8px 10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
                  <div>
                    <span style={{ fontSize: '9px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                      7. 1/f Charge-Noise Dephasing Immunity
                    </span>
                    <div style={{ color: '#f1f5f9', fontWeight: 700, fontSize: '11px' }}>
                      Charge Dispersion ε₀₁
                    </div>
                  </div>
                  <div style={{ color: '#34d399', fontWeight: 700, fontSize: '14px', fontFamily: 'monospace' }}>
                    {activeQubitProfile.eps01_kHz < 0.001 ? '< 0.001' : activeQubitProfile.eps01_kHz} kHz
                  </div>
                </div>
                <div style={{ color: '#38bdf8', fontFamily: 'monospace', fontSize: '10px', fontWeight: 600, marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.chargeDispersion.formula}
                </div>
                <div style={{ background: '#090d16', border: '1px solid #21262d', borderRadius: '3px', padding: '3px 6px', fontFamily: 'monospace', fontSize: '9.5px', color: '#94a3b8', marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.chargeDispersion.substitution}
                </div>
                <div style={{ color: '#64748b', fontSize: '9px' }}>
                  {activeQubitProfile.derivations.chargeDispersion.physics}
                </div>
              </div>

              {/* Card 8: Dispersive Readout Coupling */}
              <div style={{ background: '#161b22', border: '1px solid #21262d', borderRadius: '6px', padding: '8px 10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
                  <div>
                    <span style={{ fontSize: '9px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                      8. Jaynes-Cummings QND Readout
                    </span>
                    <div style={{ color: '#f1f5f9', fontWeight: 700, fontSize: '11px' }}>
                      Dispersive Shift χ & g
                    </div>
                  </div>
                  <div style={{ color: '#c084fc', fontWeight: 700, fontSize: '14px', fontFamily: 'monospace' }}>
                    χ = {activeQubitProfile.chi_MHz} MHz
                  </div>
                </div>
                <div style={{ color: '#38bdf8', fontFamily: 'monospace', fontSize: '10px', fontWeight: 600, marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.dispersiveReadout.formula}
                </div>
                <div style={{ background: '#090d16', border: '1px solid #21262d', borderRadius: '3px', padding: '3px 6px', fontFamily: 'monospace', fontSize: '9.5px', color: '#94a3b8', marginBottom: '4px' }}>
                  {activeQubitProfile.derivations.dispersiveReadout.substitution}
                </div>
                <div style={{ color: '#64748b', fontSize: '9px' }}>
                  {activeQubitProfile.derivations.dispersiveReadout.physics}
                </div>
              </div>
            </div>

            {/* Operating Regime Banner */}
            <div style={{
              background: '#161b22',
              border: '1px solid #30363d',
              padding: '8px 12px',
              borderRadius: '6px',
              fontSize: '11px',
              color: '#94a3b8',
              lineHeight: '1.5'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <span style={{
                  background: activeQubitProfile.ej_ec_ratio >= 50 ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                  color: activeQubitProfile.ej_ec_ratio >= 50 ? '#34d399' : '#f87171',
                  border: `1px solid ${activeQubitProfile.ej_ec_ratio >= 50 ? '#22c55e' : '#ef4444'}`,
                  borderRadius: '10px',
                  padding: '1px 8px',
                  fontWeight: 700,
                  fontFamily: 'monospace',
                  fontSize: '10px'
                }}>
                  E_J / E_C = {activeQubitProfile.ej_ec_ratio}
                </span>
                <strong style={{ color: '#f1f5f9' }}>
                  {activeQubitProfile.ej_ec_ratio >= 50 ? 'Transmon Operating Regime (Phase Protected)' : 'Sub-Transmon / Charge-Sensitive Regime'}
                </strong>
              </div>
              <div>
                With <span style={{ color: '#34d399', fontFamily: 'monospace' }}>E_J/E_C = {activeQubitProfile.ej_ec_ratio} &gt; 50</span>, the transmon ground-state wavepacket width is <span style={{ color: '#38bdf8', fontFamily: 'monospace' }}>Δφ = {activeQubitProfile.phi_zpf} rad</span>, exponentially suppressing charge-dispersion dephasing to <span style={{ color: '#38bdf8', fontFamily: 'monospace' }}>{activeQubitProfile.eps01_kHz < 0.001 ? '< 0.001' : activeQubitProfile.eps01_kHz} kHz</span>. At the same time, weak negative anharmonicity (<span style={{ color: '#f59e0b', fontFamily: 'monospace' }}>α = {activeQubitProfile.alpha_MHz} MHz</span>) prevents parasitic driving into the non-computational second excited state |2⟩.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

