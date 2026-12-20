import { expect, test, type Page } from '@playwright/test';
import { hud, openHero, withoutWebgl2 } from './hero-helpers';

// The WebGL2 water (D9) is optional polish behind a guard: it must run when the device can, and in every other case (no WebGL2,
// a slow device, reduced motion, a lost context) leave the static pictures. Headless Edge draws WebGL with SwiftShader (software),
// which is far slower than a real GPU: the tests fake the frame timestamps the guard reads (`requestAnimationFrame`) to stand for a
// fast or a slow device, and count the real `drawArrays` calls to see when the loop runs and when it stops.

test.setTimeout(180_000);

const STEP = { fast: 16.7, slow: 100 } as const;

async function simulateDevice(page: Page, device: keyof typeof STEP): Promise<void> {
  await page.addInitScript((step: number) => {
    const raf = window.requestAnimationFrame.bind(window);
    let fake = 0;
    window.requestAnimationFrame = (callback: FrameRequestCallback) =>
      raf(() => {
        fake += step;
        callback(fake);
      });
    const draw = WebGL2RenderingContext.prototype.drawArrays;
    Reflect.set(window, '__draws', 0);
    WebGL2RenderingContext.prototype.drawArrays = function (...args: Parameters<typeof draw>) {
      Reflect.set(window, '__draws', Number(Reflect.get(window, '__draws')) + 1);
      return draw.apply(this, args);
    };
  }, STEP[device]);
}

const draws = (page: Page): Promise<number> => page.evaluate(() => Number(Reflect.get(window, '__draws')));
const host = (page: Page) => page.locator('#escena .water-host');

/** True when no draw happens during `ms`. */
async function isStill(page: Page, ms = 900): Promise<boolean> {
  const before = await draws(page);
  await page.waitForTimeout(ms);
  return (await draws(page)) === before;
}

test.describe('water on a device that can', () => {
  test('mounts once (also after the development double mount), draws the picture and takes over the CSS shimmer and mist', async ({ page }) => {
    await simulateDevice(page, 'fast');
    await openHero(page, '?hora=dia&clima=niebla');
    await expect(host(page)).toHaveAttribute('data-state', 'on', { timeout: 90_000 });
    expect(await page.locator('canvas').count()).toBe(1);
    await expect(page.locator('#escena .water-canvas')).toHaveCSS('opacity', '1');
    await expect(page.locator('#escena .fx-shimmer')).toBeHidden();
    await expect(page.locator('#escena .fx-mist')).toBeHidden();
    const size = await page.locator('#escena .water-canvas').evaluate((canvas: HTMLCanvasElement) => ({ width: canvas.width, height: canvas.height }));
    expect(size.width).toBeLessThanOrEqual(1921);
    expect(size.width / size.height).toBeCloseTo(1921 / 819, 1);
  });

  test('the sea moves: the water region changes between frames', async ({ page }) => {
    await simulateDevice(page, 'fast');
    await openHero(page, '?hora=dia&clima=despejado');
    await expect(host(page)).toHaveAttribute('data-state', 'on', { timeout: 90_000 });
    const canvas = page.locator('#escena .water-canvas');
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;
    // Open water left of the pier, under the horizon.
    const clip = { x: Math.max(0, box.x + box.width * 0.3), y: box.y + box.height * 0.78, width: 120, height: 40 };
    const first = await page.screenshot({ clip });
    let changed = false;
    for (let attempt = 0; attempt < 8 && !changed; attempt++) {
      await page.waitForTimeout(500);
      changed = !first.equals(await page.screenshot({ clip }));
    }
    expect(changed).toBe(true);
  });

  test('follows the HUD scene time: the draw is repainted when the slider moves while paused', async ({ page }) => {
    await simulateDevice(page, 'fast');
    await openHero(page, '?hora=dia&clima=despejado');
    await expect(host(page)).toHaveAttribute('data-state', 'on', { timeout: 90_000 });
    await hud(page).getByRole('button', { name: 'Pausar' }).click();
    await expect.poll(() => isStill(page, 500), { timeout: 20_000 }).toBe(true);
    const before = await draws(page);
    await hud(page).getByRole('slider', { name: 'Hora de la escena' }).fill('80');
    await expect.poll(() => draws(page)).toBeGreaterThan(before);
    await expect.poll(() => isStill(page, 500), { timeout: 20_000 }).toBe(true);
  });

  test('stops drawing while paused, off screen and in a hidden tab, and resumes after each', async ({ page }) => {
    await simulateDevice(page, 'fast');
    await openHero(page, '?hora=dia&clima=despejado');
    await expect(host(page)).toHaveAttribute('data-state', 'on', { timeout: 90_000 });
    await expect.poll(() => isStill(page, 400), { timeout: 20_000 }).toBe(false);

    const pause = hud(page).getByRole('button', { name: /^(Pausar|Reanudar)$/ });
    await pause.click();
    await expect.poll(() => isStill(page, 500), { timeout: 20_000 }).toBe(true);
    await pause.click();
    await expect.poll(() => isStill(page, 400), { timeout: 20_000 }).toBe(false);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect.poll(() => isStill(page, 500), { timeout: 20_000 }).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => isStill(page, 400), { timeout: 20_000 }).toBe(false);

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(() => isStill(page, 500), { timeout: 20_000 }).toBe(true);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(() => isStill(page, 400), { timeout: 20_000 }).toBe(false);
  });

  test('survives a lost context: the static picture shows, and the water comes back when the context is restored', async ({ page }) => {
    await simulateDevice(page, 'fast');
    await openHero(page, '?hora=dia&clima=despejado');
    await expect(host(page)).toHaveAttribute('data-state', 'on', { timeout: 90_000 });
    // A lost context returns no extensions: keep the one that can restore it before losing it.
    await page.evaluate(() => {
      const extension = document.querySelector<HTMLCanvasElement>('#escena .water-canvas')?.getContext('webgl2')?.getExtension('WEBGL_lose_context');
      Reflect.set(window, '__restoreContext', () => extension?.restoreContext());
      extension?.loseContext();
    });
    await expect(host(page)).toHaveAttribute('data-state', 'lost');
    await expect(page.locator('#escena .water-canvas')).toHaveCSS('opacity', '0');
    await page.evaluate(() => {
      const restore: unknown = Reflect.get(window, '__restoreContext');
      if (typeof restore === 'function') restore();
    });
    await expect(host(page)).toHaveAttribute('data-state', 'on', { timeout: 30_000 });
  });
});

test.describe('water falls back to the static picture', () => {
  test('on a device too slow for the water (the guard measures the first frames)', async ({ page }) => {
    await simulateDevice(page, 'slow');
    await openHero(page, '?hora=dia&clima=niebla');
    await expect(host(page)).toHaveAttribute('data-state', 'fallback', { timeout: 90_000 });
    await expect(page.locator('#escena .water-canvas')).toHaveCount(0);
    await expect(page.locator('#escena .layer-back .phase img').first()).toBeVisible();
    await expect(page.locator('#escena .fx-shimmer')).toBeVisible();
    await expect(page.locator('#escena .fx-mist')).toBeVisible();
    // Everything is released: nothing draws any more.
    await expect.poll(() => isStill(page, 500), { timeout: 20_000 }).toBe(true);
  });

  test('without WebGL2: no canvas, the picture and the CSS life stay', async ({ page }) => {
    await withoutWebgl2(page);
    await openHero(page);
    await expect(host(page)).toHaveAttribute('data-state', 'unsupported', { timeout: 30_000 });
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.locator('#escena .layer-back .phase img').first()).toBeVisible();
    await expect(page.locator('#escena .fx-shimmer')).toBeVisible();
  });

  test('with reduced motion: the water is never mounted, so there is no canvas at all', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await simulateDevice(page, 'fast');
    await openHero(page);
    await page.waitForTimeout(4000);
    await expect(page.locator('#escena .water-host')).toHaveCount(0);
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(await draws(page)).toBe(0);
  });
});
