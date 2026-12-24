import { expect, test, type Page } from '@playwright/test';
import { openHero } from './hero-helpers';
import { contrast, overlap, rect, settled } from './pala-dalca-helpers';

// M6.3 T2 (S4, S5; criteria 4-6): over the Hero on / the bar hides and only the brand stays, small, in a dark capsule; the phone
// opens the console from the Hero, next to «Explorar proyectos». Past the Hero (the same threshold that made the bar solid) the bar
// is as before, with every section link. Runs on both projects: desktop 1440 and mobile 390.

test.setTimeout(120_000);

const PHASES = ['dia', 'atardecer', 'noche'] as const;
const nav = (page: Page) => page.getByRole('navigation', { name: 'Principal' });
const brand = (page: Page) => page.getByRole('banner').getByRole('link', { name: '<elsoprime>', exact: true });
const navConsole = (page: Page) => page.getByRole('banner').getByRole('button', { name: /Abrir consola/ });
const heroConsole = (page: Page) => page.locator('#hero').getByRole('button', { name: /Abrir consola/ });
const explorar = (page: Page) => page.locator('#hero').getByRole('link', { name: /Explorar proyectos/ });
const github = (page: Page) => page.locator('#hero').getByRole('link', { name: /GitHub/ });
const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) <= 900;

/** The bar turns solid (and, since T2, appears) once scrollY passes the Hero's height − 80 px. */
const threshold = (page: Page) => page.locator('#hero').evaluate((hero) => (hero instanceof HTMLElement ? hero.offsetHeight : 0) - 80);
const scrollTo = (page: Page, top: number) => page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), top);

/** The section links the page renders (sections.ts), as hrefs. */
const sectionHrefs = (page: Page) => page.locator('main .section[id]').evaluateAll((sections) => sections.map((section) => `/#${section.id}`));

/** Walks the page with Tab and returns whether the focus ever landed inside the bar's links or its console button. */
async function tabReachesBarControls(page: Page): Promise<boolean> {
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(() => Boolean(document.activeElement?.closest('.nav-links, .nav-console')))) return true;
  }
  return false;
}

test.describe('the bar on / (criterion 4)', () => {
  test('over the Hero its links and console button are hidden, unfocusable and out of the accessibility tree, and it has no background', async ({ page }) => {
    await openHero(page, '?hora=dia&clima=despejado');
    await expect(page.locator('.navbar')).not.toHaveClass(/\bsolid\b/);
    await expect(nav(page)).toHaveCount(0);
    await expect(page.locator('nav.nav-links')).toBeHidden();
    await expect(navConsole(page)).toHaveCount(0);
    await expect(page.locator('.navbar')).toHaveCSS('background-image', 'none');
    await expect(page.locator('.navbar')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(page.locator('.navbar')).toHaveCSS('box-shadow', 'none');
    expect(await tabReachesBarControls(page)).toBe(false);
    // Still over the Hero right at the threshold: the check is scrollY > height − 80, as for the solid bar.
    await scrollTo(page, await threshold(page));
    await expect(page.locator('.navbar')).not.toHaveClass(/\bsolid\b/);
    await expect(nav(page)).toHaveCount(0);
  });

  test('past the threshold it is as before: solid, with every section link and, on a phone, its console button', async ({ page }) => {
    await openHero(page, '?hora=dia&clima=despejado');
    await scrollTo(page, (await threshold(page)) + 20);
    await expect(page.locator('.navbar')).toHaveClass(/\bsolid\b/);
    await expect(nav(page)).toBeVisible();
    const hrefs = await nav(page).getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    expect(hrefs).toEqual(await sectionHrefs(page));
    expect(hrefs.length).toBeGreaterThanOrEqual(4);
    await expect(page.locator('.navbar')).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    if (isMobile(page)) await expect(navConsole(page)).toBeVisible();
    else await expect(navConsole(page)).toBeHidden();
    // And back over the Hero, hidden again.
    await scrollTo(page, 0);
    await expect(page.locator('.navbar')).not.toHaveClass(/\bsolid\b/);
    await expect(nav(page)).toHaveCount(0);
  });

  test('on /proyectos the bar is always there', async ({ page }) => {
    await page.goto('/proyectos');
    await expect(page.locator('.navbar')).toHaveClass(/\bsolid\b/);
    await expect(nav(page)).toBeVisible();
    await expect(nav(page).getByRole('link')).not.toHaveCount(0);
    await expect(brand(page)).toBeVisible();
  });

  test('the page does not move when the bar appears: no layout shift outside the bar', async ({ page }) => {
    await openHero(page, '?hora=dia&clima=despejado');
    await settled(page);
    const before = await rect(page.locator('#contenido'));
    await page.evaluate(() => {
      Reflect.set(window, '__shifts', []);
      new PerformanceObserver((list) => {
        const shifts: unknown = Reflect.get(window, '__shifts');
        if (Array.isArray(shifts)) shifts.push(...list.getEntries());
      }).observe({ type: 'layout-shift' });
    });
    const top = (await threshold(page)) + 20;
    await scrollTo(page, top);
    await expect(page.locator('.navbar')).toHaveClass(/\bsolid\b/);
    await page.waitForTimeout(600);
    const after = await rect(page.locator('#contenido'));
    expect(after.top + top).toBeCloseTo(before.top, 0);
    const shifted = await page.evaluate(() => {
      const shifts: unknown = Reflect.get(window, '__shifts');
      if (!Array.isArray(shifts)) return [];
      return shifts.flatMap((entry: unknown) => {
        const sources: unknown = Reflect.get(Object(entry), 'sources');
        if (!Array.isArray(sources)) return [];
        return sources.map((source: unknown) => Reflect.get(Object(source), 'node')).filter((node): node is Element => node instanceof Element && !node.closest('.navbar')).map((node) => node.outerHTML.slice(0, 80));
      });
    });
    expect(shifted).toEqual([]);
  });

  test('with reduced motion it appears and hides without a transition', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, '?hora=dia&clima=despejado');
    const durations = () =>
      page.locator('.navbar').evaluate((bar) => [bar, ...bar.querySelectorAll('*')].map((element) => getComputedStyle(element).transitionDuration).filter((duration) => duration.split(',').some((d) => parseFloat(d) > 0)));
    expect(await durations()).toEqual([]);
    await scrollTo(page, (await threshold(page)) + 20);
    await expect(page.locator('.navbar')).toHaveClass(/\bsolid\b/);
    expect(await page.locator('.navbar').evaluate((bar) => bar.getAnimations({ subtree: true }).length)).toBe(0);
    await expect(page.locator('nav.nav-links')).toHaveCSS('opacity', '1');
    expect(await durations()).toEqual([]);
  });
});

test.describe('the brand over the Hero (criterion 5)', () => {
  for (const hora of PHASES) {
    test(`${hora}: a link to / at the top left, small, in the dark capsule, white and «prime» at 4.5:1 or more`, async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openHero(page, `?hora=${hora}&clima=despejado`);
      const link = brand(page);
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('href', '/');
      const box = await rect(link);
      expect(box.left).toBeCloseTo(isMobile(page) ? 18 : 40, 0);
      expect(box.top).toBeCloseTo(isMobile(page) ? 12 : 18, 0);
      await expect(link).toHaveCSS('font-size', '16px');
      await expect(link).toHaveCSS('border-radius', '999px');
      await expect(link).toHaveCSS('border-top-width', '1px');
      const icon = await rect(link.locator('.brand-icon'));
      expect(icon.right - icon.left).toBeCloseTo(22, 0);
      expect(icon.bottom - icon.top).toBeCloseTo(21, 0);
      // Let the scene settle on the forced hour before reading the sky behind the capsule.
      await page.waitForTimeout(1500);
      const white = await contrast(page, link.locator('.brand-name'));
      const prime = await contrast(page, link.locator('.brand-prime'));
      console.log(`brand ${info.project.name} ${hora}: white ${JSON.stringify(white)} prime ${JSON.stringify(prime)}`);
      expect(white?.min).toBeGreaterThanOrEqual(4.5);
      expect(prime?.min).toBeGreaterThanOrEqual(4.5);
    });
  }
});

test.describe('the console over the Hero and after it (criterion 5)', () => {
  test('exactly one console button is visible over the Hero and after it, and Esc after the shortcut focuses it', async ({ page }) => {
    await openHero(page, '?hora=dia&clima=despejado');
    const visible = page.locator('[data-console-button]:visible');
    await expect(visible).toHaveCount(1);
    await expect(heroConsole(page)).toBeVisible();
    for (const top of [0, (await threshold(page)) + 20]) {
      await scrollTo(page, top);
      await expect(visible).toHaveCount(1);
      const shown = top > 0 && isMobile(page) ? navConsole(page) : heroConsole(page);
      await expect(shown).toBeVisible();
      await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
      await page.keyboard.press('`');
      await expect(page.getByRole('textbox', { name: /esteban@ancud/ })).toBeFocused({ timeout: 30_000 });
      await page.keyboard.press('Escape');
      await expect(shown).toBeFocused();
    }
  });

  for (const size of [
    { width: 390, height: 844 },
    { width: 375, height: 812 },
    { width: 360, height: 780 },
  ]) {
    // 390 and up: the labelled console (145x44) and GitHub on a second row. Under 390 (M6.3 L15, owner: «Consola solo «>_» 44 × 44, fila
    // compacta»): only the >_ in a 44x44 board, the three in one row, and the copy a little higher.
    const compact = size.width < 390;
    const title = compact
      ? 'Explorar, the >_ console (44x44, still named Abrir consola) and GitHub in one row'
      : 'Abrir consola 145x44 next to Explorar, GitHub alone below on the left';
    test(`phone ${size.width}x${size.height}: ${title}, clear of every house`, async ({ page }) => {
      test.skip(!isMobile(page), 'the phone row');
      await page.setViewportSize(size);
      await openHero(page, '?hora=dia&clima=despejado');
      await settled(page);
      await expect(page.locator('#hero .hero-copy')).toHaveCSS('top', compact ? '72px' : '96px');
      // Type sizes are not what moves the copy up.
      await expect(page.locator('#hero .title')).toHaveCSS('font-size', '38px');
      await expect(page.locator('#hero .desc')).toHaveCSS('font-size', '16px');
      const cta = await rect(explorar(page));
      const button = await rect(heroConsole(page));
      const disc = await rect(github(page));
      console.log(`cta ${size.width}: explorar ${JSON.stringify(cta)} consola ${JSON.stringify(button)} github ${JSON.stringify(disc)}`);
      expect(cta.right - cta.left).toBeCloseTo(197, 0);
      expect(cta.bottom - cta.top).toBeCloseTo(48, 0);
      expect(button.right - button.left).toBeCloseTo(compact ? 44 : 145, 0);
      expect(button.bottom - button.top).toBeCloseTo(44, 0);
      await expect(heroConsole(page)).toHaveAccessibleName('Abrir consola');
      // Same row as Explorar, to its right.
      expect((button.top + button.bottom) / 2).toBeCloseTo((cta.top + cta.bottom) / 2, 0);
      expect(button.left).toBeGreaterThan(cta.right);
      expect(button.right).toBeLessThanOrEqual(size.width);
      expect(disc.right - disc.left).toBeCloseTo(44, 0);
      if (compact) {
        // Only the >_ shows, inside the board; GitHub closes the same row.
        await expect(heroConsole(page).locator('.madera-label')).toHaveCSS('clip', 'rect(0px, 0px, 0px, 0px)');
        const glyph = await rect(heroConsole(page).locator('.madera-glyph').first());
        expect(glyph.left).toBeGreaterThanOrEqual(button.left);
        expect(glyph.right).toBeLessThanOrEqual(button.right);
        expect((disc.top + disc.bottom) / 2).toBeCloseTo((cta.top + cta.bottom) / 2, 0);
        expect(disc.left).toBeGreaterThan(button.right);
        expect(disc.right).toBeLessThanOrEqual(size.width);
      } else {
        await expect(heroConsole(page)).toHaveCSS('font-size', '14px');
        // The label inside the button, not clipped.
        const label = await rect(heroConsole(page).locator('.madera-label'));
        expect(label.left).toBeGreaterThanOrEqual(button.left);
        expect(label.right).toBeLessThanOrEqual(button.right);
        expect(await heroConsole(page).locator('.madera-label').evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
        // GitHub alone on the second row, at the left.
        expect(disc.left).toBeCloseTo(cta.left, 0);
        expect(disc.top).toBeGreaterThanOrEqual(cta.bottom);
      }
      const spots = page.locator('#hero .hotspot');
      await expect(spots).toHaveCount(4);
      const houses = await Promise.all([0, 1, 2, 3].map((i) => rect(spots.nth(i))));
      for (const [name, control] of Object.entries({ explorar: cta, consola: button, github: disc })) {
        for (const house of houses) expect(overlap(control, house), `${name} ${JSON.stringify(control)} vs house ${JSON.stringify(house)}`).toBe(false);
      }
    });
  }
});

test.describe('navigation after the Hero (criterion 6)', () => {
  test('«Saltar al contenido» still takes the focus past the Hero, and the bar is there', async ({ page }) => {
    await openHero(page);
    await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Saltar al contenido' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#contenido$/);
    await expect(page.locator('#contenido')).toBeInViewport();
    await expect(page.locator('.navbar')).toHaveClass(/\bsolid\b/);
    await expect(nav(page)).toBeVisible();
  });

  test('a section link of the bar scrolls to its section, clear of the bar', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    await scrollTo(page, (await threshold(page)) + 20);
    await nav(page).getByRole('link', { name: /Stack/ }).click();
    await expect(page).toHaveURL(/#stack$/);
    const heading = page.locator('#stack').getByRole('heading', { level: 2 }).first();
    await expect(heading).toBeInViewport();
    const bar = await rect(page.locator('.navbar'));
    expect((await rect(heading)).top).toBeGreaterThanOrEqual(bar.bottom);
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the bar keeps its section links on / (nothing makes it solid)', async ({ page }) => {
    await page.goto('/');
    await expect(nav(page)).toBeVisible();
    const links = nav(page).getByRole('link');
    expect(await links.evaluateAll((all) => all.map((link) => link.getAttribute('href')))).toEqual(await sectionHrefs(page));
    for (const link of await links.all()) await expect(link).toBeVisible();
    await expect(page.locator('.navbar')).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  });
});
