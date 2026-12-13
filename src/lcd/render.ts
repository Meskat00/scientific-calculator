/** Draw a ScreenModel into a fresh 192 × 63 pixel buffer. */
import type { Body, ScreenModel } from '../machine/view';
import { LCD_HEIGHT, LCD_WIDTH, PixelBuffer, drawGlyph } from './buffer';
import { drawBusy, drawStatusBar } from './status';
import { advance, isCombining, sizedGlyph, textWidth, type FontSize } from './font';
import { caretAt, layoutMath } from './layout';
import { ICON_H, ICON_W, drawIcon } from './icons';
import { APPS } from '../apps/apps';
import { MENU_COLS, MENU_LABELS, MENU_ROWS_SHOWN } from '../machine/system';
import { CONTRAST_MAX } from '../machine/settings';

/** Body layout: first text row, line pitches, and the font cell height. */
export const BODY_TOP = 9;
export const PITCH: Readonly<Record<FontSize, number>> = { normal: 12, small: 9 };
const CELL_HEIGHT = 7;

export interface RenderOptions {
  /** Draw the input cursor (it blinks: the UI alternates this). */
  readonly cursorOn?: boolean;
  /** A long calculation is running: draw the busy mark at this animation phase. */
  readonly busy?: number;
}

/** Draw text from x; returns the x after it. */
export function drawText(buf: PixelBuffer, chars: readonly string[], x: number, y: number, size: FontSize): number {
  let cx = x;
  let last = x;
  for (const ch of chars) {
    if (isCombining(ch)) {
      drawGlyph(buf, sizedGlyph(ch, size), last, y);
      continue;
    }
    drawGlyph(buf, sizedGlyph(ch, size), cx, y);
    last = cx;
    cx += advance(ch, size);
  }
  return cx;
}

function drawRight(buf: PixelBuffer, text: string, y: number, size: FontSize, right = LCD_WIDTH - 1): void {
  const chars = [...text];
  drawText(buf, chars, right - textWidth(chars, size) + 1, y, size);
}

function fillRect(buf: PixelBuffer, x: number, y: number, w: number, h: number, on = true): void {
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) buf.set(x + dx, y + dy, on);
}

function invertRect(buf: PixelBuffer, x: number, y: number, w: number, h: number): void {
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) buf.set(x + dx, y + dy, !buf.get(x + dx, y + dy));
}

const SCROLL_LEFT = ['..#', '.##', '###', '.##', '..#'];
const SCROLL_RIGHT = ['#..', '##.', '###', '##.', '#..'];

/**
 * The input line, scrolled so the cursor stays in view. Text that runs off
 * an edge is marked with a small arrow there.
 */
function drawInput(buf: PixelBuffer, input: readonly string[], cursor: number | null, shape: string, cursorOn: boolean, y: number, size: FontSize = 'normal'): void {
  const xs: number[] = [0];
  for (const ch of input) xs.push((xs[xs.length - 1] ?? 0) + advance(ch, size));
  const total = xs[xs.length - 1] ?? 0;
  const left = 4;
  const room = LCD_WIDTH - 2 * left;
  const cx = cursor === null ? 0 : (xs[cursor] ?? total);
  // Scroll: keep the cursor (or, with no cursor, the start) in view.
  let offset = 0;
  if (cursor !== null && cx > room - 7) offset = cx - (room - 7);
  if (total + 8 <= room) offset = 0;
  const x0 = left - offset;
  input.forEach((ch, i) => {
    const x = x0 + (xs[isCombining(ch) && i > 0 ? i - 1 : i] ?? 0);
    const w = advance(ch, size);
    if (x >= left - 1 && x + w <= LCD_WIDTH - left + 1) drawGlyph(buf, sizedGlyph(ch, size), x, y);
  });
  if (offset > 0) drawGlyph(buf, SCROLL_LEFT, 0, y + 1);
  if (x0 + total > LCD_WIDTH - left + 1) drawGlyph(buf, SCROLL_RIGHT, LCD_WIDTH - 3, y + 1);
  if (cursor === null || !cursorOn) return;
  const x = x0 + cx;
  if (shape === 'bar') fillRect(buf, x - 1, y - 1, 1, CELL_HEIGHT + 2);
  else if (shape === 'underline') fillRect(buf, x, y + CELL_HEIGHT + 1, 6, 1);
  else invertRect(buf, x - 1, y - 1, 7, CELL_HEIGHT + 2);
}

/** MathI input in two dimensions, scrolled sideways to keep the cursor in view. */
function drawMathInput(buf: PixelBuffer, tokens: readonly string[], cursor: number | null, mark: 'Dot' | 'Comma', cursorOn: boolean): void {
  const box = layoutMath(tokens, mark);
  const left = 4;
  const room = LCD_WIDTH - 2 * left;
  const caret = cursor === null ? null : caretAt(box, cursor);
  let offset = 0;
  if (caret && caret.x > room - 7) offset = caret.x - (room - 7);
  if (box.w + 8 <= room) offset = 0;
  const x0 = left - offset;
  const baseline = BODY_TOP + 1 + box.asc - 1;
  // Draw into a scratch buffer, then copy the visible columns.
  const tmp = new PixelBuffer();
  box.draw(tmp, x0, baseline);
  for (let y = BODY_TOP; y < LCD_HEIGHT; y++) for (let x = left - 1; x <= LCD_WIDTH - left; x++) if (tmp.get(x, y)) buf.set(x, y);
  if (offset > 0) drawGlyph(buf, SCROLL_LEFT, 0, baseline - 6);
  if (x0 + box.w > LCD_WIDTH - left + 1) drawGlyph(buf, SCROLL_RIGHT, LCD_WIDTH - 3, baseline - 6);
  if (!caret || !cursorOn) return;
  fillRect(buf, x0 + caret.x - 1, baseline + caret.top, 1, caret.bottom - caret.top + 1);
}

/** Text cut from the right to fit a width, marked with an ellipsis-like dot when cut. */
function fitText(text: string, width: number, size: FontSize): string[] {
  const chars = [...text];
  if (textWidth(chars, size) <= width) return chars;
  while (chars.length > 1 && textWidth([...chars, '…'], size) > width) chars.pop();
  return [...chars, '…'];
}

const GRID_ROWS = 3;
const GRID_COLS = 3;
const GRID_PITCH = 10;

/** A matrix or vector in its bracketed grid: a title, up to 3×3 cells in view, the selected cell's value below. */
function drawGrid(buf: PixelBuffer, body: Extract<Body, { kind: 'grid' }>, cursorOn: boolean): void {
  drawText(buf, [...body.title], 2, BODY_TOP + 1, 'small');
  const rows = body.cells.length;
  const cols = body.cells[0]?.length ?? 0;
  const top = Math.max(0, Math.min(body.sel.r - GRID_ROWS + 1, rows - GRID_ROWS));
  const left = Math.max(0, Math.min(body.sel.c - GRID_COLS + 1, cols - GRID_COLS));
  const shownCols = Math.min(cols, GRID_COLS);
  const shownRows = Math.min(rows, GRID_ROWS);
  const x0 = 8;
  const colW = Math.floor((LCD_WIDTH - 2 * x0) / Math.max(shownCols, 2));
  const y0 = BODY_TOP + 11;
  const gridW = colW * shownCols;
  const gridH = GRID_PITCH * shownRows;
  // Brackets: a vertical bar with short serifs on each side.
  for (const [x, dir] of [[x0 - 3, 1], [x0 + gridW + 2, -1]] as const) {
    fillRect(buf, x, y0 - 1, 1, gridH);
    buf.set(x + dir, y0 - 1);
    buf.set(x + dir, y0 + gridH - 2);
  }
  for (let r = 0; r < shownRows; r++) {
    for (let c = 0; c < shownCols; c++) {
      const text = body.cells[top + r]?.[left + c] ?? '';
      const chars = fitText(text, colW - 4, 'small');
      const x = x0 + c * colW;
      const y = y0 + r * GRID_PITCH;
      const w = textWidth(chars, 'small');
      drawText(buf, chars, x + colW - 3 - w, y, 'small');
      if (top + r === body.sel.r && left + c === body.sel.c) invertRect(buf, x + colW - 5 - w, y - 1, w + 4, GRID_PITCH - 1);
    }
  }
  if (top > 0) drawGlyph(buf, ['.#.', '###'], LCD_WIDTH - 4, y0 - 2);
  if (top + GRID_ROWS < rows) drawGlyph(buf, ['###', '.#.'], LCD_WIDTH - 4, y0 + gridH - 3);
  if (left > 0) drawGlyph(buf, SCROLL_LEFT, 0, y0 + 2);
  if (left + GRID_COLS < cols) drawGlyph(buf, SCROLL_RIGHT, LCD_WIDTH - 3, y0 + 2);
  // The selected cell's value (or the number being typed) on the bottom line.
  fillRect(buf, 0, LCD_HEIGHT - 12, LCD_WIDTH, 1);
  drawInput(buf, body.bottom, body.cursor, 'bar', cursorOn, LCD_HEIGHT - 9);
}

const SHEET_ROWS = 3;
const SHEET_PITCH = 10;

/** A data editor: column heads, up to 3 numbered rows in view, the selected cell's value or entry below. */
function drawSheet(buf: PixelBuffer, body: Extract<Body, { kind: 'sheet' }>, cursorOn: boolean): void {
  const rows = body.rows.length;
  const cols = body.heads.length;
  const top = Math.max(0, Math.min(body.sel.r - SHEET_ROWS + 1, rows - SHEET_ROWS));
  const x0 = 13;
  const colW = Math.floor((LCD_WIDTH - x0 - 4) / Math.max(cols, 2));
  const y0 = BODY_TOP + 1;
  // Heads, centred over their columns, with a rule under them.
  body.heads.forEach((h, c) => {
    const chars = [...h];
    drawText(buf, chars, x0 + c * colW + ((colW - textWidth(chars, 'small')) >> 1), y0, 'small');
  });
  fillRect(buf, x0 - 1, y0 + 8, colW * cols + 1, 1);
  for (let c = 0; c <= cols; c++) fillRect(buf, x0 - 1 + c * colW, y0, 1, 9 + SHEET_PITCH * SHEET_ROWS);
  for (let r = 0; r < Math.min(rows, SHEET_ROWS); r++) {
    const row = top + r;
    const y = y0 + 11 + r * SHEET_PITCH;
    const num = [...String(row + 1)];
    drawText(buf, num, x0 - 3 - textWidth(num, 'small'), y, 'small');
    for (let c = 0; c < cols; c++) {
      const chars = fitText(body.rows[row]?.[c] ?? '', colW - 4, 'small');
      const w = textWidth(chars, 'small');
      const x = x0 + c * colW;
      drawText(buf, chars, x + colW - 3 - w, y, 'small');
      if (row === body.sel.r && c === body.sel.c) invertRect(buf, x + 1, y - 1, colW - 2, SHEET_PITCH - 1);
    }
  }
  if (top > 0) drawGlyph(buf, ['.#.', '###'], 2, y0 + 1);
  if (top + SHEET_ROWS < rows) drawGlyph(buf, ['###', '.#.'], 2, y0 + 9 + SHEET_PITCH * SHEET_ROWS - 3);
  fillRect(buf, 0, LCD_HEIGHT - 12, LCD_WIDTH, 1);
  drawInput(buf, body.bottom, body.cursor, 'bar', cursorOn, LCD_HEIGHT - 9);
}

/** Named values, one to a line: the selected label is inverted and its value replaced by the entry while typing. */
function drawForm(buf: PixelBuffer, body: Extract<Body, { kind: 'form' }>, cursorOn: boolean): void {
  const n = body.labels.length;
  const shown = 4;
  const top = Math.max(0, Math.min(body.sel - shown + 1, n - shown));
  const labelW = Math.max(...body.labels.map((l) => textWidth([...l], 'normal'))) + 4;
  for (let i = 0; i < Math.min(n, shown); i++) {
    const k = top + i;
    const y = BODY_TOP + 1 + i * PITCH.normal;
    const label = [...(body.labels[k] ?? '')];
    drawText(buf, label, 2, y, 'normal');
    drawText(buf, [':'], labelW, y, 'normal');
    if (k === body.sel) invertRect(buf, 1, y - 1, labelW - 2, CELL_HEIGHT + 2);
    const x = labelW + 6;
    if (k === body.sel && body.entry) {
      const end = drawText(buf, body.entry, x, y, 'normal');
      const at = body.cursor === null ? end : x + textWidth(body.entry.slice(0, body.cursor), 'normal');
      if (cursorOn) fillRect(buf, at - 1, y - 1, 1, CELL_HEIGHT + 2);
    } else drawRight(buf, body.values[k] ?? '', y, 'normal', LCD_WIDTH - 5);
  }
  if (top > 0) drawGlyph(buf, ['.#.', '###'], LCD_WIDTH - 4, BODY_TOP);
  if (top + shown < n) drawGlyph(buf, ['###', '.#.'], LCD_WIDTH - 4, LCD_HEIGHT - 3);
}

/**
 * A QR code over the whole LCD (no status bar): Version 11 (61 modules) at
 * one dot a module, Version 3 (29) at two. The code sits left of centre;
 * which code of how many, and ▲ ▼ when there are more, go on the right.
 */
function drawQr(buf: PixelBuffer, body: Extract<Body, { kind: 'qr' }>): void {
  const n = body.modules.length;
  const scale = Math.max(1, Math.floor((LCD_HEIGHT - 2) / n));
  const size = n * scale;
  const x0 = (LCD_WIDTH - size) >> 1;
  const y0 = (LCD_HEIGHT - size) >> 1;
  body.modules.forEach((row, y) => row.forEach((dark, x) => { if (dark) fillRect(buf, x0 + x * scale, y0 + y * scale, scale, scale); }));
  if (body.count > 1) {
    drawRight(buf, `${body.page + 1}/${body.count}`, (LCD_HEIGHT - CELL_HEIGHT) >> 1, 'normal', LCD_WIDTH - 3);
    if (body.page > 0) drawGlyph(buf, ['.#.', '###'], LCD_WIDTH - 10, 12);
    if (body.page + 1 < body.count) drawGlyph(buf, ['###', '.#.'], LCD_WIDTH - 10, LCD_HEIGHT - 14);
  }
}

function drawBody(buf: PixelBuffer, body: Body, opts: RenderOptions): void {
  switch (body.kind) {
    case 'blank':
      return;
    case 'calc': {
      if (body.tag) drawText(buf, [...body.tag], 2, LCD_HEIGHT - 2 - CELL_HEIGHT, 'small');
      if (body.math) {
        drawMathInput(buf, body.math.tokens, body.math.cursor, body.math.decimalMark, opts.cursorOn ?? true);
      } else drawInput(buf, body.input, body.cursor, body.cursorShape, opts.cursorOn ?? true, BODY_TOP + 1, body.small ? 'small' : 'normal');
      if (body.mathResult) {
        const box = layoutMath(body.mathResult, body.math?.decimalMark ?? 'Dot');
        box.draw(buf, LCD_WIDTH - 3 - box.w + 1, LCD_HEIGHT - 2 - box.desc);
        return;
      }
      const n = body.results.length;
      const rs: FontSize = body.small ? 'small' : 'normal';
      body.results.forEach((line, i) => drawRight(buf, line, LCD_HEIGHT - 2 - CELL_HEIGHT - (n - 1 - i) * PITCH[rs], rs, LCD_WIDTH - 3));
      return;
    }
    case 'appmenu': {
      // Title bar with the selected app's name, then two rows of icons.
      fillRect(buf, 0, BODY_TOP, LCD_WIDTH, 9);
      const name = [...body.name];
      const tx = (LCD_WIDTH - textWidth(name, 'normal')) >> 1;
      let cx = tx;
      for (const ch of name) {
        const g = sizedGlyph(ch, 'normal');
        g.forEach((row, gy) => [...row].forEach((d, gx) => { if (d === '#') buf.set(cx + gx, BODY_TOP + 1 + gy, false); }));
        cx += advance(ch, 'normal');
      }
      const colW = LCD_WIDTH / MENU_COLS;
      for (let r = 0; r < MENU_ROWS_SHOWN; r++) {
        for (let c = 0; c < MENU_COLS; c++) {
          const i = (body.top + r) * MENU_COLS + c;
          const app = APPS[i];
          if (!app) continue;
          drawIcon(buf, app.id, MENU_LABELS[i] ?? '', c * colW + ((colW - ICON_W) >> 1), BODY_TOP + 11 + r * (ICON_H + 1), i === body.sel);
        }
      }
      return;
    }
    case 'contrast': {
      drawText(buf, [...'CONTRAST'], 4, BODY_TOP + 1, 'normal');
      drawText(buf, [...'LIGHT'], 4, BODY_TOP + 15, 'small');
      drawRight(buf, 'DARK', BODY_TOP + 15, 'small', LCD_WIDTH - 5);
      // A bar of steps, filled up to the current level.
      const steps = CONTRAST_MAX;
      const w = 14;
      const x0 = (LCD_WIDTH - steps * w) >> 1;
      const y0 = BODY_TOP + 27;
      for (let i = 0; i < steps; i++) {
        const x = x0 + i * w;
        for (let dx = 0; dx < w - 2; dx++) { buf.set(x + dx, y0); buf.set(x + dx, y0 + 8); }
        for (let dy = 0; dy <= 8; dy++) { buf.set(x, y0 + dy); buf.set(x + w - 3, y0 + dy); }
        if (i < body.level) fillRect(buf, x + 2, y0 + 2, w - 6, 5);
      }
      drawText(buf, [...'[◀][▶]'], 4, BODY_TOP + 42, 'small');
      drawRight(buf, '[AC]:Back', BODY_TOP + 42, 'small', LCD_WIDTH - 5);
      return;
    }
    case 'grid':
      drawGrid(buf, body, opts.cursorOn ?? true);
      return;
    case 'sheet':
      drawSheet(buf, body, opts.cursorOn ?? true);
      return;
    case 'form':
      drawForm(buf, body, opts.cursorOn ?? true);
      return;
    case 'error': {
      drawText(buf, [...body.title], 4, BODY_TOP + 1, 'normal');
      body.hints.forEach((h, i) => drawText(buf, [...h], 4, BODY_TOP + 1 + (i + 2) * PITCH.small + 4, 'normal'));
      return;
    }
    case 'qr':
      drawQr(buf, body);
      return;
    case 'list': {
      const size: FontSize = body.small ? 'small' : 'normal';
      body.lines.forEach((line, i) => drawText(buf, [...line], 2, BODY_TOP + i * PITCH[size], size));
      if (body.up) drawGlyph(buf, ['.#.', '###'], LCD_WIDTH - 4, BODY_TOP);
      if (body.down) drawGlyph(buf, ['###', '.#.'], LCD_WIDTH - 4, LCD_HEIGHT - 3);
      return;
    }
  }
}

export function renderScreen(model: ScreenModel, opts: RenderOptions = {}): PixelBuffer {
  const buf = new PixelBuffer();
  if (!model.on) return buf; // power off: every dot clear
  if (model.body.kind !== 'qr') drawStatusBar(buf, model.indicators);
  drawBody(buf, model.body, opts);
  if (opts.busy !== undefined) drawBusy(buf, opts.busy);
  return buf;
}
