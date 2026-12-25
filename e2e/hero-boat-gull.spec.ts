import { expect, test, type Page } from '@playwright/test';
import { hud, openHero } from './hero-helpers';

test.setTimeout(150_000);

// Stage lanchas-realistas, T4 (odd/tasks/lanchas-realistas.md, S8, D9-D10): now and then a gull flies in, stands on the yellow launch's wheelhouse
// roof for 8-15 s, riding its swell, and flies off. Its flights are drawn on the birds' canvas with a hidden `data-boat-gull` marker (in, perched,
// out; `data-pose` in picture px); standing it is the launch's own canvas, shown by `data-gull="perched"`. `?aves=<seed>&avesx=<speed>` (dev only)
// seeds and speeds the birds' clock: with seed 13 the first visit is due 60.2 s into it.

const launch = (page: Page) => page.locator('#escena .lancha[data-boat="lancha-amarilla"]');
const MARKER = '#hero .coast-birds [data-boat-gull]';

type GullRecord = { leg: string; x: number; y: number; at: number };

/** Records every change of the gull's marker (leg and pose) with its time, from now on. */
async function record(page: Page): Promise<void> {
  await page.evaluate(() => {
    const log: { leg: string; x: number; y: number; at: number }[] = [];
    (window as unknown as { gullLog: typeof log }).gullLog = log;
    const box = document.querySelector('#hero .coast-birds')!;
    new MutationObserver(() => {
      const marker = box.querySelector<HTMLElement>('[data-boat-gull]');
      const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(marker?.dataset.pose ?? '');
      if (!marker || !m) return;
      const entry = { leg: marker.dataset.boatGull ?? '', x: Number(m[1]), y: Number(m[2]), at: performance.now() };
      const last = log[log.length - 1];
      if (!last || last.leg !== entry.leg || last.x !== entry.x || last.y !== entry.y) log.push(entry);
    }).observe(box, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-pose', 'data-boat-gull'] });
  });
}
const recorded = (page: Page): Promise<GullRecord[]> => page.evaluate(() => (window as unknown as { gullLog: GullRecord[] }).gullLog);

/** Screen px per picture px of the birds' canvas. */
const pxPerUnit = (page: Page): Promise<number> => page.locator('#hero .coast-birds canvas').evaluate((cv) => cv.getBoundingClientRect().width / 1921);

/** The standing gull's canvas box on screen. */
const perchBox = (page: Page) => launch(page).locator('canvas.lancha-gaviota').evaluate((cv) => {
  const r = cv.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, visible: getComputedStyle(cv).visibility === 'visible' };
});

test('by day at 1920 x 1080 the gull flies in, lands on the yellow launch without a jump, rides its swell 8-15 s and flies off', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'desktop size');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openHero(page, '?hora=dia&clima=despejado&aves=13');
  await record(page);
  await expect(launch(page)).toHaveAttribute('data-gull', 'perched', { timeout: 100_000 });
  const landed = await perchBox(page);
  expect(landed.visible).toBe(true);
  const hull = (await launch(page).boundingBox())!;
  expect(landed.x).toBeGreaterThan(hull.x);
  expect(landed.x).toBeLessThan(hull.x + hull.width);
  // It rides the swell: the standing gull moves with the hull.
  const ys: number[] = [];
  for (let i = 0; i < 8; i++) {
    ys.push((await perchBox(page)).y);
    await page.waitForTimeout(250);
  }
  expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.5);
  await expect(launch(page)).not.toHaveAttribute('data-gull', 'perched', { timeout: 20_000 });
  await expect(page.locator(MARKER)).toHaveCount(0, { timeout: 20_000 });
  const log = await recorded(page);
  const scale = await pxPerUnit(page);
  const legs = log.map((r) => r.leg);
  const firstPerched = legs.indexOf('perched');
  const firstOut = legs.indexOf('out');
  expect(firstPerched).toBeGreaterThan(0);
  expect(firstOut).toBeGreaterThan(firstPerched);
  // The first 'perched' pose is the standing gull at touchdown; the first 'out' one is where it stood at takeoff (measured in that frame), the next the first flying one.
  const lastIn = log[firstPerched - 1]!;
  const landing = log[firstPerched]!;
  const takeoff = log[firstOut]!;
  const leaving = log[firstOut + 1]!;
  expect(log[0]!.x, 'it comes in from the left').toBeLessThan(landing.x - 100);
  expect(Math.hypot(lastIn.x - landing.x, lastIn.y - landing.y) * scale, 'landing jump (screen px)').toBeLessThanOrEqual(2);
  expect(leaving.leg).toBe('out');
  expect(Math.hypot(leaving.x - takeoff.x, leaving.y - takeoff.y) * scale, 'takeoff jump (screen px)').toBeLessThanOrEqual(2);
  const stay = (leaving.at - landing.at) / 1000;
  expect(stay).toBeGreaterThanOrEqual(7.7);
  expect(stay).toBeLessThanOrEqual(15.5);
  expect(log[log.length - 1]!.x, 'it leaves to the left').toBeLessThan(200);
});

test('at 1920 x 950 it lands on the bigger, further-left placement of the launch', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'desktop size');
  await page.setViewportSize({ width: 1920, height: 950 });
  await openHero(page, '?hora=dia&clima=despejado&aves=13&avesx=10');
  await expect(launch(page)).toHaveAttribute('data-gull', 'perched', { timeout: 30_000 });
  const landed = await perchBox(page);
  const hull = (await launch(page).boundingBox())!;
  expect(landed.visible).toBe(true);
  expect(landed.x).toBeGreaterThan(hull.x);
  expect(landed.x).toBeLessThan(hull.x + hull.width);
  expect(landed.y).toBeGreaterThan(hull.y);
});

/** True if the gull showed at all during `ms`. */
async function showsWithin(page: Page, ms: number): Promise<boolean> {
  return page.evaluate(
    (wait) =>
      new Promise<boolean>((resolve) => {
        let seen = false;
        const look = () => {
          if (document.querySelector('#hero [data-boat-gull], #escena .lancha[data-gull]')) seen = true;
        };
        const timer = window.setInterval(look, 50);
        window.setTimeout(() => {
          clearInterval(timer);
          look();
          resolve(seen);
        }, wait);
      }),
    ms,
  );
}

test('where the yellow launch is hidden (1440 x 900, phones) the gull never comes', async ({ page }) => {
  // 12 s at 30 times the clock: six minutes of scene, three to six visits due.
  await openHero(page, '?hora=dia&clima=despejado&aves=13&avesx=30');
  await expect(launch(page)).toBeHidden();
  expect(await showsWithin(page, 12_000)).toBe(false);
});

test('with reduced motion the gull never comes', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'desktop size');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openHero(page, '?hora=dia&clima=despejado&aves=13&avesx=30');
  await expect(launch(page)).toBeVisible();
  expect(await showsWithin(page, 12_000)).toBe(false);
});

test('Pausar keeps it away, and pausing while it stands keeps it there', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'desktop size');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openHero(page, '?hora=dia&clima=despejado&aves=13&avesx=30');
  const pause = hud(page).getByRole('button', { name: /^(Pausar|Reanudar)$/ });
  await pause.click();
  await expect(pause).toHaveText('Reanudar');
  expect(await showsWithin(page, 8_000)).toBe(false);
  await pause.click();
  await openHero(page, '?hora=dia&clima=despejado&aves=13&avesx=10');
  await expect(launch(page)).toHaveAttribute('data-gull', 'perched', { timeout: 30_000 });
  await hud(page).getByRole('button', { name: 'Pausar' }).click();
  const pose = await page.locator(MARKER).getAttribute('data-pose');
  // Longer than its longest stay at this speed (1.5 s): paused, it neither leaves nor moves.
  await page.waitForTimeout(2500);
  await expect(launch(page)).toHaveAttribute('data-gull', 'perched');
  expect(await page.locator(MARKER).getAttribute('data-pose')).toBe(pose);
});
