import React, { useEffect, useRef, useState } from 'react';
import * as $3Dmol from '3dmol';

/**
 * Reusable AlphaFold / Mol*-grade 3Dmol.js WebGL Viewer.
 * Defaults to crisp Light Studio (#f5f7fb) matching the Chemistry Lab IDE,
 * with a one-click toggle to Dark PyMOL (#060a12), orbit, zoom, slab, spin, hover readout, and PNG export.
 */
export default function Mol3DViewer({
  renderScene,
  height = 395,
  snapshotName = 'alpha_paradox_3d.png',
  hudTopLeft = null,
  hudBottomRight = null,
  showSlab = false,
  autoSpinDefault = false,
  defaultDarkBg = false,
  style = null,
}) {
  const hostRef = useRef(null);
  const viewerRef = useRef(null);
  const [webglError, setWebglError] = useState(null);
  const [spinning, setSpinning] = useState(autoSpinDefault);
  const [isDarkBg, setIsDarkBg] = useState(defaultDarkBg);
  const [slab, setSlab] = useState(100);
  const [hoverText, setHoverText] = useState('');

  const bgHex = isDarkBg ? '#060a12' : '#f5f7fb';

  // Create WebGL viewer once
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;
    let viewer = null;
    try {
      el.innerHTML = '';
      viewer = $3Dmol.createViewer(el, {
        backgroundColor: defaultDarkBg ? '#060a12' : '#f5f7fb',
        antialias: true,
        preserveDrawingBuffer: true,
      });
      viewerRef.current = viewer;
    } catch (err) {
      const msg = String(err?.message || err || 'WebGL unavailable');
      queueMicrotask(() => setWebglError(msg));
      return undefined;
    }

    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          try {
            viewer.resize();
            viewer.render();
          } catch {
            // ignore resize after unmount
          }
        })
      : null;
    if (ro) ro.observe(el);

    return () => {
      if (ro) ro.disconnect();
      try {
        viewer.spin(false);
        viewer.removeAllSurfaces();
        viewer.clear();
      } catch {
        // ignore cleanup errors
      }
      viewerRef.current = null;
    };
  }, [defaultDarkBg]);

  // Render scene whenever renderScene or canvas theme changes
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || typeof renderScene !== 'function') return;
    try {
      viewer.removeAllSurfaces();
      viewer.removeAllLabels();
      viewer.removeAllShapes();
      viewer.clear();
      viewer.setBackgroundColor(bgHex, 1);
      renderScene(viewer, $3Dmol, setHoverText, isDarkBg);
      viewer.render();
      if (spinning) viewer.spin('y', 0.45);
    } catch (err) {
      const msg = String(err?.message || err);
      queueMicrotask(() => setWebglError(msg));
    }
  }, [renderScene, spinning, bgHex, isDarkBg]);

  // Update spin independently
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    try {
      viewer.spin(spinning ? 'y' : false, 0.45);
    } catch {
      // ignore
    }
  }, [spinning]);

  const handleSlab = (val) => {
    const pct = Number(val);
    setSlab(pct);
    const viewer = viewerRef.current;
    if (!viewer) return;
    try {
      if (pct >= 99) viewer.setSlab(-100, 100);
      else viewer.setSlab(-(pct * 0.45), pct * 0.45);
      viewer.render();
    } catch {
      // ignore
    }
  };

  const handleReset = () => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    try {
      setSlab(100);
      viewer.setSlab(-100, 100);
      viewer.zoomTo();
      viewer.render();
    } catch {
      // ignore
    }
  };

  const handleSnapshot = () => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    try {
      const uri = viewer.pngURI();
      if (!uri) return;
      const a = document.createElement('a');
      a.href = uri;
      a.download = snapshotName;
      a.click();
    } catch {
      // ignore
    }
  };

  if (webglError) {
    return (
      <div className={`cf-mol-wrap ${isDarkBg ? 'is-dark' : ''}`} style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', fontSize: '12px', padding: '20px', textAlign: 'center', ...style }}>
        WebGL 3D viewer unavailable in this browser ({webglError}).
      </div>
    );
  }

  return (
    <div className={`cf-mol-wrap ${isDarkBg ? 'is-dark' : ''}`} style={{ height, ...style }}>
      <div ref={hostRef} className="cf-mol-canvas" style={{ width: '100%', height: '100%' }} />

      {hudTopLeft && (
        <div className="cf-viewer-hud" style={{ top: '9px', left: '10px' }}>
          {hudTopLeft}
        </div>
      )}

      {/* Top-right compact viewer toolbar */}
      <div className="cf-mol-toolbar">
        {showSlab && (
          <label className="cf-mol-slab" title="Camera slab clip">
            <span>Slab</span>
            <input
              type="range"
              min={20}
              max={100}
              step={2}
              value={slab}
              onChange={(e) => handleSlab(e.target.value)}
            />
          </label>
        )}
        <button type="button" className={`cf-mol-btn ${isDarkBg ? 'active' : ''}`} onClick={() => setIsDarkBg((d) => !d)} title="Toggle Light Studio / Dark PyMOL canvas">
          {isDarkBg ? 'Light BG' : 'Dark BG'}
        </button>
        <button type="button" className={`cf-mol-btn ${spinning ? 'active' : ''}`} onClick={() => setSpinning((s) => !s)} title="Toggle rotation">
          {spinning ? 'Pause' : 'Spin'}
        </button>
        <button type="button" className="cf-mol-btn" onClick={handleReset} title="Reset camera view">
          Reset
        </button>
        <button type="button" className="cf-mol-btn" onClick={handleSnapshot} title="Export high-res PNG">
          PNG
        </button>
      </div>

      {hoverText && (
        <div className="cf-viewer-hud" style={{ bottom: '9px', left: '10px' }}>
          {hoverText}
        </div>
      )}

      {hudBottomRight && (
        <div className="cf-viewer-hud" style={{ bottom: '9px', right: '10px', display: 'flex', gap: '9px', flexWrap: 'wrap' }}>
          {hudBottomRight}
        </div>
      )}
    </div>
  );
}
