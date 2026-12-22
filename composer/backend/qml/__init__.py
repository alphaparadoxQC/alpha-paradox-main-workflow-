"""Real Quantum Machine Learning (QML) backend engine for Alpha Paradox Composer.

Sibling package to ``composer/backend/eda/``:
- ``eda/`` owns silicon chip layout, meshing, EM simulation, DRC/LVS.
- ``qml/`` owns datasets, classical ML baselines, quantum kernels (PQK / fidelity),
  variational classifiers, regression, gradients/QNG, and quanvolution.

No hardcoded accuracy floors or synthetic decay curves are used in this package.
"""

from __future__ import annotations

import importlib.util
from typing import Dict, Any


def _probe_package(module_name: str) -> Dict[str, Any]:
    spec = importlib.util.find_spec(module_name)
    if spec is None:
        return {"installed": False, "version": None}
    try:
        mod = __import__(module_name)
        return {"installed": True, "version": getattr(mod, "__version__", "unknown")}
    except Exception as exc:
        return {"installed": False, "version": None, "error": str(exc)}


def get_qml_capabilities() -> Dict[str, Any]:
    """Report which QML scientific dependencies are installed in this runtime."""
    packages = {
        "numpy": _probe_package("numpy"),
        "scipy": _probe_package("scipy"),
        "scikit-learn": _probe_package("sklearn"),
        "pennylane": _probe_package("pennylane"),
        "torch": _probe_package("torch"),
    }
    return {
        "packages": packages,
        "ready": {
            "baselines": packages["numpy"]["installed"] and packages["scikit-learn"]["installed"],
            "quantum_kernels": (
                packages["numpy"]["installed"]
                and packages["scikit-learn"]["installed"]
                and packages["pennylane"]["installed"]
            ),
            "gradients": (
                packages["numpy"]["installed"]
                and packages["pennylane"]["installed"]
            ),
            "vqc": (
                packages["numpy"]["installed"]
                and packages["scikit-learn"]["installed"]
                and packages["pennylane"]["installed"]
            ),
            "qcl": (
                packages["numpy"]["installed"]
                and packages["pennylane"]["installed"]
            ),
            "quanvolution": (
                packages["numpy"]["installed"]
                and packages["scikit-learn"]["installed"]
                and packages["pennylane"]["installed"]
            ),
            "vqc_pytorch": (
                packages["numpy"]["installed"]
                and packages["pennylane"]["installed"]
                and packages["torch"]["installed"]
            ),
        },
        "source": "backend",
    }
