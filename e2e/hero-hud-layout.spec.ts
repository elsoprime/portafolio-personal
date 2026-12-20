import { expect, test } from '@playwright/test';
import { hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

// D19: the desktop HUD is a compact centred panel; the Trauco and Invunche islets in the corners stay fully visible.

const SIZES = [
  { width: 1440, height: 810 },
  { width: 1280, height: 720 },
] as const;

test.describe('desktop HUD panel', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 901, 'the phone bar is unchanged');

  for (const size of SIZES) {
    test(`at ${size.width}x${size.height} night the HUD is centred, inside the viewport and clear of both islets`, async ({ page }) => {
      await page.setViewportSize(size);
      await openHero(page, '?hora=noche&clima=despejado');
      await expect(page.locator('#escena .myth-cast')).toBeVisible();
      const panel = await hud(page).boundingBox();
      expect(panel).not.toBeNull();
      if (!panel) return;
      expect(panel.x).toBeGreaterThanOrEqual(0);
      expect(panel.y).toBeGreaterThanOrEqual(0);
      expect(panel.x + panel.width).toBeLessThanOrEqual(size.width);
      expect(panel.y + panel.height).toBeLessThanOrEqual(size.height);
      expect(Math.abs(panel.x + panel.width / 2 - size.width / 2)).toBeLessThan(2);
      expect(panel.width).toBeLessThanOrEqual(680);
      for (const name of ['trauco', 'invunche']) {
        const islet = await page.locator(`#escena .islet-${name}`).boundingBox();
        expect(islet, name).not.toBeNull();
        if (!islet) continue;
        const apart = panel.x + panel.width <= islet.x || islet.x + islet.width <= panel.x || panel.y + panel.height <= islet.y || islet.y + islet.height <= panel.y;
        expect(apart, `${name} islet ${JSON.stringify(islet)} vs HUD ${JSON.stringify(panel)}`).toBe(true);
      }
      // Same content as before, all reachable.
      const bar = hud(page);
      await expect(bar.getByRole('slider', { name: 'Hora de la escena' })).toBeVisible();
      await expect(bar.getByRole('button', { name: /Hora real/ })).toBeVisible();
      await expect(bar.getByRole('combobox', { name: /Clima de la escena/ })).toBeVisible();
      await expect(bar.getByRole('button', { name: 'Pausar' })).toBeVisible();
      await expect(bar).toContainText('Ilustración generada con IA y editada por Esteban Leonardo.');
    });
  }
});
