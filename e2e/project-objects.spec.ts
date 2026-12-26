import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openHero } from './hero-helpers';

test.setTimeout(120_000);

/** Opens the Proyectos house and returns its dialog and the titles of its objects, in order. */
async function openProjects(page: Page) {
  // S3/D-T7: the clock starts folded; open, it is a transient overlay over the scene, so this scene check opens it folded.
  await openHero(page, '?hud=plegado');
  // The Proyectos label now goes to /cocina; the Proyectos panel (full catalogue) is reached from "Sobre mí".
  await page.locator('#hero .labels').getByRole('button', { name: /Sobre mí/ }).click();
  await page.getByRole('button', { name: /Casa anterior/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Proyectos' });
  // Generous: in the dev server the lazy panel chunk may still be compiling the first time.
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  const titles = await dialog.locator('.object-card .object-text b').allTextContents();
  expect(titles.length).toBeGreaterThan(0);
  return { dialog, titles };
}

test.describe('projects as objects', () => {
  test('each project is an object card: illustration, object name, title, status, excerpt and tech', async ({ page }) => {
    const { dialog, titles } = await openProjects(page);
    const cards = dialog.locator('.object-card');
    await expect(cards).toHaveCount(titles.length);
    for (const index of titles.keys()) {
      const card = cards.nth(index);
      await expect(card.locator('svg.object-art')).toHaveAttribute('data-kind', /^(libro|diario|botella|neutral)$/);
      await expect(card.locator('.badge')).toContainText(/\S/);
      await expect(card.locator('.object-status')).toContainText(/\S/);
      await expect(card.locator('.object-excerpt')).toContainText(/\S/);
      await expect(card.getByRole('button')).toBeVisible();
    }
  });

  test('the real projects sit in their objects: the book, the newspaper and the bottle', async ({ page }) => {
    const { dialog } = await openProjects(page);
    const kinds = new Map<string, string | null>();
    for (const card of await dialog.locator('.object-card').all()) {
      kinds.set((await card.locator('.object-text b').textContent()) ?? '', await card.locator('svg.object-art').getAttribute('data-kind'));
    }
    if (kinds.has('Prototipo SaaS multi-tenant')) expect(kinds.get('Prototipo SaaS multi-tenant')).toBe('libro');
    if (kinds.has('Selgesur, sitio web empresarial')) expect(kinds.get('Selgesur, sitio web empresarial')).toBe('diario');
    if (kinds.has('Este portafolio')) expect(kinds.get('Este portafolio')).toBe('botella');
  });

  test('opening each object shows the project inside the panel; "Volver a los objetos" returns to the list', async ({ page }) => {
    const { dialog, titles } = await openProjects(page);
    for (const [index, title] of titles.entries()) {
      await dialog.locator('.object-card').nth(index).getByRole('button').click();
      const open = page.getByRole('dialog', { name: title, exact: true });
      await expect(open).toBeVisible();
      await expect(open).toHaveAttribute('data-project', /.+/);
      await expect(page.locator('#hp-title')).toBeFocused();
      // The screenshot when Strapi has one, else the illustrative layout, labelled (D2).
      const hasImage = (await open.locator('.object-preview.has-image').count()) > 0;
      if (!hasImage) await expect(open.locator('.object-preview figcaption')).toHaveText('Vista ilustrativa');
      await expect(open.locator('.mini .badge')).toContainText(/\S/);
      await open.getByRole('button', { name: '← Volver a los objetos' }).click();
      await expect(page.getByRole('dialog', { name: 'Proyectos', exact: true })).toBeVisible();
      await expect(page.locator('#hp-title')).toBeFocused();
      await expect(page.locator('.object-card')).toHaveCount(titles.length);
    }
  });

  test('previous and next project go through the objects and wrap around', async ({ page }) => {
    const { dialog, titles } = await openProjects(page);
    await dialog.locator('.object-card').first().getByRole('button').click();
    await expect(page.locator('#hp-title')).toHaveText(titles[0] ?? '');
    const next = page.getByRole('button', { name: 'Proyecto siguiente →' });
    for (let step = 1; step <= titles.length; step += 1) {
      await next.click();
      await expect(page.locator('#hp-title')).toHaveText(titles[step % titles.length] ?? '');
    }
    await page.getByRole('button', { name: '← Proyecto anterior' }).click();
    await expect(page.locator('#hp-title')).toHaveText(titles[(titles.length - 1) % titles.length] ?? '');
  });

  test('Esc goes back to the objects first, then leaves the house', async ({ page }) => {
    const { dialog } = await openProjects(page);
    await dialog.locator('.object-card').first().getByRole('button').click();
    await expect(page.locator('.house-panel[data-project]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.house-panel')).toBeVisible();
    await expect(page.locator('.house-panel[data-project]')).toHaveCount(0);
    await expect(page.locator('#hp-title')).toHaveText('Proyectos');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('the objects work from the keyboard', async ({ page }) => {
    await openProjects(page);
    const first = page.locator('.object-card').first().getByRole('button');
    await first.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.house-panel[data-project]')).toBeVisible();
  });

  test('the repository link of a project is in its card and its detail', async ({ page }) => {
    const { dialog } = await openProjects(page);
    const withRepo = dialog.locator('.object-card', { has: page.getByRole('link', { name: /Repositorio/ }) }).first();
    if ((await withRepo.count()) === 0) return;
    const href = await withRepo.getByRole('link', { name: /Repositorio/ }).getAttribute('href');
    await withRepo.getByRole('button').click();
    await expect(page.getByRole('dialog').getByRole('link', { name: /Repositorio/ })).toHaveAttribute('href', href ?? '');
  });

  test('axe: no critical or serious violations with the object list and an open object', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { dialog } = await openProjects(page);
    const check = async () => {
      const results = await new AxeBuilder({ page }).analyze();
      return results.violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
    };
    expect(await check()).toEqual([]);
    await dialog.locator('.object-card').first().getByRole('button').click();
    await expect(page.locator('.house-panel[data-project]')).toBeVisible();
    expect(await check()).toEqual([]);
  });

  test('reduced motion: opening an object animates nothing', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { dialog } = await openProjects(page);
    await dialog.locator('.object-card').first().getByRole('button').click();
    await expect(page.locator('.house-panel[data-project]')).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
  });
});
