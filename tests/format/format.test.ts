/**
 * Number formatter: Norm 1/2, Fix, Sci, ENG and ←, engineer symbols, digit
 * separator and decimal mark. Written before src/format/number.ts.
 */
import { describe, expect, it } from 'vitest';
import { div, D, mul, PI } from '../../src/engine/number';
import { formatEng, formatNumber, nextEngStep, type DisplaySettings } from '../../src/format/number';
import { DEFAULT_SETTINGS, type NumberFormat } from '../../src/machine/settings';

const base: DisplaySettings = DEFAULT_SETTINGS;
const n = (s: string) => new D(s);
const fmt = (x: string | InstanceType<typeof D>, nf?: NumberFormat, more: Partial<DisplaySettings> = {}) =>
  formatNumber(typeof x === 'string' ? n(x) : x, { ...base, ...(nf ? { numberFormat: nf } : {}), ...more });
const norm2: NumberFormat = { kind: 'Norm', mode: 2 };
const fix = (digits: number): NumberFormat => ({ kind: 'Fix', digits });
const sci = (digits: number): NumberFormat => ({ kind: 'Sci', digits });

describe('Norm 1 (default)', () => {
  it('shows up to 10 significant digits, without trailing zeros', () => {
    expect(fmt(div(n('1'), n('7')))).toBe('0.1428571429');
    expect(fmt(div(n('1'), n('70')))).toBe('0.01428571429');
    expect(fmt(div(n('2'), n('3')))).toBe('0.6666666667');
    expect(fmt('2.5')).toBe('2.5');
    expect(fmt('0')).toBe('0');
    expect(fmt('-5')).toBe('−5');
  });

  it('shows 1÷3×3 as 1', () => {
    expect(fmt(mul(div(n('1'), n('3')), n('3')))).toBe('1');
  });

  it('shows 1÷2π as 0.1591549431 (golden case)', () => {
    expect(fmt(div(n('1'), mul(n('2'), PI)))).toBe('0.1591549431');
  });

  it('switches to ×10ⁿ below 10⁻² and at 10¹⁰ and above', () => {
    expect(fmt('0.005')).toBe('5×10⁻³'); // golden: 1÷200
    expect(fmt('0.01')).toBe('0.01');
    expect(fmt('0.00999')).toBe('9.99×10⁻³');
    expect(fmt('-0.005')).toBe('−5×10⁻³');
    expect(fmt('9999999999')).toBe('9999999999');
    expect(fmt('12345678900')).toBe('1.23456789×10¹⁰'); // golden: 123456789×100
    expect(fmt('1e99')).toBe('1×10⁹⁹');
    expect(fmt('1e-99')).toBe('1×10⁻⁹⁹');
  });

  it('decides the form after rounding to 10 digits', () => {
    expect(fmt('9999999999.6')).toBe('1×10¹⁰');
    expect(fmt('0.009999999999996')).toBe('0.01');
  });
});

describe('Norm 2', () => {
  it('switches to ×10ⁿ only below 10⁻⁹', () => {
    expect(fmt('0.005', norm2)).toBe('0.005'); // golden: 1÷200
    expect(fmt('1e-9', norm2)).toBe('0.000000001');
    expect(fmt('9e-10', norm2)).toBe('9×10⁻¹⁰');
    expect(fmt('12345678900', norm2)).toBe('1.23456789×10¹⁰');
  });
});

describe('Fix', () => {
  it('rounds to n decimal places', () => {
    expect(fmt(div(n('200'), n('7')), fix(3))).toBe('28.571'); // golden
    expect(fmt('399.994', fix(3))).toBe('399.994');
    expect(fmt('2.5', fix(0))).toBe('3');
    expect(fmt('1', fix(2))).toBe('1.00');
    expect(fmt(div(n('1'), n('3')), fix(9))).toBe('0.333333333');
    expect(fmt('0.0001', fix(3))).toBe('0.000');
  });

  it('shows at most 10 digits, dropping decimals first', () => {
    expect(fmt('123.456', fix(9))).toBe('123.4560000');
    expect(fmt('99999.999999', fix(9))).toBe('100000.0000');
  });

  it('uses ×10ⁿ with n decimals at 10¹⁰ and above', () => {
    expect(fmt('1e15', fix(3))).toBe('1.000×10¹⁵');
    expect(fmt('9999999999.9', fix(0))).toBe('1×10¹⁰');
  });
});

describe('Sci', () => {
  it('shows n significant digits, keeping trailing zeros', () => {
    expect(fmt(div(n('1'), n('3')), sci(3))).toBe('3.33×10⁻¹'); // golden
    expect(fmt('1', sci(3))).toBe('1.00×10⁰');
    expect(fmt('999', sci(2))).toBe('1.0×10³');
    expect(fmt(div(n('1'), n('3')), sci(1))).toBe('3×10⁻¹');
    expect(fmt('-1234', sci(4))).toBe('−1.234×10³');
  });

  it('treats Sci 0 as 10 digits', () => {
    expect(fmt(div(n('1'), n('3')), sci(0))).toBe('3.333333333×10⁻¹');
  });

  it('shows 0 with its digits', () => {
    expect(fmt('0', sci(3))).toBe('0.00×10⁰');
  });
});

describe('ENG and ←', () => {
  const eng = (x: string, step: number, nf?: NumberFormat) =>
    formatEng(n(x), step, { ...base, ...(nf ? { numberFormat: nf } : {}) });

  it('shows the engineering form and shifts it by 3', () => {
    expect(eng('1234', 0)).toBe('1.234×10³'); // golden: 1234 ENG
    expect(eng('1234', -1)).toBe('1234×10⁰'); // golden: then ←
    expect(eng('1234', -2)).toBe('1234000×10⁻³');
    expect(eng('1234', 1)).toBe('0.001234×10⁶');
    expect(eng('0.5', 0)).toBe('500×10⁻³');
    expect(eng('-0.5', 0)).toBe('−500×10⁻³');
    expect(eng('0', 0)).toBe('0×10⁰');
  });

  it('keeps Sci digits on the mantissa', () => {
    expect(eng('1234', 0, sci(3))).toBe('1.23×10³');
  });

  it('starts at step 0 for ENG and step −1 for ←', () => {
    const f = base;
    expect(nextEngStep(n('1234'), null, 1, f)).toBe(0);
    expect(nextEngStep(n('1234'), null, -1, f)).toBe(-1);
    expect(nextEngStep(n('1234'), 0, -1, f)).toBe(-1);
    expect(nextEngStep(n('1234'), -1, -1, f)).toBe(-2);
  });

  it('stops shifting once the mantissa would need more than 10 digits', () => {
    const f = base;
    expect(eng('1234', -3)).toBe('1234000000×10⁻⁶');
    expect(nextEngStep(n('1234'), -3, -1, f)).toBe(-3);
    expect(eng('1234', 2)).toBe('0.000001234×10⁹');
    expect(nextEngStep(n('1234'), 2, 1, f)).toBe(2);
  });
});

describe('Engineer Symbol On', () => {
  const on = { engineerSymbol: true };
  it('shows results with a metric symbol', () => {
    expect(fmt('1024000', undefined, on)).toBe('1.024M'); // golden: 999k + 25k
    expect(fmt('0.9', undefined, on)).toBe('900m');
    expect(fmt('0.000002', undefined, on)).toBe('2μ');
    expect(fmt('1.5e18', undefined, on)).toBe('1.5E');
    expect(fmt('2e-15', undefined, on)).toBe('2f');
    expect(fmt('-3000', undefined, on)).toBe('−3k');
  });

  it('shows no symbol between 1 and 1000, for 0, or outside f to E', () => {
    expect(fmt('5', undefined, on)).toBe('5');
    expect(fmt('999.5', undefined, on)).toBe('999.5');
    expect(fmt('0', undefined, on)).toBe('0');
    expect(fmt('1e21', undefined, on)).toBe('1×10²¹');
    expect(fmt('1e-16', undefined, on)).toBe('1×10⁻¹⁶');
  });
});

describe('digit separator and decimal mark', () => {
  it('groups the integer part in threes', () => {
    expect(fmt('1234567', undefined, { digitSeparator: true })).toBe('1,234,567'); // golden
    expect(fmt('1234.5678', undefined, { digitSeparator: true })).toBe('1,234.5678');
    expect(fmt('-123456', undefined, { digitSeparator: true })).toBe('−123,456');
    expect(fmt('999', undefined, { digitSeparator: true })).toBe('999');
    expect(fmt('12345678900', undefined, { digitSeparator: true })).toBe('1.23456789×10¹⁰');
    expect(fmt('1234.5', fix(2), { digitSeparator: true })).toBe('1,234.50');
  });

  it('uses a comma for the decimal mark, and then a dot to group', () => {
    expect(fmt('0.5', undefined, { decimalMark: 'Comma' })).toBe('0,5');
    expect(fmt('0.005', undefined, { decimalMark: 'Comma' })).toBe('5×10⁻³');
    expect(fmt('1.5e-5', undefined, { decimalMark: 'Comma' })).toBe('1,5×10⁻⁵');
    expect(fmt('1234567.5', undefined, { decimalMark: 'Comma', digitSeparator: true })).toBe('1.234.567,5');
  });
});
