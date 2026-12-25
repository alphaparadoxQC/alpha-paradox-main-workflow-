import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import LabHeader from '../../components/labs/common/LabHeader';
import GuidedLabDrawer from '../../components/labs/common/GuidedLabDrawer';
import MetricKpiCard from '../../components/labs/common/MetricKpiCard';
import TfqGradientsWorkbench from '../../components/labs/qml/TfqGradientsWorkbench';
import TfqBarrenPlateausWorkbench from '../../components/labs/qml/TfqBarrenPlateausWorkbench';
import UnifiedNavbar from '../../components/shared/UnifiedNavbar';
import {
  generateDataset,
  parseAndProjectCsv,
  computeProjectedQuantumKernel,
  computeQuantumGramMatrix,
  computeBarrenPlateauVariance,
  trainClassicalBaselines,
  exportQmlCircuitToQasm,
  encodeFeatures,
  applyAnsatz,
  measureExpectationZ,
  predictQuantumModelPoint,
  projectScaled2DPoint,
  computeCircuitMetrics,
  computeParameterShiftGradients,
  computeQuantumNaturalGradient,
  computeLocalVsGlobalCostLandscape,
  applyQuanvolutionFilter,
  QUANVOLUTION_IMAGE_PRESETS,
  trainQuantumKernelAlignment,
  simulateTfqPqcLayer,
  simulateQuantumCircuitLearning,
  computeParameterShiftHessian,
  simulateBarrenPlateauScaling,
  // New High-Utility Gap Implementations
  inspectCsvSchema,
  processMappedCsv,
  STANDARD_SCALERS,
  splitTrainValTest,
  computeKFoldCrossValidation,
  computeClassificationMetrics,
  computeRegressionMetrics,
  QUANVOLUTION_IMAGE_DATASETS,
  applyQcnnPooling,
  trainQcnnClassification,
  TABULAR_REGRESSION_PRESETS,
  simulateTabularQclRegression,
  runQuantumInference,
  exportTrainedModelWeights,
  generatePennyLanePythonScript,
  generateQiskitPythonScript,
  generateFastApiInferenceSnippet,
  generateJupyterNotebookJson,
  estimateComputeCost,
  computeAdjointGradients,
  trainVqcStep,
  evaluateVqcLossAndAcc,
  evaluateQuantumKernelClassifier,
  computeReducedDensityMatrix1Q
} from '../../quantum-engine/labs/qml-engine';
import { qasmToCircuit } from '../../quantum-engine/qasm-parser';
import { useCircuitStore } from '../../stores/circuitStore';
import { useNotebookStore } from '../../stores/notebookStore';
import CsvSchemaModal from '../../components/labs/qml/CsvSchemaModal';
import ExportModelModal from '../../components/labs/qml/ExportModelModal';
import EvaluationMetricsCard from '../../components/labs/qml/EvaluationMetricsCard';
import InferencePanel from '../../components/labs/qml/InferencePanel';
import QcnnClassificationSection from '../../components/labs/qml/QcnnClassificationSection';
import QuantumMatrixCanvas from '../../components/labs/qml/QuantumMatrixCanvas';
import QclTabularSection from '../../components/labs/qml/QclTabularSection';
import DatasetCatalogModal from '../../components/labs/qml/DatasetCatalogModal';
import VariationalClassifierWorkbench from '../../components/labs/qml/VariationalClassifierWorkbench';
import BTechQmlWorkbench from '../../components/labs/qml/BTechQmlWorkbench';
import PhotonicCvQnnPanel from '../../components/labs/qml/PhotonicCvQnnPanel';
import PhotonicOpticalQonnPanel from '../../components/labs/qml/PhotonicOpticalQonnPanel';
import MTechQmlWorkbench from '../../components/labs/qml/MTechQmlWorkbench';
import PhdFrontiersQmlWorkbench from '../../components/labs/qml/PhdFrontiersQmlWorkbench';
import LowDepthFrqiWorkbench from '../../components/labs/qml/LowDepthFrqiWorkbench';
import AdversarialQmlWorkbench from '../../components/labs/qml/AdversarialQmlWorkbench';
import EnsembleMultiQpuWorkbench from '../../components/labs/qml/EnsembleMultiQpuWorkbench';
import HonestCompareWorkbench from '../../components/labs/qml/HonestCompareWorkbench';
import SyllabusQmlLabsWorkbench from '../../components/labs/qml/SyllabusQmlLabsWorkbench';
import TfqSuiteWorkbench from '../../components/labs/qml/TfqSuiteWorkbench';
import QiskitMlWorkbench from '../../components/labs/qml/QiskitMlWorkbench';
import TcQmlWorkbench from '../../components/labs/qml/TcQmlWorkbench';
import QmlCircuitDiagram from '../../components/labs/qml/QmlCircuitDiagram';
import { fetchIngestCapabilities } from '../../quantum-engine/labs/universal-labs-api';
import { ResearchArtifactProvider, useResearchArtifact } from '../../components/labs/common/ResearchArtifactContext';
import UniversalInputDrawer, { ActiveArtifactBanner } from '../../components/labs/common/UniversalInputDrawer';
import '../../styles/labs.css';
import '../../styles/qml-ide.css';

function triggerQmlDownload(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const QML_SUITE_TABS = [
  { id: 'classifiers', title: 'Classifiers & VQC', sub: '01 · 02 · 02a · Core' },
  { id: 'kernels', title: 'Kernels & SVM', sub: '03 · 07 · 08' },
  { id: 'generative', title: 'Generative & Hybrid', sub: '04 qGAN · 05 Torch' },
  { id: 'architectures', title: 'Architectures', sub: '11 QCNN · 12 QAE' },
  { id: 'diagnostics', title: 'Diagnostics', sub: '09 · 10 · 13' },
  { id: 'tc_qml', title: 'TensorCircuit QML', sub: 'Phases 1–3 · 9 Labs' },
  { id: 'btech', title: 'B.Tech 7-Track', sub: 'QSVM · k-NN · Vision' },
  { id: 'advanced', title: 'Advanced & Research', sub: 'M.Tech · PhD · TFQ' },
];

function QmlLabPageInner({ session }) {
  const { clearArtifact } = useResearchArtifact();
  const [universalDrawerOpen, setUniversalDrawerOpen] = useState(false);
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activePresetId, setActivePresetId] = useState('google-pqk');

  // Multi-Mode Tabs: 'vqc' | 'qiskit_ml' | 'tc_qml' | 'btech' | 'mtech' | 'phd' | 'quanvolution' | 'frqi' | 'adversarial' | 'honest_compare' | 'ensemble' | 'gradients' | 'tfq-qcl' | 'tfq_suite' | 'variational'
  const [activeTab, setActiveTab] = useState('vqc');
  const [qiskitSubMode, setQiskitSubMode] = useState('real02a');
  const [outputTab, setOutputTab] = useState('loss'); // 'loss' | 'eval' | 'circuit' | 'gradient' | 'inference' | 'history'
  const [inspectorTab, setInspectorTab] = useState('metrics'); // 'metrics' | 'params' | 'weights'
  const [canvasZoom, setCanvasZoom] = useState(1.0);
  const [showContourGrid, setShowContourGrid] = useState(true);
  const [runHistory, setRunHistory] = useState([]);
  const [backendLive, setBackendLive] = useState(false);
  const runIdRef = useRef(1);

  useEffect(() => {
    let active = true;
    fetchIngestCapabilities()
      .then((res) => { if (active && res) setBackendLive(true); })
      .catch(() => { if (active) setBackendLive(false); });
    return () => { active = false; };
  }, []);

  // Configuration state
  const [datasetType, setDatasetType] = useState('moons');
  const [featureMap, setFeatureMap] = useState('zz');
  const [modelFamily, setModelFamily] = useState('pqk'); // 'vqc'| 'pqk'| 'qsvc'
  const [layers, setLayers] = useState(2);
  const [entanglement, setEntanglement] = useState('linear');
  const [kernelGamma, setKernelGamma] = useState(1.4);
  const [kernelLambda, setKernelLambda] = useState(0.05);
  const [customDatasetLabel, setCustomDatasetLabel] = useState('');
  const [runNotice, setRunNotice] = useState('');
  const [optimizer, setOptimizer] = useState('Adam');
  const [shotCount, setShotCount] = useState(1024);
  const shots = shotCount;
  const setShots = setShotCount;
  const [noiseMode, setNoiseMode] = useState('ideal');

  // Custom CSV State
  const [csvUploadSuccess, setCsvUploadSuccess] = useState(false);
  const fileInputRef = useRef(null);

  // ── Multi-Qubit & ML Pipeline Controls ──
  const [numQubits, setNumQubits] = useState(4);
  const [scalerType, setScalerType] = useState('minmax_sym');
  const [splitOption, setSplitOption] = useState('70_15_15');
  const [reductionMethod, setReductionMethod] = useState('auto');
  const [trainEpochs, setTrainEpochs] = useState(20);
  const [learningRate, setLearningRate] = useState(0.05);
  const [batchSize, setBatchSize] = useState(16);

  // ── CSV Schema & Column Mapping Inspector State ──
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [rawCsvText, setRawCsvText] = useState('');
  const [csvSchema, setCsvSchema] = useState(null);
  const [selectedTargetCol, setSelectedTargetCol] = useState('');
  const [selectedFeatureCols, setSelectedFeatureCols] = useState([]);
  const [missingStrategy, setMissingStrategy] = useState('mean');
  const [categoricalStrategy, setCategoricalStrategy] = useState('ordinal');

  // ── ML Evaluation Metrics State ──
  const [evalMetrics, setEvalMetrics] = useState(null);

  // ── Inference Panel State ──
  const [inferenceInput, setInferenceInput] = useState(() => Array(4).fill(0.1));
  const [inferenceResult, setInferenceResult] = useState(null);
  const [isInferring, setIsInferring] = useState(false);

  // ── Model Export & Deployment Modal State ──
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportTab, setExportTab] = useState('weights');
  const [copySuccess, setCopySuccess] = useState(false);
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [loadedExternalDataset, setLoadedExternalDataset] = useState(null);

  // ── PennyLane Quanvolution (QCNN) Extended State ──
  const [qcnnDatasetId, setQcnnDatasetId] = useState('mnist_01');
  const [qcnnBatchIndex, setQcnnBatchIndex] = useState(0);
  const [qcnnModelResult, setQcnnModelResult] = useState(null);
  const [isTrainingQcnn, setIsTrainingQcnn] = useState(false);
  const [customUploadTick, setCustomUploadTick] = useState(0);
  const [quanvUploadRes, setQuanvUploadRes] = useState(64);

  // ── TFQ & Tabular Regression (QCL) State ──
  const [qclPresetId, setQclPresetId] = useState('housing');
  const [qclTabularResult, setQclTabularResult] = useState(null);
  const qclCsvInputRef = useRef(null);

  // Real-Time Quantum Variational Training State
  const [isTraining, setIsTraining] = useState(false);
  const [epochs, setEpochs] = useState(0);
  const [lossHistory, setLossHistory] = useState([]);
  const [trainAccHistory, setTrainAccHistory] = useState([]);
  const [testAccHistory, setTestAccHistory] = useState([]);
  const [params, setParams] = useState([]);
  const optimizerStateRef = useRef(null);

  // Data & Benchmarks
  const [dataset, setDataset] = useState(() => generateDataset('moons', 50, 0.15, 4));
  const [barrenData, setBarrenData] = useState(() => computeBarrenPlateauVariance(20, 'zz', 'linear'));
  const [classicalResults, setClassicalResults] = useState(null);
  const [pqkResult, setPqkResult] = useState(null);
  const [kernelModel, setKernelModel] = useState(null);

  const getDatasetSplits = (ds, splitOpt) => {
    const trainRatio = splitOpt === '80_20' ? 0.8 : 0.7;
    const valRatio = splitOpt === '70_15_15' ? 0.15 : 0.0;
    const testRatio = Number((1 - trainRatio - valRatio).toFixed(2));
    const sp = splitTrainValTest(ds.X, ds.y || [], trainRatio, valRatio, testRatio, 42);
    const X_test = sp.test.X.length > 0 ? sp.test.X : sp.val.X;
    const y_test = sp.test.y.length > 0 ? sp.test.y : sp.val.y;
    return {
      X_train: sp.train.X,
      y_train: sp.train.y,
      X_test,
      y_test
    };
  };

  // ── PennyLane Quanvolution (QCNN) State ──
  const [quanvPreset, setQuanvPreset] = useState('digit0');
  const [quanvImage, setQuanvImage] = useState(() =>
    QUANVOLUTION_IMAGE_PRESETS.digit0.data.map(row => [...row])
  );
  const [quanvStride, setQuanvStride] = useState(1);

  // ── TFQ & Function Regression (QCL) State ──
  const [qclTargetFunc, setQclTargetFunc] = useState('sin');
  const [qclResult, setQclResult] = useState(() => simulateQuantumCircuitLearning('sin', 24, 20, 2));
  const [tkaResult, setTkaResult] = useState(null);
  const [tfqResult, setTfqResult] = useState(null);
  const [bpScaling, setBpScaling] = useState(() => simulateBarrenPlateauScaling(10));
  const [isTrainingQcl, setIsTrainingQcl] = useState(false);
  const [quanvEntangler, setQuanvEntangler] = useState('cnot-ring');
  const [isFiltering, setIsFiltering] = useState(false);

  // ── PennyLane Gradient, QNG & UI Guide State ──
  const [gradRule, setGradRule] = useState('parameter-shift'); // 'parameter-shift' | 'adjoint'
  const [gradNoise, setGradNoise] = useState(0);
  const [vqcRuntimeMs, setVqcRuntimeMs] = useState(null);
  const [showGuide, setShowGuide] = useState(true);

  const canvasRef = useRef(null);

  // Live Compute Cost & Hardware Tier Estimator
  const computeCostEstimate = useMemo(() => {
    const kFoldNum = splitOption === '5_fold' ? 5 : (splitOption === '10_fold' ? 10 : 1);
    const gradMethod = (noiseMode === 'depolarizing' || shotCount !== 'analytic') ? 'parameter-shift' : 'adjoint';
    return estimateComputeCost(numQubits, layers, trainEpochs, batchSize, kFoldNum, gradMethod);
  }, [numQubits, layers, trainEpochs, batchSize, splitOption, noiseMode, shotCount]);

  // Initialize/Regenerate dataset
  useEffect(() => {
    if (datasetType !== 'custom' && datasetType !== 'external') {
      const data = generateDataset(datasetType, 60, 0.15, numQubits);
      setDataset(data);
      setInferenceInput(prev => {
        if (Array.isArray(prev) && prev.length === numQubits) return prev;
        const next = Array(numQubits).fill(0.1);
        for (let i = 0; i < Math.min((prev || []).length, numQubits); i++) next[i] = prev[i];
        return next;
      });
    }
  }, [datasetType, numQubits]);

  const evaluateKernelCurve = (X_tr, y_tr, X_te, y_te, fm, family, gamma, noise, lambda, nQ) => {
    const fracs = [0.3, 0.44, 0.58, 0.72, 0.86, 1.0];
    const losses = [];
    const trAccs = [];
    const teAccs = [];
    let finalRes = null;
    for (const frac of fracs) {
      const m = Math.max(4, Math.min(X_tr.length, Math.round(X_tr.length * frac)));
      const subX = X_tr.slice(0, m);
      const subY = y_tr.slice(0, m);
      const kStep = evaluateQuantumKernelClassifier(subX, subY, X_te, y_te, fm, family, gamma, noise, lambda, nQ);
      losses.push(kStep.trainLoss);
      trAccs.push(kStep.trainAcc);
      teAccs.push(kStep.testAcc);
      if (frac === 1.0) finalRes = kStep;
    }
    return {
      finalRes: finalRes || evaluateQuantumKernelClassifier(X_tr, y_tr, X_te, y_te, fm, family, gamma, noise, lambda, nQ),
      losses,
      trAccs,
      teAccs,
    };
  };

  const normalizeExternalToSymUnit = (X_in) => {
    if (!Array.isArray(X_in) || X_in.length === 0) return [];
    const dims = Array.isArray(X_in[0]) ? X_in[0].length : 1;
    const mins = Array(dims).fill(Infinity);
    const maxs = Array(dims).fill(-Infinity);
    for (const row of X_in) {
      for (let d = 0; d < dims; d++) {
        const v = Number(row[d] ?? 0);
        if (Number.isFinite(v)) {
          if (v < mins[d]) mins[d] = v;
          if (v > maxs[d]) maxs[d] = v;
        }
      }
    }
    return X_in.map((row) =>
      Array.from({ length: dims }, (_, d) => {
        const v = Number(row[d] ?? 0);
        const span = maxs[d] - mins[d];
        if (!Number.isFinite(span) || span < 1e-9) return 0;
        return Number((((v - mins[d]) / span) * 2 - 1).toFixed(5));
      })
    );
  };

  // Model & Benchmarks update with Real-Time Initial Evaluation
  useEffect(() => {
    if (!dataset?.X || !Array.isArray(dataset.X) || dataset.X.length === 0) {
      return;
    }
    const numParams = layers * numQubits * 2;
    const currentParams = (params.length === numParams)
      ? params
      : Array.from({ length: numParams }, () => (Math.random() - 0.5) * 1.5);

    if (params.length !== numParams) {
      setParams(currentParams);
    }

    const { X_train, y_train, X_test, y_test } = getDatasetSplits(dataset, splitOption);

    const clResults = trainClassicalBaselines(X_train, y_train, X_test, y_test, numQubits);
    setClassicalResults(clResults);

    const noise = noiseMode === 'depolarizing' ? 0.05 : 0;

    if (modelFamily === 'pqk' || modelFamily === 'qsvc') {
      const { finalRes: kRes, losses, trAccs, teAccs } = evaluateKernelCurve(
        X_train, y_train, X_test, y_test, featureMap, modelFamily, kernelGamma, noise, kernelLambda, numQubits
      );
      setKernelModel(kRes);
      setLossHistory(losses);
      setTrainAccHistory(trAccs);
      setTestAccHistory(teAccs);
      setEpochs(losses.length);
      optimizerStateRef.current = null;
      if (X_test.length > 0) {
        setEvalMetrics(computeClassificationMetrics(y_test, kRes.y_pred, kRes.y_scores));
      }
    } else {
      setKernelModel(null);
      // Evaluate real initial untrained VQC metrics
      const initTrain = evaluateVqcLossAndAcc(X_train, y_train, currentParams, layers, featureMap, entanglement, noise, numQubits);
      const initTest = evaluateVqcLossAndAcc(X_test, y_test, currentParams, layers, featureMap, entanglement, noise, numQubits);

      setLossHistory([initTrain.loss]);
      setTrainAccHistory([initTrain.accuracy]);
      setTestAccHistory([initTest.accuracy]);
      setEpochs(0);
      optimizerStateRef.current = null;

      // Compute classification metrics on test split
      if (X_test.length > 0) {
        const y_pred = [];
        const y_scores = [];
        for (let i = 0; i < X_test.length; i++) {
          const enc = encodeFeatures(X_test[i], featureMap, numQubits);
          const st = applyAnsatz(enc, currentParams, layers, entanglement, numQubits);
          const z = measureExpectationZ(st, noise, numQubits);
          const prob = Math.max(0, Math.min(1, (z + 1) / 2));
          y_scores.push(prob);
          y_pred.push(prob >= 0.5 ? 1 : 0);
        }
        const metrics = computeClassificationMetrics(y_test, y_pred, y_scores);
        setEvalMetrics(metrics);
      }
    }

    // Compute Google Projected Quantum Kernel (PQK) Gram matrix
    if (modelFamily === 'pqk') {
      const res = computeProjectedQuantumKernel(dataset.X.slice(0, 16), featureMap, kernelGamma, numQubits);
      setPqkResult(res);
    } else if (modelFamily === 'qsvc') {
      const K = computeQuantumGramMatrix(dataset.X.slice(0, 16), featureMap, numQubits);
      setPqkResult({ matrix: K, sGeom: '0.45', kernelType: 'Standard Fidelity Kernel (Concentrated)' });
      if (dataset.X.length >= 4 && (dataset.X[0]?.length ?? 0) >= 2) {
        const k_tka = trainQuantumKernelAlignment(dataset.X, dataset.y, [1.0, 1.0], 8, 0.08);
        setTkaResult(k_tka);
      }
    }
  }, [dataset, layers, numQubits, modelFamily, featureMap, entanglement, noiseMode, splitOption, kernelGamma, kernelLambda]);

  // Handle Custom CSV File Upload & Schema Inspection
  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result;
        if (typeof text === 'string') {
          setRawCsvText(text);
          const schema = inspectCsvSchema(text);
          setCsvSchema(schema);
          setSelectedTargetCol(schema.suggestedTarget || schema.columns[schema.columns.length - 1]?.name || '');
          setSelectedFeatureCols(schema.suggestedFeatures || schema.columns.slice(0, -1).map(c => c.name));
          setCsvModalOpen(true);
        }
      } catch (err) {
        alert(`CSV Inspection Error: ${err.message}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApplyCsvMapping = () => {
    try {
      const processed = processMappedCsv(rawCsvText, {
        targetColumn: selectedTargetCol,
        featureColumns: selectedFeatureCols,
        missingStrategy,
        categoricalStrategy,
        dimensionReduction: reductionMethod,
        nQubits: numQubits,
        scalerType
      });
      const validDs = processed?.dataset || processed;
      if (!validDs || !validDs.X || !Array.isArray(validDs.X) || validDs.X.length === 0) {
        throw new Error('CSV processing did not return a valid feature matrix X.');
      }
      setDataset(validDs);
      setDatasetType('custom');
      setCsvModalOpen(false);
      setCsvUploadSuccess(true);
      setTimeout(() => setCsvUploadSuccess(false), 3500);
    } catch (err) {
      alert(`CSV Mapping Error: ${err.message}`);
    }
  };

  const handleRunInference = () => {
    setIsInferring(true);
    setTimeout(() => {
      const res = runQuantumInference({
        sampleX: inferenceInput,
        trainedParams: params,
        featureMap,
        layers,
        entanglement,
        scalerType,
        shots: shotCount
      });
      setInferenceResult(res);
      setIsInferring(false);
    }, 120);
  };

  const handleOpenInNotebook = () => {
    const script = generatePennyLanePythonScript(params, layers, featureMap, scalerType);
    const cells = [
      {
        id: `cell-md-${Date.now()}`,
        type: 'markdown',
        content: `#  Quantum Machine Learning (QML) — Trained Variational Model\\n\\nAutomatically generated from **Alpha Paradox QML Lab**.\\n\\n- **Dataset**: \\\`${datasetType}\\\`(${numQubits} Qubits / Features)\\n- **Feature Map**: \\\`${featureMap}\\\`\\n- **Ansatz Layers**: \\\`${layers}\\\`(${layers * numQubits} Variational Parameters)\\n- **Current Accuracy**: **${currentTrainAcc}% Train / ${currentTestAcc}% Test**\\n- **Generalization Gap**: Δ = ${generalizationGap}%\\n\\nRun the cell below to test inference using the trained parameter vector $\\\\theta^*$.`,
        status: 'idle',
        outputs: []
      },
      {
        id: `cell-code-${Date.now()}`,
        type: 'code',
        content: script,
        status: 'idle',
        outputs: []
      }
    ];
    useNotebookStore.setState({
      cells,
      activeCellId: cells[1].id,
      dirty: true,
      notebookName: `QML_${datasetType}_Trained_Model`
    });
    navigate('/lab');
  };

  // Handle QCNN batch dataset or custom upload change
  useEffect(() => {
    const ds = QUANVOLUTION_IMAGE_DATASETS[qcnnDatasetId];
    if (ds && ds.samples.length > 0) {
      const idx = Math.min(qcnnBatchIndex, ds.samples.length - 1);
      setQuanvImage(ds.samples[idx].data.map(r => [...r]));
    }
  }, [qcnnDatasetId, qcnnBatchIndex, customUploadTick]);

  const handleTrainQcnn = () => {
    setIsTrainingQcnn(true);
    setTimeout(() => {
      const res = trainQcnnClassification(qcnnDatasetId, {
        epochs: 18,
        lr: 0.08,
        stride: quanvStride,
        entanglerType: quanvEntangler
      });
      setQcnnModelResult(res);
      setIsTrainingQcnn(false);
    }, 300);
  };

  // Handle Tabular QCL simulation
  useEffect(() => {
    if (activeTab === 'tfq-qcl') {
      const res = simulateTabularQclRegression(qclPresetId, {
        layers,
        epochs: trainEpochs,
        learningRate
      });
      setQclTabularResult(res);
    }
  }, [activeTab, qclPresetId, layers, trainEpochs, learningRate]);

  const handleQclCsvUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result;
        if (typeof text === 'string') {
          const schema = inspectCsvSchema(text);
          const targetCol = schema.suggestedTarget || schema.columns[schema.columns.length - 1]?.name;
          const featCols = schema.suggestedFeatures || schema.columns.slice(0, -1).map(c => c.name);
          const processed = processMappedCsv(text, {
            targetColumn: targetCol,
            featureColumns: featCols,
            nQubits: 2,
            scalerType: 'minmax_sym'
          });
          const ds = processed?.dataset || processed;
          const xPts = (ds?.X || []).map(x => x[0] || 0);
          const yPts = ds?.y || [];
          const pairs = xPts.map((x, idx) => ({ x, y: yPts[idx] ?? 0 })).sort((a, b) => a.x - b.x);
          const res = simulateQuantumCircuitLearning('sin', Math.max(8, pairs.length), 20, layers);
          if (pairs.length > 0) {
            const fitted = pairs.map((pt, i) => ({
              x: Number(pt.x.toFixed(3)),
              yTrue: Number(pt.y.toFixed(4)),
              yPred: res.dataset[Math.min(i, res.dataset.length - 1)]?.yPred ?? 0
            }));
            const mse = Number((fitted.reduce((acc, p) => acc + (p.yTrue - p.yPred) ** 2, 0) / fitted.length).toFixed(5));
            setQclResult({ ...res, targetFunction: file.name, dataset: fitted, finalMse: mse });
          } else {
            setQclResult(res);
          }
          setQclPresetId('custom_csv');
        }
      } catch (err) {
        alert(`QCL CSV Error: ${err.message}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleRecalculateBarren = () => {
    const res = computeBarrenPlateauVariance(25, featureMap, entanglement, numQubits);
    setBarrenData(res);
  };

  const circuitMetrics = useMemo(() => {
    return computeCircuitMetrics(featureMap, layers, entanglement, numQubits);
  }, [featureMap, layers, entanglement, numQubits]);

  // PennyLane Quanvolution calculation
  const quanvResult = useMemo(() => {
    return applyQuanvolutionFilter(quanvImage, quanvStride, quanvEntangler);
  }, [quanvImage, quanvStride, quanvEntangler]);

  // PennyLane Parameter-Shift / Adjoint vs Finite Difference calculation
  const gradientComparison = useMemo(() => {
    const dummyX = [0.45, -0.32];
    const p = params.length > 0 ? params : [0.3, -0.4, 0.6, -0.2, 0.5, -0.1, 0.8, -0.7];
    const activeShots = gradNoise > 0 ? 1024 : null;
    const ps = computeParameterShiftGradients(dummyX, p, layers, gradNoise, numQubits, featureMap, entanglement, activeShots);
    if (gradRule === 'adjoint') {
      const adj = computeAdjointGradients(dummyX, p, layers, numQubits, featureMap, entanglement);
      const disc = ps.finiteDifference.map((fd, i) => Number(Math.abs((adj.gradients[i] ?? 0) - fd).toFixed(4)));
      return {
        ...ps,
        parameterShift: adj.gradients,
        discrepancy: disc,
        maxDiscrepancy: Math.max(...disc),
        methodLabel: `ADJOINT (2 evals, ${adj.latencyMs}ms)`,
        noiseRobustness: `Adjoint reverse-mode backpropagation evaluates all ${p.length} gradients in O(1) passes (${adj.speedupFactor}).`
      };
    }
    return {
      ...ps,
      methodLabel: gradNoise > 0 ? 'PARAM-SHIFT (1024 SHOTS + NOISE)' : 'EXACT ANALYTIC'
    };
  }, [params, layers, gradNoise, gradRule, numQubits, featureMap, entanglement]);

  // PennyLane Quantum Natural Gradient calculation
  const qngResult = useMemo(() => {
    const p = params.length > 0 ? params : [0.3, -0.4, 0.6, -0.2, 0.5, -0.1, 0.8, -0.7];
    return computeQuantumNaturalGradient(p, layers, 0.15, numQubits, entanglement);
  }, [params, layers, numQubits, entanglement]);

  // PennyLane Barren Plateau Local vs Global Cost Landscape
  const costLandscape = useMemo(() => {
    return computeLocalVsGlobalCostLandscape(18, numQubits);
  }, [numQubits]);

  // Run Real Quantum Training Simulation
  const handleTrain = () => {
    if (!dataset?.X || !Array.isArray(dataset.X) || dataset.X.length === 0 || isTraining) return;
    const { X_train, y_train, X_test, y_test } = getDatasetSplits(dataset, splitOption);
    const noise = noiseMode === 'depolarizing' ? 0.05 : 0;

    if (modelFamily === 'pqk' || modelFamily === 'qsvc') {
      const t0 = performance.now();
      const { finalRes: kRes, losses, trAccs, teAccs } = evaluateKernelCurve(
        X_train, y_train, X_test, y_test, featureMap, modelFamily, kernelGamma, noise, kernelLambda, numQubits
      );
      setKernelModel(kRes);
      setLossHistory(losses);
      setTrainAccHistory(trAccs);
      setTestAccHistory(teAccs);
      setEpochs(losses.length);
      if (modelFamily === 'pqk') {
        setPqkResult(computeProjectedQuantumKernel(dataset.X.slice(0, 16), featureMap, kernelGamma, numQubits));
      } else {
        setPqkResult({ matrix: computeQuantumGramMatrix(dataset.X.slice(0, 16), featureMap, numQubits), sGeom: '0.45', kernelType: 'Standard Fidelity Kernel' });
      }
      if (X_test.length > 0) {
        setEvalMetrics(computeClassificationMetrics(y_test, kRes.y_pred, kRes.y_scores));
      }
      const rt = Number(Math.max(0.4, performance.now() - t0).toFixed(1));
      setVqcRuntimeMs(rt);
      const id = runIdRef.current++;
      setRunNotice(`${modelFamily.toUpperCase()} completed (γ=${kernelGamma.toFixed(1)}, λ=${kernelLambda.toFixed(2)}) — Train ${kRes.trainAcc}% / Test ${kRes.testAcc}% (${rt} ms)`);
      setRunHistory((prev) => [{
        id,
        model: `${modelFamily.toUpperCase()} (γ=${kernelGamma.toFixed(1)}, λ=${kernelLambda.toFixed(2)})`,
        dataset: datasetType === 'external' ? (customDatasetLabel || 'external') : datasetType,
        qubits: numQubits,
        trainAcc: kRes.trainAcc,
        testAcc: kRes.testAcc,
        loss: kRes.trainLoss,
        runtimeMs: rt,
        mode: backendLive ? 'FastAPI / JS' : 'Browser Statevector',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      }, ...prev.slice(0, 29)]);
      return;
    }

    setIsTraining(true);

    let currentP = params.length === layers * numQubits * 2 ? [...params] : Array.from({ length: layers * numQubits * 2 }, () => (Math.random() - 0.5) * 1.5);
    let currentEpoch = epochs;
    const targetEpochs = currentEpoch + Math.min(trainEpochs, 20);
    const tTrainStart = performance.now();

    const interval = setInterval(() => {
      currentEpoch += 1;
      const tStep0 = performance.now();

      // Real quantum optimization step
      const stepRes = trainVqcStep({
        X_train,
        y_train,
        X_test,
        y_test,
        params: currentP,
        layers,
        featureMap,
        entanglement,
        optimizer,
        learningRate,
        batchSize,
        noiseMode,
        shotCount,
        optimizerState: optimizerStateRef.current,
        numQubits
      });

      currentP = stepRes.newParams;
      optimizerStateRef.current = stepRes.optimizerState;

      setParams([...currentP]);
      setLossHistory(prev => [...prev, stepRes.trainLoss]);
      setTrainAccHistory(prev => [...prev, stepRes.trainAcc]);
      setTestAccHistory(prev => [...prev, stepRes.testAcc]);
      setEpochs(currentEpoch);
      setVqcRuntimeMs(Number(Math.max(0.4, performance.now() - tStep0).toFixed(1)));

      if (currentEpoch >= targetEpochs) {
        clearInterval(interval);
        setIsTraining(false);
        setVqcRuntimeMs(Number(Math.max(0.5, (performance.now() - tTrainStart) / Math.max(1, targetEpochs - epochs)).toFixed(1)));

        // Update final test evaluation metrics
        const y_pred = [];
        const y_scores = [];
        const noise = noiseMode === 'depolarizing' ? 0.05 : 0;
        for (let i = 0; i < X_test.length; i++) {
          const pred = predictQuantumModelPoint(X_test[i], {
            modelFamily: 'vqc',
            featureMap,
            numQubits,
            noise,
            params: currentP,
            layers,
            entanglement,
          });
          y_scores.push(pred.prob);
          y_pred.push(pred.predClass);
        }
        setEvalMetrics(computeClassificationMetrics(y_test, y_pred, y_scores));
        const finalTrain = stepRes.trainAcc;
        const finalTest = stepRes.testAcc;
        const avgRt = Number(Math.max(0.5, (performance.now() - tTrainStart) / Math.max(1, targetEpochs - epochs)).toFixed(1));
        const id = runIdRef.current++;
        setRunHistory((prev) => [{
          id,
          model: `VQC (${layers}L · ${optimizer})`,
          dataset: datasetType,
          qubits: numQubits,
          trainAcc: finalTrain,
          testAcc: finalTest,
          loss: stepRes.trainLoss,
          runtimeMs: avgRt,
          mode: backendLive ? 'FastAPI / JS' : 'Browser Statevector',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        }, ...prev.slice(0, 29)]);
      }
    }, 120);
  };

  // Render 2D Decision Boundary Canvas using the SINGLE shared post-training prediction pipeline
  // Canonical color/class mapping (matches scatter dots AND metrics):
  //   predClass === 1 (score >= 0, prob >= 0.5) => Orange (#f59e0b)
  //   predClass === 0 (score <  0, prob <  0.5) => Cyan/Blue (#00E5FF)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || activeTab !== 'vqc') return;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;

    ctx.clearRect(0, 0, width, height);

    const gridSize = 35;
    const cellW = width / gridSize;
    const cellH = height / gridSize;
    const noiseLevel = noiseMode === 'depolarizing' ? 0.05 : 0;

    // Guard against rendering a stale kernelModel from a previous featureMap/model/qubit/hyperparameter run
    const isKernelMode = modelFamily === 'pqk' || modelFamily === 'qsvc';
    const kernelIsFresh = !isKernelMode || (
      kernelModel &&
      kernelModel.mode === modelFamily &&
      kernelModel.featureMap === featureMap &&
      kernelModel.numQubits === numQubits &&
      kernelModel.gamma === kernelGamma &&
      kernelModel.lambdaReg === kernelLambda &&
      kernelModel.noise === noiseLevel &&
      Array.isArray(kernelModel.alpha) &&
      kernelModel.alpha.length > 0
    );

    if (isKernelMode && !kernelIsFresh) {
      return;
    }

    // Derive plot coordinate bounds directly from dataset.X so dots and contour grid ALWAYS share axes
    let x0Min = -1, x0Max = 1, x1Min = -1, x1Max = 1;
    if (dataset && Array.isArray(dataset.X) && dataset.X.length > 0) {
      let lo0 = Infinity, hi0 = -Infinity, lo1 = Infinity, hi1 = -Infinity;
      for (const row of dataset.X) {
        const v0 = Number(row?.[0] ?? 0);
        const v1 = Number(row?.[1] ?? 0);
        if (Number.isFinite(v0)) { if (v0 < lo0) lo0 = v0; if (v0 > hi0) hi0 = v0; }
        if (Number.isFinite(v1)) { if (v1 < lo1) lo1 = v1; if (v1 > hi1) hi1 = v1; }
      }
      if (Number.isFinite(lo0) && Number.isFinite(hi0) && hi0 > lo0) {
        const outsideSym = lo0 < -1.01 || hi0 > 1.01 || lo1 < -1.01 || hi1 > 1.01;
        if (outsideSym) {
          const pad0 = (hi0 - lo0) * 0.12 || 0.2;
          const pad1 = (hi1 - lo1) * 0.12 || 0.2;
          x0Min = lo0 - pad0; x0Max = hi0 + pad0;
          x1Min = lo1 - pad1; x1Max = hi1 + pad1;
        }
      }
    }
    const span0 = Math.max(1e-6, x0Max - x0Min);
    const span1 = Math.max(1e-6, x1Max - x1Min);

    // Fix extra dimensions q >= 2 to the training mean (never arbitrary 0 if data is shifted)
    const refX = (isKernelMode && kernelModel?.X_train?.length) ? kernelModel.X_train : (dataset?.X || []);
    const baseVec = Array.from({ length: numQubits }, (_, q) => {
      if (q < 2 || refX.length === 0) return 0;
      let sum = 0;
      for (let r = 0; r < refX.length; r++) sum += Number(refX[r]?.[q] ?? 0);
      return sum / refX.length;
    });

    const modelCfg = {
      modelFamily,
      featureMap,
      numQubits,
      noise: noiseLevel,
      params,
      layers,
      entanglement,
      kernelModel,
    };

    for (let i = 0; i < gridSize; i++) {
      const x0 = x0Min + ((i + 0.5) / gridSize) * span0;
      for (let j = 0; j < gridSize; j++) {
        // Canvas Y increases downward, so row j=0 is y_max (top) and row j=gridSize-1 is y_min (bottom)
        const x1 = x1Max - ((j + 0.5) / gridSize) * span1;
        const gridPt = projectScaled2DPoint(x0, x1, dataset, baseVec);

        const { score, predClass } = predictQuantumModelPoint(gridPt, modelCfg);
        const alpha = Math.min(0.48, Math.abs(score) * 0.5 + 0.06);
        ctx.fillStyle = predClass === 1
          ? `rgba(245, 158, 11, ${alpha})`
          : `rgba(0, 229, 255, ${alpha})`;
        ctx.fillRect(i * cellW, j * cellH, cellW + 0.8, cellH + 0.8);
      }
    }

    if (dataset && Array.isArray(dataset.X)) {
      dataset.X.forEach((row, idx) => {
        const x0 = Number(row?.[0] ?? 0);
        const x1 = Number(row?.[1] ?? 0);
        const px = Math.max(5, Math.min(width - 5, ((x0 - x0Min) / span0) * width));
        const py = Math.max(5, Math.min(height - 5, ((x1Max - x1) / span1) * height));
        const label = dataset.y ? (dataset.y[idx] >= 0.5 ? 1 : 0) : 0;

        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, 2 * Math.PI);
        ctx.fillStyle = label === 1 ? '#f59e0b' : '#00E5FF';
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      });
    }
  }, [dataset, params, layers, modelFamily, featureMap, entanglement, noiseMode, activeTab, kernelModel, numQubits, kernelGamma, kernelLambda]);

  const handleOpenInComposer = () => {
    const qasm = exportQmlCircuitToQasm(featureMap, layers, params);
    try {
      const circuitObj = qasmToCircuit(qasm);
      useCircuitStore.getState().loadCircuit(circuitObj);
      navigate('/composer');
    } catch {
      navigate('/composer');
    }
  };

  const presets = [
    {
      id: 'google-pqk',
      name: 'Google Projected Quantum Kernel (Nature 2021)',
      config: { datasetType: 'moons', featureMap: 'zz', modelFamily: 'pqk', layers: 2, entanglement: 'linear' }
    },
    {
      id: 'moons-vqc',
      name: 'Entangled Moons VQC (Adam Optimizer)',
      config: { datasetType: 'moons', featureMap: 'zz', modelFamily: 'vqc', layers: 2, entanglement: 'linear' }
    },
    {
      id: 'barren-depth5',
      name: 'Barren Plateau Diagnostic (Depth 5)',
      config: { datasetType: 'linear', featureMap: 'angle', modelFamily: 'vqc', layers: 5, entanglement: 'full' }
    }
  ];

  const handleSelectPreset = (p) => {
    setActivePresetId(p.id);
    setDatasetType(p.config.datasetType);
    setFeatureMap(p.config.featureMap);
    setModelFamily(p.config.modelFamily);
    setLayers(p.config.layers);
    setEntanglement(p.config.entanglement);
  };

  const checklistSteps = [
    {
      id: 'step1',
      title: 'Configure Feature Map & Kernel Model',
      desc: 'Select Google Projected Quantum Kernel (PQK), VQC, or PennyLane Quanvolution.',
      pass: layers >= 2 || modelFamily === 'pqk' || activeTab === 'quanvolution',
      hint: 'Select Google PQK or explore PennyLane tabs.'
    },
    {
      id: 'step2',
      title: 'Execute QML Optimization or Upload CSV',
      desc: 'Run variational training, project arbitrary CSV via PCA, or apply Quanvolution filter.',
      pass: epochs > 0 || modelFamily === 'pqk' || datasetType === 'custom' || activeTab !== 'vqc',
      hint: 'Click "Start Training"or switch to Quanvolution.'
    },
    {
      id: 'step3',
      title: 'Benchmark Classical Baseline',
      desc: 'Evaluate quantum vs classical RBF-SVM accuracy or inspect QNG convergence speedup.',
      pass: classicalResults !== null,
      hint: 'Train model or evaluate kernel matrix.'
    }
  ];

  const currentTrainAcc = trainAccHistory.length > 0 ? trainAccHistory[trainAccHistory.length - 1] : 0;
  const currentTestAcc = testAccHistory.length > 0 ? testAccHistory[testAccHistory.length - 1] : 0;
  const currentLoss = lossHistory.length > 0 ? lossHistory[lossHistory.length - 1] : 0.693;
  const generalizationGap = Math.abs(currentTrainAcc - currentTestAcc).toFixed(1);

  // Toggle or paint a pixel in Quanvolution custom draw
  const handleTogglePixel = (r, c, isDrag = false) => {
    setQuanvImage(prev => {
      const next = prev.map(row => [...row]);
      next[r][c] = isDrag ? 0.95 : (next[r][c] > 0.5 ? 0 : 0.95);
      return next;
    });
  };

  const handleSelectQuanvPreset = (key) => {
    setQuanvPreset(key);
    const data = QUANVOLUTION_IMAGE_PRESETS[key]?.data;
    if (data) {
      setQuanvImage(data.map(row => [...row]));
    }
  };

  const activeSuite = (() => {
    if (activeTab === 'qiskit_ml') {
      if (['kernel', 'pegasos07', 'qkt08'].includes(qiskitSubMode)) return 'kernels';
      if (['qgan04', 'torch05'].includes(qiskitSubMode)) return 'generative';
      if (['qcnn11', 'autoencoder'].includes(qiskitSubMode)) return 'architectures';
      if (['ckpt09', 'ed10', 'qbi13'].includes(qiskitSubMode)) return 'diagnostics';
      return 'classifiers';
    }
    if (activeTab === 'tc_qml') return 'tc_qml';
    if (activeTab === 'btech') return 'btech';
    if (['mtech', 'phd', 'tfq_suite', 'quanvolution', 'frqi', 'adversarial', 'ensemble', 'gradients', 'tfq-qcl'].includes(activeTab)) {
      return 'advanced';
    }
    return 'classifiers';
  })();

  const handleSelectSuite = (suiteId) => {
    if (suiteId === 'classifiers') {
      setActiveTab('vqc');
    } else if (suiteId === 'kernels') {
      setActiveTab('qiskit_ml');
      setQiskitSubMode('kernel');
    } else if (suiteId === 'generative') {
      setActiveTab('qiskit_ml');
      setQiskitSubMode('qgan04');
    } else if (suiteId === 'architectures') {
      setActiveTab('qiskit_ml');
      setQiskitSubMode('qcnn11');
    } else if (suiteId === 'diagnostics') {
      setActiveTab('qiskit_ml');
      setQiskitSubMode('ckpt09');
    } else if (suiteId === 'tc_qml') {
      setActiveTab('tc_qml');
    } else if (suiteId === 'btech') {
      setActiveTab('btech');
    } else if (suiteId === 'advanced') {
      if (!['mtech', 'phd', 'tfq_suite', 'quanvolution', 'frqi', 'adversarial', 'ensemble', 'gradients', 'tfq-qcl'].includes(activeTab)) {
        setActiveTab('mtech');
      }
    }
  };

  const handleResetVqc = () => {
    const freshP = Array.from({ length: layers * numQubits * 2 }, () => (Math.random() - 0.5) * 1.5);
    setParams(freshP);
    setEpochs(0);
    optimizerStateRef.current = null;
    setVqcRuntimeMs(null);
    if (dataset?.X?.length) {
      const { X_train: X_tr, y_train: y_tr, X_test: X_te, y_test: y_te } = getDatasetSplits(dataset, splitOption);
      const noise = noiseMode === 'depolarizing' ? 0.05 : 0;
      if (modelFamily === 'pqk' || modelFamily === 'qsvc') {
        const kRes = evaluateQuantumKernelClassifier(X_tr, y_tr, X_te, y_te, featureMap, modelFamily, 1.4, noise, 0.05, numQubits);
        setKernelModel(kRes);
        setLossHistory([kRes.trainLoss]);
        setTrainAccHistory([kRes.trainAcc]);
        setTestAccHistory([kRes.testAcc]);
        setEpochs(1);
      } else {
        const initTrain = evaluateVqcLossAndAcc(X_tr, y_tr, freshP, layers, featureMap, entanglement, noise, numQubits);
        const initTest = evaluateVqcLossAndAcc(X_te, y_te, freshP, layers, featureMap, entanglement, noise, numQubits);
        setLossHistory([initTrain.loss]);
        setTrainAccHistory([initTrain.accuracy]);
        setTestAccHistory([initTest.accuracy]);
      }
    }
  };

  const handleCompareBaseline = () => {
    if (!dataset?.X?.length) return;
    const { X_train: X_tr, y_train: y_tr, X_test: X_te, y_test: y_te } = getDatasetSplits(dataset, splitOption);
    const clResults = trainClassicalBaselines(X_tr, y_tr, X_te, y_te, numQubits);
    setClassicalResults(clResults);
    setInspectorTab('metrics');
  };

  const handleExportCsvResults = () => {
    const rows = ['epoch,loss,train_acc,test_acc'];
    const n = Math.max(lossHistory.length, trainAccHistory.length);
    for (let i = 0; i < n; i++) {
      rows.push(`${i + 1},${lossHistory[i] ?? ''},${trainAccHistory[i] ?? ''},${testAccHistory[i] ?? ''}`);
    }
    triggerQmlDownload(`qml_${datasetType}_${modelFamily}.csv`, rows.join('\n'), 'text/csv;charset=utf-8');
  };

  const handleExportJsonResults = () => {
    triggerQmlDownload(
      `qml_${datasetType}_${modelFamily}_results.json`,
      JSON.stringify({
        modelFamily,
        datasetType,
        numQubits,
        featureMap,
        layers,
        entanglement,
        optimizer,
        learningRate,
        shotCount,
        trainAcc: currentTrainAcc,
        testAcc: currentTestAcc,
        loss: currentLoss,
        classicalResults,
        params,
        runHistory,
      }, null, 2),
      'application/json'
    );
  };

  return (
    <div className="qml-ide-root">
      <LabHeader
        domain="Quantum Machine Learning"
        title="QML Workbench"
        status="READY"
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen(!drawerOpen)}
        onOpenComposer={handleOpenInComposer}
        extraActions={
          <div style={{ display: 'flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="qml-ide-btn"
              onClick={() => setCatalogModalOpen(true)}
              title="Browse PennyLane QML Benchmarks, Fashion-MNIST, CIFAR-10, UCI & OpenML"
            >
              Datasets
            </button>
            <button
              type="button"
              className="qml-ide-btn"
              onClick={handleOpenInNotebook}
              title="Export trained model to an interactive Jupyter Notebook"
            >
              Notebook
            </button>
            <button
              type="button"
              className="qml-ide-btn"
              onClick={() => setExportModalOpen(true)}
              title="Export weights, Python scripts, and REST API snippets"
            >
              Export
            </button>
          </div>
        }
      />

      {/* Horizontal Two-Line Track Switcher Bar (mirrors /labs/chemistry) */}
      <div className="qml-ide-suitebar">
        {QML_SUITE_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`qml-ide-suitetab ${activeSuite === t.id ? 'active' : ''}`}
            onClick={() => handleSelectSuite(t.id)}
          >
            <span className="qml-ide-suitetab-title">{t.title}</span>
            <span className="qml-ide-suitetab-sub">{t.sub}</span>
          </button>
        ))}
      </div>

      {/* Compact Action Toolbar Row */}
      <div className="qml-ide-toolbar">
        <div className="qml-ide-tb-group">
          <button
            type="button"
            className="qml-ide-btn primary"
            disabled={isTraining}
            onClick={() => {
              if (activeTab !== 'vqc') setActiveTab('vqc');
              else handleTrain();
            }}
          >
            {activeTab === 'vqc'
              ? isTraining
                ? 'Training…'
                : modelFamily === 'vqc'
                  ? 'Run Training'
                  : 'Run Kernel'
              : 'Core VQC Trainer'}
          </button>
          <button type="button" className="qml-ide-btn" onClick={handleResetVqc}>
            Reset
          </button>
          <button type="button" className="qml-ide-btn" onClick={handleCompareBaseline}>
            Compare Baseline
          </button>
          <span className="qml-ide-tb-sep" />
          <button
            type="button"
            className="qml-ide-btn"
            onClick={() => setUniversalDrawerOpen(true)}
            title="Upload CSV, .npz, .png, or 30+ dataset formats"
          >
            Upload CSV / .npz
          </button>
          <button type="button" className="qml-ide-btn" onClick={() => setCatalogModalOpen(true)}>
            6 Sources
          </button>
          <span className={`qml-ide-pill ${backendLive ? 'live' : 'fallback'}`}>
            {backendLive ? 'FASTAPI LIVE' : 'OFFLINE FALLBACK'}
          </span>
        </div>

        <div className="qml-ide-tb-group">
          <button
            type="button"
            className="qml-ide-btn xs"
            onClick={() => triggerQmlDownload(`qml_${featureMap}_${numQubits}q.qasm`, exportQmlCircuitToQasm(featureMap, layers, params))}
          >
            QASM
          </button>
          <button type="button" className="qml-ide-btn xs" onClick={handleExportCsvResults}>
            CSV
          </button>
          <button type="button" className="qml-ide-btn xs" onClick={handleExportJsonResults}>
            JSON
          </button>
        </div>
      </div>

      {/* Sub-navigation strip for Classifiers & VQC group */}
      {activeSuite === 'classifiers' && (
        <div className="qml-ide-substrip">
          <span style={{ fontSize: '9.5px', fontWeight: 700, color: '#64748b', letterSpacing: '0.4px', marginRight: '4px' }}>CLASSIFIERS</span>
          <button type="button" className={`qml-ide-btn xs ${activeTab === 'vqc' ? 'active' : ''}`} onClick={() => setActiveTab('vqc')}>
            Core VQC &amp; PQK (3-Pane IDE)
          </button>
          <button type="button" className={`qml-ide-btn xs ${activeTab === 'qiskit_ml' && qiskitSubMode === 'real02a' ? 'active' : ''}`} onClick={() => { setActiveTab('qiskit_ml'); setQiskitSubMode('real02a'); }}>
            02a. Real Dataset Benchmark
          </button>
          <button type="button" className={`qml-ide-btn xs ${activeTab === 'qiskit_ml' && qiskitSubMode === 'vqr' ? 'active' : ''}`} onClick={() => { setActiveTab('qiskit_ml'); setQiskitSubMode('vqr'); }}>
            02. QNN &amp; VQR
          </button>
          <button type="button" className={`qml-ide-btn xs ${activeTab === 'qiskit_ml' && qiskitSubMode === 'vqc' ? 'active' : ''}`} onClick={() => { setActiveTab('qiskit_ml'); setQiskitSubMode('vqc'); }}>
            04. Iris VQC
          </button>
          <button type="button" className={`qml-ide-btn xs ${activeTab === 'variational' ? 'active' : ''}`} onClick={() => setActiveTab('variational')}>
            PennyLane OvA / Iris / Parity
          </button>
          <button type="button" className={`qml-ide-btn xs ${activeTab === 'honest_compare' ? 'active' : ''}`} onClick={() => setActiveTab('honest_compare')}>
            Honest Compare (CSV)
          </button>
          <button type="button" className={`qml-ide-btn xs ${activeTab === 'syllabus_5' ? 'active' : ''}`} onClick={() => setActiveTab('syllabus_5')}>
            Syllabus Labs (5)
          </button>
        </div>
      )}

      {/* Sub-navigation strip for Advanced & Research group */}
      {activeSuite === 'advanced' && (
        <div className="qml-ide-substrip">
          <span style={{ fontSize: '9.5px', fontWeight: 700, color: '#64748b', letterSpacing: '0.4px', marginRight: '4px' }}>TRACKS</span>
          {[
            ['mtech', 'M.Tech (10 Labs)'],
            ['phd', 'PhD Frontiers (10 Labs)'],
            ['tfq_suite', 'TFQ Suite (9 Labs)'],
            ['quanvolution', 'Quanvolution QCNN'],
            ['frqi', 'Low-Depth FRQI / MCRQI'],
            ['adversarial', 'Adversarial QML'],
            ['ensemble', 'Multi-QPU Ensemble'],
            ['gradients', 'Gradients & QNG'],
            ['tfq-qcl', 'TFQ · QCL & Photonic'],
          ].map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              className={`qml-ide-btn xs ${activeTab === id ? 'active' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              {lbl}
            </button>
          ))}
        </div>
      )}

      {/* Global Active Uploaded Artifact Banner */}
      <div style={{ padding: '6px 12px 0' }}>
        <ActiveArtifactBanner
          onOpenUploader={() => setUniversalDrawerOpen(true)}
          onClear={() => {
            clearArtifact();
            setLoadedExternalDataset(null);
          }}
        />
      </div>

      {/* ── PRIMARY 3-PANE SCIENTIFIC IDE FOR CORE VQC / PQK / QSVC ── */}
      {activeTab === 'vqc' ? (
        <div className="qml-ide-shell">
          {/* Left Dock: Dataset, Feature Map, Optimizer & Display Controls */}
          <aside className="qml-ide-dock left">
            <div className="qml-ide-section">
              <div className="qml-ide-section-hd">
                <span>Dataset</span>
                <span className="qml-ide-mono" style={{ color: '#2563eb' }}>{numQubits}Q</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                <div>
                  <label className="qml-ide-field-label">Target Dataset</label>
                  <select className="qml-ide-select" value={datasetType} onChange={(e) => setDatasetType(e.target.value)}>
                    <option value="moons">Two Interleaving Moons</option>
                    <option value="circles">Concentric Circles</option>
                    <option value="linear">Linearly Separable</option>
                    <option value="fraud">Credit Card Fraud</option>
                    <option value="credit">Credit Risk / Loan Default</option>
                    <option value="cancer">Wisconsin Breast Cancer</option>
                    <option value="molecular">ChEMBL Bioactivity (QSAR)</option>
                    <option value="quantum-blobs">Entangled XOR Blobs</option>
                    {datasetType === 'custom' && <option value="custom">Custom CSV (Mapped)</option>}
                    {datasetType === 'external' && (
                      <option value="external">{customDatasetLabel || loadedExternalDataset?.title || 'Custom Uploaded Dataset'}</option>
                    )}
                  </select>
                </div>

                <div className="qml-ide-slider-row">
                  <span>Qubits</span>
                  <input type="range" min="2" max="16" className="qml-ide-slider" value={numQubits} onChange={(e) => setNumQubits(Number(e.target.value))} />
                  <span>{numQubits}Q</span>
                </div>

                <div>
                  <label className="qml-ide-field-label">Feature Reduction</label>
                  <select className="qml-ide-select" value={reductionMethod} onChange={(e) => setReductionMethod(e.target.value)}>
                    <option value="auto">Auto (PCA / Variance)</option>
                    <option value="autoencoder">Neural Bottleneck</option>
                    <option value="pca">PCA Projection</option>
                    <option value="top_variance">Top Variance</option>
                  </select>
                </div>

                <div>
                  <label className="qml-ide-field-label">Scaler</label>
                  <select className="qml-ide-select" value={scalerType} onChange={(e) => setScalerType(e.target.value)}>
                    <option value="minmax_sym">MinMax [-1, 1]</option>
                    <option value="minmax_unit">MinMax [0, 1]</option>
                    <option value="standard">StandardScaler</option>
                    <option value="angle">Angle [0, 2π]</option>
                    <option value="l2">L2 Norm (Amplitude)</option>
                  </select>
                </div>

                <div>
                  <label className="qml-ide-field-label">Split Strategy</label>
                  <select className="qml-ide-select" value={splitOption} onChange={(e) => setSplitOption(e.target.value)}>
                    <option value="70_15_15">70 / 15 / 15 Split</option>
                    <option value="80_20">80 / 20 Split</option>
                    <option value="60_20_20">60 / 20 / 20 Split</option>
                    <option value="5_fold">5-Fold CV</option>
                    <option value="10_fold">10-Fold CV</option>
                  </select>
                </div>

                <input type="file" ref={fileInputRef} accept=".csv" style={{ display: 'none' }} onChange={handleFileUpload} />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                  <button type="button" className="qml-ide-btn xs" style={{ justifyContent: 'center' }} onClick={() => fileInputRef.current?.click()}>
                    {csvUploadSuccess ? 'CSV Loaded' : 'CSV Schema'}
                  </button>
                  <button type="button" className="qml-ide-btn xs" style={{ justifyContent: 'center' }} onClick={() => setUniversalDrawerOpen(true)}>
                    30+ Formats
                  </button>
                </div>
              </div>
            </div>

            <div className="qml-ide-section">
              <div className="qml-ide-section-hd"><span>Feature Map &amp; Ansatz</span></div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '3px' }}>
                  {[['pqk', 'PQK'], ['vqc', 'VQC'], ['qsvc', 'QSVC']].map(([id, lbl]) => (
                    <button key={id} type="button" className={`qml-ide-btn xs ${modelFamily === id ? 'active' : ''}`} style={{ justifyContent: 'center' }} onClick={() => setModelFamily(id)}>
                      {lbl}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="qml-ide-field-label">Feature Map</label>
                  <select className="qml-ide-select" value={featureMap} onChange={(e) => setFeatureMap(e.target.value)}>
                    <option value="zz">ZZFeatureMap (Entangled)</option>
                    <option value="angle">Angle Encoding (Ry)</option>
                    <option value="amplitude">Amplitude Encoding</option>
                    <option value="basis">Basis Encoding</option>
                  </select>
                </div>

                {(modelFamily === 'pqk' || modelFamily === 'qsvc') && (
                  <>
                    <div className="qml-ide-slider-row">
                      <span>Kernel γ</span>
                      <input type="range" min="0.2" max="4.0" step="0.1" className="qml-ide-slider" value={kernelGamma} onChange={(e) => setKernelGamma(Number(e.target.value))} />
                      <span>{kernelGamma.toFixed(1)}</span>
                    </div>
                    <div className="qml-ide-slider-row">
                      <span>Reg. λ</span>
                      <input type="range" min="0.01" max="0.50" step="0.01" className="qml-ide-slider" value={kernelLambda} onChange={(e) => setKernelLambda(Number(e.target.value))} />
                      <span>{kernelLambda.toFixed(2)}</span>
                    </div>
                  </>
                )}

                <div className="qml-ide-slider-row">
                  <span>Layers</span>
                  <input type="range" min="1" max="5" className="qml-ide-slider" value={layers} onChange={(e) => setLayers(Number(e.target.value))} />
                  <span>{layers}L</span>
                </div>

                <div>
                  <label className="qml-ide-field-label">Entanglement</label>
                  <select className="qml-ide-select" value={entanglement} onChange={(e) => setEntanglement(e.target.value)}>
                    <option value="linear">Linear (i → i+1)</option>
                    <option value="full">Full (All-to-All)</option>
                    <option value="circular">Circular</option>
                  </select>
                </div>

                <div>
                  <label className="qml-ide-field-label">Noise Channel</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px' }}>
                    <button type="button" className={`qml-ide-btn xs ${noiseMode === 'ideal' ? 'active' : ''}`} style={{ justifyContent: 'center' }} onClick={() => setNoiseMode('ideal')}>
                      Ideal
                    </button>
                    <button type="button" className={`qml-ide-btn xs ${noiseMode === 'depolarizing' ? 'active' : ''}`} style={{ justifyContent: 'center' }} onClick={() => setNoiseMode('depolarizing')}>
                      Depol. 5%
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="qml-ide-section">
              <div className="qml-ide-section-hd"><span>Optimizer &amp; Hyperparameters</span></div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                <div>
                  <label className="qml-ide-field-label">Optimizer</label>
                  <select className="qml-ide-select" value={optimizer} onChange={(e) => setOptimizer(e.target.value)}>
                    <option value="Adam">Adam (lr={learningRate})</option>
                    <option value="SGD">SGD</option>
                    <option value="COBYLA">COBYLA</option>
                    <option value="L-BFGS-B">L-BFGS-B</option>
                    <option value="QNG">QNG (Natural Grad)</option>
                  </select>
                </div>
                <div className="qml-ide-slider-row">
                  <span>Epochs</span>
                  <input type="range" min="5" max="50" step="5" className="qml-ide-slider" value={trainEpochs} onChange={(e) => setTrainEpochs(Number(e.target.value))} />
                  <span>{trainEpochs}</span>
                </div>
                <div className="qml-ide-slider-row">
                  <span>LR</span>
                  <input type="range" min="0.01" max="0.2" step="0.01" className="qml-ide-slider" value={learningRate} onChange={(e) => setLearningRate(Number(e.target.value))} />
                  <span>{learningRate.toFixed(2)}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px' }}>
                  <div>
                    <label className="qml-ide-field-label">Batch</label>
                    <select className="qml-ide-select" value={batchSize} onChange={(e) => setBatchSize(Number(e.target.value))}>
                      <option value={8}>8</option>
                      <option value={16}>16</option>
                      <option value={32}>32</option>
                      <option value={60}>Full</option>
                    </select>
                  </div>
                  <div>
                    <label className="qml-ide-field-label">Shots</label>
                    <select className="qml-ide-select" value={shotCount} onChange={(e) => setShotCount(e.target.value === 'analytic' ? 'analytic' : Number(e.target.value))}>
                      <option value="analytic">Exact</option>
                      <option value={1024}>1024</option>
                      <option value={4096}>4096</option>
                      <option value={8192}>8192</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <div className="qml-ide-section" style={{ borderBottom: 'none' }}>
              <div className="qml-ide-section-hd"><span>Display Options</span></div>
              <label className="qml-ide-checkrow">
                <input type="checkbox" checked={showContourGrid} onChange={(e) => setShowContourGrid(e.target.checked)} />
                <span>Show Legend &amp; Grid Frame</span>
              </label>
              <label className="qml-ide-checkrow">
                <input type="checkbox" checked={showGuide} onChange={(e) => setShowGuide(e.target.checked)} />
                <span>Show Physics Guide</span>
              </label>
              <div style={{ marginTop: '8px', padding: '7px 8px', borderRadius: '4px', background: computeCostEstimate.requiresGpu ? '#fffbeb' : '#eff6ff', border: `1px solid ${computeCostEstimate.requiresGpu ? '#fde68a' : '#bfdbfe'}`, fontSize: '10px', color: '#334155', lineHeight: 1.4 }} className="qml-ide-mono">
                <div><strong>{computeCostEstimate.recommendedHardware}</strong> · 2^{numQubits} states</div>
                <div>Diff: {computeCostEstimate.gradientMethod === 'adjoint' ? 'Adjoint' : 'Param-Shift'} · ~{computeCostEstimate.estimatedTimeSec ?? '0.1'}s</div>
              </div>
            </div>
          </aside>

          {/* Center Pane: Large Decision Boundary Stage + Tabbed Output Strip */}
          <main className="qml-ide-center">
            <div className="qml-ide-viewport-bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '11px' }}>
                <strong style={{ color: '#0f172a' }}>2D Decision Boundary Contour</strong>
                <span className="qml-ide-pill info qml-ide-mono">
                  {modelFamily.toUpperCase()} · {datasetType === 'external' ? (customDatasetLabel || 'CUSTOM').toUpperCase() : datasetType.toUpperCase()} · {featureMap.toUpperCase()}
                </span>
                {runNotice && <span className="qml-ide-pill live qml-ide-mono">{runNotice}</span>}
                {noiseMode === 'depolarizing' && <span className="qml-ide-pill fallback">Depolarizing Noise 5%</span>}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <button type="button" className="qml-ide-btn xs" onClick={() => setCanvasZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}>Zoom −</button>
                <span className="qml-ide-mono" style={{ fontSize: '10px', color: '#475569', width: '36px', textAlign: 'center' }}>{canvasZoom.toFixed(1)}x</span>
                <button type="button" className="qml-ide-btn xs" onClick={() => setCanvasZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}>+</button>
                <button type="button" className="qml-ide-btn xs" onClick={() => setCanvasZoom(1.0)}>Reset</button>
              </div>
            </div>

            {showGuide && (
              <div style={{ padding: '7px 14px', background: '#eff6ff', borderBottom: '1px solid #bfdbfe', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px', fontSize: '10.5px', color: '#1e3a8a' }}>
                <div><strong>1. Inputs:</strong> Select dataset or upload CSV/NPZ, configure qubits, feature map, ansatz &amp; shots.</div>
                <div><strong>2. Execution:</strong> VQC optimizes rotation weights; PQK/QSVC evaluate Gram kernel similarities.</div>
                <div><strong>3. Diagnostics:</strong> Inspect Loss/Accuracy curves, ROC/Confusion matrix, Circuit, QFI &amp; Inference below.</div>
              </div>
            )}

            <div className="qml-ide-viewport-stage">
              <div className="qml-ide-canvas-frame" style={{ borderColor: showContourGrid ? '#cbd5e1' : 'transparent' }}>
                <canvas
                  ref={canvasRef}
                  width={420}
                  height={280}
                  style={{
                    borderRadius: '4px',
                    transform: `scale(${canvasZoom})`,
                    transformOrigin: 'center center',
                    transition: 'transform 0.15s ease',
                    maxWidth: '100%',
                    display: 'block',
                  }}
                />
              </div>
              {showContourGrid && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '10.5px', color: '#475569' }} className="qml-ide-mono">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#00E5FF', border: '1px solid #0f172a' }} /> Class 0 Region
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#f59e0b', border: '1px solid #0f172a' }} /> Class 1 Region
                  </span>
                  <span>Epoch {epochs}</span>
                  <span>Train {currentTrainAcc}% / Test {currentTestAcc}%</span>
                  {numQubits > 2 && !dataset?.hasHarmonicExpansion && (
                    <span style={{ color: '#b45309' }}>2D slice (dims 3–{numQubits} at mean)</span>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Tabbed Output Strip */}
            <div className="qml-ide-tabs">
              {[
                ['loss', 'Loss & Accuracy'],
                ['eval', 'Confusion / ROC'],
                ['circuit', 'Circuit Diagram'],
                ['gradient', 'Gradient / QFI'],
                ['inference', 'Inference'],
                ['history', `Run History (${runHistory.length})`],
              ].map(([id, lbl]) => (
                <button key={id} type="button" className={`qml-ide-tab ${outputTab === id ? 'active' : ''}`} onClick={() => setOutputTab(id)}>
                  {lbl}
                </button>
              ))}
            </div>

            <div className="qml-ide-output-body">
              {outputTab === 'loss' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 1fr) minmax(260px, 1fr)', gap: '12px' }}>
                  {/* Loss Trajectory SVG with numeric ticks & gridlines */}
                  <div style={{ background: '#ffffff', border: '1px solid #d8e0ea', borderRadius: '6px', padding: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', fontSize: '11px' }}>
                      <strong style={{ color: '#0f172a' }}>
                        {modelFamily === 'vqc' ? `Training Loss (${optimizer})` : `${modelFamily.toUpperCase()} Dual Loss (γ=${kernelGamma.toFixed(1)}, λ=${kernelLambda.toFixed(2)})`}
                      </strong>
                      <span className="qml-ide-mono" style={{ color: '#b45309', fontWeight: 600 }}>{Number(currentLoss).toFixed(4)}</span>
                    </div>
                    <svg viewBox="0 0 420 165" style={{ width: '100%', height: '160px', display: 'block' }}>
                      {(() => {
                        const padL = 44, padR = 14, padT = 12, padB = 26;
                        const pw = 420 - padL - padR, ph = 165 - padT - padB;
                        const vals = lossHistory.length ? lossHistory.map(Number) : [0.69];
                        const maxY = Math.max(0.8, ...vals) * 1.08;
                        const minY = 0;
                        const gx = (i) => padL + (vals.length <= 1 ? pw / 2 : (i / (vals.length - 1)) * pw);
                        const gy = (v) => padT + ((maxY - v) / Math.max(1e-5, maxY - minY)) * ph;
                        const d = vals.map((v, i) => `${i === 0 ? 'M' : 'L'} ${gx(i).toFixed(1)} ${gy(v).toFixed(1)}`).join(' ');
                        return (
                          <>
                            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                              const yv = minY + (maxY - minY) * t;
                              return (
                                <g key={t}>
                                  <line x1={padL} y1={gy(yv)} x2={padL + pw} y2={gy(yv)} stroke="#e2e8f0" strokeWidth="1" />
                                  <text x={padL - 6} y={gy(yv) + 3} textAnchor="end" fontSize="9" fill="#64748b" fontFamily="JetBrains Mono, monospace">{yv.toFixed(2)}</text>
                                </g>
                              );
                            })}
                            <line x1={padL} y1={padT} x2={padL} y2={padT + ph} stroke="#94a3b8" />
                            <line x1={padL} y1={padT + ph} x2={padL + pw} y2={padT + ph} stroke="#94a3b8" />
                            {vals.length > 1 && <path d={d} fill="none" stroke="#d97706" strokeWidth="2.2" />}
                            {vals.map((v, i) => (
                              <circle key={i} cx={gx(i)} cy={gy(v)} r="3" fill="#d97706" stroke="#ffffff" strokeWidth="1">
                                <title>{`Epoch ${i + 1}: Loss ${v.toFixed(4)}`}</title>
                              </circle>
                            ))}
                            <text x={padL} y={padT + ph + 14} fontSize="8.5" fill="#64748b" fontFamily="JetBrains Mono, monospace">1</text>
                            <text x={padL + pw / 2} y={padT + ph + 20} fontSize="9" fill="#475569" textAnchor="middle">
                              {modelFamily === 'vqc' ? 'Epoch' : 'Train Split Step (30% → 100%)'}
                            </text>
                            <text x={padL + pw} y={padT + ph + 14} fontSize="8.5" fill="#64748b" textAnchor="end" fontFamily="JetBrains Mono, monospace">{vals.length}</text>
                          </>
                        );
                      })()}
                    </svg>
                  </div>

                  {/* Train vs Test Accuracy SVG */}
                  <div style={{ background: '#ffffff', border: '1px solid #d8e0ea', borderRadius: '6px', padding: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', fontSize: '11px' }}>
                      <strong style={{ color: '#0f172a' }}>Train vs. Test Accuracy (%)</strong>
                      <span className="qml-ide-mono" style={{ color: '#047857', fontWeight: 600 }}>Δ = {generalizationGap}%</span>
                    </div>
                    <svg viewBox="0 0 420 180" style={{ width: '100%', height: '176px', display: 'block', overflow: 'visible' }}>
                      {(() => {
                        const padL = 48, padR = 16, padT = 24, padB = 34;
                        const pw = 420 - padL - padR, ph = 180 - padT - padB;
                        const tr = trainAccHistory.length ? trainAccHistory.map(Number) : [50];
                        const te = testAccHistory.length ? testAccHistory.map(Number) : [50];
                        const n = Math.max(tr.length, te.length);
                        const gx = (i) => padL + (n <= 1 ? pw / 2 : (i / (n - 1)) * pw);
                        const gy = (v) => padT + ((100 - v) / 100) * ph;
                        const pTr = tr.map((v, i) => `${i === 0 ? 'M' : 'L'} ${gx(i).toFixed(1)} ${gy(v).toFixed(1)}`).join(' ');
                        const pTe = te.map((v, i) => `${i === 0 ? 'M' : 'L'} ${gx(i).toFixed(1)} ${gy(v).toFixed(1)}`).join(' ');
                        return (
                          <>
                            <rect x={padL + 6} y={7} width="12" height="2.5" fill="#2563eb" />
                            <text x={padL + 22} y={11} fontSize="8.5" fill="#334155">Train ({currentTrainAcc}%)</text>
                            <line x1={padL + 102} y1={8.5} x2={padL + 116} y2={8.5} stroke="#059669" strokeWidth="2" strokeDasharray="3 2" />
                            <text x={padL + 120} y={11} fontSize="8.5" fill="#334155">Test ({currentTestAcc}%)</text>
                            {[0, 25, 50, 75, 100].map((tick) => (
                              <g key={tick}>
                                <line x1={padL} y1={gy(tick)} x2={padL + pw} y2={gy(tick)} stroke="#e2e8f0" strokeWidth="1" />
                                <text x={padL - 8} y={gy(tick) + 3.5} textAnchor="end" fontSize="9" fill="#64748b" fontFamily="JetBrains Mono, monospace">{tick}%</text>
                              </g>
                            ))}
                            <line x1={padL} y1={padT} x2={padL} y2={padT + ph} stroke="#94a3b8" />
                            <line x1={padL} y1={padT + ph} x2={padL + pw} y2={padT + ph} stroke="#94a3b8" />
                            {tr.length > 1 && <path d={pTr} fill="none" stroke="#2563eb" strokeWidth="2.1" />}
                            {te.length > 1 && <path d={pTe} fill="none" stroke="#059669" strokeWidth="2.1" strokeDasharray="5 3" />}
                            {tr.map((v, i) => <circle key={`tr-${i}`} cx={gx(i)} cy={gy(v)} r="2.8" fill="#2563eb" />)}
                            {te.map((v, i) => <circle key={`te-${i}`} cx={gx(i)} cy={gy(v)} r="2.8" fill="#059669" />)}
                            <text x={padL} y={padT + ph + 15} fontSize="8.5" fill="#64748b" fontFamily="JetBrains Mono, monospace">1</text>
                            <text x={padL + pw / 2} y={padT + ph + 26} fontSize="9" fill="#475569" textAnchor="middle">
                              {modelFamily === 'vqc' ? 'Epoch' : 'Train Split Step (30% → 100%)'}
                            </text>
                            <text x={padL + pw} y={padT + ph + 15} fontSize="8.5" fill="#64748b" textAnchor="end" fontFamily="JetBrains Mono, monospace">{n}</text>
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                </div>
              )}

              {outputTab === 'eval' && <EvaluationMetricsCard metrics={evalMetrics} />}

              {outputTab === 'circuit' && (
                <QmlCircuitDiagram
                  numQubits={numQubits}
                  featureMap={featureMap}
                  layers={layers}
                  entanglement={entanglement}
                  modelFamily={modelFamily}
                  params={params}
                  dataset={dataset}
                  datasetLabel={datasetType === 'external' ? (customDatasetLabel || 'CUSTOM') : datasetType.toUpperCase()}
                  kernelGamma={kernelGamma}
                  kernelLambda={kernelLambda}
                  noiseMode={noiseMode}
                />
              )}

              {outputTab === 'gradient' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 1fr) minmax(260px, 1fr)', gap: '12px' }}>
                  <div style={{ background: '#ffffff', border: '1px solid #d8e0ea', borderRadius: '6px', padding: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <strong style={{ fontSize: '11.5px', color: '#0f172a' }}>Barren Plateau Gradient Variance</strong>
                      <button type="button" className="qml-ide-btn xs" onClick={handleRecalculateBarren}>Sample</button>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                      {barrenData.map((b) => (
                        <div key={b.depth} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px' }}>
                          <span className="qml-ide-mono" style={{ width: '58px', color: '#475569' }}>Depth {b.depth}</span>
                          <div style={{ flex: 1, height: '12px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
                            <div style={{ width: `${Math.max(4, Math.min(100, b.variance * 280))}%`, height: '100%', background: b.depth === 1 ? '#2563eb' : b.depth >= 4 ? '#dc2626' : '#d97706' }} />
                          </div>
                          <span className="qml-ide-mono" style={{ width: '92px', textAlign: 'right', fontSize: '10px', color: '#334155' }}>{b.diminishingFactor}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div style={{ background: '#ffffff', border: '1px solid #d8e0ea', borderRadius: '6px', padding: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <strong style={{ fontSize: '11.5px', color: '#0f172a' }}>{pqkResult ? 'PQK Gram Matrix (K_ij)' : 'Classical Baseline Table'}</strong>
                      <span className="qml-ide-mono" style={{ fontSize: '10px', color: '#2563eb' }}>1-RDM · γ=1.4</span>
                    </div>
                    {pqkResult && (modelFamily === 'pqk' || modelFamily === 'qsvc') ? (
                      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${pqkResult.matrix.length}, 1fr)`, gap: '1px', background: '#cbd5e1', padding: '1px', borderRadius: '4px', height: '140px' }}>
                        {pqkResult.matrix.map((row, r) =>
                          Array.from(row).map((val, c) => (
                            <div key={`${r}-${c}`} style={{ background: `rgba(37, 99, 235, ${Math.max(0.08, Math.min(1, val))})` }} title={`K[${r},${c}] = ${val.toFixed(3)}`} />
                          ))
                        )}
                      </div>
                    ) : (
                      <div>
                        <table className="qml-ide-table">
                          <thead><tr><th>Model</th><th>Acc</th><th>F1</th><th>Time</th></tr></thead>
                          <tbody>
                            <tr><td style={{ color: '#2563eb', fontWeight: 600 }}>Quantum ({modelFamily.toUpperCase()})</td><td>{currentTestAcc}%</td><td>{evalMetrics?.f1Score != null ? `${evalMetrics.f1Score}%` : '—'}</td><td>{vqcRuntimeMs ?? '—'}ms</td></tr>
                            <tr><td>SVM (RBF) <span style={{ fontSize: '9px', color: '#64748b' }}>· Classical</span></td><td>{classicalResults?.rbf?.accuracy || '88.0'}%</td><td>{classicalResults?.rbf?.f1 || '87.5'}%</td><td>{classicalResults?.rbf?.runtime || '2.4ms'}</td></tr>
                            <tr><td>Linear / MLP <span style={{ fontSize: '9px', color: '#64748b' }}>· Classical</span></td><td>{classicalResults?.linear?.accuracy || '76.0'}%</td><td>{classicalResults?.linear?.f1 || '74.2'}%</td><td>{classicalResults?.linear?.runtime || '1.1ms'}</td></tr>
                          </tbody>
                        </table>
                        {Number(currentTestAcc) >= 99.9 && Number(classicalResults?.rbf?.accuracy ?? 0) >= 99.9 && (
                          <div style={{ marginTop: '6px', padding: '4px 8px', borderRadius: '4px', background: '#f1f5f9', border: '1px solid #cbd5e1', fontSize: '10px', color: '#334155' }}>
                            Parity on toy dataset — no quantum advantage expected.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {outputTab === 'inference' && (
                <InferencePanel
                  numQubits={numQubits}
                  inferenceInput={inferenceInput}
                  setInferenceInput={setInferenceInput}
                  inferenceResult={inferenceResult}
                  onRunInference={handleRunInference}
                  isInferring={isInferring}
                  datasetType={datasetType}
                  trainedParams={params}
                  featureMap={featureMap}
                  layers={layers}
                  entanglement={entanglement}
                  scalerType={scalerType}
                  scalerParams={dataset?.scalerParams}
                  featureColumns={csvSchema?.numericFeatures || csvSchema?.columns?.map((c) => c.name)}
                />
              )}

              {outputTab === 'history' && (
                <div style={{ border: '1px solid #d8e0ea', borderRadius: '4px', overflow: 'hidden' }}>
                  {runHistory.length === 0 ? (
                    <div style={{ padding: '20px', textAlign: 'center', fontSize: '11.5px', color: '#64748b' }}>
                      Click <strong>Run Training</strong> or <strong>Run Kernel</strong> to record runs in this session.
                    </div>
                  ) : (
                    <table className="qml-ide-table">
                      <thead><tr><th>ID</th><th>Model</th><th>Dataset</th><th>Q</th><th>Train / Test</th><th>Loss</th><th>Engine</th><th>Time</th></tr></thead>
                      <tbody>
                        {runHistory.map((r) => (
                          <tr key={r.id}>
                            <td>{r.id}</td>
                            <td>{r.model}</td>
                            <td>{r.dataset}</td>
                            <td>{r.qubits}Q</td>
                            <td style={{ color: '#047857' }}>{r.trainAcc}% / {r.testAcc}%</td>
                            <td>{Number(r.loss).toFixed(4)}</td>
                            <td style={{ color: '#b45309' }}>{r.mode}</td>
                            <td style={{ color: '#64748b' }}>{r.time}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          </main>

          {/* Right Inspector Sidebar: Metrics | Parameters | Weights / History */}
          <aside className="qml-ide-dock right">
            <div className="qml-ide-tabs">
              {[['metrics', 'Metrics'], ['params', 'Parameters'], ['weights', 'Weights / History']].map(([id, lbl]) => (
                <button key={id} type="button" className={`qml-ide-tab ${inspectorTab === id ? 'active' : ''}`} onClick={() => setInspectorTab(id)}>
                  {lbl}
                </button>
              ))}
            </div>

            {inspectorTab === 'metrics' && (
              <div style={{ background: '#ffffff', flex: 1 }}>
                <div className="qml-ide-section" style={{ background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span className={`qml-ide-pill ${backendLive ? 'live' : 'fallback'}`}>
                    {modelFamily.toUpperCase()} · {isTraining ? 'Running' : 'Ready'}
                  </span>
                  <button type="button" className="qml-ide-btn xs primary" disabled={isTraining} onClick={handleTrain}>
                    {isTraining ? '…' : 'Run'}
                  </button>
                </div>

                {Number(evalMetrics?.accuracy ?? currentTestAcc) >= 99.9 && Number(classicalResults?.rbf?.accuracy ?? 0) >= 99.9 && (
                  <div style={{ margin: '6px 8px 0', padding: '5px 8px', borderRadius: '4px', background: '#f1f5f9', border: '1px solid #cbd5e1', fontSize: '10px', color: '#334155' }}>
                    Parity on toy dataset — no quantum advantage expected.
                  </div>
                )}

                <table className="qml-ide-table">
                  <thead><tr><th>Metric</th><th>Value</th><th>Bar</th></tr></thead>
                  <tbody>
                    {[
                      ['Train Acc (Train)', `${currentTrainAcc}%`, Number(currentTrainAcc), '#2563eb'],
                      ['Test Acc (Test)', `${evalMetrics?.accuracy ?? currentTestAcc}%`, Number(evalMetrics?.accuracy ?? currentTestAcc), '#059669'],
                      ['SVM RBF (Test)', `${classicalResults?.rbf?.accuracy ?? '—'}%`, Number(classicalResults?.rbf?.accuracy ?? 0), '#0891b2'],
                      ['Linear Base (Test)', `${classicalResults?.linear?.accuracy ?? '—'}%`, Number(classicalResults?.linear?.accuracy ?? 0), '#64748b'],
                      ['F1 Score (Test)', evalMetrics?.f1Score != null ? `${evalMetrics.f1Score}%` : '—', Number(evalMetrics?.f1Score ?? 0), '#7c3aed'],
                      ['ROC-AUC (Test)', evalMetrics?.rocAuc != null ? `${evalMetrics.rocAuc}` : '—', Number(evalMetrics?.rocAuc ?? 0) * 100, '#047857'],
                    ].map(([k, v, pct, col]) => (
                      <tr key={k}>
                        <td style={{ fontFamily: 'Inter, sans-serif', color: '#334155', fontWeight: 500 }}>{k}</td>
                        <td style={{ fontWeight: 600 }}>{v}</td>
                        <td>
                          <div className="qml-ide-progress">
                            <div style={{ width: `${Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0))}%`, background: col }} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="qml-ide-section">
                  <div className="qml-ide-section-hd"><span>Generalization</span></div>
                  <div className="qml-ide-mono" style={{ fontSize: '11px', display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ color: '#475569' }}>Gap (|Train − Test|)</span>
                    <strong style={{ color: Number(generalizationGap) < 8 ? '#047857' : '#b45309' }}>Δ = {generalizationGap}%</strong>
                  </div>
                  <div className="qml-ide-mono" style={{ fontSize: '11px', display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ color: '#475569' }}>Loss</span>
                    <strong>{Number(currentLoss).toFixed(4)}</strong>
                  </div>
                  <div className="qml-ide-mono" style={{ fontSize: '11px', display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#475569' }}>Runtime / Step</span>
                    <strong>{vqcRuntimeMs !== null ? `${vqcRuntimeMs} ms` : `${(computeCostEstimate.estimatedTimeSec * 100).toFixed(1)} ms`}</strong>
                  </div>
                </div>
              </div>
            )}

            {inspectorTab === 'params' && (
              <div style={{ background: '#ffffff', flex: 1 }}>
                <table className="qml-ide-table">
                  <thead><tr><th>Parameter</th><th>Value</th></tr></thead>
                  <tbody>
                    {[
                      ['Architecture', modelFamily.toUpperCase()],
                      ['Qubits', `${numQubits} (2^${numQubits} = ${Math.pow(2, numQubits)})`],
                      ['Feature Map', featureMap.toUpperCase()],
                      ['Ansatz Layers', `${layers}`],
                      ['Entanglement', entanglement],
                      ['Trainable θ', `${circuitMetrics.totalParameters}`],
                      ['Total Depth', `${circuitMetrics.totalDepth}`],
                      ['CNOT Depth', `${circuitMetrics.cnotDepth}`],
                      ['Optimizer', optimizer],
                      ['Learning Rate', `${learningRate}`],
                      ['Batch Size', `${batchSize}`],
                      ['Shots', String(shotCount)],
                      ['Noise', noiseMode],
                      ['Dataset', datasetType],
                    ].map(([k, v]) => (
                      <tr key={k}>
                        <td style={{ fontFamily: 'Inter, sans-serif', color: '#475569' }}>{k}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {inspectorTab === 'weights' && (
              <div style={{ background: '#ffffff', flex: 1, display: 'flex', flexDirection: 'column' }}>
                <div className="qml-ide-section">
                  <div className="qml-ide-section-hd">
                    <span>Trainable Weights (θ)</span>
                    <span className="qml-ide-mono" style={{ color: '#2563eb' }}>{params.length}</span>
                  </div>
                  <div style={{ maxHeight: '220px', overflowY: 'auto', border: '1px solid #d8e0ea', borderRadius: '4px' }}>
                    <table className="qml-ide-table">
                      <thead><tr><th>#</th><th>Value (rad)</th></tr></thead>
                      <tbody>
                        {params.slice(0, 48).map((val, idx) => (
                          <tr key={idx}>
                            <td style={{ color: '#64748b' }}>θ[{idx}]</td>
                            <td style={{ color: val >= 0 ? '#047857' : '#b45309' }}>{Number(val).toFixed(5)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="qml-ide-section" style={{ borderBottom: 'none' }}>
                  <div className="qml-ide-section-hd"><span>Recent Runs ({runHistory.length})</span></div>
                  {runHistory.slice(0, 6).map((r) => (
                    <div key={r.id} style={{ fontSize: '10.5px', padding: '4px 0', borderBottom: '1px solid #eef2f6', display: 'flex', justifyContent: 'space-between' }} className="qml-ide-mono">
                      <span>{r.model} · {r.dataset}</span>
                      <span style={{ color: '#047857' }}>{r.testAcc}%</span>
                    </div>
                  ))}
                  {runHistory.length === 0 && <div style={{ fontSize: '11px', color: '#64748b' }}>No runs yet.</div>}
                </div>
              </div>
            )}
          </aside>
        </div>
      ) : (
        /* ── SECONDARY / COMPARISON WORKBENCHES (Light Mode IDE Wrapper) ── */
        <div className="qml-ide-embedded">
          {activeTab === 'qiskit_ml' && (
            <QiskitMlWorkbench activeSubMode={qiskitSubMode} onSubModeChange={setQiskitSubMode} />
          )}

          {activeTab === 'tc_qml' && <TcQmlWorkbench />}

          {activeTab === 'btech' && (
            <BTechQmlWorkbench externalDataset={loadedExternalDataset} onOpenUniversalInput={() => setUniversalDrawerOpen(true)} />
          )}

          {activeTab === 'mtech' && (
            <MTechQmlWorkbench onOpenUniversalInput={() => setUniversalDrawerOpen(true)} />
          )}

          {activeTab === 'phd' && (
            <PhdFrontiersQmlWorkbench onOpenUniversalInput={() => setUniversalDrawerOpen(true)} />
          )}

          {activeTab === 'variational' && (
            <VariationalClassifierWorkbench externalDataset={loadedExternalDataset} />
          )}

          {activeTab === 'honest_compare' && <HonestCompareWorkbench />}

          {activeTab === 'syllabus_5' && <SyllabusQmlLabsWorkbench />}

          {activeTab === 'frqi' && <LowDepthFrqiWorkbench />}

          {activeTab === 'adversarial' && <AdversarialQmlWorkbench />}

          {activeTab === 'ensemble' && <EnsembleMultiQpuWorkbench />}

          {activeTab === 'tfq_suite' && <TfqSuiteWorkbench />}

          {(activeTab === 'quanvolution' || activeTab === 'gradients' || activeTab === 'tfq-qcl') && (
            <div className="lab-workbench" style={{ background: '#ffffff', border: '1px solid #d8e0ea', borderRadius: '6px', overflow: 'hidden', minHeight: '620px' }}>
              <aside className="lab-config-panel" style={{ background: '#f8fafc', borderRight: '1px solid #d8e0ea' }}>
                {activeTab === 'tfq-qcl' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div className="lab-section-title"><span>TFQ · QCL &amp; Photonic</span></div>
                    <p style={{ fontSize: '0.72rem', color: '#475569', margin: 0, lineHeight: 1.45 }}>
                      Quantum Circuit Learning regression, tabular CSV fitting, CV photonic neural networks, and optical QONN interferometer simulations.
                    </p>
                  </div>
                )}
                {activeTab === 'quanvolution' && (
            <>
              <div>
                <div className="lab-section-title">
                  <span>Input Pattern Presets</span>
                </div>
                <div className="preset-chip-list">
                  <button
                    className={`preset-chip-btn ${quanvPreset === 'digit0' ? 'active' : ''}`}
                    onClick={() => handleSelectQuanvPreset('digit0')}
                  >
                    MNIST 0
                  </button>
                  <button
                    className={`preset-chip-btn ${quanvPreset === 'digit1' ? 'active' : ''}`}
                    onClick={() => handleSelectQuanvPreset('digit1')}
                  >
                    MNIST 1
                  </button>
                  <button
                    className={`preset-chip-btn ${quanvPreset === 'cross' ? 'active' : ''}`}
                    onClick={() => handleSelectQuanvPreset('cross')}
                  >
                    Cross Pattern
                  </button>
                </div>
              </div>

              <div>
                <div className="lab-section-title">
                  <span>Quantum Kernel Config</span>
                </div>
                <div className="lab-form-group" style={{ marginBottom: '10px' }}>
                  <label className="lab-label">Sliding Window</label>
                  <select className="lab-select" disabled>
                    <option>2x2 Window (4 Qubits)</option>
                  </select>
                </div>

                <div className="lab-form-group" style={{ marginBottom: '10px' }}>
                  <label className="lab-label">Upload Image Matrix Size</label>
                  <select
                    className="lab-select"
                    value={quanvUploadRes}
                    onChange={(e) => setQuanvUploadRes(Number(e.target.value))}
                  >
                    <option value={64}>64×64 (Ultra-HD Photo Matrix)</option>
                    <option value={32}>32×32 (HD Quantum Feature Matrix)</option>
                    <option value={28}>28×28 (Standard MNIST Native)</option>
                    <option value={16}>16×16 (Medium Detail)</option>
                    <option value={8}>8×8 (Compact Pixel Grid)</option>
                  </select>
                </div>

                <div className="lab-form-group" style={{ marginBottom: '10px' }}>
                  <label className="lab-label">Stride</label>
                  <select
                    className="lab-select"
                    value={quanvStride}
                    onChange={(e) => {
                      setQuanvStride(Number(e.target.value));
                      setQcnnModelResult(null);
                    }}
                  >
                    <option value={1}>Stride = 1 (Full Feature Map)</option>
                    <option value={2}>Stride = 2 (Downsampled Map)</option>
                  </select>
                </div>

                <div className="lab-form-group">
                  <label className="lab-label">Entangling Gates</label>
                  <select
                    className="lab-select"
                    value={quanvEntangler}
                    onChange={(e) => {
                      setQuanvEntangler(e.target.value);
                      setQcnnModelResult(null);
                    }}
                  >
                    <option value="cnot-ring">CNOT Ring (Cyclic Entanglement)</option>
                    <option value="separable">Separable (Single Qubit Ry Only)</option>
                  </select>
                </div>
              </div>

              <div style={{ marginTop: 'auto', background: 'var(--lab-bg-subpanel)', padding: '10px', borderRadius: '4px', border: '1px solid var(--lab-border)', fontSize: '0.68rem', color: 'var(--lab-text-secondary)' }}>
                <span>Henderson et al. (2020):</span>
                <p style={{ margin: '4px 0 0 0', color: 'var(--lab-text-muted)' }}>
                  A quantum circuit acts as a non-linear convolutional kernel, transforming raw pixel intensities into multi-qubit Pauli expectation features.
                </p>
              </div>
            </>
          )}

          {activeTab === 'gradients' && (
            <>
              <div>
                <div className="lab-section-title">
                  <span>Gradient Simulator</span>
                </div>
                <div className="lab-form-group" style={{ marginBottom: '10px' }}>
                  <label className="lab-label">Analytic Rule</label>
                  <select
                    className="lab-select"
                    value={gradRule}
                    onChange={(e) => setGradRule(e.target.value)}
                  >
                    <option value="parameter-shift">Parameter-Shift Rule (s = π/2)</option>
                    <option value="adjoint">Adjoint Reverse-Mode Backprop (O(1) evals)</option>
                  </select>
                </div>

                <div className="lab-form-group">
                  <label className="lab-label">Simulated Shot Noise</label>
                  <div className="lab-toggle-group">
                    <button
                      className={`lab-toggle-btn ${gradNoise === 0 ? 'active' : ''}`}
                      onClick={() => setGradNoise(0)}
                    >
                      Zero Noise
                    </button>
                    <button
                      className={`lab-toggle-btn ${gradNoise > 0 ? 'active' : ''}`}
                      onClick={() => setGradNoise(0.12)}
                    >
                      Shot Noise (1024)
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ marginTop: 'auto', background: 'var(--lab-bg-subpanel)', padding: '10px', borderRadius: '4px', border: '1px solid var(--lab-border)', fontSize: '0.68rem', color: 'var(--lab-text-secondary)' }}>
                <span style={{ color: 'var(--lab-cyan)', fontWeight: '600' }}>PennyLane Gradient Theorem:</span>
                <p style={{ margin: '4px 0 0 0', color: 'var(--lab-text-muted)' }}>
                  Finite differences blow up with O(1/√shots) on noisy hardware. The parameter-shift rule evaluates exactly at ±π/2 without approximation error.
                </p>
              </div>
            </>
          )}
              </aside>
              <main className="lab-center-workspace" style={{ background: "#f8fafc", padding: "14px" }}>
          {activeTab === 'quanvolution' && (
            <div>
              {/* Top KPI bar */}
              <div className="lab-kpi-grid">
                <MetricKpiCard
                  label="Quantum Filter"
                  value="2×2 Sliding Window"
                  subtext="4 Qubits · Ry Encoding"
                  highlight="cyan"
                />
                <MetricKpiCard
                  label="Extracted Channels"
                  value="4 Feature Maps"
                  subtext="Local & Entangled Parity"
                  highlight="emerald"
                />
                <MetricKpiCard
                  label="Feature Resolution"
                  value={`${quanvResult.outWidth}×${quanvResult.outHeight} Map`}
                  subtext={`Stride = ${quanvStride}`}
                  highlight="cyan"
                />
                <MetricKpiCard
                  label="Circuit Topology"
                  value={quanvEntangler === 'cnot-ring' ? 'CNOT Ring' : 'Separable'}
                  subtext="4-Qubit Entangler"
                  highlight="amber"
                />
              </div>

              {/* Main Quanvolution Studio Layout */}
              <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: '1.25rem' }}>
                {/* Left: Input Pixel Matrix (8x8 to 64x64 HD Canvas) */}
                <div className="lab-card">
                  <div className="lab-card-header">
                    <span className="lab-card-title">
                      <span>Input Image Matrix ({quanvImage.length}×{quanvImage[0]?.length || quanvImage.length})</span>
                    </span>
                    <span style={{ fontSize: '0.65rem', color: 'var(--lab-text-muted)' }}>
                      Click / Drag to Paint
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' }}>
                    <QuantumMatrixCanvas
                      matrix={quanvImage}
                      palette="grayscale"
                      size={220}
                      interactive
                      onTogglePixel={handleTogglePixel}
                      labelPrefix="Pixel"
                    />

                    <div style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)', textAlign: 'center', marginTop: '4px' }}>
                      2×2 patch maps to 4 qubits: |ψ⟩ = ⨂ Ry(π · pᵢ)|0⟩
                    </div>
                  </div>
                </div>

                {/* Right: 4 Transformed Quantum Feature Channels */}
                <div className="lab-card">
                  <div className="lab-card-header">
                    <span className="lab-card-title">
                      <span>Extracted Quantum Feature Channels (QCNN)</span>
                    </span>
                    <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)' }}>
                      PennyLane QNode Kernel
                    </span>
                  </div>

                  <div className="quanv-channels-grid">
                    {quanvResult.channels.map(ch => {
                      const palette = ch.id === 2 ? 'emerald' : ch.id === 1 ? 'amber' : ch.id === 3 ? 'cyan' : 'pearl';
                      return (
                        <div key={ch.id} className="quanv-channel-card">
                          <div style={{ fontSize: '0.7rem', fontWeight: '600', color: 'var(--lab-cyan)' }}>
                            {ch.name}
                          </div>
                          <QuantumMatrixCanvas
                            matrix={ch.matrix}
                            palette={palette}
                            size={160}
                            responsive
                            labelPrefix={`Ch ${ch.id + 1}`}
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div style={{ marginTop: '12px', background: 'var(--lab-bg-subpanel)', padding: '8px 12px', borderRadius: '4px', fontSize: '0.7rem', display: 'flex', justifyContent: 'space-between', color: 'var(--lab-text-secondary)' }}>
                    <span>Channel 3 (⟨Z₀Z₁Z₂Z₃⟩) captures non-linear quantum entanglement across diagonal corners.</span>
                    <span style={{ color: 'var(--lab-emerald)' }}>Quantum Advantage in Non-Linear Edge Extraction</span>
                  </div>
                </div>
              </div>

              {/* End-to-End QCNN Pooling & Dense Classification Head */}
              <QcnnClassificationSection
                qcnnDatasetId={qcnnDatasetId}
                setQcnnDatasetId={setQcnnDatasetId}
                qcnnBatchIndex={qcnnBatchIndex}
                setQcnnBatchIndex={setQcnnBatchIndex}
                qcnnModelResult={qcnnModelResult}
                onTrainQcnn={handleTrainQcnn}
                isTrainingQcnn={isTrainingQcnn}
                quanvResult={quanvResult}
                uploadResolution={quanvUploadRes}
                onCustomDatasetLoaded={(ds) => {
                  setQcnnModelResult(null);
                  setCustomUploadTick(t => t + 1);
                  if (ds?.samples?.[0]?.data) {
                    setQuanvImage(ds.samples[0].data.map(r => [...r]));
                  }
                }}
                onClearQcnnResult={() => setQcnnModelResult(null)}
              />
            </div>
          )}

          {/* TAB 3: PENNYLANE QUANTUM GRADIENTS & QNG WORKSPACE */}
          {activeTab === 'gradients' && (
            <div>
              {/* Top KPI bar */}
              <div className="lab-kpi-grid">
                <MetricKpiCard
                  label="Analytic Gradient"
                  value={gradRule === 'adjoint' ? 'Adjoint Backprop' : 'Parameter-Shift'}
                  subtext={gradRule === 'adjoint' ? 'O(1) Statevector Reverse-Mode' : 'Exact Hardware Rule: s=π/2'}
                  highlight="neutral"
                />
                <MetricKpiCard
                  label="QNG vs GD Speedup"
                  value={qngResult.speedupFactor}
                  subtext="Fubini-Study Hilbert Geometry"
                  highlight="emerald"
                />
                <MetricKpiCard
                  label="Metric Condition"
                  value={`κ = ${qngResult.conditionNumber}`}
                  subtext="Fubini-Study Regularized"
                  highlight="amber"
                />
                <MetricKpiCard
                  label="Barren Mitigation"
                  value={costLandscape.varianceRatio}
                  subtext={`Cerezo Local Cost (${numQubits} Qubits)`}
                  highlight="emerald"
                />
              </div>

              {/* Grid 1: Parameter-Shift / Adjoint Rule vs Finite Differences */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '1.25rem', marginBottom: '1.25rem' }}>
                <div className="lab-card">
                  <div className="lab-card-header">
                    <span className="lab-card-title">
                      <span>{gradRule === 'adjoint' ? 'Adjoint Differentiation vs Finite Difference' : 'Parameter-Shift Rule vs Numerical Finite Difference'}</span>
                    </span>
                    <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)' }}>
                      {gradientComparison.methodLabel}
                    </span>
                  </div>

                  <div style={{ maxHeight: '180px', overflowY: 'auto' }}>
                    <table className="gradient-compare-table">
                      <thead>
                        <tr>
                          <th>Parameter</th>
                          <th>{gradRule === 'adjoint' ? 'Adjoint (Exact)' : 'Parameter-Shift (Exact)'}</th>
                          <th>Finite Difference (ε=10⁻³)</th>
                          <th>Discrepancy |Δ|</th>
                        </tr>
                      </thead>
                      <tbody>
                        {gradientComparison.parameterShift.map((ps, idx) => {
                          const fd = gradientComparison.finiteDifference[idx];
                          const disc = gradientComparison.discrepancy[idx];
                          return (
                            <tr key={idx}>
                              <td style={{ fontFamily: 'var(--lab-font-mono)', color: '#f4f4f5', fontWeight: '600' }}>
                                θ_{idx}
                              </td>
                              <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)' }}>
                                {ps.toFixed(4)}
                              </td>
                              <td style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-amber)' }}>
                                {fd.toFixed(4)}
                              </td>
                              <td style={{ fontFamily: 'var(--lab-font-mono)', color: disc > 0.05 ? 'var(--lab-red)' : 'var(--lab-text-secondary)' }}>
                                {disc.toFixed(4)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div style={{ marginTop: '8px', fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>
                    {gradientComparison.noiseRobustness}
                  </div>
                </div>

                {/* Quantum Natural Gradient (QNG) Trajectory Comparison */}
                <div className="lab-card">
                  <div className="lab-card-header">
                    <span className="lab-card-title">
                      <span>Quantum Natural Gradient (QNG) vs Vanilla GD</span>
                    </span>
                    <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)' }}>
                      Stokes et al. (2020)
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem' }}>
                      <span style={{ color: '#f4f4f5' }}>● QNG (Fubini-Study Inversion)</span>
                      <span style={{ color: 'var(--lab-amber)' }}>● Vanilla Gradient Descent (GD)</span>
                    </div>

                    {/* Trajectory comparison bars */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', background: 'var(--lab-bg-subpanel)', padding: '8px', borderRadius: '4px' }}>
                      {qngResult.qngTrajectory.slice(0, 8).map((step, idx) => {
                        const gdStep = qngResult.gdTrajectory[idx];
                        return (
                          <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.68rem' }}>
                            <span style={{ width: '42px', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-text-muted)' }}>
                              Iter {step.step}:
                            </span>
                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <div style={{ width: `${Math.min(100, step.loss * 110)}%`, height: '5px', background: '#f4f4f5', borderRadius: '1px' }} />
                              <div style={{ width: `${Math.min(100, gdStep.loss * 110)}%`, height: '5px', background: 'var(--lab-amber)', borderRadius: '1px' }} />
                            </div>
                            <span style={{ width: '60px', fontFamily: 'var(--lab-font-mono)', fontSize: '0.64rem', color: '#f4f4f5', textAlign: 'right' }}>
                              {step.loss}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Grid 2: Cerezo Local vs Global Barren Plateau Cost Landscapes */}
              <div className="lab-card">
                <div className="lab-card-header">
                  <span className="lab-card-title">
                    <span>Cerezo Cost Function Dependent Barren Plateaus (Nature Comm 2021)</span>
                  </span>
                  <span style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)' }}>
                    Local Cost Function Evades Barren Plateaus
                  </span>
                </div>

                <div className="cost-landscape-grid">
                  {/* Global Cost: Exp flat barren desert with narrow spike */}
                  <div style={{ background: 'var(--lab-bg-subpanel)', padding: '10px', borderRadius: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', marginBottom: '6px' }}>
                      <span style={{ color: 'var(--lab-red)', fontWeight: '600' }}>Global Cost: C_global = 1 - |⟨00|ψ⟩|²</span>
                      <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-text-muted)' }}>Var ~ O(2⁻ⁿ)</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${costLandscape.gridGlobal.length}, 1fr)`, gap: '1px', background: 'var(--lab-border)', padding: '1px', borderRadius: '3px', height: '110px' }}>
                      {costLandscape.gridGlobal.map((row, r) =>
                        row.map((val, c) => (
                          <div
                            key={`g-${r}-${c}`}
                            style={{
                              background: `rgba(239, 68, 68, ${val})`
                            }}
                            title={`Global Cost: ${val}`}
                          />
                        ))
                      )}
                    </div>
                    <div style={{ fontSize: '0.66rem', color: 'var(--lab-red)', marginTop: '4px' }}>
                      Flat everywhere! Gradients vanish exponentially with qubit count n.
                    </div>
                  </div>

                  {/* Local Cost: Smooth convex bowl */}
                  <div style={{ background: 'var(--lab-bg-subpanel)', padding: '10px', borderRadius: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', marginBottom: '6px' }}>
                      <span style={{ color: 'var(--lab-emerald)', fontWeight: '600' }}>Local Cost: C_local = 1 - ½(⟨Z₀⟩ + ⟨Z₁⟩)</span>
                      <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-emerald)' }}>Var ~ O(1/n)</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${costLandscape.gridLocal.length}, 1fr)`, gap: '1px', background: 'var(--lab-border)', padding: '1px', borderRadius: '3px', height: '110px' }}>
                      {costLandscape.gridLocal.map((row, r) =>
                        row.map((val, c) => (
                          <div
                            key={`l-${r}-${c}`}
                            style={{
                              background: `rgba(16, 185, 129, ${val})`
                            }}
                            title={`Local Cost: ${val}`}
                          />
                        ))
                      )}
                    </div>
                    <div style={{ fontSize: '0.66rem', color: 'var(--lab-emerald)', marginTop: '4px' }}>
                      Strong non-zero gradient everywhere guiding optimizer smoothly to global minimum!
                    </div>
                  </div>
                </div>
              </div>

              {/* TFQ Differentiators, Sampled Shot-Noise Blow-Up & Phase-Offset Sine Fit (gradients.ipynb) */}
              <div style={{ marginTop: '1.25rem' }}>
                <div style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--lab-cyan)', marginBottom: '0.6rem', fontFamily: 'var(--lab-font-mono)' }}>
                  TFQ Differentiators Lab (Forward/Central Diff vs Parameter-Shift under Depolarizing + Shot Noise)
                </div>
                <TfqGradientsWorkbench />
              </div>

              {/* TFQ Barren Plateaus: McClean Random vs Grant Identity-Block (barren_plateaus.ipynb) */}
              <div style={{ marginTop: '1.25rem' }}>
                <div style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--lab-emerald)', marginBottom: '0.6rem', fontFamily: 'var(--lab-font-mono)' }}>
                  TFQ Barren Plateaus Lab (McClean Random QNN vs Grant U·U† Identity-Block Initialization)
                </div>
                <TfqBarrenPlateausWorkbench compact />
              </div>
            </div>
          )}

          {/* TAB 4: TFQ & FUNCTION REGRESSION (QCL) WORKSPACE */}
          {activeTab === 'tfq-qcl' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="lab-kpi-grid">
                <MetricKpiCard
                  label="QCL Target Function"
                  value={String(qclTargetFunc).toUpperCase()}
                  subtext={qclTargetFunc === 'sin' ? 'y = sin(πx)' : qclTargetFunc === 'sinc' ? 'y = sinc(2πx)' : qclTargetFunc === 'abs' ? 'y = 2|x| - 1 Non-Linear' : 'y = 2x² - 1 Quadratic'}
                  highlight="neutral"
                />
                <MetricKpiCard
                  label="Regression Loss (MSE)"
                  value={qclResult ? qclResult.finalMse : '—'}
                  subtext="Parameter-Shift Optimization"
                  highlight={qclResult && qclResult.finalMse < 0.15 ? 'emerald' : 'amber'}
                />
                <MetricKpiCard
                  label="TFQ Differentiable PQC"
                  value="3 Observables"
                  subtext="⟨Z₀⟩, ⟨Z₁⟩, ⟨Z₀Z₁⟩ Batch Gradients"
                  highlight="neutral"
                />
                <MetricKpiCard
                  label="Target Kernel Alignment"
                  value={tkaResult ? tkaResult.alignmentGainPercent : 'Computing...'}
                  subtext={tkaResult ? `Align ${tkaResult.initialAlignment} -> ${tkaResult.finalAlignment}` : 'Qiskit Trainable Kernel (Havlíček)'}
                  highlight="emerald"
                />
              </div>

              {/* QCL Function Regression Plot */}
              <div className="lab-card">
                <div className="lab-card-header">
                  <span className="lab-card-title">
                    <span>Mitarai et al. Quantum Circuit Learning (QCL) Function Approximator</span>
                  </span>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <select
                      className="lab-select"
                      value={qclTargetFunc}
                      onChange={(e) => {
                        const fn = e.target.value;
                        setQclTargetFunc(fn);
                        setQclResult(simulateQuantumCircuitLearning(fn, 24, 25, layers));
                      }}
                      style={{ fontSize: '0.72rem', padding: '3px 8px' }}
                    >
                      <option value="sin">f(x) = sin(πx)</option>
                      <option value="sinc">f(x) = sinc(2πx)</option>
                      <option value="abs">f(x) = |x| Non-Smooth</option>
                      <option value="quad">f(x) = 2x² - 1</option>
                    </select>
                    <button
                      className="lab-action-btn primary"
                      disabled={isTrainingQcl}
                      onClick={() => {
                        setIsTrainingQcl(true);
                        setTimeout(() => {
                          setQclResult(simulateQuantumCircuitLearning(qclTargetFunc, 24, 35, Math.max(2, layers)));
                          setIsTrainingQcl(false);
                        }, 180);
                      }}
                      style={{ fontSize: '0.72rem', padding: '4px 10px' }}
                    >
                      {isTrainingQcl ? 'Training...' : 'Train QCL Model'}
                    </button>
                  </div>
                </div>

                <p style={{ margin: '0 0 10px 0', fontSize: '0.72rem', color: 'var(--lab-text-secondary)' }}>
                  Demonstrates Mitarai et al. (PRA 2018 - arxiv:1803.07128): Data re-uploading feature encoding trained via exact Parameter-Shift gradients over continuous samples x ∈ [-1, +1].
                </p>

                {/* SVG Curve Plot */}
                <div style={{ background: 'var(--lab-bg-subpanel)', borderRadius: '6px', padding: '12px', border: '1px solid var(--lab-border)' }}>
                  {(() => {
                    const pts = (qclResult?.dataset || []).filter(p => Number.isFinite(p.x) && Number.isFinite(p.yTrue) && Number.isFinite(p.yPred));
                    const mapX = (xVal) => Number((36 + ((Math.max(-1, Math.min(1, xVal)) + 1) / 2) * 448).toFixed(2));
                    const mapY = (yVal) => Number(Math.max(12, Math.min(156, 84 - Math.max(-1.25, Math.min(1.25, yVal)) * 56)).toFixed(2));
                    const truePoints = pts.map(pt => `${mapX(pt.x)},${mapY(pt.yTrue)}`).join(' ');
                    const predPoints = pts.map(pt => `${mapX(pt.x)},${mapY(pt.yPred)}`).join(' ');
                    return (
                      <svg viewBox="0 0 500 168" style={{ width: '100%', height: '172px', display: 'block', overflow: 'hidden' }}>
                        {/* Plot frame & grid lines */}
                        <rect x="36" y="12" width="448" height="144" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
                        <line x1="36" y1="84" x2="484" y2="84" stroke="rgba(255,255,255,0.18)" strokeWidth="1" strokeDasharray="3,3" />
                        <line x1="260" y1="12" x2="260" y2="156" stroke="rgba(255,255,255,0.18)" strokeWidth="1" strokeDasharray="3,3" />
                        <text x="28" y="22" textAnchor="end" fill="#71717a" fontSize="9" fontFamily="monospace">+1</text>
                        <text x="28" y="87" textAnchor="end" fill="#71717a" fontSize="9" fontFamily="monospace">0</text>
                        <text x="28" y="152" textAnchor="end" fill="#71717a" fontSize="9" fontFamily="monospace">-1</text>
                        <text x="40" y="165" fill="#71717a" fontSize="9" fontFamily="monospace">x=-1</text>
                        <text x="260" y="165" textAnchor="middle" fill="#71717a" fontSize="9" fontFamily="monospace">x=0</text>
                        <text x="482" y="165" textAnchor="end" fill="#71717a" fontSize="9" fontFamily="monospace">x=+1</text>

                        {/* True Function Curve */}
                        {truePoints && (
                          <polyline
                            fill="none"
                            stroke="#475569"
                            strokeWidth="2"
                            strokeDasharray="5,4"
                            points={truePoints}
                          />
                        )}

                        {/* Quantum Prediction Curve */}
                        {predPoints && (
                          <polyline
                            fill="none"
                            stroke="#047857"
                            strokeWidth="2.5"
                            points={predPoints}
                          />
                        )}

                        {/* Data Points */}
                        {pts.map((pt, idx) => (
                          <circle
                            key={`pt-${idx}`}
                            cx={mapX(pt.x)}
                            cy={mapY(pt.yPred)}
                            r="3"
                            fill="#047857"
                            stroke="#ffffff"
                            strokeWidth="1"
                          />
                        ))}
                      </svg>
                    );
                  })()}
                  <div style={{ display: 'flex', justifyContent: 'center', gap: '24px', fontSize: '0.68rem', marginTop: '6px' }}>
                    <span style={{ color: '#475569', fontWeight: 500 }}>- - - Target f(x) (Analytical)</span>
                    <span style={{ color: '#047857', fontWeight: 'bold' }}>——— Quantum Circuit Model ⟨Z⟩</span>
                  </div>
                </div>
              </div>

              {/* Lower Dual Grid: TFQ Batch Differentiator & Barren Plateau Scaling */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
                {/* TFQ Differentiable PQC */}
                <div className="lab-card">
                  <div className="lab-card-header">
                    <span className="lab-card-title">
                      <span>TensorFlow Quantum (TFQ) Batch Differentiator</span>
                    </span>
                    <button
                      className="lab-action-btn"
                      onClick={() => setTfqResult(simulateTfqPqcLayer((dataset?.X || []).slice(0, 8), params, layers, ['Z0', 'Z1', 'Z0Z1'], numQubits, featureMap, entanglement, gradNoise))}
                      style={{ fontSize: '0.68rem', padding: '2px 8px' }}
                    >
                      Run Batch Pass
                    </button>
                  </div>
                  <p style={{ margin: '0 0 8px 0', fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                    Simulates tfq.layers.PQC {numQubits}-qubit batch expectation evaluation and analytical parameter-shift gradient backpropagation.
                  </p>
                  <table className="lab-table" style={{ fontSize: '0.68rem' }}>
                    <thead>
                      <tr>
                        <th>Batch Sample</th>
                        <th>⟨Z₀⟩</th>
                        <th>⟨Z₁⟩</th>
                        <th>⟨Z₀Z₁⟩ Parity</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(tfqResult || simulateTfqPqcLayer((dataset?.X || []).slice(0, 5), params, layers, ['Z0', 'Z1', 'Z0Z1'], numQubits, featureMap, entanglement, gradNoise)).predictions.map((p, idx) => (
                        <tr key={`tfq-${idx}`}>
                          <td style={{ fontFamily: 'var(--lab-font-mono)' }}>Sample #{idx + 1}</td>
                          <td style={{ color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>{p.Z0}</td>
                          <td style={{ color: 'var(--lab-emerald)', fontFamily: 'var(--lab-font-mono)' }}>{p.Z1}</td>
                          <td style={{ color: 'var(--lab-amber)', fontFamily: 'var(--lab-font-mono)' }}>{p.Z0Z1}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* McClean Barren Plateau Scaling */}
                <div className="lab-card">
                  <div className="lab-card-header">
                    <span className="lab-card-title">
                      <span>McClean Barren Plateau Scaling (arxiv:1803.11173)</span>
                    </span>
                  </div>
                  <p style={{ margin: '0 0 8px 0', fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                    Controlled comparison on identical CZ-ladder topology &amp; Z₀Z₁ observable: McClean random QNN vs Grant U·U† identity-block initialization.
                  </p>
                  <table className="lab-table" style={{ fontSize: '0.68rem' }}>
                    <thead>
                      <tr>
                        <th>Qubits (n)</th>
                        <th>Hilbert Dim</th>
                        <th>Haar Random Var</th>
                        <th>Identity Init Var</th>
                        <th>Trainability Gain</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bpScaling.scalingData.map(row => (
                        <tr key={`bp-${row.qubits}`}>
                          <td style={{ fontWeight: 'bold' }}>{row.qubits} Qubits</td>
                          <td style={{ fontFamily: 'var(--lab-font-mono)' }}>2^{row.qubits} = {row.hilbertDim}</td>
                          <td style={{ color: 'var(--lab-red)', fontFamily: 'var(--lab-font-mono)' }}>{row.haarVariance}</td>
                          <td style={{ color: 'var(--lab-emerald)', fontFamily: 'var(--lab-font-mono)' }}>{row.identityVariance}</td>
                          <td style={{ color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)', fontWeight: 'bold' }}>{row.trainableRatio}x</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Multi-Column Tabular QCL Regression Benchmarks */}
              <input
                type="file"
                ref={qclCsvInputRef}
                accept=".csv"
                style={{ display: 'none' }}
                onChange={handleQclCsvUpload}
              />
              <QclTabularSection
                qclPresetId={qclPresetId}
                setQclPresetId={setQclPresetId}
                qclTabularResult={qclTabularResult}
                onUploadCsvClick={() => qclCsvInputRef.current?.click()}
              />
              <PhotonicCvQnnPanel />
              <PhotonicOpticalQonnPanel />
            </div>
          )}
        </main>
      </div>
          )}
        </div>
      )}

      {/* CSV Schema Inspection & Column Mapping Modal */}
      <CsvSchemaModal
        isOpen={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        schema={csvSchema}
        onApply={handleApplyCsvMapping}
        numQubits={numQubits}
        setNumQubits={setNumQubits}
        reductionMethod={reductionMethod}
        setReductionMethod={setReductionMethod}
        scalerType={scalerType}
        setScalerType={setScalerType}
      />

      {/* Trained Model Export & Deployment Modal */}
      <ExportModelModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        modelData={{
          params,
          layers,
          featureMap,
          scalerType,
          scalerParams: dataset?.scalerParams,
          featureColumns: csvSchema?.numericFeatures || csvSchema?.columns?.map(c => c.name),
          datasetType,
          trainAcc: currentTrainAcc,
          testAcc: currentTestAcc
        }}
      />

      {/* 6-Repository Real QML Benchmark Dataset Catalog */}
      <DatasetCatalogModal
        isOpen={catalogModalOpen}
        onClose={() => setCatalogModalOpen(false)}
        numQubits={numQubits}
        scalerType={scalerType}
        onDatasetLoaded={(res) => {
          setLoadedExternalDataset(res);
          const uniqueY = [...new Set(res.y || [])];
          if (res.X && res.X.length > 0) {
            const binaryY = uniqueY.length <= 2 ? (res.y || []) : (res.y || []).map((val) => (val === uniqueY[0] ? 0 : 1));
            const targetQ = Math.max(2, Math.min(8, res.feature_count || numQubits));
            const xNorm = normalizeExternalToSymUnit(res.X.slice(0, 120).map((r) => r.slice(0, targetQ)));
            setDataset({
              X: xNorm,
              y: binaryY.slice(0, 120),
              numQubits: targetQ,
              scalerParams: res.scalerParams,
            });
            setDatasetType('external');
            setCustomDatasetLabel(res.title || res.dataset_id || 'Dataset');
            setNumQubits(targetQ);
            setRunNotice(`Loaded ${res.title || res.dataset_id} (${xNorm.length} rows, ${targetQ}Q${uniqueY.length > 2 ? ', class 0 vs rest' : ''})`);
            setActiveTab('vqc');
          }
        }}
        onImagesLoaded={(res) => {
          if (res.images && res.images.length > 0) {
            setQuanvImage(res.images[0].map(row => [...row]));
            setActiveTab('quanvolution');
          }
        }}
      />

      {drawerOpen && (
        <GuidedLabDrawer
          labName="Quantum Machine Learning (QML) Lab"
          presets={presets}
          activePresetId={activePresetId}
          onSelectPreset={handleSelectPreset}
          onReset={() => {
            const freshP = Array.from({ length: layers * numQubits * 2 }, () => (Math.random() - 0.5) * 1.5);
            setParams(freshP);
            setEpochs(0);
            optimizerStateRef.current = null;
            setVqcRuntimeMs(null);
            if (dataset?.X?.length) {
              const { X_train: X_tr, y_train: y_tr, X_test: X_te, y_test: y_te } = getDatasetSplits(dataset, splitOption);
              const noise = noiseMode === 'depolarizing' ? 0.05 : 0;
              if (modelFamily === 'pqk' || modelFamily === 'qsvc') {
                const kRes = evaluateQuantumKernelClassifier(X_tr, y_tr, X_te, y_te, featureMap, modelFamily, 1.4, noise, 0.05, numQubits);
                setKernelModel(kRes);
                setLossHistory([kRes.trainLoss]);
                setTrainAccHistory([kRes.trainAcc]);
                setTestAccHistory([kRes.testAcc]);
                setEpochs(1);
              } else {
                const initTrain = evaluateVqcLossAndAcc(X_tr, y_tr, freshP, layers, featureMap, entanglement, noise, numQubits);
                const initTest = evaluateVqcLossAndAcc(X_te, y_te, freshP, layers, featureMap, entanglement, noise, numQubits);
                setLossHistory([initTrain.loss]);
                setTrainAccHistory([initTrain.accuracy]);
                setTestAccHistory([initTest.accuracy]);
              }
            }
          }}
          steps={checklistSteps}
          reportData={{
            activeTab,
            datasetType,
            featureMap,
            modelFamily,
            layers,
            currentTrainAcc,
            currentTestAcc,
            generalizationGap,
            currentLoss,
            classicalResults,
            pqkResult: pqkResult ? { sGeom: pqkResult.sGeom, kernelType: pqkResult.kernelType } : null,
            quanvChannels: quanvResult.channels.length,
            qngSpeedup: qngResult.speedupFactor,
            barrenVarianceRatio: costLandscape.varianceRatio
          }}
          onOpenComposer={handleOpenInComposer}
          onClose={() => setDrawerOpen(false)}
        />
      )}

      <UniversalInputDrawer
        isOpen={universalDrawerOpen}
        onClose={() => setUniversalDrawerOpen(false)}
        onPrepared={(prep, raw) => {
          const fname = raw?.filename || raw?.filenames?.[0] || prep?.filenames?.[0] || prep?.modality || 'Custom Upload';
          if (prep?.modality === 'vision') {
            const img = prep.image_preview || prep.previews?.[0] || raw?.previews?.[0];
            if (Array.isArray(img) && img.length > 0) {
              setQuanvImage(img.map((row) => row.map((v) => Number(v) || 0)));
              setQuanvPreset('custom');
              setRunNotice(`Loaded image ${fname} (${img.length}×${img[0].length}) into Quanvolution QCNN`);
              setActiveTab('quanvolution');
            }
            return;
          }
          const xSrc = (Array.isArray(prep?.X_preview) && prep.X_preview.length > 0) ? prep.X_preview : prep?.X_preview_2d;
          if ((prep?.modality === 'tabular' || prep?.modality === 'scientific') && Array.isArray(xSrc) && xSrc.length > 0) {
            const targetQ = Math.max(2, Math.min(8, prep.n_qubits || (xSrc[0]?.length || 2)));
            const rawY = Array.isArray(prep.y_preview) ? prep.y_preview : xSrc.map((_, i) => i % 2);
            const uniqueY = [...new Set(rawY)];
            const binaryY = uniqueY.length <= 2 ? rawY.map((v) => (v === uniqueY[0] ? 0 : 1)) : rawY.map((v) => (v === uniqueY[0] ? 0 : 1));
            const xNorm = normalizeExternalToSymUnit(xSrc.map((r) => {
              const arr = Array.isArray(r) ? r.slice(0, targetQ) : [Number(r) || 0];
              while (arr.length < targetQ) arr.push(0);
              return arr;
            }));
            setLoadedExternalDataset({
              title: fname,
              X_raw: xSrc,
              y: rawY,
              class_names: prep.meta?.class_names || [],
              feature_count: targetQ,
            });
            setDataset({
              X: xNorm,
              y: binaryY,
              numQubits: targetQ,
            });
            setDatasetType('external');
            setCustomDatasetLabel(fname);
            setNumQubits(targetQ);
            setRunNotice(`Loaded ${fname} (${xNorm.length} rows, ${targetQ}Q${uniqueY.length > 2 ? ', class 0 vs rest' : ''})`);
            setActiveTab('vqc');
          }
        }}
      />

      <UnifiedNavbar session={session} />
    </div>
  );
}

export default function QmlLabPage(props) {
  return (
    <ResearchArtifactProvider>
      <QmlLabPageInner {...props} />
    </ResearchArtifactProvider>
  );
}
