"""Comprehensive FastAPI TestClient verification across multi-format ingestion & all 26 BTech/MTech/PhD labs."""

import io
import json
import os
import sys

import numpy as np
import openpyxl
import pandas as pd
import stim
from fastapi.testclient import TestClient
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from main import app

client = TestClient(app)


def _make_png_bytes(val: int = 180) -> bytes:
    im = Image.new("L", (16, 16), color=val)
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    return buf.getvalue()


def test_capabilities_and_formats():
    r = client.get("/api/ingest/capabilities")
    assert r.status_code == 200
    pkgs = r.json()["packages"]
    for req in ("openpyxl", "pyarrow", "stim", "ripser", "pgmpy", "pyscf", "pennylane"):
        assert pkgs[req] is True, f"Missing expected package: {req}"

    # 1. XLSX upload + leakage-free prepare + BTech QSVM + Unseen Probe + CSV Export
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["f0", "f1", "f2", "f3", "f4", "target"])
    rng = np.random.default_rng(7)
    for i in range(44):
        c = i % 2
        row = (rng.normal(c * 2.0, 0.5, size=5)).round(4).tolist() + [c]
        ws.append(row)
    xbuf = io.BytesIO()
    wb.save(xbuf)
    resp = client.post(
        "/api/ingest/inspect",
        files=[("files", ("custom_med.xlsx", xbuf.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))],
    )
    assert resp.status_code == 200, resp.text
    raw_id = resp.json()["artifact_id"]

    prep = client.post("/api/ingest/prepare", json={"artifact_id": raw_id, "n_qubits": 4, "reduction": "pca"}).json()
    prep_id = prep["prepared_id"]
    assert prep["meta"]["leakage_free"] is True

    qsvm = client.post("/api/labs/btech/qsvm", json={"artifact_id": prep_id, "n_qubits": 4})
    assert qsvm.status_code == 200, qsvm.text
    qdata = qsvm.json()
    assert "confusion_matrix" in qdata["classification_report"]
    assert "rbf_svm" in qdata["classical_baseline"]

    probe = client.post("/api/labs/predict", json={"run_id": qdata["run_id"], "sample": [1.8, 1.9, 2.1, 1.7, 2.0]})
    assert probe.status_code == 200, probe.text
    assert "predicted_label" in probe.json()

    exp_csv = client.get(f"/api/runs/{qdata['run_id']}/export?kind=predictions.csv")
    assert exp_csv.status_code == 200 and b"pred_y" in exp_csv.content

    # 2. Parquet upload -> BTech Clustering & Q-SMOTE + balanced_qsmote.csv export
    df = pd.DataFrame({
        "a": rng.normal(size=40),
        "b": rng.normal(size=40),
        "c": rng.normal(size=40),
        "label": [0] * 32 + [1] * 8,
    })
    pbuf = io.BytesIO()
    df.to_parquet(pbuf, index=False)
    r_parq = client.post("/api/ingest/inspect", files=[("files", ("imbal.parquet", pbuf.getvalue(), "application/octet-stream"))])
    assert r_parq.status_code == 200, r_parq.text
    cl = client.post("/api/labs/btech/clustering-smote", json={"artifact_id": r_parq.json()["artifact_id"], "k_clusters": 2})
    assert cl.status_code == 200, cl.text
    assert len(cl.json()["centroids"]) == 2
    sm_exp = client.get(f"/api/runs/{cl.json()['run_id']}/export?kind=balanced_qsmote.csv")
    assert sm_exp.status_code == 200 and b"is_synthetic" in sm_exp.content


def test_btech_remaining_tracks():
    # k-NN & Grover
    r2 = client.post("/api/labs/btech/knn-grover", json={"n_qubits": 4})
    assert r2.status_code == 200 and len(r2.json()["grover_histogram"]) == 16

    # Combinatorial + Feature Selection + Anomaly
    r4 = client.post("/api/labs/btech/combinatorial", json={"p_layers": 2})
    assert r4.status_code == 200 and "qubo_matrix" in r4.json()

    r5 = client.post("/api/labs/btech/feature-selection", json={"k_select": 4})
    assert r5.status_code == 200 and len(r5.json()["selected_features"]) == 4

    # Vision batch upload (.png) -> QCNN & segmented_mask.png
    vis = client.post(
        "/api/ingest/inspect",
        files=[
            ("files", ("class_0_a.png", _make_png_bytes(40), "image/png")),
            ("files", ("class_1_b.png", _make_png_bytes(220), "image/png")),
            ("files", ("class_0_c.png", _make_png_bytes(50), "image/png")),
            ("files", ("class_1_d.png", _make_png_bytes(210), "image/png")),
        ],
    )
    assert vis.status_code == 200, vis.text
    r6 = client.post("/api/labs/btech/vision", json={"artifact_id": vis.json()["artifact_id"], "epochs": 6})
    assert r6.status_code == 200, r6.text
    png_exp = client.get(f"/api/runs/{r6.json()['run_id']}/export?kind=segmented_mask.png")
    assert png_exp.status_code == 200 and png_exp.content[:4] == b"\x89PNG"

    # Anomaly QAE + ROC + flagged_anomalies.csv
    r7 = client.post("/api/labs/btech/anomaly", json={"threshold": 0.25})
    assert r7.status_code == 200, r7.text
    assert len(r7.json()["roc_curve"]) >= 2
    assert len(r7.json()["threshold_sensitivity"]) == 8


def test_mtech_all_10_tracks():
    # Numpy matrix -> HHL/QSVT
    A = np.diag([1.0, 2.0, 3.0, 4.0])
    nbuf = io.BytesIO(); np.save(nbuf, A)
    sci = client.post("/api/ingest/inspect", files=[("files", ("hermitian_A.npy", nbuf.getvalue(), "application/octet-stream"))])
    assert sci.status_code == 200
    r8 = client.post("/api/labs/mtech/linalg", json={"artifact_id": sci.json()["artifact_id"]})
    assert r8.status_code == 200 and r8.json()["fidelity_vs_numpy"] > 0.9

    assert client.post("/api/labs/mtech/qbm", json={"n_qubits": 4}).status_code == 200
    assert client.post("/api/labs/mtech/nonconvex-vqa", json={"n_qubits": 4}).status_code == 200

    r11 = client.post("/api/labs/mtech/qrl", json={"episodes": 15, "grid_size": 4})
    assert r11.status_code == 200
    gif = client.get(f"/api/runs/{r11.json()['run_id']}/export?kind=rollout.gif")
    assert gif.status_code == 200 and gif.content[:6] in (b"GIF87a", b"GIF89a")

    assert client.post("/api/labs/mtech/qfl", json={"n_clients": 3, "rounds": 5}).status_code == 200

    r13 = client.post("/api/labs/mtech/qnlp", json={"epochs": 8})
    assert r13.status_code == 200
    svg = client.get(f"/api/runs/{r13.json()['run_id']}/export?kind=string_diagram.svg")
    assert svg.status_code == 200 and b"<svg" in svg.content

    assert client.post("/api/labs/mtech/qgnn", json={"evolution_time": 1.0}).status_code == 200
    assert client.post("/api/labs/mtech/qbn", json={"mc_shots": 128}).status_code == 200
    assert client.post("/api/labs/mtech/timeseries", json={"n_qubits": 4, "horizon": 16}).status_code == 200

    r17 = client.post("/api/labs/mtech/robotics", json={"grid_size": 8})
    assert r17.status_code == 200 and r17.json()["collision_free"] is True

    # Test additional MTech parsers: .edgelist -> QGNN, .txt -> QNLP, .dot -> QBN
    edgelist = b"0 1\n1 2\n2 3\n3 0\n0 2\n"
    g_up = client.post("/api/ingest/inspect", files=[("files", ("net.edgelist", edgelist, "text/plain"))])
    assert g_up.status_code == 200 and client.post("/api/labs/mtech/qgnn", json={"artifact_id": g_up.json()["artifact_id"]}).status_code == 200

    nlp_txt = b"alice cooks pasta,0\nbob writes code,1\nchef bakes bread,0\nquantum runs qaoa,1\n"
    n_up = client.post("/api/ingest/inspect", files=[("files", ("corpus.txt", nlp_txt, "text/plain"))])
    assert n_up.status_code == 200 and client.post("/api/labs/mtech/qnlp", json={"artifact_id": n_up.json()["artifact_id"]}).status_code == 200

    dot_txt = b"digraph G { Rain -> Sprinkler; Rain -> WetGrass; Sprinkler -> WetGrass; }"
    d_up = client.post("/api/ingest/inspect", files=[("files", ("causal.dot", dot_txt, "text/plain"))])
    assert d_up.status_code == 200 and client.post("/api/labs/mtech/qbn", json={"artifact_id": d_up.json()["artifact_id"]}).status_code == 200


def test_phd_all_9_tracks():
    r18 = client.post("/api/labs/phd/generative", json={"layers": 2})
    assert r18.status_code == 200 and "wasserstein_distance" in r18.json()
    pt = client.get(f"/api/runs/{r18.json()['run_id']}/export?kind=model_weights.pt")
    assert pt.status_code == 200 and len(pt.content) > 20

    r19 = client.post("/api/labs/phd/tda", json={"cloud_type": "single_circle"})
    assert r19.status_code == 200 and r19.json()["betti"]["beta_1"] >= 1

    r20 = client.post("/api/labs/phd/chemistry", json={"bond_length": 0.74})
    assert r20.status_code == 200 and r20.json()["fci_energy_hartree"] < -1.0

    assert client.post("/api/labs/phd/complexity", json={"rank": 2}).status_code == 200
    assert client.post("/api/labs/phd/trainability", json={"max_qubits": 4}).status_code == 200

    r23 = client.post("/api/labs/phd/pinn-pde", json={"lam": 1.5})
    assert r23.status_code == 200 and len(r23.json()["u_quantum_field"]) == 12

    r24 = client.post("/api/labs/phd/qnas", json={"n_qubits": 3})
    assert r24.status_code == 200 and len(r24.json()["candidates"]) >= 4

    r25 = client.post("/api/labs/phd/xai-shapley", json={"n_features": 4})
    assert r25.status_code == 200 and len(r25.json()["attributions"]) == 4

    # Custom .stim upload -> QEC + pulse export
    stim_txt = stim.Circuit.generated("repetition_code:memory", rounds=3, distance=3, after_clifford_depolarization=0.005)
    st_up = client.post("/api/ingest/inspect", files=[("files", ("custom.stim", str(stim_txt).encode("utf-8"), "text/plain"))])
    assert st_up.status_code == 200
    r26 = client.post("/api/labs/phd/qec-pulse", json={"artifact_id": st_up.json()["artifact_id"], "shots": 400})
    assert r26.status_code == 200
    npy_exp = client.get(f"/api/runs/{r26.json()['run_id']}/export?kind=optimized_pulse.npy")
    assert npy_exp.status_code == 200 and len(npy_exp.content) > 50

    # Custom .xyz molecule + .qasm circuit upload check
    xyz_bytes = b"2\nH2\nH 0.0 0.0 0.0\nH 0.0 0.0 0.74\n"
    x_up = client.post("/api/ingest/inspect", files=[("files", ("h2.xyz", xyz_bytes, "text/plain"))])
    assert x_up.status_code == 200 and client.post("/api/labs/phd/chemistry", json={"artifact_id": x_up.json()["artifact_id"]}).status_code == 200

    qasm_bytes = b'OPENQASM 2.0;\ninclude "qelib1.inc";\nqreg q[2];\nh q[0];\ncx q[0],q[1];\n'
    q_up = client.post("/api/ingest/inspect", files=[("files", ("bell.qasm", qasm_bytes, "text/plain"))])
    assert q_up.status_code == 200 and q_up.json()["meta"]["n_qubits"] == 2


def test_remaining_format_parsers_and_async():
    import h5py
    import mne
    import networkx as nx
    import scipy.io
    import scipy.sparse
    import torch
    import trimesh
    from pyscf import gto, scf, tools

    # 1. .mtx Matrix Market & .npz SciPy sparse
    sp_mat = scipy.sparse.csr_matrix(np.diag([1.0, 2.5, 4.0, 6.0]))
    mtx_buf = io.BytesIO(); scipy.io.mmwrite(mtx_buf, sp_mat)
    assert client.post("/api/ingest/inspect", files=[("files", ("sys.mtx", mtx_buf.getvalue(), "text/plain"))]).status_code == 200
    npz_buf = io.BytesIO(); scipy.sparse.save_npz(npz_buf, sp_mat)
    assert client.post("/api/ingest/inspect", files=[("files", ("sys.npz", npz_buf.getvalue(), "application/octet-stream"))]).status_code == 200

    # 2. .h5 / .hdf5 & .pt (weights_only=True)
    h5_buf = io.BytesIO()
    with h5py.File(h5_buf, "w") as hf:
        hf.create_dataset("X", data=np.random.default_rng(1).normal(size=(24, 4)))
        hf.create_dataset("y", data=np.array([0, 1] * 12))
    assert client.post("/api/ingest/inspect", files=[("files", ("data.h5", h5_buf.getvalue(), "application/octet-stream"))]).status_code == 200
    pt_buf = io.BytesIO(); torch.save({"X": torch.randn(16, 4)}, pt_buf)
    assert client.post("/api/ingest/inspect", files=[("files", ("tensor.pt", pt_buf.getvalue(), "application/octet-stream"))]).status_code == 200

    # 3. .gml Graph + .bif Bayesian Network
    G = nx.cycle_graph(4)
    gml_buf = io.BytesIO(); nx.write_gml(G, gml_buf)
    r_gml = client.post("/api/ingest/inspect", files=[("files", ("ring.gml", gml_buf.getvalue(), "text/plain"))])
    assert r_gml.status_code == 200 and r_gml.json()["meta"]["n_nodes"] == 4

    bif_str = b'''network unknown {}
variable Rain { type discrete [ 2 ] { yes, no }; }
variable Wet { type discrete [ 2 ] { yes, no }; }
probability ( Rain ) { table 0.2, 0.8; }
probability ( Wet | Rain ) { (yes) 0.9, 0.1; (no) 0.1, 0.9; }
'''
    r_bif = client.post("/api/ingest/inspect", files=[("files", ("net.bif", bif_str, "text/plain"))])
    assert r_bif.status_code == 200 and r_bif.json()["meta"]["n_cpds"] == 2

    # 4. .edf Biomedical Signal
    info = mne.create_info(ch_names=["EEG1"], sfreq=100.0, ch_types=["eeg"])
    raw = mne.io.RawArray(np.sin(np.linspace(0, 20, 200))[None, :], info, verbose=False)
    import tempfile
    with tempfile.NamedTemporaryFile(suffix=".edf", delete=False) as tf:
        edf_path = tf.name
    try:
        raw.export(edf_path, fmt="edf", overwrite=True, verbose=False)
        with open(edf_path, "rb") as f:
            edf_bytes = f.read()
    finally:
        if os.path.exists(edf_path):
            os.unlink(edf_path)
    r_edf = client.post("/api/ingest/inspect", files=[("files", ("eeg.edf", edf_bytes, "application/octet-stream"))])
    assert r_edf.status_code == 200
    assert client.post("/api/labs/mtech/timeseries", json={"artifact_id": r_edf.json()["artifact_id"], "horizon": 12}).status_code == 200

    # 5. .fcidump & .pdb Chemistry
    mol = gto.M(atom="H 0 0 0; H 0 0 0.74", basis="sto-3g", verbose=0)
    mf = scf.RHF(mol).run()
    with tempfile.NamedTemporaryFile(suffix=".fcidump", delete=False) as tf2:
        fci_path = tf2.name
    try:
        tools.fcidump.from_scf(mf, fci_path)
        with open(fci_path, "rb") as f:
            fci_bytes = f.read()
    finally:
        if os.path.exists(fci_path):
            os.unlink(fci_path)
    r_fci = client.post("/api/ingest/inspect", files=[("files", ("h2.fcidump", fci_bytes, "text/plain"))])
    assert r_fci.status_code == 200
    r_vqe = client.post("/api/labs/phd/chemistry", json={"artifact_id": r_fci.json()["artifact_id"]})
    assert r_vqe.status_code == 200 and r_vqe.json()["fci_energy_hartree"] < -1.0
    rep_py = client.get(f"/api/runs/{r_vqe.json()['run_id']}/export?kind=reproduce_script.py")
    assert rep_py.status_code == 200 and b"pyscf" in rep_py.content

    pdb_bytes = b"ATOM      1  H1  MOL     1       0.000   0.000   0.000  1.00  0.00           H\nATOM      2  H2  MOL     1       0.000   0.000   0.740  1.00  0.00           H\n"
    assert client.post("/api/ingest/inspect", files=[("files", ("h2.pdb", pdb_bytes, "text/plain"))]).status_code == 200

    # 6. .ply, .off, .obj 3D Mesh / Point Cloud, .pgm occupancy map, Multi-shard QFL
    ply_bytes = b"ply\nformat ascii 1.0\nelement vertex 4\nproperty float x\nproperty float y\nproperty float z\nend_header\n0 0 0\n1 0 0\n1 1 0\n0 1 0\n"
    assert client.post("/api/ingest/inspect", files=[("files", ("loop.ply", ply_bytes, "text/plain"))]).status_code == 200
    off_bytes = b"OFF\n3 0 0\n0 0 0\n1 0 0\n0 1 0\n"
    assert client.post("/api/ingest/inspect", files=[("files", ("tri.off", off_bytes, "text/plain"))]).status_code == 200

    box = trimesh.creation.box()
    obj_bytes = trimesh.exchange.obj.export_obj(box).encode("utf-8")
    assert client.post("/api/ingest/inspect", files=[("files", ("obs.obj", obj_bytes, "text/plain"))]).status_code == 200

    pgm_buf = io.BytesIO(); Image.new("L", (10, 10), color=255).save(pgm_buf, format="PPM")
    assert client.post("/api/ingest/inspect", files=[("files", ("map.pgm", pgm_buf.getvalue(), "image/x-portable-pixmap"))]).status_code == 200

    c1 = b"f0,f1,f2,y\n0.1,0.2,0.3,0\n0.8,0.9,0.7,1\n0.2,0.1,0.3,0\n0.9,0.8,0.8,1\n"
    c2 = b"f0,f1,f2,y\n0.15,0.25,0.2,0\n0.85,0.75,0.9,1\n0.25,0.15,0.1,0\n0.75,0.85,0.9,1\n"
    qfl_up = client.post("/api/ingest/inspect", files=[("files", ("node1.csv", c1, "text/csv")), ("files", ("node2.csv", c2, "text/csv"))], data={"modality_hint": "qfl_shards"})
    assert qfl_up.status_code == 200 and qfl_up.json()["modality"] == "qfl_shards"
    assert client.post("/api/labs/mtech/qfl", json={"artifact_id": qfl_up.json()["artifact_id"], "rounds": 4}).status_code == 200

    # 7. .vtk mesh + Async Background Job Submit + Poll
    import meshio
    pts_v = np.array([[0.0, 0.0, 0.0], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0]])
    with tempfile.NamedTemporaryFile(suffix=".vtk", delete=False) as tf3:
        vtk_path = tf3.name
    try:
        meshio.write(vtk_path, meshio.Mesh(pts_v, [("triangle", np.array([[0, 1, 2]]))]), file_format="vtk", binary=False)
        with open(vtk_path, "rb") as f:
            vtk_bytes = f.read()
    finally:
        if os.path.exists(vtk_path):
            os.unlink(vtk_path)
    assert client.post("/api/ingest/inspect", files=[("files", ("mesh.vtk", vtk_bytes, "text/plain"))]).status_code == 200

    # 8. Async Background Job Submit + Poll
    sub = client.post("/api/labs/async/submit", json={"tier": "phd", "topic": "tda", "payload": {"cloud_type": "single_circle"}})
    assert sub.status_code == 200
    jid = sub.json()["job_id"]
    poll = client.get(f"/api/labs/async/{jid}")
    assert poll.status_code == 200 and poll.json()["status"] in ("running", "completed")

    # 9. DVAE + GRBM custom image batch train & generate + exports
    vis_up = client.post(
        "/api/ingest/inspect",
        files=[("files", (f"img_{i}.png", _make_png_bytes(50 + i * 35), "image/png")) for i in range(6)],
    )
    assert vis_up.status_code == 200
    d_train = client.post("/api/labs/phd/dvae-grbm/train", json={"artifact_id": vis_up.json()["artifact_id"], "topology": "pegasus", "latent_dims": 24, "epochs": 4})
    assert d_train.status_code == 200, d_train.text
    dt = d_train.json()
    assert len(dt["generated_images"]) == 8 and len(dt["loss_history"]) == 4
    grid_exp = client.get(f"/api/runs/{dt['run_id']}/export?kind=generated_grid.png")
    assert grid_exp.status_code == 200 and grid_exp.content[:4] == b"\x89PNG"
    d_gen = client.post("/api/labs/phd/dvae-grbm/generate", json={"model_id": dt["model_id"], "n_generate": 4})
    assert d_gen.status_code == 200 and len(d_gen.json()["generated_images"]) == 4


if __name__ == "__main__":
    test_capabilities_and_formats()
    test_btech_remaining_tracks()
    test_mtech_all_10_tracks()
    test_phd_all_9_tracks()
    test_remaining_format_parsers_and_async()
    print("ALL 26 BTECH/MTECH/PHD TRACKS + ALL FORMATS + ASYNC + EXPORTS PASSED!")
