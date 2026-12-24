import React, { useState } from 'react';
import TrackAChemistryTab from './TrackAChemistryTab';
import TrackBPharmaTab from './TrackBPharmaTab';
import TrackBDockingTab from './TrackBDockingTab';
import TrackCBiotechTab from './TrackCBiotechTab';
import TrackCMultiOmicsTab from './TrackCMultiOmicsTab';
import TrackDMicrobiologyTab from './TrackDMicrobiologyTab';
import Phase4FrontiersTab from './Phase4FrontiersTab';
import PennyLaneNewChemTab from './PennyLaneNewChemTab';
import { CHEM_BIO_TABS } from './chemBioTabs';

export default function ChemBioWorkbench({ activeTab = null, onTabChange = null, hideTabBar = false }) {
  const [internalTab, setInternalTab] = useState('track_a');
  const tab = activeTab ?? internalTab;
  const setTab = (next) => {
    if (onTabChange) onTabChange(next);
    else setInternalTab(next);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {!hideTabBar && (
        <div
          style={{
            padding: '8px 10px',
            background: '#0a0d12',
            border: '1px solid #1e2633',
            borderRadius: '5px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#e6ecf5' }}>
                Quantum Chemistry, Pharma &amp; Bio-Simulation Suite (Phases 1–4 + PennyLane New)
              </div>
              <div style={{ fontSize: '0.68rem', color: '#8b98ad', marginTop: '2px' }}>
                Dual-mode execution with verified local <code>qiskit_nature 0.8.0</code> + <code>PySCF</code> benchmarks, zero-RDKit <code>.smi</code>/<code>.fasta</code>/<code>.pdb</code>/<code>.fcidump</code>/<code>.csv</code> parsing, and offline browser fallbacks.
              </div>
            </div>
            <span style={{ fontSize: '0.6rem', color: '#8b98ad', border: '1px solid #1e2633', borderRadius: '3px', padding: '2px 7px', fontFamily: 'var(--ide-mono)' }}>
              Apache-2.0 · qiskit-nature, PySCF &amp; PennyLaneAI/qml
            </span>
          </div>

          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '8px' }}>
            {CHEM_BIO_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`chem-ide-suitetab ${tab === t.id ? 'active' : ''}`}
              >
                <span className="chem-ide-suitetab-title">{t.label}</span>
                <span className="chem-ide-suitetab-sub">{t.sub}</span>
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
