import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('home', () => {
  test('shows the hero heading and the static hero copy', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Esteban Leonardo');
    await expect(page.locator('.hero .headline')).toHaveText('Desarrollador Full Stack');
    await expect(page.getByRole('link', { name: 'Explorar proyectos →' })).toBeVisible();
    await expect(page.locator('.hero a[href="https://github.com/elsoprime"]')).toBeVisible();
    await expect(page.locator('#escena')).toHaveCount(1);
  });

  test('status line shows Ancud, an HH:MM clock and, if the weather is available, its credit', async ({ page }) => {
    await page.goto('/');
    const status = page.locator('.hero .status');
    await expect(status).toContainText('Status: construyendo desde Ancud, Chiloé · ');
    await expect(status.locator('time#clock')).toHaveText(/^([01]\d|2[0-3]):[0-5]\d$/);
    // The weather part (e.g. "· 13 °C, llovizna") is optional: the network may be offline.
    const weatherShown = /· \d+ °C, (despejado|nublado|llovizna|lluvia|niebla|viento)/.test((await status.textContent()) ?? '');
    const credit = page.locator('footer a[href="https://open-meteo.com/"]');
    await expect(credit).toHaveCount(weatherShown ? 1 : 0);
  });

  test('the footer credits the boats (Poly by Google, CC-BY 3.0) and says the scene is a Blender render, not WebGL', async ({ page }) => {
    await page.goto('/');
    const footer = page.locator('footer');
    await expect(footer).toContainText('Botes: Poly by Google (CC-BY 3.0)');
    await expect(footer.getByRole('link', { name: 'Poly by Google' })).toHaveAttribute('href', 'https://poly.pizza');
    await expect(footer).toContainText('renderizada en Blender');
    await expect(footer).not.toContainText(/webgl|3D/i);
  });

  test('keeps the portrait out of the hero', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.hero img:not(#escena img)')).toHaveCount(0);
  });

  test('every navbar anchor points at a rendered section', async ({ page }) => {
    await page.goto('/');
    const hrefs = await page.locator('nav[aria-label="Principal"] a').evaluateAll((links) =>
      links.map((link) => link.getAttribute('href') ?? ''),
    );
    expect(hrefs.length).toBeGreaterThanOrEqual(4);
    for (const href of hrefs) {
      expect(href).toMatch(/^\/#[a-z-]+$/);
      await expect(page.locator(href.slice(1)), `target of ${href}`).toHaveCount(1);
    }
  });

  test('Sobre mí shows the whoami block and three terminal cards', async ({ page }) => {
    await page.goto('/');
    const about = page.locator('#sobre-mi');
    await expect(about.getByRole('heading', { level: 2, name: 'Sobre mí' })).toBeVisible();
    const summary = about.locator('dl[aria-label="Resumen"]');
    await expect(summary.locator('dt')).toContainText(['rol', 'base', 'enfoque']);
    await expect(summary).toContainText('desarrollador full stack');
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

  test('Stack shows the five bento groups with icons', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#stack .bento-card')).toHaveCount(5);
    await expect(page.locator('#stack .tile').first()).toContainText('Next.js');
    await expect(page.locator('#stack .tile svg.ti')).not.toHaveCount(0);
  });

  test('Proyectos lists the Strapi projects, each with a preview or the illustrative label', async ({ page }) => {
    await page.goto('/');
    const cards = page.locator('#proyectos .project-card');
    await expect(cards).toHaveCount(3);
    await expect(cards.getByRole('heading', { level: 3 })).toHaveText([
      'Prototipo SaaS multi-tenant',
      'Selgesur, sitio web empresarial',
      'Este portafolio',
    ]);
    for (let index = 0; index < 3; index += 1) {
      const card = cards.nth(index);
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

  test('the theme toggle switches data-theme', async ({ page }) => {
    await page.goto('/');
    const html = page.locator('html');
    // The hero HUD sets data-hero-tone once the page has hydrated: clicking before that would do nothing.
    await expect(html).toHaveAttribute('data-hero-tone', /.+/);
    const before = await html.getAttribute('data-theme');
    await page.getByRole('button', { name: 'Cambiar tema' }).click();
    await expect(html).not.toHaveAttribute('data-theme', before ?? '');
  });

  test('the navbar anchors scroll to their section', async ({ page }) => {
    await page.goto('/');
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

    for (const theme of ['dark', 'light']) {
      test(`has no critical or serious accessibility violations (${theme} theme)`, async ({ page }) => {
        await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto(path);
        const results = await new AxeBuilder({ page }).analyze();
        const blocking = results.violations
          .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
          .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
        expect(blocking).toEqual([]);
      });
    }
  });
}
