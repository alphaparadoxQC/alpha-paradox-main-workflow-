/**
 * University Curriculum & Syllabus Registry (B.Tech, M.Tech & PhD Tracks)
 * Maps classical AI/ML bottlenecks across IIT/NIT computer science and AI curricula
 * directly to working interactive labs, KaTeX derivations, QRAM/NISQ reality checks,
 * and Viva Voce evaluation questions.
 */

export const ACADEMIC_TRACKS = {
  btech: {
    id: 'btech',
    label: 'B.Tech Track',
    courseCode: 'CS-412: Foundations of Quantum AI & Algorithms',
    tagline: 'Core ML kernels, Grover search, Swap-Test k-NN, clustering, feature selection QUBO & computer vision'
  },
  mtech: {
    id: 'mtech',
    label: 'M.Tech Track',
    courseCode: 'AI-604: Quantum Linear Algebra, Probabilistic Models & Systems',
    tagline: 'HHL & QSVT/QPCA, Boltzmann & Bayesian inference, DisCoCat QNLP, GNNs/CTQW, Photonics & QFL'
  },
  phd: {
    id: 'phd',
    label: 'PhD Research Track',
    courseCode: 'QR-801: Complexity Boundaries, Differentiable Physics & AI-for-Quantum',
    tagline: 'QCBM sampling, TDA Betti homology, Tang dequantization, DQC PDEs, NAS QUBO, XAI & ML QEC'
  }
};

export const SYLLABUS_MODULES = [
  // ── B.TECH LEVEL ─────────────────────────────────────────────────────────────
  {
    id: 'bt-qsvm',
    track: 'btech',
    topic: 'SVMs, Kernel Methods, Ensembles & Variational Classifiers',
    classicalWall: 'Explicitly mapping inputs into exponentially large feature spaces blows up classical inner products.',
    quantumMethod: 'QSVM / PQK 1-RDM Kernels, Möttönen Iris, Multiclass OvA, Data Re-Uploading & Multi-QPU Ensemble.',
    labId: 'qml',
    route: '/labs/qml',
    datasets: 'PennyLane QML Benchmarks, UCI Iris (#53), OpenML-CC18'
  },
  {
    id: 'bt-grover-knn',
    track: 'btech',
    topic: 'Unstructured Search & k-Nearest Neighbors (k-NN)',
    classicalWall: 'Unstructured lookup & distance comparisons scale linearly O(N) with stored dataset vectors.',
    quantumMethod: 'N-Qubit Grover Amplitude Amplification O(√N) + 5Q/7Q Explicit CSWAP Swap-Test Q-kNN.',
    labId: 'algorithms',
    route: '/labs/algorithms',
    datasets: 'UCI Iris (#53), Synthetic 256-State Search Oracles'
  },
  {
    id: 'bt-kmeans-smote-ad',
    track: 'btech',
    topic: 'Clustering, Data Imbalance (SMOTE) & Anomaly Detection',
    classicalWall: 'High-dimensional distance evaluations, noisy minority interpolation & subtle correlated fraud anomalies.',
    quantumMethod: 'Swap-Test Q-Means, Hilbert-Sphere Quantum-SMOTE & Romero Trash-Qubit QAE / One-Class QSVM.',
    labId: 'qml',
    route: '/labs/qml',
    datasets: 'Moons, Imbalanced Credit/Fraud Manifolds, UCI Benchmarks'
  },
  {
    id: 'bt-feature-cv-opt',
    track: 'btech',
    topic: 'Feature Selection, Image Graph-Cuts & Combinatorial TSP/VRP',
    classicalWall: 'Evaluating C(N, k) subsets, Max-Cut/MRF image segmentation & TSP N! blow up super-polynomially.',
    quantumMethod: 'QUBO Formulation of Feature Synergy + QAOA Image Graph-Cuts & Max-Cut / Routing Hamiltonians.',
    labId: 'optimization',
    route: '/labs/optimization',
    datasets: 'Toy Binary Graphs, 3×3 MRF Vision Grid, UCI Feature Vectors'
  },
  {
    id: 'bt-cv-qcnn',
    track: 'btech',
    topic: 'Computer Vision: Quanvolution & Low-Depth Quantum Images (FRQI / MCRQI)',
    classicalWall: 'Deep multi-channel convolutions & exponential O(4^n) exact FRQI/MCRQI state preparation.',
    quantumMethod: '4-Qubit Quanvolution + 11Q Mixed-Canonical MPS FRQI/MCRQI (O(χ²n) gates) & 11Q SO(4) VQC.',
    labId: 'qml',
    route: '/labs/qml',
    datasets: 'Low-Depth MNIST/Fashion-MNIST/CIFAR-10, Zalando Fashion-MNIST, CIFAR-10'
  },

  // ── M.TECH LEVEL ─────────────────────────────────────────────────────────────
  {
    id: 'mt-hhl-qsvt',
    track: 'mtech',
    topic: 'Linear Algebra Bottlenecks (HHL, QPCA & QSVT)',
    classicalWall: 'Exact matrix inversion Ax=b and dense SVD/PCA scale O(N³) with dimension N.',
    quantumMethod: 'HHL Phase-Estimation Inversion, Jacobi Eigenvalue QPCA Variance & Chebyshev QSVT Polynomial Filters.',
    labId: 'algorithms',
    route: '/labs/algorithms',
    datasets: 'Well-Conditioned Hermitian Test Matrices & Iris Covariance'
  },
  {
    id: 'mt-qbm-qrl-qbn-qrc',
    track: 'mtech',
    topic: 'Boltzmann Machines, RL, Bayesian Nets & Time-Series',
    classicalWall: 'Slow multimodal MCMC mixing, #P-hard DAG marginalization & high-DOF sequential exploration.',
    quantumMethod: 'Transverse-Field QBM vs Gibbs MCMC, Grover-Action QRL, QAE Bayesian Inference & Unitary QRC.',
    labId: 'qml',
    route: '/labs/qml',
    datasets: 'Multimodal Energies, Contextual Bandit, Chaotic Mackey-Glass'
  },
  {
    id: 'mt-qnlp-photonics',
    track: 'mtech',
    topic: 'NLP Semantics (DisCoCat), Non-Convex QNG & Photonic QONN',
    classicalWall: 'Grammatical tensor products explode exponentially; rugged non-convex loss landscapes & photonic unitaries.',
    quantumMethod: 'DisCoCat QNLP Sentence Circuits, Fubini-Study QNG, Killoran CV-QNN & Reck L-BFGS Optical QONN.',
    labId: 'qml',
    route: '/labs/qml',
    datasets: 'DisCoCat Corpus, Barren Plateau Landscapes, Dual-Rail CNOT/SWAP'
  },
  {
    id: 'mt-qgnn-robotics',
    track: 'mtech',
    topic: 'Graph Neural Networks (CTQW), Subgraph Matching & Robotics',
    classicalWall: 'Combinatorial subgraph isomorphism & high-DOF collision-free multi-waypoint trajectory planning.',
    quantumMethod: 'Continuous-Time Quantum Walk Graph Embeddings, QGNN Node Similarity & Collision-Penalized Motion QUBO.',
    labId: 'optimization',
    route: '/labs/optimization',
    datasets: 'Adjacency Graphs, Multi-Waypoint Grid Trajectories'
  },
  {
    id: 'mt-qfl-privacy',
    track: 'mtech',
    topic: 'Privacy-Preserving & Quantum Federated Learning (QFL)',
    classicalWall: 'Fully homomorphic encryption adds 1000×–10000× latency overhead during distributed training.',
    quantumMethod: 'Multi-Client Decentralized QFL FedAvg + BB84 Quantum Key Masking & Eavesdropper Abort Guard.',
    labId: 'cryptography',
    route: '/labs/cryptography',
    datasets: 'Decentralized 3-Client Split Classification + BB84 Key Stream'
  },
  {
    id: 'mt-adv-qml',
    track: 'mtech',
    topic: 'Adversarial Robustness in QML (FGSM, PGD & Lipschitz Defense)',
    classicalWall: 'Imperceptible L∞ perturbations (‖δ‖∞ ≤ ε) cause catastrophic misclassification in high-D classifiers.',
    quantumMethod: 'StronglyEntanglingLayers Input-Gradient PGD/FGSM (∇ₓℒ), Fixed Adv Retraining & Lipschitz λ‖W‖².',
    labId: 'qml',
    route: '/labs/qml',
    datasets: 'PennyLane PlusMinus 16×16 (4 Symbol Classes) vs Classical MLP'
  },

  // ── PHD RESEARCH LEVEL ───────────────────────────────────────────────────────
  {
    id: 'phd-qcbm-tda',
    track: 'phd',
    topic: 'Generative QCBM Sampling & LGZ Topological Homology',
    classicalWall: 'Sampling entangled distributions is #P-hard; combinatorial Betti numbers scale O(C(N,k+1)³).',
    quantumMethod: 'MMD-Trained Quantum Circuit Born Machine (BAS 2×2) & Hodge Δ₁ Kernel Betti Homology.',
    labId: 'qml',
    route: '/labs/qml',
    datasets: 'Bars-and-Stripes (2×2), Vietoris-Rips Point Clouds'
  },
  {
    id: 'phd-tang-dqc',
    track: 'phd',
    topic: 'Ewin Tang Dequantization & Differentiable Quantum PDEs',
    classicalWall: 'Separating genuine BQP advantage from l² FKV classical sampling; high-D PDE mesh grids.',
    quantumMethod: 'Rank-r / Condition-κ Tang Boundary Test & Kyriienko Chebyshev Parameter-Shift PINN PDEs.',
    labId: 'qml',
    route: '/labs/qml',
    datasets: 'Low-Rank Synthetic Covariance, Linear/Riccati ODEs'
  },
  {
    id: 'phd-continual-xai',
    track: 'phd',
    topic: 'Continual Learning (EWC/Subspaces) & QAE Shapley XAI',
    classicalWall: 'Catastrophic forgetting in sequential training & O(2^K) coalition evaluations for exact Shapley.',
    quantumMethod: 'Fubini-Study Quantum EWC / Z₀-Z₁ Orthogonal Subspaces & Grover Amplitude Estimation Shapley.',
    labId: 'qml',
    route: '/labs/qml',
    datasets: 'Task A -> Task B Sequential Splits, 4–6 Feature Credit Attribution'
  },
  {
    id: 'phd-nas-qubo',
    track: 'phd',
    topic: 'Quantum Neural Architecture Search (NAS) & Hyperparameters',
    classicalWall: 'Discrete layer/kernel topology search under GMACs latency constraints.',
    quantumMethod: '6-Qubit Architecture QUBO solved via QAOA (p=1..3) vs Greedy Coordinate & Exhaustive Search.',
    labId: 'optimization',
    route: '/labs/optimization',
    datasets: '6-Block CNN/Attention Coupling Matrix'
  },
  {
    id: 'phd-ai-qec',
    track: 'phd',
    topic: 'AI for Quantum Systems (Neural QEC Decoders & RL Pulses)',
    classicalWall: 'Standard MWPM ignores correlated chip crosstalk; naive rectangular pulses fail under frequency drift.',
    quantumMethod: 'Trained 4→12→5 MLP Syndrome Decoder + REINFORCE Policy-Gradient SU(2) X_π Pulse Shaping.',
    labId: 'qec-noise',
    route: '/labs/qec-noise',
    datasets: '5-Qubit Correlated Syndrome Shots, Driven Detuned Qubit Hamiltonian'
  }
];

export const LAB_KATEX_MANUALS = {
  qml: {
    trackTag: 'B.Tech · M.Tech · PhD QML',
    title: 'Variational Kernels, Re-Uploading & Quantum Learning Theory',
    markdown: `
### Core Mathematical Formulation
1. **Projected Quantum Kernel (PQK) & Data Re-Uploading:**
$$K_{\\text{PQK}}(\\mathbf{x}_i, \\mathbf{x}_j) = \\exp\\!\\left(-\\gamma \\sum_{k=1}^N \\|\\rho_k(\\mathbf{x}_i) - \\rho_k(\\mathbf{x}_j)\\|_F^2\\right), \\quad \\psi(\\mathbf{x}; \\boldsymbol{\\theta}) = \\prod_{l=1}^L U(\\boldsymbol{\\theta}_l) S(\\mathbf{x})|0\\rangle$$

2. **Quantum Natural Gradient (Fubini-Study Metric):**
$$\\boldsymbol{\\theta}_{t+1} = \\boldsymbol{\\theta}_t - \\eta\\, g^+(\\boldsymbol{\\theta}_t) \\nabla_{\\boldsymbol{\\theta}}\\mathcal{L}, \\qquad g_{ij} = \\operatorname{Re}\\!\\left[\\langle \\partial_i\\psi|\\partial_j\\psi\\rangle - \\langle\\partial_i\\psi|\\psi\\rangle\\langle\\psi|\\partial_j\\psi\\rangle\\right]$$

3. **Low-Depth FRQI / MCRQI Image States & Mixed-Canonical MPS Scaling:**
$$|\\psi(\\mathbf{x})\\rangle = \\frac{1}{\\sqrt{2^n}}\\sum_{j=0}^{2^n-1}|c(x_j)\\rangle\\otimes|j\\rangle, \\qquad \\text{Exact: } \\mathcal{O}(4^n) \\;\\longrightarrow\\; \\text{MPS } (\\chi): \\mathcal{O}(\\chi^2 n)$$

4. **Adversarial PGD Attack & Lipschitz Robustness Objective:**
$$\\boldsymbol{\\delta}^* = \\arg\\max_{\\|\\boldsymbol{\\delta}\\|_\\infty \\le \\varepsilon} \\mathcal{L}\\big(f(\\mathbf{x}+\\boldsymbol{\\delta};\\boldsymbol{\\theta}^*), y\\big), \\qquad \\boldsymbol{\\delta}_{t+1} = \\Pi_{[-\\varepsilon,\\varepsilon]}\\!\\big(\\boldsymbol{\\delta}_t + \\alpha\\,\\operatorname{sign}(\\nabla_{\\mathbf{x}}\\mathcal{L})\\big)$$
`,
    realityCheck:
      'Academic Reality Check: Classical well-tuned RBF/XGBoost baselines often match or exceed variational classifiers on low-dimensional tabular datasets in the NISQ regime. Authentic near-term edge emerges on quantum-native states, projected kernels avoiding global exponential concentration, and structured low-depth optical/image encodings.',
    vivaQuestions: [
      {
        q: 'Why does fidelity kernel evaluation suffer from exponential concentration on many qubits, and how does Google PQK resolve it?',
        a: 'Global state overlap |⟨ψ(x)|ψ(x′)⟩|² decays exponentially with qubit count n toward 2⁻ⁿ under expressive ansätze, flattening Gram matrices. PQK projects onto 1-qubit reduced density matrices ρ_k = Tr_{≠k}[|ψ⟩⟨ψ|] so pairwise distances preserve informative variance across n.'
      },
      {
        q: 'Why can a single qubit classify non-linear datasets like circles or multi-class rings using Data Re-Uploading?',
        a: 'Repeatedly alternating data-encoding rotations S(x) with trainable Rot(θ) gates expands the Fourier frequency spectrum of the single-qubit unitary (Pérez-Salinas et al.), acting as a universal approximator analogously to hidden-layer width in a classical MLP.'
      },
      {
        q: 'Why can typical natural images (FRQI/MCRQI) be loaded in O(χ²n) low-depth circuits, and why does Mixed-Canonical Center-Sequential beat Right-Canonical Staircase?',
        a: 'Natural images carry bounded spatial entanglement entropy in hierarchical quadtree bit order, so an MPS of small bond dimension χ approximates them accurately. Applying 2-qubit gates outward from the center qubit runs both halves in parallel, cutting circuit depth roughly in half without losing expressivity.'
      },
      {
        q: 'How do PGD adversarial perturbations attack a StronglyEntanglingLayers QML classifier, and why does Lipschitz weight regularization help?',
        a: 'PGD backpropagates the cross-entropy gradient with respect to input pixels (∇_x L) via the chain rule through gate angles w·x + b and takes signed L∞ steps clipped to [-ε, ε]. Because ∂(angle)/∂x = w, regularizing λ‖W‖₂² shrinks the circuit Lipschitz constant and suppresses sensitivity to unseen perturbations.'
      },
      {
        q: 'Why must latent padding dimensions λ be added before L2 normalization in Möttönen Amplitude Encoding (2D Iris)?',
        a: 'Normalizing a 2D vector [x₀, x₁] directly projects every point onto the unit circle (angle only), erasing vector magnitude/length information. Appending constant latent dimensions [x₀, x₁, λ, λ] embeds magnitude differences into the polar Möttönen angles β₂ before L2 normalization.'
      },
      {
        q: 'Why can a confidence-gated ensemble of two heterogeneous 4-qubit QPUs outperform both individual QPUs on 3-class Iris?',
        a: 'Selecting the QPU with highest peak softmax confidence allows each device topology (e.g. CZ Hub vs CZ Star) to specialize on distinct classes or overlapping PCA regions, reducing bias and outperforming either standalone QPU while evaluating in parallel.'
      },
      {
        q: 'How does Ewin Tang’s FKV dequantization constrain claimed exponential QML speedups?',
        a: 'If classical data permits l² norm-sampling and row/column query access on low-rank (r), bounded condition-number (κ) matrices, Tang’s classical randomized algorithm reconstructs low-rank projections in O(poly(r, κ, log N)) time, eliminating exponential advantage unless matrices are full-rank or inherently quantum.'
      }
    ]
  },
  algorithms: {
    trackTag: 'B.Tech · M.Tech Core Algorithms',
    title: 'Grover Amplitude Amplification, Swap-Test k-NN & HHL / QSVT Linear Algebra',
    markdown: `
### Core Mathematical Formulation
1. **Grover Iteration Operator & Optimal Step Count:**
$$G = (2|\\psi_0\\rangle\\langle\\psi_0| - I)\\, U_\\omega, \\qquad k^* = \\left\\lfloor \\frac{\\pi}{4}\\sqrt{\\frac{N}{M}} \\right\\rfloor \\;\\Longrightarrow\\; O(\\sqrt{N}) \\text{ vs classical } O(N)$$

2. **Swap-Test Similarity & HHL Spectral Inversion:**
$$P(\\text{ancilla}=0) = \\frac{1 + |\\langle\\phi|\\psi\\rangle|^2}{2}, \\qquad A\\mathbf{x} = \\mathbf{b} \\;\\Longrightarrow\\; |x\\rangle \\propto \\sum_j \\frac{\\beta_j}{\\lambda_j}|u_j\\rangle$$
`,
    realityCheck:
      'QRAM Data-Loading Reality Check: HHL and QPCA theoretically achieve O(log N) scaling in matrix dimension N, but require (i) sparse well-conditioned A (small κ), (ii) coherent QRAM state preparation of |b⟩ in O(log N) time, and (iii) scalar expectation readout rather than reading out all N classical components.',
    vivaQuestions: [
      {
        q: 'What happens if you run Grover iterations past k* = floor((π/4)√N)?',
        a: 'The state vector over-rotates past the target subspace |ω⟩ in the 2D span{|s′⟩, |ω⟩}, causing the success probability sin²((2k+1)θ) to oscillate back down — demonstrating why stopping near k* (or using fixed-point amplitude amplification) is critical.'
      },
      {
        q: 'State the four DiVincenzo/Aaronson caveats required for HHL to deliver genuine exponential speedup over classical Conjugate Gradient.',
        a: 'Efficient state loading of |b⟩ (QRAM), s-sparse Hamiltonian simulation e^{iAt}, small condition number κ = λ_max/λ_min (post-selection probability scales ~1/κ²), and reading out a global observable ⟨x|M|x⟩ instead of full N-element tomography.'
      }
    ]
  },
  optimization: {
    trackTag: 'B.Tech · M.Tech · PhD Optimization',
    title: 'Ising QUBO Hamiltonians, QAOA & Neural Architecture Search',
    markdown: `
### Core Mathematical Formulation
1. **Constrained QUBO & Ising Cost Hamiltonian ($x_i \\in \\{0,1\\} \\leftrightarrow \\frac{1 - Z_i}{2}$):**
$$H_C = \\sum_i h_i Z_i + \\sum_{i<j} J_{ij} Z_i Z_j + \\lambda\\left(\\sum_i c_i x_i - B\\right)^2$$

2. **Depth-$p$ QAOA Alternating Ansatz:**
$$|\\boldsymbol{\\gamma}, \\boldsymbol{\\beta}\\rangle = \\prod_{l=1}^p e^{-i\\beta_l \\sum_i X_i} e^{-i\\gamma_l H_C}|+\\rangle^{\\otimes n}$$
`,
    realityCheck:
      'NISQ Reality Check: On hardware graphs where problem edges do not match native qubit connectivity, SWAP-routing and minor-embedding chain lengths grow quickly. Constrained XY-mixers or spectral hybrid decomposition often outperform penalty-heavy monolithic QUBO formulations.',
    vivaQuestions: [
      {
        q: 'Why must penalty weight λ in feature selection or NAS QUBOs be tuned carefully?',
        a: 'If λ is too small, infeasible bitstrings violating the budget constraint B win lower energy; if λ is excessively large, it dominates the objective dynamic range and causes barren/steep ruggedness for finite-precision QAOA angles.'
      },
      {
        q: 'How does Continuous-Time Quantum Walk (CTQW) U(t) = exp(-iAt) capture graph isomorphism signatures?',
        a: 'The symmetric graph adjacency matrix A acts directly as the quantum walk Hamiltonian; interference amplitudes across edges encode multi-hop spectral moments of local node neighborhoods invariant to vertex relabeling.'
      }
    ]
  },
  cryptography: {
    trackTag: 'M.Tech Security & Federated AI',
    title: 'BB84 QKD Privacy Amplification & Quantum Federated Learning',
    markdown: `
### Core Mathematical Formulation
1. **QBER Eve Detection & Shor-Preskill Secret Key Rate:**
$$\\text{QBER} = \\frac{N_{\\text{err}}}{N_{\\text{sift}}}, \\qquad r_{\\text{key}} = \\max\\!\\big(0,\\; 1 - 2 h_2(\\text{QBER})\\big)$$

2. **QKD-Masked Decentralized Federated Aggregation:**
$$\\boldsymbol{\\theta}^{(t+1)} = \\sum_{k=1}^K \\frac{n_k}{N}\\Big(\\underbrace{\\boldsymbol{\\theta}_k^{(t)} + \\mathbf{m}_k^{\\text{QKD}}}_{\\text{Encrypted Share}}\\Big) - \\sum_{k=1}^K \\frac{n_k}{N}\\mathbf{m}_k^{\\text{QKD}}$$
`,
    realityCheck:
      'System Reality Check: Quantum Key Distribution protects the transport channel against Harvest-Now-Decrypt-Later classical eavesdropping with physics-backed QBER limits (11% abort bound), while Post-Quantum Cryptography (ML-KEM / ML-DSA) secures authentication endpoints without optical fiber.',
    vivaQuestions: [
      {
        q: 'Why does the BB84 protocol abort when observed QBER exceeds 11%?',
        a: 'Above QBER ≈ 11%, the mutual information leaked to an optimal coherent/individual intercept-resend eavesdropper Eve reaches or exceeds the conditional entropy between Alice and Bob, making positive secret key distillation impossible via privacy amplification.'
      }
    ]
  },
  'qec-noise': {
    trackTag: 'PhD Fault Tolerance & AI-for-Quantum',
    title: 'Stabilizer Syndrome Decoding (MWPM vs Neural MLP) & RL Pulse Control',
    markdown: `
### Core Mathematical Formulation
1. **Logical Error Threshold Suppression & Correlated Neural Decoding:**
$$P_L \\propto C\\left(\\frac{p}{p_{\\text{th}}}\\right)^{(d+1)/2}, \\qquad \\hat{\\mathbf{e}} = \\arg\\min_{\\mathbf{e}: H\\mathbf{e}=\\mathbf{s}} \\mathcal{L}_{\\text{BCE}}(\\text{MLP}_\\theta(\\mathbf{s}), \\mathbf{e})$$

2. **REINFORCE Driven Qubit Control under Detuning $\\Delta$:**
$$H(t) = \\frac{1}{2}\\Omega_x(t)\\sigma_x + \\frac{1}{2}\\Omega_y(t)\\sigma_y + \\frac{\\Delta}{2}\\sigma_z, \\qquad \\nabla_\\mu J \\approx \\frac{1}{R}\\sum_{r=1}^R (F_r - \\bar{F})\\nabla_\\mu \\log \\pi_\\mu(\\mathbf{u}_r)$$
`,
    realityCheck:
      'Hardware Reality Check: Real superconducting chips exhibit correlated cross-talk, leakage to |2⟩, and slow frequency drift that break simple independent-edge MWPM assumptions — explaining why ML decoders (AlphaQubit / GNNs) and RL DRAG pulse calibration are deployed on real control FPGAs.',
    vivaQuestions: [
      {
        q: 'Why does an RL-shaped DRAG-style pulse (Ω_x, Ω_y) beat a naive rectangular π-pulse under detuning Δ?',
        a: 'A constant Ω_x = π rectangular pulse accumulates uncompensated Z-phase drift exp(-iΔt σ_z/2), leaving residual population error. Dynamically modulating both I/Q quadratures (Ω_x, Ω_y) steers the Bloch trajectory cleanly back onto |1⟩ at gate end.'
      }
    ]
  },
  chemistry: {
    trackTag: 'PhD / M.Tech Scientific AI & Quantum Chemistry',
    title: 'Variational Quantum Eigensolver (VQE) & Molecular Electron Correlation',
    markdown: `
### Core Mathematical Formulation
1. **Jordan-Wigner Electronic Hamiltonian & Variational Principle:**
$$\\hat{H} = \\sum_{p,q} h_{pq} \\hat{a}_p^\\dagger \\hat{a}_q + \\frac{1}{2}\\sum_{p,q,r,s} h_{pqrs}\\hat{a}_p^\\dagger \\hat{a}_q^\\dagger \\hat{a}_r \\hat{a}_s, \\qquad E(\\boldsymbol{\\theta}) = \\langle\\psi(\\boldsymbol{\\theta})|\\hat{H}|\\psi(\\boldsymbol{\\theta})\\rangle \\ge E_0$$
`,
    realityCheck:
      'Chemistry Advantage Check: Exact Full-CI diagonalization scales as 2^N in spin-orbital count; quantum hardware natively encodes the exponentially large electronic wavefunction for strong static correlation regimes.',
    vivaQuestions: [
      {
        q: 'Why is chemical accuracy defined as 1.6 mHa (1 kcal/mol)?',
        a: '1 kcal/mol (~1.594 mHa) sets room-temperature RT thermal reaction barrier precision needed to predict chemical reaction rates accurately.'
      }
    ]
  },
  finance: {
    trackTag: 'M.Tech Quantitative Risk & Amplitude Estimation',
    title: 'Markowitz QUBO Portfolio Optimization & QAE Option Pricing',
    markdown: `
### Core Mathematical Formulation
$$\\min_{\\mathbf{x} \\in \\{0,1\\}^n} \\mathbf{x}^T \\Sigma \\mathbf{x} - q\\,\\boldsymbol{\\mu}^T\\mathbf{x} + \\lambda\\left(\\sum_i x_i - B\\right)^2, \\qquad \\text{QAE Error: } O(1/M) \\text{ vs Classical MC } O(1/\\sqrt{M})$$
`,
    realityCheck:
      'Finance Reality Check: QAE quadratic speedup in Monte Carlo estimation requires coherent arithmetic circuits (quantum comparators/adders) beyond near-term NISQ gate counts.',
    vivaQuestions: [
      {
        q: 'Where does the quadratic O(1/M) vs O(1/√M) speedup in Quantum Amplitude Estimation come from?',
        a: 'Repeated Grover reflection steps amplify the phase rotation angle Mθ coherently instead of classical independent Bernoulli averaging.'
      }
    ]
  }
};
