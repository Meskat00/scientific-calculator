import { expect, test } from '@playwright/test';

test.describe('faceplate and Calculate', () => {
  test.beforeEach(async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    test.info().annotations.push({ type: 'console-errors', description: JSON.stringify(errors) });
    await expect(page.locator('canvas.lcd')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('has 50 key buttons and a 192×63 LCD scaled by a whole number', async ({ page }) => {
    await expect(page.locator('button[data-key]')).toHaveCount(50);
    const size = await page.locator('canvas.lcd').evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
    expect((size[0] ?? 0) % 192).toBe(0);
    expect((size[1] ?? 0) % 63).toBe(0);
  });

  test('clicking SHIFT then sin gives inverse sine', async ({ page }) => {
    const hash0 = await page.locator('canvas.lcd').getAttribute('data-hash');
    await page.getByRole('button', { name: /^SHIFT$/ }).click();
    expect(await page.locator('canvas.lcd').getAttribute('data-hash')).not.toBe(hash0);
    await page.locator('button[data-key="SIN"]').click();
    await expect(page.locator('canvas.lcd')).toHaveAttribute('aria-label', 'Calculator display: sin⁻¹(');
  });

  test('PC keyboard: Shift taps latch and release SHIFT; 7 * 6 Enter gives 42', async ({ page }) => {
    await page.keyboard.press('Shift');
    await page.keyboard.press('Shift');
    await page.keyboard.press('7');
    await page.keyboard.press('Shift+8');
    await page.keyboard.press('6');
    await page.keyboard.press('Enter');
    await expect(page.locator('canvas.lcd')).toHaveAttribute('aria-label', 'Calculator display: 7×6. 42');
  });

  test('SHIFT AC turns off and ON turns on', async ({ page }) => {
    await page.locator('button[data-key="SHIFT"]').click();
    await page.locator('button[data-key="AC"]').click();
    await expect(page.locator('.calc')).toHaveClass(/off/);
    await page.locator('button[data-key="ON"]').click();
    await expect(page.locator('.calc')).not.toHaveClass(/off/);
  });
});
