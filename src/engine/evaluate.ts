/**
 * Evaluates a parsed expression on the decimal number model: arithmetic,
 * the Calculate functions (src/engine/functions.ts), Ans, PreAns and the
 * variables. Functions that a later milestone evaluates throw NotYetError.
 */
import { CalcError, NotYetError } from './errors';
import * as F from './functions';
import { D, E, PI, ZERO, add, cube, div, inverse, mul, neg, square, store, sub, type Num } from './number';
import { parse, type Node } from '../parser/parser';
import { statValue, xHat, yHat, type StatData, type StatName } from './stats';
import { phi } from './dist';
import { ATOMS, BINARY_MILESTONE, ENGINEER_SYMBOLS, IMPLEMENTED_MILESTONE, POSTFIX, PREFIX_FUNCS } from '../parser/tokens';
import type { AngleUnit, NumberFormat } from '../machine/settings';
import type { Exact } from './exact';
import type { Base } from './basen';
import type { Mat, Vec } from './linalg';
import { differentiate, integrate, summation } from './calculus';
import { constValue, convert } from './consts';
import { ranHash, ranInt, type Rng } from './random';

/** The statistics data, or a Math ERROR outside the Statistics app. */
function statOf(env: Env, pos: number): StatData {
  if (!env.stat) throw new CalcError('Math', pos);
  return env.stat.data;
}

export interface Env {
  /** Variables by name (A–F, M, x, y); unset ones read as 0. */
  readonly vars?: Readonly<Record<string, Num>>;
  readonly ans?: Num;
  readonly preans?: Num;
  /** Angle unit for trigonometry; Degree when not given. */
  readonly angle?: AngleUnit;
  /** The display format, for Rnd; Norm 1 when not given. */
  readonly format?: NumberFormat;
  /** Statistics data for the value menus, x̂, ŷ and ▶t (milestone 9); Math ERROR without it. */
  readonly stat?: { readonly data: StatData; readonly freq: boolean };
  /** Random numbers for Ran# and RanInt#; Math ERROR without one. */
  readonly rng?: Rng;
}

/** Functions that cannot stand inside ∫, d/dx or Σ. */
const NOT_INSIDE_CALCULUS = new Set(['integral', 'derivative', 'sum', 'pol', 'rec', 'ranint']);
const CALCULUS = new Set(['integral', 'derivative', 'sum']);

/** The first node in a tree that passes the test, or null. */
export function findNode(node: Node, test: (n: Node) => boolean): Node | null {
  if (test(node)) return node;
  const kids = node.t === 'call' ? node.args : node.t === 'frac' ? node.parts
    : node.t === 'bin' ? [node.left, node.right] : node.t === 'post' || node.t === 'neg' ? [node.arg] : [];
  for (const k of kids) {
    const hit = findNode(k, test);
    if (hit) return hit;
  }
  return null;
}

const DEFAULT_TOL = { integral: new D('1e-5'), derivative: new D('1e-10') } as const;

/** ∫, d/dx and Σ: the first argument is evaluated again for each x. */
function calculus(node: Extract<Node, { t: 'call' }>, env: Env): Num {
  const [body, ...rest] = node.args;
  if (!body) throw new CalcError('Syntax', node.pos);
  for (const arg of node.args) {
    const bad = findNode(arg, (n) => n.t === 'call' && NOT_INSIDE_CALCULUS.has(n.fn));
    if (bad) throw new CalcError('Syntax', bad.pos);
  }
  const f = (x: Num): Num => evaluate(body, { ...env, vars: { ...env.vars, x } });
  const [a = ZERO, b = ZERO, c] = rest.map((n) => evaluate(n, env));
  if (node.fn === 'integral') return integrate(f, a, b, c ?? DEFAULT_TOL.integral, node.pos);
  if (node.fn === 'derivative') return differentiate(f, a, rest.length >= 2 ? b : DEFAULT_TOL.derivative, node.pos);
  return summation(f, a, b, node.pos);
}

const ANGLE_MARK: Readonly<Record<string, AngleUnit>> = { 'angle.deg': 'Deg', 'angle.rad': 'Rad', 'angle.gra': 'Gra' };

/** Functions of one argument with no angle unit. */
const UNARY: Readonly<Record<string, (x: Num, pos: number) => Num>> = {
  sinh: F.sinh, cosh: F.cosh, tanh: F.tanh, asinh: F.asinh, acosh: F.acosh, atanh: F.atanh,
  ln: F.ln, sqrt: F.sqrt, cbrt: F.cbrt, abs: F.abs, pow10: F.pow10, exp: F.exp,
};
/** Trigonometric functions, which read the angle unit. */
const TRIG: Readonly<Record<string, (x: Num, unit: AngleUnit, pos: number) => Num>> = {
  sin: F.sin, cos: F.cos, tan: F.tan, asin: F.asin, acos: F.acos, atan: F.atan,
};

/** Pol and Rec give two values, so they only stand alone as a whole statement. */
export const PAIR_FUNCS: Readonly<Record<string, readonly [string, string]>> = { pol: ['r', 'θ'], rec: ['x', 'y'] };

export function evaluate(node: Node, env: Env = {}): Num {
  const ev = (n: Node): Num => evaluate(n, env);
  const unit = env.angle ?? 'Deg';
  switch (node.t) {
    case 'num':
      return store(new D(node.text), node.pos);
    case 'atom': {
      if (node.id === 'pi') return PI;
      if (node.id === 'e') return E;
      if (node.id === 'ans') return env.ans ?? ZERO;
      if (node.id === 'preans') return env.preans ?? ZERO;
      if (node.id.startsWith('var.')) return env.vars?.[node.id.slice(4)] ?? ZERO;
      if (node.id.startsWith('const.')) return constValue(node.id) ?? ZERO;
      if (node.id.startsWith('stat.')) return store(statValue(statOf(env, node.pos), env.stat?.freq ?? false, node.id.slice(5) as StatName), node.pos);
      if (node.id === 'ran') {
        if (!env.rng) throw new CalcError('Math', node.pos);
        return ranHash(env.rng);
      }
      throw new NotYetError(node.id, ATOMS[node.id] ?? 3);
    }
    case 'neg':
      return neg(ev(node.arg));
    case 'frac': {
      const [a, b, c] = node.parts.map(ev) as [Num, Num, Num | undefined];
      return c === undefined ? div(a, b, node.pos) : add(a, div(b, c, node.pos), node.pos);
    }
    case 'post': {
      const x = ev(node.arg);
      if (node.op === 'square') return square(x, node.pos);
      if (node.op === 'cube') return cube(x, node.pos);
      if (node.op === 'inverse') return inverse(x, node.pos);
      if (node.op === 'factorial') return F.factorial(x, node.pos);
      if (node.op === 'percent') return F.percent(x, node.pos);
      if (node.op === 'dms') return x; // °′″ after a value that is not a typed number: degrees as they are
      if (node.op.startsWith('conv.')) return convert(node.op, x, node.pos);
      const mark = ANGLE_MARK[node.op];
      if (mark) return F.convertAngle(x, mark, unit, node.pos);
      if (node.op === 'xhat' || node.op === 'xhat1' || node.op === 'xhat2') {
        return store(xHat(statOf(env, node.pos), env.stat?.freq ?? false, x, node.op === 'xhat2' ? 2 : 1), node.pos);
      }
      if (node.op === 'yhat') return store(yHat(statOf(env, node.pos), env.stat?.freq ?? false, x), node.pos);
      if (node.op === 'tnorm') {
        const d = statOf(env, node.pos);
        const f = env.stat?.freq ?? false;
        return store(x.minus(statValue(d, f, 'xbar')).div(statValue(d, f, 'sdx')), node.pos);
      }
      const sym = ENGINEER_SYMBOLS[node.op];
      if (sym) return store(x.times(new D(10).pow(sym.exponent)), node.pos);
      throw new NotYetError(node.op, POSTFIX[node.op] ?? 3);
    }
    case 'bin': {
      const milestone = BINARY_MILESTONE[node.op] ?? 3;
      if (milestone > IMPLEMENTED_MILESTONE) throw new NotYetError(node.op, milestone);
      const a = ev(node.left);
      const b = ev(node.right);
      switch (node.op) {
        case 'add': return add(a, b, node.pos);
        case 'sub': return sub(a, b, node.pos);
        case 'mul':
        case 'implied': return mul(a, b, node.pos);
        case 'div': return div(a, b, node.pos);
        case 'npr': return F.npr(a, b, node.pos);
        case 'ncr': return F.ncr(a, b, node.pos);
        case 'power': return F.power(a, b, node.pos);
        case 'xroot': return F.xroot(a, b, node.pos);
      }
      throw new CalcError('Syntax', node.pos);
    }
    case 'call': {
      if (node.fn === 'dmsval') return F.dmsValue(node.args.map(ev), node.pos);
      const spec = PREFIX_FUNCS[node.fn];
      if ((spec?.milestone ?? 3) > IMPLEMENTED_MILESTONE) throw new NotYetError(node.fn, spec?.milestone ?? 3);
      if (node.fn in PAIR_FUNCS) throw new CalcError('Syntax', node.pos);
      if (CALCULUS.has(node.fn)) return calculus(node, env);
      const args = node.args.map(ev);
      const [x = ZERO, y] = args;
      const trig = TRIG[node.fn];
      if (trig) return trig(x, unit, node.pos);
      const unary = UNARY[node.fn];
      if (unary) return unary(x, node.pos);
      if (node.fn === 'log' || node.fn === 'logab') return y === undefined ? F.log10(x, node.pos) : F.logBase(x, y, node.pos);
      if (node.fn === 'normp') return store(phi(x), node.pos);
      if (node.fn === 'normq') return store(phi(x).minus('0.5').abs(), node.pos);
      if (node.fn === 'normr') return store(new D(1).minus(phi(x)), node.pos);
      if (node.fn === 'rnd') return F.rnd(x, env.format ?? { kind: 'Norm', mode: 1 }, node.pos);
      if (node.fn === 'ranint') {
        if (!env.rng) throw new CalcError('Math', node.pos);
        return ranInt(env.rng, x, y ?? ZERO, node.pos);
      }
      throw new NotYetError(node.fn, spec?.milestone ?? 3);
    }
  }
}

/** A statement's value: one number, or the two values of Pol or Rec. */
export type Outcome =
  /** exact: the value's exact form (MathO/LineO), filled in by the Calculate app. */
  | { readonly kind: 'value'; readonly value: Num; readonly exact?: Exact | null }
  | { readonly kind: 'pair'; readonly labels: readonly [string, string]; readonly values: readonly [Num, Num] }
  /** SOLVE: the solution for `variable` and L−R there. */
  | { readonly kind: 'solve'; readonly variable: string; readonly value: Num; readonly lr: Num }
  /** Complex app: a+bi, shown in the form SETUP asks for unless ▶r∠θ or ▶a+bi chose one. */
  | { readonly kind: 'complex'; readonly re: Num; readonly im: Num; readonly form: 'polar' | 'rect' | null }
  /** Base-N app: a 32-bit integer and the base it is shown in. */
  | { readonly kind: 'int'; readonly value: bigint; readonly base: Base }
  /** Matrix app: a matrix result (MatAns). */
  | { readonly kind: 'matrix'; readonly rows: Mat }
  /** Vector app: a vector result (VctAns). */
  | { readonly kind: 'vector'; readonly items: Vec };

/** Evaluate a whole statement, allowing Pol or Rec at its root. */
export function evaluateStatement(node: Node, env: Env = {}): Outcome {
  if (node.t === 'call' && node.fn in PAIR_FUNCS) {
    const [a, b] = node.args.map((n) => evaluate(n, env)) as [Num, Num];
    const unit = env.angle ?? 'Deg';
    const values = node.fn === 'pol' ? F.pol(a, b, unit, node.pos) : F.rec(a, b, unit, node.pos);
    return { kind: 'pair', labels: PAIR_FUNCS[node.fn] ?? ['', ''], values };
  }
  return { kind: 'value', value: evaluate(node, env) };
}

/** Parse and evaluate a token list. Returns null for an empty input. */
export function calculate(tokens: readonly string[], env: Env = {}): Num | null {
  const tree = parse(tokens);
  return tree === null ? null : evaluate(tree, env);
}
