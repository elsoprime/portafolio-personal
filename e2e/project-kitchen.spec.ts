import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openHero } from './hero-helpers';

test.setTimeout(120_000);

/**
 * La cocina sureña (S1–S4, L6): the red house of the pier zooms and navigates to the /cocina route, where each carved
 * figure is a project. Houses 2-4 keep their panel (house-panel.spec.ts). The populated shelf uses the dev-only
 * `?repisa=demo` test data, never real assignments, and nothing here depends on what the CMS has published.
 */

/** S7 texts of the two carvings painted on the shelf, verbatim (the Camahueto has no plaza until T2h). */
const SHELF_MYTHS = {
  trauco: 'Duende de los bosques de Chiloé, pequeño y recio, vestido de quilineja y con un hacha de piedra, el pahueldún. Con tres golpes derriba un árbol y con la mirada puede torcer a quien se le cruza en el monte.',
  pincoya: 'Espíritu del mar, de cabellos largos y dorados. Si danza mirando al mar, la marea trae peces y mariscos; si danza hacia la costa, anuncia escasez. Protege a los pescadores y devuelve a la orilla a los náufragos.',
} as const;

const label = (page: Page) => page.locator('#hero .labels').getByRole('button', { name: /Proyectos/ });
/** The console's only visible opener (botones-pala-dalca, S7): the hero «Abrir consola» on a desktop, the navbar one on a phone. */
const consoleOpener = (page: Page) => ((page.viewportSize()?.width ?? 0) > 900 ? page.locator('#hero') : page.getByRole('banner')).getByRole('button', { name: /Abrir consola/ });
const hotspots = (page: Page) => page.locator('.kitchen-hotspot');

/** Records what the pier did before leaving: the zoom variables on the hero and the dark curtain. Survives the navigation. */
async function recordLeaving(page: Page): Promise<void> {
  await page.addInitScript(() => {
    new MutationObserver((records) => {
      for (const record of records) {
        const target = record.target;
        if (!(target instanceof HTMLElement)) continue;
        if (target === document.documentElement && target.hasAttribute('data-kitchen-leaving')) sessionStorage.setItem('saw-curtain', '1');
        if (target.id === 'hero' && target.style.getPropertyValue('--zs')) sessionStorage.setItem('saw-zoom', '1');
      }
    }).observe(document, { attributes: true, subtree: true });
  });
}
const saw = (page: Page, key: 'saw-curtain' | 'saw-zoom') => page.evaluate((name) => sessionStorage.getItem(name), key);

async function openKitchen(page: Page, query = ''): Promise<void> {
  await page.goto(`/cocina${query}`);
  await expect(page.getByRole('heading', { level: 1, name: /La cocina/ })).toBeVisible({ timeout: 30_000 });
}

test.describe('entering the kitchen from the red house', () => {
  test('clicking the red house zooms toward it and navigates to /cocina with the scene', async ({ page }) => {
    await recordLeaving(page);
    await openHero(page);
    await label(page).click();
    await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
    await expect(page.locator('.kitchen-scene')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: /La cocina/ })).toBeVisible();
    expect(await saw(page, 'saw-zoom')).toBe('1');
    expect(await saw(page, 'saw-curtain')).toBe('1');
    // The curtain of the transition lifts once the kitchen is there.
    await expect(page.locator('html')).not.toHaveAttribute('data-kitchen-leaving', /.*/);
    await expect(page).toHaveTitle(/La cocina/);
  });

  /** Holds every RSC request for /cocina (navigation and prefetch) without answering: Next does not fall back to a full page load, so only the failsafe can lift the curtain. */
  const holdKitchen = (page: Page) => page.route(/\/cocina(\?|$)/, (route) => (route.request().headers()['rsc'] === '1' ? undefined : route.continue()));
  /** The navigation's own RSC request for /cocina (prefetches carry `next-router-prefetch`): the trip has really started. */
  const kitchenNavigation = (page: Page) =>
    page.waitForRequest((request) => {
      const headers = request.headers();
      return /\/cocina(\?|$)/.test(request.url()) && headers['rsc'] === '1' && !('next-router-prefetch' in headers);
    });

  test('the kitchen never arrives (request hangs): the curtain lifts and the pier comes back', async ({ page }) => {
    await holdKitchen(page);
    await openHero(page);
    await label(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-kitchen-leaving', '');
    await expect(page.locator('html')).not.toHaveAttribute('data-kitchen-leaving', /.*/, { timeout: 15_000 });
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('#hero')).not.toHaveAttribute('data-house', /.*/);
    await expect(label(page)).toBeFocused();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('backing out with Esc cancels the failsafe: a house entered afterwards stays open', async ({ page }) => {
    await holdKitchen(page);
    await openHero(page);
    const navigation = kitchenNavigation(page);
    await label(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-kitchen-leaving', '');
    // The navigation has started (and is held): backing out now abandons a trip under way.
    await navigation;
    await page.keyboard.press('Escape');
    await expect(page.locator('#hero')).not.toHaveAttribute('data-house', /.*/);
    await expect(page.locator('html')).not.toHaveAttribute('data-kitchen-leaving', /.*/);
    await page.locator('#hero .labels').getByRole('button', { name: /Sobre mí/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Sobre mí' });
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    // Past the 6 s failsafe of the abandoned kitchen trip.
    await page.waitForTimeout(7_000);
    await expect(dialog).toBeVisible();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('the zoom is under way before the navigation (mid-zoom)', async ({ page }) => {
    // The kitchen is held, so the pier stays mounted however slow the machine is.
    await holdKitchen(page);
    await openHero(page);
    await label(page).click();
    await expect(page.locator('#hero')).toHaveAttribute('data-house', '0');
    await expect(page.locator('#hero')).toHaveCSS('--zs', /.+/);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('reduced motion: no zoom and no curtain, immediate navigation', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await recordLeaving(page);
    await openHero(page);
    await label(page).click();
    await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
    expect(await saw(page, 'saw-zoom')).toBeNull();
    expect(await saw(page, 'saw-curtain')).toBeNull();
  });

  test('the keyboard does the same: Enter on the focused label', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    await label(page).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
  });

  test('?casa=1 goes to /cocina; ?casa=2 still opens its panel', async ({ page }) => {
    await page.goto('/?casa=1');
    await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { level: 1, name: /La cocina/ })).toBeVisible();
    await page.goto('/?casa=2');
    await expect(page.getByRole('dialog', { name: 'Sobre mí' })).toBeVisible({ timeout: 30_000 });
  });

  test('house 2 still opens its panel and does not navigate', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    await page.locator('#hero .labels').getByRole('button', { name: /Sobre mí/ }).click();
    // Generous: in the dev server the lazy panel chunk may still be compiling the first time.
    await expect(page.getByRole('dialog', { name: 'Sobre mí' })).toBeVisible({ timeout: 30_000 });
    await expect(page).toHaveURL(/\/$/);
  });

  test('cd proyectos in the console goes to /cocina', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    await consoleOpener(page).click();
    const input = page.getByRole('textbox', { name: /esteban@ancud/ });
    await expect(input).toBeFocused({ timeout: 30_000 });
    await input.fill('cd proyectos');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
  });
});

test.describe('/cocina', () => {
  test('the page reports a first contentful paint (the fade-in never starts fully transparent; Lighthouse fails with NO_FCP otherwise)', async ({ page }) => {
    await openKitchen(page);
    // Chrome does not count content painted at opacity 0, and an opacity animation then runs on the compositor without a new paint.
    // (The dev server's own indicator paints too, so the keyframe is checked as well as the entry.)
    const firstOpacity = await page.locator('.kitchen-scene').evaluate((scene) =>
      scene.getAnimations().map((animation) => (animation.effect instanceof KeyframeEffect ? animation.effect.getKeyframes()[0]?.opacity : undefined)),
    );
    expect(firstOpacity.length).toBe(1);
    expect(Number(firstOpacity[0])).toBeGreaterThan(0);
    await expect
      .poll(() => page.evaluate(() => performance.getEntriesByName('first-contentful-paint').length), { timeout: 10_000 })
      .toBe(1);
  });

  test('an empty shelf says so plainly and shows «Ver todos los proyectos» without scrolling, with no CMS wording', async ({ page }) => {
    await openKitchen(page);
    test.skip((await hotspots(page).count()) > 0, 'the local CMS has published assignments: this case is the empty shelf');
    await expect(page.getByText('Nadie está asignado a la repisa todavía.')).toBeVisible();
    const link = page.getByRole('link', { name: /Ver todos los proyectos/ });
    await expect(link).toBeVisible();
    const box = await link.boundingBox();
    const view = page.viewportSize();
    expect(box).not.toBeNull();
    if (!box || !view) return;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(view.width);
    expect(box.y + box.height).toBeLessThanOrEqual(view.height);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(view.height);
    await expect(page.locator('body')).not.toContainText(/strapi/i);
    await link.click();
    await expect(page).toHaveURL(/\/proyectos$/);
  });

  test('the stage keeps the plate ratio and the shelf is in view by default (hotspots sit over the carvings)', async ({ page }) => {
    await openKitchen(page, '?repisa=demo');
    await expect(hotspots(page).first()).toBeVisible({ timeout: 30_000 });
    const stage = await page.locator('.kitchen-stage').boundingBox();
    const view = page.viewportSize();
    expect(stage).not.toBeNull();
    if (!stage || !view) return;
    expect(stage.width / stage.height).toBeCloseTo(1672 / 941, 1);
    // The hotspots are percentages of the stage: the painted carvings are at 76.9% and 87.3% of it.
    const spots = await hotspots(page).evaluateAll((nodes) => nodes.map((node) => ({ carving: node.getAttribute('data-carving'), box: node.getBoundingClientRect().toJSON() as { x: number; y: number; width: number; height: number } })));
    expect(spots.length).toBeGreaterThan(0);
    for (const spot of spots) {
      const wanted = spot.carving === 'trauco' ? 0.769 : 0.873;
      expect((spot.box.x - stage.x) / stage.width).toBeCloseTo(wanted, 2);
      expect((spot.box.y - stage.y) / stage.height).toBeCloseTo(0.16, 2);
      expect(spot.box.x).toBeGreaterThanOrEqual(0);
      expect(spot.box.x + spot.box.width).toBeLessThanOrEqual(view.width + 1);
    }
  });

  test('«Volver al muelle» returns to the pier and the focus lands on the red-house label', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    await label(page).click();
    await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
    const back = page.getByRole('link', { name: /Volver al muelle/ });
    await expect(back).toBeVisible();
    await back.click();
    await expect(page).toHaveURL(/\/$/);
    await expect(label(page)).toBeFocused({ timeout: 15_000 });
  });

  test('a populated shelf: a talla opens its ficha with title and stack; Esc closes it and the focus returns to the talla', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page, '?repisa=demo');
    const talla = hotspots(page).first();
    await expect(talla).toBeVisible({ timeout: 30_000 });
    const title = ((await talla.locator('.sr-only').textContent()) ?? '').replace(/^[^:]+:\s*/, '').trim();
    expect(title).not.toBe('');
    await talla.click();
    const ficha = page.getByRole('dialog', { name: title, exact: true });
    await expect(ficha).toBeVisible();
    await expect(ficha).toHaveAttribute('aria-modal', 'true');
    await expect(ficha.getByRole('heading', { level: 2, name: title })).toBeFocused();
    // The project content is the house panel's own ProjectDetail.
    await expect(ficha.locator('.object-preview')).toBeVisible();
    await expect(ficha.locator('.mini .badge')).toBeVisible();
    await expect(ficha.getByRole('list', { name: 'Tecnologías' }).locator('li').first()).toBeVisible();
    // S6–S7: the figure's mythological description, beside the project and part of the dialog content.
    const carving = await ficha.getAttribute('data-carving');
    const myth = carving === 'trauco' || carving === 'pincoya' ? SHELF_MYTHS[carving] : '';
    expect(myth).not.toBe('');
    await expect(ficha.getByText(myth, { exact: true })).toBeVisible();
    await expect(ficha.locator('.ficha-figure')).toHaveAccessibleDescription(myth);
    // Tab stays inside the dialog.
    for (let step = 0; step < 8; step++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null)).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(ficha).toHaveCount(0);
    await expect(talla).toBeFocused();
  });

  test('ficha: Esc closes it even when the focus has left the dialog', async ({ page }) => {
    await openKitchen(page, '?repisa=demo');
    const talla = hotspots(page).first();
    await expect(talla).toBeVisible({ timeout: 30_000 });
    await talla.click();
    const ficha = page.getByRole('dialog');
    await expect(ficha).toBeVisible();
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    expect(await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') ?? null)).toBeNull();
    await page.keyboard.press('Escape');
    await expect(ficha).toHaveCount(0);
    await expect(talla).toBeFocused();
  });

  test('shelf: no title label, no sprite img; «Ver» on hover/focus; accessible name keeps figure and project; touch target ≥44px', async ({ page }) => {
    await openKitchen(page, '?repisa=demo');
    const talla = hotspots(page).first();
    await expect(talla).toBeVisible({ timeout: 30_000 });
    const hidden = ((await talla.locator('.sr-only').textContent()) ?? '').trim();
    const title = hidden.replace(/^[^:]+:\s*/, '');
    expect(title).not.toBe('');
    await expect(talla).toHaveAccessibleName(/^(Trauco|Pincoya): .+/);
    await expect(talla).toHaveAccessibleName(hidden);
    await expect(page.locator('.kitchen-label')).toHaveCount(0);
    await expect(page.locator('.kitchen-figure')).toHaveCount(0);
    await expect(page.locator('.kitchen-hotspot img')).toHaveCount(0);
    // The project title is only the hidden accessible text: no visible element of the shelf paints it.
    const painted = await talla.evaluate((node) => Array.from(node.querySelectorAll('*')).filter((el) => !el.classList.contains('sr-only')).map((el) => el.textContent ?? '').join(''));
    expect(painted).not.toContain(title);
    const box = await talla.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    const ver = talla.locator('.kitchen-ver');
    await expect(ver).toHaveText('Ver');
    // Touch devices without hover keep «Ver» visible; with hover it appears on hover/focus.
    const canHover = await page.evaluate(() => window.matchMedia('(hover: hover)').matches);
    if (!canHover) {
      await expect(ver).toHaveCSS('opacity', '1');
      return;
    }
    await expect(ver).toHaveCSS('opacity', '0');
    await talla.hover();
    await expect(ver).toHaveCSS('opacity', '1');
    await expect(talla.locator('.kitchen-lift')).toHaveCSS('opacity', '1');
    await page.mouse.move(0, 0);
    await expect(ver).toHaveCSS('opacity', '0');
    await page.keyboard.press('Tab');
    await talla.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(talla).toBeFocused();
    await expect(ver).toHaveCSS('opacity', '1');
  });

  test('the lifted carving shows the plate region at the hotspot, aligned at the stage ratio', async ({ page }) => {
    await openKitchen(page, '?repisa=demo');
    const talla = hotspots(page).first();
    await expect(talla).toBeVisible({ timeout: 30_000 });
    const geometry = await talla.evaluate((node) => {
      const stage = node.closest('.kitchen-stage')?.getBoundingClientRect();
      const art = node.querySelector('.kitchen-lift-art');
      if (!stage || !art) return null;
      const style = getComputedStyle(art);
      const box = art.getBoundingClientRect();
      // Resolve "N%" (or px) against a length.
      const resolve = (value: string, whole: number) => (value.endsWith('%') ? (parseFloat(value) / 100) * whole : parseFloat(value));
      const [bw = '0'] = style.backgroundSize.split(' ');
      const imageWidth = resolve(bw, box.width);
      const offsetX = resolve(style.backgroundPositionX, box.width - imageWidth);
      return { size: imageWidth / stage.width, offset: -offsetX / stage.width, wanted: (box.x - stage.x) / stage.width };
    });
    expect(geometry).not.toBeNull();
    expect(geometry?.size).toBeCloseTo(1, 2);
    expect(geometry?.offset).toBeCloseTo(geometry?.wanted ?? -1, 2);
  });

  test('reduced motion: the marker does not pulse and the lifted carving does not move, only glows', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page, '?repisa=demo');
    const talla = hotspots(page).first();
    await expect(talla).toBeVisible({ timeout: 30_000 });
    await expect(talla.locator('.kitchen-ember')).toHaveCSS('animation-name', 'none');
    await talla.hover();
    const lift = talla.locator('.kitchen-lift');
    await expect(lift).toHaveCSS('opacity', '1');
    await expect(lift).toHaveCSS('transform', 'none');
    await expect(lift).toHaveCSS('filter', /drop-shadow/);
  });

  test('motion allowed: the marker pulses and the lifted carving moves toward the viewer', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openKitchen(page, '?repisa=demo');
    const talla = hotspots(page).first();
    await expect(talla).toBeVisible({ timeout: 30_000 });
    await expect(talla.locator('.kitchen-ember')).toHaveCSS('animation-name', 'kitchen-ember');
    await talla.hover();
    await expect.poll(() => talla.locator('.kitchen-lift').evaluate((node) => getComputedStyle(node).transform)).not.toBe('none');
  });

  test('the ficha keeps its large figure', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page, '?repisa=demo');
    await hotspots(page).first().click();
    await expect(page.locator('.ficha-figure')).toBeVisible();
    await expect(page.locator('.ficha-figure img').first()).toBeVisible();
  });

  test('the carving in the ficha is a relief: reduced motion = static posed figure, no spin', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page, '?repisa=demo');
    await hotspots(page).first().click();
    const stage = page.locator('.ficha-stage');
    await expect(stage).toHaveAttribute('data-reduced', 'true');
    await expect(stage).toHaveCSS('--ry', '-9deg');
    await page.locator('.ficha-figure').hover();
    await page.locator('.ficha-figure').click();
    await expect(stage).toHaveCSS('--ry', '-9deg');
  });

  test('the carving follows the pointer and a tap or key press tilts it briefly; the shadow moves on its own layer', async ({ page }) => {
    await openKitchen(page, '?repisa=demo');
    await hotspots(page).first().click();
    const figure = page.locator('.ficha-figure');
    await expect(figure).toBeVisible();
    const stage = page.locator('.ficha-stage');
    await expect(page.locator('.ficha-shadow')).toHaveCount(1);
    await expect(stage).toHaveAttribute('data-reduced', 'false');
    const rotation = () => stage.evaluate((node) => ({ ry: node.style.getPropertyValue('--ry'), sx: node.style.getPropertyValue('--sx') }));
    const box = await figure.boundingBox();
    if (!box) throw new Error('no figure box');
    await page.mouse.move(box.x + box.width * 0.95, box.y + box.height / 2);
    await expect.poll(async () => (await rotation()).ry).not.toBe('0deg');
    const right = await rotation();
    expect(parseFloat(right.ry)).toBeGreaterThan(0);
    expect(parseFloat(right.sx)).toBeLessThan(0);
    // Keyboard: the figure is a button; Enter tilts it to a preset pose.
    await figure.focus();
    await page.mouse.move(0, 0);
    await expect.poll(async () => (await rotation()).ry).toBe('0deg');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await rotation()).ry).not.toBe('0deg');
    expect(Math.abs(parseFloat((await rotation()).ry))).toBeLessThanOrEqual(14);
  });

  test('axe: no critical or serious violations on the scene and with a ficha open', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page, '?repisa=demo');
    await expect(hotspots(page).first()).toBeVisible({ timeout: 30_000 });
    const blocking = async () =>
      (await new AxeBuilder({ page }).analyze()).violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
    expect(await blocking()).toEqual([]);
    await hotspots(page).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await blocking()).toEqual([]);
  });
});
