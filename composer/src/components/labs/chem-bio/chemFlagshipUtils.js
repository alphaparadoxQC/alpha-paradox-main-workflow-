import { qasmToCircuit } from '../../../quantum-engine/qasm-parser';
import { useCircuitStore } from '../../../stores/circuitStore';

export function downloadCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadText(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function openQasmInComposer(qasm, circuitName, navigate) {
  if (!qasm) return;
  try {
    const circ = qasmToCircuit(qasm);
    circ.name = circuitName;
    useCircuitStore.getState().setCircuit(circ);
    if (navigate) navigate('/composer');
  } catch {
    downloadText(`${circuitName.replace(/[^a-zA-Z0-9_-]/g, '_')}.qasm`, qasm);
  }
}
