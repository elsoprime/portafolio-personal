import { expect, test, type Page } from '@playwright/test';
import { HERO_V2_ASSETS, HERO_V2_SCENE_ASSETS } from '../src/lib/hero-v2-assets';
import { PILE_SPAN, pileWaterline } from '../src/lib/hero-v2-relief';
import { waterGeometry } from '../src/lib/hero-v2-water';
import { hud } from './hero-helpers';
/** Scene and sky files under /hero/v2/; the PR 03 railings (/hero/v2/barandas/) and the PR 05 night layer (/hero/v2/noche/) are not scene files and have their own budgets (hero-v2-barandas C10, hero-v2-noche C9). */
const SCENE_FILE = /^\/hero\/v2\/(?!barandas\/|noche\/)/;

// Cielo Vivo V2, PR 02c (odd/tasks/cielo-vivo-v2-pr02c-agua.md; C1 is covered by the existing specs, which this PR does not edit): the V2 water is ONE WebGL canvas over the
// water band of the active scene, drawn only with `?hero=v2` on desktop.
//
// Frozen mode for the tests: `?agua=quieta` (development only, read by hero-v2-water.tsx) draws the band once with time 0 and energy 0, no loop and no pointer, which must
// be the master (C3, C8). Everything else uses the live water; headless Edge draws WebGL with SwiftShader (software), so the tests fake the frame timestamps the guard
// reads, like e2e/hero-water.spec.ts, and count the real `drawArrays` calls.
//
// NOT RUN when written (the owner's pause on e2e/servers while the CI was being activated): run it with the rest of PT-1 (C10).

test.setTimeout(180_000);
test.skip(({ viewport }) => (viewport?.width ?? 0) < 901, 'desktop only (the new hero does not exist on a phone)');

const water = (page: Page) => page.locator('#hero .hero-v2-water');
const canvas = (page: Page) => page.locator('#hero .hero-v2-water > canvas');

/** Fakes the frame timestamps the guard reads (16.7 ms: a fast device), and counts the draws, the WebGL contexts made and the live textures. */
async function instrument(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    let fake = 0;
    window.requestAnimationFrame = (callback: FrameRequestCallback) =>
      raf(() => {
        fake += 16.7;
        callback(fake);
      });
    const stats = { draws: 0, contexts: 0, textures: 0, maxTextures: 0 };
    Reflect.set(window, '__water', stats);
    const draw = WebGL2RenderingContext.prototype.drawArrays;
    WebGL2RenderingContext.prototype.drawArrays = function (...args: Parameters<typeof draw>) {
      stats.draws++;
      return draw.apply(this, args);
    };
    const create = WebGL2RenderingContext.prototype.createTexture;
    WebGL2RenderingContext.prototype.createTexture = function () {
      stats.maxTextures = Math.max(stats.maxTextures, ++stats.textures);
      return create.call(this);
    };
    const remove = WebGL2RenderingContext.prototype.deleteTexture;
    WebGL2RenderingContext.prototype.deleteTexture = function (...args: Parameters<typeof remove>) {
      stats.textures--;
      return remove.apply(this, args);
    };
    // The last value of each uniform, by name (the pointer's `hit` and `cursor`, the band's `aspect`).
    const names = new WeakMap<object, string>();
    const values: Record<string, number[]> = {};
    Reflect.set(window, '__uniforms', values);
    const locate = WebGL2RenderingContext.prototype.getUniformLocation;
    WebGL2RenderingContext.prototype.getUniformLocation = function (...args: Parameters<typeof locate>) {
      const location = locate.apply(this, args);
      if (location) names.set(location, args[1]);
      return location;
    };
    const one = WebGL2RenderingContext.prototype.uniform1f;
    WebGL2RenderingContext.prototype.uniform1f = function (location: WebGLUniformLocation | null, x: number) {
      if (location) values[names.get(location) ?? '?'] = [x];
      return one.call(this, location, x);
    };
    const two = WebGL2RenderingContext.prototype.uniform2f;
    WebGL2RenderingContext.prototype.uniform2f = function (location: WebGLUniformLocation | null, x: number, y: number) {
      if (location) values[names.get(location) ?? '?'] = [x, y];
      return two.call(this, location, x, y);
    };
    const getContext = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, type: string, ...rest: unknown[]) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (/webgl/.test(type)) stats.contexts++;
      return getContext.call(this, type, ...rest);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
}

const stats = (page: Page) => page.evaluate(() => ({ ...(Reflect.get(window, '__water') as { draws: number; contexts: number; textures: number; maxTextures: number }) }));
const draws = async (page: Page): Promise<number> => (await stats(page)).draws;
/** True when no frame was drawn during `ms`. */
async function isStill(page: Page, ms: number): Promise<boolean> {
  const before = await draws(page);
  await page.waitForTimeout(ms);
  return (await draws(page)) === before;
}

async function open(page: Page, size: readonly [number, number], query: string): Promise<void> {
  await page.setViewportSize({ width: size[0], height: size[1] });
  await page.goto(`/?hero=v2&hud=abierto&${query}`);
  await expect(page.locator('html')).toHaveAttribute('data-hero-tone', /.+/);
  await expect.poll(() => page.locator('.hero-v2-master').evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0), { timeout: 30_000 }).toBe(true);
}

const live = (page: Page, size: readonly [number, number] = [1920, 1080], query = 'hora=dia&clima=despejado') => open(page, size, query);
const frozen = (page: Page, size: readonly [number, number] = [1920, 1080], query = 'hora=dia&clima=despejado') => open(page, size, `${query}&agua=quieta`);
const on = (page: Page) => expect(water(page)).toHaveAttribute('data-state', 'on', { timeout: 90_000 });

test.describe('hero v2 water', () => {
  test('C2: with ?hero=v2 there is ONE WebGL context, the V2 water, and the old stage never creates its own', async ({ page }) => {
    await instrument(page);
    await live(page);
    await on(page);
    // The old water mounts after first paint and idle: give it the time it would need.
    await page.waitForTimeout(4000);
    expect((await stats(page)).contexts).toBe(1);
    await expect(page.locator('#escena .water-host canvas, #escena .water-canvas')).toHaveCount(0);
    await expect(canvas(page)).toHaveCount(1);
  });

  for (const [name, size] of [['16:9', [1920, 1080]], ['16:10', [1920, 1200]], ['4:3', [1600, 1200]], ['21:9', [2560, 1080]]] as const) {
    test(`C3: the canvas covers the water band of the scene within 1 px at ${name}`, async ({ page }) => {
      await instrument(page);
      await frozen(page, size);
      await on(page);
      const box = async (selector: string) => {
        const rect = await page.locator(selector).boundingBox();
        expect(rect, selector).not.toBeNull();
        return rect ?? { x: 0, y: 0, width: 0, height: 0 };
      };
      const master = await box('.hero-v2-master');
      const band = await box('#hero .hero-v2-water');
      const g = waterGeometry('dia-parcial');
      // The master is HERO_V2_ASSETS.width x height in its own pixels; the band is its rows from the horizon down.
      expect(Math.abs(band.x - master.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(band.width - master.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(band.y - (master.y + (master.height * g.top) / HERO_V2_ASSETS.height))).toBeLessThanOrEqual(1);
      expect(Math.abs(band.y + band.height - (master.y + master.height))).toBeLessThanOrEqual(1);
      expect(Math.abs((await box('#hero .hero-v2-water > canvas')).y - band.y)).toBeLessThanOrEqual(1);
    });
  }

  test('C3 and C8: frozen (time 0, energy 0) the top row of the band and the whole band are the master', async ({ page }) => {
    await instrument(page);
    await frozen(page);
    await on(page);
    expect(await isStill(page, 600)).toBe(true);
    // The HUD (frosted glass over the band, and the sun's glow that pulses) is not part of the comparison: it would differ between the two screenshots whatever the water does.
    await page.addStyleTag({ content: '#hero .hud, #hero .hero-fade, #hero .hero-scrim { visibility: hidden !important; }' });
    const band = await water(page).boundingBox();
    expect(band).not.toBeNull();
    const clip = { x: Math.round(band?.x ?? 0), y: Math.ceil(band?.y ?? 0), width: Math.round(band?.width ?? 0), height: Math.floor((band?.height ?? 0) - 1) };
    const withWater = await page.screenshot({ clip });
    await page.addStyleTag({ content: '.hero-v2-water > canvas { visibility: hidden !important; }' });
    const master = await page.screenshot({ clip });
    // Max level difference of the first rows (C3: <= 2) and PSNR of the whole band (C8: >= 40 dB), decoded in the page.
    const result = await page.evaluate(
      async ({ a, b, rows }) => {
        const pixels = async (base64: string) => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
          const surface = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
          if (!surface) throw new Error('no 2d context');
          surface.drawImage(bitmap, 0, 0);
          return surface.getImageData(0, 0, bitmap.width, bitmap.height);
        };
        const [x, y] = await Promise.all([pixels(a), pixels(b)]);
        let top = 0;
        let squares = 0;
        for (let i = 0; i < x.data.length; i += 4) {
          for (let c = 0; c < 3; c++) {
            const diff = Math.abs((x.data[i + c] ?? 0) - (y.data[i + c] ?? 0));
            squares += diff * diff;
            if (Math.floor(i / 4 / x.width) < rows) top = Math.max(top, diff);
          }
        }
        const mse = squares / ((x.data.length / 4) * 3);
        return { top, psnr: mse === 0 ? Infinity : 10 * Math.log10((255 * 255) / mse) };
      },
      { a: withWater.toString('base64'), b: master.toString('base64'), rows: 2 },
    );
    expect(result.top).toBeLessThanOrEqual(2);
    expect(result.psnr).toBeGreaterThanOrEqual(40);
  });

  test('C8 (L3 c): above the waterline of the piles the canvas is the master while the water moves, and the water below it moves', async ({ page }) => {
    await instrument(page);
    await live(page);
    await on(page);
    const band = await water(page).boundingBox();
    expect(band).not.toBeNull();
    const scale = (band?.width ?? 0) / HERO_V2_ASSETS.width;
    const g = waterGeometry('dia-parcial');
    let lowest = Infinity;
    let highest = 0;
    for (let x = PILE_SPAN.x0; x <= PILE_SPAN.x1; x += 10) {
      lowest = Math.min(lowest, pileWaterline('dia-parcial', x));
      highest = Math.max(highest, pileWaterline('dia-parcial', x));
    }
    // The deck, the railings and the piles: from the horizon row down to the highest waterline of the piles (minus 3 px). The water under every pile: from the lowest waterline plus the ramp (and the wave swing) down 120 px.
    const left = Math.round((band?.x ?? 0) + PILE_SPAN.x0 * scale);
    const width = Math.round((PILE_SPAN.x1 - PILE_SPAN.x0) * scale);
    const above = { x: left, y: Math.ceil(band?.y ?? 0), width, height: Math.floor((lowest - g.top) * scale) - 3 };
    const below = { x: left, y: Math.ceil((band?.y ?? 0) + (highest + 40 - g.top) * scale), width, height: 120 };
    // Only the canvas is shown, so nothing else of the page is in the pixels.
    await page.addStyleTag({ content: '#hero * { visibility: hidden !important; } #hero .hero-v2-water, #hero .hero-v2-water > canvas { visibility: visible !important; }' });
    const first = { above: await page.screenshot({ clip: above }), below: await page.screenshot({ clip: below }) };
    const before = await draws(page);
    await expect.poll(async () => (await draws(page)) - before, { timeout: 20_000 }).toBeGreaterThan(20);
    const second = { above: await page.screenshot({ clip: above }), below: await page.screenshot({ clip: below }) };
    expect(above.height).toBeGreaterThan(40);
    // moving: the deck, railings and piles do not change at all between two moments of the loop, and the water under them does
    expect(first.above.equals(second.above), 'above the waterline: identical between two frames').toBe(true);
    expect(first.below.equals(second.below), 'below the waterline: the water moves').toBe(false);
    // and the moving canvas is the frozen one (time 0, energy 0: the master, C3 / C8) on those rows, pixel for pixel
    await frozen(page);
    await on(page);
    await page.addStyleTag({ content: '#hero * { visibility: hidden !important; } #hero .hero-v2-water, #hero .hero-v2-water > canvas { visibility: visible !important; }' });
    expect(await isStill(page, 600)).toBe(true);
    const still = await page.screenshot({ clip: above });
    expect(first.above.equals(still), 'above the waterline: the moving canvas equals the frozen one').toBe(true);
  });

  test('C4: no new request and at most two textures while the scene changes', async ({ page }) => {
    test.skip(!('dia-cubierto' in HERO_V2_SCENE_ASSETS), 'dia-cubierto is not derived yet: run node scripts/hero-v2-assets.mjs dia-cubierto');
    await instrument(page);
    const requested: string[] = [];
    page.on('request', (request) => {
      if (SCENE_FILE.test(new URL(request.url()).pathname)) requested.push(new URL(request.url()).pathname);
    });
    await live(page);
    await on(page);
    const before = new Set(requested);
    await hud(page).getByRole('radiogroup', { name: 'Clima de la escena' }).getByRole('radio', { name: /^Nublado/ }).click();
    await expect(page.locator('#hero .hero-v2-scene[data-scene="dia-cubierto"]')).toBeAttached({ timeout: 30_000 });
    await expect(page.locator('#hero .hero-v2-scene')).toHaveCount(1, { timeout: 10_000 });
    await on(page);
    await expect.poll(async () => (await stats(page)).draws).toBeGreaterThan(0);
    // Only the files the hero itself asks for (the master and the sky of each of the two scenes, 4 files at most): the water asked for none (it reads them from the cache).
    const names = new Set(requested);
    expect(names.size).toBeLessThanOrEqual(4);
    expect(requested.length, 'one request per file').toBe(names.size);
    for (const name of before) expect(names.has(name)).toBe(true);
    expect((await stats(page)).maxTextures).toBeLessThanOrEqual(2);
  });

  test('C6: with reduced motion there is no canvas and nothing animates', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await instrument(page);
    await live(page);
    await page.waitForTimeout(3000);
    await expect(canvas(page)).toHaveCount(0);
    expect((await stats(page)).draws).toBe(0);
  });

  test('C6: stops drawing while the HUD is paused, off screen and in a hidden tab, and resumes after each', async ({ page }) => {
    await instrument(page);
    await live(page);
    await on(page);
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

  test('C7: pressing the water makes a round ripple that expands and fades', async ({ page }) => {
    await instrument(page);
    await live(page);
    await on(page);
    const band = await canvas(page).boundingBox();
    expect(band).not.toBeNull();
    const at = { x: (band?.x ?? 0) + (band?.width ?? 0) * 0.5, y: (band?.y ?? 0) + (band?.height ?? 0) * 0.6 };
    const uniforms = () => page.evaluate(() => Reflect.get(window, '__uniforms') as Record<string, number[]>);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.up();
    // The press lands where the pointer is, in the band's own uv (the canvas rect), and the rings are squeezed by the band's aspect so they stay round on screen.
    await expect.poll(async () => (await uniforms()).hit?.[0] ?? -9).toBeCloseTo(0.5, 1);
    expect((await uniforms()).hit?.[1] ?? -9).toBeCloseTo(0.6, 1);
    expect((await uniforms()).cursor?.[0] ?? -9).toBeCloseTo(0.5, 1);
    expect((await uniforms()).aspect?.[0] ?? 0).toBeCloseTo(HERO_V2_ASSETS.width / waterGeometry('dia-parcial').height, 3);
    // It keeps drawing while the ring lives, and the ring is gone (age grows without bound) while the water keeps running.
    await expect.poll(async () => (await uniforms()).age?.[0] ?? 0, { timeout: 20_000 }).toBeGreaterThan(4);
  });
});
