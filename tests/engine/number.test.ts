/**
 * Number model: 15 significant digits kept,
 * range ±1×10⁻⁹⁹ to ±9.999999999×10⁹⁹ plus 0, Math ERROR beyond it.
 * Written before src/engine/number.ts (ground rule 5).
 */
import { describe, expect, it } from 'vitest';
import { CalcError } from '../../src/engine/errors';
import { D, E, PI, add, cube, div, inverse, mul, neg, square, store, sub } from '../../src/engine/number';

const n = (s: string) => new D(s);
const mathError = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    expect(e).toBeInstanceOf(CalcError);
    expect((e as CalcError).kind).toBe('Math');
    expect((e as CalcError).message).toBe('Math ERROR');
    return;
  }
  throw new Error('expected Math ERROR');
};

describe('number model', () => {
  it('keeps 15 significant digits, rounding half up', () => {
    expect(store(n('1.23456789012345678')).toString()).toBe('1.23456789012346');
    expect(store(n('0.1234567890123455')).toString()).toBe('0.123456789012346');
    expect(store(n('-2.000000000000005')).toString()).toBe('-2.00000000000001');
  });

  it('accepts the range edges and one step inside them', () => {
    expect(store(n('9.99999999999999e99')).toString()).toBe('9.99999999999999e+99');
    expect(store(n('-9.99999999999999e99')).toString()).toBe('-9.99999999999999e+99');
    expect(store(n('1e-99')).toString()).toBe('1e-99');
    expect(store(n('-1e-99')).toString()).toBe('-1e-99');
    expect(store(n('1.00000000000001e-99')).toString()).toBe('1.00000000000001e-99');
  });

  it('gives Math ERROR one step outside the top of the range', () => {
    mathError(() => store(n('1e100')));
    mathError(() => store(n('-1e100')));
    mathError(() => store(n('9.999999999999995e99'))); // rounds up to 1×10¹⁰⁰
  });

  it('treats a non-zero result below 1×10⁻⁹⁹ as 0', () => {
    expect(store(n('9.99999999999999e-100')).toString()).toBe('0');
    expect(store(n('-1e-120')).toString()).toBe('0');
    expect(store(n('-1e-120')).isNegative()).toBe(false);
  });

  it('uses the stored constants for π and e', () => {
    expect(PI.toString()).toBe('3.1415926535898');
    expect(E.toString()).toBe('2.71828182845904');
  });

  it('rounds each operation result to 15 digits, so 1÷3×3 is 0.999999999999999', () => {
    const third = div(n('1'), n('3'));
    expect(third.toString()).toBe('0.333333333333333');
    expect(mul(third, n('3')).toString()).toBe('0.999999999999999');
  });

  it('adds, subtracts and negates', () => {
    expect(add(n('0.1'), n('0.2')).toString()).toBe('0.3');
    expect(sub(n('1'), n('1')).toString()).toBe('0');
    expect(sub(n('1'), n('1')).isNegative()).toBe(false);
    expect(add(n('1e15'), n('1')).toString()).toBe('1000000000000000'); // 16th digit rounded away
    expect(neg(n('5')).toString()).toBe('-5');
    expect(neg(n('0')).isNegative()).toBe(false);
  });

  it('gives Math ERROR on division by zero and on overflow', () => {
    mathError(() => div(n('1'), n('0')));
    mathError(() => div(n('0'), n('0')));
    mathError(() => mul(n('1e50'), n('1e50')));
    mathError(() => add(n('9e99'), n('9e99')));
  });

  it('squares, cubes and inverts within the documented input ranges', () => {
    expect(square(n('9.99999999999999e49')).toString()).toBe('9.99999999999998e+99');
    mathError(() => square(n('1e50')));
    expect(cube(n('2.15443469e33')).abs().lt(n('1e100'))).toBe(true);
    mathError(() => cube(n('2.16e33')));
    expect(inverse(n('4')).toString()).toBe('0.25');
    expect(inverse(n('9.99999999999999e99')).toString()).toBe('0'); // below 1×10⁻⁹⁹
    mathError(() => inverse(n('0')));
  });
});
