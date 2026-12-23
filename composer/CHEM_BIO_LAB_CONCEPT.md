# Alpha Paradox — Quantum Chemistry, Pharma & Bio-Simulation Lab Concept (`CHEM_BIO_LAB_CONCEPT.md`)

> **Route:** `/labs/chem-bio` (`ChemBioLabPage.jsx` — sibling to `/labs/chemistry`, keeping the existing `ChemistryLabPage.jsx` completely intact).  
> **Source Benchmarks:** Computed locally using installed `qiskit_nature 0.8.0` + `pyscf 2.14.0` (`STO-3G` exact diagonalization), stored in `backend/chem_bio_presets.json` and `src/quantum-engine/labs/chem-bio-presets.js` for 100% offline, reproducible numbers on static HTTPS hosting (`alphaparadoxqc.com`).  
> **Note on Upstream Notebooks:** Workflows are aligned with the `qiskit-community/qiskit-nature` (Apache-2.0) 0.8.0 tutorial structure (`01`–`12`). Where a local tutorial clone was not present on disk, all reference energies, Pauli operators, mapper counts, and reaction barriers were **computed directly with `qiskit_nature 0.8.0` + `pyscf 2.14.0`** — no numbers are estimated or invented.

---

## 1. Scientific Honesty & Dual-Mode Architecture

Every module in `/labs/chem-bio` follows our exact 3-layer pattern (`TcQmlWorkbench.jsx` / `OutputChartPack`):

1. **FastAPI + Scientific Python Backend (`backend/chem_bio_phase1.py`, `backend/chem_bio_router.py`):**
   - Uses `pyscf`, `qiskit_nature`, `numpy`, `scipy`, `scikit-learn` (zero runtime external downloads).
   - Displays a green badge: **`FASTAPI SCIENTIFIC BACKEND`**.
2. **Offline Pure-JS Browser Fallback (`src/quantum-engine/labs/chem-bio-phase1-engine.js`):**
   - Uses exact Float64 statevector / exact diagonalization + verified `chem-bio-presets.js` benchmarks so `alphaparadoxqc.com` remains fully interactive with zero backend.
   - Displays an amber badge: **`BROWSER FALLBACK (OFFLINE)`** (`browser_fallback: true`).
3. **Fair Classical Baselines:** Every quantum/hybrid solver runs side-by-side against an apples-to-apples classical baseline on the exact same inputs, splits, and random seed (e.g., Exact Diagonalization / Hartree–Fock / Arrhenius TST vs. VQE/VQD; Classical RBF-SVM & Logistic Regression vs. QSVM/QUBO; Isolation Forest / PCA-AE vs. Quantum Autoencoder).
4. **Domain-Native Exports:** OpenQASM 2.0 circuits, CSV tables (PES curves, descriptor rankings, ligand screening scores, NMR spectrum peaks), and reproducible JSON reports (with seed, formulas, hyperparameters, and license attribution).

---

## 2. Mapping `qiskit-nature` 0.8.0 Workflows to University Courses

| `qiskit-nature` Topic / Tutorial | Verified Local Benchmark (`chem_bio_presets.json`) | Alpha Paradox Lab Module | University Course / Practical Slot |
|---|---|---|---|
| `01_electronic_structure` (PySCFDriver, orbitals) | H₂ (`HF=-1.116999 Ha`, `FCI=-1.13730604 Ha`), HeH⁺ (`HF=-2.84097746 Ha`, `FCI=-2.85062911 Ha`) | Existing `/labs/chemistry` + Track A Reference Drawer | B.Sc. / Integrated M.Sc. Physical & Quantum Chemistry |
| `02_vibrational_structure` (PES curvature, harmonic modes) | H₂ quadratic fit (0.60–0.90 Å): `k = 1.68938 Ha/Å²`, `ν̃ = 4980.7 cm⁻¹` (STO-3G), `ZPE = 7.12 kcal/mol` | Track A (Kinetics & Vibrational Reference) | B.Sc./M.Sc. Spectroscopy & Chemical Engineering |
| `03_ground_state_solvers` (VQE vs Exact ED) | H₂ 2-qubit parity ground state + PES dissociation curve (14 points, 0.40–2.40 Å) | `/labs/chemistry` + Track A Reaction Barrier | B.Tech ChemEng Thermodynamics & Catalysis |
| `04_excited_states_solvers` (VQD / spectrum) | H₂ `ΔE = 0.61269 Ha` (`16.6722 eV`, `74.37 nm`) parity 2Q gap; full JW singlet/triplet levels | Track A NMR/Spectroscopy & `/labs/chemistry` | M.Sc. Molecular Spectroscopy & Photochemistry |
| `05_problem_transformers` (FreezeCore + ActiveSpace) | LiH (`12Q → 10Q → 4Q/2Q`, AS exact `-7.86336001 Ha`, Full FCI `-7.88276219 Ha`); BeH₂ & H₂O `(2e, 2o)` | Track A Active-Space Compression Table | M.Sc. / Ph.D. Computational Chemistry & DFT |
| `06_qubit_mappers` (JW, Parity 2Q reduction, BK) | H₂: `JW=4Q/15 terms`, `Parity-2Q=2Q/5 terms`, `BK=4Q/15 terms`; LiH AS: `JW=4Q/27`, `Parity-2Q=2Q/9` | Track A Qubit-Mapping Comparison + QASM Export | M.Tech / Ph.D. Quantum Algorithms & Chemistry |
| `08_qcschema` (structured problem serialization) | JSON benchmark schema (`chem_bio_presets.json` / reproducible report export) | Export bar on all `/labs/chem-bio` tabs | Research Data Management & Reproducibility |
| `09_properties` (dipole / spin / energy shifts) | Nuclear repulsion, `FreezeCore` & `ActiveSpace` constant shifts, correlation energy (mHa) | Track A Energy Decomposition Table | M.Sc. / Ph.D. Electronic Structure Theory |
| `10_lattice_models` (Fermi-Hubbard, Heisenberg, Ising) | Fermi-Hubbard 2-site (`t=1, U=4`, `4Q`, `11 terms`, grand-canonical min `-1.0 Ha`); Heisenberg 4-site (`J=1`, `E₀ = -1.6160254`); Ising 4-site (`J=-1, h=-1`, `E₀ = -2.09419966`) | Phase 3/4: Polymer, Materials & Organometallics | M.Tech Materials Science & Condensed Matter |
| `11_quadratic_hamiltonian_and_slater_determinants` | Free-fermion / orbital reference energies (`H₂` HOMO–LUMO eigenvalues) | Phase 3: Active-Space & Slater Init | Ph.D. Electronic Structure & Tensor Networks |
| `12_deuteron_binding_energy` (nuclear EFT Hamiltonian) | 2-qubit Dumitrescu et al. (2018) EFT model: `E₀ = -1.74916122 MeV` (5 Pauli terms) | Phase 4: Quantum-Native Benchmark Drawer | Ph.D. Quantum Simulation & Physics |

*Methodological note on `LinearMapper` (4-site Heisenberg/Ising):* In `qiskit_nature 0.8.0`, `LinearMapper` uses a 2-qubit unary encoding per spin-1/2 site (`8 qubits`), while the exact ground-state eigenvalues (`-1.6160254` and `-2.09419966`) match the standard 4-spin-1/2 open chain. For `FermiHubbardModel` (`2` sites, `t=1, U=4`), exact diagonalization across all particle-number sectors yields `E₀ = -1.0` (1-electron bonding state), whereas the half-filled (`N=2`) ground state is `2 - √8 ≈ -0.828427`.

---

## 3. Domain-Native File Ingestion (`backend/ingest/` + `browser-ingest.js`)

Zero external binary dependencies (`rdkit` and `biopython` are not required):

| Format | Track | Pure-Python (`chem_bio_parser.py`) | Pure-JS (`browser-ingest.js`) | Extracted Features / Metadata |
|---|---|---|---|---|
| `.fasta` / `.fa` / `.fna` | Biotech / Microbiology (C, D) | Yes | Yes | Sequence count, IDs, DNA/RNA/protein auto-detection, length stats, GC% (nucleic), Kyte–Doolittle hydrophobicity & net charge (protein) |
| `.smi` / `.smiles` | Pharma / CADD (B) | Yes | Yes | Molecule names, SMILES strings, Lipinski-like descriptor estimates (MW, heavy-atom count, rings, heteroatoms, H-bond donors/acceptors, approx cLogP, TPSA, QED-proxy) |
| `.xyz`, `.pdb`, `.sdf`, `.mol`, `.fcidump` | Chemistry (A) | Existing | Metadata fallback | Atomic coordinates, bond inference, electron counts, `FCIDUMP` integrals (PySCF backend) |
| `.csv`, `.tsv` | All Tracks | Existing | Existing | QSAR bioactivity (`IC50`/`pIC50`), ADMET toxicity flags, gene expression counts |

---

## 4. Phased Implementation Roadmap (`/labs/chem-bio`)

- **Phase 1 (Implemented Now):**
  - **Input Parsers:** Zero-dependency pure-Python & pure-JS `.fasta` and `.smi` support in `chem_bio_parser.py`, `registry.py`, and `browser-ingest.js`.
  - **Track A — Chemistry & Chemical Engineering:**
    1. *Reaction Barrier & Transition-State Kinetics:* Real collinear `H + H₂ → H₂ + H` PySCF UHF/ROHF barrier profile (`23.011 kcal/mol` STO-3G, with literature honesty note ~`9.6 kcal/mol`), Arrhenius/Eyring rate constant $k(T)$ sweep across temperatures, catalyst barrier-reduction slider, and exact vs. Hartree–Fock `H₂` PES dissociation curve (`chem_bio_presets.json`).
    2. *NMR Spin–Spin J-Coupling Hamiltonian:* Interactive 2–4 spin-$1/2$ nuclear Hamiltonian $H = \sum_i \omega_i I_i^z + \sum_{i<j} J_{ij} \vec{I}_i \cdot \vec{I}_j$ (in Hz), exact diagonalization energy levels, transition frequencies & intensities (simulated 1D NMR stick spectrum — e.g., AX doublet, AB roofed quartet, AMX system), quantum vs. weak-coupling first-order classical baseline, and OpenQASM time-evolution circuit export.
  - **Track B — Pharmaceutical Chemistry & CADD:**
    1. *QSAR Ligand Screening (QSVM + QUBO Descriptor Selection):* Built-in offline medicinal-chemistry ligand library (24 real drugs/fragments with authentic SMILES, e.g., Aspirin, Ibuprofen, Caffeine, Metformin, Acetaminophen, Penicillin-core, etc. + synthetic/labeled activity targets) **plus custom `.smi`/`.csv` upload**. Computes pure-Python/JS molecular descriptors, runs QUBO/annealing feature subset selection vs. variance-ranking classical baseline, trains a Quantum Kernel SVM (QSVM via `ZZ`-style feature map Gram matrix) vs. Classical RBF-SVM & Logistic Regression on the exact same train/test split, reports Accuracy/F1/ROC-AUC, ranking table, and exports CSV/JSON/QASM.
    2. *ADMET Toxicity Anomaly Detection (QAE-Style / One-Class QSVM):* Imbalanced chemical library (built-in or user-uploaded `.smi`/`.csv`), compares Quantum-Kernel One-Class SVM + Quantum Autoencoder (trash-qubit fidelity loss score) against classical Isolation Forest / PCA-reconstruction baseline, plots anomaly score histogram, ROC curve, threshold sensitivity, and flagged toxic compounds export.
- **Phase 2 (Planned):** Track C — Biotechnology (HP/MJ Lattice Quantum Protein Folding QUBO+QAOA, Enzyme Proton-Transfer Tunneling Barrier, Multi-Omics QPCA/Biomarker Selection, Bioprocess Yield QAOA).
- **Phase 3 (Planned):** Track D — Microbiology (QUBO Motif/Phylogenetic Optimization, Antimicrobial Compound Screening + Active-Site Mutation VQE, Metabolic Flux Knockout QAOA, Epitope QML Classifier).
- **Phase 4 (Planned):** Materials & Quantum Biology (Fermi–Hubbard/Heisenberg/Ising lattice explorer, Deuteron EFT benchmark, Open Quantum Systems / Exciton Transfer).

---

## 5. Attribution

- Molecular drivers, active-space transformers, qubit mappers, and lattice Hamiltonian APIs use **Qiskit Nature (`qiskit-community/qiskit-nature`)** under the **Apache-2.0 License** and **PySCF** (Apache-2.0).
- All benchmarks in `chem_bio_presets.json` / `chem-bio-presets.js` are verified local computations; see `source` field inside each file.
