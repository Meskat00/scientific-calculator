import { describe, expect, it } from 'vitest';
import { INITIAL_STATE, press, type MachineState } from '../../src/machine/machine';
import { answerText, screenText } from '../../src/machine/view';
import { CURRENT_MILESTONE, GOLDEN, type GoldenCase } from './cases';
import { seq } from './seq';

function start(c: GoldenCase): MachineState {
  return {
    ...INITIAL_STATE,
    app: c.app ?? INITIAL_STATE.app,
    settings: { ...INITIAL_STATE.settings, ...c.settings },
  };
}

describe('golden suite', () => {
  for (const c of GOLDEN) {
    const label = `[M${c.milestone}] ${c.name}`;
    if (c.milestone > CURRENT_MILESTONE || !c.steps) {
      it.todo(label);
      continue;
    }
    it(label, () => {
      let s = start(c);
      for (const step of c.steps ?? []) {
        s = seq(step.keys).reduce(press, s);
        // Milestone 1 cases check the status line; later ones the answer (result or error title).
        expect(c.milestone === 1 ? (screenText(s).split('\n')[0] ?? '') : answerText(s)).toBe(step.expect);
      }
    });
  }

  it('every key script in the suite parses, including future milestones', () => {
    for (const c of GOLDEN) for (const step of c.steps ?? []) expect(() => seq(step.keys)).not.toThrow();
  });
});
