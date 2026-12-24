/**
 * Thin frontend client for the real PySCF surface, orbital, frequency, and geometry
 * relaxation endpoints in backend/chem_bio_router.py, with honest fallback to
 * src/quantum-engine/labs/chem-bio-surfaces-engine.js when FastAPI is unavailable.
 */

import { buildApiUrls } from '../../../quantum-engine/labs/universal-labs-api.js';
import {
  runFrequenciesFallback,
  runOrbitalsFallback,
  runRelaxGeometryFallback,
  runSurfaceCubeFallback,
} from '../../../quantum-engine/labs/chem-bio-surfaces-engine.js';

async function postSurfaceApi(path, body, timeoutMs = 45000) {
  const httpBody = { ...body };
  delete httpBody.atoms;
  const urls = buildApiUrls(path);
  let lastError = null;
  for (const url of urls) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller ? controller.signal : undefined,
        body: JSON.stringify(httpBody),
      });
      if (timer) clearTimeout(timer);
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        lastError = new Error('Remote host returned HTML instead of FastAPI JSON.');
        continue;
      }
      if (resp.ok) {
        return await resp.json();
      }
      const errData = await resp.json().catch(() => ({}));
      lastError = new Error(errData.detail || `HTTP ${resp.status}`);
      // Don't retry client validation 400 errors against another URL
      if (resp.status === 400) break;
    } catch (e) {
      if (timer) clearTimeout(timer);
      lastError = e;
    }
  }
  throw lastError || new Error(`Endpoint ${path} unreachable`);
}

export async function fetchOrbitals(payload) {
  try {
    return await postSurfaceApi('/api/chem-bio/orbitals', payload, 30000);
  } catch (err) {
    return {
      ...runOrbitalsFallback(payload),
      error_message: err?.message || 'Backend unreachable',
    };
  }
}

export async function fetchSurfaceCube(payload) {
  try {
    return await postSurfaceApi('/api/chem-bio/surface-cube', payload, 45000);
  } catch (err) {
    return {
      ...runSurfaceCubeFallback(payload),
      error_message: err?.message || 'Backend unreachable',
    };
  }
}

export async function fetchFrequencies(payload) {
  try {
    return await postSurfaceApi('/api/chem-bio/frequencies', payload, 75000);
  } catch (err) {
    return {
      ...runFrequenciesFallback(payload),
      error_message: err?.message || 'Backend unreachable',
    };
  }
}

export async function fetchRelaxGeometry(payload) {
  try {
    return await postSurfaceApi('/api/chem-bio/relax-geometry', payload, 75000);
  } catch (err) {
    return {
      ...runRelaxGeometryFallback(payload),
      error_message: err?.message || 'Backend unreachable',
    };
  }
}

export function formatAtomsToXyz(atoms, comment = 'Alpha Paradox Chemistry IDE') {
  if (!Array.isArray(atoms) || atoms.length === 0) return '';
  const lines = [String(atoms.length), comment];
  for (const a of atoms) {
    const el = String(a.element || 'C').padEnd(2, ' ');
    const x = Number(a.x || 0).toFixed(6).padStart(12, ' ');
    const y = Number(a.y || 0).toFixed(6).padStart(12, ' ');
    const z = Number(a.z || 0).toFixed(6).padStart(12, ' ');
    lines.push(`${el}  ${x}  ${y}  ${z}`);
  }
  return lines.join('\n');
}
