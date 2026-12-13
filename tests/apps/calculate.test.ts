/**
 * The Calculate app through machine/: screens, indicators, memory, history
 * and the error screen. Written before src/apps/calculate (ground rule 5).
 */
import { describe, expect, it } from 'vitest';
import { INITIAL_STATE, press, type MachineState } from '../../src/machine/machine';
import { answerText, indicatorsOf, screenOf, screenText } from '../../src/machine/view';
import type { Settings } from '../../src/machine/settings';
import { seq } from '../golden/seq';

const run = (keys: string, settings: Partial<Settings> = {}, from: MachineState = INITIAL_STATE): MachineState =>
  seq(keys).reduce(press, { ...from, settings: { ...from.settings, ...settings } });
const lines = (s: MachineState) => screenOf(s).lines;

describe('screen text', () => {
  it('shows the input while typing and input plus result after =', () => {
    expect(lines(run('1 + 2'))).toEqual(['1+2']);
    expect(lines(run('1 + 2 ='))).toEqual(['1+2', '3']);
    expect(screenText(run('1 + 2 ='))).toBe('D solar\n1+2\n3');
  });

  it('shows the error screen with its hints', () => {
    expect(lines(run('1 / 0 ='))).toEqual(['Math ERROR', '[AC] :Cancel', '[◀][▶]:Goto']);
  });

  it('shows STO and M+ on the input line', () => {
    expect(lines(run('5 STO NEG'))).toEqual(['5→A', '5']);
    expect(lines(run('5 = STO NEG'))).toEqual(['Ans→A', '5']);
    expect(lines(run('4 MPLUS'))).toEqual(['4M+', '4']);
    expect(lines(run('4 = SHIFT MPLUS'))).toEqual(['AnsM−', '4']);
  });

  it('shows Pol results on two lines', () => {
    expect(lines(run('SHIFT ADD 3 SHIFT RPAREN 4 ) =', { inputOutput: 'LineI/DecimalO' }))).toEqual(['Pol(3,4)', 'r=5', 'θ=53.13010235']);
  });
});

describe('Goto', () => {
  it('puts the cursor just after the fault', () => {
    const s = run('2 + * 3 = LEFT');
    expect(s.calc.mode).toBe('edit');
    expect(s.calc.editor.cursor).toBe(3);
    expect(run('1 / 0 = RIGHT').calc.editor.cursor).toBe(2);
  });

  it('ignores other keys on the error screen', () => {
    expect(answerText(run('1 / 0 = 5'))).toBe('Math ERROR');
  });

  it('does not change Ans', () => {
    expect(answerText(run('7 = 1 / 0 = AC ANS ='))).toBe('7');
  });
});

describe('indicators', () => {
  it('lights Disp on an intermediate result of a multi-statement', () => {
    const s = run('1 ALPHA INTEGRAL 2 =');
    expect(indicatorsOf(s).has('Disp')).toBe(true);
    expect(indicatorsOf(press(s, 'EQ')).has('Disp')).toBe(false);
  });

  it('lights M while M is not zero', () => {
    expect(indicatorsOf(run('5 MPLUS')).has('M')).toBe(true);
    expect(indicatorsOf(run('5 MPLUS 5 SHIFT MPLUS')).has('M')).toBe(false);
  });

  it('lights ▲ and ▼ for history above and below', () => {
    const s = run('1 = 2 = 3 =');
    expect(indicatorsOf(s).has('▲')).toBe(true);
    expect(indicatorsOf(s).has('▼')).toBe(false);
    const up = run('UP UP', {}, s);
    expect(answerText(up)).toBe('1');
    expect(indicatorsOf(up).has('▲')).toBe(false);
    expect(indicatorsOf(up).has('▼')).toBe(true);
  });
});

describe('history', () => {
  it('survives AC and is cleared by ON', () => {
    expect(answerText(run('1 = 2 = AC UP'))).toBe('2');
    const s = run('1 = 2 = ON');
    expect(s.calc.history).toHaveLength(0);
    expect(lines(s)).toEqual([]);
  });

  it('lets ◀ edit an earlier calculation', () => {
    expect(answerText(run('1 + 1 = 5 = UP LEFT 0 ='))).toBe('11');
  });

  it('keeps the last 30 calculations', () => {
    let s = INITIAL_STATE;
    for (let i = 0; i < 35; i++) s = run('1 =', {}, s);
    expect(s.calc.history).toHaveLength(30);
  });
});

describe('memory', () => {
  it('STO stores the result and updates Ans', () => {
    const s = run('6 * 7 STO X');
    expect(s.memory.vars.x?.toString()).toBe('42');
    expect(s.memory.ans.toString()).toBe('42');
  });

  it('M+ on unevaluated input evaluates it first', () => {
    const s = run('2 + 3 MPLUS');
    expect(s.memory.m.toString()).toBe('5');
    expect(s.memory.ans.toString()).toBe('5');
  });

  it('RECALL lists all nine variables and AC closes it', () => {
    const s = run('12 STO NEG SHIFT STO');
    expect(s.calc.mode).toBe('recall');
    expect(lines(s)[0]).toMatch(/^A=12 +B=0$/);
    expect(lines(s)).toHaveLength(5);
    expect(run('AC', {}, s).calc.mode).toBe('result');
  });

  it('PreAns holds the result before Ans', () => {
    const s = run('3 = 4 =');
    expect(s.memory.preans.toString()).toBe('3');
    expect(s.memory.ans.toString()).toBe('4');
  });
});

describe('OPTN', () => {
  it('shows the Calculate options menu and its submenus', () => {
    expect(lines(run('OPTN'))).toEqual(['1:Hyperbolic Func', '2:Angle Unit', '3:Engineer Symbol']);
    expect(lines(run('OPTN 1'))[0]).toMatch(/^1:sinh +2:cosh$/);
    expect(lines(run('OPTN 2'))).toEqual(['1:°', '2:ʳ', '3:ᵍ']);
    expect(lines(run('OPTN 3'))[0]).toMatch(/^1:m +2:μ +3:n$/);
    expect(lines(run('OPTN 3 DOWN'))[0]).toMatch(/^1:P +2:E$/);
    expect(lines(run('OPTN 3 DOWN 2'))).toEqual(['E']);
    expect(run('OPTN AC').calc.mode).toBe('edit');
  });
});

describe('keys with nothing to do', () => {
  it('leave the input as it is', () => {
    for (const k of ['ALPHA SD', 'SHIFT ENG']) {
      expect(lines(run(`1 ${k}`)), k).toEqual(['1']);
    }
  });
});

describe('editing', () => {
  it('a digit after a result starts a new calculation', () => {
    expect(lines(run('1 + 1 = 5'))).toEqual(['5']);
  });

  it('DEL after a result brings the input back with the cursor at its end', () => {
    const s = run('12 = DEL');
    expect(lines(s)).toEqual(['12']);
    expect(s.calc.editor.cursor).toBe(2);
  });

  it('closes missing brackets on =', () => {
    expect(answerText(run('( 2 + 3 * 2 ='))).toBe('8');
  });
});
