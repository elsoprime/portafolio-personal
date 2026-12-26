import { expect, test, type Page } from '@playwright/test';
import { hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

// The desktop arc clock (stage hud-reloj-arco, T2; replaces the compact panel of D19): folded it is the medallion, bottom centre, clear of the
// house signs and the boats; open, the plate is --hud-w wide (960 px, S7), clamped to the viewport and centred, with all its controls.

const SIZES = [
  { width: 1440, height: 810 },
  { width: 1280, height: 720 },
] as const;

type Box = { x: number; y: number; width: number; height: number };
const apart = (a: Box, b: Box): boolean => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;

/** Nothing of `node` is still moving (the unfold, the fold, the load-in). */
const settled = (page: Page, selector: string) =>
  expect.poll(() => page.locator(selector).evaluate((node) => node.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running').length)).toBe(0);

test.describe('desktop arc clock', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 901, 'desktop; the phone layout is in hud-reloj.spec.ts');

  for (const size of SIZES) {
    test(`at ${size.width}x${size.height} night the folded medallion is centred and clear of the house signs and the boats`, async ({ page }) => {
      await page.setViewportSize(size);
      await openHero(page, '?hora=noche&clima=despejado&hud=plegado');
      await expect(page.locator('#escena .lancha[data-boat="velero"]')).toBeVisible();
      const medallion = page.locator('.hud-medallon');
      await expect(medallion).toBeVisible();
      await settled(page, '.hud');
      const box = await medallion.boundingBox();
      expect(box).not.toBeNull();
      if (!box) return;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height);
      expect(Math.abs(box.x + box.width / 2 - size.width / 2)).toBeLessThan(2);
      // The group is the medallion while folded: what a measure of `.hud` sees is what is drawn.
      const group = await hud(page).boundingBox();
      expect(group && Math.abs(group.width - box.width) < 1 && Math.abs(group.height - box.height) < 1).toBe(true);
      for (const sign of await page.locator('#hero .house-tag').all()) {
        const tag = await sign.boundingBox();
        expect(tag).not.toBeNull();
        if (tag) expect(apart(box, tag), `sign ${JSON.stringify(tag)} vs medallion ${JSON.stringify(box)}`).toBe(true);
      }
      // The hull of each boat shown (its last <i>: the picture, without the reflection); the yellow launch and ANCUD hide where they would be cut.
      for (const name of ['velero', 'lancha-amarilla', 'lancha-ancud']) {
        const hull = page.locator(`#escena .lancha[data-boat="${name}"] > i:last-child`);
        if (name !== 'velero' && !(await hull.isVisible())) continue;
        const boat = await hull.boundingBox();
        expect(boat, name).not.toBeNull();
        if (boat) expect(apart(box, boat), `${name} ${JSON.stringify(boat)} vs medallion ${JSON.stringify(box)}`).toBe(true);
      }
      await expect(page.locator('#hud-panel')).toBeHidden();
    });

    test(`at ${size.width}x${size.height} the open clock is --hud-w wide, centred, inside the viewport, with all its controls`, async ({ page }) => {
      await page.setViewportSize(size);
      await openHero(page, '?hora=noche&clima=despejado');
      await settled(page, '.hud');
      const panel = await page.locator('#hud-panel').boundingBox();
      expect(panel).not.toBeNull();
      if (!panel) return;
      expect(Math.abs(panel.width - Math.min(960, size.width - 32))).toBeLessThan(1);
      expect(Math.abs(panel.x + panel.width / 2 - size.width / 2)).toBeLessThan(2);
      expect(panel.x).toBeGreaterThanOrEqual(0);
      expect(panel.y).toBeGreaterThanOrEqual(0);
      expect(panel.x + panel.width).toBeLessThanOrEqual(size.width);
      expect(panel.y + panel.height).toBeLessThanOrEqual(size.height);
      // Its height is the plate's (1236 × 473).
      expect(Math.abs(panel.height - (panel.width * 473) / 1236)).toBeLessThan(2);
      const bar = hud(page);
      await expect(bar.getByRole('slider', { name: 'Hora de la escena' })).toBeAttached();
      await expect(bar.getByRole('button', { name: 'Tiempo real' })).toBeVisible();
      await expect(bar.getByRole('button', { name: 'Modo explorador' })).toBeVisible();
      await expect(bar.getByRole('radiogroup', { name: 'Clima de la escena' })).toBeVisible();
      await expect(bar.getByRole('button', { name: 'Pausar' })).toBeVisible();
      await expect(bar.getByRole('button', { name: /^Plegar/ })).toBeVisible();
      await expect(page.locator('footer')).toContainText('Ilustración generada con IA y editada por Esteban Leonardo');
    });
  }

  test('one variable sets the open width (S7), and the viewport clamps it', async ({ page }) => {
    await openHero(page);
    await settled(page, '.hud');
    await hud(page).evaluate((node) => (node as HTMLElement).style.setProperty('--hud-w', '800px'));
    await expect.poll(async () => Math.round((await page.locator('#hud-panel').boundingBox())?.width ?? 0)).toBe(800);
    await page.setViewportSize({ width: 960, height: 800 });
    await expect.poll(async () => Math.round((await page.locator('#hud-panel').boundingBox())?.width ?? 0)).toBe(800);
    await hud(page).evaluate((node) => (node as HTMLElement).style.setProperty('--hud-w', '2000px'));
    await expect.poll(async () => Math.round((await page.locator('#hud-panel').boundingBox())?.width ?? 0)).toBe(960 - 32);
  });

  test('open in Tiempo real the right glass shows the visitor time and the Open-Meteo credit', async ({ page }) => {
    await openHero(page);
    const bar = hud(page);
    await expect(bar.locator('.hud-tuhora')).toContainText('Tu hora');
    await expect(bar.locator('.hud-tu-reloj')).toHaveText(/^([01]\d|2[0-3]):[0-5]\d$/);
    await expect(bar.locator('.hud-tuhora .weather-note')).toBeVisible();
    await expect(bar.locator('.hud-tuhora .weather-note')).toHaveText(/^(Clima en vivo: Open-Meteo \(CC BY 4\.0\)|Clima en vivo no disponible por ahora\.)$/);
  });
});
