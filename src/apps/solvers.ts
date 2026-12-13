/**
 * Equation/Func, Inequality and Ratio apps (milestone 10): the type and
 * degree lists, the coefficient editor, and the solution screens. The maths
 * is in engine/polynomial.ts; this file is the key handling and the text of
 * each solution.
 */
import type { MachineState } from '../machine/machine';
import type { AppScreen } from './screens';
import type { Settings } from '../machine/settings';
import { CalcError } from '../engine/errors';
import { D, ZERO, type Num } from '../engine/number';
import { EMPTY_LINE, type LineEditor } from '../editor/line';
import { pushAns, storeVar, type Memory } from './calculate/memory';
import { exactMode, exactText, exactTokens, recognise, showable, type Exact } from '../engine/exact';
import { formatNumber } from '../format/number';
import {
  polyRoots, quadraticVertex, solveInequality, solveRatio, solveSimul, type Exactly, type Piece, type Relation,
} from '../engine/polynomial';
import { digitOf, editEntry, evalEntry, min } from './entry';

export type SolverScreen =
  | { readonly kind: 'eqType' }
  | { readonly kind: 'eqCount'; readonly poly: boolean }
  | { readonly kind: 'ineqDegree' }
  | { readonly kind: 'ineqForm'; readonly deg: number }
  | { readonly kind: 'ratioType' }
  | { readonly kind: 'coef'; readonly key: string; readonly rel: Relation | null; readonly r: number; readonly c: number; readonly entry: LineEditor }
  | { readonly kind: 'eqResult'; readonly key: string; readonly i: number }
  | { readonly kind: 'ineqResult'; readonly key: string; readonly rel: Relation; readonly top: number }
  | { readonly kind: 'ratioResult'; readonly key: string };

export const RELATIONS: readonly Relation[] = ['gt', 'lt', 'ge', 'le'];
const REL_TEXT: Readonly<Record<Relation, string>> = { gt: '>0', lt: '<0', ge: '≥0', le: '≤0' };
const UNKNOWNS = ['x', 'y', 'z', 't'];
const LETTERS = ['a', 'b', 'c', 'd', 'e'];
const SUB = ['₁', '₂', '₃', '₄'];

/** The left side of a degree-n polynomial: ax²+bx+c, ax³+bx²+cx+d, ax⁴+…+e. */
export function polyText(deg: number): string {
  const pow = ['', 'x', 'x²', 'x³', 'x⁴'];
  return LETTERS.slice(0, deg + 1).map((l, i) => `${l}${pow[deg - i] ?? ''}`).join('+');
}

export const ineqFormLines = (deg: number): string[] => RELATIONS.map((r, i) => `${i + 1}:${polyText(deg)}${REL_TEXT[r]}`);

/** The coefficient editor's shape: rows, column heads, and a title line. */
export function coefShape(key: string): { rows: number; heads: string[]; title: string } {
  const n = Number(key.slice(-1));
  if (key.startsWith('simul')) return { rows: n, heads: LETTERS.slice(0, n + 1), title: `${n} unknowns` };
  if (key.startsWith('ratio')) return { rows: 1, heads: n === 1 ? ['A', 'B', 'D'] : ['A', 'B', 'C'], title: n === 1 ? 'A:B=X:D' : 'A:B=C:X' };
  return { rows: 1, heads: LETTERS.slice(0, n + 1), title: polyText(n) };
}

/** The editor's coefficients, row by row: zeros, or ones for Ratio. */
export function coefValues(mem: Memory, key: string): Num[] {
  const { rows, heads } = coefShape(key);
  const fill = key.startsWith('ratio') ? new D(1) : ZERO;
  const got = mem.coef?.[key] ?? [];
  return Array.from({ length: rows * heads.length }, (_, i) => got[i] ?? fill);
}

// ── Solutions ──────────────────────────────────────────────────────────────

/** One solution screen: a labelled value (complex roots have an imaginary part), or a message. */
export type Solution =
  | { readonly label: string; readonly re: Exactly; readonly im: Exactly | null }
  | { readonly message: string };

/** The solutions of an Equation/Func editor, one per screen. A zero leading coefficient is a Math ERROR. */
export function equationSolutions(mem: Memory, settings: Settings, key: string): Solution[] {
  const values = coefValues(mem, key);
  const n = Number(key.slice(-1));
  if (key.startsWith('simul')) {
    const rows = Array.from({ length: n }, (_, r) => values.slice(r * (n + 1), (r + 1) * (n + 1)));
    const got = solveSimul(rows);
    if (got.kind === 'none') return [{ message: 'No Solution' }];
    if (got.kind === 'infinite') return [{ message: 'Infinite Solution' }];
    return got.values.map((re, i) => ({ label: UNKNOWNS[i] ?? 'x', re, im: null }));
  }
  const all = polyRoots(values);
  const roots = settings.equationComplexRoots ? all : all.filter((r) => r.im.value.isZero());
  const out: Solution[] = roots.length === 0 ? [{ message: 'No Real Roots' }]
    : roots.map((r, i) => ({ label: roots.length === 1 ? 'x' : `x${SUB[i] ?? ''}`, re: r.re, im: r.im.value.isZero() ? null : r.im }));
  if (n === 2) {
    const v = quadraticVertex(values[0] ?? ZERO, values[1] ?? ZERO, values[2] ?? ZERO);
    const what = v.minimum ? 'Minimum' : 'Maximum';
    out.push({ label: `x-Value ${what}`, re: v.x, im: null }, { label: `y-Value ${what}`, re: v.y, im: null });
  }
  return out;
}

/** The exact form to show for a value, when the output mode shows exact forms and it has a showable one. */
function exactOf(x: Exactly, settings: Settings): Exact | null {
  const mode = exactMode(settings);
  if (!mode.exact || x.value.isInteger()) return null;
  const ex = x.exact ?? recognise(x.value, mode.surds);
  return ex && showable(ex, x.value, false) ? ex : null;
}

/** A value's text: exact where it can be, else the number in the display format. */
export function valueText(x: Exactly, settings: Settings): string {
  const ex = exactOf(x, settings);
  return ex ? exactText(ex, false, settings.inputOutput.startsWith('LineI')) : formatNumber(x.value, settings);
}

/** MathO tokens of a real value with an exact form, for the 2D result. */
export function valueTokens(x: Exactly, settings: Settings): string[] | null {
  if (settings.inputOutput !== 'MathI/MathO') return null;
  const ex = exactOf(x, settings);
  return ex ? exactTokens(ex, false) : null;
}

/** A solution's value text: a real value, or a+bi. */
export function solutionText(sol: Solution, settings: Settings): string {
  if ('message' in sol) return sol.message;
  if (!sol.im) return valueText(sol.re, settings);
  const im = sol.im.value;
  const mag: Exactly = { value: im.abs(), exact: null };
  const imText = mag.value.eq(1) ? '' : valueText({ value: mag.value, exact: sol.im.exact && im.isNeg() ? null : sol.im.exact }, settings);
  const re = sol.re.value.isZero() ? '' : valueText(sol.re, settings);
  const sign = im.isNeg() ? '−' : re ? '+' : '';
  return `${re}${sign}${imText}i`;
}

const PIECE_OPS = { lt: '<', le: '≤' } as const;

/** One piece of an inequality's solution: x<a, a≤x, a<x<b, x=a. */
export function pieceText(p: Piece, settings: Settings): string {
  if (p.kind === 'point') return `x=${valueText(p.at, settings)}`;
  const lo = p.lo ? `${valueText(p.lo, settings)}${p.loIn ? PIECE_OPS.le : PIECE_OPS.lt}` : '';
  const hi = p.hi ? `${p.hiIn ? PIECE_OPS.le : PIECE_OPS.lt}${valueText(p.hi, settings)}` : '';
  return `${lo}x${hi}`;
}

/** An inequality's solution as lines: the pieces, All Real Numbers or No Solution. */
export function inequalityLines(mem: Memory, settings: Settings, key: string, rel: Relation): string[] {
  const got = solveInequality(coefValues(mem, key), rel);
  if (got.kind === 'all') return ['All Real Numbers'];
  if (got.kind === 'none') return ['No Solution'];
  return got.pieces.map((p) => pieceText(p, settings));
}

export function ratioSolution(mem: Memory, key: string): Exactly {
  const [a = ZERO, b = ZERO, c = ZERO] = coefValues(mem, key);
  return solveRatio(key === 'ratio1' ? 'x3' : 'x4', a, b, c);
}

// ── Key handling ───────────────────────────────────────────────────────────

/** The screen an app opens on. */
export function solverStart(app: 'equation' | 'inequality' | 'ratio'): SolverScreen {
  return app === 'equation' ? { kind: 'eqType' } : app === 'inequality' ? { kind: 'ineqDegree' } : { kind: 'ratioType' };
}

const coef = (key: string, rel: Relation | null = null): SolverScreen => ({ kind: 'coef', key, rel, r: 0, c: 0, entry: EMPTY_LINE });

export function solverPress(s: MachineState, sc: SolverScreen, fn: string, storeTo?: string): MachineState {
  const mem = s.memory;
  const go = (screen: AppScreen | null, memory: Memory = mem): MachineState => ({ ...s, screen, memory });
  const fail = (e: unknown, back: AppScreen): MachineState => {
    if (e instanceof CalcError) return go({ kind: 'error', error: e.kind, back });
    throw e;
  };
  if (storeTo !== undefined) {
    // STO stores the shown solution (its real part) or the Ratio's X.
    if (sc.kind === 'eqResult') {
      const sol = safeSolutions(s, sc.key)?.[sc.i];
      return sol && !('message' in sol) ? { ...s, memory: storeVar(mem, storeTo, sol.re.value, sol.im?.value ?? ZERO) } : s;
    }
    if (sc.kind === 'ratioResult') return { ...s, memory: storeVar(mem, storeTo, ratioSolution(mem, sc.key).value) };
    return s;
  }
  const d = digitOf(fn);
  switch (sc.kind) {
    case 'eqType':
      if (d === 1 || d === 2) return go({ kind: 'eqCount', poly: d === 2 });
      return s;
    case 'eqCount':
      if (d >= 2 && d <= 4) return go(coef(`${sc.poly ? 'poly' : 'simul'}${d}`));
      return fn === 'ac' ? go({ kind: 'eqType' }) : s;
    case 'ineqDegree':
      return d >= 2 && d <= 4 ? go({ kind: 'ineqForm', deg: d }) : s;
    case 'ineqForm': {
      const rel = RELATIONS[d - 1];
      if (rel) return go(coef(`ineq${sc.deg}`, rel));
      return fn === 'ac' ? go({ kind: 'ineqDegree' }) : s;
    }
    case 'ratioType':
      return d === 1 || d === 2 ? go(coef(`ratio${d}`)) : s;
    case 'coef': {
      const { rows, heads } = coefShape(sc.key);
      const cols = heads.length;
      const e = sc.entry;
      if (fn === 'ac') return e.tokens.length ? go({ ...sc, entry: EMPTY_LINE }) : s;
      if (fn === 'optn') {
        // OPTN goes back to the app's first choice.
        const app = sc.key.startsWith('ineq') ? 'inequality' : sc.key.startsWith('ratio') ? 'ratio' : 'equation';
        return go(solverStart(app));
      }
      if (fn === 'eq' && e.tokens.length) {
        const got = evalEntry(s, e, sc);
        if ('error' in got) return go(got.error);
        const values = coefValues(mem, sc.key);
        values[sc.r * cols + sc.c] = got.value;
        const last = sc.c === cols - 1;
        const r = last ? min(sc.r + 1, rows - 1) : sc.r;
        const c = last ? (sc.r + 1 < rows ? 0 : sc.c) : sc.c + 1;
        return go({ ...sc, r, c, entry: EMPTY_LINE }, { ...got.memory, coef: { ...mem.coef, [sc.key]: values } });
      }
      if (fn === 'eq') {
        // = with nothing typed solves.
        try {
          if (sc.key.startsWith('ratio')) {
            const x = ratioSolution(mem, sc.key);
            return go({ kind: 'ratioResult', key: sc.key }, pushAns(mem, x.value));
          }
          if (sc.rel) {
            inequalityLines(mem, s.settings, sc.key, sc.rel);
            return go({ kind: 'ineqResult', key: sc.key, rel: sc.rel, top: 0 });
          }
          const sols = equationSolutions(mem, s.settings, sc.key);
          const first = sols[0];
          return go({ kind: 'eqResult', key: sc.key, i: 0 }, first && !('message' in first) && !first.im ? pushAns(mem, first.re.value) : mem);
        } catch (err) {
          return fail(err, sc);
        }
      }
      if (fn.startsWith('cursor.') && !(e.tokens.length && (fn === 'cursor.left' || fn === 'cursor.right'))) {
        const r = sc.r + (fn === 'cursor.up' ? -1 : fn === 'cursor.down' ? 1 : 0);
        const c = sc.c + (fn === 'cursor.left' ? -1 : fn === 'cursor.right' ? 1 : 0);
        if (r < 0 || r >= rows || c < 0 || c >= cols) return s;
        return go({ ...sc, r, c, entry: EMPTY_LINE });
      }
      const next = editEntry(e, fn);
      return next ? go({ ...sc, entry: next }) : s;
    }
    case 'eqResult': {
      const back = coef(sc.key);
      const sols = safeSolutions(s, sc.key) ?? [];
      if (fn === 'ac') return go(back);
      if (fn === 'eq' || fn === 'cursor.down') {
        if (sc.i + 1 < sols.length) return go({ ...sc, i: sc.i + 1 });
        return fn === 'eq' ? go(back) : s;
      }
      if (fn === 'cursor.up' && sc.i > 0) return go({ ...sc, i: sc.i - 1 });
      return s;
    }
    case 'ineqResult': {
      const lines = inequalityLines(mem, s.settings, sc.key, sc.rel);
      if (fn === 'ac' || fn === 'eq') return go(coef(sc.key, sc.rel));
      if (fn === 'cursor.down' && sc.top + 4 < lines.length) return go({ ...sc, top: sc.top + 1 });
      if (fn === 'cursor.up' && sc.top > 0) return go({ ...sc, top: sc.top - 1 });
      return s;
    }
    case 'ratioResult':
      return fn === 'ac' || fn === 'eq' ? go(coef(sc.key)) : s;
    default:
      return s;
  }
}

/** The solutions, or null when they give an error (the editor shows it on =). */
export function safeSolutions(s: MachineState, key: string): Solution[] | null {
  try {
    return equationSolutions(s.memory, s.settings, key);
  } catch (e) {
    if (e instanceof CalcError) return null;
    throw e;
  }
}
