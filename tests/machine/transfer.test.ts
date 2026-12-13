import { describe, expect, it } from 'vitest';
import { INITIAL_STATE, press, type MachineState } from '../../src/machine/machine';
import { answerText, screenText } from '../../src/machine/view';
import { packState, unpackState } from '../../src/machine/transfer';
import { D } from '../../src/engine/number';
import { CURRENT_MILESTONE, GOLDEN } from '../golden/cases';
import { seq } from '../golden/seq';

const roundTrip = (s: MachineState): MachineState => unpackState(JSON.parse(JSON.stringify(packState(s))));

describe('moving the machine state to a worker and back', () => {
  it('keeps every golden case identical when the state crosses over before each key', () => {
    for (const c of GOLDEN) {
      if (c.milestone > CURRENT_MILESTONE || !c.steps || c.milestone === 1) continue;
      let a: MachineState = { ...INITIAL_STATE, app: c.app ?? INITIAL_STATE.app, settings: { ...INITIAL_STATE.settings, ...c.settings } };
      let b = a;
      for (const step of c.steps) {
        for (const k of seq(step.keys)) {
          a = press(a, k);
          b = press(roundTrip(b), k);
        }
        expect(answerText(b), c.name).toBe(answerText(a));
        expect(screenText(b), c.name).toBe(screenText(a));
      }
    }
  });

  it('keeps digits and the sign of zero exactly', () => {
    const s = { ...INITIAL_STATE, memory: { ...INITIAL_STATE.memory, ans: new D('-0'), m: new D('1.23456789012345e-98') } };
    const back = roundTrip(s);
    expect(back.memory.ans.isNeg() && back.memory.ans.isZero()).toBe(true);
    expect(back.memory.m.eq(s.memory.m)).toBe(true);
    expect(back.memory.m).toBeInstanceOf(D);
  });

  it('refuses what it cannot carry', () => {
    expect(() => packState({ ...INITIAL_STATE, lastPress: new Date() as never })).toThrow(TypeError);
  });
});
