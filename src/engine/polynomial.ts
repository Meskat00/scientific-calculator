/**
 * Equation/Func, Inequality and Ratio maths (milestone 10): simultaneous
 * linear equations, roots of polynomials of degree 2 to 4, the sign of a
 * polynomial between its roots, and proportions.
 *
 * Coefficients are stored decimals, so each one is an exact rational. Linear
 * systems, quadratics and ratios are solved in exact rationals (with √ of a
 * rational for the quadratic formula) whenever the numbers stay small, and
 * the decimal value is taken from the exact one. Cubics and quartics use
 * Durand–Kerner iteration at 40 digits, polished by Newton steps.
 */
import { CalcError } from './errors';
import { D, ZERO, store, type Num } from './number';
import {
  eAdd, eDiv, eNeg, eSqrt, fromRat, literal, rAdd, rDiv, rMul, rNeg, rat, toDecimal, type Exact, type Rat,
} from './exact';

const math = (): never => {
  throw new CalcError('Math', null);
};
const ONE = new D(1);
const TWO = new D(2);

/** A value with its exact form, when it was found exactly. */
export interface Exactly {
  readonly value: Num;
  readonly exact: Exact | null;
}
/** A root: real when im is 0. */
export interface Root {
  readonly re: Exactly;
  readonly im: Exactly;
}

const plain = (value: Num): Exactly => ({ value: store(value), exact: null });
const ofExact = (x: Exact): Exactly => ({ value: store(toDecimal(x)), exact: x });
const ZERO_X: Exactly = { value: ZERO, exact: fromRat(rat(0n)) };

/** A stored decimal as an exact rational, or null when it is too large to work with. */
export function toRat(x: Num): Rat | null {
  try {
    const r = literal(x.abs().toFixed());
    return x.isNeg() ? rNeg(r) : r;
  } catch {
    return null;
  }
}

/** Run an exact computation; any overflow of the rationals gives null. */
function attempt<T>(f: () => T): T | null {
  try {
    return f();
  } catch (e) {
    if (e instanceof CalcError) throw e;
    return null;
  }
}

// ── Simultaneous equations ──────────────────────────────────────────────────

export type SimulResult =
  | { readonly kind: 'unique'; readonly values: readonly Exactly[] }
  | { readonly kind: 'none' }
  | { readonly kind: 'infinite' };

/** Solve n equations a₁x + a₂y + … = c, given as rows [a₁ … aₙ c]. */
export function solveSimul(rows: readonly (readonly Num[])[]): SimulResult {
  const exact = attempt(() => solveSimulExact(rows));
  return exact ?? solveSimulDecimal(rows);
}

function solveSimulExact(rows: readonly (readonly Num[])[]): SimulResult | null {
  const n = rows.length;
  const m: Rat[][] = [];
  for (const row of rows) {
    const r = row.map(toRat);
    if (r.some((q) => q === null)) return null;
    m.push(r as Rat[]);
  }
  const isZero = (q: Rat): boolean => q.n === 0n;
  let rank = 0;
  const pivots: number[] = [];
  for (let c = 0; c < n && rank < n; c++) {
    const p = m.findIndex((row, i) => i >= rank && !isZero(row[c] as Rat));
    if (p < 0) continue;
    [m[rank], m[p]] = [m[p] as Rat[], m[rank] as Rat[]];
    const pr = m[rank] as Rat[];
    const pv = pr[c] as Rat;
    for (let j = 0; j <= n; j++) pr[j] = rDiv(pr[j] as Rat, pv);
    for (let i = 0; i < n; i++) {
      if (i === rank) continue;
      const row = m[i] as Rat[];
      const f = row[c] as Rat;
      if (isZero(f)) continue;
      for (let j = 0; j <= n; j++) row[j] = rAdd(row[j] as Rat, rNeg(rMul(f, pr[j] as Rat)));
    }
    pivots.push(c);
    rank++;
  }
  if (rank < n) {
    // A row of zeros with a non-zero right side has no solution.
    const inconsistent = m.some((row, i) => i >= rank && !isZero(row[n] as Rat));
    return { kind: inconsistent ? 'none' : 'infinite' };
  }
  return { kind: 'unique', values: m.map((row) => ofExact(fromRat(row[n] as Rat))) };
}

function solveSimulDecimal(rows: readonly (readonly Num[])[]): SimulResult {
  const n = rows.length;
  const m = rows.map((r) => [...r]);
  const scale = m.flat().reduce((a, x) => (x.abs().gt(a) ? x.abs() : a), ZERO);
  const tiny = scale.times('1e-25');
  let rank = 0;
  for (let c = 0; c < n && rank < n; c++) {
    let p = -1;
    for (let i = rank; i < n; i++) if (m[i]?.[c]?.abs().gt(tiny) && (p < 0 || (m[i]?.[c] as Num).abs().gt((m[p]?.[c] as Num).abs()))) p = i;
    if (p < 0) continue;
    [m[rank], m[p]] = [m[p] as Num[], m[rank] as Num[]];
    const pr = m[rank] as Num[];
    const pv = pr[c] as Num;
    for (let j = 0; j <= n; j++) pr[j] = (pr[j] as Num).div(pv);
    for (let i = 0; i < n; i++) {
      if (i === rank) continue;
      const row = m[i] as Num[];
      const f = row[c] as Num;
      for (let j = 0; j <= n; j++) row[j] = (row[j] as Num).minus(f.times(pr[j] as Num));
    }
    rank++;
  }
  if (rank < n) return { kind: m.some((row, i) => i >= rank && (row[n] as Num).abs().gt(tiny)) ? 'none' : 'infinite' };
  return { kind: 'unique', values: m.map((row) => plain(row[n] as Num)) };
}

// ── Polynomials ─────────────────────────────────────────────────────────────

/** p(x) for coefficients from the highest power down. */
export function polyAt(coefs: readonly Num[], x: Num): Num {
  return coefs.reduce((acc: Num, c) => acc.times(x).plus(c), ZERO);
}

interface Z { re: Num; im: Num }
const zMul = (a: Z, b: Z): Z => ({ re: a.re.times(b.re).minus(a.im.times(b.im)), im: a.re.times(b.im).plus(a.im.times(b.re)) });
const zSub = (a: Z, b: Z): Z => ({ re: a.re.minus(b.re), im: a.im.minus(b.im) });
function zDiv(a: Z, b: Z): Z {
  const d = b.re.times(b.re).plus(b.im.times(b.im));
  return { re: a.re.times(b.re).plus(a.im.times(b.im)).div(d), im: a.im.times(b.re).minus(a.re.times(b.im)).div(d) };
}
const zAbs = (a: Z): Num => a.re.times(a.re).plus(a.im.times(a.im)).sqrt();
const zAt = (coefs: readonly Num[], z: Z): Z => coefs.reduce((acc: Z, c) => {
  const p = zMul(acc, z);
  return { re: p.re.plus(c), im: p.im };
}, { re: ZERO, im: ZERO });

/** All roots of a degree 3 or 4 polynomial by Durand–Kerner, then Newton on each. */
function numericRoots(coefs: readonly Num[]): Z[] {
  const lead = coefs[0] as Num;
  const mono = coefs.map((c) => c.div(lead));
  const n = mono.length - 1;
  const seed: Z = { re: new D('0.4'), im: new D('0.9') };
  let z: Z[] = [];
  let p: Z = { re: ONE, im: ZERO };
  for (let k = 0; k < n; k++) {
    z.push(p);
    p = zMul(p, seed);
  }
  const eps = new D('1e-32');
  for (let iter = 0; iter < 600; iter++) {
    let moved = ZERO;
    z = z.map((zi, i) => {
      let den: Z = { re: ONE, im: ZERO };
      z.forEach((zj, j) => { if (j !== i) den = zMul(den, zSub(zi, zj)); });
      if (den.re.isZero() && den.im.isZero()) return { re: zi.re.plus('1e-10'), im: zi.im };
      const step = zDiv(zAt(mono, zi), den);
      const d = zAbs(step);
      if (d.gt(moved)) moved = d;
      return zSub(zi, step);
    });
    if (moved.lt(eps)) break;
  }
  // Newton polish, which also sharpens roots that are nearly real.
  const deriv = mono.slice(0, -1).map((c, i) => c.times(n - i));
  return z.map((zi) => {
    let w = zi;
    for (let k = 0; k < 8; k++) {
      const d = zAt(deriv, w);
      if (d.re.isZero() && d.im.isZero()) break;
      w = zSub(w, zDiv(zAt(mono, w), d));
    }
    return w;
  });
}

/** Roots of a quadratic in exact form when the coefficients allow. */
function quadraticRoots(a: Num, b: Num, c: Num): Root[] {
  const exact = attempt(() => {
    const [qa, qb, qc] = [toRat(a), toRat(b), toRat(c)];
    if (!qa || !qb || !qc) return null;
    const disc = rAdd(rMul(qb, qb), rNeg(rMul(rat(4n), rMul(qa, qc))));
    const twoA = fromRat(rMul(rat(2n), qa));
    const re = eDiv(fromRat(rNeg(qb)), twoA);
    if (!re) return null;
    if (disc.n === 0n) return [{ re: ofExact(re), im: ZERO_X }];
    const root = eSqrt(fromRat(disc.n < 0n ? rNeg(disc) : disc));
    if (!root) return null;
    const part = eDiv(root, twoA);
    if (!part) return null;
    if (disc.n < 0n) {
      // Imaginary parts ± |part|, the positive one first.
      const pos = toDecimal(part).isNeg() ? eNeg(part) : part;
      return [{ re: ofExact(re), im: ofExact(pos) }, { re: ofExact(re), im: ofExact(eNeg(pos)) }];
    }
    const r1 = eAdd(re, part);
    const r2 = eAdd(re, eNeg(part));
    if (!r1 || !r2) return null;
    const [hi, lo] = toDecimal(r1).gte(toDecimal(r2)) ? [r1, r2] : [r2, r1];
    return [{ re: ofExact(hi), im: ZERO_X }, { re: ofExact(lo), im: ZERO_X }];
  });
  if (exact) return exact;
  const disc = b.times(b).minus(a.times(c).times(4));
  const re = b.neg().div(a.times(TWO));
  if (disc.isZero()) return [{ re: plain(re), im: ZERO_X }];
  const s = disc.abs().sqrt().div(a.times(TWO)).abs();
  if (disc.isNeg()) return [{ re: plain(re), im: plain(s) }, { re: plain(re), im: plain(s.neg()) }];
  return [{ re: plain(re.plus(s)), im: ZERO_X }, { re: plain(re.minus(s)), im: ZERO_X }];
}

/**
 * Roots of a polynomial of degree 2–4 (coefficients from the highest power).
 * Real roots come first, largest first, then complex pairs with +i before −i.
 * Equal roots are shown once. A zero leading coefficient is a Math ERROR.
 */
export function polyRoots(coefs: readonly Num[]): Root[] {
  if ((coefs[0] as Num).isZero()) math();
  if (coefs.length === 3) return quadraticRoots(coefs[0] as Num, coefs[1] as Num, coefs[2] as Num);
  const scale = coefs.reduce((m, c) => (c.abs().gt(m) ? c.abs() : m), ZERO);
  const roots = numericRoots(coefs).map((z) => {
    const size = zAbs(z).plus(1);
    // Nearly real (well within the 15 stored digits): real.
    const real = z.im.abs().lte(size.times('1e-14')) || polyAt(coefs, z.re).abs().lte(scale.times('1e-28'));
    return { re: store(z.re), im: real ? ZERO : store(z.im) };
  });
  const reals = roots.filter((r) => r.im.isZero()).sort((p, q) => q.re.comparedTo(p.re));
  const complex = roots.filter((r) => !r.im.isZero()).sort((p, q) => q.re.comparedTo(p.re) || q.im.comparedTo(p.im));
  const out: Root[] = [];
  for (const r of [...reals, ...complex]) {
    const dup = out.some((o) => o.re.value.minus(r.re).abs().lte(r.re.abs().plus(1).times('1e-11'))
      && o.im.value.minus(r.im).abs().lte(r.im.abs().plus(1).times('1e-11')));
    if (!dup) out.push({ re: plain(r.re), im: r.im.isZero() ? ZERO_X : plain(r.im) });
  }
  return out;
}

/** The turning point of a quadratic: its x and y, and whether it is a minimum. */
export function quadraticVertex(a: Num, b: Num, c: Num): { x: Exactly; y: Exactly; minimum: boolean } {
  if (a.isZero()) math();
  const exact = attempt(() => {
    const [qa, qb, qc] = [toRat(a), toRat(b), toRat(c)];
    if (!qa || !qb || !qc) return null;
    const x = rDiv(rNeg(qb), rMul(rat(2n), qa));
    const y = rAdd(qc, rNeg(rDiv(rMul(qb, qb), rMul(rat(4n), qa))));
    return { x: ofExact(fromRat(x)), y: ofExact(fromRat(y)) };
  });
  const point = exact ?? { x: plain(b.neg().div(a.times(TWO))), y: plain(c.minus(b.times(b).div(a.times(4)))) };
  return { ...point, minimum: a.gt(0) };
}

// ── Inequalities ────────────────────────────────────────────────────────────

export type Relation = 'gt' | 'lt' | 'ge' | 'le';

/** One piece of the solution set: an interval (null ends are infinite) or a single point. */
export type Piece =
  | { readonly kind: 'interval'; readonly lo: Exactly | null; readonly hi: Exactly | null; readonly loIn: boolean; readonly hiIn: boolean }
  | { readonly kind: 'point'; readonly at: Exactly };

export type InequalityResult =
  | { readonly kind: 'all' }
  | { readonly kind: 'none' }
  | { readonly kind: 'pieces'; readonly pieces: readonly Piece[] };

/** Solve p(x) > 0, < 0, ≥ 0 or ≤ 0 over the reals. */
export function solveInequality(coefs: readonly Num[], rel: Relation): InequalityResult {
  const reals = polyRoots(coefs).filter((r) => r.im.value.isZero()).map((r) => r.re).sort((p, q) => p.value.comparedTo(q.value));
  const holds = (v: Num): boolean => {
    const s = v.isZero() ? 0 : v.isNeg() ? -1 : 1;
    return rel === 'gt' ? s > 0 : rel === 'lt' ? s < 0 : rel === 'ge' ? s >= 0 : s <= 0;
  };
  const strict = rel === 'gt' || rel === 'lt';
  // Test points: left of the first root, between roots, right of the last.
  const xs = reals.map((r) => r.value);
  const tests: Num[] = xs.length === 0 ? [ZERO] : [
    (xs[0] as Num).minus(1),
    ...xs.slice(1).map((x, i) => x.plus(xs[i] as Num).div(2)),
    (xs[xs.length - 1] as Num).plus(1),
  ];
  const inside = tests.map((t) => holds(polyAt(coefs, t)));
  const atRoot = !strict;
  if (xs.length === 0) return inside[0] ? { kind: 'all' } : { kind: 'none' };
  // Walk left to right, joining intervals through roots that also satisfy it.
  const pieces: Piece[] = [];
  let open: { lo: Exactly | null; loIn: boolean } | null = inside[0] ? { lo: null, loIn: false } : null;
  reals.forEach((r, i) => {
    const after = inside[i + 1] ?? false;
    if (open) {
      if (atRoot && after) return; // the interval carries on through this root
      pieces.push({ kind: 'interval', lo: open.lo, hi: r, loIn: open.loIn, hiIn: atRoot });
      open = null;
    }
    if (after) open = { lo: r, loIn: atRoot };
    else if (atRoot && !(inside[i] ?? false)) pieces.push({ kind: 'point', at: r });
  });
  if (open) pieces.push({ kind: 'interval', lo: (open as { lo: Exactly | null }).lo, hi: null, loIn: (open as { loIn: boolean }).loIn, hiIn: false });
  if (pieces.length === 1) {
    const p = pieces[0] as Piece;
    if (p.kind === 'interval' && p.lo === null && p.hi === null) return { kind: 'all' };
  }
  return pieces.length ? { kind: 'pieces', pieces } : { kind: 'none' };
}

// ── Ratio ───────────────────────────────────────────────────────────────────

/** A:B = X:D gives X = A·D/B; A:B = C:X gives X = B·C/A. Any zero is a Math ERROR. */
export function solveRatio(form: 'x3' | 'x4', a: Num, b: Num, cd: Num): Exactly {
  if (a.isZero() || b.isZero() || cd.isZero()) math();
  const [p, q, r] = form === 'x3' ? [a, cd, b] : [b, cd, a];
  const exact = attempt(() => {
    const [qp, qq, qr] = [toRat(p), toRat(q), toRat(r)];
    return qp && qq && qr ? ofExact(fromRat(rDiv(rMul(qp, qq), qr))) : null;
  });
  return exact ?? plain(p.times(q).div(r));
}
