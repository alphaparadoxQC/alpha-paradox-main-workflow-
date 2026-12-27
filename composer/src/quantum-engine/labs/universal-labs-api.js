/**
 * Universal FastAPI Multi-Format Ingestion, Execution, Prediction & Export Client
 * Connects React labs to /api/ingest/*, /api/labs/{btech,mtech,phd}/*, /api/labs/predict, and /api/runs/{id}/export
 * with automatic air-gapped browser fallback ingestion via browser-ingest.js.
 */

import {
  getLocalPreparedArtifact,
  inspectFilesInBrowser,
  prepareArtifactInBrowser
} from './browser-ingest.js';

const BACKEND_STORAGE_KEY = 'ALPHA_BACKEND_URL';

export function getSavedBackendUrl() {
  try {
    return (typeof window !== 'undefined' && window.localStorage?.getItem(BACKEND_STORAGE_KEY)) || '';
  } catch {
    return '';
  }
}

export function setSavedBackendUrl(url) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const cleaned = (url || '').trim().replace(/\/$/, '');
      if (cleaned) window.localStorage.setItem(BACKEND_STORAGE_KEY, cleaned);
      else window.localStorage.removeItem(BACKEND_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function isLocalBrowserHost() {
  if (typeof window === 'undefined') return true;
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || window.location.protocol === 'http:';
}

export function buildApiUrls(path) {
  const envUrl = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || '';
  const savedUrl = getSavedBackendUrl();
  const urls = [];
  if (savedUrl) urls.push(`${savedUrl.replace(/\/$/, '')}${path}`);
  if (envUrl) urls.push(`${envUrl.replace(/\/$/, '')}${path}`);
  // On localhost / http dev hosts, hit FastAPI directly first to avoid noisy 502s when Vite proxy is unreachable
  if (isLocalBrowserHost()) {
    urls.push(`http://127.0.0.1:8000${path}`);
    urls.push(`http://localhost:8000${path}`);
  }
  urls.push(path);
  return [...new Set(urls)];
}

async function fetchWithFallback(path, options = {}) {
  const urls = buildApiUrls(path);
  let lastErr = null;
  for (const url of urls) {
    try {
      const resp = await fetch(url, options);
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      // Ignore Netlify SPA HTML catch-all responses for /api/*
      if (ct.includes('text/html')) {
        lastErr = new Error('Remote host returned HTML instead of FastAPI JSON.');
        continue;
      }
      if (resp.ok) {
        return await resp.json();
      }
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  if (!isLocalBrowserHost() && !getSavedBackendUrl() && !(typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL)) {
    throw new Error('No FastAPI backend URL connected to this HTTPS site. Open http://localhost:5173 locally or set your HTTPS FastAPI URL in Universal Custom Studio.');
  }
  throw lastErr || new Error(`FastAPI endpoint ${path} unavailable.`);
}

export async function fetchIngestCapabilities() {
  return fetchWithFallback('/api/ingest/capabilities');
}

export async function inspectUploadedFiles(fileList, { modalityHint = 'auto', imageSize = 16, rgb = false } = {}) {
  const form = new FormData();
  for (const f of fileList) {
    form.append('files', f);
  }
  form.append('modality_hint', modalityHint);
  form.append('image_size', String(imageSize));
  form.append('rgb', String(Boolean(rgb)));
  try {
    return await fetchWithFallback('/api/ingest/inspect', { method: 'POST', body: form });
  } catch {
    return inspectFilesInBrowser(fileList, { modalityHint, imageSize, rgb });
  }
}

export async function prepareIngestedArtifact(payload) {
  if (typeof payload?.artifact_id === 'string' && payload.artifact_id.startsWith('browser_art_')) {
    return prepareArtifactInBrowser(payload);
  }
  try {
    return await fetchWithFallback('/api/ingest/prepare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch {
    if (getLocalPreparedArtifact(payload?.artifact_id)) {
      return prepareArtifactInBrowser(payload);
    }
    throw new Error('Backend preprocessing unavailable.');
  }
}

export async function runLabTrack(tier, topic, payload = {}) {
  if (typeof payload?.artifact_id === 'string' && payload.artifact_id.startsWith('browser_art_')) {
    throw new Error('Browser-local artifact active — executing client-side quantum simulation.');
  }
  return fetchWithFallback(`/api/labs/${tier}/${topic}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

export async function predictUnseenSample(runId, sample) {
  return fetchWithFallback('/api/labs/predict', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ run_id: runId, sample })
  });
}

export async function downloadRunArtifact(runId, kind) {
  const urls = buildApiUrls(`/api/runs/${encodeURIComponent(runId)}/export?kind=${encodeURIComponent(kind)}`);
  let lastErr = null;
  for (const url of urls) {
    try {
      const resp = await fetch(url);
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) continue;
      if (resp.ok) {
        const blob = await resp.blob();
        const disp = resp.headers.get('content-disposition') || '';
        const match = disp.match(/filename="?([^"]+)"?/i);
        const filename = match ? match[1] : kind;
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(objUrl);
        return filename;
      }
      lastErr = new Error(`Export HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Download failed.');
}
