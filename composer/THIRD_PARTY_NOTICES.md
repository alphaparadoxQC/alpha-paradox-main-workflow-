# Third-Party Open-Source Notices

Alpha-Paradox incorporates and depends on the following open-source software packages. All listed dependencies use permissive open-source licenses (`MIT`, `Apache-2.0`, `BSD-3-Clause`, `BSL-1.0`, `PSF`).

## Embedded / Derivative Source Code

- **Qiskit Metal** (`qiskit-metal/` and derivative `backend/alpha_metal/`)
  - Copyright: Copyright 2017–2022 IBM and its contributors
  - License: Apache License, Version 2.0 (`backend/alpha_metal/LICENSE.txt`, `qiskit-metal/LICENSE.txt`)
  - Modification Notice: `backend/alpha_metal/` was adapted from Qiskit Metal for the Alpha Paradox Q-EDA backend (`backend/alpha_metal/NOTICE`).

## Frontend Dependencies (`package.json`)

- **MIT**: `react`, `react-dom`, `react-router-dom`, `zustand`, `@xyflow/react`, `@monaco-editor/react`, `@supabase/supabase-js`, `katex`, `react-markdown`, `remark-math`, `rehype-katex`, `uuid`, `vite`, `@vitejs/plugin-react`, `oxlint`
- **Apache-2.0**: `mathjs`, `playwright`, `puppeteer`

## Backend Python Dependencies (`backend/requirements.txt` & Kernel Runtime)

- **Apache-2.0**: `qiskit`, `qiskit-ibm-runtime`, `qiskit-aer`, `qiskit-machine-learning`, `qiskit-algorithms`, `qiskit-nature`, `pyscf`, `openfermion`, `openfermionpyscf`, `pennylane`, `docker`
- **Multi-license Permissive (Apache-2.0 / BSD / MIT / BSL-1.0)**: `torch`
- **BSD / BSD-3-Clause**: `uvicorn`, `websockets`, `jupyter_client`, `ipykernel`, `numpy`, `scipy`, `psutil`, `celery`, `sympy`, `scikit-learn`
- **MIT**: `fastapi`, `redis`, `supabase`, `PyJWT`
- **PSF / Matplotlib License**: `matplotlib`
- **Boost Software License 1.0 (BSL-1.0)**: `gdspy`
