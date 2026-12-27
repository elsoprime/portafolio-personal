import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import usno from '../src/lib/__fixtures__/usno-ancud.json';
import { moonVisibility } from '../src/lib/moon-sky';
import { reliefY, skyPoint } from '../src/lib/sky-projection';
import { ancudInstant, sunSky, type TextBox } from '../src/lib/sun-sky';
import { WEATHER_STATES } from '../src/lib/weather-states';
import { hud, openHero, sceneQuery, withoutWebgl2 } from './hero-helpers';

test.setTimeout(180_000);

// G-2 B (odd/tasks/g2-cielo-sol.md, criteria 4-8 and 10): the sun is a CSS layer (`.sun`, hero-sun.tsx) at the place `skyPoint` gives for the
// instant, behind the skyline, absent by night, with reduced motion no glide, and already there without JavaScript. The page's clock is fixed
// (`page.clock`); the e2e server renders the hero at HERO_SCENE_NOW (playwright.config.ts). `?clima=despejado` keeps the live weather out of it.

const MINUTE = 6e4;
const DAY = 864e5;
const CLEAR = '?clima=despejado';
const SERVER_NOW = new Date('2026-12-21T13:00:00-03:00');
const NIGHTS = [new Date('2026-12-22T06:00:00Z'), new Date('2026-12-22T02:00:00Z')];
const mobile = (): boolean => test.info().project.name === 'mobile';

/** The four days of the USNO fixture: the instants of the sun's rise + 60 min, transit and set − 20 min (UTC; the set of December falls the next day). */
const DAYS = usno.days.map(({ date, sun }) => {
  const at = (hhmm: string): Date => new Date(`${date}T${hhmm}:00Z`);
  const rise = at(sun.rise);
  const transit = at(sun.transit);
  const set = at(sun.set);
  return { date, rise, transit, set: set > transit ? set : new Date(set.getTime() + DAY) };
});
const shift = (date: Date, minutes: number): Date => new Date(date.getTime() + minutes * MINUTE);

type Centre = { x: number; y: number; w: number; h: number; left: number; top: number };

/** Centre of the disc as fractions of the picture (the day background's box) and as page pixels; null while there is no sun. */
const discCentre = (page: Page): Promise<Centre | null> =>
  page.evaluate(() => {
    const disc = document.querySelector('#escena .sun-disc');
    const picture = document.querySelector('#escena .phase[data-phase="day"] img');
    if (!disc || !picture) return null;
    const d = disc.getBoundingClientRect();
    const p = picture.getBoundingClientRect();
    const cx = d.left + d.width / 2;
    const cy = d.top + d.height / 2;
    return { x: (cx - p.left) / p.width, y: (cy - p.top) / p.height, w: p.width, h: p.height, left: cx, top: cy };
  });

/** Waits until the disc is within `tolerance` px of (x, y) (the glide of the last minute takes up to 0.9 s). */
async function expectSunAt(page: Page, x: number, y: number, tolerance = 1.5): Promise<Centre> {
  let last: Centre | null = null;
  await expect
    .poll(async () => {
      last = await discCentre(page);
      return last ? Math.max(Math.abs(last.x - x) * last.w, Math.abs(last.y - y) * last.h) : 99_999;
    })
    .toBeLessThanOrEqual(tolerance);
  if (!last) throw new Error('no sun');
  return last;
}

async function openAt(page: Page, instant: Date, query = CLEAR): Promise<void> {
  await page.clock.setFixedTime(instant);
  await openHero(page, query);
}

/** The copy's text extents (one box per line of text) as fractions of the picture, as hero-sun.tsx measures them. */
const copyBoxes = (page: Page): Promise<TextBox[]> =>
  page.evaluate(() => {
    const picture = document.querySelector('#escena .layer-back')?.getBoundingClientRect();
    if (!picture) return [];
    const boxes: { x0: number; y0: number; x1: number; y1: number }[] = [];
    for (const selector of ['.kicker', '.title', '.headline', '.desc', '.hint']) {
      const element = document.querySelector('.hero-copy ' + selector);
      if (!element || getComputedStyle(element).display === 'none') continue;
      const range = document.createRange();
      range.selectNodeContents(element);
      for (const r of range.getClientRects())
        if (r.width > 1 && r.height > 1) boxes.push({ x0: (r.left - picture.left) / picture.width, y0: (r.top - picture.top) / picture.height, x1: (r.right - picture.left) / picture.width, y1: (r.bottom - picture.top) / picture.height });
    }
    return boxes;
  });

const pixelAt = async (page: Page, left: number, top: number): Promise<number[]> => {
  const png = await page.screenshot({ clip: { x: Math.round(left), y: Math.round(top), width: 1, height: 1 } });
  return [...(await sharp(png).removeAlpha().raw().toBuffer())];
};
const distance = (a: number[], b: number[]): number => Math.max(...a.map((v, i) => Math.abs(v - (b[i] ?? 0))));

/**
 * Waits until the scene has stopped changing under the pixels: the backgrounds that are on have loaded and decoded (the others than the first load on
 * demand), their cross-fade and the night dimmer (`.phase`, `.sun-dim`: opacity .8 s after the HUD writes `--o-tarde`, `--o-night`, `--sun-dim`) have
 * reached the value those variables ask for, and nothing animates. Two samples of the screen taken before that compare two different backgrounds, not
 * the sun against its absence.
 */
const sceneSettled = (page: Page): Promise<void> =>
  expect
    .poll(() =>
      page.evaluate(async () => {
        const hero = document.querySelector('.hero');
        if (!hero) return 'no hero';
        const running = document.getAnimations().map((a) => `${(a.effect as KeyframeEffect | null)?.target?.className ?? '?'}`);
        if (running.length > 0) return `animating: ${running.join(', ')}`;
        const pairs: [string, string][] = [['.phase[data-phase="tarde"]', '--o-tarde'], ['.phase[data-phase="night"]', '--o-night'], ['.sun-dim', '--sun-dim']];
        for (const [selector, name] of pairs) {
          const element = document.querySelector(selector);
          const target = parseFloat(getComputedStyle(hero).getPropertyValue(name) || '0');
          if (target > 0) {
            const img = element?.querySelector('img');
            if (img) {
              if (!img.complete || img.naturalWidth === 0) return `${selector} image is not loaded`;
              await img.decode();
            }
          }
          const now = element ? parseFloat(getComputedStyle(element).opacity) : 0; // a phase that is not loaded yet shows nothing
          if (!(Math.abs(now - target) < 0.001)) return `${selector} opacity ${now} is not ${name} ${target}`;
        }
        return 'settled';
      }),
    )
    .toBe('settled');

test.describe('position (criterion 4)', () => {
  test.skip(mobile, 'a phone compresses the arc (D5): its own test below');
  for (const { date, rise, transit, set } of DAYS) {
    for (const [label, instant] of [['rise + 60 min', shift(rise, 60)], ['transit', transit], ['set − 20 min', shift(set, -20)]] as const) {
      test(`${date} ${label}: the disc is where skyPoint puts it`, async ({ page }) => {
        await openAt(page, instant);
        const point = skyPoint('sun', instant);
        await expectSunAt(page, point.x, point.y);
      });
    }
  }

  test('the transit falls at x 0.535 and y 0.166 in December and 0.300 in June', async ({ page }) => {
    for (const [date, y] of [['2026-12-21', 0.166], ['2026-06-21', 0.3]] as const) {
      const transit = DAYS.find((day) => day.date === date)?.transit;
      if (!transit) throw new Error(`no ${date}`);
      await openAt(page, transit);
      await expect.poll(async () => Math.abs(((await discCentre(page))?.x ?? 9) - 0.535)).toBeLessThanOrEqual(0.005);
      await expect.poll(async () => Math.abs(((await discCentre(page))?.y ?? 9) - y)).toBeLessThanOrEqual(0.003);
    }
  });
});

test('on a phone the arc keeps its horizon and climbs to 55 % of its height (D5)', async ({ page }) => {
  test.skip(!mobile(), 'desktop draws the plain projection');
  const instant = DAYS[3]?.transit;
  if (!instant) throw new Error('no December');
  await page.clock.setFixedTime(instant);
  await openHero(page, sceneQuery(page, CLEAR));
  const point = skyPoint('sun', instant);
  await expectSunAt(page, point.x, 0.42 - (0.42 - point.y) * 0.55);
});

test.describe('behind the relief (criterion 5)', () => {
  test.skip(mobile, 'the pixel checks run on the desktop picture');

  // The halo is dimmed by the copy (S8): at the rise, far from it, it shows above the skyline; the set is always under the kicker (x 0.205) and its halo
  // is out there (`sunSky`, halo 0), so the screen above the skyline must be the background without the sun too.
  for (const [label, pick, haloShows] of [['rise', (day: (typeof DAYS)[number]) => day.rise, true], ['set', (day: (typeof DAYS)[number]) => day.set, false]] as const) {
    test(`at the ${label} the centre is hidden: the screen is the background without the sun, and the halo ${haloShows ? 'shows above the skyline' : 'is out under the copy'}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await withoutWebgl2(page);
      const day = DAYS[3];
      if (!day) throw new Error('no December');
      const instant = pick(day);
      expect(skyPoint('sun', instant).hidden).toBe(true);
      await openAt(page, instant);
      const point = skyPoint('sun', instant);
      const c = await expectSunAt(page, point.x, point.y);
      await sceneSettled(page);
      // The copy as drawn decides the halo (hero-sun.tsx measures the same boxes): expected from the pure function, not from the screen.
      const sky = sunSky(instant, { weather: 'despejado', boxes: await copyBoxes(page) });
      expect(sky && sky.halo > 0).toBe(haloShows);
      // A point of the sky just above the skyline, under the halo.
      const above = { left: c.left, top: c.top - (point.y - reliefY(point.x) + 0.012) * c.h };
      const haloWith = await pixelAt(page, above.left, above.top);
      const discWith = await pixelAt(page, c.left, c.top);
      await page.addStyleTag({ content: '.sun { display: none !important; }' });
      const discWithout = await pixelAt(page, c.left, c.top);
      const haloWithout = await pixelAt(page, above.left, above.top);
      expect(distance(discWith, discWithout)).toBeLessThanOrEqual(6);
      if (haloShows) expect(distance(haloWith, haloWithout)).toBeGreaterThan(10);
      else expect(distance(haloWith, haloWithout)).toBeLessThanOrEqual(6);
    });
  }

  test('at the transit the disc shows on the screen', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await withoutWebgl2(page);
    const transit = DAYS[3]?.transit;
    if (!transit) throw new Error('no December');
    await openAt(page, transit);
    const point = skyPoint('sun', transit);
    const c = await expectSunAt(page, point.x, point.y);
    const withSun = await pixelAt(page, c.left, c.top);
    await page.addStyleTag({ content: '.sun { display: none !important; }' });
    expect(distance(withSun, await pixelAt(page, c.left, c.top))).toBeGreaterThan(40);
  });
});

test.describe('by night (criterion 6)', () => {
  for (const instant of NIGHTS) {
    test(`${instant.toISOString()}: no sun in the DOM after hydrating and its code is never fetched`, async ({ page }) => {
      const scripts: string[] = [];
      page.on('response', (response) => {
        if (response.request().resourceType() === 'script') scripts.push(response.url());
      });
      await openAt(page, instant);
      await expect(page.locator('#escena .sun')).toHaveCount(0);
      await expect(hud(page)).toHaveAttribute('data-scene-phase', 'noche');
      // sun-sky.ts is loaded on demand by hero-sun.tsx (like the moon's): at night nothing asks for it.
      const bodies = await Promise.all(scripts.map((url) => page.request.get(url).then((response) => response.text())));
      expect(bodies.filter((body) => body.includes('discBrightness'))).toEqual([]);
    });
  }
});

test.describe('motion (criterion 7)', () => {
  test.skip(mobile, 'the glide is the same on a phone');
  const discTransition = (page: Page): Promise<number> =>
    page.locator('#escena .sun-disc').evaluate((el) => Math.max(...getComputedStyle(el).transitionDuration.split(',').map((s) => parseFloat(s))));

  test('with reduced motion the disc does not glide and moves with the minute', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const instant = DAYS[1] ? shift(DAYS[1].transit, -120) : new Date();
    await page.clock.install({ time: instant });
    await openHero(page, CLEAR);
    const point = skyPoint('sun', instant);
    const before = await expectSunAt(page, point.x, point.y);
    expect(await discTransition(page)).toBe(0);
    await page.clock.runFor(MINUTE);
    const next = skyPoint('sun', shift(instant, 1));
    const after = await expectSunAt(page, next.x, next.y);
    const moved = Math.hypot(after.left - before.left, after.top - before.top);
    expect(moved).toBeGreaterThan(0.2);
    expect(moved).toBeLessThanOrEqual(3);
  });

  test('without it the glide is at most one second', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openAt(page, DAYS[1]?.transit ?? new Date());
    await expect(page.locator('#escena .sun-disc')).toHaveCount(1);
    const seconds = await discTransition(page);
    expect(seconds).toBeGreaterThan(0);
    expect(seconds).toBeLessThanOrEqual(1);
  });
});

test.describe('without JavaScript (criterion 8)', () => {
  test.skip(mobile, 'the server draws the plain projection; the phone rule is CSS');
  test.use({ javaScriptEnabled: false });

  test('the page carries the sun of the server instant, cut by the skyline', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#escena .sun-disc')).toHaveCount(1);
    const point = skyPoint('sun', SERVER_NOW);
    const c = await expectSunAt(page, point.x, point.y);
    expect(c.w).toBeGreaterThan(0);
    expect(await page.locator('#escena .sun').evaluate((el) => getComputedStyle(el).clipPath)).toMatch(/^polygon\(/);
  });
});

test.describe('the clouds and the colour (criterion 10)', () => {
  test.skip(mobile, 'the values do not depend on the size');
  const noon = DAYS[1]?.transit ?? new Date();
  const vars = (page: Page): Promise<{ halo: number; disc: number; warm: number }> =>
    page.locator('#escena .sun').evaluate((node) => {
      const el = node as HTMLElement;
      return {
      halo: Number(el.style.getPropertyValue('--sun-halo')),
      disc: Number(el.style.getPropertyValue('--sun-disc')),
      warm: Number(el.style.getPropertyValue('--sun-warm')),
      };
    });

  for (const weather of WEATHER_STATES) {
    test(`${weather}: the sun lets ${moonVisibility(weather)} through (the moon's table)`, async ({ page }) => {
      await openAt(page, noon, `?clima=${weather}`);
      if (moonVisibility(weather) === 0) {
        await expect(page.locator('#escena .sun')).toHaveCount(0);
        return;
      }
      // The layer dims by the boxes of this layout, which settle once the copy has slid in: compare with the ones measured now.
      await expect
        .poll(async () => {
          const expected = sunSky(noon, { weather, boxes: await copyBoxes(page) });
          const shown = await vars(page);
          return expected ? Math.max(Math.abs(shown.halo - expected.halo), Math.abs(shown.disc - expected.disc)) : 1;
        })
        .toBeLessThan(0.002);
    });
  }

  test('it is neutral at the transit and orange on the horizon', async ({ page }) => {
    await openAt(page, noon);
    await expect(page.locator('#escena .sun-disc')).toHaveCSS('background-color', 'rgb(255, 247, 214)');
    const low = shift(DAYS[1]?.set ?? noon, -5);
    await openAt(page, low);
    await expect.poll(async () => (await vars(page)).warm).toBeGreaterThan(0.9);
    const colour = await page.locator('#escena .sun-disc').evaluate((el) => getComputedStyle(el).backgroundColor);
    const blue = Number(/rgb\(\d+, \d+, (\d+)\)/.exec(colour)?.[1]);
    expect(blue).toBeLessThan(110);
  });
});

test.describe('explorer mode (D6)', () => {
  test.skip(mobile, 'the HUD is the same on a phone');

  test('the sun follows the minute the HUD shows, by the preset and by the keys', async ({ page }) => {
    const slider = (): ReturnType<Page['getByRole']> => hud(page).getByRole('slider', { name: 'Hora de la escena' });
    const minutesShown = async (): Promise<number> => {
      const text = (await slider().getAttribute('aria-valuetext')) ?? '';
      const [h, m] = text.slice(0, 5).split(':').map(Number);
      return (h ?? 0) * 60 + (m ?? 0);
    };
    const instant = DAYS[3]?.transit ?? new Date();
    await page.clock.setFixedTime(instant);
    await openHero(page, '?hora=dia&clima=despejado');
    const first = await minutesShown();
    let point = skyPoint('sun', ancudInstant(instant, first));
    await expectSunAt(page, point.x, point.y);
    await slider().focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(minutesShown).not.toBe(first);
    point = skyPoint('sun', ancudInstant(instant, await minutesShown()));
    await expectSunAt(page, point.x, point.y);
  });
});

test.describe('the real text boxes of the layout (non-regression of the contrast, criterion 9)', () => {
  test.skip(mobile, 'the phone has no halo on the copy; the arc rule is tested above');

  for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }, { width: 2560, height: 1440 }]) {
    test(`${size.width}×${size.height}: the attenuation is by the boxes of this layout, not by another one`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const noon = DAYS[3]?.transit ?? new Date();
      await openAt(page, noon);
      await page.waitForTimeout(1500);
      const boxes = await copyBoxes(page);
      expect(boxes.length).toBeGreaterThan(4);
      // The instant of the day (December 21, every 5 min) at which the layout's boxes dim the halo most while it is still drawn.
      let pick = noon;
      let lowest = 1;
      for (let at = shift(noon, -300); at < shift(noon, 420); at = shift(at, 5)) {
        const halo = sunSky(at, { weather: 'despejado', boxes })?.halo ?? 1;
        if (halo < lowest) [lowest, pick] = [halo, at];
      }
      expect(lowest).toBe(0); // the halo is out where it touches this layout's copy
      await openAt(page, pick);
      await page.waitForTimeout(1500);
      const expected = sunSky(pick, { weather: 'despejado', boxes: await copyBoxes(page) });
      if (!expected) throw new Error('no sun');
      await expect.poll(async () => Number(await page.locator('#escena .sun').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--sun-halo')))).toBeCloseTo(expected.halo, 2);
      await expect(page.locator('#escena .sun')).toHaveCount(1);
      expect(Number(await page.locator('#escena .sun').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--sun-disc')))).toBeCloseTo(expected.disc, 2);
    });
  }
});
