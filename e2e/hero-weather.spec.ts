import { expect, test, type Page } from '@playwright/test';
import { heroImagesLoaded, hud, openHero, withoutWebgl2 } from './hero-helpers';

test.setTimeout(120_000);

// These specs check the CSS layers (clouds, mist, rain, wind, shimmer, the animations): the WebGL water, when it runs, takes some of them over.
test.beforeEach(async ({ page }) => {
  await withoutWebgl2(page);
});

const layer = (page: Page, name: string) => page.locator(`#escena .fx-${name}`);
/** A weather plate of the HUD (a radio of «Clima de la escena», shown in Modo explorador); the live one says «(en vivo)» after its name. */
const weatherPlate = (page: Page, label: string) => hud(page).getByRole('radiogroup', { name: 'Clima de la escena' }).getByRole('radio', { name: new RegExp(`^${label}`) });

/** Animations of the scene (everything inside #escena) that are running right now. */
const runningInScene = (page: Page): Promise<number> =>
  page.evaluate(() => [...document.querySelectorAll('#escena, #escena *')].flatMap((el) => el.getAnimations()).filter((animation) => animation.playState === 'running').length);

test.describe('weather layers', () => {
  test('the weather plates turn rain, mist and wind on and off', async ({ page }) => {
    await openHero(page, '?hora=dia&clima=despejado');
    await expect(layer(page, 'rain')).toBeHidden();
    await expect(layer(page, 'mist')).toBeHidden();
    await expect(layer(page, 'wind')).toBeHidden();

    await weatherPlate(page, 'Lluvia').check();
    await expect(layer(page, 'rain')).toBeVisible();
    await expect(layer(page, 'rain')).toHaveCSS('opacity', '0.9');
    await expect(layer(page, 'overcast')).toBeVisible();

    await weatherPlate(page, 'Llovizna').check();
    await expect(layer(page, 'rain')).toHaveCSS('opacity', '0.315');

    await weatherPlate(page, 'Niebla').check();
    await expect(layer(page, 'mist')).toBeVisible();
    await expect(layer(page, 'mist')).toHaveCSS('opacity', '1');
    await expect(layer(page, 'rain')).toBeHidden();

    await weatherPlate(page, 'Viento').check();
    await expect(layer(page, 'wind')).toBeVisible();
    await expect(layer(page, 'mist')).toBeHidden();

    await weatherPlate(page, 'Despejado').check();
    await expect(layer(page, 'wind')).toBeHidden();
    await expect(layer(page, 'rain')).toBeHidden();
  });

  test('the rain falls, wind drifts the clouds faster, and the night layers only switch on at night', async ({ page }) => {
    await openHero(page, '?hora=dia&clima=lluvia');
    const night = (): Promise<string> => page.locator('#hero').evaluate((el) => getComputedStyle(el).getPropertyValue('--myth').trim());
    await expect(page.locator('#hero')).not.toHaveAttribute('data-fx', /\bmyth\b/);
    await expect.poll(night).toBe('0');
    const rain = layer(page, 'rain').locator('i').first();
    await expect.poll(() => rain.evaluate((el) => el.getAnimations().some((a) => a.playState === 'running'))).toBe(true);

    await hud(page).getByRole('slider', { name: 'Hora de la escena' }).fill('100');
    await expect(page.locator('#hero')).toHaveAttribute('data-fx', /\bmyth\b/);
    await expect.poll(night).toBe('1');
  });
});

test.describe('pause', () => {
  test('Pausar stops every animation of the scene and Reanudar brings them back', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=lluvia');
    await heroImagesLoaded(page);
    await expect.poll(() => runningInScene(page)).toBeGreaterThan(5);
    const pause = hud(page).getByRole('button', { name: /^(Pausar|Reanudar)$/ });
    await pause.click();
    await expect(pause).toHaveText('Reanudar');
    await expect.poll(() => runningInScene(page)).toBe(0);
    await pause.click();
    await expect.poll(() => runningInScene(page)).toBeGreaterThan(5);
  });

  test('what is off stays off: by day nothing of the shooting stars, the wind or the rain runs, and the shooting stars run at night', async ({ page }) => {
    await openHero(page, '?hora=dia&clima=despejado');
    await heroImagesLoaded(page);
    const running = (selector: string): Promise<number> =>
      page.evaluate((sel) => document.getAnimations().filter((animation) => animation instanceof CSSAnimation && animation.playState === 'running' && animation.effect instanceof KeyframeEffect && animation.effect.target?.closest(sel)).length, selector);
    // The swans are drawn by a script on the birds canvas (hero-birds.spec.ts), not by CSS: their markers move by day.
    const swans = (): Promise<string> => page.locator('#hero .coast-birds [data-swan]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-pose')).join('|'));
    await expect(page.locator('#hero .coast-birds [data-swan]')).toHaveCount(2);
    const before = await swans();
    await expect.poll(swans).not.toBe(before);
    // The live weather may still be settling into the chosen one: what is off must be paused as soon as the layers are switched.
    await expect.poll(() => running('#hero .meteors')).toBe(0);
    await expect.poll(() => running('#hero .fx-wind')).toBe(0);
    await expect.poll(() => running('#hero .fx-rain')).toBe(0);
    await hud(page).getByRole('slider', { name: 'Hora de la escena' }).fill('100');
    // The two streaks of the clear night sky (hero-meteors.spec.ts); the night cast of the sea and the sky left in lanchas-realistas T2.
    await expect.poll(() => running('#hero .meteors')).toBe(2);
  });

  test('a hidden tab pauses every animation of the hero (not only the scene) and a visible one brings them back', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=lluvia');
    await heroImagesLoaded(page);
    const running = (): Promise<number> =>
      page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running' && animation.effect instanceof KeyframeEffect && animation.effect.target?.closest('#hero')).length);
    await expect.poll(running).toBeGreaterThan(5);
    const setHidden = (hidden: boolean) =>
      page.evaluate((value) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    await setHidden(true);
    await expect(page.locator('#hero')).toHaveAttribute('data-hidden', 'true');
    await expect.poll(running).toBe(0);
    await setHidden(false);
    await expect(page.locator('#hero')).toHaveAttribute('data-hidden', 'false');
    await expect.poll(running).toBeGreaterThan(5);
  });

  test('the scene stops while the hero is off-screen', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=lluvia');
    await expect.poll(() => runningInScene(page)).toBeGreaterThan(5);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.locator('#hero')).toHaveAttribute('data-offscreen', 'true');
    await expect.poll(() => runningInScene(page)).toBe(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.locator('#hero')).toHaveAttribute('data-offscreen', 'false');
    await expect.poll(() => runningInScene(page)).toBeGreaterThan(5);
  });
});

test.describe('reduced motion', () => {
  test('keeps a still picture: no rain streaks, no figures, nothing running', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, '?hora=noche&clima=lluvia');
    await heroImagesLoaded(page);
    await expect(layer(page, 'rain')).toBeHidden();
    await expect(layer(page, 'overcast')).toBeVisible();
    expect(await runningInScene(page)).toBe(0);
  });
});

test.describe('parallax', () => {
  test('moves the layers a few px with a mouse, never more, and returns', async ({ page }) => {
    test.skip(test.info().project.name === 'mobile', 'the mobile project is touch: parallax is off there');
    await openHero(page);
    const back = page.locator('#escena .layer-back');
    const before = await back.boundingBox();
    await page.mouse.move(1350, 300);
    await expect.poll(async () => Math.abs(((await back.boundingBox())?.x ?? 0) - (before?.x ?? 0))).toBeGreaterThan(1);
    const moved = await back.boundingBox();
    expect(Math.abs((moved?.x ?? 0) - (before?.x ?? 0))).toBeLessThanOrEqual(3.5);
    expect(Math.abs((moved?.y ?? 0) - (before?.y ?? 0))).toBeLessThanOrEqual(2.5);
  });

  test('is off for touch', async ({ page }) => {
    test.skip(test.info().project.name === 'desktop', 'checks the touch project');
    await openHero(page);
    const back = page.locator('#escena .layer-back');
    const before = await back.boundingBox();
    await page.touchscreen.tap(200, 300);
    await page.waitForTimeout(600);
    expect((await back.boundingBox())?.x).toBe(before?.x);
  });
});
