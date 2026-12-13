/**
 * Parser: token list → AST, by standard operator priority. Levels, tightest first:
 *   1 brackets · 2 prefix functions with brackets · 3 postfix functions,
 *   powers and roots · 4 fractions · 5 negative sign · 6 CONV commands
 *   (statistics estimates join with that app) · 7 implied multiplication ·
 *   8 nPr, nCr · (9 dot product: Vector app) · 10 ×, ÷ · 11 +, − ·
 *   12 and · 13 or, xor, xnor.
 * Equal priorities run left to right. A missing closing bracket at the end is
 * closed automatically. Errors are CalcError('Syntax', tokenIndex).
 */
import { CalcError } from '../engine/errors';
import {
  BINARY_LEVELS, BRACKET_POSTFIX, MAX_NESTING, PREFIX_FUNCS, POSTFIX, isAtom, isConversion, isDigit, isNumberToken, startsOperand,
} from './tokens';

export type Node =
  /** A typed number; `text` is decimal.js input such as "1.5e3". */
  | { readonly t: 'num'; readonly text: string; readonly pos: number }
  | { readonly t: 'atom'; readonly id: string; readonly pos: number }
  | { readonly t: 'call'; readonly fn: string; readonly args: readonly Node[]; readonly pos: number }
  | { readonly t: 'post'; readonly op: string; readonly arg: Node; readonly pos: number }
  /** op: a BINARY_LEVELS key, "implied", or a BRACKET_POSTFIX key. */
  | { readonly t: 'bin'; readonly op: string; readonly left: Node; readonly right: Node; readonly pos: number }
  | { readonly t: 'neg'; readonly arg: Node; readonly pos: number }
  /** LineI fraction a⌟b, or mixed fraction a⌟b⌟c. */
  | { readonly t: 'frac'; readonly parts: readonly Node[]; readonly pos: number };

const SIGN_TOKENS = new Set(['neg', 'sub', 'add']);
const FRAC_TOKENS = new Set(['frac', 'mixedfrac']);

/** Parse a whole input. Returns null for an empty input. */
/** Complex-form commands that may only end a statement. */
const FORM_COMMANDS: ReadonlySet<string> = new Set(['topolar', 'torect']);

export function parse(tokens: readonly string[]): Node | null {
  if (tokens.length === 0) return null;
  let i = 0;
  let depth = 0;
  /** Enter a bracket level opened by the token at `pos`. */
  const open = (pos: number): void => {
    if (++depth > MAX_NESTING) throw new CalcError('Stack', pos);
  };
  const peek = (): string | undefined => tokens[i];
  const fail = (at: number = i): never => {
    throw new CalcError('Syntax', at);
  };

  const closeBracket = (): void => {
    depth--;
    if (peek() === 'rparen') i++;
    else if (i < tokens.length) fail();
    // At the end: the bracket closes itself.
  };

  const literal = (): Node => {
    const start = i;
    let mantissa = '';
    let dots = 0;
    while (isDigit(peek()) || peek() === 'dot') {
      if (peek() === 'dot') {
        if (++dots > 1) fail();
        mantissa += '.';
      } else mantissa += (peek() as string).slice(6);
      i++;
    }
    if (mantissa === '.') fail(start);
    if (mantissa === '') mantissa = '1'; // ×10ˣ with no mantissa
    let text = mantissa;
    if (peek() === 'exp10') {
      i++;
      let sign = '';
      const s = peek();
      if (s !== undefined && SIGN_TOKENS.has(s)) {
        sign = s === 'add' ? '' : '-';
        i++;
      }
      let exponent = '';
      while (isDigit(peek())) exponent += (tokens[i++] as string).slice(6);
      if (exponent === '') fail();
      text += `e${sign}${exponent}`;
    }
    if (isNumberToken(peek())) fail(); // a second point or ×10ˣ in one number
    return { t: 'num', text, pos: start };
  };

  const primary = (): Node => {
    const tok = peek();
    const pos = i;
    if (isNumberToken(tok)) return literal();
    if (isAtom(tok)) {
      i++;
      return { t: 'atom', id: tok as string, pos };
    }
    if (tok === 'lparen') {
      open(pos);
      i++;
      const e = expr();
      closeBracket();
      return e;
    }
    if (tok !== undefined && tok in PREFIX_FUNCS) {
      const spec = PREFIX_FUNCS[tok];
      open(pos);
      i++;
      const args: Node[] = [expr()];
      while (peek() === 'comma') {
        if (args.length >= (spec?.max ?? 1)) fail();
        i++;
        args.push(expr());
      }
      if (args.length < (spec?.min ?? 1)) fail();
      closeBracket();
      return { t: 'call', fn: tok, args, pos };
    }
    return fail();
  };

  // Level 3: postfix functions, powers and roots.
  const postfix = (): Node => {
    let node = primary();
    // d°m′s″: a number followed by °′″, then up to two more such numbers, is one sexagesimal value.
    if (node.t === 'num' && peek() === 'dms') {
      const pos = node.pos;
      i++;
      const parts: Node[] = [node];
      while (parts.length < 3 && isNumberToken(peek())) {
        const back = i;
        const next = literal();
        if (peek() !== 'dms') {
          i = back;
          break;
        }
        i++;
        parts.push(next);
      }
      node = { t: 'call', fn: 'dmsval', args: parts, pos };
    }
    for (;;) {
      const tok = peek();
      const pos = i;
      if (tok !== undefined && tok in POSTFIX && !FORM_COMMANDS.has(tok)) {
        i++;
        node = { t: 'post', op: tok, arg: node, pos };
      } else if (tok !== undefined && tok in BRACKET_POSTFIX) {
        open(pos);
        i++;
        const right = expr();
        closeBracket();
        node = { t: 'bin', op: tok, left: node, right, pos };
      } else return node;
    }
  };

  // Level 4: fractions, a⌟b or a⌟b⌟c.
  const fraction = (): Node => {
    const first = postfix();
    if (!FRAC_TOKENS.has(peek() ?? '')) return first;
    const pos = i;
    const parts: Node[] = [first];
    while (FRAC_TOKENS.has(peek() ?? '')) {
      if (parts.length === 3) fail();
      i++;
      parts.push(postfix());
    }
    return { t: 'frac', parts, pos };
  };

  // Level 5: the negative sign. − and + typed where an operand is due act as signs.
  const signed = (): Node => {
    const tok = peek();
    const pos = i;
    if (tok === 'neg' || tok === 'sub') {
      i++;
      return { t: 'neg', arg: signed(), pos };
    }
    if (tok === 'add') {
      i++;
      return signed();
    }
    return fraction();
  };

  // Level 6: CONV commands, which take the signed value on their left.
  const converted = (): Node => {
    let node = signed();
    while (isConversion(peek())) {
      node = { t: 'post', op: peek() as string, arg: node, pos: i };
      i++;
    }
    return node;
  };

  // Level 7: implied multiplication.
  const implied = (): Node => {
    let left = converted();
    while (startsOperand(peek())) {
      const pos = i;
      left = { t: 'bin', op: 'implied', left, right: converted(), pos };
    }
    return left;
  };

  const binaryLevel = (level: number, next: () => Node) => (): Node => {
    let left = next();
    for (;;) {
      const tok = peek();
      if (tok === undefined || BINARY_LEVELS[tok] !== level) return left;
      const pos = i++;
      left = { t: 'bin', op: tok, left, right: next(), pos };
    }
  };

  const level8 = binaryLevel(8, implied);
  const level9 = binaryLevel(9, level8);
  const level10 = binaryLevel(10, level9);
  const level11 = binaryLevel(11, level10);
  const level12 = binaryLevel(12, level11);
  const expr: () => Node = binaryLevel(13, level12);

  let root = expr();
  // ▶r∠θ and ▶a+bi act on the whole statement, so they may only end it.
  const form = peek();
  if (form !== undefined && FORM_COMMANDS.has(form)) {
    root = { t: 'post', op: form, arg: root, pos: i };
    i++;
  }
  if (i < tokens.length) fail();
  return root;
}
