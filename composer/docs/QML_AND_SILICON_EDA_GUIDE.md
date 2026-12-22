# Alpha Paradox QC — QML & Silicon EDA Guide

A plain-English overview of everything built, fixed, merged, and verified across **Quantum Machine Learning (QML)** and **Silicon EDA** — written so anyone on the team can understand what exists and how to run it.

---

## 1. The Big Picture: How QML and EDA Connect

Think of the platform like **building and flying an airplane**:

- **Silicon EDA builds the airplane** — the *physical quantum chip* (qubits, wiring, 3D geometry, capacitance, resonant frequencies, and fabrication/simulation files).
- **QML runs and tests the flights** — the *quantum AI software* (turning real data into quantum circuits, training quantum models, comparing fairly against standard AI, and studying where noise and depth cause training to stall).

### How the two halves feed each other
1. **Chip → Software:** Real chip properties calculated by EDA (qubit frequencies, charging energies, coupling strengths, and layout geometry) tell the software side what a real quantum processor can actually run.
2. **Software → Chip:** Requirements from QML and other algorithms (qubit count, connectivity, and sensitivity to noise) guide what chip layout EDA should design next.
3. **One shared workspace:** Both run inside the same app, the same Python environment, and the same honesty rule — **real math, clear labels, no fake numbers.**

---

## 2. What We Built in QML *(Software / AI Side)*

### Real Quantum Models (No Hardcoded Floors or Fake Curves)
- **Two quantum similarity (kernel) models** — turn data into quantum states to measure how similar two examples are:
  - **Projected Quantum Kernel (PQK)**
  - **Fidelity Kernel (QSVC)**
- **Variational Quantum Classifier (VQC)** — a quantum neural network trained directly by adjusting gate angles (**does not use SVM**).
- **Quanvolution (Image Filter)** — scans small 2×2 patches of simple images with a 4-qubit circuit before classifying `0` vs `1` (**does not use SVM**).
- **Quantum Circuit Learning (QCL)** — fits smooth curves (`sin`, `sinc`, `|x|`, parabola) using data re-uploading.
- **Gradients, Natural Gradient & Barren Plateaus Lab** — shows live how exact quantum gradients hold up under measurement noise while naive finite differences blow up, how quantum-aware optimization (QNG) speeds up convergence, and how deep/global circuits lose their training signal.

### Fair Classical Comparison
Every benchmark compares quantum models on the **exact same train/test split** against **4 standard classical baselines**:
- Logistic Regression
- RBF-SVM
- Small Neural Network (MLP)
- Random Forest

### Real Data & Student CSV Upload
- **Real built-in library datasets (scikit-learn):**
  - Breast Cancer (30 medical features)
  - Wine Cultivars (13 chemistry features)
  - Iris Flowers (4 real measurements)
  - Handwritten Digits `0` vs `1` (64 pixels)
- **Engineered quantum pattern dataset (Quantum ZZ Parity):**
  - Labeled by a real 2-qubit entangled quantum circuit and clearly marked as *built to favor quantum feature maps* (not a generic real-world claim).
- **Student CSV Upload:**
  - Students upload any `.csv` spreadsheet, preview rows, and choose the target column.
  - Missing values and dimensionality reduction (PCA) are computed **strictly on the training split** to prevent data leakage.
- **Honest Compare View (`★ Honest Compare (CSV + Real Data)` tab):**
  - One click runs **all 7 models** (4 classical + 3 quantum, including non-SVM VQC) side by side, tagged `QML` vs `CLS` and `SVM` vs `No SVM`, with accuracy bars, exact runtime (`ms`), plain-language verdict, and an optional **10-Seed 95% Confidence Interval** button.

### Usability, Notebook, Tests & Report
- **Bigger, centered Quantum Notebook** with a `Centered / Wide` toggle, comfortable `15px` code editors, larger play buttons, and top/bottom `+ Code` / `+ Text` buttons.
- **Interactive Playground Notebook** (`QML_Playground.ipynb`) — runs all real QML modules end to end in JupyterLab.
- **4-Page Benchmark PDF Report** (`QML_Kernel_Benchmark_Report.pdf`) with charts, confidence intervals, and honest conclusions.
- **15 automated unit tests — all passing.**

### Key Honest Findings Measured
| Dataset | Best Classical | Best Quantum | Takeaway |
|---|---|---|---|
| **Two Moons** (10 seeds) | RBF-SVM **97.5%** | PQK **96.0%** | Classical slightly ahead; gap inside uncertainty (`p = 0.168`). |
| **Breast Cancer** (real) | RBF-SVM **100%** (4 ms) | Fidelity **96.9%** (54 ms) | Classical wins and runs **13× faster**. |
| **Wine** (real) | RBF-SVM **100%** (4 ms) | Fidelity **88.5%** (51 ms) | Classical beats quantum by **+11.5 pts** and **13× faster**. |
| **Digits 0 vs 1** (8×8) | LogReg **100%** (14 ms) | Quanvolution **100%** (423 ms) | Tie on accuracy; classical runs **~30× faster**. |
| **Quantum ZZ Parity** | Forest/MLP **100%**, RBF-SVM **93.8%** | PQK **96.9%** (56 ms) | PQK beats RBF-SVM (+3.1 pts) and linear (+31.3 pts) on quantum-shaped labels. |

- **Measurement noise & gradients:** At 1,024 shots, parameter-shift max error stayed **0.024** while finite differences blew up to **18.26**.
- **Barren plateaus:** At 8 qubits, local-cost gradient variance was **237× larger** than global-cost variance.

---

## 3. What Was Kept From the 11 New GitHub Commits

Every feature added in the latest upstream commits was kept intact:
- **B.Tech / M.Tech / PhD** structured study tracks and the new **Algorithms Lab**
- Full **TensorFlow Quantum (TFQ)** suite (MNIST, quantum data, gradients, barren plateaus, QCNN, noise, XEB/GAN, CartPole-v1 QRL)
- **Qiskit ML** workbench and **Photonic quantum networks** (CV-QNN & optical QONN)
- **Data Re-uploading**, **Low-Depth FRQI/MCRQI images**, **Adversarial QML** (FGSM/PGD + defenses), **Variational Classifier** fixes, and **Multi-QPU Ensemble** (4Q+4Q)
- **Universal multi-format file upload & export system** (tabular, image, text, chemistry/bio, graph, scientific, quantum-native)
- **Browser fallbacks** for M.Tech/PhD labs and license cleanups

---

## 4. What Was Broken — and How We Fixed It

| Issue Found | Fix Applied |
|---|---|
| Missing `Pillow`, `h5py`, and `PyYAML` crashed 4 new routers (`ingest`, `btech`, `mtech`, `phd`) and weren't listed in `requirements.txt` | Added all 3 to `requirements.txt`, installed `Pillow` & `pandas`, and made `Pillow`, `h5py`, `PyYAML`, and `torch` safely optional with clear error messages at use-time. |
| Full `main.py` failed to boot without Docker / Redis / Celery / Supabase / PyJWT | Installed `PyJWT` & `python-multipart`, and created `run_qml_server.py` so **21 / 22 routers** start cleanly with one command. |
| `alpha_metal` couldn't load on Windows (missing `geopandas`, `qutip`, `gdstk`, `gmsh`, `skfem`, etc.) | Installed all prebuilt wheel packages (`geopandas`, `shapely`, `gdstk`, `gmsh`, `scikit-fem`, `matplotlib`, `addict`, `pint`, `qutip`). |
| `/api/eda/about` hid missing-package errors inside HTTP `200` | Updated to return proper HTTP `503` when a dependency is missing. |
| Gmsh crashed inside FastAPI worker threads (`signal only works in main thread`) | Initialized Gmsh safely with `interruptible=False` across all EDA routes. |
| `/api/eda/render_gmsh` returned hardcoded node/tetrahedra counts & meshed twice | Replaced with **real single-pass 3D Gmsh meshing** returning actual counts and `.msh` size. |
| `/api/eda/render_q3d` used a fake `hash()` formula for capacitance | Replaced with **real 3D `scikit-fem` `Electrostatics`** directly on the chip geometry. |

*(Only **1 of 22 routers** — `phd_router` — is intentionally skipped until optional multi-GB `torch` is installed.)*

---

## 5. What We Built in Silicon EDA *(Hardware / Chip Side)*

### Phase 1 — Real Geometry, GDSII & 3D Mesh
- Working `alpha_metal` environment report (`/api/eda/about`)
- Verified real **GDSII** chip-layout export via `gdstk` (`/api/eda/export_gds`)
- Verified real **single-pass 3D Delaunay tetrahedral mesh** via `QGmshRenderer` (`/api/eda/render_gmsh`) — **1,524 nodes, 7,151 tetrahedra, 350 KB `.msh`**

### Phase 2 — Real Finite-Element Physics (No `hash()`)
- **Real 3D Capacitance Extraction** (`/api/eda/render_q3d`):
  - Uses `scikit-fem` `Electrostatics` (sparse LU Schur complement on the actual chip geometry).
  - Verified symmetric matrix on a real `TransmonPocket`: `['Q1.pad_top', 'Q1.pad_bot', 'Q1.readout_connector_pad']`, diagonal = `[488.68, 384.55, 174.52] fF`, charging energies $E_C = \{39.64, 50.37, 110.99\}\text{ MHz}$ in **415 ms**.
- **Real 3D Microwave Eigenmode Solver** (`/api/eda/render_em_eigenmode`):
  - Uses `scikit-fem` `MaxwellFEM` (lowest-order Nedelec edge elements).
  - Verified **1,519 DOFs** producing real resonant modes **`[2.7464 GHz, 20.329 GHz]`** in **309 ms**.

### Phase 3 — Honest Solver Status & AWS Palace / MFEM Export Bundles
- **Solver Status Probe** (`GET /api/eda/solvers/status`) — honestly reports what runs natively in Python vs. what requires external Linux/WSL2 C++ binaries (`palace`, `elmer`, `mfem`).
- **One-Click Simulation Bundle Export** (`POST /api/eda/export_palace`) — generates a verified downloadable `.zip` (`115 KB`) containing:
  - `chip.msh` — real 3D Gmsh tetrahedral mesh scaled to SI meters
  - `config.json` — valid **AWS Palace** config mapped to the actual Gmsh physical group IDs
  - `mfem_config.json` — **MFEM / libCEED / dFEM** metadata config
  - `run_palace.sh` — MPI launch script for WSL2/Linux
  - `README.txt` — step-by-step instructions

### Automated Verification
- **Phase 1 suite (`test_eda_phase1.py`):** **3 / 3 passed**
- **Phase 2 & 3 suite (`test_eda_phase2_3.py`):** **5 / 5 passed**
- **QML core suite (`test_qml_core.py`):** **15 / 15 passed**
- **Frontend production build (`vite build`):** **passed** (695 modules, 0 errors)

---

## 6. How to Run Everything (2 Terminals)

**Terminal 1 — Backend (21 / 22 routers: QML, Upload, TFQ, Qiskit, Photonic, EDA):**
```powershell
cd C:\project\Quantum\alpha-paradox-main-workflow-\composer\backend
.\.venv\Scripts\Activate.ps1
python run_qml_server.py
```
Check health anytime at `http://127.0.0.1:8000/health` and solver status at `http://127.0.0.1:8000/api/eda/solvers/status`.

**Terminal 2 — Frontend:**
```powershell
cd C:\project\Quantum\alpha-paradox-main-workflow-\composer
npm run dev
```
Open **`http://localhost:5173/labs/qml`** (click **`★ Honest Compare (CSV + Real Data)`**) or **`http://localhost:5173/lab`** (bigger, centered Quantum Notebook).

**Optional — Interactive QML Playground Notebook (JupyterLab):**
```powershell
cd C:\project\Quantum\alpha-paradox-main-workflow-\composer\backend
.\.venv\Scripts\Activate.ps1
jupyter lab qml/experiments/QML_Playground.ipynb
```

---

## 7. Honest Notes & Optional Next Steps
- **Coarse vs converged FEM meshes:** Phase 2/3 tests use fast coarse mesh sizes (`h_metal=0.25mm`, `h_max=1.2mm`, `order=1`). Pass finer mesh settings and `order=2` in `options` for converged research values.
- **AWS Palace live execution:** `wsl.exe` is installed on Windows, so WSL2 is ready; install the C++/MPI `palace` binary inside WSL2 to execute exported `.zip` bundles directly.
- **Optional UI polish next:** Add buttons inside the Silicon EDA page (`EdaPage.jsx`) to trigger real 3D capacitance, 3D Maxwell modes, and Palace/MFEM `.zip` bundle download straight from the browser.
- **Optional `phd_router`:** Install `torch` inside `composer\backend\.venv` if you want to enable PyTorch-dependent PhD routes.
