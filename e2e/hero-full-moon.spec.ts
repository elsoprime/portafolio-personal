import { expect, test, type Page } from '@playwright/test';
import { hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

// C6/C11 (stage E): on full-moon nights the Voladora's silhouette crosses the moon disc. Until stage B there is no moon disc on the site,
// so only the development override `?luna` shows it, over a provisional disc.

const SILHOUETTE = /\/hero\/marea\/voladora-silueta\.svg/;
const disc = (page: Page) => page.locator('#escena .myth-cast .full-moon');
const silhouette = (page: Page) => page.locator('#escena .myth-cast .full-moon-voladora');

function silhouetteRequests(page: Page): string[] {
  const requested: string[] = [];
  page.on('request', (request) => {
    if (SILHOUETTE.test(request.url())) requested.push(request.url());
  });
  return requested;
}

/** Holds the pass at `ms` into its 180 s cycle and returns the silhouette's centre and the disc's box. */
async function passAt(page: Page, ms: number) {
  return silhouette(page).evaluate((el, at) => {
    const [animation] = el.getAnimations();
    if (!animation) return null;
    animation.pause();
    animation.currentTime = at;
    const box = el.getBoundingClientRect();
    const moon = el.parentElement?.getBoundingClientRect();
    if (!moon) return null;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, left: moon.left, right: moon.right, top: moon.top, bottom: moon.bottom };
  }, ms);
}

test('with ?luna=llena at night the silhouette crosses the provisional disc, and its image is requested', async ({ page }) => {
  const requested = silhouetteRequests(page);
  await openHero(page, '?hora=noche&clima=despejado&luna=llena');
  await expect(page.locator('#escena .full-moon-provisional')).toBeVisible();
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
  await expect.poll(() => requested.length).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(async (src) => (await fetch(src)).ok, '/hero/marea/voladora-silueta.svg')).toBe(true);
});

test('with a phase that is not full (?luna=0.3) the disc is there but no silhouette, and it is not requested', async ({ page }) => {
  const requested = silhouetteRequests(page);
  await openHero(page, '?hora=noche&clima=despejado&luna=0.3');
  await expect(page.locator('#escena .full-moon-provisional')).toBeVisible();
  await expect(silhouette(page)).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(requested).toEqual([]);
});

test('by day the crossing is out of the layout and the silhouette is not requested, even with ?luna=llena', async ({ page }) => {
  const requested = silhouetteRequests(page);
  await openHero(page, '?hora=dia&clima=despejado&luna=llena');
  await expect(disc(page)).toHaveCount(1);
  await expect(disc(page)).toBeHidden();
  await hud(page).getByRole('slider', { name: 'Hora de la escena' }).fill('70');
  await expect(disc(page)).toBeHidden();
  await page.waitForTimeout(1500);
  expect(requested).toEqual([]);
});

test('with reduced motion the silhouette is hidden and nothing of the crossing animates', async ({ page }) => {
  const requested = silhouetteRequests(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openHero(page, '?hora=noche&clima=despejado&luna=llena');
  await expect(page.locator('#escena .full-moon-provisional')).toBeVisible();
  await expect(silhouette(page)).toHaveCSS('display', 'none');
  const animating = await disc(page).evaluate((el) => [el, ...el.querySelectorAll('*')].flatMap((node) => node.getAnimations()).length);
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

test('without a moon disc (no override, as in production until stage B) nothing new is rendered or requested at night', async ({ page }) => {
  const requested = silhouetteRequests(page);
  await openHero(page, '?hora=noche&clima=despejado');
  await expect(page.locator('#escena .myth-cast')).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(disc(page)).toHaveCount(0);
  expect(requested).toEqual([]);
});
