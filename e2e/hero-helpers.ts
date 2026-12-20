import { expect, test, type Locator, type Page } from '@playwright/test';

// Shared by the hero UI specs. The scene is WebGL: tests that need it skip (with the reason) when the
// browser has none; the no-WebGL fallback is covered in scene-no-webgl.spec.ts.

export async function sceneState(page: Page): Promise<'ready' | 'fallback'> {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.scene ?? ''), { timeout: 60_000, message: 'html[data-scene] must reach "ready" or "fallback"' })
    .toMatch(/^(ready|fallback)$/);
  const scene = await page.evaluate(() => document.documentElement.dataset.scene);
  return scene === 'fallback' ? 'fallback' : 'ready';
}

export async function openReadyHero(page: Page, query = ''): Promise<void> {
  await page.goto(`/${query}`);
  test.skip((await sceneState(page)) !== 'ready', 'no WebGL here: the labels and the scene controls need the scene');
  await expect(page.locator('.labels .house-tag').first()).toBeVisible();
}

export async function settledX(page: Page, tag: Locator): Promise<number> {
  let last = Number.NaN;
  await expect
    .poll(async () => {
      const now = (await tag.boundingBox())?.x ?? Number.NaN;
      const still = Math.abs(now - last) < 0.2;
      last = now;
      return still;
    }, { timeout: 15_000, intervals: [400] })
    .toBe(true);
  return last;
}


export const hud = (page: Page) => page.getByRole('group', { name: 'Controles de la escena' });
