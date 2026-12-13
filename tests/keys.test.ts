import { describe, expect, it } from 'vitest';
import { KEYS, keyDef, pcKeySequence, resolveKey, type KeyId, type Layer } from '../src/keys/keys';
import { APPS } from '../src/apps/apps';

/**
 * The keyboard map written out in full: primary, SHIFT and
 * ALPHA legends per key, row by row. "–" is an empty layer.
 */
const SPEC: ReadonlyArray<readonly [KeyId, number, string, string | null, string | null]> = [
  ['SHIFT', 1, 'SHIFT', null, null], ['ALPHA', 1, 'ALPHA', null, null],
  ['UP', 1, '▲', null, null], ['DOWN', 1, '▼', null, null], ['LEFT', 1, '◀', null, null], ['RIGHT', 1, '▶', null, null],
  ['MENU', 1, 'MENU', 'SETUP', null], ['ON', 1, 'ON', null, null],
  ['OPTN', 2, 'OPTN', 'QR', null], ['CALC', 2, 'CALC', 'SOLVE', '='], ['INTEGRAL', 2, '∫▭', 'd/dx▭', ':'], ['X', 2, '𝑥', 'Σ▭', null],
  ['FRAC', 3, '▭/▭', '▭▭/▭', null], ['SQRT', 3, '√▭', '∛▭', null], ['SQUARE', 3, 'x²', 'x³', null],
  ['POWER', 3, 'x▭', '▭√▭', null], ['LOG', 3, 'log', '10▭', null], ['LN', 3, 'ln', 'e▭', null],
  ['NEG', 4, '(−)', 'log▭▭', 'A'], ['DMS', 4, '°′″', 'FACT', 'B'], ['INV', 4, 'x⁻¹', 'x!', 'C'],
  ['SIN', 4, 'sin', 'sin⁻¹', 'D'], ['COS', 4, 'cos', 'cos⁻¹', 'E'], ['TAN', 4, 'tan', 'tan⁻¹', 'F'],
  ['STO', 5, 'STO', 'RECALL', null], ['ENG', 5, 'ENG', '←', null], ['LPAREN', 5, '(', 'Abs', 'y'],
  ['RPAREN', 5, ')', ',', null], ['SD', 5, 'S⇔D', 'a b/c⇔d/c', null], ['MPLUS', 5, 'M+', 'M−', 'M'],
  ['D7', 6, '7', 'CONST', null], ['D8', 6, '8', 'CONV', null], ['D9', 6, '9', 'RESET', null],
  ['DEL', 6, 'DEL', 'INS', 'UNDO'], ['AC', 6, 'AC', 'OFF', null],
  ['D4', 7, '4', null, null], ['D5', 7, '5', null, null], ['D6', 7, '6', null, null], ['MUL', 7, '×', 'nPr', null], ['DIV', 7, '÷', 'nCr', null],
  ['D1', 8, '1', null, null], ['D2', 8, '2', null, null], ['D3', 8, '3', null, null], ['ADD', 8, '+', 'Pol', null], ['SUB', 8, '−', 'Rec', null],
  ['D0', 9, '0', 'Rnd', null], ['DOT', 9, '.', 'Ran#', 'RanInt'], ['EXP', 9, '×10ˣ', 'π', '𝑒'],
  ['ANS', 9, 'Ans', '%', 'PreAns'], ['EQ', 9, '=', '≈', null],
];

describe('key table', () => {
  it('has exactly the 50 keys of the keyboard map, in order', () => {
    expect(KEYS.map((k) => k.id)).toEqual(SPEC.map((r) => r[0]));
    expect(new Set(KEYS.map((k) => k.id)).size).toBe(50);
  });

  it.each(SPEC)('%s: row %i, legends %s / %s / %s', (id, row, primary, shift, alpha) => {
    const k = keyDef(id);
    expect(k.row).toBe(row);
    expect(k.primary.legend).toBe(primary);
    expect(k.shift?.legend ?? null).toBe(shift);
    expect(k.alpha?.legend ?? null).toBe(alpha);
  });

  it('gives every function a unique id per layer', () => {
    const ids = KEYS.flatMap((k) => [k.primary, k.shift, k.alpha].filter(Boolean).map((f) => f?.id));
    // var.x is reachable only from the X key; variables A–F, M, y only by ALPHA.
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('Base-N keys type hex digits A–F and switch bases', () => {
    const hex: Array<[KeyId, string]> = [['NEG', 'A'], ['DMS', 'B'], ['INV', 'C'], ['SIN', 'D'], ['COS', 'E'], ['TAN', 'F']];
    for (const [k, d] of hex) {
      expect(resolveKey(k, 'primary', 'baseN')?.id).toBe(`hex.${d}`);
      expect(resolveKey(k, 'alpha', 'baseN')?.id).toBe(`var.${d}`);
      expect(resolveKey(k, 'primary', 'calculate')?.id).not.toBe(`hex.${d}`);
    }
    expect(resolveKey('SQUARE', 'primary', 'baseN')?.id).toBe('base.DEC');
    expect(resolveKey('POWER', 'primary', 'baseN')?.id).toBe('base.HEX');
    expect(resolveKey('LOG', 'primary', 'baseN')?.id).toBe('base.BIN');
    expect(resolveKey('LN', 'primary', 'baseN')?.id).toBe('base.OCT');
  });

  it('ENG types i in Complex only', () => {
    expect(resolveKey('ENG', 'primary', 'complex')?.id).toBe('imag');
    expect(resolveKey('ENG', 'primary', 'calculate')?.id).toBe('eng');
  });

  it('resolves every key in every layer and app without throwing', () => {
    const layers: Layer[] = ['primary', 'shift', 'alpha'];
    for (const k of KEYS) for (const l of layers) for (const a of APPS) expect(() => resolveKey(k.id, l, a.id)).not.toThrow();
  });

  it('MENU shortcuts are real keys', () => {
    expect(APPS).toHaveLength(12);
    for (const a of APPS) expect(() => keyDef(a.shortcut)).not.toThrow();
  });
});

describe('PC keyboard bindings', () => {
  const cases: Array<[string, KeyId[]]> = [
    ['0', ['D0']], ['5', ['D5']], ['9', ['D9']],
    ['+', ['ADD']], ['-', ['SUB']], ['*', ['MUL']], ['/', ['DIV']], ['^', ['POWER']],
    ['(', ['LPAREN']], [')', ['RPAREN']], ['.', ['DOT']], [',', ['SHIFT', 'RPAREN']],
    ['Enter', ['EQ']], ['Backspace', ['DEL']], ['Escape', ['AC']],
    ['ArrowUp', ['UP']], ['ArrowDown', ['DOWN']], ['ArrowLeft', ['LEFT']], ['ArrowRight', ['RIGHT']],
    ['Shift', ['SHIFT']], ['Alt', ['ALPHA']],
  ];
  it.each(cases)('%s presses %j', (key, keys) => expect(pcKeySequence(key)).toEqual(keys));

  it('ignores unbound keys', () => {
    expect(pcKeySequence('q')).toBeNull();
    expect(pcKeySequence('F5')).toBeNull();
  });

  it('binds each PC key to one calculator key only', () => {
    const all = KEYS.flatMap((k) => k.pc ?? []);
    expect(new Set(all).size).toBe(all.length);
  });
});
