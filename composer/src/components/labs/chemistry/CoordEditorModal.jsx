import React, { useState } from 'react';
import { formatAtomsToXyz } from './ChemistryApiClient';

function CoordEditorInner({ onClose, atoms = [], moleculeName = 'Molecule', onApply }) {
  const [rows, setRows] = useState(() =>
    (atoms || []).map((a) => ({
      element: String(a.element || 'C'),
      x: Number(a.x || 0).toFixed(4),
      y: Number(a.y || 0).toFixed(4),
      z: Number(a.z || 0).toFixed(4),
    }))
  );
  const [mode, setMode] = useState('table');
  const [xyzText, setXyzText] = useState(() => formatAtomsToXyz(atoms, moleculeName));
  const [err, setErr] = useState(null);

  const updateRow = (idx, field, val) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: val } : r)));
  };

  const addAtom = () => {
    setRows((prev) => [...prev, { element: 'H', x: '0.0000', y: '0.0000', z: '1.1000' }]);
  };

  const removeAtom = (idx) => {
    setRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const switchMode = (next) => {
    setErr(null);
    if (next === 'xyz') {
      const parsed = rows.map((r) => ({
        element: r.element,
        x: parseFloat(r.x) || 0,
        y: parseFloat(r.y) || 0,
        z: parseFloat(r.z) || 0,
      }));
      setXyzText(formatAtomsToXyz(parsed, moleculeName));
    } else {
      const lines = xyzText.trim().split(/\r?\n/).filter(Boolean);
      const start = lines.length >= 2 && /^\d+$/.test(lines[0].trim()) ? 2 : 0;
      const parsedRows = [];
      for (let i = start; i < lines.length; i++) {
        const p = lines[i].trim().split(/[\s,]+/);
        if (p.length >= 4 && Number.isFinite(parseFloat(p[1]))) {
          parsedRows.push({
            element: p[0].charAt(0).toUpperCase() + p[0].slice(1).toLowerCase(),
            x: parseFloat(p[1]).toFixed(4),
            y: parseFloat(p[2]).toFixed(4),
            z: parseFloat(p[3]).toFixed(4),
          });
        }
      }
      if (parsedRows.length) setRows(parsedRows);
    }
    setMode(next);
  };

  const handleApply = () => {
    try {
      let finalAtoms = [];
      if (mode === 'xyz') {
        const lines = xyzText.trim().split(/\r?\n/).filter(Boolean);
        const start = lines.length >= 2 && /^\d+$/.test(lines[0].trim()) ? 2 : 0;
        for (let i = start; i < lines.length; i++) {
          const p = lines[i].trim().split(/[\s,]+/);
          if (p.length >= 4) {
            const x = parseFloat(p[1]);
            const y = parseFloat(p[2]);
            const z = parseFloat(p[3]);
            if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
              finalAtoms.push({
                element: p[0].charAt(0).toUpperCase() + p[0].slice(1).toLowerCase(),
                x,
                y,
                z,
              });
            }
          }
        }
      } else {
        finalAtoms = rows.map((r) => ({
          element: (r.element || 'C').trim().charAt(0).toUpperCase() + (r.element || 'C').trim().slice(1).toLowerCase(),
          x: parseFloat(r.x) || 0,
          y: parseFloat(r.y) || 0,
          z: parseFloat(r.z) || 0,
        }));
      }
      if (finalAtoms.length === 0) {
        setErr('Enter at least one atom with valid X, Y, Z coordinates.');
        return;
      }
      onApply(finalAtoms);
      onClose();
    } catch (e) {
      setErr(e?.message || 'Invalid coordinate input.');
    }
  };

  const handleExportXyz = () => {
    const out =
      mode === 'xyz'
        ? xyzText
        : formatAtomsToXyz(
            rows.map((r) => ({ element: r.element, x: parseFloat(r.x) || 0, y: parseFloat(r.y) || 0, z: parseFloat(r.z) || 0 })),
            moleculeName
          );
    const blob = new Blob([out], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${String(moleculeName).replace(/[^a-zA-Z0-9_-]+/g, '_')}.xyz`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="chem-ide-modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="chem-ide-modal" role="dialog" aria-label="Cartesian Coordinates">
        <div className="chem-ide-floating-hd" style={{ cursor: 'default' }}>
          <span>Cartesian Coordinates — {moleculeName} ({rows.length} atoms, Angstrom)</span>
          <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
            <button type="button" className={`chem-ide-btn xs ${mode === 'table' ? 'active' : ''}`} onClick={() => switchMode('table')}>
              Table
            </button>
            <button type="button" className={`chem-ide-btn xs ${mode === 'xyz' ? 'active' : ''}`} onClick={() => switchMode('xyz')}>
              XYZ
            </button>
            <button type="button" className="chem-ide-layer-icon" onClick={onClose} aria-label="Close">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M2 2l8 8M10 2l-8 8" /></svg>
            </button>
          </div>
        </div>

        <div style={{ padding: '10px', flex: 1, overflowY: 'auto', minHeight: '260px', background: '#ffffff' }}>
          {mode === 'table' ? (
            <table className="chem-ide-table">
              <thead>
                <tr>
                  <th style={{ width: '36px' }}>#</th>
                  <th style={{ width: '74px' }}>Element</th>
                  <th>X (Å)</th>
                  <th>Y (Å)</th>
                  <th>Z (Å)</th>
                  <th style={{ width: '48px' }}></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td style={{ color: '#64748b' }}>{i + 1}</td>
                    <td>
                      <input
                        className="chem-ide-input chem-ide-mono"
                        style={{ width: '58px' }}
                        value={r.element}
                        onChange={(e) => updateRow(i, 'element', e.target.value)}
                      />
                    </td>
                    {['x', 'y', 'z'].map((coord) => (
                      <td key={coord}>
                        <input
                          type="number"
                          step="0.05"
                          className="chem-ide-input chem-ide-mono"
                          style={{ width: '100%' }}
                          value={r[coord]}
                          onChange={(e) => updateRow(i, coord, e.target.value)}
                        />
                      </td>
                    ))}
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="chem-ide-layer-icon"
                        onClick={() => removeAtom(i)}
                        title="Remove atom"
                        disabled={rows.length <= 1}
                      >
                        <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M2 2l8 8M10 2l-8 8" /></svg>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <textarea
              className="chem-ide-input chem-ide-mono"
              style={{ width: '100%', height: '300px', fontSize: '11px', lineHeight: 1.5, resize: 'vertical' }}
              value={xyzText}
              onChange={(e) => setXyzText(e.target.value)}
              spellCheck={false}
            />
          )}
          {err && (
            <div style={{ marginTop: '8px', color: '#b91c1c', fontSize: '11px' }}>{err}</div>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '8px 12px',
            borderTop: '1px solid var(--ide-border)',
            background: '#f8fafc',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', gap: '6px' }}>
            {mode === 'table' && (
              <button type="button" className="chem-ide-btn" onClick={addAtom}>
                Add Atom
              </button>
            )}
            <button type="button" className="chem-ide-btn" onClick={handleExportXyz}>
              Export XYZ
            </button>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button type="button" className="chem-ide-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="chem-ide-btn primary" onClick={handleApply}>
              Apply Geometry
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CoordEditorModal({ isOpen, onClose, atoms = [], moleculeName = 'Molecule', onApply }) {
  if (!isOpen) return null;
  return (
    <CoordEditorInner
      key={`${moleculeName}-${atoms.length}`}
      onClose={onClose}
      atoms={atoms}
      moleculeName={moleculeName}
      onApply={onApply}
    />
  );
}
