import { expect, test, type Page } from '@playwright/test';
import { HERO_V2_ASSETS, HERO_V2_SCENE_ASSETS, type HeroV2Scene } from '../src/lib/hero-v2-assets';
import { hud } from './hero-helpers';
/** Scene and sky files under /hero/v2/; the PR 03 railings (/hero/v2/barandas/) and the PR 05 night layer (/hero/v2/noche/) are not scene files and have their own budgets (hero-v2-barandas C10, hero-v2-noche C9). */
const SCENE_FILE = /^\/hero\/v2\/(?!barandas\/|noche\/)/;

// Cielo Vivo V2, PR 02 (odd/tasks/cielo-vivo-v2-pr02-paisajes.md, C7 and C9): the new desktop hero picks one of six scenes by phase x coverage, moved by
// `?hora=` and `?clima=`, requests only the active scene's files, crossfades for a second between only the outgoing and the incoming scene, and keeps the PR 01 framing.
//
// Scenes whose HD master the assets script has not derived yet (the manifest lists six scenes, HERO_V2_SCENE_ASSETS only the processed ones) cannot show their own
// pictures: the tests that need those files are skipped for them and run by themselves once `node scripts/hero-v2-assets.mjs` has derived the scene.

const COMBINATIONS = [
  { hora: 'dia', clima: 'despejado', scene: 'dia-parcial' },
  { hora: 'dia', clima: 'nublado', scene: 'dia-cubierto' },
  { hora: 'atardecer', clima: 'despejado', scene: 'atardecer-parcial' },
  { hora: 'atardecer', clima: 'nublado', scene: 'atardecer-cubierto' },
  { hora: 'noche', clima: 'despejado', scene: 'noche-parcial' },
  { hora: 'noche', clima: 'nublado', scene: 'noche-cubierto' },
] as const satisfies readonly { hora: string; clima: string; scene: HeroV2Scene }[];

const derived = (scene: HeroV2Scene): boolean => scene in HERO_V2_SCENE_ASSETS;
/** `/hero/v2/<scene>-<width>.<hash>.webp` or `<scene>-cielo-<width>…` -> the scene the file belongs to. */
const sceneOfRequest = (url: string): string | undefined => /\/hero\/v2\/(.+?)-(?:cielo-)?\d+\.[0-9a-f]{8}\.webp$/.exec(new URL(url).pathname)?.[1];

const layers = (page: Page) => page.locator('#hero .hero-v2-scene');

/** Opens `?hero=v2` with the scene forced by `?hora=` and `?clima=`, and waits until that scene's picture is on screen. */
async function openScene(page: Page, size: readonly [number, number], hora: string, clima: string, scene: HeroV2Scene): Promise<void> {
  await page.setViewportSize({ width: size[0], height: size[1] });
  await page.goto(`/?hero=v2&hora=${hora}&clima=${clima}&hud=abierto`);
  await expect(page.locator('html')).toHaveAttribute('data-hero-tone', /.+/);
  await expect(layers(page)).toHaveAttribute('data-scene', scene, { timeout: 30_000 });
  await expect.poll(() => page.locator('.hero-v2-master').evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0), { timeout: 30_000 }).toBe(true);
}

const imageFiles = (page: Page) =>
  page.evaluate(() => {
    const file = (selector: string): string => new URL(document.querySelector<HTMLImageElement>(selector)?.currentSrc ?? 'http://none/').pathname.split('/').pop() ?? '';
    return { master: file('.hero-v2-master'), sky: file('.hero-v2-sky') };
  });

test.describe('hero v2 scenes on desktop', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 901, 'desktop only (the new hero does not exist on a phone)');

  for (const { hora, clima, scene } of COMBINATIONS) {
    test(`?hora=${hora}&clima=${clima} shows the ${scene} scene, alone (C7)`, async ({ page }) => {
      await openScene(page, [1920, 1080], hora, clima, scene);
      await expect(layers(page)).toHaveCount(1);
      await expect(page.locator('.hero-v2-master')).toHaveCount(1);
      await expect(page.locator('.hero-v2-sky')).toHaveCount(1);
    });

    test(`${scene}: shows its own files and requests only them, no preload of the other scenes (C7, S3)`, async ({ page }) => {
      test.skip(!derived(scene), `${scene} is not derived yet: run node scripts/hero-v2-assets.mjs ${scene} and this test runs`);
      const requested: string[] = [];
      page.on('request', (request) => {
        if (SCENE_FILE.test(new URL(request.url()).pathname)) requested.push(request.url());
      });
      await openScene(page, [1920, 1080], hora, clima, scene);
      await expect.poll(() => page.locator('.hero-v2-sky').evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0)).toBe(true);
      // The picture shown, and the extension above it, are this scene's files; at 1920 x 1080 and DPR 1 that is the 1920 width of each, and nothing else was asked for.
      const entry = HERO_V2_SCENE_ASSETS[scene as keyof typeof HERO_V2_SCENE_ASSETS];
      expect(await imageFiles(page)).toEqual({ master: entry.files[1920], sky: entry.skyFiles[1920] });
      await page.waitForTimeout(1000);
      expect(new Set(requested.map(sceneOfRequest))).toEqual(new Set([scene]));
      expect(requested.map((url) => new URL(url).pathname.split('/').pop()).sort()).toEqual([entry.files[1920], entry.skyFiles[1920]].sort());
    });
  }

  test('a change of scene fades between only the outgoing and the incoming scene: two scenes at most, the outgoing leaves, and nothing else is requested (D2, C7)', async ({ page }) => {
    const requested: string[] = [];
    page.on('request', (request) => {
      if (SCENE_FILE.test(new URL(request.url()).pathname)) requested.push(request.url());
    });
    await openScene(page, [1920, 1080], 'dia', 'despejado', 'dia-parcial');
    // Watch the DOM from before the change: the most scenes at once, how long two coexisted, and the animation of the incoming one.
    await page.evaluate(() => {
      const watch = window as Window & { __heroV2?: { max: number; since: number | null; coexisted: number; animated: boolean } };
      const state = { max: 1, since: null as number | null, coexisted: 0, animated: false };
      watch.__heroV2 = state;
      const check = (): void => {
        const scenes = [...document.querySelectorAll('#hero .hero-v2-scene')];
        state.max = Math.max(state.max, scenes.length);
        if (scenes.length > 1 && state.since === null) state.since = performance.now();
        if (scenes.length === 1 && state.since !== null) {
          state.coexisted = performance.now() - state.since;
          state.since = null;
        }
        if (scenes.some((scene) => getComputedStyle(scene).animationName === 'hero-v2-in')) state.animated = true;
      };
      new MutationObserver(check).observe(document.querySelector('#hero .hero-v2') ?? document.body, { childList: true, subtree: true, attributes: true });
    });
    await hud(page).getByRole('radiogroup', { name: 'Clima de la escena' }).getByRole('radio', { name: /^Nublado/ }).click();
    await expect(page.locator('#hero .hero-v2-scene[data-scene="dia-cubierto"]')).toBeAttached({ timeout: 30_000 });
    await expect(layers(page)).toHaveCount(1, { timeout: 10_000 });
    await expect(layers(page)).toHaveAttribute('data-scene', 'dia-cubierto');
    const result = await page.evaluate(() => (window as Window & { __heroV2?: { max: number; coexisted: number; animated: boolean } }).__heroV2);
    expect(result?.max).toBe(2);
    expect(result?.animated).toBe(true);
    // The fade lasts a second after the incoming picture has loaded.
    expect(result?.coexisted ?? 0).toBeGreaterThanOrEqual(900);
    // Only the two scenes involved ever asked for a file (the incoming one only after the change: nothing of it was requested before).
    for (const scene of new Set(requested.map(sceneOfRequest))) expect(['dia-parcial', 'dia-cubierto']).toContain(scene);
    if (derived('dia-cubierto')) expect(new Set(requested.map(sceneOfRequest))).toEqual(new Set(['dia-parcial', 'dia-cubierto']));
  });

  test('with prefers-reduced-motion the scene swaps directly, with no animation (D2)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openScene(page, [1920, 1080], 'dia', 'despejado', 'dia-parcial');
    await page.evaluate(() => {
      const watch = window as Window & { __heroV2Animated?: boolean };
      watch.__heroV2Animated = false;
      new MutationObserver(() => {
        if ([...document.querySelectorAll('#hero .hero-v2-scene')].some((scene) => getComputedStyle(scene).animationName !== 'none')) watch.__heroV2Animated = true;
      }).observe(document.querySelector('#hero .hero-v2') ?? document.body, { childList: true, subtree: true, attributes: true });
    });
    await hud(page).getByRole('radiogroup', { name: 'Clima de la escena' }).getByRole('radio', { name: /^Nublado/ }).click();
    await expect(page.locator('#hero .hero-v2-scene[data-scene="dia-cubierto"]')).toBeAttached({ timeout: 30_000 });
    await expect(layers(page)).toHaveCount(1, { timeout: 10_000 });
    await expect(layers(page)).toHaveAttribute('data-scene', 'dia-cubierto');
    expect(await page.evaluate(() => (window as Window & { __heroV2Animated?: boolean }).__heroV2Animated)).toBe(false);
  });

  for (const [name, size] of [['16:9', [1920, 1080]], ['16:10', [1920, 1200]], ['4:3', [1600, 1200]], ['21:9', [2560, 1080]]] as const) {
    for (const { hora, clima, scene } of COMBINATIONS) {
      test(`${scene} at ${name}: the extension meets the master with no gap and the frame is the PR 01 one (C9)`, async ({ page }) => {
        test.skip(!derived(scene), `${scene} is not derived yet: run node scripts/hero-v2-assets.mjs ${scene} and this test runs`);
        await openScene(page, size, hora, clima, scene);
        await expect.poll(() => page.locator('.hero-v2-sky').evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0), { timeout: 30_000 }).toBe(true);
        const box = async (selector: string) => {
          const rect = await page.locator(selector).boundingBox();
          expect(rect, selector).not.toBeNull();
          return rect ?? { x: 0, y: 0, width: 0, height: 0 };
        };
        const hero = await box('#hero');
        const master = await box('.hero-v2-master');
        const sky = await box('.hero-v2-sky');
        const scale = hero.width / HERO_V2_ASSETS.width;
        // Full width, resting on the bottom edge, the extension right above the master (same scale and width): no gap, no overlap, no seam.
        expect(Math.abs(master.width - hero.width)).toBeLessThan(1);
        expect(Math.abs(master.y + master.height - (hero.y + hero.height))).toBeLessThan(1);
        expect(Math.abs(sky.width - hero.width)).toBeLessThan(1);
        expect(Math.abs(sky.height - HERO_V2_ASSETS.sky.height * scale)).toBeLessThan(1);
        expect(Math.abs(sky.y + sky.height - master.y)).toBeLessThan(1);
        // Taller than 16:9: the extension reaches the top of the hero; wider: the master is cropped on top only, never below the sky limit.
        if (master.y > hero.y) expect(sky.y).toBeLessThanOrEqual(hero.y + 0.5);
        else expect(master.y + HERO_V2_ASSETS.skyLimit * scale).toBeGreaterThanOrEqual(hero.y);
      });
    }
  }
});
