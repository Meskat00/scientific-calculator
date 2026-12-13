/**
 * Calculator memory shared by the apps: the variables, Ans, PreAns and the
 * independent memory M. M is also variable M: storing to M and M+ change the
 * same cell, kept in `m`.
 */
import { ZERO, type Num } from '../../engine/number';
import type { Mat, Vec } from '../../engine/linalg';
import type { StatData } from '../../engine/stats';
import type { DistType } from '../../engine/dist';

/** Distribution app memory: the last parameters of each type and the List editor's x values. */
export interface DistMemory {
  readonly params: Readonly<Partial<Record<DistType, readonly Num[]>>>;
  readonly xs: readonly Num[];
}

/** Table app memory: f(x) and g(x) as input tokens, and the range. */
export interface TableMemory {
  readonly f: readonly string[];
  readonly g: readonly string[];
  readonly start: Num;
  readonly end: Num;
  readonly step: Num;
}

/** A Spreadsheet cell: a constant, or a formula's tokens after its = (as typed, in the cell's own position). */
export type SheetCell = { readonly k: 'num'; readonly v: Num } | { readonly k: 'f'; readonly t: readonly string[] };

/** Spreadsheet app memory: cells by name ("A1") and each cell's last calculated value (null shows ERROR). */
export interface SheetMemory {
  readonly cells: Readonly<Record<string, SheetCell>>;
  readonly values: Readonly<Record<string, Num | null>>;
}

export const VARIABLE_NAMES = ['A', 'B', 'C', 'D', 'E', 'F', 'M', 'x', 'y'] as const;

export interface Memory {
  /** A–F, x, y (M lives in `m`). */
  readonly vars: Readonly<Record<string, Num>>;
  readonly m: Num;
  readonly ans: Num;
  readonly preans: Num;
  /** Ran# / RanInt# generator state, a 64-bit whole number as decimal text. */
  readonly seed: string;
  /** Complex app: imaginary parts of variables, Ans ("Ans") and PreAns ("PreAns"); missing ones are 0. */
  readonly imag?: Readonly<Record<string, Num>>;
  /** Matrix app: MatA–MatD and MatAns ("Ans"). */
  readonly mats?: Readonly<Record<string, Mat>>;
  /** Vector app: VctA–VctD and VctAns ("Ans"). */
  readonly vcts?: Readonly<Record<string, Vec>>;
  /** Statistics app: the editor's data and its type. */
  readonly stat?: StatData;
  /** Distribution app (M9). */
  readonly dist?: DistMemory;
  /** Table app (M9). */
  readonly table?: TableMemory;
  /** Spreadsheet app (M10). */
  readonly sheet?: SheetMemory;
  /** Equation/Func, Inequality and Ratio coefficients (M10), by editor ("simul2", "poly3", "ineq4", "ratio1"), row by row. */
  readonly coef?: Readonly<Record<string, readonly Num[]>>;
}

export const EMPTY_MEMORY: Memory = {
  vars: Object.fromEntries(VARIABLE_NAMES.filter((v) => v !== 'M').map((v) => [v, ZERO])),
  m: ZERO,
  ans: ZERO,
  preans: ZERO,
  seed: '20261212',
};

/** Set (or clear, for 0) imaginary parts; the field is left out while every part is 0. */
function withImag(mem: Memory, parts: Readonly<Record<string, Num>>): Memory {
  const merged = { ...mem.imag, ...parts };
  const imag = Object.fromEntries(Object.entries(merged).filter(([, v]) => !v.isZero()));
  if (Object.keys(imag).length) return { ...mem, imag };
  if (!mem.imag) return mem;
  const rest: { -readonly [K in keyof Memory]: Memory[K] } = { ...mem };
  delete rest.imag;
  return rest;
}

export const imagOf = (mem: Memory, name: string): Num => mem.imag?.[name] ?? ZERO;

/** A new result becomes Ans; the old Ans becomes PreAns. `im` is a complex result's imaginary part. */
export const pushAns = (mem: Memory, value: Num, im: Num = ZERO): Memory =>
  withImag({ ...mem, preans: mem.ans, ans: value }, { PreAns: imagOf(mem, 'Ans'), Ans: im });

export function storeVar(mem: Memory, name: string, value: Num, im: Num = ZERO): Memory {
  const stored: Memory = name === 'M' ? { ...mem, m: value } : { ...mem, vars: { ...mem.vars, [name]: value } };
  return withImag(stored, { [name]: im });
}

export const storeMat = (mem: Memory, name: string, m: Mat): Memory => ({ ...mem, mats: { ...mem.mats, [name]: m } });
export const storeVct = (mem: Memory, name: string, v: Vec): Memory => ({ ...mem, vcts: { ...mem.vcts, [name]: v } });

export const readVar = (mem: Memory, name: string): Num => (name === 'M' ? mem.m : (mem.vars[name] ?? ZERO));

/** All variables, M included, for the evaluator. */
export const allVars = (mem: Memory): Record<string, Num> => ({ ...mem.vars, M: mem.m });

/** Memory without one app's saved data (Statistics data, Distribution values or Table setup). */
export const withoutApp = (mem: Memory, key: 'stat' | 'dist' | 'table' | 'sheet' | 'coef'): Memory =>
  Object.fromEntries(Object.entries(mem).filter(([k]) => k !== key)) as unknown as Memory;
