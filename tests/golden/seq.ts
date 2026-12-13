/**
 * Turn a readable key script into key ids. Tokens are separated by spaces.
 * A run of digits expands to one key per digit; symbols and key ids map to keys.
 */
import { KEYS, type KeyId } from '../../src/keys/keys';

const ALIASES: Readonly<Record<string, KeyId>> = {
  '+': 'ADD', '-': 'SUB', '−': 'SUB', '*': 'MUL', '×': 'MUL', '/': 'DIV', '÷': 'DIV',
  '(': 'LPAREN', ')': 'RPAREN', '=': 'EQ', '.': 'DOT',
};
const IDS: ReadonlySet<string> = new Set(KEYS.map((k) => k.id));
const DIGIT: Readonly<Record<string, KeyId>> = {
  '0': 'D0', '1': 'D1', '2': 'D2', '3': 'D3', '4': 'D4', '5': 'D5', '6': 'D6', '7': 'D7', '8': 'D8', '9': 'D9',
};

export function seq(script: string): KeyId[] {
  const out: KeyId[] = [];
  for (const tok of script.trim().split(/\s+/).filter(Boolean)) {
    if (/^\d+$/.test(tok)) {
      for (const d of tok) out.push(DIGIT[d] as KeyId);
    } else if (ALIASES[tok]) {
      out.push(ALIASES[tok]);
    } else if (IDS.has(tok)) {
      out.push(tok as KeyId);
    } else {
      throw new Error(`Unknown key token "${tok}"`);
    }
  }
  return out;
}
