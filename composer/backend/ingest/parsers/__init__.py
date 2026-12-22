"""Format-specific parser adapters for the universal ingestion service."""

from .tabular_parser import parse_tabular_bytes, parse_qfl_shards
from .scientific_parser import parse_scientific_bytes
from .vision_parser import parse_vision_uploads
from .graph_causal_parser import parse_graph_causal_bytes
from .nlp_parser import parse_nlp_bytes
from .chem_bio_parser import parse_chem_bio_bytes
from .quantum_native_parser import parse_quantum_native_bytes

__all__ = [
    "parse_tabular_bytes",
    "parse_qfl_shards",
    "parse_scientific_bytes",
    "parse_vision_uploads",
    "parse_graph_causal_bytes",
    "parse_nlp_bytes",
    "parse_chem_bio_bytes",
    "parse_quantum_native_bytes",
]
