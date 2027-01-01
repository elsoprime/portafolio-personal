import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { HERO_V2_ASSETS } from '../src/lib/hero-v2-assets';
import { v2SkyState } from '../src/lib/hero-v2-sky';
import { nightLevels, starCycle, starGlow } from '../src/lib/hero-v2-night';
import { NIGHT_GALAXY, NIGHT_STARS } from '../src/lib/hero-v2-night-data';
import { phaseFraction } from '../src/lib/moon-sky';
import { hud } from './hero-helpers';

// Cielo Vivo V2, PR 05 (odd/tasks/cielo-vivo-v2-pr05-noche.md): the Milky Way (at most 4.1 %, less with the moon) and the twinkle of the 22 painted stars of the partial night, only with `?hero=v2` on desktop.
//
// The clock is fixed at 01:00 in Ancud (the sun 23.5 degrees down: full darkness, D2) and the weather is the development `?clima`; the moon is forced with `?luna=<phase>` and, for the controls, `?alturaluna=<degrees>` (D3).
// What each test expects of the formula is computed with `hero-v2-night.ts`, whose own tests pin the four controls to the lab's numbers. The water is frozen (`?agua=quieta`) where two pictures are compared.
// NOT RUN when written if the machine was not free: run it with the rest of PT-1 (C12).

test.setTimeout(180_000);
test.skip(({ viewport }) => (viewport?.width ?? 0) < 901, 'desktop only (the new hero does not exist on a phone)');

const { width: W, height: H } = HERO_V2_ASSETS;
/** 01:00 local in Ancud: the sun is 23.5 degrees down. */
const NIGHT = new Date('2026-12-22T04:00:00Z');
const STARS = 22;
const percent = (fraction: number, moonAltitude: number): number => nightLevels({ sunAltitude: -23.5, moonFraction: fraction, moonAltitude }).opacity * 100;
/** The `?luna` phase (0 new, .5 full) that lights `fraction` of the disc. */
const phaseOf = (fraction: number): string => (Math.acos(1 - 2 * fraction) / (2 * Math.PI)).toFixed(6);

const CONTROLS = [
  { name: 'no moon', query: 'luna=0', percent: 4.1, expected: percent(0, 60) },
  { name: 'a full moon under the horizon', query: 'luna=0.5&alturaluna=-12', percent: 4.1, expected: percent(1, -12) },
  { name: 'a crescent, 28 % at 32 degrees', query: `luna=${phaseOf(0.28)}&alturaluna=32`, percent: 3.146, expected: percent(phaseFraction(Number(phaseOf(0.28))), 32) },
  { name: 'a full moon high, 100 % at 68 degrees', query: 'luna=0.5&alturaluna=68', percent: 0.054, expected: percent(1, 68) },
] as const;

async function open(page: Page, query: string, { instant = NIGHT, size = [1920, 1080] as const }: { instant?: Date; size?: readonly [number, number] } = {}): Promise<void> {
  await page.setViewportSize({ width: size[0], height: size[1] });
  await page.clock.setFixedTime(instant);
  await page.goto(`/?hero=v2&hud=abierto&${query}`);
  await expect(page.locator('html')).toHaveAttribute('data-hero-tone', /.+/);
  await expect.poll(() => page.locator('.hero-v2-master').first().evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0), { timeout: 30_000 }).toBe(true);
}

/** What the page requests of the night: the files of `public/hero/v2/noche/` and the JavaScript chunks that carry the layer (recognised by its own class name). Listen before `open`. */
function track(page: Page): { files: string[]; chunks: string[] } {
  const seen: { files: string[]; chunks: string[] } = { files: [], chunks: [] };
  page.on('request', (request) => {
    const file = /\/hero\/v2\/noche\/([^?]+)/.exec(request.url())?.[1];
    if (file) seen.files.push(file);
  });
  page.on('response', (response) => {
    if (!/\/_next\/static\/chunks\/.*\.js/.test(response.url())) return;
    void response.text().then((text) => {
      if (text.includes('hero-v2-night-stars')) seen.chunks.push(response.url());
    }, () => undefined);
  });
  return seen;
}

const band = (page: Page) => page.locator('.hero-v2-night-band');
const bandOpacity = (page: Page): Promise<number> => band(page).evaluate((el) => Number(getComputedStyle(el).opacity));

/** Counts what the layer draws with: a radial gradient per star per frame (22 a frame), the alpha of its light, and the 15 Hz timers. Install before `open`. */
async function instrument(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type Star = { x: number; y: number; r0: number; r1: number };
    const state = { gradients: 0, timers: 0, clears: 0, radii: {} as Record<string, true>, series: {} as Record<string, Record<number, number>> };
    Reflect.set(window, '__night', state);
    // A frame clears the 22 stars' squares one after the other, so the clear count says which frame a star's light belongs to (a star with no light that frame draws nothing).
    const ours = (context: CanvasRenderingContext2D): boolean => context.canvas.classList.contains('hero-v2-night-stars');
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (x: number, y: number, w: number, h: number) {
      if (ours(this)) state.clears++;
      return clear.call(this, x, y, w, h);
    };
    const create = CanvasRenderingContext2D.prototype.createRadialGradient;
    CanvasRenderingContext2D.prototype.createRadialGradient = function (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) {
      const gradient = create.call(this, x0, y0, r0, x1, y1, r1);
      if (ours(this)) {
        Reflect.set(gradient, '__star', { x: x0 - 0.5, y: y0 - 0.5, r0, r1 } satisfies Star);
        state.gradients++;
      }
      return gradient;
    };
    const stop = CanvasGradient.prototype.addColorStop;
    CanvasGradient.prototype.addColorStop = function (offset: number, color: string) {
      const star = Reflect.get(this, '__star') as Star | undefined;
      if (star && offset === 0) {
        state.radii[`${star.r0}:${star.r1}`] = true;
        const list = (state.series[`${star.x},${star.y}`] ??= {});
        list[Math.floor((state.clears - 1) / 22)] = Number(/,([\d.e-]+)\)$/.exec(color)?.[1]);
      }
      return stop.call(this, offset, color);
    };
    const timeout = window.setTimeout.bind(window);
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...rest: unknown[]) => {
      if (delay !== undefined && Math.abs(delay - 1000 / 15) < 0.5) state.timers++;
      return timeout(handler, delay, ...rest);
    }) as typeof window.setTimeout;
  });
}
const counts = (page: Page) => page.evaluate(() => Reflect.get(window, '__night') as { gradients: number; timers: number; clears: number });
/** The radii the gradients had, and per star its light by frame. */
const series = (page: Page) => page.evaluate(() => Reflect.get(window, '__night') as { clears: number; radii: Record<string, true>; series: Record<string, Record<number, number>> }).then((s) => ({ frames: Math.floor(s.clears / 22), radii: Object.keys(s.radii), series: s.series }));
/** True when the layer drew nothing and scheduled nothing during `ms`. */
async function isStill(page: Page, ms: number): Promise<boolean> {
  const before = await counts(page);
  await page.waitForTimeout(ms);
  const after = await counts(page);
  return after.gradients === before.gradients && after.timers === before.timers;
}

const frameRect = (page: Page) =>
  page.locator('.hero-v2 > .hero-v2-frame').evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  });

test.describe('C2 · the four lunar controls', () => {
  for (const control of CONTROLS) {
    test(`${control.name}: ${control.percent} % of Milky Way, from the fraction and the altitude of the same instant`, async ({ page }) => {
      await open(page, `clima=despejado&${control.query}`);
      await expect(band(page)).toHaveCount(1);
      await expect.poll(() => bandOpacity(page)).toBeCloseTo(control.expected / 100, 5);
      expect((await bandOpacity(page)) * 100).toBeCloseTo(control.percent, 2);
    });
  }

  test('a windy night has it too', async ({ page }) => {
    await open(page, 'clima=viento&luna=0');
    await expect.poll(() => bandOpacity(page)).toBeCloseTo(0.041, 5);
  });

  test('in the twilight (D2) the band is the smooth share of the dark: with the HUD at its minute for the night (sun a few degrees down) it is neither 4.1 % nor nothing', async ({ page }) => {
    await open(page, 'hora=noche&clima=despejado&luna=0');
    await expect(band(page)).toHaveCount(1);
    const clock = (await hud(page).locator('time').first().textContent()) ?? '';
    const [hours, minutes] = clock.split(':').map(Number);
    const expected = nightLevels(v2SkyState(NIGHT, { scene: 'noche-parcial', weather: 'despejado', t: 1, minutes: (hours ?? 0) * 60 + (minutes ?? 0), phase: 0 }).night).opacity;
    expect(expected).toBeGreaterThan(0);
    expect(expected).toBeLessThan(0.041);
    await expect.poll(() => bandOpacity(page)).toBeCloseTo(expected, 5);
  });
});

test.describe('C3 · when it is there: nothing requested anywhere else', () => {
  const OTHER = [
    ['the partial day', 'hora=dia&clima=despejado'],
    ['the covered day', 'hora=dia&clima=nublado'],
    ['the partial dusk', 'hora=atardecer&clima=despejado'],
    ['the covered dusk', 'hora=atardecer&clima=nublado'],
    ['the covered night', 'clima=nublado&luna=0'],
    ['the partial night with drizzle', 'clima=llovizna&luna=0'],
    ['the partial night with rain', 'clima=lluvia&luna=0'],
    ['the partial night with fog', 'clima=niebla&luna=0'],
    ['the partial night with a storm', 'electrica=1&nubes=30&luna=0'],
  ] as const;

  for (const [name, query] of OTHER) {
    test(`${name}: no texture, no mask, no module, no layer`, async ({ page }) => {
      const seen = track(page);
      await open(page, query);
      await page.waitForTimeout(2500);
      expect(seen.files).toEqual([]);
      expect(seen.chunks).toEqual([]);
      await expect(page.locator('.hero-v2-night')).toHaveCount(0);
    });
  }

  test('the same night without the storm does have the layer (the storm case above is not empty by accident)', async ({ page }) => {
    await open(page, 'nubes=30&luna=0');
    await expect(band(page)).toHaveCount(1);
  });

  test('the partial night with a clear sky asks for the texture, the mask and the module once each, and keeps them', async ({ page }) => {
    const seen = track(page);
    await open(page, 'clima=despejado&luna=0');
    await expect(band(page)).toHaveCount(1);
    await page.waitForTimeout(2500);
    expect([...seen.files].sort()).toEqual([NIGHT_GALAXY.file, NIGHT_GALAXY.mask].map((file) => file.replace('noche/', '')).sort());
    expect(seen.chunks).toHaveLength(1);
  });

  test('when the sky becomes eligible (rain to clear, from the HUD) it asks once, and when it stops being eligible the layer leaves', async ({ page }) => {
    const seen = track(page);
    await open(page, 'hora=noche&clima=lluvia&luna=0');
    await expect(hud(page)).toHaveAttribute('data-scene-weather', 'lluvia', { timeout: 30_000 });
    await page.waitForTimeout(1500);
    expect(seen.files).toEqual([]);
    const weather = hud(page).getByRole('radiogroup', { name: 'Clima de la escena' });
    await weather.getByRole('radio', { name: /^Despejado/ }).click();
    await expect(band(page)).toHaveCount(1, { timeout: 30_000 });
    await expect.poll(() => seen.files.length).toBe(2);
    await weather.getByRole('radio', { name: /^Lluvia/ }).click();
    await expect(page.locator('.hero-v2-night')).toHaveCount(0);
    await weather.getByRole('radio', { name: /^Despejado/ }).click();
    await expect(band(page)).toHaveCount(1);
    await page.waitForTimeout(1500);
    expect(seen.files).toHaveLength(2);
    expect(seen.chunks).toHaveLength(1);
  });
});

test.describe('C4 · one layer, in its place', () => {
  test('above the master inside the scene layer, below the water, the moon and the frame that holds the sun (not drawn at night), in screen blend and under 4.1 %', async ({ page }) => {
    await open(page, 'clima=despejado&luna=0.5&alturaluna=-12');
    await expect(band(page)).toHaveCount(1);
    await expect(page.locator('.hero-v2-night')).toHaveCount(1);
    const order = await page.evaluate(() => {
      const night = document.querySelector('.hero-v2-night');
      const scene = night?.closest('.hero-v2-scene');
      const master = scene?.querySelector('.hero-v2-master');
      const follows = (a: Element | null | undefined, b: Element | null | undefined): boolean => !!a && !!b && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      return {
        scene: scene?.getAttribute('data-scene'),
        nightFrame: night?.parentElement?.className,
        afterMaster: follows(master, night),
        beforeWater: follows(night, document.querySelector('.hero-v2-water')),
        beforeOuterFrame: follows(night, document.querySelector('.hero-v2 > .hero-v2-frame')),
        outerFrameHosts: [...(document.querySelector('.hero-v2 > .hero-v2-frame')?.children ?? [])].some((el) => el.classList.contains('hero-v2-water')),
        beforeMoon: follows(night, document.querySelector('.hero-v2-moon')),
        moonDrawn: !!document.querySelector('.hero-v2-moon'),
        blend: [...document.querySelectorAll('.hero-v2-night-band, .hero-v2-night-stars')].map((el) => getComputedStyle(el).mixBlendMode),
        zIndexes: [...document.querySelectorAll('.hero-v2-night, .hero-v2-night *')].map((el) => getComputedStyle(el).zIndex),
      };
    });
    expect(order).toMatchObject({ scene: 'noche-parcial', nightFrame: 'hero-v2-frame', afterMaster: true, beforeWater: true, beforeOuterFrame: true, outerFrameHosts: true, beforeMoon: true, moonDrawn: true });
    expect(order.blend).toEqual(['screen', 'screen']);
    expect(order.zIndexes.every((z) => z === 'auto')).toBe(true);
    expect(await bandOpacity(page)).toBeLessThanOrEqual(0.041 + 1e-9);
    await expect(page.locator('.hero-v2-night-band')).toHaveCount(1);
  });

  test('the band sits at the lab position over the master: its rectangle, in the frame', async ({ page }) => {
    await open(page, 'clima=despejado&luna=0');
    await expect(band(page)).toHaveCount(1);
    const frame = await frameRect(page);
    const box = await band(page).boundingBox();
    expect(box?.x).toBeCloseTo(frame.left + (NIGHT_GALAXY.x / W) * frame.width, 0);
    expect(box?.y).toBeCloseTo(frame.top + (NIGHT_GALAXY.y / H) * frame.height, 0);
    expect(box?.width).toBeCloseTo((NIGHT_GALAXY.width / W) * frame.width, 0);
    expect(box?.height).toBeCloseTo((NIGHT_GALAXY.height / H) * frame.height, 0);
  });
});

type Picture = { data: Buffer; width: number; height: number };

/**
 * Three pictures of the page at the same instant, paused and frozen so nothing else changes: with the night layer, with its band unmasked, and without the layer. The dashed outlines of the house boxes (a development
 * guide, not the picture) are hidden in all: they antialias differently once the blend layer is gone.
 */
async function pair(page: Page, query: string, { strong = false }: { strong?: boolean } = {}): Promise<{ on: Picture; unmasked: Picture; off: Picture }> {
  await open(page, `${query}&agua=quieta`);
  await expect(band(page)).toHaveCount(1);
  await expect.poll(() => bandOpacity(page)).toBeGreaterThan(0);
  await hud(page).getByRole('button', { name: 'Pausar' }).click();
  await page.waitForTimeout(800);
  await page.addStyleTag({ content: '.hero-v2-meteors, .hero-v2-house { display: none !important; }' });
  // `strong` lifts the band to full opacity so that what the mask takes is well above the 8-bit rounding (at 4.1 % it is a fraction of a level).
  if (strong) await page.addStyleTag({ content: '.hero-v2-night-band { opacity: 1 !important; transition: none !important; }' });
  const decode = async (png: Buffer) => {
    const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  };
  const on = await decode(await page.screenshot({ animations: 'disabled' }));
  await page.addStyleTag({ content: '.hero-v2-night-band { mask-image: none !important; -webkit-mask-image: none !important; }' });
  const unmasked = await decode(await page.screenshot({ animations: 'disabled' }));
  await page.addStyleTag({ content: '.hero-v2-night { display: none !important; }' });
  const off = await decode(await page.screenshot({ animations: 'disabled' }));
  return { on, unmasked, off };
}

test.describe('C6 · fidelity: only the band and the 22 points change', () => {
  test('paused, with and without the layers the page differs only inside the band and around the 22 stars (landscape, copy, railings and sea are the master)', async ({ page }) => {
    const { on, off } = await pair(page, 'clima=despejado&luna=0');
    const frame = await frameRect(page);
    const scale = frame.width / W;
    const bandBox = { x0: frame.left + NIGHT_GALAXY.x * scale - 1, y0: frame.top + NIGHT_GALAXY.y * scale - 1, x1: frame.left + (NIGHT_GALAXY.x + NIGHT_GALAXY.width) * scale + 1, y1: frame.top + (NIGHT_GALAXY.y + NIGHT_GALAXY.height) * scale + 1 };
    const half = 4 * scale + 2;
    const starBoxes = NIGHT_STARS.map(([x, y]) => ({ cx: frame.left + x * scale, cy: frame.top + y * scale }));
    let outside = 0;
    let inside = 0;
    const box = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
    for (let y = 0; y < on.height; y++) {
      for (let x = 0; x < on.width; x++) {
        const i = (y * on.width + x) * 3;
        if (on.data[i] === off.data[i] && on.data[i + 1] === off.data[i + 1] && on.data[i + 2] === off.data[i + 2]) continue;
        const inBand = x >= bandBox.x0 && x <= bandBox.x1 && y >= bandBox.y0 && y <= bandBox.y1;
        const inStar = starBoxes.some((s) => Math.abs(x - s.cx) <= half && Math.abs(y - s.cy) <= half);
        if (inBand || inStar) inside++;
        else {
          outside++;
          box.x0 = Math.min(box.x0, x);
          box.y0 = Math.min(box.y0, y);
          box.x1 = Math.max(box.x1, x);
          box.y1 = Math.max(box.y1, y);
        }
      }
    }
    expect(inside, 'the layers draw something').toBeGreaterThan(1000);
    expect(outside, `differences outside the band and the stars, in the box ${JSON.stringify(box)}`).toBe(0);
  });

  test('the stars keep their position and radius: the same 22 centres and one gradient radius, frame after frame', async ({ page }) => {
    await instrument(page);
    await open(page, 'clima=despejado&luna=0');
    await expect.poll(async () => (await counts(page)).gradients).toBeGreaterThan(STARS * 20);
    const { radii, series: drawn } = await series(page);
    expect(radii).toEqual(['0:3']);
    expect(Object.keys(drawn).sort()).toEqual(NIGHT_STARS.map(([x, y]) => `${x},${y}`).sort());
  });
});

test.describe('C7 · the twinkle of the 22 stars, and nothing through a painted cloud', () => {
  test('22 stars, each with its own cycle of 5 to 15 % of its contrast, out of step, with no general pulse', async ({ page }) => {
    await instrument(page);
    await open(page, 'clima=despejado&luna=0');
    await page.waitForTimeout(14_000);
    const { frames, series: drawn } = await series(page);
    const keys = NIGHT_STARS.map(([x, y]) => `${x},${y}`);
    expect(Object.keys(drawn)).toHaveLength(STARS);
    expect(frames, 'about 15 frames a second').toBeGreaterThan(14 * 15 * 0.6);
    const top = NIGHT_STARS.map(([x, y, v, bg, open]) => starGlow(starCycle(x, y).amplitude * open, v, bg));
    // The light of each star is between 0 and its amplitude (times how open it is), and over 14 s it does reach most of it and falls well below it.
    NIGHT_STARS.forEach(([x, y], i) => {
      const alphas = Object.values(drawn[keys[i] ?? ''] ?? {});
      expect(Math.max(...alphas), `star ${x},${y}`).toBeLessThanOrEqual((top[i] ?? 0) + 1e-6);
      expect(Math.max(...alphas), `star ${x},${y}`).toBeGreaterThan((top[i] ?? 0) * 0.6);
      expect(Math.min(...alphas), `star ${x},${y}`).toBeLessThan((top[i] ?? 0) * 0.5);
    });
    // No general pulse: in nearly every frame the stars are spread over their swings (nobody breathes together).
    let spread = 0;
    for (let f = 0; f < frames; f++) {
      const shares = keys.map((key, i) => ((drawn[key]?.[f] ?? 0) / (top[i] || 1)));
      if (Math.max(...shares) - Math.min(...shares) > 0.3) spread++;
    }
    expect(spread / frames).toBeGreaterThan(0.9);
  });

  test('the band does not show through the painted clouds (D1): the mask takes light only where the lab\'s cloud layer covers the sky, and nowhere in open sky', async ({ page }) => {
    const { on, unmasked } = await pair(page, 'clima=despejado&luna=0', { strong: true });
    const frame = await frameRect(page);
    const fetchImage = async (file: string) => sharp(await (await page.request.get(`/hero/v2/${file}`)).body()).raw().toBuffer({ resolveWithObject: true });
    const mask = await fetchImage(NIGHT_GALAXY.mask);
    const galaxy = await fetchImage(NIGHT_GALAXY.file);
    const scale = NIGHT_GALAXY.width / mask.info.width;
    const open = (mx: number, my: number): number => mask.data[(my * mask.info.width + mx) * mask.info.channels + mask.info.channels - 1] ?? 0;
    const light = (mx: number, my: number): number => {
      let sum = 0;
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) sum += galaxy.data[((my * scale + dy) * galaxy.info.width + mx * scale + dx) * galaxy.info.channels] ?? 0;
      return sum / (scale * scale);
    };
    const covered: [number, number][] = [];
    const clear: [number, number][] = [];
    for (let my = 0; my < mask.info.height; my++) {
      for (let mx = 0; mx < mask.info.width; mx++) {
        if (light(mx, my) < 30) continue;
        // Whole 3 x 3 neighbourhoods, so the page's smoothing of the mask (it is scaled up) cannot mix the two kinds.
        const around = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => open(Math.min(mask.info.width - 1, Math.max(0, mx + dx)), Math.min(mask.info.height - 1, Math.max(0, my + dy)))));
        if (Math.max(...around) <= 245) covered.push([mx, my]);
        if (Math.min(...around) === 255) clear.push([mx, my]);
      }
    }
    expect(covered.length, 'cells of the band under painted cloud').toBeGreaterThan(300);
    expect(clear.length, 'cells of the band in open sky').toBeGreaterThan(300);
    const at = ([mx, my]: [number, number]): number => Math.round(frame.top + ((my + 0.5) * scale * frame.width) / W) * on.width * 3 + Math.round(frame.left + ((mx + 0.5) * scale * frame.width) / W) * 3;
    const changed = (cell: [number, number]): boolean => [0, 1, 2].some((c) => on.data[at(cell) + c] !== unmasked.data[at(cell) + c]);
    const brighter = (cell: [number, number]): boolean => [0, 1, 2].some((c) => (on.data[at(cell) + c] ?? 0) > (unmasked.data[at(cell) + c] ?? 0));
    expect([...covered, ...clear].filter(brighter).length, 'the mask only takes light').toBe(0);
    expect(clear.filter(changed).length / clear.length, 'open sky keeps all its band').toBeLessThan(0.05);
    expect(covered.filter(changed).length / covered.length, 'under the clouds the band is taken').toBeGreaterThan(0.8);
  });
});

test.describe('C8 · pauses stop the loop and keep the picture', () => {
  test('stops drawing and scheduling while the HUD is paused, the hero is off screen and the tab is hidden, resumes after each, and the band stays', async ({ page }) => {
    await instrument(page);
    await open(page, 'clima=despejado&luna=0');
    await expect(band(page)).toHaveCount(1);
    await expect.poll(() => isStill(page, 400), { timeout: 20_000 }).toBe(false);
    const opacity = await bandOpacity(page);

    const pause = hud(page).getByRole('button', { name: /^(Pausar|Reanudar)$/ });
    await pause.click();
    await expect.poll(() => isStill(page, 500), { timeout: 20_000 }).toBe(true);
    expect(await bandOpacity(page)).toBe(opacity);
    await expect(page.locator('.hero-v2-night-stars')).toHaveCount(1);
    expect(await page.locator('.hero-v2-night-stars').evaluate((el) => (el as HTMLCanvasElement).getContext('2d')?.getImageData(0, 0, (el as HTMLCanvasElement).width, (el as HTMLCanvasElement).height).data.some((v) => v > 0))).toBe(true);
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
    expect(await bandOpacity(page)).toBe(opacity);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(() => isStill(page, 400), { timeout: 20_000 }).toBe(false);
  });

  test('with reduced motion no loop ever starts, and the still band is there', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await instrument(page);
    await open(page, 'clima=despejado&luna=0');
    await expect(band(page)).toHaveCount(1);
    await expect.poll(() => bandOpacity(page)).toBeCloseTo(0.041, 5);
    await page.waitForTimeout(2500);
    const after = await counts(page);
    expect(after).toMatchObject({ gradients: 0, timers: 0, clears: 0 });
  });
});

test.describe('C9 · weight', () => {
  test('the Milky Way is at most 150 KB and the mask a few KB, as served', async ({ page }) => {
    const sizes: Record<string, number> = {};
    page.on('response', (response) => {
      const file = /\/hero\/v2\/(noche\/[^?]+)/.exec(response.url())?.[1];
      if (file) void response.body().then((body) => (sizes[file] = body.length), () => undefined);
    });
    await open(page, 'clima=despejado&luna=0');
    await expect(band(page)).toHaveCount(1);
    await expect.poll(() => Object.keys(sizes).length).toBe(2);
    expect(sizes[NIGHT_GALAXY.file]).toBe(NIGHT_GALAXY.bytes);
    expect(sizes[NIGHT_GALAXY.file]).toBeLessThanOrEqual(150 * 1024);
    expect(sizes[NIGHT_GALAXY.mask]).toBe(NIGHT_GALAXY.maskBytes);
    expect(sizes[NIGHT_GALAXY.mask]).toBeLessThanOrEqual(10 * 1024);
  });
});
