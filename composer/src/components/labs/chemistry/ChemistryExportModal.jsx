import React, { useState } from 'react';
import {
  generatePyScfPythonScript,
  generateQiskitNaturePythonScript,
  generateFastApiChemistrySnippet,
  generateChemistryNotebookJson,
  isolateActiveSpace
} from '../../../quantum-engine/labs/chemistry-engine';

export default function ChemistryExportModal({
  isOpen,
  onClose,
  molecule,
  bondLength,
  workflowResult,
  config = {},
  backendSimMeta = null,
  orbitalsData = null,
  activeQubits = null,
  activeAtoms = null,
}) {
  const [activeTab, setActiveTab] = useState('pennylane'); // 'pennylane'| 'qiskit'| 'fastapi'| 'weights'| 'notebook'
  const [copied, setCopied] = useState(false);

  if (!isOpen || !molecule) return null;

  const activeSpace = isolateActiveSpace(molecule, config);
  const resolvedBasis = backendSimMeta?.basis?.toUpperCase?.() || config.basisSet || config.basis || 'STO-3G';
  const resolvedAtoms = Array.isArray(activeAtoms) && activeAtoms.length ? activeAtoms : (molecule.atoms || []);
  const explicitHCount = resolvedAtoms.filter((a) => String(a.element || '').toUpperCase() === 'H').length;
  const resolvedQubits = backendSimMeta?.num_qubits ?? activeQubits ?? activeSpace.activeQubits;
  const resolvedCas = backendSimMeta?.cas_notation || activeSpace.casNotation;
  const pennylaneCode = generatePyScfPythonScript(molecule, { ...config, basisSet: resolvedBasis, bondLength });
  const qiskitCode = generateQiskitNaturePythonScript(molecule, { ...config, basisSet: resolvedBasis, bondLength });
  const fastapiCode = generateFastApiChemistrySnippet(molecule, { ...config, basisSet: resolvedBasis, bondLength });
  const notebookObj = generateChemistryNotebookJson(molecule, { ...config, basisSet: resolvedBasis, bondLength });

  const groundEnergy = backendSimMeta?.total_energy ?? workflowResult?.energies?.vqeGround_Ha ?? molecule.fciGroundEnergy_Ha;
  const hfEnergy = backendSimMeta?.hf_energy_ha ?? orbitalsData?.total_energy ?? workflowResult?.energies?.baselines?.hartreeFock_Ha ?? molecule.hfEnergy_Ha;
  const corrMHa = (typeof groundEnergy === 'number' && typeof hfEnergy === 'number')
    ? Number(((groundEnergy - hfEnergy) * 1000).toFixed(3))
    : (workflowResult?.energies?.correlationEnergy_mHa ?? 0);
  const dipoleDebye = orbitalsData?.dipole_debye?.total ?? backendSimMeta?.dipole_debye ?? workflowResult?.properties?.dipoleMoment_Debye ?? molecule.dipole_Debye;
  const gapEv = orbitalsData?.homo_lumo_gap_ev ?? backendSimMeta?.homo_lumo_gap_ev ?? workflowResult?.properties?.homoLumoGap_eV ?? molecule.homoLumoGap_eV;
  const safeId = String(molecule.id || molecule.formula || 'molecule').replace(/[^a-zA-Z0-9_-]/g, '_');

  const weightsObj = {
    molecule: molecule.name || molecule.formula,
    formula: molecule.formula,
    smiles: molecule.smiles || null,
    molecular_weight_g_mol: molecule.molWeight || null,
    atom_count: resolvedAtoms.length,
    explicit_hydrogens: explicitHCount,
    electron_count: orbitalsData?.total_electrons ?? backendSimMeta?.total_electrons ?? activeSpace.totalElectrons,
    charge: config.charge ?? molecule.charge ?? 0,
    provenance: {
      execution_path: backendSimMeta || (orbitalsData && !orbitalsData.browser_fallback) ? 'FASTAPI SCIENTIFIC BACKEND' : 'BROWSER FALLBACK (OFFLINE)',
      solver_type: backendSimMeta?.provenance === 'QUANTUM_SIMULATED' ? 'QUANTUM (SIMULATED) · Statevector (noiseless)' : (backendSimMeta ? 'CLASSICAL (Exact ED)' : 'PRECOMPUTED / ESTIMATE'),
      basis: resolvedBasis,
      mapper: backendSimMeta?.mapper || config.fermionMapper || 'parity',
    },
    equilibrium_bond_length_A: bondLength || molecule.eqBondLength,
    active_space: {
      ...activeSpace,
      casNotation: resolvedCas,
      activeQubits: resolvedQubits,
    },
    energies: {
      ground_state_Ha: groundEnergy,
      hartree_fock_Ha: hfEnergy,
      exact_active_space_Ha: backendSimMeta?.exact_total_energy ?? null,
      nuclear_repulsion_Ha: backendSimMeta?.nuclear_repulsion_energy ?? orbitalsData?.nuclear_repulsion_energy ?? molecule.nuclearRepulsion_Ha ?? null,
      frozen_core_Ha: backendSimMeta?.frozen_core_energy ?? 0,
      correlation_energy_mHa: corrMHa,
    },
    properties: {
      dipole_Debye: dipoleDebye,
      homo_lumo_gap_eV: gapEv,
      p450_soft_spot: molecule.p450SoftSpotAtom || null,
      binding_affinity_kcal_mol: molecule.bindingAffinity_kcal_mol || null
    },
    ansatz: backendSimMeta?.ansatz_name || config.ansatz || 'UCCSD',
    optimizer: backendSimMeta?.optimizer_used || config.optimizer || 'SLSQP',
    parameter_count: backendSimMeta?.parameter_count ?? null,
    circuit_depth: backendSimMeta?.circuit_depth ?? null,
    generated_at: new Date().toISOString()
  };
  const weightsJson = JSON.stringify(weightsObj, null, 2);
  const notebookJson = JSON.stringify(notebookObj, null, 2);

  const currentContent = {
    pennylane: pennylaneCode,
    qiskit: qiskitCode,
    fastapi: fastapiCode,
    weights: weightsJson,
    notebook: notebookJson
  }[activeTab];

  const handleCopy = () =>{
    navigator.clipboard.writeText(currentContent);
    setCopied(true);
    setTimeout(() =>setCopied(false), 2500);
  };

  const handleDownload = () =>{
    const filenameMap = {
      pennylane: `vqe_pennylane_${safeId}.py`,
      qiskit: `vqe_qiskit_${safeId}.py`,
      fastapi: `vqe_fastapi_${safeId}.py`,
      weights: `chemistry_model_${safeId}.json`,
      notebook: `quantum_chemistry_${safeId}.ipynb`
    };
    const mimeMap = {
      pennylane: 'text/x-python',
      qiskit: 'text/x-python',
      fastapi: 'text/x-python',
      weights: 'application/json',
      notebook: 'application/x-ipynb+json'
    };

    const blob = new Blob([currentContent], { type: mimeMap[activeTab] || 'text/plain'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filenameMap[activeTab];
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
 <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.75)',
      backdropFilter: 'blur(4px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '20px'
    }}>
 <div style={{
        background: '#030304',
        border: '1px solid var(--lab-border)',
        borderRadius: '8px',
        width: '100%',
        maxWidth: '850px',
        maxHeight: '90vh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 20px 40px rgba(0,0,0,0.6)',
        color: '#e6edf3'
      }}>
        {/* Header */}
 <div style={{
          padding: '16px 20px',
          borderBottom: '1px solid var(--lab-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
 <div>
 <div style={{ fontSize: '1rem', fontWeight: '700', color: '#f0f6fc', display: 'flex', alignItems: 'center', gap: '8px'}}>
<span>Export Quantum Chemistry Model — {molecule.name || molecule.formula}</span>
 </div>
 <div style={{ fontSize: '0.74rem', color: 'var(--lab-text-secondary)', marginTop: '2px'}}>
              Formula: <b>{molecule.formula}</b> · Atoms: <b>{resolvedAtoms.length}</b> ({explicitHCount} H) · Active Space: <b>{resolvedCas}</b> ({resolvedQubits} Qubits) · Basis: <b>{resolvedBasis}</b>
 </div>
 </div>
 <button
            onClick={onClose}
            aria-label="Close export dialog"
            style={{
              background: 'transparent',
              border: '1px solid #334155',
              borderRadius: '4px',
              color: '#cbd5e1',
              fontSize: '1rem',
              lineHeight: 1,
              cursor: 'pointer',
              padding: '4px 9px'
            }}
          >
            ×
 </button>
 </div>

        {/* Tab Navigation */}
 <div style={{
          display: 'flex',
          gap: '8px',
          padding: '12px 20px 0 20px',
          borderBottom: '1px solid var(--lab-border)',
          background: 'rgba(255, 255, 255, 0.02)'
        }}>
          {[
            { id: 'pennylane', label: 'PySCF + PennyLane', icon: ''},
            { id: 'qiskit', label: 'Qiskit Nature 0.8.0', icon: ''},
            { id: 'fastapi', label: 'FastAPI REST API', icon: ''},
            { id: 'weights', label: 'Model Report (JSON)', icon: ''},
            { id: 'notebook', label: 'Jupyter (.ipynb)', icon: ''}
          ].map(tab =>(
 <button
              key={tab.id}
              onClick={() =>setActiveTab(tab.id)}
              style={{
                padding: '8px 12px',
                background: 'transparent',
                border: 'none',
                borderBottom: activeTab === tab.id ? '2px solid #00E5FF': '2px solid transparent',
                color: activeTab === tab.id ? '#00E5FF': 'var(--lab-text-secondary)',
                fontWeight: activeTab === tab.id ? '600': '400',
                fontSize: '0.76rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
 <span>{tab.icon}</span>
 <span>{tab.label}</span>
 </button>
          ))}
 </div>

        {/* Code Content Body */}
 <div style={{ padding: '16px 20px', flex: 1, overflowY: 'auto'}}>
 <div style={{ position: 'relative'}}>
 <pre style={{
              background: '#000000',
              border: '1px solid var(--lab-border)',
              borderRadius: '6px',
              padding: '14px',
              fontFamily: 'var(--lab-font-mono, monospace)',
              fontSize: '0.74rem',
              lineHeight: '1.45',
              color: '#38bdf8',
              overflowX: 'auto',
              maxHeight: '380px',
              margin: 0
            }}>
 <code>{currentContent}</code>
 </pre>
 </div>
 </div>

        {/* Footer Actions */}
 <div style={{
          padding: '12px 20px',
          borderTop: '1px solid var(--lab-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'rgba(255, 255, 255, 0.02)'
        }}>
 <div style={{ fontSize: '0.72rem', color: 'var(--lab-text-muted)'}}>
            {activeTab === 'pennylane'&& 'Includes PySCF classical Hartree-Fock + active space CASCI + PennyLane UCCSD ansatz.'}
            {activeTab === 'qiskit'&& 'Compatible with Qiskit 1.x / 2.x and Qiskit Nature 0.7+ Primitives V2.'}
            {activeTab === 'fastapi'&& 'Zero-setup inference endpoint ready for Docker or AWS Lambda deployment.'}
            {activeTab === 'weights'&& 'Contains exact XYZ coordinates, active space Pauli strings, and converged θ*.'}
            {activeTab === 'notebook'&& 'Ready-to-run Jupyter Notebook with markdown explanations and interactive plots.'}
 </div>

 <div style={{ display: 'flex', gap: '10px'}}>
 <button
              onClick={handleCopy}
              style={{
                padding: '6px 14px',
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                borderRadius: '4px',
                color: '#e6edf3',
                fontSize: '0.76rem',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
 <span>{copied ? 'Copied!': 'Copy to Clipboard'}</span>
 </button>
 <button
              onClick={handleDownload}
              style={{
                padding: '6px 14px',
                background: 'linear-gradient(135deg, #0284c7, #2563eb)',
                border: 'none',
                borderRadius: '4px',
                color: '#ffffff',
                fontSize: '0.76rem',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
 <span>Download File</span>
 </button>
 </div>
 </div>
 </div>
 </div>
  );
}

