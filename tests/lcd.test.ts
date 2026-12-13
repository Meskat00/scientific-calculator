import { describe, expect, it } from 'vitest';
import { LCD_HEIGHT, LCD_WIDTH, PixelBuffer } from '../src/lcd/buffer';
import { renderScreen } from '../src/lcd/render';
import { STATUS_BAR_HEIGHT, drawStatusBar } from '../src/lcd/status';
import { fitScale, inkLevel } from '../src/lcd/canvas';
import { INITIAL_STATE, pressAll } from '../src/machine/machine';
import { INDICATOR_ORDER, screenOf, type Indicator } from '../src/machine/view';
import type { KeyId } from '../src/keys/keys';

const render = (keys: KeyId[] = [], over = {}) => renderScreen(screenOf(pressAll({ ...INITIAL_STATE, ...over }, keys)));

describe('LCD buffer', () => {
  it('is 192 × 63 dots', () => {
    const b = new PixelBuffer();
    expect([b.width, b.height, b.data.length]).toEqual([192, 63, 192 * 63]);
    expect([LCD_WIDTH, LCD_HEIGHT]).toEqual([192, 63]);
  });

  it('ignores dots outside the screen', () => {
    const b = new PixelBuffer();
    b.set(-1, 0);
    b.set(192, 5);
    b.set(3, 63);
    expect(b.count()).toBe(0);
  });
});

describe('screen rendering', () => {
  it('is fully clear when off', () => {
    expect(render(['SHIFT', 'AC']).count()).toBe(0);
  });

  const bodyDots = (b: PixelBuffer) => {
    let n = 0;
    for (let y = STATUS_BAR_HEIGHT; y < LCD_HEIGHT; y++) for (let x = 0; x < LCD_WIDTH; x++) n += b.get(x, y);
    return n;
  };

  it('shows only the cursor bar on an empty input, and nothing when it blinks off', () => {
    const model = screenOf(INITIAL_STATE);
    expect(bodyDots(renderScreen(model, { cursorOn: true }))).toBe(9);
    expect(bodyDots(renderScreen(model, { cursorOn: false }))).toBe(0);
  });

  it('draws the input at the top left and the result at the bottom right', () => {
    const b = render(['D1', 'ADD', 'D2', 'EQ']);
    const rowsWith = (x0: number, x1: number) => {
      const ys: number[] = [];
      for (let y = STATUS_BAR_HEIGHT; y < LCD_HEIGHT; y++) for (let x = x0; x < x1; x++) if (b.get(x, y)) { ys.push(y); break; }
      return ys;
    };
    expect(Math.max(...rowsWith(0, 40))).toBeLessThan(20);
    expect(Math.min(...rowsWith(170, 192))).toBeGreaterThan(45);
  });

  it('gives every indicator its own dots, except those that share a slot', () => {
    const shared: Indicator[][] = [['D', 'R', 'G'], ['FIX', 'SCI'], ['i', '∠']];
    const sameSlot = (a: Indicator, b: Indicator) => shared.some((g) => g.includes(a) && g.includes(b));
    const dots = new Map<Indicator, Set<number>>();
    for (const ind of INDICATOR_ORDER) {
      const b = new PixelBuffer();
      drawStatusBar(b, new Set([ind]));
      expect(b.count(), ind).toBeGreaterThan(0);
      dots.set(ind, new Set([...b.data.keys()].filter((i) => b.data[i])));
    }
    for (const a of INDICATOR_ORDER) {
      for (const c of INDICATOR_ORDER) {
        if (a === c || sameSlot(a, c)) continue;
        const overlap = [...(dots.get(a) ?? [])].filter((i) => dots.get(c)?.has(i));
        expect(overlap, `${a} vs ${c}`).toHaveLength(0);
      }
    }
  });

  // Pixel snapshots: the ASCII art of the status bar plus a hash of the whole screen.
  const snap = (b: PixelBuffer) => ({ hash: b.hash(), status: '\n' + b.toAscii(0, 0, LCD_WIDTH, STATUS_BAR_HEIGHT) + '\n' });
  it('snapshot: default', () => expect(snap(render())).toMatchSnapshot());
  it('snapshot: SHIFT', () => expect(snap(render(['SHIFT']))).toMatchSnapshot());
  it('snapshot: ALPHA', () => expect(snap(render(['ALPHA']))).toMatchSnapshot());
  it('snapshot: STO', () => expect(snap(render(['STO']))).toMatchSnapshot());
  const body = (b: PixelBuffer) => '\n' + b.toAscii(0, STATUS_BAR_HEIGHT, LCD_WIDTH, LCD_HEIGHT - STATUS_BAR_HEIGHT).replace(/\.+$/gm, '') + '\n';
  it('snapshot: 1+2=', () => expect(body(render(['D1', 'ADD', 'D2', 'EQ']))).toMatchSnapshot());
  it('snapshot: error screen', () => expect(body(render(['D1', 'DIV', 'D0', 'EQ']))).toMatchSnapshot());
  it('snapshot: OPTN menu', () => expect(body(render(['OPTN']))).toMatchSnapshot());
  it('snapshot: MathI fraction, root and power', () =>
    expect(body(render(['FRAC', 'D1', 'DOWN', 'D2', 'RIGHT', 'ADD', 'SQRT', 'D8', 'RIGHT', 'ADD', 'D2', 'POWER', 'D3']))).toMatchSnapshot());
  it('snapshot: MathI empty fraction', () => expect(body(render(['FRAC']))).toMatchSnapshot());
  it('MathI: a fraction stands taller than one text line', () => {
    const rows = (keys: KeyId[]) => {
      const lit = body(render(keys)).split('\n').map((r, i) => (r.includes('#') ? i : -1)).filter((i) => i >= 0);
      return (lit[lit.length - 1] ?? 0) - (lit[0] ?? 0) + 1;
    };
    expect(rows(['FRAC', 'D1', 'DOWN', 'D2'])).toBeGreaterThan(rows(['D1', 'DIV', 'D2']) + 8);
  });
  it('snapshot: every indicator lit', () => {
    const b = new PixelBuffer();
    drawStatusBar(b, new Set(INDICATOR_ORDER.filter((i) => !['R', 'G', 'SCI', '∠'].includes(i))));
    expect(snap(b)).toMatchSnapshot();
  });
});

describe('canvas helpers', () => {
  it('scales by whole numbers only', () => {
    expect(fitScale(100)).toBe(1);
    expect(fitScale(400)).toBe(2);
    expect(fitScale(576)).toBe(3);
  });

  it('darkens dots as contrast rises', () => {
    const levels = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(inkLevel);
    for (let i = 1; i < levels.length; i++) expect(levels[i]).toBeGreaterThan(levels[i - 1] ?? 0);
    expect(inkLevel(0)).toBe(inkLevel(1));
    expect(inkLevel(99)).toBe(1);
  });
});
