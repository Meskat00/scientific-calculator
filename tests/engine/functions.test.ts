/**
 * Calculate functions:
 * each function at its range edge, one step inside and one step outside.
 * Written before src/engine/functions.ts (ground rule 5).
 */
import { describe, expect, it } from 'vitest';
import { CalcError } from '../../src/engine/errors';
import { calculate, type Env } from '../../src/engine/evaluate';
import { D } from '../../src/engine/number';
import { formatNumber } from '../../src/format/number';
import { DEFAULT_SETTINGS, type AngleUnit } from '../../src/machine/settings';
import { fromText } from '../../src/parser/text';

const env = (angle: AngleUnit = 'Deg'): Env => ({ angle });
/** Result as the 10-digit display shows it (Norm 1). */
const show = (s: string, angle: AngleUnit = 'Deg'): string => {
  const v = calculate(fromText(s), env(angle));
  return v === null ? '' : formatNumber(v, DEFAULT_SETTINGS);
};
const kind = (s: string, angle: AngleUnit = 'Deg'): string => {
  try {
    show(s, angle);
  } catch (e) {
    if (e instanceof CalcError) return e.message;
    throw e;
  }
  return 'ok';
};

describe('trigonometry', () => {
  it('gives exact values at special angles in every unit', () => {
    expect(show('sin(30)')).toBe('0.5');
    expect(show('cos(60)')).toBe('0.5');
    expect(show('tan(45)')).toBe('1');
    expect(show('sin(180)')).toBe('0');
    expect(show('cos(90)')).toBe('0');
    expect(show('sin(−90)')).toBe('−1');
    expect(show('sin(π)', 'Rad')).toBe('0');
    expect(show('cos(π÷2)', 'Rad')).toBe('0');
    expect(show('sin(100)', 'Gra')).toBe('1');
    expect(show('sin(1)', 'Rad')).toBe('0.8414709848');
    expect(show('tan(1)', 'Rad')).toBe('1.557407725');
  });

  it('applies the documented input ranges', () => {
    expect(kind('sin(8999999999)')).toBe('ok');
    expect(kind('sin(9E9)')).toBe('Math ERROR');
    expect(kind('cos(157079632.6)', 'Rad')).toBe('ok');
    expect(kind('cos(157079632.7)', 'Rad')).toBe('Math ERROR');
    expect(kind('sin(9999999999)', 'Gra')).toBe('ok');
    expect(kind('sin(1E10)', 'Gra')).toBe('Math ERROR');
    expect(kind('tan(90)')).toBe('Math ERROR');
    expect(kind('tan(−270)')).toBe('Math ERROR');
    expect(kind('tan(89.99999999)')).toBe('ok');
    expect(kind('tan(π÷2)', 'Rad')).toBe('Math ERROR');
    expect(kind('tan(100)', 'Gra')).toBe('Math ERROR');
  });

  it('inverse functions return the current unit', () => {
    expect(show('asin(0.5)')).toBe('30');
    expect(show('acos(0.5)', 'Rad')).toBe('1.047197551');
    expect(show('atan(1)', 'Gra')).toBe('50');
    expect(show('acos(~1)')).toBe('180');
    expect(kind('asin(1)')).toBe('ok');
    expect(kind('asin(1.000000001)')).toBe('Math ERROR');
    expect(kind('acos(~1.000000001)')).toBe('Math ERROR');
    expect(show('atan(9.999999999E99)')).toBe('90');
  });
});

describe('hyperbolic functions', () => {
  it('evaluate and respect their ranges', () => {
    expect(show('sinh(1)')).toBe('1.175201194');
    expect(show('cosh(1)')).toBe('1.543080635');
    expect(show('tanh(1)')).toBe('0.761594156');
    expect(show('asinh(1)')).toBe('0.881373587');
    expect(show('acosh(2)')).toBe('1.316957897');
    expect(show('atanh(0.5)')).toBe('0.5493061443');
    expect(kind('sinh(230.2585092)')).toBe('ok');
    expect(kind('sinh(230.2585093)')).toBe('Math ERROR');
    expect(kind('cosh(~230.2585093)')).toBe('Math ERROR');
    expect(kind('acosh(1)')).toBe('ok');
    expect(kind('acosh(0.9999999999)')).toBe('Math ERROR');
    expect(kind('atanh(0.9999999999)')).toBe('ok');
    expect(kind('atanh(1)')).toBe('Math ERROR');
    expect(kind('asinh(4.999999999E99)')).toBe('ok');
    expect(kind('asinh(5E99)')).toBe('Math ERROR');
  });
});

describe('angle unit marks', () => {
  it('convert an input from another unit', () => {
    expect(show('(π÷2)[r]')).toBe('90');
    expect(show('180[°]', 'Rad')).toBe('3.141592654');
    expect(show('100[g]')).toBe('90');
    expect(show('90[°]', 'Gra')).toBe('100');
    expect(show('sin(30[°])', 'Rad')).toBe('0.5');
  });
});

describe('logarithms and powers', () => {
  it('log, ln and log(a,b)', () => {
    expect(show('log(1000)')).toBe('3');
    expect(show('ln(e)')).toBe('1');
    expect(show('log(2,16)')).toBe('4');
    expect(show('log(2)')).toBe('0.3010299957');
    expect(kind('log(0)')).toBe('Math ERROR');
    expect(kind('ln(~1)')).toBe('Math ERROR');
    expect(kind('log(1,5)')).toBe('Math ERROR');
    expect(kind('log(9.999999999E99)')).toBe('ok');
  });

  it('10^x and e^x', () => {
    expect(show('10^(3)')).toBe('1000');
    expect(show('e^(1)')).toBe('2.718281828');
    expect(kind('10^(99.99999999)')).toBe('ok');
    expect(kind('10^(100)')).toBe('Math ERROR');
    expect(show('10^(~9.999999999E99)')).toBe('0');
    expect(kind('e^(230.2585092)')).toBe('ok');
    expect(kind('e^(230.2585093)')).toBe('Math ERROR');
  });

  it('x^y follows the power rules', () => {
    expect(show('2^(10)')).toBe('1024');
    expect(show('2^(0.5)')).toBe('1.414213562');
    expect(show('(~8)^(1⌟3)')).toBe('−2');
    expect(show('(~8)^(2⌟3)')).toBe('4');
    expect(show('(~2)^(3)')).toBe('−8');
    expect(show('0^(2)')).toBe('0');
    expect(kind('0^(0)')).toBe('Math ERROR');
    expect(kind('0^(~1)')).toBe('Math ERROR');
    expect(kind('(~8)^(0.5)')).toBe('Math ERROR');
    expect(kind('10^(99.99999999)')).toBe('ok');
    expect(kind('10^(100)')).toBe('Math ERROR');
  });

  it('roots', () => {
    expect(show('√(2)')).toBe('1.414213562');
    expect(show('√(0)')).toBe('0');
    expect(kind('√(~1)')).toBe('Math ERROR');
    expect(show('∛(~27)')).toBe('−3');
    expect(show('3ˣ√(27)')).toBe('3');
    expect(show('3ˣ√(~27)')).toBe('−3');
    expect(show('(1⌟2)ˣ√(~3)')).toBe('9');
    expect(kind('2ˣ√(~4)')).toBe('Math ERROR');
    expect(kind('0ˣ√(4)')).toBe('Math ERROR');
    expect(show('2ˣ√(0)')).toBe('0');
  });
});

describe('factorial, nPr and nCr', () => {
  it('x! for integers 0 to 69', () => {
    expect(show('0!')).toBe('1');
    expect(show('5!')).toBe('120');
    expect(show('69!')).toBe('1.711224524×10⁹⁸');
    expect(kind('70!')).toBe('Math ERROR');
    expect(kind('(~1)!')).toBe('Math ERROR');
    expect(kind('3.5!')).toBe('Math ERROR');
  });

  it('nPr and nCr', () => {
    expect(show('10nPr3')).toBe('720');
    expect(show('10nCr3')).toBe('120');
    expect(show('5nCr0')).toBe('1');
    expect(show('5nCr5')).toBe('1');
    expect(show('9999999999nCr1')).toBe('9999999999');
    expect(kind('1E10nCr1')).toBe('Math ERROR');
    expect(kind('3nPr4')).toBe('Math ERROR');
    expect(kind('5nCr1.5')).toBe('Math ERROR');
    expect(kind('5nPr~1')).toBe('Math ERROR');
    expect(kind('1000nCr500')).toBe('Math ERROR');
    expect(kind('9999999999nPr10')).toBe('ok');
    expect(kind('9999999999nPr11')).toBe('Math ERROR');
  });

  it('binds at priority 8, looser than implied multiplication', () => {
    expect(show('2×3nPr2')).toBe('12');
    expect(show('10nCr3+1')).toBe('121');
  });
});

describe('Abs, Ans, PreAns and variables', () => {
  it('evaluates', () => {
    expect(show('Abs(~5)')).toBe('5');
    const e: Env = { ans: new D(3), preans: new D(2), vars: { A: new D(4) } };
    expect(calculate(fromText('Ans+PreAns×A'), e)?.toString()).toBe('11');
  });
});

describe('Stack ERROR', () => {
  it('limits bracket nesting to 24 levels', () => {
    expect(kind('('.repeat(24) + '1')).toBe('ok');
    expect(kind('('.repeat(25) + '1')).toBe('Stack ERROR');
    expect(kind('sin('.repeat(25) + '1')).toBe('Stack ERROR');
  });
});

describe('Pol and Rec', () => {
  it('only stand alone as a whole statement', () => {
    expect(kind('1+Pol(1,1)')).toBe('Syntax ERROR');
  });
});
