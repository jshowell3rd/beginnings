'use strict';

// -------- Cell reference helpers --------

function colLettersToIndex(letters) {
  let index = 0;
  for (let i = 0; i < letters.length; i++) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return index - 1; // zero-based
}

function colIndexToLetters(index) {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function parseRef(ref) {
  const match = /^([A-Za-z]+)(\d+)$/.exec(ref);
  if (!match) return null;
  return { col: colLettersToIndex(match[1]), row: parseInt(match[2], 10) - 1 };
}

function makeRef(col, row) {
  return `${colIndexToLetters(col)}${row + 1}`;
}

function expandRange(startRef, endRef) {
  const start = parseRef(startRef);
  const end = parseRef(endRef);
  if (!start || !end) return [];
  const refs = [];
  const colFrom = Math.min(start.col, end.col);
  const colTo = Math.max(start.col, end.col);
  const rowFrom = Math.min(start.row, end.row);
  const rowTo = Math.max(start.row, end.row);
  for (let r = rowFrom; r <= rowTo; r++) {
    for (let c = colFrom; c <= colTo; c++) {
      refs.push(makeRef(c, r));
    }
  }
  return refs;
}

// -------- Errors --------

class FormulaError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

const ERR_DIV0 = '#DIV/0!';
const ERR_VALUE = '#VALUE!';
const ERR_REF = '#REF!';
const ERR_NAME = '#NAME?';
const ERR_CIRCULAR = '#CIRC!';
const ERR_SYNTAX = '#SYNTAX?';

// -------- Tokenizer --------

const TOKEN_REGEX =
  /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z]+\d+)|([A-Za-z]+)|(<>|<=|>=|[<>=])|([()+\-*/^,:])|("(?:[^"\\]|\\.)*"))/y;

function tokenize(input) {
  const tokens = [];
  let pos = 0;
  TOKEN_REGEX.lastIndex = 0;
  while (pos < input.length) {
    TOKEN_REGEX.lastIndex = pos;
    const m = TOKEN_REGEX.exec(input);
    if (!m || m[0].length === 0) {
      if (/\s/.test(input[pos])) {
        pos++;
        continue;
      }
      throw new FormulaError(ERR_SYNTAX);
    }
    pos = TOKEN_REGEX.lastIndex;
    if (m[1] !== undefined) tokens.push({ type: 'number', value: parseFloat(m[1]) });
    else if (m[2] !== undefined) tokens.push({ type: 'ref', value: m[2].toUpperCase() });
    else if (m[3] !== undefined) tokens.push({ type: 'name', value: m[3].toUpperCase() });
    else if (m[4] !== undefined) tokens.push({ type: 'cmp', value: m[4] });
    else if (m[5] !== undefined) tokens.push({ type: 'punct', value: m[5] });
    else if (m[6] !== undefined) tokens.push({ type: 'string', value: m[6].slice(1, -1).replace(/\\(.)/g, '$1') });
  }
  return tokens;
}

// -------- Parser (recursive descent) --------
// Grammar:
//   expr       := comparison
//   comparison := additive ( ('<'|'>'|'<='|'>='|'='|'<>') additive )*
//   additive   := term ( ('+'|'-') term )*
//   term       := power ( ('*'|'/') power )*
//   power      := unary ( '^' unary )*
//   unary      := ('-'|'+') unary | primary
//   primary    := number | string | ref [ ':' ref ] | name '(' args ')' | '(' expr ')'

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
  }

  peek() {
    return this.tokens[this.pos];
  }

  next() {
    return this.tokens[this.pos++];
  }

  expectPunct(value) {
    const t = this.next();
    if (!t || t.type !== 'punct' || t.value !== value) throw new FormulaError(ERR_SYNTAX);
  }

  parse() {
    if (this.tokens.length === 0) throw new FormulaError(ERR_SYNTAX);
    const node = this.parseComparison();
    if (this.pos !== this.tokens.length) throw new FormulaError(ERR_SYNTAX);
    return node;
  }

  parseComparison() {
    let node = this.parseAdditive();
    while (this.peek() && this.peek().type === 'cmp') {
      const op = this.next().value;
      const right = this.parseAdditive();
      node = { kind: 'compare', op, left: node, right };
    }
    return node;
  }

  parseAdditive() {
    let node = this.parseTerm();
    while (this.peek() && this.peek().type === 'punct' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.next().value;
      const right = this.parseTerm();
      node = { kind: 'binary', op, left: node, right };
    }
    return node;
  }

  parseTerm() {
    let node = this.parsePower();
    while (this.peek() && this.peek().type === 'punct' && (this.peek().value === '*' || this.peek().value === '/')) {
      const op = this.next().value;
      const right = this.parsePower();
      node = { kind: 'binary', op, left: node, right };
    }
    return node;
  }

  parsePower() {
    let node = this.parseUnary();
    while (this.peek() && this.peek().type === 'punct' && this.peek().value === '^') {
      this.next();
      const right = this.parseUnary();
      node = { kind: 'binary', op: '^', left: node, right };
    }
    return node;
  }

  parseUnary() {
    if (this.peek() && this.peek().type === 'punct' && (this.peek().value === '-' || this.peek().value === '+')) {
      const op = this.next().value;
      const operand = this.parseUnary();
      return { kind: 'unary', op, operand };
    }
    return this.parsePrimary();
  }

  parsePrimary() {
    const t = this.peek();
    if (!t) throw new FormulaError(ERR_SYNTAX);

    if (t.type === 'number') {
      this.next();
      return { kind: 'number', value: t.value };
    }
    if (t.type === 'string') {
      this.next();
      return { kind: 'string', value: t.value };
    }
    if (t.type === 'ref') {
      this.next();
      if (this.peek() && this.peek().type === 'punct' && this.peek().value === ':') {
        this.next();
        const endTok = this.next();
        if (!endTok || endTok.type !== 'ref') throw new FormulaError(ERR_SYNTAX);
        return { kind: 'range', start: t.value, end: endTok.value };
      }
      return { kind: 'ref', value: t.value };
    }
    if (t.type === 'name') {
      this.next();
      this.expectPunct('(');
      const args = [];
      if (!(this.peek() && this.peek().type === 'punct' && this.peek().value === ')')) {
        args.push(this.parseComparison());
        while (this.peek() && this.peek().type === 'punct' && this.peek().value === ',') {
          this.next();
          args.push(this.parseComparison());
        }
      }
      this.expectPunct(')');
      return { kind: 'call', name: t.value, args };
    }
    if (t.type === 'punct' && t.value === '(') {
      this.next();
      const node = this.parseComparison();
      this.expectPunct(')');
      return node;
    }
    throw new FormulaError(ERR_SYNTAX);
  }
}

function parseFormula(input) {
  const tokens = tokenize(input);
  return new Parser(tokens).parse();
}

// -------- Evaluation --------

function toNumber(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value === '' || value === undefined || value === null) return 0;
  const n = parseFloat(value);
  if (Number.isNaN(n)) throw new FormulaError(ERR_VALUE);
  return n;
}

const FUNCTIONS = {
  SUM: (args) => args.flat().reduce((acc, v) => acc + toNumber(v), 0),
  AVERAGE: (args) => {
    const flat = args.flat();
    if (flat.length === 0) throw new FormulaError(ERR_DIV0);
    return flat.reduce((acc, v) => acc + toNumber(v), 0) / flat.length;
  },
  MIN: (args) => Math.min(...args.flat().map(toNumber)),
  MAX: (args) => Math.max(...args.flat().map(toNumber)),
  COUNT: (args) => args.flat().filter((v) => typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(parseFloat(v)))).length,
  ABS: ([v]) => Math.abs(toNumber(v)),
  ROUND: ([v, digits]) => {
    const d = digits === undefined ? 0 : toNumber(digits);
    const factor = Math.pow(10, d);
    return Math.round(toNumber(v) * factor) / factor;
  },
  IF: ([cond, whenTrue, whenFalse]) => (truthy(cond) ? whenTrue : whenFalse === undefined ? false : whenFalse),
  AND: (args) => args.flat().every(truthy),
  OR: (args) => args.flat().some(truthy),
  NOT: ([v]) => !truthy(v),
  CONCAT: (args) => args.flat().map((v) => (v === undefined || v === null ? '' : String(v))).join(''),
};

function truthy(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return value !== '' && value !== '0';
  return Boolean(value);
}

function evaluate(node, getCellValue) {
  switch (node.kind) {
    case 'number':
      return node.value;
    case 'string':
      return node.value;
    case 'ref':
      return getCellValue(node.value);
    case 'range':
      return expandRange(node.start, node.end).map(getCellValue);
    case 'unary': {
      const v = toNumber(evaluate(node.operand, getCellValue));
      return node.op === '-' ? -v : v;
    }
    case 'binary': {
      const left = evaluate(node.left, getCellValue);
      const right = evaluate(node.right, getCellValue);
      const l = toNumber(left);
      const r = toNumber(right);
      switch (node.op) {
        case '+':
          return l + r;
        case '-':
          return l - r;
        case '*':
          return l * r;
        case '/':
          if (r === 0) throw new FormulaError(ERR_DIV0);
          return l / r;
        case '^':
          return Math.pow(l, r);
        default:
          throw new FormulaError(ERR_SYNTAX);
      }
    }
    case 'compare': {
      const left = evaluate(node.left, getCellValue);
      const right = evaluate(node.right, getCellValue);
      const bothNumeric = (typeof left === 'number' || typeof left === 'boolean') &&
        (typeof right === 'number' || typeof right === 'boolean');
      const l = bothNumeric ? toNumber(left) : left;
      const r = bothNumeric ? toNumber(right) : right;
      switch (node.op) {
        case '=':
          return l === r;
        case '<>':
          return l !== r;
        case '<':
          return l < r;
        case '<=':
          return l <= r;
        case '>':
          return l > r;
        case '>=':
          return l >= r;
        default:
          throw new FormulaError(ERR_SYNTAX);
      }
    }
    case 'call': {
      const fn = FUNCTIONS[node.name];
      if (!fn) throw new FormulaError(ERR_NAME);
      const args = node.args.map((a) => evaluate(a, getCellValue));
      return fn(args);
    }
    default:
      throw new FormulaError(ERR_SYNTAX);
  }
}

// -------- Spreadsheet model --------

class Spreadsheet {
  constructor() {
    this.cells = new Map(); // ref -> raw string
    this.astCache = new Map(); // ref -> parsed AST (for formula cells)
    this.valueCache = new Map(); // ref -> computed value (per recompute pass)
    this.errorCache = new Map(); // ref -> error code
    this.visiting = new Set();
  }

  setCell(ref, raw) {
    ref = ref.toUpperCase();
    if (raw === undefined || raw === null || raw === '') {
      this.cells.delete(ref);
    } else {
      this.cells.set(ref, raw);
    }
    this.astCache.delete(ref);
    this.recomputeAll();
  }

  getRaw(ref) {
    return this.cells.get(ref.toUpperCase()) || '';
  }

  recomputeAll() {
    this.valueCache.clear();
    this.errorCache.clear();
    for (const ref of this.cells.keys()) {
      try {
        this.resolve(ref);
      } catch (err) {
        if (!(err instanceof FormulaError)) throw err;
      }
    }
  }

  resolve(ref) {
    ref = ref.toUpperCase();
    if (this.valueCache.has(ref)) return this.valueCache.get(ref);
    if (this.errorCache.has(ref)) throw new FormulaError(this.errorCache.get(ref));
    if (this.visiting.has(ref)) throw new FormulaError(ERR_CIRCULAR);

    const raw = this.cells.get(ref);
    if (raw === undefined) {
      this.valueCache.set(ref, 0);
      return 0;
    }

    this.visiting.add(ref);
    try {
      let value;
      if (raw.startsWith('=')) {
        let ast = this.astCache.get(ref);
        if (!ast) {
          ast = parseFormula(raw.slice(1));
          this.astCache.set(ref, ast);
        }
        value = evaluate(ast, (r) => this.resolve(r));
        if (Array.isArray(value)) throw new FormulaError(ERR_VALUE);
      } else if (raw.trim() !== '' && !Number.isNaN(Number(raw))) {
        value = Number(raw);
      } else {
        value = raw;
      }
      this.valueCache.set(ref, value);
      return value;
    } catch (err) {
      const code = err instanceof FormulaError ? err.code : ERR_VALUE;
      this.errorCache.set(ref, code);
      throw new FormulaError(code);
    } finally {
      this.visiting.delete(ref);
    }
  }

  getDisplayValue(ref) {
    ref = ref.toUpperCase();
    try {
      const value = this.resolve(ref);
      return { value, error: null };
    } catch (err) {
      return { value: null, error: err instanceof FormulaError ? err.code : ERR_VALUE };
    }
  }

  toJSON() {
    const obj = {};
    for (const [ref, raw] of this.cells.entries()) obj[ref] = raw;
    return { cells: obj };
  }

  static fromJSON(data) {
    const sheet = new Spreadsheet();
    const cells = (data && data.cells) || {};
    for (const [ref, raw] of Object.entries(cells)) {
      sheet.cells.set(ref.toUpperCase(), raw);
    }
    sheet.recomputeAll();
    return sheet;
  }
}

const FormulaEngine = {
  Spreadsheet,
  FormulaError,
  parseFormula,
  evaluate,
  tokenize,
  parseRef,
  makeRef,
  colLettersToIndex,
  colIndexToLetters,
  expandRange,
  ERR_DIV0,
  ERR_VALUE,
  ERR_REF,
  ERR_NAME,
  ERR_CIRCULAR,
  ERR_SYNTAX,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = FormulaEngine;
}
if (typeof window !== 'undefined') {
  window.FormulaEngine = FormulaEngine;
}
