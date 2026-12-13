/**
 * MENU icons: one 44 × 21 dot picture per app, drawn for this calculator
 *. Each icon has a thin rounded frame, its shortcut key
 * in the top-left corner and a small picture of what the app does.
 */
import { PixelBuffer, drawGlyph } from './buffer';
import { advance, sizedGlyph, textWidth, type FontSize } from './font';
import type { AppId } from '../apps/apps';

export const ICON_W = 44;
export const ICON_H = 21;

function text(buf: PixelBuffer, s: string, x: number, y: number, size: FontSize): void {
  let cx = x;
  for (const ch of s) {
    drawGlyph(buf, sizedGlyph(ch, size), cx, y);
    cx += advance(ch, size);
  }
}

/** Text lines centred in the picture area (x from px to the icon's right edge). */
function lines(buf: PixelBuffer, rows: readonly string[], px: number, x: number, y: number, size: FontSize): void {
  const area = x + ICON_W - 2 - px;
  const h = rows.length * 8 - 1;
  rows.forEach((r, i) => {
    const w = textWidth([...r], size) - 1;
    text(buf, r, px + ((area - w) >> 1), y + ((ICON_H - h) >> 1) + i * 8, size);
  });
}

function hline(buf: PixelBuffer, x0: number, x1: number, y: number): void {
  for (let x = x0; x <= x1; x++) buf.set(x, y);
}
function vline(buf: PixelBuffer, x: number, y0: number, y1: number): void {
  for (let y = y0; y <= y1; y++) buf.set(x, y);
}

type Picture = (buf: PixelBuffer, px: number, x: number, y: number) => void;

const PICTURES: Readonly<Record<AppId, Picture>> = {
  calculate: (b, px, x, y) => lines(b, ['×÷', '+−'], px, x, y, 'normal'),
  complex: (b, px, x, y) => lines(b, ['a+bi'], px, x, y, 'normal'),
  baseN: (b, px, x, y) => lines(b, ['HEX', '0101'], px, x, y, 'small'),
  matrix: (b, px, x, y) => {
    const l = px + 6;
    const r = x + ICON_W - 8;
    vline(b, l, y + 3, y + 17); b.set(l + 1, y + 3); b.set(l + 1, y + 17);
    vline(b, r, y + 3, y + 17); b.set(r - 1, y + 3); b.set(r - 1, y + 17);
    text(b, '1 2', l + 4, y + 3, 'small');
    text(b, '3 4', l + 4, y + 11, 'small');
  },
  vector: (b, px, x, y) => {
    // An arrow from bottom left to top right.
    const x0 = px + 6;
    const y0 = y + 16;
    for (let i = 0; i <= 18; i++) b.set(x0 + i, y0 - Math.round((i * 12) / 18));
    const tx = x0 + 18;
    const ty = y0 - 12;
    hline(b, tx - 4, tx, ty); vline(b, tx, ty, ty + 4);
    text(b, 'v', x0 - 2, y + 4, 'small');
  },
  statistics: (b, px, x, y) => {
    const base = y + 17;
    const heights = [5, 10, 13, 8, 4];
    heights.forEach((h, i) => {
      const bx = px + 5 + i * 5;
      for (let dx = 0; dx < 4; dx++) vline(b, bx + dx, base - h, base);
    });
    hline(b, px + 3, px + 31, base + 1);
  },
  distribution: (b, px, x, y) => {
    // A bell curve over an axis.
    const base = y + 17;
    for (let i = -14; i <= 14; i++) b.set(px + 18 + i, base - Math.round(12 * Math.exp(-(i * i) / 40)));
    hline(b, px + 2, px + 34, base + 1);
  },
  spreadsheet: (b, px, x, y) => {
    const l = px + 3;
    const t = y + 3;
    for (let r = 0; r <= 3; r++) hline(b, l, l + 30, t + r * 5);
    for (let c = 0; c <= 3; c++) vline(b, l + c * 10, t, t + 15);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if ((r + c) % 2 === 0) hline(b, l + c * 10 + 3, l + c * 10 + 6, t + r * 5 + 2);
  },
  table: (b, px, x, y) => {
    text(b, 'x', px + 6, y + 2, 'small');
    text(b, 'f(x)', px + 17, y + 2, 'small');
    hline(b, px + 3, px + 34, y + 10);
    vline(b, px + 13, y + 2, y + 18);
    text(b, '1', px + 6, y + 12, 'small');
    text(b, '1', px + 21, y + 12, 'small');
  },
  equation: (b, px, x, y) => lines(b, ['x²+x', '=0'], px, x, y, 'normal'),
  inequality: (b, px, x, y) => lines(b, ['x²>0'], px, x, y, 'normal'),
  ratio: (b, px, x, y) => lines(b, ['A:B'], px, x, y, 'normal'),
};

/** Draw one icon at (x, y); `label` is its shortcut key; `selected` draws it inverted. */
export function drawIcon(buf: PixelBuffer, app: AppId, label: string, x: number, y: number, selected: boolean): void {
  // Rounded frame.
  hline(buf, x + 1, x + ICON_W - 2, y);
  hline(buf, x + 1, x + ICON_W - 2, y + ICON_H - 1);
  vline(buf, x, y + 1, y + ICON_H - 2);
  vline(buf, x + ICON_W - 1, y + 1, y + ICON_H - 2);
  text(buf, label, x + 2, y + 2, 'small');
  const px = x + 2 + advance(label, 'small');
  PICTURES[app](buf, px, x, y);
  if (selected) {
    for (let dy = 1; dy < ICON_H - 1; dy++) for (let dx = 1; dx < ICON_W - 1; dx++) buf.set(x + dx, y + dy, !buf.get(x + dx, y + dy));
  }
}
