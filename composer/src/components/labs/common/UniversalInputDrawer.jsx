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
      style={{
        padding: '7px 12px',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        borderRadius: '6px',
        border: '1px solid #93c5fd',
        background: '#eff6ff',
        color: '#0f172a',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', fontSize: '11px' }}>
        <span style={{ padding: '2px 8px', borderRadius: '999px', background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', fontWeight: 700, fontSize: '10px' }}>
          CUSTOM ARTIFACT ACTIVE
        </span>
        <strong style={{ color: '#0f172a', fontFamily: 'var(--lab-font-mono)' }}>
          {rawInspection?.filename || active.filenames?.[0] || active.modality}
        </strong>
        <span style={{ color: '#475569' }}>
          Modality: <b style={{ color: '#1d4ed8' }}>{active.modality}</b>
        </span>
        {meta.n_samples && (
          <span style={{ color: '#475569' }}>
            {meta.n_samples} rows × {meta.original_dims}D → <b>{meta.reduced_dims}Q</b> ({meta.explained_variance_pct}% var)
          </span>
        )}
        {meta.count && (
          <span style={{ color: '#475569' }}>
            {meta.count} {meta.count === 1 ? 'image' : 'images'} ({meta.height}×{meta.width}{meta.is_rgb ? ' RGB' : ' Gray'})
          </span>
        )}
        {meta.n_nodes && (
          <span style={{ color: '#475569' }}>
            {meta.n_nodes} nodes · {meta.n_edges ?? 0} edges
          </span>
        )}
        {meta.norb && (
          <span style={{ color: '#475569' }}>
            FCIDUMP {meta.norb} orbitals / {meta.nelec}e⁻ ({meta.n_qubits_jordan_wigner}Q JW)
          </span>
        )}
        {meta.n_detectors && (
          <span style={{ color: '#475569' }}>
            Stim {meta.n_qubits}Q · {meta.n_detectors} detectors
          </span>
        )}
        {meta.warning && (
          <span style={{ color: '#b45309', fontWeight: 600 }}>⚠ {meta.warning}</span>
        )}
      </div>
      <div style={{ display: 'flex', gap: '6px' }}>
        <button type="button" onClick={onOpenUploader} style={{ padding: '3px 9px', fontSize: '10.5px', fontWeight: 600, background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '4px', color: '#0f172a', cursor: 'pointer' }}>
          Change / Inspect
        </button>
        <button type="button" onClick={onClear} style={{ padding: '3px 9px', fontSize: '10.5px', fontWeight: 600, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '4px', color: '#b91c1c', cursor: 'pointer' }}>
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
  const [pendingPrep, setPendingPrep] = useState(null);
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
    setPendingPrep(null);
    try {
      const res = await inspectUploadedFiles(files, {
        modalityHint,
        imageSize,
        rgb: rgbMode,
      });
      setInspection(res);
      setRawInspection(res);
      if (res.modality === 'tabular') {
        setTargetCol(res.suggestedTarget || '');
        setFeatureCols(res.suggestedFeatures || []);
      } else {
        const prep = await prepareIngestedArtifact({ artifact_id: res.artifact_id });
        const enriched = {
          ...prep,
          previews: prep.previews || res.previews || [],
          image_preview: prep.image_preview || res.previews?.[0] || null,
          filenames: prep.filenames || res.filenames || [],
        };
        setPendingPrep(enriched);
        setPreparedArtifact(enriched);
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
      if (inspection.modality !== 'tabular' && inspection.modality !== 'scientific') {
        const out = pendingPrep || {
          prepared_id: inspection.artifact_id,
          artifact_id: inspection.artifact_id,
          modality: inspection.modality,
          meta: inspection.meta || {},
          previews: inspection.previews || [],
          image_preview: inspection.previews?.[0] || null,
          filenames: inspection.filenames || [],
        };
        setPreparedArtifact(out);
        if (onPrepared) onPrepared(out, inspection);
        onClose();
        return;
      }

      const prep = await prepareIngestedArtifact({
        artifact_id: inspection.artifact_id,
        target_column: targetCol || null,
        feature_columns: featureCols.length ? featureCols : null,
        n_qubits: nQubits,
        reduction,
        scaler_type: scalerType,
        task_hint: taskHint,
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

  const labelStyle = { fontSize: '11px', fontWeight: 600, color: '#334155', display: 'block' };
  const inputStyle = {
    width: '100%',
    marginTop: '4px',
    background: '#ffffff',
    border: '1px solid #cbd5e1',
    color: '#0f172a',
    borderRadius: '4px',
    padding: '5px 8px',
    fontSize: '11.5px',
    boxSizing: 'border-box',
  };

  const previewGrid = inspection?.previews?.[0] || pendingPrep?.image_preview || null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.45)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
        padding: '20px',
        colorScheme: 'light',
      }}
    >
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #cbd5e1',
          borderRadius: '10px',
          width: '860px',
          maxWidth: '96vw',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#0f172a',
          boxShadow: '0 24px 60px rgba(15, 23, 42, 0.22)',
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        }}
      >
        {/* Header */}
        <div style={{ padding: '14px 20px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#0f172a' }}>
              Universal Input Studio
            </h3>
            <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>
              Supports .csv, .xlsx, .parquet, .npy, .npz, .mtx, .h5, .png, .jpg, .zip, .gml, .bif, .xyz, .fcidump, .qasm, .stim
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '4px', color: '#334155', fontSize: '12px', fontWeight: 600, padding: '4px 10px', cursor: 'pointer' }}
          >
            Close
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '16px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px', background: '#ffffff' }}>
          {/* Backend URL */}
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', padding: '8px 10px', borderRadius: '6px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
            <span style={{ fontSize: '11px', color: '#475569', fontWeight: 600 }}>FastAPI Backend URL:</span>
            <input
              type="text"
              value={backendUrlInput}
              onChange={(e) => setBackendUrlInput(e.target.value)}
              placeholder="Blank = auto (localhost:8000)"
              style={{ flex: 1, minWidth: '220px', background: '#ffffff', border: '1px solid #cbd5e1', color: '#0f172a', borderRadius: '4px', padding: '4px 8px', fontSize: '11px', fontFamily: 'var(--lab-font-mono)' }}
            />
            <button
              type="button"
              onClick={() => {
                setSavedBackendUrl(backendUrlInput);
                setBackendSavedMsg(backendUrlInput.trim() ? `Saved: ${backendUrlInput.trim()}` : 'Reset to auto-detect');
              }}
              style={{ fontSize: '11px', fontWeight: 600, padding: '4px 10px', background: '#ffffff', border: '1px solid #cbd5e1', color: '#1e293b', borderRadius: '4px', cursor: 'pointer' }}
            >
              Save URL
            </button>
            {backendSavedMsg && <span style={{ fontSize: '11px', color: '#047857', fontWeight: 600 }}>{backendSavedMsg}</span>}
          </div>

          {/* Options */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', alignItems: 'end' }}>
            <label style={labelStyle}>
              Modality Hint
              <select value={modalityHint} onChange={(e) => setModalityHint(e.target.value)} style={inputStyle}>
                <option value="auto">Auto-Detect from File</option>
                <option value="tabular">Tabular / Time-Series / Logs</option>
                <option value="qfl_shards">Multi-Shard CSV/NPY (QFL)</option>
                <option value="vision">Vision / Image (.png/.jpg/.zip)</option>
                <option value="scientific">Matrix / Tensor (.npy/.mtx/.h5)</option>
                <option value="graph_causal">Graph / DAG (.gml/.bif/.json)</option>
                <option value="nlp">Text / NLP Corpus (.txt/.csv)</option>
                <option value="chem_bio">Chem / Bio (.xyz/.pdb/.fcidump)</option>
                <option value="quantum_native">Quantum-Native (.qasm/.stim)</option>
              </select>
            </label>
            <label style={labelStyle}>
              Image Patch Size
              <select value={imageSize} onChange={(e) => setImageSize(Number(e.target.value))} style={inputStyle}>
                <option value={8}>8×8 (Fast NISQ)</option>
                <option value={16}>16×16 (FRQI / MCRQI / QCNN)</option>
                <option value={28}>28×28 (MNIST / MedMNIST)</option>
                <option value={32}>32×32 (Low-Depth 10Q)</option>
              </select>
            </label>
            <label style={{ fontSize: '11.5px', color: '#334155', display: 'flex', alignItems: 'center', gap: '8px', paddingBottom: '6px', cursor: 'pointer' }}>
              <input type="checkbox" checked={rgbMode} onChange={(e) => setRgbMode(e.target.checked)} style={{ accentColor: '#2563eb' }} />
              Preserve RGB (3 channels)
            </label>
          </div>

          {/* Dropzone */}
          <div
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFilesSelected(e.dataTransfer.files);
            }}
            style={{
              border: '2px dashed #60a5fa',
              borderRadius: '8px',
              padding: '24px 16px',
              textAlign: 'center',
              cursor: 'pointer',
              background: '#eff6ff',
              transition: 'background 0.15s',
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
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#1e3a8a' }}>
              {busy ? 'Inspecting & preprocessing file…' : 'Drop files here or click to browse (.csv, .xlsx, .png, .npy, .mtx, .h5, .xyz)'}
            </div>
            <div style={{ fontSize: '11px', color: '#475569', marginTop: '4px' }}>
              Leakage-free train-only PCA &amp; scaling applied automatically for tabular datasets; images load into Quanvolution QCNN.
            </div>
          </div>

          {error && (
            <div style={{ padding: '10px 12px', borderRadius: '6px', background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '12px' }}>
              {error}
            </div>
          )}

          {/* Inspection Card */}
          {inspection && (
            <div style={{ padding: '12px 14px', borderRadius: '6px', background: '#f8fafc', border: '1px solid #d8e0ea', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#047857' }}>
                  Inspected: {inspection.filename || inspection.filenames?.[0] || inspection.modality} ({inspection.modality})
                  {inspection.browser_fallback && (
                    <span style={{ marginLeft: '8px', fontSize: '10px', padding: '2px 7px', borderRadius: '999px', background: '#fffbeb', border: '1px solid #fde68a', color: '#b45309' }}>
                      Browser Local Mode
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                  {(inspection.target_labs || []).map((lab) => (
                    <span key={lab} style={{ fontSize: '10.5px', padding: '2px 8px', borderRadius: '4px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', fontFamily: 'var(--lab-font-mono)' }}>
                      {lab}
                    </span>
                  ))}
                </div>
              </div>

              {(inspection.modality === 'tabular' || inspection.modality === 'scientific') && (
                <>
                  {inspection.columns && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <label style={labelStyle}>
                        Target Column (y)
                        <select value={targetCol} onChange={(e) => setTargetCol(e.target.value)} style={inputStyle}>
                          <option value="">(Unsupervised / Clustering)</option>
                          {inspection.columns.map((c) => (
                            <option key={c.name} value={c.name}>
                              {c.name} ({c.type}, {c.uniqueCount} unique)
                            </option>
                          ))}
                        </select>
                      </label>
                      <label style={labelStyle}>
                        Task Type
                        <select value={taskHint} onChange={(e) => setTaskHint(e.target.value)} style={inputStyle}>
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
                      <div style={{ fontSize: '11px', fontWeight: 600, color: '#334155', marginBottom: '5px' }}>
                        Feature Columns ({featureCols.length} selected)
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', maxHeight: '96px', overflowY: 'auto' }}>
                        {inspection.columns
                          .filter((c) => c.name !== targetCol)
                          .map((c) => {
                            const active = featureCols.includes(c.name);
                            return (
                              <button
                                key={c.name}
                                type="button"
                                onClick={() => setFeatureCols((prev) => (active ? prev.filter((x) => x !== c.name) : [...prev, c.name]))}
                                style={{
                                  fontSize: '11px',
                                  padding: '3px 9px',
                                  borderRadius: '4px',
                                  border: `1px solid ${active ? '#2563eb' : '#cbd5e1'}`,
                                  background: active ? '#eff6ff' : '#ffffff',
                                  color: active ? '#1d4ed8' : '#334155',
                                  fontWeight: active ? 600 : 400,
                                  cursor: 'pointer',
                                }}
                              >
                                {c.name}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                    <label style={labelStyle}>
                      Qubit Register: <span style={{ color: '#2563eb' }}>{nQubits}Q</span>
                      <input type="range" min="2" max="10" value={nQubits} onChange={(e) => setNQubits(Number(e.target.value))} style={{ width: '100%', marginTop: '8px', accentColor: '#2563eb' }} />
                    </label>
                    <label style={labelStyle}>
                      Dimensionality Reduction
                      <select value={reduction} onChange={(e) => setReduction(e.target.value)} style={inputStyle}>
                        <option value="pca">PCA Orthogonal Bottleneck</option>
                        <option value="top_variance">Top Variance Features</option>
                        <option value="truncated_svd">Truncated SVD</option>
                      </select>
                    </label>
                    <label style={labelStyle}>
                      Quantum Feature Scaler
                      <select value={scalerType} onChange={(e) => setScalerType(e.target.value)} style={inputStyle}>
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

              {inspection.modality === 'vision' && Array.isArray(previewGrid) && previewGrid.length > 0 && (
                <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ display: 'inline-grid', gridTemplateColumns: `repeat(${previewGrid[0].length}, ${previewGrid.length <= 16 ? 6 : 3}px)`, border: '1px solid #cbd5e1', borderRadius: '4px', overflow: 'hidden', background: '#0f172a' }}>
                    {previewGrid.flatMap((row, r) =>
                      row.map((val, c) => {
                        const v = Math.round(Math.max(0, Math.min(1, Number(val))) * 255);
                        return <div key={`${r}-${c}`} style={{ width: `${previewGrid.length <= 16 ? 6 : 3}px`, height: `${previewGrid.length <= 16 ? 6 : 3}px`, background: `rgb(${v},${v},${v})` }} />;
                      })
                    )}
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#334155', lineHeight: 1.5 }}>
                    <div><strong>Image patch ready:</strong> {previewGrid.length}×{previewGrid[0].length} grayscale</div>
                    <div>Click <strong>Load Into Lab</strong> below to apply it directly to the 4-qubit Quanvolution QCNN filter.</div>
                  </div>
                </div>
              )}

              {inspection.modality !== 'tabular' && inspection.modality !== 'scientific' && (
                <pre style={{ margin: 0, fontSize: '11px', color: '#0f172a', background: '#ffffff', border: '1px solid #e2e8f0', padding: '10px 12px', borderRadius: '6px', overflowX: 'auto', maxHeight: '180px', fontFamily: 'var(--lab-font-mono)' }}>
                  {JSON.stringify(inspection.meta || inspection, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: '12px 20px', background: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button
            type="button"
            onClick={onClose}
            style={{ padding: '6px 14px', fontSize: '12px', fontWeight: 500, background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '5px', color: '#334155', cursor: 'pointer' }}
          >
            Cancel
          </button>
          {inspection && (
            <button
              type="button"
              onClick={handleApplyPrepare}
              disabled={busy}
              style={{ padding: '6px 16px', fontSize: '12px', fontWeight: 600, background: '#2563eb', border: '1px solid #2563eb', borderRadius: '5px', color: '#ffffff', cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.6 : 1 }}
            >
              {busy
                ? 'Loading…'
                : inspection.modality === 'vision'
                  ? 'Load Image Into Quanvolution QCNN'
                  : inspection.modality === 'tabular' || inspection.modality === 'scientific'
                    ? 'Apply Preprocessing & Load Into Lab'
                    : 'Load Into Lab'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
