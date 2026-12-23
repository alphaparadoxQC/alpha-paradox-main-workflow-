import React, { useState } from 'react';
import UnifiedNavbar from '../../components/shared/UnifiedNavbar';
import LabHeader from '../../components/labs/common/LabHeader';
import ChemBioWorkbench from '../../components/labs/chem-bio/ChemBioWorkbench';
import '../../styles/labs.css';

export default function ChemBioLabPage({ session }) {
  const [guideOpen, setGuideOpen] = useState(false);

  return (
    <div className="lab-page-container">
      <UnifiedNavbar session={session} />
      <LabHeader
        domain="Chemistry · Pharma · Bio-Simulation"
        title="Chem-Bio Virtual Lab"
        status="ONLINE"
        drawerOpen={guideOpen}
        onToggleDrawer={() => setGuideOpen((v) => !v)}
      />
      <div style={{ padding: '1rem 1.5rem 2.5rem', maxWidth: '1400px', width: '100%', margin: '0 auto', boxSizing: 'border-box' }}>
        {guideOpen && (
          <div className="lab-card" style={{ padding: '12px 16px', marginBottom: '1rem', fontSize: '0.74rem', color: 'var(--lab-text-secondary)', lineHeight: 1.55 }}>
            <strong style={{ color: '#f4f4f5' }}>Lab Guide (Phase 1 — Track A &amp; Track B)</strong>
            <div style={{ marginTop: '4px' }}>
              <strong>Track A (Chemistry &amp; ChemEng):</strong> Explore the collinear PySCF STO-3G <code>H + H₂ → H₂ + H</code> reaction barrier with Eyring/Arrhenius kinetics, compare exact FCI vs. Hartree–Fock <code>H₂</code> PES curves, and diagonalize coupled 2–4 spin NMR Hamiltonians (AX, AB, AMX, ABX, A₂B₂) against first-order weak-coupling baselines.
            </div>
            <div style={{ marginTop: '4px' }}>
              <strong>Track B (Pharma &amp; CADD):</strong> Upload a custom <code>.smi</code> library (or use the built-in 24/26 real drug scaffolds), run QUBO descriptor selection + 4-qubit <code>ZZ</code> Quantum Kernel SVM vs. RBF-SVM &amp; Logistic Regression, and screen ADMET toxicity alerts with One-Class Quantum Kernel vs. PCA-AE &amp; Isolation Forest.
            </div>
          </div>
        )}
        <ChemBioWorkbench />
      </div>
    </div>
  );
}
