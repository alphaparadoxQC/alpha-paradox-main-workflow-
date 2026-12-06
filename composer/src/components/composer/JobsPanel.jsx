import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useJobStore } from '../../stores/jobStore';

export default function JobsPanel() {
  const navigate = useNavigate();
  const { jobs, activeJobId, setActiveJob, loadingHistory, hydrateJobsForUser } = useJobStore();

  useEffect(() => {
    hydrateJobsForUser();
  }, [hydrateJobsForUser]);

  const handleOpenJob = (jobId) => {
    setActiveJob(jobId);
    navigate(`/results?job=${encodeURIComponent(jobId)}`);
  };

  if (jobs.length === 0) {
    return (
      <div className="jobs-panel" style={{ overflowY: 'auto' }}>
        <table className="job-table">
          <thead>
            <tr>
              <th>Circuit ID</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={2} style={{ color: '#94a3b8', fontSize: '0.78rem', padding: '1rem 0.75rem', textAlign: 'center' }}>
                {loadingHistory
                  ? 'Loading saved circuit history...'
                  : 'No executed circuits yet for this account.'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="jobs-panel" style={{ overflowY: 'auto' }}>
      <table className="job-table">
        <thead>
          <tr>
            <th>Circuit ID</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map(job => (
            <tr
              key={job.id}
              onClick={() => handleOpenJob(job.id)}
              title={`${job.circuitName || 'Untitled'} • ${job.timestamp ? new Date(job.timestamp).toLocaleString() : ''}`}
              style={{
                cursor: 'pointer',
                background: job.id === activeJobId ? 'rgba(59, 130, 246, 0.14)' : undefined
              }}
            >
              <td style={{ fontFamily: 'monospace' }}>
                <div>{job.id.replace('job-', '')}</div>
                {job.circuitName && (
                  <div style={{ fontSize: '0.68rem', color: '#94a3b8', fontFamily: 'sans-serif', marginTop: '2px' }}>
                    {job.circuitName}
                  </div>
                )}
              </td>
              <td>
                <span
                  className="job-status-icon"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    color:
                      job.status === 'completed'
                        ? '#34d399'
                        : job.status === 'failed'
                          ? '#f87171'
                          : '#fbbf24',
                  }}
                >
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      backgroundColor:
                        job.status === 'completed'
                          ? '#10b981'
                          : job.status === 'failed'
                            ? '#ef4444'
                            : '#f59e0b',
                    }}
                  />
                  {job.status === 'completed' ? 'Done' : job.status === 'failed' ? 'Failed' : 'Running'}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
