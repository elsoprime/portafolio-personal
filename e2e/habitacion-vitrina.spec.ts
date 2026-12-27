import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import sharp from 'sharp';
import { z } from 'zod';
import { VITRINA_ORDER } from '../src/lib/room-vitrina';

test.setTimeout(120_000);

/**
 * The vitrina de triunfos of the room (habitación T2, S1, D7, D-d, D8): one painted object per project standing on the glass shelves of the
 * exit wall, each a button named after its Strapi project that opens the ficha with the project's detail, «Anterior / Siguiente» around the
 * vitrina, Esc and the backdrop closing it back to the object.
 */

const room = (page: Page) => page.locator('.kroom');
const yawOf = async (page: Page): Promise<number> => Number(await room(page).getAttribute('data-yaw'));
const trophies = (page: Page) => page.locator('.kwall[data-wall="salida"]').getByRole('button', { name: /^Vitrina: / });
const ficha = (page: Page) => page.getByRole('dialog');
const fichaTitle = (page: Page) => ficha(page).getByRole('heading', { level: 2 });

/** The titles the vitrina must show: the mapped objects (in the vitrina's order) whose project Strapi publishes. */
async function expectedTitles(request: APIRequestContext): Promise<string[]> {
  const response = await request.get(`${process.env.STRAPI_URL ?? 'http://localhost:1337'}/api/projects?pagination[pageSize]=100`);
  expect(response.ok(), 'the vitrina compares with the published projects of the local Strapi').toBe(true);
  const { data } = z.object({ data: z.array(z.object({ slug: z.string(), title: z.string() })) }).parse(await response.json());
  return VITRINA_ORDER.flatMap((slug) => data.filter((project) => project.slug === slug).map((project) => project.title));
}

/**
 * Opens the room facing the vitrina: the exit wall by its turn buttons; on a phone the wall is wider than the screen (a quarter shows) and the
 * vitrina stands on its right side, so the view turns 28° more with the arrow keys.
 */
async function faceVitrina(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/habitacion');
  await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Ver los libros', exact: true }).click();
  await page.getByRole('button', { name: 'Ver la puerta', exact: true }).click();
  await expect.poll(() => yawOf(page)).toBe(180);
  if ((page.viewportSize()?.width ?? 0) < 900) {
    await room(page).focus();
    for (let turn = 0; turn < 7; turn += 1) await page.keyboard.press('ArrowRight');
    // The room keeps the yaw in (-180, 180]: 208° reads -152°.
    await expect.poll(() => yawOf(page)).toBe(-152);
  }
  await expect
    .poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.kwall[data-wall="salida"] img')].every((img) => img.complete && img.naturalWidth > 0)), { timeout: 30_000 })
    .toBe(true);
}

/** Pixels of a PNG that read as the key colour (or its pink halo): strong red and blue, little green. */
async function magentaPixels(png: Buffer): Promise<number> {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  let count = 0;
  for (let index = 0; index < data.length; index += info.channels) {
    const r = data[index] ?? 0;
    const g = data[index + 1] ?? 0;
    const b = data[index + 2] ?? 0;
    if (r > 150 && b > 150 && g < 0.55 * Math.min(r, b)) count += 1;
  }
  return count;
}

test.describe('the vitrina de triunfos (T2)', () => {
  test('one object per published project with an object, named «Vitrina: <title>» in the vitrina’s order, AVIF and WebP 320/640; reaching one with the keyboard turns the view to the exit wall', async ({ page, request }) => {
    const titles = await expectedTitles(request);
    expect(titles.length).toBeGreaterThan(0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/habitacion');
    await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
    await expect(trophies(page)).toHaveCount(titles.length);
    expect(await trophies(page).evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')))).toEqual(titles.map((title) => `Vitrina: ${title}`));
    for (const trophy of await trophies(page).all()) {
      await expect(trophy.locator('source[type="image/avif"]')).toHaveAttribute('srcset', /^\/interior\/habitacion\/objeto-.+-320\.\w+\.avif 320w, \/interior\/habitacion\/objeto-.+-\d+\.\w+\.avif \d+w$/);
      await expect(trophy.locator('source[type="image/webp"]')).toHaveAttribute('srcset', /\.webp 320w, .+\.webp \d+w$/);
      await expect(trophy).toHaveAttribute('aria-haspopup', 'dialog');
    }
    expect(await yawOf(page)).toBe(0);
    await trophies(page).first().focus();
    await expect.poll(() => yawOf(page)).toBe(180);
  });

  test('the objects stand inside the painted vitrina, in view when facing it, with the warm glow on hover', async ({ page }) => {
    await faceVitrina(page);
    const view = page.viewportSize();
    if (!view) throw new Error('no viewport');
    for (const trophy of await trophies(page).all()) {
      const box = await trophy.boundingBox();
      if (!box) throw new Error('an object has no box');
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(view.width);
      expect(box.y + box.height).toBeLessThanOrEqual(view.height);
      expect(box.height).toBeGreaterThan(24);
    }
    const first = trophies(page).first();
    await first.hover();
    // The kitchen carvings' glow: a warm amber halo and a little brightness.
    await expect(first).toHaveCSS('filter', /drop-shadow\(rgba\(255, 176, 80, 0\.\d+\) 0px 0px 7px\) brightness\(1\.1\)/);
  });

  test('no magenta around the objects (keyed edges, no pink halo)', async ({ page }) => {
    await faceVitrina(page);
    const counts: Record<string, number> = {};
    for (const trophy of await trophies(page).all()) {
      const box = await trophy.boundingBox();
      if (!box) throw new Error('an object has no box');
      const pad = 10;
      counts[(await trophy.getAttribute('aria-label')) ?? '?'] = await magentaPixels(await page.screenshot({ clip: { x: box.x - pad, y: box.y - pad, width: box.width + pad * 2, height: box.height + pad * 2 } }));
    }
    expect(Object.values(counts).length).toBeGreaterThan(0);
    expect(Object.values(counts).every((count) => count === 0), JSON.stringify(counts)).toBe(true);
  });

  test('clicking an object opens its ficha (the object large, «Vitrina de triunfos», the title and the project detail); «Anterior / Siguiente» walk the vitrina and wrap; Esc closes it back to the object shown', async ({ page, request }) => {
    const titles = await expectedTitles(request);
    await faceVitrina(page);
    await trophies(page).first().click();
    await expect(ficha(page)).toBeVisible();
    await expect(ficha(page)).toHaveAttribute('aria-modal', 'true');
    await expect(ficha(page)).toHaveAccessibleName(titles[0] ?? 'missing');
    await expect(ficha(page).getByText('Vitrina de triunfos', { exact: true })).toBeVisible();
    await expect(fichaTitle(page)).toBeFocused();
    await expect(ficha(page).getByRole('img', { name: `Objeto de la vitrina: ${titles[0]}` })).toBeVisible();
    // ProjectDetail: the preview (or its illustration), the badge and excerpt, the technologies.
    await expect(ficha(page).locator('.object-preview')).toBeVisible();
    await expect(ficha(page).locator('.mini .badge')).toBeVisible();
    await expect(ficha(page).getByRole('list', { name: 'Tecnologías' })).toBeVisible();
    // No myth and no relief: this is not the kitchen's ficha.
    await expect(ficha(page).locator('.ficha-myth, .ficha-figure')).toHaveCount(0);
    await expect(trophies(page).first()).toHaveAttribute('aria-expanded', 'true');

    const next = ficha(page).getByRole('button', { name: 'Siguiente' });
    const previous = ficha(page).getByRole('button', { name: 'Anterior' });
    for (const title of [...titles.slice(1), titles[0]]) {
      await next.click();
      await expect(fichaTitle(page)).toHaveText(title ?? 'missing');
    }
    // Back from the first wraps to the last, by keyboard: the focus stays on the button.
    await previous.focus();
    await page.keyboard.press('Enter');
    await expect(fichaTitle(page)).toHaveText(titles[titles.length - 1] ?? 'missing');
    await expect(previous).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(ficha(page)).toHaveCount(0);
    await expect(trophies(page).last()).toBeFocused();
    await expect(trophies(page).last()).toHaveAttribute('aria-expanded', 'false');
  });

  test('the ficha keeps the focus inside (Tab wraps) and the backdrop closes it back to the object', async ({ page }) => {
    await faceVitrina(page);
    const second = trophies(page).nth(1);
    await second.click();
    await expect(ficha(page)).toBeVisible();
    for (let step = 0; step < 14; step += 1) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null)).toBe(true);
    }
    await page.mouse.click(4, 4);
    await expect(ficha(page)).toHaveCount(0);
    await expect(second).toBeFocused();
  });

  test('axe: no critical or serious violations with the ficha open', async ({ page }) => {
    await faceVitrina(page);
    await trophies(page).first().click();
    await expect(ficha(page)).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    const blocking = results.violations
      .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
      .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
    expect(blocking).toEqual([]);
  });

  test('reduced motion: the glass shine stays still on hover and nothing animates, with the ficha open too', async ({ page }) => {
    await faceVitrina(page);
    await trophies(page).first().hover();
    const shine = page.locator('[data-layer="vitrina-shine"]');
    expect(await shine.evaluate((element) => getComputedStyle(element, '::before').transitionDuration.split(',').every((value) => value.trim() === '0s'))).toBe(true);
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
    await trophies(page).first().click();
    await expect(ficha(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
  });

  test('with motion, hovering an object sends the shine across the glass', async ({ page }) => {
    await faceVitrina(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const shine = page.locator('[data-layer="vitrina-shine"]');
    const offset = (): Promise<string> => shine.evaluate((element) => getComputedStyle(element, '::before').transform);
    const resting = await offset();
    await trophies(page).first().hover();
    await expect.poll(offset).not.toBe(resting);
    await expect.poll(() => shine.evaluate((element) => getComputedStyle(element, '::before').opacity)).toBe('1');
  });
});
