import React, { useRef } from 'react';
import { COLORMAP_OPTIONS, PHASE_PALETTES } from '../../../quantum-engine/labs/cubeParser';

/**
 * Floating draggable Create Surfaces dialog (light scientific styling).
 * Connected directly to POST /api/chem-bio/surface-cube.
 */
export default function SurfaceDialogModal({
  isOpen,
  onClose,
  config,
  onChange,
  onCalculate,
  isCalculating,
  moTable = [],
  cubeMeta = null,
  method = 'RHF',
  relaxStepsCount = 0,
  frameIdx = 0,
  onFrameChange,
  isPlayingFrames = false,
  onTogglePlayFrames,
}) {
  const posRef = useRef(null);
  const dragState = useRef(null);

  if (!isOpen) return null;

  const set = (key, value) => onChange({ ...config, [key]: value });

  const filteredMos = moTable.filter((m) => (method === 'UHF' ? m.spin === config.spinChannel : true));

  const handleHeaderMouseDown = (e) => {
    if (e.target.closest('button')) return;
    const el = posRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragState.current = {
      startX: e.clientX,
      startY: e.clientY,
      origLeft: rect.left,
      origTop: rect.top,
    };
    const onMove = (me) => {
      if (!dragState.current || !posRef.current) return;
      const dx = me.clientX - dragState.current.startX;
      const dy = me.clientY - dragState.current.startY;
      posRef.current.style.right = 'auto';
      posRef.current.style.left = `${Math.max(8, Math.min(window.innerWidth - 336, dragState.current.origLeft + dx))}px`;
      posRef.current.style.top = `${Math.max(44, Math.min(window.innerHeight - 160, dragState.current.origTop + dy))}px`;
    };
    const onUp = () => {
      dragState.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const isScalarMapped = config.surfaceType === 'esp' || config.colorBy !== 'none';

  return (
    <div ref={posRef} className="chem-ide-floating-dlg" role="dialog" aria-label="Create Surfaces">
      <div className="chem-ide-floating-hd" onMouseDown={handleHeaderMouseDown}>
        <span>Create Surfaces</span>
        <button type="button" className="chem-ide-layer-icon" onClick={onClose} title="Close" aria-label="Close">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M2 2l8 8M10 2l-8 8" /></svg>
        </button>
      </div>

      <div className="chem-ide-floating-body">
        <div className="chem-ide-form-grid">
          <span className="chem-ide-form-label">Surface</span>
          <select
            className="chem-ide-select"
            value={config.surfaceType}
            onChange={(e) => {
              const st = e.target.value;
              const isoDefaults = { mo: 0.03, density: 0.02, spin_density: 0.005, esp: 0.004 };
              onChange({
                ...config,
                surfaceType: st,
                isovalue: isoDefaults[st] ?? 0.03,
                colorBy: st === 'esp' ? 'esp' : 'none',
              });
            }}
          >
            <option value="mo">Molecular Orbital</option>
            <option value="density">Electron Density</option>
            <option value="spin_density">Spin Density (alpha - beta)</option>
            <option value="esp">Electrostatic Potential</option>
          </select>

          {config.surfaceType === 'mo' && (
            <>
              <span className="chem-ide-form-label">Orbital</span>
              <select
                className="chem-ide-select"
                value={config.moIndex ?? ''}
                onChange={(e) => set('moIndex', e.target.value === '' ? null : parseInt(e.target.value, 10))}
              >
                {filteredMos.length === 0 ? (
                  <option value="">HOMO (auto)</option>
                ) : (
                  filteredMos.map((m) => (
                    <option key={`${m.spin}-${m.index}`} value={m.index}>
                      {m.index + 1}: {m.label} ({Number(m.energy_ev).toFixed(2)} eV)
                    </option>
                  ))
                )}
              </select>

              <span className="chem-ide-form-label">Spin</span>
              <div style={{ display: 'flex', gap: '4px' }}>
                <button
                  type="button"
                  className={`chem-ide-btn xs ${config.spinChannel === 'alpha' ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => set('spinChannel', 'alpha')}
                >
                  Alpha
                </button>
                <button
                  type="button"
                  className={`chem-ide-btn xs ${config.spinChannel === 'beta' ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => set('spinChannel', 'beta')}
                  disabled={method !== 'UHF'}
                  title={method !== 'UHF' ? 'Select UHF under Parameters for separate beta orbitals' : 'Beta spin channel'}
                >
                  Beta
                </button>
              </div>
            </>
          )}

          <span className="chem-ide-form-label">Color by</span>
          <select className="chem-ide-select" value={config.colorBy} onChange={(e) => set('colorBy', e.target.value)}>
            <option value="none">Phase sign</option>
            <option value="esp">Electrostatic potential</option>
            <option value="magnitude">Magnitude</option>
          </select>

          <span className="chem-ide-form-label">{isScalarMapped ? 'Colormap' : 'Palette'}</span>
          {isScalarMapped ? (
            <select className="chem-ide-select" value={config.colormap} onChange={(e) => set('colormap', e.target.value)}>
              {COLORMAP_OPTIONS.map((cm) => (
                <option key={cm.id} value={cm.id}>{cm.label}</option>
              ))}
            </select>
          ) : (
            <select className="chem-ide-select" value={config.phasePalette} onChange={(e) => set('phasePalette', e.target.value)}>
              {Object.entries(PHASE_PALETTES).map(([id, pal]) => (
                <option key={id} value={id}>{pal.label}</option>
              ))}
            </select>
          )}

          <span className="chem-ide-form-label">Resolution</span>
          <select className="chem-ide-select" value={config.resolution} onChange={(e) => set('resolution', e.target.value)}>
            <option value="low">Low (24×24×24)</option>
            <option value="medium">Medium (36×36×36)</option>
            <option value="high">High (48×48×48)</option>
          </select>
          <span style={{ gridColumn: '1 / -1', fontSize: '9.5px', color: '#64748b', lineHeight: 1.35, marginTop: '-2px' }}>
            Low (24³) — fast preview; use 40³+ for smooth lobes on larger molecules.
          </span>

          <span className="chem-ide-form-label">
            {config.surfaceType === 'mo' ? 'Isovalue (ψ)' : config.surfaceType === 'density' || config.surfaceType === 'spin_density' ? 'Isovalue (ψ² / ρ)' : 'Isovalue (ρ)'}
          </span>
          <input
            type="number"
            step="0.002"
            min="0.0005"
            max="0.5"
            className="chem-ide-input chem-ide-mono"
            value={config.isovalue}
            onChange={(e) => set('isovalue', Math.max(0.0005, parseFloat(e.target.value) || 0.03))}
          />

          <span className="chem-ide-form-label">Style</span>
          <div style={{ display: 'flex', gap: '4px' }}>
            {['solid', 'mesh', 'dots'].map((st) => (
              <button
                key={st}
                type="button"
                className={`chem-ide-btn xs ${config.style === st ? 'active' : ''}`}
                style={{ flex: 1, justifyContent: 'center', textTransform: 'capitalize' }}
                onClick={() => set('style', st)}
              >
                {st}
              </button>
            ))}
          </div>

          <span className="chem-ide-form-label">Smoothing</span>
          <select className="chem-ide-select" value={config.smoothing} onChange={(e) => set('smoothing', parseInt(e.target.value, 10))}>
            <option value={0}>None</option>
            <option value={1}>Light</option>
            <option value={2}>Medium</option>
          </select>

          <span className="chem-ide-form-label">Opacity</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <input
              type="range"
              min="0.15"
              max="0.95"
              step="0.05"
              className="chem-ide-slider"
              value={config.opacity}
              onChange={(e) => set('opacity', parseFloat(e.target.value))}
            />
            <span className="chem-ide-mono" style={{ fontSize: '10px', width: '32px', textAlign: 'right', color: '#475569' }}>
              {Math.round(config.opacity * 100)}%
            </span>
          </div>

          <span className="chem-ide-form-label">Frame</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <input
              type="range"
              min={0}
              max={Math.max(0, relaxStepsCount - 1)}
              step={1}
              disabled={relaxStepsCount <= 1}
              className="chem-ide-slider"
              value={frameIdx}
              onChange={(e) => onFrameChange && onFrameChange(parseInt(e.target.value, 10))}
            />
            <span className="chem-ide-mono" style={{ fontSize: '10px', whiteSpace: 'nowrap', color: '#475569' }}>
              {relaxStepsCount > 0 ? `${frameIdx + 1}/${relaxStepsCount}` : '1/1'}
            </span>
            <button type="button" className="chem-ide-btn xs" disabled={relaxStepsCount <= 1} onClick={onTogglePlayFrames}>
              {isPlayingFrames ? 'Pause' : 'Play'}
            </button>
          </div>
        </div>

        {cubeMeta && (
          <div
            style={{
              padding: '6px 8px',
              borderRadius: '4px',
              background: cubeMeta.browser_fallback ? '#fffbeb' : '#ecfdf5',
              border: `1px solid ${cubeMeta.browser_fallback ? '#fde68a' : '#a7f3d0'}`,
              fontSize: '10px',
              color: cubeMeta.browser_fallback ? '#92400e' : '#065f46',
              lineHeight: 1.4,
            }}
            className="chem-ide-mono"
          >
            {cubeMeta.browser_fallback
              ? `${cubeMeta.grid_shape?.join('×')} preview · range [${cubeMeta.min_val?.toFixed(3)}, ${cubeMeta.max_val?.toFixed(3)}] — ${cubeMeta.note}`
              : `${cubeMeta.grid_shape?.join('×')} grid · ${cubeMeta.mo_label || cubeMeta.surface_type.toUpperCase()} · range [${cubeMeta.min_val?.toFixed(3)}, ${cubeMeta.max_val?.toFixed(3)}] · ${cubeMeta.runtime_ms} ms`}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', paddingTop: '6px', borderTop: '1px solid var(--ide-border)' }}>
          <button type="button" className="chem-ide-btn" onClick={onClose}>
            Close
          </button>
          <button type="button" className="chem-ide-btn primary" disabled={isCalculating} onClick={onCalculate}>
            {isCalculating ? 'Calculating…' : 'Calculate'}
          </button>
        </div>
      </div>
    </div>
  );
}
