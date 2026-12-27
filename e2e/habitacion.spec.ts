import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { openHero, sceneQuery } from './hero-helpers';

test.setTimeout(120_000);

/**
 * The yellow house's room (habitación T1b): the yellow house of the pier zooms and enters /habitacion under its own warm veil (D-a), the
 * owner's four walls turn like the kitchen's, the window shows the day or the night of the hour of Ancud, the keyed zones never show their
 * magenta, and the door goes back to the pier with the focus on the yellow-house label.
 */

const label = (page: Page) => page.locator('#hero .labels').getByRole('button', { name: /Sobre mí/ });
const room = (page: Page) => page.locator('.kroom');
const yawOf = async (page: Page): Promise<number> => Number(await room(page).getAttribute('data-yaw'));
const turnButton = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const door = (page: Page) => page.getByRole('link', { name: 'Puerta: salir al muelle' });

async function openRoom(page: Page, query = ''): Promise<void> {
  await page.goto(`/habitacion${query}`);
  await expect(page.getByRole('heading', { level: 1, name: /La habitación/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
}

/** Waits until every picture of the room (the four walls and both views of the window) has decoded. */
async function allDecoded(page: Page): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.kroom img')].every((img) => img.complete && img.naturalWidth > 0)), { timeout: 30_000 })
    .toBe(true);
}

/** Records what the pier did before leaving: the zoom of the hero, and every value of the curtain attribute with the veil's origin. Survives the navigation. */
async function recordLeaving(page: Page): Promise<void> {
  await page.addInitScript(() => {
    new MutationObserver((records) => {
      for (const record of records) {
        const target = record.target;
        if (!(target instanceof HTMLElement)) continue;
        if (target === document.documentElement && target.hasAttribute('data-kitchen-leaving')) {
          const values = sessionStorage.getItem('curtains') ?? '';
          const value = target.getAttribute('data-kitchen-leaving') ?? '';
          if (!values.split(',').includes(value)) sessionStorage.setItem('curtains', values ? `${values},${value}` : value);
          const x = target.style.getPropertyValue('--veil-x');
          if (x) sessionStorage.setItem('veil', `${x} ${target.style.getPropertyValue('--veil-y')}`);
        }
        if (target.id === 'hero' && target.style.getPropertyValue('--zs')) sessionStorage.setItem('saw-zoom', '1');
      }
    }).observe(document, { attributes: true, subtree: true });
  });
}
const stored = (page: Page, key: 'curtains' | 'veil' | 'saw-zoom') => page.evaluate((name) => sessionStorage.getItem(name), key);

/** Holds every RSC request for /habitacion (navigation and prefetch) without answering: only the failsafe can lift the veil. */
const holdRoom = (page: Page) => page.route(/\/habitacion(\?|$)/, (route) => (route.request().headers()['rsc'] === '1' ? undefined : route.continue()));

/** Pixels of a screenshot that read as the key colour (or its pink halo): strong red and blue, little green. */
async function magentaPixels(page: Page): Promise<number> {
  const { data, info } = await sharp(await page.screenshot()).raw().toBuffer({ resolveWithObject: true });
  let count = 0;
  for (let index = 0; index < data.length; index += info.channels) {
    const r = data[index] ?? 0;
    const g = data[index + 1] ?? 0;
    const b = data[index + 2] ?? 0;
    if (r > 150 && b > 150 && g < 0.55 * Math.min(r, b)) count += 1;
  }
  return count;
}

/** Mean of the colour channels of a screenshot (0 black … 255 white). */
async function meanLevel(png: Buffer): Promise<number> {
  const { data } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  for (const value of data) sum += value;
  return sum / data.length;
}

test.describe('entering the room from the yellow house (D-a)', () => {
  test('clicking the yellow house zooms toward it, opens the warm veil from its window and navigates to /habitacion; the room fades in from the glow and its lamp turns on', async ({ page }) => {
    await recordLeaving(page);
    await openHero(page, sceneQuery(page));
    await label(page).click();
    await expect(page).toHaveURL(/\/habitacion$/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { level: 1, name: /La habitación/ })).toBeVisible();
    expect(await stored(page, 'saw-zoom')).toBe('1');
    // The veil lifts once the room is there (it waits for the room to decode, never long).
    await expect(page.locator('html')).not.toHaveAttribute('data-kitchen-leaving', /.*/, { timeout: 15_000 });
    // Its own transition, not the kitchen's dark curtain: the warm veil, then the arrival fade.
    expect((await stored(page, 'curtains'))?.split(',')).toEqual(['habitacion', 'habitacion-llegada']);
    // The veil opened from a point on the screen (the lit window of the zoomed house).
    const view = page.viewportSize();
    const [x, y] = ((await stored(page, 'veil')) ?? '').split(' ').map((value) => parseFloat(value));
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(view?.width ?? 0);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(view?.height ?? 0);
    // The lamp is on.
    await expect(page.locator('.room-scene')).toHaveAttribute('data-lamp', 'on');
    await expect.poll(() => page.locator('[data-layer="lamp-glow"]').evaluate((glow) => Number(getComputedStyle(glow).opacity))).toBeGreaterThan(0.4);
    await expect(page).toHaveTitle(/La habitación/);
  });

  test('the warm veil is the room’s own: amber from the window, opening as a circle (not the kitchen’s dark fade)', async ({ page }) => {
    await holdRoom(page);
    await openHero(page, '?hud=plegado');
    await label(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-kitchen-leaving', 'habitacion');
    const veil = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement, '::after');
      return { background: style.backgroundImage, animation: style.animationName };
    });
    expect(veil.background).toMatch(/^radial-gradient\(/);
    // Warm from the centre outward: every stop is amber (red over green over blue), never the kitchen's near-black.
    const stops = [...veil.background.matchAll(/rgb\((\d+), (\d+), (\d+)\)/g)].map((stop) => stop.slice(1, 4).map(Number));
    expect(stops.length).toBeGreaterThanOrEqual(3);
    for (const [r = 0, g = 0, b = 0] of stops) expect(r > g && g > b).toBe(true);
    expect(stops[0]?.[0]).toBeGreaterThan(240);
    expect(veil.animation).toBe('veil-open');
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('the room never arrives (request hangs): the veil lifts and the pier comes back with the focus on the yellow label', async ({ page }) => {
    await holdRoom(page);
    await openHero(page, '?hud=plegado');
    await label(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-kitchen-leaving', 'habitacion');
    await expect(page.locator('html')).not.toHaveAttribute('data-kitchen-leaving', /.*/, { timeout: 15_000 });
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('#hero')).not.toHaveAttribute('data-house', /.*/);
    await expect(label(page)).toBeFocused();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('Esc during the trip backs out: the veil goes away and nothing navigates', async ({ page }) => {
    await holdRoom(page);
    await openHero(page, '?hud=plegado');
    await label(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-kitchen-leaving', 'habitacion');
    await page.keyboard.press('Escape');
    await expect(page.locator('#hero')).not.toHaveAttribute('data-house', /.*/);
    await expect(page.locator('html')).not.toHaveAttribute('data-kitchen-leaving', /.*/);
    await page.waitForTimeout(7_000);
    await expect(page).toHaveURL(/\/$/);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('reduced motion: no zoom and no veil, immediate navigation; in the room nothing animates', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await recordLeaving(page);
    await openHero(page, '?hud=plegado');
    await label(page).click();
    await expect(page).toHaveURL(/\/habitacion$/, { timeout: 30_000 });
    expect(await stored(page, 'saw-zoom')).toBeNull();
    expect(await stored(page, 'curtains')).toBeNull();
    await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
    await expect(page.locator('[data-layer="lamp-glow"]')).toHaveCSS('transition-duration', '0s');
    await expect(page.locator('.kwindow-night')).toHaveCSS('transition-duration', '0s');
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
  });

  test('the yellow house no longer opens the «Sobre mí» panel; the keyboard enters too', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    await label(page).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/habitacion$/, { timeout: 30_000 });
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

test.describe('/habitacion', () => {
  test('four painted walls of the room, the caption and the turn buttons round the ring; reduced motion turns at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openRoom(page);
    await expect(page.locator('.kwall')).toHaveCount(4);
    for (const wall of await page.locator('.kwall').all()) await expect(wall.locator('picture > source[type="image/avif"]').first()).toHaveAttribute('srcset', /\/interior\/habitacion\/.+\.avif \d+w/);
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(await yawOf(page)).toBe(0);
    await expect(page.locator('.kroom-where')).toHaveText('Frente · escritorio y ventana');
    await expect(room(page)).toHaveAttribute('aria-label', /^Habitación:/);
    await turnButton(page, 'Ver la cama').click();
    await expect.poll(() => yawOf(page)).toBe(-90);
    await expect(page.locator('.kroom-where')).toHaveText('Pared izquierda · cama');
    await turnButton(page, 'Volver al escritorio').click();
    await turnButton(page, 'Ver los libros').click();
    await expect.poll(() => yawOf(page)).toBe(90);
    await expect(page.locator('.kroom-where')).toHaveText('Pared derecha · libros');
    await turnButton(page, 'Ver la puerta').click();
    await expect.poll(() => yawOf(page)).toBe(180);
    await expect(page.locator('.kroom-where')).toHaveText('Salida · vitrina y puerta');
  });

  test('the arrow keys and a drag turn the view; Home returns to the desk', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openRoom(page);
    await room(page).focus();
    await page.keyboard.press('ArrowRight');
    expect(await yawOf(page)).toBe(4);
    await page.keyboard.press('Home');
    await expect.poll(() => yawOf(page)).toBe(0);
    const view = page.viewportSize();
    if (!view) throw new Error('no viewport');
    await page.mouse.move(view.width / 2, view.height / 2);
    await page.mouse.down();
    await page.mouse.move(view.width / 2 - 120, view.height / 2, { steps: 6 });
    await page.mouse.up();
    expect(await yawOf(page)).toBeLessThan(0);
  });

  test('the room is shown only when the front wall and the window view have decoded', async ({ page }) => {
    await page.goto('/habitacion');
    await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
    const decoded = await page.locator('.kwall[data-wall="frente"] .kwall-flat > picture > img.kwall-image').evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0);
    expect(decoded).toBe(true);
    await expect(page.locator('.kroom-eye')).toHaveCSS('opacity', '1');
  });

  test('the HTML preloads only the front wall and the window view of the hour (AVIF, high priority), from /interior/habitacion/', async ({ request }) => {
    // The e2e server's hour is noon (HERO_SCENE_NOW): the day view.
    const html = await (await request.get('/habitacion')).text();
    const links = [...html.matchAll(/<link rel="preload" as="image"[^>]*>/g)].map((match) => match[0]).filter((link) => link.includes('/interior/'));
    expect(links).toHaveLength(2);
    expect(links.every((link) => link.includes('type="image/avif"') && link.includes('fetchPriority="high"'))).toBe(true);
    expect(links.some((link) => link.includes('imageSrcSet="/interior/habitacion/frente-') && link.includes('imageSizes="max(128vw, 185vh)"'))).toBe(true);
    expect(links.some((link) => link.includes('imageSrcSet="/interior/habitacion/ventana-dia-'))).toBe(true);
    expect(html).toContain('data-night="0.00"');
    // Rendered at the hour: at night the night view is already over the day one in the HTML, so nothing flashes on load.
    expect(await (await request.get('/habitacion?hora=noche')).text()).toContain('data-night="1.00"');
  });

  test('the window shows the day view at ?hora=dia and the night view at ?hora=noche', async ({ page }) => {
    // Still pictures: no fade-in of the room under the measurement.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const brightness: Record<string, number> = {};
    for (const [hora, night] of [['dia', 0], ['noche', 1]] as const) {
      await openRoom(page, `?hora=${hora}`);
      await expect(page.locator('[data-layer="window-view"]')).toHaveAttribute('data-night', night.toFixed(2));
      await expect(page.locator('.kwindow-night')).toHaveCSS('opacity', String(night));
      await allDecoded(page);
      // The upper middle of the screen is the sky and the hills behind the glass, on a desktop and on a phone: lit by day, dark by night.
      const view = page.viewportSize();
      if (!view) throw new Error('no viewport');
      const shot = await page.screenshot({ clip: { x: view.width * 0.4, y: view.height * 0.1, width: view.width * 0.2, height: view.height * 0.15 } });
      brightness[hora] = await meanLevel(shot);
    }
    expect(brightness.dia ?? 0).toBeGreaterThan(70);
    expect(brightness.noche ?? 255).toBeLessThan(60);
    expect((brightness.dia ?? 0) - (brightness.noche ?? 0)).toBeGreaterThan(40);
  });

  test('no magenta of the keyed zones shows on any wall (the window, the screen, the photo frame, the shelf)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openRoom(page, '?hora=dia');
    await allDecoded(page);
    // The owner's portrait in the photo frame (T3) has pink and violet lights of its own: hidden, its box still covers the opening.
    await page.locator('[data-layer="portrait"] img').evaluateAll((images) => images.forEach((img) => img.style.setProperty('visibility', 'hidden')));
    const counts: Record<string, number> = {};
    counts.frente = await magentaPixels(page);
    await turnButton(page, 'Ver la cama').click();
    await expect.poll(() => yawOf(page)).toBe(-90);
    counts.izquierda = await magentaPixels(page);
    await turnButton(page, 'Volver al escritorio').click();
    await turnButton(page, 'Ver los libros').click();
    await expect.poll(() => yawOf(page)).toBe(90);
    counts.derecha = await magentaPixels(page);
    await turnButton(page, 'Ver la puerta').click();
    await expect.poll(() => yawOf(page)).toBe(180);
    counts.salida = await magentaPixels(page);
    expect(counts).toEqual({ frente: 0, izquierda: 0, derecha: 0, salida: 0 });
  });

  test('the door of the exit wall and «Volver al muelle» go back to the pier with the focus on the yellow-house label', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, '?hud=plegado');
    await label(page).click();
    await expect(page).toHaveURL(/\/habitacion$/, { timeout: 30_000 });
    await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
    const back = page.getByRole('link', { name: /Volver al muelle/ });
    await expect(door(page)).toHaveAttribute('href', (await back.getAttribute('href')) ?? 'missing');
    // Reaching the door with the keyboard turns the view to the exit wall.
    await door(page).focus();
    await expect.poll(() => yawOf(page)).toBe(180);
    // On a desktop the door is in view and is clicked; on a phone the exit wall is wider than the screen (the door is reached by turning a
    // little), so there the keyboard opens it.
    if ((page.viewportSize()?.width ?? 0) > 900) await door(page).click();
    else await door(page).press('Enter');
    await expect(page).toHaveURL(/\/$/);
    await expect(label(page)).toBeFocused({ timeout: 15_000 });
    // And «Volver al muelle» does the same.
    await label(page).click();
    await expect(page).toHaveURL(/\/habitacion$/, { timeout: 30_000 });
    await page.getByRole('link', { name: /Volver al muelle/ }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(label(page)).toBeFocused({ timeout: 15_000 });
  });

  test('axe: no critical or serious violations in the room', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openRoom(page);
    const results = await new AxeBuilder({ page }).analyze();
    const blocking = results.violations
      .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
      .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
    expect(blocking).toEqual([]);
  });

  test('the pier never downloads the room: / requests nothing from /interior/habitacion/', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/interior/habitacion/')) asked.push(request.url());
    });
    await openHero(page);
    // Past the first paint, when the pier prefetches the interior routes (code only, never their pictures).
    await page.waitForTimeout(3_000);
    expect(asked).toEqual([]);
  });
});
