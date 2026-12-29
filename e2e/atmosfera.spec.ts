import { expect, test } from '@playwright/test';
import { openHero } from './hero-helpers';

// The atmosphere of the bands (bandas-secciones T4a, S17): one single visual hour for the whole page (owner's L9), and every band
// carries it in data-fase / data-estado (the dominant state its still shows). The values are the owner's matrix (encargo §15),
// pinned to the lab formulas by the unit tests of src/lib/atmosfera.ts.

/** The level of the canvas (referencia.html `phase`): 0 = day, 1 = atardecer, 2 = night; dawn reuses the dusk ramp inverted. */
const FASE = {
  '06:30': '1.500',
  '07:00': '1.000',
  '12:00': '0.000',
  '16:00': '0.000',
  '18:00': '0.741',
  '19:00': '1.000',
  '20:00': '1.352',
  '20:30': '1.648',
  '21:30': '2.000',
  '22:00': '2.000',
} as const;

const ESTADO = {
  '06:30': 'noche',
  '07:00': 'atardecer',
  '12:00': 'dia',
  '16:00': 'dia',
  '18:00': 'atardecer',
  '19:00': 'atardecer',
  '20:00': 'atardecer',
  '20:30': 'noche',
  '21:30': 'noche',
  '22:00': 'noche',
} as const;

const BANDAS = ['banda1', 'banda2', 'faro'] as const;

test.describe('the single atmosphere of the page', () => {
  for (const hora of Object.keys(FASE)) {
    test(`at ${hora} the three bands carry the level and the dominant state of the hour`, async ({ page }) => {
      await openHero(page, `?hora=${hora}&clima=despejado`);
      for (const id of BANDAS) {
        const banda = page.locator(`[data-banda="${id}"]`);
        await expect(banda).toHaveAttribute('data-fase', FASE[hora as keyof typeof FASE]);
        await expect(banda).toHaveAttribute('data-estado', ESTADO[hora as keyof typeof ESTADO]);
        await expect(banda).toHaveAttribute('aria-hidden', 'true');
        // The still of the dominant state is the one shown; the other two wait hidden (and unloaded).
        await expect(banda.locator(`.banda-still-${ESTADO[hora as keyof typeof ESTADO]} img`)).toBeAttached();
        for (const est of ['dia', 'atardecer', 'noche'] as const) {
          if (est !== ESTADO[hora as keyof typeof ESTADO]) await expect(banda.locator(`.banda-still-${est}`)).toBeHidden();
        }
      }
    });
  }

  test('with reduced motion an hour change lands at once, without a travel', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, '?hora=12:00&clima=despejado');
    await expect(page.locator('[data-banda="banda1"]')).toHaveAttribute('data-fase', '0.000');
    // The same check as the explorer drag: the target lands whole on the next publish (no tween values in between).
    await expect(page.locator('[data-banda="banda2"]')).toHaveAttribute('data-fase', '0.000');
    await expect(page.locator('[data-banda="faro"]')).toHaveAttribute('data-estado', 'dia');
  });
});
