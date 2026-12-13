/**
 * Shared helpers for app screens: one-line entries (cells, parameters,
 * coefficients), digit keys and integer helpers for cursor positions
 * (Math.* is kept out of app code).
 */
import type { MachineState } from '../machine/machine';
import type { AppScreen } from './screens';
import { CalcError } from '../engine/errors';
import type { Num } from '../engine/number';
import { del, insert, moveLeft, moveRight, type LineEditor } from '../editor/line';
import { evalReal, inputTokens } from './calculate/calculate';
import type { Memory } from './calculate/memory';

export const min = (...a: number[]): number => a.reduce((m, x) => (x < m ? x : m));
export const max = (...a: number[]): number => a.reduce((m, x) => (x > m ? x : m));
export const ceilDiv = (a: number, b: number): number => (a + b - 1 - ((a + b - 1) % b)) / b;

/** Keys typed into a cell or parameter (anything that starts or continues an expression). */
export function typed(fn: string): string[] | null {
  if (fn === 'eqsign' || /^(mat|vct)\./.test(fn)) return null;
  return inputTokens(fn);
}

/** Editing keys on a one-line entry: DEL, ◀ ▶ and typing. Returns null for any other key. */
export function editEntry(e: LineEditor, fn: string, accept: (fn: string) => string[] | null = typed): LineEditor | null {
  if (fn === 'del') return del(e);
  if (e.tokens.length && fn === 'cursor.left') return moveLeft(e);
  if (e.tokens.length && fn === 'cursor.right') return moveRight(e);
  const t = accept(fn);
  return t ? insert(e, t) : null;
}

export const digitOf = (fn: string): number => {
  const m = /^digit\.(\d)$/.exec(fn);
  return m ? Number(m[1]) : -1;
};

/** Evaluate an entry; a failure becomes an error screen that returns to `back`. */
export function evalEntry(s: MachineState, e: LineEditor, back: AppScreen, vars: Readonly<Record<string, Num>> = {}):
  { value: Num; memory: Memory } | { error: AppScreen } {
  try {
    return evalReal(e.tokens, s.memory, s.settings, vars);
  } catch (err) {
    if (err instanceof CalcError) return { error: { kind: 'error', error: err.kind, back } };
    throw err;
  }
}
