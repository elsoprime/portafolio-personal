import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openHero } from './hero-helpers';

test.setTimeout(120_000);

async function openProject(page: Page) {
  await openHero(page, '?hud=plegado');
  await page.locator('#hero').getByRole('button', { name: /Abrir consola/ }).click();
  const input = page.getByRole('textbox', { name: /esteban@ancud/ });
  await expect(input).toBeFocused({ timeout: 30_000 });
  await input.fill('abrir saas');
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Prototipo SaaS multi-tenant', exact: true });
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  return dialog;
}

test.describe('projects from the console', () => {
  test('abrir keeps the project detail, its illustration and its links', async ({ page }) => {
    const dialog = await openProject(page);
    await expect(dialog).toHaveAttribute('data-project', 'prototipo-saas-multi-tenant');
    await expect(dialog.locator('.object-preview svg')).toHaveAttribute('data-kind', 'libro');
    await expect(dialog.getByRole('link', { name: /Repositorio/ })).toHaveAttribute('href', /github\.com/);
    await expect(page.locator('#hp-title')).toBeFocused();
  });

  test('the back button returns to the myths panel and focuses its heading', async ({ page }) => {
    const project = await openProject(page);
    await project.getByRole('button', { name: '← Volver a Mitos de Chiloé', exact: true }).click();
    const panel = page.getByRole('dialog', { name: 'Mitos de Chiloé', exact: true });
    await expect(panel).toBeVisible();
    await expect(panel).not.toHaveAttribute('data-project', /.*/);
    await expect(panel.locator('.object-card')).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Entrar a la cocina', exact: true })).toBeVisible();
    await expect(page.locator('#hp-title')).toBeFocused();
  });

  test('project navigation and Esc return to the myths panel without a project list', async ({ page }) => {
    await openProject(page);
    await page.getByRole('button', { name: 'Proyecto siguiente →' }).click();
    await expect(page.locator('.house-panel[data-project]')).not.toHaveAttribute('data-project', 'prototipo-saas-multi-tenant');
    await page.getByRole('button', { name: '← Proyecto anterior' }).click();
    await expect(page.locator('#hp-title')).toHaveText('Prototipo SaaS multi-tenant');
    await page.keyboard.press('Escape');
    const panel = page.getByRole('dialog', { name: 'Mitos de Chiloé' });
    await expect(panel).toBeVisible();
    await expect(panel.locator('.object-card')).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Entrar a la cocina' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
  });

  test('axe and reduced motion with a project opened by console', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openProject(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')).toEqual([]);
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
  });
});
