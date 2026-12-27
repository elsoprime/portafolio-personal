import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { hud, openHero, sceneQuery } from './hero-helpers';

test.setTimeout(120_000);

// On a phone the open clock would lie over the houses (D-T7, a transient overlay): `sceneQuery` opens the hero with it folded there.

const HOUSES = [
  { index: 0, title: 'Mitos de Chiloé', anchor: 'proyectos' },
  { index: 1, title: 'Sobre mí', anchor: 'sobre-mi' },
  { index: 2, title: 'Galería', anchor: /^(fotos|sobre-mi)$/ },
  { index: 3, title: 'Contacto', anchor: 'contacto' },
] as const;

const label = (page: Page, title: string) => page.locator('#hero .labels').getByRole('button', { name: new RegExp(title) });

/**
 * Click the label and wait for the dialog (the zoom runs first, then the panel opens). The red and the yellow houses' labels no
 * longer open a panel (they navigate to /cocina and /habitacion, see project-kitchen.spec.ts and habitacion.spec.ts): their panels
 * are reached from Galería with "Casa anterior" (once for Sobre mí, twice for the myths).
 */
async function enter(page: Page, title: string) {
  const back = title === 'Mitos de Chiloé' ? 2 : title === 'Sobre mí' ? 1 : 0;
  const via = back > 0 ? 'Galería' : title;
  await label(page, via).click();
  // Generous: in the dev server the lazy panel chunk may still be compiling the first time.
  await expect(page.getByRole('dialog', { name: via })).toBeVisible({ timeout: 30_000 });
  for (let step = 0; step < back; step++) await page.getByRole('button', { name: /Casa anterior/ }).click();
  const dialog = page.getByRole('dialog', { name: title });
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  return dialog;
}

test.describe('house panel', () => {
  for (const house of HOUSES) {
    test(`${house.title}: label opens a modal dialog named by its heading, with the focus on the heading`, async ({ page }) => {
      await openHero(page, sceneQuery(page));
      const dialog = await enter(page, house.title);
      await expect(dialog).toHaveAttribute('aria-modal', 'true');
      await expect(dialog.getByRole('heading', { level: 2, name: house.title })).toBeFocused();
      await expect(page.locator('#hero')).toHaveAttribute('data-house', String(house.index));
      await expect(dialog.getByRole('button', { name: /Salir/ })).toBeVisible();
      await expect(dialog.getByRole('button', { name: /Casa anterior/ })).toBeVisible();
      await expect(dialog.getByRole('button', { name: /Casa siguiente/ })).toBeVisible();
    });
  }

  test('Esc closes the panel and the focus returns to the label that opened it', async ({ page }) => {
    await openHero(page, sceneQuery(page));
    await enter(page, 'Galería');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('#hero')).not.toHaveAttribute('data-house', /.*/);
    await expect(label(page, 'Galería')).toBeFocused();
  });

  test('"Salir" closes it too, and the page scrolls again', async ({ page }) => {
    await openHero(page, sceneQuery(page));
    const dialog = await enter(page, 'Contacto');
    await expect(page.locator('html')).toHaveAttribute('data-house-open', '');
    await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
    await dialog.getByRole('button', { name: /Salir/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-house-open', /.*/);
    await expect(label(page, 'Contacto')).toBeFocused();
  });

  test('previous and next house move around the four houses', async ({ page }) => {
    await openHero(page, sceneQuery(page));
    const dialog = await enter(page, 'Mitos de Chiloé');
    await expect(page.locator('#hero')).toHaveAttribute('data-house', '0');
    await dialog.getByRole('button', { name: /Casa siguiente/ }).click();
    await expect(page.getByRole('dialog', { name: 'Sobre mí' })).toBeVisible();
    await expect(page.locator('#hp-title')).toBeFocused();
    await expect(page.locator('#hero')).toHaveAttribute('data-house', '1');
    await page.getByRole('button', { name: /Casa anterior/ }).click();
    await page.getByRole('button', { name: /Casa anterior/ }).click();
    await expect(page.getByRole('dialog', { name: 'Contacto' })).toBeVisible();
    await page.getByRole('button', { name: /Casa siguiente/ }).click();
    await expect(page.getByRole('dialog', { name: 'Mitos de Chiloé' })).toBeVisible();
    // Back out: the focus goes back to the label that first opened the house.
    await page.keyboard.press('Escape');
    await expect(label(page, 'Galería')).toBeFocused();
  });

  test('the myths panel enters the kitchen from house navigation', async ({ page }) => {
    await openHero(page, sceneQuery(page));
    const dialog = await enter(page, 'Mitos de Chiloé');
    await expect(dialog.locator('.object-card')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Entrar a la cocina' }).click();
    await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
  });

  test('?casa=3 opens Galería on load; an invalid value is ignored', async ({ page }) => {
    await page.goto('/?casa=3');
    // Generous: in the dev server the lazy panel chunk may still be compiling the first time.
    await expect(page.getByRole('dialog', { name: 'Galería' })).toBeVisible({ timeout: 30_000 });
    await page.goto('/?casa=9');
    await expect(page.locator('#hero .hotspot').first()).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('the content is the published content: myths, about, photos or the empty state, GitHub only', async ({ page }) => {
    const response = await page.request.get(`${process.env.STRAPI_URL ?? 'http://localhost:1337'}/api/mitos`);
    expect(response.ok()).toBe(true);
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || !('data' in payload) || !Array.isArray(payload.data)) throw new Error('Invalid myth collection');
    const names = payload.data.map((row: unknown) => {
      if (!row || typeof row !== 'object' || !('nombre' in row) || typeof row.nombre !== 'string') throw new Error('Invalid myth row');
      return row.nombre;
    });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-hero-tone', /.+/);
    const photos = await page.locator('#fotos .shot').count();

    const projects = await enter(page, 'Mitos de Chiloé');
    await expect(projects.locator('.object-card')).toHaveCount(0);
    await expect(projects.locator('ul[aria-label="Mitos publicados"] li')).toHaveText(names);
    await expect(projects.getByRole('button', { name: 'Entrar a la cocina' })).toBeVisible();
    await projects.getByRole('button', { name: /Salir/ }).click();

    const about = await enter(page, 'Sobre mí');
    await expect(about.locator('.hp-body p').first()).toContainText(/\S/);
    await about.getByRole('button', { name: /Salir/ }).click();

    const gallery = await enter(page, 'Galería');
    if (photos > 0) await expect(gallery.locator('.photo-list li')).toHaveCount(photos);
    else await expect(gallery).toContainText('Aún no hay fotos publicadas. Pronto las vas a ver aquí.');
    await gallery.getByRole('button', { name: /Salir/ }).click();

    const contact = await enter(page, 'Contacto');
    await expect(contact.getByRole('link')).toHaveCount(2); // GitHub + "Ver sección completa"
    await expect(contact.getByRole('link', { name: /github\.com\/elsoprime/ })).toHaveAttribute('href', 'https://github.com/elsoprime');
    await expect(contact.locator('a[href^="mailto:"], a[href*="linkedin"]')).toHaveCount(0);
  });

  test('"Ver sección completa" leaves the house and scrolls to the section', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, sceneQuery(page));
    const dialog = await enter(page, 'Sobre mí');
    await dialog.getByRole('link', { name: /Ver sección completa/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/#sobre-mi$/);
    await expect.poll(async () => (await page.locator('#sobre-mi').boundingBox())?.y ?? 9999).toBeLessThan(400);
  });

  test('a navbar link still scrolls to its section and closes the panel', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, sceneQuery(page));
    // Over the Hero the bar hides its links (M6.3 S4): with a house entered over it they are not there at all.
    await enter(page, 'Galería');
    await expect(page.getByRole('navigation', { name: 'Principal' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Past the Hero the bar is there: a house entered from the console, then one of its links.
    await page.evaluate(() => window.scrollTo({ top: (document.querySelector<HTMLElement>('#hero')?.offsetHeight ?? 0) - 60, behavior: 'instant' }));
    await expect(page.locator('.navbar')).toHaveClass(/\bsolid\b/);
    await page.keyboard.press('`');
    const input = page.getByRole('textbox', { name: /esteban@ancud/ });
    await expect(input).toBeFocused({ timeout: 30_000 });
    await input.fill('cd galeria');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Galería' })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: /Proyectos/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/#proyectos$/);
    await expect.poll(async () => (await page.locator('#proyectos').boundingBox())?.y ?? 9999).toBeLessThan(400);
  });

  test('the picture zooms toward the house before the panel opens', async ({ page }) => {
    await openHero(page, sceneQuery(page));
    await enter(page, 'Galería');
    const scale = await page.locator('#hero .stage').evaluate((stage) => new DOMMatrix(getComputedStyle(stage).transform).a);
    expect(scale).toBeGreaterThan(1.5);
    await page.keyboard.press('Escape');
    await expect.poll(() => page.locator('#hero .stage').evaluate((stage) => new DOMMatrix(getComputedStyle(stage).transform).a)).toBeCloseTo(1, 2);
  });

  test('reduced motion: no zoom, the panel just appears and nothing animates', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, sceneQuery(page));
    await enter(page, 'Galería');
    await expect(page.locator('#hero .stage')).toHaveCSS('transform', 'none');
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
  });

  test('the HUD never covers the panel', async ({ page }) => {
    await openHero(page, sceneQuery(page));
    const dialog = await enter(page, 'Sobre mí');
    await expect.poll(() => dialog.evaluate((node) => node.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
    const view = page.viewportSize();
    const panel = await dialog.boundingBox();
    expect(panel).not.toBeNull();
    if (!panel || !view) return;
    expect(panel.y).toBeGreaterThanOrEqual(0);
    expect(panel.y + panel.height).toBeLessThanOrEqual(view.height);
    const bar = hud(page);
    if (await bar.isVisible()) {
      const box = await bar.boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        const apart = box.y >= panel.y + panel.height || box.y + box.height <= panel.y || box.x >= panel.x + panel.width || box.x + box.width <= panel.x;
        expect(apart).toBe(true);
      }
    }
    // Whatever is on top at the middle of the panel is the panel itself.
    const top = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('.house-panel') !== null, { x: panel.x + panel.width / 2, y: panel.y + panel.height / 2 });
    expect(top).toBe(true);
  });

  test('on a phone the panel is a bottom sheet and the HUD is hidden', async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile');
    await openHero(page, sceneQuery(page));
    const dialog = await enter(page, 'Mitos de Chiloé');
    await expect(hud(page)).toBeHidden();
    const view = page.viewportSize();
    if (!view) return;
    // The sheet slides up when it opens: wait until it has settled on the bottom edge (10 px margin).
    await expect.poll(async () => Math.round(((await dialog.boundingBox())?.y ?? 0) + ((await dialog.boundingBox())?.height ?? 0))).toBe(view.height - 10);
    expect((await dialog.boundingBox())?.height ?? 0).toBeLessThanOrEqual(view.height * 0.58 + 1);
  });

  for (const key of ['Tab', 'Shift+Tab'] as const) {
    test(`${key} keeps the focus inside the open panel, round and round`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openHero(page, sceneQuery(page));
      const dialog = await enter(page, 'Contacto');
      const stops = await dialog.locator('a[href], button:not([disabled]), [tabindex="0"]').count();
      const seen = new Set<string>();
      // Twice around: every step lands inside the dialog, including the wrap from the last control to the first (or back).
      for (let step = 0; step < stops * 2 + 2; step++) {
        await page.keyboard.press(key);
        const where = await page.evaluate(() => {
          const active = document.activeElement;
          return { inside: active?.closest('[role="dialog"]') !== null && active !== null, name: active ? `${active.tagName}:${active.textContent?.trim().slice(0, 30) ?? ''}` : '' };
        });
        expect(where.inside, `${key} step ${step + 1} left the dialog`).toBe(true);
        seen.add(where.name);
      }
      // Every control is reached, links included (WebKit skips links on Tab by default).
      expect(seen.size, 'the focus visits every control of the panel').toBe(stops);
    });
  }

  for (const house of HOUSES) {
    test(`axe: no critical or serious violations with ${house.title} open`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openHero(page, sceneQuery(page));
      await enter(page, house.title);
      const results = await new AxeBuilder({ page }).analyze();
      const blocking = results.violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
      expect(blocking).toEqual([]);
    });
  }
});
