// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { KEYS } from '../../src/keys/keys';
import { FACE_H, FACE_ORDER, FACE_W, LCD_BOX, PAD, faceSvg, keyBoxes, type Box } from '../../src/ui/face-art';
import { buildFaceplate } from '../../src/ui/faceplate';

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('faceplate drawing (M12)', () => {
  const boxes = keyBoxes();

  it('draws every key of the key table, once, in tab order', () => {
    expect(new Set(FACE_ORDER).size).toBe(FACE_ORDER.length);
    expect([...FACE_ORDER].sort()).toEqual(KEYS.map((k) => k.id).sort());
    for (const id of FACE_ORDER) expect(boxes.has(id), id).toBe(true);
  });

  it('keeps every key inside the body and below the LCD window', () => {
    for (const [id, b] of boxes) {
      expect(b.x, id).toBeGreaterThanOrEqual(0);
      expect(b.y, id).toBeGreaterThanOrEqual(LCD_BOX.y + LCD_BOX.h);
      expect(b.x + b.w, id).toBeLessThanOrEqual(FACE_W);
      expect(b.y + b.h, id).toBeLessThanOrEqual(FACE_H);
    }
  });

  it('gives no two keys overlapping press areas', () => {
    const list = [...boxes];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const [a, ab] = list[i] ?? ['', LCD_BOX];
        const [b, bb] = list[j] ?? ['', LCD_BOX];
        expect(overlaps(ab, bb), `${a} / ${b}`).toBe(false);
      }
    }
  });

  it('puts the four cursor keys around the pad centre', () => {
    const c = (id: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT'): { x: number; y: number } => {
      const b = boxes.get(id);
      if (!b) throw new Error(id);
      return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    };
    expect(c('UP').y).toBeLessThan(PAD.cy);
    expect(c('DOWN').y).toBeGreaterThan(PAD.cy);
    expect(c('LEFT').x).toBeLessThan(PAD.cx);
    expect(c('RIGHT').x).toBeGreaterThan(PAD.cx);
  });

  it('is our own drawing: no image files, no outside links, our own brand', () => {
    const svg = faceSvg();
    expect(svg).not.toMatch(/<image|href="http|xlink:href="(?!#)|@import|url\((?!#)/);
    expect(svg).toContain('Physicist');
    expect(svg).toContain('aria-hidden="true"');
  });

  it('lays one button over each drawn key and passes clicks on', () => {
    const root = document.createElement('div');
    const onKey = vi.fn();
    const face = buildFaceplate(root, onKey);
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('button.key')];
    expect(buttons.map((b) => b.dataset.key)).toEqual(FACE_ORDER);
    face.button('SIN')?.click();
    face.button('EQ')?.click();
    expect(onKey.mock.calls.map((c: unknown[]) => c[0])).toEqual(['SIN', 'EQ']);
    expect(root.querySelector('.screen')).toBe(face.screen);
    expect(face.screen.style.left).toMatch(/%$/);
  });
});
