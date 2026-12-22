"""Silicon EDA Phase 2 & 3 end-to-end verification tests.

Runs REAL physics and REAL FastAPI routes — zero mocks, zero hash() fallbacks:
1. Honest solver status probe (/api/eda/solvers/status)
2. Single-pass real Gmsh 3D mesh (/api/eda/render_gmsh)
3. Real scikit-fem Electrostatics capacitance extraction (/api/eda/render_q3d)
4. Real scikit-fem MaxwellFEM 3D eigenmode solve (/api/eda/render_em_eigenmode)
5. Real AWS Palace + MFEM/libCEED .zip bundle export (/api/eda/export_palace)
"""

from __future__ import annotations

import base64
import io
import json
import sys
import unittest
import zipfile
from pathlib import Path

import numpy as np

_BACKEND = Path(__file__).resolve().parents[1]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))


class TestEdaPhase2And3(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from starlette.testclient import TestClient
        import run_qml_server

        cls.client = TestClient(run_qml_server.app)
        cls.chip_payload = {
            "components": [
                {"id": "Q1", "name": "Q1", "type": "TransmonPocket", "pos_x": "0mm", "pos_y": "0mm"}
            ],
            "chips": {"main": {"size": {"size_x": "4mm", "size_y": "4mm"}}},
            "options": {
                "eps_r": 11.45,
                "h_metal": 0.25,
                "h_max": 1.2,
                "order": 1,
                "f_target_ghz": 15.0,
                "n_modes": 2,
                "mesh": {"max_size": "300um", "min_size": "50um"},
            },
        }

    def test_01_solvers_status(self):
        r = self.client.get("/api/eda/solvers/status")
        self.assertEqual(r.status_code, 200, r.text)
        data = r.json()
        self.assertTrue(data["capabilities"]["gds_export"])
        self.assertTrue(data["capabilities"]["gmsh_3d_mesh"])
        self.assertTrue(data["capabilities"]["skfem_electrostatics"])
        self.assertTrue(data["capabilities"]["skfem_maxwell_eigenmode"])
        self.assertTrue(data["capabilities"]["palace_bundle_export"])
        print("SOLVERS:", data["capabilities"], "| external:", data["external_binaries"])

    def test_02_render_gmsh_single_pass(self):
        r = self.client.post("/api/eda/render_gmsh", json=self.chip_payload)
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()
        self.assertEqual(d["source"], "gmsh_real_3d_mesh")
        stats = d["mesh_statistics"]
        self.assertGreater(stats["nodes_count"], 100)
        self.assertGreater(stats["tetrahedra_count"], 100)
        self.assertGreater(stats["msh_size_bytes"], 500)
        print("GMSH:", stats["nodes_count"], "nodes,", stats["tetrahedra_count"], "tets,", stats["msh_size_bytes"], "bytes")

    def test_03_render_q3d_real_electrostatics(self):
        r = self.client.post("/api/eda/render_q3d", json=self.chip_payload)
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()
        self.assertEqual(d["source"], "scikit_fem_electrostatics")
        C = np.asarray(d["capacitance_matrix_fF"], dtype=float)
        self.assertGreaterEqual(C.shape[0], 2)
        # Matrix must be symmetric and have strictly positive self-capacitances
        self.assertLess(float(np.max(np.abs(C - C.T))), 1e-3)
        self.assertTrue(np.all(np.diag(C) > 0.0))
        print("Q3D/FEM:", d["net_names"], "diag(fF)=", np.round(np.diag(C), 2).tolist(), "Ec(MHz)=", d["charging_energies_MHz"], "in", d["runtime_ms"], "ms")

    def test_04_render_em_eigenmode_real_maxwell(self):
        r = self.client.post("/api/eda/render_em_eigenmode", json=self.chip_payload)
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()
        self.assertEqual(d["source"], "scikit_fem_maxwell_eigenmode")
        self.assertGreater(d["n_dofs"], 100)
        self.assertEqual(len(d["modes"]), 2)
        for m in d["modes"]:
            self.assertGreater(m["frequency_GHz"], 0.1)
        print("MAXWELL:", d["n_dofs"], "DOFs | modes(GHz)=", [m["frequency_GHz"] for m in d["modes"]], "in", d["runtime_ms"], "ms")

    def test_05_export_palace_bundle(self):
        r = self.client.post("/api/eda/export_palace", json=self.chip_payload)
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()
        self.assertEqual(d["source"], "gmsh_palace_bundle")
        raw = base64.b64decode(d["data_b64"])
        with zipfile.ZipFile(io.BytesIO(raw), "r") as zf:
            names = set(zf.namelist())
            self.assertEqual(names, {"chip.msh", "config.json", "mfem_config.json", "run_palace.sh", "README.txt"})
            cfg = json.loads(zf.read("config.json").decode("utf-8"))
            self.assertIn("Model", cfg)
            self.assertIn("Domains", cfg)
            self.assertIn("Boundaries", cfg)
            self.assertIn("Solver", cfg)
            self.assertGreater(len(zf.read("chip.msh")), 500)
        print("PALACE BUNDLE:", d["bundle_size_bytes"], "bytes zip | msh:", d["msh_size_bytes"], "bytes | files:", d["files"])


if __name__ == "__main__":
    unittest.main()
