/**
 * Milestone 2 golden cases: the golden rows that only need the
 * numeric core, run on the decimal engine and formatter directly. Milestone 3
 * runs the same rows by key presses through machine/ (tests/golden/cases.ts).
 * Expressions use the review-panel text tokenizer (see tests/parser).
 */
import { describe, expect, it } from 'vitest';
import { D } from '../../src/engine/number';
import { resultText } from '../../src/engine/result';
import { formatEng } from '../../src/format/number';
import { DEFAULT_SETTINGS, type Settings } from '../../src/machine/settings';
import { fromText } from '../../src/parser/text';

const run = (text: string, s: Partial<Settings> = {}) => resultText(fromText(text), { ...DEFAULT_SETTINGS, ...s });

describe('golden (numeric core)', () => {
  const cases: Array<[string, string, Partial<Settings>, string]> = [
    ['1÷2π (LineI/DecimalO)', '1÷2π', {}, '0.1591549431'],
    ['Sci 3: 1÷3', '1÷3', { numberFormat: { kind: 'Sci', digits: 3 } }, '3.33×10⁻¹'],
    ['Norm 1: 1÷200', '1÷200', {}, '5×10⁻³'],
    ['Norm 2: 1÷200', '1÷200', { numberFormat: { kind: 'Norm', mode: 2 } }, '0.005'],
    ['123456789×100', '123456789×100', {}, '1.23456789×10¹⁰'],
    ['Digit Separator On: 1234567', '1234567', { digitSeparator: true }, '1,234,567'],
    ['Fix 3: 200÷7', '200÷7', { numberFormat: { kind: 'Fix', digits: 3 } }, '28.571'],
    ['Engineer Symbol On: 999k + 25k', '999[k]+25[k]', { engineerSymbol: true }, '1.024M'],
    ['1÷0', '1÷0', {}, 'Math ERROR'],
    ['2+×3', '2+×3', {}, 'Syntax ERROR'],
    ['1÷3×3', '1÷3×3', {}, '1'],
  ];
  for (const [name, text, settings, want] of cases) {
    it(name, () => expect(run(text, settings)).toBe(want));
  }

  it('1234, then ENG; then ←', () => {
    expect(formatEng(new D('1234'), 0, DEFAULT_SETTINGS)).toBe('1.234×10³');
    expect(formatEng(new D('1234'), -1, DEFAULT_SETTINGS)).toBe('1234×10⁰');
  });
});
