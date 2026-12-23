import React, { useState } from 'react';
import { useRoleStore } from '../../../stores/roleStore';
import { ACADEMIC_TRACKS } from '../../../quantum-engine/labs/curriculum-tracks';
import LabKatexManual from './LabKatexManual';

function inferLabId(labName = '') {
  if (typeof window !== 'undefined') {
    const path = window.location.pathname;
    if (path.includes('/labs/algorithms')) return 'algorithms';
    if (path.includes('/labs/optimization')) return 'optimization';
    if (path.includes('/labs/cryptography')) return 'cryptography';
    if (path.includes('/labs/qec-noise')) return 'qec-noise';
    if (path.includes('/labs/chemistry')) return 'chemistry';
    if (path.includes('/labs/finance')) return 'finance';
    if (path.includes('/labs/qml')) return 'qml';
  }
  const lower = labName.toLowerCase();
  if (lower.includes('error') || lower.includes('qec')) return 'qec-noise';
  if (lower.includes('optim')) return 'optimization';
  if (lower.includes('crypt')) return 'cryptography';
  if (lower.includes('chem')) return 'chemistry';
  if (lower.includes('finan')) return 'finance';
  if (lower.includes('algorithm') || lower.includes('grover')) return 'algorithms';
  return 'qml';
}

export default function GuidedLabDrawer({
  labName,
  labId = null,
  presets = [],
  activePresetId,
  onSelectPreset,
  onReset,
  steps = [],
  reportData = {},
  onOpenComposer,
  onClose,
  session = null
}) {
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [certificateModalOpen, setCertificateModalOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('checklist'); // 'checklist' | 'manual'

  const profile = useRoleStore(state =>state.profile);
  const academicTrack = useRoleStore(state =>state.academicTrack);
  const addSubmission = useRoleStore(state =>state.addSubmission);
  const resolvedLabId = labId || inferLabId(labName);

  const passedCount = steps.filter(s =>s.pass).length;
  const gradePercent = steps.length >0 ? Math.round((passedCount / steps.length) * 100) : 0;
  const letterGrade = gradePercent === 100 ? 'A+': gradePercent >= 75 ? 'A': gradePercent >= 50 ? 'B+': 'INCOMPLETE';

  const displayName = session?.user?.user_metadata?.full_name || session?.user?.email || profile.name;
  const displayId = session?.user?.id ? `UID:${session.user.id.slice(0, 8)}` : profile.studentId;
  const hasTelemetry = reportData && Object.keys(reportData).length > 0;
  // Lightweight local checksum (not cryptographic SHA-256)
  const verificationHash = hasTelemetry
    ? `LOCAL-CHK:${Math.abs(
        JSON.stringify(reportData)
          .split('')
          .reduce((a, b) => ((a << 5) - a + b.charCodeAt(0)) | 0, 0)
      ).toString(16).padStart(8, '0').toUpperCase()}`
    : 'Awaiting live run telemetry';

  const handleExportJson = () =>{
    const report = {
      institution: profile.institution,
      course: profile.courseCode,
      lab: labName,
      submittedBy: {
        name: displayName,
        studentId: displayId,
        instructor: profile.instructorName
      },
      evaluation: {
        score: gradePercent,
        grade: letterGrade,
        passedSteps: `${passedCount} / ${steps.length}`,
        checksum: verificationHash,
        exportedAt: new Date().toISOString()
      },
      checklist: steps.map(s =>({ step: s.title, status: s.pass ? 'PASS': 'PENDING'})),
      telemetry: reportData
    };

    addSubmission(report);

    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${labName.toLowerCase().replace(/[^a-z0-9]/g, '-')}-verified-report.json`;
    a.click();
    URL.revokeObjectURL(url);

    setDownloadSuccess(true);
    setTimeout(() =>setDownloadSuccess(false), 2500);
  };

  return (
 <>
 <aside className="lab-guided-drawer">
        {/* Top Drawer Bar */}
 <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
 <div style={{ display: 'flex', alignItems: 'center', gap: '8px'}}>
 <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--lab-text-primary)', textTransform: 'uppercase', letterSpacing: '0.5px', fontFamily: 'var(--lab-font-mono)'}}>
              Guided Lab Mode
 </span>
 </div>
 <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--lab-text-secondary)',
              cursor: 'pointer',
              fontSize: '13px',
              fontFamily: 'var(--lab-font-mono)'
            }}
            title="Collapse Drawer"
          >
            Close
 </button>
 </div>

        {/* Student Session Card */}
 <div style={{
          background: 'var(--lab-bg-subpanel)',
          border: '1px solid var(--lab-border)',
          borderRadius: '4px',
          padding: '8px 10px',
          fontSize: '0.7rem'
        }}>
 <div style={{ display: 'flex', justifyContent: 'space-between'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>User:</span>
 <span style={{ color: 'var(--lab-cyan)', fontWeight: '600'}}>{displayName}</span>
 </div>
 <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2px'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>Session ID:</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-text-primary)'}}>{displayId}</span>
 </div>
 <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2px'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>Track:</span>
 <span style={{ color: 'var(--lab-emerald)', fontWeight: '600'}}>{(ACADEMIC_TRACKS[academicTrack] || ACADEMIC_TRACKS.btech).label}</span>
 </div>
 </div>

        {/* Drawer Mode Switch: Auto-Grader vs KaTeX Lab Manual & Viva */}
        <div className="lab-toggle-group" style={{ margin: '2px 0' }}>
          <button
            className={`lab-toggle-btn ${drawerTab === 'checklist' ? 'active' : ''}`}
            onClick={() => setDrawerTab('checklist')}
            style={{ flex: 1, fontSize: '0.68rem', padding: '5px 6px' }}
          >
            Auto-Grader Checklist
          </button>
          <button
            className={`lab-toggle-btn ${drawerTab === 'manual' ? 'active' : ''}`}
            onClick={() => setDrawerTab('manual')}
            style={{ flex: 1, fontSize: '0.68rem', padding: '5px 6px', color: drawerTab === 'manual' ? 'var(--lab-cyan)' : '' }}
          >
            KaTeX Manual &amp; Viva
          </button>
        </div>

        {drawerTab === 'manual' ? (
          <LabKatexManual labId={resolvedLabId} />
        ) : (
          <>

        {/* Preset Selector */}
 <div className="lab-card"style={{ padding: '0.8rem 1rem'}}>
 <div className="lab-card-title"style={{ fontSize: '11.5px'}}>
 <span>Academic Experiment Presets</span>
 </div>

 <select
            className="lab-select"
            value={activePresetId || ''}
            onChange={(e) =>{
              const found = presets.find(p =>p.id === e.target.value);
              if (found && onSelectPreset) onSelectPreset(found);
            }}
          >
 <option value=""disabled>Select Curated Preset...</option>
            {presets.map(p =>(
 <option key={p.id} value={p.id}>{p.name}</option>
            ))}
 </select>

 <div style={{ display: 'flex', gap: '8px', marginTop: '4px'}}>
 <button
              className="lab-action-btn"
              onClick={onReset}
              style={{ flex: 1, fontSize: '11px', justifyContent: 'center'}}
            >
              Reset State
 </button>
            {onOpenComposer && (
 <button
                className="lab-action-btn"
                onClick={onOpenComposer}
                style={{ flex: 1, fontSize: '11px', justifyContent: 'center', color: 'var(--lab-cyan)'}}
              >
                Composer
 </button>
            )}
 </div>
 </div>

        {/* 3-Step Guided Checklist */}
 <div style={{ display: 'flex', flexDirection: 'column', gap: '8px'}}>
 <div className="lab-section-title">
 <span>Deterministic Auto-Grader</span>
 <span style={{ color: gradePercent === 100 ? 'var(--lab-emerald)': 'var(--lab-amber)', fontWeight: '700'}}>
              {gradePercent}% ({letterGrade})
 </span>
 </div>

          {steps.map((st, idx) =>(
 <div key={st.id || idx} className="guided-step-item">
 <div className="guided-step-header">
 <span className="guided-step-title">
                  {idx + 1}. {st.title}
 </span>
 <span className={`guided-badge ${st.pass ? 'pass': 'pending'}`}>
                  {st.pass ? 'PASS': 'PENDING'}
 </span>
 </div>
 <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--lab-text-secondary)'}}>
                {st.desc}
 </p>
              {st.hint && !st.pass && (
 <span style={{ fontSize: '0.66rem', color: 'var(--lab-amber)', opacity: 0.9 }}>
                  Hint: {st.hint}
 </span>
              )}
 </div>
          ))}
 </div>
          </>
        )}

        {/* Export Report Actions */}
 <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '6px'}}>
 <button
            className="lab-action-btn primary"
            onClick={handleExportJson}
            style={{ width: '100%', justifyContent: 'center', padding: '7px'}}
          >
 <span>{downloadSuccess ? 'Report Exported': 'Export Lab Report (JSON)'}</span>
 </button>

 <button
            className="lab-action-btn"
            onClick={() =>setCertificateModalOpen(true)}
            style={{ width: '100%', justifyContent: 'center', padding: '6px', fontSize: '11px', color: 'var(--lab-cyan)', borderColor: 'rgba(0,229,255,0.4)'}}
          >
 <span>View Official Certificate</span>
 </button>

 <span style={{ fontSize: '0.64rem', color: 'var(--lab-text-muted)', textAlign: 'center'}}>
            {hasTelemetry ? `Local checksum: ${verificationHash}` : 'Run a simulation to populate telemetry'}
 </span>
 </div>
 </aside>

      {/* Official Certificate & Report Modal */}
      {certificateModalOpen && (
 <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.85)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1100,
          padding: '20px'
        }}>
 <div style={{
            background: '#030304',
            border: '2px solid var(--lab-cyan)',
            borderRadius: '8px',
            width: '100%',
            maxWidth: '640px',
            padding: '28px',
            boxShadow: '0 25px 50px rgba(0,0,0,0.9)',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px'
          }}>
 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start'}}>
 <div>
 <div style={{ fontSize: '0.68rem', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)', textTransform: 'uppercase'}}>
                  {profile.institution}
 </div>
 <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#ffffff', marginTop: '2px'}}>
                  Official Lab Verification Certificate
 </div>
 </div>
 <button
                onClick={() =>setCertificateModalOpen(false)}
                style={{ background: 'none', border: 'none', color: '#888', fontSize: '12px', fontFamily: 'var(--lab-font-mono)', cursor: 'pointer'}}
              >
                Close
 </button>
 </div>

 <div style={{ background: '#070709', padding: '14px', borderRadius: '6px', border: '1px solid var(--lab-border)', fontSize: '0.78rem', display: 'flex', flexDirection: 'column', gap: '8px'}}>
 <div style={{ display: 'flex', justifyContent: 'space-between'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>User / Session:</span>
 <span style={{ color: '#ffffff', fontWeight: '600'}}>{displayName}</span>
 </div>
 <div style={{ display: 'flex', justifyContent: 'space-between'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>Session ID:</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)'}}>{displayId}</span>
 </div>
 <div style={{ display: 'flex', justifyContent: 'space-between'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>Laboratory Workbench:</span>
 <span style={{ color: 'var(--lab-emerald)', fontWeight: '600'}}>{labName}</span>
 </div>
 <div style={{ display: 'flex', justifyContent: 'space-between'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>Rubric Score / Grade:</span>
 <span style={{ fontWeight: '700', color: gradePercent === 100 ? 'var(--lab-emerald)': 'var(--lab-amber)'}}>
                  {gradePercent}% · Grade {letterGrade}
 </span>
 </div>
 <div style={{ display: 'flex', justifyContent: 'space-between'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>Faculty Instructor:</span>
 <span>{profile.instructorName}</span>
 </div>
 <div style={{ display: 'flex', justifyContent: 'space-between'}}>
 <span style={{ color: 'var(--lab-text-secondary)'}}>Local Report Checksum:</span>
 <span style={{ fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)', fontSize: '0.7rem'}}>
                  {verificationHash}
 </span>
 </div>
 </div>

 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
 <span style={{ fontSize: '0.66rem', color: 'var(--lab-text-muted)'}}>
                Authenticated on Local Alpha Paradox vQPU Node · LMS Export Ready
 </span>
 <div style={{ display: 'flex', gap: '8px'}}>
 <button
                  onClick={() =>window.print()}
                  className="lab-action-btn primary"
                  style={{ fontSize: '11.5px', padding: '0 14px', height: '30px'}}
                >
                  Print / Save PDF
 </button>
 <button
                  onClick={() =>setCertificateModalOpen(false)}
                  className="lab-action-btn"
                  style={{ fontSize: '0.74rem', padding: '6px 12px'}}
                >
                  Close
 </button>
 </div>
 </div>
 </div>
 </div>
      )}
 </>
  );
}
