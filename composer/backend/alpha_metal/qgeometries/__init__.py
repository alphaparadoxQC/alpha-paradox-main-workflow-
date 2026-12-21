# Derived from Qiskit Metal (originally part of Qiskit).
#
# (C) Copyright IBM 2017, 2021.
# Modified by Alpha Paradox (adapted for alpha_metal).
#
# This code is licensed under the Apache License, Version 2.0. You may
# obtain a copy of this license in the LICENSE.txt file in the root directory
# of this source tree or at http://www.apache.org/licenses/LICENSE-2.0.
#
# Any modifications or derivative works of this code must retain this
# copyright notice, and modified files need to carry a notice indicating
# that they have been altered from the originals.
"""
=================================================
QGeometryTables (:mod:`alpha_metal.qgeometries`)
=================================================

.. currentmodule:: alpha_metal.qgeometries

This modules defines and handles everything related to the qgeometry abstraction.

QGeometryTables
---------------

.. autosummary::
    :toctree: .

    QGeometryTables

"""

from alpha_metal.qgeometries.qgeometries_handler import (
    is_qgeometry_table,
    QGeometryTables,
    ELEMENT_COLUMNS,
)

__all__ = [
    "QGeometryTables",
    "is_qgeometry_table",
    "ELEMENT_COLUMNS",
]
