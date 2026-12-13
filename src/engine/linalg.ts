/**
 * The Matrix and Vector apps' values:
 * MatA–MatD and MatAns up to 4×4, VctA–VctD and VctAns of 2 or 3
 * dimensions. Operands that are plain numbers go to the real evaluator.
 */
import type { Node } from '../parser/parser';
import { CalcError } from './errors';
import { childrenOf, realApply } from './domains';
import { evaluate, type Env } from './evaluate';
import * as F from './functions';
import { D, ZERO, store, type Num } from './number';

export type Mat = readonly (readonly Num[])[];
export type Vec = readonly Num[];

export const MAT_NAMES = ['A', 'B', 'C', 'D'] as const;
export const MAX_SIZE = 4;

export interface MatEnv extends Env {
  /** MatA–MatD and MatAns ("Ans"); a missing one is undefined. */
  readonly mats?: Readonly<Record<string, Mat>>;
}
export interface VecEnv extends Env {
  /** VctA–VctD and VctAns ("Ans"). */
  readonly vcts?: Readonly<Record<string, Vec>>;
}

const ONE = new D(1);
const isNum = (x: unknown): x is Num => x instanceof D;

const dimension = (pos: number): never => {
  throw new CalcError('Dimension', pos);
};
const syntax = (pos: number): never => {
  throw new CalcError('Syntax', pos);
};

// ── Matrices ────────────────────────────────────────────────────────────────

const rowsOf = (m: Mat): number => m.length;
const colsOf = (m: Mat): number => m[0]?.length ?? 0;
const cell = (m: Mat, r: number, c: number): Num => m[r]?.[c] ?? ZERO;
const build = (rows: number, cols: number, f: (r: number, c: number) => Num): Mat =>
  Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => f(r, c)));

export function matAdd(a: Mat, b: Mat, sign: 1 | -1, pos: number): Mat {
  if (rowsOf(a) !== rowsOf(b) || colsOf(a) !== colsOf(b)) dimension(pos);
  return build(rowsOf(a), colsOf(a), (r, c) => store(sign === 1 ? cell(a, r, c).plus(cell(b, r, c)) : cell(a, r, c).minus(cell(b, r, c)), pos));
}

export function matMul(a: Mat, b: Mat, pos: number): Mat {
  if (colsOf(a) !== rowsOf(b)) dimension(pos);
  return build(rowsOf(a), colsOf(b), (r, c) => {
    let s = new D(0);
    for (let k = 0; k < colsOf(a); k++) s = s.plus(cell(a, r, k).times(cell(b, k, c)));
    return store(s, pos);
  });
}

const matScale = (k: Num, m: Mat, pos: number): Mat => build(rowsOf(m), colsOf(m), (r, c) => store(k.times(cell(m, r, c)), pos));

/** Determinant by elimination with partial pivoting (40-digit working precision). */
export function determinant(m: Mat, pos: number): Num {
  const n = rowsOf(m);
  if (n !== colsOf(m)) dimension(pos);
  const a = m.map((row) => row.map((x) => new D(x)));
  let det = new D(1);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let r = k + 1; r < n; r++) if ((a[r]?.[k] ?? ZERO).abs().gt((a[p]?.[k] ?? ZERO).abs())) p = r;
    const pivot = a[p]?.[k] ?? ZERO;
    if (pivot.isZero()) return ZERO;
    if (p !== k) {
      [a[k], a[p]] = [a[p] as Num[], a[k] as Num[]];
      det = det.negated();
    }
    det = det.times(pivot);
    for (let r = k + 1; r < n; r++) {
      const f = (a[r]?.[k] ?? ZERO).div(pivot);
      for (let c = k; c < n; c++) (a[r] as Num[])[c] = (a[r]?.[c] ?? ZERO).minus(f.times(a[k]?.[c] ?? ZERO));
    }
  }
  return store(det, pos);
}

/** Inverse by Gauss–Jordan; a singular matrix is Math ERROR. */
export function matInverse(m: Mat, pos: number): Mat {
  const n = rowsOf(m);
  if (n !== colsOf(m)) dimension(pos);
  const a = m.map((row, r) => [...row.map((x) => new D(x)), ...Array.from({ length: n }, (_, c) => new D(r === c ? 1 : 0))]);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let r = k + 1; r < n; r++) if ((a[r]?.[k] ?? ZERO).abs().gt((a[p]?.[k] ?? ZERO).abs())) p = r;
    const pivot = a[p]?.[k] ?? ZERO;
    // A pivot lost in rounding counts as zero: the matrix is singular.
    if (pivot.abs().lt('1e-30')) throw new CalcError('Math', pos);
    [a[k], a[p]] = [a[p] as Num[], a[k] as Num[]];
    const row = (a[k] as Num[]).map((x) => x.div(pivot));
    a[k] = row;
    for (let r = 0; r < n; r++) {
      if (r === k) continue;
      const f = a[r]?.[k] ?? ZERO;
      a[r] = (a[r] as Num[]).map((x, c) => x.minus(f.times(row[c] ?? ZERO)));
    }
  }
  if (determinant(m, pos).isZero()) throw new CalcError('Math', pos);
  return build(n, n, (r, c) => store(a[r]?.[c + n] ?? ZERO, pos));
}

export const transpose = (m: Mat): Mat => build(colsOf(m), rowsOf(m), (r, c) => cell(m, c, r));

export function identity(n: Num, pos: number): Mat {
  if (!n.isInteger() || n.lt(1) || n.gt(MAX_SIZE)) throw new CalcError('Math', pos);
  const k = n.toNumber();
  return build(k, k, (r, c) => (r === c ? ONE : ZERO));
}

function matPower(m: Mat, k: number, pos: number): Mat {
  if (rowsOf(m) !== colsOf(m)) dimension(pos);
  let out = m;
  for (let i = 1; i < k; i++) out = matMul(out, m, pos);
  return out;
}

export type MatValue = Num | Mat;

/** Evaluate a parse tree in the Matrix app: a number or a matrix. */
export function evaluateMatrix(node: Node, env: MatEnv = {}): MatValue {
  const ev = (n: Node): MatValue => evaluateMatrix(n, env);
  if (node.t === 'atom' && node.id.startsWith('mat.')) {
    const m = env.mats?.[node.id.slice(4)];
    if (!m) dimension(node.pos);
    return m as Mat;
  }
  if (node.t === 'call' && (node.fn === 'integral' || node.fn === 'derivative' || node.fn === 'sum')) return evaluate(node, env);
  const kids = childrenOf(node).map(ev);
  if (node.t === 'call' && node.fn === 'identity') {
    const n = kids[0];
    return isNum(n) ? identity(n, node.pos) : syntax(node.pos);
  }
  if (kids.every(isNum)) return node.t === 'atom' || node.t === 'num' ? evaluate(node, env) : realApply(node, kids, env);
  const pos = node.pos;
  const [a, b] = kids;
  switch (node.t) {
    case 'neg':
      return matScale(new D(-1), a as Mat, pos);
    case 'bin':
      switch (node.op) {
        case 'add':
        case 'sub':
          if (isNum(a) || isNum(b)) return syntax(pos);
          return matAdd(a as Mat, b as Mat, node.op === 'add' ? 1 : -1, pos);
        case 'mul':
        case 'implied':
          if (isNum(a)) return matScale(a, b as Mat, pos);
          if (isNum(b)) return matScale(b, a as Mat, pos);
          return matMul(a as Mat, b as Mat, pos);
      }
      return syntax(pos);
    case 'post':
      if (node.op === 'square') return matPower(a as Mat, 2, pos);
      if (node.op === 'cube') return matPower(a as Mat, 3, pos);
      if (node.op === 'inverse') return matInverse(a as Mat, pos);
      return syntax(pos);
    case 'call': {
      if (kids.length !== 1) return syntax(pos);
      const m = a as Mat;
      if (node.fn === 'det') return determinant(m, pos);
      if (node.fn === 'trn') return transpose(m);
      if (node.fn === 'abs') return build(rowsOf(m), colsOf(m), (r, c) => cell(m, r, c).abs());
      return syntax(pos);
    }
    default:
      return syntax(pos);
  }
}

// ── Vectors ─────────────────────────────────────────────────────────────────

const vecAdd = (a: Vec, b: Vec, sign: 1 | -1, pos: number): Vec => {
  if (a.length !== b.length) dimension(pos);
  return a.map((x, i) => store(sign === 1 ? x.plus(b[i] ?? ZERO) : x.minus(b[i] ?? ZERO), pos));
};
const vecScale = (k: Num, v: Vec, pos: number): Vec => v.map((x) => store(k.times(x), pos));

export function dot(a: Vec, b: Vec, pos: number): Num {
  if (a.length !== b.length) dimension(pos);
  return store(a.reduce((s, x, i) => s.plus(x.times(b[i] ?? ZERO)), new D(0)), pos);
}

/** Cross product; 2-dimensional vectors count as 3-dimensional with z = 0. */
export function cross(a: Vec, b: Vec, pos: number): Vec {
  if (a.length !== b.length) dimension(pos);
  const [a1 = ZERO, a2 = ZERO, a3 = ZERO] = a;
  const [b1 = ZERO, b2 = ZERO, b3 = ZERO] = b;
  return [
    store(a2.times(b3).minus(a3.times(b2)), pos),
    store(a3.times(b1).minus(a1.times(b3)), pos),
    store(a1.times(b2).minus(a2.times(b1)), pos),
  ];
}

export const magnitude = (v: Vec, pos: number): Num => F.sqrt(store(v.reduce((s, x) => s.plus(x.times(x)), new D(0)), pos), pos);

export type VecValue = Num | Vec;
const isVec = (x: VecValue): x is Vec => Array.isArray(x);

/** Evaluate a parse tree in the Vector app: a number or a vector. */
export function evaluateVector(node: Node, env: VecEnv = {}): VecValue {
  const ev = (n: Node): VecValue => evaluateVector(n, env);
  if (node.t === 'atom' && node.id.startsWith('vct.')) {
    const v = env.vcts?.[node.id.slice(4)];
    if (!v) dimension(node.pos);
    return v as Vec;
  }
  if (node.t === 'call' && (node.fn === 'integral' || node.fn === 'derivative' || node.fn === 'sum')) return evaluate(node, env);
  const kids = childrenOf(node).map(ev);
  if (!kids.some(isVec)) {
    if (node.t === 'bin' && node.op === 'vdot') return syntax(node.pos);
    return node.t === 'atom' || node.t === 'num' ? evaluate(node, env) : realApply(node, kids as Num[], env);
  }
  const pos = node.pos;
  const [a, b] = kids;
  switch (node.t) {
    case 'neg':
      return vecScale(new D(-1), a as Vec, pos);
    case 'bin':
      switch (node.op) {
        case 'add':
        case 'sub':
          if (!isVec(a as VecValue) || !isVec(b as VecValue)) return syntax(pos);
          return vecAdd(a as Vec, b as Vec, node.op === 'add' ? 1 : -1, pos);
        case 'mul':
        case 'implied':
          if (!isVec(a as VecValue)) return vecScale(a as Num, b as Vec, pos);
          if (!isVec(b as VecValue)) return vecScale(b as Num, a as Vec, pos);
          return cross(a as Vec, b as Vec, pos);
        case 'vdot':
          if (!isVec(a as VecValue) || !isVec(b as VecValue)) return syntax(pos);
          return dot(a as Vec, b as Vec, pos);
      }
      return syntax(pos);
    case 'call': {
      const unit = env.angle ?? 'Deg';
      if (node.fn === 'abs' && kids.length === 1) return magnitude(a as Vec, pos);
      if (node.fn === 'unitv' && kids.length === 1) {
        const r = magnitude(a as Vec, pos);
        if (r.isZero()) throw new CalcError('Math', pos);
        return (a as Vec).map((x) => store(x.div(r), pos));
      }
      if (node.fn === 'vangle' && isVec(a as VecValue) && isVec(b as VecValue)) {
        const ra = magnitude(a as Vec, pos);
        const rb = magnitude(b as Vec, pos);
        if (ra.isZero() || rb.isZero()) throw new CalcError('Math', pos);
        let c = dot(a as Vec, b as Vec, pos).div(ra.times(rb));
        if (c.gt(1)) c = ONE;
        if (c.lt(-1)) c = ONE.negated();
        return F.acos(store(c, pos), unit, pos);
      }
      return syntax(pos);
    }
    default:
      return syntax(pos);
  }
}
