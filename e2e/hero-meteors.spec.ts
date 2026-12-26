import { expect, test, type Page } from '@playwright/test';
import { hud, openHero, sceneQuery } from './hero-helpers';

test.setTimeout(120_000);

// Stage D (odd/tasks/d-estrellas-fugaces.md): at night, with a clear or windy sky, a shooting star crosses the right of the sky now and then.
// CSS only (`.meteors` in globals.css): a fixed sequence from the moment the night shows, so these specs read its timing instead of waiting minutes.

const meteors = (page: Page) => page.locator('#escena .meteors');
const streaks = (page: Page) => page.locator('#escena .meteors i');
const slider = (page: Page) => hud(page).getByRole('slider', { name: 'Hora de la escena' });

/** Animations of the shooting stars, and how many of them are running right now. */
const animationCount = (page: Page): Promise<number> =>
  page.evaluate(() => [...document.querySelectorAll('#escena .meteors, #escena .meteors *')].flatMap((el) => el.getAnimations()).length);
const runningCount = (page: Page): Promise<number> =>
  page.evaluate(() => [...document.querySelectorAll('#escena .meteors *')].flatMap((el) => el.getAnimations()).filter((a) => a.playState === 'running').length);

type Timing = { delay: number; duration: number; currentTime: number; from: number; to: number };

/** Per streak: its delay, cycle, where its animation is now, and the part of the cycle (fractions) in which it is visible (opacity > 0). */
function timings(page: Page): Promise<(Timing | null)[]> {
  return streaks(page).evaluateAll((nodes) =>
    nodes.map((el) => {
      const [animation] = el.getAnimations();
      const effect = animation?.effect;
      if (!animation || !(effect instanceof KeyframeEffect)) return null;
      const timing = effect.getComputedTiming();
      const frames = effect.getKeyframes();
      const lit = frames.map((frame) => Number(frame.opacity ?? 0) > 0);
      const first = lit.indexOf(true);
      const last = lit.lastIndexOf(true);
      const before = frames[first - 1];
      const after = frames[last + 1];
      if (first < 1 || !before || !after) return null;
      return {
        delay: timing.delay ?? 0,
        duration: Number(timing.duration),
        currentTime: Number(animation.currentTime),
        from: before.computedOffset,
        to: after.computedOffset,
      };
    }),
  );
}

type Box = { left: number; top: number; right: number; bottom: number };
const overlaps = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Holds streak `index` at `fraction` of its visible part and returns its box and opacity (the animation stays paused there). */
async function holdAt(page: Page, index: number, fraction: number) {
  return streaks(page)
    .nth(index)
    .evaluate((el, at) => {
      const [animation] = el.getAnimations();
      const effect = animation?.effect;
      if (!animation || !(effect instanceof KeyframeEffect)) return null;
      const timing = effect.getComputedTiming();
      const frames = effect.getKeyframes();
      const lit = frames.map((frame) => Number(frame.opacity ?? 0) > 0);
      const from = frames[lit.indexOf(true) - 1]?.computedOffset ?? 0;
      const to = frames[lit.lastIndexOf(true) + 1]?.computedOffset ?? 0;
      animation.pause();
      animation.currentTime = (timing.delay ?? 0) + (from + (to - from) * at) * Number(timing.duration);
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, opacity: Number(getComputedStyle(el).opacity) };
    }, fraction);
}

test.describe('shooting stars', () => {
  test('they show at night with a clear sky or wind, and only after t = 0.75 (75 hidden, 76 shown)', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=despejado');
    await expect(meteors(page)).toBeVisible();
    await expect.poll(() => runningCount(page)).toBe(2);
    await openHero(page, '?hora=noche&clima=viento');
    await expect(meteors(page)).toBeVisible();
    await expect.poll(() => runningCount(page)).toBe(2);

    await openHero(page, '?hora=dia&clima=despejado');
    await slider(page).fill('75');
    await expect(meteors(page)).toBeHidden();
    await slider(page).fill('76');
    await expect(meteors(page)).toBeVisible();
    await expect.poll(() => runningCount(page)).toBe(2);
  });

  test('by day and with nublado, llovizna, lluvia or niebla they are out of the layout and nothing of them animates, also after the slider goes to 70', async ({ page }) => {
    for (const query of ['?hora=dia&clima=despejado', '?hora=noche&clima=nublado', '?hora=noche&clima=llovizna', '?hora=noche&clima=lluvia', '?hora=noche&clima=niebla']) {
      await openHero(page, query);
      await expect(meteors(page), query).toHaveCSS('display', 'none');
      expect(await animationCount(page), query).toBe(0);
      await slider(page).fill('70');
      await expect(meteors(page), `${query} at 70`).toHaveCSS('display', 'none');
      expect(await animationCount(page), `${query} at 70`).toBe(0);
    }
  });

  test('the first one crosses about 30 s after the night shows, then one every 3 to 4 minutes, never two at once, each visible 1.5 s at most', async ({ page }) => {
    await openHero(page, '?hora=dia&clima=despejado');
    await slider(page).fill('100');
    await expect(meteors(page)).toBeVisible();
    const all = await timings(page);
    expect(all).toHaveLength(2);
    const passes: { start: number; end: number }[] = [];
    for (const timing of all) {
      expect(timing).not.toBeNull();
      if (!timing) continue;
      // Switched on by the night (display), the animation starts from zero.
      expect(timing.currentTime, 'restarts when the night shows').toBeLessThan(5000);
      for (let start = timing.delay + timing.from * timing.duration; start < 3_600_000; start += timing.duration) {
        passes.push({ start, end: start + (timing.to - timing.from) * timing.duration });
      }
    }
    passes.sort((a, b) => a.start - b.start);
    const [first] = passes;
    expect(first?.start, 'first pass').toBeGreaterThanOrEqual(25_000);
    expect(first?.start, 'first pass').toBeLessThanOrEqual(35_000);
    for (const [index, pass] of passes.entries()) {
      expect(pass.end - pass.start, `pass ${index} length`).toBeLessThanOrEqual(1500);
      const next = passes[index + 1];
      if (!next) continue;
      expect(next.start, `pass ${index + 1} starts after pass ${index} ends`).toBeGreaterThan(pass.end);
      expect(next.start - pass.start, `gap after pass ${index}`).toBeGreaterThanOrEqual(180_000);
      expect(next.start - pass.start, `gap after pass ${index}`).toBeLessThanOrEqual(240_000);
    }
  });

  test('each streak runs down the right half of the sky toward the horizon, inside the screen and clear of the copy, the full moon at its apex and the HUD', async ({ page }) => {
    // On a phone the open clock lies over the picture by design (D-T7, a transient overlay): the sky is checked against the folded one.
    await openHero(page, sceneQuery(page, '?hora=noche&clima=despejado&luna=llena'));
    await expect(page.locator('#escena .moon-disc')).toBeVisible();
    const view = page.viewportSize();
    expect(view).not.toBeNull();
    if (!view) return;
    const frame = await page.evaluate(() => {
      const box = (el: Element | null) => {
        const r = el?.getBoundingClientRect();
        return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
      };
      // The copy as it is drawn: its lines of text and its controls (on a phone the .hero-copy block spans the whole width, the text does not).
      const copy: { left: number; top: number; right: number; bottom: number }[] = [];
      const walker = document.createTreeWalker(document.querySelector('.hero-copy') ?? document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) if (r.width > 0) copy.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
      }
      for (const el of document.querySelectorAll('.hero-copy :is(a, button)')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0) copy.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
      }
      // The clock as drawn: open, the panel (the .hud box keeps the medallion size so it never shifts the layout); folded, the medallion.
      return { art: box(document.querySelector('#escena .art-box')), moon: box(document.querySelector('#escena .moon-disc')), hud: box((document.querySelector<HTMLElement>('.hud')?.dataset.estado === 'expandido' ? document.querySelector('#hud-panel') : document.querySelector('.hud'))), copy };
    });
    const { art, moon, hud: bar, copy } = frame;
    expect(art && moon && bar).toBeTruthy();
    if (!art || !moon || !bar) return;
    expect(copy.length).toBeGreaterThan(0);
    const horizon = art.top + (art.bottom - art.top) * 0.42;
    // Phones blend the top 16 % of the picture into the sky fill (`.layers` mask): a streak there would be half erased.
    const faded = view.width <= 900 ? art.top + (art.bottom - art.top) * 0.16 : -Infinity;
    const count = await streaks(page).count();
    expect(count).toBe(2);
    for (let index = 0; index < count; index++) {
      const path = [];
      for (const at of [0.05, 0.25, 0.5, 0.75, 0.95]) {
        const box = await holdAt(page, index, at);
        expect(box, `streak ${index} at ${at}`).not.toBeNull();
        if (!box) continue;
        expect(box.opacity, `streak ${index} at ${at} is lit`).toBeGreaterThan(0);
        const name = `streak ${index} at ${at}`;
        expect(box.left, `${name}: right half`).toBeGreaterThanOrEqual(view.width / 2);
        expect(box.right, `${name}: inside the screen`).toBeLessThanOrEqual(view.width);
        expect(box.top, `${name}: inside the screen`).toBeGreaterThanOrEqual(0);
        expect(box.top, `${name}: below the faded band`).toBeGreaterThanOrEqual(faded);
        expect(box.bottom, `${name}: above the horizon`).toBeLessThan(horizon);
        expect(overlaps(box, moon), `${name}: clear of the moon`).toBe(false);
        expect(overlaps(box, bar), `${name}: clear of the HUD`).toBe(false);
        for (const line of copy) expect(overlaps(box, line), `${name}: clear of the copy`).toBe(false);
        path.push({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 });
      }
      const start = path[0];
      const end = path.at(-1);
      if (!start || !end) continue;
      // Down toward the horizon, on a diagonal (it moves sideways as well).
      expect(end.y - start.y, `streak ${index} goes down`).toBeGreaterThan(10);
      expect(Math.abs(end.x - start.x), `streak ${index} is a diagonal`).toBeGreaterThan(10);
    }
  });

  test('blue-white like the moon glow, a thin gradient with no image, in front of the backgrounds and the water and behind the clouds', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=despejado');
    // The water is mounted once the page is idle (HeroWaterLoader): wait for it before reading the order of the layers.
    await expect(page.locator('#escena .water-host')).toHaveCount(1);
    await expect(meteors(page)).toHaveCSS('pointer-events', 'none');
    await expect(meteors(page)).toHaveAttribute('aria-hidden', 'true');
    for (const look of await streaks(page).evaluateAll((nodes) => nodes.map((el) => ({ image: getComputedStyle(el).backgroundImage, height: getComputedStyle(el).height })))) {
      expect(look.image).toMatch(/linear-gradient\(.*rgb\(190, 212, 255\)/);
      expect(look.image).not.toMatch(/url\(/);
      expect(look.height, 'a thin streak').toBe('1.5px');
    }
    const layers = await page.evaluate(() => {
      const all = [...document.querySelectorAll('#escena .layer-back > *')];
      const index = (selector: string) => all.findIndex((el) => el.matches(selector) || el.querySelector(selector) !== null);
      const z = (selector: string) => Number(getComputedStyle(document.querySelector(selector) ?? document.body).zIndex);
      return { water: index('.water-host'), meteors: index('.meteors'), clouds: index('.fx-clouds'), zWater: z('#escena .water-host'), zMeteors: z('#escena .meteors'), zClouds: z('#escena .fx-clouds') };
    });
    expect(layers.water).toBeGreaterThanOrEqual(0);
    expect(layers.meteors, 'after the backgrounds and the water').toBeGreaterThan(layers.water);
    expect(layers.clouds, 'before the clouds').toBeGreaterThan(layers.meteors);
    expect(layers.zMeteors).toBeGreaterThanOrEqual(layers.zWater);
    expect(layers.zMeteors).toBeLessThan(layers.zClouds);
    // Outside the paused scene layers.
    expect(await meteors(page).evaluate((el) => el.closest('.fx') === null)).toBe(true);
  });

  test('with reduced motion they are out of the layout and nothing of them animates', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, '?hora=noche&clima=despejado');
    await expect(meteors(page)).toHaveCSS('display', 'none');
    expect(await animationCount(page)).toBe(0);
  });

  test('Pausar stops them, Reanudar brings them back, and a hidden tab pauses them', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=despejado');
    await expect.poll(() => runningCount(page)).toBe(2);
    const pause = hud(page).getByRole('button', { name: /^(Pausar|Reanudar)$/ });
    await pause.click();
    await expect.poll(() => runningCount(page)).toBe(0);
    await pause.click();
    await expect.poll(() => runningCount(page)).toBe(2);
    // HeroMotion writes data-hidden on a hidden tab; set it as it would.
    await page.locator('#hero').evaluate((el) => {
      el.dataset.hidden = 'true';
    });
    await expect.poll(() => runningCount(page)).toBe(0);
  });

  test('they request nothing and take no click: the houses answer at their centre with a streak held mid-path', async ({ page }) => {
    // On a phone the open clock would lie over the houses (D-T7, a transient overlay): the hero opens with it folded there.
    await openHero(page, sceneQuery(page, '?hora=noche&clima=despejado'));
    await expect(meteors(page)).toBeVisible();
    const styles = await page.evaluate(() =>
      [...document.querySelectorAll('#escena .meteors, #escena .meteors *')].flatMap((el) =>
        [null, '::before', '::after'].map((pseudo) => {
          const style = getComputedStyle(el, pseudo);
          return { pointer: style.pointerEvents, urls: [style.backgroundImage, style.maskImage, style.borderImageSource, style.content].join(' ') };
        }),
      ),
    );
    for (const style of styles) {
      expect(style.urls).not.toMatch(/url\(/);
      expect(style.pointer).toBe('none');
    }
    for (let index = 0; index < 2; index++) await holdAt(page, index, 0.5);
    for (let index = 0; index < 4; index++) {
      const hit = await page.locator(`#hero .hotspot[data-house="${index}"]`).evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('.hotspot')?.getAttribute('data-house') ?? null;
      });
      expect(hit, `house ${index}`).toBe(String(index));
    }
  });
});
