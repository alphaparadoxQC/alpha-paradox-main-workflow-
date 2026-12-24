"""Hybrid DVAE + Hardware-Graph GRBM (Discrete VAE + Graph Restricted Boltzmann Machine) FastAPI Router."""

from __future__ import annotations

import io
import math
import time
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from fastapi import APIRouter, HTTPException
from PIL import Image
from pydantic import BaseModel, Field

from ingest.artifact_store import ARTIFACT_STORE, _to_json_safe
from ingest.export_builder import rows_to_csv_bytes

router = APIRouter(prefix="/api/labs/phd/dvae-grbm", tags=["Hybrid DVAE + GRBM Image Generator"])


# ---------------------------------------------------------------------------
# Request schemas
# ---------------------------------------------------------------------------

class DvaeTrainRequest(BaseModel):
    artifact_id: Optional[str] = None
    preset: str = "digits_015"  # digits_015 | shapes
    topology: str = "pegasus"   # pegasus | heavy_hex | grid_2d | dense_rbm
    latent_dims: int = Field(default=32, ge=16, le=64)
    epochs: int = Field(default=12, ge=4, le=40)
    batch_size: int = Field(default=16, ge=4, le=64)
    beta_inv_temp: float = Field(default=1.4, ge=0.2, le=4.0)
    gamma_transverse: float = Field(default=0.75, ge=0.0, le=3.0)
    seed: int = 42


class DvaeGenerateRequest(BaseModel):
    model_id: str = "pretrained_pegasus_digits"
    n_generate: int = Field(default=8, ge=4, le=16)
    beta_inv_temp: float = Field(default=1.4, ge=0.2, le=4.0)
    gamma_transverse: float = Field(default=0.75, ge=0.0, le=3.0)
    gibbs_steps: int = Field(default=12, ge=4, le=40)
    seed: int = 123


# ---------------------------------------------------------------------------
# Synthetic 16x16 Digits Dataset + Hardware Coupling Topology Graph Builders
# ---------------------------------------------------------------------------

def _make_digit_16x16_dataset(seed: int = 42, count: int = 48) -> Tuple[np.ndarray, List[int]]:
    rng = np.random.default_rng(seed)
    imgs = []
    labels = []
    for idx in range(count):
        cls = idx % 3  # 0, 1, 5
        g = np.zeros((16, 16), dtype=np.float32)
        if cls == 0:  # Digit 0 ring
            for r in range(3, 13):
                for c in range(4, 12):
                    if r in (3, 4, 11, 12) or c in (4, 5, 10, 11):
                        g[r, c] = 0.92
        elif cls == 1:  # Digit 1 stroke
            g[2:14, 7:9] = 0.95
            g[3:5, 5:7] = 0.85
            g[12:14, 5:11] = 0.90
        else:  # Digit 5 (like D-Wave sample!)
            g[2:4, 4:12] = 0.95
            g[4:8, 4:6] = 0.95
            g[7:9, 4:11] = 0.95
            g[9:13, 10:12] = 0.95
            g[12:14, 4:11] = 0.95
        shift_r = int(rng.integers(-1, 2))
        shift_c = int(rng.integers(-1, 2))
        g = np.roll(np.roll(g, shift_r, axis=0), shift_c, axis=1)
        noisy = np.clip(g + rng.normal(0.0, 0.04, (16, 16)), 0.0, 1.0).astype(np.float32)
        imgs.append(noisy)
        labels.append(cls)
    return np.stack(imgs, axis=0), labels


def _build_topology_edges(n_latents: int, topology: str) -> Tuple[np.ndarray, List[Dict[str, Any]], List[Tuple[int, int]]]:
    """Construct adjacency mask & 2D coordinates for Pegasus, Heavy-Hex, 2D Grid, or Dense RBM."""
    mask = np.zeros((n_latents, n_latents), dtype=np.float32)
    nodes: List[Dict[str, Any]] = []
    cols = max(4, int(math.ceil(math.sqrt(n_latents))))
    for i in range(n_latents):
        r, c = divmod(i, cols)
        # Bipartite coloring (cyan=visible/even, orange=hidden/odd) mimicking D-Wave Pegasus clusters
        group = (r + c) % 2 if topology != "dense_rbm" else (0 if i < n_latents // 2 else 1)
        nodes.append({"id": i, "x": float(c), "y": float(r), "group": group})

    if topology == "dense_rbm":
        half = n_latents // 2
        for i in range(half):
            for j in range(half, n_latents):
                mask[i, j] = mask[j, i] = 1.0
    elif topology == "grid_2d":
        for i in range(n_latents):
            r, c = divmod(i, cols)
            for dr, dc in ((0, 1), (1, 0)):
                nr, nc = r + dr, c + dc
                j = nr * cols + nc
                if 0 <= nr < cols and 0 <= nc < cols and j < n_latents:
                    mask[i, j] = mask[j, i] = 1.0
    elif topology == "heavy_hex":
        for i in range(n_latents):
            r, c = divmod(i, cols)
            if c + 1 < cols and i + 1 < n_latents:
                mask[i, i + 1] = mask[i + 1, i] = 1.0
            if (r + c) % 2 == 0 and r + 1 < cols and (i + cols) < n_latents:
                mask[i, i + cols] = mask[i + cols, i] = 1.0
    else:  # pegasus: 4-qubit local K4 clusters + diagonal long couplers
        for i in range(n_latents):
            cell_base = (i // 4) * 4
            for k in range(cell_base, min(n_latents, cell_base + 4)):
                if k != i:
                    mask[i, k] = mask[k, i] = 1.0
            if i + 4 < n_latents:
                mask[i, i + 4] = mask[i + 4, i] = 1.0
            if i + cols < n_latents:
                mask[i, i + cols] = mask[i + cols, i] = 1.0

    edges = [(i, j) for i in range(n_latents) for j in range(i + 1, n_latents) if mask[i, j] > 0]
    return mask, nodes, edges


# ---------------------------------------------------------------------------
# PyTorch Discrete VAE (DVAE) + Graph Restricted Boltzmann Machine (GRBM)
# ---------------------------------------------------------------------------

class DiscreteVae(nn.Module):
    def __init__(self, img_dim: int = 256, latent_dim: int = 32) -> None:
        super().__init__()
        self.img_dim = img_dim
        self.latent_dim = latent_dim
        self.encoder = nn.Sequential(
            nn.Linear(img_dim, 96),
            nn.GELU(),
            nn.Linear(96, 64),
            nn.GELU(),
            nn.Linear(64, latent_dim),
        )
        self.decoder = nn.Sequential(
            nn.Linear(latent_dim, 64),
            nn.GELU(),
            nn.Linear(64, 96),
            nn.GELU(),
            nn.Linear(96, img_dim),
            nn.Sigmoid(),
        )

    def encode_logits(self, x: torch.Tensor) -> torch.Tensor:
        return self.encoder(x)

    def sample_spins_st(self, logits: torch.Tensor, temp: float = 0.7) -> Tuple[torch.Tensor, torch.Tensor]:
        """Relaxed Gumbel-Sigmoid + straight-through bipolar spins z in {-1, +1}."""
        probs = torch.sigmoid(logits / max(0.1, temp))
        u = torch.clamp(torch.rand_like(probs), 1e-5, 1.0 - 1e-5)
        gumbel = torch.log(u) - torch.log(1.0 - u)
        soft_b = torch.sigmoid((logits + gumbel) / max(0.1, temp))
        hard_b = (soft_b >= 0.5).float()
        bits = hard_b.detach() - soft_b.detach() + soft_b
        spins = 2.0 * bits - 1.0
        return spins, probs

    def decode(self, spins: torch.Tensor) -> torch.Tensor:
        return self.decoder(spins)


def _sample_grbm_spins(
    J: np.ndarray,
    h: np.ndarray,
    n_samples: int,
    beta: float = 1.4,
    gamma: float = 0.75,
    steps: int = 12,
    rng: Optional[np.random.Generator] = None,
) -> Tuple[np.ndarray, List[float]]:
    """Sample discrete spins {-1, +1}^L from Ising GRBM via annealed Gibbs + transverse tunneling."""
    rng = rng or np.random.default_rng(42)
    L = len(h)
    Z = rng.choice([-1.0, 1.0], size=(n_samples, L)).astype(np.float32)
    tunnel_prob = 0.08 * min(2.0, gamma)
    for st in range(steps):
        beta_sched = beta * (0.4 + 0.6 * (st + 1) / steps)
        order = rng.permutation(L)
        for q in order:
            field = (Z @ J[:, q]) + h[q]
            p_plus = 1.0 / (1.0 + np.exp(-np.clip(2.0 * beta_sched * field, -15.0, 15.0)))
            Z[:, q] = np.where(rng.random(n_samples) < p_plus, 1.0, -1.0)
        # Quantum transverse-field flip kicks early in schedule to escape local modes
        if tunnel_prob > 0 and st < steps - 2:
            flips = rng.random((n_samples, L)) < (tunnel_prob * (1.0 - st / steps))
            Z = np.where(flips, -Z, Z)
    energies = [-float(0.5 * (z @ J @ z) + np.dot(h, z)) for z in Z]
    return Z, energies


def _build_image_grid_png(images: List[np.ndarray], cols: int = 4, scale: int = 6) -> bytes:
    if not images:
        return b""
    h, w = images[0].shape
    rows = int(math.ceil(len(images) / cols))
    canvas = np.zeros((rows * (h + 2), cols * (w + 2)), dtype=np.uint8)
    for idx, im in enumerate(images):
        r, c = divmod(idx, cols)
        y0, x0 = r * (h + 2) + 1, c * (w + 2) + 1
        canvas[y0 : y0 + h, x0 : x0 + w] = np.clip(im * 255.0, 0, 255).astype(np.uint8)
    pil_im = Image.fromarray(canvas, mode="L").resize((canvas.shape[1] * scale, canvas.shape[0] * scale), Image.Resampling.NEAREST)
    out = io.BytesIO()
    pil_im.save(out, format="PNG")
    return out.getvalue()


def _train_dvae_grbm_pipeline(req: DvaeTrainRequest) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    t0 = time.perf_counter()
    torch.manual_seed(req.seed)
    rng = np.random.default_rng(req.seed)

    # Load user vision artifact OR digits preset
    if req.artifact_id:
        art = ARTIFACT_STORE.get_artifact(req.artifact_id)
        if art is None or art.get("modality") != "vision":
            raise HTTPException(status_code=404, detail="Uploaded vision artifact not found.")
        raw_imgs = np.asarray(art["images_gray"][:64], dtype=np.float32)
        # Normalize resolution to 16x16 for fast interactive PyTorch + GRBM training
        resized = []
        for im in raw_imgs:
            pil = Image.fromarray(np.clip(im * 255, 0, 255).astype(np.uint8)).resize((16, 16), Image.Resampling.BILINEAR)
            resized.append(np.asarray(pil, dtype=np.float32) / 255.0)
        imgs = np.stack(resized, axis=0)
        labels = list(art.get("labels", [0] * len(imgs)))[: len(imgs)]
    else:
        imgs, labels = _make_digit_16x16_dataset(seed=req.seed, count=48)

    N, H, W = imgs.shape
    X_flat = torch.tensor(imgs.reshape(N, H * W), dtype=torch.float32)
    L = req.latent_dims
    mask_np, graph_nodes, graph_edges = _build_topology_edges(L, req.topology)

    model = DiscreteVae(img_dim=H * W, latent_dim=L)
    opt = torch.optim.Adam(model.parameters(), lr=0.015)

    # GRBM Ising prior parameters J (masked by hardware topology) and biases h
    J = np.zeros((L, L), dtype=np.float32)
    h = np.zeros(L, dtype=np.float32)

    loss_history = []
    for ep in range(1, req.epochs + 1):
        perm = rng.permutation(N)
        ep_nll = []
        ep_kl = []
        ep_mmd = []
        for start in range(0, N, req.batch_size):
            b_idx = perm[start : start + req.batch_size]
            xb = X_flat[b_idx]
            logits = model.encode_logits(xb)
            spins, probs = model.sample_spins_st(logits)
            recon = model.decode(spins)

            # 1. NLL / BCE reconstruction loss
            nll = F.binary_cross_entropy(torch.clamp(recon, 1e-5, 1.0 - 1e-5), torch.clamp(xb, 0.0, 1.0))

            # 2. Sample GRBM prior spins z_prior ~ exp(-beta E(z))
            z_prior_np, _ = _sample_grbm_spins(
                J, h, n_samples=max(12, len(b_idx)), beta=req.beta_inv_temp, gamma=req.gamma_transverse, steps=8, rng=rng
            )
            z_prior_t = torch.tensor(z_prior_np, dtype=torch.float32)

            # 3. KL proxy vs prior marginals + Gaussian MMD^2 in spin space
            prior_probs = torch.clamp(0.5 * (z_prior_t.mean(dim=0) + 1.0), 0.05, 0.95)
            kl = torch.mean(
                probs * torch.log(torch.clamp(probs, 1e-5, 1.0) / prior_probs)
                + (1.0 - probs) * torch.log(torch.clamp(1.0 - probs, 1e-5, 1.0) / (1.0 - prior_probs))
            )
            diff_qq = spins.unsqueeze(1) - spins.unsqueeze(0)
            diff_pp = z_prior_t.unsqueeze(1) - z_prior_t.unsqueeze(0)
            diff_qp = spins.unsqueeze(1) - z_prior_t.unsqueeze(0)
            bw = max(4.0, float(L) / 2.0)
            mmd2 = (
                torch.exp(-(diff_qq ** 2).sum(-1) / bw).mean()
                + torch.exp(-(diff_pp ** 2).sum(-1) / bw).mean()
                - 2.0 * torch.exp(-(diff_qp ** 2).sum(-1) / bw).mean()
            )

            total_loss = nll + 0.12 * kl + 0.20 * torch.clamp(mmd2, min=0.0)
            opt.zero_grad()
            total_loss.backward()
            opt.step()

            # Moment-matching Contrastive Divergence update on GRBM Ising parameters (J, h)
            with torch.no_grad():
                z_data = spins.detach().numpy()
                data_corr = (z_data.T @ z_data) / len(z_data)
                model_corr = (z_prior_np.T @ z_prior_np) / len(z_prior_np)
                J = np.clip(J + 0.06 * (data_corr - model_corr) * mask_np, -1.8, 1.8)
                h = np.clip(h + 0.06 * (z_data.mean(axis=0) - z_prior_np.mean(axis=0)), -1.8, 1.8)

            ep_nll.append(float(nll.item()))
            ep_kl.append(float(kl.item()))
            ep_mmd.append(max(0.0, float(mmd2.item())))

        loss_history.append({
            "epoch": ep,
            "nll_loss": round(float(np.mean(ep_nll)), 4),
            "kl_div": round(float(np.mean(ep_kl)), 4),
            "mmd2": round(float(np.mean(ep_mmd)), 4),
        })

    # Inspect sample #0 pipeline: input -> encoder hidden patch strips -> discrete spins -> decoder strips -> recon
    model.eval()
    with torch.no_grad():
        x0 = X_flat[0:1]
        h1_enc = torch.relu(model.encoder[0](x0)).numpy().reshape(8, 12)
        logits0 = model.encode_logits(x0)
        z0, _ = model.sample_spins_st(logits0, temp=0.3)
        dec_h = torch.relu(model.decoder[0](z0)).numpy().reshape(8, 8)
        recon0 = model.decode(z0).numpy().reshape(16, 16)

        # Sample brand-new generated images purely from GRBM prior!
        gen_spins, gen_energies = _sample_grbm_spins(
            J, h, n_samples=8, beta=req.beta_inv_temp, gamma=req.gamma_transverse, steps=16, rng=rng
        )
        gen_imgs = model.decode(torch.tensor(gen_spins, dtype=torch.float32)).numpy().reshape(-1, 16, 16)

    # Save weights to bytes cleanly
    pt_buf = io.BytesIO()
    torch.save({
        "encoder_decoder": model.state_dict(),
        "J": torch.tensor(J),
        "h": torch.tensor(h),
        "topology": req.topology,
        "latent_dims": L,
    }, pt_buf)

    grid_png = _build_image_grid_png([gen_imgs[i] for i in range(len(gen_imgs))], cols=4, scale=6)
    spin_rows = [[i, round(gen_energies[i], 4)] + [int(v) for v in gen_spins[i].tolist()] for i in range(len(gen_spins))]
    loss_csv = rows_to_csv_bytes(["epoch", "nll_loss", "kl_div", "mmd2"], [[r["epoch"], r["nll_loss"], r["kl_div"], r["mmd2"]] for r in loss_history])

    exports = {
        "generated_grid.png": {"bytes": grid_png, "media_type": "image/png", "filename": "dvae_grbm_generated.png"},
        "latent_spins.csv": {"bytes": rows_to_csv_bytes(["sample_id", "ising_energy"] + [f"z_{q}" for q in range(L)], spin_rows), "media_type": "text/csv", "filename": "grbm_latent_spins.csv"},
        "loss_history.csv": {"bytes": loss_csv, "media_type": "text/csv", "filename": "dvae_grbm_losses.csv"},
        "model_weights.pt": {"bytes": pt_buf.getvalue(), "media_type": "application/octet-stream", "filename": "dvae_grbm_checkpoint.pt"},
    }

    payload = {
        "backend": "pytorch_dvae_&_graph_rbm",
        "model_name": f"GRBM_{req.topology}_{L}L_{req.epochs}ep",
        "topology": req.topology,
        "latent_dims": L,
        "epochs": req.epochs,
        "batch_size": req.batch_size,
        "final_nll": loss_history[-1]["nll_loss"],
        "final_kl": loss_history[-1]["kl_div"],
        "final_mmd2": loss_history[-1]["mmd2"],
        "pipeline_preview": {
            "input_image": np.round(imgs[0], 4).tolist(),
            "encoder_map": np.round(h1_enc / max(1e-5, float(np.max(h1_enc))), 4).tolist(),
            "latent_spins": [int(v) for v in z0.numpy().ravel().tolist()],
            "decoder_map": np.round(dec_h / max(1e-5, float(np.max(dec_h))), 4).tolist(),
            "reconstructed_image": np.round(recon0, 4).tolist(),
        },
        "graph": {
            "nodes": graph_nodes,
            "edges": graph_edges[:240],
        },
        "generated_images": [
            {
                "id": i,
                "energy": round(float(gen_energies[i]), 3),
                "spins_preview": [int(v) for v in gen_spins[i][:12].tolist()],
                "image": np.round(gen_imgs[i], 4).tolist(),
            }
            for i in range(len(gen_imgs))
        ],
        "loss_history": loss_history,
        "available_exports": list(exports.keys()) + ["reproduce_script.py", "reproducibility_report.json"],
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }

    extra_state = {
        "exports": exports,
        "config": {"n_qubits": min(12, L), "topology": req.topology, "latent_dims": L},
        "dvae_state": {
            "model": model,
            "J": J,
            "h": h,
            "topology": req.topology,
            "latent_dims": L,
            "graph_nodes": graph_nodes,
            "graph_edges": graph_edges,
            "sample_input": imgs[0],
        },
    }
    return payload, extra_state


def _ensure_pretrained_model() -> Dict[str, Any]:
    existing = ARTIFACT_STORE.get_run("pretrained_pegasus_digits")
    if existing is not None:
        return existing
    payload, extra = _train_dvae_grbm_pipeline(DvaeTrainRequest(topology="pegasus", latent_dims=32, epochs=10, seed=42))
    # Store under fixed lookup key inside ARTIFACT_STORE._runs
    record = {
        "run_id": "pretrained_pegasus_digits",
        "topic": "phd.dvae_grbm",
        "created_at": time.time(),
        "result": payload,
        "extra": extra,
    }
    with ARTIFACT_STORE._lock:
        ARTIFACT_STORE._runs["pretrained_pegasus_digits"] = record
    return record


@router.post("/train")
async def train_dvae_grbm(req: DvaeTrainRequest):
    payload, extra = _train_dvae_grbm_pipeline(req)
    run_id = ARTIFACT_STORE.put_run("phd.dvae_grbm", payload, extra=extra)
    payload["run_id"] = run_id
    payload["model_id"] = run_id
    return _to_json_safe(payload)


@router.post("/generate")
async def generate_from_dvae_grbm(req: DvaeGenerateRequest):
    t0 = time.perf_counter()
    rec = _ensure_pretrained_model() if req.model_id == "pretrained_pegasus_digits" else ARTIFACT_STORE.get_run(req.model_id)
    if rec is None:
        rec = _ensure_pretrained_model()

    state = rec.get("extra", {}).get("dvae_state")
    if not state:
        raise HTTPException(status_code=400, detail="Selected model checkpoint lacks DVAE weights.")

    model: DiscreteVae = state["model"]
    J: np.ndarray = state["J"]
    h: np.ndarray = state["h"]
    L: int = state["latent_dims"]
    rng = np.random.default_rng(req.seed)

    gen_spins, gen_energies = _sample_grbm_spins(
        J, h, n_samples=req.n_generate, beta=req.beta_inv_temp, gamma=req.gamma_transverse, steps=req.gibbs_steps, rng=rng
    )
    model.eval()
    with torch.no_grad():
        z_t = torch.tensor(gen_spins, dtype=torch.float32)
        gen_imgs = model.decode(z_t).numpy().reshape(-1, 16, 16)
        dec_h = torch.relu(model.decoder[0](z_t[0:1])).numpy().reshape(8, 8)
        sample_in = state["sample_input"]
        h1_enc = torch.relu(model.encoder[0](torch.tensor(sample_in.reshape(1, -1)))).numpy().reshape(8, 12)

    grid_png = _build_image_grid_png([gen_imgs[i] for i in range(len(gen_imgs))], cols=4, scale=6)
    spin_rows = [[i, round(gen_energies[i], 4)] + [int(v) for v in gen_spins[i].tolist()] for i in range(len(gen_spins))]

    exports = {
        "generated_grid.png": {"bytes": grid_png, "media_type": "image/png", "filename": "dvae_grbm_generated.png"},
        "latent_spins.csv": {"bytes": rows_to_csv_bytes(["sample_id", "ising_energy"] + [f"z_{q}" for q in range(L)], spin_rows), "media_type": "text/csv", "filename": "grbm_latent_spins.csv"},
    }

    base_res = rec["result"]
    payload = {
        **base_res,
        "backend": "pytorch_dvae_&_grbm_prior_sampler",
        "model_id": rec["run_id"],
        "pipeline_preview": {
            "input_image": np.round(sample_in, 4).tolist(),
            "encoder_map": np.round(h1_enc / max(1e-5, float(np.max(h1_enc))), 4).tolist(),
            "latent_spins": [int(v) for v in gen_spins[0].tolist()],
            "decoder_map": np.round(dec_h / max(1e-5, float(np.max(dec_h))), 4).tolist(),
            "reconstructed_image": np.round(gen_imgs[0], 4).tolist(),
        },
        "generated_images": [
            {
                "id": i,
                "energy": round(float(gen_energies[i]), 3),
                "spins_preview": [int(v) for v in gen_spins[i][:12].tolist()],
                "image": np.round(gen_imgs[i], 4).tolist(),
            }
            for i in range(len(gen_imgs))
        ],
        "available_exports": ["generated_grid.png", "latent_spins.csv", "reproduce_script.py", "reproducibility_report.json"],
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
    new_run_id = ARTIFACT_STORE.put_run("phd.dvae_grbm", payload, extra={"exports": exports, "config": {"n_qubits": min(12, L)}})
    payload["run_id"] = new_run_id
    return _to_json_safe(payload)
