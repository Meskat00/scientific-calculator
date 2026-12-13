/**
 * Paint a pixel buffer onto a canvas with integer, nearest-neighbour scaling.
 * Contrast sets how dark a lit dot is. Floats here are pixel layout only.
 */
import { LCD_HEIGHT, LCD_WIDTH, type PixelBuffer } from './buffer';
import { CONTRAST_MAX, CONTRAST_MIN } from '../machine/settings';

/** The LCD's glass colour; the faceplate drawing uses the same (LCD_GLASS). */
const BACKGROUND: readonly [number, number, number] = [196, 206, 186];
export const LCD_GLASS = `rgb(${BACKGROUND.join(',')})`;
const INK: readonly [number, number, number] = [24, 30, 22];

/** Largest integer scale that fits `maxWidth` CSS pixels (at least 1). */
export function fitScale(maxWidth: number): number {
  return Math.max(1, Math.floor(maxWidth / LCD_WIDTH));
}

/** Fraction of full ink a lit dot gets at a contrast step. */
export function inkLevel(contrast: number): number {
  const c = Math.min(CONTRAST_MAX, Math.max(CONTRAST_MIN, contrast));
  return 0.45 + (0.55 * (c - CONTRAST_MIN)) / (CONTRAST_MAX - CONTRAST_MIN);
}

/**
 * The RGBA pixels of the LCD at an integer scale. `gaps: false` paints solid
 * dots (used for QR codes, so cameras read them cleanly).
 */
export function lcdPixels(buf: PixelBuffer, scale: number, contrast: number, gaps = true): Uint8ClampedArray {
  const w = LCD_WIDTH * scale;
  const h = LCD_HEIGHT * scale;
  const data = new Uint8ClampedArray(w * h * 4);
  const k = inkLevel(contrast);
  const dot = INK.map((c, i) => Math.round((BACKGROUND[i] ?? 0) + (c - (BACKGROUND[i] ?? 0)) * k));
  // A one-pixel gap between dots at larger scales gives a dot-matrix look.
  const gap = gaps && scale >= 4 ? 1 : 0;
  for (let py = 0; py < h; py++) {
    const y = Math.floor(py / scale);
    const inGapY = gap > 0 && py % scale === scale - 1;
    for (let px = 0; px < w; px++) {
      const x = Math.floor(px / scale);
      const inGap = inGapY || (gap > 0 && px % scale === scale - 1);
      const lit = !inGap && buf.get(x, y) === 1;
      const col = lit ? dot : BACKGROUND;
      const o = (py * w + px) * 4;
      data[o] = col[0] ?? 0;
      data[o + 1] = col[1] ?? 0;
      data[o + 2] = col[2] ?? 0;
      data[o + 3] = 255;
    }
  }
  return data;
}

export function paint(canvas: HTMLCanvasElement, buf: PixelBuffer, scale: number, contrast: number, gaps = true): void {
  const w = LCD_WIDTH * scale;
  const h = LCD_HEIGHT * scale;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return; // headless DOM without canvas support
  const img = ctx.createImageData(w, h);
  img.data.set(lcdPixels(buf, scale, contrast, gaps));
  ctx.putImageData(img, 0, 0);
}
