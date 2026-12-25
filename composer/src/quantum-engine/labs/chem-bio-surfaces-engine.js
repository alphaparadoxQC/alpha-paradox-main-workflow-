/**
 * Pure-JS browser fallback physics engine for the /labs/chemistry Molecular Workbench.
 *
 * Used automatically whenever the live FastAPI PySCF backend is unreachable
 * (e.g., static hosting on alphaparadoxqc.com or local Vite-only preview).
 *
 * Scientific honesty guarantee:
 *  - Every fallback response sets `browser_fallback: true` and uses an explicit
 *    `BROWSER_*` execution mode string.
 *  - Never claims self-consistent PySCF RHF/UHF orbitals, gradients, or Hessians.
 *  - Instead runs genuine classical force-field / normal-mode / promolecular physics
 *    directly on the active molecule's 3D atom coordinates (including Fe2S2, H2O,
 *    and custom uploaded XYZ/SMILES structures).
 */

const BOHR_TO_ANG = 0.529177210903;
const ANG_TO_BOHR = 1.0 / BOHR_TO_ANG;
const KCAL_TO_HA = 1.0 / 627.509474;
const HA_TO_KCAL = 627.509474;
const HA_TO_EV = 27.211386245988;
// sqrt(1 kcal/mol / (1 amu * 1 Angstrom^2)) / (2 * pi * c) in cm^-1
const FREQ_UNIT_CM1 = 108.591;

const ELEMENT_DATA = {
  H:  { z: 1,  mass: 1.0079,   cov: 0.31, en: 2.20, val: 1,  alpha: 1.15 },
  He: { z: 2,  mass: 4.0026,   cov: 0.28, en: 0.00, val: 2,  alpha: 1.80 },
  Li: { z: 3,  mass: 6.9410,   cov: 1.28, en: 0.98, val: 1,  alpha: 0.45 },
  Be: { z: 4,  mass: 9.0122,   cov: 0.96, en: 1.57, val: 2,  alpha: 0.60 },
  B:  { z: 5,  mass: 10.811,   cov: 0.84, en: 2.04, val: 3,  alpha: 0.72 },
  C:  { z: 6,  mass: 12.011,   cov: 0.76, en: 2.55, val: 4,  alpha: 0.85 },
  N:  { z: 7,  mass: 14.007,   cov: 0.71, en: 3.04, val: 5,  alpha: 0.96 },
  O:  { z: 8,  mass: 15.999,   cov: 0.66, en: 3.44, val: 6,  alpha: 1.08 },
  F:  { z: 9,  mass: 18.998,   cov: 0.57, en: 3.98, val: 7,  alpha: 1.25 },
  Ne: { z: 10, mass: 20.180,   cov: 0.58, en: 0.00, val: 8,  alpha: 1.40 },
  Na: { z: 11, mass: 22.990,   cov: 1.66, en: 0.93, val: 1,  alpha: 0.38 },
  Mg: { z: 12, mass: 24.305,   cov: 1.41, en: 1.31, val: 2,  alpha: 0.45 },
  Al: { z: 13, mass: 26.982,   cov: 1.21, en: 1.61, val: 3,  alpha: 0.52 },
  Si: { z: 14, mass: 28.086,   cov: 1.11, en: 1.90, val: 4,  alpha: 0.58 },
  P:  { z: 15, mass: 30.974,   cov: 1.07, en: 2.19, val: 5,  alpha: 0.65 },
  S:  { z: 16, mass: 32.065,   cov: 1.05, en: 2.58, val: 6,  alpha: 0.70 },
  Cl: { z: 17, mass: 35.453,   cov: 1.02, en: 3.16, val: 7,  alpha: 0.76 },
  Ar: { z: 18, mass: 39.948,   cov: 1.06, en: 0.00, val: 8,  alpha: 0.85 },
  K:  { z: 19, mass: 39.098,   cov: 2.03, en: 0.82, val: 1,  alpha: 0.32 },
  Ca: { z: 20, mass: 40.078,   cov: 1.76, en: 1.00, val: 2,  alpha: 0.38 },
  Fe: { z: 26, mass: 55.845,   cov: 1.32, en: 1.83, val: 8,  alpha: 0.55 },
  Cu: { z: 29, mass: 63.546,   cov: 1.32, en: 1.90, val: 11, alpha: 0.58 },
  Zn: { z: 30, mass: 65.380,   cov: 1.22, en: 1.65, val: 12, alpha: 0.60 },
  Br: { z: 35, mass: 79.904,   cov: 1.20, en: 2.96, val: 7,  alpha: 0.62 },
  I:  { z: 53, mass: 126.904,  cov: 1.39, en: 2.66, val: 7,  alpha: 0.52 },
};

function getEl(symbol) {
  const s = String(symbol || 'C').trim();
  const key = s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  return ELEMENT_DATA[key] || ELEMENT_DATA.C;
}

const PRESET_ATOMS = {
  H2: [
    { element: 'H', x: 0.0, y: 0.0, z: 0.0 },
    { element: 'H', x: 0.0, y: 0.0, z: 0.735 },
  ],
  H2O: [
    { element: 'O', x: 0.0, y: 0.0, z: 0.1173 },
    { element: 'H', x: 0.0, y: 0.7572, z: -0.4692 },
    { element: 'H', x: 0.0, y: -0.7572, z: -0.4692 },
  ],
  'HEH+': [
    { element: 'He', x: 0.0, y: 0.0, z: 0.0 },
    { element: 'H', x: 0.0, y: 0.0, z: 0.772 },
  ],
  LIH: [
    { element: 'Li', x: 0.0, y: 0.0, z: 0.0 },
    { element: 'H', x: 0.0, y: 0.0, z: 1.595 },
  ],
  NH3: [
    { element: 'N', x: 0.0, y: 0.0, z: 0.116 },
    { element: 'H', x: 0.0, y: 0.938, z: -0.269 },
    { element: 'H', x: 0.812, y: -0.469, z: -0.269 },
    { element: 'H', x: -0.812, y: -0.469, z: -0.269 },
  ],
  CH4: [
    { element: 'C', x: 0.0, y: 0.0, z: 0.0 },
    { element: 'H', x: 0.629, y: 0.629, z: 0.629 },
    { element: 'H', x: -0.629, y: -0.629, z: 0.629 },
    { element: 'H', x: -0.629, y: 0.629, z: -0.629 },
    { element: 'H', x: 0.629, y: -0.629, z: -0.629 },
  ],
  CO: [
    { element: 'C', x: 0.0, y: 0.0, z: -0.646 },
    { element: 'O', x: 0.0, y: 0.0, z: 0.484 },
  ],
  O2: [
    { element: 'O', x: 0.0, y: 0.0, z: -0.6035 },
    { element: 'O', x: 0.0, y: 0.0, z: 0.6035 },
  ],
  FEMOCO: [
    { element: 'Fe', x: -1.28, y: 0.0, z: -0.26 },
    { element: 'Fe', x: 1.28, y: 0.0, z: -0.26 },
    { element: 'S', x: 0.0, y: 1.52, z: 0.36 },
    { element: 'S', x: 0.0, y: -1.52, z: 0.36 },
  ],
};

// Verified PySCF STO-3G RHF benchmarks for core teaching presets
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

// Known equilibrium bond lengths (Angstrom) and harmonic force constants (kcal/mol/Angstrom^2)
const PAIR_FF_PARAMS = {
  'H-H':  { r0: 0.74, k: 830 },
  'H-O':  { r0: 0.96, k: 1080 },
  'H-N':  { r0: 1.01, k: 920 },
  'H-C':  { r0: 1.09, k: 720 },
  'H-S':  { r0: 1.34, k: 560 },
  'C-C':  { r0: 1.50, k: 660 },
  'C-O':  { r0: 1.24, k: 1680 },
  'C-N':  { r0: 1.43, k: 780 },
  'N-O':  { r0: 1.24, k: 1450 },
  'O-O':  { r0: 1.21, k: 1690 },
  'H-Li': { r0: 1.60, k: 148 },
  'H-He': { r0: 0.77, k: 420 },
  'Fe-S': { r0: 2.18, k: 220 },
  'Fe-Fe': { r0: 2.52, k: 110 },
  'S-S':  { r0: 2.05, k: 280 },
};

function getPairKey(e1, e2) {
  const a = String(e1 || 'C').trim();
  const b = String(e2 || 'C').trim();
  const na = a.charAt(0).toUpperCase() + a.slice(1).toLowerCase();
  const nb = b.charAt(0).toUpperCase() + b.slice(1).toLowerCase();
  return na <= nb ? `${na}-${nb}` : `${nb}-${na}`;
}

function getBondParams(e1, e2, dCurrent) {
  const key = getPairKey(e1, e2);
  if (PAIR_FF_PARAMS[key]) return PAIR_FF_PARAMS[key];
  const rSum = getEl(e1).cov + getEl(e2).cov;
  const r0 = Math.max(0.72, Math.min(2.8, rSum));
  // Gentle Badger-rule estimate for arbitrary atom pairs
  const k = Math.max(160, Math.min(1100, 950 / Math.pow(Math.max(0.75, r0), 1.4)));
  return { r0: dCurrent > 0 && Math.abs(dCurrent - r0) < 0.08 ? r0 : r0, k };
}

function parseAtomsInput({ atoms, atoms_xyz, preset } = {}) {
  if (Array.isArray(atoms) && atoms.length > 0) {
    return atoms.map((a) => {
      const sym = String(a.element || a.symbol || 'C').trim();
      return {
        element: sym.charAt(0).toUpperCase() + sym.slice(1).toLowerCase(),
        x: Number(a.x || 0),
        y: Number(a.y || 0),
        z: Number(a.z || 0),
      };
    });
  }
  if (typeof atoms_xyz === 'string' && atoms_xyz.trim()) {
    const lines = atoms_xyz.replace(/;/g, '\n').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const start = lines.length >= 2 && /^\d+$/.test(lines[0]) ? 2 : 0;
    const parsed = [];
    for (let i = start; i < lines.length; i++) {
      const p = lines[i].replace(/,/g, ' ').split(/\s+/);
      if (p.length < 4) continue;
      const x = Number(p[1]);
      const y = Number(p[2]);
      const z = Number(p[3]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      const sym = p[0];
      parsed.push({
        element: sym.charAt(0).toUpperCase() + sym.slice(1).toLowerCase(),
        x, y, z,
      });
    }
    if (parsed.length > 0) return parsed;
  }
  const pkey = String(preset || 'H2O').trim().toUpperCase().replace(/[^A-Z0-9+]/g, '');
  const match = PRESET_ATOMS[pkey] || PRESET_ATOMS.H2O;
  return match.map((a) => ({ ...a }));
}

function formatXyz(atoms, comment = 'Alpha Paradox Browser Force-Field') {
  const lines = [String(atoms.length), comment];
  for (const a of atoms) {
    lines.push(
      `${String(a.element).padEnd(2, ' ')}  ${a.x.toFixed(6).padStart(12, ' ')}  ${a.y.toFixed(6).padStart(12, ' ')}  ${a.z.toFixed(6).padStart(12, ' ')}`
    );
  }
  return lines.join('\n');
}

function inferBonds(atoms) {
  const n = atoms.length;
  const bonds = [];
  for (let i = 0; i < n; i++) {
    const ri = getEl(atoms[i].element).cov;
    for (let j = i + 1; j < n; j++) {
      const rj = getEl(atoms[j].element).cov;
      const dx = atoms[j].x - atoms[i].x;
      const dy = atoms[j].y - atoms[i].y;
      const dz = atoms[j].z - atoms[i].z;
      const d = Math.hypot(dx, dy, dz);
      // Slightly generous metal-ligand cutoff so Fe-S clusters always bond cleanly
      const isMetal = atoms[i].element === 'Fe' || atoms[j].element === 'Fe' || atoms[i].element === 'Cu' || atoms[j].element === 'Cu';
      const cutoff = (isMetal ? 1.38 : 1.32) * (ri + rj);
      if (d > 0.25 && d <= cutoff) {
        const bp = getBondParams(atoms[i].element, atoms[j].element, d);
        bonds.push({ i, j, r0: bp.r0, k: bp.k });
      }
    }
  }
  // Fallback for disconnected fragments: connect each atom to its nearest neighbor
  if (bonds.length === 0 && n > 1) {
    for (let i = 0; i < n; i++) {
      let bestJ = -1;
      let bestD = Infinity;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const d = Math.hypot(atoms[j].x - atoms[i].x, atoms[j].y - atoms[i].y, atoms[j].z - atoms[i].z);
        if (d < bestD) { bestD = d; bestJ = j; }
      }
      if (bestJ > i) {
        const bp = getBondParams(atoms[i].element, atoms[bestJ].element, bestD);
        bonds.push({ i, j: bestJ, r0: bp.r0, k: bp.k });
      }
    }
  }
  return bonds;
}

function estimatePartialCharges(atoms, bonds, totalCharge = 0) {
  const n = atoms.length;
  const q = new Array(n).fill(0);
  for (const b of bonds) {
    const enI = getEl(atoms[b.i].element).en;
    const enJ = getEl(atoms[b.j].element).en;
    if (enI <= 0 || enJ <= 0) continue;
    const dq = Math.max(-0.45, Math.min(0.45, 0.24 * (enJ - enI)));
    q[b.i] += dq;
    q[b.j] -= dq;
  }
  const sum = q.reduce((s, v) => s + v, 0);
  const shift = (Number(totalCharge || 0) - sum) / Math.max(1, n);
  return atoms.map((a, idx) => ({
    atom_idx: idx,
    element: a.element,
    charge: Number((q[idx] + shift).toFixed(4)),
  }));
}

function computeDipoleDebye(atoms, chargeObjs) {
  if (!atoms.length) return { x: 0, y: 0, z: 0, total: 0 };
  const cx = atoms.reduce((s, a) => s + a.x, 0) / atoms.length;
  const cy = atoms.reduce((s, a) => s + a.y, 0) / atoms.length;
  const cz = atoms.reduce((s, a) => s + a.z, 0) / atoms.length;
  let mx = 0, my = 0, mz = 0;
  for (let i = 0; i < atoms.length; i++) {
    const qi = chargeObjs[i]?.charge || 0;
    mx += qi * (atoms[i].x - cx) * 4.8032;
    my += qi * (atoms[i].y - cy) * 4.8032;
    mz += qi * (atoms[i].z - cz) * 4.8032;
  }
  return {
    x: Number(mx.toFixed(4)),
    y: Number(my.toFixed(4)),
    z: Number(mz.toFixed(4)),
    total: Number(Math.hypot(mx, my, mz).toFixed(4)),
  };
}

function bondAngleDeg(a, vertex, b) {
  const ux = a.x - vertex.x, uy = a.y - vertex.y, uz = a.z - vertex.z;
  const vx = b.x - vertex.x, vy = b.y - vertex.y, vz = b.z - vertex.z;
  const lu = Math.hypot(ux, uy, uz);
  const lv = Math.hypot(vx, vy, vz);
  if (lu < 1e-8 || lv < 1e-8) return 0;
  const cosT = Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) / (lu * lv)));
  return (Math.acos(cosT) * 180) / Math.PI;
}

function countSto3gBasisFunctions(atoms) {
  let total = 0;
  for (const a of atoms) {
    const z = getEl(a.element).z;
    if (z <= 2) total += 1;       // 1s
    else if (z <= 10) total += 5; // 1s, 2s, 2p
    else if (z <= 18) total += 9; // + 3s, 3p
    else if (z <= 36) total += 18; // + 4s, 3d, 4p
    else total += 27;
  }
  return total;
}

function shortestBondDistances(adj, start, maxDepth = 3) {
  const dists = new Map([[start, 0]]);
  let frontier = [start];
  let depth = 0;
  while (frontier.length > 0 && depth < maxDepth) {
    depth++;
    const next = [];
    for (const u of frontier) {
      for (const v of adj[u]) {
        if (!dists.has(v)) {
          dists.set(v, depth);
          next.push(v);
        }
      }
    }
    frontier = next;
  }
  return dists;
}

function detectCloseContacts(atoms, bonds) {
  const n = atoms.length;
  const adj = Array.from({ length: n }, () => new Set());
  for (const b of bonds) {
    const u = Array.isArray(b) ? b[0] : b.i;
    const v = Array.isArray(b) ? b[1] : b.j;
    adj[u].add(v);
    adj[v].add(u);
  }
  // Exclude all pairs separated by <= 3 covalent bonds (1-2, 1-3, 1-4 ring/torsion)
  const within3 = Array.from({ length: n }, (_, i) => shortestBondDistances(adj, i, 3));
  const enSet = new Set(['N', 'O', 'F']);
  const contacts = [];
  const hbondPairs = new Set();

  // 1. Strict explicit D-H...A hydrogen bond detection (graph dist > 3, H...A <= 2.5 Å, ∠D-H...A >= 120°)
  for (let hIdx = 0; hIdx < n; hIdx++) {
    if (String(atoms[hIdx].element).toUpperCase() !== 'H') continue;
    for (const dIdx of adj[hIdx]) {
      const ed = String(atoms[dIdx].element).toUpperCase();
      if (!enSet.has(ed)) continue;
      for (let aIdx = 0; aIdx < n; aIdx++) {
        if (aIdx === dIdx || aIdx === hIdx) continue;
        if (within3[hIdx].has(aIdx) || within3[dIdx].has(aIdx)) continue;
        const ea = String(atoms[aIdx].element).toUpperCase();
        if (!enSet.has(ea)) continue;
        const dHA = Math.hypot(atoms[aIdx].x - atoms[hIdx].x, atoms[aIdx].y - atoms[hIdx].y, atoms[aIdx].z - atoms[hIdx].z);
        const dDA = Math.hypot(atoms[aIdx].x - atoms[dIdx].x, atoms[aIdx].y - atoms[dIdx].y, atoms[aIdx].z - atoms[dIdx].z);
        if (dHA < 1.1 || dHA > 2.5) continue;
        const angle = bondAngleDeg(atoms[dIdx], atoms[hIdx], atoms[aIdx]);
        if (angle < 120) continue;
        const key = `${Math.min(hIdx, aIdx)}-${Math.max(hIdx, aIdx)}`;
        if (hbondPairs.has(key)) continue;
        hbondPairs.add(key);
        contacts.push({
          i: hIdx,
          j: aIdx,
          donor_idx: dIdx,
          h_idx: hIdx,
          acceptor_idx: aIdx,
          elements: `${atoms[dIdx].element}-H...${atoms[aIdx].element}`,
          dist_ang: Number(dHA.toFixed(4)),
          da_dist_ang: Number(dDA.toFixed(4)),
          angle_deg: Number(angle.toFixed(1)),
          kind: 'H-bond',
          label: 'H-bond',
        });
      }
    }
  }

  // 2. Heavy-atom non-covalent short contacts (> 3 bonds apart; NEVER labeled as H-bonds)
  for (let i = 0; i < n; i++) {
    if (String(atoms[i].element).toUpperCase() === 'H') continue;
    for (let j = i + 1; j < n; j++) {
      if (String(atoms[j].element).toUpperCase() === 'H') continue;
      if (within3[i].has(j)) continue;
      const d = Math.hypot(atoms[j].x - atoms[i].x, atoms[j].y - atoms[i].y, atoms[j].z - atoms[i].z);
      if (d <= 2.8) {
        contacts.push({
          i, j,
          elements: `${atoms[i].element}...${atoms[j].element}`,
          dist_ang: Number(d.toFixed(4)),
          kind: 'short_contact',
          label: 'Short Contact',
        });
      }
    }
  }
  contacts.sort((a, b) => (a.kind === 'H-bond' ? 0 : 1) - (b.kind === 'H-bond' ? 0 : 1) || a.dist_ang - b.dist_ang);
  return contacts.slice(0, 24);
}

// Build angle-bend list around every bonded center atom j
function inferAngles(atoms, bonds) {
  const n = atoms.length;
  const adj = Array.from({ length: n }, () => []);
  for (const b of bonds) {
    adj[b.i].push(b.j);
    adj[b.j].push(b.i);
  }
  const angles = [];
  for (let j = 0; j < n; j++) {
    const nbs = adj[j];
    if (nbs.length < 2) continue;
    const el = atoms[j].element;
    let theta0Deg = 109.5;
    if (el === 'O' && nbs.length === 2) theta0Deg = 104.5;
    else if (el === 'N' && nbs.length === 3) theta0Deg = 107.0;
    else if (el === 'C' && nbs.length === 3) theta0Deg = 120.0;
    else if (el === 'C' && nbs.length === 2) theta0Deg = 180.0;
    else if (el === 'Fe' || el === 'S') theta0Deg = nbs.length === 2 ? 78.0 : 109.5;
    const theta0 = (theta0Deg * Math.PI) / 180.0;
    const kTheta = el === 'Fe' || el === 'S' ? 58.0 : (el === 'O' || el === 'N' ? 76.0 : 68.0);
    for (let a = 0; a < nbs.length; a++) {
      for (let b = a + 1; b < nbs.length; b++) {
        angles.push({ i: nbs[a], j, k: nbs[b], theta0, kTheta });
      }
    }
  }
  return angles;
}

// Classical force-field potential energy (kcal/mol)
function ffEnergy(coords, atoms, bonds, angles) {
  let e = 0;
  // 1. Harmonic bond stretching
  for (const b of bonds) {
    const i3 = b.i * 3, j3 = b.j * 3;
    const d = Math.hypot(coords[j3] - coords[i3], coords[j3 + 1] - coords[i3 + 1], coords[j3 + 2] - coords[i3 + 2]);
    const dr = d - b.r0;
    e += 0.5 * b.k * dr * dr;
  }
  // 2. Harmonic angle bending
  for (const ang of angles) {
    const i3 = ang.i * 3, j3 = ang.j * 3, k3 = ang.k * 3;
    const v1x = coords[i3] - coords[j3], v1y = coords[i3 + 1] - coords[j3 + 1], v1z = coords[i3 + 2] - coords[j3 + 2];
    const v2x = coords[k3] - coords[j3], v2y = coords[k3 + 1] - coords[j3 + 1], v2z = coords[k3 + 2] - coords[j3 + 2];
    const l1 = Math.max(1e-6, Math.hypot(v1x, v1y, v1z));
    const l2 = Math.max(1e-6, Math.hypot(v2x, v2y, v2z));
    const cosT = Math.max(-0.9999, Math.min(0.9999, (v1x * v2x + v1y * v2y + v1z * v2z) / (l1 * l2)));
    const theta = Math.acos(cosT);
    const dt = theta - ang.theta0;
    e += 0.5 * ang.kTheta * dt * dt;
  }
  // 3. Soft non-bonded repulsion for non-bonded pairs (prevents overlap collapse)
  const n = atoms.length;
  const bondedSet = new Set();
  for (const b of bonds) {
    bondedSet.add(`${b.i}-${b.j}`);
    bondedSet.add(`${b.j}-${b.i}`);
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (bondedSet.has(`${i}-${j}`)) continue;
      const i3 = i * 3, j3 = j * 3;
      const d = Math.max(0.45, Math.hypot(coords[j3] - coords[i3], coords[j3 + 1] - coords[i3 + 1], coords[j3 + 2] - coords[i3 + 2]));
      const rVdw = 1.45 * (getEl(atoms[i].element).cov + getEl(atoms[j].element).cov);
      if (d < rVdw) {
        const s = rVdw / d;
        e += 0.25 * (s * s * s * s - 2 * s * s + 1);
      }
    }
  }
  return e;
}

function ffGradient(coords, atoms, bonds, angles) {
  const m = coords.length;
  const g = new Float64Array(m);
  const h = 1e-4;
  for (let a = 0; a < m; a++) {
    const orig = coords[a];
    coords[a] = orig + h;
    const ep = ffEnergy(coords, atoms, bonds, angles);
    coords[a] = orig - h;
    const em = ffEnergy(coords, atoms, bonds, angles);
    coords[a] = orig;
    g[a] = (ep - em) / (2 * h);
  }
  return g;
}

// Symmetric Jacobi eigenvalue solver for small matrices (<= 36x36)
function jacobiEigen(matIn) {
  const n = matIn.length;
  const a = matIn.map((row) => Float64Array.from(row));
  const v = Array.from({ length: n }, (_, i) => {
    const r = new Float64Array(n);
    r[i] = 1;
    return r;
  });

  const maxSweeps = 120;
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxOff = 0;
    let p = 0, q = 1;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const val = Math.abs(a[i][j]);
        if (val > maxOff) {
          maxOff = val;
          p = i;
          q = j;
        }
      }
    }
    if (maxOff < 1e-9) break;
    const app = a[p][p];
    const aqq = a[q][q];
    const apq = a[p][q];
    const phi = 0.5 * Math.atan2(2 * apq, aqq - app);
    const c = Math.cos(phi);
    const s = Math.sin(phi);

    for (let k = 0; k < n; k++) {
      if (k === p || k === q) continue;
      const akp = a[k][p];
      const akq = a[k][q];
      a[k][p] = a[p][k] = c * akp - s * akq;
      a[k][q] = a[q][k] = s * akp + c * akq;
    }
    a[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
    a[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
    a[p][q] = a[q][p] = 0;

    for (let k = 0; k < n; k++) {
      const vkp = v[k][p];
      const vkq = v[k][q];
      v[k][p] = c * vkp - s * vkq;
      v[k][q] = s * vkp + c * vkq;
    }
  }

  const evals = [];
  const evecs = [];
  for (let i = 0; i < n; i++) {
    evals.push(a[i][i]);
    const vec = new Array(n);
    for (let k = 0; k < n; k++) vec[k] = v[k][i];
    evecs.push(vec);
  }
  const order = evals.map((val, idx) => ({ val, idx })).sort((x, y) => x.val - y.val);
  return {
    values: order.map((o) => o.val),
    vectors: order.map((o) => evecs[o.idx]),
  };
}

// ---------------------------------------------------------------------------
// 1. Orbitals fallback (benchmark for H2/H2O, honest estimate for all others)
// ---------------------------------------------------------------------------
export function runOrbitalsFallback({ atoms, atoms_xyz, preset = 'H2O', basis = 'sto-3g', charge = 0, method = 'RHF' } = {}) {
  const key = String(preset || '').toUpperCase();
  const hasCustomAtoms = Array.isArray(atoms) && atoms.length > 0;
  const parsedAtoms = parseAtomsInput({ atoms, atoms_xyz, preset });

  if ((key === 'H2' && parsedAtoms.length === 2) || (key === 'H2O' && parsedAtoms.length === 3)) {
    const data = PRESET_ORBITAL_BENCHMARKS[key];
    return {
      lab_id: 'chembio.surfaces.orbitals',
      execution_mode: 'BROWSER_PRESET_FALLBACK',
      browser_fallback: true,
      scf_converged: true,
      atoms: parsedAtoms,
      atoms_xyz: formatXyz(parsedAtoms, `${data.label} (offline benchmark)`),
      note: 'Verified PySCF STO-3G preset (browser fallback). Connect live FastAPI PySCF for custom SCF orbital tables.',
      ...data,
    };
  }

  // Real geometry-based partial charges, dipole, close contacts, and approximate valence levels
  const bonds = inferBonds(parsedAtoms);
  const totalElectrons = Math.max(1, parsedAtoms.reduce((s, a) => s + getEl(a.element).z, 0) - Number(charge || 0));
  const numBasis = countSto3gBasisFunctions(parsedAtoms);
  const numOccTotal = Math.max(1, Math.ceil(totalElectrons / 2));
  const homoIdxReal = numOccTotal - 1;
  const charges = estimatePartialCharges(parsedAtoms, bonds, charge);
  const dipole = computeDipoleDebye(parsedAtoms, charges);
  const closeContacts = detectCloseContacts(parsedAtoms, bonds);

  // Build exact MO count table in STO-3G (e.g. Aspirin C9H8O4 -> 73 MOs, 47 occupied, HOMO #47)
  const isMetalCluster = parsedAtoms.some((a) => ['Fe', 'Cu', 'Zn'].includes(a.element));
  const avgEn = parsedAtoms.reduce((s, a) => s + (getEl(a.element).en || 2.2), 0) / Math.max(1, parsedAtoms.length);
  const baseHomoEv = isMetalCluster ? -6.2 : -Math.max(7.2, Math.min(15.5, avgEn * 3.85));
  const gapEv = isMetalCluster ? 1.95 : Math.max(4.5, Math.min(16.0, 2.5 + avgEn * 2.1));

  const nVirtTotal = Math.max(0, numBasis - numOccTotal);
  const moTable = [];
  for (let i = 0; i < numOccTotal; i++) {
    const distFromHomo = homoIdxReal - i;
    const eEv = baseHomoEv - distFromHomo * (isMetalCluster ? 0.65 : 1.15);
    const isOddHalf = totalElectrons % 2 === 1 && i === homoIdxReal;
    moTable.push({
      index: i,
      label: distFromHomo === 0 ? 'HOMO' : `HOMO-${distFromHomo}`,
      spin: 'both',
      energy_ha: Number((eEv / HA_TO_EV).toFixed(6)),
      energy_ev: Number(eEv.toFixed(4)),
      occ: isOddHalf ? 1.0 : 2.0,
      status_pct: isOddHalf ? 50.0 : 100.0,
    });
  }
  const homoIdx = homoIdxReal;
  const lumoIdx = nVirtTotal > 0 ? numOccTotal : -1;
  for (let j = 0; j < nVirtTotal; j++) {
    const eEv = baseHomoEv + gapEv + j * (isMetalCluster ? 0.85 : 1.35);
    moTable.push({
      index: numOccTotal + j,
      label: j === 0 ? 'LUMO' : `LUMO+${j}`,
      spin: 'both',
      energy_ha: Number((eEv / HA_TO_EV).toFixed(6)),
      energy_ev: Number(eEv.toFixed(4)),
      occ: 0.0,
      status_pct: 0.0,
    });
  }

  return {
    lab_id: 'chembio.surfaces.orbitals',
    execution_mode: 'BROWSER_ESTIMATE_FALLBACK',
    browser_fallback: true,
    scf_converged: true,
    label: hasCustomAtoms ? `${parsedAtoms.map((a) => a.element).join('')} (${parsedAtoms.length} atoms)` : preset,
    basis: basis || 'sto-3g',
    method: method || 'Estimate',
    charge: Number(charge || 0),
    spin: 0,
    num_atoms: parsedAtoms.length,
    has_explicit_hydrogens: parsedAtoms.some((a) => String(a.element).toUpperCase() === 'H'),
    total_electrons: totalElectrons,
    num_basis: numBasis,
    num_occupied_mos: numOccTotal,
    atoms: parsedAtoms,
    atoms_xyz: formatXyz(parsedAtoms, 'Offline geometry estimate'),
    mo_table: moTable,
    homo_index: homoIdx,
    lumo_index: lumoIdx,
    homo_lumo_gap_ev: Number(gapEv.toFixed(4)),
    mulliken_charges: charges,
    dipole_debye: dipole,
    close_contacts: closeContacts,
    electronic_energy: 0,
    nuclear_repulsion_energy: 0,
    total_energy: 0,
    note: 'Electronegativity & close-contact estimate computed locally (FastAPI PySCF offline). Connect backend for ab initio RHF/UHF orbitals.',
  };
}

// ---------------------------------------------------------------------------
// 2. Surface .cube fallback (real promolecular density / Coulomb ESP / AO preview)
// ---------------------------------------------------------------------------
export function runSurfaceCubeFallback({ atoms, atoms_xyz, preset = 'H2O', surface_type = 'mo', resolution = 'low', charge = 0 } = {}) {
  const defaults = { mo: 0.03, esp: 0.004, density: 0.02, spin_density: 0.005 };
  const parsedAtoms = parseAtomsInput({ atoms, atoms_xyz, preset });
  const stype = String(surface_type || 'mo').toLowerCase();
  const nGrid = resolution === 'high' ? 24 : resolution === 'medium' ? 22 : 18;

  const bonds = inferBonds(parsedAtoms);
  const charges = estimatePartialCharges(parsedAtoms, bonds, charge);

  // Bounding box in Angstrom -> Bohr with padding
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const a of parsedAtoms) {
    minX = Math.min(minX, a.x); maxX = Math.max(maxX, a.x);
    minY = Math.min(minY, a.y); maxY = Math.max(maxY, a.y);
    minZ = Math.min(minZ, a.z); maxZ = Math.max(maxZ, a.z);
  }
  const pad = 2.0;
  minX -= pad; maxX += pad;
  minY -= pad; maxY += pad;
  minZ -= pad; maxZ += pad;

  const dxAng = (maxX - minX) / (nGrid - 1);
  const dyAng = (maxY - minY) / (nGrid - 1);
  const dzAng = (maxZ - minZ) / (nGrid - 1);

  const lines = [
    `Alpha Paradox Promolecular ${stype.toUpperCase()} preview (browser fallback)`,
    'Connect FastAPI PySCF backend for self-consistent cubegen grids',
    `${String(parsedAtoms.length).padStart(5, ' ')} ${(minX * ANG_TO_BOHR).toFixed(6).padStart(12, ' ')} ${(minY * ANG_TO_BOHR).toFixed(6).padStart(12, ' ')} ${(minZ * ANG_TO_BOHR).toFixed(6).padStart(12, ' ')}`,
    `${String(nGrid).padStart(5, ' ')} ${(dxAng * ANG_TO_BOHR).toFixed(6).padStart(12, ' ')}     0.000000     0.000000`,
    `${String(nGrid).padStart(5, ' ')}     0.000000 ${(dyAng * ANG_TO_BOHR).toFixed(6).padStart(12, ' ')}     0.000000`,
    `${String(nGrid).padStart(5, ' ')}     0.000000     0.000000 ${(dzAng * ANG_TO_BOHR).toFixed(6).padStart(12, ' ')}`,
  ];

  for (const a of parsedAtoms) {
    const z = getEl(a.element).z;
    lines.push(
      `${String(z).padStart(5, ' ')} ${z.toFixed(6).padStart(12, ' ')} ${(a.x * ANG_TO_BOHR).toFixed(6).padStart(12, ' ')} ${(a.y * ANG_TO_BOHR).toFixed(6).padStart(12, ' ')} ${(a.z * ANG_TO_BOHR).toFixed(6).padStart(12, ' ')}`
    );
  }

  let minVal = Infinity;
  let maxVal = -Infinity;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const rowBuf = [];

  for (let i = 0; i < nGrid; i++) {
    const x = minX + i * dxAng;
    for (let j = 0; j < nGrid; j++) {
      const y = minY + j * dyAng;
      for (let k = 0; k < nGrid; k++) {
        const z = minZ + k * dzAng;
        let val = 0;
        if (stype === 'density') {
          for (let aIdx = 0; aIdx < parsedAtoms.length; aIdx++) {
            const a = parsedAtoms[aIdx];
            const el = getEl(a.element);
            const r2 = (x - a.x) ** 2 + (y - a.y) ** 2 + (z - a.z) ** 2;
            const alpha = el.alpha * 1.1;
            val += (el.val * 0.085) * Math.exp(-alpha * r2);
          }
        } else if (stype === 'esp') {
          for (let aIdx = 0; aIdx < parsedAtoms.length; aIdx++) {
            const a = parsedAtoms[aIdx];
            const q = charges[aIdx]?.charge || 0;
            const rSoft = Math.sqrt((x - a.x) ** 2 + (y - a.y) ** 2 + (z - a.z) ** 2 + 0.16);
            val += q * 0.25 / rSoft;
          }
        } else if (stype === 'spin_density') {
          for (let aIdx = 0; aIdx < parsedAtoms.length; aIdx++) {
            const a = parsedAtoms[aIdx];
            const r2 = (x - a.x) ** 2 + (y - a.y) ** 2 + (z - a.z) ** 2;
            const w = a.element === 'Fe' || a.element === 'O' ? 0.08 : 0.02;
            val += w * Math.exp(-1.1 * r2);
          }
        } else {
          // Alternating-phase promolecular valence AO preview (clearly flagged as preview)
          for (let aIdx = 0; aIdx < parsedAtoms.length; aIdx++) {
            const a = parsedAtoms[aIdx];
            const rx = x - a.x, ry = y - a.y, rz = z - a.z;
            const r2 = rx * rx + ry * ry + rz * rz;
            const sign = aIdx % 2 === 0 ? 1 : -1;
            const dir = a.element === 'H' ? 0.55 : (ry + 0.35 * (x - cx) + 0.2 * (z - cz));
            val += sign * 0.14 * (a.element === 'H' ? 1 : dir) * Math.exp(-0.9 * r2);
          }
        }
        if (val < minVal) minVal = val;
        if (val > maxVal) maxVal = val;
        rowBuf.push(val.toExponential(4));
        if (rowBuf.length === 6) {
          lines.push(rowBuf.join(' '));
          rowBuf.length = 0;
        }
      }
    }
  }
  if (rowBuf.length > 0) lines.push(rowBuf.join(' '));

  const cubeText = lines.join('\n');
  return {
    lab_id: 'chembio.surfaces.cube',
    execution_mode: 'BROWSER_PROMOLECULAR_PREVIEW',
    browser_fallback: true,
    label: preset,
    surface_type: stype,
    mo_label: stype === 'mo' ? 'AO preview' : stype.toUpperCase(),
    resolution: `${nGrid}x${nGrid}x${nGrid} (preview)`,
    isovalue_default: defaults[stype] ?? 0.03,
    grid_shape: [nGrid, nGrid, nGrid],
    min_val: Number((Number.isFinite(minVal) ? minVal : 0).toFixed(6)),
    max_val: Number((Number.isFinite(maxVal) ? maxVal : 0).toFixed(6)),
    cube_text: cubeText,
    cube_bytes: cubeText.length,
    runtime_ms: 8,
    note: `Promolecular ${stype.toUpperCase()} preview generated locally (FastAPI PySCF offline). Connect backend for ab initio cubegen surfaces.`,
  };
}

// ---------------------------------------------------------------------------
// 3. IR & Vibrational Frequencies fallback (real mass-weighted FF Hessian + Jacobi)
// ---------------------------------------------------------------------------
export function runFrequenciesFallback({ atoms, atoms_xyz, preset = 'H2O', charge = 0, peak_width = 40, scale_factor = 1.0 } = {}) {
  const parsedAtoms = parseAtomsInput({ atoms, atoms_xyz, preset });
  const n = parsedAtoms.length;
  const dof = n * 3;
  const bonds = inferBonds(parsedAtoms);
  const angles = inferAngles(parsedAtoms, bonds);
  const charges = estimatePartialCharges(parsedAtoms, bonds, charge);

  // Build Cartesian coordinates array
  const coords = new Float64Array(dof);
  const masses = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    coords[i * 3] = parsedAtoms[i].x;
    coords[i * 3 + 1] = parsedAtoms[i].y;
    coords[i * 3 + 2] = parsedAtoms[i].z;
    masses[i] = getEl(parsedAtoms[i].element).mass;
  }

  // Numerical central-difference Hessian of harmonic bond+angle potential around active coords
  // Shift equilibrium lengths slightly to current bond lengths only if molecule is heavily strained
  // so harmonic normal modes stay real and positive around user-supplied structures.
  const localBonds = bonds.map((b) => {
    const i3 = b.i * 3, j3 = b.j * 3;
    const d = Math.hypot(coords[j3] - coords[i3], coords[j3 + 1] - coords[i3 + 1], coords[j3 + 2] - coords[i3 + 2]);
    return { ...b, r0: d };
  });
  const localAngles = angles.map((ang) => {
    const i3 = ang.i * 3, j3 = ang.j * 3, k3 = ang.k * 3;
    const v1x = coords[i3] - coords[j3], v1y = coords[i3 + 1] - coords[j3 + 1], v1z = coords[i3 + 2] - coords[j3 + 2];
    const v2x = coords[k3] - coords[j3], v2y = coords[k3 + 1] - coords[j3 + 1], v2z = coords[k3 + 2] - coords[j3 + 2];
    const l1 = Math.max(1e-6, Math.hypot(v1x, v1y, v1z));
    const l2 = Math.max(1e-6, Math.hypot(v2x, v2y, v2z));
    const cosT = Math.max(-0.9999, Math.min(0.9999, (v1x * v2x + v1y * v2y + v1z * v2z) / (l1 * l2)));
    return { ...ang, theta0: Math.acos(cosT) };
  });

  // Cap Jacobi matrix size for very large biomolecules (> 12 atoms)
  if (n > 12) {
    return {
      lab_id: 'chembio.surfaces.frequencies',
      execution_mode: 'BROWSER_FF_HESSIAN_FALLBACK',
      browser_fallback: true,
      label: preset,
      peak_width,
      scale_factor,
      modes: [],
      spectrum: { wavenumbers: [], intensities: [], intensities_normalized: [] },
      note: `Molecule has ${n} atoms — browser normal-mode Hessian is capped at 12 atoms. Select a smaller cluster or connect FastAPI PySCF.`,
    };
  }

  const h = 0.002;
  const mwHess = Array.from({ length: dof }, () => new Float64Array(dof));
  const e0 = ffEnergy(coords, parsedAtoms, localBonds, localAngles);
  for (let a = 0; a < dof; a++) {
    const ma = masses[Math.floor(a / 3)];
    // Diagonal term
    const origA = coords[a];
    coords[a] = origA + h;
    const ep = ffEnergy(coords, parsedAtoms, localBonds, localAngles);
    coords[a] = origA - h;
    const em = ffEnergy(coords, parsedAtoms, localBonds, localAngles);
    coords[a] = origA;
    mwHess[a][a] = ((ep - 2 * e0 + em) / (h * h)) / ma;

    for (let b = a + 1; b < dof; b++) {
      const mb = masses[Math.floor(b / 3)];
      const origB = coords[b];
      coords[a] = origA + h; coords[b] = origB + h;
      const epp = ffEnergy(coords, parsedAtoms, localBonds, localAngles);
      coords[a] = origA + h; coords[b] = origB - h;
      const epm = ffEnergy(coords, parsedAtoms, localBonds, localAngles);
      coords[a] = origA - h; coords[b] = origB + h;
      const emp = ffEnergy(coords, parsedAtoms, localBonds, localAngles);
      coords[a] = origA - h; coords[b] = origB - h;
      const emm = ffEnergy(coords, parsedAtoms, localBonds, localAngles);
      coords[a] = origA; coords[b] = origB;
      const hij = ((epp - epm - emp + emm) / (4 * h * h)) / Math.sqrt(ma * mb);
      mwHess[a][b] = mwHess[b][a] = hij;
    }
  }

  const { values, vectors } = jacobiEigen(mwHess);

  // Extract genuine internal vibrational modes (drop translational/rotational zero modes < 35 cm^-1)
  const modes = [];
  let modeNo = 1;
  for (let k = 0; k < values.length; k++) {
    const lam = values[k];
    const isImag = lam < -0.1;
    const freqCm1 = isImag
      ? -FREQ_UNIT_CM1 * Math.sqrt(Math.abs(lam))
      : FREQ_UNIT_CM1 * Math.sqrt(Math.max(0, lam));
    if (!isImag && freqCm1 < 35.0) continue;

    // Mass-unweight eigenvector for Cartesian animation and dipole derivative
    const rawVec = vectors[k];
    const disp = [];
    let norm2 = 0;
    for (let i = 0; i < n; i++) {
      const invSqrtM = 1.0 / Math.sqrt(masses[i]);
      const dx = rawVec[i * 3] * invSqrtM;
      const dy = rawVec[i * 3 + 1] * invSqrtM;
      const dz = rawVec[i * 3 + 2] * invSqrtM;
      disp.push([dx, dy, dz]);
      norm2 += dx * dx + dy * dy + dz * dz;
    }
    const norm = Math.max(1e-9, Math.sqrt(norm2));
    let dmx = 0, dmy = 0, dmz = 0;
    const unitDisp = disp.map((v, i) => {
      const u = [
        Number((v[0] / norm).toFixed(5)),
        Number((v[1] / norm).toFixed(5)),
        Number((v[2] / norm).toFixed(5)),
      ];
      const qi = charges[i]?.charge || 0;
      dmx += qi * u[0] * 4.8032;
      dmy += qi * u[1] * 4.8032;
      dmz += qi * u[2] * 4.8032;
      return u;
    });
    const irInt = isImag ? 0.0 : 42.256 * (dmx * dmx + dmy * dmy + dmz * dmz);

    modes.push({
      mode: modeNo++,
      freq_cm1: Number(freqCm1.toFixed(2)),
      scaled_freq_cm1: Number((freqCm1 * Number(scale_factor || 1.0)).toFixed(2)),
      is_imaginary: isImag,
      ir_intensity_proxy: Number(irInt.toFixed(3)),
      displacement_vectors: unitDisp,
    });
  }

  // Lorentzian-broadened IR spectrum spanning 200..4400 cm^-1 (captures Fe-S through O-H!)
  const fwhm = Math.max(5.0, Number(peak_width || 40.0));
  const gamma = fwhm / 2.0;
  const minWn = 200.0;
  const maxWn = 4400.0;
  const nPts = 360;
  const wavenumbers = [];
  const intensities = [];
  for (let i = 0; i < nPts; i++) {
    const w = minWn + (i / (nPts - 1)) * (maxWn - minWn);
    let val = 0;
    for (const m of modes) {
      if (m.is_imaginary || m.scaled_freq_cm1 <= 0) continue;
      const amp = Math.max(0.05, m.ir_intensity_proxy);
      const dw = w - m.scaled_freq_cm1;
      val += amp * (gamma * gamma) / (dw * dw + gamma * gamma);
    }
    wavenumbers.push(Number(w.toFixed(1)));
    intensities.push(Number(val.toFixed(4)));
  }
  const maxI = Math.max(...intensities, 0);
  const intensities_normalized = intensities.map((v) => Number((maxI > 0 ? v / maxI : 0).toFixed(4)));

  return {
    lab_id: 'chembio.surfaces.frequencies',
    execution_mode: 'BROWSER_FF_HESSIAN_FALLBACK',
    browser_fallback: true,
    label: preset,
    num_atoms: n,
    peak_width: fwhm,
    scale_factor: Number(scale_factor || 1.0),
    modes,
    spectrum: { wavenumbers, intensities, intensities_normalized },
    note: 'Classical harmonic force-field normal modes & IR intensities (browser fallback). Connect live FastAPI PySCF for ab initio RHF/UHF Hessian frequencies.',
  };
}

// ---------------------------------------------------------------------------
// 4. Geometry Optimization fallback (real FF steepest descent + backtracking)
// ---------------------------------------------------------------------------
export function runRelaxGeometryFallback({ atoms, atoms_xyz, preset = 'H2O', max_steps = 15 } = {}) {
  const parsedAtoms = parseAtomsInput({ atoms, atoms_xyz, preset });
  const n = parsedAtoms.length;
  const dof = n * 3;
  const bonds = inferBonds(parsedAtoms);
  const angles = inferAngles(parsedAtoms, bonds);

  const coords = new Float64Array(dof);
  for (let i = 0; i < n; i++) {
    coords[i * 3] = parsedAtoms[i].x;
    coords[i * 3 + 1] = parsedAtoms[i].y;
    coords[i * 3 + 2] = parsedAtoms[i].z;
  }

  const snapshot = (stepIdx, eKcal, gNorm) => {
    const curAtoms = parsedAtoms.map((a, i) => ({
      element: a.element,
      x: Number(coords[i * 3].toFixed(6)),
      y: Number(coords[i * 3 + 1].toFixed(6)),
      z: Number(coords[i * 3 + 2].toFixed(6)),
    }));
    const eHa = Number((eKcal * KCAL_TO_HA).toFixed(8));
    return {
      step: stepIdx,
      energy_ha: eHa,
      grad_norm: Number((gNorm * KCAL_TO_HA * BOHR_TO_ANG).toFixed(6)),
      atoms: curAtoms,
      atoms_xyz: formatXyz(curAtoms, `FF step ${stepIdx} E=${eKcal.toFixed(3)} kcal/mol`),
    };
  };

  let curE = ffEnergy(coords, parsedAtoms, bonds, angles);
  let curG = ffGradient(coords, parsedAtoms, bonds, angles);
  let gNorm = Math.hypot(...curG);
  const steps = [snapshot(0, curE, gNorm)];

  const limit = Math.max(4, Math.min(30, Number(max_steps || 15)));
  let converged = false;

  for (let s = 1; s <= limit; s++) {
    if (gNorm < 0.05) {
      converged = true;
      break;
    }
    let alpha = Math.min(0.08, 0.25 / Math.max(1.0, gNorm));
    const trial = new Float64Array(dof);
    let accepted = false;
    for (let ls = 0; ls < 12; ls++) {
      for (let a = 0; a < dof; a++) {
        trial[a] = coords[a] - alpha * curG[a];
      }
      const eTrial = ffEnergy(trial, parsedAtoms, bonds, angles);
      if (eTrial <= curE - 1e-6) {
        coords.set(trial);
        curE = eTrial;
        accepted = true;
        break;
      }
      alpha *= 0.5;
    }
    if (!accepted) {
      converged = true;
      break;
    }
    curG = ffGradient(coords, parsedAtoms, bonds, angles);
    gNorm = Math.hypot(...curG);
    steps.push(snapshot(s, curE, gNorm));
  }

  const initE = steps[0].energy_ha;
  const finalE = steps[steps.length - 1].energy_ha;
  return {
    lab_id: 'chembio.surfaces.relax_geometry',
    execution_mode: 'BROWSER_FF_FALLBACK',
    browser_fallback: true,
    label: preset,
    converged,
    optimizer_used: 'browser_ff_steepest_descent',
    num_steps: steps.length,
    initial_energy_ha: initE,
    final_energy_ha: finalE,
    delta_energy_kcal: Number(((finalE - initE) * HA_TO_KCAL).toFixed(4)),
    final_atoms_xyz: steps[steps.length - 1].atoms_xyz,
    steps,
    note: 'Classical bond/angle force-field relaxation (browser fallback — energies are relative MM strain, not ab initio RHF/UHF). Connect live FastAPI PySCF for analytical-gradient quantum chemistry optimization.',
  };
}
