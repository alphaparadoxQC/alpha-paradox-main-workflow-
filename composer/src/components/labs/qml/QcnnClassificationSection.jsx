import React, { useState, useRef, useMemo } from 'react';
import {
  QUANVOLUTION_IMAGE_DATASETS,
  createCustomImageDataset,
  applyQcnnPooling
} from '../../../quantum-engine/labs/qml-engine';

async function downsampleImageToMatrix(file, size = 16) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const workSize = 128;
        const canvas = document.createElement('canvas');
        canvas.width = workSize;
        canvas.height = workSize;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        // Composite image onto canvas preserving aspect ratio (cover fill)
        ctx.clearRect(0, 0, workSize, workSize);
        const scale = Math.max(workSize / img.width, workSize / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const offX = (workSize - drawW) / 2;
        const offY = (workSize - drawH) / 2;
        ctx.drawImage(img, offX, offY, drawW, drawH);

        const previewCanvas = document.createElement('canvas');
        previewCanvas.width = 48;
        previewCanvas.height = 48;
        const pCtx = previewCanvas.getContext('2d');
        pCtx.fillStyle = '#09090b';
        pCtx.fillRect(0, 0, 48, 48);
        pCtx.drawImage(img, 0, 0, 48, 48);
        const previewUrl = previewCanvas.toDataURL('image/png');

        const raw = ctx.getImageData(0, 0, workSize, workSize).data;

        // Detect transparent dark-stroke images (e.g., handwritten PNGs on transparent alpha)
        let transparentPx = 0;
        let visibleLumaSum = 0;
        let visibleCount = 0;
        for (let p = 0; p < raw.length; p += 4) {
          const alpha = raw[p + 3] / 255;
          if (alpha < 0.2) {
            transparentPx++;
          } else {
            visibleLumaSum += (0.299 * raw[p] + 0.587 * raw[p + 1] + 0.114 * raw[p + 2]) / 255;
            visibleCount++;
          }
        }
        const useWhiteAlphaFallback = transparentPx > (workSize * workSize * 0.25) &&
          visibleCount > 0 && (visibleLumaSum / visibleCount) < 0.4;

        // Exact box-area downsampling across workSize x workSize -> size x size
        const blockW = workSize / size;
        const blockH = workSize / size;
        const rawMatrix = [];
        let minVal = Infinity;
        let maxVal = -Infinity;

        for (let r = 0; r < size; r++) {
          const row = [];
          const yStart = Math.floor(r * blockH);
          const yEnd = Math.min(workSize, Math.floor((r + 1) * blockH));
          for (let c = 0; c < size; c++) {
            const xStart = Math.floor(c * blockW);
            const xEnd = Math.min(workSize, Math.floor((c + 1) * blockW));
            let acc = 0;
            let cnt = 0;
            for (let py = yStart; py < yEnd; py++) {
              for (let px = xStart; px < xEnd; px++) {
                const idx = (py * workSize + px) * 4;
                const a = raw[idx + 3] / 255;
                let lum = (0.299 * raw[idx] + 0.587 * raw[idx + 1] + 0.114 * raw[idx + 2]) / 255;
                if (useWhiteAlphaFallback) {
                  lum = a * (1 - lum);
                } else {
                  lum = a * lum;
                }
                acc += lum;
                cnt++;
              }
            }
            const avg = cnt > 0 ? acc / cnt : 0;
            if (avg < minVal) minVal = avg;
            if (avg > maxVal) maxVal = avg;
            row.push(avg);
          }
          rawMatrix.push(row);
        }

        // Min-max contrast normalization so uploaded photos retain sharp dynamic contrast
        const span = maxVal - minVal;
        const matrix = rawMatrix.map(row =>
          row.map(v => {
            const norm = span > 0.015 ? (v - minVal) / span : v;
            return Number(Math.max(0, Math.min(1, norm)).toFixed(3));
          })
        );

        resolve({ matrix, previewUrl, fileName: file.name });
      };
      img.onerror = () => reject(new Error('Failed to load image file'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export default function QcnnClassificationSection({
  qcnnDatasetId,
  setQcnnDatasetId,
  qcnnBatchIndex,
  setQcnnBatchIndex,
  qcnnModelResult,
  onTrainQcnn,
  isTrainingQcnn,
  quanvResult,
  uploadResolution = 16,
  onCustomDatasetLoaded,
  onClearQcnnResult
}) {
  const fileInputRef = useRef(null);
  const [isProcessingImages, setIsProcessingImages] = useState(false);
  const [uploadStatus, setUploadStatus] = useState(null);
  const [labelVersion, setLabelVersion] = useState(0);

  const currentDataset = QUANVOLUTION_IMAGE_DATASETS[qcnnDatasetId] || QUANVOLUTION_IMAGE_DATASETS.mnist_01;
  const currentSample = currentDataset.samples[qcnnBatchIndex] || currentDataset.samples[0];

  const pooledResult = useMemo(() => {
    if (!quanvResult?.channels?.length) return null;
    return applyQcnnPooling(quanvResult.channels.map(ch => ch.matrix), 'max');
  }, [quanvResult]);

  const handleToggleSampleLabel = (e, idx) => {
    e.stopPropagation();
    if (qcnnDatasetId !== 'custom_upload' || !currentDataset?.samples?.[idx]) return;
    const nextLbl = currentDataset.samples[idx].label === 1 ? 0 : 1;
    currentDataset.samples[idx].label = nextLbl;
    if (Array.isArray(currentDataset.labels)) {
      currentDataset.labels[idx] = nextLbl;
    }
    setLabelVersion(v => v + 1);
    onClearQcnnResult?.();
  };

  const handleCustomImageFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setIsProcessingImages(true);
    setUploadStatus(`Extracting ${uploadResolution}×${uploadResolution} contrast-normalized matrices from ${files.length} image(s)...`);
    try {
      const matrices = [];
      const previews = [];
      const fileNames = [];
      const labels = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const { matrix, previewUrl, fileName } = await downsampleImageToMatrix(file, uploadResolution);
        matrices.push(matrix);
        previews.push(previewUrl);
        fileNames.push(fileName);
        const name = file.name.toLowerCase();
        const hasPosHint = name.includes('1') || name.includes('pos') || name.includes('defect') || name.includes('pneumonia') || name.includes('malignant') || name.includes('tumor');
        const hasNegHint = name.includes('0') || name.includes('neg') || name.includes('normal') || name.includes('benign') || name.includes('pass');
        labels.push(hasPosHint ? 1 : hasNegHint ? 0 : (files.length > 1 ? i % 2 : 1));
      }
      const customDataset = createCustomImageDataset(matrices, labels, `User Upload (${matrices.length} img${matrices.length > 1 ? 's' : ''})`);
      customDataset.samples.forEach((s, idx) => {
        s.previewUrl = previews[idx];
        s.fileName = fileNames[idx];
      });
      QUANVOLUTION_IMAGE_DATASETS.custom_upload = customDataset;
      setQcnnDatasetId('custom_upload');
      setQcnnBatchIndex(0);
      setLabelVersion(v => v + 1);
      onCustomDatasetLoaded?.(customDataset);
      setUploadStatus(`Loaded ${matrices.length} image(s) into ${uploadResolution}×${uploadResolution} quantum feature pipeline.`);
      setTimeout(() => setUploadStatus(null), 4000);
    } catch (err) {
      setUploadStatus(`Error: Image Processing Failed: ${err.message}`);
    } finally {
      setIsProcessingImages(false);
      e.target.value = '';
    }
  };

  const activePred = qcnnModelResult?.predictions?.[qcnnBatchIndex];
  const predLabel = activePred?.predictedLabel ?? activePred?.predClass;

  return (
    <div className="lab-card" style={{ marginTop: '1.25rem' }} data-label-ver={labelVersion}>
      <div className="lab-card-header" style={{ flexWrap: 'wrap', gap: '8px' }}>
        <span className="lab-card-title" style={{ marginRight: 'auto' }}>
          <span>QCNN Pipeline: Classical-Quantum Pooling &amp; Dense Classification Head</span>
        </span>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)', whiteSpace: 'nowrap' }}>Batch Dataset:</label>
          <select
            className="lab-select"
            value={qcnnDatasetId}
            onChange={(e) => {
              setQcnnDatasetId(e.target.value);
              setQcnnBatchIndex(0);
              onClearQcnnResult?.();
            }}
            style={{ fontSize: '0.72rem', padding: '3px 8px' }}
          >
            {Object.entries(QUANVOLUTION_IMAGE_DATASETS).map(([id, ds]) => (
              <option key={id} value={id}>
                {ds.name} ({ds.classes[0]} vs {ds.classes[1]})
              </option>
            ))}
          </select>

          <input
            type="file"
            ref={fileInputRef}
            multiple
            accept="image/*,.png,.jpg,.jpeg,.webp,.svg,.bmp"
            style={{ display: 'none' }}
            onChange={handleCustomImageFiles}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessingImages}
            className="lab-action-btn"
            style={{
              padding: '3px 10px',
              fontSize: '0.7rem',
              cursor: isProcessingImages ? 'wait' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              whiteSpace: 'nowrap'
            }}
          >
            <span>{isProcessingImages ? 'Processing...' : 'Upload Images'}</span>
          </button>
        </div>
      </div>

      {uploadStatus && (
        <div style={{
          margin: '0 0 10px 0',
          padding: '6px 10px',
          borderRadius: '4px',
          background: uploadStatus.startsWith('Error:') ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)',
          border: `1px solid ${uploadStatus.startsWith('Error:') ? 'rgba(239, 68, 68, 0.3)' : 'rgba(16, 185, 129, 0.3)'}`,
          fontSize: '0.72rem',
          color: uploadStatus.startsWith('Error:') ? '#ef4444' : '#34d399'
        }}>
          {uploadStatus}
        </div>
      )}

      <p style={{ fontSize: '0.74rem', color: 'var(--lab-text-secondary)', margin: '0 0 12px 0' }}>
        Solves the pipeline gap: Raw pixels ({currentSample.data.length}×{currentSample.data[0]?.length || currentSample.data.length}) → 4-qubit Quanvolution ({quanvResult.outWidth}×{quanvResult.outHeight}) → 2×2 Max-Pooling ({pooledResult ? `${pooledResult.pooledW}×${pooledResult.pooledH}×4 = ${pooledResult.flatFeatures.length}` : '—'} features) → Trainable Dense Layer → Binary Prediction.
      </p>

      {/* Batch Thumbnail Selector Strip */}
      <div style={{
        background: 'var(--lab-bg-subpanel)',
        padding: '8px 12px',
        borderRadius: '6px',
        border: '1px solid var(--lab-border)',
        marginBottom: '12px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
          <span style={{ fontSize: '0.7rem', fontWeight: '600', color: 'var(--lab-text-muted)' }}>
            BATCH IMAGES GALLERY — Select Sample to Inspect &amp; Predict{qcnnDatasetId === 'custom_upload' ? ' (click Class pill to toggle target label)' : ''}:
          </span>
          <span style={{ fontSize: '0.68rem', color: 'var(--lab-cyan)' }}>
            Selected: {currentSample.fileName ? `${currentSample.fileName}` : `Sample #${qcnnBatchIndex + 1}`} (Target: <b>{currentDataset.classes[currentSample.label]}</b>)
          </span>
        </div>

        <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
          {currentDataset.samples.map((s, idx) => {
            const gridDim = s.data.length || 8;
            const pxSize = gridDim >= 16 ? 2 : 3;
            return (
              <div
                key={`${s.id}-${s.fileName || idx}`}
                onClick={() => setQcnnBatchIndex(idx)}
                style={{
                  cursor: 'pointer',
                  padding: '4px',
                  borderRadius: '4px',
                  background: idx === qcnnBatchIndex ? 'rgba(0, 229, 255, 0.15)' : 'rgba(255, 255, 255, 0.03)',
                  border: idx === qcnnBatchIndex ? '2px solid #00E5FF' : '1px solid var(--lab-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '3px',
                  minWidth: '46px'
                }}
              >
                {s.previewUrl ? (
                  <img
                    src={s.previewUrl}
                    alt={s.fileName || `Sample ${idx + 1}`}
                    style={{ width: '32px', height: '32px', objectFit: 'cover', borderRadius: '2px', border: '1px solid rgba(255,255,255,0.12)' }}
                  />
                ) : (
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(${gridDim}, ${pxSize}px)`,
                    gridTemplateRows: `repeat(${gridDim}, ${pxSize}px)`,
                    background: '#000',
                    padding: '1px'
                  }}>
                    {s.data.map((row, rIdx) =>
                      row.map((val, c) => (
                        <div
                          key={`${rIdx}-${c}`}
                          style={{
                            background: `rgb(${Math.round(val * 255)}, ${Math.round(val * 255)}, ${Math.round(val * 255)})`
                          }}
                        />
                      ))
                    )}
                  </div>
                )}
                <span
                  onClick={qcnnDatasetId === 'custom_upload' ? (e) => handleToggleSampleLabel(e, idx) : undefined}
                  title={qcnnDatasetId === 'custom_upload' ? 'Click to toggle target label (Class 0 / Class 1)' : ''}
                  style={{
                    fontSize: '0.6rem',
                    color: idx === qcnnBatchIndex ? '#00E5FF' : '#8b949e',
                    fontWeight: '600',
                    padding: '1px 4px',
                    borderRadius: '3px',
                    background: qcnnDatasetId === 'custom_upload' ? 'rgba(255,255,255,0.06)' : 'transparent'
                  }}
                >
                  {currentDataset.classes[s.label]}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Grid: Max-Pooling Visualization + Dense Head Classifier */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
        {/* Left: 2x2 Max-Pooling Compression */}
        <div style={{
          background: 'var(--lab-bg-subpanel)',
          border: '1px solid var(--lab-border)',
          borderRadius: '6px',
          padding: '12px'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: '600', color: 'var(--lab-cyan)' }}>
              2×2 Classical Max-Pooling (Dimension Reduction)
            </span>
            <span style={{ fontSize: '0.66rem', fontFamily: 'monospace', color: 'var(--lab-emerald)' }}>
              {quanvResult.outWidth}×{quanvResult.outHeight} → {pooledResult ? `${pooledResult.pooledW}×${pooledResult.pooledH}×4 = ${pooledResult.flatFeatures.length}` : '0'} Features
            </span>
          </div>

          <p style={{ fontSize: '0.68rem', color: 'var(--lab-text-secondary)', margin: '0 0 10px 0' }}>
            Downsamples the four {quanvResult.outWidth}×{quanvResult.outHeight} quantum expectation maps into translation-invariant {pooledResult?.pooledW ?? 0}×{pooledResult?.pooledH ?? 0} feature patches for dense classification.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
            {quanvResult.channels.map((ch, chIdx) => {
              const poolMat = pooledResult?.pooledChannels?.[chIdx] || [];
              const pW = pooledResult?.pooledW || 3;
              return (
                <div key={ch.id} style={{
                  background: 'rgba(0, 0, 0, 0.4)',
                  border: '1px solid var(--lab-border)',
                  borderRadius: '4px',
                  padding: '6px',
                  textAlign: 'center'
                }}>
                  <div style={{ fontSize: '0.62rem', color: 'var(--lab-text-muted)', marginBottom: '4px' }}>
                    Pool Ch.{ch.id + 1}
                  </div>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(${pW}, 1fr)`,
                    gap: '1.5px',
                    height: '58px'
                  }}>
                    {poolMat.flatMap((row, rIdx) =>
                      Array.from(row).map((val, cIdx) => (
                        <div
                          key={`${rIdx}-${cIdx}`}
                          title={`Pooled (${rIdx},${cIdx}): ${val.toFixed(3)}`}
                          style={{
                            background: ch.id === 2
                              ? `rgba(16, 185, 129, ${(0.15 + val * 0.85).toFixed(2)})`
                              : ch.id === 1
                              ? `rgba(245, 158, 11, ${(0.15 + val * 0.85).toFixed(2)})`
                              : `rgba(56, 189, 248, ${(0.15 + val * 0.85).toFixed(2)})`,
                            borderRadius: '1px'
                          }}
                        />
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{
            marginTop: '10px',
            fontSize: '0.66rem',
            color: 'var(--lab-text-secondary)',
            display: 'flex',
            justifyContent: 'space-between'
          }}>
            <span>Bottleneck compression: <b>{quanvResult.outWidth * quanvResult.outHeight * 4} → {pooledResult?.flatFeatures.length ?? 0} floats</b></span>
            <span style={{ color: 'var(--lab-cyan)' }}>Live Pooled Expectation Maps</span>
          </div>
        </div>

        {/* Right: Trainable Dense Classification Head */}
        <div style={{
          background: 'var(--lab-bg-subpanel)',
          border: '1px solid var(--lab-border)',
          borderRadius: '6px',
          padding: '12px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between'
        }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: '600', color: '#f59e0b' }}>
                Trainable Dense Classification Head
              </span>
              <button
                onClick={onTrainQcnn}
                disabled={isTrainingQcnn}
                style={{
                  padding: '3px 10px',
                  fontSize: '0.68rem',
                  fontWeight: '600',
                  background: 'linear-gradient(135deg, #d97706, #f59e0b)',
                  border: 'none',
                  borderRadius: '4px',
                  color: '#fff',
                  cursor: isTrainingQcnn ? 'not-allowed' : 'pointer'
                }}
              >
                {isTrainingQcnn ? 'Training Epochs...' : 'Train QCNN Classifier'}
              </button>
            </div>

            {qcnnModelResult ? (
              <div>
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '6px 10px',
                  background: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  borderRadius: '4px',
                  fontSize: '0.74rem'
                }}>
                  <span>{qcnnModelResult.singleClassMode ? 'Zero-Shot Confidence: ' : 'Accuracy on Batch: '}
                    <b style={{ color: '#10b981' }}>
                      {qcnnModelResult.singleClassMode ? `${activePred?.confidence ?? qcnnModelResult.accuracy}%` : `${qcnnModelResult.accuracy}%`}
                    </b>
                  </span>
                  <span>Final Loss: <b style={{ color: '#fbbf24' }}>{qcnnModelResult.finalLoss ?? qcnnModelResult.lossHistory?.[qcnnModelResult.lossHistory.length - 1]?.loss ?? '0.0000'}</b></span>
                </div>

                <div style={{ marginTop: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--lab-text-secondary)', marginBottom: '3px' }}>
                    <span>Prediction on Image #{qcnnBatchIndex + 1}:</span>
                    <span style={{
                      fontWeight: '700',
                      color: predLabel === currentSample.label ? '#10b981' : '#ef4444'
                    }}>
                      {currentDataset.classes[predLabel] ?? `Class ${predLabel}`} ({activePred?.confidence ?? 50}%)
                    </span>
                  </div>

                  <div style={{ display: 'flex', height: '8px', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{
                      width: `${activePred?.confidence || 50}%`,
                      background: predLabel === currentSample.label ? '#10b981' : '#f59e0b'
                    }} />
                    <div style={{
                      width: `${100 - (activePred?.confidence || 50)}%`,
                      background: 'rgba(255, 255, 255, 0.1)'
                    }} />
                  </div>

                  {qcnnModelResult.singleClassMode && (
                    <div style={{ fontSize: '0.62rem', color: 'var(--lab-text-muted)', marginTop: '6px' }}>
                      Single-class mode: P(Class 1) = {((activePred?.probClass1 ?? 0.5) * 100).toFixed(1)}% from entangled parity &amp; edge energy. Upload 2+ images or toggle class labels for supervised fitting.
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '16px 8px', color: 'var(--lab-text-muted)', fontSize: '0.72rem' }}>
                Click "Train QCNN Classifier" to fit the dense layer on the extracted quantum feature maps and evaluate batch accuracy.
              </div>
            )}
          </div>

          <div style={{
            fontSize: '0.64rem',
            color: 'var(--lab-text-muted)',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            paddingTop: '6px',
            marginTop: '8px'
          }}>
            Fully differentiable hybrid backprop: dL/dW_dense + dL/dθ_quanv via Parameter-Shift Rule.
          </div>
        </div>
      </div>
    </div>
  );
}
