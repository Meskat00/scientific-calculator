/** Milestone 6 maths: calculus, random numbers, FACT, °′″, Rnd, %, CONST and CONV. */
import { describe, expect, it } from 'vitest';
import { CalcError } from '../../src/engine/errors';
import { calculate, type Env } from '../../src/engine/evaluate';
import { differentiate, integrate, summation } from '../../src/engine/calculus';
import { CONST_CATEGORIES, CONV_CATEGORIES, CONSTANTS, convert } from '../../src/engine/consts';
import { factorText } from '../../src/engine/fact';
import { Rng, ranHash, ranInt } from '../../src/engine/random';
import { rnd } from '../../src/engine/functions';
import { D } from '../../src/engine/number';
import { formatDms } from '../../src/format/dms';
import { parse } from '../../src/parser/parser';

const n = (s: string) => new D(s);
const kind = (f: () => unknown): string => {
  try {
    f();
    return 'none';
  } catch (e) {
    return e instanceof CalcError ? e.kind : String(e);
  }
};

describe('calculus', () => {
  it('integrates e^x from 0 to 1 to e − 1', () => {
    const v = integrate((x) => x.exp(), n('0'), n('1'), n('1e-5'));
    expect(v.minus(n('1.71828182845905')).abs().lt('1e-12')).toBe(true);
  });
  it('gives the negative integral when b < a', () => {
    expect(integrate((x) => x, n('1'), n('0'), n('1e-5')).toString()).toBe('-0.5');
  });
  it('times out on 1/x from 0 to 1', () => {
    expect(kind(() => integrate((x) => n('1').div(x), n('0'), n('1'), n('1e-5')))).toBe('TimeOut');
  });
  it('differentiates sin at 0 (radians) and x² at 3', () => {
    expect(differentiate((x) => x.sin(), n('0'), n('1e-10')).minus(1).abs().lt('1e-12')).toBe(true);
    expect(differentiate((x) => x.times(x), n('3'), n('1e-10')).minus(6).abs().lt('1e-12')).toBe(true);
  });
  it('gives Math ERROR at a corner', () => {
    expect(kind(() => differentiate((x) => x.abs(), n('0'), n('1e-10')))).toBe('Math');
  });
  it('sums over whole numbers only', () => {
    expect(summation((x) => x.times(x), n('1'), n('10')).toString()).toBe('385');
    expect(kind(() => summation((x) => x, n('1.5'), n('3')))).toBe('Math');
    expect(kind(() => summation((x) => x, n('1'), n('1e10')))).toBe('Math');
  });
});

describe('evaluator: M6 functions', () => {
  const env: Env = { angle: 'Rad', rng: new Rng(1n) };
  const run = (toks: string[], e: Env = env) => calculate(toks, e)?.toString();
  it('∫ takes an optional tolerance in line input', () => {
    expect(run(['integral', 'var.x', 'comma', 'digit.0', 'comma', 'digit.2', 'comma', 'digit.1', 'rparen'])).toBe('2');
  });
  it('rejects ∫ inside ∫ with a Syntax ERROR', () => {
    const t = ['integral', 'integral', 'var.x', 'comma', 'digit.0', 'comma', 'digit.1', 'rparen', 'comma', 'digit.0', 'comma', 'digit.1', 'rparen'];
    expect(kind(() => run(t))).toBe('Syntax');
  });
  it('reads d°m′s″ as one value and binds CONV looser than the sign', () => {
    expect(run(['digit.1', 'dms', 'digit.3', 'digit.0', 'dms'])).toBe('1.5');
    expect(run(['digit.0', 'dms', 'digit.0', 'dms', 'digit.3', 'digit.6', 'dms'])).toBe('0.01');
    expect(run(['neg', 'digit.4', 'digit.0', 'conv.fc'])).toBe('-40');
  });
  it('percent and constants', () => {
    expect(run(['digit.1', 'digit.5', 'digit.0', 'digit.0', 'mul', 'digit.1', 'digit.2', 'percent'])).toBe('180');
    expect(run(['const.c0'])).toBe('299792458');
  });
  it('Ran# without a generator is Math ERROR', () => {
    expect(kind(() => calculate(['ran'], {}))).toBe('Math');
  });
});

describe('random numbers', () => {
  it('are reproducible from the seed and in range', () => {
    const a = new Rng(42n);
    const b = new Rng(42n);
    for (let i = 0; i < 200; i++) {
      const x = ranHash(a);
      expect(x.eq(ranHash(b))).toBe(true);
      expect(x.gte(0) && x.lte('0.999') && x.times(1000).isInteger()).toBe(true);
    }
  });
  it('RanInt# stays within a…b and checks its arguments', () => {
    const r = new Rng(7n);
    for (let i = 0; i < 200; i++) {
      const v = ranInt(r, n('-3'), n('3'));
      expect(v.gte(-3) && v.lte(3) && v.isInteger()).toBe(true);
    }
    expect(kind(() => ranInt(r, n('3'), n('3')))).toBe('Math');
    expect(kind(() => ranInt(r, n('1.5'), n('3')))).toBe('Argument');
    expect(kind(() => ranInt(r, n('1'), n('2.5')))).toBe('Argument');
    expect(kind(() => ranInt(r, n('0'), n('1e10')))).toBe('Math');
  });
});

describe('FACT', () => {
  it('factors and brackets what trial division cannot reach', () => {
    expect(factorText(n('1014'))).toBe('2×3×13²');
    expect(factorText(n('1'))).toBe('1');
    expect(factorText(n('1024'))).toBe('2¹⁰');
    expect(factorText(n('1018081'))).toBe('(1018081)');
    expect(factorText(n('9999999967'))).toBe('(9999999967)');
    expect(factorText(n('1009'))).toBe('1009');
    expect(kind(() => factorText(n('1e10')))).toBe('Math');
    expect(kind(() => factorText(n('0')))).toBe('Math');
  });
});

describe('°′″ display', () => {
  it('formats and carries', () => {
    expect(formatDms(n('2.255'))).toBe('2°15′18″');
    expect(formatDms(n('-1.5'))).toBe('−1°30′0″');
    expect(formatDms(n('0.0001'))).toBe('0°0′0.36″');
    expect(formatDms(n('1.99999999999'))).toBe('2°0′0″');
    expect(formatDms(n('1e7'))).toBeNull();
  });
});

describe('Rnd', () => {
  it('rounds to the display format', () => {
    expect(rnd(n('28.5714285714286'), { kind: 'Fix', digits: 3 }).toString()).toBe('28.571');
    expect(rnd(n('28.5714285714286'), { kind: 'Sci', digits: 2 }).toString()).toBe('29');
    expect(rnd(n('0.333333333333333'), { kind: 'Norm', mode: 1 }).toString()).toBe('0.3333333333');
  });
});

describe('CONST and CONV tables', () => {
  it('has 47 constants in six categories and 40 conversions in nine', () => {
    expect(CONST_CATEGORIES.length).toBe(6);
    expect(CONSTANTS.size).toBe(47);
    expect(CONV_CATEGORIES.length).toBe(9);
    expect(CONV_CATEGORIES.reduce((a, c) => a + c.items.length, 0)).toBe(40);
  });
  it('converts both ways', () => {
    expect(convert('conv.in', n('10')).toString()).toBe('25.4');
    expect(convert('conv.inr', n('25.4')).toString()).toBe('10');
    expect(convert('conv.kmh', n('36')).toString()).toBe('10');
    expect(convert('conv.cf', n('100')).toString()).toBe('212');
    expect(convert('conv.calr', n('1')).toString()).toBe('4.1855');
  });
  it('parses a constant as an operand', () => {
    expect(parse(['digit.2', 'const.h'])?.t).toBe('bin');
  });
});

describe('Ran# on the machine', () => {
  it('draws a new number each time and keeps the seed in memory', async () => {
    const { INITIAL_STATE, press } = await import('../../src/machine/machine');
    const { seq } = await import('../golden/seq');
    const s1 = seq('SHIFT DOT =').reduce(press, { ...INITIAL_STATE, settings: { ...INITIAL_STATE.settings, inputOutput: 'MathI/DecimalO' } });
    const s2 = seq('=').reduce(press, s1);
    expect(s1.memory.seed).not.toBe(INITIAL_STATE.memory.seed);
    expect(s2.memory.seed).not.toBe(s1.memory.seed);
    expect(s1.memory.ans.times(1000).isInteger()).toBe(true);
  });
});
