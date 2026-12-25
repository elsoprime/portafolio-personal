import { expect, test } from '@playwright/test';
import { hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

// D19: the desktop HUD is a compact centred panel; the launches on the water (stage lanchas-realistas) stay clear of it.

const SIZES = [
  { width: 1440, height: 810 },
  { width: 1280, height: 720 },
] as const;

test.describe('desktop HUD panel', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 901, 'the phone bar is unchanged');

  for (const size of SIZES) {
    test(`at ${size.width}x${size.height} night the HUD is centred, inside the viewport and clear of the launches`, async ({ page }) => {
      await page.setViewportSize(size);
      await openHero(page, '?hora=noche&clima=despejado');
      await expect(page.locator('#escena .lancha[data-boat="velero"]')).toBeVisible();
      // The bar fades up on load: measure it once it has settled.
      await expect.poll(() => hud(page).evaluate((node) => node.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
      const panel = await hud(page).boundingBox();
      expect(panel).not.toBeNull();
      if (!panel) return;
      expect(panel.x).toBeGreaterThanOrEqual(0);
      expect(panel.y).toBeGreaterThanOrEqual(0);
      expect(panel.x + panel.width).toBeLessThanOrEqual(size.width);
      expect(panel.y + panel.height).toBeLessThanOrEqual(size.height);
      expect(Math.abs(panel.x + panel.width / 2 - size.width / 2)).toBeLessThan(2);
      expect(panel.width).toBeLessThanOrEqual(700);
      // The hull of each boat shown (its last <i>: the picture, without the reflection) stays clear of the panel; the yellow launch and ANCUD hide where they would be cut.
      for (const name of ['velero', 'lancha-amarilla', 'lancha-ancud']) {
        const hull = page.locator(`#escena .lancha[data-boat="${name}"] > i:last-child`);
        if (name !== 'velero' && !(await hull.isVisible())) continue;
        const box = await hull.boundingBox();
        expect(box, name).not.toBeNull();
        if (!box) continue;
        const apart = panel.x + panel.width <= box.x || box.x + box.width <= panel.x || panel.y + panel.height <= box.y || box.y + box.height <= panel.y;
        expect(apart, `${name} ${JSON.stringify(box)} vs HUD ${JSON.stringify(panel)}`).toBe(true);
      }
      expect(panel.height).toBeLessThanOrEqual(96);
      // Same content as before, all reachable.
      const bar = hud(page);
      await expect(bar.getByRole('slider', { name: 'Hora de la escena' })).toBeVisible();
      await expect(bar.getByRole('button', { name: /Hora real/ })).toBeVisible();
      await expect(bar.getByRole('combobox', { name: /Clima de la escena/ })).toBeVisible();
      await expect(bar.getByRole('button', { name: 'Pausar' })).toBeVisible();
      // The credits and the Open-Meteo attribution live in the site footer on desktop.
      await expect(bar.locator('.weather-note:visible')).toHaveCount(0);
      await expect(page.locator('footer')).toContainText('Ilustración generada con IA y editada por Esteban Leonardo');
    });
  }
});
