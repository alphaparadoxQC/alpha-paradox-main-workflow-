import React, { useState } from 'react';
import TrackAChemistryTab from './TrackAChemistryTab';
import TrackBPharmaTab from './TrackBPharmaTab';
import TrackBDockingTab from './TrackBDockingTab';
import TrackCBiotechTab from './TrackCBiotechTab';
import TrackCMultiOmicsTab from './TrackCMultiOmicsTab';
import TrackDMicrobiologyTab from './TrackDMicrobiologyTab';
import Phase4FrontiersTab from './Phase4FrontiersTab';
import PennyLaneNewChemTab from './PennyLaneNewChemTab';

export const CHEM_BIO_TABS = [
  { id: 'track_a', label: 'Track A: Reaction & NMR', sub: 'Barrier · Kinetics · J-Coupling' },
  { id: 'track_b', label: 'Track B: Pharma QSAR & ADMET', sub: 'QUBO+QSVM · One-Class QKernel' },
  { id: 'track_b_dock', label: 'Track B.3: QM/MM Docking', sub: 'PDB Pocket · PySCF Polarization' },
  { id: 'track_c', label: 'Track C: Biotech & Folding', sub: 'HP/MJ QUBO · Bioprocess QAOA' },
  { id: 'track_c_omics', label: 'Track C.3: Multi-Omics', sub: 'RNA-seq QUBO · Biomarker QSVM' },
  { id: 'track_d', label: 'Track D: Microbiology & AMR', sub: 'AMR ΔΔG · Phylo QUBO · Epitope' },
  { id: 'phase4', label: 'Phase 4: Research Frontiers', sub: 'CASCI · Lattices · KIE · FBA · ENAQT' },
  { id: 'pennylane_new', label: 'Spectroscopy & QPE Cost', sub: 'Vibronic · XAS/RIXS · GQSP · GeoOpt' }
];

export default function ChemBioWorkbench({ activeTab = null, onTabChange = null, hideTabBar = false }) {
  const [internalTab, setInternalTab] = useState('track_a');
  const tab = activeTab ?? internalTab;
  const setTab = (next) => {
    if (onTabChange) onTabChange(next);
    else setInternalTab(next);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {!hideTabBar && (
        <div
          className="lab-card"
          style={{
            padding: '12px 14px',
            background: 'linear-gradient(135deg, rgba(16,185,129,0.06), rgba(56,189,248,0.05))'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <div style={{ fontSize: '0.96rem', fontWeight: 700, color: '#f4f4f5' }}>
                Quantum Chemistry, Pharma &amp; Bio-Simulation Suite (Phases 1–4 + PennyLane New)
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--lab-text-secondary)', marginTop: '2px' }}>
                Dual-mode execution with verified local <code>qiskit_nature 0.8.0</code> + <code>PySCF</code> benchmarks, zero-RDKit <code>.smi</code>/<code>.fasta</code>/<code>.pdb</code>/<code>.fcidump</code>/<code>.csv</code> parsing, and offline browser fallbacks.
              </div>
            </div>
            <span style={{ fontSize: '0.62rem', color: '#94a3b8', border: '1px solid var(--lab-border)', borderRadius: '10px', padding: '2px 8px' }}>
              Apache-2.0 · qiskit-nature, PySCF &amp; PennyLaneAI/qml
            </span>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
            {CHEM_BIO_TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`lab-toggle-btn ${tab === t.id ? 'active' : ''}`}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', padding: '6px 12px', gap: '1px' }}
              >
                <span style={{ fontSize: '0.74rem', fontWeight: 600 }}>{t.label}</span>
                <span style={{ fontSize: '0.58rem', opacity: 0.72, fontFamily: 'monospace' }}>{t.sub}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'track_a' && <TrackAChemistryTab />}
      {tab === 'track_b' && <TrackBPharmaTab />}
      {tab === 'track_b_dock' && <TrackBDockingTab />}
      {tab === 'track_c' && <TrackCBiotechTab />}
      {tab === 'track_c_omics' && <TrackCMultiOmicsTab />}
      {tab === 'track_d' && <TrackDMicrobiologyTab />}
      {tab === 'phase4' && <Phase4FrontiersTab />}
      {tab === 'pennylane_new' && <PennyLaneNewChemTab />}
    </div>
  );
}
