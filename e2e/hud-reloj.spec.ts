import { expect, test, type Page } from '@playwright/test';
import { moonPhase } from '../src/lib/ancud-time';
import { moonSprite } from '../src/lib/hud-assets';
import { hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

// Stage hud-reloj-arco, T2 (odd/tasks/hud-reloj-arco.md, S3-S7): the desktop arc clock folds into the medallion, opens on hover, focus,
// a tap or a key, folds after 6 s without use, follows Ancud in «Tiempo real» and lets the visitor drag the sun or the moon, pick the
// weather and pause in «Modo explorador».

/** 2026-12-21 13:00 in Ancud (UTC-3), the instant the e2e server renders the hero at (HERO_SCENE_NOW). */
const NOON = new Date('2026-12-21T16:00:00Z');

const medallion = (page: Page) => page.locator('.hud-medallon');
const panel = (page: Page) => page.locator('#hud-panel');
const centreTime = (page: Page) => page.locator('.hud-centro .hud-hora');
const expectOpen = (page: Page, open: boolean) => expect(hud(page)).toHaveAttribute('data-estado', open ? 'expandido' : 'plegado');

/** Where minute `minutes` of the rail is on screen (GEO in hud-clock.ts: the arch centre 617.5, 355 and the rail radius 244 on the 1236 × 473 plate). */
async function railOnScreen(page: Page, minutes: number): Promise<{ x: number; y: number }> {
  const box = await page.locator('.hud-plate').boundingBox();
  if (!box) throw new Error('no plate');
  const a = Math.PI * (1 - minutes / 1440);
  return { x: box.x + ((617.5 + 244 * Math.cos(a)) / 1236) * box.width, y: box.y + ((355 - 244 * Math.sin(a)) / 473) * box.height };
}

test.describe('fold and unfold (S3, S6)', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 901, 'the phone keeps its bar in T2');

  test('starts folded as the medallion with the sun and the Ancud time', async ({ page }) => {
    await page.clock.setFixedTime(NOON);
    await openHero(page, '?hud=plegado');
    await expectOpen(page, false);
    await expect(medallion(page)).toBeVisible();
    await expect(panel(page)).toBeHidden();
    await expect(medallion(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(medallion(page).locator('.med-dentro')).toHaveText('13:00');
    await expect(medallion(page)).toHaveAttribute('data-astro', 'sol');
    await expect(medallion(page).locator('.med-astro img')).toHaveAttribute('src', /\/hero\/hud\/sol\.webp$/);
    await expect(medallion(page)).toHaveAccessibleName('Reloj de Ancud: 13:00, de día. Mostrar');
  });

  for (const how of ['hover', 'focus', 'tap', 'key'] as const) {
    test(`opens with ${how}`, async ({ page }) => {
      await openHero(page, '?hud=plegado');
      if (how === 'hover') await medallion(page).hover();
      if (how === 'focus') await medallion(page).focus();
      if (how === 'tap') await medallion(page).click();
      if (how === 'key') {
        await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
        await page.keyboard.press('h');
      }
      await expectOpen(page, true);
      await expect(panel(page)).toBeVisible();
      await expect(medallion(page)).toHaveAttribute('aria-expanded', 'true');
      await expect(hud(page).getByRole('button', { name: 'Tiempo real' })).toBeVisible();
      // Focus or a tap hand the keyboard to «Hora de la escena»; the sun on the arc is its thumb.
      if (how === 'focus' || how === 'tap') await expect(hud(page).getByRole('slider', { name: 'Hora de la escena' })).toBeFocused();
    });
  }

  test('folds after 6 s without use, never with the pointer or the focus inside; Plegar folds it at once', async ({ page }) => {
    await page.clock.install({ time: NOON });
    await openHero(page, '?hud=plegado');
    await medallion(page).hover();
    await expectOpen(page, true);
    await page.mouse.move(5, 5);
    await page.clock.runFor(5000);
    await expectOpen(page, true);
    await page.clock.runFor(1500);
    await expectOpen(page, false);
    await expect(panel(page)).toBeHidden();

    // The pointer over it keeps it open.
    await medallion(page).hover();
    await expectOpen(page, true);
    await hud(page).getByRole('button', { name: 'Pausar' }).hover();
    await page.clock.runFor(13_000);
    await expectOpen(page, true);

    // The focus inside keeps it open, after the pointer has left.
    await hud(page).getByRole('slider', { name: 'Hora de la escena' }).focus();
    await page.mouse.move(5, 5);
    await page.clock.runFor(13_000);
    await expectOpen(page, true);
    await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
    await page.clock.runFor(6500);
    await expectOpen(page, false);

    // Plegar folds it and gives the focus back to the medallion.
    await medallion(page).focus();
    await expectOpen(page, true);
    await hud(page).getByRole('button', { name: /^Plegar/ }).click();
    await expectOpen(page, false);
    await expect(medallion(page)).toBeFocused();
  });

  test('unfolds with a transition (S6), and instantly with reduced motion', async ({ page }) => {
    await openHero(page, '?hud=plegado');
    await medallion(page).hover();
    await expectOpen(page, true);
    expect(await panel(page).evaluate((node) => getComputedStyle(node).transitionDuration)).not.toBe('0s');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, '?hud=plegado');
    await medallion(page).hover();
    await expectOpen(page, true);
    const now = await panel(page).evaluate((node) => ({ opacity: getComputedStyle(node).opacity, transition: getComputedStyle(node).transitionDuration, running: node.getAnimations({ subtree: true }).length }));
    expect(now).toEqual({ opacity: '1', transition: '0s', running: 0 });
  });
});

test.describe('Tiempo real and Modo explorador (S4, S5)', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 901, 'the arc is the desktop clock in T2');

  test('in «Tiempo real» the sun follows the Ancud minute and the centre says so', async ({ page }) => {
    await page.clock.install({ time: NOON });
    await openHero(page);
    const bar = hud(page);
    await expect(bar.getByRole('button', { name: 'Tiempo real' })).toHaveAttribute('aria-pressed', 'true');
    await expect(bar).toHaveAttribute('data-modo', 'live');
    await expect(bar.locator('.hud-estado')).toHaveText('En vivo · Ancud');
    await expect(centreTime(page)).toHaveText('13:00');
    await expect(bar.locator('.hud-clima')).toHaveText(/^(\d+ °C · .+|Clima en vivo no disponible)$/);
    const at = async (): Promise<string> => page.locator('.hud-astro').evaluate((node) => `${(node as HTMLElement).style.left} ${(node as HTMLElement).style.top}`);
    const before = await at();
    await page.clock.runFor(61_000);
    await expect(centreTime(page)).toHaveText('13:01');
    await expect(bar).toHaveAttribute('data-clock', '13:01');
    expect(await at()).not.toBe(before);
    await expect(bar.locator('.hud-muesca')).toHaveCount(0);
  });

  test('«Modo explorador»: drag the sun, the keys, the weather plates and Pausar; «Tiempo real» brings back the time and the weather', async ({ page }) => {
    await page.clock.install({ time: NOON });
    await openHero(page);
    const bar = hud(page);
    await bar.getByRole('button', { name: 'Modo explorador' }).click();
    await expect(bar).toHaveAttribute('data-modo', 'explorer');
    await expect(bar).toHaveAttribute('data-scene-mode', 'manual');
    await expect(bar.getByRole('button', { name: 'Modo explorador' })).toHaveAttribute('aria-pressed', 'true');
    await expect(bar.locator('.hud-estado')).toHaveText('Modo explorador');
    // The scene does not jump: it starts at the live minute, which the notch keeps marking.
    await expect(centreTime(page)).toHaveText('13:00');
    await expect(bar.locator('.hud-muesca')).toHaveCount(1);

    // Drag the sun from 13:00 to 23:00: night, and the moon on the rail.
    const from = await railOnScreen(page, 13 * 60);
    const to = await railOnScreen(page, 23 * 60);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, Math.min(from.y, to.y) - 20, { steps: 5 });
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
    await expect(centreTime(page)).toHaveText('23:00');
    await expect(bar).toHaveAttribute('data-scene-phase', 'noche');
    await expect(bar.locator('.hud-astro')).toHaveAttribute('data-astro', 'luna');
    const slider = bar.getByRole('slider', { name: 'Hora de la escena' });
    await expect(slider).toBeFocused();
    await expect(slider).toHaveAttribute('aria-valuetext', '23:00 · Noche');

    // The keys: 15 minutes, an hour, the ends of the day.
    await page.keyboard.press('ArrowLeft');
    await expect(centreTime(page)).toHaveText('22:45');
    await page.keyboard.press('PageDown');
    await expect(centreTime(page)).toHaveText('21:45');
    await page.keyboard.press('Home');
    await expect(centreTime(page)).toHaveText('00:00');
    await expect(bar).toHaveAttribute('data-scene-phase', 'noche');

    // A weather plate that is not the live weather.
    const live = (await bar.getAttribute('data-live-weather')) ?? '';
    const label = /Lluvia/.test(live) ? 'Niebla' : 'Lluvia';
    await bar.getByRole('radiogroup', { name: 'Clima de la escena' }).getByRole('radio', { name: new RegExp(`^${label}`) }).check();
    await expect(bar).toHaveAttribute('data-weather-mode', 'manual');
    await expect(bar).toHaveAttribute('data-scene-weather', label.toLowerCase());
    await expect(bar.locator('.hud-clima')).toHaveText(`${label} · simulado`);

    const pause = bar.getByRole('button', { name: /^(Pausar|Reanudar)$/ });
    await pause.click();
    await expect(page.locator('#hero')).toHaveAttribute('data-motion', 'paused');
    await pause.click();
    await expect(page.locator('#hero')).toHaveAttribute('data-motion', 'running');

    await bar.getByRole('button', { name: 'Tiempo real' }).click();
    await expect(bar).toHaveAttribute('data-modo', 'live');
    await expect(bar).toHaveAttribute('data-scene-mode', 'live');
    await expect(bar).toHaveAttribute('data-weather-mode', 'live');
    await expect(centreTime(page)).toHaveText(/^13:0\d$/);
    await expect(bar.getByRole('radiogroup', { name: 'Clima de la escena' })).toHaveCount(0);
  });
});

test.describe('the sun and the moon (S5, D-T9)', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 901, 'the arc is the desktop clock in T2');

  test('at night the moon of the forced phase (?luna=llena), mirrored for Ancud; by day the sun', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=despejado&luna=llena');
    const full = moonSprite(0.5);
    expect(full).toEqual({ index: 4, mirror: true, dim: false });
    const img = page.locator('.hud-astro img');
    await expect(page.locator('.hud-astro')).toHaveAttribute('data-astro', 'luna');
    await expect(img).toHaveAttribute('src', /\/hero\/hud\/luna-4\.webp$/);
    await expect(img).toHaveCSS('transform', 'matrix(-1, 0, 0, 1, 0, 0)');
    await expect(page.locator('.hud-medallon .med-astro img')).toHaveAttribute('src', /\/hero\/hud\/luna-4\.webp$/);

    await openHero(page, '?hora=dia&clima=despejado');
    await expect(page.locator('.hud-astro')).toHaveAttribute('data-astro', 'sol');
    await expect(img).toHaveAttribute('src', /\/hero\/hud\/sol\.webp$/);
  });

  test('without ?luna the moon is the real phase of the day', async ({ page }) => {
    const instant = new Date('2026-12-28T05:00:00Z');
    await page.clock.setFixedTime(instant);
    await openHero(page, '?hora=noche&clima=despejado');
    const sprite = moonSprite(moonPhase(instant));
    const img = page.locator('.hud-astro img');
    await expect(img).toHaveAttribute('src', new RegExp(`/hero/hud/luna-${sprite.index}\\.webp$`));
    await expect(img).toHaveCSS('transform', sprite.mirror ? 'matrix(-1, 0, 0, 1, 0, 0)' : 'none');
  });
});

test('on a phone the frame, the moons and the plates are not requested before the first unfold (D-T8)', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'checks the phone');
  const requested: string[] = [];
  page.on('request', (request) => {
    if (/\/hero\/hud\/(marco|luna|boton)-/.test(request.url())) requested.push(request.url());
  });
  await openHero(page, '?hora=noche&clima=despejado&hud=plegado');
  // Past the first idle moment, when a desktop would fetch them.
  await page.waitForTimeout(2500);
  expect(requested).toEqual([]);
  await expect(hud(page)).toHaveAttribute('data-estado', 'plegado');
});
