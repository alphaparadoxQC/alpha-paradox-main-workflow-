/**
 * Pure-JS Gaussian .cube parser and colormap utilities for rendering real
 * PySCF cubegen volumetric grids (MO, Electron Density, Spin Density, ESP/MEP)
 * inside the Canvas 3D molecular viewport without external WebGL dependencies.
 */

const BOHR_TO_ANG = 0.529177210903;

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpRgb(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

function sampleStops(stops, t) {
  const x = clamp01(t);
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (x >= a[0] && x <= b[0]) {
      const local = (x - a[0]) / Math.max(1e-9, b[0] - a[0]);
      return lerpRgb(a[1], b[1], local);
    }
  }
  return stops[stops.length - 1][1];
}

const COLORMAP_STOPS = {
  balance: [
    [0.0, [22, 68, 178]],
    [0.25, [56, 152, 224]],
    [0.5, [226, 232, 240]],
    [0.75, [239, 122, 82]],
    [1.0, [186, 28, 38]],
  ],
  turbo: [
    [0.0, [48, 18, 59]],
    [0.2, [65, 118, 240]],
    [0.45, [42, 214, 176]],
    [0.7, [242, 206, 48]],
    [1.0, [196, 36, 32]],
  ],
  jet: [
    [0.0, [0, 0, 140]],
    [0.25, [0, 110, 255]],
    [0.5, [40, 230, 130]],
    [0.75, [255, 195, 0]],
    [1.0, [190, 0, 0]],
  ],
  coolwarm: [
    [0.0, [59, 76, 192]],
    [0.5, [221, 221, 221]],
    [1.0, [180, 4, 38]],
  ],
  viridis: [
    [0.0, [68, 1, 84]],
    [0.33, [49, 104, 142]],
    [0.66, [53, 183, 121]],
    [1.0, [253, 231, 37]],
  ],
};

export const COLORMAP_OPTIONS = [
  { id: 'balance', label: 'Balance (Blue–Red)' },
  { id: 'turbo', label: 'Turbo' },
  { id: 'jet', label: 'Jet (ESP Classic)' },
  { id: 'coolwarm', label: 'CoolWarm' },
  { id: 'viridis', label: 'Viridis' },
];

export const PHASE_PALETTES = {
  red_blue: { pos: [239, 68, 68], neg: [59, 130, 246], label: 'Red / Blue' },
  orange_violet: { pos: [244, 130, 82], neg: [139, 92, 246], label: 'Coral / Violet' },
  amber_cyan: { pos: [234, 179, 8], neg: [34, 211, 238], label: 'Amber / Cyan' },
  emerald_rose: { pos: [34, 197, 94], neg: [219, 39, 119], label: 'Emerald / Rose' },
};

export function sampleColormap(name, t) {
  const stops = COLORMAP_STOPS[name] || COLORMAP_STOPS.balance;
  return sampleStops(stops, t);
}

/**
 * Parse a Gaussian .cube text file into typed Float32Array grid + Angstrom geometry.
 */
export function parseGaussianCube(cubeText) {
  if (!cubeText || typeof cubeText !== 'string') return null;
  const lines = cubeText.split(/\r?\n/);
  if (lines.length < 7) return null;

  const natRaw = parseInt((lines[2] || '').trim().split(/\s+/)[0], 10);
  if (Number.isNaN(natRaw)) return null;
  const nAtoms = Math.abs(natRaw);
  const originParts = (lines[2] || '').trim().split(/\s+/).map(Number);
  const origin = [
    (originParts[1] || 0) * BOHR_TO_ANG,
    (originParts[2] || 0) * BOHR_TO_ANG,
    (originParts[3] || 0) * BOHR_TO_ANG,
  ];

  const xLine = (lines[3] || '').trim().split(/\s+/).map(Number);
  const yLine = (lines[4] || '').trim().split(/\s+/).map(Number);
  const zLine = (lines[5] || '').trim().split(/\s+/).map(Number);

  const nx = Math.abs(Math.round(xLine[0] || 0));
  const ny = Math.abs(Math.round(yLine[0] || 0));
  const nz = Math.abs(Math.round(zLine[0] || 0));
  if (!nx || !ny || !nz) return null;

  const vx = [xLine[1] * BOHR_TO_ANG, xLine[2] * BOHR_TO_ANG, xLine[3] * BOHR_TO_ANG];
  const vy = [yLine[1] * BOHR_TO_ANG, yLine[2] * BOHR_TO_ANG, yLine[3] * BOHR_TO_ANG];
  const vz = [zLine[1] * BOHR_TO_ANG, zLine[2] * BOHR_TO_ANG, zLine[3] * BOHR_TO_ANG];

  const atomCoords = [];
  for (let i = 0; i < nAtoms; i++) {
    const p = (lines[6 + i] || '').trim().split(/\s+/).map(Number);
    if (p.length >= 5) {
      atomCoords.push([p[2] * BOHR_TO_ANG, p[3] * BOHR_TO_ANG, p[4] * BOHR_TO_ANG]);
    }
  }
  const cx = atomCoords.length ? atomCoords.reduce((s, a) => s + a[0], 0) / atomCoords.length : 0;
  const cy = atomCoords.length ? atomCoords.reduce((s, a) => s + a[1], 0) / atomCoords.length : 0;
  const cz = atomCoords.length ? atomCoords.reduce((s, a) => s + a[2], 0) / atomCoords.length : 0;

  let startLine = 6 + nAtoms;
  if (natRaw < 0) startLine += 1;

  const total = nx * ny * nz;
  const data = new Float32Array(total);
  let cursor = 0;
  let minVal = Infinity;
  let maxVal = -Infinity;

  for (let l = startLine; l < lines.length && cursor < total; l++) {
    const ln = lines[l].trim();
    if (!ln) continue;
    const toks = ln.split(/\s+/);
    for (let t = 0; t < toks.length && cursor < total; t++) {
      const val = Number(toks[t]);
      if (Number.isFinite(val)) {
        data[cursor++] = val;
        if (val < minVal) minVal = val;
        if (val > maxVal) maxVal = val;
      }
    }
  }

  return {
    nx,
    ny,
    nz,
    origin,
    vx,
    vy,
    vz,
    center: [cx, cy, cz],
    data,
    minVal: Number.isFinite(minVal) ? minVal : 0,
    maxVal: Number.isFinite(maxVal) ? maxVal : 0,
  };
}

/**
 * Extract shell-surface voxels near |value| ≈ isovalue for fast 3D Canvas lobe rendering.
 * Keeps up to maxPoints well-distributed samples so rotation stays smooth on laptop CPUs.
 */
export function extractIsosurfacePoints(cube, {
  surfaceType = 'mo',
  isovalue = 0.03,
  smoothing = 1,
  maxPoints = 1800,
} = {}) {
  if (!cube || !cube.data) return [];
  const { nx, ny, nz, origin, vx, vy, vz, center, data } = cube;
  const iso = Math.max(1e-5, Math.abs(Number(isovalue) || 0.03));
  const step = nx >= 42 ? 2 : 1;
  const band = surfaceType === 'esp'
    ? iso * 0.45
    : iso * (smoothing >= 2 ? 0.52 : smoothing === 1 ? 0.38 : 0.28);

  const candidates = [];
  for (let i = 0; i < nx; i += step) {
    for (let j = 0; j < ny; j += step) {
      for (let k = 0; k < nz; k += step) {
        const idx = i * ny * nz + j * nz + k;
        const val = data[idx];
        const absV = Math.abs(val);
        if (surfaceType === 'esp') {
          // For ESP/MEP, sample the reactive envelope around iso..20*iso (exclude nuclear spike cores)
          if (absV < iso || absV > Math.max(0.25, iso * 45)) continue;
        } else if (surfaceType === 'density') {
          if (val < iso - band || val > iso + band * 1.8) continue;
        } else {
          // MO or spin density: shell around ±isovalue
          if (absV < iso - band || absV > iso + band * 2.2) continue;
        }

        const x = origin[0] + i * vx[0] + j * vy[0] + k * vz[0] - center[0];
        const y = origin[1] + i * vx[1] + j * vy[1] + k * vz[1] - center[1];
        const z = origin[2] + i * vx[2] + j * vy[2] + k * vz[2] - center[2];
        candidates.push({ x, y, z, val });
      }
    }
  }

  if (candidates.length <= maxPoints) return candidates;
  const stride = Math.ceil(candidates.length / maxPoints);
  const sampled = [];
  for (let i = 0; i < candidates.length; i += stride) {
    sampled.push(candidates[i]);
  }
  return sampled;
}
