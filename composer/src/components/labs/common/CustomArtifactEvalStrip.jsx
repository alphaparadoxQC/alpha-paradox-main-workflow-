import React, { useState } from 'react';
import { runLabTrack } from '../../../quantum-engine/labs/universal-labs-api';
import { useResearchArtifact } from './ResearchArtifactContext';
import { DownloadArtifactBar } from './OutputChartPack';

export default function CustomArtifactEvalStrip({ tier = 'btech', topic = 'qsvm', label = 'Evaluate Custom Artifact via FastAPI' }) {
  const { preparedArtifact, rawInspection } = useResearchArtifact();
  const artifactId = preparedArtifact?.artifact_id || rawInspection?.artifact_id || null;
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  if (!artifactId) return null;

  const handleRun = async () => {
    setBusy(true);
    setErr(null);
    try {
      const out = await runLabTrack(tier, topic, { artifact_id: artifactId });
      setRes(out);
    } catch (e) {
      setErr(e.message || 'Custom evaluation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lab-card" style={{ padding: '10px 14px', borderColor: 'rgba(16, 185, 129, 0.35)', background: 'rgba(16, 185, 129, 0.05)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ fontSize: '0.72rem', color: '#e2e8f0' }}>
          <strong style={{ color: '#34d399' }}>Custom Upload Detected ({rawInspection?.filename || artifactId}):</strong>{' '}
          Run this workbench directly on your uploaded artifact via FastAPI.
        </div>
        <button type="button" className="lab-action-btn primary" onClick={handleRun} disabled={busy} style={{ fontSize: '0.7rem', padding: '5px 12px' }}>
          {busy ? 'Running FastAPI...' : label}
        </button>
      </div>
      {err && <div style={{ marginTop: '6px', fontSize: '0.68rem', color: '#ef4444' }}>{err}</div>}
      {res && (
        <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ fontSize: '0.7rem', color: '#34d399', fontFamily: 'var(--lab-font-mono)' }}>
            Backend: {res.backend} · Acc: {res.classification_report?.accuracy_pct ?? res.accuracy_pct ?? 'OK'}% · Runtime: {res.runtime_ms}ms
          </div>
          <DownloadArtifactBar runId={res.run_id} availableExports={res.available_exports} />
        </div>
      )}
    </div>
  );
}
