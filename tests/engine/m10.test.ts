import { describe, expect, it } from 'vitest';
import { D, type Num } from '../../src/engine/number';
import { polyRoots, solveInequality, solveSimul } from '../../src/engine/polynomial';
import { INITIAL_STATE, press, type MachineState } from '../../src/machine/machine';
import { answerText, screenOf } from '../../src/machine/view';
import { renderScreen } from '../../src/lcd/render';
import { fromSaved, toSaved } from '../../src/persist/persist';
import { SHEET_BYTES, freeBytes, shiftFormula } from '../../src/apps/spreadsheet';
import { seq } from '../golden/seq';
import type { Settings } from '../../src/machine/settings';

const nums = (...xs: (number | string)[]): Num[] => xs.map((x) => new D(x));
const run = (keys: string, s: MachineState = INITIAL_STATE): MachineState => seq(keys).reduce(press, s);
const withSettings = (p: Partial<Settings>): MachineState => ({ ...INITIAL_STATE, settings: { ...INITIAL_STATE.settings, ...p } });
const ans = (keys: string, s: MachineState = INITIAL_STATE): string => answerText(run(keys, s));

describe('equation engine', () => {
  it('solves 3 and 4 unknowns exactly', () => {
    const three = solveSimul([nums(2, 1, -1, 8), nums(-3, -1, 2, -11), nums(-2, 1, 2, -3)]);
    expect(three.kind === 'unique' && three.values.map((v) => v.value.toString())).toEqual(['2', '3', '-1']);
    const four = solveSimul([nums(1, 1, 1, 1, 10), nums(1, -1, 0, 0, -1), nums(0, 1, -1, 0, -1), nums(0, 0, 1, -1, -1)]);
    expect(four.kind === 'unique' && four.values.map((v) => v.value.toString())).toEqual(['1', '2', '3', '4']);
  });

  it('finds real and complex roots of quartics, real ones largest first', () => {
    const r = polyRoots(nums(1, 0, 0, 0, -16));
    expect(r.map((x) => `${x.re.value.toString()},${x.im.value.toString()}`)).toEqual(['2,0', '-2,0', '0,2', '0,-2']);
    expect(polyRoots(nums(1, -10, 35, -50, 24)).map((x) => x.re.value.toString())).toEqual(['4', '3', '2', '1']);
  });

  it('a zero leading coefficient is a Math ERROR', () => {
    expect(() => polyRoots(nums(0, 1, 1))).toThrow('Math ERROR');
  });

  it('cubic inequalities join intervals through roots', () => {
    const got = solveInequality(nums(1, -6, 11, -6), 'lt');
    expect(got.kind === 'pieces' && got.pieces.map((p) => p.kind === 'interval' && [p.lo?.value.toString() ?? '-∞', p.hi?.value.toString() ?? '∞'])).toEqual([['-∞', '1'], ['2', '3']]);
  });
});

describe('Equation/Func, Inequality and Ratio apps', () => {
  it('steps through solutions with = and goes back to the editor', () => {
    const s = run('MENU NEG 1 2 1 = 1 = 3 = 1 = NEG 1 = 1 = =');
    expect(screenOf(s).lines).toEqual(['x=', '2']);
    const y = run('=', s);
    expect(screenOf(y).lines).toEqual(['y=', '1']);
    expect(run('=', y).screen?.kind).toBe('coef');
  });

  it('STO stores the shown solution', () => {
    const s = run('MENU NEG 1 2 1 = 1 = 3 = 1 = NEG 1 = 1 = = = STO NEG');
    expect(s.memory.vars.A?.toString()).toBe('1');
  });

  it('complex roots follow SETUP Complex Roots', () => {
    const keys = 'MENU NEG 2 2 1 = 0 = 1 = =';
    expect(ans(keys)).toBe('x₁=i, x₂=−i, x-Value Minimum=0, y-Value Minimum=1');
    expect(ans(keys, withSettings({ equationComplexRoots: false }))).toBe('No Real Roots, x-Value Minimum=0, y-Value Minimum=1');
  });

  it('a downward quadratic has a maximum, and decimal output shows decimals', () => {
    expect(ans('MENU NEG 2 2 NEG 1 = 0 = 2 = =', withSettings({ inputOutput: 'MathI/DecimalO' })))
      .toBe('x₁=1.414213562, x₂=−1.414213562, x-Value Maximum=0, y-Value Maximum=2');
  });

  it('shows the simultaneous result as a fraction in MathO', () => {
    expect(ans('MENU NEG 1 2 2 = 1 = 1 = 1 = NEG 1 = 0 = =')).toBe('x=1/3, y=1/3');
  });

  it('inequality forms ≤ and a double root', () => {
    expect(ans('MENU DMS 2 4 1 = NEG 3 = 2 = =')).toBe('1≤x≤2');
    expect(ans('MENU DMS 2 4 1 = NEG 2 = 1 = =')).toBe('x=1');
    expect(ans('MENU DMS 2 2 1 = NEG 2 = 1 = =')).toBe('No Solution');
  });

  it('Ratio A:B=C:X keeps exact fractions', () => {
    expect(ans('MENU INV 2 3 = 7 = 2 = =')).toBe('X=14/3');
  });

  it('keeps coefficients across a reload', () => {
    const s = run('MENU INV 1 4 = 6 = 9 =');
    const back = fromSaved(INITIAL_STATE, JSON.parse(JSON.stringify(toSaved(s))));
    expect(ans('1 =', back)).toBe('X=6');
  });

  it('draws every Equation screen', () => {
    for (const keys of ['MENU NEG', 'MENU NEG 2', 'MENU NEG 2 3', 'MENU NEG 2 2 1 = 2 = NEG 2 = =', 'MENU DMS 3', 'MENU DMS 3 1 1 = NEG 6 = 11 = NEG 6 = =', 'MENU INV 1 = = =']) {
      expect(() => renderScreen(screenOf(run(keys)))).not.toThrow();
    }
  });
});

describe('Spreadsheet', () => {
  it('Min, Max and Mean over a range skip empty cells', () => {
    const s = run('MENU 8 4 = 1 = 7 = DOWN 3 =');
    const f = (fn: number): string => ans(`UP UP UP UP UP RIGHT ALPHA CALC OPTN ${fn} ALPHA NEG 1 ALPHA INTEGRAL ALPHA NEG 6 ) = UP`, s);
    expect([f(3), f(4), f(5)]).toEqual(['1', '7', '3.75']);
  });

  it('$ keeps a reference fixed when copied', () => {
    expect(shiftFormula(['dollar', 'var.A', 'dollar', 'digit.1', 'add', 'var.A', 'digit.1'], 2, 1))
      .toEqual(['dollar', 'var.A', 'dollar', 'digit.1', 'add', 'var.B', 'digit.3']);
    expect(shiftFormula(['var.A', 'digit.1'], -1, 0)).toEqual(['sheet.bad']);
  });

  it('a copied reference that leaves the grid shows ERROR', () => {
    const pasted = run('MENU 8 5 = ALPHA CALC ALPHA NEG 1 + 1 = UP OPTN 7 UP RIGHT =');
    // B1 = A0+1 would be off the grid.
    expect(answerText(pasted)).toBe('ERROR');
  });

  it('Fill Value puts one constant in each cell of the range', () => {
    const s = run('MENU 8 OPTN 2 7 = ALPHA NEG 1 ALPHA INTEGRAL ALPHA COS 3 =');
    expect(Object.keys(s.memory.sheet?.cells ?? {}).sort()).toEqual(['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3', 'D1', 'D2', 'D3', 'E1', 'E2', 'E3']);
    expect(freeBytes(s.memory.sheet ?? { cells: {}, values: {} })).toBe(SHEET_BYTES - 150);
  });

  it('a fill past row 45 is a Range ERROR', () => {
    expect(ans('MENU 8 OPTN 2 1 = ALPHA NEG 44 ALPHA INTEGRAL ALPHA NEG 46 =')).toBe('Range ERROR');
  });

  it('Auto Calc Off waits for Recalculate', () => {
    const off = withSettings({ spreadsheetAutoCalc: false });
    const s = run('MENU 8 1 = UP RIGHT ALPHA CALC ALPHA NEG 1 × 2 = UP LEFT 5 = UP RIGHT', off);
    expect(answerText(s)).toBe('2');
    expect(answerText(run('OPTN 6', s))).toBe('10');
  });

  it('DEL empties a cell, and Delete All asks first', () => {
    const s = run('MENU 8 1 = UP DEL');
    expect(s.memory.sheet?.cells.A1).toBeUndefined();
    const t = run('MENU 8 1 = 2 = OPTN 5');
    expect(screenOf(t).lines).toEqual(['Delete All?', '[=] :Yes', '[AC] :Cancel']);
    expect(Object.keys(run('=', t).memory.sheet?.cells ?? {})).toEqual([]);
    expect(Object.keys(run('AC', t).memory.sheet?.cells ?? {})).toHaveLength(2);
  });

  it('Cut & Paste moves the cell, Edit Cell brings the formula back', () => {
    const s = run('MENU 8 3 = ALPHA CALC ALPHA NEG 1 × 2 = UP OPTN 8 RIGHT =');
    expect(Object.keys(s.memory.sheet?.cells ?? {}).sort()).toEqual(['A1', 'B2']);
    expect(answerText(s)).toBe('6');
    const e = run('OPTN 3', s);
    expect(screenOf(e).lines.at(-1)).toBe('=A1×2');
  });

  it('Grab inserts the cell it points at', () => {
    const s = run('MENU 8 4 = ALPHA CALC OPTN 1 UP = + 1 =');
    expect(answerText(run('UP', s))).toBe('5');
  });

  it('Show Cell Value shows the value on the bottom line', () => {
    const keys = 'MENU 8 2 = ALPHA CALC ALPHA NEG 1 + 1 = UP';
    expect(screenOf(run(keys)).lines.at(-1)).toBe('=A1+1');
    expect(screenOf(run(keys, withSettings({ spreadsheetShowCell: 'Value' }))).lines.at(-1)).toBe('3');
  });

  it('a lone column letter is a Syntax ERROR and leaving the app clears the sheet', () => {
    expect(ans('MENU 8 ALPHA CALC ALPHA NEG + 1 =')).toBe('Syntax ERROR');
    const s = run('MENU 8 1 = MENU 1');
    expect(s.memory.sheet).toBeUndefined();
  });

  it('keeps cells and recalculates them after a reload', () => {
    const s = run('MENU 8 2 = ALPHA CALC ALPHA NEG 1 SQUARE = UP');
    const back = fromSaved(INITIAL_STATE, JSON.parse(JSON.stringify(toSaved(s))));
    expect(back.memory.sheet?.values.A2?.toString()).toBe('4');
  });

  it('draws the grid, menus and the Fill form', () => {
    for (const keys of ['MENU 8 1 = 2', 'MENU 8 OPTN', 'MENU 8 OPTN DOWN', 'MENU 8 OPTN 1', 'MENU 8 OPTN 4', 'MENU 8 ALPHA CALC OPTN']) {
      expect(() => renderScreen(screenOf(run(keys)))).not.toThrow();
    }
  });
});
