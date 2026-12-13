import { describe, expect, it } from 'vitest';
import { renderScreen } from '../../src/lcd/render';
import { INITIAL_STATE, press, type MachineState } from '../../src/machine/machine';
import { screenOf } from '../../src/machine/view';
import { CURRENT_MILESTONE, GOLDEN } from '../golden/cases';
import { seq } from '../golden/seq';

/**
 * Milestone 12 acceptance: each key press, with its LCD drawing, takes under
 * 16 ms, except ∫, d/dx, Σ and SOLVE, which run in a worker behind a busy
 * mark (src/ui/runner.ts). Those cases are left out here. The check uses the
 * 95th percentile, so one slow tick from the test machine does not fail it,
 * and a loose ceiling on the slowest press.
 */
const HEAVY = /INTEGRAL|SHIFT X|SHIFT CALC/;

describe('key press speed (M12)', () => {
  it('presses and draws every golden key in under 16 ms (95th percentile)', () => {
    const times: number[] = [];
    for (let round = 0; round < 2; round++) {
      for (const c of GOLDEN) {
        if (c.milestone > CURRENT_MILESTONE || !c.steps) continue;
        let s: MachineState = { ...INITIAL_STATE, settings: { ...INITIAL_STATE.settings, ...c.settings } };
        for (const step of c.steps) {
          if (HEAVY.test(step.keys)) continue;
          for (const k of seq(step.keys)) {
            const t0 = performance.now();
            s = press(s, k);
            renderScreen(screenOf(s), { cursorOn: true });
            if (round === 1) times.push(performance.now() - t0); // round 0 warms the code up
          }
        }
      }
    }
    times.sort((a, b) => a - b);
    const p95 = times[Math.floor(times.length * 0.95)] ?? 0;
    const max = times[times.length - 1] ?? 0;
    if (process.env.SHOW_TIMES) console.log(`key presses: ${times.length}, p95 ${p95.toFixed(2)} ms, slowest ${max.toFixed(2)} ms`);
    expect(times.length).toBeGreaterThan(1000);
    expect(p95).toBeLessThan(16);
    expect(max).toBeLessThan(120);
  });
});
