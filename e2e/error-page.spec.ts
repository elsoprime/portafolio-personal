import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Runs only with playwright.prod.config.ts (`npm run test:e2e:prod`): `next start` with STRAPI_URL pointing at a port where
// nothing listens. In production a Strapi failure throws (src/lib/strapi.ts) and the dynamic /proyectos renders src/app/error.tsx.
test.describe('error page (production, Strapi unreachable)', () => {
  test('/proyectos shows «Contenido no disponible» with a retry button, and axe finds no critical or serious violations', async ({ page }) => {
    await page.goto('/proyectos');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Contenido no disponible');
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    const blocking = results.violations
      .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
      .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
    expect(blocking).toEqual([]);
  });
});
