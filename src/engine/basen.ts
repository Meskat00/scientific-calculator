/**
 * The Base-N app's numbers: 32-bit two's
 * complement integers typed and shown in decimal, hexadecimal, binary or
 * octal, with the prefixes d h b o and the logic operations.
 */
import type { Node } from '../parser/parser';
import { CalcError } from './errors';
import type { Env } from './evaluate';
import type { Num } from './number';

export type Base = 'DEC' | 'HEX' | 'BIN' | 'OCT';
export const RADIX: Readonly<Record<Base, number>> = { DEC: 10, HEX: 16, BIN: 2, OCT: 8 };
/** Prefix token → base: d, h, b, o (OPTN). */
export const PREFIX_BASE: Readonly<Record<string, Base>> = { 'pfx.d': 'DEC', 'pfx.h': 'HEX', 'pfx.b': 'BIN', 'pfx.o': 'OCT' };

const MIN = -(2n ** 31n);
const MAX = 2n ** 31n - 1n;
const MASK = 2n ** 32n - 1n;

const isLiteralDigit = (t: string | undefined): boolean => t !== undefined && (/^digit\.\d$/.test(t) || /^hex\.[A-F]$/.test(t));
const digitChar = (t: string): string => t.slice(t.indexOf('.') + 1);

/**
 * Join each typed number (an optional prefix and its digits) into one token
 * "lit.<radix>.<digits>", which the parser reads as an operand. `source[i]`
 * is the input index of the new token list's token i.
 */
export function joinLiterals(tokens: readonly string[], base: Base): { tokens: string[]; source: number[] } {
  const out: string[] = [];
  const source: number[] = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i] as string;
    const start = i;
    const prefixed = PREFIX_BASE[t];
    if (prefixed && isLiteralDigit(tokens[i + 1])) i++;
    if (isLiteralDigit(tokens[i])) {
      let digits = '';
      while (isLiteralDigit(tokens[i])) digits += digitChar(tokens[i++] as string);
      out.push(`lit.${RADIX[prefixed ?? base]}.${digits}`);
      source.push(start);
      continue;
    }
    out.push(t);
    source.push(i++);
  }
  return { tokens: out, source };
}

/** A 32-bit pattern as a signed value. */
const signed = (v: bigint): bigint => (v > MAX ? v - 2n ** 32n : v);

function checked(v: bigint, pos: number): bigint {
  if (v < MIN || v > MAX) throw new CalcError('Math', pos);
  return v;
}

/** A typed number in its base: DEC up to 2147483647, others up to 32 bits (the top bit is the sign). */
function literalValue(id: string, pos: number): bigint {
  const [, r, digits = ''] = id.split('.');
  const radix = Number(r);
  let v = 0n;
  for (const ch of digits) {
    const d = parseInt(ch, 16);
    if (d >= radix) throw new CalcError('Syntax', pos);
    v = v * BigInt(radix) + BigInt(d);
    if (v > MASK) throw new CalcError('Math', pos);
  }
  if (radix === 10) return checked(v, pos);
  return signed(v);
}

/** A variable or Ans in Base-N: its whole-number part, which must fit 32 bits. */
function fromNum(x: Num, pos: number): bigint {
  return checked(BigInt(x.trunc().toFixed(0)), pos);
}

const bits = (v: bigint): bigint => v & MASK;

/** Evaluate a parse tree (literals joined) to a 32-bit integer. */
export function evaluateBaseN(node: Node, env: Env = {}): bigint {
  const ev = (n: Node): bigint => evaluateBaseN(n, env);
  switch (node.t) {
    case 'atom': {
      if (node.id.startsWith('lit.')) return literalValue(node.id, node.pos);
      if (node.id === 'ans') return env.ans ? fromNum(env.ans, node.pos) : 0n;
      if (node.id === 'preans') return env.preans ? fromNum(env.preans, node.pos) : 0n;
      if (node.id.startsWith('var.')) {
        const v = env.vars?.[node.id.slice(4)];
        return v ? fromNum(v, node.pos) : 0n;
      }
      throw new CalcError('Syntax', node.pos);
    }
    case 'neg':
      return checked(-ev(node.arg), node.pos);
    case 'bin': {
      const a = ev(node.left);
      const b = ev(node.right);
      switch (node.op) {
        case 'add': return checked(a + b, node.pos);
        case 'sub': return checked(a - b, node.pos);
        case 'mul':
        case 'implied': return checked(a * b, node.pos);
        case 'div':
          if (b === 0n) throw new CalcError('Math', node.pos);
          return checked(a / b, node.pos); // BigInt division truncates toward zero
        case 'and': return signed(bits(a) & bits(b));
        case 'or': return signed(bits(a) | bits(b));
        case 'xor': return signed(bits(a) ^ bits(b));
        case 'xnor': return signed(bits(~(bits(a) ^ bits(b))));
      }
      throw new CalcError('Syntax', node.pos);
    }
    case 'call': {
      const x = ev(node.args[0] as Node);
      if (node.fn === 'not') return signed(bits(~x));
      if (node.fn === 'bnneg') return signed(bits(-x));
      throw new CalcError('Syntax', node.pos);
    }
    default:
      // Decimal points, fractions and functions have no place in Base-N.
      throw new CalcError('Syntax', node.pos);
  }
}

/** Digits shown for each base: HEX 8, BIN 32, OCT 11 (two's complement); DEC signed. */
const WIDTH: Readonly<Record<Base, number>> = { DEC: 0, HEX: 8, BIN: 32, OCT: 11 };

export function baseText(v: bigint, base: Base): string {
  if (base === 'DEC') return v < 0n ? `−${(-v).toString()}` : v.toString();
  return bits(v).toString(RADIX[base]).toUpperCase().padStart(WIDTH[base], '0');
}

/** Can a value be typed or shown as a number in this base's digit set? */
export const digitAllowed = (digit: string, base: Base): boolean => parseInt(digit, 16) < RADIX[base];
