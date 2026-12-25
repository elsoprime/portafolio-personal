import { expect, test } from '@playwright/test';

// Runs only with playwright.prod.config.ts (`npm run test:e2e:prod`): the production build served by `next start`.
// «No long task» is a claim about what the visitor gets. `next dev` adds its own work (the devtools overlay, Fast Refresh, on-demand
// compilation) and, when the dev server is slow to answer, evaluates that work in one ~100 ms task at an arbitrary moment
// (.atl/cocina-definitiva/long-task-dev.md), so the check is not made against it.
test.describe('the kitchen does not freeze the page (production)', () => {
  test('no long task after the room appears (the canvas synthesis that froze the page ~0.5 s is gone)', async ({ page }) => {
    await page.addInitScript(() => {
      const tasks: { start: number; duration: number }[] = [];
      Reflect.set(window, '__tasks', tasks);
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) tasks.push({ start: entry.startTime, duration: entry.duration });
      }).observe({ type: 'longtask', buffered: true });
    });
    await page.goto('/cocina');
    await expect(page.getByRole('heading', { level: 1, name: /La cocina/ })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
    const readyAt = await page.evaluate(() => performance.now());
    await page.waitForTimeout(2500);
    const tasks = await page.evaluate((): { start: number; duration: number }[] => {
      const value: unknown = Reflect.get(window, '__tasks');
      return Array.isArray(value) ? value.map((task) => ({ start: Number(Reflect.get(task, 'start')), duration: Number(Reflect.get(task, 'duration')) })) : [];
    });
    const after = tasks.filter((task) => task.start > readyAt - 400);
    expect(after, `long tasks from the moment the room appeared: ${JSON.stringify(after)}`).toEqual([]);
  });
});
