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

/** Records the water's `hit` and `cursor` uniforms (`uniform2f`, named through the wrapped `getUniformLocation`), so a test can see where a pointer landed in the shader's uv. */
async function spyWaterUniforms(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype as unknown as {
      getUniformLocation: (this: WebGL2RenderingContext, program: WebGLProgram, name: string) => WebGLUniformLocation | null;
      uniform2f: (this: WebGL2RenderingContext, location: WebGLUniformLocation, x: number, y: number) => void;
    };
    const getUniformLocation = proto.getUniformLocation;
    const uniform2f = proto.uniform2f;
    const names = new WeakMap<object, string>();
    proto.getUniformLocation = function (program, name) {
      const location = getUniformLocation.call(this, program, name);
      if (location) names.set(location, name);
      return location;
    };
    proto.uniform2f = function (location, x, y) {
      const name = names.get(location);
      if (name === 'hit' || name === 'cursor') Reflect.set(window, `__water_${name}`, { x, y });
      uniform2f.call(this, location, x, y);
    };
  });
}

/** The last value the water set for the `hit` or `cursor` uniform, or null before the first pointer. */
const waterUniform = (page: Page, name: 'hit' | 'cursor'): Promise<{ x: number; y: number } | null> =>
  page.evaluate((uniform) => {
    const value: unknown = Reflect.get(window, `__water_${uniform}`);
    if (typeof value !== 'object' || value === null) return null;
    const at = value as { x: unknown; y: unknown };
    return { x: Number(at.x), y: Number(at.y) };
  }, name);

/** True when the recorded uniform sits within a hundredth of a uv of `expected` (Playwright's boundingBox and the page's own rect agree to sub-pixel). */
async function expectUniformAt(page: Page, name: 'hit' | 'cursor', expected: { x: number; y: number }): Promise<void> {
  await expect
    .poll(async () => {
      const value = await waterUniform(page, name);
      return value !== null && Math.abs(value.x - expected.x) < 0.01 && Math.abs(value.y - expected.y) < 0.01;
    })
    .toBe(true);
}

/** A point over the canvas that the pointer can actually reach: on phones the art box is wider than the screen and hangs off the left edge, so a fraction of the box can be outside the viewport. The expected uv is derived from the same box the page maps through. */
function reachablePoint(box: { x: number; y: number; width: number; height: number }, viewport: { width: number; height: number }): { point: { x: number; y: number }; expected: { x: number; y: number } } {
  const point = {
    x: Math.min(Math.max(box.x + box.width * 0.25, 4), viewport.width - 4),
    y: Math.min(Math.max(box.y + box.height * 0.9, 4), viewport.height - 4),
  };
  return { point, expected: { x: (point.x - box.x) / box.width, y: (point.y - box.y) / box.height } };
}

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

  test('the pointer leaves a wake and a ripple where it presses: both land on the transformed canvas uv (the lab ripples)', async ({ page }) => {
    await simulateDevice(page, 'fast');
    await spyWaterUniforms(page);
    await openHero(page, '?hora=dia&clima=despejado');
    await expect(host(page)).toHaveAttribute('data-state', 'on', { timeout: 90_000 });
    const canvas = page.locator('#escena .water-canvas');
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;
    // Open water left of the pier, under the horizon (uv.y 1 is the bottom of the picture, like the lab).
    const { point, expected } = reachablePoint(box, page.viewportSize() ?? { width: 1440, height: 900 });
    await page.mouse.move(point.x, point.y, { steps: 4 });
    await expectUniformAt(page, 'cursor', expected);
    await page.mouse.down();
    await expectUniformAt(page, 'hit', expected);
    await page.mouse.up();
  });

  test('the water never intercepts taps: with it running, pressing the water still leaves the house labels clickable', async ({ page }) => {
    await simulateDevice(page, 'fast');
    await spyWaterUniforms(page);
    await openHero(page, '?hora=dia&clima=despejado');
    await expect(host(page)).toHaveAttribute('data-state', 'on', { timeout: 90_000 });
    const canvas = page.locator('#escena .water-canvas');
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;
    // Press and release on the water (the pointerdown listener must not swallow the click that follows)…
    const { point } = reachablePoint(box, page.viewportSize() ?? { width: 1440, height: 900 });
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await page.mouse.up();
    // …and then a house label still opens its panel over the running water.
    // (Proyectos now navigates to /cocina; Sobre mí still opens a panel over the water.)
    await page.locator('#hero .labels').getByRole('button', { name: 'Sobre mí' }).click();
    await expect(page.getByRole('dialog', { name: 'Sobre mí' })).toBeVisible({ timeout: 30_000 });
  });

  test('the canvas never renders below the picture box it covers: the water draws the picture, so its backbuffer is at least as wide as its CSS box (the old 1080 phone cap stretched it)', async ({ page }) => {
    // The observed case: 537 x 334 at DPR 1 puts a 1080px backbuffer under a ~1127px CSS canvas.
    await page.setViewportSize({ width: 537, height: 334 });
    await simulateDevice(page, 'fast');
    await openHero(page, '?hora=dia&clima=despejado');
    await expect(host(page)).toHaveAttribute('data-state', 'on', { timeout: 90_000 });
    const size = await page.locator('#escena .water-canvas').evaluate((canvas: HTMLCanvasElement) => ({ css: canvas.getBoundingClientRect().width, px: canvas.width }));
    // The canvas is whole device pixels and the CSS box can be a fraction wider (1127.203125px): one sub-pixel stretch is the unavoidable rounding.
    expect(size.px, 'device pixels of the canvas').toBeGreaterThanOrEqual(Math.floor(size.css));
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
