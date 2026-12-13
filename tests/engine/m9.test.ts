import { describe, expect, it } from 'vitest';
import { D, type Num } from '../../src/engine/number';
import { EMPTY_STAT, quartiles, regression, statValue, xHat, yHat, type StatData } from '../../src/engine/stats';
import { binomialCd, distValue, inverseNormal, normalCd, normalPd, phi, poissonCd } from '../../src/engine/dist';
import { INITIAL_STATE, press, type MachineState } from '../../src/machine/machine';
import { answerText, screenOf } from '../../src/machine/view';
import { renderScreen } from '../../src/lcd/render';
import { fromSaved, toSaved } from '../../src/persist/persist';
import { seq } from '../golden/seq';

const n = (x: string | number): Num => new D(x);
const nums = (...xs: number[]): Num[] => xs.map((x) => n(x));
const data = (type: StatData['type'], x: number[], y: number[] = [], f: number[] = []): StatData => ({
  type, x: nums(...x), y: nums(...(y.length ? y : x.map(() => 0))), f: nums(...(f.length ? f : x.map(() => 1))),
});
const close = (v: Num, want: string, digits = 9): void => expect(v.toSignificantDigits(digits).toString()).toBe(n(want).toSignificantDigits(digits).toString());
const run = (keys: string, s: MachineState = INITIAL_STATE): MachineState => seq(keys).reduce(press, s);

describe('statistics engine', () => {
  it('frequencies weight the data and a negative one is a Math ERROR', () => {
    const d = data('single', [1, 2], [], [3, 1]);
    expect(statValue(d, true, 'n').toString()).toBe('4');
    expect(statValue(d, true, 'sx').toString()).toBe('5');
    expect(statValue(d, false, 'n').toString()).toBe('2');
    expect(() => statValue(data('single', [1], [], [-1]), true, 'n')).toThrow('Math ERROR');
  });

  it('quartiles split the data in halves, leaving out an odd middle', () => {
    const q = quartiles(data('single', [1, 2, 3, 4, 5, 6]), false);
    expect([q.q1, q.med, q.q3].map(String)).toEqual(['2', '3.5', '5']);
    const one = quartiles(data('single', [7]), false);
    expect([one.q1, one.med, one.q3].map(String)).toEqual(['7', '7', '7']);
  });

  it('fits each regression and estimates both ways', () => {
    const lin = data('lin', [1, 2, 3], [2, 4, 6]);
    const r = regression(lin, false);
    expect([r.a, r.b, r.r].map(String)).toEqual(['0', '2', '1']);
    expect(yHat(lin, false, n(5)).toString()).toBe('10');
    expect(xHat(lin, false, n(8)).toString()).toBe('4');
    const quad = regression(data('quad', [0, 1, 2, 3], [1, 2, 5, 10]), false);
    close(quad.a, '1');
    expect(quad.b.abs().lt('1e-12')).toBe(true);
    close(quad.c ?? n(0), '1');
    const e = regression(data('eexp', [0, 1, 2], [1, 2.718281828459045, 7.38905609893065]), false);
    close(e.a, '1');
    close(e.b, '1');
    const pw = regression(data('pow', [1, 2, 4], [3, 12, 48]), false);
    close(pw.a, '3');
    close(pw.b, '2');
    const inv = regression(data('inv', [1, 2, 4], [3, 2, 1.5]), false);
    close(inv.a, '1');
    close(inv.b, '2');
  });

  it('needs data, and two different x for a regression', () => {
    expect(() => statValue(EMPTY_STAT, false, 'xbar')).toThrow('Math ERROR');
    expect(() => regression(data('lin', [2, 2], [1, 3]), false)).toThrow('Math ERROR');
  });
});

describe('distribution engine', () => {
  it('matches published values', () => {
    close(normalPd(n(0), n(1), n(0)), '0.3989422804');
    close(normalCd(n(-1), n(1), n(1), n(0)), '0.6826894921');
    close(normalCd(n(1), n(-1), n(1), n(0)), '0.6826894921');
    close(inverseNormal(n('0.975'), n(1), n(0)), '1.95996398454');
    close(phi(n(-8)), '6.220960574e-16');
    close(binomialCd(n(2), n(5), n('0.5')), '0.5');
    close(poissonCd(n(2), n(3)), '0.4231900811');
  });

  it('rejects parameters out of range', () => {
    expect(() => distValue('npd', nums(0, 0, 0))).toThrow('Math ERROR');
    expect(() => distValue('inv', nums(0, 1, 0))).toThrow('Math ERROR');
    expect(() => distValue('bpd', [n(1), n(5), n('1.5')])).toThrow('Math ERROR');
    expect(() => distValue('ppd', nums(1, -1))).toThrow('Math ERROR');
  });
});

describe('Statistics app', () => {
  it('opens on Select Type and pages it with the cursor keys', () => {
    expect(screenOf(run('MENU 6')).lines).toEqual(['1:1-Variable', '2:y=a+bx', '3:y=a+bx+cx²', '4:y=a+b·ln(x)']);
    expect(screenOf(run('MENU 6 DOWN')).lines[0]).toBe('5:y=a·e^(bx)');
  });

  it('shows a Freq column when SETUP Frequency is on, and changing it clears the data', () => {
    const s = run('MENU 6 1 3 = 3 = UP RIGHT 4 =', { ...INITIAL_STATE, settings: { ...INITIAL_STATE.settings, statFrequency: true } });
    expect(screenOf(s).lines.slice(0, 3)).toEqual(['x Freq', '1 3 1', '2 3 4']);
    expect(statValue(s.memory.stat ?? EMPTY_STAT, true, 'n').toString()).toBe('5');
    const off = run('SHIFT MENU DOWN 3 2', s);
    expect(off.memory.stat).toBeUndefined();
    expect(off.screen?.kind).toBe('statType');
  });

  it('deletes a row with DEL, and inserts or clears through OPTN', () => {
    const s = run('MENU 6 1 1 = 2 = 3 = UP UP UP DEL');
    expect(s.memory.stat?.x.map(String)).toEqual(['2', '3']);
    const ins = run('OPTN 3', s);
    expect(ins.memory.stat?.x.map(String)).toEqual(['0', '2', '3']);
    expect(run('OPTN 4', ins).memory.stat?.x).toEqual([]);
  });

  it('evaluates expressions typed into a cell', () => {
    expect(run('MENU 6 1 2 × 3 + 1 =').memory.stat?.x.map(String)).toEqual(['7']);
  });

  it('a value that cannot be found reads ERROR in the result list', () => {
    const s = run('MENU 6 1 4 = AC OPTN 3');
    expect(answerText(s)).toContain('s²x=ERROR');
    expect(answerText(s)).toContain('x̄=4');
  });

  it('uses x̂ and ŷ on the calculation screen', () => {
    const s = run('MENU 6 2 1 = 2 = 3 = UP UP UP RIGHT 2 = 4 = 6 = AC 5 OPTN 8 5 =');
    expect(answerText(s)).toBe('10');
  });

  it('leaving the app clears its data', () => {
    const s = run('MENU 6 1 1 = 2 = MENU 1');
    expect(s.memory.stat).toBeUndefined();
  });

  it('draws the editor with heads, row numbers and the selected cell', () => {
    const s = run('MENU 6 2 1 = 2 =');
    const img = renderScreen(screenOf(s));
    expect(img.count()).toBeGreaterThan(150);
    expect(img.hash()).not.toBe(renderScreen(screenOf(run('UP', s))).hash());
  });
});

describe('Distribution app', () => {
  it('asks List or Variable for Binomial and Poisson', () => {
    expect(screenOf(run('MENU 7 4')).lines).toEqual(['Binomial PD', '1:List', '2:Variable']);
  });

  it('shows ERROR for a list entry out of range', () => {
    expect(answerText(run('MENU 7 6 1 1 = NEG 1 = = 2 ='))).toBe('0.2706705665, ERROR');
  });

  it('keeps the parameters and stores a single result like Ans', () => {
    const s = run('MENU 7 1 0 = 1 = 0 =');
    expect(answerText(s)).toBe('0.3989422804');
    expect(s.memory.ans.toSignificantDigits(10).toString()).toBe('0.3989422804');
    const again = run('AC', s);
    expect(screenOf(again).lines).toEqual(['Normal PD', 'x:0', 'σ:1', 'μ:0']);
    expect(run('STO NEG', s).memory.vars.A?.toSignificantDigits(4).toString()).toBe('0.3989');
  });
});

describe('Table app', () => {
  it('tabulates f and g when SETUP Table is f(x),g(x)', () => {
    const st = { ...INITIAL_STATE, settings: { ...INITIAL_STATE.settings, table: 'f(x),g(x)' as const } };
    const s = run('MENU 9 X + 1 = X × 2 = 0 = 2 = 1 =', st);
    expect(screenOf(s).lines.slice(0, 4)).toEqual(['x f(x) g(x)', '1 0 1 0', '2 1 2 2', '3 2 3 4']);
  });

  it('a value that fails reads ERROR, and editing x recomputes its row', () => {
    const s = run('MENU 9 1 ÷ X = 0 = 2 = 1 =');
    expect(answerText(s)).toBe('ERROR, 1, 0.5');
    expect(answerText(run('4 =', s))).toBe('0.25, 1, 0.5');
  });

  it('Step 0 is a Math ERROR and AC returns to the range', () => {
    const s = run('MENU 9 X = 1 = 5 = 0 =');
    expect(answerText(s)).toBe('Math ERROR');
    expect(run('AC', s).screen?.kind).toBe('tableRange');
  });
});

describe('saving milestone 9 data', () => {
  it('keeps statistics data, distribution values and the table across a reload', () => {
    const s = run('MENU 9 X SQUARE = 2 = 4 = 1 =');
    const back = fromSaved(INITIAL_STATE, JSON.parse(JSON.stringify(toSaved(s))));
    expect(back.memory.table?.f).toEqual(['var.x', 'square']);
    expect(back.memory.table?.start.toString()).toBe('2');
    expect(back.screen?.kind).toBe('tableFn');
    const st = run('MENU 6 2 1 = 2 =');
    const back2 = fromSaved(INITIAL_STATE, JSON.parse(JSON.stringify(toSaved(st))));
    expect(back2.memory.stat?.type).toBe('lin');
    expect(back2.memory.stat?.x.map(String)).toEqual(['1', '2']);
  });

  it('drops saved table tokens that are not plain names', () => {
    const bad = { ...toSaved(INITIAL_STATE), memory: { ...toSaved(INITIAL_STATE).memory, table: { f: ['<script>'], g: [], start: '1', end: '5', step: '1' } } };
    expect(fromSaved(INITIAL_STATE, bad).memory.table?.f).toEqual([]);
  });
});
