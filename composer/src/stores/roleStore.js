import { create } from 'zustand';
import { ACADEMIC_TRACKS } from '../quantum-engine/labs/curriculum-tracks';

export const ROLES = {
  student: {
    id: 'student',
    title: 'Student Mode',
    badge: 'STUDENT',
    tagline: 'Guided curricula, scoped tooling & auto-graded lab notebooks',
    color: '#f4f4f5',
    quotas: {
      maxShots: 2048,
      maxQubits: 12,
      maxQecRounds: 10,
      creditCostPerRun: 5
    }
  },
  instructor: {
    id: 'instructor',
    title: 'Instructor / Faculty Mode',
    badge: 'INSTRUCTOR',
    tagline: 'Cohort management, weekly syllabus release & gradebook auditing',
    color: 'var(--lab-emerald)',
    quotas: {
      maxShots: 8192,
      maxQubits: 20,
      maxQecRounds: 25,
      creditCostPerRun: 2
    }
  },
  researcher: {
    id: 'researcher',
    title: 'Researcher / Enterprise Mode',
    badge: 'RESEARCHER',
    tagline: 'Unconstrained execution, raw QPU Hamiltonian exports & pulse physics',
    color: 'var(--lab-amber)',
    quotas: {
      maxShots: 32768,
      maxQubits: 101,
      maxQecRounds: 100,
      creditCostPerRun: 0
    }
  }
};

const DEFAULT_PROFILE = {
  name: 'Aarav Sharma',
  studentId: 'AP-IITKGP-2026-042',
  institution: 'IIT / NIT National Quantum AI Curriculum Lab',
  courseCode: ACADEMIC_TRACKS.btech.courseCode,
  instructorName: 'Prof. S. Bhattacharya'
};

const DEFAULT_CURRICULUM = [
  { week: 1, title: 'Algorithm Notebook & Circuit Composer', labRoute: '/composer', labId: 'circuit', unlocked: true, targetHours: 3 },
  { week: 2, title: 'B.Tech QSVM, Grover Search & Q-kNN', labRoute: '/labs/algorithms', labId: 'algorithms', unlocked: true, targetHours: 4 },
  { week: 3, title: 'Quantum ML: OvA, Data Re-Uploading, Q-Means & FRQI', labRoute: '/labs/qml', labId: 'qml', unlocked: true, targetHours: 5 },
  { week: 4, title: 'M.Tech HHL/QSVT, QBM, DisCoCat QNLP & Robotics', labRoute: '/labs/optimization', labId: 'optimization', unlocked: true, targetHours: 5 },
  { week: 5, title: 'Molecular VQE & Quantum Finance QAE', labRoute: '/labs/chemistry', labId: 'chemistry', unlocked: true, targetHours: 4 },
  { week: 6, title: 'Quantum Federated Learning (QFL) + BB84 QKD', labRoute: '/labs/cryptography', labId: 'cryptography', unlocked: true, targetHours: 4 },
  { week: 7, title: 'PhD Frontiers: QCBM, TDA, Tang & DQC PDEs', labRoute: '/labs/qml', labId: 'phd-qml', unlocked: true, targetHours: 5 },
  { week: 8, title: 'AI-for-Quantum: ML QEC Decoders & RL Control', labRoute: '/labs/qec-noise', labId: 'qec-noise', unlocked: true, targetHours: 6 }
];

const DEFAULT_COHORT = [
  { id: 'STU-01', name: 'Aarav Sharma', studentId: 'AP-MAKAUT-042', completedLabs: 6, totalScore: 98, grade: 'A+', status: 'Active' },
  { id: 'STU-02', name: 'Priyanshu Das', studentId: 'AP-MAKAUT-018', completedLabs: 6, totalScore: 94, grade: 'A', status: 'Active' },
  { id: 'STU-03', name: 'Ananya Sen', studentId: 'AP-MAKAUT-007', completedLabs: 5, totalScore: 89, grade: 'A-', status: 'Review Needed' },
  { id: 'STU-04', name: 'Rohan Mehta', studentId: 'AP-MAKAUT-055', completedLabs: 6, totalScore: 96, grade: 'A+', status: 'Active' },
  { id: 'STU-05', name: 'Sneha Roy', studentId: 'AP-MAKAUT-081', completedLabs: 4, totalScore: 82, grade: 'B+', status: 'Late Lab 5' },
  { id: 'STU-06', name: 'Vikram Patel', studentId: 'AP-MAKAUT-099', completedLabs: 6, totalScore: 92, grade: 'A', status: 'Active' }
];

const initialTrack =
  (typeof window !== 'undefined' && localStorage.getItem('ap_academic_track')) || 'btech';

export const useRoleStore = create((set, get) => ({
  currentRole: (typeof window !== 'undefined' && localStorage.getItem('ap_user_role')) || 'student',
  academicTrack: ACADEMIC_TRACKS[initialTrack] ? initialTrack : 'btech',
  profile: {
    ...DEFAULT_PROFILE,
    courseCode: (ACADEMIC_TRACKS[initialTrack] || ACADEMIC_TRACKS.btech).courseCode
  },
  credits: 85,
  maxCredits: 100,
  curriculum: DEFAULT_CURRICULUM,
  cohort: DEFAULT_COHORT,
  submissions: [],
  recentJobs: [
    { id: 'AP-8492', lab: 'QEC & Noise', status: 'Completed', latencyMs: 142, creditsDeducted: 5, timestamp: Date.now() - 60000 },
    { id: 'AP-8491', lab: 'Quantum Chemistry', status: 'Completed', latencyMs: 310, creditsDeducted: 5, timestamp: Date.now() - 180000 }
  ],

  setAcademicTrack: (track) => {
    if (!ACADEMIC_TRACKS[track]) return;
    if (typeof window !== 'undefined') {
      localStorage.setItem('ap_academic_track', track);
    }
    set(state => ({
      academicTrack: track,
      profile: {
        ...state.profile,
        courseCode: ACADEMIC_TRACKS[track].courseCode
      }
    }));
  },

  setRole: (role) => {
    if (!ROLES[role]) return;
    if (typeof window !== 'undefined') {
      localStorage.setItem('ap_user_role', role);
    }
    set({ currentRole: role });
  },

  deductCredits: (cost = 5, labName = 'Simulation') => {
    const current = get().credits;
    if (current < cost) {
      return false; // Insufficient credits
    }
    const newCredit = Math.max(0, current - cost);
    const newJob = {
      id: `AP-${Math.floor(1000 + Math.random() * 9000)}`,
      lab: labName,
      status: 'Completed',
      latencyMs: Math.floor(80 + Math.random() * 220),
      creditsDeducted: cost,
      timestamp: Date.now()
    };
    set(state => ({
      credits: newCredit,
      recentJobs: [newJob, ...state.recentJobs].slice(0, 10)
    }));
    return true;
  },

  resetCredits: () => set({ credits: 100 }),

  toggleWeekUnlock: (weekNumber) => set(state => ({
    curriculum: state.curriculum.map(w =>
      w.week === weekNumber ? { ...w, unlocked: !w.unlocked } : w
    )
  })),

  addSubmission: (submission) => set(state => ({
    submissions: [submission, ...state.submissions]
  })),

  exportGradebookCsv: () => {
    const cohort = get().cohort;
    const header = 'Student ID,Name,Completed Labs,Total Score,Grade,Status\n';
    const rows = cohort.map(s => `${s.studentId},"${s.name}",${s.completedLabs},${s.totalScore},${s.grade},${s.status}`).join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gradebook-makaut-qc401-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}));

