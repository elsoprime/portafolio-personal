import { expect, test, type Locator, type Page } from '@playwright/test';
import { openHero } from './hero-helpers';

test.setTimeout(120_000);

// C3 (S2–S4): the project description in the house panel and the experience description in Trayectoria keep their line breaks, as the
// vitrina does (.ficha-body p). The real components with Strapi's content; only the text of the description is swapped for a fixed one
// with a paragraph break, so the check does not depend on what is published.
const TEXT = 'Uno\n\nDos';

/** Lines the paragraph takes: three for «Uno», the blank line and «Dos» when the breaks are kept, one when they collapse. */
const lines = (paragraph: Locator) =>
  paragraph.evaluate((node) => Math.round(node.getBoundingClientRect().height / parseFloat(getComputedStyle(node).lineHeight)));

/** Slug of the first published project with a description (house-panel.spec.ts reads Strapi the same way). */
async function projectWithDescription(page: Page): Promise<string> {
  const response = await page.request.get(`${process.env.STRAPI_URL ?? 'http://localhost:1337'}/api/projects`);
  expect(response.ok()).toBe(true);
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== 'object' || !('data' in payload) || !Array.isArray(payload.data)) throw new Error('Invalid project collection');
  const rows: unknown[] = payload.data;
  for (const row of rows) {
    if (row && typeof row === 'object' && 'slug' in row && typeof row.slug === 'string' && 'description' in row && typeof row.description === 'string' && row.description.trim()) return row.slug;
  }
  throw new Error('Strapi has no published project with a description');
}

test('the project description in the house panel keeps its line breaks; the excerpt beside it does not change', async ({ page }) => {
  const slug = await projectWithDescription(page);
  await openHero(page);
  // The console opens a project in the house panel (console.spec.ts: «abrir saas»).
  await page.keyboard.press('`');
  const input = page.getByRole('textbox', { name: /esteban@ancud/ });
  await expect(input).toBeFocused({ timeout: 30_000 });
  await input.fill(`abrir ${slug}`);
  await page.keyboard.press('Enter');
  const panel = page.locator(`.house-panel[data-project="${slug}"]`);
  await expect(panel).toBeVisible({ timeout: 30_000 });
  const description = panel.locator('.hp-body .ficha-desc');
  await expect(description).toHaveCount(1);
  // The owner asked for air between the excerpt card and the description: the same 12 px as the card above and the tech list below.
  const gap = await description.evaluate((node) => Math.round(node.getBoundingClientRect().top - node.previousElementSibling!.getBoundingClientRect().bottom));
  expect(gap).toBe(12);
  await description.evaluate((node, text) => { node.textContent = text; }, TEXT);
  await expect(description).toHaveCSS('white-space', 'pre-wrap');
  expect(await lines(description)).toBe(3);
  await expect(panel.locator('.hp-body .mini p')).toHaveCSS('white-space', 'normal');
});

test('the experience description in Trayectoria keeps its line breaks', async ({ page }) => {
  await page.goto('/');
  // Hydrated (house-panel.spec.ts waits the same way).
  await expect(page.locator('html')).toHaveAttribute('data-hero-tone', /.+/);
  const card = page.locator('#trayectoria .knot-card').filter({ has: page.locator('p') }).first();
  const description = card.locator('p');
  await expect(description).toHaveCount(1);
  await description.evaluate((node, text) => { node.textContent = text; }, TEXT);
  await expect(description).toHaveCSS('white-space', 'pre-wrap');
  expect(await lines(description)).toBe(3);
  await expect(card.locator('h3')).toHaveCSS('white-space', 'normal');
});
