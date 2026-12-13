/**
 * Numerical calculus for ∫, d/dx and Σ. The
 * integrand is a callback that evaluates the template's expression with x
 * bound to a value; every value stays a decimal (ground rule 4).
 *
 * ∫: adaptive Gauss–Kronrod 7/15. d/dx: central differences refined
 * by Richardson extrapolation, with a one-sided check for corners.
 * Σ: plain summation over the integers a…b.
 */
import { CalcError } from './errors';
import { D, ZERO, add, store, type Num } from './number';

export type Fn = (x: Num) => Num;

// Gauss–Kronrod 7/15 nodes and weights (the standard QUADPACK qk15 values).
const XGK = [
  '0.991455371120812639206854697526329', '0.949107912342758524526189684047851', '0.864864423359769072789712788640926',
  '0.741531185599394439863864773280788', '0.586087235467691130294144845693013', '0.405845151377397166906606412076961',
  '0.207784955007898467600689403773245', '0',
].map((s) => new D(s));
const WGK = [
  '0.022935322010529224963732008058970', '0.063092092629978553290700663189204', '0.104790010322250183839876322541518',
  '0.140653259715525918745189590510238', '0.169004726639267902826583426598550', '0.190350578064785409913256402421014',
  '0.204432940075298892414161999234649', '0.209482141084727828012999174891714',
].map((s) => new D(s));
/** Gauss 7-point weights, for the Kronrod nodes 1, 3, 5 and 7. */
const WG = ['0.129484966168869693270611432679082', '0.279705391489276667901467771423780',
  '0.381830050505118944950369775488975', '0.417959183673469387755102040816327'].map((s) => new D(s));

interface Piece { readonly a: Num; readonly b: Num; readonly value: Num; readonly err: Num }

function gk15(f: Fn, a: Num, b: Num): Piece {
  const c = a.plus(b).div(2);
  const h = b.minus(a).div(2);
  const fc = f(c);
  let k = fc.times(WGK[7] as Num);
  let g = fc.times(WG[3] as Num);
  for (let j = 0; j < 7; j++) {
    const dx = h.times(XGK[j] as Num);
    const s = f(c.minus(dx)).plus(f(c.plus(dx)));
    k = k.plus(s.times(WGK[j] as Num));
    if (j % 2 === 1) g = g.plus(s.times(WG[(j - 1) / 2] as Num));
  }
  return { a, b, value: k.times(h), err: k.minus(g).times(h).abs() };
}

/** Most pieces the adaptive integral splits into before Time Out. */
export const MAX_PIECES = 200;

/** ∫ f(x) dx from a to b. Time Out when the error estimate cannot be brought under tol. */
export function integrate(f: Fn, a: Num, b: Num, tol: Num, pos: number | null = null): Num {
  if (a.eq(b)) return ZERO;
  if (tol.lte(0)) throw new CalcError('Math', pos);
  const pieces: Piece[] = [gk15(f, a, b)];
  for (;;) {
    let total = new D(0);
    let err = new D(0);
    let worst = 0;
    pieces.forEach((p, i) => {
      total = total.plus(p.value);
      err = err.plus(p.err);
      if (p.err.gt((pieces[worst] as Piece).err)) worst = i;
    });
    // Absolute tolerance, scaled up for large results.
    if (err.lte(tol.times(D.max(1, total.abs())))) return store(total, pos);
    if (pieces.length >= MAX_PIECES) throw new CalcError('TimeOut', pos);
    const p = pieces[worst] as Piece;
    const mid = p.a.plus(p.b).div(2);
    pieces.splice(worst, 1, gk15(f, p.a, mid), gk15(f, mid, p.b));
  }
}

/** d/dx f at a: Richardson-refined central differences; Math ERROR at a corner. */
export function differentiate(f: Fn, a: Num, tol: Num, pos: number | null = null): Num {
  if (tol.lte(0)) throw new CalcError('Math', pos);
  const scale = D.max(1, a.abs());
  const fa = f(a);
  // Corner check: one-sided slopes that disagree mean no derivative.
  const hs = scale.times('1e-6');
  const left = fa.minus(f(a.minus(hs))).div(hs);
  const right = f(a.plus(hs)).minus(fa).div(hs);
  if (left.minus(right).abs().gt(D.max(1, left.abs(), right.abs()).times('1e-2'))) throw new CalcError('Math', pos);
  const central = (h: Num): Num => f(a.plus(h)).minus(f(a.minus(h))).div(h.times(2));
  // Neville table: row k holds estimates with h = h0 / 2^k.
  let h = scale.times('0.01');
  let prev: Num[] = [central(h)];
  let best = prev[0] as Num;
  let bestErr = new D('1e100');
  for (let k = 1; k < 10; k++) {
    h = h.div(2);
    const row: Num[] = [central(h)];
    let fac = new D(4);
    for (let j = 1; j <= k; j++) {
      const r = row[j - 1] as Num;
      row.push(r.plus(r.minus(prev[j - 1] as Num).div(fac.minus(1))));
      fac = fac.times(4);
    }
    const est = row[k] as Num;
    const e = D.max(est.minus(row[k - 1] as Num).abs(), est.minus(prev[k - 1] as Num).abs());
    if (e.lt(bestErr)) {
      bestErr = e;
      best = est;
    }
    // Stop when the table settles, or when rounding noise starts to grow.
    if (e.lte(tol.times(D.max(1, best.abs())))) break;
    if (e.gt(bestErr.times(2))) break;
    prev = row;
  }
  if (bestErr.gt(tol.sqrt().times(D.max(1, best.abs())))) throw new CalcError('Math', pos);
  return store(best, pos);
}

/** Most terms Σ adds before Time Out. */
export const MAX_TERMS = 100000;
const SUM_LIMIT = new D('1e10');

/** Σ f(x) for x = a, a+1, …, b. */
export function summation(f: Fn, a: Num, b: Num, pos: number | null = null): Num {
  if (!a.isInteger() || !b.isInteger() || a.gt(b)) throw new CalcError('Math', pos);
  if (a.lte(SUM_LIMIT.negated()) || b.gte(SUM_LIMIT)) throw new CalcError('Math', pos);
  if (b.minus(a).gte(MAX_TERMS)) throw new CalcError('TimeOut', pos);
  let total = ZERO;
  for (let x = a; x.lte(b); x = x.plus(1)) total = add(total, f(x), pos);
  return total;
}
