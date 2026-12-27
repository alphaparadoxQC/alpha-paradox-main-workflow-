import React, { useState } from 'react';
import '../../../styles/chem-flagship.css';
import HpFolding3DTab from './HpFolding3DTab';
import DockingQDockOptTab from './DockingQDockOptTab';
import DmetQmmmTab from './DmetQmmmTab';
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
  const [internalTab, setInternalTab] = useState('hp_folding_3d');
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
            padding: '9px 12px',
            background: '#f8fafc',
            border: '1px solid #d8e0ea',
            borderRadius: '6px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0f172a' }}>
                Quantum Chemistry, Pharma &amp; Bio-Simulation Suite (Phases 1–4 + Flagship Folding / QDockOpt / DMET-QM/MM)
              </div>
              <div style={{ fontSize: '0.68rem', color: '#475569', marginTop: '2px' }}>
                Dual-mode execution with verified local <code>qiskit_nature 0.8.0</code> + <code>PySCF</code> benchmarks, ENCCS HP-QAOA, QDockOpt Ro5/PAINS, DMET-CAS/QM-MM, and offline browser fallbacks.
              </div>
            </div>
            <span style={{ fontSize: '0.6rem', color: '#475569', border: '1px solid #cbd5e1', background: '#ffffff', borderRadius: '3px', padding: '2px 7px', fontFamily: 'var(--ide-mono)' }}>
              Apache-2.0 / MIT / CC0 · PySCF, qiskit-nature, ENCCS, QDockOpt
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

      {tab === 'hp_folding_3d' && <HpFolding3DTab />}
      {tab === 'docking_qdockopt' && <DockingQDockOptTab />}
      {tab === 'dmet_qmmm' && <DmetQmmmTab />}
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
