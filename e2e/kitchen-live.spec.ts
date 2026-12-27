import { expect, test } from '@playwright/test';
import { openHero, sceneQuery } from './hero-helpers';

test('the full wall fits in landscape and the portrait view stays close', async ({ page }) => {
  await page.goto('/cocina?hora=noche&clima=despejado');
  await expect(page.locator('.kroom[data-ready]')).toBeVisible();
  for (const [width, height] of [[1440, 900], [1920, 800], [844, 390], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    const front = page.locator('.kitchen-live');
    if (width < height) {
      await expect.poll(async () => (await front.boundingBox())?.width).toBeGreaterThan(width);
    } else {
      await expect.poll(async () => (await front.boundingBox())?.width).toBeCloseTo(Math.min(width, height * 16 / 9), 0);
      await expect(front).toBeInViewport({ ratio: 0.999 });
    }
    // The red house window spans x=696.5–706.5 and y=272–288 in the artwork.
    const light = page.locator('.kitchen-sky rect[fill="#ffd895"]').first();
    await expect.poll(async () => light.evaluate(el => {
      const wall = el.closest('.kitchen-live')!.getBoundingClientRect();
      const pane = el.getBoundingClientRect();
      return [Math.round((pane.x - wall.x) * 1120 / wall.width), Math.round((pane.y - wall.y) * 630 / wall.height),
        Math.round(pane.width * 1120 / wall.width), Math.round(pane.height * 630 / wall.height)];
    })).toEqual([697, 272, 10, 16]);
  }
});

test('the red house keeps the selected night and rain without adding URL parameters', async ({ page }) => {
  await openHero(page, sceneQuery(page, 'hora=noche&clima=lluvia'));
  await page.locator('#hero .labels').getByRole('button', { name: /Mitos de Chiloé/ }).click();
  await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
  await expect(page.locator('.kitchen-live')).toHaveAttribute('data-dark', 'true');
  await expect(page.locator('.kitchen-live')).toHaveAttribute('data-weather', 'lluvia');
});

test('the stove cools without extinguishing the lamp or the mate; it relights on entry', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/cocina?hora=noche&clima=despejado');
  const room = page.locator('.kroom[data-ready]');
  await expect(room).toBeVisible({ timeout: 60_000 });
  const stove = page.getByRole('button', { name: 'Fogón de la cocina' });
  const lamp = page.getByRole('button', { name: 'Farol de la cocina' });
  await expect(stove).toHaveAttribute('aria-pressed', 'true');
  await expect(lamp).toHaveAttribute('aria-pressed', 'true');
  expect(await page.locator('.kitchen-steam').evaluate(svg => svg.getAnimations({ subtree: true }).length)).toBe(0);
  await stove.focus();
  await page.keyboard.press('Enter');
  await expect(stove).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.kitchen-steam__heated')).toHaveCSS('opacity', '0');
  await expect(page.locator('.kitchen-steam__mate')).toHaveCSS('opacity', '1');
  await expect(lamp).toHaveAttribute('aria-pressed', 'true');
  await lamp.press('Space');
  await expect(lamp).toHaveAttribute('aria-pressed', 'false');
  await stove.press('Space');
  await expect(page.locator('.kitchen-steam__heated')).toHaveCSS('opacity', '1');
  await expect(lamp).toHaveAttribute('aria-pressed', 'false');
  await stove.press('Space');
  await page.goto('/cocina?hora=dia');
  await expect(stove).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.kitchen-live[data-dark="false"]')).toBeAttached();
  await expect(lamp).toHaveCount(0);
});

test('steam rises and dissipates over all four vessels', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/cocina?hora=dia');
  await expect(page.locator('.kroom[data-ready]')).toBeVisible();
  const sources = page.locator('.kitchen-steam__mate, .kitchen-steam__kettle, .kitchen-steam__pot');
  await expect(sources).toHaveCount(4);
  for (const source of await sources.all()) {
    const samples = await source.locator('.kitchen-steam__plume').first().evaluate(el => {
      const [animation] = el.getAnimations();
      if (!animation?.effect) throw new Error('Missing steam animation');
      animation.pause();
      const { delay = 0, duration } = animation.effect.getComputedTiming();
      // Sample the second cycle so negative delays never seek before the start.
      const sample = (cycle: number) => {
        animation.currentTime = delay + Number(duration) * cycle;
        return { top: el.getBoundingClientRect().top, opacity: Number(getComputedStyle(el).opacity) };
      };
      return { start: sample(1.2), middle: sample(1.42), end: sample(1.98) };
    });
    expect(samples.middle.top).toBeLessThan(samples.start.top);
    expect(samples.end.top).toBeLessThan(samples.middle.top);
    expect(samples.middle.opacity).toBeGreaterThan(0);
    expect(samples.end.opacity).toBeLessThan(samples.middle.opacity / 10);
  }
});

test('turning to the stove and tapping cools the kettle gradually; a second tap revives it', async ({ page }, info) => {
  test.skip(!info.project.use.hasTouch, 'Touch interaction');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/cocina?hora=noche');
  const room = page.locator('.kroom[data-ready]');
  const stove = page.getByRole('button', { name: 'Fogón de la cocina' });
  await room.focus();
  for (let i = 0; i < 20; i++) {
    const box = await stove.boundingBox();
    if (box && box.x > 0) break;
    await page.keyboard.press('ArrowLeft');
  }
  await stove.tap();
  await expect(stove).toHaveAttribute('aria-pressed', 'false');
  const warmth = () => page.locator('.kitchen-steam__heated').evaluate(el => Number(getComputedStyle(el).opacity));
  await expect.poll(warmth).toBeLessThan(0.95);
  await expect(page.locator('.live-flame')).toHaveCSS('opacity', '0');
  expect(await warmth()).toBeGreaterThan(0);
  await stove.tap();
  await expect(stove).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(warmth, { timeout: 9000 }).toBe(1);
});
