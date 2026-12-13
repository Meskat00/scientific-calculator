/**
 * Sexagesimal display, d°m′s″. The
 * seconds keep as many decimals as fit the 10-digit display, without
 * trailing zeros. Values outside 0°0′0″ ≤ |x| ≤ 9999999°59′59″ have
 * no sexagesimal form.
 */
import Decimal from 'decimal.js';
import { D, DISPLAY_DIGITS, type Num } from '../engine/number';

const MAX = new D('9999999').plus(new D(59).div(60)).plus(new D(59).div(3600));

export const dmsShowable = (x: Num): boolean => x.abs().lte(MAX);

export function formatDms(x: Num): string | null {
  if (!dmsShowable(x)) return null;
  const sign = x.isNegative() && !x.isZero() ? '−' : '';
  const a = x.abs();
  let d = a.trunc();
  const minutes = a.minus(d).times(60);
  let m = minutes.trunc();
  let s = minutes.minus(m).times(60);
  // Digits left for the seconds' decimals: 10 in all, less degrees, minutes (2) and whole seconds (2).
  const places = DISPLAY_DIGITS - d.toFixed(0).length - 4;
  s = s.toDecimalPlaces(places > 0 ? places : 0, Decimal.ROUND_HALF_UP);
  if (s.gte(60)) {
    s = s.minus(60);
    m = m.plus(1);
  }
  if (m.gte(60)) {
    m = m.minus(60);
    d = d.plus(1);
  }
  return `${sign}${d.toFixed(0)}°${m.toFixed(0)}′${s.toFixed()}″`;
}
