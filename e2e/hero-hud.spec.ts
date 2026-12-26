import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { heroImagesLoaded, hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

test.describe('HUD', () => {
  test('shows Ancud, its coordinates, the visitor time and the notes', async ({ page }) => {
    await page.goto('/');
    const bar = hud(page);
    // The clock and the visitor time are data attributes (D-T5): the console reads them, the clock shows them in its own format.
    await expect(bar).toHaveAttribute('data-clock', /^([01]\d|2[0-3]):[0-5]\d$/);
    await expect(bar).toContainText('Ancud, Chiloé');
    await expect(bar).toContainText('41°52′S 73°49′W');
    await expect(bar).toHaveAttribute('data-visitor', /^Tu hora \(.+\): ([01]\d|2[0-3]):[0-5]\d · .+/);
    await expect(bar).toContainText('Construyendo desde Ancud, Chiloé');
    // Live weather (Open-Meteo, credit in the note) or the honest "not available".
    await expect(bar.locator('.weather-note').first()).toHaveText(/^(Clima en vivo: Open-Meteo \(CC BY 4\.0\)|Clima en vivo no disponible por ahora\.)$/);
  });

  test('the visitor time and the dev override show as soon as the page hydrates, never the --:-- placeholder', async ({ page }) => {
    await page.goto('/?hora=noche&clima=despejado');
    const bar = hud(page);
    // Hydration of the dev build is the only wait: the clock is read on mount and the override starts loading with the module.
    await expect(bar).toHaveAttribute('data-visitor', /^Tu hora \(.+\): ([01]\d|2[0-3]):[0-5]\d/, { timeout: 10_000 });
    await expect(bar).toHaveAttribute('data-scene-mode', 'manual', { timeout: 10_000 });
    await expect(bar).toHaveAttribute('data-scene-phase', 'noche');
    await expect(bar).toHaveAttribute('data-scene-weather', 'despejado');
  });

  test('the time slider moves the scene time, names its phase and «Tiempo real» goes back to live', async ({ page }) => {
    await openHero(page);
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
    await expect(slider).toHaveAttribute('aria-valuetext', /^([01]\d|2[0-3]):[0-5]\d · Noche$/);
    await slider.fill('0');
    await expect(bar).toHaveAttribute('data-scene-phase', 'dia');
    await expect(slider).toHaveAttribute('aria-valuetext', /^([01]\d|2[0-3]):[0-5]\d · Día$/);
    await slider.fill('50');
    await expect(slider).toHaveAttribute('aria-valuetext', /^([01]\d|2[0-3]):[0-5]\d · (Amanecer|Atardecer)$/);
    const live = bar.getByRole('button', { name: 'Tiempo real' });
    await expect(live).toHaveAttribute('aria-pressed', 'false');
    await live.click();
    await expect(live).toHaveAttribute('aria-pressed', 'true');
    await expect(bar).toHaveAttribute('data-scene-mode', 'live');
  });

  test('the slider changes what the scene looks like, and the hero text keeps its contrast', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    await heroImagesLoaded(page);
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

  test('the weather plates offer the six states and turn the weather layers on', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, '?hora=dia&clima=despejado');
    await heroImagesLoaded(page);
    const bar = hud(page);
    // ?hora and ?clima start the clock in Modo explorador, where the weather plates are (D-T4).
    const plates = bar.getByRole('radiogroup', { name: 'Clima de la escena' });
    await expect(plates.getByRole('radio')).toHaveCount(6);
    await expect(plates.locator('label')).toHaveText([/^Despejado/, /^Nublado/, /^Llovizna/, /^Lluvia/, /^Niebla/, /^Viento/]);
    await expect(bar).toHaveAttribute('data-scene-weather', 'despejado');
    // Picking the live state returns to live weather (by design), so simulate a state that differs from the real one in Ancud.
    const live = (await bar.getAttribute('data-live-weather')) ?? '';
    const { state, label, layer } = /Lluvia/.test(live) ? { state: 'niebla', label: 'Niebla', layer: 'mist' } : { state: 'lluvia', label: 'Lluvia', layer: 'rain' };
    const hasLayer = new RegExp(`(^| )${layer}( |$)`);
    await expect(page.locator('#hero')).not.toHaveAttribute('data-fx', hasLayer);
    await plates.getByRole('radio', { name: new RegExp(`^${label}`) }).check();
    await expect(bar).toHaveAttribute('data-scene-weather', state);
    await expect(page.locator('#hero')).toHaveAttribute('data-fx', hasLayer);
    await expect(bar.locator('.weather-note').first()).toContainText('Clima simulado');
  });

  test('Pausar and Reanudar freeze and resume the scene', async ({ page }) => {
    await openHero(page);
    const pause = hud(page).getByRole('button', { name: /^(Pausar|Reanudar)$/ });
    // Its name (on a phone the plate shows a glyph, ❚❚ or ▶, and the name is the accessible one).
    await expect(pause).toHaveAccessibleName('Pausar');
    await expect(page.locator('#hero')).toHaveAttribute('data-motion', 'running');
    await pause.click();
    await expect(pause).toHaveAccessibleName('Reanudar');
    await expect(page.locator('#hero')).toHaveAttribute('data-motion', 'paused');
    await pause.click();
    await expect(pause).toHaveAccessibleName('Pausar');
    await expect(page.locator('#hero')).toHaveAttribute('data-motion', 'running');
  });
  test('with reduced motion the pause button says so and is disabled', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    await expect(hud(page).getByRole('button', { name: 'Movimiento reducido' })).toBeDisabled();
  });
});

test.describe('accessibility', () => {
  for (const hora of ['dia', 'noche'] as const) {
    test(`the hero with its labels and HUD has no critical or serious violations (${hora})`, async ({ page }) => {
      await openHero(page, `?hora=${hora}&clima=despejado`);
      await page.waitForTimeout(800);
      const results = await new AxeBuilder({ page }).include('#hero').analyze();
      const blocking = results.violations.filter((violation) => violation.impact === 'critical' || violation.impact === 'serious');
      expect(blocking.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`)).toEqual([]);
    });
  }

  test('every HUD control is reachable with the keyboard and has an accessible name', async ({ page }) => {
    await openHero(page);
    const bar = hud(page);
    await expect(bar.getByRole('slider', { name: 'Hora de la escena' })).toBeVisible();
    await expect(bar.getByRole('button', { name: 'Tiempo real' })).toBeVisible();
    await expect(bar.getByRole('button', { name: 'Modo explorador' })).toBeVisible();
    await expect(bar.getByRole('button', { name: /^Calidad/ })).toHaveCount(0);
    await expect(bar.getByRole('button', { name: /^(Pausar|Reanudar)$/ })).toBeVisible();
    const slider = bar.getByRole('slider', { name: 'Hora de la escena' });
    await slider.focus();
    await page.keyboard.press('End');
    await expect(bar).toHaveAttribute('data-scene-phase', 'noche');
    await page.keyboard.press('Tab');
    await expect(bar.getByRole('button', { name: 'Tiempo real' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(bar).toHaveAttribute('data-scene-mode', 'live');
    await page.keyboard.press('Tab');
    await expect(bar.getByRole('button', { name: 'Modo explorador' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(bar).toHaveAttribute('data-scene-mode', 'manual');
    // The weather plates come with Modo explorador, after «Pausar»: Tab lands on the chosen one.
    await page.keyboard.press('Tab');
    await expect(bar.getByRole('button', { name: /^(Pausar|Reanudar)$/ })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(bar.getByRole('radiogroup', { name: 'Clima de la escena' }).getByRole('radio', { checked: true })).toBeFocused();
  });
});
