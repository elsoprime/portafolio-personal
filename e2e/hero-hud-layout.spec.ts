import { expect, test } from '@playwright/test';
import { hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

// D19: the desktop HUD is a compact centred panel.

const SIZES = [
  { width: 1440, height: 810 },
  { width: 1280, height: 720 },
] as const;

test.describe('desktop HUD panel', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 901, 'the phone bar is unchanged');

  for (const size of SIZES) {
    test(`at ${size.width}x${size.height} night the HUD is centred and inside the viewport`, async ({ page }) => {
      await page.setViewportSize(size);
      await openHero(page, '?hora=noche&clima=despejado');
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
