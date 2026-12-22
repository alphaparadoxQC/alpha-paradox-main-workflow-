/**
 * Universal FastAPI Multi-Format Ingestion, Execution, Prediction & Export Client
 * Connects React labs to /api/ingest/*, /api/labs/{btech,mtech,phd}/*, /api/labs/predict, and /api/runs/{id}/export
 */

function buildApiUrls(path) {
  const envUrl = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || '';
  const urls = [];
  if (envUrl) urls.push(`${envUrl.replace(/\/$/, '')}${path}`);
  urls.push(path);
  urls.push(`http://127.0.0.1:8000${path}`);
  urls.push(`http://localhost:8000${path}`);
  return urls;
}

async function fetchWithFallback(path, options = {}) {
  const urls = buildApiUrls(path);
  let lastErr = null;
  for (const url of urls) {
    try {
      const resp = await fetch(url, options);
      if (resp.ok) {
        return await resp.json();
      }
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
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
  return fetchWithFallback('/api/ingest/inspect', { method: 'POST', body: form });
}

export async function prepareIngestedArtifact(payload) {
  return fetchWithFallback('/api/ingest/prepare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

export async function runLabTrack(tier, topic, payload = {}) {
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
