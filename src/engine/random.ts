/**
 * Ran# and RanInt#. The generator is
 * SplitMix64 on bigints, so the machine stays a pure function of its state:
 * the seed lives in Memory and each draw advances it.
 */
import { CalcError } from './errors';
import { D, type Num } from './number';

const MASK = (1n << 64n) - 1n;

/** A generator whose state the caller keeps; next() advances it. */
export class Rng {
  constructor(public state: bigint) {}
  next(): bigint {
    this.state = (this.state + 0x9e3779b97f4a7c15n) & MASK;
    let z = this.state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK;
    return z ^ (z >> 31n);
  }
  /** A whole number from 0 to n − 1. */
  below(n: bigint): bigint {
    // Rejection sampling keeps every value equally likely.
    const limit = MASK - (MASK % n);
    for (;;) {
      const v = this.next();
      if (v < limit) return v % n;
    }
  }
}

/** Ran#: 0.000 to 0.999 in steps of 0.001. */
export const ranHash = (rng: Rng): Num => new D(rng.below(1000n).toString()).div(1000);

const LIMIT = new D('1e10');

/** RanInt#(a, b): a whole number from a to b. */
export function ranInt(rng: Rng, a: Num, b: Num, pos: number | null = null): Num {
  // A bound that is not a whole number is an Argument ERROR; a ≥ b is a Math ERROR.
  if (!a.isInteger() || !b.isInteger()) throw new CalcError('Argument', pos);
  if (a.gte(b)) throw new CalcError('Math', pos);
  if (a.abs().gte(LIMIT) || b.abs().gte(LIMIT) || b.minus(a).gte(LIMIT)) throw new CalcError('Math', pos);
  const span = BigInt(b.minus(a).toFixed(0)) + 1n;
  return a.plus(rng.below(span).toString());
}
