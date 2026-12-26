import React from 'react';

export default function QaoaControlsBar({ value, onChange, allowWarmStart = false }) {
  const { qaoa_reps = 2, init_strategy = 'linear_ramp', optimizer = 'COBYLA', shots = 0 } = value;
  const labelStyle = { fontSize: '0.64rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 };
  return (
    <div
      className="fin-qaoa-bar"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
        gap: '10px',
        padding: '10px',
        background: '#f1f5f9',
        border: '1px solid #d8e0ea',
        borderRadius: '5px',
      }}
    >
      <label style={labelStyle}>
        <span style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>QAOA Depth p</span>
          <strong style={{ color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>{qaoa_reps}</strong>
        </span>
        <input className="lab-slider" type="range" min="1" max="4" step="1" value={qaoa_reps} onChange={(e) => onChange({ ...value, qaoa_reps: Number(e.target.value) })} style={{ width: '100%' }} />
      </label>
      <label style={labelStyle}>
        <span>Init Strategy</span>
        <select className="lab-select" value={init_strategy} onChange={(e) => onChange({ ...value, init_strategy: e.target.value })}>
          {allowWarmStart && <option value="warm_start">Warm-Start (Relaxed MV)</option>}
          <option value="linear_ramp">Linear Ramp (Annealing)</option>
          <option value="interp">INTERP (Zhou 2020)</option>
          <option value="random">Random Seeded</option>
        </select>
      </label>
      <label style={labelStyle}>
        <span>Classical Optimizer</span>
        <select className="lab-select" value={optimizer} onChange={(e) => onChange({ ...value, optimizer: e.target.value })}>
          <option value="COBYLA">COBYLA</option>
          <option value="SPSA">SPSA (Shot-noise tolerant)</option>
          <option value="SLSQP">SLSQP (Noiseless only)</option>
        </select>
      </label>
      <label style={labelStyle}>
        <span>Sampling Shots</span>
        <select className="lab-select" value={shots} onChange={(e) => onChange({ ...value, shots: Number(e.target.value) })}>
          <option value={0}>0 (Noiseless Statevector)</option>
          <option value={256}>256 shots</option>
          <option value={1024}>1024 shots</option>
        </select>
      </label>
    </div>
  );
}
