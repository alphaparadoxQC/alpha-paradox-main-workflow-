/**
 * Qiskit-style Unicode Box-Drawing Text Circuit Renderer
 * ====================================================
 * Renders a circuit's gate sequence into crisp monospace Unicode diagrams
 * matching Qiskit's `print(qc)` / `qc.draw('text')` output.
 */

const BOX_GATES_SINGLE = new Set([
  'H', 'X', 'Y', 'Z', 'S', 'Sdg', 'T', 'Tdg', '√X', 'SX',
  'RX', 'RY', 'RZ', 'P', 'U', 'RESET'
]);

function formatAngle(val) {
  if (val === undefined || val === null) return '';
  if (typeof val === 'string') return val;
  if (typeof val !== 'number' || Number.isNaN(val)) return String(val);

  // Express clean multiples of π when close
  const piRatio = val / Math.PI;
  const fractions = [
    [1, 1, 'π'], [-1, 1, '-π'],
    [1, 2, 'π/2'], [-1, 2, '-π/2'],
    [1, 3, 'π/3'], [-1, 3, '-π/3'],
    [1, 4, 'π/4'], [-1, 4, '-π/4'],
    [1, 8, 'π/8'], [-1, 8, '-π/8'],
    [2, 3, '2π/3'], [3, 4, '3π/4'],
    [2, 1, '2π'], [-2, 1, '-2π']
  ];
  for (const [num, den, label] of fractions) {
    if (Math.abs(piRatio - num / den) < 1e-4) return label;
  }
  return Number.isInteger(val) ? String(val) : val.toFixed(2).replace(/\.?0+$/, '');
}

function gateDisplayLabel(op) {
  const g = (op.gate || '').toUpperCase();
  const params = op.params || [];
  if (op.label) return op.label;
  if (g === 'SDG') return 'Sdg';
  if (g === 'TDG') return 'Tdg';
  if (g === 'SX') return '√X';
  if (g === 'RESET') return '|0⟩';
  if (['RX', 'RY', 'RZ', 'P', 'CP', 'CRX', 'CRY', 'CRZ', 'RXX', 'RYY', 'RZZ'].includes(g)) {
    const base = g.startsWith('C') ? g.slice(1) : g;
    const prettyBase = base[0] + base.slice(1).toLowerCase();
    const arg = params.length > 0 ? formatAngle(params[0]) : 'θ';
    return `${prettyBase}(${arg})`;
  }
  if (g === 'U') {
    const args = params.slice(0, 3).map(formatAngle).join(',');
    return `U(${args || 'θ,φ,λ'})`;
  }
  return op.gate;
}

/**
 * Layer operations left-to-right preventing vertical wire collisions.
 */
function buildColumns(operations, numQubits) {
  const usedCol = new Array(numQubits).fill(-1);
  const columns = [];

  for (const op of operations) {
    const qubits = (op.qubits || []).filter((q) => q >= 0 && q < numQubits);
    if (qubits.length === 0) continue;

    const minQ = Math.min(...qubits);
    const maxQ = op.gate === 'MEASURE'
      ? numQubits - 1
      : Math.max(...qubits);

    let maxUsed = -1;
    for (let q = minQ; q <= maxQ; q++) {
      if (usedCol[q] > maxUsed) maxUsed = usedCol[q];
    }

    const col = maxUsed + 1;
    for (let q = minQ; q <= maxQ; q++) {
      usedCol[q] = col;
    }

    if (!columns[col]) columns[col] = [];
    columns[col].push({ ...op, qubits });
  }

  return columns;
}

/**
 * Compute required character width for each column.
 */
function opWidth(op) {
  const g = (op.gate || '').toUpperCase();
  if (g === 'BARRIER') return 3;
  if (g === 'MEASURE') return 3;
  if (g === 'SWAP' || g === 'CZ') return 3;
  if (g === 'CSWAP') return 3;

  if (g === 'COMPOSITE' || op.qubits.length >= 2 && (g === 'RXX' || g === 'RYY' || g === 'RZZ' || op.isBlock)) {
    const text = gateDisplayLabel(op);
    const maxPinLen = String(Math.max(0, op.qubits.length - 1)).length;
    return Math.max(5, maxPinLen + 1 + text.length + 3);
  }

  if (g === 'CX' || g === 'CCX' || g === 'MCX') return 5;
  if (g === 'CY' || g === 'CH') return 5;
  if (['CP', 'CRX', 'CRY', 'CRZ'].includes(g)) {
    return Math.max(5, gateDisplayLabel(op).length + 4);
  }

  const label = gateDisplayLabel(op);
  if (BOX_GATES_SINGLE.has(g) || label.length >= 1) {
    return Math.max(5, label.length + 4);
  }
  return 5;
}

function createGrid(rows, cols) {
  return Array.from({ length: rows }, () => new Array(cols).fill(' '));
}

function setChar(grid, r, c, ch) {
  if (r < 0 || r >= grid.length || c < 0 || c >= grid[0].length) return;
  const cur = grid[r][c];

  // Merge box seams cleanly when adjacent vertical gates share a border row
  if ((cur === '└' && ch === '┌') || (cur === '┌' && ch === '└')) {
    grid[r][c] = '├';
    return;
  }
  if ((cur === '┘' && ch === '┐') || (cur === '┐' && ch === '┘')) {
    grid[r][c] = '┤';
    return;
  }
  if (cur === '│' && ch === '─') {
    grid[r][c] = '┼';
    return;
  }
  if (cur === '─' && ch === '│') {
    grid[r][c] = '┼';
    return;
  }
  if ((cur === '║' && ch === '─') || (cur === '─' && ch === '║')) {
    grid[r][c] = '╫';
    return;
  }
  if ((cur === '═' && ch === '║') || (cur === '║' && ch === '═')) {
    grid[r][c] = '╬';
    return;
  }
  if (cur === '═' && ch === '╩') {
    grid[r][c] = '╩';
    return;
  }

  grid[r][c] = ch;
}

function drawTextCentered(grid, r, x0, width, text, wireFill = null) {
  if (wireFill) {
    for (let c = x0; c < x0 + width; c++) {
      setChar(grid, r, c, wireFill);
    }
  }
  const padLeft = Math.floor((width - text.length) / 2);
  for (let i = 0; i < text.length; i++) {
    grid[r][x0 + padLeft + i] = text[i];
  }
}

function drawVerticalLine(grid, rTop, rBot, c, ch = '│') {
  for (let r = rTop + 1; r < rBot; r++) {
    const existing = grid[r][c];
    if (existing === '─') grid[r][c] = ch === '║' ? '╫' : '┼';
    else if (existing === '═') grid[r][c] = ch === '║' ? '╬' : '┼';
    else if (existing === ' ') grid[r][c] = ch;
  }
}

function drawSingleBox(grid, qRow, x0, boxW, label) {
  const topR = qRow - 1;
  const botR = qRow + 1;
  const innerW = boxW - 2;

  setChar(grid, topR, x0, '┌');
  for (let i = 1; i <= innerW; i++) setChar(grid, topR, x0 + i, '─');
  setChar(grid, topR, x0 + boxW - 1, '┐');

  grid[qRow][x0] = '┤';
  const padL = Math.floor((innerW - label.length) / 2);
  for (let i = 0; i < innerW; i++) grid[qRow][x0 + 1 + i] = ' ';
  for (let i = 0; i < label.length; i++) grid[qRow][x0 + 1 + padL + i] = label[i];
  grid[qRow][x0 + boxW - 1] = '├';

  setChar(grid, botR, x0, '└');
  for (let i = 1; i <= innerW; i++) setChar(grid, botR, x0 + i, '─');
  setChar(grid, botR, x0 + boxW - 1, '┘');
}

function drawBlockGate(grid, qubits, x0, boxW, label) {
  const qMin = Math.min(...qubits);
  const qMax = Math.max(...qubits);
  const topR = 2 * qMin;
  const botR = 2 * qMax + 2;
  const innerW = boxW - 2;
  const qSet = new Set(qubits);

  setChar(grid, topR, x0, '┌');
  for (let i = 1; i <= innerW; i++) setChar(grid, topR, x0 + i, '─');
  setChar(grid, topR, x0 + boxW - 1, '┐');

  // Clear interior seam rows
  for (let r = topR + 1; r < botR; r++) {
    grid[r][x0] = '│';
    for (let i = 1; i <= innerW; i++) grid[r][x0 + i] = ' ';
    grid[r][x0 + boxW - 1] = '│';
  }

  // Label vertically centered row
  const midQ = qubits[Math.floor(qubits.length / 2)];
  const midR = 2 * midQ + 1;
  const maxPinLen = String(Math.max(0, qubits.length - 1)).length;

  for (let q = qMin; q <= qMax; q++) {
    const r = 2 * q + 1;
    if (qSet.has(q)) {
      const pinIdx = qubits.indexOf(q);
      grid[r][x0] = '┤';
      grid[r][x0 + boxW - 1] = '├';
      const pinStr = String(pinIdx);
      for (let i = 0; i < pinStr.length; i++) {
        grid[r][x0 + 1 + i] = pinStr[i];
      }
      if (r === midR) {
        const startOffset = 1 + maxPinLen + 1;
        const avail = innerW - (maxPinLen + 1);
        const shift = Math.max(0, Math.floor((avail - label.length) / 2));
        for (let i = 0; i < label.length && startOffset + shift + i < x0 + boxW - 1; i++) {
          grid[r][x0 + startOffset + shift + i] = label[i];
        }
      }
    } else {
      // Non-participating wire passes straight behind box edges
      grid[r][x0] = '│';
      grid[r][x0 + boxW - 1] = '│';
    }
  }

  setChar(grid, botR, x0, '└');
  for (let i = 1; i <= innerW; i++) setChar(grid, botR, x0 + i, '─');
  setChar(grid, botR, x0 + boxW - 1, '┘');
}

/**
 * Draw a circuit object as a Qiskit-style Unicode text diagram.
 */
export function drawCircuitText({
  numQubits = 1,
  numClbits = 0,
  qubitLabels = null,
  operations = []
}) {
  const nQ = Math.max(1, numQubits);
  const nC = Math.max(0, numClbits);
  const columns = buildColumns(operations, nQ);

  // Prefix column labels: q_0:, q_1:, ..., c: N/
  const qPrefixes = Array.from({ length: nQ }, (_, i) => {
    const lbl = qubitLabels && qubitLabels[i] ? qubitLabels[i] : `q_${i}`;
    return `${lbl}: `;
  });
  const cPrefix = nC > 0 ? `c: ${nC}/` : '';
  const prefixWidth = Math.max(
    ...qPrefixes.map((p) => p.length),
    cPrefix.length
  );

  const colWidths = columns.map((ops) => {
    let w = 3;
    for (const op of ops) {
      w = Math.max(w, opWidth(op));
    }
    return w;
  });

  // 1 separator dash between columns, trailing 2 dashes
  const colStarts = [];
  let cursor = prefixWidth;
  for (let c = 0; c < colWidths.length; c++) {
    cursor += 1; // 1 wire char gap before column
    colStarts[c] = cursor;
    cursor += colWidths[c];
  }
  const totalWidth = Math.max(cursor + 2, prefixWidth + 6);
  const totalRows = nC > 0 ? 2 * nQ + 3 : 2 * nQ + 1;
  const grid = createGrid(totalRows, totalWidth);

  // Write labels and base wires
  for (let q = 0; q < nQ; q++) {
    const r = 2 * q + 1;
    const p = qPrefixes[q].padStart(prefixWidth, ' ');
    for (let i = 0; i < prefixWidth; i++) grid[r][i] = p[i];
    for (let x = prefixWidth; x < totalWidth; x++) grid[r][x] = '─';
  }

  const cWireRow = 2 * nQ + 1;
  const cIndexRow = 2 * nQ + 2;
  if (nC > 0) {
    const p = cPrefix.padStart(prefixWidth, ' ');
    for (let i = 0; i < prefixWidth; i++) grid[cWireRow][i] = p[i];
    for (let x = prefixWidth; x < totalWidth; x++) grid[cWireRow][x] = '═';
  }

  // Render operations column by column
  for (let colIdx = 0; colIdx < columns.length; colIdx++) {
    const ops = columns[colIdx];
    const colW = colWidths[colIdx];
    const colX = colStarts[colIdx];

    for (const op of ops) {
      const g = (op.gate || '').toUpperCase();
      const qs = op.qubits;

      if (g === 'BARRIER') {
        const qMin = Math.min(...qs);
        const qMax = Math.max(...qs);
        const centerX = colX + Math.floor(colW / 2);
        for (let r = 2 * qMin + 1; r <= 2 * qMax + 1; r++) {
          if (r % 2 === 1) {
            if (qs.includes((r - 1) / 2)) grid[r][centerX] = '░';
          } else {
            grid[r][centerX] = '░';
          }
        }
        continue;
      }

      if (g === 'MEASURE') {
        const q = qs[0];
        const qRow = 2 * q + 1;
        const boxW = 3;
        const boxX = colX + Math.floor((colW - boxW) / 2);
        drawSingleBox(grid, qRow, boxX, boxW, 'M');
        const lineX = boxX + 1;
        if (nC > 0) {
          grid[qRow + 1][lineX] = '└' === grid[qRow + 1][lineX] ? '└' : '╥';
          // Bottom of M box directly uses └╥┘
          grid[qRow + 1][boxX] = '└';
          grid[qRow + 1][lineX] = '╥';
          grid[qRow + 1][boxX + 2] = '┘';
          drawVerticalLine(grid, qRow + 1, cWireRow, lineX, '║');
          grid[cWireRow][lineX] = '╩';
          const clIdx = op.clbits && op.clbits.length > 0 ? op.clbits[0] : 0;
          const clStr = String(clIdx);
          for (let i = 0; i < clStr.length && lineX + i < totalWidth; i++) {
            grid[cIndexRow][lineX + i] = clStr[i];
          }
        }
        continue;
      }

      if (g === 'COMPOSITE' || op.isBlock || g === 'RXX' || g === 'RYY' || g === 'RZZ') {
        const label = gateDisplayLabel(op);
        const boxW = colW;
        drawBlockGate(grid, qs, colX, boxW, label);
        continue;
      }

      if (g === 'SWAP') {
        const [q1, q2] = qs;
        const centerX = colX + Math.floor(colW / 2);
        grid[2 * q1 + 1][centerX] = 'X';
        grid[2 * q2 + 1][centerX] = 'X';
        drawVerticalLine(grid, 2 * Math.min(q1, q2) + 1, 2 * Math.max(q1, q2) + 1, centerX, '│');
        continue;
      }

      if (g === 'CSWAP') {
        const [ctrl, q1, q2] = qs;
        const centerX = colX + Math.floor(colW / 2);
        grid[2 * ctrl + 1][centerX] = '■';
        grid[2 * q1 + 1][centerX] = 'X';
        grid[2 * q2 + 1][centerX] = 'X';
        const qMin = Math.min(ctrl, q1, q2);
        const qMax = Math.max(ctrl, q1, q2);
        drawVerticalLine(grid, 2 * qMin + 1, 2 * qMax + 1, centerX, '│');
        continue;
      }

      if (g === 'CZ') {
        const [c1, c2] = qs;
        const centerX = colX + Math.floor(colW / 2);
        grid[2 * c1 + 1][centerX] = '■';
        grid[2 * c2 + 1][centerX] = '■';
        drawVerticalLine(grid, 2 * Math.min(c1, c2) + 1, 2 * Math.max(c1, c2) + 1, centerX, '│');
        continue;
      }

      if (g === 'CX' || g === 'CCX' || g === 'MCX' || g === 'CY' || g === 'CH' || ['CP', 'CRX', 'CRY', 'CRZ'].includes(g)) {
        const ctrls = qs.slice(0, -1);
        const tgt = qs[qs.length - 1];
        const centerX = colX + Math.floor(colW / 2);
        const tgtLabel = g === 'CX' || g === 'CCX' || g === 'MCX'
          ? 'X'
          : (g === 'CY' ? 'Y' : (g === 'CH' ? 'H' : gateDisplayLabel(op)));
        const boxW = Math.max(5, tgtLabel.length + 4);
        const boxX = colX + Math.floor((colW - boxW) / 2);

        const qMin = Math.min(...qs);
        const qMax = Math.max(...qs);
        drawVerticalLine(grid, 2 * qMin + 1, 2 * qMax + 1, centerX, '│');

        for (const c of ctrls) {
          grid[2 * c + 1][centerX] = '■';
        }
        drawSingleBox(grid, 2 * tgt + 1, boxX, boxW, tgtLabel);
        continue;
      }

      // Standard single-qubit gate
      const q = qs[0];
      const label = gateDisplayLabel(op);
      const boxW = Math.max(5, label.length + 4);
      const boxX = colX + Math.floor((colW - boxW) / 2);
      drawSingleBox(grid, 2 * q + 1, boxX, boxW, label);
    }
  }

  // Trim trailing whitespace on each line and omit blank seam lines if trailing space only
  const lines = grid.map((row) => row.join('').replace(/\s+$/, ''));
  while (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines.join('\n');
}

