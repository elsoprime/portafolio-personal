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
      // The exact moment the room is revealed (`.kroom[data-ready]`), so the check starts there and not at an estimate.
      new MutationObserver((_records, observer) => {
        if (!document.querySelector('.kroom[data-ready]')) return;
        Reflect.set(window, '__roomReadyAt', performance.now());
        observer.disconnect();
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-ready'] });
    });
    // Use the live Strapi server, not the intentionally disconnected error-page server.
    const livePort = Number(process.env.E2E_PROD_PORT ?? '3300') + 1;
    await page.goto(`http://127.0.0.1:${livePort}/cocina`);
    await expect(page.getByRole('heading', { level: 1, name: /La cocina/ })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
    await page.waitForTimeout(2500);
    const tasks = await page.evaluate((): { start: number; duration: number }[] => {
      const value: unknown = Reflect.get(window, '__tasks');
      return Array.isArray(value) ? value.map((task) => ({ start: Number(Reflect.get(task, 'start')), duration: Number(Reflect.get(task, 'duration')) })) : [];
    });
    const readyAt = await page.evaluate((): number => Number(Reflect.get(window, '__roomReadyAt')));
    expect(Number.isFinite(readyAt)).toBe(true);
    // A task still running when the room appears counts. Before the reveal, a cold first visit evaluates the framework chunk (React DOM, the
    // Next client and hydrateRoot) in one task that grows past 50 ms when the CPU is shared with other browsers; traces show no kitchen code
    // in it (.atl/cocina-definitiva/long-task-cold.md), and the room is not on screen yet, so it is left out. The 50 ms threshold is the browser's.
    const after = tasks.filter((task) => task.start + task.duration > readyAt);
    expect(after, `long tasks from the moment the room appeared: ${JSON.stringify(after)}`).toEqual([]);
  });
});
