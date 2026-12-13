/**
 * The LineI editor: insert and overwrite,
 * DEL, cursor wrap, the byte budget and the cursor shapes.
 * Written before src/editor/line.ts (ground rule 5).
 */
import { describe, expect, it } from 'vitest';
import {
  EMPTY_LINE, INPUT_BYTES, cursorShape, del, insert, moveLeft, moveRight, toggleInsert, type LineEditor,
} from '../../src/editor/line';
import { lineChars } from '../../src/editor/display';

const typed = (...tokens: string[]): LineEditor => tokens.reduce((e, t) => insert(e, [t]), EMPTY_LINE);

describe('line editor', () => {
  it('inserts at the cursor and moves it on', () => {
    const e = typed('digit.1', 'digit.2');
    expect(e.tokens).toEqual(['digit.1', 'digit.2']);
    expect(e.cursor).toBe(2);
    const f = insert(moveLeft(e), ['add']);
    expect(f.tokens).toEqual(['digit.1', 'add', 'digit.2']);
    expect(f.cursor).toBe(2);
  });

  it('DEL removes the token left of the cursor in insert mode', () => {
    const e = moveLeft(typed('digit.1', 'digit.2', 'digit.3'));
    const f = del(e);
    expect(f.tokens).toEqual(['digit.1', 'digit.3']);
    expect(f.cursor).toBe(1);
    expect(del(EMPTY_LINE)).toEqual(EMPTY_LINE);
  });

  it('wraps the cursor at both ends', () => {
    const e = typed('digit.1', 'digit.2');
    expect(moveRight(e).cursor).toBe(0);
    expect(moveLeft(moveRight(e)).cursor).toBe(2);
  });

  it('INS toggles overwrite, which replaces the token at the cursor and changes the cursor shape', () => {
    const e = toggleInsert(moveLeft(moveLeft(typed('digit.1', 'digit.2', 'digit.3'))));
    expect(e.overwrite).toBe(true);
    expect(cursorShape(e)).toBe('underline');
    const f = insert(e, ['digit.9']);
    expect(f.tokens).toEqual(['digit.1', 'digit.9', 'digit.3']);
    // DEL in overwrite mode removes the token at the cursor.
    expect(del(moveLeft(f)).tokens).toEqual(['digit.1', 'digit.3']);
    // At the end, overwrite appends.
    expect(insert(toggleInsert(typed('digit.1')), ['digit.2']).tokens).toEqual(['digit.1', 'digit.2']);
    expect(cursorShape(toggleInsert(e))).toBe('bar');
  });

  it(`holds ${INPUT_BYTES} bytes, with a block cursor when 10 or fewer remain`, () => {
    let e = EMPTY_LINE;
    for (let i = 0; i < 88; i++) e = insert(e, ['digit.1']);
    expect(cursorShape(e)).toBe('bar');
    e = insert(e, ['digit.1']);
    expect(cursorShape(e)).toBe('block');
    for (let i = 0; i < 20; i++) e = insert(e, ['digit.1']);
    expect(e.tokens).toHaveLength(INPUT_BYTES);
  });

  it('shows tokens as the LCD writes them', () => {
    expect(lineChars(['sin', 'digit.3', 'digit.0', 'rparen', 'mul', 'pi', 'square']).join('')).toBe('sin(30)×π²');
    expect(lineChars(['neg', 'digit.2', 'sub', 'var.A', 'inverse', 'npr', 'digit.1', 'frac', 'digit.2']).join('')).toBe('⁻2−A⁻¹P1⌟2');
    expect(lineChars(['log', 'digit.2', 'comma', 'digit.8', 'colon', 'ans', 'exp10', 'digit.3']).join('')).toBe('log(2,8:Ansᴇ3');
    expect(lineChars(['comma'], 'Comma').join('')).toBe(';');
  });
});
