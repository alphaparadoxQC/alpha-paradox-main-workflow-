import React, { useEffect, useRef, useState } from 'react';

const PALETTES = {
  grayscale: (v) => {
    const c = Math.round(Math.max(0, Math.min(1, v)) * 255);
    return [c, c, c, 255];
  },
  cyan: (v) => {
    const t = Math.max(0, Math.min(1, v));
    return [Math.round(8 + t * 48), Math.round(16 + t * 185), Math.round(24 + t * 228), 255];
  },
  amber: (v) => {
    const t = Math.max(0, Math.min(1, v));
    return [Math.round(18 + t * 232), Math.round(12 + t * 150), Math.round(6 + t * 24), 255];
  },
  emerald: (v) => {
    const t = Math.max(0, Math.min(1, v));
    return [Math.round(8 + t * 16), Math.round(18 + t * 185), Math.round(14 + t * 125), 255];
  },
  pearl: (v) => {
    const t = Math.max(0, Math.min(1, v));
    return [Math.round(18 + t * 228), Math.round(20 + t * 226), Math.round(24 + t * 226), 255];
  }
};

/**
 * High-performance HD canvas renderer for Quantum Input Matrices (8x8 up to 64x64+)
 * and 4-channel Quanvolution / Pooling heatmaps with interactive painting & inspection.
 */
export default function QuantumMatrixCanvas({
  matrix = [],
  palette = 'grayscale',
  size = 224,
  height,
  responsive = false,
  interactive = false,
  onTogglePixel,
  labelPrefix = 'Pixel'
}) {
  const canvasRef = useRef(null);
  const isPaintingRef = useRef(false);
  const lastCellRef = useRef('');
  const [hoverInfo, setHoverInfo] = useState(null);

  const rows = matrix.length || 1;
  const cols = matrix[0]?.length || rows;
  const displayW = size;
  const displayH = height || size;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !rows || !cols) return;
    canvas.width = displayW;
    canvas.height = displayH;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, displayW, displayH);

    const colorFn = PALETTES[palette] || PALETTES.grayscale;
    const cellW = displayW / cols;
    const cellH = displayH / rows;

    for (let r = 0; r < rows; r++) {
      const rowArr = matrix[r];
      if (!rowArr) continue;
      for (let c = 0; c < cols; c++) {
        const val = Number(rowArr[c] ?? 0);
        const [rr, gg, bb] = colorFn(val);
        ctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
        const x = Math.floor(c * cellW);
        const y = Math.floor(r * cellH);
        const w = Math.ceil((c + 1) * cellW) - x;
        const h = Math.ceil((r + 1) * cellH) - y;
        ctx.fillRect(x, y, w, h);
      }
    }

    // Subtle pixel gridlines only for coarse matrices (<= 16x16)
    if (rows <= 16 && cols <= 16) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      for (let c = 1; c < cols; c++) {
        const gx = Math.round(c * cellW) + 0.5;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, displayH);
        ctx.stroke();
      }
      for (let r = 1; r < rows; r++) {
        const gy = Math.round(r * cellH) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(displayW, gy);
        ctx.stroke();
      }
    }
  }, [matrix, palette, displayW, displayH, rows, cols]);

  const getCellFromEvent = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const c = Math.max(0, Math.min(cols - 1, Math.floor((x / rect.width) * cols)));
    const r = Math.max(0, Math.min(rows - 1, Math.floor((y / rect.height) * rows)));
    return { r, c, val: Number(matrix[r]?.[c] ?? 0) };
  };

  return (
    <div style={{
      position: 'relative',
      display: responsive ? 'block' : 'inline-block',
      width: responsive ? '100%' : `${displayW}px`,
      height: responsive ? 'auto' : `${displayH}px`,
      aspectRatio: responsive ? '1 / 1' : undefined
    }}>
      <canvas
        ref={canvasRef}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          borderRadius: '4px',
          border: '1px solid var(--lab-border)',
          cursor: interactive ? 'crosshair' : 'default',
          imageRendering: rows <= 16 ? 'pixelated' : 'auto'
        }}
        title={hoverInfo ? `${labelPrefix} (${hoverInfo.r},${hoverInfo.c}): ${hoverInfo.val.toFixed(3)}` : undefined}
        onMouseDown={(e) => {
          const cell = getCellFromEvent(e);
          if (!interactive || !cell || !onTogglePixel) return;
          isPaintingRef.current = true;
          lastCellRef.current = `${cell.r}-${cell.c}`;
          onTogglePixel(cell.r, cell.c);
        }}
        onMouseMove={(e) => {
          const cell = getCellFromEvent(e);
          if (!cell) return;
          setHoverInfo(cell);
          if (interactive && isPaintingRef.current && onTogglePixel) {
            const key = `${cell.r}-${cell.c}`;
            if (key !== lastCellRef.current) {
              lastCellRef.current = key;
              onTogglePixel(cell.r, cell.c, true);
            }
          }
        }}
        onMouseUp={() => {
          isPaintingRef.current = false;
          lastCellRef.current = '';
        }}
        onMouseLeave={() => {
          isPaintingRef.current = false;
          lastCellRef.current = '';
          setHoverInfo(null);
        }}
      />
    </div>
  );
}
