import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  extractIsosurfacePoints,
  PHASE_PALETTES,
  sampleColormap,
} from '../../../quantum-engine/labs/cubeParser';

// Classic CPK palette tuned for high-contrast rendering on a crisp white viewport
const CPK_PALETTE = {
  H: { base: '#e5e7eb', hi: '#ffffff', rim: '#64748b', outline: '#475569', text: '#0f172a', r: 11 },
  He: { base: '#cffafe', hi: '#ffffff', rim: '#0891b2', outline: '#0e7490', text: '#0f172a', r: 11.5 },
  Li: { base: '#c4b5fd', hi: '#f5f3ff', rim: '#6d28d9', outline: '#5b21b6', text: '#ffffff', r: 15 },
  Be: { base: '#bef264', hi: '#f7fee7', rim: '#4d7c0f', outline: '#3f6212', text: '#0f172a', r: 14 },
  B: { base: '#fca5a5', hi: '#fef2f2', rim: '#b91c1c', outline: '#991b1b', text: '#0f172a', r: 14.5 },
  C: { base: '#4b5563', hi: '#9ca3af', rim: '#1f2937', outline: '#111827', text: '#ffffff', r: 16.5 },
  N: { base: '#2563eb', hi: '#93c5fd', rim: '#1e3a8a', outline: '#1e3a8a', text: '#ffffff', r: 16 },
  O: { base: '#dc2626', hi: '#fca5a5', rim: '#7f1d1d', outline: '#7f1d1d', text: '#ffffff', r: 15.5 },
  F: { base: '#16a34a', hi: '#86efac', rim: '#14532d', outline: '#14532d', text: '#ffffff', r: 14 },
  P: { base: '#ea580c', hi: '#fdba74', rim: '#7c2d12', outline: '#7c2d12', text: '#ffffff', r: 17 },
  S: { base: '#ca8a04', hi: '#fef08a', rim: '#713f12', outline: '#713f12', text: '#0f172a', r: 17.5 },
  Cl: { base: '#059669', hi: '#6ee7b7', rim: '#064e3b', outline: '#064e3b', text: '#ffffff', r: 16.5 },
  Fe: { base: '#b45309', hi: '#fcd34d', rim: '#451a03', outline: '#451a03', text: '#ffffff', r: 18 },
  Br: { base: '#991b1b', hi: '#fca5a5', rim: '#450a0a', outline: '#450a0a', text: '#ffffff', r: 17.5 },
};

function inferBondsFromAtoms(atoms) {
  const cov = { H: 0.35, He: 0.32, Li: 1.28, C: 0.76, N: 0.71, O: 0.66, F: 0.60, S: 1.05, P: 1.07, Cl: 1.02, Fe: 1.32 };
  const bonds = [];
  for (let i = 0; i < atoms.length; i++) {
    const ri = cov[atoms[i].element] || 0.78;
    for (let j = i + 1; j < atoms.length; j++) {
      const rj = cov[atoms[j].element] || 0.78;
      const d = Math.hypot(atoms[i].x - atoms[j].x, atoms[i].y - atoms[j].y, atoms[i].z - atoms[j].z);
      if (d <= 1.3 * (ri + rj)) bonds.push([i, j]);
    }
  }
  return bonds;
}

function drawArrow2D(ctx, x1, y1, x2, y2, color, width = 2.2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const ang = Math.atan2(dy, dx);
  const head = Math.min(11, Math.max(6, len * 0.28));
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(ang - 0.45), y2 - head * Math.sin(ang - 0.45));
  ctx.lineTo(x2 - head * Math.cos(ang + 0.45), y2 - head * Math.sin(ang + 0.45));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function SingleCanvasPane({
  atoms,
  bonds,
  bondOrders,
  display,
  viewConfig,
  cubeParsed,
  surfaceConfig,
  surfaceVisible,
  mullikenCharges,
  dipoleVec,
  closeContacts,
  vibMode,
  vibPhase,
  vibAmplitude,
  rotX,
  rotY,
  zoom,
  onDrag,
  onWheelZoom,
  onClickAtom,
  hoveredAtomIdx,
  onHoverAtom,
  selectedAtomIdx,
  paneLabel,
  overrideDisplayStyle = null,
}) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const hitRef = useRef([]);
  const dragRef = useRef({ active: false, moved: false, x: 0, y: 0 });
  const [size, setSize] = useState({ w: 540, h: 340 });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.max(200, Math.round(el.clientWidth));
      const h = Math.max(200, Math.round(el.clientHeight));
      setSize((p) => (p.w === w && p.h === h ? p : { w, h }));
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(el);
    return () => ro && ro.disconnect();
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      onWheelZoom(e.deltaY < 0 ? 1.09 : 0.92);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onWheelZoom]);

  const isoPoints = useMemo(() => {
    if (!cubeParsed || !surfaceVisible || !display.surfaces) return [];
    return extractIsosurfacePoints(cubeParsed, {
      surfaceType: surfaceConfig.surfaceType,
      isovalue: surfaceConfig.isovalue,
      smoothing: surfaceConfig.smoothing,
      maxPoints: 1900,
    });
  }, [cubeParsed, surfaceVisible, display.surfaces, surfaceConfig.surfaceType, surfaceConfig.isovalue, surfaceConfig.smoothing]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);

    // Subtle scientific grid on white canvas
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.045)';
    ctx.lineWidth = 1;
    const gridStep = 44;
    for (let x = gridStep; x < size.w; x += gridStep) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, size.h); ctx.stroke();
    }
    for (let y = gridStep; y < size.h; y += gridStep) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size.w, y); ctx.stroke();
    }

    const activeAtoms = atoms || [];
    if (!activeAtoms.length) {
      ctx.fillStyle = '#64748b';
      ctx.font = '500 12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Molecule layer is hidden', size.w / 2, size.h / 2);
      return;
    }

    const vibVecs = vibMode?.displacement_vectors || null;
    const displaced = activeAtoms.map((a, idx) => {
      const dv = vibVecs && vibVecs[idx] ? vibVecs[idx] : [0, 0, 0];
      const sc = vibMode ? vibAmplitude * 0.45 * Math.sin(vibPhase) : 0;
      return {
        ...a,
        idx,
        x: Number(a.x || 0) + sc * dv[0],
        y: Number(a.y || 0) + sc * dv[1],
        z: Number(a.z || 0) + sc * dv[2],
      };
    });

    const cx0 = displaced.reduce((s, a) => s + a.x, 0) / displaced.length;
    const cy0 = displaced.reduce((s, a) => s + a.y, 0) / displaced.length;
    const cz0 = displaced.reduce((s, a) => s + a.z, 0) / displaced.length;
    const centered = displaced.map((a) => ({ ...a, x: a.x - cx0, y: a.y - cy0, z: a.z - cz0 }));

    let maxExtent = 0.75;
    centered.forEach((a) => {
      maxExtent = Math.max(maxExtent, Math.hypot(a.x, a.y, a.z));
    });
    if (isoPoints.length > 0) {
      maxExtent = Math.max(maxExtent, 1.9);
    }

    // Generous framing so small molecules (H2, H2O) fill the white viewport cleanly
    const fitFraction = activeAtoms.length <= 4 ? 0.27 : 0.36;
    const fitScale = (Math.min(size.w, size.h) * fitFraction / maxExtent) * zoom;
    const cx = size.w / 2;
    const cy = size.h / 2;
    const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
    const fovDist = Math.max(5.5, maxExtent * 3.8);

    const project = (x, y, z) => {
      const x1 = x * cosY + z * sinY;
      const z1 = -x * sinY + z * cosY;
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;
      const persp = Math.max(0.68, Math.min(1.42, fovDist / (fovDist - z2)));
      return { px: cx + x1 * fitScale * persp, py: cy - y2 * fitScale * persp, z: z2, persp };
    };

    const styleMode = overrideDisplayStyle || display.style || 'ball_stick';
    const chargeMap = {};
    (mullikenCharges || []).forEach((mc) => { chargeMap[mc.atom_idx] = mc.charge; });

    const sizeBoost = activeAtoms.length <= 4
      ? 1.32
      : activeAtoms.length <= 28
        ? 1.0
        : Math.max(0.34, Math.sqrt(28 / activeAtoms.length));

    const projectedAtoms = centered.map((a) => {
      const p = project(a.x, a.y, a.z);
      const pal = CPK_PALETTE[a.element] || { base: '#2563eb', hi: '#bfdbfe', rim: '#1e3a8a', outline: '#1e3a8a', text: '#ffffff', r: 15 };
      let r = pal.r * sizeBoost * (viewConfig.atomScale || 1.0) * (0.85 + 0.15 * Math.min(1.4, zoom));
      if (styleMode === 'vdw') r *= 2.1;
      else if (styleMode === 'stick') r *= 0.42;
      else if (styleMode === 'wireframe') r *= 0.24;
      const hidden = !viewConfig.showHydrogens && a.element === 'H';
      return { ...a, ...p, pal, r: Math.max(2.6, r * p.persp), hidden, charge: chargeMap[a.idx] };
    });

    hitRef.current = [...projectedAtoms].filter((a) => !a.hidden).sort((a, b) => a.z - b.z);

    const items = [];
    if (isoPoints.length > 0) {
      const pal = PHASE_PALETTES[surfaceConfig.phasePalette] || PHASE_PALETTES.red_blue;
      const useScalar = surfaceConfig.surfaceType === 'esp' || surfaceConfig.colorBy !== 'none';
      const vals = isoPoints.map((pt) => pt.val);
      const vMin = Math.min(...vals, -0.05);
      const vMax = Math.max(...vals, 0.05);
      const vSpan = Math.max(1e-5, vMax - vMin);
      const maxAbs = Math.max(1e-5, ...vals.map((v) => Math.abs(v)));

      isoPoints.forEach((pt) => {
        const p = project(pt.x, pt.y, pt.z);
        let rgb;
        if (useScalar) {
          const t = surfaceConfig.colorBy === 'magnitude'
            ? Math.abs(pt.val) / maxAbs
            : (pt.val - vMin) / vSpan;
          rgb = sampleColormap(surfaceConfig.colormap, t);
        } else {
          rgb = pt.val >= 0 ? pal.pos : pal.neg;
        }
        items.push({ kind: 'iso', z: p.z, px: p.px, py: p.py, persp: p.persp, rgb });
      });
    }

    const activeBonds = bonds && bonds.length ? bonds : inferBondsFromAtoms(centered);
    const hasExplicitHydrogens = centered.some((a) => String(a.element || '').toUpperCase() === 'H');
    const enSet = new Set(['N', 'O', 'F']);
    const bondAdj = Array.from({ length: centered.length }, () => new Set());
    activeBonds.forEach(([u, v]) => {
      if (bondAdj[u] && bondAdj[v]) {
        bondAdj[u].add(v);
        bondAdj[v].add(u);
      }
    });
    const isWithinThreeBonds = (start, target) => {
      if (start === target) return true;
      const visited = new Set([start]);
      let frontier = [start];
      for (let depth = 1; depth <= 3 && frontier.length > 0; depth++) {
        const next = [];
        for (const u of frontier) {
          for (const v of bondAdj[u] || []) {
            if (v === target) return true;
            if (!visited.has(v)) {
              visited.add(v);
              next.push(v);
            }
          }
        }
        frontier = next;
      }
      return false;
    };
    const isStrictHBondPair = (idxA, idxB, cc) => {
      if (!viewConfig.showHydrogens || !hasExplicitHydrogens) return false;
      const a = centered[idxA];
      const b = centered[idxB];
      if (!a || !b) return false;
      const ea = String(a.element || '').toUpperCase();
      const eb = String(b.element || '').toUpperCase();
      // Must be explicit H <-> electronegative acceptor (N, O, F)
      let hIdx = -1, accIdx = -1;
      if (ea === 'H' && enSet.has(eb)) { hIdx = idxA; accIdx = idxB; }
      else if (eb === 'H' && enSet.has(ea)) { hIdx = idxB; accIdx = idxA; }
      else return false;
      if (isWithinThreeBonds(hIdx, accIdx)) return false;
      const hAtom = centered[hIdx];
      const accAtom = centered[accIdx];
      // Verify donor D in {N, O, F} is covalently bonded to H
      const donors = [];
      if (typeof cc?.donor_idx === 'number' && bondAdj[hIdx]?.has(cc.donor_idx)) {
        const ed = String(centered[cc.donor_idx]?.element || '').toUpperCase();
        if (enSet.has(ed)) donors.push(cc.donor_idx);
      }
      if (donors.length === 0) {
        bondAdj[hIdx]?.forEach((nb) => {
          const ed = String(centered[nb]?.element || '').toUpperCase();
          if (enSet.has(ed)) donors.push(nb);
        });
      }
      if (donors.length === 0) return false;
      const dHA = Math.hypot(accAtom.x - hAtom.x, accAtom.y - hAtom.y, accAtom.z - hAtom.z);
      if (dHA < 1.1 || dHA > 2.5) return false;
      return donors.some((dIdx) => {
        if (isWithinThreeBonds(dIdx, accIdx)) return false;
        const dAtom = centered[dIdx];
        const ux = dAtom.x - hAtom.x, uy = dAtom.y - hAtom.y, uz = dAtom.z - hAtom.z;
        const vx = accAtom.x - hAtom.x, vy = accAtom.y - hAtom.y, vz = accAtom.z - hAtom.z;
        const lu = Math.hypot(ux, uy, uz), lv = Math.hypot(vx, vy, vz);
        if (lu < 1e-8 || lv < 1e-8) return false;
        const cosT = Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) / (lu * lv)));
        const angleDeg = (Math.acos(cosT) * 180) / Math.PI;
        return angleDeg >= 120;
      });
    };

    if (display.closeContacts && Array.isArray(closeContacts)) {
      let shortCount = 0;
      closeContacts.forEach((cc) => {
        const a1 = projectedAtoms[cc.i];
        const a2 = projectedAtoms[cc.j];
        if (!a1 || !a2 || a1.hidden || a2.hidden) return;
        // Never draw intra-ring / 1-2, 1-3, 1-4 contacts across aromatic rings or torsions
        if (isWithinThreeBonds(cc.i, cc.j)) return;
        const isValidHbond = cc.kind === 'H-bond' && isStrictHBondPair(cc.i, cc.j, cc);
        if (cc.kind === 'H-bond' && !isValidHbond) {
          // Hide invalid or hidden-H hydrogen bonds automatically
          return;
        }
        // Cap non-bonded short-contact clutter on crowded macromolecules
        if (!isValidHbond) {
          if (shortCount >= (activeAtoms.length > 50 ? 4 : 8)) return;
          shortCount += 1;
        }
        items.push({
          kind: 'contact',
          z: (a1.z + a2.z) * 0.5,
          a1,
          a2,
          cc: isValidHbond
            ? { ...cc, kind: 'H-bond', label: 'H-bond' }
            : { ...cc, kind: 'short_contact', label: 'Short Contact' },
        });
      });
    }
    if (styleMode !== 'vdw') {
      activeBonds.forEach(([i, j], bi) => {
        const a1 = projectedAtoms[i];
        const a2 = projectedAtoms[j];
        if (!a1 || !a2 || a1.hidden || a2.hidden) return;
        const order = (bondOrders && bondOrders[bi]) || 1;
        items.push({ kind: 'bond', z: (a1.z + a2.z) * 0.5, a1, a2, order });
      });
    }

    projectedAtoms.forEach((a) => {
      if (!a.hidden) items.push({ kind: 'atom', z: a.z, a });
    });
    items.sort((u, v) => u.z - v.z);

    const drawBond = (x1, y1, x2, y2, w, c1, c2, alpha, dashed = false) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      if (dashed) ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
      ctx.lineWidth = w + 1.4;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

      const grad = ctx.createLinearGradient(x1, y1, x2, y2);
      grad.addColorStop(0, c1);
      grad.addColorStop(0.5, '#94a3b8');
      grad.addColorStop(1, c2);
      ctx.strokeStyle = grad;
      ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.restore();
    };

    const surfOpacity = Math.max(0.14, Math.min(0.95, Number(surfaceConfig.opacity) || 0.6));
    const molAlpha = Math.max(0.25, Math.min(1.0, Number(viewConfig.opacity) || 1.0));

    items.forEach((it) => {
      if (it.kind === 'iso') {
        const [r, g, b] = it.rgb;
        if (surfaceConfig.style === 'dots') {
          ctx.fillStyle = `rgba(${r},${g},${b},${(surfOpacity * 0.85).toFixed(2)})`;
          ctx.fillRect(it.px - 1.5, it.py - 1.5, 3, 3);
        } else if (surfaceConfig.style === 'mesh') {
          const rad = Math.max(2.5, 5.4 * it.persp);
          ctx.strokeStyle = `rgba(${r},${g},${b},${(surfOpacity * 0.55).toFixed(2)})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(it.px, it.py, rad, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          const rad = Math.max(4.5, 9.6 * it.persp);
          const grad = ctx.createRadialGradient(it.px, it.py, 0.5, it.px, it.py, rad);
          grad.addColorStop(0, `rgba(${r},${g},${b},${(surfOpacity * 0.45).toFixed(2)})`);
          grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(it.px, it.py, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        return;
      }

      if (it.kind === 'contact') {
        const { a1, a2, cc } = it;
        const isHbond = cc.kind === 'H-bond';
        const showTag = isHbond || activeAtoms.length <= 50;
        const tag = isHbond
          ? `H-bond ${cc.dist_ang.toFixed(2)} Å`
          : `Short Contact ${cc.dist_ang.toFixed(2)} Å`;
        ctx.save();
        ctx.strokeStyle = isHbond ? '#0284c7' : '#b45309';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(a1.px, a1.py); ctx.lineTo(a2.px, a2.py); ctx.stroke();
        if (showTag) {
          const mx = (a1.px + a2.px) / 2, my = (a1.py + a2.py) / 2;
          ctx.setLineDash([]);
          ctx.font = '600 8.5px JetBrains Mono, monospace';
          const tw = ctx.measureText(tag).width + 8;
          ctx.fillStyle = 'rgba(255,255,255,0.94)';
          ctx.fillRect(mx - tw / 2, my - 11, tw, 12);
          ctx.fillStyle = isHbond ? '#0369a1' : '#b45309';
          ctx.textAlign = 'center';
          ctx.fillText(tag, mx, my - 2);
        }
        ctx.restore();
        return;
      }

      if (it.kind === 'bond') {
        const { a1, a2, order } = it;
        const dx = a2.px - a1.px, dy = a2.py - a1.py;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        const nx = -uy, ny = ux;
        const w = (styleMode === 'wireframe' ? 2.0 : 5.6) * Math.max(0.38, Math.min(1.0, sizeBoost)) * (viewConfig.bondScale || 1.0) * ((a1.persp + a2.persp) * 0.5);
        const effOrder = viewConfig.showMultipleBonds ? order : 1;
        if (effOrder === 2) {
          const off = Math.max(2.6, w * 0.65);
          drawBond(a1.px + nx * off, a1.py + ny * off, a2.px + nx * off, a2.py + ny * off, w * 0.62, a1.pal.base, a2.pal.base, molAlpha);
          drawBond(a1.px - nx * off, a1.py - ny * off, a2.px - nx * off, a2.py - ny * off, w * 0.62, a1.pal.base, a2.pal.base, molAlpha);
        } else if (effOrder === 1.5) {
          const off = Math.max(2.6, w * 0.55);
          drawBond(a1.px + nx * off * 0.4, a1.py + ny * off * 0.4, a2.px + nx * off * 0.4, a2.py + ny * off * 0.4, w * 0.72, a1.pal.base, a2.pal.base, molAlpha);
          drawBond(a1.px - nx * off, a1.py - ny * off, a2.px - nx * off, a2.py - ny * off, Math.max(1.6, w * 0.36), '#0369a1', '#0369a1', molAlpha * 0.75, true);
        } else {
          drawBond(a1.px, a1.py, a2.px, a2.py, w, a1.pal.base, a2.pal.base, molAlpha);
        }
        return;
      }

      const a = it.a;
      const isSel = selectedAtomIdx === a.idx;
      const isHov = hoveredAtomIdx === a.idx;
      ctx.save();
      ctx.globalAlpha = molAlpha;

      // Grounding drop shadow on white canvas
      ctx.beginPath();
      ctx.arc(a.px + 1.5, a.py + 2.5, a.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
      ctx.fill();

      if (isSel || isHov) {
        ctx.beginPath();
        ctx.arc(a.px, a.py, a.r + 5, 0, Math.PI * 2);
        ctx.strokeStyle = isSel ? '#1d4ed8' : '#059669';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      const grad = ctx.createRadialGradient(a.px - a.r * 0.32, a.py - a.r * 0.35, a.r * 0.08, a.px, a.py, a.r);
      grad.addColorStop(0, a.pal.hi);
      grad.addColorStop(0.38, a.pal.base);
      grad.addColorStop(1, a.pal.rim);
      ctx.beginPath();
      ctx.arc(a.px, a.py, a.r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = a.pal.outline;
      ctx.lineWidth = 0.9;
      ctx.stroke();

      if (styleMode !== 'wireframe' && a.r >= 9.5) {
        ctx.fillStyle = a.pal.text;
        ctx.font = `700 ${Math.max(8.5, Math.round(a.r * 0.62))}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(display.labels ? `${a.element}${a.idx + 1}` : a.element, a.px, a.py + 0.5);
      } else if (display.labels) {
        ctx.fillStyle = '#0f172a';
        ctx.font = '600 9px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${a.element}${a.idx + 1}`, a.px, a.py - a.r - 4);
      }

      // Mulliken partial charges overlay (WebMO style on white)
      if (display.partialCharges && typeof a.charge === 'number') {
        const lbl = `${a.charge >= 0 ? '+' : ''}${a.charge.toFixed(3)}`;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(a.px - 22, a.py + a.r + 3, 44, 14);
        ctx.strokeStyle = a.charge < 0 ? '#dc2626' : '#1d4ed8';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(a.px - 22, a.py + a.r + 3, 44, 14);
        ctx.fillStyle = a.charge < 0 ? '#b91c1c' : '#1d4ed8';
        ctx.font = '700 8.5px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, a.px, a.py + a.r + 10);
      }

      // Vibrational displacement vectors (vivid blue on white canvas)
      if (vibVecs && vibVecs[a.idx] && display.vibVectors) {
        const dv = vibVecs[a.idx];
        const mag = Math.hypot(dv[0], dv[1], dv[2]);
        if (mag > 0.02) {
          const tip = project(
            a.x + dv[0] * vibAmplitude * 1.15,
            a.y + dv[1] * vibAmplitude * 1.15,
            a.z + dv[2] * vibAmplitude * 1.15
          );
          drawArrow2D(ctx, a.px, a.py, tip.px, tip.py, '#1d4ed8', 2.2);
        }
      }

      ctx.restore();
    });

    // Dipole moment vector arrow
    if (display.dipole && dipoleVec && dipoleVec.total > 0.02) {
      const sc = Math.min(2.0, Math.max(0.8, dipoleVec.total * 0.6));
      const inv = 1 / dipoleVec.total;
      const p0 = project(0, 0, 0);
      const p1 = project(dipoleVec.x * inv * sc, dipoleVec.y * inv * sc, dipoleVec.z * inv * sc);
      drawArrow2D(ctx, p0.px, p0.py, p1.px, p1.py, '#047857', 2.8);
      ctx.fillStyle = '#047857';
      ctx.font = '700 10px JetBrains Mono, monospace';
      ctx.fillText(`μ = ${dipoleVec.total.toFixed(2)} D`, p1.px + 8, p1.py - 4);
    }

    // RGB XYZ Axes Triad (bottom-left)
    if (display.axes) {
      const ox = 32, oy = size.h - 28, al = 20;
      const axes = [
        { v: [1, 0, 0], c: '#dc2626', l: 'X' },
        { v: [0, 1, 0], c: '#16a34a', l: 'Y' },
        { v: [0, 0, 1], c: '#2563eb', l: 'Z' },
      ];
      axes.forEach(({ v, c, l }) => {
        const x1 = v[0] * cosY + v[2] * sinY;
        const z1 = -v[0] * sinY + v[2] * cosY;
        const y2 = v[1] * cosX - z1 * sinX;
        drawArrow2D(ctx, ox, oy, ox + x1 * al, oy - y2 * al, c, 1.8);
        ctx.fillStyle = c;
        ctx.font = '700 8.5px JetBrains Mono, monospace';
        ctx.fillText(l, ox + x1 * (al + 7) - 3, oy - y2 * (al + 7) + 3);
      });
    }
  }, [
    atoms, bonds, bondOrders, display, viewConfig, isoPoints, surfaceConfig,
    mullikenCharges, dipoleVec, closeContacts, vibMode, vibPhase, vibAmplitude,
    rotX, rotY, zoom, size, hoveredAtomIdx, selectedAtomIdx, overrideDisplayStyle,
  ]);

  const hitTest = (clientX, clientY) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const x = clientX - rect.left, y = clientY - rect.top;
    const arr = hitRef.current;
    for (let i = arr.length - 1; i >= 0; i--) {
      const a = arr[i];
      if ((x - a.px) ** 2 + (y - a.py) ** 2 <= (a.r + 4) ** 2) return a.idx;
    }
    return null;
  };

  return (
    <div ref={wrapRef} className="chem-ide-viewport-pane">
      {paneLabel && (
        <span
          style={{
            position: 'absolute',
            top: 8,
            left: 10,
            fontSize: '10px',
            fontFamily: 'var(--ide-mono)',
            color: '#475569',
            background: 'rgba(255,255,255,0.9)',
            border: '1px solid #d8e0ea',
            padding: '2px 7px',
            borderRadius: '3px',
            pointerEvents: 'none',
            zIndex: 3,
          }}
        >
          {paneLabel}
        </span>
      )}
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: '100%', display: 'block', cursor: hoveredAtomIdx !== null ? 'pointer' : 'grab' }}
        onMouseDown={(e) => {
          dragRef.current = { active: true, moved: false, x: e.clientX, y: e.clientY };
        }}
        onMouseMove={(e) => {
          if (dragRef.current.active) {
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) dragRef.current.moved = true;
            onDrag(dx, dy);
            dragRef.current.x = e.clientX;
            dragRef.current.y = e.clientY;
          } else {
            const hit = hitTest(e.clientX, e.clientY);
            if (hit !== hoveredAtomIdx) onHoverAtom(hit);
          }
        }}
        onMouseUp={(e) => {
          if (dragRef.current.active && !dragRef.current.moved) {
            onClickAtom(hitTest(e.clientX, e.clientY));
          }
          dragRef.current.active = false;
        }}
        onMouseLeave={() => {
          dragRef.current.active = false;
          onHoverAtom(null);
        }}
      />
    </div>
  );
}

export default function ChemistryViewport3D(props) {
  const { splitMode = 'single', rotX, rotY } = props;
  if (splitMode === 'split_h' || splitMode === 'split_v') {
    return (
      <div className={`chem-ide-viewport-stage ${splitMode === 'split_h' ? 'split-h' : 'split-v'}`}>
        <SingleCanvasPane {...props} paneLabel="Perspective" />
        <SingleCanvasPane
          {...props}
          rotX={rotX}
          rotY={rotY + Math.PI / 2}
          overrideDisplayStyle={props.display.style === 'vdw' ? 'ball_stick' : 'stick'}
          paneLabel="Orthogonal (+90 deg)"
        />
      </div>
    );
  }
  return (
    <div className="chem-ide-viewport-stage">
      <SingleCanvasPane {...props} paneLabel={props.molLabel} />
    </div>
  );
}
