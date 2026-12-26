import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import UnifiedNavbar from '../../components/shared/UnifiedNavbar';
import LabHeader from '../../components/labs/common/LabHeader';
import GuidedLabDrawer from '../../components/labs/common/GuidedLabDrawer';
import FinanceWorkbench from '../../components/labs/finance/FinanceWorkbench';
import { exportFinanceCircuitToQasm } from '../../quantum-engine/labs/finance-engine';
import { qasmToCircuit } from '../../quantum-engine/qasm-parser';
import { useCircuitStore } from '../../stores/circuitStore';
import '../../styles/labs.css';

export default function FinanceLabPage({ session }) {
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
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
    <div className="lab-page-container">
      <UnifiedNavbar session={session} />
      <LabHeader
        domain="Finance · Risk · Quantitative Markets"
        title="Quantum Finance Lab"
        status="ONLINE"
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
      />

      <div style={{ padding: '1rem 1.5rem 2.5rem', maxWidth: '1440px', width: '100%', margin: '0 auto', boxSizing: 'border-box' }}>
        <FinanceWorkbench session={session} onReportData={setReportData} />
      </div>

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
  );
}
