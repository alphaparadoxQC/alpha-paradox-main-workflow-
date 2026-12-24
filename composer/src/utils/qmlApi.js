/**
 * Typed client & formatting helpers for the real /api/qml/* backend.
 *
 * Keeps metric scaling in one place (backend returns 0.0-1.0, UI displays %).
 * Translates HTTP 503 / network failures into readable messages for students.
 */

import { buildApiUrls } from '../quantum-engine/labs/universal-labs-api.js';
import {
  inspectStudentCsvInBrowser,
  runCompareLibraryInBrowser,
  runCompareUploadInBrowser,
  runKernelBenchmarkInBrowser
} from '../quantum-engine/labs/browser-honest-compare.js';

const API_ROOT = ''; // Uses Vite proxy ('/api' -> http://127.0.0.1:8000)

export const SUPPORTED_BACKEND_DATASETS = new Set([
  'breast_cancer',
  'wine',
  'iris',
  'digits',
  'huang_quantum',
  'moons',
  'circles',
  'linear'
]);

export function toPct(value, decimals = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return `${(Number(value) * 100).toFixed(decimals)}%`;
}

export function toSignedPts(value, decimals = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const pts = Number(value) * 100;
  return `${pts >= 0 ? '+' : ''}${pts.toFixed(decimals)} pts`;
}

export function mapFeatureMapToApi(fm) {
  if (fm === 'angle') return 'angle_ry';
  if (fm === 'angle_rx' || fm === 'zz' || fm === 'angle_ry') return fm;
  return null; // amplitude / basis not implemented on kernel backend yet
}

export function mapEntanglementToApi(ent) {
  if (ent === 'circular') return 'ring';
  if (ent === 'full' || ent === 'ring' || ent === 'linear') return ent;
  return 'linear';
}

export function mapSplitToApi(splitOption) {
  switch (splitOption) {
    case '80_20':
      return { test_size: 0.2, val_size: 0.0, cv_folds: 0 };
    case '60_20_20':
      return { test_size: 0.2, val_size: 0.2, cv_folds: 0 };
    case '5_fold':
      return { test_size: 0.2, val_size: 0.0, cv_folds: 5 };
    case '10_fold':
      return { test_size: 0.2, val_size: 0.0, cv_folds: 10 };
    case '70_15_15':
    default:
      return { test_size: 0.15, val_size: 0.15, cv_folds: 0 };
  }
}

export function formatEvaluationMetrics(apiMetrics) {
  if (!apiMetrics) return null;
  const cm = apiMetrics.confusion_matrix || [[0, 0], [0, 0]];
  const tn = Number(cm?.[0]?.[0] ?? 0);
  const fp = Number(cm?.[0]?.[1] ?? 0);
  const fn = Number(cm?.[1]?.[0] ?? 0);
  const tp = Number(cm?.[1]?.[1] ?? 0);
  const totalSamples = tn + fp + fn + tp;
  const specificity = tn + fp > 0 ? tn / (tn + fp) : 0;

  return {
    confusionMatrix: { tp, fp, tn, fn },
    accuracy: Number(((apiMetrics.accuracy ?? 0) * 100).toFixed(1)),
    precision: Number(((apiMetrics.precision ?? 0) * 100).toFixed(1)),
    recall: Number(((apiMetrics.recall ?? 0) * 100).toFixed(1)),
    specificity: Number((specificity * 100).toFixed(1)),
    f1: Number(((apiMetrics.f1 ?? 0) * 100).toFixed(1)),
    rocAuc: apiMetrics.roc_auc !== null && apiMetrics.roc_auc !== undefined
      ? Number((apiMetrics.roc_auc * 100).toFixed(1))
      : 0,
    totalSamples
  };
}

export function buildKernelVerdict(kernelRes, benchmarkRes) {
  if (benchmarkRes && benchmarkRes.paired_diff_q_minus_rbf) {
    const d = benchmarkRes.paired_diff_q_minus_rbf;
    const [lo, hi] = d.ci_95 || [0, 0];
    const qMean = toPct(benchmarkRes.quantum_summary?.test_accuracy?.mean);
    const rMean = toPct(benchmarkRes.baselines_summary?.rbf_svm?.test_accuracy?.mean);
    const meta = `(${benchmarkRes.n_seeds} seeds, test N=${benchmarkRes.test_n}/seed, 95% CI [${toSignedPts(lo)}, ${toSignedPts(hi)}])`;

    if (hi < 0) {
      return {
        tone: 'amber',
        text: `Classical RBF-SVM (${rMean}) beat ${benchmarkRes.kernel_type.toUpperCase()} (${qMean}) by ${toSignedPts(Math.abs(d.mean))} — gap exceeds uncertainty ${meta}.`
      };
    }
    if (lo > 0) {
      return {
        tone: 'emerald',
        text: `${benchmarkRes.kernel_type.toUpperCase()} (${qMean}) beat Classical RBF-SVM (${rMean}) by ${toSignedPts(d.mean)} — gap exceeds uncertainty ${meta}.`
      };
    }
    return {
      tone: 'cyan',
      text: `No clear winner: ${benchmarkRes.kernel_type.toUpperCase()} ${qMean} vs Classical RBF-SVM ${rMean} (${toSignedPts(d.mean)}). Interval includes 0 ${meta}.`
    };
  }

  if (kernelRes && kernelRes.baselines?.rbf_svm) {
    const qAcc = kernelRes.test_metrics?.accuracy ?? 0;
    const rAcc = kernelRes.baselines.rbf_svm.test_accuracy ?? 0;
    const diff = qAcc - rAcc;
    const leader = Math.abs(diff) < 1e-6
      ? `Tied with Classical RBF-SVM at ${toPct(qAcc)}`
      : diff > 0
        ? `Quantum (${toPct(qAcc)}) led Classical RBF-SVM (${toPct(rAcc)}) by ${toSignedPts(diff)}`
        : `Classical RBF-SVM (${toPct(rAcc)}) led Quantum (${toPct(qAcc)}) by ${toSignedPts(Math.abs(diff))}`;
    return {
      tone: diff > 0 ? 'emerald' : diff < 0 ? 'amber' : 'cyan',
      text: `${leader} on a single split (test N=${kernelRes.test_n}, seed=${kernelRes.seed}). Run 10-Seed CI for uncertainty bounds.`
    };
  }

  return null;
}

async function postJson(path, body) {
  const urls = buildApiUrls(path);
  let lastErr = null;
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        lastErr = new Error('Remote host returned HTML instead of FastAPI JSON.');
        continue;
      }
      const data = await res.json().catch(() => null);
      if (res.ok && data) return data;
      if (res.status === 503) {
        lastErr = new Error(`Required Python packages are missing on the backend: ${data?.detail || 'Install pennylane, scikit-learn, and scipy in composer/backend/.venv.'}`);
      } else {
        lastErr = new Error(data?.detail || `Backend returned HTTP ${res.status}`);
      }
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Backend unreachable at /api/qml.');
}

export async function fetchQmlStatus() {
  try {
    const res = await fetch(`${API_ROOT}/api/qml/status`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export function fetchQmlDataset(params) {
  return postJson('/api/qml/datasets', params);
}

export function runKernelTrain(payload) {
  return postJson('/api/qml/kernel/train', payload);
}

export function runKernelBenchmark(payload) {
  return postJson('/api/qml/kernel/benchmark', payload).catch(() => runKernelBenchmarkInBrowser(payload));
}

export function runGradientCompare(payload) {
  return postJson('/api/qml/gradients/compare', payload);
}

export function runQngCompare(payload) {
  return postJson('/api/qml/gradients/qng', payload);
}

export function runBarrenPlateaus(payload) {
  return postJson('/api/qml/gradients/barren-plateaus', payload);
}

export function runVqcTrain(payload) {
  return postJson('/api/qml/vqc/train', payload);
}

export function runQclRegress(payload) {
  return postJson('/api/qml/qcl/regress', payload);
}

export function runQuanvolutionFilter(payload) {
  return postJson('/api/qml/quanvolution/filter', payload);
}

export function runQuanvolutionTrain(payload) {
  return postJson('/api/qml/quanvolution/train', payload);
}

export function runCompareAll(payload) {
  return postJson('/api/qml/compare', payload).catch(() => runCompareLibraryInBrowser(payload));
}

async function postForm(path, formData) {
  const urls = buildApiUrls(path);
  let lastErr = null;
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        body: formData
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        lastErr = new Error('Remote host returned HTML instead of FastAPI JSON.');
        continue;
      }
      const data = await res.json().catch(() => null);
      if (res.ok && data) return data;
      if (res.status === 503) {
        lastErr = new Error(`Required Python packages missing: ${data?.detail || 'Install pennylane, scikit-learn, scipy.'}`);
      } else {
        lastErr = new Error(data?.detail || `Backend returned HTTP ${res.status}`);
      }
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Backend unreachable at /api/qml.');
}

export function inspectStudentCsv(file) {
  const form = new FormData();
  form.append('file', file);
  return postForm('/api/qml/csv/inspect', form).catch(() => inspectStudentCsvInBrowser(file));
}

export function runCompareUpload({ file, targetColumn, nQubits = 4, featureMap = 'zz', layers = 2, inputScale = 0.5, vqcEpochs = 20, seed = 42 }) {
  const form = new FormData();
  form.append('file', file);
  if (targetColumn) form.append('target_column', targetColumn);
  form.append('n_qubits', String(nQubits));
  form.append('feature_map', featureMap);
  form.append('layers', String(layers));
  form.append('input_scale', String(inputScale));
  form.append('vqc_epochs', String(vqcEpochs));
  form.append('seed', String(seed));
  return postForm('/api/qml/compare/upload', form).catch(() =>
    runCompareUploadInBrowser({ file, targetColumn, nQubits, featureMap, vqcEpochs, seed })
  );
}

export function runSyllabusShor(payload) {
  return postJson('/api/qml/syllabus/shor', payload);
}

export function runSyllabusQft(payload) {
  return postJson('/api/qml/syllabus/qft', payload);
}

export function runSyllabusPerceptron(payload) {
  return postJson('/api/qml/syllabus/perceptron', payload);
}

export function runSyllabusHealthcareQcnn(payload) {
  return postJson('/api/qml/syllabus/healthcare-qcnn', payload);
}

export function runSyllabusQiskitIntro(payload) {
  return postJson('/api/qml/syllabus/qiskit-intro', payload);
}
