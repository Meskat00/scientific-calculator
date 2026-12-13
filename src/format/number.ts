/**
 * Number formatting:
 * Norm 1/2, Fix 0–9, Sci 0–9, ENG and ←, engineer symbols, digit separator
 * and decimal mark. Input is a stored 15-digit value; the display shows at
 * most 10 significant digits. Output is plain text with the LCD's symbols:
 * "−" for minus and "×10" with a superscript exponent.
 */
import { D, DISPLAY_DIGITS, type Num } from '../engine/number';
import type { Settings } from '../machine/settings';
import { ENGINEER_SYMBOLS } from '../parser/tokens';

export type DisplaySettings = Pick<Settings, 'numberFormat' | 'engineerSymbol' | 'decimalMark' | 'digitSeparator'>;

const SUPERSCRIPT: Readonly<Record<string, string>> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻',
};
const TEN_TO_THE_10 = new D('1e10');
const NORM_LOW = { 1: new D('1e-2'), 2: new D('1e-9') } as const;

/** Symbol for each multiple-of-3 exponent that has one (f to E). */
const SYMBOL_BY_EXPONENT: ReadonlyMap<number, string> = new Map(
  Object.values(ENGINEER_SYMBOLS).map((s) => [s.exponent, s.symbol]),
);

/** Apply the minus sign, decimal mark and digit separator to "-1234.5"-style text. */
function finish(plain: string, f: DisplaySettings): string {
  const negative = plain.startsWith('-');
  const [whole = '', fraction] = (negative ? plain.slice(1) : plain).split('.');
  const comma = f.decimalMark === 'Comma';
  // With Comma as the decimal mark, digits are grouped with a dot.
  const grouped = f.digitSeparator ? whole.replace(/\B(?=(\d{3})+$)/g, comma ? '.' : ',') : whole;
  return `${negative ? '−' : ''}${grouped}${fraction === undefined ? '' : (comma ? ',' : '.') + fraction}`;
}

const superscript = (n: number): string => [...String(n)].map((c) => SUPERSCRIPT[c] ?? c).join('');
const expForm = (mantissa: string, exponent: number, f: DisplaySettings): string =>
  `${finish(mantissa, f)}×10${superscript(exponent)}`;

/** Split decimal.js exponential text ("1.23e+5") into mantissa and exponent. */
function splitExp(s: string): { mantissa: string; exponent: number } {
  const [mantissa = '0', e = '0'] = s.split('e');
  return { mantissa, exponent: Number.parseInt(e, 10) };
}

/** Number of digits before the decimal point (1 for values below 1). */
const integerDigits = (x: Num): number => (x.abs().lt(1) ? 1 : x.abs().trunc().toFixed().length);
const digitCount = (s: string): number => s.replace(/\D/g, '').length;
/** Largest multiple of 3 that is ≤ e. Integer arithmetic only. */
const floor3 = (e: number): number => e - (((e % 3) + 3) % 3);
/** Integer min/max for digit counts (Math.* is banned in maths code). */
const imin = (a: number, b: number): number => (a < b ? a : b);
const imax = (a: number, b: number): number => (a > b ? a : b);

function formatNorm(x: Num, mode: 1 | 2, f: DisplaySettings): string {
  if (x.isZero()) return '0';
  const r = x.toSignificantDigits(DISPLAY_DIGITS);
  const a = r.abs();
  if (a.gte(TEN_TO_THE_10) || a.lt(NORM_LOW[mode])) {
    const { mantissa, exponent } = splitExp(r.toExponential());
    return expForm(mantissa, exponent, f);
  }
  return finish(r.toFixed(), f);
}

/** Fix: n decimals, at most 10 digits in all; ×10ⁿ from 10¹⁰ up. */
function formatFix(x: Num, n: number, f: DisplaySettings): string {
  const fixedOrExp = (dp: number): string | null => {
    const r = x.toDecimalPlaces(dp);
    if (r.abs().gte(TEN_TO_THE_10)) {
      const { mantissa, exponent } = splitExp(x.toExponential(n));
      return expForm(mantissa, exponent, f);
    }
    return null;
  };
  let dp = n;
  for (let pass = 0; pass < 2; pass++) {
    const exp = fixedOrExp(dp);
    if (exp !== null) return exp;
    const k = integerDigits(x.toDecimalPlaces(dp));
    const capped = imin(n, imax(0, DISPLAY_DIGITS - k));
    if (capped === dp) break;
    dp = capped;
  }
  return finish(x.toDecimalPlaces(dp).toFixed(dp), f);
}

function formatSci(x: Num, n: number, f: DisplaySettings): string {
  const digits = n === 0 ? DISPLAY_DIGITS : n;
  const { mantissa, exponent } = splitExp(x.toExponential(digits - 1));
  return expForm(mantissa, exponent, f);
}

/** The value rounded to the digits the current format shows (for ENG and symbols). */
function shownValue(x: Num, f: DisplaySettings): Num {
  const nf = f.numberFormat;
  const digits = nf.kind === 'Sci' && nf.digits !== 0 ? nf.digits : DISPLAY_DIGITS;
  return x.toSignificantDigits(digits);
}

/** A mantissa as plain text in the current format's digits. */
function mantissaText(m: Num, f: DisplaySettings): string {
  const nf = f.numberFormat;
  if (nf.kind === 'Sci') {
    const digits = nf.digits === 0 ? DISPLAY_DIGITS : nf.digits;
    if (m.isZero()) return m.toFixed(0);
    return m.toFixed(imax(0, digits - 1 - m.e));
  }
  if (nf.kind === 'Fix') return m.toFixed(imin(nf.digits, imax(0, DISPLAY_DIGITS - integerDigits(m))));
  return m.toSignificantDigits(DISPLAY_DIGITS).toFixed();
}

/** Mantissa text for a value shown with a given power of ten. */
function engMantissa(x: Num, exponent: number, f: DisplaySettings): string {
  const r = shownValue(x, f);
  return mantissaText(r.div(new D(10).pow(exponent)), f);
}

/** Exponent of the engineering form at `step` (0: mantissa from 1 to below 1000). */
function engExponent(x: Num, step: number, f: DisplaySettings): number {
  const r = shownValue(x, f);
  return (r.isZero() ? 0 : floor3(r.e)) + 3 * step;
}

/** The value in engineering notation, shifted `step` times by 3 (ENG +1, ← −1). */
export function formatEng(x: Num, step: number, f: DisplaySettings): string {
  if (x.isZero()) return `0×10${superscript(0)}`;
  const exponent = engExponent(x, step, f);
  return expForm(engMantissa(x, exponent, f), exponent, f);
}

/**
 * The ENG step after one more press. From a normal display ENG gives step 0
 * and ← step −1; a shift that would need more than 10 mantissa digits does
 * nothing.
 */
export function nextEngStep(x: Num, current: number | null, dir: 1 | -1, f: DisplaySettings): number {
  const target = current === null ? (dir > 0 ? 0 : -1) : current + dir;
  if (x.isZero()) return target;
  const fits = digitCount(engMantissa(x, engExponent(x, target, f), f)) <= DISPLAY_DIGITS;
  return fits ? target : (current ?? 0);
}

/** Format a stored value for the result line. */
export function formatNumber(x: Num, f: DisplaySettings): string {
  if (f.engineerSymbol && !x.isZero()) {
    const exponent = floor3(shownValue(x, f).e);
    const symbol = SYMBOL_BY_EXPONENT.get(exponent);
    if (exponent !== 0 && symbol !== undefined) return `${finish(engMantissa(x, exponent, f), f)}${symbol}`;
  }
  const nf = f.numberFormat;
  if (nf.kind === 'Fix') return formatFix(x, nf.digits, f);
  if (nf.kind === 'Sci') return formatSci(x, nf.digits, f);
  return formatNorm(x, nf.mode, f);
}
