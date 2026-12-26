import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { openHero, sceneQuery } from './hero-helpers';

test.setTimeout(120_000);

/**
 * La cocina sureña (S1–S4, L6): the red house of the pier zooms and navigates to the /cocina route, where each carved
 * figure is a project, standing on the shelf of the left wall of the first-person room (M7). Houses 2-4 keep their panel
 * (house-panel.spec.ts). The populated shelf uses the dev-only `?repisa=demo` test data, which only fills the plazas the CMS
 * leaves free: nothing here depends on what the CMS has published.
 */

/** S7 texts of the three carvings of the shelf, verbatim. */
const SHELF_MYTHS = {
  trauco: 'Duende de los bosques de Chiloé, pequeño y recio, vestido de quilineja y con un hacha de piedra, el pahueldún. Con tres golpes derriba un árbol y con la mirada puede torcer a quien se le cruza en el monte.',
  pincoya: 'Espíritu del mar, de cabellos largos y dorados. Si danza mirando al mar, la marea trae peces y mariscos; si danza hacia la costa, anuncia escasez. Protege a los pescadores y devuelve a la orilla a los náufragos.',
  camahueto: 'Ternero mítico con un cuerno de oro en la frente. Nace en los esteros y, al crecer, baja hacia el mar abriendo zanjas en la tierra. Los machis lo lazan con cuerdas de sargazo para raspar su cuerno, que cura los males.',
} as const;
/** The name each carving takes in its hotspot's accessible name. */
const CARVING_LABELS: Record<string, string> = { trauco: 'Trauco', pincoya: 'Pincoya', camahueto: 'Camahueto' };

const label = (page: Page) => page.locator('#hero .labels').getByRole('button', { name: /Proyectos/ });
/** The console's only visible opener over the Hero (M6.3 S5): the hero «Abrir consola», on a desktop and on a phone. */
const consoleOpener = (page: Page) => page.locator('#hero').getByRole('button', { name: /Abrir consola/ });
const hotspots = (page: Page) => page.locator('.kitchen-hotspot');
const room = (page: Page) => page.locator('.kroom');
/** The view of the first-person room, in degrees of yaw (the window is 0, the left wall -90, the right wall 90, the exit wall 180). */
const yawOf = async (page: Page): Promise<number> => Number(await room(page).getAttribute('data-yaw'));
const turnButton = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** Turns to the left wall with the visible button and waits for the view to settle there. */
async function lookAtShelf(page: Page): Promise<void> {
  await turnButton(page, 'Ver las tallas').click();
  await expect.poll(() => yawOf(page)).toBe(-90);
}
/**
 * Brings a carving into view the way a visitor without a pointer would: turning with the arrow keys. On a phone the shelf is
 * wider than the screen, so the carvings at its ends are reached by turning (dragging does the same).
 */
async function reveal(page: Page, target: Locator): Promise<void> {
  const view = page.viewportSize();
  if (!view) throw new Error('no viewport');
  await room(page).focus();
  for (let step = 0; step < 60; step++) {
    const box = await target.boundingBox();
    if (box && box.x >= 8 && box.x + box.width <= view.width - 8) return;
    await page.keyboard.press(box && box.x + box.width / 2 > view.width / 2 ? 'ArrowRight' : 'ArrowLeft');
  }
  throw new Error('the carving never came into view');
}
/** Starts writing down every `data-yaw` the room paints (the view in between turns included). */
async function recordYaw(page: Page): Promise<void> {
  await page.evaluate(() => {
    const target = document.querySelector('.kroom');
    if (!target) return;
    const seen: string[] = [];
    Reflect.set(window, '__yaws', seen);
    new MutationObserver(() => seen.push(target.getAttribute('data-yaw') ?? '')).observe(target, { attributes: true, attributeFilter: ['data-yaw'] });
  });
}
const recordedYaws = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const seen: unknown = Reflect.get(window, '__yaws');
    return Array.isArray(seen) ? seen.map(String) : [];
  });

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
  // The room is shown once the front wall (and the view of its window) has decoded.
  await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
}

test.describe('entering the kitchen from the red house', () => {
  test('clicking the red house zooms toward it and navigates to /cocina with the scene', async ({ page }) => {
    await recordLeaving(page);
    // S3/D-T7: on a phone the open clock is a transient overlay over the red house, so this scene check opens it folded there.
    await openHero(page, sceneQuery(page));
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
    // S3/D-T7: the clock starts folded; open, it is a transient overlay over the scene, so this scene check opens it folded.
    await openHero(page, '?hud=plegado');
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
    // S3/D-T7: the clock starts folded; open, it is a transient overlay over the scene, so this scene check opens it folded.
    await openHero(page, '?hud=plegado');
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
    // S3/D-T7: the clock starts folded; open, it is a transient overlay over the scene, so this scene check opens it folded.
    await openHero(page, '?hud=plegado');
    await label(page).click();
    await expect(page.locator('#hero')).toHaveAttribute('data-house', '0');
    await expect(page.locator('#hero')).toHaveCSS('--zs', /.+/);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('reduced motion: no zoom and no curtain, immediate navigation', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await recordLeaving(page);
    // S3/D-T7: the clock starts folded; open, it is a transient overlay over the scene, so this scene check opens it folded.
    await openHero(page, '?hud=plegado');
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
    // S3/D-T7: the clock starts folded; open, it is a transient overlay over the scene, so this scene check opens it folded.
    await openHero(page, '?hud=plegado');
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

  test('«Volver al muelle» returns to the pier and the focus lands on the red-house label', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // S3/D-T7: the clock starts folded; open, it is a transient overlay over the scene, so this scene check opens it folded.
    await openHero(page, '?hud=plegado');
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
    await lookAtShelf(page);
    const talla = hotspots(page).first();
    await expect(talla).toBeVisible({ timeout: 30_000 });
    const title = ((await talla.locator('.sr-only').textContent()) ?? '').replace(/^[^:]+:\s*/, '').trim();
    expect(title).not.toBe('');
    await reveal(page, talla);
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
    const myth = carving === 'trauco' || carving === 'pincoya' || carving === 'camahueto' ? SHELF_MYTHS[carving] : '';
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

  test('the ficha shows the selected figure at sufficient resolution with the rest of the ficha intact', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page, '?repisa=demo');
    await lookAtShelf(page);
    const illustrations: Record<string, string> = { trauco: '/interior/trauco.webp', pincoya: '/interior/pincoya.webp', camahueto: '/hero/mitos/camahueto.webp' };
    const seen: string[] = [];
    const count = await hotspots(page).count();
    expect(count).toBe(3);
    for (let index = 0; index < count; index++) {
      const talla = hotspots(page).nth(index);
      await reveal(page, talla);
      const carving = (await talla.getAttribute('data-carving')) ?? '';
      await talla.click();
      const ficha = page.getByRole('dialog');
      await expect(ficha).toBeVisible();
      const art = ficha.locator('.ficha-sprite');
      await expect(art).toHaveAttribute('src', illustrations[carving] ?? 'missing');
      await expect(art).toHaveAttribute('alt', `Ilustración de ${CARVING_LABELS[carving]}`);
      await expect(art).toBeVisible();
      await expect.poll(() => art.evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0)).toBe(true);
      await expect(ficha.locator('.ficha-shadow')).toHaveAttribute('src', illustrations[carving] ?? 'missing');
      if (carving === 'trauco' || carving === 'pincoya') {
        const size = await art.evaluate((img) => {
          if (!(img instanceof HTMLImageElement)) throw new Error('figure is not an image');
          return { naturalWidth: img.naturalWidth, renderedWidth: img.getBoundingClientRect().width, currentSrc: img.currentSrc };
        });
        expect(size.currentSrc).toContain(illustrations[carving]);
        expect(size.naturalWidth).toBe(1320);
        expect(size.renderedWidth).toBeGreaterThan(0);
        expect(size.naturalWidth).toBeGreaterThanOrEqual(size.renderedWidth);
      } else {
        await expect(ficha.locator('img[src^="/interior/"]')).toHaveCount(0);
      }
      const myth = carving === 'trauco' || carving === 'pincoya' || carving === 'camahueto' ? SHELF_MYTHS[carving] : '';
      expect(myth).not.toBe('');
      await expect(ficha.getByText(myth, { exact: true })).toBeVisible();
      await expect(ficha.locator('.object-preview')).toBeVisible();
      seen.push(carving);
      await page.keyboard.press('Escape');
      await expect(ficha).toHaveCount(0);
      await expect(talla).toBeFocused();
    }
    expect(new Set(seen).size).toBe(3);
  });

  test('M7-c / cocina definitiva: the myth prints (Brujo, Voladora, Invunche) hang in the three tall frames of the left wall: decorative, not focusable, hidden from assistive tech, no click', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page, '?repisa=demo');
    await lookAtShelf(page);
    const prints = page.locator('[data-kind="myth"]');
    await expect(prints).toHaveCount(3);
    expect(await prints.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-frame')))).toEqual(['brujo', 'voladora', 'invunche']);
    // Each is a picture with an empty alt (decoration), out of the tab order, painted from the print's own AVIF or WebP.
    for (const print of await prints.all()) {
      const image = print.locator('img');
      await expect(image).toHaveAttribute('alt', '');
      const facts = await print.evaluate((node) => ({ tab: node.getAttribute('tabindex'), role: node.getAttribute('role'), inside: node.querySelectorAll('button,a,[tabindex]').length, tag: node.tagName }));
      expect(facts).toEqual({ tab: null, role: null, inside: 0, tag: 'PICTURE' });
      await expect.poll(() => image.evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0)).toBe(true);
      expect(await image.evaluate((img) => (img instanceof HTMLImageElement ? img.currentSrc : ''))).toMatch(/\/interior\/cocina\/myth-(brujo|voladora|invunche)\.[0-9a-f]{8}\.(avif|webp)$/);
    }
    // Not in the accessibility tree, and a click on one opens nothing.
    expect(await room(page).ariaSnapshot()).not.toMatch(/Invunche|Voladora|Brujo/);
    const spot = await prints.nth(1).boundingBox();
    if (!spot) throw new Error('no print box');
    await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('ficha: Esc closes it even when the focus has left the dialog', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page, '?repisa=demo');
    await lookAtShelf(page);
    const talla = hotspots(page).first();
    await expect(talla).toBeVisible({ timeout: 30_000 });
    await reveal(page, talla);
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

  test('the ficha keeps its large figure', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page, '?repisa=demo');
    await lookAtShelf(page);
    await reveal(page, hotspots(page).first());
    await hotspots(page).first().click();
    await expect(page.locator('.ficha-figure')).toBeVisible();
    await expect(page.locator('.ficha-figure img').first()).toBeVisible();
  });

  test('the carving in the ficha is a relief: reduced motion = static posed figure, no spin', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page, '?repisa=demo');
    await lookAtShelf(page);
    await reveal(page, hotspots(page).first());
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
    await lookAtShelf(page);
    await reveal(page, hotspots(page).first());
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

  test('axe: no critical or serious violations on the scene, on the left wall and with a ficha open', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page, '?repisa=demo');
    const blocking = async () =>
      (await new AxeBuilder({ page }).analyze()).violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
    expect(await blocking()).toEqual([]);
    await lookAtShelf(page);
    await expect(hotspots(page).first()).toBeVisible({ timeout: 30_000 });
    expect(await blocking()).toEqual([]);
    await reveal(page, hotspots(page).first());
    await hotspots(page).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await blocking()).toEqual([]);
  });
});

/**
 * The first-person room (M7-a, cocina definitiva): a CSS 3D box of four painted walls around a fixed point of view.
 * The view is read from `data-yaw` of `.kroom` (degrees; the window is 0, the left wall -90, the right wall 90, the exit wall 180).
 */
test.describe('the first-person room', () => {
  test('renders the room: four painted walls as pictures, the caption and the way to turn, no canvas', async ({ page }) => {
    await openKitchen(page);
    expect(await yawOf(page)).toBe(0);
    await expect(page.locator('.kwall')).toHaveCount(4);
    for (const wall of await page.locator('.kwall').all()) await expect(wall.locator('picture > source[type="image/avif"]').first()).toHaveAttribute('srcset', /\/interior\/cocina\/.+\.avif \d+w/);
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.locator('.kroom-camera')).toHaveCSS('transform-style', 'preserve-3d');
    await expect(page.locator('.kroom-camera')).toHaveCSS('transform', /^matrix3d\(/);
    await expect(page.locator('.kroom-where')).toHaveText('Frente · ventana');
    await expect(turnButton(page, 'Ver las tallas')).toBeVisible();
    await expect(turnButton(page, 'Ver el telar')).toBeVisible();
    await expect(turnButton(page, 'Volver a la ventana')).toHaveCount(0);
    await expect(page).toHaveTitle(/La cocina/);
    await expect(page.getByRole('heading', { level: 1, name: /La cocina/ })).toBeVisible();
  });

  test('the turn buttons go round the four walls and back; with reduced motion the turn is instant (one step)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page);
    await recordYaw(page);
    await turnButton(page, 'Ver las tallas').click();
    await expect.poll(() => yawOf(page)).toBe(-90);
    await expect(page.locator('.kroom-where')).toHaveText('Pared izquierda · tallas');
    // From a wall there is a way to each side: the room is a ring (left: the exit wall on one side, the window on the other).
    await expect(turnButton(page, 'Ver la puerta')).toBeVisible();
    await expect(turnButton(page, 'Volver a la ventana')).toBeVisible();
    await turnButton(page, 'Volver a la ventana').click();
    await expect.poll(() => yawOf(page)).toBe(0);
    await turnButton(page, 'Ver el telar').click();
    await expect.poll(() => yawOf(page)).toBe(90);
    await expect(page.locator('.kroom-where')).toHaveText('Pared derecha · telar');
    await turnButton(page, 'Ver la puerta').click();
    await expect.poll(() => yawOf(page)).toBe(180);
    await expect(page.locator('.kroom-where')).toHaveText('Salida · puerta');
    await turnButton(page, 'Ver las tallas').click();
    await expect.poll(() => yawOf(page)).toBe(-90);
    // Instant: every turn painted exactly its destination, never a view in between.
    expect(new Set(await recordedYaws(page))).toEqual(new Set(['-90.0', '0.0', '90.0', '180.0']));
  });

  test('motion allowed: a turn glides through intermediate views and lands on the wall', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openKitchen(page);
    await recordYaw(page);
    await turnButton(page, 'Ver el telar').click();
    await expect.poll(() => yawOf(page), { timeout: 5_000 }).toBe(90);
    const seen = (await recordedYaws(page)).map(Number);
    expect(seen.length).toBeGreaterThan(5);
    // Smoothstep: monotonic from the window to the wall, with views in between.
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen.filter((yaw) => yaw > 0 && yaw < 90).length).toBeGreaterThan(3);
  });

  test('the arrow keys turn the view, Home returns to the window, the yaw goes all the way round and the pitch has limits', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page);
    await room(page).focus();
    await page.keyboard.press('ArrowLeft');
    expect(await yawOf(page)).toBe(-4);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    expect(await yawOf(page)).toBe(4);
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('.kroom-camera')).toHaveAttribute('style', /rotateX\(2deg\)/);
    await page.keyboard.press('Home');
    await expect.poll(() => yawOf(page)).toBe(0);
    await expect(page.locator('.kroom-camera')).toHaveAttribute('style', /rotateX\(0deg\)/);
    // All the way round: 45 presses of 4° face the exit wall, the next one is already past it on the other side.
    for (let step = 0; step < 45; step++) await page.keyboard.press('ArrowLeft');
    expect(await yawOf(page)).toBe(180);
    await expect(page.locator('.kroom-where')).toHaveText('Salida · puerta');
    await page.keyboard.press('ArrowLeft');
    expect(await yawOf(page)).toBe(176);
    // The pitch stops at -8° and 9°.
    for (let step = 0; step < 10; step++) await page.keyboard.press('ArrowUp');
    await expect(page.locator('.kroom-camera')).toHaveAttribute('style', /rotateX\(9deg\)/);
    for (let step = 0; step < 20; step++) await page.keyboard.press('ArrowDown');
    await expect(page.locator('.kroom-camera')).toHaveAttribute('style', /rotateX\(-8deg\)/);
  });

  test('dragging turns the view toward the drag', async ({ page }) => {
    await openKitchen(page);
    const view = page.viewportSize();
    if (!view) throw new Error('no viewport');
    const y = view.height / 2;
    await page.mouse.move(view.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(view.width / 2 + 60, y, { steps: 6 });
    await page.mouse.up();
    expect(await yawOf(page)).toBeGreaterThan(0);
    await page.mouse.move(view.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(view.width / 2 - 120, y, { steps: 6 });
    await page.mouse.up();
    expect(await yawOf(page)).toBeLessThan(0);
  });

  test('phone: the room leaves the vertical gesture to the page (pan-y) and a horizontal touch drag turns the view', async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) > 600, 'phone viewport only');
    await openKitchen(page);
    await expect(room(page)).toHaveCSS('touch-action', 'pan-y');
    const cdp = await page.context().newCDPSession(page);
    const swipe = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
      for (let step = 1; step <= 8; step++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * step) / 8, y: from.y + ((to.y - from.y) * step) / 8 }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    // Vertical: the browser takes the gesture for the page, so the view does not turn.
    await swipe({ x: 195, y: 300 }, { x: 195, y: 520 });
    expect(await yawOf(page)).toBe(0);
    // Horizontal: it is ours.
    await swipe({ x: 100, y: 300 }, { x: 300, y: 300 });
    await expect.poll(() => yawOf(page)).toBeGreaterThan(0);
  });

  test('the focus walks the window, the carvings (down the bookcase), the door and the buttons; reaching a carving or the door brings the view to its wall', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page, '?repisa=demo');
    const count = await hotspots(page).count();
    test.skip(count < 1, 'the CMS holds no project to put on the shelf');
    await room(page).focus();
    await expect(room(page)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(hotspots(page).first()).toBeFocused();
    await expect.poll(() => yawOf(page)).toBe(-90);
    for (let index = 1; index < count; index++) {
      await page.keyboard.press('Tab');
      await expect(hotspots(page).nth(index)).toBeFocused();
    }
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Puerta: salir al muelle' })).toBeFocused();
    await expect.poll(() => yawOf(page)).toBe(180);
    // At the exit wall the left button goes to the right wall and the right one back to the carvings.
    await page.keyboard.press('Tab');
    await expect(turnButton(page, 'Ver el telar')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(turnButton(page, 'Ver las tallas')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: /Ver todos los proyectos/ })).toBeFocused();
  });

  test('the turn buttons never disappear: the focus on one stays on it while the view turns', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page);
    await turnButton(page, 'Ver las tallas').focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => yawOf(page)).toBe(-90);
    await expect(page.locator('#kroom-turn-left')).toBeFocused();
    await expect(page.locator('#kroom-turn-left')).toHaveText(/Ver la puerta/);
  });

  test('the three carvings stand on the bookcase of the left wall, one per shelf from the second down; each opens its ficha and Esc returns the focus to it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page, '?repisa=demo');
    test.skip((await hotspots(page).count()) < 3, 'the CMS holds fewer than three published projects');
    await lookAtShelf(page);
    await expect(hotspots(page)).toHaveCount(3);
    expect(await hotspots(page).evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-carving')))).toEqual(['pincoya', 'camahueto', 'trauco']);
    const boxes = await hotspots(page).evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON() as { x: number; y: number; width: number; height: number }));
    const wide = (page.viewportSize()?.width ?? 0) > 900;
    for (const [index, box] of boxes.entries()) {
      // Big enough to touch, one shelf lower each (the top shelf is the Caleuche's); on a desktop the whole shelf is in view (a phone shows part of it: it turns).
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      if (index > 0) expect(box.y).toBeGreaterThan((boxes[index - 1]?.y ?? Infinity) + (boxes[index - 1]?.height ?? 0) * 0.5);
      if (wide) {
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual((page.viewportSize()?.width ?? 0) + 1);
      }
    }
    for (const carving of ['pincoya', 'camahueto', 'trauco']) {
      const talla = page.locator(`.kitchen-hotspot[data-carving="${carving}"]`);
      const name = ((await talla.locator('.sr-only').textContent()) ?? '').trim();
      expect(name).toMatch(new RegExp(`^${CARVING_LABELS[carving]}: .+`));
      await reveal(page, talla);
      await talla.click();
      const ficha = page.getByRole('dialog');
      await expect(ficha).toBeVisible();
      await expect(ficha).toHaveAttribute('data-carving', carving);
      await page.keyboard.press('Escape');
      await expect(ficha).toHaveCount(0);
      await expect(talla).toBeFocused();
    }
  });

  test('a carving: named by figure and project, no painted title, no sprite img, a touch target of 44px', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openKitchen(page, '?repisa=demo');
    await lookAtShelf(page);
    const talla = hotspots(page).first();
    await expect(talla).toBeVisible({ timeout: 30_000 });
    const hidden = ((await talla.locator('.sr-only').textContent()) ?? '').trim();
    const title = hidden.replace(/^[^:]+:\s*/, '');
    expect(title).not.toBe('');
    await expect(talla).toHaveAccessibleName(/^(Trauco|Pincoya|Camahueto): .+/);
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
    await expect(talla).toHaveAttribute('aria-haspopup', 'dialog');
  });
});
