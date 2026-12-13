/**
 * Property test: random arithmetic
 * against a 60-digit reference must agree to ±1 in the 10th digit.
 * Seeded, so a failure always reproduces.
 */
import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import { add, D, div, mul, sub } from '../../src/engine/number';

const Ref = Decimal.clone({ precision: 60, rounding: Decimal.ROUND_HALF_UP });

/** mulberry32: a small seeded generator with 32-bit integer state. */
function rng(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n: number) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

/** A random decimal string with 1–15 significant digits and exponent −30..30. */
function randomNumber(r: (n: number) => number): string {
  const len = 1 + r(15);
  let digits = String(1 + r(9));
  for (let i = 1; i < len; i++) digits += String(r(10));
  const sign = r(2) === 0 ? '' : '-';
  return `${sign}${digits[0]}.${digits.slice(1) || '0'}e${r(61) - 30}`;
}

/** True when a and b agree to within 1 in the 10th significant digit of b. */
function agrees10(a: Decimal, b: Decimal): boolean {
  if (b.isZero()) return a.isZero();
  const unit = new Ref(10).pow(b.e - 9);
  return new Ref(a.toString()).minus(b).abs().lte(unit);
}

type Op = 'add' | 'sub' | 'mul' | 'div';
const ENGINE = { add, sub, mul, div } as const;
const REF: Record<Op, (x: Decimal, y: Decimal) => Decimal> = {
  add: (x, y) => x.plus(y),
  sub: (x, y) => x.minus(y),
  mul: (x, y) => x.times(y),
  div: (x, y) => x.div(y),
};

describe('random arithmetic against a 60-digit reference', () => {
  it('agrees to 10 digits for 20,000 single operations', () => {
    const r = rng(991);
    const ops: Op[] = ['add', 'sub', 'mul', 'div'];
    for (let i = 0; i < 20000; i++) {
      const op = ops[r(4)] as Op;
      const x = randomNumber(r);
      const y = randomNumber(r);
      const got = ENGINE[op](new D(x), new D(y));
      const want = REF[op](new Ref(x), new Ref(y));
      if (!agrees10(got, want)) expect(`${x} ${op} ${y} = ${got.toString()}`).toBe(want.toString());
    }
  });

  it('agrees to 10 digits for 5,000 chains of four × and ÷', () => {
    const r = rng(570);
    for (let i = 0; i < 5000; i++) {
      const start = randomNumber(r);
      let got = new D(start);
      let want = new Ref(start);
      for (let k = 0; k < 4; k++) {
        const op: Op = r(2) === 0 ? 'mul' : 'div';
        const y = randomNumber(r).replace(/e-?\d+$/, `e${r(11) - 5}`);
        got = ENGINE[op](got, new D(y));
        want = REF[op](want, new Ref(y));
      }
      if (!agrees10(got, want)) expect(`chain from ${start}: ${got.toString()}`).toBe(want.toString());
    }
  });
});
