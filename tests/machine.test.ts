import { describe, expect, it } from 'vitest';
import { INITIAL_STATE, press, pressAll, type MachineState } from '../src/machine/machine';
import { DEFAULT_SETTINGS } from '../src/machine/settings';
import { indicatorsOf } from '../src/machine/view';
import { KEYS, type KeyId } from '../src/keys/keys';
import { APPS } from '../src/apps/apps';

const s0 = INITIAL_STATE;
const run = (...keys: KeyId[]): MachineState => pressAll(s0, keys);

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    Object.values(o).forEach(deepFreeze);
    Object.freeze(o);
  }
  return o;
}

describe('initial state', () => {
  it('starts on, in Calculate, with no latch and default settings', () => {
    expect(s0.power).toBe('on');
    expect(s0.app).toBe('calculate');
    expect(s0.modifier).toBe('none');
    expect(s0.stoPending).toBe(false);
    expect(s0.settings).toEqual(DEFAULT_SETTINGS);
  });

  it('uses a hardware calculator initial settings', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      inputOutput: 'MathI/MathO', angleUnit: 'Deg', numberFormat: { kind: 'Norm', mode: 1 },
      engineerSymbol: false, fractionResult: 'd/c', complex: 'a+bi', statFrequency: false,
      spreadsheetAutoCalc: true, spreadsheetShowCell: 'Formula', equationComplexRoots: true,
      table: 'f(x)', decimalMark: 'Dot', digitSeparator: false, multiLineFont: 'Normal', qrCode: 'Version 11',
    });
  });
});

describe('SHIFT / ALPHA latch', () => {
  it('SHIFT latches and applies to the next key only', () => {
    const a = run('SHIFT');
    expect(a.modifier).toBe('shift');
    const b = press(a, 'SIN');
    expect(b.modifier).toBe('none');
    expect(b.lastPress?.fn?.id).toBe('asin');
    expect(press(b, 'SIN').lastPress?.fn?.id).toBe('sin');
  });

  it('ALPHA types variables', () => {
    expect(run('ALPHA', 'SIN').lastPress?.fn?.id).toBe('var.D');
    expect(run('ALPHA', 'LPAREN').lastPress?.fn?.id).toBe('var.y');
    expect(run('ALPHA', 'MPLUS').lastPress?.fn?.id).toBe('var.M');
  });

  it('pressing the lit modifier again releases it', () => {
    expect(run('SHIFT', 'SHIFT').modifier).toBe('none');
    expect(run('ALPHA', 'ALPHA').modifier).toBe('none');
  });

  it('pressing the other modifier switches to it', () => {
    expect(run('SHIFT', 'ALPHA').modifier).toBe('alpha');
    expect(run('ALPHA', 'SHIFT').modifier).toBe('shift');
  });

  it('a key with an empty layer clears the latch and does nothing', () => {
    const s = run('SHIFT', 'D4');
    expect(s.modifier).toBe('none');
    expect(s.lastPress).toMatchObject({ key: 'D4', layer: 'shift', fn: null });
    expect(run('ALPHA', 'D7').lastPress?.fn).toBeNull();
  });

  it('every key works in every layer, in every app', () => {
    for (const app of APPS) {
      for (const k of KEYS) {
        for (const pre of [[], ['SHIFT'], ['ALPHA']] as KeyId[][]) {
          const s = pressAll({ ...s0, app: app.id }, [...pre, k.id]);
          if (k.id !== 'SHIFT' && k.id !== 'ALPHA') expect(s.modifier).toBe('none');
        }
      }
    }
  });
});

describe('STO latch', () => {
  it('lights STO and takes a variable key without ALPHA', () => {
    const a = run('STO');
    expect(a.stoPending).toBe(true);
    expect(indicatorsOf(a).has('STO')).toBe(true);
    const b = press(a, 'COS');
    expect(b.stoPending).toBe(false);
    expect(b.lastPress?.storeTo).toBe('E');
  });

  it('covers all nine variables', () => {
    const map: Array<[KeyId, string]> = [
      ['NEG', 'A'], ['DMS', 'B'], ['INV', 'C'], ['SIN', 'D'], ['COS', 'E'], ['TAN', 'F'], ['MPLUS', 'M'], ['X', 'x'], ['LPAREN', 'y'],
    ];
    for (const [k, v] of map) expect(run('STO', k).lastPress?.storeTo).toBe(v);
  });

  it('AC or another key cancels it', () => {
    expect(run('STO', 'AC').stoPending).toBe(false);
    const s = run('STO', 'D5');
    expect(s.stoPending).toBe(false);
    expect(s.lastPress?.storeTo).toBeUndefined();
  });

  it('SHIFT STO is RECALL, not STO', () => {
    const s = run('SHIFT', 'STO');
    expect(s.stoPending).toBe(false);
    expect(s.lastPress?.fn?.id).toBe('recall');
  });
});

describe('power', () => {
  it('SHIFT AC turns off; keys do nothing while off; ON turns on in the same app', () => {
    const off = pressAll({ ...s0, app: 'matrix' }, ['SHIFT', 'AC']);
    expect(off.power).toBe('off');
    expect(indicatorsOf(off).size).toBe(0);
    for (const k of KEYS) if (k.id !== 'ON') expect(press(off, k.id)).toBe(off);
    const on = press(off, 'ON');
    expect(on.power).toBe('on');
    expect(on.app).toBe('matrix');
    expect(on.modifier).toBe('none');
  });

  it('AC alone does not turn off', () => {
    expect(run('AC').power).toBe('on');
  });
});

describe('purity', () => {
  it('never mutates the input state', () => {
    const frozen = deepFreeze({ ...s0, settings: { ...s0.settings } });
    expect(() => pressAll(frozen, ['SHIFT', 'SIN', 'ALPHA', 'COS', 'STO', 'TAN', 'SHIFT', 'AC', 'ON'])).not.toThrow();
  });
});
