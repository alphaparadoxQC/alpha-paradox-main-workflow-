"""Parser for numerical & scientific formats (.npy, .npz, .mtx, .h5/.hdf5, .pt, .vtu/.vtk)."""

from __future__ import annotations

import io
from pathlib import Path
from typing import Any, Dict, List

try:
    import h5py
except ImportError:
    h5py = None
import numpy as np
import scipy.io
import scipy.sparse
try:
    import torch
except ImportError:
    torch = None


def _safe_2d_or_nd(arr: np.ndarray) -> np.ndarray:
    arr = np.asarray(arr)
    if arr.ndim == 0:
        return arr.reshape(1, 1)
    return arr


def parse_scientific_bytes(filename: str, content: bytes) -> Dict[str, Any]:
    """Parse NumPy arrays, SciPy sparse matrices, Matrix Market .mtx, HDF5, PyTorch .pt, or VTK meshes."""
    ext = Path(filename.lower()).suffix
    arrays: Dict[str, np.ndarray] = {}
    meta: Dict[str, Any] = {"filename": filename, "extension": ext}

    if ext == ".npy":
        arr = _safe_2d_or_nd(np.load(io.BytesIO(content), allow_pickle=False))
        arrays["primary"] = arr
    elif ext == ".npz":
        buf = io.BytesIO(content)
        # Check if scipy sparse npz or multi-array npz
        try:
            sp = scipy.sparse.load_npz(buf)
            arrays["A"] = sp.toarray()
            meta["is_sparse"] = True
            meta["nnz"] = int(sp.nnz)
        except Exception:
            buf.seek(0)
            with np.load(buf, allow_pickle=False) as z:
                for k in z.files:
                    arrays[k] = _safe_2d_or_nd(z[k])
    elif ext == ".mtx":
        mat = scipy.io.mmread(io.BytesIO(content))
        if scipy.sparse.issparse(mat):
            meta["is_sparse"] = True
            meta["nnz"] = int(mat.nnz)
            mat = mat.toarray()
        arrays["A"] = np.asarray(mat, dtype=float)
    elif ext in (".h5", ".hdf5"):
        if h5py is None:
            raise RuntimeError("h5py is required for .h5/.hdf5 files. Install it with: pip install h5py")
        with h5py.File(io.BytesIO(content), "r") as hf:
            def _visit(name, obj):
                if isinstance(obj, h5py.Dataset) and len(arrays) < 8:
                    try:
                        arrays[name] = _safe_2d_or_nd(obj[()])
                    except Exception:
                        pass
            hf.visititems(_visit)
            meta["h5_keys"] = list(arrays.keys())
    elif ext == ".pt":
        if torch is None:
            raise RuntimeError("PyTorch is required for .pt files. Install it with: pip install torch")
        obj = torch.load(io.BytesIO(content), map_location="cpu", weights_only=True)
        if isinstance(obj, torch.Tensor):
            arrays["primary"] = _safe_2d_or_nd(obj.detach().numpy())
        elif isinstance(obj, dict):
            for k, v in obj.items():
                if isinstance(v, torch.Tensor) and len(arrays) < 12:
                    arrays[str(k)] = _safe_2d_or_nd(v.detach().numpy())
            meta["state_dict_keys"] = list(arrays.keys())
        else:
            raise ValueError("Unsupported .pt payload (expected Tensor or tensor dict).")
    elif ext in (".vtu", ".vtk"):
        import os
        import tempfile
        import meshio
        fmt = "vtu" if ext == ".vtu" else "vtk"
        with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tf:
            tf.write(content)
            tmp_path = tf.name
        try:
            mesh = meshio.read(tmp_path, file_format=fmt)
            arrays["points"] = np.asarray(mesh.points, dtype=float)
            for k, v in mesh.point_data.items():
                arrays[f"point_data_{k}"] = _safe_2d_or_nd(v)
            meta["n_points"] = int(len(mesh.points))
            meta["point_data_keys"] = list(mesh.point_data.keys())
        finally:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)
    else:
        raise ValueError(f"Unsupported scientific extension '{ext}'.")

    if not arrays:
        raise ValueError(f"No readable numerical arrays found inside '{filename}'.")

    primary_key = "A" if "A" in arrays else ("X" if "X" in arrays else list(arrays.keys())[0])
    primary = arrays[primary_key]
    shape = list(primary.shape)
    is_square = len(shape) == 2 and shape[0] == shape[1]
    is_hermitian = bool(is_square and np.allclose(primary, np.conjugate(primary.T), atol=1e-6))

    meta.update({
        "modality": "scientific",
        "primary_key": primary_key,
        "array_keys": {k: list(v.shape) for k, v in arrays.items()},
        "shape": shape,
        "dtype": str(primary.dtype),
        "is_square_matrix": is_square,
        "is_hermitian": is_hermitian,
    })

    # If tabular X / y exists inside npz/h5/npy, surface cleanly for supervised learners too
    X = arrays.get("X")
    y = arrays.get("y")
    if X is None and primary.ndim == 2 and not is_hermitian:
        if primary.shape[1] >= 3 and np.all(np.isin(np.unique(primary[:, -1]), np.arange(0, 12))):
            X = primary[:, :-1].astype(float)
            y = primary[:, -1]
        else:
            X = primary.astype(float)

    return {
        "filename": filename,
        "modality": "scientific",
        "arrays": arrays,
        "X": X,
        "y": y.ravel() if isinstance(y, np.ndarray) else y,
        "meta": meta,
    }
