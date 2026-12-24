/**
 * Real QML Dataset Registry & Client Loader
 * Connects to FastAPI /api/qml/datasets/* for all 6 primary dataset repositories:
 *   1. PennyLane QML Benchmarks
 *   2. PennyLane Low-Depth Image Circuits
 *   3. Fashion-MNIST (Zalando IDX)
 *   4. CIFAR-10 (Toronto Pickled / Binary)
 *   5. UCI Machine Learning Repository
 *   6. OpenML (OpenML-CC18 / CTR23)
 *
 * Also supports direct browser binary file parsing (IDX .ubyte, CIFAR-10 .bin)
 * and built-in exact UCI Iris (id=53) + 4-bit Parity for instant offline execution.
 */

import { applyScaler } from './qml-engine.js';
import { getUciIrisMulticlassData, UCI_IRIS_CLASS_NAMES, UCI_IRIS_FEATURE_NAMES, getParity4BitData } from './variational-classifiers.js';
import { buildApiUrls } from './universal-labs-api.js';

export const PRIMARY_QML_SOURCES = [
  {
    id: 'pennylane_benchmarks',
    name: 'QML Benchmarks Collection',
    url: 'https://pennylane.ai/datasets/collection/qml-benchmarks',
    badge: 'Apache-2.0',
    datasets: [
      { id: 'bars-and-stripes', name: 'Bars and Stripes', desc: '4x4 / 8x8 binary grid patterns for quantum generative & discriminative models.' },
      { id: 'two-curves', name: 'Two Curves', desc: 'Intertwined 1D curves embedded in D-dim space (Bowles et al. 2024).' },
      { id: 'hidden-manifold', name: 'Hidden Manifold', desc: 'Random NN manifold labels benchmarked against classical kernels.' },
      { id: 'hyperplanes', name: 'Hyperplanes', desc: 'High-dimensional separating hyperplane intersections.' },
      { id: 'linearly-separable', name: 'Linearly Separable', desc: 'Margin-controlled linearly separable benchmark.' },
      { id: 'downscaled-mnist', name: 'Downscaled MNIST', desc: 'Downscaled digit pairs for NISQ QML classification.' },
      { id: 'binarized-mnist', name: 'Binarized MNIST', desc: 'Binary thresholded MNIST digits.' },
      { id: 'ising', name: 'Ising Phases', desc: 'Quantum spin configurations across ordered/disordered phases.' }
    ]
  },
  {
    id: 'low_depth_images',
    name: 'Low-Depth Image Circuits',
    url: 'https://pennylane.ai/datasets/collection/low-depth-image-circuits',
    badge: 'FRQI / MCRQI',
    datasets: [
      { id: 'low-depth-mnist', name: 'Low-Depth MNIST (d=4, d=8)', desc: '11-qubit RY+CNOT FRQI circuit approximations for MNIST.', offlineReady: true },
      { id: 'low-depth-fashion-mnist', name: 'Low-Depth Fashion-MNIST (d=4, d=8)', desc: '11-qubit FRQI circuit layouts for Fashion-MNIST.', offlineReady: true },
      { id: 'low-depth-cifar-10', name: 'Low-Depth CIFAR-10 (MCRQI)', desc: '12-qubit MCRQI color circuit parameters for CIFAR-10.' },
      { id: 'low-depth-imagenette', name: 'Low-Depth Imagenette (MCRQI)', desc: '12-qubit MCRQI circuit approximations for Imagenette.' }
    ]
  },
  {
    id: 'fashion_mnist',
    name: 'Fashion-MNIST (Zalando)',
    url: 'https://github.com/zalandoresearch/fashion-mnist',
    badge: '28x28 IDX',
    datasets: [
      { id: 'fashion-mnist-binary', name: 'Fashion-MNIST (T-shirt 0 vs Sneaker 7)', desc: '70k 28x28 grayscale IDX apparel dataset (binary subset + PCA).' },
      { id: 'fashion-mnist-multiclass', name: 'Fashion-MNIST (10-Class)', desc: 'All 10 apparel categories with 28x28 image previews & PCA features.' }
    ]
  },
  {
    id: 'cifar10',
    name: 'CIFAR-10 (Toronto)',
    url: 'https://www.cs.toronto.edu/~kriz/cifar.html',
    badge: '32x32 RGB',
    datasets: [
      { id: 'cifar10-binary', name: 'CIFAR-10 (Airplane 0 vs Automobile 1)', desc: '32x32 RGB images from cifar-10-python.tar.gz with luminance & PCA.' },
      { id: 'cifar10-multiclass', name: 'CIFAR-10 (10-Class)', desc: 'All 10 CIFAR-10 categories with 32x32 image previews & PCA features.' }
    ]
  },
  {
    id: 'uci',
    name: 'UCI ML Repository',
    url: 'https://archive.ics.uci.edu',
    badge: 'ucimlrepo',
    datasets: [
      { id: '53', name: 'Iris (ID: 53) — 4 Features, 3 Classes', desc: 'Exact Fisher Iris dataset for multiclass margin classification.', offlineReady: true },
      { id: '109', name: 'Wine (ID: 109) — 13 Features, 3 Classes', desc: 'Italian wine cultivar chemical profiles.' },
      { id: '17', name: 'Breast Cancer WDBC (ID: 17) — 30 Features', desc: 'Wisconsin Diagnostic Breast Cancer (Malignant vs Benign).' },
      { id: '45', name: 'Heart Disease (ID: 45) — 13 Features', desc: 'Cleveland clinical heart disease dataset.' },
      { id: '52', name: 'Ionosphere (ID: 52) — 34 Features', desc: 'Radar signal classification from phased array.' },
      { id: '151', name: 'Sonar Mines vs Rocks (ID: 151) — 60 Features', desc: '60-band sonar spectral returns.' }
    ]
  },
  {
    id: 'openml',
    name: 'OpenML (CC18 / CTR23)',
    url: 'https://www.openml.org',
    badge: 'REST v1',
    datasets: [
      { id: '61', name: 'OpenML Iris (DID: 61)', desc: 'Standardized OpenML-CC18 Iris classification benchmark.' },
      { id: '31', name: 'Credit-G German Credit (DID: 31)', desc: 'OpenML-CC18 20-feature credit risk dataset.' },
      { id: '37', name: 'Diabetes Pima (DID: 37)', desc: 'OpenML-CC18 8-feature clinical diagnostic dataset.' },
      { id: '1462', name: 'Banknote Authentication (DID: 1462)', desc: '4-feature wavelet banknote verification dataset.' },
      { id: '1489', name: 'Phoneme Acoustic (DID: 1489)', desc: '5-feature nasal vs oral speech phoneme classification.' },
      { id: '1464', name: 'Blood Transfusion (DID: 1464)', desc: '4-feature donor prediction dataset.' }
    ]
  }
];

function getBackendEndpoints(path) {
  return buildApiUrls(path);
}

export async function fetchQmlDatasetFromSource({
  source,
  datasetId,
  maxSamples = 150,
  pcaDims = null,
  binaryClasses = null,
  circuitDepth = 4,
  scalerType = 'minmax_sym'
}) {
  // Instant offline-capable handling for built-in UCI Iris (53) when backend is not running
  const tryEndpoints = getBackendEndpoints('/api/qml/datasets/load');
  let lastError = null;

  for (const url of tryEndpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source,
          dataset_id: String(datasetId),
          max_samples: maxSamples,
          pca_dims: pcaDims,
          binary_classes: binaryClasses,
          circuit_depth: circuitDepth
        })
      });
      if (resp.ok) {
        const data = await resp.json();
        const { X_scaled, scalerParams } = applyScaler(data.X, scalerType);
        return {
          ...data,
          X_raw: data.X,
          X: X_scaled,
          scalerParams,
          loadedVia: 'backend_live'
        };
      }
      const errBody = await resp.json().catch(() => ({}));
      lastError = new Error(errBody.detail || `Backend returned HTTP ${resp.status}`);
    } catch (err) {
      lastError = err;
    }
  }

  // Verified offline fallback ONLY for exact built-in UCI Iris #53 (no fake data for other remote IDs!)
  if (source === 'uci' && String(datasetId) === '53') {
    const iris = getUciIrisMulticlassData(0.75, 0);
    const { X_scaled, scalerParams } = applyScaler(iris.X_orig, scalerType);
    return {
      source: 'uci',
      dataset_id: '53',
      title: 'Iris (UCI ID: 53)',
      X_raw: iris.X_orig,
      X: X_scaled,
      y: iris.Y,
      class_names: UCI_IRIS_CLASS_NAMES,
      feature_names: UCI_IRIS_FEATURE_NAMES,
      sample_count: iris.X_orig.length,
      feature_count: 4,
      scalerParams,
      loadedVia: 'builtin_uci_iris'
    };
  }

  if (source === 'pennylane_benchmarks' && datasetId === 'hyperplanes') {
    const { train, test } = getParity4BitData();
    const combined = [...train, ...test];
    const X = combined.map(d => d.bits);
    const y = combined.map(d => (d.label === 1 ? 1 : 0));
    return {
      source: 'pennylane_benchmarks',
      dataset_id: 'parity-4bit',
      title: '4-Bit Parity (PennyLane Variational Classifier)',
      X_raw: X,
      X,
      y,
      class_names: ['Even Parity (-1)', 'Odd Parity (+1)'],
      feature_names: ['b0', 'b1', 'b2', 'b3'],
      sample_count: X.length,
      feature_count: 4,
      scalerParams: { type: 'basis' },
      loadedVia: 'builtin_parity'
    };
  }

  throw new Error(
    `Could not load ${source}/${datasetId} from FastAPI backend (${lastError?.message || 'Backend offline'}). Start backend/main.py on port 8000 with internet access or upload a local CSV / IDX / CIFAR-10 .bin file.`
  );
}

/**
 * Direct Browser Parser for CIFAR-10 Binary Batch (.bin)
 * Spec from cs.toronto.edu/~kriz/cifar.html:
 *   Each record = 3073 bytes: [1 byte label 0..9] + [1024 R] + [1024 G] + [1024 B]
 */
export function parseCifar10BinaryBuffer(arrayBuffer, maxImages = 32) {
  const bytes = new Uint8Array(arrayBuffer);
  const recordSize = 3073;
  const totalRecords = Math.floor(bytes.length / recordSize);
  if (totalRecords === 0 || bytes.length % recordSize !== 0) {
    throw new Error('Invalid CIFAR-10 .bin file: expected multiple of 3073 bytes per image.');
  }

  const classNames = ['airplane', 'automobile', 'bird', 'cat', 'deer', 'dog', 'frog', 'horse', 'ship', 'truck'];
  const count = Math.min(maxImages, totalRecords);
  const images = [];
  const labels = [];

  for (let i = 0; i < count; i++) {
    const offset = i * recordSize;
    labels.push(bytes[offset]);
    const grid = [];
    for (let r = 0; r < 32; r++) {
      const row = [];
      for (let c = 0; c < 32; c++) {
        const idx = r * 32 + c;
        const R = bytes[offset + 1 + idx] / 255;
        const G = bytes[offset + 1 + 1024 + idx] / 255;
        const B = bytes[offset + 1 + 2048 + idx] / 255;
        row.push(Number((0.299 * R + 0.587 * G + 0.114 * B).toFixed(3)));
      }
      grid.push(row);
    }
    images.push(grid);
  }

  return { images, labels, classNames, shape: [32, 32], totalInFile: totalRecords };
}

/**
 * Direct Browser Parser for Fashion-MNIST / MNIST IDX3 Image File (uncompressed .ubyte)
 * Header: 16 bytes big-endian [magic=2051, numImages, rows, cols]
 */
export function parseIdxImagesBuffer(arrayBuffer, maxImages = 32) {
  const view = new DataView(arrayBuffer);
  if (arrayBuffer.byteLength < 16) throw new Error('File too small for IDX header.');
  const magic = view.getUint32(0, false);
  if (magic !== 2051) throw new Error(`Invalid IDX image magic number: ${magic} (expected 2051). Uncompress .gz first if gzipped.`);
  const num = view.getUint32(4, false);
  const rows = view.getUint32(8, false);
  const cols = view.getUint32(12, false);
  const bytes = new Uint8Array(arrayBuffer, 16);
  const count = Math.min(maxImages, num);
  const images = [];

  for (let i = 0; i < count; i++) {
    const base = i * rows * cols;
    const grid = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        row.push(Number((bytes[base + r * cols + c] / 255).toFixed(3)));
      }
      grid.push(row);
    }
    images.push(grid);
  }
  return { images, shape: [rows, cols], totalInFile: num };
}

export async function runBackendMulticlassPennyLane({
  X,
  Y,
  numLayers = 6,
  margin = 0.15,
  batchSize = 10,
  lr = 0.01,
  iterations = 60,
  trainSplit = 0.75
}) {
  const endpoints = getBackendEndpoints('/api/qml/train_multiclass');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          X,
          Y,
          num_layers: numLayers,
          margin,
          batch_size: batchSize,
          lr,
          iterations,
          train_split: trainSplit
        })
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python backend unavailable.');
}

export async function runBackendPhotonicQonn({
  gateTask = 'cnot_dual_rail',
  numLayers = 2,
  optimizer = 'lbfgs',
  mesh = 'triangular',
  kerrPhi = Math.PI / 2,
  maxIters = 80,
  seed = 1234
}) {
  const endpoints = getBackendEndpoints('/api/qml/train_photonic_qonn');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gate_task: gateTask,
          num_layers: numLayers,
          optimizer,
          mesh,
          kerr_phi: kerrPhi,
          max_iters: maxIters,
          seed
        })
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python photonic backend unavailable.');
}

export async function runBackendQiskitMl(subRoute, payload) {
  const endpoints = getBackendEndpoints(`/api/qml/qiskit/${subRoute}`);
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        lastErr = new Error('Backend not connected — start the Python backend on port 8000.');
        continue;
      }
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      const msg = String(e?.message || '');
      lastErr = msg.includes('Unexpected token') || msg.includes('Failed to fetch')
        ? new Error('Backend not connected — start the Python backend on port 8000.')
        : e;
    }
  }
  throw lastErr || new Error('Backend not connected — start the Python backend on port 8000.');
}

export async function runBackendTfqMnist(payload) {
  const endpoints = getBackendEndpoints('/api/qml/tfq/mnist');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python TFQ MNIST endpoint /api/qml/tfq/mnist unavailable.');
}

export async function fetchBackendTfqMnistCollisions(digitA = 3, digitB = 6, threshold = 0.5) {
  const endpoints = getBackendEndpoints(`/api/qml/tfq/mnist/sample?digit_a=${digitA}&digit_b=${digitB}&threshold=${threshold}`);
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url);
      if (resp.ok) return await resp.json();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python TFQ MNIST sample endpoint unavailable.');
}

export async function runBackendTfqQuantumData(payload) {
  const endpoints = getBackendEndpoints('/api/qml/tfq/quantum-data');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python TFQ Quantum Data endpoint /api/qml/tfq/quantum-data unavailable.');
}

export async function runBackendTfqGradients(payload) {
  const endpoints = getBackendEndpoints('/api/qml/tfq/gradients');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python TFQ Gradients endpoint /api/qml/tfq/gradients unavailable.');
}

export async function runBackendTfqBarrenPlateaus(payload) {
  const endpoints = getBackendEndpoints('/api/qml/tfq/barren-plateaus');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python TFQ Barren Plateaus endpoint /api/qml/tfq/barren-plateaus unavailable.');
}

export async function runBackendTfqQcnn(payload) {
  const endpoints = getBackendEndpoints('/api/qml/tfq/qcnn');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python TFQ QCNN endpoint /api/qml/tfq/qcnn unavailable.');
}

export async function runBackendTfqNoise(payload) {
  const endpoints = getBackendEndpoints('/api/qml/tfq/noise');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python TFQ Noise endpoint /api/qml/tfq/noise unavailable.');
}

export async function runBackendTfqResearchTools(payload) {
  const endpoints = getBackendEndpoints('/api/qml/tfq/research-tools');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python TFQ Research Tools endpoint /api/qml/tfq/research-tools unavailable.');
}

export async function runBackendTfqQrl(payload) {
  const endpoints = getBackendEndpoints('/api/qml/tfq/qrl');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python TFQ Quantum RL endpoint /api/qml/tfq/qrl unavailable.');
}

export async function runBackendDataReuploading(payload) {
  const endpoints = getBackendEndpoints('/api/qml/data-reuploading');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python Data Re-uploading endpoint /api/qml/data-reuploading unavailable.');
}

export async function runBackendLowDepthReconstruct(payload) {
  const endpoints = getBackendEndpoints('/api/qml/low-depth/reconstruct');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python Low-Depth Image endpoint /api/qml/low-depth/reconstruct unavailable.');
}

export async function runBackendLowDepthSo4Vqc(payload) {
  const endpoints = getBackendEndpoints('/api/qml/low-depth/classify-vqc');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python Low-Depth SO(4) VQC endpoint /api/qml/low-depth/classify-vqc unavailable.');
}

export async function runBackendAdversarialQml(payload) {
  const endpoints = getBackendEndpoints('/api/qml/adversarial/run');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python Adversarial QML endpoint /api/qml/adversarial/run unavailable.');
}

export async function runBackendVariationalParity(payload) {
  const endpoints = getBackendEndpoints('/api/qml/variational/parity');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python Variational Parity endpoint /api/qml/variational/parity unavailable.');
}

export async function runBackendVariationalIrisBinary(payload) {
  const endpoints = getBackendEndpoints('/api/qml/variational/iris-binary');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python Variational Iris Binary endpoint /api/qml/variational/iris-binary unavailable.');
}

export async function runBackendEnsembleMultiQpu(payload) {
  const endpoints = getBackendEndpoints('/api/qml/ensemble/run');
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return await resp.json();
      const errJson = await resp.json().catch(() => ({}));
      lastErr = new Error(errJson.detail || `HTTP ${resp.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Python Multi-QPU Ensemble endpoint /api/qml/ensemble/run unavailable.');
}
