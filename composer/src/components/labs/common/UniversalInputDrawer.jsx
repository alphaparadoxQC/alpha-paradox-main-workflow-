import React, { useRef, useState } from 'react';
import { getSavedBackendUrl, setSavedBackendUrl, inspectUploadedFiles, prepareIngestedArtifact } from '../../../quantum-engine/labs/universal-labs-api';
import { useResearchArtifact } from './ResearchArtifactContext';

const ALL_ACCEPTED_EXTENSIONS =
  '.csv,.tsv,.xlsx,.xls,.parquet,.json,.yaml,.yml,.log,.npy,.npz,.mtx,.h5,.hdf5,.pt,.vtu,.vtk,.png,.jpg,.jpeg,.tif,.tiff,.pgm,.webp,.bmp,.idx3-ubyte,.bin,.zip,.gml,.graphml,.edgelist,.dot,.bif,.xml,.txt,.xyz,.pdb,.sdf,.mol,.fcidump,.edf,.qasm,.stim,.b8,.dem,.ply,.off,.obj,.stl,.onnx';

export function ActiveArtifactBanner({ onOpenUploader, onClear }) {
  const { rawInspection, preparedArtifact } = useResearchArtifact();
  const active = preparedArtifact || rawInspection;
  if (!active) return null;

  const meta = active.meta || {};
  return (
    <div
      className="lab-card"
      style={{
        padding: '8px 14px',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        borderColor: 'rgba(0, 229, 255, 0.38)',
        background: 'rgba(0, 229, 255, 0.05)'
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', fontSize: '0.72rem' }}>
        <span style={{ padding: '2px 8px', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.18)', color: '#34d399', fontWeight: '700' }}>
          CUSTOM ARTIFACT ACTIVE
        </span>
        <strong style={{ color: '#f8fafc', fontFamily: 'var(--lab-font-mono)' }}>
          {rawInspection?.filename || active.modality}
        </strong>
        <span style={{ color: 'var(--lab-text-secondary)' }}>
          Modality: <b style={{ color: '#00e5ff' }}>{active.modality}</b>
        </span>
        {meta.n_samples && (
          <span style={{ color: 'var(--lab-text-secondary)' }}>
            {meta.n_samples} rows × {meta.original_dims}D → <b>{meta.reduced_dims}Q</b> ({meta.explained_variance_pct}% var retained)
          </span>
        )}
        {meta.count && (
          <span style={{ color: 'var(--lab-text-secondary)' }}>
            {meta.count} images ({meta.height}×{meta.width})
          </span>
        )}
        {meta.n_nodes && (
          <span style={{ color: 'var(--lab-text-secondary)' }}>
            {meta.n_nodes} nodes · {meta.n_edges ?? 0} edges
          </span>
        )}
        {meta.norb && (
          <span style={{ color: 'var(--lab-text-secondary)' }}>
            FCIDUMP {meta.norb} orbitals / {meta.nelec}e⁻ ({meta.n_qubits_jordan_wigner}Q JW)
          </span>
        )}
        {meta.n_detectors && (
          <span style={{ color: 'var(--lab-text-secondary)' }}>
            Stim {meta.n_qubits}Q · {meta.n_detectors} detectors
          </span>
        )}
        {meta.warning && (
          <span style={{ color: '#fbbf24', fontWeight: '600' }}>⚠ {meta.warning}</span>
        )}
      </div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <button type="button" className="lab-toggle-btn" onClick={onOpenUploader} style={{ fontSize: '0.68rem', padding: '4px 10px' }}>
          Change / Inspect
        </button>
        <button type="button" className="lab-toggle-btn" onClick={onClear} style={{ fontSize: '0.68rem', padding: '4px 10px', color: '#f87171' }}>
          Reset to Presets
        </button>
      </div>
    </div>
  );
}

export default function UniversalInputDrawer({ isOpen, onClose, onPrepared }) {
  const fileRef = useRef(null);
  const { setRawInspection, setPreparedArtifact } = useResearchArtifact();

  const [modalityHint, setModalityHint] = useState('auto');
  const [imageSize, setImageSize] = useState(16);
  const [rgbMode, setRgbMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [inspection, setInspection] = useState(null);
  const [backendUrlInput, setBackendUrlInput] = useState(() => getSavedBackendUrl());
  const [backendSavedMsg, setBackendSavedMsg] = useState(null);

  // Tabular mapping controls
  const [targetCol, setTargetCol] = useState('');
  const [featureCols, setFeatureCols] = useState([]);
  const [nQubits, setNQubits] = useState(4);
  const [reduction, setReduction] = useState('pca');
  const [scalerType, setScalerType] = useState('minmax_sym');
  const [taskHint, setTaskHint] = useState('auto');

  if (!isOpen) return null;

  const handleFilesSelected = async (files) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await inspectUploadedFiles(files, {
        modalityHint,
        imageSize,
        rgb: rgbMode
      });
      setInspection(res);
      setRawInspection(res);
      if (res.modality === 'tabular') {
        setTargetCol(res.suggestedTarget || '');
        setFeatureCols(res.suggestedFeatures || []);
      }
      if (res.modality !== 'tabular' && res.modality !== 'scientific') {
        const prep = await prepareIngestedArtifact({ artifact_id: res.artifact_id });
        setPreparedArtifact(prep);
        if (onPrepared) onPrepared(prep, res);
      }
    } catch (e) {
      setError(e.message || 'Upload inspection failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyPrepare = async () => {
    if (!inspection) return;
    setBusy(true);
    setError(null);
    try {
      const prep = await prepareIngestedArtifact({
        artifact_id: inspection.artifact_id,
        target_column: targetCol || null,
        feature_columns: featureCols.length ? featureCols : null,
        n_qubits: nQubits,
        reduction,
        scaler_type: scalerType,
        task_hint: taskHint
      });
      setPreparedArtifact(prep);
      if (onPrepared) onPrepared(prep, inspection);
      onClose();
    } catch (e) {
      setError(e.message || 'Preprocessing failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.78)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
        padding: '20px'
      }}
    >
      <div
        style={{
          background: '#050608',
          border: '1px solid rgba(0, 229, 255, 0.35)',
          borderRadius: '10px',
          width: '840px',
          maxWidth: '96vw',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#e6edf3'
        }}
      >
        <div style={{ padding: '14px 20px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '700', color: '#00e5ff' }}>
              Universal Researcher Input Studio (FastAPI Multi-Format Hub)
            </h3>
            <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
              Supports .csv .xlsx .parquet .npy .npz .mtx .h5 .pt .png/.zip .gml .bif .edf .xyz .fcidump .qasm .stim .onnx
            </div>
          </div>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '1.2rem', cursor: 'pointer' }}>
            ✕
          </button>
        </div>

        <div style={{ padding: '16px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', padding: '8px 10px', borderRadius: '6px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <span style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: '600' }}>FastAPI Backend URL:</span>
            <input
              type="text"
              value={backendUrlInput}
              onChange={(e) => setBackendUrlInput(e.target.value)}
              placeholder="e.g. https://your-tunnel-or-server.example.com (blank = auto/localhost)"
              style={{ flex: 1, minWidth: '220px', background: '#050507', border: '1px solid var(--lab-border)', color: '#f8fafc', borderRadius: '4px', padding: '4px 8px', fontSize: '0.7rem', fontFamily: 'var(--lab-font-mono)' }}
            />
            <button
              type="button"
              className="lab-toggle-btn"
              onClick={() => {
                setSavedBackendUrl(backendUrlInput);
                setBackendSavedMsg(backendUrlInput.trim() ? `Saved: ${backendUrlInput.trim()}` : 'Reset to auto-detect');
              }}
              style={{ fontSize: '0.68rem', padding: '4px 10px' }}
            >
              Save URL
            </button>
            {backendSavedMsg && <span style={{ fontSize: '0.64rem', color: '#34d399' }}>{backendSavedMsg}</span>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Modality Hint:
              <select className="lab-select" value={modalityHint} onChange={(e) => setModalityHint(e.target.value)} style={{ width: '100%', marginTop: '4px' }}>
                <option value="auto">Auto-Detect from File</option>
                <option value="tabular">Tabular / Time-Series / Logs</option>
                <option value="qfl_shards">Multi-Shard CSV/NPY (QFL Clients)</option>
                <option value="vision">Vision Batch / Map (.png/.zip/.pgm)</option>
                <option value="scientific">Scientific Tensor/Matrix (.npy/.mtx/.h5/.pt)</option>
                <option value="graph_causal">Graph / DAG / Ising (.gml/.bif/.dot/.json)</option>
                <option value="nlp">DisCoCat NLP Corpus (.txt/.csv)</option>
                <option value="chem_bio">Chem / Bio (.xyz/.pdb/.fcidump/.edf)</option>
                <option value="quantum_native">Quantum-Native (.qasm/.stim/.dem/.onnx)</option>
              </select>
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Image Patch Size:
              <select className="lab-select" value={imageSize} onChange={(e) => setImageSize(Number(e.target.value))} style={{ width: '100%', marginTop: '4px' }}>
                <option value={8}>8×8 (Fast NISQ)</option>
                <option value={16}>16×16 (FRQI / MCRQI / Adversarial)</option>
                <option value={28}>28×28 (MNIST / MedMNIST)</option>
                <option value={32}>32×32 (Low-Depth 10Q)</option>
              </select>
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)', display: 'flex', alignItems: 'center', gap: '8px', marginTop: '18px' }}>
              <input type="checkbox" checked={rgbMode} onChange={(e) => setRgbMode(e.target.checked)} />
              Preserve RGB (3 channels)
            </label>
          </div>

          <div
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFilesSelected(e.dataTransfer.files);
            }}
            style={{
              border: '2px dashed rgba(0, 229, 255, 0.35)',
              borderRadius: '8px',
              padding: '22px',
              textAlign: 'center',
              cursor: 'pointer',
              background: 'rgba(0, 229, 255, 0.03)'
            }}
          >
            <input
              ref={fileRef}
              type="file"
              multiple
              accept={ALL_ACCEPTED_EXTENSIONS}
              style={{ display: 'none' }}
              onChange={(e) => handleFilesSelected(e.target.files)}
            />
            <div style={{ fontSize: '0.84rem', fontWeight: '600', color: '#f8fafc' }}>
              {busy ? 'Inspecting & Preprocessing via FastAPI...' : 'Drop 1 or multiple files here (e.g. .csv, .xlsx, .png folder, .npy, .mtx, .bif, .stim, .fcidump) or Click to Browse'}
            </div>
            <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: '4px' }}>
              Leakage-free split + train-only PCA/Scaler + classical baseline comparison runs automatically on backend.
            </div>
          </div>

          {error && (
            <div style={{ padding: '8px 12px', borderRadius: '6px', background: 'rgba(239, 68, 68, 0.14)', border: '1px solid rgba(239,68,68,0.4)', color: '#fca5a5', fontSize: '0.74rem' }}>
              {error}
            </div>
          )}

          {inspection && (
            <div className="lab-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ fontSize: '0.78rem', fontWeight: '700', color: '#34d399' }}>
                  Inspected: {inspection.filename || inspection.modality} ({inspection.modality})
                  {inspection.browser_fallback && (
                    <span style={{ marginLeft: '8px', fontSize: '0.62rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(245, 158, 11, 0.16)', color: '#fbbf24' }}>
                      Browser Local Mode (No FastAPI URL)
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                  {(inspection.target_labs || []).map((lab) => (
                    <span key={lab} style={{ fontSize: '0.62rem', padding: '2px 7px', borderRadius: '4px', background: 'rgba(56,189,248,0.14)', color: '#38bdf8', fontFamily: 'var(--lab-font-mono)' }}>
                      {lab}
                    </span>
                  ))}
                </div>
              </div>

              {(inspection.modality === 'tabular' || inspection.modality === 'scientific') && (
                <>
                  {inspection.columns && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                        Target Column (y):
                        <select className="lab-select" value={targetCol} onChange={(e) => setTargetCol(e.target.value)} style={{ width: '100%', marginTop: '4px' }}>
                          <option value="">(Unsupervised / Clustering)</option>
                          {inspection.columns.map((c) => (
                            <option key={c.name} value={c.name}>
                              {c.name} ({c.type}, {c.uniqueCount} unique)
                            </option>
                          ))}
                        </select>
                      </label>
                      <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                        Task Type:
                        <select className="lab-select" value={taskHint} onChange={(e) => setTaskHint(e.target.value)} style={{ width: '100%', marginTop: '4px' }}>
                          <option value="auto">Auto-Detect</option>
                          <option value="classification">Classification (Binary / Multi-Class)</option>
                          <option value="regression">Regression (Continuous)</option>
                          <option value="unsupervised">Unsupervised / Anomaly</option>
                        </select>
                      </label>
                    </div>
                  )}

                  {inspection.columns && (
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)', marginBottom: '4px' }}>
                        Feature Columns ({featureCols.length} selected):
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '95px', overflowY: 'auto' }}>
                        {inspection.columns
                          .filter((c) => c.name !== targetCol)
                          .map((c) => {
                            const active = featureCols.includes(c.name);
                            return (
                              <button
                                key={c.name}
                                type="button"
                                className={`lab-toggle-btn ${active ? 'active' : ''}`}
                                onClick={() => setFeatureCols((prev) => (active ? prev.filter((x) => x !== c.name) : [...prev, c.name]))}
                                style={{ fontSize: '0.66rem', padding: '3px 8px' }}
                              >
                                {c.name}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                    <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                      Qubit Register ({nQubits}Q):
                      <input type="range" min="2" max="10" value={nQubits} onChange={(e) => setNQubits(Number(e.target.value))} style={{ width: '100%', marginTop: '6px' }} />
                    </label>
                    <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                      Compression (Fit on Train Only):
                      <select className="lab-select" value={reduction} onChange={(e) => setReduction(e.target.value)} style={{ width: '100%', marginTop: '4px' }}>
                        <option value="pca">PCA Orthogonal Bottleneck</option>
                        <option value="top_variance">Top Variance Features</option>
                        <option value="truncated_svd">Truncated SVD</option>
                      </select>
                    </label>
                    <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                      Quantum Scaler:
                      <select className="lab-select" value={scalerType} onChange={(e) => setScalerType(e.target.value)} style={{ width: '100%', marginTop: '4px' }}>
                        <option value="minmax_sym">MinMax [-1, 1]</option>
                        <option value="angle">Angle [-π, π]</option>
                        <option value="minmax_unit">Unit [0, 1]</option>
                        <option value="l2">L2 Amplitude Norm</option>
                        <option value="standard">StandardScaler</option>
                      </select>
                    </label>
                  </div>
                </>
              )}

              {inspection.modality !== 'tabular' && inspection.modality !== 'scientific' && (
                <pre style={{ margin: 0, fontSize: '0.68rem', color: '#cbd5e1', background: '#090b10', padding: '10px', borderRadius: '6px', overflowX: 'auto' }}>
                  {JSON.stringify(inspection.meta || inspection, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>

        <div style={{ padding: '12px 20px', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button type="button" className="lab-toggle-btn" onClick={onClose}>
            Close
          </button>
          {inspection && (inspection.modality === 'tabular' || inspection.modality === 'scientific') && (
            <button type="button" className="lab-action-btn primary" onClick={handleApplyPrepare} disabled={busy}>
              {busy ? 'Preparing...' : 'Apply Train-Only Preprocessing & Load Into Labs'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
