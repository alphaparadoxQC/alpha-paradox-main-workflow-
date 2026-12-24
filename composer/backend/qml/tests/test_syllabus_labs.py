"""Unit tests for all 5 real QML-only syllabus labs (zero mocks)."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[2]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from qml.syllabus_labs import (
    run_healthcare_qcnn_lab,
    run_qft_lab,
    run_qiskit_intro_lab,
    run_quantum_perceptron_lab,
    run_shor_lab,
)


class TestSyllabusQmlLabs(unittest.TestCase):
    def test_01_shor_factors_15_and_21(self):
        r15 = run_shor_lab(N=15, a=7, counting_qubits=6)
        self.assertTrue(r15["success"])
        self.assertEqual(r15["factors"], [3, 5])
        self.assertGreater(len(r15["histogram"]), 0)

        r21 = run_shor_lab(N=21, a=2, counting_qubits=7)
        self.assertTrue(r21["success"])
        self.assertEqual(r21["factors"], [3, 7])
        print("SHOR 15:", r15["factors"], "r=", r15["exact_period"], "| SHOR 21:", r21["factors"], "r=", r21["exact_period"])

    def test_02_qft_roundtrip_fidelity(self):
        res = run_qft_lab(n_qubits=3, input_state="basis_1", basis_index=5, include_inverse=True)
        self.assertEqual(len(res["states"]), 8)
        self.assertGreater(res["roundtrip_fidelity"], 0.9999)
        print("QFT 3Q |5> roundtrip fidelity:", res["roundtrip_fidelity"], "gates:", res["gate_counts"])

    def test_03_quantum_perceptron_solves_xor(self):
        r_and = run_quantum_perceptron_lab(task="and", epochs=35, lr=0.25, seed=42)
        self.assertEqual(r_and["quantum_accuracy"], 1.0)
        r_xor = run_quantum_perceptron_lab(task="xor", epochs=45, lr=0.25, seed=42)
        self.assertGreater(r_xor["quantum_accuracy"], r_xor["classical_accuracy"])
        print("PERCEPTRON AND:", r_and["quantum_accuracy"], "| XOR Q vs C:", r_xor["quantum_accuracy"], "vs", r_xor["classical_accuracy"])

    def test_04_healthcare_qcnn_real_breast_cancer(self):
        res = run_healthcare_qcnn_lab(n_samples=120, epochs=15, lr=0.15, seed=42)
        self.assertGreater(res["quantum"]["accuracy"], 0.65)
        self.assertGreater(res["classical"]["accuracy"], 0.75)
        self.assertIn("sensitivity_malignant", res["quantum"])
        print("HEALTHCARE QCNN:", res["quantum"], "| CLS:", res["classical"])

    def test_05_qiskit_intro_bell_state(self):
        res = run_qiskit_intro_lab(preset="bell_phi_plus")
        probs = {p["basis"]: p["probability"] for p in res["probabilities"]}
        self.assertAlmostEqual(probs["|00⟩"], 0.5, places=3)
        self.assertAlmostEqual(probs["|11⟩"], 0.5, places=3)
        self.assertTrue(all(b["is_entangled"] for b in res["bloch_vectors"]))
        self.assertIn("from qiskit import QuantumCircuit", res["qiskit_code"])
        print("QISKIT INTRO BELL:", probs, "| bloch lengths:", [b["length"] for b in res["bloch_vectors"]])


if __name__ == "__main__":
    unittest.main()
