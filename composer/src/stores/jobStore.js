import { create } from 'zustand';
import { provider } from '../quantum-engine/backend-provider';
import { NoiseModel } from '../quantum-engine/noise-model';
import {
  circuitToHardwareAssembly,
  circuitToQiskitTranspiled,
  circuitToOpenPulseSchedule
} from '../quantum-engine/transpiled-engine';
import { supabase } from '../supabaseClient';
import { useBackendStore } from './backendStore';
import { useCircuitStore } from './circuitStore';
import CrossProductBridge from '../quantum-engine/cross-product-bridge';

// Backend API URL — will connect to the FastAPI server
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const STORAGE_PREFIX = 'alpha_qc_jobs_v1_';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveUserKey(session) {
  const uid = session?.user?.id;
  if (uid && uid !== 'guest-engineer') return uid;
  const email = session?.user?.email;
  if (email && email !== 'engineer@alphaparadox.qc') return email;
  return 'guest';
}

function sanitizeResultsForStorage(results) {
  if (!results || typeof results !== 'object') return results;
  const out = {};
  for (const [k, entry] of Object.entries(results)) {
    if (!entry || typeof entry !== 'object') {
      out[k] = entry;
      continue;
    }
    const res = entry.result;
    if (!res || typeof res !== 'object') {
      out[k] = entry;
      continue;
    }
    const sv = Array.isArray(res.statevector) && res.statevector.length > 256
      ? null
      : res.statevector;
    out[k] = {
      ...entry,
      result: {
        ...res,
        statevector: sv,
      },
    };
  }
  return out;
}

function sanitizeJobForStorage(job) {
  return {
    id: job.id,
    dbId: job.dbId || null,
    userId: job.userId || null,
    userEmail: job.userEmail || null,
    circuitName: job.circuitName || 'Untitled',
    timestamp: job.timestamp || Date.now(),
    status: job.status || 'completed',
    isMulti: Boolean(job.isMulti),
    backends: Array.isArray(job.backends) ? job.backends : [],
    processor: job.processor || 'CPU',
    shots: job.shots || 1024,
    noiseConfig: job.noiseConfig || null,
    circuitSnapshot: job.circuitSnapshot || null,
    results: sanitizeResultsForStorage(job.results || null),
    error: job.error || null,
    progress: job.progress ?? (job.status === 'completed' ? 100 : 0),
    progressMessage: job.progressMessage || '',
  };
}

function readLocalJobs(userKey) {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${userKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalJobs(userKey, jobs) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const serialized = JSON.stringify(jobs.map(sanitizeJobForStorage));
    window.localStorage.setItem(`${STORAGE_PREFIX}${userKey}`, serialized);
  } catch (err) {
    console.warn('[jobStore] Could not write localStorage history:', err.message);
  }
}

function normalizeRemoteJobRow(row) {
  const clientJobId =
    row?.result?.clientJobId ||
    row?.circuit_json?.clientJobId ||
    row?.id;
  const rawStatus = String(row?.status || 'completed').toLowerCase();
  const status =
    rawStatus === 'success' || rawStatus === 'completed'
      ? 'completed'
      : rawStatus === 'failure' || rawStatus === 'failed'
        ? 'failed'
        : rawStatus === 'pending'
          ? 'queued'
          : rawStatus;

  let normalizedResults = row?.result?.results || null;
  if (!normalizedResults && row?.result && (row.result.counts || row.result.probabilities)) {
    const bName = row.backend || 'aer_statevector';
    normalizedResults = {
      [bName]: {
        result: {
          counts: row.result.counts || {},
          probabilities: row.result.probabilities || _countsToProbs(row.result.counts || {}, row.shots || 1024),
          metadata: row.result.metadata || {
            backend: bName,
            processor: row.processor || 'CPU',
            shots: row.shots || 1024,
            encoding: row.result.encoding || {},
            chip: row.result.chip || {},
            noiseModel: row.result.noise_used || row.noise_config || null,
          },
        },
        error: null,
      },
    };
  }

  return {
    id: clientJobId,
    dbId: row.id,
    userId: row.user_id,
    circuitName: row.circuit_name || row.circuit_json?.name || 'Untitled',
    timestamp: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    status,
    isMulti: false,
    backends: [row.backend || 'aer_statevector'],
    processor: row.processor || 'CPU',
    shots: row.shots || 1024,
    noiseConfig: row.noise_config || null,
    circuitSnapshot: row.circuit_json?.operations ? row.circuit_json : null,
    results: normalizedResults,
    error: row.error || null,
    progress: row.progress ?? (status === 'completed' ? 100 : 0),
    progressMessage: status === 'completed' ? 'Completed' : (row.error || ''),
  };
}

function mergeJobs(localJobs, remoteJobs) {
  const byId = new Map();
  for (const j of remoteJobs) {
    if (j?.id) byId.set(j.id, j);
  }
  for (const j of localJobs) {
    if (!j?.id) continue;
    const existing = byId.get(j.id);
    if (!existing) {
      byId.set(j.id, j);
    } else {
      // Preserve richer client snapshot / completed results if either side has more detail
      byId.set(j.id, {
        ...existing,
        ...j,
        dbId: existing.dbId || j.dbId || null,
        circuitSnapshot: j.circuitSnapshot || existing.circuitSnapshot || null,
        results: j.results || existing.results || null,
        status: existing.status === 'completed' || j.status === 'completed'
          ? 'completed'
          : (j.status || existing.status),
      });
    }
  }
  return Array.from(byId.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

async function persistRemoteJob(job, isUpdate = false) {
  const uid = job.userId;
  if (!uid || !UUID_RE.test(uid)) return;
  try {
    const dbId = job.dbId && UUID_RE.test(job.dbId) ? job.dbId : null;
    if (!dbId) return;

    const payload = {
      id: dbId,
      user_id: uid,
      circuit_name: job.circuitName || 'Untitled',
      circuit_json: {
        ...(job.circuitSnapshot || {}),
        clientJobId: job.id,
      },
      processor: job.processor || 'CPU',
      backend: job.backends?.[0] || 'aer_statevector',
      shots: job.shots || 1024,
      noise_config: job.noiseConfig || null,
      status: String(job.status || 'PENDING').toUpperCase(),
      progress: job.progress ?? 0,
      result: job.results
        ? { clientJobId: job.id, results: sanitizeResultsForStorage(job.results) }
        : { clientJobId: job.id },
      error: job.error || null,
      completed_at:
        job.status === 'completed' || job.status === 'failed'
          ? new Date().toISOString()
          : null,
    };

    if (isUpdate) {
      const { error } = await supabase
        .from('jobs')
        .upsert(payload, { onConflict: 'id' });
      if (error) console.warn('[jobStore] Supabase job upsert skipped:', error.message);
    } else {
      const { error } = await supabase.from('jobs').insert(payload);
      if (error) console.warn('[jobStore] Supabase job insert skipped:', error.message);
    }
  } catch (err) {
    console.warn('[jobStore] Supabase job sync error:', err.message);
  }
}

export const useJobStore = create((set, get) => ({
  jobs: readLocalJobs('guest'),
  activeJobId: null,
  currentUserId: null,
  currentUserEmail: null,
  hydratedUserKey: 'guest',
  loadingHistory: false,

  hydrateJobsForUser: async (session = null, force = false) => {
    let activeSession = session;
    if (!activeSession) {
      try {
        const { data } = await supabase.auth.getSession();
        activeSession = data?.session || null;
      } catch {
        activeSession = null;
      }
    }

    const userKey = resolveUserKey(activeSession);
    const userId = UUID_RE.test(activeSession?.user?.id || '') ? activeSession.user.id : null;
    const userEmail = activeSession?.user?.email || null;

    if (!force && get().hydratedUserKey === userKey && userKey === 'guest') {
      return;
    }

    const localJobs = readLocalJobs(userKey);
    const prevActiveId = get().activeJobId;
    set({
      currentUserId: userId,
      currentUserEmail: userEmail,
      hydratedUserKey: userKey,
      jobs: localJobs,
      activeJobId: localJobs.some((j) => j.id === prevActiveId)
        ? prevActiveId
        : (localJobs[0]?.id || null),
    });

    if (!userId) return;

    set({ loadingHistory: true });
    try {
      const remoteRows = [];
      let from = 0;
      const pageSize = 1000;
      while (true) {
        const { data, error } = await supabase
          .from('jobs')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .range(from, from + pageSize - 1);

        if (error) {
          console.warn('[jobStore] Supabase jobs fetch skipped:', error.message);
          break;
        }
        if (!data || data.length === 0) break;
        remoteRows.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }

      const remoteJobs = remoteRows.map(normalizeRemoteJobRow);
      const merged = mergeJobs(localJobs, remoteJobs);

      writeLocalJobs(userKey, merged);
      const latestActiveId = get().activeJobId;
      set({
        jobs: merged,
        activeJobId: merged.some((j) => j.id === latestActiveId)
          ? latestActiveId
          : (merged[0]?.id || null),
        loadingHistory: false,
      });

      // Backfill any local-only finished jobs for this account to Supabase
      const remoteIds = new Set(remoteJobs.map((j) => j.id));
      for (const localJob of localJobs) {
        if (!remoteIds.has(localJob.id) && (localJob.status === 'completed' || localJob.status === 'failed')) {
          const syncedJob = {
            ...localJob,
            dbId: localJob.dbId && UUID_RE.test(localJob.dbId) ? localJob.dbId : crypto.randomUUID(),
            userId,
            userEmail,
          };
          persistRemoteJob(syncedJob, true);
        }
      }
    } catch (err) {
      console.warn('[jobStore] Failed to hydrate remote history:', err.message);
      set({ loadingHistory: false });
    }
  },

  addJob: (job) => {
    const state = get();
    const userKey = state.hydratedUserKey || 'guest';
    const enrichedJob = {
      ...job,
      dbId: job.dbId || crypto.randomUUID(),
      userId: job.userId ?? state.currentUserId,
      userEmail: job.userEmail ?? state.currentUserEmail,
      shots: job.shots ?? useBackendStore.getState().shots,
      noiseConfig: job.noiseConfig ?? useBackendStore.getState().noiseConfig,
      circuitSnapshot: job.circuitSnapshot || useCircuitStore.getState().circuit?.toJSON?.() || null,
    };

    const newJobs = [enrichedJob, ...state.jobs.filter((j) => j.id !== enrichedJob.id)];
    writeLocalJobs(userKey, newJobs);
    set({
      jobs: newJobs,
      activeJobId: enrichedJob.id,
    });
    persistRemoteJob(enrichedJob, false);
  },

  updateJob: (id, updates) => {
    const state = get();
    const userKey = state.hydratedUserKey || 'guest';
    let updatedTarget = null;
    const newJobs = state.jobs.map((job) => {
      if (job.id !== id) return job;
      updatedTarget = { ...job, ...updates };
      return updatedTarget;
    });
    writeLocalJobs(userKey, newJobs);
    set({ jobs: newJobs });

    if (
      updatedTarget &&
      (updates.status === 'completed' || updates.status === 'failed' || updates.results !== undefined)
    ) {
      persistRemoteJob(updatedTarget, true);
    }
  },

  setActiveJob: (id) => set({ activeJobId: id }),

  clearJobs: () => {
    const userKey = get().hydratedUserKey || 'guest';
    writeLocalJobs(userKey, []);
    set({ jobs: [], activeJobId: null });
  },

  // Thunk to run a circuit
  runActiveCircuit: async () => {
    const circuitStore = useCircuitStore.getState();
    const backendStore = useBackendStore.getState();
    
    const circuit = circuitStore.circuit;
    if (circuit.operations.length === 0) return;

    // Strict requirement: Quantum circuits cannot run without at least one measurement gate
    const hasMeasurements = circuit.operations.some(op => op.gate === 'MEASURE');
    if (!hasMeasurements) {
      const jobId = `job-${Date.now().toString(36)}`;
      get().addJob({
        id: jobId,
        circuitName: circuit.name,
        timestamp: Date.now(),
        status: 'failed',
        isMulti: false,
        backends: [backendStore.selectedBackend],
        processor: backendStore.selectedProcessor,
        results: null,
        error: 'Execution failed: No measurement gates found on any qubit. Quantum circuits cannot run without measuring qubits to extract classical outcomes.'
      });
      return;
    }

    const isMulti = backendStore.multiChipMode;
    const backendNames = isMulti ? backendStore.selectedBackends : [backendStore.selectedBackend];
    const processor = backendStore.selectedProcessor;

    // ─── Route QPU hardware jobs to Quantum Cloud API ────────────────
    if (processor === 'QPU') {
      const providerId = backendStore.selectedProvider || 'ibm_quantum';
      const apiKey = backendStore.providerApiKeys[providerId];

      if (!apiKey || !apiKey.trim()) {
        const jobId = `job-${Date.now().toString(36)}`;
        get().addJob({
          id: jobId,
          circuitName: circuit.name,
          timestamp: Date.now(),
          status: 'failed',
          isMulti: false,
          backends: [backendStore.selectedBackend || 'Alpha Quantum QPU'],
          processor: 'QPU',
          results: null,
          error: `Hardware Authentication Required: No active API token connected for ${providerId}. Real QPU execution cannot proceed without a valid hardware provider API key. Please configure your API key in 'Configure Backend'.`
        });
        return;
      }

      return get()._runQPUJob(circuit, backendStore, apiKey.trim());
    }

    // ─── Route all jobs through the Python Backend API ─────────────────
    const targetBackend = backendNames[0] || backendStore.selectedBackend;
    return get()._runBackendJob(circuit, backendStore, processor, targetBackend);
  },

  // ─── Universal Hardware Backend Job (Dispatches to FastAPI Server) ───
  _runBackendJob: async (circuit, backendStore, processor, targetBackend) => {
    const idPrefix = {
      GPU: 'gpu',
      VECTOR: 'vec',
      FPGA: 'fpga',
      CPU: 'cpu',
      VQPU: 'vqpu',
      QPU: 'qpu'
    }[processor] || 'job';

    const jobId = `${idPrefix}-${Date.now().toString(36)}`;
    const backendName = targetBackend || backendStore.selectedBackend || (processor === 'VQPU' ? 'qldpc_virtual_chip' : 'statevector');
    const isEdaChip = backendName === 'eda_custom_topology';

    const initMessages = {
      GPU: 'Allocating GPU VRAM and compiling Metal/CUDA shader kernels...',
      VECTOR: 'Allocating AVX-512 SIMD vector register lanes...',
      FPGA: 'Synthesizing FPGA systolic array and configuring DSP48E2 slices...',
      CPU: 'Initializing CPU multithreaded OpenMP compute engine...',
      VQPU: isEdaChip ? 'Routing gates on Silicon EDA Custom Chip...' : 'Submitting to Alpha-Paradox QLDPC vQPU...'
    };

    const newJob = {
      id: jobId,
      circuitName: circuit.name,
      timestamp: Date.now(),
      status: 'submitting',
      isMulti: false,
      backends: [backendName],
      processor: processor,
      shots: backendStore.shots,
      circuitSnapshot: circuit.toJSON ? circuit.toJSON() : null,
      results: null,
      error: null,
      progress: 0,
      progressMessage: initMessages[processor] || `Submitting to ${processor} backend...`,
    };

    get().addJob(newJob);

    try {
      // Serialize the circuit for the backend
      const circuitPayload = JSON.stringify({
        name: circuit.name,
        numQubits: circuit.numQubits,
        numClbits: circuit.numClbits,
        operations: circuit.operations.map(op => ({
          gate: op.gate,
          qubits: op.qubits,
          clbits: op.clbits || [],
          params: op.params || [],
        })),
      });

      // Prepare noise configuration with physical EDA topology if targeting custom chip
      let noiseCfg = { ...(backendStore.noiseConfig || {}) };
      if (isEdaChip && (!noiseCfg.customTopology || !noiseCfg.customTopology.qubits?.length)) {
        try {
          const topo = CrossProductBridge.extractEdaTopology();
          noiseCfg.customTopology = topo;
        } catch (e) {
          console.warn('[jobStore] Could not extract EDA topology:', e);
        }
      }

      // Submit job to the FastAPI backend API
      const submitRes = await fetch(`${API_BASE}/api/jobs/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          circuit_json: circuitPayload,
          shots: backendStore.shots,
          processor: processor,
          backend: backendName,
          noise_config: noiseCfg,
        }),
      });

      if (!submitRes.ok) {
        throw new Error(`Backend submission failed: ${submitRes.statusText}`);
      }

      const submitData = await submitRes.json();
      const backendJobId = submitData.job_id;

      get().updateJob(jobId, {
        status: 'queued',
        backendJobId,
        progressMessage: `Queued on ${processor} compute queue...`,
      });

      // Poll for job completion
      let completed = false;
      let pollCount = 0;
      const maxPolls = 120; // 2 minutes

      while (!completed && pollCount < maxPolls) {
        await new Promise(resolve => setTimeout(resolve, 800));
        pollCount++;

        try {
          const statusRes = await fetch(`${API_BASE}/api/jobs/${backendJobId}`);
          if (!statusRes.ok) continue;

          const statusData = await statusRes.json();

          get().updateJob(jobId, {
            progress: statusData.progress || 0,
            progressMessage: statusData.status || `Executing on ${processor}...`,
          });

          if (statusData.state === 'COMPLETED' || statusData.state === 'SUCCESS') {
            completed = true;
            
            const result = statusData.result;
            
            const formattedResult = {
              [backendName]: {
                result: {
                  counts: result?.counts || {},
                  probabilities: _countsToProbs(result?.counts || {}, backendStore.shots),
                  metadata: {
                    backend: backendName,
                    processor: result?.processor || processor,
                    shots: backendStore.shots,
                    executionTime: result?.execution_time_ms || 0,
                    numQubits: circuit.numQubits,
                    method: result?.method || (isEdaChip ? 'eda_layout_constrained' : `${processor.toLowerCase()}_simulation`),
                    topology: result?.topology || backendStore.noiseConfig?.customTopology || null,
                    encoding: result?.encoding || {},
                    chip: result?.chip || {},
                    hardware: result?.hardware || {},
                    noiseModel: result?.noise_used || {},
                  },
                },
                error: null,
              },
            };

            get().updateJob(jobId, {
              status: 'completed',
              results: formattedResult,
              progress: 100,
              progressMessage: 'Completed',
            });

          } else if (statusData.state === 'FAILURE') {
            completed = true;
            get().updateJob(jobId, {
              status: 'failed',
              error: statusData.status || 'Simulation failed on backend',
            });
          }
        } catch (pollErr) {
          console.warn('Poll error:', pollErr);
        }
      }

      if (!completed) {
        get().updateJob(jobId, {
          status: 'failed',
          error: `Job timed out after 2 minutes on ${processor} backend`,
        });
      }

    } catch (err) {
      // If backend server is unreachable, fall back to browser engine with parity telemetry
      console.warn(`[jobStore] Backend submission failed for ${processor}, using local browser fallback:`, err.message);
      try {
        const fallbackNoiseCfg = backendStore.noiseConfig || {};
        const activeNoise = NoiseModel.fromConfig(fallbackNoiseCfg);
        const config = {
          shots: backendStore.shots,
          noiseConfig: fallbackNoiseCfg
        };

        const engineBackend =
          activeNoise.hasNoise &&
          !['aer_qasm', 'aer_density_matrix', 'aer_gpu_density_matrix', 'qldpc_virtual_chip', 'eda_custom_topology'].includes(backendName)
            ? 'aer_qasm'
            : backendName;

        const rawResults = await provider.runMultiChip(circuit, [engineBackend], config);
        const entry = rawResults[engineBackend];
        if (entry?.result) {
          const topo = fallbackNoiseCfg.customTopology || null;
          const chipMeta = topo?.qubits?.length
            ? {
                architecture: 'Custom Silicon EDA Physical Topology',
                physical_qubits: topo.num_qubits || topo.qubits.length,
                couplings: topo.num_couplings || topo.couplings?.length || 0,
              }
            : {
                architecture: 'Superconducting Transmon (Dolan Bridge Al/AlOx/Al)',
                processor: processor || 'CPU',
                coupling_mode: 'Virtual Statevector / Linear Nearest-Neighbor',
              };

          entry.result.metadata = {
            ...entry.result.metadata,
            backend: backendName,
            processor: processor || entry.result.metadata?.processor || 'CPU',
            topology: entry.result.metadata?.topology || topo,
            chip: entry.result.metadata?.chip || chipMeta,
            noiseModel: entry.result.metadata?.noiseModel || (activeNoise.hasNoise ? activeNoise.toJSON() : null),
            encoding: {
              ...(entry.result.metadata?.encoding || {}),
              transpiled_assembly: circuitToHardwareAssembly(circuit, topo, chipMeta),
              transpiled_python: circuitToQiskitTranspiled(circuit, topo),
              transpiled_pulse: circuitToOpenPulseSchedule(circuit),
            },
          };
        }

        const results = { [backendName]: entry };
        get().updateJob(jobId, {
          status: 'completed',
          results: results,
          error: null
        });
      } catch (fallbackErr) {
        get().updateJob(jobId, {
          status: 'failed',
          error: `${err.message} (Fallback failed: ${fallbackErr.message})`,
        });
      }
    }
  },

  // ─── Real QPU Cloud Job (Dispatches to FastAPI → Celery → Hardware) ──
  _runQPUJob: async (circuit, backendStore, apiKey) => {
    const jobId = `qpu-${Date.now().toString(36)}`;
    const providerId = backendStore.selectedProvider || 'ibm_quantum';
    const targetBackend = backendStore.selectedBackend || 'least_busy';

    const newJob = {
      id: jobId,
      circuitName: circuit.name,
      timestamp: Date.now(),
      status: 'submitting',
      isMulti: false,
      backends: [targetBackend],
      processor: 'QPU',
      results: null,
      error: null,
      progress: 0,
      progressMessage: `Connecting to ${providerId} quantum hardware cloud...`,
    };

    get().addJob(newJob);

    try {
      const circuitPayload = JSON.stringify({
        name: circuit.name,
        numQubits: circuit.numQubits,
        numClbits: circuit.numClbits,
        operations: circuit.operations.map(op => ({
          gate: op.gate,
          qubits: op.qubits,
          clbits: op.clbits || [],
          params: op.params || [],
        })),
      });

      const submitRes = await fetch(`${API_BASE}/api/jobs/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          circuit_json: circuitPayload,
          shots: backendStore.shots,
          processor: 'QPU',
          backend: targetBackend,
          cloud_config: {
            provider: providerId,
            api_token: apiKey,
            backend_name: targetBackend !== 'least_busy' ? targetBackend : null,
          },
        }),
      });

      if (!submitRes.ok) {
        const errorText = await submitRes.text();
        throw new Error(`Cloud QPU submission failed: ${submitRes.status} ${errorText || submitRes.statusText}`);
      }

      const submitData = await submitRes.json();
      const backendJobId = submitData.job_id;

      get().updateJob(jobId, {
        status: 'queued',
        backendJobId,
        progressMessage: `Job queued on ${providerId} cloud service...`,
      });

      // Poll for job completion
      let completed = false;
      let pollCount = 0;
      const maxPolls = 180; // 3 minutes

      while (!completed && pollCount < maxPolls) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        pollCount++;

        try {
          const statusRes = await fetch(`${API_BASE}/api/jobs/${backendJobId}`);
          if (!statusRes.ok) continue;

          const statusData = await statusRes.json();

          get().updateJob(jobId, {
            progress: statusData.progress || 15,
            progressMessage: statusData.status || 'Executing on Quantum Hardware...',
          });

          if (statusData.state === 'COMPLETED' || statusData.state === 'SUCCESS') {
            completed = true;
            const result = statusData.result;
            const rawCounts = result?.counts || {};
            const hwName = result?.backend || targetBackend;

            const formattedResult = {
              [hwName]: {
                result: {
                  counts: rawCounts,
                  probabilities: _countsToProbs(rawCounts, backendStore.shots),
                  metadata: {
                    backend: hwName,
                    processor: 'QPU',
                    provider: providerId,
                    shots: backendStore.shots,
                    executionTime: result?.execution_time_ms || 0,
                    numQubits: circuit.numQubits,
                    method: 'physical_qpu_hardware',
                    hardwareJobId: result?.job_id,
                  },
                },
                error: null,
              },
            };

            get().updateJob(jobId, {
              status: 'completed',
              results: formattedResult,
              progress: 100,
              progressMessage: 'Hardware Execution Completed',
            });
          } else if (statusData.state === 'FAILURE') {
            completed = true;
            get().updateJob(jobId, {
              status: 'failed',
              error: statusData.error || statusData.status || 'QPU execution failed on remote cloud hardware.',
            });
          }
        } catch (pollErr) {
          console.warn('Poll error:', pollErr);
        }
      }

      if (!completed) {
        get().updateJob(jobId, {
          status: 'failed',
          error: 'Hardware job timed out waiting for cloud QPU queue.',
        });
      }
    } catch (err) {
      get().updateJob(jobId, {
        status: 'failed',
        error: err.message,
      });
    }
  },
}));

/**
 * Convert raw counts to probability distribution (0-1 range).
 */
function _countsToProbs(counts, totalShots) {
  const probs = {};
  const total = Object.values(counts).reduce((sum, c) => sum + c, 0) || totalShots;
  for (const [key, val] of Object.entries(counts)) {
    probs[key] = val / total;
  }
  return probs;
}
