/**
 * Calculate functions on the decimal number model. Every function checks its input range,
 * works at 40-digit precision and stores its result through store(), which
 * rounds to 15 digits and applies the overall range.
 */
import Decimal from 'decimal.js';
import { CalcError } from './errors';
import { D, PI, ZERO, store, type Num } from './number';
import type { AngleUnit, NumberFormat } from '../machine/settings';

type Pos = number | null;

const ONE = new D(1);
const TWO = new D(2);
const TEN = new D(10);
const HUNDRED = new D(100);
const RIGHT_ANGLE: Readonly<Record<AngleUnit, Num>> = { Deg: new D(90), Rad: PI.div(2), Gra: new D(100) };
/** π to 40 digits, for converting results of inverse functions. */
const PI40 = D.acos(-1);
/** A quarter turn is a whole multiple when the quotient is this close to an integer. */
const SNAP = new D('1e-12');

const fail = (pos: Pos): never => {
  throw new CalcError('Math', pos);
};
const isInt = (x: Num): boolean => x.isInteger();

// ── Angles ─────────────────────────────────────────────────────────────────

/** Input limits for sin, cos and tan. */
const TRIG_LIMIT: Readonly<Record<AngleUnit, Num>> = {
  Deg: new D('9e9'), Rad: new D('157079632.7'), Gra: new D('1e10'),
};

/** An angle in the given unit, as radians at 40 digits. */
function toRadians(x: Num, unit: AngleUnit): Num {
  if (unit === 'Rad') return x;
  const full = unit === 'Deg' ? new D(360) : new D(400);
  // Reduce exactly in the decimal unit first, so large angles keep their digits.
  return x.mod(full).times(PI40).times(2).div(full);
}

/** Radians at 40 digits, in the given unit. */
function fromRadians(r: Num, unit: AngleUnit): Num {
  if (unit === 'Deg') return r.times(180).div(PI40);
  if (unit === 'Gra') return r.times(200).div(PI40);
  return r;
}

/**
 * The quarter-turn count when x is a whole number of right angles (with the
 * stored π in Radian), else null. Gives exact 0 and ±1 at those angles.
 */
function quarterTurns(x: Num, unit: AngleUnit): number | null {
  const q = x.div(RIGHT_ANGLE[unit]);
  const k = q.toDecimalPlaces(0, Decimal.ROUND_HALF_EVEN);
  if (unit !== 'Rad') return q.isInteger() ? k.mod(4).plus(4).mod(4).toNumber() : null;
  if (k.isZero() || q.minus(k).abs().gt(SNAP)) return null;
  return k.mod(4).plus(4).mod(4).toNumber();
}

function checkTrigRange(x: Num, unit: AngleUnit, pos: Pos): void {
  if (x.abs().gte(TRIG_LIMIT[unit])) fail(pos);
}

const SIN_AT = [0, 1, 0, -1];
const COS_AT = [1, 0, -1, 0];

export function sin(x: Num, unit: AngleUnit, pos: Pos = null): Num {
  checkTrigRange(x, unit, pos);
  const k = quarterTurns(x, unit);
  if (k !== null) return new D(SIN_AT[k] ?? 0);
  return store(D.sin(toRadians(x, unit)), pos);
}

export function cos(x: Num, unit: AngleUnit, pos: Pos = null): Num {
  checkTrigRange(x, unit, pos);
  const k = quarterTurns(x, unit);
  if (k !== null) return new D(COS_AT[k] ?? 0);
  return store(D.cos(toRadians(x, unit)), pos);
}

export function tan(x: Num, unit: AngleUnit, pos: Pos = null): Num {
  checkTrigRange(x, unit, pos);
  const k = quarterTurns(x, unit);
  if (k !== null) return k % 2 === 0 ? ZERO : fail(pos);
  return store(D.tan(toRadians(x, unit)), pos);
}

export function asin(x: Num, unit: AngleUnit, pos: Pos = null): Num {
  if (x.abs().gt(ONE)) fail(pos);
  return store(fromRadians(D.asin(x), unit), pos);
}

export function acos(x: Num, unit: AngleUnit, pos: Pos = null): Num {
  if (x.abs().gt(ONE)) fail(pos);
  return store(fromRadians(D.acos(x), unit), pos);
}

export function atan(x: Num, unit: AngleUnit, pos: Pos = null): Num {
  return store(fromRadians(D.atan(x), unit), pos);
}

/** atan2(y, x) in the current unit, −180° < θ ≤ 180°. */
function angleOf(y: Num, x: Num, unit: AngleUnit): Num {
  return fromRadians(D.atan2(y, x), unit);
}

/**
 * Angle unit marks: x written in `from` (°, ʳ, ᵍ), converted to the current
 * unit. Radian conversions use the stored π, so (π÷2)ʳ is exactly 90°.
 */
export function convertAngle(x: Num, from: AngleUnit, to: AngleUnit, pos: Pos = null): Num {
  if (from === to) return x;
  const halfTurn: Readonly<Record<AngleUnit, Num>> = { Deg: new D(180), Rad: PI, Gra: new D(200) };
  return store(x.times(halfTurn[to]).div(halfTurn[from]), pos);
}

// ── Hyperbolic ─────────────────────────────────────────────────────────────

const HYP_LIMIT = new D('230.2585092');
const AHYP_LIMIT = new D('4.999999999e99');

export function sinh(x: Num, pos: Pos = null): Num {
  if (x.abs().gt(HYP_LIMIT)) fail(pos);
  return store(D.sinh(x), pos);
}
export function cosh(x: Num, pos: Pos = null): Num {
  if (x.abs().gt(HYP_LIMIT)) fail(pos);
  return store(D.cosh(x), pos);
}
const TANH_FLAT = new D(60);
export function tanh(x: Num, pos: Pos = null): Num {
  // tanh is ±1 to well past 15 digits beyond |x| = 60; skip the series there.
  if (x.abs().gt(TANH_FLAT)) return new D(x.isNegative() ? -1 : 1);
  return store(D.tanh(x), pos);
}
export function asinh(x: Num, pos: Pos = null): Num {
  if (x.abs().gt(AHYP_LIMIT)) fail(pos);
  return store(D.asinh(x), pos);
}
export function acosh(x: Num, pos: Pos = null): Num {
  if (x.lt(ONE) || x.gt(AHYP_LIMIT)) fail(pos);
  return store(D.acosh(x), pos);
}
export function atanh(x: Num, pos: Pos = null): Num {
  if (x.abs().gte(ONE)) fail(pos);
  return store(D.atanh(x), pos);
}

// ── Logarithms and powers ──────────────────────────────────────────────────

export function ln(x: Num, pos: Pos = null): Num {
  if (x.lte(ZERO)) fail(pos);
  return store(D.ln(x), pos);
}
export function log10(x: Num, pos: Pos = null): Num {
  if (x.lte(ZERO)) fail(pos);
  return store(D.log10(x), pos);
}
/** log_a b, base first as in LineI log(a,b). */
export function logBase(a: Num, b: Num, pos: Pos = null): Num {
  if (a.lte(ZERO) || b.lte(ZERO)) fail(pos);
  const la = D.ln(a);
  if (la.isZero()) fail(pos);
  return store(D.ln(b).div(la), pos);
}

const POW10_TOP = new D('99.99999999');
const EXP_TOP = new D('230.2585092');
/** Below these, 10^x and e^x are under 1×10⁻⁹⁹ and read as 0. */
const POW10_BOTTOM = new D(-101);
const EXP_BOTTOM = new D(-233);

export function pow10(x: Num, pos: Pos = null): Num {
  if (x.gt(POW10_TOP)) fail(pos);
  if (x.lt(POW10_BOTTOM)) return ZERO;
  return store(D.pow(TEN, x), pos);
}
export function exp(x: Num, pos: Pos = null): Num {
  if (x.gt(EXP_TOP)) fail(pos);
  if (x.lt(EXP_BOTTOM)) return ZERO;
  return store(D.exp(x), pos);
}

/**
 * A stored value that is a fraction m/n with a small denominator, found by
 * continued fractions. Used for (−8)^(1/3) and ˣ√ with x = 1/n.
 */
export function smallFraction(y: Num): { num: Num; den: Num } | null {
  const MAX_DEN = new D(9999);
  const tolerance = y.abs().plus(1).times('1e-13');
  let [h0, h1] = [ZERO, ONE];
  let [k0, k1] = [ONE, ZERO];
  let r = y;
  for (let i = 0; i < 30; i++) {
    const a = r.floor();
    [h0, h1] = [h1, a.times(h1).plus(h0)];
    [k0, k1] = [k1, a.times(k1).plus(k0)];
    if (k1.gt(MAX_DEN)) return null;
    if (h1.div(k1).minus(y).abs().lte(tolerance)) return { num: h1, den: k1 };
    const f = r.minus(a);
    if (f.isZero()) return null;
    r = ONE.div(f);
  }
  return null;
}

/** |x|^e at 40 digits, for x ≠ 0. */
const absPow = (x: Num, e: Num): Num => (isInt(e) ? D.pow(x.abs(), e) : D.exp(e.times(D.ln(x.abs()))));

/** Check −1×10¹⁰⁰ < e·log|x| < 100 (x^y and ˣ√y limits). */
function checkPowerRange(x: Num, e: Num, pos: Pos): void {
  const size = e.times(D.log10(x.abs()));
  if (size.gte(HUNDRED) || size.lte(new D('-1e100'))) fail(pos);
}

/** x^y by these rules. */
export function power(x: Num, y: Num, pos: Pos = null): Num {
  if (x.isZero()) return y.gt(ZERO) ? ZERO : fail(pos);
  if (x.gt(ZERO)) {
    checkPowerRange(x, y, pos);
    return store(absPow(x, y), pos);
  }
  // x < 0: y must be an integer, or m/(2n+1).
  if (isInt(y)) {
    checkPowerRange(x, y, pos);
    return store(D.pow(x, y), pos);
  }
  const f = smallFraction(y);
  if (f === null || f.den.mod(TWO).isZero()) return fail(pos);
  const e = f.num.div(f.den);
  checkPowerRange(x, e, pos);
  const magnitude = absPow(x, e);
  return store(f.num.mod(TWO).isZero() ? magnitude : magnitude.negated(), pos);
}

/** ˣ√y: the x-th root of y, by these rules. */
export function xroot(x: Num, y: Num, pos: Pos = null): Num {
  if (x.isZero()) return fail(pos);
  if (y.isZero()) return x.gt(ZERO) ? ZERO : fail(pos);
  if (y.gt(ZERO)) {
    const e = ONE.div(x);
    checkPowerRange(y, e, pos);
    return store(absPow(y, e), pos);
  }
  // y < 0: x odd integer, or x = 1/n with n a non-zero integer.
  if (isInt(x)) {
    if (x.mod(TWO).isZero()) return fail(pos);
    const e = ONE.div(x);
    checkPowerRange(y, e, pos);
    return store(absPow(y, e).negated(), pos);
  }
  const f = smallFraction(x);
  if (f === null || !f.num.abs().equals(ONE)) return fail(pos);
  return power(y, f.den.times(f.num), pos);
}

export function sqrt(x: Num, pos: Pos = null): Num {
  if (x.lt(ZERO)) fail(pos);
  return store(D.sqrt(x), pos);
}
export const cbrt = (x: Num, pos: Pos = null): Num => store(D.cbrt(x), pos);
export const abs = (x: Num): Num => x.abs();

// ── Combinatorics ──────────────────────────────────────────────────────────

const FACT_MAX = new D(69);
const NPR_LIMIT = new D('1e10');
const TOP = new D('1e100');

export function factorial(x: Num, pos: Pos = null): Num {
  if (!isInt(x) || x.lt(ZERO) || x.gt(FACT_MAX)) fail(pos);
  let r = ONE;
  for (let i = 2; i <= x.toNumber(); i++) r = r.times(i);
  return store(r, pos);
}

function checkNr(n: Num, r: Num, pos: Pos): void {
  if (!isInt(n) || !isInt(r) || n.lt(ZERO) || n.gte(NPR_LIMIT) || r.lt(ZERO) || r.gt(n)) fail(pos);
}

/** n!/(n−r)!, stopping with Math ERROR as soon as it passes 1×10¹⁰⁰. */
export function npr(n: Num, r: Num, pos: Pos = null): Num {
  checkNr(n, r, pos);
  let p = ONE;
  for (let i = ZERO; i.lt(r); i = i.plus(1)) {
    p = p.times(n.minus(i));
    if (p.gte(TOP)) fail(pos);
  }
  return store(p, pos);
}

/** n!/(r!(n−r)!), built up term by term so it stays exact. */
export function ncr(n: Num, r: Num, pos: Pos = null): Num {
  checkNr(n, r, pos);
  const k = D.min(r, n.minus(r));
  let c = ONE;
  for (let i = ZERO; i.lt(k); i = i.plus(1)) {
    c = c.times(n.minus(i)).div(i.plus(1));
    if (c.gte(TOP)) fail(pos);
  }
  return store(c.toDecimalPlaces(0), pos);
}

// ── Coordinates ────────────────────────────────────────────────────────────

const COORD_TOP = new D('9.999999999e99');

/** Pol(x,y) → [r, θ]. Pol(0,0) is Math ERROR. */
export function pol(x: Num, y: Num, unit: AngleUnit, pos: Pos = null): [Num, Num] {
  if (x.isZero() && y.isZero()) fail(pos);
  const r2 = x.times(x).plus(y.times(y));
  if (x.abs().gt(COORD_TOP) || y.abs().gt(COORD_TOP) || r2.gt(COORD_TOP)) fail(pos);
  return [store(D.sqrt(r2), pos), store(angleOf(y, x, unit), pos)];
}

/** Rec(r,θ) → [x, y]. */
export function rec(r: Num, theta: Num, unit: AngleUnit, pos: Pos = null): [Num, Num] {
  if (r.lt(ZERO) || r.gt(COORD_TOP)) fail(pos);
  return [store(r.times(cos(theta, unit, pos)), pos), store(r.times(sin(theta, unit, pos)), pos)];
}

/**
 * Rnd: round to the shown digits and keep that value:
 * Fix n to n decimals, Sci n to n significant digits (Sci 0 means 10), Norm
 * to the 10 digits the display shows.
 */
export function rnd(x: Num, format: NumberFormat, pos: Pos = null): Num {
  if (format.kind === 'Fix') return store(x.toDecimalPlaces(format.digits, Decimal.ROUND_HALF_UP), pos);
  const digits = format.kind === 'Sci' ? (format.digits === 0 ? 10 : format.digits) : 10;
  return store(x.toSignificantDigits(digits, Decimal.ROUND_HALF_UP), pos);
}

/** x%: one hundredth of x (1500×12% = 180). */
export const percent = (x: Num, pos: Pos = null): Num => store(x.div(100), pos);

/** A degree-minute-second value typed as d°m′s″. */
export function dmsValue(parts: readonly Num[], pos: Pos = null): Num {
  const [d = new D(0), m = new D(0), s = new D(0)] = parts;
  const sign = d.isNegative() ? -1 : 1;
  return store(d.plus(m.div(60).times(sign)).plus(s.div(3600).times(sign)), pos);
}
