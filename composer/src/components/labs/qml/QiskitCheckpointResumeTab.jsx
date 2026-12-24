import React, { useRef, useState } from 'react';
import { runCheckpointResumeLab } from '../../../quantum-engine/labs/qiskit-ml-engine';
import { runBackendQiskitMl } from '../../../quantum-engine/labs/dataset-registry';
import MetricKpiCard from '../common/MetricKpiCard';

export default function QiskitCheckpointResumeTab() {
  const fileRef = useRef(null);
  const [maxiter1, setMaxiter1] = useState(20);
  const [maxiter2, setMaxiter2] = useState(25);
  const [reps, setReps] = useState(2);
  const [busy, setBusy] = useState(false);

  const [res, setRes] = useState(() =>
    runCheckpointResumeLab({ action: 'both', reps: 2, maxiter1: 20, maxiter2: 25 })
  );
  const [status, setStatus] = useState(
    'Browser checkpoint simulation shown. Run Step 1 (Train & Save) then Step 2 (Load & Warm-Resume) on FastAPI or export/import JSON.'
  );

  const handleAction = async (action, overrideJson = null) => {
    setBusy(true);
    try {
      const out = await runBackendQiskitMl('checkpoint-resume', {
        action,
        checkpoint_id: action === 'resume' ? res.checkpoint_id : null,
        checkpoint_json: overrideJson || (action === 'resume' ? res.checkpoint_json : null),
        reps,
        maxiter_1: maxiter1,
        maxiter_2: maxiter2
      });
      setRes(out);
      setStatus(`Python Backend [${out.backend}] (${action}) completed in ${out.runtime_ms} ms · Checkpoint: ${out.checkpoint_id}`);
    } catch (err) {
      const fb = runCheckpointResumeLab({
        action,
        checkpointJson: overrideJson || (action === 'resume' ? res.checkpoint_json : null),
        reps,
        maxiter1,
        maxiter2
      });
      setRes(fb);
      setStatus(`Backend unavailable (${err.message}) — running browser checkpoint fallback (${fb.runtime_ms} ms).`);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadCheckpoint = () => {
    if (!res.checkpoint_json) return;
    const blob = new Blob([JSON.stringify(res.checkpoint_json, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${res.checkpoint_id || 'vqc_checkpoint'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJsonFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!Array.isArray(parsed.weights)) {
        setStatus('Invalid checkpoint JSON: missing "weights" array.');
        return;
      }
      await handleAction('resume', parsed);
    } catch (err) {
      setStatus(`Failed to parse checkpoint JSON: ${err.message}`);
    }
  };

  const hist = res.history || [];
  const boundary = res.resume_boundary_iter;
  const s1 = res.stage1 || {};
  const s2 = res.stage2;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="lab-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Ansatz Reps: <b>{reps}</b>
              <input type="range" min="1" max="3" value={reps} onChange={(e) => setReps(Number(e.target.value))} style={{ marginLeft: '6px', width: '55px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Stage 1 MaxIter: <b>{maxiter1}</b>
              <input type="range" min="8" max="40" step="2" value={maxiter1} onChange={(e) => setMaxiter1(Number(e.target.value))} style={{ marginLeft: '6px', width: '70px' }} />
            </label>
            <label style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)' }}>
              Stage 2 Warm-Resume MaxIter: <b>{maxiter2}</b>
              <input type="range" min="10" max="80" step="5" value={maxiter2} onChange={(e) => setMaxiter2(Number(e.target.value))} style={{ marginLeft: '6px', width: '75px' }} />
            </label>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button type="button" className="lab-action-btn" disabled={busy} onClick={() => handleAction('train_save')} style={{ fontSize: '0.7rem', padding: '5px 10px' }}>
              1. Train &amp; Save
            </button>
            <button type="button" className="lab-action-btn primary" disabled={busy} onClick={() => handleAction('resume')} style={{ fontSize: '0.7rem', padding: '5px 10px' }}>
              2. Load &amp; Warm-Resume
            </button>
            <button type="button" className="lab-toggle-btn" disabled={busy} onClick={() => handleAction('both')} style={{ fontSize: '0.7rem', padding: '5px 10px', borderColor: 'rgba(168,85,247,0.45)', color: '#d8b4fe' }}>
              Run 1 → 2 End-to-End
            </button>
            <button type="button" className="lab-toggle-btn" onClick={handleDownloadCheckpoint} style={{ fontSize: '0.68rem', padding: '5px 9px' }}>
              ⬇ Export JSON
            </button>
            <button type="button" className="lab-toggle-btn" onClick={() => fileRef.current?.click()} style={{ fontSize: '0.68rem', padding: '5px 9px' }}>
              ⬆ Import JSON &amp; Resume
            </button>
            <input ref={fileRef} type="file" accept=".json" style={{ display: 'none' }} onChange={handleImportJsonFile} />
          </div>
        </div>
        <div style={{ fontSize: '0.68rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)' }}>{status}</div>
      </div>

      <div className="lab-kpi-grid">
        <MetricKpiCard label="Stage 1 Test Acc" value={`${s1.test_acc ?? 0}%`} subtext={`Train: ${s1.train_acc ?? 0}% · Cost ${s1.final_loss ?? 0}`} highlight="cyan" />
        <MetricKpiCard label="Resumed Stage 2 Test Acc" value={s2 ? `${s2.test_acc}%` : 'Pending Step 2'} subtext={s2 ? `Train: ${s2.train_acc}% · Cost ${s2.final_loss}` : 'Click "2. Load & Warm-Resume"'} highlight="emerald" />
        <MetricKpiCard label="Weight Vector Drift ‖Δθ‖₂" value={s2 ? `${s2.weight_l2_delta}` : '0.000'} subtext={`Checkpoint: ${res.checkpoint_id}`} highlight="amber" />
        <MetricKpiCard label="Total Iterations" value={`${hist.length}`} subtext={boundary ? `Warm resume @ iter ${boundary}` : 'Stage 1 only'} highlight="neutral" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem' }}>
        <div className="lab-card">
          <div className="lab-card-header">
            <span className="lab-card-title">Continuous Training Objective Trajectory (Stage 1 → Warm-Resume)</span>
          </div>
          {(() => {
            if (hist.length === 0) return null;
            const w = 410;
            const h = 215;
            const padL = 44, padR = 16, padT = 16, padB = 30;
            const vals = hist.map((d) => d.cost);
            const yMin = Math.min(...vals);
            const yMax = Math.max(yMin + 0.05, ...vals);
            const xAt = (i) => padL + (i / Math.max(1, hist.length - 1)) * (w - padL - padR);
            const yAt = (v) => h - padB - ((v - yMin) / (yMax - yMin)) * (h - padT - padB);
            const bIdx = boundary ? Math.max(0, Math.min(hist.length - 1, boundary - 1)) : hist.length - 1;
            const stage1 = hist.slice(0, bIdx + 1);
            const stage2 = hist.slice(bIdx);
            const pS1 = stage1.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(d.cost)}`).join(' ');
            const pS2 = stage2.length > 1 ? stage2.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(bIdx + i)} ${yAt(d.cost)}`).join(' ') : '';
            const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + t * (yMax - yMin));
            const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * Math.max(0, hist.length - 1)));
            return (
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
                <rect x={padL} y={padT} width={w - padL - padR} height={h - padT - padB} fill="#0c0e13" stroke="rgba(255,255,255,0.16)" />
                {yTicks.map((tv, i) => (
                  <g key={i}>
                    <line x1={padL} y1={yAt(tv)} x2={w - padR} y2={yAt(tv)} stroke="rgba(148,163,184,0.14)" strokeDasharray="3,3" />
                    <text x={padL - 5} y={yAt(tv) + 3} fill="#94a3b8" fontSize="7.2" textAnchor="end" fontFamily="monospace">{tv.toFixed(2)}</text>
                  </g>
                ))}
                {xTicks.map((idx, i) => (
                  <text key={i} x={xAt(idx)} y={h - padB + 11} fill="#94a3b8" fontSize="7.2" textAnchor="middle" fontFamily="monospace">{idx + 1}</text>
                ))}
                {boundary && (
                  <line x1={xAt(bIdx)} y1={padT} x2={xAt(bIdx)} y2={h - padB} stroke="rgba(255,255,255,0.28)" strokeDasharray="4,3" strokeWidth="1.2" />
                )}
                <path d={pS1} fill="none" stroke="#eab308" strokeWidth="2.1" />
                {pS2 && <path d={pS2} fill="none" stroke="#a855f7" strokeWidth="2.1" />}
                <rect x={w - padR - 134} y={padT + 5} width={128} height={32} rx="3" fill="rgba(7,7,9,0.9)" stroke="rgba(255,255,255,0.18)" />
                <line x1={w - padR - 126} y1={padT + 15} x2={w - padR - 110} y2={padT + 15} stroke="#eab308" strokeWidth="2.1" />
                <text x={w - padR - 105} y={padT + 18} fill="#e2e8f0" fontSize="7.2">{`Stage 1 (1–${bIdx + 1})`}</text>
                <line x1={w - padR - 126} y1={padT + 28} x2={w - padR - 110} y2={padT + 28} stroke="#a855f7" strokeWidth="2.1" />
                <text x={w - padR - 105} y={padT + 31} fill="#e2e8f0" fontSize="7.2">{`Stage 2 (${bIdx + 1}–${hist.length})`}</text>
                <text x={(padL + w - padR) / 2} y={h - 6} fill="#94a3b8" fontSize="8.2" textAnchor="middle">Iteration</text>
                <text x={11} y={(padT + h - padB) / 2} fill="#94a3b8" fontSize="7.6" textAnchor="middle" transform={`rotate(-90 11 ${(padT + h - padB) / 2})`}>Objective</text>
              </svg>
            );
          })()}
        </div>

        <div className="lab-card" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div className="lab-card-header">
            <span className="lab-card-title">2D Dataset &amp; Misclassified Test Highlight (Red Ring = Error)</span>
          </div>
          <svg viewBox="0 0 340 190" style={{ width: '100%', height: 'auto', background: '#070709', borderRadius: '6px', border: '1px solid var(--lab-border)' }}>
            <rect x={26} y={12} width={288} height={152} fill="#0c0e13" stroke="rgba(255,255,255,0.12)" />
            {(res.points || []).map((pt, i) => {
              const cx = 26 + pt.x * 288;
              const cy = 164 - pt.y * 152;
              const col = pt.label === 0 ? '#38bdf8' : '#10b981';
              return (
                <g key={i}>
                  {!pt.correct && <circle cx={cx} cy={cy} r={6.5} fill="none" stroke="#ef4444" strokeWidth="1.6" />}
                  <circle cx={cx} cy={cy} r={3.2} fill={pt.split === 'train' ? col : '#fff'} stroke={col} strokeWidth="1.2" />
                </g>
              );
            })}
          </svg>
          <div style={{ fontSize: '0.62rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-text-secondary)', wordBreak: 'break-all' }}>
            Saved Weights ({(s2?.weights || s1.weights || []).length}θ): [{(s2?.weights || s1.weights || []).join(', ')}]
          </div>
        </div>
      </div>
    </div>
  );
}
