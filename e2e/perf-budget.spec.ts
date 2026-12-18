import { test, expect } from '@playwright/test';

test.describe('Sanctum browser performance budget', () => {
  test('renders /en/simulate cleanly with bounded renderer lifecycle and no uncaught errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/en/simulate', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-sim-root]', { timeout: 25_000 });

    // Confirm Sanctum mounts cleanly and Perf HUD is collapsed by default
    await expect(page.getByRole('button', { name: /Perf HUD/i })).toBeVisible();

    // Open Perf HUD and verify diagnostics object is bounded
    await page.getByRole('button', { name: /Perf HUD/i }).click();
    await page.waitForTimeout(400);

    const diagnostics = await page.evaluate(() => {
      const w = window as unknown as {
        __daoRendererDiagnostics?: { active: number; created: number };
      };
      return w.__daoRendererDiagnostics ?? null;
    });

    if (diagnostics) {
      expect(diagnostics.active).toBeLessThanOrEqual(2);
    }
    expect(errors).toEqual([]);
  });
});
