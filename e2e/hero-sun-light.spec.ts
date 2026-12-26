import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { ANCUD } from '../src/lib/ancud-time';
import { sunPosition } from '../src/lib/astro';
import { sunDim, sunDimVar } from '../src/lib/sun-light';
import { hud, openHero, withoutWebgl2 } from './hero-helpers';

test.setTimeout(180_000);

// Stage C (odd/tasks/c-brillo-sol.md): with «Tiempo real» a dark veil (--sun-dim) dims the picture and the water while the sun is low, by the
// real height of the sun in Ancud; neutral (0) with the slider or ?hora. The page's clock is fixed (the HUD follows it); the e2e server
// renders at HERO_SCENE_NOW (playwright.config.ts). The instants are chosen so the scene time does not depend on the real day's sunrise
// and sunset (the live weather the server passes, or the seasonal approximation): the day picture holds at the low morning and the noons,
// and the day picture weighs nothing at the dusk instant (tarde, or night in a season with an earlier sunset).

/** 2026-06-21 10:00 in Ancud (UTC-4): the winter sun about 1 h 40 min up. */
const LOW_MORNING = new Date('2026-06-21T14:00:00Z');
/** The noons (transit) of the USNO fixture of stage A. */
const JUNE_NOON = new Date('2026-06-21T16:57:00Z');
const DECEMBER_NOON = new Date('2026-12-21T16:53:00Z');
/** 2026-12-21 21:25 in Ancud: the sun on the horizon, the scene in its tarde. */
const DUSK = new Date('2026-12-22T00:25:00Z');
/** 2026-12-22 03:00 in Ancud. */
const NIGHT = new Date('2026-12-22T06:00:00Z');
/** The instant the e2e server renders the hero at (HERO_SCENE_NOW in playwright.config.ts). */
const SERVER_NOW = new Date('2026-12-21T13:00:00-03:00');

const veil = (page: Page) => page.locator('#escena .sun-dim');
const sunDimOf = (page: Page): Promise<string> => page.locator('#hero').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--sun-dim'));

/** Opens the hero in «Tiempo real» at `instant` and waits until the HUD has written the veil of that instant. */
async function openAt(page: Page, instant: Date, query = ''): Promise<void> {
  await page.clock.setFixedTime(instant);
  await openHero(page, query);
}

async function expectVeil(page: Page, value: string): Promise<void> {
  await expect.poll(() => sunDimOf(page)).toBe(value);
  await expect(veil(page)).toHaveCSS('opacity', value);
}

test.describe('«Tiempo real» follows the height of the sun', () => {
  test('a low morning sun dims more than noon, the June noon a little and the December noon not at all; the pictures keep their opacities', async ({ page }) => {
    const morning = sunDimVar(LOW_MORNING, 0);
    const juneNoon = sunDimVar(JUNE_NOON, 0);
    expect(Number(morning)).toBeGreaterThan(Number(juneNoon));
    expect(Number(juneNoon)).toBeGreaterThan(0);

    await openAt(page, LOW_MORNING);
    await expect(hud(page)).toHaveAttribute('data-scene-mode', 'live');
    await expect(hud(page)).toHaveAttribute('data-scene-phase', 'dia');
    await expectVeil(page, morning);
    await expect(page.locator('#escena .phase[data-phase="day"] img')).toHaveCSS('opacity', '1');
    const opacities = await page.locator('#hero').evaluate((el) => [(el as HTMLElement).style.getPropertyValue('--o-tarde'), (el as HTMLElement).style.getPropertyValue('--o-night')]);
    expect(opacities).toEqual(['0', '0']);

    await openAt(page, JUNE_NOON);
    await expectVeil(page, juneNoon);
    await openAt(page, DECEMBER_NOON);
    await expectVeil(page, '0');
  });

  test('at dusk and at night the veil is 0: the day picture weighs nothing there', async ({ page }) => {
    // The sun is on the horizon at DUSK: without the day weight the veil would be at its darkest.
    expect(sunDim(sunPosition(DUSK, ANCUD.latitude, ANCUD.longitude).altitude, 0)).toBeGreaterThan(0.1);
    await openAt(page, DUSK);
    await expect(hud(page)).toHaveAttribute('data-scene-phase', /^(atardecer|noche)$/);
    await expectVeil(page, '0');
    await openAt(page, NIGHT);
    await expect(hud(page)).toHaveAttribute('data-scene-phase', 'noche');
    await expectVeil(page, '0');
  });

  test('the weather does not change it', async ({ page }) => {
    const morning = sunDimVar(LOW_MORNING, 0);
    for (const clima of ['despejado', 'nublado', 'lluvia']) {
      await openAt(page, LOW_MORNING, `?clima=${clima}`);
      await expectVeil(page, morning);
    }
  });
});

test.describe('the scene time by hand is neutral', () => {
  test('moving the slider sets the veil to 0 and «Tiempo real» brings the real value back', async ({ page }) => {
    const morning = sunDimVar(LOW_MORNING, 0);
    await openAt(page, LOW_MORNING);
    await expectVeil(page, morning);
    const bar = hud(page);
    await bar.getByRole('slider', { name: 'Hora de la escena' }).fill('10');
    await expect(bar).toHaveAttribute('data-scene-mode', 'manual');
    await expectVeil(page, '0');
    await bar.getByRole('button', { name: 'Tiempo real' }).click();
    await expect(bar).toHaveAttribute('data-scene-mode', 'live');
    await expectVeil(page, morning);
  });

  test('with ?hora the veil is 0', async ({ page }) => {
    await openAt(page, LOW_MORNING, '?hora=dia');
    await expectVeil(page, '0');
  });
});

test('the server renders the value the HUD keeps: the veil does not change or transition after hydration', async ({ page }) => {
  const html = await (await page.request.get('/')).text();
  const server = /<section[^>]*id="hero"[^>]*style="[^"]*--sun-dim:([^;"]+)/.exec(html)?.[1];
  expect(server, 'the server writes --sun-dim on the hero').toBe(sunDimVar(SERVER_NOW, 0));
  // Every value the hero's --sun-dim takes from the first parse on.
  await page.addInitScript(() => {
    const seen: string[] = [];
    Reflect.set(window, '__sunDims', seen);
    const record = (): void => {
      const hero = document.getElementById('hero');
      if (hero) seen.push(hero.style.getPropertyValue('--sun-dim'));
    };
    document.addEventListener('DOMContentLoaded', () => {
      record();
      const hero = document.getElementById('hero');
      if (hero) new MutationObserver(record).observe(hero, { attributes: true, attributeFilter: ['style'] });
    });
  });
  await openAt(page, SERVER_NOW);
  await page.waitForTimeout(1500);
  const seen = await page.evaluate(() => [...new Set(Reflect.get(window, '__sunDims') as string[])]);
  expect(seen).toEqual([server]);
  expect(await veil(page).evaluate((el) => el.getAnimations().length)).toBe(0);
});

// ---------- Coverage: the veil dims the picture, the water and the sky-fill alike ----------

/** Everything over the stage, and the layers that sit over the veil by design (clouds, rain, the coast and the figures), out of the measure. */
const HIDE_OVER = '#hero > :not(.stage), .navbar, #escena .fx, #escena .layer-front { visibility: hidden !important; }';
const NO_VEIL = '#escena .sun-dim, #escena .sky-fill::after { opacity: 0 !important; transition: none !important; }';

type Clip = { x: number; y: number; width: number; height: number };

async function meanLuma(page: Page, clip: Clip): Promise<number> {
  const png = await page.screenshot({ clip, animations: 'disabled' });
  const { data } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  for (const value of data) sum += value;
  return sum / data.length;
}

/** Brightness of `clip` with the veil over its brightness without it (1 = not dimmed). */
async function dimmedBy(page: Page, clip: Clip): Promise<number> {
  const on = await meanLuma(page, clip);
  const tag = await page.addStyleTag({ content: NO_VEIL });
  const off = await meanLuma(page, clip);
  await tag.evaluate((el) => el.parentNode?.removeChild(el));
  return on / off;
}

/** A 32 px square inside the visible part of the picture box, at `fy` of its height. */
async function pictureSquare(page: Page, fy: number): Promise<Clip> {
  const box = await page.locator('#escena .hero-art').boundingBox();
  const view = page.viewportSize();
  if (!box || !view) throw new Error('no picture box');
  const left = Math.max(box.x, 0);
  const right = Math.min(box.x + box.width, view.width);
  return { x: Math.round((left + right) / 2 - 16), y: Math.round(box.y + box.height * fy - 16), width: 32, height: 32 };
}

/** The sky-fill alone (the picture box hidden), in the middle of the screen: on a phone it is what shows above the picture. */
async function skyFillDim(page: Page): Promise<number> {
  const tag = await page.addStyleTag({ content: '#escena .hero-art { visibility: hidden !important; }' });
  const view = page.viewportSize() ?? { width: 0, height: 0 };
  const value = await dimmedBy(page, { x: Math.round(view.width / 2 - 16), y: 120, width: 32, height: 32 });
  await tag.evaluate((el) => el.parentNode?.removeChild(el));
  return value;
}

/** The low-morning veil over the sky of the picture, over the sea (the water's region) and over the sky-fill: each dimmed, none apart from the others. */
async function expectEvenDim(page: Page): Promise<void> {
  // A click on the HUD can scroll a phone page: the squares are measured in the viewport, with the hero at the top.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.addStyleTag({ content: HIDE_OVER });
  const dim = Number(sunDimVar(LOW_MORNING, 0));
  const sky = await dimmedBy(page, await pictureSquare(page, 0.1));
  const sea = await dimmedBy(page, await pictureSquare(page, 0.85));
  const fill = await skyFillDim(page);
  for (const [name, value] of Object.entries({ sky, sea, fill })) {
    expect(value, `${name} is dimmed`).toBeLessThan(1 - dim / 2);
    expect(value, `${name} is not dimmed past the veil`).toBeGreaterThan(1 - dim * 1.5);
  }
  expect(Math.abs(sky - fill), 'no edge between the picture and the sky-fill').toBeLessThan(0.03);
}

test.describe('the veil covers', () => {
  test('the picture, the sea and the sky-fill alike, with no edge, the WebGL water off (no WebGL2)', async ({ page }) => {
    await withoutWebgl2(page);
    await openAt(page, LOW_MORNING);
    await expect(page.locator('#escena .water-host')).toHaveAttribute('data-state', 'unsupported', { timeout: 30_000 });
    await expectVeil(page, sunDimVar(LOW_MORNING, 0));
    await expectEvenDim(page);
  });

  for (const [step, state] of [
    [16.7, 'on'],
    [100, 'fallback'],
  ] as const) {
    test(`the WebGL water (data-state ${state})`, async ({ page }) => {
      // The water's guard reads the frame timestamps: fake them for a fast or a slow device (as hero-water.spec.ts does), after the
      // page clock is fixed, which brings its own requestAnimationFrame.
      await page.clock.setFixedTime(LOW_MORNING);
      await page.addInitScript((frame: number) => {
        const raf = window.requestAnimationFrame.bind(window);
        let fake = 0;
        window.requestAnimationFrame = (callback: FrameRequestCallback) =>
          raf(() => {
            fake += frame;
            callback(fake);
          });
      }, step);
      await openHero(page);
      await expect(page.locator('#escena .water-host')).toHaveAttribute('data-state', state, { timeout: 90_000 });
      // Paused, the water stops drawing, so both screenshots of a region see the same frame.
      await hud(page).getByRole('button', { name: 'Pausar' }).click();
      await expect(page.locator('#hero')).toHaveAttribute('data-motion', 'paused');
      if (state === 'on') await expect(page.locator('#escena .water-canvas')).toHaveCSS('opacity', '1');
      await expectVeil(page, sunDimVar(LOW_MORNING, 0));
      // The veil comes after the water, inside the same layer.
      expect(
        await page.evaluate(() => {
          const water = document.querySelector('#escena .water-host');
          const dim = document.querySelector('#escena .sun-dim');
          return Boolean(water && dim && water.parentElement === dim.parentElement && water.compareDocumentPosition(dim) & Node.DOCUMENT_POSITION_FOLLOWING);
        }),
      ).toBe(true);
      await expectEvenDim(page);
    });
  }
});

test('with reduced motion the veil is there, still: no transition and no animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openAt(page, LOW_MORNING);
  await expectVeil(page, sunDimVar(LOW_MORNING, 0));
  await expect(veil(page)).toHaveCSS('transition-duration', '0s');
  expect(await veil(page).evaluate((el) => el.getAnimations().length)).toBe(0);
  expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
});
