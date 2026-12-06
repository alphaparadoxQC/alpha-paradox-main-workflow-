import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRoleStore, ROLES } from '../../../stores/roleStore';
import InstructorDashboardModal from './InstructorDashboardModal';
import EnterpriseDeploymentModal from './EnterpriseDeploymentModal';

export default function LabHeader({
  title,
  domain,
  status = 'ONLINE',
  onToggleDrawer,
  drawerOpen,
  onOpenComposer,
  extraActions
}) {
  const navigate = useNavigate();
  const currentRole = useRoleStore(state =>state.currentRole);
  const setRole = useRoleStore(state =>state.setRole);
  const credits = useRoleStore(state =>state.credits);

  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [instructorModalOpen, setInstructorModalOpen] = useState(false);
  const [deploymentModalOpen, setDeploymentModalOpen] = useState(false);

  const roleMeta = ROLES[currentRole] || ROLES.student;

  return (
 <>
 <header className="lab-header">
 <div className="lab-header-left">
 <button
            className="lab-back-btn"
            onClick={() =>navigate('/labs')}
            title="Back to Quantum Labs Hub"
          >
 <span>&larr;</span>
 <span>Labs Hub</span>
 </button>

 <div style={{ width: '1px', height: '16px', background: '#262c36'}} />

 <div className="lab-title-badge">
 <span style={{ color: 'var(--lab-text-secondary)', fontSize: '12px', fontWeight: 500 }}>
              {domain} /
 </span>
 <span>{title}</span>
 <span className="lab-status-pill">
 <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--lab-emerald)'}} />
 <span>{status}</span>
 </span>
 </div>
 </div>

 <div className="lab-header-right">
          {extraActions}

          {/* Credits Meter */}
 <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '0 8px',
              height: '28px',
              background: '#08080a',
              border: '1px solid #262c36',
              borderRadius: '4px',
              fontSize: '11px',
              fontFamily: 'var(--lab-font-mono)',
              whiteSpace: 'nowrap'
            }}
            title="Remaining vQPU compute execution credits"
          >
 <span style={{ color: credits >20 ? 'var(--lab-cyan)': 'var(--lab-amber)', fontWeight: '600'}}>
              {credits}
 </span>
 <span style={{ color: 'var(--lab-text-muted)', fontSize: '10px', textTransform: 'uppercase'}}>CR</span>
 </div>

          {/* Role Switcher Button */}
 <div style={{ position: 'relative'}}>
 <button
              onClick={() =>setRoleMenuOpen(!roleMenuOpen)}
              className="lab-action-btn"
              style={{
                borderColor: roleMeta.color,
                color: roleMeta.color,
                fontSize: '11px',
                fontFamily: 'var(--lab-font-mono)',
                padding: '0 8px'
              }}
              title="Switch Platform Access Mode"
            >
 <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: roleMeta.color }} />
 <span>{roleMeta.badge}</span>
 <span style={{ fontSize: '9px'}}>v</span>
 </button>

            {roleMenuOpen && (
 <div
                style={{
                  position: 'absolute',
                  top: '100%',
                  right: 0,
                  marginTop: '6px',
                  background: '#030304',
                  border: '1px solid #262c36',
                  borderRadius: '5px',
                  width: '240px',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.85)',
                  zIndex: 100,
                  padding: '6px'
                }}
              >
 <div style={{ fontSize: '10px', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-text-muted)', padding: '4px 8px', textTransform: 'uppercase'}}>
                  Select Access Mode
 </div>
                {Object.values(ROLES).map(r =>(
 <div
                    key={r.id}
                    onClick={() =>{
                      setRole(r.id);
                      setRoleMenuOpen(false);
                    }}
                    style={{
                      padding: '8px',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      background: currentRole === r.id ? 'rgba(0, 229, 255, 0.08)': 'transparent',
                      border: currentRole === r.id ? '1px solid rgba(0, 229, 255, 0.35)': '1px solid transparent',
                      marginBottom: '4px'
                    }}
                  >
 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
 <span style={{ fontSize: '11.5px', fontWeight: '600', color: r.color }}>
                        {r.title}
 </span>
                      {currentRole === r.id && (
 <span style={{ fontSize: '10px', fontFamily: 'var(--lab-font-mono)', color: 'var(--lab-cyan)'}}>ACTIVE</span>
                      )}
 </div>
 <div style={{ fontSize: '10.5px', color: 'var(--lab-text-secondary)', marginTop: '2px'}}>
                      {r.tagline}
 </div>
 </div>
                ))}
 </div>
            )}
 </div>

          {/* Instructor Mode Quick Launch Button */}
          {currentRole === 'instructor'&& (
 <button
              className="lab-action-btn"
              onClick={() =>setInstructorModalOpen(true)}
              style={{ color: 'var(--lab-emerald)', borderColor: 'rgba(16, 185, 129, 0.35)'}}
              title="Open Syllabus and Cohort Gradebook"
            >
 <span>Faculty</span>
 </button>
          )}

          {/* Enterprise Deployment Button */}
 <button
            className="lab-action-btn"
            onClick={() =>setDeploymentModalOpen(true)}
            title="View On-Prem Docker & VPC Setup"
          >
 <span>VPC / Host</span>
 </button>

          {onOpenComposer && (
 <button
              className="lab-action-btn"
              onClick={onOpenComposer}
              title="Export circuit into Alpha Composer Studio"
              style={{ color: 'var(--lab-cyan)', borderColor: 'rgba(0, 229, 255, 0.35)'}}
            >
 <span>Composer</span>
 </button>
          )}

 <button
            className={`lab-action-btn ${drawerOpen ? 'primary': ''}`}
            onClick={onToggleDrawer}
            title="Toggle Guided Lab Checklist and Report"
          >
 <span>Guided</span>
 <span style={{ fontSize: '10px'}}>{drawerOpen ? '>': '<'}</span>
 </button>
 </div>
 </header>

      {/* Instructor Dashboard Modal */}
 <InstructorDashboardModal
        isOpen={instructorModalOpen}
        onClose={() =>setInstructorModalOpen(false)}
      />

      {/* Enterprise Deployment Modal */}
 <EnterpriseDeploymentModal
        isOpen={deploymentModalOpen}
        onClose={() =>setDeploymentModalOpen(false)}
      />
 </>
  );
}
