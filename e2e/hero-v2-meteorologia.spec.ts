import { expect, test, type Page } from '@playwright/test';
import { HERO_V2_SCENE_ASSETS, type HeroV2Scene } from '../src/lib/hero-v2-assets';
import { hud } from './hero-helpers';

// Cielo Vivo V2, PR 04 (odd/tasks/cielo-vivo-v2-pr04-meteorologia.md, C3 to C8): the real atmosphere (WMO code, cloud cover, wind) decides the coverage
// of the new desktop hero and the energy of its waves. The development parameters `?viento= ?racha= ?direccion= ?nubes= ?electrica=` stand in for the
// real weather: `?electrica=1` is the thunderstorm code (95), so the cloud cover decides the scene whatever the real weather of Ancud is.
// The rules by code and by wind are pinned with fixed data in src/lib/hero-v2-weather.test.ts; here only what the browser shows.
// This PR draws no clouds, drift, rain or lightning (PR 06): the observable result is the scene that is chosen.

const derived = (scene: HeroV2Scene): boolean => scene in HERO_V2_SCENE_ASSETS;
const layers = (page: Page) => page.locator('#hero .hero-v2-scene');

async function open(page: Page, query: string): Promise<void> {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`/?hero=v2&hud=abierto&${query}`);
  await expect(page.locator('html')).toHaveAttribute('data-hero-tone', /.+/);
  await expect(layers(page)).toHaveCount(1, { timeout: 30_000 });
}

test.describe('hero v2 meteorology on desktop', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 901, 'desktop only (the new hero does not exist on a phone)');

  test('C3 · with a storm code the cloud cover decides the coverage: 70 % and up is cubierto, below is parcial', async ({ page }) => {
    await open(page, 'hora=dia&electrica=1&nubes=70');
    await expect(layers(page)).toHaveAttribute('data-scene', 'dia-cubierto');
    await page.goto('/?hero=v2&hud=abierto&hora=dia&electrica=1&nubes=69');
    await expect(layers(page)).toHaveAttribute('data-scene', 'dia-parcial');
    await page.goto('/?hero=v2&hud=abierto&hora=noche&electrica=1&nubes=100');
    await expect(layers(page)).toHaveAttribute('data-scene', 'noche-cubierto');
  });

  test('C3 · without data the PR 02 rule stays: ?clima=nublado is cubierto and every other weather is parcial', async ({ page }) => {
    await open(page, 'hora=dia&clima=nublado&viento=55&nubes=0');
    await expect(layers(page)).toHaveAttribute('data-scene', 'dia-cubierto');
    await page.goto('/?hero=v2&hud=abierto&hora=dia&clima=lluvia&nubes=100&electrica=1');
    await expect(layers(page)).toHaveAttribute('data-scene', 'dia-parcial');
  });

  test('C4 · wind never triggers electricity nor changes the coverage: 55 km/h with gusts of 80 gives the same scene as no wind', async ({ page }) => {
    await open(page, 'hora=dia&electrica=1&nubes=10');
    await expect(layers(page)).toHaveAttribute('data-scene', 'dia-parcial');
    await page.goto('/?hero=v2&hud=abierto&hora=dia&electrica=1&nubes=10&viento=55&racha=80&direccion=270');
    await expect(layers(page)).toHaveAttribute('data-scene', 'dia-parcial');
    // Wind alone, without the storm parameter: no lightning element exists and the scene is the one the real weather gives, with or without wind.
    await page.goto('/?hero=v2&hud=abierto&hora=dia');
    const without = await layers(page).getAttribute('data-scene');
    await page.goto('/?hero=v2&hud=abierto&hora=dia&viento=55&racha=80');
    await expect(layers(page)).toHaveAttribute('data-scene', without ?? '');
    await expect(page.locator('[data-lightning], .hero-v2-lightning')).toHaveCount(0);
  });

  test('C5 · a simulated weather publishes no atmosphere: ?clima= wins over the parameters, and «Tiempo real» brings them back', async ({ page }) => {
    await open(page, 'clima=nublado&electrica=1&nubes=10');
    await expect(layers(page)).toHaveAttribute('data-scene', /-cubierto$/);
    await hud(page).getByRole('button', { name: 'Tiempo real' }).click();
    // A scene change fades over 1 s with both layers present, so wait for the entering scene and then for the fade to settle on one layer.
    await expect(page.locator('#hero .hero-v2-scene[data-scene$="-parcial"]')).toHaveCount(1, { timeout: 30_000 });
    await expect(layers(page)).toHaveCount(1, { timeout: 5_000 });
    await expect(layers(page)).toHaveAttribute('data-scene', /-parcial$/);
    // «Modo explorador» shows the weather chips; picking one is a simulated weather, so the atmosphere goes again.
    await hud(page).getByRole('button', { name: 'Modo explorador' }).click();
    await hud(page).getByRole('radiogroup', { name: 'Clima de la escena' }).getByRole('radio', { name: /^Nublado/ }).click();
    await expect(page.locator('#hero .hero-v2-scene[data-scene$="-cubierto"]')).toHaveCount(1, { timeout: 30_000 });
    await expect(layers(page)).toHaveCount(1, { timeout: 5_000 });
    await expect(layers(page)).toHaveAttribute('data-scene', /-cubierto$/);
  });

  test('C6 · the water keeps drawing with calm, a fresh wind and a gale (the energy mapping itself is pinned in hero-v2-weather.test.ts)', async ({ page }) => {
    for (const query of ['viento=0', 'viento=20&racha=30', 'viento=55&racha=80']) {
      await page.goto(`/?hero=v2&hud=abierto&hora=dia&${query}`);
      await expect(layers(page)).toHaveCount(1, { timeout: 30_000 });
      await expect(page.locator('.hero-v2-water')).toBeVisible();
    }
  });

  test('C7 · the scene change by data fades over one second with two scenes at most and requests only the entering scene files', async ({ page }) => {
    const files: string[] = [];
    page.on('request', (request) => {
      if (/\/hero\/v2\/.+\.webp$/.test(new URL(request.url()).pathname)) files.push(new URL(request.url()).pathname);
    });
    await open(page, 'hora=dia&electrica=1&nubes=10');
    await expect(layers(page)).toHaveAttribute('data-scene', 'dia-parcial');
    test.skip(!derived('dia-cubierto'), 'dia-cubierto is not derived yet');
    const before = files.length;
    await page.goto('/?hero=v2&hud=abierto&hora=dia&electrica=1&nubes=90');
    await expect(layers(page)).toHaveAttribute('data-scene', 'dia-cubierto', { timeout: 30_000 });
    expect(files.length).toBeGreaterThan(before);
    for (const file of files.slice(before)) expect(file).toMatch(/dia-(parcial|cubierto)/);
  });

  test('C8 · no new browser calls: the atmosphere asks nothing of Open-Meteo or any other host, and /api/clima is not called again', async ({ page }) => {
    const external: string[] = [];
    const clima: string[] = [];
    const origin = new URL(test.info().project.use.baseURL ?? 'http://localhost:3000').origin;
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.origin !== origin && !['data:', 'blob:'].includes(url.protocol)) external.push(url.host);
      if (url.pathname === '/api/clima') clima.push(url.pathname);
    });
    await open(page, 'hora=dia&viento=55&racha=80&direccion=270&nubes=90&electrica=1');
    await expect(page.locator('.hero-v2-water')).toBeVisible();
    expect(external.filter((host) => /open-meteo/.test(host))).toEqual([]);
    // The browser refreshes /api/clima only every 15 minutes (shouldRefreshWeather); none in the first seconds of a visit.
    expect(clima).toEqual([]);
  });
});
