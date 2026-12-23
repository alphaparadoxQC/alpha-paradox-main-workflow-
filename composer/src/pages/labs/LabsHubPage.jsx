import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import UnifiedNavbar from '../../components/shared/UnifiedNavbar';
import { useRoleStore, ROLES } from '../../stores/roleStore';
import { ACADEMIC_TRACKS, SYLLABUS_MODULES } from '../../quantum-engine/labs/curriculum-tracks';
import InstructorDashboardModal from '../../components/labs/common/InstructorDashboardModal';
import EnterpriseDeploymentModal from '../../components/labs/common/EnterpriseDeploymentModal';
import '../../styles/labs.css';

export default function LabsHubPage({ session }) {
  const navigate = useNavigate();
  const currentRole = useRoleStore(state =>state.currentRole);
  const setRole = useRoleStore(state =>state.setRole);
  const academicTrack = useRoleStore(state =>state.academicTrack);
  const setAcademicTrack = useRoleStore(state =>state.setAcademicTrack);
  const credits = useRoleStore(state =>state.credits);
  const profile = useRoleStore(state =>state.profile);

  const [instructorModalOpen, setInstructorModalOpen] = useState(false);
  const [deploymentModalOpen, setDeploymentModalOpen] = useState(false);
  const [trackFilter, setTrackFilter] = useState('all'); // 'all' | 'btech' | 'mtech' | 'phd'

  const domainLabs = [
    {
      id: 'qml',
      title: 'Quantum Machine Learning (QML) Lab',
      path: '/labs/qml',
      domain: 'Artificial Intelligence',
      tag: 'VQC · QSVC Kernel · Barren Plateau',
      description: 'Interactive variational quantum classifier and quantum kernel studio. Train live decision boundaries, monitor barren plateau gradient variances, and benchmark against classical RBF-SVMs.',
      kpis: [
        { label: 'Models', val: 'VQC & QSVC'},
        { label: 'Kernel Matrix', val: 'K_ij Gram'},
        { label: 'Classical Baseline', val: 'RBF-SVM'}
      ]
    },
    {
      id: 'chemistry',
      title: 'Quantum Chemistry & Molecular Lab',
      path: '/labs/chemistry',
      domain: 'Quantum Chemistry',
      tag: 'VQE · STO-3G · Chemical Accuracy',
      description: 'Simulate molecular ground state energies with Variational Quantum Eigensolver (VQE). Sweep potential energy surfaces (PES) across bond lengths and compare against exact FCI reference curves.',
      kpis: [
        { label: 'Molecules', val: 'H₂, LiH, BeH₂, H₂O'},
        { label: 'Accuracy Band', val: '1.6 mHa'},
        { label: 'Ansatz', val: 'UCCSD / HEA'}
      ]
    },
    {
      id: 'chem-bio',
      title: 'Chemistry, Pharma & Bio-Simulation Lab',
      path: '/labs/chem-bio',
      domain: 'ChemEng · Pharma · Biotech · Micro',
      tag: 'Kinetics · NMR · QSAR QSVM · ADMET',
      description: 'University practicals for Chemistry, Pharma & Biotech: reaction barrier Eyring/Arrhenius kinetics, NMR J-coupling exact ED, QSAR ligand screening (QUBO+QSVM), and ADMET toxicity anomaly detection with .smi/.fasta upload.',
      kpis: [
        { label: 'Track A', val: 'Barrier & NMR'},
        { label: 'Track B', val: 'QSAR & ADMET'},
        { label: 'Formats', val: '.smi · .fasta · .xyz'}
      ]
    },
    {
      id: 'optimization',
      title: 'Quantum Optimization & Hybrid AI Lab',
      path: '/labs/optimization',
      domain: 'Combinatorial Optimization',
      tag: 'QAOA · QUBO · Graph Partitions',
      description: 'Interactive QAOA and QUBO workbench for Max-Cut, Vehicle Routing (VRP), and shift scheduling. Click to edit graph topologies, view QUBO heatmaps, and evaluate approximation ratios.',
      kpis: [
        { label: 'QAOA Depth', val: 'p = 1–4'},
        { label: 'Solvers', val: 'QAOA / Annealing'},
        { label: 'Interactive Canvas', val: 'Live Graph'}
      ]
    },
    {
      id: 'finance',
      title: 'Quantum Finance & Risk Lab',
      path: '/labs/finance',
      domain: 'Quantitative Finance',
      tag: 'Markowitz QUBO · QAE Speedup',
      description: 'Two-mode quantitative finance laboratory: Discrete Markowitz Mean-Variance QUBO with interactive Efficient Frontier, and Option Pricing with Quantum Amplitude Estimation (QAE) O(1/N) speedup.',
      kpis: [
        { label: 'Frontier', val: 'Markowitz'},
        { label: 'Convergence', val: 'O(1/N) vs O(1/√N)'},
        { label: 'Risk Metrics', val: '95% VaR & CVaR'}
      ]
    },
    {
      id: 'cryptography',
      title: 'Quantum Cryptography, QKD & PQC Security',
      path: '/labs/cryptography',
      domain: 'Cybersecurity & Telecom',
      tag: 'BB84 · Eve Intercept · NIST CBOM',
      description: 'Simulate BB84 photon channels with live Eve eavesdropper interception and 11% QBER threshold alerts. Scan source code to generate Cryptographic Bill of Materials (CBOM) with NIST PQC replacements.',
      kpis: [
        { label: 'QKD Channel', val: 'BB84 / E91'},
        { label: 'Abort Threshold', val: '11.0% QBER'},
        { label: 'PQC Standards', val: 'ML-KEM / ML-DSA'}
      ]
    },
    {
      id: 'qec-noise',
      title: 'Interactive QEC Lattice & Fault-Tolerance Lab',
      path: '/labs/qec-noise',
      domain: 'Fault Tolerance & Noise',
      tag: 'Rotated Surface Code · QLDPC · Decoders',
      description: 'Interactive error-correction sandbox: click data qubits to inject X/Z errors, observe real-time stabilizer plaquette lighting, run MWPM/BP-OSD decoders, and inspect log-log threshold scaling.',
      kpis: [
        { label: 'Lattices', val: 'Surface (d=3,5) & QLDPC'},
        { label: 'Decoders', val: 'MWPM / BP-OSD'},
        { label: 'Noise Sync', val: 'Custom / Hardware'}
      ]
    },
    {
      id: 'algorithms',
      title: 'Grover Search & Swap-Test Q-kNN Lab',
      path: '/labs/algorithms',
      domain: 'B.Tech Core Algorithms & Search',
      tag: 'Grover O(√N) · 7Q CSWAP · Q-kNN',
      description: 'Real N-qubit statevector Grover amplitude amplification vs O(N) classical linear search, plus explicit multi-qubit CSWAP Swap-Test Quantum k-Nearest Neighbors.',
      kpis: [
        { label: 'Database Size', val: 'Up to 256 States'},
        { label: 'Speedup', val: 'O(√N) vs O(N)'},
        { label: 'Q-kNN Verification', val: '7Q CSWAP'}
      ]
    }
  ];

  return (
 <div className="lab-page-container">
      {/* Top Banner */}
      <div style={{
        background: '#000000',
        borderBottom: '1px solid var(--lab-border)',
        padding: '2.5rem 2rem 2rem 2rem',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: '0.75rem'
      }}>
        <h1 style={{
          fontSize: '2.4rem',
          fontWeight: '900',
          letterSpacing: '-0.5px',
          margin: 0,
          color: '#ffffff'
        }}>
          Quantum Domain Labs
 </h1>

 <p style={{
          maxWidth: '720px',
          fontSize: '0.95rem',
          color: 'var(--lab-text-secondary)',
          lineHeight: '1.6',
          margin: 0
        }}>
          Explore {domainLabs.length} specialized, fully interactive university quantum laboratories across B.Tech, M.Tech, and PhD AI/ML curricula. Every workbench features exact numerical simulation, classical baseline comparisons, KaTeX lab manuals, and Composer export.
 </p>

        {/* Global Telemetry Metrics */}
 <div style={{
          display: 'flex',
          gap: '1.5rem',
          marginTop: '1rem',
          flexWrap: 'wrap',
          justifyContent: 'center'
        }}>
 <div className="lab-kpi-box"style={{ width: '160px', textAlign: 'center'}}>
 <span className="lab-kpi-label">Active Workbenches</span>
 <span className="lab-kpi-value cyan">{domainLabs.length} Labs</span>
 </div>
 <div className="lab-kpi-box"style={{ width: '160px', textAlign: 'center'}}>
 <span className="lab-kpi-label">Math Engines</span>
 <span className="lab-kpi-value emerald">Real Simulation</span>
 </div>
 <div className="lab-kpi-box"style={{ width: '160px', textAlign: 'center'}}>
 <span className="lab-kpi-label">Composer Bridge</span>
 <span className="lab-kpi-value cyan">Synchronized</span>
 </div>
 <div className="lab-kpi-box"style={{ width: '160px', textAlign: 'center'}}>
 <span className="lab-kpi-label">Guided Mode</span>
 <span className="lab-kpi-value amber">Auto-Graded</span>
 </div>
 </div>

        {/* Role-Based Access & Quota Control Bar */}
 <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          maxWidth: '1200px',
          marginTop: '1.5rem',
          padding: '10px 16px',
          background: 'var(--lab-bg-subpanel)',
          border: '1px solid var(--lab-border)',
          borderRadius: '6px',
          flexWrap: 'wrap',
          gap: '10px'
        }}>
          {/* Mode Switcher */}
 <div style={{ display: 'flex', alignItems: 'center', gap: '8px'}}>
 <span style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)', fontWeight: '600'}}>
              ACCESS MODE:
 </span>
 <div className="lab-toggle-group">
              {Object.values(ROLES).map(r =>(
 <button
                  key={r.id}
                  className={`lab-toggle-btn ${currentRole === r.id ? 'active': ''}`}
                  onClick={() =>setRole(r.id)}
                  style={{
                    fontSize: '0.7rem',
                    padding: '4px 10px',
                    color: currentRole === r.id ? r.color : ''
                  }}
                >
                  {r.badge}
 </button>
              ))}
 </div>
 </div>

          {/* Academic Track Switcher */}
 <div style={{ display: 'flex', alignItems: 'center', gap: '8px'}}>
 <span style={{ fontSize: '0.72rem', color: 'var(--lab-text-secondary)', fontWeight: '600'}}>
              SYLLABUS TRACK:
 </span>
 <div className="lab-toggle-group">
              {Object.values(ACADEMIC_TRACKS).map(t =>(
 <button
                  key={t.id}
                  className={`lab-toggle-btn ${academicTrack === t.id ? 'active': ''}`}
                  onClick={() => {
                    setAcademicTrack(t.id);
                    setTrackFilter(t.id);
                  }}
                  style={{
                    fontSize: '0.7rem',
                    padding: '4px 10px',
                    color: academicTrack === t.id ? 'var(--lab-cyan)' : ''
                  }}
                >
                  {t.label}
 </button>
              ))}
 </div>
 </div>

          {/* Action Tools */}
 <div style={{ display: 'flex', alignItems: 'center', gap: '8px'}}>
 <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              background: '#08080a',
              border: '1px solid #1e1e24',
              borderRadius: '4px',
              fontSize: '11px',
              fontFamily: 'var(--lab-font-mono)'
            }}>
 <span style={{ color: '#f4f4f5', fontWeight: '500'}}>{credits}</span>
 <span style={{ color: 'var(--lab-text-muted)', fontSize: '10px', textTransform: 'uppercase'}}>CR</span>
 </div>

 <button
              onClick={() =>setInstructorModalOpen(true)}
              className="lab-action-btn"
              style={{ color: 'var(--lab-emerald)', borderColor: 'rgba(16, 185, 129, 0.35)'}}
            >
 <span>Faculty Dashboard</span>
 </button>

 <button
              onClick={() =>setDeploymentModalOpen(true)}
              className="lab-action-btn"
            >
 <span>VPC / Host</span>
 </button>
 </div>
 </div>
 </div>

      {/* Grid of 6 Labs */}
 <main className="labs-hub-grid">
        {domainLabs.map(lab =>(
 <div
            key={lab.id}
            className="lab-hub-card"
            onClick={() =>navigate(lab.path)}
          >
 <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem'}}>
 <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap'}}>
 <span className="lab-hub-badge">{lab.domain}</span>
 <span style={{ fontSize: '0.7rem', color: 'var(--lab-text-muted)', fontFamily: 'var(--lab-font-mono)', whiteSpace: 'nowrap'}}>
                  {lab.tag}
 </span>
 </div>

 <h3 style={{
                fontSize: '1.15rem',
                fontWeight: '700',
                margin: 0,
                color: 'var(--lab-text-primary)'
              }}>
                {lab.title}
 </h3>

 <p style={{
                fontSize: '0.82rem',
                color: 'var(--lab-text-secondary)',
                lineHeight: '1.5',
                margin: 0
              }}>
                {lab.description}
 </p>
 </div>

            {/* Micro KPI Bar */}
 <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 1fr',
              gap: '6px',
              borderTop: '1px solid rgba(255, 255, 255, 0.05)',
              paddingTop: '0.75rem'
            }}>
              {lab.kpis.map((kpi, idx) =>(
 <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '2px'}}>
 <span style={{ fontSize: '0.62rem', color: 'var(--lab-text-muted)', fontFamily: 'var(--lab-font-mono)'}}>
                    {kpi.label}
 </span>
 <span style={{ fontSize: '0.74rem', color: 'var(--lab-text-primary)', fontWeight: '600', fontFamily: 'var(--lab-font-mono)'}}>
                    {kpi.val}
 </span>
 </div>
              ))}
 </div>

            {/* Launch Button */}
 <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: '0.5rem',
              borderTop: '1px solid rgba(255, 255, 255, 0.04)'
            }}>
 <span style={{ fontSize: '0.76rem', color: '#f4f4f5', fontWeight: '500'}}>
                Launch Interactive Workbench
 </span>
 <span style={{ color: '#f4f4f5', fontSize: '13px', fontFamily: 'var(--lab-font-mono)'}}>
                &rarr;
 </span>
 </div>
 </div>
        ))}
 </main>

      {/* IIT / NIT University Syllabus Matrix & Reality Check */}
      <section style={{ maxWidth: '1240px', width: '100%', margin: '0 auto 3rem auto', padding: '0 2rem' }}>
        <div className="lab-card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
            <div>
              <div style={{ fontSize: '1.05rem', fontWeight: '800', color: '#ffffff' }}>
                IIT / NIT Quantum AI &amp; ML University Syllabus Matrix ({profile.courseCode})
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--lab-text-secondary)', marginTop: '2px' }}>
                Direct mapping from classical CS/AI bottlenecks to live interactive quantum labs &amp; KaTeX manuals inside every Guided Lab Drawer.
              </div>
            </div>
            <div className="lab-toggle-group">
              {[
                { id: 'all', label: 'All Levels' },
                { id: 'btech', label: 'B.Tech' },
                { id: 'mtech', label: 'M.Tech' },
                { id: 'phd', label: 'PhD' }
              ].map(f => (
                <button
                  key={f.id}
                  className={`lab-toggle-btn ${trackFilter === f.id ? 'active' : ''}`}
                  onClick={() => setTrackFilter(f.id)}
                  style={{ fontSize: '0.7rem', padding: '4px 10px' }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{
            marginBottom: '12px',
            padding: '10px 12px',
            borderRadius: '6px',
            background: 'rgba(245, 158, 11, 0.08)',
            border: '1px solid rgba(245, 158, 11, 0.3)',
            fontSize: '0.72rem',
            color: '#fde68a',
            lineHeight: 1.45
          }}>
            <strong>Academic &amp; Faculty Reality Check:</strong> Theoretical exponential speedups (e.g., HHL, QPCA) assume efficient coherent QRAM state loading and low condition number κ. On NISQ simulators and hardware, well-tuned classical ML baselines remain competitive on standard tabular benchmarks—the genuine near-term frontier sits in quantum-native states, projected kernels, chemistry/materials, and hybrid QUBO optimization.
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="lab-table" style={{ fontSize: '0.74rem' }}>
              <thead>
                <tr>
                  <th>Level</th>
                  <th>Subject / Topic</th>
                  <th>Classical Bottleneck</th>
                  <th>Implemented Quantum Method</th>
                  <th>Datasets</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {SYLLABUS_MODULES
                  .filter(m => trackFilter === 'all' || m.track === trackFilter)
                  .map(mod => (
                    <tr key={mod.id}>
                      <td style={{ fontFamily: 'var(--lab-font-mono)', textTransform: 'uppercase', color: mod.track === 'phd' ? 'var(--lab-amber)' : mod.track === 'mtech' ? 'var(--lab-emerald)' : 'var(--lab-cyan)', fontWeight: '700' }}>
                        {mod.track}
                      </td>
                      <td style={{ fontWeight: '600', color: '#f4f4f5' }}>{mod.topic}</td>
                      <td style={{ color: 'var(--lab-text-secondary)' }}>{mod.classicalWall}</td>
                      <td style={{ color: '#e2e8f0' }}>{mod.quantumMethod}</td>
                      <td style={{ fontSize: '0.68rem', color: 'var(--lab-text-muted)' }}>{mod.datasets}</td>
                      <td>
                        <button
                          className="lab-action-btn primary"
                          onClick={() => navigate(mod.route)}
                          style={{ fontSize: '0.68rem', padding: '4px 10px', whiteSpace: 'nowrap' }}
                        >
                          Open Lab →
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

 <InstructorDashboardModal
        isOpen={instructorModalOpen}
        onClose={() =>setInstructorModalOpen(false)}
      />

 <EnterpriseDeploymentModal
        isOpen={deploymentModalOpen}
        onClose={() =>setDeploymentModalOpen(false)}
      />

 <UnifiedNavbar session={session} />
 </div>
  );
}

