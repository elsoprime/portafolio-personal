import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { parseEnv } from '../src/lib/env';

// SEO (T17). Absolute URLs come from NEXT_PUBLIC_SITE_URL; the e2e server runs without it, so the base is the dev default.
const SITE = parseEnv({}).NEXT_PUBLIC_SITE_URL;

const head = (page: Page) => ({
  meta: (attr: 'name' | 'property', key: string) => page.locator(`head meta[${attr}="${key}"]`),
  canonical: page.locator('head link[rel="canonical"]'),
});

test('robots.txt allows everything but the API and points at the sitemap', async ({ request }) => {
  const response = await request.get('/robots.txt');
  expect(response.status()).toBe(200);
  const body = await response.text();
  expect(body).toMatch(/^User-Agent: \*$/m);
  expect(body).toMatch(/^Allow: \/$/m);
  expect(body).toMatch(/^Disallow: \/api\/$/m);
  expect(body).toMatch(new RegExp(`^Sitemap: ${SITE}/sitemap\\.xml$`, 'm'));
});

test('sitemap.xml lists the four public pages with absolute URLs', async ({ request }) => {
  const response = await request.get('/sitemap.xml');
  expect(response.status()).toBe(200);
  const locs = [...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  expect(locs).toEqual([`${SITE}/`, `${SITE}/proyectos`, `${SITE}/cocina`, `${SITE}/habitacion`]);
});

test('the home head has the title, description, canonical, Open Graph and Twitter card', async ({ page, baseURL }) => {
  // `next dev` resolves the `opengraph-image` file against http://localhost:<its own port>, not metadataBase (next build uses SITE).
  const devOrigin = `http://localhost:${new URL(baseURL ?? SITE).port}`;
  await page.goto('/');
  const { meta, canonical } = head(page);
  await expect(page).toHaveTitle('Esteban Leonardo · Desarrollador Full Stack');
  await expect(meta('name', 'description')).toHaveAttribute('content', /^Esteban Leonardo, desarrollador full stack en Ancud, Chiloé\./);
  // Next writes the root canonical without a trailing slash (metadataBase + '/').
  await expect(canonical).toHaveAttribute('href', SITE);
  await expect(meta('property', 'og:url')).toHaveAttribute('content', SITE);
  await expect(meta('property', 'og:title')).toHaveAttribute('content', 'Esteban Leonardo · Desarrollador Full Stack');
  await expect(meta('property', 'og:type')).toHaveAttribute('content', 'website');
  await expect(meta('property', 'og:locale')).toHaveAttribute('content', 'es_CL');
  await expect(meta('property', 'og:site_name')).toHaveAttribute('content', 'Esteban Leonardo');
  await expect(meta('property', 'og:image')).toHaveAttribute('content', new RegExp(`^${devOrigin}/opengraph-image\\.jpg`));
  await expect(meta('property', 'og:image:width')).toHaveAttribute('content', '1200');
  await expect(meta('property', 'og:image:height')).toHaveAttribute('content', '630');
  await expect(meta('property', 'og:image:alt')).toHaveAttribute('content', /^Ilustración generada con IA y editada por Esteban Leonardo/);
  await expect(meta('name', 'twitter:card')).toHaveAttribute('content', 'summary_large_image');
});

test('the share image is served as a 1200x630 JPEG', async ({ page, request }) => {
  await page.goto('/');
  const url = await page.locator('head meta[property="og:image"]').getAttribute('content');
  expect(url).not.toBeNull();
  const response = await request.get(new URL(url ?? '').pathname);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toBe('image/jpeg');
});

for (const [path, title] of [
  ['/proyectos', 'Proyectos · Esteban Leonardo'],
  ['/cocina', 'La cocina · Esteban Leonardo'],
  ['/habitacion', 'La habitación · Esteban Leonardo'],
] as const) {
  test(`${path} has its own title, a description and a canonical without query`, async ({ page }) => {
    await page.goto(`${path}?category=website`);
    const { meta, canonical } = head(page);
    await expect(page).toHaveTitle(title);
    await expect(meta('name', 'description')).toHaveAttribute('content', /\S/);
    await expect(canonical).toHaveAttribute('href', `${SITE}${path}`);
  });
}

for (const path of ['/proyectos', '/cocina', '/habitacion'] as const) {
  test(`${path} declares og:url equal to its canonical and keeps the shared Open Graph fields`, async ({ page }) => {
    await page.goto(`${path}?category=website`);
    const { meta, canonical } = head(page);
    await expect(canonical).toHaveAttribute('href', `${SITE}${path}`);
    await expect(meta('property', 'og:url')).toHaveAttribute('content', `${SITE}${path}`);
    await expect(meta('property', 'og:type')).toHaveAttribute('content', 'website');
    await expect(meta('property', 'og:locale')).toHaveAttribute('content', 'es_CL');
    await expect(meta('property', 'og:site_name')).toHaveAttribute('content', 'Esteban Leonardo');
    await expect(meta('property', 'og:image')).toHaveAttribute('content', /\/opengraph-image\.jpg/);
  });
}

test('an unknown route answers 404 with the Spanish page and a way home', async ({ page }) => {
  const response = await page.goto('/no-existe');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Página no encontrada');
  await expect(page.getByRole('link', { name: 'Volver al inicio' })).toHaveAttribute('href', '/');
  await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test('the 404 page has no critical or serious accessibility violations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/no-existe');
  const results = await new AxeBuilder({ page }).analyze();
  const blocking = results.violations
    .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
    .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
  expect(blocking).toEqual([]);
});
