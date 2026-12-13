/**
 * The LCD's dot-matrix font: an original 5 × 7 design drawn for this
 * calculator (no glyphs taken from any calculator ROM or font file).
 * Raised characters (superscripts, °, ʳ, ᵍ, ⁻) are 3 × 5 and sit at the top
 * of the 7-row cell. Normal-size text is the same glyphs thickened one dot
 * to the right; Small text draws them plain.
 */
import type { Glyph } from './buffer';

/** 5-wide glyphs as seven rows of 5-bit hex values, top row first. */
const HEX: Readonly<Record<string, string>> = {
  // Combining marks drawn over the character before them (x̄, ȳ, x̂, ŷ): no advance of their own.
  '\u0304': '1F 00 00 00 00 00 00', '\u0302': '04 0A 00 00 00 00 00',
  '0': '0E 11 13 15 19 11 0E', '1': '04 0C 04 04 04 04 0E', '2': '0E 11 01 02 04 08 1F', '3': '1F 02 04 02 01 11 0E',
  '4': '02 06 0A 12 1F 02 02', '5': '1F 10 1E 01 01 11 0E', '6': '06 08 10 1E 11 11 0E', '7': '1F 01 02 04 08 08 08',
  '8': '0E 11 11 0E 11 11 0E', '9': '0E 11 11 0F 01 02 0C',
  A: '0E 11 11 11 1F 11 11', B: '1E 11 11 1E 11 11 1E', C: '0E 11 10 10 10 11 0E', D: '1C 12 11 11 11 12 1C',
  E: '1F 10 10 1E 10 10 1F', F: '1F 10 10 1E 10 10 10', G: '0E 11 10 17 11 11 0F', H: '11 11 11 1F 11 11 11',
  I: '0E 04 04 04 04 04 0E', J: '07 02 02 02 02 12 0C', K: '11 12 14 18 14 12 11', L: '10 10 10 10 10 10 1F',
  M: '11 1B 15 15 11 11 11', N: '11 11 19 15 13 11 11', O: '0E 11 11 11 11 11 0E', P: '1E 11 11 1E 10 10 10',
  Q: '0E 11 11 11 15 12 0D', R: '1E 11 11 1E 14 12 11', S: '0F 10 10 0E 01 01 1E', T: '1F 04 04 04 04 04 04',
  U: '11 11 11 11 11 11 0E', V: '11 11 11 11 11 0A 04', W: '11 11 11 15 15 15 0A', X: '11 11 0A 04 0A 11 11',
  Y: '11 11 11 0A 04 04 04', Z: '1F 01 02 04 08 10 1F',
  a: '00 00 0E 01 0F 11 0F', b: '10 10 16 19 11 11 1E', c: '00 00 0E 10 10 11 0E', d: '01 01 0D 13 11 11 0F',
  e: '00 00 0E 11 1F 10 0E', f: '06 09 08 1C 08 08 08', g: '00 0F 11 11 0F 01 0E', h: '10 10 16 19 11 11 11',
  i: '04 00 0C 04 04 04 0E', j: '02 00 06 02 02 12 0C', k: '10 10 12 14 18 14 12', l: '0C 04 04 04 04 04 0E',
  m: '00 00 1A 15 15 11 11', n: '00 00 16 19 11 11 11', o: '00 00 0E 11 11 11 0E', p: '00 00 1E 11 1E 10 10',
  q: '00 00 0D 13 0F 01 01', r: '00 00 16 19 10 10 10', s: '00 00 0E 10 0E 01 1E', t: '08 08 1C 08 08 09 06',
  u: '00 00 11 11 11 13 0D', v: '00 00 11 11 11 0A 04', w: '00 00 11 11 15 15 0A', x: '00 00 11 0A 04 0A 11',
  y: '00 00 11 11 0F 01 0E', z: '00 00 1F 02 04 08 1F',
  '+': '00 04 04 1F 04 04 00', '−': '00 00 00 1F 00 00 00', '-': '00 00 00 1F 00 00 00', '×': '00 11 0A 04 0A 11 00',
  '÷': '00 04 00 1F 00 04 00', '=': '00 00 1F 00 1F 00 00', '≈': '00 08 15 02 08 15 02', '≠': '02 02 1F 04 1F 08 08',
  '<': '02 04 08 10 08 04 02', '>': '08 04 02 01 02 04 08', '≤': '02 04 08 04 02 00 1F', '≥': '08 04 02 04 08 00 1F',
  '!': '04 04 04 04 04 00 04', '?': '0E 11 01 02 04 00 04', '%': '18 19 02 04 08 13 03', '/': '00 01 02 04 08 10 00',
  '^': '04 0A 11 00 00 00 00', '#': '0A 0A 1F 0A 1F 0A 0A', '&': '0C 12 14 08 15 12 0D', '*': '00 04 15 0E 15 04 00',
  '_': '00 00 00 00 00 00 1F', '|': '04 04 04 04 04 04 04', '~': '00 00 08 15 02 00 00', '@': '0E 11 17 15 17 10 0F',
  '→': '00 04 02 1F 02 04 00', '←': '00 04 08 1F 08 04 00', 'θ': '0E 11 11 1F 11 11 0E', 'μ': '00 00 11 11 13 1D 10',
  'π': '00 00 1F 12 12 12 13', '√': '03 02 02 02 12 0A 04', 'Σ': '1F 10 08 04 08 10 1F', '∠': '00 01 02 04 08 1F 00',
  '◀': '02 06 0E 1E 0E 06 02', '▶': '08 0C 0E 0F 0E 0C 08', '▲': '00 04 0E 1F 00 00 00', '▼': '00 00 00 1F 0E 04 00',
  '⌟': '01 01 01 01 01 01 1F', '⌋': '01 01 01 01 01 01 1F', '•': '00 00 0E 0E 0E 00 00', '·': '00 00 00 04 00 00 00', 'ε': '00 00 0F 10 1E 10 0F',
  'σ': '00 00 0F 12 11 11 0E', 'λ': '10 08 04 0A 11 11 11', 'Ω': '0E 11 11 11 0A 0A 1B', 'ŷ': '04 0A 11 11 0F 01 0E',
  'x̂': '04 0A 00 11 0A 04 0A', '∫': '02 05 04 04 04 14 08', '′': '04 04 08 00 00 00 00', '″': '0A 0A 14 00 00 00 00',
  '∞': '00 00 0A 15 15 0A 00', 'ℓ': '02 05 05 06 04 0C 07', 'Å': '04 00 0E 11 1F 11 11', 'Ʊ': '11 11 11 11 11 0A 04',
  '℃': '18 18 07 08 08 08 07', '℉': '18 18 07 04 06 04 04', '…': '00 00 00 00 00 00 15', '▸': '00 08 0C 0E 0C 08 00',
  '[': '0E 08 08 08 08 08 0E', ']': '0E 02 02 02 02 02 0E', '(': '02 04 08 08 08 04 02', ')': '08 04 02 02 02 04 08',
  '{': '02 04 04 08 04 04 02', '}': '08 04 04 02 04 04 08', ',': '00 00 00 00 0C 04 08', ';': '00 0C 0C 00 0C 04 08',
  '.': '00 00 00 00 00 0C 0C', ':': '00 0C 0C 00 0C 0C 00', "'": '04 04 08 00 00 00 00', '"': '0A 0A 14 00 00 00 00',
  ' ': '00 00 00 00 00 00 00', '𝑒': '00 00 0E 11 1F 10 0E', '𝑖': '04 00 0C 04 04 04 0E', '𝑥': '00 00 11 0A 04 0A 11',
  'ᴇ': '00 00 07 04 06 04 07',
  'ħ': '08 1C 08 0E 09 09 09', 'Φ': '04 0E 15 15 15 0E 04', 'γ': '00 00 11 0A 04 0A 04', 'α': '00 00 0D 12 12 12 0D',
  'τ': '00 00 1F 04 04 05 02',
};

/** Lowered 3 × 5 glyphs for subscripts (rows 2–6 of the cell), used in CONST symbols. */
const LOWERED: Readonly<Record<string, Glyph>> = {
  '₀': ['###', '#.#', '#.#', '#.#', '###'], '₁': ['.#.', '##.', '.#.', '.#.', '###'], '₂': ['###', '..#', '###', '#..', '###'], '₃': ['###', '..#', '.##', '..#', '###'],
  '₉': ['###', '#.#', '###', '..#', '###'], '₋': ['...', '...', '###', '...', '...'],
  'ₚ': ['##.', '#.#', '##.', '#..', '#..'], 'ₙ': ['...', '##.', '#.#', '#.#', '#.#'], 'ₑ': ['.#.', '#.#', '###', '#..', '.##'],
  'ₐ': ['...', '.##', '#.#', '#.#', '.##'], 'ₘ': ['...', '###', '###', '#.#', '#.#'], 'ₖ': ['#..', '#.#', '##.', '##.', '#.#'],
  'ⱼ': ['..#', '...', '..#', '#.#', '.#.'], 'ɴ': ['#.#', '###', '###', '###', '#.#'], 'ʙ': ['##.', '#.#', '##.', '#.#', '##.'],
};

/** Raised 3 × 5 glyphs (rows 0–4 of the cell). */
const RAISED: Readonly<Record<string, Glyph>> = {
  '⁰': ['###', '#.#', '#.#', '#.#', '###'], '¹': ['.#.', '##.', '.#.', '.#.', '###'], '²': ['###', '..#', '###', '#..', '###'],
  '³': ['###', '..#', '.##', '..#', '###'], '⁴': ['#.#', '#.#', '###', '..#', '..#'], '⁵': ['###', '#..', '###', '..#', '###'],
  '⁶': ['###', '#..', '###', '#.#', '###'], '⁷': ['###', '..#', '..#', '.#.', '.#.'], '⁸': ['###', '#.#', '###', '#.#', '###'],
  '⁹': ['###', '#.#', '###', '..#', '###'], '⁻': ['...', '...', '###', '...', '...'], 'ˣ': ['...', '#.#', '.#.', '#.#', '...'],
  'ʳ': ['...', '#.#', '##.', '#..', '#..'], 'ᵍ': ['.##', '#.#', '.##', '..#', '##.'], '°': ['.#.', '#.#', '.#.', '...', '...'],
  'ⁿ': ['...', '##.', '#.#', '#.#', '#.#'], '⁽': ['.#', '#.', '#.', '#.', '.#'], '⁾': ['#.', '.#', '.#', '.#', '#.'],
  '⋅': ['...', '...', '...', '.#.', '...'],
};

function fromHex(spec: string): Glyph {
  return spec.split(' ').map((h) => {
    const v = parseInt(h, 16);
    let row = '';
    for (let b = 4; b >= 0; b--) row += (v >> b) & 1 ? '#' : '.';
    return row;
  });
}

function padRows(g: Glyph): Glyph {
  const w = g[0]?.length ?? 0;
  return [...g, ...Array.from({ length: 7 - g.length }, () => '.'.repeat(w))];
}

/** Side by side, rows aligned. */
function join(a: Glyph, b: Glyph, gap = 0): Glyph {
  return a.map((r, i) => r + '.'.repeat(gap) + (b[i] ?? ''));
}

const cache = new Map<string, Glyph>();

/** The 7-row glyph of one character; unknown characters draw as an empty box. */
export function glyph(ch: string): Glyph {
  const hit = cache.get(ch);
  if (hit) return hit;
  let g: Glyph;
  const raised = RAISED[ch];
  const lowered = LOWERED[ch];
  if (raised) g = padRows(raised);
  else if (lowered) g = [...lowered.map(() => '.'.repeat(lowered[0]?.length ?? 0)).slice(0, 2), ...lowered];
  else if (ch === '∛') g = join(padRows(RAISED['³'] as Glyph).map((r, i) => (i < 5 ? r : '...')), fromHex(HEX['√'] as string).map((r) => r.slice(1)));
  else if (HEX[ch] !== undefined) g = fromHex(HEX[ch] as string);
  else g = ['#####', '#...#', '#...#', '#...#', '#...#', '#...#', '#####'];
  // Narrow punctuation keeps less space around it.
  g = trimNarrow(ch, g);
  cache.set(ch, g);
  return g;
}

const NARROW = new Set(['.', ',', ':', ';', '!', "'", '(', ')', '[', ']', 'i', 'l', '|', '1', '⌟', '⁻']);

function trimNarrow(ch: string, g: Glyph): Glyph {
  if (!NARROW.has(ch) || ch === '1') return g;
  // Drop empty columns at both sides, keeping one column of width at least.
  const w = g[0]?.length ?? 0;
  const used = (x: number) => g.some((r) => r[x] === '#');
  let l = 0;
  let r = w - 1;
  while (l < r && !used(l)) l++;
  while (r > l && !used(r)) r--;
  return g.map((row) => row.slice(l, r + 1));
}

export type FontSize = 'normal' | 'small';

/** Glyph as drawn at a size: Normal is thickened one dot to the right. */
export function sizedGlyph(ch: string, size: FontSize): Glyph {
  const g = glyph(ch);
  if (size === 'small') return g;
  return g.map((row) => {
    let out = '';
    for (let x = 0; x <= row.length; x++) out += row[x] === '#' || row[x - 1] === '#' ? '#' : '.';
    return out;
  });
}

/** A combining mark, drawn over the previous character without moving on. */
export const isCombining = (ch: string): boolean => ch >= '\u0300' && ch <= '\u036f';

/** Horizontal advance of one character: glyph width plus a one-dot gap (none for a combining mark). */
export const advance = (ch: string, size: FontSize): number => (isCombining(ch) ? 0 : (sizedGlyph(ch, size)[0]?.length ?? 0) + 1);

export function textWidth(chars: readonly string[], size: FontSize): number {
  return chars.reduce((w, ch) => w + advance(ch, size), 0);
}
