/**
 * textbook-style (2D) layout: turns a MathI token list (templates as
 * flat markers, see editor/math.ts) into boxes drawn in two dimensions:
 * stacked fractions, radicals with an overbar, raised exponents, a lowered
 * log base and absolute-value bars. Every cursor position gets a caret
 * (x, top, bottom) so the cursor is drawn at its slot's height.
 *
 * Coordinates are relative to the box's baseline: row 0 is the row just
 * under the glyphs, a glyph covers rows −7 … −1. A box spans rows −asc … desc−1.
 * The drawings are original.
 */
import { PixelBuffer, drawGlyph } from './buffer';
import { advance, isCombining, sizedGlyph, type FontSize } from './font';
import { isOpen, kindOf, type TemplateKind } from '../editor/math';
import { tokenText } from '../editor/display';
import type { Settings } from '../machine/settings';

export interface Caret {
  /** Flat cursor index this caret stands for. */
  readonly index: number;
  readonly x: number;
  readonly top: number;
  /** Last row (inclusive). */
  readonly bottom: number;
}

export interface Box {
  readonly w: number;
  readonly asc: number;
  readonly desc: number;
  readonly draw: (buf: PixelBuffer, x: number, y: number) => void;
  readonly carets: readonly Caret[];
}

const TEXT_ASC = 8;
const TEXT_DESC = 1;

const shift = (cs: readonly Caret[], dx: number, dy: number): Caret[] =>
  cs.map((c) => ({ index: c.index, x: c.x + dx, top: c.top + dy, bottom: c.bottom + dy }));

/** A run of characters on the baseline. */
export function textBox(chars: readonly string[], size: FontSize = 'normal'): Box {
  const w = chars.reduce((n, ch) => n + advance(ch, size), 0);
  return {
    w, asc: TEXT_ASC, desc: TEXT_DESC, carets: [],
    draw: (buf, x, y) => {
      let cx = x;
      let last = x;
      for (const ch of chars) {
        const at = isCombining(ch) ? last : cx;
        drawGlyph(buf, sizedGlyph(ch, size), at, y - 7);
        if (!isCombining(ch)) last = cx;
        cx += advance(ch, size);
      }
    },
  };
}

/** Boxes side by side on one baseline. */
export function row(boxes: readonly Box[]): Box {
  let w = 0;
  let asc = 0;
  let desc = 0;
  const carets: Caret[] = [];
  const xs: number[] = [];
  for (const b of boxes) {
    xs.push(w);
    carets.push(...shift(b.carets, w, 0));
    w += b.w;
    asc = Math.max(asc, b.asc);
    desc = Math.max(desc, b.desc);
  }
  return { w, asc, desc, carets, draw: (buf, x, y) => boxes.forEach((b, i) => b.draw(buf, x + (xs[i] ?? 0), y)) };
}

/** An empty slot: a dotted square where a number goes. */
const EMPTY_SLOT: Box = {
  w: 7, asc: TEXT_ASC, desc: TEXT_DESC, carets: [],
  draw: (buf, x, y) => {
    for (let i = 0; i < 6; i += 2) {
      buf.set(x + i, y - 7);
      buf.set(x + i, y - 1);
    }
    for (let j = -7; j <= -1; j += 2) {
      buf.set(x, y + j);
      buf.set(x + 5, y + j);
    }
    buf.set(x + 5, y - 2);
  },
};

function line(buf: PixelBuffer, x0: number, y0: number, x1: number, y1: number): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) {
    buf.set(Math.round(x0 + ((x1 - x0) * i) / (n || 1)), Math.round(y0 + ((y1 - y0) * i) / (n || 1)));
  }
}

const hline = (buf: PixelBuffer, x0: number, x1: number, y: number) => { for (let x = x0; x <= x1; x++) buf.set(x, y); };
const vline = (buf: PixelBuffer, x: number, y0: number, y1: number) => { for (let y = y0; y <= y1; y++) buf.set(x, y); };

/** Place a box with carets at the given offset and give its drawing. */
interface Placed { readonly box: Box; readonly dx: number; readonly dy: number }

function compose(w: number, asc: number, desc: number, parts: readonly Placed[], extra?: (buf: PixelBuffer, x: number, y: number) => void, own: Caret[] = []): Box {
  return {
    w, asc, desc,
    carets: [...own, ...parts.flatMap((p) => shift(p.box.carets, p.dx, p.dy))],
    draw: (buf, x, y) => {
      for (const p of parts) p.box.draw(buf, x + p.dx, y + p.dy);
      extra?.(buf, x, y);
    },
  };
}

/** Fraction: numerator over a bar over denominator, centred. */
function fraction(num: Box, den: Box): Box {
  const inner = Math.max(num.w, den.w);
  const w = inner + 3;
  const bar = -4;
  const nb = bar - 2 - num.desc + 1;
  const db = bar + 2 + den.asc;
  return compose(w, -(nb - num.asc), db + den.desc, [
    { box: num, dx: 1 + ((inner - num.w) >> 1), dy: nb },
    { box: den, dx: 1 + ((inner - den.w) >> 1), dy: db },
  ], (buf, x, y) => hline(buf, x, x + w - 2, y + bar));
}

/** Radical: a sign, then the argument under an overbar. `index` is drawn small at the top left (ⁿ√). */
function radical(arg: Box, index: Box | null): Box {
  const iw = index ? Math.max(index.w - 2, 0) : 0;
  const top = -arg.asc - 2;
  const bottom = arg.desc - 1;
  const ax = iw + 7;
  const w = ax + arg.w + 1;
  const parts: Placed[] = [{ box: arg, dx: ax, dy: 0 }];
  let asc = arg.asc + 2;
  if (index) {
    const ib = -4 - index.desc - 1;
    parts.push({ box: index, dx: 0, dy: ib });
    asc = Math.max(asc, -(ib - index.asc));
  }
  return compose(w, asc, arg.desc, parts, (buf, x, y) => {
    const x0 = x + iw;
    line(buf, x0, y - 4, x0 + 1, y - 4);
    line(buf, x0 + 2, y - 3, x0 + 3, y + bottom);
    line(buf, x0 + 4, y + bottom, x0 + 5, y + top);
    hline(buf, x0 + 5, x + w - 1, y + top);
  });
}

/** Exponent: raised so that its bottom sits at the middle of the base text. */
function superscript(exp: Box): Box {
  const eb = -4 - exp.desc;
  return compose(exp.w + 1, Math.max(TEXT_ASC, -(eb - exp.asc)), TEXT_DESC, [{ box: exp, dx: 0, dy: eb }]);
}

/** Subscript (log base): lowered so that its top is at the middle of the text. */
function subscript(sub: Box): Box {
  const sb = -3 + sub.asc;
  return compose(sub.w + 1, TEXT_ASC, Math.max(TEXT_DESC, sb + sub.desc), [{ box: sub, dx: 0, dy: sb }]);
}

/** Room for a sign drawn as tall as its bounds, the upper bound at its top right and the lower at its bottom right. */
function boundsSign(lo: Box, hi: Box, signW: number, sign: (buf: PixelBuffer, x: number, t: number, b: number) => void): Box {
  const eb = -4 - hi.desc;
  const sb = -3 + lo.asc;
  const asc = Math.max(TEXT_ASC, -(eb - hi.asc));
  const desc = Math.max(TEXT_DESC, sb + lo.desc);
  const w = signW + 1 + Math.max(lo.w, hi.w) + 1;
  return compose(w, asc, desc, [{ box: hi, dx: signW + 1, dy: eb }, { box: lo, dx: signW + 1, dy: sb }],
    (buf, x, y) => sign(buf, x, y - asc, y + desc - 1));
}

/** Σ as tall as its bounds. */
function sigmaSign(lo: Box, hi: Box): Box {
  return boundsSign(lo, hi, 7, (buf, x, t, b) => {
    const top = t + 1;
    const mid = (top + b) >> 1;
    hline(buf, x, x + 5, top);
    hline(buf, x, x + 5, b);
    buf.set(x + 5, top + 1); buf.set(x + 5, b - 1);
    const up = Math.max(1, mid - top);
    const down = Math.max(1, b - mid);
    for (let y = top + 1; y <= mid; y++) buf.set(x + Math.round((3 * (y - top)) / up), y);
    for (let y = mid + 1; y < b; y++) buf.set(x + Math.round((3 * (b - y)) / down), y);
  });
}

/** ∫ drawn as tall as its bounds, with the upper bound at its top right and the lower at its bottom right. */
function integralSign(lo: Box, hi: Box): Box {
  const eb = -4 - hi.desc;
  const sb = -3 + lo.asc;
  const asc = Math.max(TEXT_ASC, -(eb - hi.asc));
  const desc = Math.max(TEXT_DESC, sb + lo.desc);
  const w = 6 + Math.max(lo.w, hi.w) + 1;
  return compose(w, asc, desc, [{ box: hi, dx: 6, dy: eb }, { box: lo, dx: 6, dy: sb }], (buf, x, y) => {
    const t = y - asc;
    const b = y + desc - 1;
    vline(buf, x + 2, t + 2, b - 2);
    buf.set(x + 3, t + 1); buf.set(x + 4, t + 1); buf.set(x + 4, t + 2);
    buf.set(x + 1, b - 1); buf.set(x, b - 1); buf.set(x, b - 2);
  });
}

/** |x|: bars as tall as the argument. */
function bars(arg: Box): Box {
  const w = arg.w + 6;
  return compose(w, arg.asc, arg.desc, [{ box: arg, dx: 3, dy: 0 }], (buf, x, y) => {
    vline(buf, x + 1, y - arg.asc + 1, y + arg.desc - 1);
    vline(buf, x + w - 2, y - arg.asc + 1, y + arg.desc - 1);
  });
}

/** Brackets as tall as their content (used around a tall log argument). */
function parens(arg: Box): Box {
  const w = arg.w + 8;
  const tall = arg.asc + arg.desc > TEXT_ASC + TEXT_DESC + 1;
  if (!tall) return row([textBox(['(']), arg, textBox([')'])]);
  return compose(w, arg.asc, arg.desc, [{ box: arg, dx: 4, dy: 0 }], (buf, x, y) => {
    const t = y - arg.asc + 1;
    const b = y + arg.desc - 1;
    vline(buf, x + 1, t + 2, b - 2);
    buf.set(x + 2, t + 1); buf.set(x + 3, t); buf.set(x + 2, b - 1); buf.set(x + 3, b);
    vline(buf, x + w - 2, t + 2, b - 2);
    buf.set(x + w - 3, t + 1); buf.set(x + w - 4, t); buf.set(x + w - 3, b - 1); buf.set(x + w - 4, b);
  });
}

function template(kind: TemplateKind, slots: readonly Box[], small: (b: Box) => Box): Box {
  const s = (i: number): Box => slots[i] ?? EMPTY_SLOT;
  switch (kind) {
    case 'frac': return fraction(s(0), s(1));
    case 'mixed': return row([s(0), fraction(s(1), s(2))]);
    case 'sqrt': return radical(s(0), null);
    case 'cbrt': return radical(s(0), textBox(['3'], 'small'));
    case 'xroot': return radical(s(1), small(s(0)));
    case 'pow': return superscript(s(0));
    case 'pow10': return row([textBox(['1', '0']), superscript(s(0))]);
    case 'exp': return row([textBox(['e']), superscript(s(0))]);
    case 'logab': return row([textBox(['l', 'o', 'g']), subscript(s(0)), parens(s(1))]);
    case 'abs': return bars(s(0));
    case 'integral': return row([integralSign(s(1), s(2)), s(0), textBox(['d', 'x'])]);
    case 'derivative': return row([textBox(['d', '/', 'd', 'x']), parens(s(0)), subscript(row([textBox(['x', '=']), s(1)]))]);
    case 'sum': return row([sigmaSign(row([textBox(['x', '=']), s(1)]), s(2)), parens(s(0))]);
  }
}

/** Caret for a cursor position within a sequence: the height of that sequence, at least one text line. */
function withCarets(b: Box, indexAt: readonly { index: number; x: number }[]): Box {
  const top = -Math.max(b.asc, TEXT_ASC);
  const bottom = Math.max(b.desc, TEXT_DESC) - 1;
  return { ...b, carets: [...b.carets, ...indexAt.map(({ index, x }) => ({ index, x, top, bottom }))] };
}

/**
 * Lay out tokens[from…] up to a 'sep' or 'end' at this depth (or the end).
 * Returns the box and the index of the stopping marker.
 */
function sequence(tokens: readonly string[], from: number, mark: Settings['decimalMark'], size: FontSize): { box: Box; stop: number } {
  const parts: Box[] = [];
  const marks: { index: number; x: number }[] = [];
  let x = 0;
  let i = from;
  while (i < tokens.length) {
    const t = tokens[i] as string;
    if (t === 'sep' || t === 'end') break;
    marks.push({ index: i, x });
    let b: Box;
    if (isOpen(t)) {
      const kind = kindOf(t);
      const slots: Box[] = [];
      let j = i + 1;
      for (;;) {
        const r = sequence(tokens, j, mark, kind === 'pow' || kind === 'pow10' || kind === 'exp' ? 'small' : size);
        slots.push(r.box);
        j = r.stop + 1;
        if (tokens[r.stop] !== 'sep') break;
      }
      b = template(kind, slots, (bx) => bx);
      i = j;
    } else {
      b = textBox([...tokenText(t, mark)], size);
      i++;
    }
    parts.push(b);
    x += b.w;
  }
  marks.push({ index: i, x });
  // An empty slot inside a template shows the dotted square; the empty top level shows nothing.
  const empty = parts.length === 0 && from > 0 && isSlotStart(tokens, from);
  const box: Box = parts.length ? row(parts) : empty ? EMPTY_SLOT : { w: 0, asc: TEXT_ASC, desc: TEXT_DESC, carets: [], draw: () => {} };
  return { box: withCarets(box, marks), stop: i };
}

const isSlotStart = (tokens: readonly string[], i: number): boolean => {
  const prev = tokens[i - 1];
  return prev === 'sep' || isOpen(prev);
};

/** Lay out a whole MathI input. */
export function layoutMath(tokens: readonly string[], mark: Settings['decimalMark'] = 'Dot'): Box {
  return sequence(tokens, 0, mark, 'normal').box;
}

/** The caret of a flat cursor index (the innermost one when several share an index). */
export function caretAt(b: Box, index: number): Caret | null {
  let found: Caret | null = null;
  for (const c of b.carets) if (c.index === index && (!found || c.bottom - c.top <= found.bottom - found.top)) found = c;
  return found;
}
