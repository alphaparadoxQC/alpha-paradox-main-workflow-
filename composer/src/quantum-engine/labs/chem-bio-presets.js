/**
 * Verified Quantum Chemistry & Bio-Simulation Reference Benchmarks.
 * Generated locally using qiskit_nature 0.8.0 + PySCF (STO-3G).
 * Enables exact offline numbers on static HTTPS hosting (alphaparadoxqc.com).
 * Attribution: Adapted workflows aligned with qiskit-community/qiskit-nature (Apache-2.0).
 */

export const CHEM_BIO_PRESETS = {
  "source": "Computed locally via qiskit_nature 0.8.0 + pyscf (STO-3G exact diagonalization). No external network or unverified numbers.",
  "qiskit_nature_version": "0.8.0",
  "constants": {
    "hartree_to_kcal_mol": 627.509474,
    "hartree_to_ev": 27.211386245988,
    "ev_to_nm": 1239.84193,
    "chemical_accuracy_hartree": 0.0016,
    "chemical_accuracy_kcal_mol": 1.004
  },
  "molecules": {
    "H2": {
      "equilibrium_bond_angstrom": 0.735,
      "basis": "sto-3g",
      "num_spatial_orbitals": 2,
      "num_particles": [
        1,
        1
      ],
      "nuclear_repulsion_hartree": 0.71996899,
      "hf_hartree": -1.116999,
      "fci_hartree": -1.13730604,
      "correlation_mha": -20.307,
      "orbital_energies_hartree": [
        -0.58062892,
        0.67633625
      ],
      "homo_lumo_gap_hartree": 1.25696517,
      "mappers": {
        "jordan_wigner": {
          "qubits": 4,
          "pauli_terms": 15
        },
        "parity_full": {
          "qubits": 4,
          "pauli_terms": 15
        },
        "parity_two_qubit_reduced": {
          "qubits": 2,
          "pauli_terms": 5
        },
        "bravyi_kitaev": {
          "qubits": 4,
          "pauli_terms": 15
        }
      },
      "pauli_parity_2q": [
        {
          "pauli": "II",
          "coeff": -1.05237325
        },
        {
          "pauli": "IZ",
          "coeff": 0.39793742
        },
        {
          "pauli": "ZI",
          "coeff": -0.39793742
        },
        {
          "pauli": "XX",
          "coeff": 0.1809312
        },
        {
          "pauli": "ZZ",
          "coeff": -0.0112801
        }
      ],
      "pauli_jw_4q": [
        {
          "pauli": "IIII",
          "coeff": -0.81054798
        },
        {
          "pauli": "IIZI",
          "coeff": -0.22575349
        },
        {
          "pauli": "ZIII",
          "coeff": -0.22575349
        },
        {
          "pauli": "ZIZI",
          "coeff": 0.17464343
        },
        {
          "pauli": "IIIZ",
          "coeff": 0.17218393
        },
        {
          "pauli": "IZII",
          "coeff": 0.17218393
        },
        {
          "pauli": "IZIZ",
          "coeff": 0.16892754
        },
        {
          "pauli": "ZIIZ",
          "coeff": 0.16614543
        },
        {
          "pauli": "IZZI",
          "coeff": 0.16614543
        },
        {
          "pauli": "IIZZ",
          "coeff": 0.12091263
        },
        {
          "pauli": "ZZII",
          "coeff": 0.12091263
        },
        {
          "pauli": "YYYY",
          "coeff": 0.0452328
        },
        {
          "pauli": "XXYY",
          "coeff": 0.0452328
        },
        {
          "pauli": "YYXX",
          "coeff": 0.0452328
        },
        {
          "pauli": "XXXX",
          "coeff": 0.0452328
        }
      ],
      "excited_states_parity_2q_hartree": [
        -1.13730604,
        -0.52461556,
        -0.16275316,
        0.49505774
      ],
      "excited_states_jw_4q_hartree": [
        -1.13730604,
        -0.53637008,
        -0.53637008,
        -0.52461556,
        -0.52461556,
        -0.52461556
      ],
      "first_excitation_gap": {
        "hartree": 0.61269,
        "ev": 16.6722,
        "wavelength_nm": 74.37
      },
      "vibrational_harmonic_fit": {
        "r_eq_fit_angstrom": 0.75634,
        "force_constant_ha_per_a2": 1.68938,
        "harmonic_freq_cm1": 4980.7,
        "zero_point_energy_hartree": 0.011347,
        "zero_point_energy_kcal_mol": 7.12,
        "note": "Harmonic approximation from PySCF STO-3G FCI PES quadratic fit around 0.60-0.90 \u00c5 (experimental H2 \u03c9_e \u2248 4401 cm^-1; STO-3G overestimates curvature)."
      },
      "pes": [
        {
          "distance_angstrom": 0.4,
          "hf_hartree": -0.90436139,
          "fci_hartree": -0.9141497,
          "nuclear_repulsion_hartree": 1.32294303,
          "correlation_mha": -9.7883
        },
        {
          "distance_angstrom": 0.5,
          "hf_hartree": -1.04299627,
          "fci_hartree": -1.05515979,
          "nuclear_repulsion_hartree": 1.05835442,
          "correlation_mha": -12.1635
        },
        {
          "distance_angstrom": 0.6,
          "hf_hartree": -1.10112824,
          "fci_hartree": -1.11628601,
          "nuclear_repulsion_hartree": 0.88196202,
          "correlation_mha": -15.1578
        },
        {
          "distance_angstrom": 0.7,
          "hf_hartree": -1.11734903,
          "fci_hartree": -1.13618945,
          "nuclear_repulsion_hartree": 0.75596744,
          "correlation_mha": -18.8404
        },
        {
          "distance_angstrom": 0.735,
          "hf_hartree": -1.116999,
          "fci_hartree": -1.13730604,
          "nuclear_repulsion_hartree": 0.71996899,
          "correlation_mha": -20.307
        },
        {
          "distance_angstrom": 0.8,
          "hf_hartree": -1.1108504,
          "fci_hartree": -1.13414767,
          "nuclear_repulsion_hartree": 0.66147151,
          "correlation_mha": -23.2973
        },
        {
          "distance_angstrom": 0.9,
          "hf_hartree": -1.09191404,
          "fci_hartree": -1.12056028,
          "nuclear_repulsion_hartree": 0.58797468,
          "correlation_mha": -28.6462
        },
        {
          "distance_angstrom": 1.0,
          "hf_hartree": -1.06610865,
          "fci_hartree": -1.10115033,
          "nuclear_repulsion_hartree": 0.52917721,
          "correlation_mha": -35.0417
        },
        {
          "distance_angstrom": 1.2,
          "hf_hartree": -1.00510671,
          "fci_hartree": -1.05674075,
          "nuclear_repulsion_hartree": 0.44098101,
          "correlation_mha": -51.634
        },
        {
          "distance_angstrom": 1.4,
          "hf_hartree": -0.94148065,
          "fci_hartree": -1.01546825,
          "nuclear_repulsion_hartree": 0.37798372,
          "correlation_mha": -73.9876
        },
        {
          "distance_angstrom": 1.6,
          "hf_hartree": -0.88173245,
          "fci_hartree": -0.98347273,
          "nuclear_repulsion_hartree": 0.33073576,
          "correlation_mha": -101.7403
        },
        {
          "distance_angstrom": 1.8,
          "hf_hartree": -0.82884815,
          "fci_hartree": -0.96181695,
          "nuclear_repulsion_hartree": 0.29398734,
          "correlation_mha": -132.9688
        },
        {
          "distance_angstrom": 2.0,
          "hf_hartree": -0.78379265,
          "fci_hartree": -0.94864111,
          "nuclear_repulsion_hartree": 0.26458861,
          "correlation_mha": -164.8485
        },
        {
          "distance_angstrom": 2.4,
          "hf_hartree": -0.71591006,
          "fci_hartree": -0.93725495,
          "nuclear_repulsion_hartree": 0.2204905,
          "correlation_mha": -221.3449
        }
      ]
    },
    "HeH+": {
      "equilibrium_bond_angstrom": 0.77,
      "basis": "sto-3g",
      "charge": 1,
      "num_spatial_orbitals": 2,
      "num_particles": [
        1,
        1
      ],
      "nuclear_repulsion_hartree": 1.37448626,
      "hf_hartree": -2.84097746,
      "fci_hartree": -2.85062911,
      "correlation_mha": -9.6517,
      "mappers": {
        "jordan_wigner": {
          "qubits": 4,
          "pauli_terms": 27
        },
        "parity_two_qubit_reduced": {
          "qubits": 2,
          "pauli_terms": 9
        },
        "bravyi_kitaev": {
          "qubits": 4,
          "pauli_terms": 27
        }
      },
      "pauli_parity_2q": [
        {
          "pauli": "II",
          "coeff": -3.17169404
        },
        {
          "pauli": "IZ",
          "coeff": 0.56839539
        },
        {
          "pauli": "ZI",
          "coeff": -0.56839539
        },
        {
          "pauli": "XX",
          "coeff": 0.14584651
        },
        {
          "pauli": "XI",
          "coeff": 0.10475958
        },
        {
          "pauli": "IX",
          "coeff": 0.10475958
        },
        {
          "pauli": "XZ",
          "coeff": 0.1047577
        },
        {
          "pauli": "ZX",
          "coeff": -0.1047577
        },
        {
          "pauli": "ZZ",
          "coeff": -0.0930211
        }
      ],
      "excited_states_parity_2q_hartree": [
        -2.85062911,
        -2.03607538,
        -1.81367686,
        -0.48844974
      ],
      "pes": [
        {
          "distance_angstrom": 0.5,
          "hf_hartree": -2.63166511,
          "fci_hartree": -2.64071459,
          "nuclear_repulsion_hartree": 2.11670884,
          "correlation_mha": -9.0495
        },
        {
          "distance_angstrom": 0.65,
          "hf_hartree": -2.79635595,
          "fci_hartree": -2.80620853,
          "nuclear_repulsion_hartree": 1.62823757,
          "correlation_mha": -9.8526
        },
        {
          "distance_angstrom": 0.77,
          "hf_hartree": -2.84097746,
          "fci_hartree": -2.85062911,
          "nuclear_repulsion_hartree": 1.37448626,
          "correlation_mha": -9.6517
        },
        {
          "distance_angstrom": 0.9,
          "hf_hartree": -2.85404374,
          "fci_hartree": -2.86261758,
          "nuclear_repulsion_hartree": 1.17594936,
          "correlation_mha": -8.5738
        },
        {
          "distance_angstrom": 1.1,
          "hf_hartree": -2.84771566,
          "fci_hartree": -2.85351619,
          "nuclear_repulsion_hartree": 0.96214038,
          "correlation_mha": -5.8005
        },
        {
          "distance_angstrom": 1.4,
          "hf_hartree": -2.82849816,
          "fci_hartree": -2.83048906,
          "nuclear_repulsion_hartree": 0.75596744,
          "correlation_mha": -1.9909
        },
        {
          "distance_angstrom": 1.8,
          "hf_hartree": -2.81378222,
          "fci_hartree": -2.81399603,
          "nuclear_repulsion_hartree": 0.58797468,
          "correlation_mha": -0.2138
        }
      ]
    },
    "LiH": {
      "name": "LiH",
      "equilibrium_bond_angstrom": 1.547,
      "basis": "sto-3g",
      "full_spatial_orbitals": 6,
      "full_qubits_jw": 12,
      "freeze_core_spatial_orbitals": 5,
      "freeze_core_qubits_jw": 10,
      "freeze_core_pauli_jw": 276,
      "active_space": "(2e, 2o)",
      "hf_hartree": -7.86311962,
      "active_space_exact_hartree": -7.86336001,
      "full_fci_hartree": -7.88276219,
      "nuclear_repulsion_hartree": 1.02620015,
      "constant_shift_hartree": -7.81886709,
      "mappers": {
        "jordan_wigner": {
          "qubits": 4,
          "pauli_terms": 27
        },
        "parity_two_qubit_reduced": {
          "qubits": 2,
          "pauli_terms": 9
        },
        "bravyi_kitaev": {
          "qubits": 4,
          "pauli_terms": 27
        }
      },
      "pauli_parity_2q": [
        {
          "pauli": "II",
          "coeff": -0.81991198
        },
        {
          "pauli": "IZ",
          "coeff": 0.17265437
        },
        {
          "pauli": "ZI",
          "coeff": -0.17265437
        },
        {
          "pauli": "ZZ",
          "coeff": -0.09476805
        },
        {
          "pauli": "XI",
          "coeff": 0.02724007
        },
        {
          "pauli": "IX",
          "coeff": 0.02724007
        },
        {
          "pauli": "XZ",
          "coeff": 0.02724006
        },
        {
          "pauli": "ZX",
          "coeff": -0.02724006
        },
        {
          "pauli": "XX",
          "coeff": 0.01255425
        }
      ],
      "excited_states_hartree": [
        -7.86336001,
        -7.71990122,
        -7.7059008,
        -7.16115367
      ]
    },
    "BeH2": {
      "name": "BeH2",
      "equilibrium_bond_angstrom": 1.326,
      "basis": "sto-3g",
      "full_spatial_orbitals": 7,
      "full_qubits_jw": 14,
      "freeze_core_spatial_orbitals": 6,
      "freeze_core_qubits_jw": 12,
      "freeze_core_pauli_jw": 327,
      "active_space": "(2e, 2o)",
      "hf_hartree": -15.56033494,
      "active_space_exact_hartree": -15.56062115,
      "full_fci_hartree": -15.59518236,
      "nuclear_repulsion_hartree": 3.39216161,
      "constant_shift_hartree": -17.67207594,
      "mappers": {
        "jordan_wigner": {
          "qubits": 4,
          "pauli_terms": 15
        },
        "parity_two_qubit_reduced": {
          "qubits": 2,
          "pauli_terms": 5
        },
        "bravyi_kitaev": {
          "qubits": 4,
          "pauli_terms": 15
        }
      },
      "pauli_parity_2q": [
        {
          "pauli": "II",
          "coeff": -0.94568619
        },
        {
          "pauli": "IZ",
          "coeff": 0.18879449
        },
        {
          "pauli": "ZI",
          "coeff": -0.18879449
        },
        {
          "pauli": "ZZ",
          "coeff": -0.04285457
        },
        {
          "pauli": "XX",
          "coeff": 0.01470469
        }
      ],
      "excited_states_hartree": [
        -15.56062115,
        -15.28315978,
        -15.25375041,
        -14.80487076
      ]
    },
    "H2O": {
      "name": "H2O",
      "equilibrium_bond_angstrom": 0.958,
      "basis": "sto-3g",
      "full_spatial_orbitals": 7,
      "full_qubits_jw": 14,
      "freeze_core_spatial_orbitals": 6,
      "freeze_core_qubits_jw": 12,
      "freeze_core_pauli_jw": 551,
      "active_space": "(2e, 2o)",
      "hf_hartree": -74.96294666,
      "active_space_exact_hartree": -74.96419529,
      "full_fci_hartree": -75.01243743,
      "nuclear_repulsion_hartree": 9.19391316,
      "constant_shift_hartree": -82.49421503,
      "mappers": {
        "jordan_wigner": {
          "qubits": 4,
          "pauli_terms": 15
        },
        "parity_two_qubit_reduced": {
          "qubits": 2,
          "pauli_terms": 5
        },
        "bravyi_kitaev": {
          "qubits": 4,
          "pauli_terms": 15
        }
      },
      "pauli_parity_2q": [
        {
          "pauli": "II",
          "coeff": -1.14132827
        },
        {
          "pauli": "IZ",
          "coeff": 0.2980818
        },
        {
          "pauli": "ZI",
          "coeff": -0.2980818
        },
        {
          "pauli": "ZZ",
          "coeff": -0.07484707
        },
        {
          "pauli": "XX",
          "coeff": 0.03860494
        }
      ],
      "excited_states_hartree": [
        -74.96419529,
        -74.55508214,
        -74.47787227,
        -73.76937082
      ]
    }
  },
  "reaction_barrier": {
    "reaction": "H + H2 -> H2 + H (collinear exchange)",
    "basis": "sto-3g",
    "method": "PySCF UHF & ROHF (spin=1 doublet)",
    "reactant_energy_hartree": -1.58354782,
    "barrier_height_kcal_mol": 23.011,
    "transition_state": {
      "r1_angstrom": 0.93,
      "r2_angstrom": 0.93,
      "coord_angstrom": 0.0
    },
    "profile": [
      {
        "coord_angstrom": -2.265,
        "r1_angstrom": 0.735,
        "r2_angstrom": 3.0,
        "uhf_hartree": -1.58354782,
        "rohf_hartree": -1.5835478,
        "rel_kcal_mol": 0.0
      },
      {
        "coord_angstrom": -1.46,
        "r1_angstrom": 0.74,
        "r2_angstrom": 2.2,
        "uhf_hartree": -1.58237254,
        "rohf_hartree": -1.58236689,
        "rel_kcal_mol": 0.737
      },
      {
        "coord_angstrom": -0.945,
        "r1_angstrom": 0.755,
        "r2_angstrom": 1.7,
        "uhf_hartree": -1.57710063,
        "rohf_hartree": -1.57693716,
        "rel_kcal_mol": 4.046
      },
      {
        "coord_angstrom": -0.565,
        "r1_angstrom": 0.785,
        "r2_angstrom": 1.35,
        "uhf_hartree": -1.5658799,
        "rohf_hartree": -1.56432407,
        "rel_kcal_mol": 11.087
      },
      {
        "coord_angstrom": -0.28,
        "r1_angstrom": 0.84,
        "r2_angstrom": 1.12,
        "uhf_hartree": -1.55315609,
        "rohf_hartree": -1.54651955,
        "rel_kcal_mol": 19.071
      },
      {
        "coord_angstrom": 0.0,
        "r1_angstrom": 0.93,
        "r2_angstrom": 0.93,
        "uhf_hartree": -1.5468775,
        "rohf_hartree": -1.53266301,
        "rel_kcal_mol": 23.011
      },
      {
        "coord_angstrom": 0.28,
        "r1_angstrom": 1.12,
        "r2_angstrom": 0.84,
        "uhf_hartree": -1.55315609,
        "rohf_hartree": -1.54651955,
        "rel_kcal_mol": 19.071
      },
      {
        "coord_angstrom": 0.565,
        "r1_angstrom": 1.35,
        "r2_angstrom": 0.785,
        "uhf_hartree": -1.5658799,
        "rohf_hartree": -1.56432407,
        "rel_kcal_mol": 11.087
      },
      {
        "coord_angstrom": 0.945,
        "r1_angstrom": 1.7,
        "r2_angstrom": 0.755,
        "uhf_hartree": -1.57710063,
        "rohf_hartree": -1.57693716,
        "rel_kcal_mol": 4.046
      },
      {
        "coord_angstrom": 1.46,
        "r1_angstrom": 2.2,
        "r2_angstrom": 0.74,
        "uhf_hartree": -1.58237254,
        "rohf_hartree": -1.58236689,
        "rel_kcal_mol": 0.737
      },
      {
        "coord_angstrom": 2.265,
        "r1_angstrom": 3.0,
        "r2_angstrom": 0.735,
        "uhf_hartree": -1.58354782,
        "rohf_hartree": -1.5835478,
        "rel_kcal_mol": 0.0
      }
    ],
    "note": "Exact literature barrier for H+H2 is ~9.6 kcal/mol; STO-3G UHF overestimates the barrier due to minimal basis set."
  },
  "lattice_models": {
    "fermi_hubbard_2site": {
      "sites": 2,
      "t": 1.0,
      "U": 4.0,
      "qubits_jw": 4,
      "pauli_terms": 11,
      "exact_ground_energy": -1.0,
      "low_eigenvalues": [
        -1.0,
        -1.0,
        -0.82842712,
        0.0
      ]
    },
    "heisenberg_4site": {
      "sites": 4,
      "J": [
        1.0,
        1.0,
        1.0
      ],
      "qubits": 8,
      "pauli_terms": 36,
      "exact_ground_energy": -1.6160254,
      "low_eigenvalues": [
        -1.6160254,
        -1.0,
        -1.0,
        -1.0
      ]
    },
    "ising_4site": {
      "sites": 4,
      "J": -1.0,
      "h": -1.0,
      "qubits": 8,
      "pauli_terms": 20,
      "exact_ground_energy": -2.09419966,
      "low_eigenvalues": [
        -2.09419966,
        -1.56244271,
        -1.56244271,
        -1.56244271
      ]
    },
    "deuteron_n2_mev": {
      "basis_size": 2,
      "unit": "MeV",
      "qubits": 2,
      "pauli_terms": 5,
      "exact_ground_energy_mev": -1.74916122,
      "reference_literature_mev": -1.74916,
      "note": "Dumitrescu et al. PRL 120, 210501 (2018) / qiskit-nature tutorial 12 EFT Hamiltonian (\u0127\u03c9 = 7 MeV).",
      "low_eigenvalues_mev": [
        -1.74916122,
        0.0,
        11.813418,
        13.56257922
      ],
      "pauli_2q": [
        {
          "pauli": "ZI",
          "coeff": -6.125
        },
        {
          "pauli": "II",
          "coeff": 5.906709
        },
        {
          "pauli": "XX",
          "coeff": -2.143304
        },
        {
          "pauli": "YY",
          "coeff": -2.143304
        },
        {
          "pauli": "IZ",
          "coeff": 0.218291
        }
      ]
    }
  }
};

export default CHEM_BIO_PRESETS;
