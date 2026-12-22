import React, { useState } from 'react';
import {
  PRIMARY_QML_SOURCES,
  fetchQmlDatasetFromSource,
  parseCifar10BinaryBuffer,
  parseIdxImagesBuffer
} from '../../../quantum-engine/labs/dataset-registry';

export default function DatasetCatalogModal({
  isOpen,
  onClose,
  numQubits = 4,
  scalerType = 'minmax_sym',
  onDatasetLoaded,
  onImagesLoaded
}) {
  const [activeSourceId, setActiveSourceId] = useState('uci');
  const [selectedDatasetId, setSelectedDatasetId] = useState('53');
  const [customIdInput, setCustomIdInput] = useState('');
  const [maxSamples, setMaxSamples] = useState(150);
  const [pcaDims, setPcaDims] = useState(numQubits);
  const [circuitDepth, setCircuitDepth] = useState(4);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [previewInfo, setPreviewInfo] = useState(null);

  if (!isOpen) return null;

  const activeSource = PRIMARY_QML_SOURCES.find(s => s.id === activeSourceId) || PRIMARY_QML_SOURCES[0];

  const handleSelectSource = (srcId) => {
    setActiveSourceId(srcId);
    const found = PRIMARY_QML_SOURCES.find(s => s.id === srcId);
    if (found?.datasets?.[0]) {
      setSelectedDatasetId(found.datasets[0].id);
    }
    setCustomIdInput('');
    setErrorMsg(null);
    setPreviewInfo(null);
  };

  const handleLoadDataset = async () => {
    const effectiveId = customIdInput.trim() || selectedDatasetId;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const result = await fetchQmlDatasetFromSource({
        source: activeSourceId,
        datasetId: effectiveId,
        maxSamples,
        pcaDims: activeSourceId === 'uci' && effectiveId === '53' ? null : pcaDims,
        circuitDepth,
        scalerType
      });
      setPreviewInfo(result);
      if (onDatasetLoaded) onDatasetLoaded(result);
      if (result.images && result.images.length > 0 && onImagesLoaded) {
        onImagesLoaded(result);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load dataset.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLocalBinaryUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const buf = await file.arrayBuffer();
      if (file.name.endsWith('.bin')) {
        const parsed = parseCifar10BinaryBuffer(buf, 32);
        const payload = {
          source: 'cifar10_local_bin',
          dataset_id: file.name,
          title: `CIFAR-10 Binary (${file.name})`,
          images: parsed.images,
          y: parsed.labels,
          class_names: parsed.classNames,
          image_shape: parsed.shape,
          sample_count: parsed.images.length
        };
        setPreviewInfo(payload);
        if (onImagesLoaded) onImagesLoaded(payload);
      } else {
        const parsed = parseIdxImagesBuffer(buf, 32);
        const payload = {
          source: 'idx_local_ubyte',
          dataset_id: file.name,
          title: `IDX3 Images (${file.name})`,
          images: parsed.images,
          y: parsed.images.map((_, i) => i % 2),
          class_names: ['Class 0', 'Class 1'],
          image_shape: parsed.shape,
          sample_count: parsed.images.length
        };
        setPreviewInfo(payload);
        if (onImagesLoaded) onImagesLoaded(payload);
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
    e.target.value = '';
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(0, 0, 0, 0.86)',
      backdropFilter: 'blur(6px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1100,
      padding: '20px'
    }}>
      <div style={{
        background: 'var(--lab-bg-panel)',
        border: '1px solid var(--lab-border)',
        borderRadius: '8px',
        width: '100%',
        maxWidth: '980px',
        maxHeight: '90vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{
          padding: '14px 20px',
          borderBottom: '1px solid var(--lab-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div>
            <div style={{ fontSize: '1rem', fontWeight: '700', color: '#f4f4f5' }}>
              University QML Benchmark & Dataset Catalog (6 Primary Repositories)
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)', marginTop: '2px' }}>
              Real datasets fetched via FastAPI + PennyLane/UCI/OpenML/IDX/CIFAR-10 loaders (offline UCI Iris #53 & local .bin/.ubyte supported)
            </div>
          </div>
          <button
            onClick={onClose}
            className="lab-action-btn"
            style={{ padding: '4px 10px', fontSize: '0.75rem' }}
          >
            Close
          </button>
        </div>

        {/* Body */}
        <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', flex: 1, overflow: 'hidden' }}>
          {/* Left Source List */}
          <div style={{
            borderRight: '1px solid var(--lab-border)',
            padding: '12px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            background: '#08080a'
          }}>
            {PRIMARY_QML_SOURCES.map(src => (
              <button
                key={src.id}
                onClick={() => handleSelectSource(src.id)}
                style={{
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  border: activeSourceId === src.id ? '1px solid var(--lab-cyan)' : '1px solid var(--lab-border)',
                  background: activeSourceId === src.id ? 'rgba(0, 229, 255, 0.08)' : 'var(--lab-bg-subpanel)',
                  color: '#f4f4f5',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: '700' }}>{src.name}</span>
                  <span style={{
                    fontSize: '0.6rem',
                    fontFamily: 'var(--lab-font-mono)',
                    padding: '1px 5px',
                    borderRadius: '4px',
                    background: 'rgba(255,255,255,0.08)',
                    color: 'var(--lab-cyan)'
                  }}>
                    {src.badge}
                  </span>
                </div>
                <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)', marginTop: '4px', wordBreak: 'break-all' }}>
                  {src.url.replace('https://', '')}
                </div>
              </button>
            ))}

            <div style={{
              marginTop: 'auto',
              padding: '10px',
              borderRadius: '6px',
              border: '1px dashed var(--lab-border)',
              background: 'var(--lab-bg-subpanel)'
            }}>
              <div style={{ fontSize: '0.7rem', fontWeight: '600', color: '#f4f4f5', marginBottom: '4px' }}>
                Direct Local Binary Upload
              </div>
              <div style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)', marginBottom: '8px' }}>
                Drop CIFAR-10 <code>.bin</code> (3073B/img) or IDX3 <code>.ubyte</code> image files directly in browser.
              </div>
              <label className="lab-action-btn" style={{ width: '100%', justifyContent: 'center', fontSize: '0.7rem', cursor: 'pointer' }}>
                <span>Load .bin / .ubyte</span>
                <input type="file" accept=".bin,.ubyte,.idx3-ubyte" style={{ display: 'none' }} onChange={handleLocalBinaryUpload} />
              </label>
            </div>
          </div>

          {/* Right Dataset Selection & Config */}
          <div style={{ padding: '16px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '0.96rem', color: '#f4f4f5' }}>{activeSource.name}</h3>
                <a href={activeSource.url} target="_blank" rel="noreferrer" style={{ fontSize: '0.68rem', color: 'var(--lab-cyan)' }}>
                  {activeSource.url}
                </a>
              </div>
              {(activeSourceId === 'uci' || activeSourceId === 'openml') && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
                    Custom {activeSourceId.toUpperCase()} ID:
                  </span>
                  <input
                    type="text"
                    placeholder={activeSourceId === 'uci' ? 'e.g. 53' : 'e.g. 31'}
                    value={customIdInput}
                    onChange={(e) => setCustomIdInput(e.target.value)}
                    style={{
                      width: '90px',
                      padding: '4px 8px',
                      borderRadius: '4px',
                      border: '1px solid var(--lab-border)',
                      background: 'var(--lab-bg-input)',
                      color: '#f4f4f5',
                      fontSize: '0.74rem',
                      fontFamily: 'var(--lab-font-mono)'
                    }}
                  />
                </div>
              )}
            </div>

            {/* Dataset Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
              {activeSource.datasets.map(ds => {
                const isSelected = !customIdInput.trim() && selectedDatasetId === ds.id;
                return (
                  <button
                    key={ds.id}
                    onClick={() => { setSelectedDatasetId(ds.id); setCustomIdInput(''); }}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: '6px',
                      border: isSelected ? '1px solid var(--lab-emerald)' : '1px solid var(--lab-border)',
                      background: isSelected ? 'rgba(16, 185, 129, 0.08)' : 'var(--lab-bg-subpanel)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '0.76rem', fontWeight: '700', color: '#f4f4f5' }}>{ds.name}</span>
                      {ds.offlineReady && (
                        <span style={{ fontSize: '0.58rem', padding: '1px 5px', borderRadius: '4px', background: 'rgba(16,185,129,0.2)', color: '#34d399' }}>
                          BUILT-IN
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.67rem', color: 'var(--lab-text-muted)', marginTop: '4px', lineHeight: 1.35 }}>
                      {ds.desc}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Ingestion Parameters */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '10px',
              padding: '12px',
              borderRadius: '6px',
              border: '1px solid var(--lab-border)',
              background: '#08080a'
            }}>
              <div>
                <label className="lab-label" style={{ fontSize: '0.68rem' }}>Max Samples: {maxSamples}</label>
                <input
                  type="range"
                  min="40"
                  max="500"
                  step="10"
                  value={maxSamples}
                  onChange={(e) => setMaxSamples(Number(e.target.value))}
                  className="lab-slider"
                />
              </div>
              <div>
                <label className="lab-label" style={{ fontSize: '0.68rem' }}>PCA Target Dims: {pcaDims}</label>
                <input
                  type="range"
                  min="2"
                  max="12"
                  step="1"
                  value={pcaDims}
                  onChange={(e) => setPcaDims(Number(e.target.value))}
                  className="lab-slider"
                />
              </div>
              {activeSourceId === 'low_depth_images' ? (
                <div>
                  <label className="lab-label" style={{ fontSize: '0.68rem' }}>FRQI Circuit Depth</label>
                  <select className="lab-select" value={circuitDepth} onChange={(e) => setCircuitDepth(Number(e.target.value))}>
                    <option value={4}>Depth 4 (Fast NISQ)</option>
                    <option value={8}>Depth 8 (High Fidelity)</option>
                  </select>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button
                    className="lab-action-btn primary"
                    onClick={handleLoadDataset}
                    disabled={isLoading}
                    style={{ width: '100%', justifyContent: 'center', padding: '8px' }}
                  >
                    {isLoading ? 'Fetching Real Data...' : 'Load Into QML Workbench'}
                  </button>
                </div>
              )}
            </div>

            {activeSourceId === 'low_depth_images' && (
              <button
                className="lab-action-btn primary"
                onClick={handleLoadDataset}
                disabled={isLoading}
                style={{ width: '100%', justifyContent: 'center', padding: '9px' }}
              >
                {isLoading ? 'Fetching PennyLane Low-Depth Circuits...' : 'Load Low-Depth Quantum Circuit Dataset'}
              </button>
            )}

            {errorMsg && (
              <div style={{
                padding: '10px 12px',
                borderRadius: '6px',
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                color: '#fca5a5',
                fontSize: '0.73rem'
              }}>
                {errorMsg}
              </div>
            )}

            {previewInfo && (
              <div style={{
                padding: '12px',
                borderRadius: '6px',
                background: 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                fontSize: '0.72rem',
                color: '#d1fae5'
              }}>
                <div style={{ fontWeight: '700', marginBottom: '4px' }}>
                  Loaded: {previewInfo.title || previewInfo.dataset_id} ({previewInfo.sample_count} samples)
                </div>
                <div style={{ fontFamily: 'var(--lab-font-mono)', fontSize: '0.67rem', color: '#a7f3d0' }}>
                  Classes: {(previewInfo.class_names || []).join(', ')} · Features: {previewInfo.feature_count || previewInfo.image_shape?.join('x')}
                  {previewInfo.total_gate_count ? ` · Circuit Gates: ${previewInfo.total_gate_count}` : ''}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
