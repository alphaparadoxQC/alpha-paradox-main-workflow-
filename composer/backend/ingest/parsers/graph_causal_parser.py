"""Parser for graphs (.gml, .graphml, .edgelist, .dot), Bayesian networks (.bif, .xml), and Ising/MDP JSON."""

from __future__ import annotations

import io
import json
import re
from pathlib import Path
from typing import Any, Dict, List

import networkx as nx
import numpy as np


def _graph_to_payload(G: nx.Graph, filename: str, submodality: str = "graph") -> Dict[str, Any]:
    nodes = list(G.nodes())
    idx_map = {n: i for i, n in enumerate(nodes)}
    n = len(nodes)
    adj = np.zeros((n, n), dtype=float)
    edges = []
    for u, v, data in G.edges(data=True):
        w = float(data.get("weight", 1.0)) if isinstance(data, dict) else 1.0
        ui, vi = idx_map[u], idx_map[v]
        adj[ui, vi] = w
        if not G.is_directed():
            adj[vi, ui] = w
        edges.append({"source": str(u), "target": str(v), "u": ui, "v": vi, "weight": w})

    node_features = []
    node_labels = []
    for u in nodes:
        data = G.nodes[u] if isinstance(G.nodes[u], dict) else {}
        feats = []
        for k, v in data.items():
            if k in ("label", "class", "y", "target"):
                node_labels.append(v)
            else:
                try:
                    feats.append(float(v))
                except Exception:
                    pass
        if not feats:
            feats = [float(G.degree(u)), float(nx.clustering(G.to_undirected(), u))]
        node_features.append(feats)

    max_len = max((len(f) for f in node_features), default=2)
    padded_feats = [f + [0.0] * (max_len - len(f)) for f in node_features]

    return {
        "filename": filename,
        "modality": "graph_causal",
        "submodality": submodality,
        "is_directed": bool(G.is_directed()),
        "n_nodes": n,
        "n_edges": len(edges),
        "nodes": [str(u) for u in nodes],
        "edges": edges,
        "adjacency": adj,
        "node_features": np.asarray(padded_feats, dtype=float),
        "node_labels": node_labels if len(node_labels) == n else None,
        "meta": {
            "filename": filename,
            "submodality": submodality,
            "n_nodes": n,
            "n_edges": len(edges),
            "is_dag": bool(nx.is_directed_acyclic_graph(G)) if G.is_directed() else False,
        },
    }


def parse_graph_causal_bytes(filename: str, content: bytes) -> Dict[str, Any]:
    """Parse NetworkX graphs, Graphviz DOT, Bayesian BIF/XMLBIF, or Ising/MDP JSON."""
    ext = Path(filename.lower()).suffix
    text = content.decode("utf-8", errors="ignore")

    if ext == ".gml":
        G = nx.parse_gml(text)
        return _graph_to_payload(G, filename, "graph")
    if ext == ".graphml":
        G = nx.read_graphml(io.BytesIO(content))
        return _graph_to_payload(G, filename, "graph")
    if ext == ".edgelist":
        G = nx.parse_edgelist([ln for ln in text.splitlines() if ln.strip() and not ln.strip().startswith("#")])
        return _graph_to_payload(G, filename, "graph")
    if ext == ".dot":
        G = nx.DiGraph()
        for match in re.finditer(r"([A-Za-z0-9_]+)\s*->\s*([A-Za-z0-9_]+)", text):
            G.add_edge(match.group(1), match.group(2))
        if G.number_of_nodes() == 0:
            G = nx.Graph()
            for match in re.finditer(r"([A-Za-z0-9_]+)\s*--\s*([A-Za-z0-9_]+)", text):
                G.add_edge(match.group(1), match.group(2))
        return _graph_to_payload(G, filename, "causal_dag")

    if ext in (".bif", ".xml"):
        from pgmpy.readwrite import BIFReader, XMLBIFReader
        model = BIFReader(string=text).get_model() if ext == ".bif" else XMLBIFReader(string=text).get_model()
        G = nx.DiGraph()
        G.add_nodes_from(model.nodes())
        G.add_edges_from(model.edges())
        cpts = {}
        for cpd in model.get_cpds():
            cpts[cpd.variable] = {
                "variables": list(cpd.variables),
                "evidence": list(cpd.get_evidence()),
                "cardinality": [int(c) for c in cpd.cardinality],
                "values": np.asarray(cpd.values, dtype=float).tolist(),
                "states": cpd.state_names.get(cpd.variable, ["0", "1"]),
            }
        out = _graph_to_payload(G, filename, "bayesian_network")
        out["cpts"] = cpts
        out["meta"]["n_cpds"] = len(cpts)
        return out

    if ext == ".json":
        obj = json.loads(text)
        if "J" in obj or "couplings" in obj:
            J = np.asarray(obj.get("J") or obj.get("couplings"), dtype=float)
            h = np.asarray(obj.get("h") or np.zeros(len(J)), dtype=float)
            return {
                "filename": filename,
                "modality": "graph_causal",
                "submodality": "ising",
                "J": J,
                "h": h,
                "meta": {"filename": filename, "submodality": "ising", "n_spins": int(len(J))},
            }
        if "grid" in obj or "obstacles" in obj:
            return {
                "filename": filename,
                "modality": "graph_causal",
                "submodality": "mdp_or_grid",
                "spec": obj,
                "meta": {"filename": filename, "submodality": "mdp_or_grid"},
            }
        G = nx.DiGraph() if obj.get("directed") else nx.Graph()
        for n in obj.get("nodes", []):
            if isinstance(n, dict):
                nid = n.get("id", n.get("name"))
                G.add_node(nid, **{k: v for k, v in n.items() if k not in ("id", "name")})
            else:
                G.add_node(n)
        for e in obj.get("edges", obj.get("links", [])):
            if isinstance(e, dict):
                G.add_edge(e["source"], e["target"], weight=float(e.get("weight", 1.0)))
            elif isinstance(e, (list, tuple)) and len(e) >= 2:
                G.add_edge(e[0], e[1], weight=float(e[2]) if len(e) > 2 else 1.0)
        return _graph_to_payload(G, filename, "graph")

    raise ValueError(f"Unsupported graph/causal extension '{ext}'.")
