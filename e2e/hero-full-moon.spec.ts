import { expect, test, type Page } from '@playwright/test';
import { hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

// C6/C11 (stage E) on the real moon (stage B3, odd/tasks/b-luna-real.md): on full-moon nights the Voladora's silhouette crosses the moon
// disc inside the moon layer. A real full moon is `isFullMoon(now)` (the page's clock is fixed); in development `?luna` forces the phase.

const SILHOUETTE = /\/hero\/marea\/voladora-silueta\.svg/;
/** 2026-12-24 05:00 UTC: full moon (99.9 % lit) near the apex of its arc over Ancud. 2026-12-22 06:00 UTC: up but 95 % lit, not full. */
const FULL_MOON_UP = new Date('2026-12-24T05:00:00Z');
const GIBBOUS_UP = new Date('2026-12-22T06:00:00Z');

const silhouette = (page: Page) => page.locator('#escena .moon .moon-voladora');

function silhouetteRequests(page: Page): string[] {
  const requested: string[] = [];
  page.on('request', (request) => {
    if (SILHOUETTE.test(request.url())) requested.push(request.url());
  });
  return requested;
}

/** Holds the pass at `ms` into its 180 s cycle and returns the silhouette's centre and the moon disc's box. */
async function passAt(page: Page, ms: number) {
  return silhouette(page).evaluate((el, at) => {
    const [animation] = el.getAnimations();
    if (!animation) return null;
    animation.pause();
    animation.currentTime = at;
    const box = el.getBoundingClientRect();
    const moon = el.closest('.moon-glow')?.getBoundingClientRect();
    if (!moon) return null;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, left: moon.left, right: moon.right, top: moon.top, bottom: moon.bottom };
  }, ms);
}

async function expectCrossing(page: Page): Promise<void> {
  await expect(silhouette(page)).toHaveCount(1);
  const before = await passAt(page, 0);
  const middle = await passAt(page, 4500);
  const after = await passAt(page, 9000);
  const later = await passAt(page, 120_000);
  for (const [name, at] of Object.entries({ before, middle, after, later })) expect(at, name).not.toBeNull();
  if (!before || !middle || !after || !later) return;
  expect(before.x, 'starts left of the disc').toBeLessThan(before.left);
  expect(middle.x, 'mid-pass over the disc').toBeGreaterThan(middle.left);
  expect(middle.x, 'mid-pass over the disc').toBeLessThan(middle.right);
  expect(middle.y).toBeGreaterThan(middle.top);
  expect(middle.y).toBeLessThan(middle.bottom);
  expect(after.x, 'ends right of the disc').toBeGreaterThan(after.right);
  expect(later.x, 'waits off the disc until the next pass').toBeGreaterThan(later.right);
}

test('on a real full-moon night the silhouette crosses the real disc inside the moon layer, and its image is requested then', async ({ page }) => {
  const requested = silhouetteRequests(page);
  await page.clock.setFixedTime(FULL_MOON_UP);
  await openHero(page, '?hora=noche&clima=despejado');
  await expectCrossing(page);
  await expect(page.locator('#escena .full-moon')).toHaveCount(0);
  await expect.poll(() => requested.length).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(async (src) => (await fetch(src)).ok, '/hero/marea/voladora-silueta.svg')).toBe(true);
});

test('the Voladora of the moon is the only figure left at night (lanchas-realistas T2, D5): no sea myth, Brujo or sky Voladora, and none of their images is requested', async ({ page }) => {
  const removed: string[] = [];
  page.on('request', (request) => {
    if (/\/hero\/marea\/(brujo|voladora|pincoya|trauco|invunche|islotes)\.(avif|webp)/.test(request.url())) removed.push(request.url());
  });
  await openHero(page, '?hora=noche&clima=despejado&luna=llena');
  await expect(page.locator('#hero')).toHaveAttribute('data-fx', /myth/);
  await expectCrossing(page);
  await expect(page.locator('#escena .myth-cast, #escena .islet, #escena [class*="myth-"]')).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(removed).toEqual([]);
});

test('with ?luna=llena (development) the silhouette crosses the real disc at the apex', async ({ page }) => {
  await openHero(page, '?hora=noche&clima=despejado&luna=llena');
  await expectCrossing(page);
});

test('it dims with the clouds like the moon (nublado)', async ({ page }) => {
  await openHero(page, '?hora=noche&clima=nublado&luna=llena');
  await expect(silhouette(page)).toHaveCount(1);
  await expect(page.locator('#escena .moon-glow')).toHaveCSS('opacity', '0.4');
  expect(await silhouette(page).evaluate((el) => el.closest('.moon-glow') !== null)).toBe(true);
});

test('outside a full moon there is no silhouette and it is not requested: ?luna=0.3 and a real 95 % moon', async ({ page }) => {
  const requested = silhouetteRequests(page);
  await openHero(page, '?hora=noche&clima=despejado&luna=0.3');
  await expect(page.locator('#escena .moon-glow')).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(silhouette(page)).toHaveCount(0);
  await page.clock.setFixedTime(GIBBOUS_UP);
  await openHero(page, '?hora=noche&clima=despejado');
  await expect(page.locator('#escena .moon-glow')).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(silhouette(page)).toHaveCount(0);
  expect(requested).toEqual([]);
});

test('by day nothing of the crossing is rendered or requested, even on a real full moon with ?luna=llena', async ({ page }) => {
  const requested = silhouetteRequests(page);
  await page.clock.setFixedTime(FULL_MOON_UP);
  await openHero(page, '?hora=dia&clima=despejado&luna=llena');
  await hud(page).getByRole('slider', { name: 'Hora de la escena' }).fill('70');
  await page.waitForTimeout(1500);
  await expect(silhouette(page)).toHaveCount(0);
  expect(requested).toEqual([]);
});

test('with reduced motion the silhouette is hidden, nothing of the moon animates and the image is not requested', async ({ page }) => {
  const requested = silhouetteRequests(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openHero(page, '?hora=noche&clima=despejado&luna=llena');
  await expect(page.locator('#escena .moon-glow')).toBeVisible();
  await expect(silhouette(page)).toHaveCSS('display', 'none');
  const animating = await page.locator('#escena .moon').evaluate((el) => [el, ...el.querySelectorAll('*')].flatMap((node) => node.getAnimations()).length);
  expect(animating).toBe(0);
  await page.waitForTimeout(1500);
  expect(requested).toEqual([]);
});

test('the pause of the scene and a hidden tab stop the crossing', async ({ page }) => {
  await openHero(page, '?hora=noche&clima=despejado&luna=llena');
  const state = (): Promise<string | undefined> => silhouette(page).evaluate((el) => el.getAnimations()[0]?.playState);
  await expect.poll(state).toBe('running');
  const pause = hud(page).getByRole('button', { name: /^(Pausar|Reanudar)$/ });
  await pause.click();
  await expect.poll(state).toBe('paused');
  await pause.click();
  await expect.poll(state).toBe('running');
  // HeroMotion writes data-hidden on a hidden tab; set it as it would.
  await page.locator('#hero').evaluate((el) => {
    el.dataset.hidden = 'true';
  });
  await expect.poll(state).toBe('paused');
});
