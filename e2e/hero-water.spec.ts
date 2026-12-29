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

/** Records the water's `hit` and `cursor` uniforms (`uniform2f`) and its `moon` (`uniform3f`), named through the wrapped `getUniformLocation`, so a test can see where a pointer landed in the shader's uv and where the moon is reflected. */
async function spyWaterUniforms(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype as unknown as {
      getUniformLocation: (this: WebGL2RenderingContext, program: WebGLProgram, name: string) => WebGLUniformLocation | null;
      uniform2f: (this: WebGL2RenderingContext, location: WebGLUniformLocation, x: number, y: number) => void;
      uniform3f: (this: WebGL2RenderingContext, location: WebGLUniformLocation, x: number, y: number, z: number) => void;
    };
    const getUniformLocation = proto.getUniformLocation;
    const uniform2f = proto.uniform2f;
    const uniform3f = proto.uniform3f;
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
    proto.uniform3f = function (location, x, y, z) {
      if (names.get(location) === 'moon') Reflect.set(window, '__water_moon', { x, lit: y, width: z });
      uniform3f.call(this, location, x, y, z);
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

/** The last value the water set for its `moon` uniform (x, brightness, width in fractions of the picture), or null before the first draw. */
const moonUniform = (page: Page): Promise<{ x: number; lit: number; width: number } | null> =>
  page.evaluate(() => {
    const value: unknown = Reflect.get(window, '__water_moon');
    if (typeof value !== 'object' || value === null) return null;
    const at = value as { x: unknown; lit: unknown; width: unknown };
    return { x: Number(at.x), lit: Number(at.lit), width: Number(at.width) };
  });

/** Opens the hero with the water running (a fast device, set up by the caller) and returns the moon uniform once the water has drawn it. */
async function moonOnWater(page: Page, query: string): Promise<{ x: number; lit: number; width: number }> {
  await openHero(page, query);
  await expect(host(page)).toHaveAttribute('data-state', 'on', { timeout: 90_000 });
  await expect.poll(() => moonUniform(page)).not.toBeNull();
  // The moon layer publishes after its lazy chunks: give it the time to reach the water before reading.
  await page.waitForTimeout(1500);
  const value = await moonUniform(page);
  if (!value) throw new Error('no moon uniform');
  return value;
}

/** 2026-12-22 18:00 UTC: the moon is below the horizon over Ancud (hero-moon.spec.ts). */
const MOON_DOWN = new Date('2026-12-22T18:00:00Z');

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
    // Inside the hero (#escena; the section bands below carry their own canvases): the birds draw on their own 2D canvas (inside .coast-birds, hero-birds.tsx) and the gull standing on the near launch on its own (.lancha-gaviota, T4); the water is the only other one.
    expect(await page.locator('#escena canvas:not(.coast-birds canvas, .lancha-gaviota)').count()).toBe(1);
    await expect(page.locator('#escena .water-canvas')).toHaveCSS('opacity', '1');
    await expect(page.locator('#escena .fx-shimmer')).toBeHidden();
    // Off phones the canvas is the sea band only (M6.3 T3, `data-band`: its top as a share of the picture), up to 3072 px wide: it takes over
    // the mist bank over the water and the one above the horizon stays.
    const band = Number((await host(page).getAttribute('data-band')) ?? 0);
    if (band) {
      await expect(page.locator('#escena .fx-mist i').nth(1)).toBeHidden();
      await expect(page.locator('#escena .fx-mist i').first()).toBeVisible();
    } else await expect(page.locator('#escena .fx-mist')).toBeHidden();
    const size = await page.locator('#escena .water-canvas').evaluate((canvas: HTMLCanvasElement) => ({ width: canvas.width, height: canvas.height }));
    expect(size.width).toBeLessThanOrEqual(band ? 3072 : 1921);
    expect(size.width / size.height).toBeCloseTo(1921 / 819 / (1 - band), 1);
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
    const { point, expected: onCanvas } = reachablePoint(box, page.viewportSize() ?? { width: 1440, height: 900 });
    // On the sea band (off phones) the canvas is the picture from uv.y `band` down.
    const band = Number((await host(page).getAttribute('data-band')) ?? 0);
    const expected = { x: onCanvas.x, y: band + (1 - band) * onCanvas.y };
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
    // (Mitos de Chiloé navigates to /cocina and Sobre mí to /habitacion; Galería still opens a panel over the water.)
    await page.locator('#hero .labels').getByRole('button', { name: 'Galería' }).click();
    await expect(page.getByRole('dialog', { name: 'Galería' })).toBeVisible({ timeout: 30_000 });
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

test.describe('the moon on the water (B3)', () => {
  test.beforeEach(async ({ page }) => {
    await simulateDevice(page, 'fast');
    await spyWaterUniforms(page);
  });

  test('at night with ?luna=llena the reflection is under the moon, as wide as the static one, and the static column steps aside; by day it goes out', async ({ page }) => {
    const moon = await moonOnWater(page, '?hora=noche&clima=despejado&luna=llena');
    const moonX = await page.locator('#escena .moon').evaluate((el) => parseFloat(el.style.getPropertyValue('--moon-x')) / 100);
    expect(moon.x).toBeCloseTo(moonX, 3);
    expect(moon.lit).toBeGreaterThan(0);
    expect(moon.width).toBeCloseTo(0.026 * 2.6, 3);
    await expect(page.locator('#escena .moon-path')).toBeHidden();
    await hud(page).getByRole('slider', { name: 'Hora de la escena' }).fill('70');
    // The slider's focus notifies the night just before the new time: the moon layer must not draw that stale night back.
    await expect(page.locator('#escena .moon')).toHaveCount(0);
    // The water keeps its last frame until the tarde background it now needs has downloaded.
    await expect.poll(async () => (await moonUniform(page))?.lit, { timeout: 30_000 }).toBe(0);
  });

  test('by day, on a moonless night and with rain or fog the reflection is off', async ({ page }) => {
    expect((await moonOnWater(page, '?hora=dia&clima=despejado&luna=llena')).lit).toBe(0);
    await page.clock.setFixedTime(MOON_DOWN);
    expect((await moonOnWater(page, '?hora=noche&clima=despejado')).lit).toBe(0);
    expect((await moonOnWater(page, '?hora=noche&clima=lluvia&luna=llena')).lit).toBe(0);
    expect((await moonOnWater(page, '?hora=noche&clima=niebla&luna=llena')).lit).toBe(0);
  });

  test('clouds dim the reflection: nublado is fainter than clear', async ({ page }) => {
    const clear = await moonOnWater(page, '?hora=noche&clima=despejado&luna=llena');
    const cloudy = await moonOnWater(page, '?hora=noche&clima=nublado&luna=llena');
    expect(cloudy.lit).toBeGreaterThan(0);
    expect(cloudy.lit).toBeLessThan(clear.lit);
  });
});

test.describe('water falls back to the static picture', () => {
  const fallbacks = {
    'a device too slow': { setup: (page: Page) => simulateDevice(page, 'slow'), state: 'fallback' },
    'no WebGL2': { setup: withoutWebgl2, state: 'unsupported' },
    'reduced motion': { setup: (page: Page) => page.emulateMedia({ reducedMotion: 'reduce' }), state: null },
  } as const;
  for (const [name, { setup, state }] of Object.entries(fallbacks)) {
    test(`with ${name} the static column of moonlight stays on the water (B2)`, async ({ page }) => {
      await setup(page);
      await openHero(page, '?hora=noche&clima=despejado&luna=llena');
      if (state) await expect(host(page)).toHaveAttribute('data-state', state, { timeout: 90_000 });
      else await expect(host(page)).toHaveCount(0);
      await expect(page.locator('#escena .moon-path')).toBeVisible();
    });
  }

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
    await expect(page.locator('#escena canvas:not(.coast-birds canvas, .lancha-gaviota)')).toHaveCount(0);
    await expect(page.locator('#escena .layer-back .phase img').first()).toBeVisible();
    await expect(page.locator('#escena .fx-shimmer')).toBeVisible();
  });

  test('with reduced motion: the water is never mounted, so there is no water canvas (the birds canvas only holds the still swans)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await simulateDevice(page, 'fast');
    await openHero(page);
    await page.waitForTimeout(4000);
    await expect(page.locator('#escena .water-host')).toHaveCount(0);
    await expect(page.locator('#escena canvas:not(.coast-birds canvas, .lancha-gaviota)')).toHaveCount(0);
    expect(await draws(page)).toBe(0);
  });
});
