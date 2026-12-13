// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { keyDef, type KeyId } from '../../src/keys/keys';
import { press, type MachineState } from '../../src/machine/machine';
import { screenOf } from '../../src/machine/view';
import { mountApp, type App } from '../../src/ui/app';
import { CURRENT_MILESTONE, GOLDEN, type GoldenCase } from '../golden/cases';
import { seq } from '../golden/seq';

/**
 * Milestone 12: the golden cases through the real page code, in jsdom, once by
 * clicking the faceplate buttons and once by sending PC key events. This is the
 * part of the Playwright run (e2e/golden.spec.ts) that can run without a
 * browser; the screen must read the same as the headless machine's.
 */
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];

const CASES = GOLDEN.filter((c) => c.milestone > 1 && c.milestone <= CURRENT_MILESTONE && c.steps && !c.app && !c.settings);
const pcKey = (id: KeyId): string | null => keyDef(id).pc?.[0] ?? null;
const typeable = (c: GoldenCase): boolean => (c.steps ?? []).every((s) => seq(s.keys).every((k) => pcKey(k) !== null));

let app: App | null = null;
afterEach(() => {
  app?.setActive(false);
  app = null;
});

function mount(): { root: HTMLElement; app: App } {
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.getElementById('app') as HTMLElement;
  app = mountApp(root, { workerFactory: () => null });
  return { root, app };
}

const label = (s: MachineState): string => {
  const text = screenOf(s).lines.join('. ');
  return text ? `Calculator display: ${text}` : 'Calculator display';
};

function run(c: GoldenCase, send: (root: HTMLElement, k: KeyId) => void): void {
  const { root, app: a } = mount();
  let expected = a.state();
  for (const step of c.steps ?? []) {
    for (const k of seq(step.keys)) {
      send(root, k);
      expected = press(expected, k);
    }
    expect(root.querySelector('canvas.lcd')?.getAttribute('aria-label'), step.keys).toBe(label(expected));
  }
}

describe('golden cases by clicking the faceplate (jsdom)', () => {
  for (const c of CASES) {
    it(`[M${c.milestone}] ${c.name}`, () => run(c, (root, k) => root.querySelector<HTMLButtonElement>(`button[data-key="${k}"]`)?.click()));
  }
});

describe('golden cases by typing on the PC keyboard (jsdom)', () => {
  const list = CASES.filter(typeable);
  it('covers a fair share of the suite', () => expect(list.length).toBeGreaterThan(10));
  for (const c of list) {
    it(`[M${c.milestone}] ${c.name}`, () =>
      run(c, (_root, k) => {
        const pc = pcKey(k) ?? '';
        window.dispatchEvent(new KeyboardEvent('keydown', { key: pc, bubbles: true, cancelable: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: pc, bubbles: true, cancelable: true }));
      }));
  }
});
