import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { hud, openReadyHero } from './hero-helpers';

test.setTimeout(120_000);

test.describe('HUD', () => {
  test('shows Ancud, its coordinates, the visitor time and the notes', async ({ page }) => {
    await page.goto('/');
    const bar = hud(page);
    await expect(bar.locator('.hud-clock')).toHaveText(/^([01]\d|2[0-3]):[0-5]\d$/);
    await expect(bar).toContainText('Ancud, Chiloé');
    await expect(bar).toContainText('41°52′S 73°49′W');
    await expect(bar.locator('.hud-visitor')).toHaveText(/^Tu hora \(.+\): ([01]\d|2[0-3]):[0-5]\d · .+/);
    await expect(bar).toContainText('Paisaje inspirado en Chiloé: palafitos de Castro, mar interior y cordillera.');
    // Live weather (Open-Meteo, credit in the note) or the honest "not available".
    await expect(bar.locator('.weather-note').first()).toHaveText(/^(Clima en vivo: Open-Meteo \(CC BY 4\.0\)|Clima en vivo no disponible por ahora\.)$/);
  });

  test('the time slider moves the scene time, names its phase and "Hora real" goes back to live', async ({ page }) => {
    await openReadyHero(page);
    const bar = hud(page);
    const slider = bar.getByRole('slider', { name: 'Hora de la escena' });
    await expect(bar).toHaveAttribute('data-scene-mode', 'live');
    // The live time may already be day or night: start from the other end so the first fill is a change.
    const liveValue = Number(await slider.inputValue());
    await slider.fill(liveValue === 100 ? '0' : '100');
    await expect(bar).toHaveAttribute('data-scene-mode', 'manual');
    await slider.fill('100');
    await expect(bar).toHaveAttribute('data-scene-time', '1.00');
    await expect(bar).toHaveAttribute('data-scene-phase', 'noche');
    await expect(slider).toHaveAttribute('aria-valuetext', 'Noche');
    await slider.fill('0');
    await expect(bar).toHaveAttribute('data-scene-phase', 'dia');
    await expect(slider).toHaveAttribute('aria-valuetext', 'Día');
    await slider.fill('50');
    await expect(slider).toHaveAttribute('aria-valuetext', /^(Amanecer|Atardecer)$/);
    const live = bar.getByRole('button', { name: /Hora real/ });
    await expect(live).toHaveAttribute('aria-pressed', 'false');
    await live.click();
    await expect(live).toHaveAttribute('aria-pressed', 'true');
    await expect(bar).toHaveAttribute('data-scene-mode', 'live');
  });

  test('the slider changes what the scene looks like, and the hero text keeps its contrast', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openReadyHero(page);
    const slider = hud(page).getByRole('slider', { name: 'Hora de la escena' });
    const title = page.getByRole('heading', { level: 1 });
    const luminance = async (): Promise<number> =>
      title.evaluate((el) => {
        const [r = 0, g = 0, b = 0] = getComputedStyle(el).color.match(/\d+/g)?.map(Number) ?? [];
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      });
    await slider.fill('0');
    await expect(page.locator('html')).toHaveAttribute('data-hero-tone', 'light');
    expect(await luminance()).toBeLessThan(0.3);
    const day = await page.locator('#escena').screenshot();
    await slider.fill('100');
    await expect(page.locator('html')).toHaveAttribute('data-hero-tone', 'dark');
    expect(await luminance()).toBeGreaterThan(0.7);
    expect((await page.locator('#escena').screenshot()).equals(day)).toBe(false);
  });

  test('the Clima select offers the six states and changes the scene', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openReadyHero(page, '?hora=dia&clima=despejado');
    const bar = hud(page);
    const select = bar.getByRole('combobox', { name: /Clima de la escena/ });
    await expect(select.locator('option')).toHaveText(['Despejado', 'Nublado', 'Llovizna', 'Lluvia', 'Niebla', 'Viento']);
    await expect(bar).toHaveAttribute('data-scene-weather', 'despejado');
    const clear = await page.locator('#escena').screenshot();
    await select.selectOption('lluvia');
    await expect(bar).toHaveAttribute('data-scene-weather', 'lluvia');
    await expect(bar.locator('.weather-note').first()).toContainText('Clima simulado');
    await expect.poll(async () => (await page.locator('#escena').screenshot()).equals(clear)).toBe(false);
  });

  test('Calidad toggles between alta and baja', async ({ page }) => {
    await openReadyHero(page);
    const quality = hud(page).getByRole('button', { name: /^Calidad (alta|baja)$/ });
    const before = (await quality.textContent()) ?? '';
    await quality.click();
    await expect(quality).not.toHaveText(before);
    await quality.click();
    await expect(quality).toHaveText(before);
    await expect(page.locator('.labels .house-tag').first()).toBeVisible();
  });

  test('Pausar and Reanudar toggle the animation', async ({ page }) => {
    await openReadyHero(page);
    const pause = hud(page).getByRole('button', { name: /^(Pausar|Reanudar)$/ });
    await expect(pause).toHaveText('Pausar');
    await pause.click();
    await expect(pause).toHaveText('Reanudar');
    await pause.click();
    await expect(pause).toHaveText('Pausar');
  });
  test('with reduced motion the pause button says so and is disabled', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openReadyHero(page);
    await expect(hud(page).getByRole('button', { name: 'Movimiento reducido' })).toBeDisabled();
  });
});

test.describe('accessibility', () => {
  for (const hora of ['dia', 'noche'] as const) {
    test(`the hero with its labels and HUD has no critical or serious violations (${hora})`, async ({ page }) => {
      await openReadyHero(page, `?hora=${hora}&clima=despejado`);
      await page.waitForTimeout(800);
      const results = await new AxeBuilder({ page }).include('#hero').analyze();
      const blocking = results.violations.filter((violation) => violation.impact === 'critical' || violation.impact === 'serious');
      expect(blocking.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`)).toEqual([]);
    });
  }

  test('every HUD control is reachable with the keyboard and has an accessible name', async ({ page }) => {
    await openReadyHero(page);
    const bar = hud(page);
    await expect(bar.getByRole('slider', { name: 'Hora de la escena' })).toBeVisible();
    await expect(bar.getByRole('button', { name: /Hora real/ })).toBeVisible();
    await expect(bar.getByRole('combobox', { name: /Clima de la escena/ })).toBeVisible();
    await expect(bar.getByRole('button', { name: /^Calidad (alta|baja)$/ })).toBeVisible();
    await expect(bar.getByRole('button', { name: /^(Pausar|Reanudar)$/ })).toBeVisible();
    const slider = bar.getByRole('slider', { name: 'Hora de la escena' });
    await slider.focus();
    await page.keyboard.press('End');
    await expect(bar).toHaveAttribute('data-scene-phase', 'noche');
    await page.keyboard.press('Tab');
    await expect(bar.getByRole('button', { name: /Hora real/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(bar).toHaveAttribute('data-scene-mode', 'live');
  });
});
