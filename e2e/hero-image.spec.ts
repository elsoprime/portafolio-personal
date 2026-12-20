import { expect, test } from '@playwright/test';
import { HERO_ASSETS } from '../src/lib/hero-assets';
import { artLayout, hotspotRect } from '../src/lib/hero-layout';
import { heroImagesLoaded, hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

test.describe('hero picture without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the server-rendered render of the current time is visible, one plate and one front', async ({ page }) => {
    await page.goto('/');
    const plate = page.locator('#escena .layer-back img');
    const front = page.locator('#escena .layer-front img');
    await expect(plate).toHaveCount(1);
    await expect(front.first()).toBeVisible();
    await expect(plate).toBeVisible();
    expect(await plate.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    expect(await plate.getAttribute('src')).toMatch(/^\/hero\/plate-(day|tarde|night)-1600\.webp$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('the LCP images are preloaded with high priority, as AVIF with the responsive srcset', async ({ page }) => {
    await page.goto('/');
    const preload = page.locator('link[rel="preload"][as="image"][type="image/avif"]');
    await expect(preload.first()).toHaveAttribute('fetchpriority', 'high');
    await expect(preload.first()).toHaveAttribute('imagesrcset', /\/hero\/plate-(day|tarde|night)-800\.avif 800w, \/hero\/plate-(day|tarde|night)-1600\.avif 1600w/);
    await expect(preload.first()).toHaveAttribute('imagesizes', /vw/);
  });
});

test.describe('hero picture', () => {
  test('loads the other times of day after first paint, never three.js', async ({ page }) => {
    const scripts: { url: string; body: string }[] = [];
    page.on('response', (response) => {
      if (response.request().resourceType() === 'script') scripts.push({ url: response.url(), body: '' });
    });
    await openHero(page);
    await expect(page.locator('#escena .layer-back img')).toHaveCount(1 + 2, { timeout: 30_000 });
    await heroImagesLoaded(page);
    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) {
      const response = await page.request.get(script.url);
      const text = await response.text();
      expect(text, script.url).not.toContain('WebGLRenderer');
      expect(script.url).not.toMatch(/three/i);
    }
  });

  test('the picture box and every house hotspot sit where the cover math says', async ({ page }) => {
    await openHero(page);
    const hero = await page.locator('#hero').boundingBox();
    expect(hero).not.toBeNull();
    if (!hero) return;
    const size = { width: hero.width, height: hero.height };
    const art = artLayout(size, HERO_ASSETS);
    const box = await page.locator('#hero .hero-art').boundingBox();
    expect(box?.x).toBeCloseTo(hero.x + art.x, 0);
    expect(box?.y).toBeCloseTo(hero.y + art.y, 0);
    expect(box?.width).toBeCloseTo(art.width, 0);
    expect(box?.height).toBeCloseTo(art.height, 0);
    for (let index = 0; index < 4; index++) {
      const expected = hotspotRect(size, HERO_ASSETS, index);
      const spot = await page.locator(`#hero .hotspot[data-house="${index}"]`).boundingBox();
      expect(spot?.x, `house ${index} x`).toBeCloseTo(hero.x + expected.x, 0);
      expect(spot?.y, `house ${index} y`).toBeCloseTo(hero.y + expected.y, 0);
      expect(spot?.width, `house ${index} width`).toBeCloseTo(expected.width, 0);
      expect(spot?.height, `house ${index} height`).toBeCloseTo(expected.height, 0);
    }
  });

  test('at night the Pincoya and the Trauco stand below the horizon of the render, on land, never in the sky', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=despejado');
    const hero = await page.locator('#hero').boundingBox();
    expect(hero).not.toBeNull();
    if (!hero) return;
    const art = artLayout({ width: hero.width, height: hero.height }, HERO_ASSETS);
    const horizon = hero.y + art.y + HERO_ASSETS.horizon * art.scale;
    for (const figure of ['pincoya', 'trauco', 'rock']) {
      const box = await page.locator(`#escena .night-sky path[data-figure="${figure}"]`).boundingBox();
      expect(box, figure).not.toBeNull();
      expect(box?.y, `${figure} top vs horizon`).toBeGreaterThanOrEqual(horizon - 1);
    }
  });

  test('the slider crossfades the renders: day, then tarde, then night are the visible one', async ({ page }) => {
    await openHero(page);
    await heroImagesLoaded(page);
    const slider = hud(page).getByRole('slider', { name: 'Hora de la escena' });
    const opacity = (phase: string) => page.locator(`#escena .layer-back .phase[data-phase="${phase}"]`);
    await slider.fill('0');
    await expect(opacity('tarde')).toHaveCSS('opacity', '0');
    await expect(opacity('night')).toHaveCSS('opacity', '0');
    await slider.fill('50');
    await expect(opacity('tarde')).toHaveCSS('opacity', '1');
    await expect(opacity('night')).toHaveCSS('opacity', '0');
    await slider.fill('100');
    await expect(opacity('night')).toHaveCSS('opacity', '1');
    await slider.fill('75');
    await expect(opacity('tarde')).toHaveCSS('opacity', '1');
    await expect(opacity('night')).toHaveCSS('opacity', '0.5');
  });

  test('with reduced motion nothing in the page is animating', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    await heroImagesLoaded(page);
    await page.waitForTimeout(500);
    const running = await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length);
    expect(running).toBe(0);
  });
});
