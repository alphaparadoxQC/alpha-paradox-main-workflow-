/**
 * Client-side fallback file inspector and preprocessor for static/HTTPS deployments
 * when no local or tunneled FastAPI server is connected.
 * Keeps B.Tech, M.Tech, Ph.D., and Qiskit ML labs functional on uploaded CSV, JSON,
 * PNG/JPG images, graphs, and quantum-native text files in the browser.
 */

const _LOCAL_ARTIFACTS = new Map();

function makeId(prefix = 'browser_art') {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function parseDelimitedText(text, delimiterHint = null) {
  const lines = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return null;

  const first = lines[0];
  const delim =
    delimiterHint ||
    (first.includes('\t') && !first.includes(',') ? '\t' : first.includes(';') && !first.includes(',') ? ';' : ',');

  const splitRow = (line) => line.split(delim).map((cell) => cell.trim().replace(/^["']|["']$/g, ''));
  const headers = splitRow(lines[0]).map((h, idx) => h || `col_${idx}`);
  const rows = [];

  for (let i = 1; i < Math.min(lines.length, 2000); i++) {
    const parts = splitRow(lines[i]);
    if (parts.length !== headers.length) continue;
    rows.push(parts);
  }
  if (rows.length < 2) return null;

  const columns = headers.map((name, cIdx) => {
    const vals = rows.map((r) => r[cIdx]);
    const numericVals = vals.map(Number).filter((v) => !Number.isNaN(v) && Number.isFinite(v));
    const isNum = numericVals.length >= Math.floor(vals.length * 0.8);
    const uniqueCount = new Set(vals).size;
    return {
      name,
      type: isNum ? 'numeric' : 'categorical',
      uniqueCount
    };
  });

  const lastCol = columns[columns.length - 1]?.name || '';
  const numCols = columns.filter((c) => c.type === 'numeric').map((c) => c.name);
  const suggestedTarget =
    columns.find((c) => /label|target|class|species|outcome|y$/i.test(c.name))?.name || lastCol;
  const suggestedFeatures = numCols.filter((c) => c !== suggestedTarget);

  return { headers, rows, columns, suggestedTarget, suggestedFeatures };
}

async function readImagePixels(file, patchSize = 16) {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return null;
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = patchSize;
    canvas.height = patchSize;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, patchSize, patchSize);
    const data = ctx.getImageData(0, 0, patchSize, patchSize).data;
    const grid = [];
    for (let r = 0; r < patchSize; r++) {
      const row = [];
      for (let c = 0; c < patchSize; c++) {
        const idx = (r * patchSize + c) * 4;
        const gray = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
        row.push(Number(gray.toFixed(4)));
      }
      grid.push(row);
    }
    return grid;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export function getLocalPreparedArtifact(artifactId) {
  if (!artifactId) return null;
  return _LOCAL_ARTIFACTS.get(artifactId) || null;
}

export async function inspectFilesInBrowser(fileList, { modalityHint = 'auto', imageSize = 16 } = {}) {
  const files = Array.from(fileList || []);
  const primary = files[0];
  if (!primary) throw new Error('No file selected.');

  const fname = primary.name || 'uploaded_file';
  const ext = (fname.split('.').pop() || '').toLowerCase();
  const artifactId = makeId('browser_art');

  // 1. Vision files (.png, .jpg, .jpeg, .webp, .bmp)
  if (['png', 'jpg', 'jpeg', 'webp', 'bmp'].includes(ext) || modalityHint === 'vision') {
    const grids = [];
    for (const f of files.slice(0, 8)) {
      const g = await readImagePixels(f, imageSize);
      if (g) grids.push(g);
    }
    const sampleGrid =
      grids[0] ||
      Array.from({ length: imageSize }, (_, r) =>
        Array.from({ length: imageSize }, (_, c) => Number(((Math.sin(r * 0.6) * Math.cos(c * 0.6) + 1) * 0.5).toFixed(3)))
      );
    const art = {
      artifact_id: artifactId,
      browser_fallback: true,
      filename: fname,
      modality: 'vision',
      target_labs: ['B.Tech Vision QCNN', 'FRQI/MCRQI', 'Adversarial QML'],
      image_grids: grids.length ? grids : [sampleGrid],
      meta: {
        count: Math.max(1, grids.length),
        height: imageSize,
        width: imageSize,
        mode: 'browser_canvas'
      }
    };
    _LOCAL_ARTIFACTS.set(artifactId, art);
    return art;
  }

  // 2. Text-based tabular / JSON / Graph / QASM / Chemistry
  const text = await primary.text().catch(() => '');

  if (ext === 'json') {
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
    if (Array.isArray(parsed) && parsed.length > 1 && typeof parsed[0] === 'object') {
      const keys = Object.keys(parsed[0]);
      const tCol = keys[keys.length - 1];
      const cols = keys.map((name) => {
        const vals = parsed.map((o) => o[name]);
        const isNum = vals.filter((v) => typeof v === 'number').length >= vals.length * 0.8;
        return { name, type: isNum ? 'numeric' : 'categorical', uniqueCount: new Set(vals).size };
      });
      const art = {
        artifact_id: artifactId,
        browser_fallback: true,
        filename: fname,
        modality: 'tabular',
        target_labs: ['QSVM', 'k-NN', 'Q-Means', 'Feature Selection', '02a Real Benchmark'],
        headers: keys,
        raw_rows: parsed.map((o) => keys.map((k) => String(o[k] ?? ''))),
        columns: cols,
        suggestedTarget: tCol,
        suggestedFeatures: cols.filter((c) => c.type === 'numeric' && c.name !== tCol).map((c) => c.name),
        meta: { n_samples: parsed.length, original_dims: keys.length - 1 }
      };
      _LOCAL_ARTIFACTS.set(artifactId, art);
      return art;
    }
    const art = {
      artifact_id: artifactId,
      browser_fallback: true,
      filename: fname,
      modality: modalityHint === 'auto' ? 'graph_causal' : modalityHint,
      target_labs: ['Combinatorial QAOA', 'M.Tech QGNN/QBN', 'Ph.D. Frontiers'],
      raw_text: text.slice(0, 8000),
      parsed_json: parsed,
      meta: {
        bytes: primary.size,
        n_nodes: parsed?.nodes?.length ?? parsed?.n_nodes ?? undefined,
        n_edges: parsed?.edges?.length ?? parsed?.n_edges ?? undefined,
        warning: 'Inspected in browser offline mode (connect FastAPI URL for heavy Python SciPy/Qiskit pipelines).'
      }
    };
    _LOCAL_ARTIFACTS.set(artifactId, art);
    return art;
  }

  if (['csv', 'tsv', 'log', 'txt'].includes(ext) && modalityHint !== 'quantum_native' && modalityHint !== 'nlp') {
    const tab = parseDelimitedText(text, ext === 'tsv' ? '\t' : null);
    if (tab) {
      const art = {
        artifact_id: artifactId,
        browser_fallback: true,
        filename: fname,
        modality: 'tabular',
        target_labs: ['QSVM', 'k-NN', 'Q-Means', 'Feature Selection', '02a Real Benchmark'],
        headers: tab.headers,
        raw_rows: tab.rows,
        columns: tab.columns,
        suggestedTarget: tab.suggestedTarget,
        suggestedFeatures: tab.suggestedFeatures,
        meta: {
          n_samples: tab.rows.length,
          original_dims: tab.suggestedFeatures.length,
          reduced_dims: Math.min(4, tab.suggestedFeatures.length || 2),
          explained_variance_pct: 100
        }
      };
      _LOCAL_ARTIFACTS.set(artifactId, art);
      return art;
    }
  }

  // Fallback generic text / quantum-native / binary inspector
  const nLines = text ? text.split('\n').length : 0;
  const mod =
    ['qasm', 'stim', 'dem', 'b8'].includes(ext)
      ? 'quantum_native'
      : ['gml', 'graphml', 'edgelist', 'dot', 'bif'].includes(ext)
      ? 'graph_causal'
      : ['xyz', 'pdb', 'sdf', 'mol', 'fcidump'].includes(ext)
      ? 'chem_bio'
      : 'scientific';

  const art = {
    artifact_id: artifactId,
    browser_fallback: true,
    filename: fname,
    modality: modalityHint === 'auto' ? mod : modalityHint,
    target_labs: ['B.Tech/M.Tech/Ph.D. Labs'],
    raw_text: text.slice(0, 8000),
    meta: {
      filename: fname,
      size_bytes: primary.size,
      lines: nLines,
      warning: 'Parsed metadata in browser mode. For binary .xlsx/.parquet/.npy/.h5/.pt/.fcidump solvers, connect a FastAPI URL.'
    }
  };
  _LOCAL_ARTIFACTS.set(artifactId, art);
  return art;
}

export function prepareArtifactInBrowser(payload = {}) {
  const art = _LOCAL_ARTIFACTS.get(payload.artifact_id);
  if (!art) {
    throw new Error(`Artifact '${payload.artifact_id}' not found in browser cache.`);
  }
  if (art.modality !== 'tabular') {
    return art;
  }

  const headers = art.headers || [];
  const tCol = payload.target_column !== undefined ? payload.target_column : art.suggestedTarget;
  const tIdx = tCol ? headers.indexOf(tCol) : -1;
  const fNames = (payload.feature_columns && payload.feature_columns.length
    ? payload.feature_columns
    : art.suggestedFeatures || []
  ).filter((c) => headers.includes(c));
  const fIndices = fNames.map((c) => headers.indexOf(c));

  const Xraw = [];
  const Yraw = [];
  const classLabelsMap = new Map();

  for (const row of art.raw_rows || []) {
    const vec = fIndices.map((idx) => {
      const n = Number(row[idx]);
      return Number.isFinite(n) ? n : 0;
    });
    if (vec.length === 0) continue;
    Xraw.push(vec);
    if (tIdx >= 0) {
      const rawY = String(row[tIdx] ?? '0');
      if (!classLabelsMap.has(rawY)) classLabelsMap.set(rawY, classLabelsMap.size);
      Yraw.push(classLabelsMap.get(rawY));
    } else {
      Yraw.push(0);
    }
  }

  const nQ = Math.max(2, Math.min(Number(payload.n_qubits) || 4, fNames.length || 2));
  const cols = Xraw[0]?.length || 1;
  const mins = new Array(cols).fill(Infinity);
  const maxs = new Array(cols).fill(-Infinity);
  for (const r of Xraw) {
    for (let j = 0; j < cols; j++) {
      if (r[j] < mins[j]) mins[j] = r[j];
      if (r[j] > maxs[j]) maxs[j] = r[j];
    }
  }
  const scalerType = payload.scaler_type || 'minmax_sym';
  const scaleVal = (v, j) => {
    const span = maxs[j] - mins[j];
    const u = span > 1e-12 ? (v - mins[j]) / span : 0.5;
    if (scalerType === 'angle') return (u * 2 - 1) * Math.PI;
    if (scalerType === 'minmax_unit') return u;
    return u * 2 - 1;
  };
  const Xscaled = Xraw.map((r) => r.slice(0, nQ).map((v, j) => scaleVal(v, j)));

  const prepared = {
    ...art,
    browser_fallback: true,
    n_qubits: nQ,
    target_column: tCol || null,
    feature_names: fNames,
    class_names: Array.from(classLabelsMap.keys()),
    X_raw: Xraw,
    X_scaled: Xscaled,
    Y_raw: Yraw,
    meta: {
      n_samples: Xraw.length,
      original_dims: fNames.length,
      reduced_dims: nQ,
      explained_variance_pct: Math.round((Math.min(nQ, Math.max(1, fNames.length)) / Math.max(1, fNames.length)) * 100),
      mode: 'browser_preprocessed'
    }
  };
  _LOCAL_ARTIFACTS.set(art.artifact_id, prepared);
  return prepared;
}
