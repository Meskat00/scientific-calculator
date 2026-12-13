/**
 * Statistics maths (milestone 9): weighted sums, the 1-variable values,
 * quartiles by the halving rule, and least-squares regression on
 * transformed data for each paired model. All in decimal.
 */
import { D, type Num } from './number';
import { CalcError } from './errors';

export type StatType = 'single' | 'lin' | 'quad' | 'log' | 'eexp' | 'abexp' | 'pow' | 'inv';

/** Select Type, in menu order. */
export const STAT_TYPES: readonly { readonly id: StatType; readonly label: string }[] = [
  { id: 'single', label: '1-Variable' },
  { id: 'lin', label: 'y=a+bx' },
  { id: 'quad', label: 'y=a+bx+cx²' },
  { id: 'log', label: 'y=a+b·ln(x)' },
  { id: 'eexp', label: 'y=a·e^(bx)' },
  { id: 'abexp', label: 'y=a·b^x' },
  { id: 'pow', label: 'y=a·x^b' },
  { id: 'inv', label: 'y=a+b/x' },
];

/** The editor's data: one value per row in each column; Freq is 1 where not given. */
export interface StatData {
  readonly type: StatType;
  readonly x: readonly Num[];
  readonly y: readonly Num[];
  readonly f: readonly Num[];
}

export const EMPTY_STAT: StatData = { type: 'single', x: [], y: [], f: [] };
export const isPaired = (t: StatType): boolean => t !== 'single';

/** Rows the editor holds: 160 with one column, 80 with two, 53 with three. */
export function maxRows(type: StatType, freq: boolean): number {
  const cols = (isPaired(type) ? 2 : 1) + (freq ? 1 : 0);
  return cols === 1 ? 160 : cols === 2 ? 80 : 53;
}

const ZERO = new D(0);
const ONE = new D(1);
const math = (): never => {
  throw new CalcError('Math', null);
};
const sum = (xs: readonly Num[]): Num => xs.reduce((a, b) => a.plus(b), ZERO);

/** Weighted rows (frequency 0 rows drop out); a negative frequency is a Math ERROR. */
function rows(d: StatData, freq: boolean): { x: Num; y: Num; f: Num }[] {
  return d.x.map((x, i) => {
    const f = freq ? (d.f[i] ?? ONE) : ONE;
    if (f.isNeg()) math();
    return { x, y: d.y[i] ?? ZERO, f };
  }).filter((r) => !r.f.isZero());
}

type Pair = { u: Num; v: Num; f: Num };

/** Weighted sums and moments of two columns. */
function moments(ps: readonly Pair[]) {
  const n = sum(ps.map((p) => p.f));
  if (n.isZero()) math();
  const su = sum(ps.map((p) => p.f.times(p.u)));
  const sv = sum(ps.map((p) => p.f.times(p.v)));
  const ub = su.div(n);
  const vb = sv.div(n);
  const suu = sum(ps.map((p) => p.f.times(p.u.minus(ub).pow(2))));
  const svv = sum(ps.map((p) => p.f.times(p.v.minus(vb).pow(2))));
  const suv = sum(ps.map((p) => p.f.times(p.u.minus(ub)).times(p.v.minus(vb))));
  return { n, ub, vb, suu, svv, suv };
}

const lnOf = (x: Num): Num => (x.gt(0) ? x.ln() : math());

/** The model's transform of (x, y) to the line it fits. */
function transform(type: StatType, x: Num, y: Num): { u: Num; v: Num } {
  switch (type) {
    case 'log': return { u: lnOf(x), v: y };
    case 'eexp':
    case 'abexp': return { u: x, v: lnOf(y) };
    case 'pow': return { u: lnOf(x), v: lnOf(y) };
    case 'inv': return { u: x.isZero() ? math() : ONE.div(x), v: y };
    default: return { u: x, v: y };
  }
}

export interface Regression {
  readonly a: Num;
  readonly b: Num;
  readonly c?: Num;
  readonly r?: Num;
}

/** Least squares for the data's model. */
export function regression(d: StatData, freq: boolean): Regression {
  const rs = rows(d, freq);
  if (d.type === 'quad') return quadratic(rs);
  const ps = rs.map((p) => ({ ...transform(d.type, p.x, p.y), f: p.f }));
  const m = moments(ps);
  if (m.suu.isZero()) math();
  const B = m.suv.div(m.suu);
  const A = m.vb.minus(B.times(m.ub));
  const den = m.suu.times(m.svv).sqrt();
  const r = den.isZero() ? math() : m.suv.div(den);
  switch (d.type) {
    case 'eexp': return { a: A.exp(), b: B, r };
    case 'abexp': return { a: A.exp(), b: B.exp(), r };
    case 'pow': return { a: A.exp(), b: B, r };
    default: return { a: A, b: B, r };
  }
}

/** y = a + bx + cx²: the 3 × 3 normal equations, solved by elimination. */
function quadratic(rs: readonly { x: Num; y: Num; f: Num }[]): Regression {
  const s = (px: number, py: number): Num => sum(rs.map((r) => r.f.times(r.x.pow(px)).times(r.y.pow(py))));
  const m: Num[][] = [
    [s(0, 0), s(1, 0), s(2, 0), s(0, 1)],
    [s(1, 0), s(2, 0), s(3, 0), s(1, 1)],
    [s(2, 0), s(3, 0), s(4, 0), s(2, 1)],
  ];
  for (let col = 0; col < 3; col++) {
    let piv = col;
    for (let r = col + 1; r < 3; r++) if ((m[r]?.[col] ?? ZERO).abs().gt((m[piv]?.[col] ?? ZERO).abs())) piv = r;
    const pr = m[piv] as Num[];
    m[piv] = m[col] as Num[];
    m[col] = pr;
    const p = pr[col] ?? ZERO;
    if (p.abs().lt('1e-30')) math();
    for (let r = 0; r < 3; r++) {
      if (r === col) continue;
      const row = m[r] as Num[];
      const k = (row[col] ?? ZERO).div(p);
      m[r] = row.map((v, i) => v.minus(k.times(pr[i] ?? ZERO)));
    }
  }
  const sol = m.map((row, i) => (row[3] ?? ZERO).div(row[i] ?? ONE));
  return { a: sol[0] ?? ZERO, b: sol[1] ?? ZERO, c: sol[2] ?? ZERO };
}

/** ŷ for an x value. */
export function yHat(d: StatData, freq: boolean, x: Num): Num {
  const { a, b, c } = regression(d, freq);
  switch (d.type) {
    case 'quad': return a.plus(b.times(x)).plus((c ?? ZERO).times(x.pow(2)));
    case 'log': return a.plus(b.times(lnOf(x)));
    case 'eexp': return a.times(b.times(x).exp());
    case 'abexp': return a.times(b.gt(0) ? b.pow(x) : math());
    case 'pow': return a.times(x.gt(0) ? x.pow(b) : x.isZero() && b.gt(0) ? ZERO : math());
    case 'inv': return a.plus(x.isZero() ? math() : b.div(x));
    default: return a.plus(b.times(x));
  }
}

/** x̂ for a y value; the quadratic model has two (x̂₁ with +√, x̂₂ with −√). */
export function xHat(d: StatData, freq: boolean, y: Num, which: 1 | 2 = 1): Num {
  const { a, b, c } = regression(d, freq);
  const nonzero = (v: Num): Num => (v.isZero() ? math() : v);
  switch (d.type) {
    case 'quad': {
      const cc = nonzero(c ?? ZERO);
      const disc = b.pow(2).minus(new D(4).times(cc).times(a.minus(y)));
      if (disc.isNeg()) math();
      const root = disc.sqrt();
      return (which === 1 ? b.neg().plus(root) : b.neg().minus(root)).div(cc.times(2));
    }
    case 'log': return y.minus(a).div(nonzero(b)).exp();
    case 'eexp': return lnOf(y.div(nonzero(a))).div(nonzero(b));
    case 'abexp': return lnOf(y.div(nonzero(a))).div(nonzero(lnOf(b)));
    case 'pow': {
      const q = y.div(nonzero(a));
      return q.isNeg() ? math() : q.pow(ONE.div(nonzero(b)));
    }
    case 'inv': return nonzero(b).div(nonzero(y.minus(a)));
    default: return y.minus(a).div(nonzero(b));
  }
}

/** Median of positions lo..hi (1-based) in a sorted, frequency-expanded list. */
function medianOf(at: (k: number) => Num, lo: number, hi: number): Num {
  const count = hi - lo + 1;
  const mid = lo + (count - 1 - ((count - 1) % 2)) / 2;
  return count % 2 === 1 ? at(mid) : at(mid).plus(at(mid + 1)).div(2);
}

/**
 * Q1, Med and Q3 are defined as follows: Med is the middle of all the data;
 * Q1 and Q3 are the medians of the lower and upper halves, leaving out the middle
 * value when the count is odd. Frequencies must be whole numbers.
 */
export function quartiles(d: StatData, freq: boolean): { q1: Num; med: Num; q3: Num } {
  const rs = rows(d, freq);
  if (rs.some((r) => !r.f.isInteger())) math();
  const sorted = [...rs].sort((p, q) => p.x.cmp(q.x));
  const total = sorted.reduce((n, r) => n + r.f.toNumber(), 0);
  if (total === 0) math();
  const at = (k: number): Num => {
    let seen = 0;
    for (const r of sorted) {
      seen += r.f.toNumber();
      if (k <= seen) return r.x;
    }
    return sorted[sorted.length - 1]?.x ?? ZERO;
  };
  const med = medianOf(at, 1, total);
  if (total === 1) return { q1: med, med, q3: med };
  const half = (total - (total % 2)) / 2;
  return { q1: medianOf(at, 1, half), med, q3: medianOf(at, total - half + 1, total) };
}

/** Names of the single values (OPTN value menus and the result lists). */
export type StatName =
  | 'n' | 'sx' | 'sx2' | 'sy' | 'sy2' | 'sxy' | 'sx3' | 'sx2y' | 'sx4'
  | 'xbar' | 'varx' | 'sdx' | 'svarx' | 'ssdx' | 'ybar' | 'vary' | 'sdy' | 'svary' | 'ssdy'
  | 'minx' | 'maxx' | 'miny' | 'maxy' | 'q1' | 'med' | 'q3' | 'a' | 'b' | 'c' | 'r';

/** One value of the data, or a Math ERROR when it does not exist (no data, n = 1 for s, …). */
export function statValue(d: StatData, freq: boolean, name: StatName): Num {
  const rs = rows(d, freq);
  const n = sum(rs.map((r) => r.f));
  const pow = (k: number, j: number): Num => sum(rs.map((r) => r.f.times(r.x.pow(k)).times(r.y.pow(j))));
  const need = (): void => {
    if (n.isZero()) math();
  };
  const variance = (col: 'x' | 'y', sample: boolean): Num => {
    need();
    const m = moments(rs.map((r) => ({ u: r[col], v: r[col], f: r.f })));
    const den = sample ? n.minus(1) : n;
    if (!den.gt(0)) math();
    return m.suu.div(den);
  };
  const ext = (col: 'x' | 'y', max: boolean): Num => {
    need();
    return rs.map((r) => r[col]).reduce((p, q) => (max ? (q.gt(p) ? q : p) : q.lt(p) ? q : p));
  };
  switch (name) {
    case 'n': return n;
    case 'sx': return pow(1, 0);
    case 'sx2': return pow(2, 0);
    case 'sy': return pow(0, 1);
    case 'sy2': return pow(0, 2);
    case 'sxy': return pow(1, 1);
    case 'sx3': return pow(3, 0);
    case 'sx2y': return pow(2, 1);
    case 'sx4': return pow(4, 0);
    case 'xbar': need(); return pow(1, 0).div(n);
    case 'ybar': need(); return pow(0, 1).div(n);
    case 'varx': return variance('x', false);
    case 'sdx': return variance('x', false).sqrt();
    case 'svarx': return variance('x', true);
    case 'ssdx': return variance('x', true).sqrt();
    case 'vary': return variance('y', false);
    case 'sdy': return variance('y', false).sqrt();
    case 'svary': return variance('y', true);
    case 'ssdy': return variance('y', true).sqrt();
    case 'minx': return ext('x', false);
    case 'maxx': return ext('x', true);
    case 'miny': return ext('y', false);
    case 'maxy': return ext('y', true);
    case 'q1': return quartiles(d, freq).q1;
    case 'med': return quartiles(d, freq).med;
    case 'q3': return quartiles(d, freq).q3;
    case 'a': return regression(d, freq).a;
    case 'b': return regression(d, freq).b;
    case 'c': return regression(d, freq).c ?? math();
    case 'r': return regression(d, freq).r ?? math();
  }
}
