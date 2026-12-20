import { expect, test } from '@playwright/test';
import { heroImagesLoaded, openHero } from './hero-helpers';

/*
 * Load budget (D15, audit L33): on a phone with a 2x screen each background is downloaded at ONE width, the one the <img> picked
 * (the WebGL water reuses it), and the backgrounds of the other times of day only come with the first touch of the slider.
 * No `?hora=` (a development-only override): the scene follows the real Ancud time, so the test does not depend on the phase and runs
 * the same against the dev server and a production build (`npm run build`, then `npx next start -H 127.0.0.1 -p 3000` before
 * `npx playwright test e2e/load-budget.spec.ts`; the config reuses a server already on port 3000).
 */
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });

test('a phone with a 2x screen downloads one width per hero background, and the others only after the first touch of the slider', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'phone budget');
  const widths = new Map<string, Set<number>>();
  page.on('request', (request) => {
    const match = /\/hero\/marea\/(day|tarde|night)-(\d+)\.(?:avif|webp)/.exec(request.url());
    if (!match?.[1]) return;
    const set = widths.get(match[1]) ?? new Set<number>();
    set.add(Number(match[2]));
    widths.set(match[1], set);
  });
  await openHero(page);
  // The water mounts after the page is idle and has settled once it is no longer "loading" (on, fallback or unsupported).
  await expect(page.locator('.water-host')).toHaveAttribute('data-state', /^(measuring|on|fallback|unsupported)$/, { timeout: 30_000 });
  const picked = await page.locator('#escena img[fetchpriority="high"]').evaluate((img) => Number(/-(\d+)\.\w+$/.exec((img as HTMLImageElement).currentSrc)?.[1]));
  expect(picked).toBeGreaterThan(0);
  expect(widths.size, 'before any touch the other backgrounds are not requested').toBeLessThan(3);

  await heroImagesLoaded(page);
  await expect.poll(() => [...widths.keys()].sort(), { timeout: 30_000 }).toEqual(['day', 'night', 'tarde']);
  // Let the water fetch whatever it wants after the touch, then every background has been requested at exactly the width of the <img>.
  await page.waitForTimeout(1500);
  for (const [phase, set] of widths) expect([...set], phase).toEqual([picked]);
});
