/**
 * One calculation as display text: the formatted result, or the error title.
 * The milestone-2 review panel and the core golden tests use it; milestone 3
 * replaces it with the Calculate app's result screen.
 */
import { CalcError, NotYetError } from './errors';
import { calculate, type Env } from './evaluate';
import { formatNumber, type DisplaySettings } from '../format/number';

export function resultText(tokens: readonly string[], display: DisplaySettings, env: Env = {}): string {
  try {
    const value = calculate(tokens, env);
    return value === null ? '' : formatNumber(value, display);
  } catch (e) {
    if (e instanceof CalcError || e instanceof NotYetError) return e.message;
    throw e;
  }
}
