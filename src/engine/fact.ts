/**
 * FACT: prime factors of a positive whole
 * number of up to 10 digits, as 2×3×13². Trial division stops below 1009, so
 * a prime factor of 1,018,081 (1009²) or more, or a product of two or more
 * factors of four digits or more, stays in brackets unfactored.
 */
import { CalcError } from './errors';
import type { Num } from './number';

const SUP: Readonly<Record<string, string>> = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const sup = (n: number): string => [...String(n)].map((d) => SUP[d] ?? d).join('');

/** Largest trial divisor + 1: factors at or above this stay unfactored. */
export const TRIAL_LIMIT = 1009n;

export function factorText(x: Num, pos: number | null = null): string {
  if (!x.isInteger() || x.lte(0) || x.gte('1e10')) throw new CalcError('Math', pos);
  let n = BigInt(x.toFixed(0));
  if (n === 1n) return '1';
  const parts: string[] = [];
  for (let p = 2n; p < TRIAL_LIMIT && p * p <= n; p += p === 2n ? 1n : 2n) {
    let k = 0;
    while (n % p === 0n) {
      n /= p;
      k++;
    }
    if (k) parts.push(k === 1 ? `${p}` : `${p}${sup(k)}`);
  }
  if (n > 1n) parts.push(n < TRIAL_LIMIT * TRIAL_LIMIT ? `${n}` : `(${n})`);
  return parts.join('×');
}
