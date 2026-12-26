import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import UnifiedNavbar from '../../components/shared/UnifiedNavbar';
import LabHeader from '../../components/labs/common/LabHeader';
import GuidedLabDrawer from '../../components/labs/common/GuidedLabDrawer';
import UniversalInputDrawer from '../../components/labs/common/UniversalInputDrawer';
import LabKatexManual from '../../components/labs/common/LabKatexManual';
import { ResearchArtifactProvider } from '../../components/labs/common/ResearchArtifactContext';
import FinanceWorkbench from '../../components/labs/finance/FinanceWorkbench';
import { exportFinanceCircuitToQasm } from '../../quantum-engine/labs/finance-engine';
import { qasmToCircuit } from '../../quantum-engine/qasm-parser';
import { useCircuitStore } from '../../stores/circuitStore';
import '../../styles/labs.css';
import '../../styles/finance-ide.css';

export default function FinanceLabPage({ session }) {
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [reportData, setReportData] = useState({});
  const [activePresetId, setActivePresetId] = useState('phase1-track-b');

  const presets = [
    { id: 'phase1-track-b', name: 'Track B · Portfolio QAOA + Ledoit-Wolf Baseline', config: { track: 'track_b' } },
    { id: 'qgan-pricing', name: 'Track B · qGAN Option Pricing (Qiskit 10)', config: { track: 'track_b' } },
    { id: 'gci-credit', name: 'Track B · GCI Credit Risk & QSVM (Qiskit 09)', config: { track: 'track_b' } },
  ];

  const steps = [
    {
      title: 'Inspect Track B Live Modules (#6–#9)',
      desc: 'Compare QUBO/QAOA/VQE, MLQAE derivatives, VaR/CVaR fat-tail stress, and GCI credit risk against fair classical baselines.',
      pass: true,
    },
    {
      title: 'Verify Provenance & Offline Fallback Badges',
      desc: 'Every card explicitly marks CLASSICAL, QUANTUM (SIMULATED), BENCHMARK SYNTHETIC, and FastAPI vs. Browser Fallback.',
      pass: true,
    },
    {
      title: 'Export Circuit or Reproducibility Report',
      desc: 'Export OpenQASM 2.0 into Composer, CSV baseline tables, or reproducible JSON reports.',
      pass: Boolean(reportData?.data),
    },
  ];

  const handleOpenInComposer = () => {
    const qasm = reportData?.data?.qasm || exportFinanceCircuitToQasm('portfolio', 1024, 2, true);
    try {
      const circuitObj = qasmToCircuit(qasm);
      useCircuitStore.getState().loadCircuit(circuitObj);
      navigate('/composer');
    } catch {
      navigate('/composer');
    }
  };

  return (
    <ResearchArtifactProvider>
      <div className="lab-page-container finance-ide-root">
        <UnifiedNavbar session={session} />
        <LabHeader
          domain="Finance · Risk · Quantitative Markets"
          title="Quantum Finance Lab"
          status="ONLINE"
          drawerOpen={drawerOpen}
          onToggleDrawer={() => {
            setDrawerOpen((v) => !v);
            setManualOpen(false);
          }}
          onOpenComposer={handleOpenInComposer}
          extraActions={(
            <>
              <button
                type="button"
                className={`lab-action-btn ${uploadOpen ? 'primary' : ''}`}
                onClick={() => setUploadOpen((v) => !v)}
                title="Open Universal Dataset & File Ingestion Drawer"
              >
                <span>Data Ingest</span>
              </button>
              <button
                type="button"
                className={`lab-action-btn ${manualOpen ? 'primary' : ''}`}
                onClick={() => {
                  setManualOpen((v) => !v);
                  setDrawerOpen(false);
                }}
                title="Toggle KaTeX Quantitative Finance Reference Manual"
              >
                <span>Math Manual</span>
              </button>
            </>
          )}
        />

        <FinanceWorkbench session={session} onReportData={setReportData} />

        {manualOpen && (
          <aside className="fin-katex-drawer" aria-label="Finance Lab Math Manual">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '8px' }}>
              <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#e2e8f0' }}>KaTeX Reference Manual</span>
              <button type="button" className="lab-action-btn" onClick={() => setManualOpen(false)}>Close</button>
            </div>
            <LabKatexManual labId="finance" />
          </aside>
        )}

        <UniversalInputDrawer
          isOpen={uploadOpen}
          onClose={() => setUploadOpen(false)}
          onPrepared={() => setUploadOpen(false)}
        />

        {drawerOpen && (
          <GuidedLabDrawer
            labName="Quantum Finance Lab"
            presets={presets}
            activePresetId={activePresetId}
            onSelectPreset={(p) => setActivePresetId(p.id)}
            onReset={() => setActivePresetId('phase1-track-b')}
            steps={steps}
            reportData={reportData}
            onOpenComposer={handleOpenInComposer}
            onClose={() => setDrawerOpen(false)}
          />
        )}
      </div>
    </ResearchArtifactProvider>
  );
}
