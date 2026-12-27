import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { z } from 'zod';
import { fallbackProfile } from '../src/lib/fallback-data';
import { hud, openHero } from './hero-helpers';

/**
 * The headline the page is serving: the published Strapi profile, or the development fallback when Strapi is unreachable (strapi.ts).
 * Content is the owner's (it changes in the CMS), so the checks compare the page with it instead of a fixed string.
 */
async function servedHeadline(request: APIRequestContext): Promise<string> {
  const strapi = process.env.STRAPI_URL ?? 'http://localhost:1337';
  const response = await request.get(`${strapi}/api/profile`).catch(() => null);
  if (!response?.ok()) return fallbackProfile.headline;
  return z.object({ data: z.object({ headline: z.string() }) }).parse(await response.json()).data.headline;
}

/** The navbar links show once the Hero is behind (M6.3 S4: past the solid bar's threshold, the Hero's height − 80 px). */
const pastHero = (page: Page) =>
  page.evaluate(() => window.scrollTo({ top: (document.querySelector<HTMLElement>('#hero')?.offsetHeight ?? 0) - 60, behavior: 'instant' }));

test.describe('home', () => {
  test('shows the hero heading and the static hero copy', async ({ page, request }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Esteban Leonardo');
    await expect(page.locator('.hero .headline')).toHaveText(await servedHeadline(request));
    await expect(page.getByRole('link', { name: 'Explorar proyectos →' })).toBeVisible();
    await expect(page.locator('.hero a[href="https://github.com/elsoprime"]')).toBeVisible();
    await expect(page.locator('#escena')).toHaveCount(1);
  });

  test('the status line left the hero copy: Ancud, its HH:MM and the weather live in the clock, and the credit follows the weather (S8)', async ({ page }) => {
    await openHero(page);
    // The old status line («Status: construyendo desde Ancud…»); the CMS description may use the word «construyendo» on its own.
    await expect(page.locator('.hero-copy')).not.toContainText(/Status|construyendo desde/i);
    await expect(page.locator('.hero .status, time#clock')).toHaveCount(0);
    const bar = hud(page);
    await expect(bar.locator('.hud-cinta')).toHaveText('Construyendo desde Ancud, Chiloé');
    await expect(bar.locator('.hud-cinta')).toBeVisible();
    await expect(bar.locator('.hud-estado')).toHaveText('En vivo · Ancud');
    const clock = (await bar.getAttribute('data-clock')) ?? '';
    expect(clock).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
    await expect(bar.locator('.hud-hora')).toHaveText(clock);
    // The live weather (e.g. «13 °C · Llovizna») is optional: the network may be offline.
    await expect(bar.locator('.hud-clima')).toHaveText(/^(\d+ °C · (Despejado|Nublado|Llovizna|Lluvia|Niebla|Viento)|Clima en vivo no disponible)$/);
    const weatherShown = /°C/.test((await bar.locator('.hud-clima').textContent()) ?? '');
    const credit = page.locator('footer a[href="https://open-meteo.com/"]');
    await expect(credit).toHaveCount(weatherShown ? 1 : 0);
  });

  test('the footer credits the illustration (generated with AI, edited by the owner, D10) and no longer the Poly boats or Blender', async ({ page }) => {
    await page.goto('/');
    const footer = page.locator('footer');
    await expect(footer).toContainText('Ilustración generada con IA y editada por Esteban Leonardo');
    await expect(footer).not.toContainText(/Poly|poly\.pizza|Blender|webgl|3D/i);
    await expect(footer.locator('a[href*="poly"]')).toHaveCount(0);
  });

  test('keeps the portrait out of the hero', async ({ page }) => {
    await page.goto('/');
    // The scene's pictures and the clock's sprites (the owner's medallion, sun and moons) are the hero's own images.
    await expect(page.locator('.hero img:not(#escena img, .hud img)')).toHaveCount(0);
  });

  test('every navbar anchor points at a rendered section', async ({ page }) => {
    await page.goto('/');
    await pastHero(page);
    await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible();
    const hrefs = await page.locator('nav[aria-label="Principal"] a').evaluateAll((links) =>
      links.map((link) => link.getAttribute('href') ?? ''),
    );
    expect(hrefs.length).toBeGreaterThanOrEqual(4);
    for (const href of hrefs) {
      expect(href).toMatch(/^\/#[a-z-]+$/);
      await expect(page.locator(href.slice(1)), `target of ${href}`).toHaveCount(1);
    }
  });

  test('Sobre mí shows the whoami block and three terminal cards', async ({ page, request }) => {
    await page.goto('/');
    const about = page.locator('#sobre-mi');
    await expect(about.getByRole('heading', { level: 2, name: 'Sobre mí' })).toBeVisible();
    const summary = about.locator('dl[aria-label="Resumen"]');
    await expect(summary.locator('dt')).toContainText(['rol', 'base', 'enfoque']);
    await expect(summary).toContainText((await servedHeadline(request)).toLowerCase());
    await expect(summary).toContainText('Ancud, Chiloé');
    await expect(summary).toContainText('código + diseño');
    await expect(about.locator('.solve > li')).toHaveCount(3);
    await expect(about.locator('.solve .term-bar')).toHaveCount(3);
  });

  test('the portrait, when published, lives in Sobre mí with its alt text', async ({ page }) => {
    await page.goto('/');
    const portrait = page.locator('#sobre-mi .about-portrait img');
    if ((await portrait.count()) > 0) {
      await expect(portrait).toHaveAttribute('alt', /^Retrato de /);
      await expect(page.locator('.about-portrait figcaption')).toHaveText('~/retrato.png');
    }
    await expect(page.locator('.hero .about-portrait')).toHaveCount(0);
  });

  test('the photo gallery shows only when there are photos, each with alt text', async ({ page }) => {
    await page.goto('/');
    const shots = page.locator('#sobre-mi .gallery .shot img');
    const count = await shots.count();
    await expect(page.locator('#fotos')).toHaveCount(count > 0 ? 1 : 0);
    for (let index = 0; index < count; index += 1) {
      await expect(shots.nth(index)).toHaveAttribute('alt', /\S/);
    }
  });

  test('Stack shows the five groups as courses of tejuelas (fix-puerta-retrato T3, C)', async ({ page }) => {
    await page.goto('/');
    // The fixed wall is the fallback for a profile without skills; with skills the wall comes from the CMS (e2e/stack-desde-cms.spec.ts).
    test.skip((await page.locator('#g-skills-0').count()) > 0, 'the profile has skills: the Stack comes from the CMS');
    await expect(page.locator('#stack .course')).toHaveCount(5);
    await expect(page.locator('#stack .course h3')).toHaveText(['Frontend', 'Backend', 'Contenido', 'Escritorio', 'Este sitio']);
    await expect(page.locator('#stack button.tj').first()).toContainText('Next.js');
  });

  test('Proyectos lists the Strapi projects, each with a preview or the illustrative label', async ({ page }) => {
    await page.goto('/');
    const cards = page.locator('#proyectos .project-card');
    await expect(cards).toHaveCount(3);
    // Whatever the CMS has published: each card has its project title (the titles themselves are content, not code).
    for (let index = 0; index < 3; index += 1) {
      const card = cards.nth(index);
      await expect(card.getByRole('heading', { level: 3 })).toHaveText(/\S/);
      const hasPreview = (await card.locator('.project-media img').count()) > 0;
      if (!hasPreview) await expect(card.locator('.project-media')).toContainText('Vista ilustrativa');
      await expect(card.locator('.tech').first()).toBeVisible();
    }
    await expect(page.locator('#proyectos a[href="/proyectos"]')).toHaveText('Ver todos los proyectos →');
  });

  test('Trayectoria and its nav link exist together, only when there are experiences', async ({ page }) => {
    await page.goto('/');
    const section = await page.locator('#trayectoria').count();
    await expect(page.locator('nav[aria-label="Principal"] a[href="/#trayectoria"]')).toHaveCount(section);
  });

  test('Contacto is GitHub only', async ({ page }) => {
    await page.goto('/');
    const links = page.locator('#contacto a');
    await expect(links).toHaveCount(1);
    await expect(links).toHaveAttribute('href', 'https://github.com/elsoprime');
    await expect(links).toContainText('github.com/elsoprime');
  });

  test('there is no theme toggle: the page is dark and the hero keeps the tone of the scene (D17)', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Cambiar tema' })).toHaveCount(0);
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
    await expect(page.locator('html')).toHaveAttribute('data-hero-tone', /^(dark|light)$/);
  });

  test('the navbar anchors scroll to their section', async ({ page }) => {
    await page.goto('/');
    await pastHero(page);
    await page.locator('nav[aria-label="Principal"] a', { hasText: 'Stack' }).click();
    await expect(page).toHaveURL(/#stack$/);
    await expect(page.locator('#stack')).toBeInViewport();
  });
});

test('/blog no longer exists', async ({ page }) => {
  const response = await page.goto('/blog');
  expect(response?.status()).toBe(404);
});

test.describe('/proyectos', () => {
  test('lists every project and filters by ?category=', async ({ page }) => {
    await page.goto('/proyectos');
    const cards = page.locator('.project-card');
    const total = await cards.count();
    expect(total).toBeGreaterThanOrEqual(3);

    await page.goto('/proyectos?category=website');
    const filtered = await cards.count();
    expect(filtered).toBeGreaterThan(0);
    expect(filtered).toBeLessThan(total);
    await expect(page.getByRole('link', { name: 'Website' })).toHaveAttribute('aria-current', 'true');
  });

  test('a malformed ?category= falls back to every project', async ({ page }) => {
    await page.goto('/proyectos');
    const total = await page.locator('.project-card').count();
    await page.goto('/proyectos?category=%3Cscript%3E');
    await expect(page.locator('.project-card')).toHaveCount(total);
  });

  test('shows the repository links of the projects', async ({ page }) => {
    await page.goto('/proyectos');
    await expect(page.locator('.project-card a[href^="https://github.com/"]').first()).toBeVisible();
  });
});

for (const path of ['/', '/proyectos']) {
  test.describe(path, () => {
    test('has no mailto or LinkedIn links', async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
      await expect(page.locator('a[href*="linkedin.com"]')).toHaveCount(0);
    });

    test('has no critical or serious accessibility violations', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path);
      const results = await new AxeBuilder({ page }).analyze();
      const blocking = results.violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
      expect(blocking).toEqual([]);
    });
  });
}
