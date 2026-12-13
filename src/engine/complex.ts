/**
 * The Complex app's numbers: a+bi values, the
 * imaginary unit on the ENG key, r∠θ input, Abs, Argument, Conjugate, Real
 * Part, Imaginary Part, and ▶r∠θ / ▶a+bi on a whole result.
 */
import type { Node } from '../parser/parser';
import { CalcError } from './errors';
import { childrenOf, realApply } from './domains';
import { evaluate, type Env } from './evaluate';
import * as F from './functions';
import { D, ZERO, store, type Num } from './number';
import type { AngleUnit } from '../machine/settings';

export interface Cx {
  readonly re: Num;
  readonly im: Num;
}

export interface ComplexEnv extends Env {
  /** Imaginary parts of the variables, Ans ("Ans") and PreAns ("PreAns"); missing ones are 0. */
  readonly imag?: Readonly<Record<string, Num>>;
}

const ONE = new D(1);
const real = (re: Num): Cx => ({ re, im: ZERO });
const isReal = (z: Cx): boolean => z.im.isZero();
const cx = (re: Num, im: Num, pos: number | null): Cx => ({ re: store(re, pos), im: store(im, pos) });

/** Integer powers need |n| < 10¹⁰. */
const POWER_LIMIT = new D('1e10');

export const cAdd = (a: Cx, b: Cx, pos: number | null = null): Cx => cx(a.re.plus(b.re), a.im.plus(b.im), pos);
export const cSub = (a: Cx, b: Cx, pos: number | null = null): Cx => cx(a.re.minus(b.re), a.im.minus(b.im), pos);
export const cMul = (a: Cx, b: Cx, pos: number | null = null): Cx =>
  cx(a.re.times(b.re).minus(a.im.times(b.im)), a.re.times(b.im).plus(a.im.times(b.re)), pos);

export function cDiv(a: Cx, b: Cx, pos: number | null = null): Cx {
  const d = b.re.times(b.re).plus(b.im.times(b.im));
  if (d.isZero()) throw new CalcError('Math', pos);
  return cx(a.re.times(b.re).plus(a.im.times(b.im)).div(d), a.im.times(b.re).minus(a.re.times(b.im)).div(d), pos);
}

/** zⁿ for a whole number n, by repeated squaring so that (1+i)² is exactly 2i. */
export function cPowInt(z: Cx, n: Num, pos: number | null = null): Cx {
  if (n.abs().gte(POWER_LIMIT)) throw new CalcError('Math', pos);
  let k = BigInt(n.abs().toFixed(0));
  if (k === 0n) {
    if (z.re.isZero() && z.im.isZero()) throw new CalcError('Math', pos);
    return real(ONE);
  }
  let base = z;
  let out: Cx = real(ONE);
  while (k > 0n) {
    if (k & 1n) out = cMul(out, base, pos);
    k >>= 1n;
    if (k > 0n) base = cMul(base, base, pos);
  }
  return n.isNeg() ? cDiv(real(ONE), out, pos) : out;
}

/** |z| and arg z in the angle unit, θ in (−180°, 180°]. */
export function toPolar(z: Cx, unit: AngleUnit, pos: number | null = null): { r: Num; theta: Num } {
  if (z.re.isZero() && z.im.isZero()) return { r: ZERO, theta: ZERO };
  const [r, theta] = F.pol(z.re, z.im, unit, pos);
  return { r, theta };
}

export function fromPolar(r: Num, theta: Num, unit: AngleUnit, pos: number | null = null): Cx {
  if (r.isNeg()) {
    // r∠θ with r < 0 is −(|r|∠θ).
    const z = fromPolar(r.negated(), theta, unit, pos);
    return { re: z.re.negated(), im: z.im.negated() };
  }
  const [x, y] = F.rec(r, theta, unit, pos);
  return { re: x, im: y };
}

/** Principal square root; √ of a negative real is i√|x|. */
function cSqrt(z: Cx, pos: number): Cx {
  if (isReal(z)) {
    if (!z.re.isNeg()) return real(F.sqrt(z.re, pos));
    return { re: ZERO, im: F.sqrt(z.re.negated(), pos) };
  }
  const { r, theta } = toPolar(z, 'Rad', pos);
  return fromPolar(F.sqrt(r, pos), theta.div(2), 'Rad', pos);
}

function needReal(z: Cx, pos: number): Num {
  if (!isReal(z)) throw new CalcError('Math', pos);
  return z.re;
}

/** Evaluate a parse tree to a complex number. */
export function evaluateComplex(node: Node, env: ComplexEnv = {}): Cx {
  const ev = (n: Node): Cx => evaluateComplex(n, env);
  const unit = env.angle ?? 'Deg';
  const imagOf = (name: string): Num => env.imag?.[name] ?? ZERO;
  switch (node.t) {
    case 'atom': {
      if (node.id === 'imag') return { re: ZERO, im: ONE };
      if (node.id === 'ans') return { re: env.ans ?? ZERO, im: imagOf('Ans') };
      if (node.id === 'preans') return { re: env.preans ?? ZERO, im: imagOf('PreAns') };
      if (node.id.startsWith('var.')) {
        const name = node.id.slice(4);
        return { re: env.vars?.[name] ?? ZERO, im: imagOf(name) };
      }
      return real(evaluate(node, env));
    }
    case 'num':
      return real(evaluate(node, env));
    case 'neg': {
      const z = ev(node.arg);
      return { re: z.re.isZero() ? ZERO : z.re.negated(), im: z.im.isZero() ? ZERO : z.im.negated() };
    }
    case 'bin': {
      const a = ev(node.left);
      const b = ev(node.right);
      switch (node.op) {
        case 'add': return cAdd(a, b, node.pos);
        case 'sub': return cSub(a, b, node.pos);
        case 'mul':
        case 'implied': return cMul(a, b, node.pos);
        case 'div': return cDiv(a, b, node.pos);
        case 'polar': return fromPolar(needReal(a, node.pos), needReal(b, node.pos), unit, node.pos);
        case 'power':
          if (isReal(a) && isReal(b) && (!a.re.isNeg() || b.re.isInteger())) return real(F.power(a.re, b.re, node.pos));
          if (isReal(b) && b.re.isInteger()) return cPowInt(a, b.re, node.pos);
          throw new CalcError('Math', node.pos);
      }
      return real(realApply(node, [needReal(a, node.pos), needReal(b, node.pos)], env));
    }
    case 'post': {
      const z = ev(node.arg);
      switch (node.op) {
        case 'square': return cPowInt(z, new D(2), node.pos);
        case 'cube': return cPowInt(z, new D(3), node.pos);
        case 'inverse': return cDiv(real(ONE), z, node.pos);
        case 'topolar':
        case 'torect': return z;
      }
      return real(realApply(node, [needReal(z, node.pos)], env));
    }
    case 'frac': {
      const [a, b, c] = node.parts.map(ev) as [Cx, Cx, Cx | undefined];
      if (c === undefined) return cDiv(a, b, node.pos);
      return real(realApply(node, [needReal(a, node.pos), needReal(b, node.pos), needReal(c, node.pos)], env));
    }
    case 'call': {
      // ∫, d/dx and Σ work on real numbers, with x changing inside.
      if (node.fn === 'integral' || node.fn === 'derivative' || node.fn === 'sum') return real(evaluate(node, env));
      const args = node.args.map(ev);
      const z = args[0] ?? real(ZERO);
      switch (node.fn) {
        case 'abs': return real(toPolar(z, unit, node.pos).r);
        case 'arg': return real(toPolar(z, unit, node.pos).theta);
        case 'conjg': return { re: z.re, im: z.im.isZero() ? ZERO : z.im.negated() };
        case 'repart': return real(z.re);
        case 'impart': return real(z.im);
        case 'sqrt': return cSqrt(z, node.pos);
      }
      if (childrenOf(node).length !== args.length) throw new CalcError('Syntax', node.pos);
      return real(realApply(node, args.map((a) => needReal(a, node.pos)), env));
    }
  }
}

/** Whether a statement asks for its result in polar (▶r∠θ) or rectangular (▶a+bi) form. */
export function formRequest(node: Node): 'polar' | 'rect' | null {
  if (node.t !== 'post') return null;
  if (node.op === 'topolar') return 'polar';
  if (node.op === 'torect') return 'rect';
  return null;
}
