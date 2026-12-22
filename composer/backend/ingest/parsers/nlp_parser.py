"""Parser for DisCoCat QNLP corpora (.txt, .csv, .tsv, .json)."""

from __future__ import annotations

import csv
import io
import json
from pathlib import Path
from typing import Any, Dict, List


_FUNCTION_VERBS = {
    "loves", "likes", "hates", "compiles", "runs", "trains", "cooks", "bakes",
    "eats", "writes", "reads", "builds", "tests", "analyzes", "solves", "breaks",
    "is", "has", "uses", "prepares", "serves", "encrypts", "optimizes",
}


def parse_sentence_grammar(sentence: str) -> Dict[str, Any]:
    """Extract lightweight DisCoCat pregroup word types (n, n.r·s·n.l, n.r·n)."""
    tokens = [t.strip(".,!?;:\"'()").lower() for t in sentence.split() if t.strip(".,!?;:\"'()")]
    tagged = []
    verb_idx = None
    for idx, tok in enumerate(tokens):
        if tok in _FUNCTION_VERBS or (idx == len(tokens) // 2 and len(tokens) >= 3 and verb_idx is None):
            verb_idx = idx
            tagged.append({"word": tok, "pos": "VERB", "pregroup": "nʳ · s · nˡ", "qubits": 2})
        elif idx == 0 or (verb_idx is not None and idx > verb_idx):
            tagged.append({"word": tok, "pos": "NOUN", "pregroup": "n", "qubits": 1})
        else:
            tagged.append({"word": tok, "pos": "ADJ", "pregroup": "n · nˡ", "qubits": 1})
    return {"sentence": sentence, "tokens": tokens, "tagged": tagged}


def parse_nlp_bytes(filename: str, content: bytes) -> Dict[str, Any]:
    """Parse labeled text corpus for DisCoCat QNLP."""
    ext = Path(filename.lower()).suffix
    text = content.decode("utf-8", errors="ignore")
    samples: List[Dict[str, Any]] = []

    if ext in (".csv", ".tsv"):
        delim = "\t" if ext == ".tsv" else ","
        reader = csv.DictReader(io.StringIO(text), delimiter=delim)
        for row in reader:
            s = row.get("sentence") or row.get("text") or row.get("phrase") or next(iter(row.values()), "")
            lbl = row.get("label") or row.get("class") or row.get("y") or row.get("sentiment") or "0"
            if str(s).strip():
                samples.append({"sentence": str(s).strip(), "label": str(lbl).strip()})
    elif ext == ".json":
        obj = json.loads(text)
        items = obj if isinstance(obj, list) else obj.get("samples", obj.get("sentences", []))
        for it in items:
            if isinstance(it, dict):
                s = it.get("sentence") or it.get("text") or ""
                lbl = it.get("label") or it.get("y") or "0"
                if s:
                    samples.append({"sentence": str(s).strip(), "label": str(lbl).strip()})
    else:
        for idx, line in enumerate(text.splitlines()):
            ln = line.strip()
            if not ln:
                continue
            if "|" in ln:
                s, lbl = ln.rsplit("|", 1)
            elif "\t" in ln:
                s, lbl = ln.rsplit("\t", 1)
            elif "," in ln and len(ln.rsplit(",", 1)[1].strip()) <= 16:
                s, lbl = ln.rsplit(",", 1)
            else:
                s, lbl = ln, str(idx % 2)
            samples.append({"sentence": s.strip(), "label": lbl.strip()})

    if not samples:
        raise ValueError(f"No readable sentences found in '{filename}'.")

    parsed_items = []
    vocab = set()
    label_names = list(dict.fromkeys(s["label"] for s in samples))
    lmap = {name: i for i, name in enumerate(label_names)}
    for s in samples[:300]:
        gram = parse_sentence_grammar(s["sentence"])
        vocab.update(gram["tokens"])
        parsed_items.append({
            "sentence": gram["sentence"],
            "tokens": gram["tokens"],
            "tagged": gram["tagged"],
            "label": lmap[s["label"]],
            "label_name": s["label"],
        })

    return {
        "filename": filename,
        "modality": "nlp",
        "samples": parsed_items,
        "vocab": sorted(vocab),
        "class_names": label_names,
        "meta": {
            "filename": filename,
            "n_sentences": len(parsed_items),
            "vocab_size": len(vocab),
            "class_names": label_names,
        },
    }
