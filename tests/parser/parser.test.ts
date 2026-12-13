/**
 * Parser and evaluator: standard operator priority, implied multiplication,
 * number entry, automatic closing brackets, Syntax ERROR and Math ERROR with
 * their positions. Written before src/parser and src/engine/evaluate.ts.
 *
 * Expressions are written with fromText(), the same tokenizer the milestone-2
 * review panel uses: ~ is (−), E is ×10ˣ, ⌟ is the LineI fraction bar.
 */
import { describe, expect, it } from 'vitest';
import { CalcError, NotYetError } from '../../src/engine/errors';
import { calculate } from '../../src/engine/evaluate';
import { D } from '../../src/engine/number';
import { parse } from '../../src/parser/parser';
import { fromText } from '../../src/parser/text';

const calc = (s: string, vars: Record<string, string> = {}) => {
  const env = { vars: Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, new D(v)])) };
  return calculate(fromText(s), env)?.toString();
};
const err = (s: string): { kind: string; pos: number | null } => {
  try {
    calc(s);
  } catch (e) {
    if (e instanceof CalcError) return { kind: e.kind, pos: e.pos };
    throw e;
  }
  throw new Error(`expected an error for ${s}`);
};

describe('text tokenizer', () => {
  it('turns text into key-function ids', () => {
    expect(fromText('12.5+~3')).toEqual(['digit.1', 'digit.2', 'dot', 'digit.5', 'add', 'neg', 'digit.3']);
    expect(fromText('sin(30)')).toEqual(['sin', 'digit.3', 'digit.0', 'rparen']);
    expect(fromText('2πAx')).toEqual(['digit.2', 'pi', 'var.A', 'var.x']);
    expect(fromText('1E5×2÷3−4')).toEqual(['digit.1', 'exp10', 'digit.5', 'mul', 'digit.2', 'div', 'digit.3', 'sub', 'digit.4']);
    expect(fromText('2²3³4⁻¹')).toEqual(['digit.2', 'square', 'digit.3', 'cube', 'digit.4', 'inverse']);
    expect(fromText('Ans 1⌟2 10nPr3')).toEqual(['ans', 'digit.1', 'frac', 'digit.2', 'digit.1', 'digit.0', 'npr', 'digit.3']);
    expect(() => fromText('2$3')).toThrow();
  });
});

describe('arithmetic and priority', () => {
  it('does the four operations', () => {
    expect(calc('2+3')).toBe('5');
    expect(calc('7−10')).toBe('-3');
    expect(calc('6×7')).toBe('42');
    expect(calc('1÷8')).toBe('0.125');
  });

  it('does × and ÷ before + and −', () => {
    expect(calc('2+3×4')).toBe('14');
    expect(calc('2×3+4')).toBe('10');
    expect(calc('10−6÷2')).toBe('7');
  });

  it('runs equal priorities left to right', () => {
    expect(calc('10−2−3')).toBe('5');
    expect(calc('12÷3÷2')).toBe('2');
    expect(calc('2÷4×8')).toBe('4');
  });

  it('does brackets first', () => {
    expect(calc('(2+3)×4')).toBe('20');
    expect(calc('2×(3+(4−1))')).toBe('12');
  });

  it('binds implied multiplication tighter than × and ÷', () => {
    expect(calc('1÷2π')).toBe('0.159154943091895');
    expect(calc('6÷2(1+2)')).toBe('1');
    expect(calc('2(3+4)')).toBe('14');
    expect(calc('(2+3)(4−1)')).toBe('15');
    expect(calc('(2)3')).toBe('6');
    expect(calc('2π')).toBe('6.2831853071796');
    expect(calc('AB', { A: '3', B: '4' })).toBe('12');
    expect(calc('2A+1', { A: '5' })).toBe('11');
  });

  it('applies postfix functions before the negative sign', () => {
    expect(calc('~2²')).toBe('-4');
    expect(calc('(~2)²')).toBe('4');
    expect(calc('~2⁻¹')).toBe('-0.5');
    expect(calc('2³')).toBe('8');
    expect(calc('3²²')).toBe('81');
  });

  it('treats − and + in operand position as a sign', () => {
    expect(calc('−3')).toBe('-3');
    expect(calc('+5')).toBe('5');
    expect(calc('2×−3')).toBe('-6');
    expect(calc('~~3')).toBe('3');
    expect(calc('2−~3')).toBe('5');
  });

  it('reads (−) after an operand as a new factor', () => {
    expect(calc('2~3')).toBe('-6');
  });

  it('binds fractions tighter than the sign and implied multiplication', () => {
    expect(calc('1⌟4')).toBe('0.25');
    expect(calc('2⌟1⌟2')).toBe('2.5');
    expect(calc('~1⌟2')).toBe('-0.5');
    expect(calc('1⌟2π')).toBe('1.5707963267949');
    expect(calc('3²⌟2')).toBe('4.5');
  });

  it('reads Ans and variables, which are 0 until set', () => {
    expect(calc('A+1')).toBe('1');
    expect(calculate(fromText('Ans×2'), { vars: {}, ans: new D('21') })?.toString()).toBe('42');
  });

  it('closes missing brackets at the end', () => {
    expect(calc('(2+3')).toBe('5');
    expect(calc('2×(3+(4')).toBe('14');
  });

  it('returns null for empty input', () => {
    expect(calculate([])).toBeNull();
  });
});

describe('number entry', () => {
  it('reads decimals and ×10ˣ', () => {
    expect(calc('1.5E3')).toBe('1500');
    expect(calc('.5')).toBe('0.5');
    expect(calc('5.')).toBe('5');
    expect(calc('1E~5')).toBe('0.00001');
    expect(calc('1E−5')).toBe('0.00001');
    expect(calc('2.5E+2')).toBe('250');
  });

  it('reads ×10ˣ with no mantissa as 1×10ˣ', () => {
    expect(calc('E3')).toBe('1000');
    expect(calc('2E3')).toBe('2000');
  });

  it('rounds a typed number to 15 digits', () => {
    expect(calc('1234567890123456789')).toBe('1234567890123460000');
  });

  it('gives Math ERROR for a typed number out of range', () => {
    expect(err('1E100')).toEqual({ kind: 'Math', pos: 0 });
    expect(calc('9.99999999999999E99')).toBe('9.99999999999999e+99');
    expect(calc('1E~100')).toBe('0');
  });
});

describe('Syntax ERROR', () => {
  it('reports the position of the bad token', () => {
    expect(err('2+×3')).toEqual({ kind: 'Syntax', pos: 2 });
    expect(err('×3')).toEqual({ kind: 'Syntax', pos: 0 });
    expect(err('2+3)')).toEqual({ kind: 'Syntax', pos: 3 });
    expect(err('()')).toEqual({ kind: 'Syntax', pos: 1 });
    expect(err('1.2.3')).toEqual({ kind: 'Syntax', pos: 3 });
    expect(err('2,3')).toEqual({ kind: 'Syntax', pos: 1 });
    expect(err('1E')).toEqual({ kind: 'Syntax', pos: 2 });
    expect(err('1E2.5')).toEqual({ kind: 'Syntax', pos: 3 });
    expect(err('1E2E3')).toEqual({ kind: 'Syntax', pos: 3 });
    expect(err('1⌟2⌟3⌟4')).toEqual({ kind: 'Syntax', pos: 5 });
    expect(err('.')).toEqual({ kind: 'Syntax', pos: 0 });
    expect(err('²')).toEqual({ kind: 'Syntax', pos: 0 });
  });

  it('reports a missing operand at the end of the input', () => {
    expect(err('2+')).toEqual({ kind: 'Syntax', pos: 2 });
    expect(err('(')).toEqual({ kind: 'Syntax', pos: 1 });
  });

  it('checks the argument count of functions with commas', () => {
    expect(err('Pol(1)')).toEqual({ kind: 'Syntax', pos: 2 });
    expect(err('sin(1,2)')).toEqual({ kind: 'Syntax', pos: 2 });
  });
});

describe('Math ERROR', () => {
  it('reports the operation that failed', () => {
    expect(err('1÷0')).toEqual({ kind: 'Math', pos: 1 });
    expect(err('1+1÷0')).toEqual({ kind: 'Math', pos: 3 });
    expect(err('0⁻¹')).toEqual({ kind: 'Math', pos: 1 });
    expect(err('1⌟0')).toEqual({ kind: 'Math', pos: 1 });
    expect(err('(1E50)²')).toEqual({ kind: 'Math', pos: 6 });
    expect(err('9E99+9E99')).toEqual({ kind: 'Math', pos: 4 });
  });

  it('gives an intermediate overflow even when the end result would fit', () => {
    expect(err('1E60×1E60÷1E30')).toEqual({ kind: 'Math', pos: 4 });
  });
});

describe('functions from later milestones', () => {
  it('parse now and say which milestone evaluates them', () => {
    expect(parse(fromText('sin(30)+Pol(1,2)+10nCr3+2^(3)+Rnd(1)'))).not.toBeNull();
    try {
      calculate(['imag']);
      throw new Error('expected NotYetError');
    } catch (e) {
      expect(e).toBeInstanceOf(NotYetError);
      expect((e as NotYetError).milestone).toBe(8);
    }
  });
});
