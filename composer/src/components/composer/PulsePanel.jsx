import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCircuitStore } from '../../stores/circuitStore';
import { pulseEngine } from '../../quantum-engine/pulse-engine';
import CrossProductBridge from '../../quantum-engine/cross-product-bridge';
import { useEdaStore } from '../../stores/edaStore';
import { getCircuitTCADProfiles } from '../../quantum-engine/tcad-physics.js';
import '../../styles/pulsePanel.css';

export default function PulsePanel() {
  const navigate = useNavigate();
  const circuit = useCircuitStore(state => state.circuit);
  const edaComponents = useEdaStore(state => state.components);
  const canvasRef = useRef(null);
  const wrapperRef = useRef(null);
  const [pulseViewMode, setPulseViewMode] = useState('fit');
  const [containerWidth, setContainerWidth] = useState(820);

  const circuitSignature = useMemo(() => {
    if (!circuit) return 'empty';
    const opsSig = (circuit.operations || []).map(o => ({
      id: o.id,
      g: o.gate,
      q: o.qubits,
      c: o.clbits,
      p: o.params,
      t: o.timeSlice,
    }));
    return `${circuit.numQubits}|${circuit.numClbits}|${JSON.stringify(opsSig)}`;
  }, [circuit]);

  const tcadProfiles = useMemo(
    () => getCircuitTCADProfiles(circuit, { components: edaComponents }),
    [circuit, circuitSignature, edaComponents]
  );

  const q0Profile = tcadProfiles[0] || {};
  const calibration = pulseEngine._calibration || {
    omega01_GHz: q0Profile.omega01_GHz,
    anharmonicity_MHz: q0Profile.alpha_MHz,
  };

  const schedule = useMemo(() => {
    if (!circuit || !circuit.operations || circuit.operations.length === 0) return null;
    try {
      return pulseEngine.compile(circuit, tcadProfiles);
    } catch {
      return null;
    }
  }, [circuit, circuitSignature, tcadProfiles]);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 160) setContainerWidth(el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [circuitSignature]);

  useEffect(() => {
    if (!schedule || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');

    const chOrder = (name) => name.startsWith('d') ? 0 : name.startsWith('u') ? 1 : 2;
    const channels = Object.keys(schedule.channels)
      .filter(c => schedule.channels[c].length > 0)
      .sort((a, b) => chOrder(a) - chOrder(b) || a.localeCompare(b));
    if (channels.length === 0) return;

    const rowHeight = 76;
    const topRulerH = 22;
    const padding = 16;
    const labelWidth = 74;

    const totalDur = Math.max(1, schedule.totalDuration);
    const pixelsPerNs = pulseViewMode === 'fit'
      ? Math.max(0.25, (Math.max(520, containerWidth - 20) - labelWidth - padding * 2) / totalDur)
      : 2.0;
    const drawWidth = Math.max(460, totalDur * pixelsPerNs);

    const dpr = window.devicePixelRatio || 1;
    const totalW = drawWidth + labelWidth + padding * 2;
    const totalH = topRulerH + channels.length * rowHeight + padding * 2;
    canvas.width = totalW * dpr;
    canvas.height = totalH * dpr;
    canvas.style.width = `${totalW}px`;
    canvas.style.height = `${totalH}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#111116';
    ctx.fillRect(0, 0, totalW, totalH);

    const xOffset = labelWidth + padding;

    // Top time axis ruler
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillStyle = '#6b7280';
    ctx.font = '10px monospace';
    for (let tIdx = 0; tIdx <= 4; tIdx++) {
      const tVal = Math.round((totalDur * tIdx) / 4);
      const tx = xOffset + tVal * pixelsPerNs;
      ctx.beginPath();
      ctx.moveTo(tx, topRulerH - 4);
      ctx.lineTo(tx, totalH - padding);
      ctx.stroke();
      ctx.textAlign = tIdx === 0 ? 'left' : tIdx === 4 ? 'right' : 'center';
      ctx.fillText(`${tVal} ns`, tx, 14);
    }

    channels.forEach((ch, idx) => {
      const yOffset = topRulerH + padding + idx * rowHeight;
      const yMid = yOffset + rowHeight / 2;
      const pulses = schedule.channels[ch];
      const freqGHz = pulses[0]?.carrierFreq_GHz;

      ctx.fillStyle = ch.startsWith('m') ? '#34d399' : ch.startsWith('u') ? '#c084fc' : '#e5e7eb';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(ch, labelWidth, yMid);
      if (freqGHz) {
        ctx.fillStyle = '#6b7280';
        ctx.font = '9px monospace';
        ctx.fillText(`${freqGHz.toFixed(2)} GHz`, labelWidth, yMid + 13);
      }

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(xOffset, yMid);
      ctx.lineTo(xOffset + drawWidth, yMid);
      ctx.stroke();

      pulses.forEach(p => {
        if (p.type === 'frameChange') {
          const px = xOffset + p.startTime * pixelsPerNs;
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(px, yOffset + rowHeight / 2 - 16);
          ctx.lineTo(px, yOffset + rowHeight / 2 + 16);
          ctx.stroke();

          ctx.fillStyle = '#f59e0b';
          ctx.textAlign = 'center';
          ctx.font = '10px monospace';
          ctx.fillText(p.label || 'Vz', px, yOffset + 14);
        } else if (p.I && p.Q) {
          const numSamples = p.I.length;
          const ampScale = rowHeight / 2 - 14;
          const strokeColor = p.type === 'square' ? '#10b981' : p.type === 'flattop' ? '#a855f7' : '#3b82f6';
          const fillColor = p.type === 'square' ? 'rgba(16, 185, 129, 0.15)' : p.type === 'flattop' ? 'rgba(168, 85, 247, 0.15)' : 'rgba(59, 130, 246, 0.14)';
          const step = Math.max(1, Math.floor(numSamples / 180));

          ctx.fillStyle = fillColor;
          ctx.beginPath();
          ctx.moveTo(xOffset + p.startTime * pixelsPerNs, yMid);
          for (let i = 0; i < numSamples; i += step) {
            const px = xOffset + (p.startTime + i * pulseEngine.dt) * pixelsPerNs;
            const py = yMid - p.I[i] * ampScale;
            ctx.lineTo(px, py);
          }
          ctx.lineTo(xOffset + (p.startTime + p.duration) * pixelsPerNs, yMid);
          ctx.closePath();
          ctx.fill();

          // Q component (red, ×5 gain for DRAG derivative visibility)
          const qGain = p.type === 'drag' ? 5.0 : 1.0;
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (let i = 0; i < numSamples; i += step) {
            const px = xOffset + (p.startTime + i * pulseEngine.dt) * pixelsPerNs;
            const py = yMid - Math.max(-1, Math.min(1, p.Q[i] * qGain)) * ampScale;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();

          // I component
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let i = 0; i < numSamples; i += step) {
            const px = xOffset + (p.startTime + i * pulseEngine.dt) * pixelsPerNs;
            const py = yMid - p.I[i] * ampScale;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();

          ctx.fillStyle = '#e5e7eb';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(p.label, xOffset + (p.startTime + p.duration / 2) * pixelsPerNs, yOffset + 13);
        }
      });
    });
  }, [schedule, pulseViewMode, containerWidth, circuitSignature]);

  const handleExport = () => {
    if (!schedule) return;
    const json = JSON.stringify(schedule, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'alpha-pulse-schedule.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="pulse-panel-container">
      <div className="pulse-header">
        <div className="pulse-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 12c2-4 4-4 6 0s4 4 6 0 4-4 8 0" />
          </svg>
          <span>Microwave Pulse Synthesis</span>
          {calibration && calibration.omega01_GHz && (
            <span
              style={{
                fontSize: '0.65rem',
                color: '#34d399',
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                padding: '2px 8px',
                borderRadius: '10px',
                fontWeight: 600,
                fontFamily: 'monospace',
              }}
              title="Calibrated directly from Device Physics TCAD"
            >
              TCAD: ω₀₁={calibration.omega01_GHz} GHz (α={calibration.anharmonicity_MHz} MHz)
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {schedule && (
            <>
              <span className="pulse-stats">
                Duration: {schedule.totalDuration} ns | Pulses: {schedule.stats?.totalPulses || 0} | Peak Ω: {schedule.stats?.maxRabi_MHz || 0} MHz
              </span>
              <button
                className="pulse-export-btn"
                onClick={() => setPulseViewMode(m => m === 'fit' ? 'zoom' : 'fit')}
                style={{ cursor: 'pointer', fontFamily: 'monospace' }}
              >
                {pulseViewMode === 'fit' ? 'Fit All (Zoom 2×)' : 'Zoomed (Fit All)'}
              </button>
            </>
          )}
          <button
            className="pulse-export-btn"
            style={{
              background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.25), rgba(147, 51, 234, 0.25))',
              borderColor: '#8b5cf6',
              color: '#c084fc',
              fontWeight: '600',
              cursor: 'pointer',
            }}
            onClick={() => {
              CrossProductBridge.bridgeComposerToAnalog(navigate);
            }}
            title="Open time-dependent physical Hamiltonian and state evolution in Analog Node Engine"
          >
            Simulate in Analog (Hamiltonian)
          </button>
          <button className="pulse-export-btn" onClick={handleExport}>
            Export OpenPulse
          </button>
        </div>
      </div>

      <div ref={wrapperRef} className="pulse-canvas-wrapper">
        {!schedule ? (
          <div style={{ color: '#6b7280', textAlign: 'center', marginTop: '40px', fontSize: '0.9rem' }}>
            Add gates to the circuit to synthesize real-time physical microwave pulses.
          </div>
        ) : (
          <canvas ref={canvasRef} className="pulse-canvas" />
        )}
      </div>
    </div>
  );
}
