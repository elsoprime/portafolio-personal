import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { openHero, sceneQuery } from './hero-helpers';

// M6.3 L18 (owner: «Arreglarlo en este mismo PR»): on phones narrower than 390 px the compact copy (L15, L17) fills the sky where the moon
// climbs and the shooting stars fall at 390, so there both move to free sky. The same rules as hero-moon.spec.ts (:97, :130) and
// hero-meteors.spec.ts (:128), at 375 × 812 and 360 × 780 (those specs pin 390 and the desktop, which do not change).

test.setTimeout(120_000);

// The open phone clock lies over the picture by design (D-T7, a transient overlay): the sky is checked against the folded one (`sceneQuery`).

const SIZES = [
  { width: 375, height: 812 },
  { width: 360, height: 780 },
] as const;

type Box = { left: number; top: number; right: number; bottom: number };
const overlaps = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const disc = (page: Page) => page.locator('#escena .moon-glow');
const streaks = (page: Page) => page.locator('#escena .meteors i');
const HIDE_OVERLAYS = '#escena .fx { visibility: hidden !important; }';

/** What is drawn of the copy and around it: the copy's blocks, its lines of text and its controls (text that is only an accessible name, clipped to 1 px, is not drawn), the HUD and the picture box. */
const frame = (page: Page) =>
  page.evaluate(() => {
    const box = (r: DOMRect): Box => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    const copy = document.querySelector('.hero-copy');
    const lines: Box[] = [];
    const walker = document.createTreeWalker(copy ?? document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim() || !node.parentElement || node.parentElement.getBoundingClientRect().width <= 1) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) if (r.width > 0) lines.push(box(r));
    }
    const controls = [...document.querySelectorAll('.hero-copy :is(a, button)')].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0).map(box);
    const blocks = [...document.querySelectorAll('.hero-copy > *')].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0).map(box);
    const art = document.querySelector('#escena .art-box')?.getBoundingClientRect();
    // The clock as drawn: open, the panel (the .hud box keeps the medallion size); folded, the medallion.
    const hud = (document.querySelector<HTMLElement>('.hud')?.dataset.estado === 'expandido' ? document.querySelector('#hud-panel') : document.querySelector('.hud'))?.getBoundingClientRect();
    return { lines, controls, blocks, art: art ? box(art) : null, hud: hud ? box(hud) : null };
  });

const discBox = (page: Page): Promise<Box> =>
  disc(page).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  });

/** Brightness of the left half of the disc on screen over the right half's (hero-moon.spec.ts, the overlays hidden). */
async function leftOverRight(page: Page): Promise<number> {
  const box = await disc(page).boundingBox();
  if (!box) return Number.NaN;
  const png = await page.screenshot({ clip: box, animations: 'disabled' });
  const { data, info } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true });
  let left = 0;
  let right = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const value = data[y * info.width + x] ?? 0;
      if (x < info.width / 2) left += value;
      else right += value;
    }
  }
  return left / right;
}

/** The disc is wholly on screen and nothing of the copy or the HUD is over it. */
async function expectDiscClear(page: Page, name: string) {
  // Compare with where the copy rests, not with a block still sliding in (`.load-in`).
  await expect
    .poll(() => page.locator('.hero-copy').evaluate((el) => el.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running').length))
    .toBe(0);
  const view = page.viewportSize();
  const moon = await discBox(page);
  const { lines, controls, blocks, hud } = await frame(page);
  expect(moon.left, `${name}: inside the screen`).toBeGreaterThanOrEqual(0);
  expect(moon.right, `${name}: inside the screen`).toBeLessThanOrEqual(view?.width ?? 0);
  for (const [kind, boxes] of Object.entries({ block: blocks, line: lines, control: controls })) {
    for (const b of boxes) expect(overlaps(moon, b), `${name} ${JSON.stringify(moon)} vs copy ${kind} ${JSON.stringify(b)}`).toBe(false);
  }
  if (hud) expect(overlaps(moon, hud), `${name}: clear of the HUD`).toBe(false);
}

/** Holds streak `index` at `fraction` of its visible part and returns its box and opacity (hero-meteors.spec.ts). */
function holdAt(page: Page, index: number, fraction: number) {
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

for (const size of SIZES) {
  test.describe(`narrow phone ${size.width}x${size.height}`, () => {
    test.skip(({ viewport }) => (viewport?.width ?? 0) > 900, 'the phone sky');
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize(size);
    });

    test('the full moon at its apex is in free sky: clear of the copy and the HUD, above the water and behind the clouds', async ({ page }) => {
      await openHero(page, sceneQuery(page, '?hora=noche&clima=despejado&luna=0.5'));
      await expect(disc(page)).toBeVisible();
      await expect(page.locator('#escena .water-host')).toHaveCount(1);
      await expectDiscClear(page, 'the moon at the apex');
      const { art } = await frame(page);
      expect(art).not.toBeNull();
      if (!art) return;
      const moon = await discBox(page);
      // In the sky of the picture: under the faded top band of the phone (the `.layers` mask) and above the horizon.
      expect(moon.top, 'below the faded band').toBeGreaterThanOrEqual(art.top + (art.bottom - art.top) * 0.16);
      expect(moon.bottom, 'above the horizon').toBeLessThan(art.top + (art.bottom - art.top) * 0.42);
      const order = await page.evaluate(() => {
        const all = [...document.querySelectorAll('#escena .layer-back > *')];
        const index = (selector: string) => all.findIndex((el) => el.matches(selector) || el.querySelector(selector) !== null);
        return { water: index('.water-host'), moon: index('.moon'), clouds: index('.fx-clouds') };
      });
      expect(order.moon).toBeGreaterThan(order.water);
      expect(order.moon).toBeLessThan(order.clouds);
    });

    test('a waxing quarter is lit on the left and a waning one on the right, with nothing over the disc', async ({ page }) => {
      await openHero(page, sceneQuery(page, '?hora=noche&clima=despejado&luna=0.25'));
      await page.addStyleTag({ content: HIDE_OVERLAYS });
      await expectDiscClear(page, 'the waxing quarter');
      await expect.poll(() => leftOverRight(page), { timeout: 15_000 }).toBeGreaterThan(1.5);
      await openHero(page, sceneQuery(page, '?hora=noche&clima=despejado&luna=0.75'));
      await page.addStyleTag({ content: HIDE_OVERLAYS });
      await expectDiscClear(page, 'the waning quarter');
      await expect.poll(() => leftOverRight(page), { timeout: 15_000 }).toBeLessThan(1 / 1.5);
    });

    test('each streak runs down the right half of the sky toward the horizon, inside the screen, clear of the copy, the full moon and the HUD', async ({ page }) => {
      await openHero(page, sceneQuery(page, '?hora=noche&clima=despejado&luna=llena'));
      await expect(page.locator('#escena .moon-disc')).toBeVisible();
      const { lines, controls, art, hud } = await frame(page);
      expect(art && hud).toBeTruthy();
      if (!art || !hud) return;
      const moon = await discBox(page);
      const horizon = art.top + (art.bottom - art.top) * 0.42;
      const faded = art.top + (art.bottom - art.top) * 0.16;
      await expect(streaks(page)).toHaveCount(2);
      for (let index = 0; index < 2; index++) {
        const path: { x: number; y: number }[] = [];
        for (const at of [0.05, 0.25, 0.5, 0.75, 0.95]) {
          const box = await holdAt(page, index, at);
          const name = `streak ${index} at ${at}`;
          expect(box, name).not.toBeNull();
          if (!box) continue;
          console.log(`${size.width} ${name}: ${JSON.stringify(box)}`);
          expect(box.opacity, `${name} is lit`).toBeGreaterThan(0);
          expect(box.left, `${name}: right half`).toBeGreaterThanOrEqual(size.width / 2);
          expect(box.right, `${name}: inside the screen`).toBeLessThanOrEqual(size.width);
          expect(box.top, `${name}: below the faded band`).toBeGreaterThanOrEqual(faded);
          expect(box.bottom, `${name}: above the horizon`).toBeLessThan(horizon);
          expect(overlaps(box, moon), `${name}: clear of the moon`).toBe(false);
          expect(overlaps(box, hud), `${name}: clear of the HUD`).toBe(false);
          for (const line of [...lines, ...controls]) expect(overlaps(box, line), `${name} ${JSON.stringify(box)}: clear of the copy ${JSON.stringify(line)}`).toBe(false);
          path.push({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 });
        }
        const start = path[0];
        const end = path.at(-1);
        if (!start || !end) continue;
        expect(end.y - start.y, `streak ${index} goes down`).toBeGreaterThan(10);
        expect(Math.abs(end.x - start.x), `streak ${index} is a diagonal`).toBeGreaterThan(10);
      }
    });
  });
}
