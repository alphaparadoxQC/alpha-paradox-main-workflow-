"""Parser for images, multi-image batches, occupancy maps, ZIP archives, and IDX ubyte files."""

from __future__ import annotations

import csv
import io
import struct
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
try:
    from PIL import Image
except ImportError:
    Image = None


IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".tif", ".tiff", ".pgm", ".webp", ".bmp"}


def parse_idx_images(content: bytes, max_images: int = 200) -> np.ndarray:
    if len(content) < 16:
        raise ValueError("Invalid IDX ubyte file.")
    magic, count, rows, cols = struct.unpack(">IIII", content[:16])
    if magic != 2051:
        raise ValueError(f"Expected IDX image magic 2051, got {magic}.")
    take = min(count, max_images)
    arr = np.frombuffer(content[16 : 16 + take * rows * cols], dtype=np.uint8)
    return arr.reshape(take, rows, cols).astype(float) / 255.0


def _decode_image_bytes(content: bytes, target_size: int = 16, rgb: bool = False) -> Dict[str, Any]:
    if Image is None:
        raise RuntimeError("Pillow is required for image parsing. Install it with: pip install pillow")
    with Image.open(io.BytesIO(content)) as im:
        orig_size = im.size
        gray = im.convert("L").resize((target_size, target_size), Image.Resampling.BILINEAR)
        gray_arr = np.asarray(gray, dtype=float) / 255.0
        rgb_im = im.convert("RGB").resize((target_size, target_size), Image.Resampling.BILINEAR)
        rgb_arr = np.asarray(rgb_im, dtype=float) / 255.0
        return {
            "orig_width": orig_size[0],
            "orig_height": orig_size[1],
            "gray": gray_arr,
            "rgb": rgb_arr if rgb else None,
        }


def parse_vision_uploads(
    files: List[Tuple[str, bytes]],
    target_size: int = 16,
    rgb: bool = False,
) -> Dict[str, Any]:
    """Parse multi-image files, ZIP batches (+ optional labels.csv), .pgm maps, or .idx3-ubyte."""
    expanded: List[Tuple[str, bytes]] = []
    label_map: Dict[str, str] = {}

    for fname, data in files:
        lower = fname.lower()
        if lower.endswith(".zip"):
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                for info in zf.infolist():
                    if info.is_dir():
                        continue
                    inner = info.filename
                    if inner.lower().endswith("labels.csv"):
                        txt = zf.read(info).decode("utf-8", errors="ignore")
                        for row in csv.DictReader(io.StringIO(txt)):
                            key = (row.get("filename") or row.get("file") or row.get("image") or "").strip()
                            val = (row.get("label") or row.get("class") or row.get("y") or "").strip()
                            if key:
                                label_map[Path(key).name] = val
                    elif Path(inner.lower()).suffix in IMAGE_EXTS:
                        expanded.append((Path(inner).name, zf.read(info)))
        elif lower.endswith("labels.csv"):
            txt = data.decode("utf-8", errors="ignore")
            for row in csv.DictReader(io.StringIO(txt)):
                key = (row.get("filename") or row.get("file") or row.get("image") or "").strip()
                val = (row.get("label") or row.get("class") or row.get("y") or "").strip()
                if key:
                    label_map[Path(key).name] = val
        elif lower.endswith(".idx3-ubyte") or lower.endswith(".ubyte"):
            imgs = parse_idx_images(data)
            return {
                "filename": fname,
                "modality": "vision",
                "images_gray": imgs,
                "labels": [0 if i % 2 == 0 else 1 for i in range(len(imgs))],
                "filenames": [f"{Path(fname).stem}_{i}" for i in range(len(imgs))],
                "meta": {
                    "count": int(len(imgs)),
                    "height": int(imgs.shape[1]),
                    "width": int(imgs.shape[2]),
                    "is_rgb": False,
                },
            }
        else:
            expanded.append((Path(fname).name, data))

    if not expanded:
        raise ValueError("No valid images found in upload.")

    grays: List[np.ndarray] = []
    rgbs: List[np.ndarray] = []
    names: List[str] = []
    labels: List[Any] = []

    for idx, (name, raw) in enumerate(expanded[:256]):
        decoded = _decode_image_bytes(raw, target_size=target_size, rgb=rgb)
        grays.append(decoded["gray"])
        if decoded["rgb"] is not None:
            rgbs.append(decoded["rgb"])
        names.append(name)
        if name in label_map:
            labels.append(label_map[name])
        else:
            # Infer class label from filename prefix (e.g. class1_foo.png or digit_0_...) else alternate
            stem = Path(name).stem.lower()
            if "class_1" in stem or "label1" in stem or "pos" in stem or "defect" in stem or "1" == stem[:1]:
                labels.append(1)
            elif "class_0" in stem or "label0" in stem or "neg" in stem or "normal" in stem or "0" == stem[:1]:
                labels.append(0)
            else:
                labels.append(idx % 2 if len(expanded) > 1 else 0)

    # Encode string labels to integer ids while preserving class names
    uniq = list(dict.fromkeys(str(v) for v in labels))
    cls_to_id = {c: i for i, c in enumerate(uniq)}
    y_ids = [cls_to_id[str(v)] for v in labels]

    return {
        "filename": names[0] if len(names) == 1 else f"batch_{len(names)}_images",
        "modality": "vision",
        "images_gray": np.stack(grays, axis=0),
        "images_rgb": np.stack(rgbs, axis=0) if rgbs else None,
        "labels": y_ids,
        "class_names": uniq,
        "filenames": names,
        "meta": {
            "count": int(len(grays)),
            "height": int(target_size),
            "width": int(target_size),
            "is_rgb": bool(rgb),
            "class_names": uniq,
        },
    }
