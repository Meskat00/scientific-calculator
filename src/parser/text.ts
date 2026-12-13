/**
 * Typed text → input tokens, for tests and the milestone-2 review panel.
 * The calculator itself gets tokens from key presses (milestone 3).
 *   digits . + − × ÷ ( ) , as usual (also - * /)
 *   ~ or (−)  the negative-sign key       E  ×10ˣ
 *   ⌟ or _    the LineI fraction bar      ^  power, opening its bracket
 *   ² ³ ⁻¹ ! %                            π or pi, e
 *   A B C D F M x y  variables            Ans, PreAns
 *   [k] [M] [m] [u] …  engineer symbols   sin( cos( log( √( Pol( nPr nCr …
 */
import { ENGINEER_SYMBOLS } from './tokens';

/** Words, matched longest first. A trailing "(" belongs to the word. */
const WORDS: ReadonlyArray<readonly [string, string]> = ([
  ['asinh(', 'asinh'], ['acosh(', 'acosh'], ['atanh(', 'atanh'],
  ['sinh(', 'sinh'], ['cosh(', 'cosh'], ['tanh(', 'tanh'],
  ['asin(', 'asin'], ['acos(', 'acos'], ['atan(', 'atan'],
  ['sin(', 'sin'], ['cos(', 'cos'], ['tan(', 'tan'],
  ['log(', 'log'], ['ln(', 'ln'], ['sqrt(', 'sqrt'], ['√(', 'sqrt'], ['cbrt(', 'cbrt'], ['∛(', 'cbrt'],
  ['Abs(', 'abs'], ['abs(', 'abs'], ['Pol(', 'pol'], ['Rec(', 'rec'], ['Rnd(', 'rnd'], ['RanInt#(', 'ranint'],
  ['10^(', 'pow10'], ['e^(', 'exp'], ['^(', 'power'], ['^', 'power'], ['ˣ√(', 'xroot'],
  ['[°]', 'angle.deg'], ['[r]', 'angle.rad'], ['[g]', 'angle.gra'],
  ['PreAns', 'preans'], ['Ans', 'ans'], ['Ran#', 'ran'], ['nPr', 'npr'], ['nCr', 'ncr'],
  ['(−)', 'neg'], ['⁻¹', 'inverse'], ['pi', 'pi'],
  ...Object.entries(ENGINEER_SYMBOLS).map(([id]) => [`[${id.slice(4)}]`, id] as const),
  ...Object.entries(ENGINEER_SYMBOLS).map(([id, s]) => [`[${s.symbol}]`, id] as const),
] as Array<readonly [string, string]>).sort((a, b) => b[0].length - a[0].length);

const CHARS: Readonly<Record<string, string>> = {
  '.': 'dot', '+': 'add', '-': 'sub', '−': 'sub', '*': 'mul', '×': 'mul', '/': 'div', '÷': 'div',
  '(': 'lparen', ')': 'rparen', ',': 'comma', '~': 'neg', E: 'exp10', '⌟': 'frac', _: 'frac',
  '²': 'square', '³': 'cube', '!': 'factorial', '%': 'percent', π: 'pi', e: 'e',
  A: 'var.A', B: 'var.B', C: 'var.C', D: 'var.D', F: 'var.F', M: 'var.M', x: 'var.x', y: 'var.y',
};

export function fromText(text: string): string[] {
  const out: string[] = [];
  let i = 0;
  outer: while (i < text.length) {
    const ch = text[i] as string;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    // {token.id}: any input token by its id (used by packTokens for tokens with no short spelling).
    if (ch === '{') {
      const close = text.indexOf('}', i + 1);
      if (close < 0) throw new Error(`Unclosed "{" at ${i + 1}`);
      out.push(text.slice(i + 1, close));
      i = close + 1;
      continue;
    }
    if (/\d/.test(ch)) {
      out.push(`digit.${ch}`);
      i++;
      continue;
    }
    for (const [word, id] of WORDS) {
      if (text.startsWith(word, i)) {
        out.push(id);
        i += word.length;
        continue outer;
      }
    }
    const id = CHARS[ch];
    if (id === undefined) throw new Error(`Unknown character "${ch}" at ${i + 1}`);
    out.push(id);
    i++;
  }
  return out;
}

const utf8Length = (t: string): number => new TextEncoder().encode(t).length;

/** The shortest spelling of each token id that fromText reads back as that id alone. */
const SPELLING: ReadonlyMap<string, string> = (() => {
  const best = new Map<string, string>();
  const offer = (text: string, id: string): void => {
    const now = best.get(id);
    if (now !== undefined && utf8Length(now) <= utf8Length(text)) return;
    try {
      const back = fromText(text);
      if (back.length === 1 && back[0] === id) best.set(id, text);
    } catch {
      // not readable alone: skip it
    }
  };
  for (const [word, id] of WORDS) offer(word, id);
  for (const [ch, id] of Object.entries(CHARS)) offer(ch, id);
  return best;
})();

/** One token as text: digits as themselves, known ids by their shortest spelling, anything else as {id}. */
function tokenSpelling(t: string): string {
  if (/^digit\.\d$/.test(t)) return t.slice(6);
  return SPELLING.get(t) ?? `{${t}}`;
}

const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((t, i) => t === b[i]);

/**
 * Input tokens as compact text that fromText reads back exactly (the QR
 * payload carries expressions this way). Spellings that would run together
 * into another word are kept apart with spaces.
 */
export function packTokens(tokens: readonly string[]): string {
  const parts = tokens.map(tokenSpelling);
  for (const joined of [parts.join(''), parts.join(' ')]) {
    try {
      if (same(fromText(joined), tokens)) return joined;
    } catch {
      // try the next form
    }
  }
  return tokens.map((t) => `{${t}}`).join('');
}
