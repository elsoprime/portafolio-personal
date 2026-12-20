import { expect, test, type Page } from '@playwright/test';

// The hero scene is WebGL. Headless browsers may or may not have it, so every test accepts
// `ready` (canvas drawn) or `fallback` (CSS poster) and fails instead of hanging when neither comes.
test.setTimeout(120_000);

declare global {
  interface Window {
    __frames: number;
  }
}

async function settledScene(page: Page): Promise<'ready' | 'fallback'> {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.scene ?? ''), {
      timeout: 60_000,
      message: 'html[data-scene] must reach "ready" or "fallback"',
    })
    .toMatch(/^(ready|fallback)$/);
  const scene = await page.evaluate(() => document.documentElement.dataset.scene);
  if (scene !== 'ready' && scene !== 'fallback') throw new Error(`unexpected data-scene "${String(scene)}"`);
  return scene;
}

async function expectSceneVisible(page: Page, scene: 'ready' | 'fallback'): Promise<void> {
  if (scene === 'ready') {
    const box = await page.locator('#escena canvas').boundingBox();
    expect(box?.width).toBeGreaterThan(100);
    expect(box?.height).toBeGreaterThan(100);
  } else {
    await expect(page.locator('#escena .fallback .ph')).toHaveCount(4);
  }
}

test.describe('hero scene', () => {
  test('keeps the hero text visible and reaches ready or fallback', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Esteban Leonardo');
    const scene = await settledScene(page);
    await expectSceneVisible(page, scene);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('.hero .headline')).toBeVisible();
    await expect(page.locator('#escena canvas, #escena .fallback')).toHaveCount(1);
  });

  test('with reduced motion it still renders and holds a still frame', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?hora=atardecer&clima=nublado');
    const scene = await settledScene(page);
    await expectSceneVisible(page, scene);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const stage = page.locator('#escena');
    const first = await stage.screenshot();
    await page.waitForTimeout(1500);
    expect((await stage.screenshot()).equals(first)).toBe(true);
  });

  test('gives the same sky for the same time and weather, and a different one for another time', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?hora=dia&clima=despejado');
    const sceneDay = await settledScene(page);
    const day = await page.locator('#escena').screenshot();
    await page.goto('/?hora=noche&clima=despejado');
    const sceneNight = await settledScene(page);
    expect(sceneNight).toBe(sceneDay);
    const night = await page.locator('#escena').screenshot();
    expect(night.equals(day)).toBe(false);
  });

  test('stops the render loop while the hero is off-screen and resumes when it is back', async ({ page }) => {
    await page.addInitScript(() => {
      window.__frames = 0;
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => {
        window.__frames++;
        return raf(cb);
      };
    });
    await page.goto('/');
    const scene = await settledScene(page);
    test.skip(scene !== 'ready', 'no WebGL here: nothing renders');
    const frames = (): Promise<number> => page.evaluate(() => window.__frames);
    const advanced = async (ms: number): Promise<number> => {
      const before = await frames();
      await page.waitForTimeout(ms);
      return (await frames()) - before;
    };
    expect(await advanced(1500)).toBeGreaterThan(2);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(1500);
    expect(await advanced(1500)).toBeLessThanOrEqual(1);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    expect(await advanced(1500)).toBeGreaterThan(2);
  });

  for (const [hora, clima] of [
    ['dia', 'despejado'],
    ['atardecer', 'llovizna'],
    ['noche', 'despejado'],
    ['amanecer', 'niebla'],
  ] as const) {
    test(`captures the hero at ${hora} with ${clima}`, async ({ page }, testInfo) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(`/?hora=${hora}&clima=${clima}`);
      const scene = await settledScene(page);
      await expectSceneVisible(page, scene);
      await page.waitForTimeout(500);
      // test-results/ is git-ignored and cleared on the next run: copy the PNGs elsewhere to keep them.
      await page.locator('#hero').screenshot({ path: `test-results/hero-captures/${testInfo.project.name}-${hora}-${clima}-${scene}.png` });
    });
  }
});
