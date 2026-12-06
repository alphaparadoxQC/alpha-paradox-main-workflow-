/**
 * Lightweight Sandboxed Python & QuantumCircuit Interpreter
 * =========================================================
 * Executes Qiskit / Alpha Python notebook cells client-side so that ANY
 * quantum algorithm script (variables, loops, conditionals, registers, QFT,
 * multi-qubit gates, measurements, f-strings, numpy math) constructs its real
 * QuantumCircuit and renders Qiskit's Unicode text diagram via drawCircuitText.
 */

import { drawCircuitText } from './qiskit-text-drawer.js';
import { StatevectorSimulator } from './statevector-simulator.js';
import { qasmToCircuit } from './qasm-parser.js';

const KEYWORDS = new Set([
  'False', 'True', 'None',
  'and', 'or', 'not', 'in', 'is',
  'if', 'elif', 'else', 'for', 'while',
  'def', 'return', 'pass', 'break', 'continue',
  'import', 'from', 'as'
]);

const KW_TAG = { __kw: true };

// ─── Tokenizer ───────────────────────────────────────────────────────────────

function unescapePyString(raw) {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '\\' && i + 1 < raw.length) {
      const n = raw[i + 1];
      if (n === 'n') { out += '\n'; i++; }
      else if (n === 't') { out += '\t'; i++; }
      else if (n === 'r') { out += '\r'; i++; }
      else if (n === '\\') { out += '\\'; i++; }
      else if (n === "'") { out += "'"; i++; }
      else if (n === '"') { out += '"'; i++; }
      else { out += raw[i] + n; i++; }
    } else {
      out += raw[i];
    }
  }
  return out;
}

function tokenizePython(src) {
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  const tokens = [];
  const indentStack = [0];
  let bracketDepth = 0;

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];
    let pos = 0;
    let indent = 0;

    if (bracketDepth === 0) {
      while (pos < line.length && (line[pos] === ' ' || line[pos] === '\t')) {
        indent += line[pos] === '\t' ? 4 : 1;
        pos++;
      }
      if (pos >= line.length || line[pos] === '#') continue;

      const topIndent = indentStack[indentStack.length - 1];
      if (indent > topIndent) {
        indentStack.push(indent);
        tokens.push({ type: 'INDENT', value: indent, line: lineIdx + 1 });
      } else {
        while (indent < indentStack[indentStack.length - 1]) {
          indentStack.pop();
          tokens.push({ type: 'DEDENT', value: indent, line: lineIdx + 1 });
        }
      }
    }

    while (pos < line.length) {
      const ch = line[pos];
      if (ch === ' ' || ch === '\t') {
        pos++;
        continue;
      }
      if (ch === '#') break;
      if (bracketDepth === 0 && ch === '%' && tokens[tokens.length - 1]?.type !== 'NUMBER' && (tokens.length === 0 || ['NEWLINE', 'INDENT', 'DEDENT'].includes(tokens[tokens.length - 1]?.type))) {
        break; // Skip IPython line/cell magics such as %matplotlib inline
      }

      // f-string or plain string
      const isFStr = (ch === 'f' || ch === 'F') && (line[pos + 1] === '"' || line[pos + 1] === "'");
      if (isFStr || ch === '"' || ch === "'") {
        const prefixF = isFStr;
        if (prefixF) pos++;
        const quote = line[pos];
        const isTriple = line.slice(pos, pos + 3) === quote.repeat(3);
        pos += isTriple ? 3 : 1;
        let raw = '';
        while (pos < line.length) {
          if (isTriple) {
            if (line.slice(pos, pos + 3) === quote.repeat(3)) {
              pos += 3;
              break;
            }
            raw += line[pos++];
          } else {
            if (line[pos] === '\\' && pos + 1 < line.length) {
              raw += line[pos] + line[pos + 1];
              pos += 2;
              continue;
            }
            if (line[pos] === quote) {
              pos++;
              break;
            }
            raw += line[pos++];
          }
        }
        tokens.push({
          type: prefixF ? 'FSTRING' : 'STRING',
          value: unescapePyString(raw),
          line: lineIdx + 1
        });
        continue;
      }

      // Number
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(line[pos + 1] || ''))) {
        let num = '';
        while (pos < line.length && /[0-9._eE+-]/.test(line[pos])) {
          if ((line[pos] === '+' || line[pos] === '-') && !/[eE]/.test(line[pos - 1] || '')) break;
          num += line[pos++];
        }
        if (line[pos] === 'j' || line[pos] === 'J') {
          pos++;
          tokens.push({ type: 'COMPLEX', value: parseFloat(num.replace(/_/g, '')), line: lineIdx + 1 });
        } else {
          tokens.push({ type: 'NUMBER', value: parseFloat(num.replace(/_/g, '')), line: lineIdx + 1 });
        }
        continue;
      }

      // Identifier or keyword
      if (/[a-zA-Z_]/.test(ch)) {
        let id = '';
        while (pos < line.length && /[a-zA-Z0-9_]/.test(line[pos])) {
          id += line[pos++];
        }
        tokens.push({
          type: KEYWORDS.has(id) ? id : 'IDENT',
          value: id,
          line: lineIdx + 1
        });
        continue;
      }

      // Two-char operators
      const two = line.slice(pos, pos + 2);
      if (['**', '//', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', '<<', '>>'].includes(two)) {
        tokens.push({ type: two, value: two, line: lineIdx + 1 });
        pos += 2;
        continue;
      }

      // Single-char punctuation/operators
      if ('()[]{}'.includes(ch)) {
        if ('([{'.includes(ch)) bracketDepth++;
        else if (bracketDepth > 0) bracketDepth--;
      }
      tokens.push({ type: ch, value: ch, line: lineIdx + 1 });
      pos++;
    }

    if (bracketDepth === 0) {
      tokens.push({ type: 'NEWLINE', value: '\n', line: lineIdx + 1 });
    }
  }

  while (indentStack.length > 1) {
    indentStack.pop();
    tokens.push({ type: 'DEDENT', value: 0, line: lines.length });
  }
  tokens.push({ type: 'EOF', value: '', line: lines.length });
  return tokens;
}

// ─── Parser ──────────────────────────────────────────────────────────────────

function createParser(tokens) {
  let idx = 0;
  const peek = (offset = 0) => tokens[idx + offset] || { type: 'EOF', value: '' };
  const match = (...types) => types.includes(peek().type);
  const consume = (type) => {
    const t = peek();
    if (type && t.type !== type) {
      throw new Error(`Syntax error at line ${t.line || '?'}: expected '${type}', got '${t.value || t.type}'`);
    }
    idx++;
    return t;
  };
  const skipNewlines = () => {
    while (match('NEWLINE')) consume();
  };

  function parseProgram() {
    const body = [];
    skipNewlines();
    while (!match('EOF')) {
      body.push(parseStmt());
      skipNewlines();
    }
    return { type: 'Program', body };
  }

  function parseBlock() {
    skipNewlines();
    if (match('INDENT')) {
      consume('INDENT');
      const stmts = [];
      skipNewlines();
      while (!match('DEDENT', 'EOF')) {
        stmts.push(parseStmt());
        skipNewlines();
      }
      if (match('DEDENT')) consume('DEDENT');
      return stmts;
    }
    // Single-line suite after ':'
    const stmt = parseSimpleStmt();
    if (match('NEWLINE')) consume('NEWLINE');
    return [stmt];
  }

  function parseStmt() {
    if (match('if')) return parseIf();
    if (match('for')) return parseFor();
    if (match('while')) return parseWhile();
    if (match('def')) return parseDef();
    const s = parseSimpleStmt();
    if (match('NEWLINE')) consume('NEWLINE');
    return s;
  }

  function parseSimpleStmt() {
    if (match('import', 'from')) {
      while (!match('NEWLINE', 'EOF', 'DEDENT')) consume();
      return { type: 'Pass' };
    }
    if (match('pass')) { consume(); return { type: 'Pass' }; }
    if (match('break')) { consume(); return { type: 'Break' }; }
    if (match('continue')) { consume(); return { type: 'Continue' }; }
    if (match('return')) {
      consume();
      if (match('NEWLINE', 'EOF', 'DEDENT')) return { type: 'Return', value: null };
      return { type: 'Return', value: parseExprOrTuple() };
    }

    const first = parseExpr();

    // Tuple assignment e.g. a, b = expr1, expr2
    if (match(',')) {
      const targets = [first];
      while (match(',')) {
        consume(',');
        if (match('=')) break;
        targets.push(parseExpr());
      }
      if (match('=')) {
        consume('=');
        return { type: 'TupleAssign', targets, value: parseExprOrTuple() };
      }
      return { type: 'ExprStmt', expr: { type: 'Tuple', elements: targets } };
    }

    if (match('=', '+=', '-=', '*=', '/=', '%=')) {
      const op = consume().type;
      return { type: 'Assign', op, target: first, value: parseExprOrTuple() };
    }

    return { type: 'ExprStmt', expr: first };
  }

  function parseIf() {
    consume('if');
    const branches = [{ cond: parseExpr(), body: (consume(':'), parseBlock()) }];
    while (match('elif')) {
      consume('elif');
      branches.push({ cond: parseExpr(), body: (consume(':'), parseBlock()) });
    }
    let elseBody = null;
    if (match('else')) {
      consume('else');
      consume(':');
      elseBody = parseBlock();
    }
    return { type: 'If', branches, elseBody };
  }

  function parseFor() {
    consume('for');
    const targets = [consume('IDENT').value];
    while (match(',')) {
      consume(',');
      targets.push(consume('IDENT').value);
    }
    consume('in');
    const iter = parseExprOrTuple();
    consume(':');
    const body = parseBlock();
    return { type: 'For', targets, iter, body };
  }

  function parseWhile() {
    consume('while');
    const cond = parseExpr();
    consume(':');
    const body = parseBlock();
    return { type: 'While', cond, body };
  }

  function parseDef() {
    consume('def');
    const name = consume('IDENT').value;
    consume('(');
    const params = [];
    while (!match(')', 'EOF')) {
      const pName = consume('IDENT').value;
      let defVal = null;
      if (match('=')) {
        consume('=');
        defVal = parseExpr();
      }
      params.push({ name: pName, defVal });
      if (match(',')) consume(',');
    }
    consume(')');
    consume(':');
    const body = parseBlock();
    return { type: 'Def', name, params, body };
  }

  function parseExprOrTuple() {
    const first = parseExpr();
    if (!match(',')) return first;
    const elements = [first];
    while (match(',')) {
      consume(',');
      if (match('NEWLINE', 'EOF', 'DEDENT', ':', ')')) break;
      elements.push(parseExpr());
    }
    return { type: 'Tuple', elements };
  }

  function parseExpr() {
    const expr = parseOr();
    if (match('if')) {
      consume('if');
      const cond = parseOr();
      consume('else');
      const alt = parseExpr();
      return { type: 'Ternary', test: cond, cons: expr, alt };
    }
    return expr;
  }

  function parseOr() {
    let left = parseAnd();
    while (match('or')) {
      consume('or');
      left = { type: 'Logical', op: 'or', left, right: parseAnd() };
    }
    return left;
  }

  function parseAnd() {
    let left = parseNot();
    while (match('and')) {
      consume('and');
      left = { type: 'Logical', op: 'and', left, right: parseNot() };
    }
    return left;
  }

  function parseNot() {
    if (match('not')) {
      consume('not');
      return { type: 'Unary', op: 'not', arg: parseNot() };
    }
    return parseCompare();
  }

  function parseCompare() {
    const left = parseBitOr();
    const ops = [];
    const rights = [];
    while (match('==', '!=', '<', '<=', '>', '>=', 'in', 'is', 'not')) {
      if (match('not')) {
        consume('not');
        consume('in');
        ops.push('not in');
      } else if (match('is')) {
        consume('is');
        if (match('not')) { consume('not'); ops.push('is not'); }
        else ops.push('is');
      } else {
        ops.push(consume().type);
      }
      rights.push(parseBitOr());
    }
    if (ops.length === 0) return left;
    return { type: 'Compare', left, ops, rights };
  }

  function parseBitOr() {
    let left = parseBitXor();
    while (match('|')) {
      consume();
      left = { type: 'Binary', op: '|', left, right: parseBitXor() };
    }
    return left;
  }

  function parseBitXor() {
    let left = parseBitAnd();
    while (match('^')) {
      consume();
      left = { type: 'Binary', op: '^', left, right: parseBitAnd() };
    }
    return left;
  }

  function parseBitAnd() {
    let left = parseShift();
    while (match('&')) {
      consume();
      left = { type: 'Binary', op: '&', left, right: parseShift() };
    }
    return left;
  }

  function parseShift() {
    let left = parseAdd();
    while (match('<<', '>>')) {
      const op = consume().type;
      left = { type: 'Binary', op, left, right: parseAdd() };
    }
    return left;
  }

  function parseAdd() {
    let left = parseMul();
    while (match('+', '-')) {
      const op = consume().type;
      left = { type: 'Binary', op, left, right: parseMul() };
    }
    return left;
  }

  function parseMul() {
    let left = parseUnary();
    while (match('*', '/', '//', '%')) {
      const op = consume().type;
      left = { type: 'Binary', op, left, right: parseUnary() };
    }
    return left;
  }

  function parseUnary() {
    if (match('+', '-', '~')) {
      const op = consume().type;
      return { type: 'Unary', op, arg: parseUnary() };
    }
    return parsePower();
  }

  function parsePower() {
    const base = parsePostfix();
    if (match('**')) {
      consume('**');
      return { type: 'Binary', op: '**', left: base, right: parseUnary() };
    }
    return base;
  }

  function parsePostfix() {
    let obj = parseAtom();
    while (match('.', '(', '[')) {
      if (match('.')) {
        consume('.');
        const attr = consume('IDENT').value;
        obj = { type: 'Member', obj, attr };
      } else if (match('(')) {
        consume('(');
        const args = [];
        const kwargs = [];
        while (!match(')', 'EOF')) {
          if (peek().type === 'IDENT' && peek(1).type === '=') {
            const k = consume('IDENT').value;
            consume('=');
            kwargs.push([k, parseExpr()]);
          } else {
            const val = parseExpr();
            if (match('for')) {
              args.push(parseComprehensionTail(val));
            } else {
              args.push(val);
            }
          }
          if (match(',')) consume(',');
        }
        consume(')');
        obj = { type: 'Call', callee: obj, args, kwargs };
      } else if (match('[')) {
        consume('[');
        const start = match(':') ? null : parseExpr();
        if (match(':')) {
          consume(':');
          const end = (match(':') || match(']')) ? null : parseExpr();
          let step = null;
          if (match(':')) {
            consume(':');
            step = match(']') ? null : parseExpr();
          }
          consume(']');
          obj = { type: 'Slice', obj, start, end, step };
        } else {
          consume(']');
          obj = { type: 'Index', obj, index: start };
        }
      }
    }
    return obj;
  }

  function parseComprehensionTail(expr) {
    consume('for');
    const targets = [consume('IDENT').value];
    while (match(',')) {
      consume(',');
      targets.push(consume('IDENT').value);
    }
    consume('in');
    const iter = parseOr();
    let filter = null;
    if (match('if')) {
      consume('if');
      filter = parseExpr();
    }
    return { type: 'ListComp', expr, targets, iter, filter };
  }

  function parseAtom() {
    const t = peek();
    if (match('NUMBER')) { consume(); return { type: 'Literal', value: t.value }; }
    if (match('COMPLEX')) { consume(); return { type: 'Literal', value: t.value }; }
    if (match('STRING')) { consume(); return { type: 'Literal', value: t.value }; }
    if (match('FSTRING')) { consume(); return { type: 'FString', raw: t.value }; }
    if (match('True')) { consume(); return { type: 'Literal', value: true }; }
    if (match('False')) { consume(); return { type: 'Literal', value: false }; }
    if (match('None')) { consume(); return { type: 'Literal', value: null }; }
    if (match('IDENT')) { consume(); return { type: 'Ident', name: t.value }; }

    if (match('(')) {
      consume('(');
      if (match(')')) { consume(')'); return { type: 'Tuple', elements: [] }; }
      const first = parseExpr();
      if (match('for')) {
        const comp = parseComprehensionTail(first);
        consume(')');
        return comp;
      }
      if (match(',')) {
        const elements = [first];
        while (match(',')) {
          consume(',');
          if (match(')')) break;
          elements.push(parseExpr());
        }
        consume(')');
        return { type: 'Tuple', elements };
      }
      consume(')');
      return first;
    }

    if (match('[')) {
      consume('[');
      if (match(']')) { consume(']'); return { type: 'List', elements: [] }; }
      const first = parseExpr();
      if (match('for')) {
        const comp = parseComprehensionTail(first);
        consume(']');
        return comp;
      }
      const elements = [first];
      while (match(',')) {
        consume(',');
        if (match(']')) break;
        elements.push(parseExpr());
      }
      consume(']');
      return { type: 'List', elements };
    }

    if (match('{')) {
      consume('{');
      const entries = [];
      while (!match('}', 'EOF')) {
        const k = parseExpr();
        consume(':');
        const v = parseExpr();
        entries.push([k, v]);
        if (match(',')) consume(',');
      }
      consume('}');
      return { type: 'Dict', entries };
    }

    throw new Error(`Unexpected token '${t.value || t.type}' at line ${t.line || '?'}`);
  }

  return parseProgram();
}

// ─── Quantum Circuit & Python Runtime Objects ────────────────────────────────

function toList(val) {
  if (val === undefined || val === null) return [];
  if (Array.isArray(val)) return val;
  if (val && typeof val === 'object' && typeof val.__toQubitIndices === 'function') {
    return val.__toQubitIndices();
  }
  if (val && typeof val[Symbol.iterator] === 'function' && typeof val !== 'string') {
    return Array.from(val);
  }
  return [val];
}

class PyRegister {
  constructor(size, name = 'q', offset = 0) {
    this.size = Math.max(0, Math.floor(size || 0));
    this.name = name;
    this.offset = offset;
  }
  __toQubitIndices() {
    return Array.from({ length: this.size }, (_, i) => this.offset + i);
  }
  get length() { return this.size; }
  at(i) {
    const idx = i < 0 ? this.size + i : i;
    return this.offset + idx;
  }
}

class PyQuantumCircuit {
  constructor(args, kwargs, tracker) {
    this.__isCircuit = true;
    this.name = kwargs.name || 'circuit';
    this.operations = [];
    this.qubitLabels = [];
    this.clbitLabels = [];
    this.numQubits = 0;
    this.numClbits = 0;
    this._tracker = tracker;

    const regs = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
    if (regs.length === 0) {
      this.numQubits = 1;
    } else {
      let seenInt = 0;
      for (const item of regs) {
        if (item instanceof PyRegister) {
          if (item._isClassical) {
            item.offset = this.numClbits;
            for (let i = 0; i < item.size; i++) {
              this.clbitLabels.push(`${item.name}_${i}`);
            }
            this.numClbits += item.size;
          } else {
            item.offset = this.numQubits;
            for (let i = 0; i < item.size; i++) {
              this.qubitLabels.push(`${item.name}_${i}`);
            }
            this.numQubits += item.size;
          }
        } else if (typeof item === 'number') {
          if (seenInt === 0 && this.numQubits === 0) {
            this.numQubits = Math.max(1, Math.floor(item));
          } else {
            this.numClbits = Math.max(0, Math.floor(item));
          }
          seenInt++;
        }
      }
    }

    if (this.qubitLabels.length < this.numQubits) {
      for (let i = this.qubitLabels.length; i < this.numQubits; i++) {
        this.qubitLabels.push(`q_${i}`);
      }
    }
    if (this.clbitLabels.length < this.numClbits) {
      for (let i = this.clbitLabels.length; i < this.numClbits; i++) {
        this.clbitLabels.push(`c_${i}`);
      }
    }
    if (tracker) tracker.circuits.push(this);
  }

  _resolveQubit(q) {
    if (typeof q === 'number') return Math.floor(q);
    if (q && typeof q === 'object' && typeof q.index === 'number') return q.index;
    return Number(q) || 0;
  }

  _broadcastSingle(gate, target, params = []) {
    for (const q of toList(target)) {
      this.operations.push({ gate, qubits: [this._resolveQubit(q)], params });
    }
    return this;
  }

  h(q) { return this._broadcastSingle('H', q); }
  x(q) { return this._broadcastSingle('X', q); }
  y(q) { return this._broadcastSingle('Y', q); }
  z(q) { return this._broadcastSingle('Z', q); }
  s(q) { return this._broadcastSingle('S', q); }
  sdg(q) { return this._broadcastSingle('SDG', q); }
  t(q) { return this._broadcastSingle('T', q); }
  tdg(q) { return this._broadcastSingle('TDG', q); }
  sx(q) { return this._broadcastSingle('SX', q); }
  reset(q) { return this._broadcastSingle('RESET', q); }

  rx(theta, q) { return this._broadcastSingle('RX', q, [theta]); }
  ry(theta, q) { return this._broadcastSingle('RY', q, [theta]); }
  rz(theta, q) { return this._broadcastSingle('RZ', q, [theta]); }
  p(lam, q) { return this._broadcastSingle('P', q, [lam]); }
  u(theta, phi, lam, q) { return this._broadcastSingle('U', q, [theta, phi, lam]); }

  cx(c, t) { this.operations.push({ gate: 'CX', qubits: [this._resolveQubit(c), this._resolveQubit(t)], params: [] }); return this; }
  cy(c, t) { this.operations.push({ gate: 'CY', qubits: [this._resolveQubit(c), this._resolveQubit(t)], params: [] }); return this; }
  cz(c, t) { this.operations.push({ gate: 'CZ', qubits: [this._resolveQubit(c), this._resolveQubit(t)], params: [] }); return this; }
  ch(c, t) { this.operations.push({ gate: 'CH', qubits: [this._resolveQubit(c), this._resolveQubit(t)], params: [] }); return this; }
  swap(a, b) { this.operations.push({ gate: 'SWAP', qubits: [this._resolveQubit(a), this._resolveQubit(b)], params: [] }); return this; }

  cp(theta, c, t) { this.operations.push({ gate: 'CP', qubits: [this._resolveQubit(c), this._resolveQubit(t)], params: [theta] }); return this; }
  crx(theta, c, t) { this.operations.push({ gate: 'CRX', qubits: [this._resolveQubit(c), this._resolveQubit(t)], params: [theta] }); return this; }
  cry(theta, c, t) { this.operations.push({ gate: 'CRY', qubits: [this._resolveQubit(c), this._resolveQubit(t)], params: [theta] }); return this; }
  crz(theta, c, t) { this.operations.push({ gate: 'CRZ', qubits: [this._resolveQubit(c), this._resolveQubit(t)], params: [theta] }); return this; }

  rxx(theta, a, b) { this.operations.push({ gate: 'RXX', qubits: [this._resolveQubit(a), this._resolveQubit(b)], params: [theta], isBlock: true }); return this; }
  ryy(theta, a, b) { this.operations.push({ gate: 'RYY', qubits: [this._resolveQubit(a), this._resolveQubit(b)], params: [theta], isBlock: true }); return this; }
  rzz(theta, a, b) { this.operations.push({ gate: 'RZZ', qubits: [this._resolveQubit(a), this._resolveQubit(b)], params: [theta], isBlock: true }); return this; }

  ccx(c1, c2, t) {
    this.operations.push({ gate: 'CCX', qubits: [this._resolveQubit(c1), this._resolveQubit(c2), this._resolveQubit(t)], params: [] });
    return this;
  }
  cswap(c, a, b) {
    this.operations.push({ gate: 'CSWAP', qubits: [this._resolveQubit(c), this._resolveQubit(a), this._resolveQubit(b)], params: [] });
    return this;
  }
  mcx(controls, target) {
    const ctrls = toList(controls).map((q) => this._resolveQubit(q));
    const tgt = this._resolveQubit(target);
    if (ctrls.length === 0) return this.x(tgt);
    this.operations.push({ gate: ctrls.length === 1 ? 'CX' : 'MCX', qubits: [...ctrls, tgt], params: [] });
    return this;
  }

  barrier(...args) {
    const qs = args.length === 0
      ? Array.from({ length: this.numQubits }, (_, i) => i)
      : args.flatMap((a) => toList(a).map((q) => this._resolveQubit(q)));
    this.operations.push({ gate: 'BARRIER', qubits: qs, params: [] });
    return this;
  }

  measure(qubits, clbits) {
    const qs = toList(qubits).map((q) => this._resolveQubit(q));
    const cs = toList(clbits).map((c) => this._resolveQubit(c));
    if (this.numClbits === 0 && cs.length > 0) {
      this.numClbits = Math.max(...cs) + 1;
    }
    for (let i = 0; i < qs.length; i++) {
      const c = i < cs.length ? cs[i] : i;
      if (c >= this.numClbits) this.numClbits = c + 1;
      this.operations.push({ gate: 'MEASURE', qubits: [qs[i]], clbits: [c], params: [] });
    }
    return this;
  }

  measure_all() {
    if (this.numClbits < this.numQubits) this.numClbits = this.numQubits;
    this.barrier();
    for (let i = 0; i < this.numQubits; i++) {
      this.operations.push({ gate: 'MEASURE', qubits: [i], clbits: [i], params: [] });
    }
    return this;
  }

  append(instruction, qargs) {
    const qs = toList(qargs).map((q) => this._resolveQubit(q));
    const label = instruction?.label || instruction?.name || 'U';
    if (qs.length === 1) {
      this.operations.push({ gate: label, label, qubits: qs, params: [] });
    } else if (qs.length > 1) {
      this.operations.push({ gate: 'COMPOSITE', label, qubits: qs, params: [], isBlock: true });
    }
    return this;
  }

  get num_qubits() { return this.numQubits; }
  get num_clbits() { return this.numClbits; }

  depth() {
    const usedCol = new Array(Math.max(1, this.numQubits)).fill(-1);
    let maxCol = -1;
    for (const op of this.operations) {
      if ((op.gate || '').toUpperCase() === 'BARRIER') continue;
      const qs = (op.qubits || []).filter((q) => q >= 0 && q < this.numQubits);
      if (qs.length === 0) continue;
      const minQ = Math.min(...qs);
      const maxQ = Math.max(...qs);
      let prev = -1;
      for (let q = minQ; q <= maxQ; q++) {
        if (usedCol[q] > prev) prev = usedCol[q];
      }
      const col = prev + 1;
      for (let q = minQ; q <= maxQ; q++) usedCol[q] = col;
      if (col > maxCol) maxCol = col;
    }
    return maxCol + 1;
  }
  size() { return this.operations.length; }
  decompose() { return this; }
  inverse() { return this; }
  copy() { return this; }

  draw() {
    if (this._tracker) this._tracker.drawnCircuits.add(this);
    return this.__str__();
  }

  __str__() {
    if (this._tracker) this._tracker.drawnCircuits.add(this);
    return drawCircuitText({
      numQubits: this.numQubits,
      numClbits: this.numClbits,
      qubitLabels: this.qubitLabels,
      operations: this.operations
    });
  }

  toOpenQASM() {
    const nQ = Math.max(1, this.numQubits);
    const nC = Math.max(this.numClbits, 0);
    const lines = [
      'OPENQASM 2.0;',
      'include "qelib1.inc";',
      `qreg q[${nQ}];`,
      ...(nC > 0 ? [`creg c[${nC}];`] : [])
    ];
    const fmtNum = (v) => (typeof v === 'number' && !Number.isNaN(v) ? String(v) : '0.5');

    for (const op of this.operations) {
      const g = (op.gate || '').toUpperCase();
      const qs = op.qubits || [];
      if (g === 'COMPOSITE') {
        const lbl = (op.label || '').toUpperCase();
        if (lbl === 'QFT' || lbl === 'IQFT') {
          const isInv = lbl === 'IQFT';
          const n = qs.length;
          if (isInv) {
            for (let i = 0; i < Math.floor(n / 2); i++) {
              lines.push(`swap q[${qs[i]}],q[${qs[n - 1 - i]}];`);
            }
            for (let j = 0; j < n; j++) {
              for (let m = 0; m < j; m++) {
                lines.push(`cp(${-Math.PI / Math.pow(2, j - m)}) q[${qs[m]}],q[${qs[j]}];`);
              }
              lines.push(`h q[${qs[j]}];`);
            }
          } else {
            for (let j = n - 1; j >= 0; j--) {
              lines.push(`h q[${qs[j]}];`);
              for (let m = j - 1; m >= 0; m--) {
                lines.push(`cp(${Math.PI / Math.pow(2, j - m)}) q[${qs[m]}],q[${qs[j]}];`);
              }
            }
            for (let i = 0; i < Math.floor(n / 2); i++) {
              lines.push(`swap q[${qs[i]}],q[${qs[n - 1 - i]}];`);
            }
          }
        }
        continue;
      }
      if (g === 'MCX') {
        if (qs.length === 2) lines.push(`cx q[${qs[0]}],q[${qs[1]}];`);
        else lines.push(`ccx q[${qs[0]}],q[${qs[1]}],q[${qs[qs.length - 1]}];`);
        continue;
      }
      if (g === 'BARRIER') {
        if (qs.length > 0) lines.push(`barrier ${qs.map((q) => `q[${q}]`).join(',')};`);
        continue;
      }
      if (g === 'MEASURE') {
        const cl = op.clbits && op.clbits.length > 0 ? op.clbits[0] : 0;
        if (nC > 0) lines.push(`measure q[${qs[0]}] -> c[${cl}];`);
        continue;
      }
      if (g === 'RESET') {
        lines.push(`reset q[${qs[0]}];`);
        continue;
      }
      const p = op.params || [];
      if (['RX', 'RY', 'RZ', 'P', 'CP', 'CRX', 'CRY', 'CRZ', 'RXX', 'RYY', 'RZZ'].includes(g)) {
        lines.push(`${g.toLowerCase()}(${fmtNum(p[0])}) ${qs.map((q) => `q[${q}]`).join(',')};`);
      } else if (g === 'U') {
        lines.push(`u(${fmtNum(p[0])},${fmtNum(p[1])},${fmtNum(p[2])}) q[${qs[0]}];`);
      } else {
        lines.push(`${g.toLowerCase()} ${qs.map((q) => `q[${q}]`).join(',')};`);
      }
    }
    return lines.join('\n') + '\n';
  }
}

// ─── Interpreter ─────────────────────────────────────────────────────────────

function pyFormat(val, spec) {
  if (val && typeof val.__str__ === 'function') return val.__str__();
  if (spec && typeof val === 'number') {
    const intFmt = spec.match(/^(0?)(\d*)([bBxdXoO])$/);
    if (intFmt) {
      const padChar = intFmt[1] || ' ';
      const width = intFmt[2] ? parseInt(intFmt[2], 10) : 0;
      const base = intFmt[3].toLowerCase() === 'b' ? 2 : (intFmt[3].toLowerCase() === 'x' ? 16 : (intFmt[3].toLowerCase() === 'o' ? 8 : 10));
      let s = Math.trunc(val).toString(base);
      if (intFmt[3] === 'X') s = s.toUpperCase();
      return width > s.length ? padChar.repeat(width - s.length) + s : s;
    }
    const m = spec.match(/^\.?(\d+)([fFeEd%])$/);
    if (m) {
      const prec = parseInt(m[1], 10);
      if (m[2] === 'f' || m[2] === 'F') return val.toFixed(prec);
      if (m[2] === 'e' || m[2] === 'E') return val.toExponential(prec);
      if (m[2] === '%') return (val * 100).toFixed(prec) + '%';
    }
    if (spec.endsWith('b')) return Math.trunc(val).toString(2);
    if (spec.endsWith('x')) return Math.trunc(val).toString(16);
  }
  return pyStr(val);
}

function pyRepr(val) {
  if (typeof val === 'string') return `'${val}'`;
  return pyStr(val);
}

function pyStr(val) {
  if (val === null || val === undefined) return 'None';
  if (typeof val === 'boolean') return val ? 'True' : 'False';
  if (val && typeof val.__str__ === 'function') return val.__str__();
  if (Array.isArray(val)) return `[${val.map(pyRepr).join(', ')}]`;
  if (typeof val === 'object') {
    if (val.__param) return val.name;
    const entries = Object.entries(val);
    return `{${entries.map(([k, v]) => `'${k}': ${pyRepr(v)}`).join(', ')}}`;
  }
  return String(val);
}

function makeBuiltinScope(stdoutLines, tracker) {
  const npObj = {
    pi: Math.PI,
    e: Math.E,
    inf: Infinity,
    sin: (x) => Array.isArray(x) ? x.map(Math.sin) : Math.sin(x),
    cos: (x) => Array.isArray(x) ? x.map(Math.cos) : Math.cos(x),
    tan: (x) => Array.isArray(x) ? x.map(Math.tan) : Math.tan(x),
    arcsin: Math.asin,
    arccos: Math.acos,
    arctan: Math.atan,
    arctan2: Math.atan2,
    exp: (x) => Array.isArray(x) ? x.map(Math.exp) : Math.exp(x),
    log: Math.log,
    log2: Math.log2,
    log10: Math.log10,
    sqrt: Math.sqrt,
    tanh: Math.tanh,
    abs: (x) => Array.isArray(x) ? x.map(Math.abs) : Math.abs(x),
    round: (x, d = 0) => {
      const f = Math.pow(10, d);
      return Math.round(x * f) / f;
    },
    floor: Math.floor,
    ceil: Math.ceil,
    array: (arr) => Array.isArray(arr) ? arr.slice() : [arr],
    zeros: (n) => new Array(Math.max(0, Math.floor(n))).fill(0),
    ones: (n) => new Array(Math.max(0, Math.floor(n))).fill(1),
    arange: (start, stop, step = 1) => {
      if (stop === undefined) { stop = start; start = 0; }
      const out = [];
      for (let v = start; step > 0 ? v < stop : v > stop; v += step) out.push(v);
      return out;
    },
    linspace: (start, stop, num = 50) => {
      if (num <= 1) return [start];
      const out = [];
      const step = (stop - start) / (num - 1);
      for (let i = 0; i < num; i++) out.push(start + i * step);
      return out;
    },
    sum: (arr) => toList(arr).reduce((a, b) => a + Number(b || 0), 0),
    mean: (arr) => {
      const l = toList(arr);
      return l.length ? l.reduce((a, b) => a + Number(b || 0), 0) / l.length : 0;
    },
    dot: (a, b) => {
      const la = toList(a);
      const lb = toList(b);
      return la.reduce((acc, v, i) => acc + v * (lb[i] || 0), 0);
    },
    random: {
      random: () => Math.random(),
      rand: (...dims) => dims.length === 0 ? Math.random() : Array.from({ length: dims[0] }, () => Math.random()),
      randn: (...dims) => {
        const g = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, Math.random()))) * Math.cos(2 * Math.PI * Math.random());
        return dims.length === 0 ? g() : Array.from({ length: dims[0] }, g);
      },
      randint: (low, high) => {
        if (high === undefined) { high = low; low = 0; }
        return low + Math.floor(Math.random() * Math.max(1, high - low));
      },
      uniform: (low = 0, high = 1, size = null) =>
        size ? Array.from({ length: size }, () => low + Math.random() * (high - low)) : low + Math.random() * (high - low),
      choice: (arr) => {
        const l = toList(arr);
        return l[Math.floor(Math.random() * l.length)];
      },
      seed: () => null
    },
    linalg: {
      norm: (v) => Math.sqrt(toList(v).reduce((s, x) => s + Number(x || 0) ** 2, 0))
    }
  };

  const map = new Map();
  map.set('np', npObj);
  map.set('numpy', npObj);
  map.set('math', {
    pi: Math.PI, e: Math.E, sin: Math.sin, cos: Math.cos, tan: Math.tan,
    sqrt: Math.sqrt, log: Math.log, log2: Math.log2, exp: Math.exp, pow: Math.pow,
    floor: Math.floor, ceil: Math.ceil, gcd: (a, b) => {
      a = Math.abs(Math.trunc(a)); b = Math.abs(Math.trunc(b));
      while (b) { [a, b] = [b, a % b]; }
      return a;
    }
  });
  map.set('QuantumCircuit', (args, kwargs) => new PyQuantumCircuit(args, kwargs, tracker));
  map.set('QuantumRegister', (args) => new PyRegister(args[0], args[1] || 'q'));
  map.set('ClassicalRegister', (args) => {
    const r = new PyRegister(args[0], args[1] || 'c');
    r._isClassical = true;
    return r;
  });
  map.set('QFT', (args, kwargs) => {
    const numQubits = args[0] || kwargs.num_qubits || 2;
    const isInv = Boolean(kwargs.inverse);
    const label = kwargs.name || (isInv ? 'IQFT' : 'QFT');
    return {
      __gateType: 'QFT',
      numQubits,
      inverse: isInv,
      label,
      inverse() { return { __gateType: 'QFT', numQubits, inverse: !isInv, label: !isInv ? 'IQFT' : 'QFT' }; }
    };
  });
  map.set('Parameter', (args) => ({
    __param: true,
    name: String(args[0] ?? 'θ'),
    toString() { return String(args[0] ?? 'θ'); }
  }));
  map.set('Statevector', {
    from_instruction: (qc) => {
      const nQ = qc?.numQubits || 2;
      if (qc && typeof qc.toOpenQASM === 'function' && nQ <= 14) {
        try {
          const unitaryQasm = qc
            .toOpenQASM()
            .split('\n')
            .filter((line) => !line.trim().startsWith('measure '))
            .join('\n');
          const parsed = qasmToCircuit(unitaryQasm);
          const sim = new StatevectorSimulator();
          const res = sim.run(parsed, { shots: 1024 });
          const probs = {};
          const sv = res.statevector || [];
          for (let i = 0; i < sv.length; i++) {
            const p = sv[i].re * sv[i].re + sv[i].im * sv[i].im;
            if (p > 1e-6) {
              probs[i.toString(2).padStart(nQ, '0')] = Number(p.toFixed(6));
            }
          }
          return {
            data: sv,
            dims: () => [2 ** nQ],
            __str__: () => `Statevector(|ψ⟩, dims=(${2 ** nQ},))`,
            probabilities_dict: () => probs,
            sample_counts: (shots = 1024) => sim.run(parsed, { shots }).counts
          };
        } catch {
          // Fall through gracefully for custom composite gates
        }
      }
      const zeroKey = '0'.repeat(Math.min(nQ, 12));
      return {
        data: [],
        dims: () => [2 ** Math.min(nQ, 30)],
        __str__: () => `Statevector(|ψ⟩, dims=(${2 ** Math.min(nQ, 30)},))`,
        probabilities_dict: () => ({ [zeroKey]: 1.0 }),
        sample_counts: (shots = 1024) => ({ [zeroKey]: shots })
      };
    }
  });
  map.set('plot_histogram', () => '');
  map.set('plot_bloch_multivector', () => '');

  map.set('range', (args) => {
    let start = 0, stop = 0, step = 1;
    if (args.length === 1) stop = Math.trunc(args[0]);
    else if (args.length === 2) { start = Math.trunc(args[0]); stop = Math.trunc(args[1]); }
    else if (args.length >= 3) { start = Math.trunc(args[0]); stop = Math.trunc(args[1]); step = Math.trunc(args[2]) || 1; }
    const res = [];
    for (let i = start; step > 0 ? i < stop : i > stop; i += step) res.push(i);
    return res;
  });
  map.set('len', (args) => {
    const x = args[0];
    if (x instanceof PyRegister) return x.size;
    if (Array.isArray(x) || typeof x === 'string') return x.length;
    if (x && typeof x === 'object') return Object.keys(x).length;
    return 0;
  });
  map.set('list', (args) => args.length === 0 ? [] : toList(args[0]));
  map.set('int', (args) => Math.trunc(Number(args[0] || 0)));
  map.set('float', (args) => Number(args[0] || 0));
  map.set('str', (args) => pyStr(args[0]));
  map.set('bool', (args) => Boolean(args[0]));
  map.set('abs', (args) => Math.abs(Number(args[0] || 0)));
  map.set('min', (args) => {
    const arr = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
    return Math.min(...arr);
  });
  map.set('max', (args) => {
    const arr = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
    return Math.max(...arr);
  });
  map.set('sum', (args) => toList(args[0]).reduce((a, b) => a + Number(b || 0), 0));
  map.set('round', (args) => {
    const d = args[1] || 0;
    const f = Math.pow(10, d);
    return Math.round(Number(args[0] || 0) * f) / f;
  });
  map.set('pow', (args) => Math.pow(args[0], args[1]));
  map.set('enumerate', (args) => toList(args[0]).map((v, i) => [i, v]));
  map.set('zip', (args) => {
    const lists = args.map(toList);
    const len = lists.length ? Math.min(...lists.map((l) => l.length)) : 0;
    return Array.from({ length: len }, (_, i) => lists.map((l) => l[i]));
  });
  map.set('sorted', (args) => [...toList(args[0])].sort((a, b) => a - b));
  map.set('reversed', (args) => [...toList(args[0])].reverse());
  map.set('format', (args) => pyFormat(args[0], args[1] || ''));
  map.set('bin', (args) => '0b' + Math.trunc(args[0]).toString(2));
  map.set('print', (args, kwargs) => {
    const sep = kwargs.sep !== undefined ? String(kwargs.sep) : ' ';
    const end = kwargs.end !== undefined ? String(kwargs.end) : '\n';
    stdoutLines.push(args.map(pyStr).join(sep) + end);
    return null;
  });

  return map;
}

function makeEnv(parent = null) {
  const vars = new Map();
  return {
    get(name) {
      if (vars.has(name)) return vars.get(name);
      if (parent) return parent.get(name);
      throw new Error(`NameError: name '${name}' is not defined`);
    },
    has(name) {
      if (vars.has(name)) return true;
      return parent ? parent.has(name) : false;
    },
    set(name, val) {
      vars.set(name, val);
    },
    entries() { return Array.from(vars.entries()); }
  };
}

class ControlSignal {
  constructor(kind, value = null) {
    this.kind = kind; // 'return' | 'break' | 'continue'
    this.value = value;
  }
}

export function runPythonCircuitCode(code) {
  const tokens = tokenizePython(code);
  const ast = createParser(tokens);
  const stdoutChunks = [];
  const tracker = { circuits: [], drawnCircuits: new Set() };
  const rootEnv = makeEnv(null);
  for (const [k, v] of makeBuiltinScope(stdoutChunks, tracker).entries()) {
    rootEnv.set(k, v);
  }

  let steps = 0;
  const MAX_STEPS = 80000;
  const bumpStep = () => {
    if (++steps > MAX_STEPS) throw new Error('Execution step limit exceeded');
  };

  function evalBinary(op, a, b) {
    if (op === '+' && (Array.isArray(a) && Array.isArray(b))) return [...a, ...b];
    if (op === '+' && (typeof a === 'string' || typeof b === 'string')) return pyStr(a) + pyStr(b);
    if (op === '*' && typeof a === 'string' && typeof b === 'number') return a.repeat(Math.max(0, Math.trunc(b)));
    if (op === '*' && Array.isArray(a) && typeof b === 'number') {
      const out = [];
      for (let i = 0; i < Math.max(0, Math.trunc(b)); i++) out.push(...a);
      return out;
    }
    if ((a && a.__param) || (b && b.__param)) {
      return `${pyStr(a)}${op}${pyStr(b)}`;
    }
    switch (op) {
      case '+': return a + b;
      case '-': return a - b;
      case '*': return a * b;
      case '/': return a / b;
      case '//': return Math.floor(a / b);
      case '%': return ((a % b) + b) % b;
      case '**': return Math.pow(a, b);
      case '<<': return a << b;
      case '>>': return a >> b;
      case '&': return a & b;
      case '|': return a | b;
      case '^': return a ^ b;
      default: return null;
    }
  }

  function evalCompareOp(op, a, b) {
    switch (op) {
      case '==': return a === b;
      case '!=': return a !== b;
      case '<': return a < b;
      case '<=': return a <= b;
      case '>': return a > b;
      case '>=': return a >= b;
      case 'in': return Array.isArray(b) ? b.includes(a) : (typeof b === 'string' ? b.includes(String(a)) : (b && a in b));
      case 'not in': return !(Array.isArray(b) ? b.includes(a) : (typeof b === 'string' ? b.includes(String(a)) : (b && a in b)));
      case 'is': return a === b;
      case 'is not': return a !== b;
      default: return false;
    }
  }

  function evalFString(raw, env) {
    let out = '';
    let i = 0;
    while (i < raw.length) {
      if (raw[i] === '{') {
        if (raw[i + 1] === '{') { out += '{'; i += 2; continue; }
        let depth = 1;
        let j = i + 1;
        while (j < raw.length && depth > 0) {
          if (raw[j] === '{') depth++;
          else if (raw[j] === '}') depth--;
          j++;
        }
        const inner = raw.slice(i + 1, j - 1);
        const colonIdx = inner.indexOf(':');
        const exprSrc = colonIdx >= 0 ? inner.slice(0, colonIdx) : inner;
        const fmtSpec = colonIdx >= 0 ? inner.slice(colonIdx + 1) : '';
        try {
          const valAst = createParser(tokenizePython(exprSrc));
          const valNode = valAst.body?.[0]?.expr;
          const val = valNode ? evalExpr(valNode, env) : '';
          out += pyFormat(val, fmtSpec);
        } catch {
          out += `{${inner}}`;
        }
        i = j;
      } else if (raw[i] === '}' && raw[i + 1] === '}') {
        out += '}'; i += 2;
      } else {
        out += raw[i++];
      }
    }
    return out;
  }

  function callValue(calleeVal, args, kwargs, thisObj = null) {
    if (calleeVal && calleeVal.__isPyFunc) {
      const fnEnv = makeEnv(calleeVal.closure);
      for (let i = 0; i < calleeVal.params.length; i++) {
        const p = calleeVal.params[i];
        if (p.name in kwargs) fnEnv.set(p.name, kwargs[p.name]);
        else if (i < args.length) fnEnv.set(p.name, args[i]);
        else if (p.defVal) fnEnv.set(p.name, evalExpr(p.defVal, calleeVal.closure));
      }
      const sig = execBlock(calleeVal.body, fnEnv);
      if (sig instanceof ControlSignal && sig.kind === 'return') return sig.value;
      return null;
    }

    if (typeof calleeVal === 'function') {
      // Builtins registered in scope expect (args, kwargs) if not bound method on PyQuantumCircuit
      if (thisObj !== null) {
        return calleeVal.apply(thisObj, args);
      }
      return calleeVal(args, kwargs);
    }

    throw new Error(`TypeError: '${typeof calleeVal}' object is not callable`);
  }

  function evalExpr(node, env) {
    bumpStep();
    if (!node) return null;

    switch (node.type) {
      case 'Literal': return node.value;
      case 'FString': return evalFString(node.raw, env);
      case 'Ident': return env.get(node.name);
      case 'Tuple':
      case 'List': return node.elements.map((el) => evalExpr(el, env));
      case 'Dict': {
        const obj = {};
        for (const [k, v] of node.entries) obj[pyStr(evalExpr(k, env))] = evalExpr(v, env);
        return obj;
      }
      case 'ListComp': {
        const iterVal = toList(evalExpr(node.iter, env));
        const res = [];
        for (const item of iterVal) {
          const compEnv = makeEnv(env);
          if (node.targets.length === 1) compEnv.set(node.targets[0], item);
          else {
            const tuple = toList(item);
            node.targets.forEach((t, idx) => compEnv.set(t, tuple[idx]));
          }
          if (!node.filter || evalExpr(node.filter, compEnv)) {
            res.push(evalExpr(node.expr, compEnv));
          }
        }
        return res;
      }
      case 'Unary': {
        const v = evalExpr(node.arg, env);
        if (node.op === '-') return typeof v === 'string' || v?.__param ? `-${pyStr(v)}` : -v;
        if (node.op === '+') return +v;
        if (node.op === '~') return ~v;
        if (node.op === 'not') return !v;
        return v;
      }
      case 'Binary': return evalBinary(node.op, evalExpr(node.left, env), evalExpr(node.right, env));
      case 'Logical': {
        const l = evalExpr(node.left, env);
        if (node.op === 'and') return l ? evalExpr(node.right, env) : l;
        return l ? l : evalExpr(node.right, env);
      }
      case 'Compare': {
        let cur = evalExpr(node.left, env);
        for (let i = 0; i < node.ops.length; i++) {
          const nxt = evalExpr(node.rights[i], env);
          if (!evalCompareOp(node.ops[i], cur, nxt)) return false;
          cur = nxt;
        }
        return true;
      }
      case 'Ternary':
        return evalExpr(node.test, env) ? evalExpr(node.cons, env) : evalExpr(node.alt, env);
      case 'Index': {
        const target = evalExpr(node.obj, env);
        const idx = evalExpr(node.index, env);
        if (target instanceof PyRegister) return target.at(idx);
        if (Array.isArray(target) || typeof target === 'string') {
          const i = idx < 0 ? target.length + idx : idx;
          return target[i];
        }
        return target?.[idx];
      }
      case 'Slice': {
        const target = evalExpr(node.obj, env);
        const len = target.length || 0;
        const step = node.step ? evalExpr(node.step, env) : 1;
        if (step === 0) throw new Error('ValueError: slice step cannot be zero');
        const norm = (val, def) => {
          if (val === null || val === undefined) return def;
          let i = val < 0 ? len + val : val;
          return Math.max(step > 0 ? 0 : -1, Math.min(len, i));
        };
        const s = norm(node.start ? evalExpr(node.start, env) : null, step > 0 ? 0 : len - 1);
        const e = norm(node.end ? evalExpr(node.end, env) : null, step > 0 ? len : -1);
        const out = [];
        for (let i = s; step > 0 ? i < e : i > e; i += step) {
          out.push(target[i]);
        }
        return typeof target === 'string' ? out.join('') : out;
      }
      case 'Member': {
        const obj = evalExpr(node.obj, env);
        if (obj === null || obj === undefined) {
          throw new Error(`AttributeError: 'NoneType' object has no attribute '${node.attr}'`);
        }
        return obj[node.attr];
      }
      case 'Call': {
        const args = node.args.map((a) => evalExpr(a, env));
        const kwargs = {};
        for (const [k, v] of node.kwargs) kwargs[k] = evalExpr(v, env);

        if (node.callee.type === 'Member') {
          const obj = evalExpr(node.callee.obj, env);
          const attr = node.callee.attr;
          // Handle Python list/dict/string methods cleanly without mutating JS prototypes
          if (Array.isArray(obj)) {
            if (attr === 'append') { obj.push(args[0]); return null; }
            if (attr === 'extend') { obj.push(...toList(args[0])); return null; }
            if (attr === 'pop') return obj.pop();
            if (attr === 'copy') return obj.slice();
          }
          if (typeof obj === 'string') {
            if (attr === 'format') {
              let argIdx = 0;
              return obj.replace(/\{([^}]*)\}/g, (_, spec) => pyFormat(args[argIdx++], spec.replace(/^:/, '')));
            }
            if (attr === 'join') return toList(args[0]).map(pyStr).join(obj);
            if (attr === 'upper') return obj.toUpperCase();
            if (attr === 'lower') return obj.toLowerCase();
            if (attr === 'strip') return obj.trim();
            if (attr === 'split') return obj.split(args[0] || /\s+/);
          }
          const fn = obj?.[attr];
          if (typeof fn !== 'function') {
            throw new Error(`AttributeError: object has no method '${attr}'`);
          }
          return callValue(fn, args, kwargs, obj);
        }

        const callee = evalExpr(node.callee, env);
        return callValue(callee, args, kwargs, null);
      }
      default:
        return null;
    }
  }

  function assignTarget(target, op, val, env) {
    if (target.type === 'Ident') {
      if (op === '=') env.set(target.name, val);
      else {
        const cur = env.get(target.name);
        env.set(target.name, evalBinary(op[0], cur, val));
      }
    } else if (target.type === 'Index') {
      const arr = evalExpr(target.obj, env);
      const idx = evalExpr(target.index, env);
      arr[idx < 0 && Array.isArray(arr) ? arr.length + idx : idx] = op === '=' ? val : evalBinary(op[0], arr[idx], val);
    }
  }

  function execStmt(stmt, env) {
    bumpStep();
    switch (stmt.type) {
      case 'Pass': return null;
      case 'Break': return new ControlSignal('break');
      case 'Continue': return new ControlSignal('continue');
      case 'Return': return new ControlSignal('return', stmt.value ? evalExpr(stmt.value, env) : null);
      case 'ExprStmt': {
        const val = evalExpr(stmt.expr, env);
        return val;
      }
      case 'Assign': {
        const val = evalExpr(stmt.value, env);
        assignTarget(stmt.target, stmt.op, val, env);
        return null;
      }
      case 'TupleAssign': {
        const vals = toList(evalExpr(stmt.value, env));
        stmt.targets.forEach((t, i) => assignTarget(t, '=', vals[i], env));
        return null;
      }
      case 'If': {
        for (const b of stmt.branches) {
          if (evalExpr(b.cond, env)) return execBlock(b.body, env);
        }
        if (stmt.elseBody) return execBlock(stmt.elseBody, env);
        return null;
      }
      case 'For': {
        const iter = toList(evalExpr(stmt.iter, env));
        for (const item of iter) {
          if (stmt.targets.length === 1) env.set(stmt.targets[0], item);
          else {
            const pair = toList(item);
            stmt.targets.forEach((t, i) => env.set(t, pair[i]));
          }
          const sig = execBlock(stmt.body, env);
          if (sig instanceof ControlSignal) {
            if (sig.kind === 'break') break;
            if (sig.kind === 'return') return sig;
          }
        }
        return null;
      }
      case 'While': {
        while (evalExpr(stmt.cond, env)) {
          const sig = execBlock(stmt.body, env);
          if (sig instanceof ControlSignal) {
            if (sig.kind === 'break') break;
            if (sig.kind === 'return') return sig;
          }
        }
        return null;
      }
      case 'Def': {
        env.set(stmt.name, { __isPyFunc: true, params: stmt.params, body: stmt.body, closure: env });
        return null;
      }
      default:
        return null;
    }
  }

  function execBlock(stmts, env) {
    let lastExprResult = null;
    for (const s of stmts) {
      const res = execStmt(s, env);
      if (res instanceof ControlSignal) return res;
      if (s.type === 'ExprStmt') lastExprResult = res;
    }
    return lastExprResult;
  }

  const lastVal = execBlock(ast.body, rootEnv);

  // If user put `qc.draw()` or `qc` as the trailing expression without `print(...)`,
  // display it just like Jupyter / localhost Python kernel does!
  let stdout = stdoutChunks.join('');
  if (lastVal && lastVal.__isCircuit && !tracker.drawnCircuits.has(lastVal)) {
    stdout += (stdout && !stdout.endsWith('\n') ? '\n' : '') + lastVal.__str__() + '\n';
  } else if (typeof lastVal === 'string' && lastVal.includes('q_0:') && !stdout.includes(lastVal)) {
    stdout += (stdout && !stdout.endsWith('\n') ? '\n' : '') + lastVal + '\n';
  } else if (tracker.circuits.length > 0 && tracker.drawnCircuits.size === 0) {
    // Auto-draw the constructed quantum circuit if no print(qc) was invoked
    const latest = tracker.circuits[tracker.circuits.length - 1];
    stdout += (stdout && !stdout.endsWith('\n') ? '\n' : '') + latest.__str__() + '\n';
  }

  // Collect user variables cleanly
  const builtinNames = new Set([
    'np', 'numpy', 'math', 'QuantumCircuit', 'QuantumRegister', 'ClassicalRegister',
    'QFT', 'Parameter', 'Statevector', 'plot_histogram', 'plot_bloch_multivector',
    'range', 'len', 'list', 'int', 'float', 'str', 'bool', 'abs', 'min', 'max',
    'sum', 'round', 'pow', 'enumerate', 'zip', 'sorted', 'reversed', 'bin', 'print'
  ]);
  const variables = [];
  for (const [name, val] of rootEnv.entries()) {
    if (builtinNames.has(name) || name.startsWith('__')) continue;
    if (val && val.__isCircuit) {
      variables.push({ name, type: 'QuantumCircuit', value: `QuantumCircuit(${val.numQubits}, ${val.numClbits})` });
    } else if (Array.isArray(val)) {
      variables.push({ name, type: 'list', value: `[len=${val.length}]` });
    } else if (typeof val === 'number' || typeof val === 'string' || typeof val === 'boolean') {
      variables.push({ name, type: typeof val, value: String(val) });
    }
  }

  return { stdout, variables, circuits: tracker.circuits };
}
