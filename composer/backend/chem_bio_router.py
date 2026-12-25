"""FastAPI router for Phase 1 Quantum Chemistry, Pharma & Bio-Simulation Lab."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from chem_bio_phase1 import (
    CHEM_BIO_PRESETS,
    run_admet_anomaly_lab,
    run_nmr_jcoupling_lab,
    run_qsar_screen_lab,
    run_reaction_barrier_lab,
)
from chem_bio_phase2 import (
    run_bioprocess_qaoa_lab,
    run_protein_folding_lab,
    run_qmmm_docking_lab,
)
from chem_bio_phase3 import (
    run_amr_mutation_lab,
    run_epitope_rank_lab,
    run_multi_omics_lab,
    run_phylo_motif_lab,
)
from chem_bio_phase4 import (
    run_enzyme_tunneling_lab,
    run_exciton_lindblad_lab,
    run_fba_knockout_lab,
    run_lattice_explorer_lab,
    run_organometallics_st_lab,
)
from chem_pennylane_new import (
    run_diff_geo_opt_lab,
    run_qpe_resource_estimator_lab,
    run_vibronic_dynamics_lab,
    run_xas_rixs_lab,
)
def _load_surfaces_module():
    try:
        import chem_bio_surfaces
        return chem_bio_surfaces
    except ImportError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"PySCF surfaces backend unavailable ({exc}). Install pyscf to run live SCF/cube/Hessian/BFGS calculations.",
        ) from exc

router = APIRouter(prefix="/api/chem-bio", tags=["Chem-Bio Phase 1"])


class ReactionBarrierRequest(BaseModel):
    molecule: str = Field(default="H2")
    catalyst_reduction_pct: float = Field(default=0.0, ge=0.0, le=80.0)
    temp_min_k: float = Field(default=250.0, ge=150.0, le=1000.0)
    temp_max_k: float = Field(default=850.0, ge=250.0, le=2000.0)
    a_factor: float = Field(default=1e13, gt=0.0)


class NmrJCouplingRequest(BaseModel):
    preset: str = Field(default="AB")
    delta_nu_scale: float = Field(default=1.0, ge=0.1, le=5.0)
    j_scale: float = Field(default=1.0, ge=0.1, le=4.0)
    linewidth_hz: float = Field(default=1.2, ge=0.3, le=5.0)


class QsarScreenRequest(BaseModel):
    custom_smiles_text: Optional[str] = Field(default=None)
    test_size: float = Field(default=0.30, ge=0.2, le=0.45)
    seed: int = Field(default=42)
    zz_reps: int = Field(default=2, ge=1, le=3)
    c_reg: float = Field(default=1.5, gt=0.05, le=20.0)
    decision_threshold: float = Field(default=0.0, ge=-2.0, le=2.0)


class AdmetAnomalyRequest(BaseModel):
    custom_smiles_text: Optional[str] = Field(default=None)
    seed: int = Field(default=42)
    threshold_pct: float = Field(default=85.0, ge=10.0, le=95.0)


class QmmmDockingRequest(BaseModel):
    pocket_preset: str = Field(default="serine_protease")
    custom_pdb_text: Optional[str] = Field(default=None)
    custom_ligand_text: Optional[str] = Field(default=None)
    custom_ligand_filename: str = Field(default="uploaded_ligand.xyz")
    dielectric: float = Field(default=4.0, ge=1.0, le=20.0)
    qm_weight: float = Field(default=1.0, ge=0.0, le=3.0)


class ProteinFoldingRequest(BaseModel):
    sequence: str = Field(default="HPPHPH")
    model: str = Field(default="HP")
    p_layers: int = Field(default=2, ge=1, le=3)
    max_iter: int = Field(default=55, ge=20, le=120)
    overlap_penalty: float = Field(default=4.0, ge=1.0, le=10.0)
    seed: int = Field(default=42)


class BioprocessQaoaRequest(BaseModel):
    preset: str = Field(default="ecoli_protein")
    cost_penalty: float = Field(default=1.0, ge=0.0, le=5.0)
    p_layers: int = Field(default=2, ge=1, le=3)
    max_iter: int = Field(default=60, ge=20, le=120)
    seed: int = Field(default=42)


class AmrMutationRequest(BaseModel):
    preset: str = Field(default="beta_lactamase_g238s")
    custom_wt_pdb: Optional[str] = Field(default=None)
    custom_mut_pdb: Optional[str] = Field(default=None)
    seed: int = Field(default=42)
    dielectric: float = Field(default=4.0, ge=1.0, le=20.0)


class PhyloMotifRequest(BaseModel):
    fasta_text: Optional[str] = Field(default=None)
    motif_k: int = Field(default=4, ge=3, le=6)
    p_layers: int = Field(default=2, ge=1, le=3)
    seed: int = Field(default=42)


class MultiOmicsRequest(BaseModel):
    custom_csv_text: Optional[str] = Field(default=None)
    seed: int = Field(default=42)
    k_genes: int = Field(default=4, ge=2, le=4)


class EpitopeRankRequest(BaseModel):
    custom_input_text: Optional[str] = Field(default=None)
    seed: int = Field(default=42)


class OrganometallicsRequest(BaseModel):
    preset: str = Field(default="carbenes_ch2")
    ligand_field_ev: float = Field(default=1.2, ge=0.1, le=4.0)
    hund_j_ev: float = Field(default=1.5, ge=0.2, le=3.5)
    custom_fcidump_text: Optional[str] = Field(default=None)


class LatticeExplorerRequest(BaseModel):
    model: str = Field(default="fermi_hubbard")
    param_max: float = Field(default=8.0, ge=1.5, le=12.0)


class EnzymeTunnelingRequest(BaseModel):
    barrier_kcal: float = Field(default=12.0, ge=3.0, le=30.0)
    width_a: float = Field(default=0.65, ge=0.3, le=1.5)
    temp_k: float = Field(default=300.0, ge=150.0, le=600.0)


class FbaKnockoutRequest(BaseModel):
    ko_penalty: float = Field(default=0.25, ge=0.0, le=2.0)
    min_biomass: float = Field(default=2.0, ge=0.5, le=4.5)
    p_layers: int = Field(default=2, ge=1, le=3)
    seed: int = Field(default=42)


class ExcitonLindbladRequest(BaseModel):
    dephasing_rate: float = Field(default=2.0, ge=0.0, le=40.0)
    sink_rate: float = Field(default=1.0, ge=0.1, le=5.0)
    t_max_ps: float = Field(default=3.0, ge=0.5, le=6.0)


class VibronicDynamicsRequest(BaseModel):
    omega_cm1: float = Field(default=1200.0, ge=400.0, le=2600.0)
    displacement_d: float = Field(default=1.4, ge=0.2, le=2.6)
    vibronic_coupling: float = Field(default=0.25, ge=0.0, le=0.8)
    n_fock: int = Field(default=8, ge=6, le=10)
    t_max_fs: float = Field(default=60.0, ge=15.0, le=120.0)


class XasRixsRequest(BaseModel):
    preset: str = Field(default="li_excess_o_kedge")
    broadening_ev: float = Field(default=0.65, ge=0.2, le=2.5)
    oxidation_shift_ev: float = Field(default=0.0, ge=-2.5, le=2.5)


class QpeResourceEstimatorRequest(BaseModel):
    preset: str = Field(default="femoco")
    precision_mha: float = Field(default=1.6, ge=0.1, le=10.0)
    n_batches: int = Field(default=8, ge=1, le=64)
    sel_swap_width: int = Field(default=8, ge=1, le=32)
    evolution_time: float = Field(default=5.0, ge=0.5, le=50.0)


class DiffGeoOptRequest(BaseModel):
    molecule: str = Field(default="H2")
    initial_bond_a: float = Field(default=1.45, ge=0.45, le=2.2)
    learning_rate: float = Field(default=0.25, ge=0.05, le=0.6)
    max_steps: int = Field(default=24, ge=6, le=35)


class OrbitalsRequest(BaseModel):
    atoms_xyz: Optional[object] = Field(default=None)
    preset: Optional[str] = Field(default="H2O")
    basis: str = Field(default="sto3g")
    charge: Optional[int] = Field(default=None)
    spin: Optional[int] = Field(default=None)
    method: str = Field(default="RHF")


class SurfaceCubeRequest(BaseModel):
    atoms_xyz: Optional[object] = Field(default=None)
    preset: Optional[str] = Field(default="H2O")
    basis: str = Field(default="sto3g")
    charge: Optional[int] = Field(default=None)
    spin: Optional[int] = Field(default=None)
    surface_type: str = Field(default="mo")
    mo_index: Optional[int] = Field(default=None)
    spin_channel: str = Field(default="alpha")
    resolution: str = Field(default="low")


class FrequenciesRequest(BaseModel):
    atoms_xyz: Optional[object] = Field(default=None)
    preset: Optional[str] = Field(default="H2O")
    basis: str = Field(default="sto3g")
    charge: Optional[int] = Field(default=None)
    spin: Optional[int] = Field(default=None)
    peak_width: float = Field(default=40.0, ge=5.0, le=200.0)
    scale_factor: float = Field(default=1.0, ge=0.8, le=1.15)


class RelaxGeometryRequest(BaseModel):
    atoms_xyz: Optional[object] = Field(default=None)
    preset: Optional[str] = Field(default="H2O")
    basis: str = Field(default="sto3g")
    charge: Optional[int] = Field(default=None)
    spin: Optional[int] = Field(default=None)
    max_steps: int = Field(default=15, ge=2, le=40)


@router.get("/presets")
async def get_chem_bio_presets():
    return {
        "source": CHEM_BIO_PRESETS["source"],
        "qiskit_nature_version": CHEM_BIO_PRESETS["qiskit_nature_version"],
        "molecules": list(CHEM_BIO_PRESETS["molecules"].keys()),
        "lattice_models": list(CHEM_BIO_PRESETS["lattice_models"].keys()),
    }


@router.post("/reaction-barrier")
async def post_reaction_barrier(req: ReactionBarrierRequest):
    try:
        return run_reaction_barrier_lab(
            molecule=req.molecule,
            catalyst_reduction_pct=req.catalyst_reduction_pct,
            temp_min_k=req.temp_min_k,
            temp_max_k=req.temp_max_k,
            a_factor=req.a_factor,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/nmr-jcoupling")
async def post_nmr_jcoupling(req: NmrJCouplingRequest):
    try:
        return run_nmr_jcoupling_lab(
            preset=req.preset,
            delta_nu_scale=req.delta_nu_scale,
            j_scale=req.j_scale,
            linewidth_hz=req.linewidth_hz,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/qsar-screen")
async def post_qsar_screen(req: QsarScreenRequest):
    try:
        return run_qsar_screen_lab(
            custom_smiles_text=req.custom_smiles_text,
            test_size=req.test_size,
            seed=req.seed,
            zz_reps=req.zz_reps,
            c_reg=req.c_reg,
            decision_threshold=req.decision_threshold,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/admet-anomaly")
async def post_admet_anomaly(req: AdmetAnomalyRequest):
    try:
        return run_admet_anomaly_lab(
            custom_smiles_text=req.custom_smiles_text,
            seed=req.seed,
            threshold_pct=req.threshold_pct,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/qmmm-docking")
async def post_qmmm_docking(req: QmmmDockingRequest):
    try:
        return run_qmmm_docking_lab(
            pocket_preset=req.pocket_preset,
            custom_pdb_text=req.custom_pdb_text,
            custom_ligand_text=req.custom_ligand_text,
            custom_ligand_filename=req.custom_ligand_filename,
            dielectric=req.dielectric,
            qm_weight=req.qm_weight,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/protein-folding")
async def post_protein_folding(req: ProteinFoldingRequest):
    try:
        return run_protein_folding_lab(
            sequence=req.sequence,
            model=req.model,
            p_layers=req.p_layers,
            max_iter=req.max_iter,
            overlap_penalty=req.overlap_penalty,
            seed=req.seed,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/bioprocess-qaoa")
async def post_bioprocess_qaoa(req: BioprocessQaoaRequest):
    try:
        return run_bioprocess_qaoa_lab(
            preset=req.preset,
            cost_penalty=req.cost_penalty,
            p_layers=req.p_layers,
            max_iter=req.max_iter,
            seed=req.seed,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/amr-mutation")
async def post_amr_mutation(req: AmrMutationRequest):
    try:
        return run_amr_mutation_lab(
            preset=req.preset,
            custom_wt_pdb=req.custom_wt_pdb,
            custom_mut_pdb=req.custom_mut_pdb,
            seed=req.seed,
            dielectric=req.dielectric,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/phylo-motif")
async def post_phylo_motif(req: PhyloMotifRequest):
    try:
        return run_phylo_motif_lab(
            fasta_text=req.fasta_text,
            motif_k=req.motif_k,
            p_layers=req.p_layers,
            seed=req.seed,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/multi-omics")
async def post_multi_omics(req: MultiOmicsRequest):
    try:
        return run_multi_omics_lab(
            custom_csv_text=req.custom_csv_text,
            seed=req.seed,
            k_genes=req.k_genes,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/epitope-rank")
async def post_epitope_rank(req: EpitopeRankRequest):
    try:
        return run_epitope_rank_lab(
            custom_input_text=req.custom_input_text,
            seed=req.seed,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/organometallics-st")
async def post_organometallics_st(req: OrganometallicsRequest):
    try:
        return run_organometallics_st_lab(
            preset=req.preset,
            ligand_field_ev=req.ligand_field_ev,
            hund_j_ev=req.hund_j_ev,
            custom_fcidump_text=req.custom_fcidump_text,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/lattice-explorer")
async def post_lattice_explorer(req: LatticeExplorerRequest):
    try:
        return run_lattice_explorer_lab(
            model=req.model,
            param_max=req.param_max,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/enzyme-tunneling")
async def post_enzyme_tunneling(req: EnzymeTunnelingRequest):
    try:
        return run_enzyme_tunneling_lab(
            barrier_kcal=req.barrier_kcal,
            width_a=req.width_a,
            temp_k=req.temp_k,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/fba-knockout")
async def post_fba_knockout(req: FbaKnockoutRequest):
    try:
        return run_fba_knockout_lab(
            ko_penalty=req.ko_penalty,
            min_biomass=req.min_biomass,
            p_layers=req.p_layers,
            seed=req.seed,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/exciton-lindblad")
async def post_exciton_lindblad(req: ExcitonLindbladRequest):
    try:
        return run_exciton_lindblad_lab(
            dephasing_rate=req.dephasing_rate,
            sink_rate=req.sink_rate,
            t_max_ps=req.t_max_ps,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/vibronic-dynamics")
async def post_vibronic_dynamics(req: VibronicDynamicsRequest):
    try:
        return run_vibronic_dynamics_lab(
            omega_cm1=req.omega_cm1,
            displacement_d=req.displacement_d,
            vibronic_coupling=req.vibronic_coupling,
            n_fock=req.n_fock,
            t_max_fs=req.t_max_fs,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/xas-rixs")
async def post_xas_rixs(req: XasRixsRequest):
    try:
        return run_xas_rixs_lab(
            preset=req.preset,
            broadening_ev=req.broadening_ev,
            oxidation_shift_ev=req.oxidation_shift_ev,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/qpe-resource-estimator")
async def post_qpe_resource_estimator(req: QpeResourceEstimatorRequest):
    try:
        return run_qpe_resource_estimator_lab(
            preset=req.preset,
            precision_mha=req.precision_mha,
            n_batches=req.n_batches,
            sel_swap_width=req.sel_swap_width,
            evolution_time=req.evolution_time,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/diff-geo-opt")
async def post_diff_geo_opt(req: DiffGeoOptRequest):
    try:
        return run_diff_geo_opt_lab(
            molecule=req.molecule,
            initial_bond_a=req.initial_bond_a,
            learning_rate=req.learning_rate,
            max_steps=req.max_steps,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/orbitals")
def post_orbitals(req: OrbitalsRequest):
    surf = _load_surfaces_module()
    try:
        return surf.compute_orbitals(
            atoms_xyz=req.atoms_xyz,
            preset=req.preset,
            basis=req.basis,
            charge=req.charge,
            spin=req.spin,
            method=req.method,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/surface-cube")
def post_surface_cube(req: SurfaceCubeRequest):
    surf = _load_surfaces_module()
    try:
        return surf.compute_surface_cube(
            atoms_xyz=req.atoms_xyz,
            preset=req.preset,
            basis=req.basis,
            charge=req.charge,
            spin=req.spin,
            surface_type=req.surface_type,
            mo_index=req.mo_index,
            spin_channel=req.spin_channel,
            resolution=req.resolution,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/frequencies")
def post_frequencies(req: FrequenciesRequest):
    surf = _load_surfaces_module()
    try:
        return surf.compute_frequencies(
            atoms_xyz=req.atoms_xyz,
            preset=req.preset,
            basis=req.basis,
            charge=req.charge,
            spin=req.spin,
            peak_width=req.peak_width,
            scale_factor=req.scale_factor,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/relax-geometry")
def post_relax_geometry(req: RelaxGeometryRequest):
    surf = _load_surfaces_module()
    try:
        return surf.compute_relax_geometry(
            atoms_xyz=req.atoms_xyz,
            preset=req.preset,
            basis=req.basis,
            charge=req.charge,
            spin=req.spin,
            max_steps=req.max_steps,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
