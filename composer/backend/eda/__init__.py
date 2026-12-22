"""Real Silicon EDA FEM & Palace/MFEM solver bridge package (sibling of qml/)."""

from __future__ import annotations

import importlib.util
import shutil
from typing import Any, Dict


def get_eda_solver_status() -> Dict[str, Any]:
    """Honest probe of installed Python FEM/EDA packages and external C++ EM binaries."""
    py_pkgs = {}
    for name in ("alpha_metal", "geopandas", "shapely", "gdstk", "gmsh", "skfem", "matplotlib", "qutip", "scipy", "numpy"):
        py_pkgs[name] = importlib.util.find_spec(name) is not None

    external = {
        "palace": shutil.which("palace") is not None,
        "elmer": shutil.which("ElmerSolver") is not None,
        "mfem": shutil.which("mfem") is not None,
        "wsl": shutil.which("wsl") is not None,
    }

    return {
        "status": "ok",
        "python_solvers": py_pkgs,
        "external_binaries": external,
        "capabilities": {
            "gds_export": py_pkgs["alpha_metal"] and py_pkgs["gdstk"],
            "gmsh_3d_mesh": py_pkgs["alpha_metal"] and py_pkgs["gmsh"],
            "skfem_electrostatics": py_pkgs["alpha_metal"] and py_pkgs["gmsh"] and py_pkgs["skfem"],
            "skfem_maxwell_eigenmode": py_pkgs["alpha_metal"] and py_pkgs["gmsh"] and py_pkgs["skfem"],
            "palace_bundle_export": py_pkgs["alpha_metal"] and py_pkgs["gmsh"],
            "palace_live_execute": external["palace"],
        },
        "note": (
            "Real 3D meshing (Gmsh), real capacitance extraction (scikit-fem Electrostatics), "
            "and real 3D curl-curl eigenmodes (scikit-fem MaxwellFEM) run natively in Python. "
            "AWS Palace / MFEM are external C++/MPI solvers: export bundles via /api/eda/export_palace "
            "and execute in WSL2/Linux when the palace binary is installed."
        ),
    }
