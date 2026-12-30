import { expect, test, type Page } from '@playwright/test';
import { HERO_V2_ASSETS } from '../src/lib/hero-v2-assets';
import { heroV2Layout } from '../src/lib/hero-v2-layout';
import { hud, openHero } from './hero-helpers';

// Cielo Vivo V2, PR 01 (odd/tasks/cielo-vivo-v2-pr01-proyeccion.md): the new desktop hero shows the master with one transform, `?hero=v2`, dev only.

type Box = { x: number; y: number; width: number; height: number };
const SIZES = [[1920, 950], [1440, 900], [2560, 1080], [3440, 1440], [1024, 768], [1280, 1024]] as const;
const A = HERO_V2_ASSETS;

const rect = async (page: Page, selector: string): Promise<Box> => {
  const box = await page.locator(selector).boundingBox();
  expect(box, selector).not.toBeNull();
  return box ?? { x: 0, y: 0, width: 0, height: 0 };
};

/** The new hero, hydrated: the HUD has set the tone and the override has switched the picture on (it needs the dev override's dynamic import). */
async function openV2(page: Page, size: readonly [number, number], query = ''): Promise<void> {
  await page.setViewportSize({ width: size[0], height: size[1] });
  await page.goto(`/?hero=v2${query}`);
  await expect(page.locator('html')).toHaveAttribute('data-hero-tone', /.+/);
  await expect(page.locator('#hero .hero-v2')).toBeAttached({ timeout: 30_000 });
  for (const selector of ['.hero-v2-master', '.hero-v2-sky']) {
    await expect.poll(() => page.locator(selector).evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0), { timeout: 30_000 }).toBe(true);
  }
}

const near = (actual: Box | { x: number; y: number }, expected: { x: number; y: number }) => {
  expect(Math.abs(actual.x - expected.x), 'x').toBeLessThan(1);
  expect(Math.abs(actual.y - expected.y), 'y').toBeLessThan(1);
};

test.describe('hero v2 on desktop', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 901, 'desktop; the phone check is below');

  for (const size of SIZES) {
    test(`at ${size[0]}x${size[1]} one transform places the picture, the boxes and the anchors, and everything fits (C3-C5)`, async ({ page }) => {
      await openV2(page, size);
      const hero = await rect(page, '#hero');
      const layout = heroV2Layout(hero.width, hero.height);
      const at = (px: number, py: number) => ({ x: hero.x + layout.point(px, py).x, y: hero.y + layout.point(px, py).y });
      const inView = (point: { x: number; y: number }) => {
        expect(point.x).toBeGreaterThanOrEqual(0);
        expect(point.x).toBeLessThanOrEqual(size[0]);
        expect(point.y).toBeGreaterThanOrEqual(0);
        expect(point.y).toBeLessThanOrEqual(size[1]);
      };

      // C3: full width, resting on the bottom edge, less than 1 px from the formula.
      const image = await rect(page, '.hero-v2-master');
      near(image, at(0, 0));
      expect(Math.abs(image.width - hero.width)).toBeLessThan(1);
      expect(Math.abs(image.y + image.height - (hero.y + hero.height))).toBeLessThan(1);
      expect(Math.abs(image.height - A.height * layout.scale)).toBeLessThan(1);
      for (const [i, house] of A.houses.entries()) {
        const box = await rect(page, `[data-house-box="${i}"]`);
        near(box, at(house.x, house.y));
        expect(Math.abs(box.width - house.width * layout.scale)).toBeLessThan(1);
        expect(Math.abs(box.height - house.height * layout.scale)).toBeLessThan(1);
        // C5: inside the view, and big enough to hit.
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        inView(box);
        inView({ x: box.x + box.width, y: box.y + box.height });
      }
      for (const anchor of A.anchors) {
        const point = await rect(page, `[data-anchor="${anchor.name}"]`);
        near(point, at(anchor.x, anchor.y));
        inView(point);
      }
      inView(at(A.summit.x, A.summit.y));
      for (const community of [A.communities.left, A.communities.right]) {
        inView(at(community.x0, community.y0));
        inView(at(community.x1, community.y1));
      }

      // C4: the sky limit and all that lies below it is in view; up to 16:9 the master is whole and the band above it is the lab's sky
      // continuation (L5), same scale and width, touching the master with no gap: never a flat colour where it can reach.
      expect(layout.point(0, A.skyLimit).y).toBeGreaterThanOrEqual(0);
      const sky = await rect(page, '.hero-v2-sky');
      expect(Math.abs(sky.width - hero.width)).toBeLessThan(1);
      expect(Math.abs(sky.height - A.sky.height * layout.scale)).toBeLessThan(1);
      expect(Math.abs(sky.y + sky.height - image.y)).toBeLessThan(1);
      if (layout.top > 0) {
        expect(layout.skyBand).toBeGreaterThan(0);
        expect(sky.y).toBeLessThanOrEqual(hero.y + 0.5);
      }
    });
  }

  for (const size of [[1440, 900], [1920, 950]] as const) {
    for (const state of ['abierto', 'plegado'] as const) {
      test(`the HUD is the same size and place with and without ?hero=v2 at ${size[0]}x${size[1]}, ${state} (C6)`, async ({ page }) => {
        const measure = async (): Promise<Record<string, Box>> => {
          await expect.poll(() => page.locator('.hud').evaluate((node) => node.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length)).toBe(0);
          return { group: await rect(page, '.hud'), medallion: await rect(page, '.hud-medallon'), ...(state === 'abierto' ? { plate: await rect(page, '.hud-plate') } : {}) };
        };
        await page.setViewportSize({ width: size[0], height: size[1] });
        await openHero(page, `?hud=${state}`);
        await expect(hud(page)).toHaveAttribute('data-estado', state === 'abierto' ? 'expandido' : 'plegado');
        const current = await measure();
        await openV2(page, size, state === 'abierto' ? '&hud=abierto' : '');
        await expect(hud(page)).toHaveAttribute('data-estado', state === 'abierto' ? 'expandido' : 'plegado', { timeout: 30_000 });
        const v2 = await measure();
        for (const [name, box] of Object.entries(current)) {
          const other = v2[name];
          expect(other, name).toBeDefined();
          if (!other) continue;
          for (const key of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(other[key] - box[key]), `${name}.${key}`).toBeLessThan(1);
        }
      });
    }
  }
});

test.describe('hero v2 on a phone', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) > 900, 'phone only');

  test('?hero=v2 changes nothing: the same DOM and no new hero (C2)', async ({ page }) => {
    // Both loads at the same instant: the HUD notch turns with the real clock, so two loads a few seconds apart differ by a tenth of a degree.
    await page.clock.setFixedTime(new Date('2026-12-15T15:00:00Z'));
    const open = async (query: string): Promise<string> => {
      await page.goto(`/?${query}hora=dia&clima=despejado&hud=plegado`);
      await expect(page.locator('html')).toHaveAttribute('data-hero-tone', /.+/);
      await expect(hud(page)).toHaveAttribute('data-scene-mode', 'manual', { timeout: 30_000 });
      await expect(page.locator('#hero .hotspot')).toHaveCount(4);
      await expect(page.locator('.hero-v2')).toHaveCount(0);
      // The water decides its state by itself after measuring the frame rate: compare both loads once it settled.
      await expect(page.locator('.water-host')).toHaveAttribute('data-state', /^(on|fallback|unsupported)$/, { timeout: 90_000 });
      // Without what moves by itself: the swans' pose, and the clock of the visitor's own minute.
      const html = await page.locator('#hero').evaluate((node) => node.outerHTML);
      return html.replace(/ data-(?:pose|clock|visitor)="[^"]*"/g, '');
    };
    const plain = await open('');
    expect(await open('hero=v2&')).toBe(plain);
  });
});
