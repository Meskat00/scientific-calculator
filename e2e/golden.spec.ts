import { expect, test, type Page } from '@playwright/test';
import { keyDef, type KeyId } from '../src/keys/keys';
import { INITIAL_STATE, press } from '../src/machine/machine';
import { screenOf } from '../src/machine/view';
import { CURRENT_MILESTONE, GOLDEN, type GoldenCase } from '../tests/golden/cases';
import { seq } from '../tests/golden/seq';

/**
 * Milestone 12 acceptance: the golden cases run in a real browser, once by
 * clicking the faceplate and once by typing on the PC keyboard.
 *
 * The expected answers are checked headless by tests/golden/golden.test.ts.
 * Here the page must show the same screen as the headless machine after the
 * same keys, read from the LCD's accessible name, so the two together check
 * the answer as the user sees it.
 *
 * Cases that start in another app or with other settings are left out: the
 * page always starts from the power-on state.
 */
const CASES = GOLDEN.filter((c) => c.milestone > 1 && c.milestone <= CURRENT_MILESTONE && c.steps && !c.app && !c.settings);

const label = (keys: readonly KeyId[]): string => {
  const lines = screenOf(keys.reduce(press, INITIAL_STATE)).lines;
  const text = lines.join('. ');
  return text ? `Calculator display: ${text}` : 'Calculator display';
};

async function open(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('canvas.lcd')).toBeVisible();
  return errors;
}

/** The PC key for one calculator key, or null when it has none. */
function pcKey(id: KeyId): string | null {
  return keyDef(id).pc?.[0] ?? null;
}

const typeable = (c: GoldenCase): boolean => (c.steps ?? []).every((s) => seq(s.keys).every((k) => pcKey(k) !== null));

test.describe('golden cases by clicking the faceplate', () => {
  for (const c of CASES) {
    test(`[M${c.milestone}] ${c.name}`, async ({ page }) => {
      const errors = await open(page);
      const done: KeyId[] = [];
      for (const step of c.steps ?? []) {
        for (const k of seq(step.keys)) {
          await page.locator(`button[data-key="${k}"]`).click();
          done.push(k);
        }
        await expect(page.locator('canvas.lcd')).toHaveAttribute('aria-label', label(done), { timeout: 15_000 });
      }
      expect(errors).toEqual([]);
    });
  }
});

test.describe('golden cases by typing on the PC keyboard', () => {
  for (const c of CASES.filter(typeable)) {
    test(`[M${c.milestone}] ${c.name}`, async ({ page }) => {
      const errors = await open(page);
      const done: KeyId[] = [];
      for (const step of c.steps ?? []) {
        for (const k of seq(step.keys)) {
          const pc = pcKey(k);
          if (pc) await page.keyboard.press(pc);
          done.push(k);
        }
        await expect(page.locator('canvas.lcd')).toHaveAttribute('aria-label', label(done), { timeout: 15_000 });
      }
      expect(errors).toEqual([]);
    });
  }
});

test('works offline after the first load and keeps memory across a reload', async ({ page, context }) => {
  await open(page);
  await page.evaluate(async () => navigator.serviceWorker.ready);
  await page.reload(); // the service worker now controls the page
  for (const k of ['D5', 'STO', 'NEG'] as const) await page.locator(`button[data-key="${k}"]`).click();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('canvas.lcd')).toBeVisible();
  await page.locator('button[data-key="ALPHA"]').click();
  await page.locator('button[data-key="NEG"]').click();
  await page.locator('button[data-key="EQ"]').click();
  await expect(page.locator('canvas.lcd')).toHaveAttribute('aria-label', /5$/);
});

test('every key is a focusable button with a spoken name', async ({ page }) => {
  await open(page);
  const keys = page.locator('button[data-key]');
  await expect(keys).toHaveCount(50);
  const sin = page.getByRole('button', { name: /^sine\. SHIFT, then sin: inverse sine\./ });
  await expect(sin).toHaveCount(1);
  await sin.focus();
  await expect(sin).toBeFocused();
});
