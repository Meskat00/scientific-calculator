/**
 * The MathI (textbook-style (2D)) editor. Input stays a flat token list,
 * as on a calculator input buffer: a template is an opening marker
 * ("T:frac"), its slots separated by "sep", and "end". Every index of the
 * list is one cursor position, in reading order, so ◀ and ▶ step by one and
 * enter and leave slots on the way. The parser gets plain tokens through
 * toParserTokens, which keeps each token's source index for Goto.
 */
import { bytesUsed, INPUT_BYTES, type LineEditor } from './line';

export type TemplateKind = 'frac' | 'mixed' | 'sqrt' | 'cbrt' | 'xroot' | 'pow' | 'pow10' | 'exp' | 'logab' | 'abs'
  | 'integral' | 'derivative' | 'sum';

interface TemplateDef {
  readonly slots: number;
  /** The slot that wrapping (SHIFT DEL, then the key) fills with what is right of the cursor. */
  readonly argSlot: number;
  /** Slots that stand one above the other, for ▲ ▼ (pairs of upper, lower). */
  readonly stacked: readonly (readonly [number, number])[];
  /** Parser tokens for the opening, each separator and the end. */
  readonly open: readonly string[];
  readonly seps: readonly (readonly string[])[];
  readonly close: readonly string[];
}

const L = 'lparen';
const R = 'rparen';

export const TEMPLATES: Readonly<Record<TemplateKind, TemplateDef>> = {
  frac: { slots: 2, argSlot: 0, stacked: [[0, 1]], open: [L, L], seps: [[R, 'frac', L]], close: [R, R] },
  mixed: { slots: 3, argSlot: 1, stacked: [[1, 2]], open: [L, L], seps: [[R, 'frac', L], [R, 'frac', L]], close: [R, R] },
  sqrt: { slots: 1, argSlot: 0, stacked: [], open: ['sqrt'], seps: [], close: [R] },
  cbrt: { slots: 1, argSlot: 0, stacked: [], open: ['cbrt'], seps: [], close: [R] },
  xroot: { slots: 2, argSlot: 1, stacked: [], open: [L], seps: [[R, 'xroot']], close: [R] },
  pow: { slots: 1, argSlot: 0, stacked: [], open: ['power'], seps: [], close: [R] },
  pow10: { slots: 1, argSlot: 0, stacked: [], open: ['pow10'], seps: [], close: [R] },
  exp: { slots: 1, argSlot: 0, stacked: [], open: ['exp'], seps: [], close: [R] },
  logab: { slots: 2, argSlot: 1, stacked: [], open: ['logab'], seps: [['comma']], close: [R] },
  abs: { slots: 1, argSlot: 0, stacked: [], open: ['abs'], seps: [], close: [R] },
  integral: { slots: 3, argSlot: 0, stacked: [[2, 1]], open: ['integral'], seps: [['comma'], ['comma']], close: [R] },
  derivative: { slots: 2, argSlot: 0, stacked: [], open: ['derivative'], seps: [['comma']], close: [R] },
  sum: { slots: 3, argSlot: 0, stacked: [[2, 1]], open: ['sum'], seps: [['comma'], ['comma']], close: [R] },
};

/** Key functions that insert a template in MathI. */
export const TEMPLATE_KEYS: Readonly<Record<string, TemplateKind>> = {
  frac: 'frac', mixedfrac: 'mixed', sqrt: 'sqrt', cbrt: 'cbrt', xroot: 'xroot', power: 'pow', pow10: 'pow10', exp: 'exp',
  logab: 'logab', abs: 'abs', integral: 'integral', derivative: 'derivative', sum: 'sum',
};

export const isOpen = (t: string | undefined): boolean => t !== undefined && t.startsWith('T:');
export const kindOf = (t: string): TemplateKind => t.slice(2) as TemplateKind;
export const isMarker = (t: string | undefined): boolean => isOpen(t) || t === 'sep' || t === 'end';

/** Index of the "end" matching the opening marker at i. */
export function matchEnd(tokens: readonly string[], i: number): number {
  let depth = 0;
  for (let j = i; j < tokens.length; j++) {
    if (isOpen(tokens[j])) depth++;
    else if (tokens[j] === 'end' && --depth === 0) return j;
  }
  return tokens.length;
}

/** The template whose slot holds cursor position p: its opening index and slot number, or null. */
export function enclosing(tokens: readonly string[], p: number): { open: number; slot: number } | null {
  let depth = 0;
  let slot = 0;
  for (let j = p - 1; j >= 0; j--) {
    const t = tokens[j];
    if (t === 'end') depth++;
    else if (t === 'sep' && depth === 0) slot++;
    else if (isOpen(t)) {
      if (depth === 0) return { open: j, slot };
      depth--;
    }
  }
  return null;
}

/** Start and end cursor positions of each slot of the template opened at i. */
export function slotRanges(tokens: readonly string[], i: number): [number, number][] {
  const out: [number, number][] = [];
  let start = i + 1;
  let depth = 0;
  for (let j = i + 1; j < tokens.length; j++) {
    const t = tokens[j];
    if (isOpen(t)) depth++;
    else if (t === 'end') {
      if (depth === 0) {
        out.push([start, j]);
        return out;
      }
      depth--;
    } else if (t === 'sep' && depth === 0) {
      out.push([start, j]);
      start = j + 1;
    }
  }
  out.push([start, tokens.length]);
  return out;
}

const fits = (tokens: readonly string[]): boolean => bytesUsed(tokens) <= INPUT_BYTES;

/** Insert plain tokens at the cursor (MathI is always insert mode). */
export function mathInsert(e: LineEditor, toks: readonly string[]): LineEditor {
  const tokens = [...e.tokens.slice(0, e.cursor), ...toks, ...e.tokens.slice(e.cursor)];
  if (!fits(tokens)) return e;
  return { ...e, tokens, cursor: e.cursor + toks.length, wrap: false };
}

const BREAKS = new Set(['add', 'sub', 'mul', 'div', 'comma', 'colon', 'rparen', 'eqsign', 'npr', 'ncr', 'sep', 'end']);

/** How many tokens right of the cursor a wrapping template takes: up to an operator or closing bracket. */
function wrapLength(tokens: readonly string[], p: number): number {
  let j = p;
  let depth = 0;
  while (j < tokens.length) {
    const t = tokens[j] as string;
    if (isOpen(t)) {
      j = matchEnd(tokens, j) + 1;
      continue;
    }
    if (depth === 0 && BREAKS.has(t)) break;
    if (t === 'lparen' || t.endsWith('(') || ['sin', 'cos', 'tan', 'log', 'ln', 'sqrt', 'abs', 'pol', 'rec'].includes(t)) depth++;
    if (t === 'rparen') depth--;
    j++;
  }
  return j - p;
}

/**
 * Insert a template. With `wrap` set (SHIFT DEL first), what stands right of
 * the cursor moves into the template's argument slot. `fill` puts tokens in
 * the first slot (Ans after a result). The cursor goes to the first empty slot.
 */
export function insertTemplate(e: LineEditor, kind: TemplateKind, fill: readonly string[] = []): LineEditor {
  const def = TEMPLATES[kind];
  const taken = e.wrap ? wrapLength(e.tokens, e.cursor) : 0;
  const moved = e.tokens.slice(e.cursor, e.cursor + taken);
  const slots: string[][] = Array.from({ length: def.slots }, () => []);
  if (fill.length) slots[0] = [...fill];
  if (moved.length) slots[def.argSlot] = [...moved];
  const tpl = [`T:${kind}`, ...slots.flatMap((s, i) => (i === 0 ? s : ['sep', ...s])), 'end'];
  const tokens = [...e.tokens.slice(0, e.cursor), ...tpl, ...e.tokens.slice(e.cursor + taken)];
  if (!fits(tokens)) return { ...e, wrap: false };
  // Cursor: the first empty slot, or after the template when every slot is filled.
  let cursor = e.cursor + tpl.length;
  let at = e.cursor + 1;
  for (const s of slots) {
    if (s.length === 0) {
      cursor = at;
      break;
    }
    at += s.length + 1;
  }
  return { ...e, tokens, cursor, wrap: false };
}

/**
 * DEL: the token left of the cursor. A template's end or separator is not
 * deleted: the cursor steps into the slot. At the start of a template's first
 * slot, an empty template is removed.
 */
export function mathDel(e: LineEditor): LineEditor {
  const p = e.cursor;
  if (p === 0) return { ...e, wrap: false };
  const left = e.tokens[p - 1] as string;
  if (left === 'end' || left === 'sep') return { ...e, cursor: p - 1, wrap: false };
  if (isOpen(left)) {
    const end = matchEnd(e.tokens, p - 1);
    const inside = e.tokens.slice(p, end);
    if (inside.every((t) => t === 'sep')) {
      return { ...e, tokens: [...e.tokens.slice(0, p - 1), ...e.tokens.slice(end + 1)], cursor: p - 1, wrap: false };
    }
    return { ...e, wrap: false };
  }
  return { ...e, tokens: [...e.tokens.slice(0, p - 1), ...e.tokens.slice(p)], cursor: p - 1, wrap: false };
}

/** ◀ ▶: one position in reading order, wrapping at the ends. */
export const mathLeft = (e: LineEditor): LineEditor => ({ ...e, cursor: e.cursor === 0 ? e.tokens.length : e.cursor - 1, wrap: false });
export const mathRight = (e: LineEditor): LineEditor => ({ ...e, cursor: e.cursor >= e.tokens.length ? 0 : e.cursor + 1, wrap: false });

/**
 * ▲ ▼: move between stacked slots (numerator and denominator, upper and lower
 * limits), keeping the offset into the slot where it can. Returns null when
 * the cursor is in no stacked slot, so the key can do something else.
 */
export function mathVertical(e: LineEditor, dir: -1 | 1): LineEditor | null {
  let p = e.cursor;
  for (;;) {
    const enc = enclosing(e.tokens, p);
    if (!enc) return null;
    const def = TEMPLATES[kindOf(e.tokens[enc.open] as string)];
    const ranges = slotRanges(e.tokens, enc.open);
    for (const [upper, lower] of def.stacked) {
      const from = dir > 0 ? upper : lower;
      const to = dir > 0 ? lower : upper;
      if (enc.slot === from) {
        const [fs] = ranges[from] as [number, number];
        const [ts, te] = ranges[to] as [number, number];
        const offset = e.cursor >= fs && e.cursor - fs <= te - ts && enclosing(e.tokens, e.cursor)?.open === enc.open ? e.cursor - fs : te - ts;
        return { ...e, cursor: ts + offset, wrap: false };
      }
    }
    p = enc.open; // try the template around this one
  }
}

/** Parser tokens of a MathI input, each with the index of the input token it came from. */
export function toParserTokens(tokens: readonly string[]): { tokens: string[]; source: number[] } {
  const out: string[] = [];
  const source: number[] = [];
  const stack: { def: TemplateDef; sep: number }[] = [];
  const emit = (ts: readonly string[], i: number) => {
    for (const t of ts) {
      out.push(t);
      source.push(i);
    }
  };
  tokens.forEach((t, i) => {
    if (isOpen(t)) {
      const def = TEMPLATES[kindOf(t)];
      stack.push({ def, sep: 0 });
      emit(def.open, i);
    } else if (t === 'sep') {
      const top = stack[stack.length - 1];
      if (top) emit(top.def.seps[top.sep++] ?? [], i);
    } else if (t === 'end') {
      const top = stack.pop();
      if (top) emit(top.def.close, i);
    } else emit([t], i);
  });
  return { tokens: out, source };
}

/** Plain-text form of a MathI input, for screen readers and tests. */
export function mathText(tokens: readonly string[], text: (t: string) => string): string {
  let out = '';
  const stack: { kind: TemplateKind; slot: number }[] = [];
  const SHAPE: Readonly<Record<TemplateKind, readonly string[]>> = {
    frac: ['{', '}/{', '}'], mixed: ['{', '}{', '}/{', '}'], sqrt: ['√{', '}'], cbrt: ['∛{', '}'], xroot: ['{', '}√{', '}'],
    pow: ['^{', '}'], pow10: ['10^{', '}'], exp: ['e^{', '}'], logab: ['log{', '}({', '})'], abs: ['|{', '}|'],
    integral: ['∫{', '}{', '}{', '}'], derivative: ['d/dx{', '}{', '}'], sum: ['Σ{', '}{', '}{', '}'],
  };
  for (const t of tokens) {
    if (isOpen(t)) {
      const kind = kindOf(t);
      stack.push({ kind, slot: 0 });
      out += SHAPE[kind][0];
    } else if (t === 'sep') {
      const top = stack[stack.length - 1];
      if (top) out += SHAPE[top.kind][++top.slot] ?? '';
    } else if (t === 'end') {
      const top = stack.pop();
      if (top) out += SHAPE[top.kind][SHAPE[top.kind].length - 1] ?? '';
    } else out += text(t);
  }
  return out;
}
