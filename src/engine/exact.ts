/**
 * Exact results for MathO and LineO.
 *
 * An exact value is a sum of at most two surd terms c·√r (c rational, r a
 * square-free integer, r = 1 for the rational part) or a rational multiple of
 * π. Arithmetic on these is exact (bigint rationals). Where an operation
 * leaves these forms (ln, sin of a general angle …) the node's decimal value
 * is recognised instead: as a fraction, a single surd a√b/c or a multiple of
 * π, accepted only when it gives back the same 15 stored digits. The decimal
 * value stays the true result: exact forms only change how it is shown.
 */
import { evaluate, findNode, type Env } from './evaluate';
import { D, PI, store, type Num } from './number';
import type { Node } from '../parser/parser';
import type { Settings } from '../machine/settings';

export interface Rat { readonly n: bigint; readonly d: bigint }
export interface Term { readonly c: Rat; readonly r: bigint }
export type Exact =
  | { readonly k: 'surd'; readonly terms: readonly Term[] }
  | { readonly k: 'pi'; readonly c: Rat };

const LIMIT = 10n ** 40n;

const abs = (x: bigint): bigint => (x < 0n ? -x : x);
function gcd(a: bigint, b: bigint): bigint {
  let x = abs(a);
  let y = abs(b);
  while (y) [x, y] = [y, x % y];
  return x;
}

class Overflow extends Error {}

export function rat(n: bigint, d: bigint = 1n): Rat {
  if (d === 0n) throw new Overflow('division by zero');
  if (d < 0n) [n, d] = [-n, -d];
  const g = gcd(n, d) || 1n;
  const r = { n: n / g, d: d / g };
  if (abs(r.n) > LIMIT || r.d > LIMIT) throw new Overflow('too large');
  return r;
}
const ZERO_R = rat(0n);
const ONE_R = rat(1n);
export const rAdd = (a: Rat, b: Rat): Rat => rat(a.n * b.d + b.n * a.d, a.d * b.d);
export const rMul = (a: Rat, b: Rat): Rat => rat(a.n * b.n, a.d * b.d);
export const rNeg = (a: Rat): Rat => ({ n: -a.n, d: a.d });
export const rInv = (a: Rat): Rat => rat(a.d, a.n);
export const rDiv = (a: Rat, b: Rat): Rat => rMul(a, rInv(b));
const rIsInt = (a: Rat): boolean => a.d === 1n;

/** n = s²·t with t square-free; null when n is too large to factor quickly. */
export function squareFree(n: bigint): { s: bigint; t: bigint } | null {
  if (n > 10n ** 10n) return null;
  if (n === 0n) return { s: 0n, t: 1n };
  let s = 1n;
  let t = 1n;
  let m = n;
  for (let p = 2n; p * p <= m; p++) {
    let k = 0;
    while (m % p === 0n) {
      m /= p;
      k++;
    }
    for (let i = 0; i + 1 < k; i += 2) s *= p;
    if (k % 2) t *= p;
  }
  return { s, t: t * m };
}

// ── Building and normalising ────────────────────────────────────────────────

export const fromRat = (c: Rat): Exact => ({ k: 'surd', terms: c.n === 0n ? [] : [{ c, r: 1n }] });

function surd(terms: readonly Term[]): Exact | null {
  const byR = new Map<bigint, Rat>();
  for (const t of terms) byR.set(t.r, rAdd(byR.get(t.r) ?? ZERO_R, t.c));
  const out = [...byR.entries()].filter(([, c]) => c.n !== 0n).map(([r, c]) => ({ c, r }));
  if (out.length > 2) return null;
  out.sort((a, b) => (a.r < b.r ? -1 : a.r > b.r ? 1 : 0));
  return { k: 'surd', terms: out };
}

/** The rational value of an exact number, or null. */
export function asRat(x: Exact): Rat | null {
  if (x.k === 'pi') return x.c.n === 0n ? ZERO_R : null;
  if (x.terms.length === 0) return ZERO_R;
  const [t] = x.terms;
  return x.terms.length === 1 && t && t.r === 1n ? t.c : null;
}

const isZero = (x: Exact): boolean => (x.k === 'pi' ? x.c.n === 0n : x.terms.length === 0);

// ── Arithmetic ──────────────────────────────────────────────────────────────

export function eNeg(x: Exact): Exact {
  return x.k === 'pi' ? { k: 'pi', c: rNeg(x.c) } : { k: 'surd', terms: x.terms.map((t) => ({ c: rNeg(t.c), r: t.r })) };
}

export function eAdd(a: Exact, b: Exact): Exact | null {
  if (isZero(a)) return b;
  if (isZero(b)) return a;
  if (a.k === 'pi' && b.k === 'pi') return { k: 'pi', c: rAdd(a.c, b.c) };
  if (a.k === 'surd' && b.k === 'surd') return surd([...a.terms, ...b.terms]);
  return null;
}

export const eSub = (a: Exact, b: Exact): Exact | null => eAdd(a, eNeg(b));

export function eMul(a: Exact, b: Exact): Exact | null {
  if (isZero(a) || isZero(b)) return fromRat(ZERO_R);
  if (a.k === 'pi' && b.k === 'pi') return null;
  if (a.k === 'pi' || b.k === 'pi') {
    const p = (a.k === 'pi' ? a : b) as { k: 'pi'; c: Rat };
    const q = asRat(a.k === 'pi' ? b : a);
    return q ? { k: 'pi', c: rMul(p.c, q) } : null;
  }
  const terms: Term[] = [];
  for (const s of a.terms) {
    for (const t of b.terms) {
      const sf = squareFree(s.r * t.r);
      if (!sf) return null;
      terms.push({ c: rMul(rMul(s.c, t.c), rat(sf.s)), r: sf.t });
    }
  }
  return surd(terms);
}

export function eInv(x: Exact): Exact | null {
  if (isZero(x)) return null;
  if (x.k === 'pi') return null;
  if (x.terms.length === 1) {
    const [t] = x.terms as [Term];
    // 1/(c√r) = √r/(c·r)
    return { k: 'surd', terms: [{ c: rInv(rMul(t.c, rat(t.r))), r: t.r }] };
  }
  // 1/(p√a + q√b) = (p√a − q√b)/(p²a − q²b)
  const [s, t] = x.terms as [Term, Term];
  const den = rAdd(rMul(rMul(s.c, s.c), rat(s.r)), rNeg(rMul(rMul(t.c, t.c), rat(t.r))));
  if (den.n === 0n) return null;
  return surd([{ c: rDiv(s.c, den), r: s.r }, { c: rNeg(rDiv(t.c, den)), r: t.r }]);
}

export function eDiv(a: Exact, b: Exact): Exact | null {
  if (a.k === 'pi' && b.k === 'pi') return b.c.n === 0n ? null : fromRat(rDiv(a.c, b.c));
  const inv = eInv(b);
  return inv ? eMul(a, inv) : null;
}

/** √ of a non-negative rational. */
export function eSqrt(x: Exact): Exact | null {
  const q = asRat(x);
  if (!q || q.n < 0n) return null;
  const sf = squareFree(q.n * q.d);
  if (!sf) return null;
  return { k: 'surd', terms: sf.s === 0n ? [] : [{ c: rat(sf.s, q.d), r: sf.t }] };
}

/** x^k for a small integer k; x^(1/2) as a square root. */
export function ePow(x: Exact, k: Exact): Exact | null {
  const e = asRat(k);
  if (!e) return null;
  if (e.n === 1n && e.d === 2n) return eSqrt(x);
  if (!rIsInt(e) || abs(e.n) > 64n) return null;
  if (e.n === 0n) return isZero(x) ? null : fromRat(ONE_R);
  let out: Exact | null = fromRat(ONE_R);
  for (let i = 0n; i < abs(e.n) && out; i++) out = eMul(out, x);
  return out && e.n < 0n ? eInv(out) : out;
}

// ── Decimal values ──────────────────────────────────────────────────────────

const PI40 = new D(-1).acos();

const ratDec = (q: Rat) => new D(q.n.toString()).div(q.d.toString());

/** The decimal value of an exact number (40 digits). */
export function toDecimal(x: Exact): Num {
  if (x.k === 'pi') return ratDec(x.c).times(PI40);
  return x.terms.reduce((s, t) => s.plus(ratDec(t.c).times(new D(t.r.toString()).sqrt())), new D(0));
}

/**
 * Same value as a stored result, allowing for the rounding of the stored
 * digits along the way (a few units in the 14th digit).
 */
function same(a: Num, v: Num): boolean {
  if (v.isZero()) return a.abs().lt('1e-90');
  return store(a).minus(v).abs().lte(v.abs().times('5e-14'));
}

/** Convergents of a continued fraction of x with denominators up to maxDen. */
function convergents(x: Num, maxDen: bigint): Rat[] {
  const out: Rat[] = [];
  let [h0, h1, k0, k1] = [0n, 1n, 1n, 0n];
  let y = x;
  for (let i = 0; i < 40; i++) {
    const a = BigInt(y.floor().toFixed(0));
    [h0, h1] = [h1, a * h1 + h0];
    [k0, k1] = [k1, a * k1 + k0];
    if (k1 > maxDen) break;
    out.push({ n: h1, d: k1 });
    const f = y.minus(y.floor());
    if (f.isZero() || f.lt('1e-30')) break;
    y = new D(1).div(f);
  }
  return out;
}

const digits = (n: bigint): number => abs(n).toString().length;

/** Recognise a stored decimal as a fraction (total digits ≤ 10). */
export function recogniseRat(v: Num): Exact | null {
  if (v.isZero()) return fromRat(ZERO_R);
  if (v.abs().gte('1e10') || v.abs().lt('1e-9')) return v.isInteger() ? fromRat(rat(BigInt(v.toFixed(0)))) : null;
  const sign = v.isNeg() ? -1n : 1n;
  for (const c of convergents(v.abs(), 10n ** 9n)) {
    if (digits(c.n) + digits(c.d) > 11) break;
    if (same(ratDec(c), v.abs())) return fromRat(rat(sign * c.n, c.d));
  }
  return null;
}

/** Recognise a stored decimal as a√b/c (b > 1 square-free, a, c < 100, b < 1000). */
export function recogniseSurd(v: Num): Exact | null {
  if (v.isZero() || v.abs().gte(10000)) return null;
  const sq = v.times(v);
  for (const q of convergents(sq, 9801n)) {
    if (q.n === 0n) continue;
    const sf = squareFree(q.n * q.d);
    if (!sf || sf.t === 1n || sf.t >= 1000n) continue;
    const c = rat(v.isNeg() ? -sf.s : sf.s, q.d);
    if (abs(c.n) >= 100n || c.d >= 100n) continue;
    const x: Exact = { k: 'surd', terms: [{ c, r: sf.t }] };
    if (same(toDecimal(x), v)) return x;
  }
  return null;
}

/** Recognise a stored decimal as a rational multiple of π (|x| < 10⁶). */
export function recognisePi(v: Num): Exact | null {
  if (v.isZero() || v.abs().gte(1000000)) return null;
  for (const pi of [PI40, PI]) {
    const r = v.div(pi);
    for (const c of convergents(r.abs(), 10n ** 6n)) {
      if (digits(c.n) + digits(c.d) > 10) break;
      const q = rat(r.isNeg() ? -c.n : c.n, c.d);
      if (same(ratDec(q).times(pi), v)) return { k: 'pi', c: q };
    }
  }
  return null;
}

export function recognise(v: Num, surds: boolean): Exact | null {
  return recogniseRat(v) ?? (surds ? recogniseSurd(v) ?? recognisePi(v) : null);
}

// ── Exact evaluation of a parse tree ────────────────────────────────────────

/** A typed number as an exact rational ("1.5e3" → 1500). */
export function literal(text: string): Rat {
  const [m = '0', e = '0'] = text.toLowerCase().split('e');
  const [ip = '', fp = ''] = m.split('.');
  const mant = BigInt((ip + fp).replace(/^$/, '0'));
  const exp = Number.parseInt(e, 10) - fp.length;
  return exp >= 0 ? rat(mant * 10n ** BigInt(exp)) : rat(mant, 10n ** BigInt(-exp));
}

function exactNode(node: Node, env: Env, surds: boolean): Exact | null {
  const ex = (n: Node) => exactNode(n, env, surds);
  const fallback = (): Exact | null => recognise(evaluate(node, env), surds);
  switch (node.t) {
    case 'num':
      return fromRat(literal(node.text));
    case 'atom':
      if (node.id === 'pi') return surds ? { k: 'pi', c: ONE_R } : null;
      return fallback();
    case 'neg': {
      const a = ex(node.arg);
      return a && eNeg(a);
    }
    case 'frac': {
      const [a, b, c] = node.parts.map(ex);
      if (!a || !b) return null;
      if (node.parts.length === 2) return eDiv(a, b);
      if (!c) return null;
      const f = eDiv(b, c);
      return f && eAdd(a, f);
    }
    case 'post': {
      if (node.op === 'square' || node.op === 'cube' || node.op === 'inverse') {
        const a = ex(node.arg);
        if (!a) return null;
        return node.op === 'inverse' ? eInv(a) : ePow(a, fromRat(rat(node.op === 'square' ? 2n : 3n)));
      }
      return fallback();
    }
    case 'bin': {
      const ops: Readonly<Record<string, (a: Exact, b: Exact) => Exact | null>> = {
        add: eAdd, sub: eSub, mul: eMul, implied: eMul, div: eDiv, power: ePow,
      };
      const op = ops[node.op];
      if (!op) return fallback();
      const a = ex(node.left);
      const b = ex(node.right);
      return a && b ? op(a, b) ?? fallback() : fallback();
    }
    case 'call': {
      if (node.fn === 'sqrt' && surds) {
        const a = node.args[0] ? ex(node.args[0]) : null;
        return (a && eSqrt(a)) ?? fallback();
      }
      return fallback();
    }
  }
}

/** The exact value of a tree, or null when it has none. Never throws. */
/** Results that always show as decimals: ∫, d/dx, Σ, Rnd and the random functions. */
const DECIMAL_ONLY = new Set(['integral', 'derivative', 'sum', 'rnd', 'ranint']);

export function exactOf(node: Node, env: Env, surds: boolean): Exact | null {
  if (findNode(node, (n) => (n.t === 'call' && DECIMAL_ONLY.has(n.fn)) || (n.t === 'atom' && n.id === 'ran'))) return null;
  try {
    return exactNode(node, env, surds);
  } catch {
    return null;
  }
}

// ── Showing ─────────────────────────────────────────────────────────────────

/** Whether an exact value is worth showing (not an integer) and fits the display limits. */
export function showable(x: Exact, value: Num, mixed: boolean): boolean {
  if (!same(toDecimal(x), value)) return false;
  if (x.k === 'pi') return x.c.n !== 0n && digits(x.c.n) + digits(x.c.d) <= 10 && value.abs().lt(1000000);
  const q = asRat(x);
  if (q) {
    if (q.d === 1n) return false;
    if (mixed && abs(q.n) > q.d) return digits(q.n / q.d) + digits(abs(q.n) % q.d) + digits(q.d) <= 10;
    return digits(q.n) + digits(q.d) <= 10;
  }
  return x.terms.every((t, i) => {
    const r = t.r;
    if (r === 1n) return abs(t.c.n) < 100n && t.c.d < 100n;
    return abs(t.c.n) < 100n && t.c.d < 100n && r < 1000n && (i === 0 ? r > 1n : true);
  });
}

const rText = (q: Rat): string => (q.d === 1n ? `${abs(q.n)}` : `${abs(q.n)}/${q.d}`);
const minus = '−';

function termText(t: Term, first: boolean): string {
  const sign = t.c.n < 0n ? minus : first ? '' : '+';
  if (t.r === 1n) return sign + rText(t.c);
  const a = abs(t.c.n) === 1n ? '' : `${abs(t.c.n)}`;
  return `${sign}${a}√${t.r}${t.c.d === 1n ? '' : `/${t.c.d}`}`;
}

/**
 * Text of an exact value: 7/12, 2⌋1⌋3 (mixed), 3√2, √3/2, 1+√2, (1/3)π, 2π.
 * LineO writes fractions with ⌟.
 */
export function exactText(x: Exact, mixed: boolean, line = false): string {
  const bar = line ? '⌟' : '/';
  if (x.k === 'pi') {
    const s = x.c.n < 0n ? minus : '';
    if (x.c.d === 1n) return `${s}${abs(x.c.n) === 1n ? '' : abs(x.c.n)}π`;
    return `${s}(${abs(x.c.n)}/${x.c.d})π`;
  }
  const q = asRat(x);
  if (q) {
    const s = q.n < 0n ? minus : '';
    const n = abs(q.n);
    if (mixed && n > q.d) return `${s}${n / q.d}${line ? '⌟' : '⌋'}${n % q.d}${line ? '⌟' : '⌋'}${q.d}`;
    return `${s}${n}${bar}${q.d}`;
  }
  return x.terms.map((t, i) => termText(t, i === 0)).join('');
}

/** MathO tokens for the 2D layout (templates as in editor/math.ts). */
export function exactTokens(x: Exact, mixed: boolean): string[] {
  const digitsOf = (n: bigint): string[] => [...abs(n).toString()].map((d) => `digit.${d}`);
  if (x.k === 'pi') {
    const s = x.c.n < 0n ? ['sub'] : [];
    if (x.c.d === 1n) return [...s, ...(abs(x.c.n) === 1n ? [] : digitsOf(x.c.n)), 'pi'];
    return [...s, 'T:frac', ...digitsOf(x.c.n), 'sep', ...digitsOf(x.c.d), 'end', 'pi'];
  }
  const q = asRat(x);
  if (q) {
    const s = q.n < 0n ? ['sub'] : [];
    const n = abs(q.n);
    if (mixed && n > q.d) return [...s, 'T:mixed', ...digitsOf(n / q.d), 'sep', ...digitsOf(n % q.d), 'sep', ...digitsOf(q.d), 'end'];
    return [...s, 'T:frac', ...digitsOf(n), 'sep', ...digitsOf(q.d), 'end'];
  }
  const out: string[] = [];
  x.terms.forEach((t, i) => {
    if (t.c.n < 0n) out.push('sub');
    else if (i > 0) out.push('add');
    const top = t.r === 1n ? digitsOf(t.c.n) : [...(abs(t.c.n) === 1n ? [] : digitsOf(t.c.n)), 'T:sqrt', ...digitsOf(t.r), 'end'];
    out.push(...(t.c.d === 1n ? top : ['T:frac', ...top, 'sep', ...digitsOf(t.c.d), 'end']));
  });
  return out;
}

/** Which output modes show exact results, and whether surds and π are allowed. */
export function exactMode(settings: Pick<Settings, 'inputOutput'>): { exact: boolean; surds: boolean } {
  switch (settings.inputOutput) {
    case 'MathI/MathO': return { exact: true, surds: true };
    case 'LineI/LineO': return { exact: true, surds: false };
    default: return { exact: false, surds: true };
  }
}
