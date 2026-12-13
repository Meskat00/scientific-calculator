/**
 * The key table: one row per physical key, with its primary, SHIFT, ALPHA and
 * per-app functions and its PC keyboard bindings. All input goes through this
 * table. Rows run top to bottom.
 */
import type { AppId } from '../apps/apps';

export type KeyId =
  // row 1
  | 'SHIFT' | 'ALPHA' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'MENU' | 'ON'
  // row 2
  | 'OPTN' | 'CALC' | 'INTEGRAL' | 'X'
  // row 3
  | 'FRAC' | 'SQRT' | 'SQUARE' | 'POWER' | 'LOG' | 'LN'
  // row 4
  | 'NEG' | 'DMS' | 'INV' | 'SIN' | 'COS' | 'TAN'
  // row 5
  | 'STO' | 'ENG' | 'LPAREN' | 'RPAREN' | 'SD' | 'MPLUS'
  // row 6
  | 'D7' | 'D8' | 'D9' | 'DEL' | 'AC'
  // row 7
  | 'D4' | 'D5' | 'D6' | 'MUL' | 'DIV'
  // row 8
  | 'D1' | 'D2' | 'D3' | 'ADD' | 'SUB'
  // row 9
  | 'D0' | 'DOT' | 'EXP' | 'ANS' | 'EQ';

/** The legend layer a key press is read in. */
export type Layer = 'primary' | 'shift' | 'alpha';

/** One function a key can perform. `id` is what the machine acts on. */
export interface KeyFunction {
  /** Stable function id, e.g. "sin", "asin", "var.A", "setup", "hex.A". */
  readonly id: string;
  /** Legend as printed on the faceplate. */
  readonly legend: string;
  /** Spoken name for screen readers and tooltips. */
  readonly name: string;
}

export interface KeyDef {
  readonly id: KeyId;
  /** Physical row, 1 (top) to 9 (bottom). */
  readonly row: number;
  readonly primary: KeyFunction;
  readonly shift?: KeyFunction;
  readonly alpha?: KeyFunction;
  /** Functions that replace the primary one inside a given app. */
  readonly apps?: Partial<Record<AppId, KeyFunction>>;
  /** Third-colour label printed on the faceplate for Base-N / Complex. */
  readonly appLegend?: string;
  /** `KeyboardEvent.key` values that press this key directly. */
  readonly pc?: readonly string[];
}

const f = (id: string, legend: string, name: string = legend): KeyFunction => ({ id, legend, name });
const varFn = (v: string): KeyFunction => f(`var.${v}`, v, `variable ${v}`);
const hex = (d: string): KeyFunction => f(`hex.${d}`, d, `hex digit ${d}`);
const digit = (d: string): KeyFunction => f(`digit.${d}`, d, d);

export const KEYS: readonly KeyDef[] = [
  // ── Row 1 ────────────────────────────────────────────────────────────────
  { id: 'SHIFT', row: 1, primary: f('mod.shift', 'SHIFT'), pc: ['Shift'] },
  { id: 'ALPHA', row: 1, primary: f('mod.alpha', 'ALPHA'), pc: ['Alt'] },
  { id: 'UP', row: 1, primary: f('cursor.up', '▲', 'cursor up'), pc: ['ArrowUp'] },
  { id: 'DOWN', row: 1, primary: f('cursor.down', '▼', 'cursor down'), pc: ['ArrowDown'] },
  { id: 'LEFT', row: 1, primary: f('cursor.left', '◀', 'cursor left'), pc: ['ArrowLeft'] },
  { id: 'RIGHT', row: 1, primary: f('cursor.right', '▶', 'cursor right'), pc: ['ArrowRight'] },
  { id: 'MENU', row: 1, primary: f('menu', 'MENU'), shift: f('setup', 'SETUP') },
  { id: 'ON', row: 1, primary: f('on', 'ON') },

  // ── Row 2 ────────────────────────────────────────────────────────────────
  { id: 'OPTN', row: 2, primary: f('optn', 'OPTN', 'options'), shift: f('qr', 'QR', 'QR code') },
  {
    id: 'CALC', row: 2,
    primary: f('calc', 'CALC'),
    shift: f('solve', 'SOLVE'),
    alpha: f('eqsign', '=', 'equals sign'),
  },
  {
    id: 'INTEGRAL', row: 2,
    primary: f('integral', '∫▭', 'definite integral'),
    shift: f('derivative', 'd/dx▭', 'derivative'),
    alpha: f('colon', ':', 'colon'),
  },
  { id: 'X', row: 2, primary: f('var.x', '𝑥', 'variable x'), shift: f('sum', 'Σ▭', 'sum') },

  // ── Row 3 ────────────────────────────────────────────────────────────────
  { id: 'FRAC', row: 3, primary: f('frac', '▭/▭', 'fraction'), shift: f('mixedfrac', '▭▭/▭', 'mixed fraction') },
  { id: 'SQRT', row: 3, primary: f('sqrt', '√▭', 'square root'), shift: f('cbrt', '∛▭', 'cube root') },
  {
    id: 'SQUARE', row: 3,
    primary: f('square', 'x²', 'square'),
    shift: f('cube', 'x³', 'cube'),
    apps: { baseN: f('base.DEC', 'DEC', 'decimal') },
    appLegend: 'DEC',
  },
  {
    id: 'POWER', row: 3,
    primary: f('power', 'x▭', 'power'),
    shift: f('xroot', '▭√▭', 'nth root'),
    apps: { baseN: f('base.HEX', 'HEX', 'hexadecimal') },
    appLegend: 'HEX',
    pc: ['^'],
  },
  {
    id: 'LOG', row: 3,
    primary: f('log', 'log', 'common logarithm'),
    shift: f('pow10', '10▭', 'ten to the power'),
    apps: { baseN: f('base.BIN', 'BIN', 'binary') },
    appLegend: 'BIN',
  },
  {
    id: 'LN', row: 3,
    primary: f('ln', 'ln', 'natural logarithm'),
    shift: f('exp', 'e▭', 'e to the power'),
    apps: { baseN: f('base.OCT', 'OCT', 'octal') },
    appLegend: 'OCT',
  },

  // ── Row 4 ────────────────────────────────────────────────────────────────
  {
    id: 'NEG', row: 4,
    primary: f('neg', '(−)', 'negative'),
    shift: f('logab', 'log▭▭', 'logarithm of any base'),
    alpha: varFn('A'),
    apps: { baseN: hex('A') },
    appLegend: 'A',
  },
  {
    id: 'DMS', row: 4,
    primary: f('dms', '°′″', 'degrees minutes seconds'),
    shift: f('fact', 'FACT', 'prime factors'),
    alpha: varFn('B'),
    apps: { baseN: hex('B') },
    appLegend: 'B',
  },
  {
    id: 'INV', row: 4,
    primary: f('inverse', 'x⁻¹', 'reciprocal'),
    shift: f('factorial', 'x!', 'factorial'),
    alpha: varFn('C'),
    apps: { baseN: hex('C') },
    appLegend: 'C',
  },
  {
    id: 'SIN', row: 4,
    primary: f('sin', 'sin', 'sine'),
    shift: f('asin', 'sin⁻¹', 'inverse sine'),
    alpha: varFn('D'),
    apps: { baseN: hex('D') },
    appLegend: 'D',
  },
  {
    id: 'COS', row: 4,
    primary: f('cos', 'cos', 'cosine'),
    shift: f('acos', 'cos⁻¹', 'inverse cosine'),
    alpha: varFn('E'),
    apps: { baseN: hex('E') },
    appLegend: 'E',
  },
  {
    id: 'TAN', row: 4,
    primary: f('tan', 'tan', 'tangent'),
    shift: f('atan', 'tan⁻¹', 'inverse tangent'),
    alpha: varFn('F'),
    apps: { baseN: hex('F') },
    appLegend: 'F',
  },

  // ── Row 5 ────────────────────────────────────────────────────────────────
  { id: 'STO', row: 5, primary: f('sto', 'STO', 'store'), shift: f('recall', 'RECALL', 'recall variables') },
  {
    id: 'ENG', row: 5,
    primary: f('eng', 'ENG', 'engineering notation'),
    shift: f('engleft', '←', 'engineering notation left'),
    apps: { complex: f('imag', '𝑖', 'imaginary unit') },
    appLegend: '𝑖',
  },
  {
    id: 'LPAREN', row: 5,
    primary: f('lparen', '(', 'open bracket'),
    shift: f('abs', 'Abs', 'absolute value'),
    alpha: varFn('y'),
    pc: ['('],
  },
  { id: 'RPAREN', row: 5, primary: f('rparen', ')', 'close bracket'), shift: f('comma', ',', 'comma'), pc: [')'] },
  {
    id: 'SD', row: 5,
    primary: f('sd', 'S⇔D', 'standard to decimal'),
    shift: f('fracconv', 'a b/c⇔d/c', 'mixed to improper fraction'),
  },
  {
    id: 'MPLUS', row: 5,
    primary: f('mplus', 'M+', 'memory plus'),
    shift: f('mminus', 'M−', 'memory minus'),
    alpha: varFn('M'),
  },

  // ── Row 6 ────────────────────────────────────────────────────────────────
  { id: 'D7', row: 6, primary: digit('7'), shift: f('const', 'CONST', 'scientific constants'), pc: ['7'] },
  { id: 'D8', row: 6, primary: digit('8'), shift: f('conv', 'CONV', 'metric conversion'), pc: ['8'] },
  { id: 'D9', row: 6, primary: digit('9'), shift: f('reset', 'RESET'), pc: ['9'] },
  {
    id: 'DEL', row: 6,
    primary: f('del', 'DEL', 'delete'),
    shift: f('ins', 'INS', 'insert'),
    alpha: f('undo', 'UNDO'),
    pc: ['Backspace'],
  },
  { id: 'AC', row: 6, primary: f('ac', 'AC', 'all clear'), shift: f('off', 'OFF', 'power off'), pc: ['Escape'] },

  // ── Row 7 ────────────────────────────────────────────────────────────────
  { id: 'D4', row: 7, primary: digit('4'), pc: ['4'] },
  { id: 'D5', row: 7, primary: digit('5'), pc: ['5'] },
  { id: 'D6', row: 7, primary: digit('6'), pc: ['6'] },
  { id: 'MUL', row: 7, primary: f('mul', '×', 'times'), shift: f('npr', 'nPr', 'permutations'), pc: ['*'] },
  { id: 'DIV', row: 7, primary: f('div', '÷', 'divide'), shift: f('ncr', 'nCr', 'combinations'), pc: ['/'] },

  // ── Row 8 ────────────────────────────────────────────────────────────────
  { id: 'D1', row: 8, primary: digit('1'), pc: ['1'] },
  { id: 'D2', row: 8, primary: digit('2'), pc: ['2'] },
  { id: 'D3', row: 8, primary: digit('3'), pc: ['3'] },
  { id: 'ADD', row: 8, primary: f('add', '+', 'plus'), shift: f('pol', 'Pol', 'polar coordinates'), pc: ['+'] },
  { id: 'SUB', row: 8, primary: f('sub', '−', 'minus'), shift: f('rec', 'Rec', 'rectangular coordinates'), pc: ['-'] },

  // ── Row 9 ────────────────────────────────────────────────────────────────
  { id: 'D0', row: 9, primary: digit('0'), shift: f('rnd', 'Rnd', 'round'), pc: ['0'] },
  {
    id: 'DOT', row: 9,
    primary: f('dot', '.', 'decimal point'),
    shift: f('ran', 'Ran#', 'random number'),
    alpha: f('ranint', 'RanInt', 'random integer'),
    pc: ['.'],
  },
  {
    id: 'EXP', row: 9,
    primary: f('exp10', '×10ˣ', 'times ten to the power'),
    shift: f('pi', 'π', 'pi'),
    alpha: f('e', '𝑒', 'e'),
  },
  {
    id: 'ANS', row: 9,
    primary: f('ans', 'Ans', 'answer'),
    shift: f('percent', '%', 'percent'),
    alpha: f('preans', 'PreAns', 'previous answer'),
  },
  { id: 'EQ', row: 9, primary: f('eq', '=', 'equals'), shift: f('approx', '≈', 'decimal result'), pc: ['Enter', '='] },
];

/**
 * PC keys that stand for a sequence of calculator keys, because the function
 * sits on a SHIFT layer (e.g. "," is SHIFT then ")").
 */
export const PC_SEQUENCES: Readonly<Record<string, readonly KeyId[]>> = {
  ',': ['SHIFT', 'RPAREN'],
};

const BY_ID: ReadonlyMap<KeyId, KeyDef> = new Map(KEYS.map((k) => [k.id, k]));

export function keyDef(id: KeyId): KeyDef {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`Unknown key ${id}`);
  return def;
}

/** The modifier keys. They latch a layer instead of performing a function. */
export const MODIFIER_KEYS: ReadonlySet<KeyId> = new Set<KeyId>(['SHIFT', 'ALPHA']);

/** Keys that name a variable while STO waits (no ALPHA needed). */
export const VARIABLE_KEYS: Readonly<Partial<Record<KeyId, string>>> = {
  NEG: 'A', DMS: 'B', INV: 'C', SIN: 'D', COS: 'E', TAN: 'F', MPLUS: 'M', X: 'x', LPAREN: 'y',
};

/**
 * The function a key performs in a layer and app, or null when that layer
 * of the key is empty on a hardware calculator.
 */
export function resolveKey(id: KeyId, layer: Layer, app: AppId): KeyFunction | null {
  const def = keyDef(id);
  if (layer === 'shift') return def.shift ?? null;
  if (layer === 'alpha') return def.alpha ?? null;
  return def.apps?.[app] ?? def.primary;
}

/** Map a `KeyboardEvent.key` to the calculator keys it presses, if any. */
export function pcKeySequence(key: string): readonly KeyId[] | null {
  const seq = PC_SEQUENCES[key];
  if (seq) return seq;
  for (const def of KEYS) {
    if (def.pc?.includes(key)) return [def.id];
  }
  return null;
}

/** Human-readable PC binding of a key, for its tooltip. */
export function pcBindingLabel(id: KeyId): string | null {
  const names: Record<string, string> = {
    Shift: 'Shift (tap)', Alt: 'Alt (tap)', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    Backspace: 'Backspace', Escape: 'Esc', Enter: 'Enter',
  };
  const def = keyDef(id);
  const own = (def.pc ?? []).map((k) => names[k] ?? k);
  const seqs = Object.entries(PC_SEQUENCES)
    .filter(([, seq]) => seq[seq.length - 1] === id)
    .map(([k]) => `${k} (SHIFT layer)`);
  const all = [...own, ...seqs];
  return all.length ? all.join(', ') : null;
}
