import { expect, test, type Locator, type Page } from '@playwright/test';
import { openHero } from './hero-helpers';
import { contrast, overlap, rect, settled } from './pala-dalca-helpers';

// Stage botones-pala-dalca, part 1, T2a (P7 · S7, S8): the hero controls in the «madera de palafito» of option 04, the console entry
// point per device and the three hover/focus scenes (the Caleuche's crossing, the treasure, the compass).

test.setTimeout(120_000);

const explorar = (page: Page) => page.locator('#hero').getByRole('link', { name: /Explorar proyectos/ });
const heroConsole = (page: Page) => page.locator('#hero').getByRole('button', { name: /Abrir consola/ });
const github = (page: Page) => page.locator('#hero').getByRole('link', { name: /GitHub/ });
const navConsole = (page: Page) => page.getByRole('banner').getByRole('button', { name: /Abrir consola/ });
const carving = (control: Locator) => control.locator('.madera-carving');

const PHASES = ['dia', 'atardecer', 'noche'] as const;
const away = (page: Page) => page.mouse.move(720, 230);

/** Waits until nothing inside `control` (its scene included) is still animating. */
const still = (control: Locator) =>
  control.evaluate((element) =>
    new Promise<void>((resolve) => {
      const check = () => (element.getAnimations({ subtree: true }).every((animation) => animation.playState !== 'running') ? resolve() : requestAnimationFrame(check));
      check();
    }),
  );

const shown = (control: Locator) => carving(control).evaluate((element) => ({ display: getComputedStyle(element).display, opacity: Number(getComputedStyle(element).opacity) }));

test.describe('hero controls in palafito wood (S7)', () => {
  test('keep their roles, names and destinations; the >_ glyph is decorative', async ({ page }) => {
    await openHero(page, '?hora=dia&clima=despejado');
    await expect(explorar(page)).toHaveAttribute('href', '/#proyectos');
    await expect(github(page)).toHaveAttribute('href', /^https:\/\/github\.com\//);
    // Over the Hero the opener is the hero's on both (M6.3 S5); the navbar's (phone, past the Hero) is the same button.
    const opener = heroConsole(page);
    await expect(opener).toHaveAttribute('aria-controls', 'console');
    await expect(opener).toHaveAttribute('aria-expanded', 'false');
    await expect(opener).toHaveAccessibleName('Abrir consola');
    await expect(opener.locator('[aria-hidden="true"]', { hasText: '>_' }).first()).toBeVisible();
  });

  test('desktop and phone boxes: Explorar 197x48, Abrir consola 160x48 on the same line with radius 8px, GitHub a 44px disc', async ({ page }, info) => {
    await openHero(page, '?hora=dia&clima=despejado');
    await settled(page);
    const cta = await rect(explorar(page));
    expect(cta.right - cta.left).toBeCloseTo(197, 0);
    expect(cta.bottom - cta.top).toBeCloseTo(48, 0);
    expect(cta.left).toBeCloseTo(info.project.name === 'mobile' ? 18 : 40, 0);
    const disc = await rect(github(page));
    expect(disc.right - disc.left).toBeCloseTo(44, 0);
    expect(disc.bottom - disc.top).toBeCloseTo(44, 0);
    await expect(github(page)).toHaveCSS('border-radius', '50%');
    if (info.project.name === 'mobile') return;
    // The row sits right under the description, 26 px below it (`.cta-row` margin): nothing between them since the status line left the copy
    // for the arc clock (stage hud-reloj-arco, S8). Measured from the description, so it holds however many lines the owner's text takes in Strapi.
    const desc = await rect(page.locator('#hero .desc'));
    expect(cta.top - desc.bottom).toBeCloseTo(26, 0);
    const pill = await rect(heroConsole(page));
    expect(pill.right - pill.left).toBeCloseTo(160, 0);
    expect(pill.top).toBeCloseTo(cta.top, 0);
    expect(pill.bottom).toBeCloseTo(cta.bottom, 0);
    await expect(heroConsole(page)).toHaveCSS('border-radius', '8px');
  });

  test('one console entry point: the hero on a desktop; on a phone the hero (the >_ alone, 44x44, M6.3 L17) over the Hero, the navbar (148x44, clear of the brand) past it', async ({ page }, info) => {
    await openHero(page, '?hora=dia&clima=despejado');
    await expect(navConsole(page)).toBeHidden();
    await expect(heroConsole(page)).toBeVisible();
    if (info.project.name !== 'mobile') return;
    const hero = await rect(heroConsole(page));
    expect(hero.right - hero.left).toBeCloseTo(44, 0);
    expect(hero.bottom - hero.top).toBeCloseTo(44, 0);
    // Past the Hero (the threshold of the solid bar, M6.3 S4) the bar's button takes over.
    await page.evaluate(() => window.scrollTo({ top: (document.querySelector<HTMLElement>('#hero')?.offsetHeight ?? 0) - 60, behavior: 'instant' }));
    await expect(page.locator('.navbar')).toHaveClass(/\bsolid\b/);
    await expect(heroConsole(page)).toBeHidden();
    await expect(navConsole(page)).toBeVisible();
    const button = await rect(navConsole(page));
    expect(button.right - button.left).toBeCloseTo(148, 0);
    expect(button.bottom - button.top).toBeCloseTo(44, 0);
    expect(overlap(button, await rect(page.getByRole('banner').getByRole('link', { name: /elsoprime/ })))).toBe(false);
  });

  test('the engraved labels keep 4.5:1 on the wood at day, dusk and night', async ({ page }, info) => {
    for (const hora of PHASES) {
      await openHero(page, `?hora=${hora}&clima=despejado`);
      await settled(page);
      // On a phone the hero console shows only its >_ (M6.3 L17): that is the engraving read there; its label is only the accessible name.
      const labels = [explorar(page).locator('.madera-label'), heroConsole(page).locator(info.project.name === 'mobile' ? '.madera-glyph' : '.madera-label').first()];
      for (const label of labels) {
        const ratio = await contrast(page, label);
        console.log(`rest ${info.project.name} ${hora} ${await label.textContent()}: ${JSON.stringify(ratio)}`);
        expect(ratio?.median).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

test.describe('hover and focus scenes (S8)', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) <= 900, 'pointer hover is a desktop scene; the phone shows them on focus and touch (:active)');

  test('each control shows its own scene on hover without moving or resizing', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=despejado');
    await settled(page);
    for (const control of [explorar(page), heroConsole(page), github(page)]) {
      const before = await rect(control);
      expect((await shown(control)).display).toBe('none');
      await control.hover();
      await still(control);
      const scene = await shown(control);
      expect(scene.display).not.toBe('none');
      expect(scene.opacity).toBe(1);
      expect(await rect(control)).toEqual(before);
    }
    // The crossing carries the Caleuche picture; the treasure gilds a copy of the label; the compass finds north.
    await expect(explorar(page).locator('.madera-caleuche')).toHaveCSS('background-image', /\/hero\/marea\/caleuche\.avif/);
    await expect(heroConsole(page).locator('.madera-gold')).toHaveText(/Abrir consola/);
    await expect(github(page).locator('.madera-compass')).toHaveCount(1);
  });

  test('the Caleuche picture is fetched only on the first hover of Explorar (M6.3 S8: the hero no longer shows it) and it loads', async ({ page }) => {
    const requested: number[] = [];
    page.on('requestfinished', async (request) => {
      if (/\/hero\/marea\/caleuche\.avif$/.test(request.url())) requested.push((await request.response())?.status() ?? 0);
    });
    await openHero(page, '?hora=noche&clima=despejado');
    await settled(page);
    await page.waitForLoadState('load');
    await page.waitForTimeout(2500);
    expect(requested, 'before the hover').toEqual([]);
    await expect(page.locator('link[rel="preload"][href*="caleuche"]')).toHaveCount(0);
    await explorar(page).hover();
    await expect.poll(() => requested).toEqual([200]);
    const loaded = await explorar(page)
      .locator('.madera-caleuche')
      .evaluate(async (element) => {
        const url = /url\("([^"]+)"\)/.exec(getComputedStyle(element).backgroundImage)?.[1] ?? '';
        const image = new Image();
        image.src = url;
        await image.decode();
        return image.naturalWidth;
      });
    expect(loaded).toBeGreaterThan(0);
  });

  test('leaving fades back to the wood in 320ms, also in the middle of the crossing, and coming back restarts it', async ({ page }) => {
    await openHero(page, '?hora=dia&clima=despejado');
    await settled(page);
    const exitFade = (control: Locator) =>
      carving(control).evaluate((element) =>
        element
          .getAnimations()
          .filter((animation): animation is CSSTransition => animation instanceof CSSTransition && animation.transitionProperty === 'opacity')
          .map((animation) => animation.effect?.getTiming().duration),
      );
    for (const control of [explorar(page), heroConsole(page), github(page)]) {
      await control.hover();
      await still(control);
      await away(page);
      expect(await exitFade(control)).toEqual([320]);
    }
    const cta = explorar(page);
    await cta.hover();
    await page.waitForTimeout(500);
    await away(page);
    expect(await exitFade(cta)).toEqual([320]);
    await page.waitForTimeout(450);
    expect((await shown(cta)).display).toBe('none');
    await cta.hover();
    const time = await cta.locator('.madera-caleuche').evaluate((element) => Number(element.getAnimations()[0]?.currentTime ?? -1));
    expect(time).toBeGreaterThanOrEqual(0);
    expect(time).toBeLessThan(400);
  });

  test('with reduced motion, hover shows the finished scene at once and nothing runs', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, '?hora=noche&clima=despejado');
    for (const control of [explorar(page), heroConsole(page), github(page)]) {
      await control.hover();
      expect((await shown(control)).opacity).toBe(1);
      expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
    }
    await explorar(page).hover();
    await expect(explorar(page).locator('.madera-caleuche')).toHaveCSS('transform', 'none');
  });

  test('the light label on the crossing and the gold label on the treasure keep 4.5:1 at day, dusk and night', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const hora of PHASES) {
      await openHero(page, `?hora=${hora}&clima=despejado`);
      await explorar(page).hover();
      const title = await contrast(page, explorar(page).locator('.voyage-title'));
      console.log(`hover ${hora} Explorar: ${JSON.stringify(title)}`);
      expect(title?.median).toBeGreaterThanOrEqual(4.5);
      await heroConsole(page).hover();
      // The gold is a gradient clipped to the text: measure against its darkest stop (the element's color) with the glyphs blanked.
      const gold = heroConsole(page).locator('.madera-gold');
      await gold.evaluate((element) => {
        element.style.setProperty('background', 'none', 'important');
        element.style.setProperty('-webkit-text-fill-color', 'currentColor', 'important');
      });
      const ratio = await contrast(page, gold);
      console.log(`hover ${hora} Abrir consola: ${JSON.stringify(ratio)}`);
      expect(ratio?.median).toBeGreaterThanOrEqual(4.5);
    }
  });
});

test('Tab reaches each control with a visible focus ring and its scene', async ({ page }) => {
  await openHero(page, '?hora=dia&clima=despejado');
  await settled(page);
  const controls = [explorar(page), heroConsole(page), github(page)];
  for (const control of controls) {
    for (let i = 0; i < 40 && !(await control.evaluate((element) => element === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(control).toBeFocused();
    const ring = await control.evaluate((element) => ({ visible: element.matches(':focus-visible'), style: getComputedStyle(element).outlineStyle, width: parseFloat(getComputedStyle(element).outlineWidth) }));
    expect(ring).toEqual({ visible: true, style: 'solid', width: 2 });
    await still(control);
    expect((await shown(control)).opacity).toBe(1);
  }
});
