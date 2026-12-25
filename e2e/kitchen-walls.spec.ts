import { expect, test, type Page } from '@playwright/test';
import { openHero } from './hero-helpers';
import { KITCHEN_DOOR, KITCHEN_SHELVES, KITCHEN_WINDOW } from '../src/lib/kitchen-walls';

test.setTimeout(120_000);

/**
 * Cocina definitiva (T2): the four painted walls as pictures on the 3D box, the layers on them (carvings, the Caleuche, prints, photos,
 * the door) and how they load. Everything is read through the page: roles and names, hrefs, navigation, focus, request URLs and headers.
 */

const label = (page: Page) => page.locator('#hero .labels').getByRole('button', { name: /Proyectos/ });
const room = (page: Page) => page.locator('.kroom');
const yawOf = async (page: Page): Promise<number> => Number(await room(page).getAttribute('data-yaw'));
const turnButton = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const door = (page: Page) => page.getByRole('link', { name: 'Puerta: salir al muelle' });

async function openKitchen(page: Page, query = ''): Promise<void> {
  await page.goto(`/cocina${query}`);
  await expect(page.getByRole('heading', { level: 1, name: /La cocina/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
}

test.describe('the door of the exit wall (S4)', () => {
  test('clicking the door goes to the pier exactly like «Volver al muelle», and the focus lands on the red-house label', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    await label(page).click();
    await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
    await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
    // The button stays, and the door leads to the same place.
    const back = page.getByRole('link', { name: /Volver al muelle/ });
    await expect(back).toBeVisible();
    await expect(door(page)).toHaveAttribute('href', (await back.getAttribute('href')) ?? 'missing');
    await turnButton(page, 'Ver el telar').click();
    await turnButton(page, 'Ver la puerta').click();
    await expect.poll(() => yawOf(page)).toBe(180);
    await expect(door(page)).toBeVisible();
    await door(page).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(label(page)).toBeFocused({ timeout: 15_000 });
  });

  test('the door is where it is painted: over the leaf of the exit wall, in the view when the visitor faces that wall', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page);
    await turnButton(page, 'Ver el telar').click();
    await turnButton(page, 'Ver la puerta').click();
    await expect.poll(() => yawOf(page)).toBe(180);
    const wall = await page.locator('.kwall[data-wall="salida"] .kwall-flat').boundingBox();
    const link = await door(page).boundingBox();
    if (!wall || !link) throw new Error('no boxes');
    const { rect } = KITCHEN_DOOR;
    // The wall is seen from inside and turned about: the link's place on it is measured from the wall's own box (facing it, the box is the picture).
    expect(Math.abs((link.width / wall.width) * 100 - rect.w)).toBeLessThan(1.5);
    expect(Math.abs((link.height / wall.height) * 100 - rect.h)).toBeLessThan(1.5);
    const view = page.viewportSize();
    if (!view) throw new Error('no viewport');
    expect(link.x + link.width / 2).toBeGreaterThan(view.width * 0.2);
    expect(link.x + link.width / 2).toBeLessThan(view.width * 0.8);
  });
});

test.describe('the layers on the walls', () => {
  test('the Caleuche stands on the top shelf of the bookcase: an image with its text, not a button, above the carvings', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page, '?repisa=demo');
    await turnButton(page, 'Ver las tallas').click();
    await expect.poll(() => yawOf(page)).toBe(-90);
    const caleuche = page.getByRole('img', { name: 'El Caleuche, barco dentro de una botella sobre un soporte de alerce' });
    await expect(caleuche).toBeVisible();
    await expect.poll(() => caleuche.evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0)).toBe(true);
    expect(await caleuche.evaluate((img) => (img instanceof HTMLImageElement ? img.currentSrc : ''))).toMatch(/\/interior\/cocina\/caleuche-\d+\.[0-9a-f]{8}\.avif$/);
    // Decoration with a text: no button, no link, no tab stop around it.
    expect(await caleuche.evaluate((img) => ({ interactive: img.closest('button, a, [tabindex]:not(.kroom)') !== null, tab: img.getAttribute('tabindex') }))).toEqual({ interactive: false, tab: null });
    // Standing on the top shelf: above every carving, which stand on the shelves below.
    const bottle = await caleuche.boundingBox();
    if (!bottle) throw new Error('no bottle box');
    const carvings = page.locator('.kitchen-hotspot');
    const count = await carvings.count();
    test.skip(count < 1, 'the CMS holds no project to put on the shelf');
    for (const box of await carvings.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().top))) expect(bottle.y + bottle.height).toBeLessThanOrEqual(box + 2);
    // The top shelf is the first of four: its plank is the first quarter of the bookcase's height.
    expect(KITCHEN_SHELVES[0]?.purpose).toBe('caleuche');
  });

  test('the four photos of Chiloé hang in their frames with their text, apart from the myth prints', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page);
    await turnButton(page, 'Ver las tallas').click();
    await expect.poll(() => yawOf(page)).toBe(-90);
    for (const name of [/Corcovado/, /Pudeto/, /Achao/, /Dalcahue/]) {
      const photo = page.getByRole('img', { name });
      await expect(photo, String(name)).toHaveCount(1);
      await expect.poll(() => photo.evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0)).toBe(true);
      expect(await photo.evaluate((img) => (img instanceof HTMLImageElement ? img.currentSrc : ''))).toMatch(/\/interior\/cocina\/marco-[a-z]+\.[0-9a-f]{8}\.avif$/);
      // Not a button: photos are decoration with a text.
      expect(await photo.evaluate((img) => img.closest('button, a, [tabindex]:not(.kroom)') !== null)).toBe(false);
    }
  });

  test('the view of the window is a layer of its own behind the glass of the front wall, at the measured place (D2)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page);
    const front = await page.locator('.kwall[data-wall="frente"] .kwall-flat').boundingBox();
    const view = page.locator('.kwindow');
    const box = await view.boundingBox();
    if (!front || !box) throw new Error('no boxes');
    const { rect } = KITCHEN_WINDOW;
    // Facing the wall the layer is where the manifest measured the window (within a percent: the layer is 2 units behind the wall).
    expect(Math.abs(((box.x - front.x) / front.width) * 100 - rect.x)).toBeLessThan(1);
    expect(Math.abs(((box.y - front.y) / front.height) * 100 - rect.y)).toBeLessThan(1);
    expect(Math.abs((box.width / front.width) * 100 - rect.w)).toBeLessThan(1);
    expect(Math.abs((box.height / front.height) * 100 - rect.h)).toBeLessThan(1);
    const image = view.locator('img');
    await expect.poll(() => image.evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0)).toBe(true);
    // Decoration: hidden from assistive tech.
    await expect(view).toHaveAttribute('aria-hidden', 'true');
  });
});

test.describe('how the walls load', () => {
  const HASHED = /\/interior\/cocina\/[a-z-]+(?:-\d+)?\.[0-9a-f]{8}\.(avif|webp)$/;

  test('the HTML preloads the front wall and the window view (AVIF, high priority, with the srcset and sizes of the pictures)', async ({ request }) => {
    const html = await (await request.get('/cocina')).text();
    const links = [...html.matchAll(/<link rel="preload" as="image"[^>]*>/g)].map((match) => match[0]);
    const front = links.find((link) => link.includes('imageSrcSet="/interior/cocina/frente-'));
    expect(front, 'preload of the front wall').toBeDefined();
    expect(front).toContain('type="image/avif"');
    expect(front).toContain('fetchPriority="high"');
    expect(front).toContain('imageSizes="max(128vw, 185vh)"');
    expect(front).toMatch(/960w, \/interior\/cocina\/frente-1600\.[0-9a-f]{8}\.avif 1600w, .*2560w, .*3840w"/);
    expect(links.some((link) => link.includes('imageSrcSet="/interior/cocina/ventana-vista-') && link.includes('fetchPriority="high"'))).toBe(true);
    // Only the front and the view are preloaded (the other walls load with the document at low priority).
    expect(links.filter((link) => link.includes('/interior/cocina/'))).toHaveLength(2);
  });

  test('the four walls arrive as hashed AVIF at one width each, immutable for a year; the front is asked once; no old plate, no canvas', async ({ page }) => {
    const seen = new Map<string, { status: number; cache: string; bytes: number }>();
    const plates: string[] = [];
    page.on('response', async (response) => {
      const url = new URL(response.url());
      if (/cocina-sin-tallas/.test(url.pathname)) plates.push(url.pathname);
      if (!url.pathname.startsWith('/interior/cocina/')) return;
      const body = await response.body().catch(() => Buffer.alloc(0));
      seen.set(url.pathname, { status: response.status(), cache: response.headers()['cache-control'] ?? '', bytes: body.length });
    });
    await openKitchen(page, '?repisa=demo');
    // Let the low-priority walls and layers finish.
    await expect.poll(() => [...seen.keys()].filter((name) => /\/(izquierda|derecha|salida)-\d+\./.test(name)).length, { timeout: 30_000 }).toBe(3);
    await page.waitForTimeout(1500);
    for (const [name, response] of seen) {
      expect(name, name).toMatch(HASHED);
      expect(response.status, name).toBe(200);
      expect(response.cache, name).toBe('public, max-age=31536000, immutable');
      // Chromium takes the AVIF: the WebP fallbacks are for browsers that cannot.
      expect(name, name).toMatch(/\.avif$/);
    }
    const walls = [...seen].filter(([name]) => /\/(frente|izquierda|derecha|salida)-\d+\./.test(name));
    expect(walls).toHaveLength(4);
    const front = walls.find(([name]) => name.includes('/frente-'));
    expect(front?.[1].bytes ?? Infinity).toBeLessThan(400_000);
    expect(walls.reduce((sum, [, response]) => sum + response.bytes, 0)).toBeLessThan(1_500_000);
    expect(plates).toEqual([]);
    await expect(page.locator('canvas')).toHaveCount(0);
  });

  test('the front wall is requested before the other three, which wait at low priority', async ({ page }) => {
    const order: string[] = [];
    page.on('request', (request) => {
      const match = /\/interior\/cocina\/(frente|izquierda|derecha|salida)-\d+\./.exec(request.url());
      if (match?.[1]) order.push(match[1]);
    });
    await openKitchen(page);
    await expect.poll(() => new Set(order).size, { timeout: 30_000 }).toBe(4);
    expect(order[0]).toBe('frente');
    // The picture of each side wall says so: low priority, loaded with the page (not lazily).
    for (const wall of ['izquierda', 'derecha', 'salida']) {
      const image = page.locator(`.kwall[data-wall="${wall}"] .kwall-flat > picture > img.kwall-image`);
      await expect(image).toHaveAttribute('fetchpriority', 'low');
      await expect(image).toHaveAttribute('loading', 'eager');
    }
    await expect(page.locator('.kwall[data-wall="frente"] .kwall-flat > picture > img.kwall-image')).toHaveAttribute('fetchpriority', 'high');
  });

  test('the room is shown only when the front wall has decoded: the room starts hidden and the picture is complete when it appears', async ({ page }) => {
    await page.goto('/cocina');
    await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
    const decoded = await page.locator('.kwall[data-wall="frente"] .kwall-flat > picture > img.kwall-image').evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0);
    expect(decoded).toBe(true);
    await expect(page.locator('.kroom-eye')).toHaveCSS('opacity', '1');
  });

  test('no long task after the room appears (the canvas synthesis that froze the page ~0.5 s is gone)', async ({ page }) => {
    await page.addInitScript(() => {
      const tasks: { start: number; duration: number }[] = [];
      Reflect.set(window, '__tasks', tasks);
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) tasks.push({ start: entry.startTime, duration: entry.duration });
      }).observe({ type: 'longtask', buffered: true });
    });
    await openKitchen(page);
    const readyAt = await page.evaluate(() => performance.now());
    await page.waitForTimeout(2500);
    const tasks = await page.evaluate((): { start: number; duration: number }[] => {
      const value: unknown = Reflect.get(window, '__tasks');
      return Array.isArray(value) ? value.map((task) => ({ start: Number(Reflect.get(task, 'start')), duration: Number(Reflect.get(task, 'duration')) })) : [];
    });
    // The dev server loads the Next.js devtools overlay (`next-devtools_index_*.js`) async, and evaluating it is one ~90-150 ms task that starts
    // 20-40 ms after the chunk arrives (measured with a trace, .atl/cocina-definitiva/long-task-dev.md): framework work the dev server adds, and
    // the page cannot work without the chunk. `next build && next start` has no such chunk and no long task at all. Only a task that starts
    // right after that chunk finished downloading is let through; any other long task, however short, still fails, and the threshold is not touched.
    const devtoolsEnd = await page.evaluate((): number[] => performance.getEntriesByType('resource').flatMap((entry) => (entry instanceof PerformanceResourceTiming && entry.name.includes('next-devtools') ? [entry.responseEnd] : [])));
    const evaluatingDevtools = (task: { start: number }) => devtoolsEnd.some((end) => task.start >= end - 10 && task.start <= end + 80);
    const after = tasks.filter((task) => task.start > readyAt - 400 && !evaluatingDevtools(task));
    expect(after, `long tasks from the moment the room appeared: ${JSON.stringify(after)}`).toEqual([]);
  });
});
