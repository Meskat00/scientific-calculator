import { describe, expect, it } from 'vitest';
import {
  eAdd, eDiv, eInv, eMul, ePow, eSqrt, exactText, exactTokens, fromRat, literal, rat, recognisePi, recogniseRat, recogniseSurd, showable, squareFree, type Exact,
} from '../../src/engine/exact';
import { D } from '../../src/engine/number';

const r = (n: number, d = 1): Exact => fromRat(rat(BigInt(n), BigInt(d)));
const sq = (n: number): Exact => eSqrt(r(n)) as Exact;
const text = (x: Exact | null) => (x ? exactText(x, false) : 'null');

describe('exact arithmetic', () => {
  it('reduces fractions and reads typed numbers', () => {
    expect(text(eAdd(r(1, 3), r(1, 4)))).toBe('7/12');
    expect(literal('1.5e3')).toEqual(rat(1500n));
    expect(literal('0.25')).toEqual(rat(1n, 4n));
  });
  it('simplifies square roots and combines like surds', () => {
    expect(squareFree(72n)).toEqual({ s: 6n, t: 2n });
    expect(text(sq(8))).toBe('2√2');
    expect(text(eAdd(sq(2), sq(8)))).toBe('3√2');
    expect(text(eMul(sq(2), sq(6)))).toBe('2√3');
    expect(text(eSqrt(r(3, 4)))).toBe('√3/2');
  });
  it('rationalises denominators, also with two terms', () => {
    expect(text(eInv(sq(2)))).toBe('√2/2');
    expect(text(eInv(eAdd(r(1), sq(2)) as Exact))).toBe('−1+√2');
    expect(text(eDiv(sq(6), sq(3)))).toBe('√2');
  });
  it('keeps at most two surd terms', () => {
    expect(eAdd(eAdd(sq(2), sq(3)) as Exact, sq(5))).toBeNull();
  });
  it('powers with whole exponents, and x^(1/2)', () => {
    expect(text(ePow(eAdd(r(1), sq(2)) as Exact, r(2)))).toBe('3+2√2');
    expect(text(ePow(r(2), r(-3)))).toBe('1/8');
    expect(text(ePow(r(9, 4), r(1, 2)))).toBe('3/2');
  });
  it('writes π forms and mixed fractions', () => {
    expect(exactText({ k: 'pi', c: rat(1n, 3n) }, false)).toBe('(1/3)π');
    expect(exactText({ k: 'pi', c: rat(-2n) }, false)).toBe('−2π');
    expect(exactText(r(7, 3), true)).toBe('2⌋1⌋3');
    expect(exactText(r(7, 3), true, true)).toBe('2⌟1⌟3');
    expect(exactTokens(r(-1, 2), false)).toEqual(['sub', 'T:frac', 'digit.1', 'sep', 'digit.2', 'end']);
    expect(exactTokens(eInv(sq(2)) as Exact, false)).toEqual(['T:frac', 'T:sqrt', 'digit.2', 'end', 'sep', 'digit.2', 'end']);
  });
});

describe('recognising decimals', () => {
  it('fractions, surds and π multiples', () => {
    expect(text(recogniseRat(new D('0.583333333333333')))).toBe('7/12');
    expect(text(recogniseSurd(new D('0.866025403784439')))).toBe('√3/2');
    expect(text(recognisePi(new D('1.04719755119660')))).toBe('(1/3)π');
  });
  it('does not see fractions in ordinary irrationals', () => {
    expect(recogniseRat(new D('0.693147180559945'))).toBeNull(); // ln 2
    expect(recogniseSurd(new D('0.693147180559945'))).toBeNull();
    expect(recognisePi(new D('2.71828182845904'))).toBeNull();
  });
});

describe('display limits', () => {
  it('a fraction needs 10 digits or fewer; integers show as decimals', () => {
    expect(showable(r(1, 3), new D('0.333333333333333'), false)).toBe(true);
    expect(showable(r(12345, 1234567), new D(12345).div(1234567), false)).toBe(false);
    expect(showable(r(4), new D(4), false)).toBe(false);
  });
  it('surd bounds: a, c < 100 and b < 1000', () => {
    const big = sq(1001);
    expect(showable(big, new D(1001).sqrt(), false)).toBe(false);
  });
});
