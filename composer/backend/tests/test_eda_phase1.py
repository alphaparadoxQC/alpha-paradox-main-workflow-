"""Silicon EDA Phase 1 verification tests: real alpha_metal, GDSII export & Gmsh 3D mesh.

Zero mocks, zero hardcoded mesh counts.
"""

from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[1]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))


class TestEdaPhase1(unittest.TestCase):
    def test_alpha_metal_about_and_imports(self):
        import geopandas  # noqa: F401
        import shapely  # noqa: F401
        import gdstk  # noqa: F401
        import gmsh  # noqa: F401
        import skfem  # noqa: F401
        from alpha_metal.toolbox_metal.about import about

        report = about()
        self.assertIsInstance(report, str)
        self.assertGreater(len(report), 20)

    def test_real_transmon_gds_export(self):
        from alpha_metal.designs import DesignPlanar
        from alpha_metal.qlibrary.qubits.transmon_pocket import TransmonPocket

        design = DesignPlanar()
        TransmonPocket(design, "Q1", options=dict(pos_x="0mm", pos_y="0mm"))
        design.rebuild()
        self.assertIn("Q1", design.components)

        gds = design.renderers.gds
        self.assertNotEqual(type(gds).__name__, "Dict", "QGDSRenderer failed to load (is gdstk installed?)")

        with tempfile.TemporaryDirectory() as tmp:
            out_gds = os.path.join(tmp, "test_chip.gds")
            gds.export_to_gds(out_gds)
            self.assertTrue(os.path.isfile(out_gds))
            self.assertGreater(os.path.getsize(out_gds), 100)

    def test_real_gmsh_3d_mesh_generation(self):
        import gmsh
        from alpha_metal.designs import MultiPlanar
        from alpha_metal.qlibrary.qubits.transmon_pocket import TransmonPocket
        from alpha_metal.renderers.renderer_gmsh.gmsh_renderer import QGmshRenderer

        design = MultiPlanar()
        TransmonPocket(design, "Q1", options=dict(pos_x="0mm", pos_y="0mm"))
        design.rebuild()

        if gmsh.isInitialized():
            gmsh.finalize()
        renderer = QGmshRenderer(design=design, initiate=True)
        try:
            renderer.options.mesh.max_size = "200um"
            renderer.options.mesh.min_size = "30um"
            renderer.options.mesh.num_threads = 2
            renderer.options.outer_face_groups = True
            renderer.render_design(mesh_geoms=True)
            renderer.add_mesh(dim=3)

            node_tags, _, _ = gmsh.model.mesh.getNodes()
            tet_tags, _ = gmsh.model.mesh.getElementsByType(4)
            groups = gmsh.model.getPhysicalGroups()

            self.assertGreater(len(node_tags), 50)
            self.assertGreater(len(tet_tags), 50)
            self.assertGreater(len(groups), 0)

            with tempfile.TemporaryDirectory() as tmp:
                out_msh = os.path.join(tmp, "test_chip.msh")
                renderer.export_mesh(out_msh)
                self.assertTrue(os.path.isfile(out_msh))
                self.assertGreater(os.path.getsize(out_msh), 500)
        finally:
            renderer.close()


if __name__ == "__main__":
    unittest.main()
