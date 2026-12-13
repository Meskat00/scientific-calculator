/**
 * Probability distributions (milestone 9), in decimal: the normal curve by
 * the erf series and the erfc continued fraction, Inverse Normal by a rational
 * starting guess refined with Newton, and Binomial/Poisson by recurrence.
 */
import { D, type Num } from './number';
import { CalcError } from './errors';

const ZERO = new D(0);
const ONE = new D(1);
const TWO = new D(2);
const HALF = new D('0.5');
const SQRT2 = TWO.sqrt();
const SQRT_PI = D.acos(-1).sqrt();
const TINY = new D('1e-45');

const math = (): never => {
  throw new CalcError('Math', null);
};

/** erf(x) by its Taylor series (used for |x| < 3). */
function erfSeries(x: Num): Num {
  const x2 = x.times(x);
  let term = x; // x^(2n+1)/n! with alternating sign
  let total = ZERO;
  for (let n = 0; n < 400; n++) {
    const add = term.div(2 * n + 1);
    total = total.plus(add);
    if (add.abs().lt(TINY)) break;
    term = term.times(x2).neg().div(n + 1);
  }
  return total.times(2).div(SQRT_PI);
}

/** erfc(x) for x ≥ 3 by its continued fraction, evaluated from the tail. */
function erfcFraction(x: Num): Num {
  let f = x;
  for (let k = 200; k >= 1; k--) f = x.plus(new D(k).div(2).div(f));
  return x.times(x).neg().exp().div(SQRT_PI).div(f);
}

export function erfc(x: Num): Num {
  if (x.isNeg()) return TWO.minus(erfc(x.neg()));
  return x.lt(3) ? ONE.minus(erfSeries(x)) : erfcFraction(x);
}

/** The standard normal distribution function Φ(z). */
export const phi = (z: Num): Num => erfc(z.neg().div(SQRT2)).times(HALF);
/** The standard normal density. */
export const density = (z: Num): Num => z.times(z).neg().div(2).exp().div(SQRT_PI.times(SQRT2));

const checkSigma = (sigma: Num): void => {
  if (!sigma.gt(0)) math();
};

export function normalPd(x: Num, sigma: Num, mu: Num): Num {
  checkSigma(sigma);
  return density(x.minus(mu).div(sigma)).div(sigma);
}

export function normalCd(lower: Num, upper: Num, sigma: Num, mu: Num): Num {
  checkSigma(sigma);
  const [lo, hi] = lower.gt(upper) ? [upper, lower] : [lower, upper];
  return phi(hi.minus(mu).div(sigma)).minus(phi(lo.minus(mu).div(sigma)));
}

/** The x with that area to its left (left tail), 0 < area < 1. */
export function inverseNormal(area: Num, sigma: Num, mu: Num): Num {
  checkSigma(sigma);
  if (!area.gt(0) || area.gte(1)) math();
  // Starting guess: the rational approximation of Abramowitz and Stegun 26.2.23.
  const tail = area.lt(HALF) ? area : ONE.minus(area);
  const t = tail.ln().times(-2).sqrt();
  const num = new D('2.515517').plus(new D('0.802853').times(t)).plus(new D('0.010328').times(t.pow(2)));
  const den = ONE.plus(new D('1.432788').times(t)).plus(new D('0.189269').times(t.pow(2))).plus(new D('0.001308').times(t.pow(3)));
  let z = t.minus(num.div(den));
  if (area.lt(HALF)) z = z.neg();
  for (let i = 0; i < 60; i++) {
    const step = phi(z).minus(area).div(density(z));
    z = z.minus(step);
    if (step.abs().lt('1e-30')) break;
  }
  return mu.plus(sigma.times(z));
}

const isCount = (n: Num): boolean => n.isInteger() && !n.isNeg();

/** Binomial probabilities P(X = k) for k = 0..N, by the recurrence P(k+1) = P(k)·(N−k)/(k+1)·p/(1−p). */
function binomialRow(N: Num, p: Num, upTo: number): Num[] {
  if (!isCount(N) || N.gt(100000) || p.isNeg() || p.gt(1)) math();
  const n = N.toNumber();
  const out: Num[] = [];
  if (p.isZero() || p.eq(1)) {
    for (let k = 0; k <= upTo; k++) out.push((p.isZero() ? k === 0 : k === n) ? ONE : ZERO);
    return out;
  }
  const q = ONE.minus(p);
  let pk = q.pow(N);
  for (let k = 0; k <= upTo; k++) {
    out.push(pk);
    pk = pk.times(n - k).div(k + 1).times(p).div(q);
  }
  return out;
}

const checkX = (x: Num): number => {
  if (!isCount(x) || x.gt(100000)) math();
  return x.toNumber();
};

export function binomialPd(x: Num, N: Num, p: Num): Num {
  const k = checkX(x);
  if (x.gt(N)) {
    binomialRow(N, p, 0);
    return ZERO;
  }
  return binomialRow(N, p, k)[k] ?? ZERO;
}

export function binomialCd(x: Num, N: Num, p: Num): Num {
  const k = checkX(x);
  const row = binomialRow(N, p, x.gt(N) ? N.toNumber() : k);
  const total = row.reduce((a, b) => a.plus(b), ZERO);
  return total.gt(1) ? ONE : total;
}

function poissonRow(lambda: Num, upTo: number): Num[] {
  if (!lambda.gt(0) || lambda.gt(100000)) math();
  const out: Num[] = [];
  let pk = lambda.neg().exp();
  for (let k = 0; k <= upTo; k++) {
    out.push(pk);
    pk = pk.times(lambda).div(k + 1);
  }
  return out;
}

export function poissonPd(x: Num, lambda: Num): Num {
  const k = checkX(x);
  return poissonRow(lambda, k)[k] ?? ZERO;
}

export function poissonCd(x: Num, lambda: Num): Num {
  const total = poissonRow(lambda, checkX(x)).reduce((a, b) => a.plus(b), ZERO);
  return total.gt(1) ? ONE : total;
}

/** The seven distributions, their parameters (in the order asked) and the result's name. */
export type DistType = 'npd' | 'ncd' | 'inv' | 'bpd' | 'bcd' | 'ppd' | 'pcd';

export interface DistDef {
  readonly id: DistType;
  readonly label: string;
  readonly params: readonly string[];
  /** Binomial and Poisson ask List or Variable first. */
  readonly listable: boolean;
  readonly result: string;
  readonly defaults: readonly string[];
}

export const DISTS: readonly DistDef[] = [
  { id: 'npd', label: 'Normal PD', params: ['x', 'σ', 'μ'], listable: false, result: 'p', defaults: ['0', '1', '0'] },
  { id: 'ncd', label: 'Normal CD', params: ['Lower', 'Upper', 'σ', 'μ'], listable: false, result: 'p', defaults: ['0', '0', '1', '0'] },
  { id: 'inv', label: 'Inverse Normal', params: ['Area', 'σ', 'μ'], listable: false, result: 'xInv', defaults: ['0', '1', '0'] },
  { id: 'bpd', label: 'Binomial PD', params: ['x', 'N', 'p'], listable: true, result: 'p', defaults: ['0', '0', '0'] },
  { id: 'bcd', label: 'Binomial CD', params: ['x', 'N', 'p'], listable: true, result: 'p', defaults: ['0', '0', '0'] },
  { id: 'ppd', label: 'Poisson PD', params: ['x', 'λ'], listable: true, result: 'p', defaults: ['0', '0'] },
  { id: 'pcd', label: 'Poisson CD', params: ['x', 'λ'], listable: true, result: 'p', defaults: ['0', '0'] },
];

export const distDef = (t: DistType): DistDef => DISTS.find((d) => d.id === t) ?? (DISTS[0] as DistDef);

/** Evaluate a distribution with its parameters in order. */
export function distValue(t: DistType, v: readonly Num[]): Num {
  const a = (i: number): Num => v[i] ?? ZERO;
  switch (t) {
    case 'npd': return normalPd(a(0), a(1), a(2));
    case 'ncd': return normalCd(a(0), a(1), a(2), a(3));
    case 'inv': return inverseNormal(a(0), a(1), a(2));
    case 'bpd': return binomialPd(a(0), a(1), a(2));
    case 'bcd': return binomialCd(a(0), a(1), a(2));
    case 'ppd': return poissonPd(a(0), a(1));
    case 'pcd': return poissonCd(a(0), a(1));
  }
}
