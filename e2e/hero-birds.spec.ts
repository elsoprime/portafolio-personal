import { expect, test, type ElementHandle, type Page } from '@playwright/test';
import { hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

// Stage Aves · Vuelo del prototipo (odd/tasks/aves-vuelo-prototipo.md in the resources repo): the birds are drawn by a script
// (src/components/hero-birds.tsx) on a canvas in the coast layer, each with a hidden `data-species` marker. `?aves=<seed>&avesx=<speed>` (dev only) fixes the random seed and speeds the clock up.
const QUERY = '?hora=dia&clima=despejado&aves=7&avesx=4';
const GULLS = '#hero .coast-birds [data-species=gaviota]';

const slider = (page: Page) => hud(page).getByRole('slider', { name: 'Hora de la escena' });

/** CSS animations running right now on elements inside `selector`. */
const running = (page: Page, selector: string): Promise<number> =>
  page.evaluate(
    (sel) =>
      document.getAnimations().filter((a) => a instanceof CSSAnimation && a.playState === 'running' && a.effect instanceof KeyframeEffect && a.effect.target?.closest(sel)).length,
    selector,
  );

/** The `data-pose` marker (`translate(x y)` in picture units) of every bird on screen, in document order. */
const where = (page: Page): Promise<(string | null)[]> => page.locator(GULLS).evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-pose')));

const x = (transform: string | null): number => Number(/translate\(([-\d.]+)/.exec(transform ?? '')?.[1] ?? NaN);

/** Waits for a gull that is already moving. */
async function gullFlying(page: Page): Promise<void> {
  await expect.poll(async () => (await where(page)).filter((t) => t !== null && x(t) < 1990).length, { timeout: 30_000 }).toBeGreaterThan(0);
}

test('the swans animate by day and at dusk, and pause in the full night (H3)', async ({ page }) => {
  await openHero(page, '?hora=noche&clima=despejado');
  await expect.poll(() => running(page, '#hero .coast .daylife')).toBe(0);

  await openHero(page, '?hora=dia&clima=despejado');
  await expect.poll(() => running(page, '#hero .coast .daylife')).toBeGreaterThan(0);
  await slider(page).fill('100');
  await expect.poll(() => running(page, '#hero .coast .daylife')).toBe(0);
  // Late dusk: the swans are still seen (--life > 0), so they keep swimming.
  await slider(page).fill('75');
  await expect.poll(() => running(page, '#hero .coast .daylife')).toBeGreaterThan(0);
});

test('a gull crossing enters on the right, flies to the left and leaves', async ({ page }) => {
  await openHero(page, QUERY);
  await expect(page.locator(GULLS).first()).toBeAttached({ timeout: 30_000 });
  const first: ElementHandle<Element> | null = await page.locator(GULLS).first().elementHandle();
  expect(first).not.toBeNull();
  await expect.poll(() => first!.evaluate((node) => node.getAttribute('data-pose'))).toMatch(/translate\(/);
  const entry = x(await first!.evaluate((node) => node.getAttribute('data-pose')));
  expect(entry).toBeGreaterThan(1700);
  let far = entry;
  await expect
    .poll(
      async () => {
        const at = x(await first!.evaluate((node) => node.getAttribute('data-pose')));
        if (Number.isFinite(at)) far = Math.min(far, at);
        return first!.evaluate((node) => node.isConnected);
      },
      { timeout: 60_000, intervals: [50] },
    )
    .toBe(false);
  expect(far, 'it crossed the picture before leaving').toBeLessThan(400);
});

const STOPS: Record<string, (page: Page) => Promise<void>> = {
  Pausar: async (page) => {
    await hud(page).getByRole('button', { name: 'Pausar' }).click();
  },
  'the full night': async (page) => {
    await slider(page).fill('100');
  },
  'a hidden tab': async (page) => {
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
  },
  'the hero off screen': async (page) => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.locator('#hero')).toHaveAttribute('data-offscreen', 'true');
  },
};

for (const [name, stop] of Object.entries(STOPS)) {
  test(`${name} stops the birds where they are`, async ({ page }) => {
    await openHero(page, QUERY);
    await gullFlying(page);
    await stop(page);
    // Let the frame in flight finish, then two samples apart must be identical.
    await page.waitForTimeout(300);
    const before = await where(page);
    expect(before.length).toBeGreaterThan(0);
    await page.waitForTimeout(700);
    expect(await where(page)).toEqual(before);
  });
}

test('Reanudar sends the birds on again', async ({ page }) => {
  await openHero(page, QUERY);
  await gullFlying(page);
  const pause = hud(page).getByRole('button', { name: /^(Pausar|Reanudar)$/ });
  await pause.click();
  await expect(pause).toHaveText('Reanudar');
  await page.waitForTimeout(300);
  const frozen = await where(page);
  await pause.click();
  await expect.poll(async () => JSON.stringify(await where(page)) !== JSON.stringify(frozen)).toBe(true);
});

test('with reduced motion there are no birds and nothing moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openHero(page, '?hora=dia&clima=despejado&aves=7&avesx=20');
  await page.waitForTimeout(3000);
  await expect(page.locator('#hero [data-species]')).toHaveCount(0);
  await expect.poll(() => running(page, '#hero .coast')).toBe(0);
});
