/**
 * Alpha Paradox Pulse Engine (Physical Control Synthesis)
 * Compiles logical QuantumCircuit operations into hardware-level analog waveforms:
 * - In-phase I(t) and Quadrature Q(t) envelopes (Gaussian DRAG pulses)
 * - Virtual-Z Frame Changes (0 ns phase shifts)
 * - Two-qubit Cross-Resonance (CR) & parametric flat-top pulses
 * - Dispersive resonator readout & active reset pulses
 *
 * Calibrated dynamically from Silicon TCAD profiles when provided.
 */

function parseAngle(val, fallback = Math.PI) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.trim().toLowerCase().replace(/π/g, 'pi');
    if (cleaned === 'pi') return Math.PI;
    if (cleaned === '-pi') return -Math.PI;
    const piFrac = cleaned.match(/^(-?\d*\.?\d*)?\*?pi(?:\/(\d+\.?\d*))?$/);
    if (piFrac) {
      const mult = piFrac[1] === '' || piFrac[1] === undefined ? 1 : piFrac[1] === '-' ? -1 : parseFloat(piFrac[1]);
      const div = piFrac[2] ? parseFloat(piFrac[2]) : 1;
      if (Number.isFinite(mult) && Number.isFinite(div) && div !== 0) {
        return (mult * Math.PI) / div;
      }
    }
    const num = parseFloat(cleaned);
    if (Number.isFinite(num)) return num;
  }
  return fallback;
}

export class PulseEngine {
  constructor(config = {}) {
    this.dt = config.dt || 1.0; // Time resolution (ns per sample)
    this.anharmonicity = config.anharmonicity || -0.33e9; // Transmon anharmonicity (Hz)

    // Default gate durations in ns
    this.gateTimes = {
      singleQubit: 35,
      twoQubit: 300,
      readout: 1000,
      virtualZ: 0,
    };
  }

  /**
   * Resolve physical qubit parameters from TCAD profiles, _calibration, or defaults.
   */
  _getQubitCal(qIdx, tcadProfiles) {
    const profile = Array.isArray(tcadProfiles)
      ? tcadProfiles.find((p) => p && p.qubitIndex === qIdx) || tcadProfiles[qIdx]
      : null;

    if (profile) {
      return {
        omega01_GHz: Number(profile.omega01_GHz) || 5.2,
        omega_r_GHz: Number(profile.omega_r_GHz) || 6.85,
        alpha_MHz: Number(profile.alpha_MHz) || this.anharmonicity / 1e6 || -330,
        g_MHz: Number(profile.g_MHz) || 12.4,
        chi_MHz: Number(profile.chi_MHz) || -1.2,
      };
    }

    const cal = this._calibration;
    return {
      omega01_GHz: cal?.omega01_GHz ? cal.omega01_GHz - qIdx * 0.06 : 5.2 - qIdx * 0.12,
      omega_r_GHz: 6.8 + qIdx * 0.08,
      alpha_MHz: cal?.anharmonicity_MHz || this.anharmonicity / 1e6 || -330,
      g_MHz: 12.4,
      chi_MHz: -1.2,
    };
  }

  /**
   * Compile a QuantumCircuit into a hardware pulse schedule.
   * @param {Object} circuit
   * @param {Array|null} tcadProfiles Optional per-qubit TCAD profiles
   * @returns {Object} Pulse schedule dictionary mapping channels to pulse events
   */
  compile(circuit, tcadProfiles = null) {
    const emptySchedule = {
      channels: {},
      totalDuration: 0,
      pulseEvents: [],
      stats: {
        dragCount: 0,
        virtualZCount: 0,
        twoQubitCount: 0,
        readoutCount: 0,
        totalPulses: 0,
        maxRabi_MHz: 0,
      },
    };

    if (!circuit || !circuit.numQubits) return emptySchedule;

    const schedule = {
      channels: {},
      totalDuration: 0,
      pulseEvents: [],
      stats: { ...emptySchedule.stats },
    };

    // Track current timeline cursor (ns) per qubit
    const qubitTimes = new Array(circuit.numQubits).fill(0);

    // Initialize drive (d) and measurement (m) channels for each qubit
    for (let i = 0; i < circuit.numQubits; i++) {
      schedule.channels[`d${i}`] = [];
      schedule.channels[`m${i}`] = [];
    }

    const operations = Array.isArray(circuit.operations) ? circuit.operations : [];
    for (const op of operations) {
      if (!op || !Array.isArray(op.qubits) || op.qubits.length === 0) continue;

      if (op.gate === 'BARRIER') {
        // Align all target qubits to the latest start time
        const maxTime = Math.max(...op.qubits.map((q) => qubitTimes[q] || 0));
        for (const q of op.qubits) qubitTimes[q] = maxTime;
        continue;
      }

      if (op.gate === 'I' || op.gate === 'ID') {
        continue;
      }

      this._mapGateToPulses(op, schedule, qubitTimes, tcadProfiles);
    }

    schedule.totalDuration = qubitTimes.length > 0 ? Math.max(...qubitTimes) : 0;

    // Aggregate ordered pulse event list & summary metrics
    const events = [];
    let maxRabi = 0;
    for (const [channel, pulses] of Object.entries(schedule.channels)) {
      for (const p of pulses) {
        events.push({ ...p, channel });
        if (p.type === 'drag') schedule.stats.dragCount++;
        else if (p.type === 'frameChange') schedule.stats.virtualZCount++;
        else if (p.type === 'flattop') schedule.stats.twoQubitCount++;
        else if (p.type === 'square') schedule.stats.readoutCount++;
        if (Number.isFinite(p.rabi_MHz) && p.rabi_MHz > maxRabi) {
          maxRabi = p.rabi_MHz;
        }
      }
    }
    events.sort((a, b) => a.startTime - b.startTime || a.channel.localeCompare(b.channel));
    schedule.pulseEvents = events;
    schedule.stats.totalPulses = events.length;
    schedule.stats.maxRabi_MHz = Number(maxRabi.toFixed(2));

    return schedule;
  }

  _mapGateToPulses(op, schedule, qubitTimes, tcadProfiles) {
    const q0 = op.qubits[0];
    if (q0 === undefined || q0 >= qubitTimes.length) return;
    const startTime = qubitTimes[q0];
    const cal0 = this._getQubitCal(q0, tcadProfiles);
    const sqTime = this.gateTimes.singleQubit;
    const tqTime = this.gateTimes.twoQubit;
    const roTime = this.gateTimes.readout;

    const getParam = (key, idx, fallback) => {
      if (Array.isArray(op.params)) return parseAngle(op.params[idx], fallback);
      if (op.params && typeof op.params === 'object') {
        if (op.params[key] !== undefined) return parseAngle(op.params[key], fallback);
        if (op.params.angle !== undefined) return parseAngle(op.params.angle, fallback);
      }
      return fallback;
    };

    switch (op.gate) {
      // ── Single-Qubit Native Drives (X, Y, H, SX, RX, RY, U) ──
      case 'X': {
        this._addDragPulse(schedule, `d${q0}`, startTime, sqTime, 1.0, op.gate, 0, Math.PI, cal0);
        qubitTimes[q0] = startTime + sqTime;
        break;
      }

      case 'Y': {
        this._addDragPulse(schedule, `d${q0}`, startTime, sqTime, 1.0, op.gate, Math.PI / 2, Math.PI, cal0);
        qubitTimes[q0] = startTime + sqTime;
        break;
      }

      case 'SX':
      case 'V': {
        this._addDragPulse(schedule, `d${q0}`, startTime, sqTime, 0.5, op.gate, 0, Math.PI / 2, cal0);
        qubitTimes[q0] = startTime + sqTime;
        break;
      }

      case 'SXDG': {
        this._addDragPulse(schedule, `d${q0}`, startTime, sqTime, -0.5, op.gate, 0, -Math.PI / 2, cal0);
        qubitTimes[q0] = startTime + sqTime;
        break;
      }

      case 'H': {
        // Decompose Hadamard cleanly into Virtual-Z(pi) + RY(pi/2)
        this._addFrameChange(schedule, `d${q0}`, startTime, Math.PI, 'H:Vz(π)', cal0);
        this._addDragPulse(schedule, `d${q0}`, startTime, sqTime, 0.5, 'H', Math.PI / 2, Math.PI / 2, cal0);
        qubitTimes[q0] = startTime + sqTime;
        break;
      }

      case 'RX': {
        const theta = getParam('theta', 0, Math.PI / 2);
        const rxAmp = theta / Math.PI;
        this._addDragPulse(schedule, `d${q0}`, startTime, sqTime, rxAmp, op.gate, 0, theta, cal0);
        qubitTimes[q0] = startTime + sqTime;
        break;
      }

      case 'RY': {
        const theta = getParam('theta', 0, Math.PI / 2);
        const ryAmp = theta / Math.PI;
        this._addDragPulse(schedule, `d${q0}`, startTime, sqTime, ryAmp, op.gate, Math.PI / 2, theta, cal0);
        qubitTimes[q0] = startTime + sqTime;
        break;
      }

      case 'U':
      case 'U3': {
        const theta = getParam('theta', 0, Math.PI / 2);
        const phi = getParam('phi', 1, 0);
        const lambda = getParam('lambda', 2, Math.PI);
        if (Math.abs(lambda) > 1e-6) {
          this._addFrameChange(schedule, `d${q0}`, startTime, lambda, `U:Vz(${(lambda / Math.PI).toFixed(2)}π)`, cal0);
        }
        this._addDragPulse(schedule, `d${q0}`, startTime, sqTime, theta / Math.PI, 'U', Math.PI / 2, theta, cal0);
        if (Math.abs(phi) > 1e-6) {
          this._addFrameChange(schedule, `d${q0}`, startTime + sqTime, phi, `U:Vz(${(phi / Math.PI).toFixed(2)}π)`, cal0);
        }
        qubitTimes[q0] = startTime + sqTime;
        break;
      }

      // ── Virtual-Z Frame Changes (0 ns duration) ──
      case 'Z':
        this._addFrameChange(schedule, `d${q0}`, startTime, Math.PI, op.gate, cal0);
        break;

      case 'S':
      case 'SDG': {
        const ang = op.gate === 'S' ? Math.PI / 2 : -Math.PI / 2;
        this._addFrameChange(schedule, `d${q0}`, startTime, ang, op.gate, cal0);
        break;
      }

      case 'T':
      case 'TDG': {
        const ang = op.gate === 'T' ? Math.PI / 4 : -Math.PI / 4;
        this._addFrameChange(schedule, `d${q0}`, startTime, ang, op.gate, cal0);
        break;
      }

      case 'RZ':
      case 'P':
      case 'U1': {
        const ang = getParam('theta', 0, getParam('phi', 0, getParam('lambda', 0, Math.PI / 2)));
        this._addFrameChange(schedule, `d${q0}`, startTime, ang, op.gate, cal0);
        break;
      }

      // ── Two-Qubit Cross-Resonance & Controlled Gates ──
      case 'CX':
      case 'CZ':
      case 'CY':
      case 'CH':
      case 'CP':
      case 'CRX':
      case 'CRY':
      case 'CRZ': {
        const q1 = op.qubits[1] !== undefined ? op.qubits[1] : q0;
        const cal1 = this._getQubitCal(q1, tcadProfiles);
        const syncTime = Math.max(qubitTimes[q0], qubitTimes[q1] || 0);
        const theta = getParam('theta', 0, getParam('phi', 0, Math.PI));
        const scale = ['CP', 'CRX', 'CRY', 'CRZ'].includes(op.gate)
          ? Math.max(0.15, Math.min(1.0, Math.abs(theta) / Math.PI))
          : 1.0;

        const uChannel = `u${q0}_${q1}`;
        if (!schedule.channels[uChannel]) schedule.channels[uChannel] = [];

        this._addFlatTopPulse(schedule, uChannel, syncTime, tqTime, 0.8 * scale, op.gate, cal0, cal1, theta);

        // Echo / active cancellation pulse on target drive channel
        this._addDragPulse(
          schedule,
          `d${q1}`,
          syncTime + Math.round(tqTime * 0.15),
          sqTime,
          0.5 * scale,
          `${op.gate}:echo`,
          op.gate === 'CY' ? Math.PI / 2 : 0,
          (Math.PI / 2) * scale,
          cal1
        );

        qubitTimes[q0] = syncTime + tqTime;
        qubitTimes[q1] = syncTime + tqTime;
        break;
      }

      // ── Two-Qubit Heisenberg / Ising Coupling (RXX, RYY, RZZ, SWAP) ──
      case 'RXX':
      case 'RYY':
      case 'RZZ': {
        const q1 = op.qubits[1] !== undefined ? op.qubits[1] : q0;
        const cal1 = this._getQubitCal(q1, tcadProfiles);
        const syncTime = Math.max(qubitTimes[q0], qubitTimes[q1] || 0);
        const theta = getParam('theta', 0, Math.PI / 2);
        const scale = Math.max(0.2, Math.min(1.0, Math.abs(theta) / Math.PI));
        const uChannel = `u${q0}_${q1}`;
        if (!schedule.channels[uChannel]) schedule.channels[uChannel] = [];

        this._addFlatTopPulse(schedule, uChannel, syncTime, tqTime, 0.85 * scale, op.gate, cal0, cal1, theta);
        qubitTimes[q0] = syncTime + tqTime;
        qubitTimes[q1] = syncTime + tqTime;
        break;
      }

      case 'SWAP':
      case 'ISWAP': {
        const q1 = op.qubits[1] !== undefined ? op.qubits[1] : q0;
        const cal1 = this._getQubitCal(q1, tcadProfiles);
        const syncTime = Math.max(qubitTimes[q0], qubitTimes[q1] || 0);
        const swapDur = Math.round(tqTime * 1.5);
        const uChannel = `u${q0}_${q1}`;
        if (!schedule.channels[uChannel]) schedule.channels[uChannel] = [];

        this._addFlatTopPulse(schedule, uChannel, syncTime, swapDur, 0.9, op.gate, cal0, cal1, Math.PI);
        qubitTimes[q0] = syncTime + swapDur;
        qubitTimes[q1] = syncTime + swapDur;
        break;
      }

      // ── Multi-Qubit Gates (CCX, CSWAP, MCX) ──
      case 'CCX':
      case 'CSWAP':
      case 'MCX': {
        const syncTime = Math.max(...op.qubits.map((q) => qubitTimes[q] || 0));
        const target = op.qubits[op.qubits.length - 1];
        const calT = this._getQubitCal(target, tcadProfiles);
        const mcDur = Math.round(tqTime * 1.8);
        const uChannel = `u${q0}_${target}`;
        if (!schedule.channels[uChannel]) schedule.channels[uChannel] = [];

        this._addFlatTopPulse(schedule, uChannel, syncTime, mcDur, 0.95, op.gate, cal0, calT, Math.PI);
        this._addDragPulse(schedule, `d${target}`, syncTime + Math.round(mcDur * 0.4), sqTime, 0.7, `${op.gate}:tgt`, 0, Math.PI, calT);
        for (const q of op.qubits) {
          qubitTimes[q] = syncTime + mcDur;
        }
        break;
      }

      // ── Readout & Active Reset ──
      case 'MEASURE': {
        this._addSquarePulse(schedule, `m${q0}`, startTime, roTime, 1.0, op.gate, cal0);
        qubitTimes[q0] = startTime + roTime;
        break;
      }

      case 'RESET': {
        const resetDur = Math.round(roTime * 0.5);
        this._addSquarePulse(schedule, `m${q0}`, startTime, resetDur, 0.7, 'RESET:RO', cal0);
        this._addDragPulse(schedule, `d${q0}`, startTime + resetDur, sqTime, 1.0, 'RESET:X', 0, Math.PI, cal0);
        qubitTimes[q0] = startTime + resetDur + sqTime;
        break;
      }

      default: {
        const maxT = Math.max(...op.qubits.map((q) => qubitTimes[q] || 0));
        if (op.qubits.length === 1) {
          this._addDragPulse(schedule, `d${q0}`, maxT, sqTime, 0.8, op.gate, 0, Math.PI, cal0);
          qubitTimes[q0] = maxT + sqTime;
        } else {
          const target = op.qubits[1];
          const calT = this._getQubitCal(target, tcadProfiles);
          const uChannel = `u${q0}_${target}`;
          if (!schedule.channels[uChannel]) schedule.channels[uChannel] = [];
          this._addFlatTopPulse(schedule, uChannel, maxT, tqTime, 0.75, op.gate, cal0, calT, Math.PI);
          for (const q of op.qubits) qubitTimes[q] = maxT + tqTime;
        }
        break;
      }
    }
  }

  /**
   * Derivative Removal by Adiabatic Gate (DRAG) Envelope.
   * Implements Q(t) = -(lambda / (2*pi*alpha_GHz)) * dI/dt with units in GHz/ns so Q(t)
   * has realistic, visibly non-zero quadrature lobes suppressing |1> -> |2> leakage.
   */
  _addDragPulse(schedule, channel, startTime, duration, amplitude, label, phaseOffset = 0, theta = Math.PI, cal = null) {
    const samplesI = [];
    const samplesQ = [];
    const N = Math.max(4, Math.floor(duration / this.dt));
    const sigma = duration / 4.0;
    const mu = duration / 2.0;
    const pedestal = Math.exp(-0.5 * Math.pow((0 - mu) / sigma, 2));

    const alphaMHz = cal?.alpha_MHz ?? this.anharmonicity / 1e6 ?? -330;
    const alphaGHz = Math.abs(alphaMHz) > 20 ? alphaMHz / 1000 : -0.33;
    // Standard Motzoi DRAG beta (ns) with lambda = 1.0 for clean derivative cancellation visibility
    const dragBeta_ns = -1.0 / (2 * Math.PI * alphaGHz);

    let areaUnit = 0;
    for (let i = 0; i < N; i++) {
      const t = i * this.dt;
      const gRaw = (Math.exp(-0.5 * Math.pow((t - mu) / sigma, 2)) - pedestal) / (1 - pedestal);
      const tNext = Math.min(duration, (i + 1) * this.dt);
      const tPrev = Math.max(0, (i - 1) * this.dt);
      const gNext = (Math.exp(-0.5 * Math.pow((tNext - mu) / sigma, 2)) - pedestal) / (1 - pedestal);
      const gPrev = (Math.exp(-0.5 * Math.pow((tPrev - mu) / sigma, 2)) - pedestal) / (1 - pedestal);
      const dg = (gNext - gPrev) / Math.max(1e-6, tNext - tPrev);

      const rawI = gRaw * amplitude;
      const rawQ = dragBeta_ns * dg * amplitude;
      areaUnit += gRaw * this.dt;

      const rotI = rawI * Math.cos(phaseOffset) - rawQ * Math.sin(phaseOffset);
      const rotQ = rawI * Math.sin(phaseOffset) + rawQ * Math.cos(phaseOffset);

      samplesI.push(Number(rotI.toFixed(4)));
      samplesQ.push(Number(rotQ.toFixed(4)));
    }

    const rabi_MHz = areaUnit > 0
      ? Number(((Math.abs(theta) / (2 * Math.PI * areaUnit)) * 1000).toFixed(2))
      : 0;

    const peakI = Number(Math.max(...samplesI.map(Math.abs), 0).toFixed(4));
    const peakQ = Number(Math.max(...samplesQ.map(Math.abs), 0).toFixed(4));

    schedule.channels[channel].push({
      type: 'drag',
      startTime,
      duration,
      I: samplesI,
      Q: samplesQ,
      label,
      phase: Number(phaseOffset.toFixed(4)),
      theta: Number(theta.toFixed(4)),
      amplitude: Number(amplitude.toFixed(3)),
      carrierFreq_GHz: Number((cal?.omega01_GHz || 5.2).toFixed(4)),
      anharmonicity_MHz: Number(alphaMHz.toFixed(1)),
      dragBeta_ns: Number(dragBeta_ns.toFixed(4)),
      rabi_MHz,
      peakI,
      peakQ,
    });
  }

  _addFrameChange(schedule, channel, startTime, phase, label, cal = null) {
    schedule.channels[channel].push({
      type: 'frameChange',
      startTime,
      duration: 0,
      phase: Number(phase.toFixed(4)),
      theta: Number(phase.toFixed(4)),
      label,
      carrierFreq_GHz: Number((cal?.omega01_GHz || 5.2).toFixed(4)),
      rabi_MHz: 0,
      dragBeta_ns: 0,
      peakI: 0,
      peakQ: 0,
    });
  }

  _addFlatTopPulse(schedule, channel, startTime, duration, amplitude, label, calControl = null, calTarget = null, theta = Math.PI) {
    const samplesI = [];
    const samplesQ = [];
    const N = Math.max(8, Math.floor(duration / this.dt));
    const rise = Math.min(30, Math.floor(duration / 6));

    let areaUnit = 0;
    for (let i = 0; i < N; i++) {
      const t = i * this.dt;
      let env = 1.0;
      if (t < rise) {
        env = 0.5 * (1 - Math.cos((Math.PI * t) / rise));
      } else if (t > duration - rise) {
        env = 0.5 * (1 - Math.cos((Math.PI * (duration - t)) / rise));
      }
      areaUnit += env * this.dt;
      const valI = env * amplitude;
      // Small cross-resonance Stark-shift / rotary quadrature tone
      const valQ = env * amplitude * 0.14 * Math.sin((Math.PI * t) / Math.max(1, duration));
      samplesI.push(Number(valI.toFixed(4)));
      samplesQ.push(Number(valQ.toFixed(4)));
    }

    const rabi_MHz = areaUnit > 0
      ? Number(((Math.abs(theta) / (2 * Math.PI * areaUnit)) * 1000).toFixed(2))
      : 0;
    const gMHz = calControl?.g_MHz || calTarget?.g_MHz || 12.4;
    const detuningMHz = calControl && calTarget
      ? Math.max(20, Math.abs(calControl.omega01_GHz - calTarget.omega01_GHz) * 1000)
      : 120;
    const jEffMHz = Number(((gMHz * gMHz) / detuningMHz).toFixed(2));

    schedule.channels[channel].push({
      type: 'flattop',
      startTime,
      duration,
      I: samplesI,
      Q: samplesQ,
      label,
      phase: 0,
      theta: Number(theta.toFixed(4)),
      amplitude: Number(amplitude.toFixed(3)),
      carrierFreq_GHz: Number((calTarget?.omega01_GHz || calControl?.omega01_GHz || 5.08).toFixed(4)),
      coupling_MHz: gMHz,
      jEff_MHz: jEffMHz,
      rabi_MHz,
      dragBeta_ns: 0,
      peakI: Number(Math.max(...samplesI.map(Math.abs), 0).toFixed(4)),
      peakQ: Number(Math.max(...samplesQ.map(Math.abs), 0).toFixed(4)),
    });
  }

  _addSquarePulse(schedule, channel, startTime, duration, amplitude, label, cal = null) {
    const N = Math.max(4, Math.floor(duration / this.dt));
    // Include realistic cavity ring-up / ring-down edges so resonator response is physically faithful
    const ramp = Math.min(24, Math.max(2, Math.floor(N * 0.08)));
    const samplesI = [];
    const samplesQ = [];
    for (let i = 0; i < N; i++) {
      let env = 1.0;
      if (i < ramp) env = 1 - Math.exp(-(3.0 * (i + 1)) / ramp);
      else if (i >= N - ramp) env = Math.exp(-(3.0 * (i - (N - ramp) + 1)) / ramp);
      samplesI.push(Number((env * amplitude).toFixed(4)));
      samplesQ.push(Number((env * amplitude * 0.12).toFixed(4))); // dispersive quadrature response (χ-shift)
    }

    schedule.channels[channel].push({
      type: 'square',
      startTime,
      duration,
      I: samplesI,
      Q: samplesQ,
      label,
      phase: 0,
      amplitude: Number(amplitude.toFixed(3)),
      carrierFreq_GHz: Number((cal?.omega_r_GHz || 6.85).toFixed(4)),
      chi_MHz: Number((cal?.chi_MHz || -1.2).toFixed(2)),
      rabi_MHz: 0,
      dragBeta_ns: 0,
      peakI: Number(amplitude.toFixed(4)),
      peakQ: Number((amplitude * 0.12).toFixed(4)),
    });
  }
}

export const pulseEngine = new PulseEngine();
