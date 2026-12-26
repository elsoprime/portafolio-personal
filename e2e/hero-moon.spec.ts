import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

// Stage B2 (odd/tasks/b-luna-real.md): the real moon of Ancud on the hero, night only, on the arc of moonSky, its phase cut by a mask.
// The page's clock is fixed where it matters: the moon is the one of the real instant (moonSky(now)) unless `?luna` forces it.

const MOON_FILES = /\/hero\/marea\/luna\./;
/** 2026-12-22 06:00 UTC: the moon is up over Ancud (progress 0.86, x 0.757, 95 % lit); 18:00 UTC the same day it is below the horizon. */
const MOON_UP = new Date('2026-12-22T06:00:00Z');
const MOON_DOWN = new Date('2026-12-22T18:00:00Z');

/**
 * Height of the disc in the picture for an arc height `y` of moonSky: as is on a wide screen; on a phone (max-width 900px, the hero's breakpoint)
 * the arc keeps its rise and set on the horizon (0.42) and climbs to 55 % of its height, so the moon stays clear of the copy (owner, B2 review).
 */
const onScreenY = (page: Page, y: number): number => ((page.viewportSize()?.width ?? 1440) <= 900 ? 0.42 - (0.42 - y) * 0.55 : y);

const moon = (page: Page) => page.locator('#escena .moon');
const disc = (page: Page) => page.locator('#escena .moon-glow');

function moonRequests(page: Page): string[] {
  const requested: string[] = [];
  page.on('request', (request) => {
    if (MOON_FILES.test(request.url())) requested.push(request.url());
  });
  return requested;
}

/** Centre and diameter of the disc as fractions of the back layer (the picture box every layer shares). */
async function discInPicture(page: Page) {
  return disc(page).evaluate((el) => {
    const box = el.getBoundingClientRect();
    const layer = el.closest('.layer-back')?.getBoundingClientRect();
    if (!layer) return null;
    return { x: (box.x + box.width / 2 - layer.x) / layer.width, y: (box.y + box.height / 2 - layer.y) / layer.height, d: box.width / layer.width };
  });
}

/**
 * Brightness of the left half of the disc on screen over the right half's. The weather layers are hidden over it (the clouds drift over the
 * disc), so only the moon itself is measured.
 */
async function leftOverRight(page: Page): Promise<number> {
  const box = await disc(page).boundingBox();
  if (!box) return Number.NaN;
  const png = await page.screenshot({ clip: box, animations: 'disabled' });
  const { data, info } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true });
  let left = 0;
  let right = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const value = data[y * info.width + x] ?? 0;
      if (x < info.width / 2) left += value;
      else right += value;
    }
  }
  return left / right;
}

const HIDE_OVERLAYS = '#escena .fx { visibility: hidden !important; }';

test('by day the moon is not rendered and its image is not requested, even with ?luna and after the slider moves before the night', async ({ page }) => {
  const requested = moonRequests(page);
  await openHero(page, '?hora=dia&clima=despejado&luna=0.5');
  await expect(moon(page)).toHaveCount(0);
  await hud(page).getByRole('slider', { name: 'Hora de la escena' }).fill('70');
  await page.waitForTimeout(1500);
  await expect(moon(page)).toHaveCount(0);
  expect(requested).toEqual([]);
});

test('on a night with the moon below the horizon nothing is rendered or requested', async ({ page }) => {
  const requested = moonRequests(page);
  await page.clock.setFixedTime(MOON_DOWN);
  await openHero(page, '?hora=noche&clima=despejado');
  await page.waitForTimeout(1500);
  await expect(moon(page)).toHaveCount(0);
  expect(requested).toEqual([]);
});

test('on a night with the moon up it is drawn where moonSky puts it, and its image is requested then', async ({ page }) => {
  const requested = moonRequests(page);
  await page.clock.setFixedTime(MOON_UP);
  await openHero(page, '?hora=noche&clima=despejado');
  await expect(disc(page)).toBeVisible();
  const at = await discInPicture(page);
  expect(at).not.toBeNull();
  expect(at?.x).toBeCloseTo(0.757, 2);
  expect(at?.y).toBeCloseTo(onScreenY(page, 0.298), 2);
  expect(at?.d).toBeCloseTo(0.026, 3);
  await expect.poll(() => requested.length).toBeGreaterThan(0);
});

test('with ?luna=0.5 the full moon is at the apex of the arc, above the water and behind the clouds', async ({ page }) => {
  await openHero(page, '?hora=noche&clima=despejado&luna=0.5');
  await expect(disc(page)).toBeVisible();
  // The water is mounted once the page is idle (HeroWaterLoader): its place in the stack is read below.
  await expect(page.locator('#escena .water-host')).toHaveCount(1);
  const at = await discInPicture(page);
  expect(at?.x).toBeCloseTo(0.65, 2);
  expect(at?.y).toBeCloseTo(onScreenY(page, 0.14), 2);
  // The still column of light shows under it until the WebGL water takes the reflection over (B3; hero-water.spec.ts pins that one): the water is
  // mounted above, so on a device that runs it the column has stepped aside by now.
  await expect
    .poll(async () => (await page.locator('#escena .water-host[data-state="on"]').count()) > 0 || (await page.locator('#escena .moon-path').isVisible()))
    .toBe(true);
  // The copy enters sliding up (`.load-in`, fadeUp): compare with where it rests, not with a block still on its way (it crossed the disc on a phone).
  await expect
    .poll(() => page.locator('.hero-copy').evaluate((el) => el.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running').length))
    .toBe(0);
  const overCopy = await disc(page).evaluate((el) => {
    const m = el.getBoundingClientRect();
    return [...document.querySelectorAll('.hero-copy > *')]
      .map((block) => block.getBoundingClientRect())
      .filter((b) => b.width > 0 && b.left < m.right && m.left < b.right && b.top < m.bottom && m.top < b.bottom).length;
  });
  expect(overCopy, 'the moon at the apex overlaps the hero copy').toBe(0);
  const order = await page.evaluate(() => {
    const all = [...document.querySelectorAll('#escena .layer-back > *')];
    const index = (selector: string) => all.findIndex((el) => el.matches(selector) || el.querySelector(selector) !== null);
    return { water: index('.water-host'), moon: index('.moon'), clouds: index('.fx-clouds') };
  });
  expect(order.moon).toBeGreaterThan(order.water);
  expect(order.moon).toBeLessThan(order.clouds);
});

test('a waxing quarter (?luna=0.25) is lit on the left and a waning one (?luna=0.75) on the right, as seen from Ancud', async ({ page }) => {
  // Polled: the halves only differ once the moon picture has arrived and been painted.
  // S3/D-T7: the clock starts folded; open, it is a transient overlay over the scene, so this scene check opens it folded.
  await openHero(page, '?hora=noche&clima=despejado&luna=0.25&hud=plegado');
  await page.addStyleTag({ content: HIDE_OVERLAYS });
  await expect.poll(() => leftOverRight(page), { timeout: 15_000 }).toBeGreaterThan(1.5);
  await openHero(page, '?hora=noche&clima=despejado&luna=0.75&hud=plegado');
  await page.addStyleTag({ content: HIDE_OVERLAYS });
  await expect.poll(() => leftOverRight(page), { timeout: 15_000 }).toBeLessThan(1 / 1.5);
});

test('clouds dim the moon (nublado) and rain hides it without requesting its image', async ({ page }) => {
  await openHero(page, '?hora=noche&clima=nublado&luna=0.5');
  await expect(disc(page)).toHaveCSS('opacity', '0.4');
  const requested = moonRequests(page);
  await openHero(page, '?hora=noche&clima=lluvia&luna=0.5');
  await page.waitForTimeout(1500);
  await expect(moon(page)).toHaveCount(0);
  expect(requested).toEqual([]);
});

test('with reduced motion the moon is there and nothing of it animates', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openHero(page, '?hora=noche&clima=despejado&luna=0.5');
  await expect(disc(page)).toBeVisible();
  const animating = await moon(page).evaluate((el) => [el, ...el.querySelectorAll('*')].flatMap((node) => node.getAnimations()).length);
  expect(animating).toBe(0);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('no moon appears', async ({ page }) => {
    await page.goto('/?hora=noche&luna=0.5');
    await expect(page.locator('#escena')).toBeAttached();
    await expect(moon(page)).toHaveCount(0);
  });
});
