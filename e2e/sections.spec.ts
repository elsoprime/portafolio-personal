import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('home', () => {
  test('shows the hero heading and the static hero copy', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Esteban Leonardo');
    await expect(page.locator('.hero .headline')).toHaveText('Desarrollador Full Stack');
    await expect(page.getByRole('link', { name: 'Explorar proyectos →' })).toBeVisible();
    await expect(page.locator('.hero a[href="https://github.com/elsoprime"]')).toBeVisible();
    await expect(page.locator('#escena[data-scene-mount]')).toHaveCount(1);
  });

  test('keeps the portrait out of the hero', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.hero img')).toHaveCount(0);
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
