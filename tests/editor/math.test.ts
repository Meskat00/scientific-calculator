import { describe, expect, it } from 'vitest';
import { EMPTY_LINE } from '../../src/editor/line';
import {
  enclosing, insertTemplate, mathDel, mathInsert, mathLeft, mathRight, mathText, mathVertical, slotRanges, toParserTokens,
} from '../../src/editor/math';

const text = (t: string) => ({ add: '+', mul: '×' } as Record<string, string>)[t] ?? t.replace('digit.', '');

describe('MathI editor (flat tokens with template markers)', () => {
  it('a fraction opens with the cursor in its numerator', () => {
    const e = insertTemplate(EMPTY_LINE, 'frac');
    expect(e.tokens).toEqual(['T:frac', 'sep', 'end']);
    expect(e.cursor).toBe(1);
    expect(enclosing(e.tokens, 1)).toEqual({ open: 0, slot: 0 });
    expect(enclosing(e.tokens, 2)).toEqual({ open: 0, slot: 1 });
    expect(slotRanges(e.tokens, 0)).toEqual([[1, 1], [2, 2]]);
  });

  it('▼ and ▲ move between numerator and denominator, keeping the offset', () => {
    let e = mathInsert(insertTemplate(EMPTY_LINE, 'frac'), ['digit.1', 'digit.2']);
    e = mathVertical(e, 1) ?? e;
    expect(e.cursor).toBe(4); // empty denominator
    e = mathInsert(e, ['digit.3']);
    e = mathVertical(e, -1) ?? e;
    expect(e.cursor).toBe(2); // offset 1 in the numerator
    expect(mathVertical(mathInsert(EMPTY_LINE, ['digit.1']), 1)).toBeNull();
  });

  it('◀ ▶ step one position and wrap at the ends', () => {
    const e = insertTemplate(EMPTY_LINE, 'sqrt');
    expect(mathRight(e).cursor).toBe(2);
    expect(mathRight(mathRight(e)).cursor).toBe(0);
    expect(mathLeft(mathLeft(e)).cursor).toBe(2);
  });

  it('DEL: steps over markers, removes only an empty template', () => {
    let e = mathInsert(insertTemplate(EMPTY_LINE, 'sqrt'), ['digit.9']);
    e = mathRight(e); // after the template
    e = mathDel(e);
    expect(e.cursor).toBe(2);
    expect(e.tokens).toEqual(['T:sqrt', 'digit.9', 'end']);
    e = mathDel(e);
    expect(e.tokens).toEqual(['T:sqrt', 'end']);
    expect(mathDel(e).tokens).toEqual([]);
    const full = { ...insertTemplate(EMPTY_LINE, 'sqrt'), tokens: ['T:sqrt', 'digit.4', 'end'], cursor: 1 };
    expect(mathDel(full).tokens).toEqual(['T:sqrt', 'digit.4', 'end']);
  });

  it('wrap: the template takes what follows the cursor up to an operator', () => {
    const e = { tokens: ['digit.2', 'digit.3', 'add', 'digit.1'], cursor: 0, overwrite: false, wrap: true };
    const w = insertTemplate(e, 'sqrt');
    expect(w.tokens).toEqual(['T:sqrt', 'digit.2', 'digit.3', 'end', 'add', 'digit.1']);
    expect(w.cursor).toBe(4);
    const x = insertTemplate(e, 'xroot');
    expect(x.tokens).toEqual(['T:xroot', 'sep', 'digit.2', 'digit.3', 'end', 'add', 'digit.1']);
    expect(x.cursor).toBe(1); // the empty index slot
  });

  it('emits parser tokens with source positions', () => {
    const toks = ['T:frac', 'digit.1', 'sep', 'digit.2', 'end', 'add', 'T:logab', 'digit.2', 'sep', 'digit.8', 'end'];
    const p = toParserTokens(toks);
    expect(p.tokens).toEqual(['lparen', 'lparen', 'digit.1', 'rparen', 'frac', 'lparen', 'digit.2', 'rparen', 'rparen', 'add', 'logab', 'digit.2', 'comma', 'digit.8', 'rparen']);
    expect(p.source).toEqual([0, 0, 1, 2, 2, 2, 3, 4, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('text form for screen readers', () => {
    const toks = ['T:mixed', 'digit.1', 'sep', 'digit.1', 'sep', 'digit.2', 'end', 'mul', 'T:pow10', 'digit.3', 'end'];
    expect(mathText(toks, text)).toBe('{1}{1}/{2}×10^{3}');
  });

  it('a full input refuses a template', () => {
    const e = { tokens: Array(99).fill('digit.1'), cursor: 99, overwrite: false };
    expect(insertTemplate(e, 'frac').tokens.length).toBe(99);
  });
});
