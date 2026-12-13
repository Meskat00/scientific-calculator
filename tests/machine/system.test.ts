import { describe, expect, it } from 'vitest';
import { INITIAL_STATE, press, powerOff, type MachineState } from '../../src/machine/machine';
import { answerText, screenOf, screenText } from '../../src/machine/view';
import { DEFAULT_SETTINGS } from '../../src/machine/settings';
import { fromSaved, load, save, toSaved, STORAGE_KEY } from '../../src/persist/persist';
import { D } from '../../src/engine/number';
import { renderScreen } from '../../src/lcd/render';
import { seq } from '../golden/seq';

const run = (keys: string, s: MachineState = INITIAL_STATE): MachineState => seq(keys).reduce(press, s);
const lines = (s: MachineState) => screenOf(s).lines;

describe('MENU', () => {
  it('opens on the current app and names it', () => {
    const s = run('MENU');
    expect(s.system?.kind).toBe('menu');
    expect(lines(s)).toEqual(['Calculate']);
  });

  it('number keys and A–C pick an app directly', () => {
    expect(run('MENU 4').app).toBe('matrix');
    expect(run('MENU NEG').app).toBe('equation');
    expect(run('MENU DMS').app).toBe('inequality');
    expect(run('MENU INV').app).toBe('ratio');
  });

  it('the cursor pad moves the selection and = enters the app', () => {
    expect(lines(run('MENU RIGHT RIGHT'))).toEqual(['Base-N']);
    expect(lines(run('MENU DOWN'))).toEqual(['Vector']);
    expect(lines(run('MENU LEFT'))).toEqual(['Ratio']); // left from the first icon wraps to the last
    expect(run('MENU DOWN DOWN =').app).toBe('table');
    expect(run('MENU UP').system).toEqual(run('MENU').system); // up at the top row stays
  });

  it('scrolls to keep the selected row on screen', () => {
    const s = run('MENU DOWN DOWN');
    expect(s.system).toMatchObject({ kind: 'menu', sel: 8, top: 1 });
    expect(run('MENU DOWN DOWN UP UP').system).toMatchObject({ top: 0 });
  });

  it('AC or MENU closes it and keeps the input', () => {
    const s = run('1 + 2 MENU AC');
    expect(s.system).toBeNull();
    expect(lines(s)).toEqual(['1+2']);
    expect(run('1 MENU MENU').system).toBeNull();
  });

  it('entering an app clears history and input', () => {
    const s = run('1 + 2 = MENU 1');
    expect(s.app).toBe('calculate');
    expect(s.calc.history).toHaveLength(0);
    expect(lines(s)).toEqual([]);
  });

  it('every app opens on its own first screen', () => {
    expect(lines(run('MENU 8'))[0]).toBe('A B C D E');
    expect(lines(run('MENU NEG'))).toEqual(['1:Simul Equation', '2:Polynomial']);
    expect(lines(run('MENU DMS'))).toEqual(['Inequality', 'Degree?', 'Select 2~4']);
    expect(lines(run('MENU INV'))).toEqual(['1:A:B=X:D', '2:A:B=C:X']);
    expect(run('MENU 8 MENU 1').app).toBe('calculate');
  });

  it('draws the icon grid with the selected icon inverted', () => {
    const a = renderScreen(screenOf(run('MENU')));
    const b = renderScreen(screenOf(run('MENU RIGHT')));
    expect(a.hash()).not.toBe(b.hash());
    expect(a.count()).toBeGreaterThan(500);
  });
});

describe('SETUP', () => {
  it('pages of four items, ▲▼ turn pages', () => {
    expect(lines(run('SHIFT MENU'))).toEqual(['1:Input/Output', '2:Angle Unit', '3:Number Format', '4:Engineer Symbol']);
    expect(lines(run('SHIFT MENU DOWN'))).toEqual(['1:Fraction Result', '2:Complex', '3:Statistics', '4:Spreadsheet']);
    expect(lines(run('SHIFT MENU DOWN DOWN'))).toEqual(['1:Equation/Func', '2:Table', '3:Decimal Mark', '4:Digit Separator']);
    expect(lines(run('SHIFT MENU UP'))).toEqual(['1:MultiLine Font', '2:QR Code', '3:Contrast']);
  });

  it('every setting can be changed', () => {
    const cases: [string, Partial<typeof DEFAULT_SETTINGS>][] = [
      ['1 4', { inputOutput: 'LineI/DecimalO' }],
      ['2 2', { angleUnit: 'Rad' }],
      ['2 3', { angleUnit: 'Gra' }],
      ['3 1 4', { numberFormat: { kind: 'Fix', digits: 4 } }],
      ['3 2 0', { numberFormat: { kind: 'Sci', digits: 0 } }],
      ['3 3 2', { numberFormat: { kind: 'Norm', mode: 2 } }],
      ['4 1', { engineerSymbol: true }],
      ['DOWN 1 1', { fractionResult: 'ab/c' }],
      ['DOWN 2 2', { complex: 'r∠θ' }],
      ['DOWN 3 1', { statFrequency: true }],
      ['DOWN 4 1 2', { spreadsheetAutoCalc: false }],
      ['DOWN 4 2 2', { spreadsheetShowCell: 'Value' }],
      ['DOWN DOWN 1 2', { equationComplexRoots: false }],
      ['DOWN DOWN 2 2', { table: 'f(x),g(x)' }],
      ['DOWN DOWN 3 2', { decimalMark: 'Comma' }],
      ['DOWN DOWN 4 1', { digitSeparator: true }],
      ['UP 1 2', { multiLineFont: 'Small' }],
      ['UP 2 1', { qrCode: 'Version 3' }],
    ];
    for (const [keys, want] of cases) {
      const s = run(`SHIFT MENU ${keys}`);
      expect(s.settings, keys).toEqual({ ...DEFAULT_SETTINGS, ...want });
      expect(s.system, keys).toBeNull();
    }
  });

  it('Norm takes only 1 or 2; Fix and Sci take 0–9', () => {
    expect(run('SHIFT MENU 3 3 5').system).toMatchObject({ kind: 'digits', format: 'Norm' });
    expect(lines(run('SHIFT MENU 3 1'))).toEqual(['Fix 0~9?']);
  });

  it('settings change what the calculation shows', () => {
    expect(answerText(run('SHIFT MENU 1 2 SHIFT MENU 3 1 3 1 / 3 ='))).toBe('0.333');
    expect(screenText(run('SHIFT MENU 3 1 3')).split('\n')[0]).toContain('FIX');
    expect(answerText(run('SHIFT MENU 2 2 SIN SHIFT EXP ) ='))).toBe('0');
    expect(answerText(run('SHIFT MENU DOWN DOWN 3 2 SHIFT MENU 1 2 1 / 4 ='))).toBe('0,25');
  });

  it('a new Input/Output clears the input and history; other settings keep them', () => {
    expect(run('1 + 2 = SHIFT MENU 1 3').calc.history).toHaveLength(0);
    expect(run('1 + 2 = SHIFT MENU 2 2').calc.history).toHaveLength(1);
  });

  it('AC or SHIFT MENU closes SETUP without a change', () => {
    expect(run('SHIFT MENU AC').system).toBeNull();
    expect(run('SHIFT MENU SHIFT MENU').system).toBeNull();
    expect(run('SHIFT MENU 3 1 AC').settings).toEqual(DEFAULT_SETTINGS);
  });

  it('MultiLine Font Small draws LineI input in the small font', () => {
    const s = run('SHIFT MENU 1 3 SHIFT MENU UP 1 2 1 + 2');
    const body = screenOf(s).body;
    expect(body.kind === 'calc' && body.small).toBe(true);
  });
});

describe('Contrast', () => {
  it('◀ ▶ change it within 1–9, AC closes', () => {
    expect(run('SHIFT MENU UP 3 RIGHT RIGHT').contrast).toBe(7);
    expect(run('SHIFT MENU UP 3 RIGHT RIGHT RIGHT RIGHT RIGHT RIGHT').contrast).toBe(9);
    expect(run('SHIFT MENU UP 3 LEFT LEFT LEFT LEFT LEFT LEFT').contrast).toBe(1);
    expect(run('SHIFT MENU UP 3 RIGHT AC').system).toBeNull();
    expect(lines(run('SHIFT MENU UP 3'))).toEqual(['CONTRAST', 'LIGHT ◀ 5 ▶ DARK']);
  });

  it('no reset changes it', () => {
    const s = run('SHIFT MENU UP 3 RIGHT AC SHIFT 9 3 =');
    expect(s.contrast).toBe(6);
  });
});

describe('RESET', () => {
  it('lists three kinds and asks before each', () => {
    expect(lines(run('SHIFT 9'))).toEqual(['1:Setup Data', '2:Memory', '3:Initialize All']);
    expect(lines(run('SHIFT 9 1'))).toEqual(['Reset Setup Data?', '', 'Yes      :[=]', 'Cancel   :[AC]']);
    expect(lines(run('SHIFT 9 1 ='))).toEqual(['Reset Setup Data', '', 'Press [AC] Key']);
    expect(run('SHIFT 9 1 = AC').system).toBeNull();
  });

  it('Setup Data: settings back to defaults, memory kept', () => {
    const s = run('5 STO NEG SHIFT MENU 2 2 SHIFT 9 1 =');
    expect(s.settings).toEqual(DEFAULT_SETTINGS);
    expect(s.memory.vars.A?.toString()).toBe('5');
  });

  it('Memory: variables, Ans, PreAns and M cleared, settings kept', () => {
    const s = run('5 STO NEG 3 MPLUS 2 = SHIFT MENU 2 2 SHIFT 9 2 =');
    expect(s.memory.vars.A?.toString()).toBe('0');
    expect(s.memory.m.toString()).toBe('0');
    expect(s.memory.ans.toString()).toBe('0');
    expect(s.memory.preans.toString()).toBe('0');
    expect(s.settings.angleUnit).toBe('Rad');
  });

  it('Initialize All: settings and memory cleared, back to Calculate', () => {
    const s = run('5 STO NEG SHIFT MENU 2 2 MENU 4 SHIFT 9 3 =');
    expect(s.app).toBe('calculate');
    expect(s.settings).toEqual(DEFAULT_SETTINGS);
    expect(s.memory.vars.A?.toString()).toBe('0');
  });

  it('AC cancels', () => {
    const s = run('5 STO NEG SHIFT 9 2 AC');
    expect(s.system).toBeNull();
    expect(s.memory.vars.A?.toString()).toBe('5');
  });
});

describe('power', () => {
  it('OFF closes any open screen; ON comes back in the same app with the input cleared', () => {
    const s = run('MENU 4 1 SHIFT AC');
    expect(s.power).toBe('off');
    const on = run('ON', s);
    expect(on.app).toBe('matrix');
    expect(on.system).toBeNull();
    expect(run('SHIFT MENU ON').system).toBeNull();
  });

  it('auto power-off is a plain transition', () => {
    const s = powerOff(run('SHIFT 1 + 2'));
    expect(s.power).toBe('off');
    expect(run('ON', s).calc.editor.tokens).toEqual([]);
  });
});

describe('persistence', () => {
  it('round-trips memory and settings through JSON', () => {
    const s = run('2 / 3 = STO NEG SHIFT MENU 3 2 4 SHIFT MENU UP 3 LEFT AC');
    const back = fromSaved(INITIAL_STATE, JSON.parse(JSON.stringify(toSaved(s))));
    expect(back.memory.vars.A?.eq(s.memory.vars.A ?? new D(0))).toBe(true);
    expect(back.memory.vars.A?.toString()).toBe('0.666666666666667');
    expect(back.settings).toEqual(s.settings);
    expect(back.contrast).toBe(4);
    expect(back.calc.editor.tokens).toEqual([]);
  });

  it('drops unknown or broken values', () => {
    const bad = { v: 1, app: 'nope', contrast: 99, settings: { angleUnit: 7, numberFormat: { kind: 'Fix', digits: 12 }, decimalMark: 'Comma' }, memory: { vars: { A: 'abc' }, m: '1e200', seed: 'x' } };
    const s = fromSaved(INITIAL_STATE, bad);
    expect(s.app).toBe('calculate');
    expect(s.contrast).toBe(INITIAL_STATE.contrast);
    expect(s.settings).toEqual({ ...DEFAULT_SETTINGS, decimalMark: 'Comma' });
    expect(s.memory.vars.A?.toString()).toBe('0');
    expect(s.memory.m.toString()).toBe('0');
    expect(fromSaved(INITIAL_STATE, { v: 2 })).toBe(INITIAL_STATE);
  });

  it('load and save use one storage key and never throw', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    save(storage, run('9 STO NEG'));
    expect([...store.keys()]).toEqual([STORAGE_KEY]);
    expect(load(storage, INITIAL_STATE).memory.vars.A?.toString()).toBe('9');
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
    expect(load(broken, INITIAL_STATE)).toBe(INITIAL_STATE);
    expect(() => save(broken, INITIAL_STATE)).not.toThrow();
  });
});
