"""Real AWS Palace & MFEM/libCEED export bundle generator from alpha_metal designs.

Builds a real single-pass 3D Gmsh mesh (.msh, scaled to meters), reads the ACTUAL
physical group IDs, and packages a valid AWS Palace config.json, MFEM metadata
config, run_palace.sh MPI script, and README into a downloadable .zip archive.
"""

from __future__ import annotations

import base64
import io
import json
import os
import tempfile
import zipfile
from typing import Any, Dict, List


def export_palace_bundle(
    design,
    eps_r: float = 11.45,
    max_size: str = "250um",
    min_size: str = "40um",
    solver_type: str = "Eigenmode",
    n_modes: int = 4,
    f_min_ghz: float = 1.0,
    order: int = 2,
) -> Dict[str, Any]:
    """Generate a ready-to-run AWS Palace + MFEM simulation bundle (.zip)."""
    import gmsh
    from alpha_metal.renderers.renderer_gmsh.gmsh_renderer import QGmshRenderer

    if len(design.components) == 0:
        raise ValueError("Design has 0 components. Add at least one qubit or CPW before exporting.")

    renderer = None
    temp_msh = None
    try:
        if gmsh.isInitialized():
            gmsh.finalize()
        gmsh.initialize(interruptible=False)

        renderer = QGmshRenderer(design=design, initiate=False)
        renderer.initiated = True
        renderer.options.mesh.max_size = str(max_size)
        renderer.options.mesh.min_size = str(min_size)
        renderer.options.mesh.num_threads = 4
        renderer.options.outer_face_groups = True
        renderer.options.junction_lines = True

        # Single-pass mesh: skip redundant mesh inside render_design
        renderer.render_design(mesh_geoms=False)
        renderer.add_mesh(dim=3)

        node_tags, _, _ = gmsh.model.mesh.getNodes()
        line_tags, _ = gmsh.model.mesh.getElementsByType(1)
        tri_tags, _ = gmsh.model.mesh.getElementsByType(2)
        tet_tags, _ = gmsh.model.mesh.getElementsByType(4)

        phys_groups: List[Dict[str, Any]] = []
        for dim, tag in gmsh.model.getPhysicalGroups():
            name = gmsh.model.getPhysicalName(dim, tag) or f"group_{dim}_{tag}"
            phys_groups.append({"name": name, "dimension": int(dim), "id": int(tag)})

        temp_msh = tempfile.mktemp(suffix=".msh")
        # Palace expects SI meters (alpha_metal geometry is in mm -> scale 1e-3)
        renderer.export_mesh(temp_msh, scaling_factor=1e-3)
        with open(temp_msh, "rb") as f:
            msh_bytes = f.read()
    finally:
        try:
            if renderer is not None:
                renderer.close()
            elif gmsh.isInitialized():
                gmsh.finalize()
        except Exception:
            pass
        if temp_msh and os.path.exists(temp_msh):
            try:
                os.remove(temp_msh)
            except Exception:
                pass

    # Map real Gmsh physical group IDs directly into AWS Palace config.json
    vol_groups = [g for g in phys_groups if g["dimension"] == 3]
    surf_groups = [g for g in phys_groups if g["dimension"] == 2]

    sub_ids = [g["id"] for g in vol_groups if any(k in g["name"].lower() for k in ("dielectric", "sub", "si", "layer_3"))]
    vac_ids = [g["id"] for g in vol_groups if g["id"] not in sub_ids]
    if not sub_ids and vol_groups:
        sub_ids = [vol_groups[0]["id"]]
        vac_ids = [g["id"] for g in vol_groups[1:]]

    pec_ids = [
        g["id"]
        for g in surf_groups
        if any(k in g["name"].lower() for k in ("ground", "pad", "metal", "outer_", "layer_1", "pin"))
    ]
    if not pec_ids and surf_groups:
        pec_ids = [g["id"] for g in surf_groups]

    domains_domains = []
    if vac_ids:
        domains_domains.append({
            "Attributes": vac_ids,
            "Permeability": 1.0,
            "Permittivity": 1.0,
        })
    if sub_ids:
        domains_domains.append({
            "Attributes": sub_ids,
            "Permeability": 1.0,
            "Permittivity": float(eps_r),
            "LossTan": 1.0e-6,
        })

    palace_config = {
        "Problem": {
            "Type": str(solver_type),
            "Verbose": 2,
            "Output": "postpro/chip_out",
        },
        "Model": {
            "Mesh": "chip.msh",
            "L0": 1.0,
            "Refinement": {},
        },
        "Domains": {
            "Materials": domains_domains,
            "Postprocessing": {
                "Energy": [
                    {
                        "Index": 1,
                        "Attributes": sub_ids if sub_ids else vac_ids,
                    }
                ]
            },
        },
        "Boundaries": {
            "PEC": {
                "Attributes": pec_ids,
            }
        },
        "Solver": {
            "Order": int(order),
            "Eigenmode": {
                "N": int(n_modes),
                "Tol": 1.0e-7,
                "Target": float(f_min_ghz),
                "Save": int(n_modes),
            },
            "Linear": {
                "Type": "AMS",
                "KSPType": "GMRES",
                "Tol": 1.0e-8,
                "MaxIts": 100,
            },
        },
    }

    mfem_config = {
        "format": "mfem_dfem_metadata_v1",
        "mesh_file": "chip.msh",
        "mesh_units": "meters",
        "nodes_count": int(len(node_tags)),
        "tetrahedra_count": int(len(tet_tags)),
        "triangles_count": int(len(tri_tags)),
        "lines_count": int(len(line_tags)),
        "material_attributes": {
            "vacuum": vac_ids,
            "substrate": sub_ids,
            "substrate_eps_r": float(eps_r),
        },
        "boundary_attributes": {
            "pec": pec_ids,
        },
        "recommended_backends": ["cpu", "/gpu/cuda", "/gpu/hip"],
        "notes": "Compatible with MFEM / libCEED / dFEM workflows consuming Gmsh v4 tetrahedral meshes.",
    }

    run_script = """#!/usr/bin/env bash
set -euo pipefail
echo "Running AWS Palace eigenmode simulation..."
mpirun -np "${PALACE_NP:-4}" palace config.json
echo "Done. Results written to postpro/chip_out/"
"""

    readme = (
        "Alpha Paradox — AWS Palace & MFEM Simulation Bundle\n"
        "===================================================\n"
        f"Components rendered: {len(design.components)}\n"
        f"Real Gmsh 3D mesh:   {len(node_tags)} nodes, {len(tet_tags)} tetrahedra, {len(phys_groups)} physical groups\n"
        f"Mesh units:          SI meters (scaled 1e-3 from mm)\n"
        f"Substrate eps_r:     {eps_r}\n\n"
        "How to run in WSL2 / Linux (with AWS Palace installed):\n"
        "  1. Unzip this bundle into a directory\n"
        "  2. chmod +x run_palace.sh\n"
        "  3. ./run_palace.sh\n\n"
        "Files:\n"
        "  - chip.msh         (real 3D Gmsh tetrahedral mesh)\n"
        "  - config.json      (AWS Palace config mapped to real physical group IDs)\n"
        "  - mfem_config.json (MFEM / libCEED / dFEM metadata config)\n"
        "  - run_palace.sh    (MPI launch script)\n"
    )

    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("chip.msh", msh_bytes)
        zf.writestr("config.json", json.dumps(palace_config, indent=2))
        zf.writestr("mfem_config.json", json.dumps(mfem_config, indent=2))
        zf.writestr("run_palace.sh", run_script)
        zf.writestr("README.txt", readme)

    zip_bytes = zip_buf.getvalue()
    return {
        "status": "success",
        "source": "gmsh_palace_bundle",
        "filename": "alpha_palace_mfem_bundle.zip",
        "files": ["chip.msh", "config.json", "mfem_config.json", "run_palace.sh", "README.txt"],
        "bundle_size_bytes": int(len(zip_bytes)),
        "msh_size_bytes": int(len(msh_bytes)),
        "data_b64": base64.b64encode(zip_bytes).decode("utf-8"),
        "mesh_statistics": {
            "components_rendered": len(design.components),
            "nodes_count": int(len(node_tags)),
            "lines_count": int(len(line_tags)),
            "triangles_count": int(len(tri_tags)),
            "tetrahedra_count": int(len(tet_tags)),
            "physical_groups": phys_groups,
        },
        "palace_config": palace_config,
        "mfem_config": mfem_config,
    }
