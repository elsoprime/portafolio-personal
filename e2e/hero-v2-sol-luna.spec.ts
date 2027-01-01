import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import usno from '../src/lib/__fixtures__/usno-ancud.json';
import { HERO_V2_ASSETS } from '../src/lib/hero-v2-assets';
import { reliefAt } from '../src/lib/hero-v2-relief';
import { ANCUD } from '../src/lib/ancud-time';
import { sunPosition } from '../src/lib/astro';
import { paintedRho, skyReliefAt, v2Moon, v2SkyPoint, v2SkyState, v2Sun } from '../src/lib/hero-v2-sky';

// Cielo Vivo V2, PR 02d (odd/tasks/cielo-vivo-v2-pr02d-sol-luna.md; C1 is covered by the existing specs, which this PR does not edit): the sun, the moon, the shooting stars and the light on the water
// of the new desktop hero, drawn only with `?hero=v2` on desktop.
//
// The page's clock is fixed (`page.clock.setFixedTime`, as hero-sun.spec.ts) and the hour is the live one: `?hora=` would put the sun at the HUD's scene minute (sunset - 1.5 h for `dia`), not at the fixed instant, so
// it is used only where the instant does not matter (a scene with no sun or moon). The moon is the real one unless `?luna` forces it at the apex of its arc. What each test expects is computed with `hero-v2-sky.ts`, whose own tests check it against the USNO; here the page must agree with it. The water is the live one (fake frame timestamps,
// as hero-v2-agua.spec.ts) except where a test asks for `?agua=quieta`.
//

test.setTimeout(180_000);
test.skip(({ viewport }) => (viewport?.width ?? 0) < 901, 'desktop only (the new hero does not exist on a phone)');

const { width: W, height: H } = HERO_V2_ASSETS;
const MINUTE = 6e4;
const day = (date: string) => {
  const found = usno.days.find((d) => d.date === date);
  if (!found) throw new Error(`no ${date}`);
  return { rise: new Date(`${date}T${found.sun.rise}:00Z`), transit: new Date(`${date}T${found.sun.transit}:00Z`) };
};
const DECEMBER = day('2026-12-21');
/** 01:00 local in Ancud: the sun is 24 degrees down, so the moon has the whole night's light. */
const NIGHT = new Date('2026-12-22T04:00:00Z');
const shift = (date: Date, minutes: number): Date => new Date(date.getTime() + minutes * MINUTE);

async function open(page: Page, instant: Date, query: string): Promise<void> {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.clock.setFixedTime(instant);
  await page.goto(`/?hero=v2&${query}&hud=abierto`);
  await expect(page.locator('html')).toHaveAttribute('data-hero-tone', /.+/);
  await expect.poll(() => page.locator('.hero-v2-master').first().evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0), { timeout: 30_000 }).toBe(true);
}

const frameRect = (page: Page) => page.locator('.hero-v2 > .hero-v2-frame').evaluate((el) => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
});

/** Waits until the frame has stopped moving (the page lays out while it loads: two screenshots taken during it are two different pictures). */
async function layoutSettled(page: Page): Promise<void> {
  let previous = '';
  let stable = 0;
  await expect
    .poll(async () => {
      const now = JSON.stringify(await frameRect(page));
      stable = now === previous ? stable + 1 : 0;
      previous = now;
      return stable;
    }, { intervals: [200], timeout: 30_000 })
    .toBeGreaterThanOrEqual(5);
}

/** Centre of an element in master pixels. */
async function centre(page: Page, selector: string): Promise<{ x: number; y: number; px: { x: number; y: number } } | null> {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) return null;
  const f = await frameRect(page);
  const px = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  return { x: ((px.x - f.left) / f.width) * W, y: ((px.y - f.top) / f.height) * H, px };
}

const cssVar = (page: Page, selector: string, name: string): Promise<number> => page.locator(selector).first().evaluate((el, n) => Number((el as HTMLElement).style.getPropertyValue(n)), name);

/** A small square of the screen around a page point, as raw bytes. */
async function pixels(page: Page, at: { x: number; y: number }, half = 6): Promise<Buffer> {
  return page.screenshot({ clip: { x: Math.max(0, at.x - half), y: Math.max(0, at.y - half), width: 2 * half, height: 2 * half } });
}

/** True when hiding `css`'s selector changes the pixels around `at` (that is, the element draws something there). */
async function draws(page: Page, css: string, at: { x: number; y: number }, half = 6): Promise<boolean> {
  const before = await pixels(page, at, half);
  await page.addStyleTag({ content: `${css} { display: none !important; }` });
  await page.waitForTimeout(200);
  const after = await pixels(page, at, half);
  await page.evaluate(() => document.head.lastElementChild?.remove());
  return !before.equals(after);
}

test.describe('C2 · the sun is where hero-v2-sky puts it', () => {
  for (const date of ['2026-03-20', '2026-06-21', '2026-09-23', '2026-12-21']) {
    test(`${date}, at noon: the disc is at the projected point (±8 master px) and the scene shows the sun`, async ({ page }) => {
      const { transit } = day(date);
      await open(page, transit, 'clima=despejado');
      const expected = v2Sun(transit, { scene: 'dia-parcial', weather: 'despejado' });
      if (!expected) throw new Error('no sun');
      await expect.poll(async () => {
        const c = await centre(page, '.hero-v2-sun-disc');
        return c ? Math.max(Math.abs(c.x - expected.x), Math.abs(c.y - expected.y)) : 99_999;
      }).toBeLessThanOrEqual(8);
      await expect(page.locator('.hero-v2-sun')).toHaveCount(1);
    });
  }

  test('rises behind the Corcovado: at the rise the sun is hidden (the screen is the picture without it) and it sets to the left', async ({ page }) => {
    const at = shift(DECEMBER.rise, 3);
    // Frozen water: its waves would move the pixels at the horizon, where the sun is, between the two screenshots of `draws`. At dawn the page shows the `atardecer` scene (the site's tarde phase covers dawn and dusk).
    await open(page, at, 'clima=despejado&agua=quieta');
    await expect(page.locator('.hero-v2-scene')).toHaveAttribute('data-scene', 'atardecer-parcial');
    const point = v2SkyPoint('atardecer-parcial', 'sun', at);
    expect(point.hidden).toBe(true);
    expect(point.x).toBeGreaterThan(3880);
    const c = await centre(page, '.hero-v2-sun-disc');
    if (!c) throw new Error('no sun layer');
    expect(await draws(page, '.hero-v2-sun', c.px)).toBe(false);
    const set = v2SkyPoint('dia-parcial', 'sun', shift(DECEMBER.transit, 420));
    expect(set.x).toBeLessThan(point.x - 2000);
  });
});

/**
 * L3 (owner: «el sol al amanecer no pasa por detras del corcovado y al atardecer no pasa por atras de las montañas o cerros»): at the instant the centre of a body crosses the silhouette, half of its disc
 * and its halo are cut by it. The pixels say it: hiding the layer changes the screen in a patch just above the line (the body is drawn there) and changes nothing in a patch just below (the mountain, the
 * hills are in front). Patches are 16 screen px (~39 master px, a disc radius is 60) from the centre, straight up and down.
 */
async function cutBySilhouette(page: Page, layer: string, disc: string, at: Date, query = 'clima=despejado&agua=quieta'): Promise<void> {
  // Reduced motion: the forest and the mist under a patch sway, and two screenshots of a patch the sun does not touch would differ.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, at, query);
  await layoutSettled(page);
  await page.waitForTimeout(1500);
  const c = await centre(page, disc);
  if (!c) throw new Error(`no ${layer}`);
  // The biggest change of one pixel (sum of its channels' differences): the sun's light moves a pixel by tens; the compositor's dithering when a clipped layer appears moves a few by 1 or 2.
  expect(await largestChange(page, layer, { x: c.px.x, y: c.px.y - 16 })).toBeGreaterThan(20);
  expect(await largestChange(page, layer, { x: c.px.x, y: c.px.y + 16 })).toBeLessThanOrEqual(4);
}

/** The largest change of any pixel of a 10 x 10 patch when `css`'s selector is hidden. */
async function largestChange(page: Page, css: string, at: { x: number; y: number }): Promise<number> {
  const before = await sharp(await pixels(page, at, 5)).raw().toBuffer({ resolveWithObject: true });
  await page.addStyleTag({ content: `${css} { display: none !important; }` });
  await page.waitForTimeout(200);
  const after = await sharp(await pixels(page, at, 5)).raw().toBuffer();
  await page.evaluate(() => document.head.lastElementChild?.remove());
  const n = before.info.channels;
  let largest = 0;
  for (let i = 0; i < before.data.length; i += n) largest = Math.max(largest, Math.abs((before.data[i] ?? 0) - (after[i] ?? 0)) + Math.abs((before.data[i + 1] ?? 0) - (after[i + 1] ?? 0)) + Math.abs((before.data[i + 2] ?? 0) - (after[i + 2] ?? 0)));
  return largest;
}

/** The minute (from `from`, stepping `direction` minutes) at which the centre first changes side of the silhouette: the instant the body is on the line (visible side). */
function onTheLine(body: 'sun' | 'moon', from: Date, direction: 1 | -1, limit = 400): Date {
  let previous = v2SkyPoint('dia-parcial', body, from).hidden;
  for (let m = 1; m <= limit; m += 1) {
    const at = shift(from, direction * m);
    const hidden = v2SkyPoint('dia-parcial', body, at).hidden;
    if (hidden !== previous) return at;
    previous = hidden;
  }
  throw new Error(`${body} never crosses the silhouette`);
}

test.describe('L3 · the sun and the moon go behind the relief', () => {
  test('sunrise (real clock, 21 Dec): the sun comes out from behind the Corcovado, its disc and halo cut by the mountain (pixels above the line, none below)', async ({ page }) => {
    const at = onTheLine('sun', DECEMBER.rise, 1);
    const p = v2SkyPoint('dia-parcial', 'sun', at);
    expect(p.x).toBeGreaterThan(3880);
    expect(p.x).toBeLessThan(4300);
    expect(Math.abs(skyReliefAt(p.x) - p.y)).toBeLessThan(10);
    await cutBySilhouette(page, '.hero-v2-sun', '.hero-v2-sun-disc', at);
  });

  test('sunset (real clock, 21 Dec): the sun goes down behind the hills of the west shore, its halo cut by them (pixels above the line, none below)', async ({ page }) => {
    const set = new Date(`2026-12-22T${usno.days.find((d) => d.date === '2026-12-21')?.sun.set ?? '00:30'}:00Z`);
    const at = onTheLine('sun', set, -1);
    const p = v2SkyPoint('dia-parcial', 'sun', at);
    expect(p.x).toBeGreaterThan(700);
    expect(p.x).toBeLessThan(1400);
    await cutBySilhouette(page, '.hero-v2-sun', '.hero-v2-sun-disc', at);
  });

  test('the moon gets the same cut: rising on the east and setting on the west, at night, its glow is cut by the silhouette', async ({ page }) => {
    // First night of the next 60 days in which the real moon is lit (>= 40 %) and crosses the line in the dark (sun under -12 degrees): once rising, once setting.
    const found: Record<'rise' | 'set', Date | null> = { rise: null, set: null };
    for (let minute = 0; minute < 60 * 24 * 60 && (!found.rise || !found.set); minute += 1) {
      const base = shift(new Date('2026-12-22T00:00:00Z'), minute);
      for (const direction of [1, -1] as const) {
        const kind = direction === 1 ? 'rise' : 'set';
        if (found[kind]) continue;
        const a = v2SkyPoint('dia-parcial', 'moon', base);
        const b = v2SkyPoint('dia-parcial', 'moon', shift(base, direction));
        const crossing = direction === 1 ? a.hidden && !b.hidden : !a.hidden && b.hidden;
        if (!crossing) continue;
        const at = direction === 1 ? shift(base, 1) : base;
        const moon = v2Moon(at, { scene: 'noche-parcial', weather: 'despejado', sunAltitude: sunPosition(at, ANCUD.latitude, ANCUD.longitude).altitude });
        if (moon && moon.fraction >= 0.4 && sunPosition(at, ANCUD.latitude, ANCUD.longitude).altitude < -12 && (direction === 1 ? b.x > 3900 : a.x < 1400) && moon.sight > 0.5) found[kind] = at;
      }
    }
    for (const kind of ['rise', 'set'] as const) {
      const at = found[kind];
      if (!at) throw new Error(`no moon ${kind} in the dark with the moon lit in 60 days`);
      await cutBySilhouette(page, '.hero-v2-moon', '.hero-v2-moon-glow', at);
    }
  });
});

test.describe('C3 · no doubles (D1)', () => {
  test('in free sky the disc is drawn; where the master paints its light only the halo is, and never two discs', async ({ page }) => {
    // The instant of Dec 21 at which the real sun sits deepest inside the painted flare of `dia-parcial` while above the roofs.
    let inside = DECEMBER.transit;
    let best = Infinity;
    for (let m = -420; m <= 0; m += 2) {
      const at = shift(DECEMBER.transit, m);
      const p = v2SkyPoint('dia-parcial', 'sun', at);
      const rho = paintedRho('dia-parcial', p.x, p.y);
      if (!p.hidden && rho < best) [best, inside] = [rho, at];
    }
    expect(best).toBeLessThan(1);
    await open(page, inside, 'clima=despejado');
    await expect(page.locator('.hero-v2-sun')).toHaveCount(1);
    await expect.poll(() => cssVar(page, '.hero-v2-sun', '--disc')).toBe(0);
    expect(await cssVar(page, '.hero-v2-sun', '--halo')).toBeGreaterThan(0);
    const c = await centre(page, '.hero-v2-sun-disc');
    if (!c) throw new Error('no sun');
    expect(await draws(page, '.hero-v2-sun-disc', c.px, 10)).toBe(false);

    await open(page, DECEMBER.transit, 'clima=despejado');
    await expect.poll(() => cssVar(page, '.hero-v2-sun', '--disc')).toBeGreaterThan(0);
    const free = await centre(page, '.hero-v2-sun-disc');
    if (!free) throw new Error('no sun');
    expect(await draws(page, '.hero-v2-sun-disc', free.px, 10)).toBe(true);
  });

  test('the sun and the moon of production are gone from the page and there is one moon, never two', async ({ page }) => {
    await open(page, NIGHT, 'clima=despejado&luna=0.5');
    await expect(page.locator('.hero-v2-moon-disc')).toHaveCount(1);
    await expect(page.locator('#escena .moon-disc')).toBeHidden();
    await expect(page.locator('#escena .sun-disc')).toHaveCount(0);
  });
});

test.describe('C4 · the moon: phase, altitude, weather and the Voladora', () => {
  const full = 'clima=despejado&luna=0.5';

  test('a full moon (?luna=0.5) is lit with phase x altitude and the Voladora crosses it (fraction >= .97)', async ({ page }) => {
    await open(page, NIGHT, full);
    const expected = v2SkyState(NIGHT, { scene: 'noche-parcial', weather: 'despejado', t: 1, phase: 0.5 }).moon;
    if (!expected) throw new Error('no moon');
    await expect(page.locator('.hero-v2-moon-disc')).toHaveCount(1);
    await expect.poll(() => cssVar(page, '.hero-v2-moon', '--lit')).toBeCloseTo(expected.lit, 2);
    await expect(page.locator('.hero-v2-moon-voladora')).toHaveCount(1);
    const c = await centre(page, '.hero-v2-moon-glow');
    expect(Math.abs((c?.x ?? 0) - expected.x)).toBeLessThanOrEqual(8);
    expect(Math.abs((c?.y ?? 0) - expected.y)).toBeLessThanOrEqual(8);
  });

  test('a quarter (?luna=0.25) is dimmer than the full moon, lit on the left, with no Voladora; the new moon (?luna=0) is not drawn', async ({ page }) => {
    await open(page, NIGHT, full);
    await expect.poll(() => cssVar(page, '.hero-v2-moon', '--lit')).toBeGreaterThan(0.5);
    const fullLit = await cssVar(page, '.hero-v2-moon', '--lit');
    await open(page, NIGHT, 'clima=despejado&luna=0.25');
    await expect(page.locator('.hero-v2-moon-disc')).toHaveCount(1);
    await expect(page.locator('.hero-v2-moon-voladora')).toHaveCount(0);
    expect(await cssVar(page, '.hero-v2-moon', '--lit')).toBeLessThan(fullLit);
    await open(page, NIGHT, 'clima=despejado&luna=0');
    await expect(page.locator('.hero-v2-moon')).toHaveCount(0);
  });

  test('only at night and only when the sky lets it through: none by day, none in rain, dimmed by the production table with a cloudy sky', async ({ page }) => {
    await open(page, NIGHT, 'hora=dia&clima=despejado&luna=0.5');
    await expect(page.locator('.hero-v2-moon')).toHaveCount(0);
    await open(page, NIGHT, 'clima=lluvia&luna=0.5');
    await expect(page.locator('.hero-v2-moon')).toHaveCount(0);
    await open(page, NIGHT, 'clima=nublado&luna=0.5');
    const cloudy = v2SkyState(NIGHT, { scene: 'noche-cubierto', weather: 'nublado', t: 1, phase: 0.5 }).moon;
    await expect(page.locator('.hero-v2-moon-disc')).toHaveCount(1);
    await expect.poll(() => cssVar(page, '.hero-v2-moon', '--sight')).toBeCloseTo(cloudy?.sight ?? NaN, 2);
  });

  test('with reduced motion the Voladora is not drawn', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, NIGHT, full);
    await expect(page.locator('.hero-v2-moon-voladora')).toHaveCount(1);
    await expect(page.locator('.hero-v2-moon-voladora')).toBeHidden();
  });
});

/** The water's uniforms the last frame set, by name, and whether the glint is switched off for a comparison (`__noLight`). */
async function instrument(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    let fake = 0;
    window.requestAnimationFrame = (callback: FrameRequestCallback) =>
      raf(() => {
        // `__still` keeps the water's clock where it is, so two frames differ only by what a test switches (the light), not by the waves.
        if (Reflect.get(window, '__still') !== true) fake += 16.7;
        callback(fake);
      });
    const names = new WeakMap<object, string>();
    const values: Record<string, number[]> = {};
    Reflect.set(window, '__uniforms', values);
    Reflect.set(window, '__draws', 0);
    const locate = WebGL2RenderingContext.prototype.getUniformLocation;
    WebGL2RenderingContext.prototype.getUniformLocation = function (...args: Parameters<typeof locate>) {
      const location = locate.apply(this, args);
      if (location) names.set(location, args[1]);
      return location;
    };
    const three = WebGL2RenderingContext.prototype.uniform3f;
    WebGL2RenderingContext.prototype.uniform3f = function (location: WebGLUniformLocation | null, x: number, y: number, z: number) {
      const name = location ? (names.get(location) ?? '?') : '?';
      const off = Reflect.get(window, '__noLight') === true && (name === 'sunGlint' || name === 'moonPath');
      if (location) values[name] = off ? [0, 0, 0] : [x, y, z];
      return off ? three.call(this, location, 0, 0, 0) : three.call(this, location, x, y, z);
    };
    const draw = WebGL2RenderingContext.prototype.drawArrays;
    WebGL2RenderingContext.prototype.drawArrays = function (...args: Parameters<typeof draw>) {
      Reflect.set(window, '__draws', Number(Reflect.get(window, '__draws')) + 1);
      return draw.apply(this, args);
    };
  });
}
const uniform = (page: Page, name: string): Promise<number[]> => page.evaluate((n) => Reflect.get(window, '__uniforms')?.[n] ?? [], name);
const drawCount = (page: Page): Promise<number> => page.evaluate(() => Number(Reflect.get(window, '__draws')));
async function drawsMore(page: Page, count: number): Promise<void> {
  const from = await drawCount(page);
  await expect.poll(() => drawCount(page), { timeout: 30_000 }).toBeGreaterThanOrEqual(from + count);
}

test.describe('C5 · the glint and the moon path on the water', () => {
  test('the glint is under the sun (x within 1 % of the width), warm low, wider with the wave, and the path is under the moon', async ({ page }) => {
    await instrument(page);
    await open(page, DECEMBER.transit, 'clima=despejado');
    const sun = v2SkyState(DECEMBER.transit, { scene: 'dia-parcial', weather: 'despejado', t: 0 }).sun;
    if (!sun) throw new Error('no sun');
    await expect.poll(async () => (await uniform(page, 'sunGlint'))[1] ?? 0, { timeout: 30_000 }).toBeGreaterThan(0);
    const [x = NaN, , calmWidth = NaN] = await uniform(page, 'sunGlint');
    expect(Math.abs(x - sun.x / W)).toBeLessThanOrEqual(0.01);
    expect(await uniform(page, 'moonPath')).toEqual([0, 0, 0]);

    await open(page, DECEMBER.transit, 'clima=viento');
    await expect.poll(async () => (await uniform(page, 'sunGlint'))[2] ?? 0, { timeout: 30_000 }).toBeGreaterThan(calmWidth);

    await open(page, NIGHT, 'clima=despejado&luna=0.5');
    const moon = v2SkyState(NIGHT, { scene: 'noche-parcial', weather: 'despejado', t: 1, phase: 0.5 }).moon;
    if (!moon) throw new Error('no moon');
    await expect.poll(async () => (await uniform(page, 'moonPath'))[1] ?? 0, { timeout: 30_000 }).toBeGreaterThan(0);
    expect(Math.abs(((await uniform(page, 'moonPath'))[0] ?? NaN) - moon.x / W)).toBeLessThanOrEqual(0.01);
  });

  test('the light touches the water and nothing above the piles waterline: the picture over it is identical with the glint on and off, and the water under the sun is not', async ({ page }) => {
    await instrument(page);
    await open(page, DECEMBER.transit, 'clima=despejado');
    await expect.poll(async () => (await uniform(page, 'sunGlint'))[1] ?? 0, { timeout: 30_000 }).toBeGreaterThan(0);
    const sun = v2SkyState(DECEMBER.transit, { scene: 'dia-parcial', weather: 'despejado', t: 0 }).sun;
    if (!sun) throw new Error('no sun');
    // The arc clock (the HUD, bottom centre) sits over the water under the sun at 1920 x 1080, so it is hidden, as hero-v2-agua.spec.ts does: what is compared is the water, not the clock.
    await page.addStyleTag({ content: '#hero .hud, #hero .hero-fade, #hero .hero-scrim { visibility: hidden !important; }' });
    await layoutSettled(page);
    const f = await frameRect(page);
    const at = (x: number, y: number) => ({ x: f.left + (x / W) * f.width, y: f.top + (y / H) * f.height });
    // Above the waterline of the piles (the deck's underside, y 1700-1840) and below it (open water under the sun).
    const above = at(sun.x, 1770);
    const below = at(sun.x, 2100);
    await page.evaluate(() => Reflect.set(window, '__still', true));
    await drawsMore(page, 3);
    const withLight = { above: await pixels(page, above, 40), below: await pixels(page, below, 40) };
    await page.evaluate(() => Reflect.set(window, '__noLight', true));
    await drawsMore(page, 3);
    const withoutLight = { above: await pixels(page, above, 40), below: await pixels(page, below, 40) };
    expect(withLight.above.equals(withoutLight.above)).toBe(true);
    expect(withLight.below.equals(withoutLight.below)).toBe(false);
  });

  test('frozen (`?agua=quieta`) the water has no light at all, so the band stays the master (02c C8)', async ({ page }) => {
    await instrument(page);
    await open(page, DECEMBER.transit, 'clima=despejado&agua=quieta');
    // A frozen water draws its still frame and stops, so wait for that one draw (not for more).
    await expect.poll(() => drawCount(page), { timeout: 30_000 }).toBeGreaterThanOrEqual(1);
    expect(await uniform(page, 'sunGlint')).toEqual([0, 0, 0]);
    expect(await uniform(page, 'moonPath')).toEqual([0, 0, 0]);
  });
});

test.describe('C6 · the halo near the copy does not lower its contrast', () => {
  /** WCAG contrast of the text colour over the brightest 5 % of the pixels behind the element, with the text itself hidden. */
  async function contrast(page: Page, selector: string): Promise<number> {
    const ink = await page.locator(`.hero-copy ${selector}`).first().evaluate((el) => getComputedStyle(el).color);
    const style = await page.addStyleTag({ content: '.hero-copy, .hero-copy * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; }' });
    const box = await page.locator(`.hero-copy ${selector}`).first().boundingBox();
    if (!box) throw new Error(`no ${selector}`);
    const { data, info } = await sharp(await page.screenshot({ clip: { x: box.x, y: box.y, width: box.width, height: box.height } })).raw().toBuffer({ resolveWithObject: true });
    await style.evaluate((el) => el.parentNode?.removeChild(el));
    const lin = (c: number): number => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const lum: number[] = [];
    for (let i = 0; i < data.length; i += info.channels) lum.push(0.2126 * lin(data[i] ?? 0) + 0.7152 * lin(data[i + 1] ?? 0) + 0.0722 * lin(data[i + 2] ?? 0));
    lum.sort((a, b) => a - b);
    const worst = lum[Math.floor(lum.length * 0.95)] ?? 0;
    const channels = ink.match(/\d+/g)?.map(Number) ?? [248, 250, 252];
    const text = 0.2126 * lin(channels[0] ?? 248) + 0.7152 * lin(channels[1] ?? 250) + 0.0722 * lin(channels[2] ?? 252);
    return (Math.max(text, worst) + 0.05) / (Math.min(text, worst) + 0.05);
  }

  test('at the worst instant of the day (the sun nearest the copy while it is drawn), the title, the kicker and the description are not worse with the sun than without it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, DECEMBER.transit, 'clima=despejado');
    await page.waitForTimeout(1500);
    const boxes = await page.evaluate(() => {
      const f = document.querySelector('.hero-v2 > .hero-v2-frame')?.getBoundingClientRect();
      const out: { x0: number; y0: number; x1: number; y1: number }[] = [];
      if (!f) return out;
      for (const s of ['.kicker', '.title', '.headline', '.desc', '.hint']) {
        const el = document.querySelector(`.hero-copy ${s}`);
        if (!el) continue;
        const range = document.createRange();
        range.selectNodeContents(el);
        for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) out.push({ x0: (r.left - f.left) / f.width, y0: (r.top - f.top) / f.width, x1: (r.right - f.left) / f.width, y1: (r.bottom - f.top) / f.width });
      }
      return out;
    });
    expect(boxes.length).toBeGreaterThan(4);
    let worst = DECEMBER.transit;
    let nearest = Infinity;
    for (let m = -420; m <= 420; m += 5) {
      const at = shift(DECEMBER.transit, m);
      const sun = v2Sun(at, { scene: 'dia-parcial', weather: 'despejado' });
      if (!sun || sun.hidden) continue;
      const d = Math.min(...boxes.map((b) => Math.hypot(sun.x / W - Math.min(Math.max(sun.x / W, b.x0), b.x1), sun.y / W - Math.min(Math.max(sun.y / W, b.y0), b.y1))));
      if (d < nearest) [nearest, worst] = [d, at];
    }
    await open(page, worst, 'clima=despejado');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(1500);
    for (const selector of ['.title', '.kicker', '.desc']) {
      const withSun = await contrast(page, selector);
      await page.addStyleTag({ content: '.hero-v2-sun { display: none !important; }' });
      const withoutSun = await contrast(page, selector);
      await page.evaluate(() => document.head.lastElementChild?.remove());
      // G-2's rule: the sun never lowers a text's contrast; where the text is above 4.5:1 without it, it stays there.
      expect(withSun, selector).toBeGreaterThanOrEqual(Math.min(4.5, withoutSun) - 0.05);
    }
  });
});

test.describe('C7 · shooting stars', () => {
  const meteors = (page: Page) => page.locator('.hero-v2-meteors');
  const running = (page: Page): Promise<number> => page.evaluate(() => [...document.querySelectorAll('.hero-v2-meteors i')].flatMap((el) => el.getAnimations()).length);

  test('at a clear night two streaks run on the production cycle; by day, with a cloudy sky or in rain none is shown', async ({ page }) => {
    await open(page, NIGHT, 'hora=noche&clima=despejado');
    await expect(meteors(page)).toBeVisible();
    await expect(page.locator('.hero-v2-meteors i')).toHaveCount(2);
    expect(await running(page)).toBe(2);
    const cycle = await page.locator('.hero-v2-meteors i').evaluateAll((nodes) => nodes.map((el) => (el.getAnimations()[0]?.effect?.getComputedTiming().duration ?? 0)));
    expect(cycle).toEqual([420_000, 420_000]);
    for (const query of ['hora=dia&clima=despejado', 'hora=noche&clima=nublado', 'hora=noche&clima=lluvia']) {
      await open(page, NIGHT, query);
      await expect(meteors(page)).toBeHidden();
    }
    await open(page, NIGHT, 'hora=noche&clima=viento');
    await expect(meteors(page)).toBeVisible();
  });

  test('every streak stays in free sky above the relief: its whole run, from the lane in the page, is over the silhouette of the scene', async ({ page }) => {
    await open(page, NIGHT, 'hora=noche&clima=despejado');
    const f = await frameRect(page);
    const lanes = await page.locator('.hero-v2-meteors i').evaluateAll((nodes) =>
      nodes.map((el) => {
        const s = getComputedStyle(el);
        return { x: parseFloat(s.left), y: parseFloat(s.top), length: parseFloat(s.width), angle: parseFloat(s.getPropertyValue('--a')) };
      }),
    );
    expect(lanes).toHaveLength(2);
    for (const lane of lanes) {
      for (let k = 0; k <= 20; k += 1) {
        const run = (3 * lane.length * k) / 20;
        const x = ((lane.x + Math.cos((lane.angle * Math.PI) / 180) * run) / f.width) * W;
        const y = ((lane.y + Math.sin((lane.angle * Math.PI) / 180) * run) / f.height) * H;
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(reliefAt('noche-parcial', x) - 20);
      }
    }
  });

  test('with reduced motion no streak appears', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, NIGHT, 'hora=noche&clima=despejado');
    await expect(meteors(page)).toBeHidden();
    expect(await running(page)).toBe(0);
  });
});

test.describe('L4 · ?minuto moves the sun from the hour of its preset (development)', () => {
  // The HUD puts `?hora=amanecer` at the sunrise of the fixed day (21 Dec, the centre 1676 at the horizon) and `minuto` moves the sky from there. Measured at 1920 x 1080: the centre crosses the Corcovado's line at +78 (the disc is ~60 px in radius).
  test('?hora=amanecer&minuto=78: the disc is cut by the Corcovado (pixels above the line, none below); minuto=100 is in free sky, drawn whole', async ({ page }) => {
    await cutBySilhouette(page, '.hero-v2-sun', '.hero-v2-sun-disc', DECEMBER.transit, 'hora=amanecer&clima=despejado&agua=quieta&minuto=78');
    await open(page, DECEMBER.transit, 'hora=amanecer&clima=despejado&agua=quieta&minuto=100');
    await layoutSettled(page);
    const c = await centre(page, '.hero-v2-sun-disc');
    if (!c) throw new Error('no sun layer');
    expect(skyReliefAt(c.x) - c.y).toBeGreaterThan(120);
    expect(await draws(page, '.hero-v2-sun', c.px)).toBe(true);
  });
});
