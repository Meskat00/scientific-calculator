/**
 * Status-bar glyphs: an original 5-dot-high font drawn for this calculator,
 * and fixed x positions so indicators never shift when others light up.
 */
import type { Indicator } from '../machine/view';
import { drawGlyph, type Glyph, type PixelBuffer } from './buffer';

/** The status bar is rows 0–6; glyphs sit on rows 1–5. */
export const STATUS_BAR_HEIGHT = 7;
const GLYPH_TOP = 1;

const MINI: Readonly<Record<string, Glyph>> = {
  S: ['###', '#..', '###', '..#', '###'],
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  O: ['###', '#.#', '#.#', '#.#', '###'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  G: ['###', '#..', '#.#', '#.#', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  C: ['###', '#..', '#..', '#..', '###'],
  E: ['###', '#..', '##.', '#..', '###'],
  i: ['#', '.', '#', '#', '#'],
  s: ['.##', '#..', '.#.', '..#', '##.'],
  p: ['...', '##.', '#.#', '##.', '#..'],
};

const ICONS: Readonly<Record<string, Glyph>> = {
  angle: ['....#', '...#.', '..#..', '.#...', '#####'],
  up: ['.....', '..#..', '.###.', '#####', '.....'],
  down: ['.....', '#####', '.###.', '..#..', '.....'],
  // An original solar-panel mark: a framed 3 × 2 cell grid.
  solar: ['#######', '#..#..#', '#######', '#..#..#', '#######'],
};

/** Busy mark: an original row of three dots, the lit one moving left to right. */
export function drawBusy(buf: PixelBuffer, phase: number): void {
  const lit = ((phase % 3) + 3) % 3;
  for (let i = 0; i < 3; i++) {
    const x = 150 + i * 5;
    const g: Glyph = i === lit ? ['###', '###', '###'] : ['...', '.#.', '...'];
    drawGlyph(buf, g, x, GLYPH_TOP + 1);
  }
}

function text(s: string): Glyph[] {
  return [...s].map((ch) => {
    const g = MINI[ch];
    if (!g) throw new Error(`No status glyph for ${ch}`);
    return g;
  });
}

function word(buf: PixelBuffer, glyphs: Glyph[], x: number): void {
  let cx = x;
  for (const g of glyphs) cx += drawGlyph(buf, g, cx, GLYPH_TOP) + 1;
}

/** Fixed slot (x position) and drawing of each indicator. */
const SLOTS: Readonly<Record<Indicator, { x: number; draw: (b: PixelBuffer, x: number) => void }>> = {
  S: { x: 1, draw: (b, x) => word(b, text('S'), x) },
  A: { x: 6, draw: (b, x) => word(b, text('A'), x) },
  M: { x: 11, draw: (b, x) => word(b, text('M'), x) },
  STO: { x: 18, draw: (b, x) => word(b, text('STO'), x) },
  D: { x: 32, draw: (b, x) => word(b, text('D'), x) },
  R: { x: 32, draw: (b, x) => word(b, text('R'), x) },
  G: { x: 32, draw: (b, x) => word(b, text('G'), x) },
  FIX: { x: 38, draw: (b, x) => word(b, text('FIX'), x) },
  SCI: { x: 38, draw: (b, x) => word(b, text('SCI'), x) },
  E: { x: 52, draw: (b, x) => word(b, text('E'), x) },
  i: { x: 58, draw: (b, x) => word(b, text('i'), x) },
  '∠': { x: 58, draw: (b, x) => drawGlyph(b, ICONS.angle ?? [], x, GLYPH_TOP) },
  Disp: { x: 66, draw: (b, x) => word(b, text('Disp'), x) },
  '▲': { x: 170, draw: (b, x) => drawGlyph(b, ICONS.up ?? [], x, GLYPH_TOP) },
  '▼': { x: 176, draw: (b, x) => drawGlyph(b, ICONS.down ?? [], x, GLYPH_TOP) },
  solar: { x: 184, draw: (b, x) => drawGlyph(b, ICONS.solar ?? [], x, GLYPH_TOP) },
};

export function drawStatusBar(buf: PixelBuffer, indicators: ReadonlySet<Indicator>): void {
  for (const ind of indicators) {
    const slot = SLOTS[ind];
    slot.draw(buf, slot.x);
  }
}
