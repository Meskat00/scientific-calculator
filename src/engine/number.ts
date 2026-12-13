/**
 * The number model. Every value is a
 * decimal.js Decimal rounded to 15 significant digits. Each operation runs
 * with 40-digit working precision (guard digits) and its result is stored
 * through store(), which rounds to 15 digits and applies the range:
 * |x| < 1×10¹⁰⁰ or Math ERROR; a non-zero |x| < 1×10⁻⁹⁹ becomes 0.
 * No JavaScript float ever holds a displayed value (ground rule 4).
 */
import Decimal from 'decimal.js';
import { CalcError } from './errors';

/** Decimal with 40-digit working precision and the calculator's rounding. */
export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Num = Decimal;

/** Significant digits kept internally and the most ever displayed. */
export const STORED_DIGITS = 15;
export const DISPLAY_DIGITS = 10;

const TOP = new D('1e100');
const BOTTOM = new D('1e-99');
export const ZERO = new D(0);

/** π and e to the stored precision. */
export const PI = new D('3.14159265358980');
export const E = new D('2.71828182845904');

/** Round to 15 digits and check the range. `pos` is the token for Math ERROR. */
export function store(x: Decimal, pos: number | null = null): Num {
  if (!x.isFinite()) throw new CalcError('Math', pos);
  const r = new D(x).toSignificantDigits(STORED_DIGITS, Decimal.ROUND_HALF_UP);
  if (r.isZero()) return ZERO;
  if (r.abs().gte(TOP)) throw new CalcError('Math', pos);
  if (r.abs().lt(BOTTOM)) return ZERO;
  return r;
}

export const add = (a: Num, b: Num, pos: number | null = null): Num => store(a.plus(b), pos);
export const sub = (a: Num, b: Num, pos: number | null = null): Num => store(a.minus(b), pos);
export const mul = (a: Num, b: Num, pos: number | null = null): Num => store(a.times(b), pos);
export function div(a: Num, b: Num, pos: number | null = null): Num {
  if (b.isZero()) throw new CalcError('Math', pos);
  return store(a.div(b), pos);
}
export const neg = (a: Num): Num => (a.isZero() ? ZERO : a.negated());
export const square = (a: Num, pos: number | null = null): Num => store(a.times(a), pos);
export const cube = (a: Num, pos: number | null = null): Num => store(a.times(a).times(a), pos);
export function inverse(a: Num, pos: number | null = null): Num {
  if (a.isZero()) throw new CalcError('Math', pos);
  return store(new D(1).div(a), pos);
}
