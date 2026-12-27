import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteBioJobApi,
  listBioJobsApi,
  runBioJobApi,
  saveDraftBioJobApi,
  validateBioEntity,
} from '../../../quantum-engine/labs/chem-flagship-engine';

const ENTITY_TYPES = [
  { id: 'protein', label: 'Protein (AA/PDB)', placeholder: 'MKTIIALSYIFCLVFA or FASTA', accept: '.fasta,.fa,.pdb,.txt' },
  { id: 'dna', label: 'DNA', placeholder: 'ATGCGTACGT...', accept: '.fasta,.fa,.txt' },
  { id: 'rna', label: 'RNA', placeholder: 'AUGCGUACGU...', accept: '.fasta,.fa,.txt' },
  { id: 'ligand', label: 'Ligand (SMILES)', placeholder: 'SMILES, CCD (ATP/ASP/IBP), or .pdbqt', accept: '.pdbqt,.smi,.mol,.sdf,.txt' },
  { id: 'ion', label: 'Ion', placeholder: 'Fe2+, Zn2+, Mg2+, Ca2+, Cu2+', accept: '.txt' },
  { id: 'custom_mol', label: 'Custom Mol (.xyz/.pdb)', placeholder: 'Paste XYZ/PDB or upload file', accept: '.xyz,.pdb,.pdbqt,.txt' },
];

const STATUS_FILTERS = ['All', 'Completed', 'Saved Draft', 'In Progress', 'Failed', 'Examples'];

function storageKey(module) {
  return `ALPHA_CHEM_JOBS_${module}`;
}

function makeRow(overrides = {}) {
  return {
    id: `ent_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'protein',
    copies: 1,
    label: '',
    value: '',
    file_name: '',
    file_text: '',
    ...overrides,
  };
}

function loadLocalJobs(module) {
  try {
    const raw = window.localStorage?.getItem(storageKey(module));
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveLocalJobs(module, jobs) {
  try {
    window.localStorage?.setItem(storageKey(module), JSON.stringify(jobs.slice(0, 60)));
  } catch {
    // ignore quota errors
  }
}

/**
 * Reusable Quantum-Ready Multi-Entity Job Builder (parallel to Chemistry Lab layout).
 * Supports Protein/DNA/RNA/Ligand/Ion/Custom Mol rows, Copies, live RDKit/AA validation,
 * Upload JSON, Save Draft, Clear, Run Job, Examples, and persisted Job History.
 */
export default function BioEntityJobBuilder({
  module,
  titleDefault = 'Custom Quantum Job',
  examples = [],
  solverParams = {},
  onJobComplete,
  onResetToPreset,
  defaultExpanded = false,
  activeCustomTitle = null,
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [subView, setSubView] = useState('builder'); // 'builder' | 'history'
  const [jobTitle, setJobTitle] = useState(titleDefault);
  const [entities, setEntities] = useState(() => {
    if (examples[0]?.entities?.length) {
      return examples[0].entities.map((e) => makeRow(e));
    }
    return [makeRow({ type: module === 'docking_qdockopt' ? 'ligand' : 'protein' })];
  });
  const [validations, setValidations] = useState({});
  const [jobs, setJobs] = useState(() => loadLocalJobs(module));
  const [filterStatus, setFilterStatus] = useState('All');
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState(null);
  const jsonInputRef = useRef(null);

  // Sync server-side job history cleanly on mount
  useEffect(() => {
    let active = true;
    (async () => {
      const serverJobs = await listBioJobsApi(module);
      if (!active || !Array.isArray(serverJobs)) return;
      setJobs((prev) => {
        const map = new Map();
        [...serverJobs, ...prev].forEach((j) => {
          if (j?.job_id && !map.has(j.job_id)) map.set(j.job_id, j);
        });
        const merged = Array.from(map.values()).sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0));
        saveLocalJobs(module, merged);
        return merged;
      });
    })();
    return () => { active = false; };
  }, [module]);

  const validateRow = useCallback(async (row) => {
    if (!row.value?.trim() && !row.file_text) {
      setValidations((v) => ({ ...v, [row.id]: { valid: false, summary: 'Empty input' } }));
      return null;
    }
    setValidations((v) => ({ ...v, [row.id]: { pending: true, summary: 'Validating…' } }));
    const res = await validateBioEntity({
      type: row.type,
      value: row.value,
      file_text: row.file_text || null,
      file_name: row.file_name || null,
      copies: row.copies,
    });
    setValidations((v) => ({ ...v, [row.id]: res }));
    return res;
  }, []);

  const updateRow = (id, patch) => {
    setEntities((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addRow = (type = 'ligand') => {
    setEntities((prev) => [...prev, makeRow({ type })]);
  };

  const removeRow = (id) => {
    setEntities((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  };

  const duplicateRow = (row) => {
    setEntities((prev) => [...prev, makeRow({ ...row, label: `${row.label || row.type}_copy` })]);
  };

  const moveRow = (idx, dir) => {
    setEntities((prev) => {
      const ni = idx + dir;
      if (ni < 0 || ni >= prev.length) return prev;
      const arr = [...prev];
      const [item] = arr.splice(idx, 1);
      arr.splice(ni, 0, item);
      return arr;
    });
  };

  const handleRowFile = (id, file) => {
    if (!file) return;
    file.text().then((txt) => {
      setEntities((prev) => prev.map((r) => {
        if (r.id !== id) return r;
        const patch = { file_name: file.name, file_text: txt, label: r.label || file.name.replace(/\.[^.]+$/, '') };
        if (/\.(fasta|fa)$/i.test(file.name) && !r.value) {
          patch.value = txt.slice(0, 600);
        }
        return { ...r, ...patch };
      }));
      setNotice({ kind: 'ok', text: `Loaded ${file.name} (${txt.length.toLocaleString('en-US')} bytes)` });
    }).catch(() => {
      setNotice({ kind: 'err', text: `Could not read ${file.name}` });
    });
  };

  const handleUploadJson = (file) => {
    if (!file) return;
    file.text().then((txt) => {
      const parsed = JSON.parse(txt);
      const spec = Array.isArray(parsed) ? { entities: parsed } : parsed;
      if (spec.title) setJobTitle(spec.title);
      if (Array.isArray(spec.entities) && spec.entities.length) {
        setEntities(spec.entities.map((e) => makeRow(e)));
        setExpanded(true);
        setSubView('builder');
        setNotice({ kind: 'ok', text: `Loaded job JSON with ${spec.entities.length} entity row(s).` });
      }
    }).catch(() => {
      setNotice({ kind: 'err', text: 'Invalid job JSON file.' });
    });
  };

  const handleExportDraftJson = () => {
    const blob = new Blob([JSON.stringify({ title: jobTitle, module, entities, params: solverParams }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(jobTitle || 'quantum_job').replace(/[^a-zA-Z0-9_-]+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const pushJob = useCallback((rec) => {
    setJobs((prev) => {
      const next = [rec, ...prev.filter((j) => j.job_id !== rec.job_id)];
      saveLocalJobs(module, next);
      return next;
    });
  }, [module]);

  const handleSaveDraft = async () => {
    const payload = { title: jobTitle, module, entities, params: solverParams };
    const saved = await saveDraftBioJobApi(payload);
    const rec = saved || {
      job_id: `draft_${Date.now()}`,
      ...payload,
      status: 'Saved Draft',
      summary: `${entities.length} entities (local draft)`,
      updated_at: Date.now() / 1000,
    };
    pushJob(rec);
    setNotice({ kind: 'ok', text: `Saved draft "${rec.title}"` });
  };

  const handleRunJob = async () => {
    const nonEmpty = entities.filter((e) => e.value?.trim() || e.file_text);
    if (!nonEmpty.length) {
      setNotice({ kind: 'err', text: 'Add at least one entity value or file before running.' });
      return;
    }
    setRunning(true);
    setNotice({ kind: 'info', text: 'Running live backend job on your custom entities…' });
    try {
      // Validate rows first
      await Promise.all(nonEmpty.map((r) => validateRow(r)));
      const rec = await runBioJobApi({
        title: jobTitle || titleDefault,
        module,
        entities: nonEmpty,
        params: solverParams,
      });
      if (!rec) {
        const failRec = {
          job_id: `err_${Date.now()}`,
          title: jobTitle || titleDefault,
          module,
          status: 'Failed',
          entities: nonEmpty,
          summary: 'FastAPI backend unreachable for custom job execution.',
          error: 'FastAPI backend unreachable.',
          updated_at: Date.now() / 1000,
        };
        pushJob(failRec);
        setNotice({ kind: 'err', text: failRec.error });
        return;
      }
      pushJob(rec);
      if (rec.status === 'Completed' && rec.result) {
        setNotice({ kind: 'ok', text: `Completed "${rec.title}" — ${rec.summary}` });
        onJobComplete?.(rec.result, rec);
        setExpanded(false);
      } else {
        setNotice({ kind: 'err', text: `Job failed: ${rec.error || rec.summary}` });
      }
    } finally {
      setRunning(false);
    }
  };

  const handleLoadJob = (job) => {
    if (job.isExample) {
      setJobTitle(job.title);
      setEntities((job.entities || []).map((e) => makeRow(e)));
      setSubView('builder');
      onResetToPreset?.(job);
      setNotice({ kind: 'ok', text: `Loaded example "${job.title}".` });
      return;
    }
    setJobTitle(job.title || titleDefault);
    if (Array.isArray(job.entities) && job.entities.length) {
      setEntities(job.entities.map((e) => makeRow(e)));
    }
    if (job.status === 'Completed' && job.result) {
      onJobComplete?.(job.result, job);
      setNotice({ kind: 'ok', text: `Reloaded completed job "${job.title}".` });
    } else {
      setSubView('builder');
      setNotice({ kind: 'info', text: `Loaded ${job.status.toLowerCase()} "${job.title}" into editor.` });
    }
  };

  const handleDeleteJob = async (e, jobId) => {
    e.stopPropagation();
    setJobs((prev) => {
      const next = prev.filter((j) => j.job_id !== jobId);
      saveLocalJobs(module, next);
      return next;
    });
    await deleteBioJobApi(jobId);
  };

  const filteredList = useMemo(() => {
    if (filterStatus === 'Examples') {
      return examples.map((ex, i) => ({
        job_id: `example_${i}`,
        title: ex.title,
        status: 'Example',
        summary: ex.summary,
        entities: ex.entities,
        isExample: true,
      }));
    }
    if (filterStatus === 'All') return jobs;
    return jobs.filter((j) => String(j.status).toLowerCase() === filterStatus.toLowerCase());
  }, [filterStatus, jobs, examples]);

  const statusPillClass = (st) => {
    const s = String(st || '').toLowerCase();
    if (s === 'completed') return 'live';
    if (s === 'failed') return 'danger';
    if (s === 'in progress') return 'cyan';
    if (s === 'saved draft' || s === 'example') return 'ocean';
    return '';
  };

  return (
    <div className="cf-jb-card">
      {/* Compact Header Strip (always visible, matches card header bar) */}
      <div className="cf-jb-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: '11.5px', color: '#0f172a' }}>Quantum Multi-Entity Job Builder</strong>
          <span className="cf-pill cyan">{entities.length} {entities.length === 1 ? 'entity' : 'entities'}</span>
          <span className="cf-pill ocean">{jobs.length} saved</span>
          {activeCustomTitle && (
            <span className="cf-pill live">ACTIVE: {activeCustomTitle}</span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
          {activeCustomTitle && onResetToPreset && (
            <button type="button" className="cf-btn xs" onClick={() => onResetToPreset(null)}>
              Reset to Preset
            </button>
          )}
          <button
            type="button"
            className={`cf-btn xs ${expanded && subView === 'builder' ? 'active' : ''}`}
            onClick={() => { setExpanded(true); setSubView('builder'); }}
          >
            + Custom Job
          </button>
          <button
            type="button"
            className={`cf-btn xs ${expanded && subView === 'history' ? 'active' : ''}`}
            onClick={() => { setExpanded(true); setSubView('history'); }}
          >
            Job History ({jobs.length})
          </button>
          <button type="button" className="cf-btn xs" onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Collapse' : 'Expand'}
          </button>
        </div>
      </div>

      {expanded && (
        <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px', background: '#ffffff' }}>
          {notice && (
            <div
              className={notice.kind === 'err' ? 'cf-warn' : 'cf-note'}
              style={{
                borderColor: notice.kind === 'ok' ? '#a7f3d0' : (notice.kind === 'err' ? '#fecaca' : '#bfdbfe'),
                background: notice.kind === 'ok' ? '#ecfdf5' : (notice.kind === 'err' ? '#fef2f2' : '#eff6ff'),
                color: notice.kind === 'ok' ? '#065f46' : (notice.kind === 'err' ? '#991b1b' : '#1e3a8a'),
                padding: '5px 9px',
                fontSize: '10.5px',
              }}
            >
              {notice.text}
            </div>
          )}

          {subView === 'builder' ? (
            <>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  className="cf-input"
                  style={{ maxWidth: '280px', fontWeight: 600 }}
                  value={jobTitle}
                  placeholder="Job title..."
                  onChange={(e) => setJobTitle(e.target.value)}
                />
                <input
                  ref={jsonInputRef}
                  type="file"
                  accept=".json"
                  style={{ display: 'none' }}
                  onChange={(e) => { handleUploadJson(e.target.files?.[0]); e.target.value = ''; }}
                />
                <button type="button" className="cf-btn xs" onClick={() => jsonInputRef.current?.click()}>Upload JSON</button>
                <button type="button" className="cf-btn xs" onClick={handleExportDraftJson}>Save JSON</button>
                <button type="button" className="cf-btn xs" onClick={handleSaveDraft}>Save Draft</button>
                <button
                  type="button"
                  className="cf-btn xs"
                  onClick={() => {
                    setEntities([makeRow({ type: module === 'docking_qdockopt' ? 'ligand' : 'protein' })]);
                    setValidations({});
                    setNotice(null);
                  }}
                >
                  Clear
                </button>
                <div style={{ flex: 1 }} />
                <button type="button" className="cf-btn xs" onClick={() => addRow(module === 'docking_qdockopt' ? 'ligand' : 'protein')}>
                  + Add Entity
                </button>
                <button type="button" className="cf-btn primary xs" style={{ height: '25px', padding: '0 12px' }} disabled={running} onClick={handleRunJob}>
                  {running ? 'Running Job…' : 'Run Job'}
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {entities.map((row, idx) => {
                  const spec = ENTITY_TYPES.find((t) => t.id === row.type) || ENTITY_TYPES[0];
                  const valInfo = validations[row.id];
                  return (
                    <div key={row.id} className="cf-jb-row">
                      <select
                        className="cf-select"
                        style={{ height: '25px', fontSize: '10.5px' }}
                        value={row.type}
                        onChange={(e) => {
                          updateRow(row.id, { type: e.target.value });
                          setValidations((v) => { const n = { ...v }; delete n[row.id]; return n; });
                        }}
                      >
                        {ENTITY_TYPES.map((t) => (
                          <option key={t.id} value={t.id}>{t.label}</option>
                        ))}
                      </select>

                      <input
                        type="number"
                        min={1}
                        max={12}
                        className="cf-input"
                        style={{ height: '25px', fontSize: '10.5px' }}
                        value={row.copies}
                        title="Copies"
                        onChange={(e) => updateRow(row.id, { copies: Math.max(1, Math.min(12, Number(e.target.value) || 1)) })}
                      />

                      <input
                        className="cf-input"
                        style={{ height: '25px', fontSize: '10.5px' }}
                        value={row.label}
                        placeholder={`Label (e.g. Ent_${idx + 1})`}
                        onChange={(e) => updateRow(row.id, { label: e.target.value })}
                      />

                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <input
                            className="cf-input"
                            style={{ height: '25px', fontSize: '10.5px', fontFamily: 'monospace' }}
                            value={row.value}
                            placeholder={row.file_name ? `File loaded: ${row.file_name}` : spec.placeholder}
                            onChange={(e) => updateRow(row.id, { value: e.target.value })}
                            onBlur={() => { if (row.value?.trim()) validateRow(row); }}
                          />
                          <label className="cf-btn xs" style={{ height: '25px' }} title={`Upload ${spec.accept}`}>
                            File
                            <input
                              type="file"
                              accept={spec.accept}
                              style={{ display: 'none' }}
                              onChange={(e) => { handleRowFile(row.id, e.target.files?.[0]); e.target.value = ''; }}
                            />
                          </label>
                          <button type="button" className="cf-btn xs" style={{ height: '25px' }} onClick={() => validateRow(row)} title="Validate via live backend">
                            Check
                          </button>
                        </div>
                        {(valInfo || row.file_name) && (
                          <div className={`cf-jb-valmsg ${valInfo?.pending ? 'pend' : (valInfo?.valid === false ? 'bad' : 'ok')}`}>
                            {valInfo?.summary || `Attached: ${row.file_name}`}
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: '3px' }}>
                        <button type="button" className="cf-btn xs" style={{ height: '25px', padding: '0 6px' }} onClick={() => moveRow(idx, -1)} disabled={idx === 0} title="Move up">↑</button>
                        <button type="button" className="cf-btn xs" style={{ height: '25px', padding: '0 6px' }} onClick={() => moveRow(idx, 1)} disabled={idx === entities.length - 1} title="Move down">↓</button>
                        <button type="button" className="cf-btn xs" style={{ height: '25px', padding: '0 6px' }} onClick={() => duplicateRow(row)} title="Duplicate">⧉</button>
                        <button type="button" className="cf-btn xs" style={{ height: '25px', padding: '0 6px', color: '#b91c1c' }} onClick={() => removeRow(row.id)} disabled={entities.length <= 1} title="Delete">×</button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {examples.length > 0 && (
                <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', alignItems: 'center', fontSize: '10px', color: '#64748b' }}>
                  <span style={{ fontWeight: 700, textTransform: 'uppercase' }}>Quick Examples:</span>
                  {examples.map((ex) => (
                    <button
                      key={ex.title}
                      type="button"
                      className="cf-jb-filter"
                      onClick={() => {
                        setJobTitle(ex.title);
                        setEntities(ex.entities.map((e) => makeRow(e)));
                        setValidations({});
                        setNotice({ kind: 'info', text: `Loaded "${ex.title}" — click Run Job to compute.` });
                      }}
                    >
                      {ex.title}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', alignItems: 'center' }}>
                {STATUS_FILTERS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`cf-jb-filter ${filterStatus === st ? 'active' : ''}`}
                    onClick={() => setFilterStatus(st)}
                  >
                    {st}
                  </button>
                ))}
              </div>
              {filteredList.length === 0 ? (
                <div style={{ padding: '12px', fontSize: '11px', color: '#64748b', textAlign: 'center' }}>
                  No {filterStatus.toLowerCase()} jobs yet. Switch to <strong>+ Custom Job</strong> or <strong>Examples</strong>.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', maxHeight: '210px', overflowY: 'auto' }}>
                  {filteredList.map((j) => (
                    <div key={j.job_id} className="cf-jb-hist-item" onClick={() => handleLoadJob(j)}>
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ color: '#0f172a' }}>{j.title}</strong>
                        <div style={{ fontSize: '9.5px', color: '#64748b', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {j.summary}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                        <span className={`cf-pill ${statusPillClass(j.status)}`}>{j.status}</span>
                        {!j.isExample && (
                          <button type="button" className="cf-btn xs" style={{ height: '20px', padding: '0 6px', color: '#b91c1c' }} onClick={(e) => handleDeleteJob(e, j.job_id)}>
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
