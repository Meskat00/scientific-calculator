/** A 192 × 63 monochrome pixel buffer: 1 = dark dot, 0 = clear. */
export const LCD_WIDTH = 192;
export const LCD_HEIGHT = 63;

export class PixelBuffer {
  readonly width = LCD_WIDTH;
  readonly height = LCD_HEIGHT;
  readonly data = new Uint8Array(LCD_WIDTH * LCD_HEIGHT);

  get(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    return this.data[y * this.width + x] ?? 0;
  }

  set(x: number, y: number, on = true): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    this.data[y * this.width + x] = on ? 1 : 0;
  }

  /** Number of dark dots. */
  count(): number {
    let n = 0;
    for (const v of this.data) n += v;
    return n;
  }

  /** FNV-1a hash of the dots, for LCD snapshot tests. */
  hash(): string {
    let h = 0x811c9dc5;
    for (const v of this.data) {
      h ^= v;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  }

  /** ASCII art of a region, for readable test failures. */
  toAscii(x0 = 0, y0 = 0, w = this.width, h = this.height): string {
    const rows: string[] = [];
    for (let y = y0; y < y0 + h; y++) {
      let row = '';
      for (let x = x0; x < x0 + w; x++) row += this.get(x, y) ? '#' : '.';
      rows.push(row);
    }
    return rows.join('\n');
  }
}

/** A glyph as rows of '#' (dot) and '.' (clear). */
export type Glyph = readonly string[];

export function drawGlyph(buf: PixelBuffer, g: Glyph, x: number, y: number): number {
  g.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx++) if (row[dx] === '#') buf.set(x + dx, y + dy);
  });
  return Math.max(0, ...g.map((r) => r.length));
}
