/**
 * Spreadsheet app (milestone 10): a 5 × 45 grid of constants and formulas.
 *
 * A formula is kept as its typed tokens (after the =) in the cell where it was
 * typed. A reference is a column letter A–E and a row number 1–45, each made
 * absolute by a $ in front; Min( Max( Mean( Sum( take a range A1:B5. Before a
 * formula is evaluated, each reference and range function is replaced by a
 * temporary variable holding its value, so the ordinary evaluator does the
 * rest. Copying or filling a formula moves its relative references.
 */
import type { MachineState } from '../machine/machine';
import type { AppScreen } from './screens';
import { CalcError } from '../engine/errors';
import { ZERO, type Num } from '../engine/number';
import { EMPTY_LINE, editorOf, insert, type LineEditor } from '../editor/line';
import { evalReal } from './calculate/calculate';
import type { Memory, SheetCell, SheetMemory } from './calculate/memory';
import type { Settings } from '../machine/settings';
import { digitOf, editEntry, min, typed } from './entry';

export const SHEET_COLS = ['A', 'B', 'C', 'D', 'E'] as const;
export const SHEET_ROW_COUNT = 45;
export const SHEET_BYTES = 1700;
/** Bytes a constant takes; a formula takes its tokens plus FORMULA_OVERHEAD, and at most FORMULA_MAX tokens. */
export const CONSTANT_BYTES = 10;
export const FORMULA_OVERHEAD = 11;
export const FORMULA_MAX = 49;

export const EMPTY_SHEET: SheetMemory = { cells: {}, values: {} };

export type SheetScreen =
  | { readonly kind: 'sheetGrid'; readonly r: number; readonly c: number; readonly entry: LineEditor }
  | { readonly kind: 'sheetMenu'; readonly typing: boolean; readonly page: number; readonly r: number; readonly c: number; readonly entry: LineEditor }
  | {
      readonly kind: 'sheetFill'; readonly value: boolean; readonly sel: number;
      readonly formula: LineEditor; readonly range: LineEditor; readonly r: number; readonly c: number;
    }
  | { readonly kind: 'sheetFree'; readonly r: number; readonly c: number }
  | { readonly kind: 'sheetDelAll'; readonly r: number; readonly c: number }
  | { readonly kind: 'sheetPaste'; readonly cut: boolean; readonly from: { readonly r: number; readonly c: number }; readonly r: number; readonly c: number }
  | { readonly kind: 'sheetGrab'; readonly r: number; readonly c: number; readonly back: { readonly r: number; readonly c: number; readonly entry: LineEditor } };

export const cellName = (r: number, c: number): string => `${SHEET_COLS[c] ?? '?'}${r + 1}`;

/** OPTN items on the grid, and while a cell is being typed. */
export const SHEET_MENU = ['Fill Formula', 'Fill Value', 'Edit Cell', 'Free Space', 'Delete All', 'Recalculate', 'Copy & Paste', 'Cut & Paste'] as const;
export const SHEET_TYPING_MENU = ['Grab', '$', 'Min(', 'Max(', 'Mean(', 'Sum('] as const;
const TYPING_TOKENS: Readonly<Record<string, string>> = { '$': 'dollar', 'Min(': 'ssmin', 'Max(': 'ssmax', 'Mean(': 'ssmean', 'Sum(': 'sssum' };
const RANGE_FNS = new Set(['ssmin', 'ssmax', 'ssmean', 'sssum']);

// ── References ─────────────────────────────────────────────────────────────

interface Ref { readonly r: number; readonly c: number; readonly absR: boolean; readonly absC: boolean; readonly end: number }
type RefRead = { readonly kind: 'ref'; readonly ref: Ref } | { readonly kind: 'bad'; readonly end: number } | null;

/** A reference starting at token i: [$]letter[$]digits. A letter without a row number is a Syntax ERROR; a row past 45 a Range ERROR. */
function readRef(t: readonly string[], i: number): RefRead {
  let j = i;
  const absC = t[j] === 'dollar';
  if (absC) j++;
  const m = /^var\.([A-E])$/.exec(t[j] ?? '');
  if (!m) return null;
  const c = SHEET_COLS.indexOf(m[1] as (typeof SHEET_COLS)[number]);
  j++;
  const absR = t[j] === 'dollar';
  if (absR) j++;
  let digits = '';
  while (/^digit\.\d$/.test(t[j] ?? '') && digits.length < 3) digits += (t[j++] ?? '').slice(6);
  if (!digits) throw new CalcError('Syntax', i);
  const row = Number(digits);
  if (row < 1 || row > SHEET_ROW_COUNT) return { kind: 'bad', end: j };
  return { kind: 'ref', ref: { r: row - 1, c, absR, absC, end: j } };
}

/** readRef without the Syntax ERROR, for scanning a formula already stored. */
function tryRef(t: readonly string[], i: number): RefRead {
  try {
    return readRef(t, i);
  } catch {
    return null;
  }
}

const refTokens = (r: number, c: number, absR: boolean, absC: boolean): string[] => [
  ...(absC ? ['dollar'] : []), `var.${SHEET_COLS[c] ?? 'A'}`, ...(absR ? ['dollar'] : []), ...[...String(r + 1)].map((d) => `digit.${d}`),
];

/** The formula moved by (dr, dc): relative references follow; one that leaves the grid becomes ?. */
export function shiftFormula(t: readonly string[], dr: number, dc: number): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < t.length) {
    const got = tryRef(t, i);
    if (got?.kind === 'ref') {
      const { ref } = got;
      const r = ref.absR ? ref.r : ref.r + dr;
      const c = ref.absC ? ref.c : ref.c + dc;
      if (r < 0 || r >= SHEET_ROW_COUNT || c < 0 || c >= SHEET_COLS.length) out.push('sheet.bad');
      else out.push(...refTokens(r, c, ref.absR, ref.absC));
      i = ref.end;
      continue;
    }
    if (got?.kind === 'bad') {
      out.push('sheet.bad');
      i = got.end;
      continue;
    }
    out.push(t[i] ?? '');
    i++;
  }
  return out;
}

/** The cells a formula reads, including every cell of its ranges. */
function dependsOn(t: readonly string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < t.length) {
    const got = tryRef(t, i);
    if (got?.kind === 'ref') {
      const a = got.ref;
      if (t[a.end] === 'colon') {
        const b = tryRef(t, a.end + 1);
        if (b?.kind === 'ref') {
          for (const [r, c] of rect(a, b.ref)) out.push(cellName(r, c));
          i = b.ref.end;
          continue;
        }
      }
      out.push(cellName(a.r, a.c));
      i = a.end;
      continue;
    }
    i = got ? got.end : i + 1;
  }
  return out;
}

function rect(a: { r: number; c: number }, b: { r: number; c: number }): [number, number][] {
  const out: [number, number][] = [];
  const [r0, r1] = a.r <= b.r ? [a.r, b.r] : [b.r, a.r];
  const [c0, c1] = a.c <= b.c ? [a.c, b.c] : [b.c, a.c];
  for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) out.push([r, c]);
  return out;
}

/** Whether a cell can reach itself through the formulas' references. */
export function hasCycle(cells: Readonly<Record<string, SheetCell>>, start: string): boolean {
  const seen = new Set<string>();
  const walk = (key: string): boolean => {
    const cell = cells[key];
    if (cell?.k !== 'f') return false;
    for (const d of dependsOn(cell.t)) {
      if (d === start) return true;
      if (seen.has(d)) continue;
      seen.add(d);
      if (walk(d)) return true;
    }
    return false;
  };
  return walk(start);
}

// ── Values ─────────────────────────────────────────────────────────────────

type Lookup = (r: number, c: number) => Num | null;

/** Evaluate a formula's tokens; references read values through `lookup` (null: that cell shows ERROR). */
function evalTokens(t: readonly string[], lookup: Lookup, mem: Memory, settings: Settings, cells: Readonly<Record<string, SheetCell>>): Num {
  const out: string[] = [];
  const vars: Record<string, Num> = {};
  let k = 0;
  const fresh = (v: Num): void => {
    const name = `@${k++}`;
    vars[name] = v;
    out.push(`var.${name}`);
  };
  const need = (r: number, c: number): Num => {
    const v = lookup(r, c);
    if (v === null) throw new CalcError('Math', null);
    return v;
  };
  let i = 0;
  while (i < t.length) {
    const tok = t[i] ?? '';
    if (tok === 'sheet.bad') throw new CalcError('Range', i);
    if (RANGE_FNS.has(tok)) {
      const a = readRef(t, i + 1);
      if (a?.kind !== 'ref' || t[a.ref.end] !== 'colon') throw new CalcError('Syntax', i);
      const b = readRef(t, a.ref.end + 1);
      if (b?.kind !== 'ref') throw new CalcError('Syntax', i);
      if (b.ref.end < t.length && t[b.ref.end] !== 'rparen') throw new CalcError('Syntax', b.ref.end);
      const vals = rect(a.ref, b.ref).filter(([r, c]) => cells[cellName(r, c)] !== undefined).map(([r, c]) => need(r, c));
      fresh(aggregate(tok, vals));
      i = b.ref.end + 1;
      continue;
    }
    const got = readRef(t, i);
    if (got?.kind === 'bad') throw new CalcError('Range', i);
    if (got?.kind === 'ref') {
      fresh(need(got.ref.r, got.ref.c));
      i = got.ref.end;
      continue;
    }
    if (tok === 'dollar' || tok === 'colon') throw new CalcError('Syntax', i);
    out.push(tok);
    i++;
  }
  return evalReal(out, mem, settings, vars).value;
}

/** Min, Max, Mean or Sum of a range's filled cells; an empty range has no Min, Max or Mean. */
function aggregate(fn: string, vals: readonly Num[]): Num {
  if (fn === 'sssum') return vals.reduce((a: Num, v) => a.plus(v), ZERO);
  if (!vals.length) throw new CalcError('Math', null);
  if (fn === 'ssmean') return vals.reduce((a: Num, v) => a.plus(v), ZERO).div(vals.length);
  return vals.reduce((a, v) => ((fn === 'ssmin' ? v.lt(a) : v.gt(a)) ? v : a));
}

/** Every cell's value, recomputed from the formulas (Auto Calc, Recalculate). */
export function computeAll(cells: Readonly<Record<string, SheetCell>>, mem: Memory, settings: Settings): Record<string, Num | null> {
  const memo = new Map<string, Num | null>();
  const visiting = new Set<string>();
  const value = (key: string): Num | null => {
    const known = memo.get(key);
    if (known !== undefined) return known;
    const cell = cells[key];
    if (!cell) return ZERO;
    if (cell.k === 'num') return cell.v;
    if (visiting.has(key)) return null;
    visiting.add(key);
    let v: Num | null;
    try {
      v = evalTokens(cell.t, (r, c) => value(cellName(r, c)), mem, settings, cells);
    } catch (e) {
      if (!(e instanceof CalcError)) throw e;
      v = null;
    }
    visiting.delete(key);
    memo.set(key, v);
    return v;
  };
  return Object.fromEntries(Object.keys(cells).map((key) => [key, value(key)]));
}

/** One cell's value from the values already shown (Auto Calc Off). */
function computeOne(sheet: SheetMemory, key: string, mem: Memory, settings: Settings): Num | null {
  const cell = sheet.cells[key];
  if (!cell) return null;
  if (cell.k === 'num') return cell.v;
  const lookup: Lookup = (r, c) => {
    const k = cellName(r, c);
    const other = sheet.cells[k];
    if (!other) return ZERO;
    if (other.k === 'num') return other.v;
    return sheet.values[k] ?? null;
  };
  try {
    return evalTokens(cell.t, lookup, mem, settings, sheet.cells);
  } catch (e) {
    if (e instanceof CalcError) return null;
    throw e;
  }
}

/** The sheet after its cells changed: all recalculated with Auto Calc On, else only the changed cells. */
function updated(cells: Readonly<Record<string, SheetCell>>, changed: readonly string[], prev: SheetMemory, mem: Memory, settings: Settings): SheetMemory {
  if (settings.spreadsheetAutoCalc) return { cells, values: computeAll(cells, mem, settings) };
  const values: Record<string, Num | null> = Object.fromEntries(Object.entries(prev.values).filter(([k]) => cells[k] !== undefined));
  let sheet: SheetMemory = { cells, values };
  for (const key of changed) {
    if (!cells[key]) continue;
    values[key] = computeOne(sheet, key, mem, settings);
    sheet = { cells, values };
  }
  return sheet;
}

export function bytesUsed(cells: Readonly<Record<string, SheetCell>>): number {
  return Object.values(cells).reduce((n, cell) => n + (cell.k === 'num' ? CONSTANT_BYTES : cell.t.length + FORMULA_OVERHEAD), 0);
}

/** A cell's text in the bottom line with Show Cell Formula: =formula or the constant. */
export const formulaTokens = (cell: SheetCell | undefined): string[] | null => (cell?.k === 'f' ? ['eqsign', ...cell.t] : null);

// ── Key handling ───────────────────────────────────────────────────────────

/** A range typed on the Fill screen: A2:A10, or one cell; empty means the selected cell. */
function readRange(t: readonly string[], r: number, c: number): { a: { r: number; c: number }; b: { r: number; c: number } } {
  if (!t.length) return { a: { r, c }, b: { r, c } };
  const a = readRef(t, 0);
  if (a?.kind === 'bad') throw new CalcError('Range', 0);
  if (a?.kind !== 'ref') throw new CalcError('Syntax', 0);
  if (a.ref.end === t.length) return { a: a.ref, b: a.ref };
  if (t[a.ref.end] !== 'colon') throw new CalcError('Syntax', a.ref.end);
  const b = readRef(t, a.ref.end + 1);
  if (b?.kind === 'bad') throw new CalcError('Range', a.ref.end + 1);
  if (b?.kind !== 'ref' || b.ref.end !== t.length) throw new CalcError('Syntax', a.ref.end + 1);
  return { a: a.ref, b: b.ref };
}

/** Typed keys in a cell: anything that starts an expression, and the = that starts a formula. */
const sheetTyped = (e: LineEditor) => (fn: string): string[] | null => (fn === 'eqsign' && e.cursor === 0 && e.tokens[0] !== 'eqsign' ? ['eqsign'] : typed(fn));

export function sheetPress(s: MachineState, sc: SheetScreen, fn: string): MachineState {
  const mem = s.memory;
  const sheet = mem.sheet ?? EMPTY_SHEET;
  const settings = s.settings;
  const go = (screen: AppScreen | null, memory: Memory = mem): MachineState => ({ ...s, screen, memory });
  const grid = (r: number, c: number, entry: LineEditor = EMPTY_LINE): Extract<SheetScreen, { kind: 'sheetGrid' }> => ({ kind: 'sheetGrid', r, c, entry });
  const fail = (kind: CalcError['kind'], back: AppScreen): MachineState => go({ kind: 'error', error: kind, back });
  /** Put cells in; a cycle is a Circular ERROR and going over 1700 bytes a Memory ERROR, and nothing changes. */
  const commit = (cells: Record<string, SheetCell>, changed: string[], back: AppScreen, next: AppScreen): MachineState => {
    if (bytesUsed(cells) > SHEET_BYTES) return fail('Memory', back);
    if (changed.some((k) => hasCycle(cells, k))) return fail('Circular', back);
    return go(next, { ...mem, sheet: updated(cells, changed, sheet, mem, settings) });
  };
  switch (sc.kind) {
    case 'sheetGrid': {
      const e = sc.entry;
      const key = cellName(sc.r, sc.c);
      if (fn === 'ac') return e.tokens.length ? go({ ...sc, entry: EMPTY_LINE }) : s;
      if (fn === 'optn') return go({ kind: 'sheetMenu', typing: e.tokens.length > 0, page: 0, r: sc.r, c: sc.c, entry: e });
      if (fn === 'del' && !e.tokens.length) {
        if (!sheet.cells[key]) return s;
        const cells = Object.fromEntries(Object.entries(sheet.cells).filter(([k]) => k !== key));
        return go(sc, { ...mem, sheet: updated(cells, [], sheet, mem, settings) });
      }
      if (fn === 'eq' && e.tokens.length) {
        const next = grid(min(sc.r + 1, SHEET_ROW_COUNT - 1), sc.c);
        let cell: SheetCell;
        try {
          if (e.tokens[0] === 'eqsign') {
            const t = e.tokens.slice(1);
            if (!t.length) throw new CalcError('Syntax', 1);
            if (t.length > FORMULA_MAX) throw new CalcError('Memory', null);
            cell = { k: 'f', t };
            // Check the formula reads: a wrong reference or bracket keeps it on the screen.
            try {
              evalTokens(t, (r, c) => sheet.values[cellName(r, c)] ?? ZERO, mem, settings, sheet.cells);
            } catch (err) {
              if (err instanceof CalcError && err.kind === 'Syntax') throw err;
            }
          } else {
            const v = evalTokens(e.tokens, (r, c) => {
              const other = sheet.cells[cellName(r, c)];
              return other ? (other.k === 'num' ? other.v : sheet.values[cellName(r, c)] ?? null) : ZERO;
            }, mem, settings, sheet.cells);
            cell = { k: 'num', v };
          }
        } catch (err) {
          if (err instanceof CalcError) return fail(err.kind, sc);
          throw err;
        }
        return commit({ ...sheet.cells, [key]: cell }, [key], sc, next);
      }
      if (fn.startsWith('cursor.') && !(e.tokens.length && (fn === 'cursor.left' || fn === 'cursor.right'))) {
        const r = sc.r + (fn === 'cursor.up' ? -1 : fn === 'cursor.down' ? 1 : 0);
        const c = sc.c + (fn === 'cursor.left' ? -1 : fn === 'cursor.right' ? 1 : 0);
        if (r < 0 || r >= SHEET_ROW_COUNT || c < 0 || c >= SHEET_COLS.length) return s;
        return go(grid(r, c));
      }
      const next = editEntry(e, fn, sheetTyped(e));
      return next ? go({ ...sc, entry: next }) : s;
    }
    case 'sheetMenu': {
      const back = grid(sc.r, sc.c, sc.entry);
      const items = sc.typing ? SHEET_TYPING_MENU : SHEET_MENU;
      const pages = items.length > 4 ? 2 : 1;
      if (fn === 'ac' || fn === 'optn') return go(back);
      if (fn === 'cursor.down' || fn === 'cursor.up') return go({ ...sc, page: (sc.page + 1) % pages });
      const item = items[digitOf(fn) - 1];
      if (!item) return s;
      if (sc.typing) {
        if (item === 'Grab') return go({ kind: 'sheetGrab', r: sc.r, c: sc.c, back: { r: sc.r, c: sc.c, entry: sc.entry } });
        return go({ ...back, entry: insert(sc.entry, [TYPING_TOKENS[item] ?? 'dollar']) });
      }
      const key = cellName(sc.r, sc.c);
      switch (item) {
        case 'Fill Formula':
        case 'Fill Value':
          return go({
            kind: 'sheetFill', value: item === 'Fill Value', sel: 0, r: sc.r, c: sc.c,
            formula: item === 'Fill Value' ? EMPTY_LINE : editorOf(['eqsign']), range: EMPTY_LINE,
          });
        case 'Edit Cell': {
          const cell = sheet.cells[key];
          if (!cell) return go(back);
          return go(grid(sc.r, sc.c, editorOf(cell.k === 'f' ? ['eqsign', ...cell.t] : numberTokens(cell.v))));
        }
        case 'Free Space': return go({ kind: 'sheetFree', r: sc.r, c: sc.c });
        case 'Delete All': return go({ kind: 'sheetDelAll', r: sc.r, c: sc.c });
        case 'Recalculate': return go(back, { ...mem, sheet: { cells: sheet.cells, values: computeAll(sheet.cells, mem, settings) } });
        default:
          if (!sheet.cells[key]) return go(back);
          return go({ kind: 'sheetPaste', cut: item === 'Cut & Paste', from: { r: sc.r, c: sc.c }, r: sc.r, c: sc.c });
      }
    }
    case 'sheetFill': {
      const editing = sc.sel === 0 ? sc.formula : sc.range;
      const back = grid(sc.r, sc.c);
      if (fn === 'ac') return go(back);
      if (fn === 'cursor.up' || fn === 'cursor.down') return go({ ...sc, sel: sc.sel === 0 ? 1 : 0 });
      if (fn === 'eq' && sc.sel === 0) return go({ ...sc, sel: 1 });
      if (fn === 'eq') {
        try {
          const { a, b } = readRange(sc.range.tokens, sc.r, sc.c);
          const top = { r: a.r <= b.r ? a.r : b.r, c: a.c <= b.c ? a.c : b.c };
          const cells: Record<string, SheetCell> = { ...sheet.cells };
          const keys: string[] = [];
          if (sc.value) {
            const v = evalTokens(sc.formula.tokens, (r, c) => sheet.values[cellName(r, c)] ?? ZERO, mem, settings, sheet.cells);
            for (const [r, c] of rect(a, b)) { cells[cellName(r, c)] = { k: 'num', v }; keys.push(cellName(r, c)); }
          } else {
            const t = sc.formula.tokens[0] === 'eqsign' ? sc.formula.tokens.slice(1) : sc.formula.tokens;
            if (!t.length) throw new CalcError('Syntax', 0);
            if (t.length > FORMULA_MAX) throw new CalcError('Memory', null);
            for (const [r, c] of rect(a, b)) {
              cells[cellName(r, c)] = { k: 'f', t: shiftFormula(t, r - top.r, c - top.c) };
              keys.push(cellName(r, c));
            }
          }
          return commit(cells, keys, { ...sc }, grid(top.r, top.c));
        } catch (err) {
          if (err instanceof CalcError) return fail(err.kind, sc);
          throw err;
        }
      }
      const accept = sc.sel === 0 && !sc.value ? sheetTyped(editing) : (k: string): string[] | null => typed(k);
      const next = editEntry(editing, fn, accept);
      if (!next) return s;
      return go(sc.sel === 0 ? { ...sc, formula: next } : { ...sc, range: next });
    }
    case 'sheetFree':
      return fn === 'ac' || fn === 'eq' ? go(grid(sc.r, sc.c)) : s;
    case 'sheetDelAll':
      if (fn === 'eq') return go(grid(0, 0), { ...mem, sheet: EMPTY_SHEET });
      return fn === 'ac' ? go(grid(sc.r, sc.c)) : s;
    case 'sheetPaste':
    case 'sheetGrab': {
      if (fn.startsWith('cursor.')) {
        const r = sc.r + (fn === 'cursor.up' ? -1 : fn === 'cursor.down' ? 1 : 0);
        const c = sc.c + (fn === 'cursor.left' ? -1 : fn === 'cursor.right' ? 1 : 0);
        if (r < 0 || r >= SHEET_ROW_COUNT || c < 0 || c >= SHEET_COLS.length) return s;
        return go({ ...sc, r, c });
      }
      if (sc.kind === 'sheetGrab') {
        const back = grid(sc.back.r, sc.back.c, sc.back.entry);
        if (fn === 'ac') return go(back);
        if (fn === 'eq') return go({ ...back, entry: insert(sc.back.entry, refTokens(sc.r, sc.c, false, false)) });
        return s;
      }
      if (fn === 'ac') return go(grid(sc.from.r, sc.from.c));
      if (fn !== 'eq') return s;
      const from = cellName(sc.from.r, sc.from.c);
      const to = cellName(sc.r, sc.c);
      const cell = sheet.cells[from];
      if (!cell || from === to) return go(grid(sc.r, sc.c));
      // Copy moves relative references; Cut keeps them pointing where they did.
      const moved: SheetCell = cell.k === 'f' && !sc.cut ? { k: 'f', t: shiftFormula(cell.t, sc.r - sc.from.r, sc.c - sc.from.c) } : cell;
      const kept = Object.fromEntries(Object.entries(sheet.cells).filter(([k]) => !(sc.cut && k === from)));
      const cells: Record<string, SheetCell> = { ...kept, [to]: moved };
      return commit(cells, [to], sc, grid(sc.r, sc.c));
    }
    default:
      return s;
  }
}

/** A constant as typed tokens, for Edit Cell. */
function numberTokens(v: Num): string[] {
  const text = v.toString();
  const [m = '0', e] = text.split('e');
  const out: string[] = [];
  for (const ch of m) out.push(ch === '-' ? 'neg' : ch === '.' ? 'dot' : `digit.${ch}`);
  if (e) {
    out.push('exp10');
    for (const ch of e.replace('+', '')) out.push(ch === '-' ? 'neg' : `digit.${ch}`);
  }
  return out;
}

/** The value of the selected cell, for the answer and the bottom line: undefined for an empty cell. */
export function sheetValue(sheet: SheetMemory, r: number, c: number): Num | null | undefined {
  const key = cellName(r, c);
  const cell = sheet.cells[key];
  if (!cell) return undefined;
  return cell.k === 'num' ? cell.v : sheet.values[key] ?? null;
}

export const freeBytes = (sheet: SheetMemory): number => SHEET_BYTES - bytesUsed(sheet.cells);

/** Rebuild the values after loading saved cells. */
export const withValues = (cells: Readonly<Record<string, SheetCell>>, mem: Memory, settings: Settings): SheetMemory =>
  ({ cells, values: computeAll(cells, mem, settings) });
