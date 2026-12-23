/**
 * Pure-JS browser_fallback stubs for Avogadro-style /labs/chemistry surface & property routes.
 * Used only when FastAPI PySCF backend is unreachable (e.g., static hosting on alphaparadoxqc.com).
 * Clearly flags `browser_fallback: true` — never claims live PySCF orbital/Hessian output.
 */

const PRESET_ORBITAL_BENCHMARKS = {
  H2: {
    label: 'Hydrogen (H₂)',
    basis: 'sto-3g',
    method: 'RHF',
    charge: 0,
    spin: 0,
    total_electrons: 2,
    electronic_energy: -1.83696799,
    nuclear_repulsion_energy: 0.71996899,
    total_energy: -1.116999,
    homo_index: 0,
    lumo_index: 1,
    homo_lumo_gap_ev: 34.2038,
    dipole_debye: { x: 0, y: 0, z: 0, total: 0 },
    mulliken_charges: [
      { atom_idx: 0, element: 'H', charge: 0.0 },
      { atom_idx: 1, element: 'H', charge: 0.0 },
    ],
    mo_table: [
      { index: 0, label: 'HOMO', spin: 'both', energy_ha: -0.580629, energy_ev: -15.7997, occ: 2.0, status_pct: 100.0 },
      { index: 1, label: 'LUMO', spin: 'both', energy_ha: 0.676336, energy_ev: 18.404, occ: 0.0, status_pct: 0.0 },
    ],
    close_contacts: [],
  },
  H2O: {
    label: 'Water (H₂O)',
    basis: 'sto-3g',
    method: 'RHF',
    charge: 0,
    spin: 0,
    total_electrons: 10,
    electronic_energy: -84.13227,
    nuclear_repulsion_energy: 9.16957,
    total_energy: -74.9627,
    homo_index: 4,
    lumo_index: 5,
    homo_lumo_gap_ev: 27.1,
    dipole_debye: { x: 0, y: 0, z: -1.71, total: 1.71 },
    mulliken_charges: [
      { atom_idx: 0, element: 'O', charge: -0.33 },
      { atom_idx: 1, element: 'H', charge: 0.165 },
      { atom_idx: 2, element: 'H', charge: 0.165 },
    ],
    mo_table: [
      { index: 3, label: 'HOMO-1', spin: 'both', energy_ha: -0.452, energy_ev: -12.3, occ: 2.0, status_pct: 100.0 },
      { index: 4, label: 'HOMO', spin: 'both', energy_ha: -0.391, energy_ev: -10.64, occ: 2.0, status_pct: 100.0 },
      { index: 5, label: 'LUMO', spin: 'both', energy_ha: 0.605, energy_ev: 16.46, occ: 0.0, status_pct: 0.0 },
    ],
    close_contacts: [],
  },
};

export function runOrbitalsFallback({ preset = 'H2O' } = {}) {
  const key = String(preset || 'H2O').toUpperCase();
  const data = PRESET_ORBITAL_BENCHMARKS[key] || PRESET_ORBITAL_BENCHMARKS.H2O;
  return {
    lab_id: 'chembio.surfaces.orbitals',
    execution_mode: 'BROWSER_PRESET_FALLBACK',
    browser_fallback: true,
    scf_converged: true,
    note: 'Connect a live FastAPI PySCF backend for custom molecules and exact RHF/UHF orbital tables.',
    ...data,
  };
}

export function runSurfaceCubeFallback({ preset = 'H2O', surface_type = 'mo', resolution = 'low' } = {}) {
  const defaults = { mo: 0.03, esp: 0.004, density: 0.02, spin_density: 0.005 };
  return {
    lab_id: 'chembio.surfaces.cube',
    execution_mode: 'BROWSER_UNAVAILABLE_FALLBACK',
    browser_fallback: true,
    label: preset,
    surface_type,
    resolution,
    isovalue_default: defaults[surface_type] ?? 0.03,
    grid_shape: [0, 0, 0],
    min_val: 0,
    max_val: 0,
    cube_text: '',
    cube_bytes: 0,
    note: '3D Gaussian .cube generation requires the live FastAPI PySCF cubegen backend.',
  };
}

export function runFrequenciesFallback({ preset = 'H2O', peak_width = 40, scale_factor = 1.0 } = {}) {
  return {
    lab_id: 'chembio.surfaces.frequencies',
    execution_mode: 'BROWSER_UNAVAILABLE_FALLBACK',
    browser_fallback: true,
    label: preset,
    peak_width,
    scale_factor,
    modes: [],
    spectrum: { wavenumbers: [], intensities: [], intensities_normalized: [] },
    note: 'Harmonic Hessian vibrational frequencies require the live FastAPI PySCF backend.',
  };
}

export function runRelaxGeometryFallback({ preset = 'H2O' } = {}) {
  return {
    lab_id: 'chembio.surfaces.relax_geometry',
    execution_mode: 'BROWSER_UNAVAILABLE_FALLBACK',
    browser_fallback: true,
    label: preset,
    converged: false,
    optimizer_used: 'unavailable_offline',
    num_steps: 0,
    steps: [],
    note: 'Analytical-gradient geometry relaxation requires the live FastAPI PySCF backend.',
  };
}
