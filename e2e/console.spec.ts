import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openHero } from './hero-helpers';

test.setTimeout(120_000);

const consoleDialog = (page: Page) => page.getByRole('dialog', { name: 'Consola del muelle' });
const input = (page: Page) => page.getByRole('textbox', { name: /esteban@ancud/ });
/** The console's only visible opener over the Hero: the hero «Abrir consola», on a desktop and, since M6.3 S5, on a phone too (past the Hero a phone shows the navbar's, hero-barra.spec.ts). */
const opener = (page: Page) => page.locator('#hero').getByRole('button', { name: /Abrir consola/ });

/** Opens the console from its button (the console UI is its own chunk: allow for the first compile in dev). */
async function openFromButton(page: Page) {
  await opener(page).click();
  await expect(consoleDialog(page)).toBeVisible({ timeout: 30_000 });
  await expect(input(page)).toBeFocused();
}

async function type(page: Page, command: string) {
  await input(page).fill(command);
  await page.keyboard.press('Enter');
}

test.describe('console', () => {
  test('is not loaded until it is opened, then its button opens it with the input focused', async ({ page }) => {
    await openHero(page);
    await expect(page.locator('#console')).toHaveCount(0);
    await expect(opener(page)).toHaveAttribute('aria-expanded', 'false');
    await openFromButton(page);
    await expect(opener(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.console-log')).toContainText('Bienvenido al muelle de elsoprime.');
  });

  test('the keyboard shortcut (~ or the backtick) opens and closes it', async ({ page }) => {
    await openHero(page);
    await page.keyboard.press('`');
    await expect(consoleDialog(page)).toBeVisible({ timeout: 30_000 });
    await expect(input(page)).toBeFocused();
    // Typing the key inside the input is just text.
    await page.keyboard.type('~');
    await expect(input(page)).toHaveValue('~');
    await input(page).fill('');
    await page.getByRole('button', { name: /Cerrar/ }).focus();
    await page.keyboard.press('~');
    await expect(consoleDialog(page)).toBeHidden();
  });

  test('Esc closes it and the focus returns to the button that opened it', async ({ page }) => {
    await openHero(page);
    await openFromButton(page);
    await page.keyboard.press('Escape');
    await expect(consoleDialog(page)).toBeHidden();
    await expect(opener(page)).toBeFocused();
    await expect(opener(page)).toHaveAttribute('aria-expanded', 'false');
  });

  test('opened by the shortcut with nothing focused, Esc puts the focus on the visible console button', async ({ page }) => {
    await openHero(page);
    await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
    await page.keyboard.press('`');
    await expect(input(page)).toBeFocused({ timeout: 30_000 });
    await page.keyboard.press('Escape');
    await expect(consoleDialog(page)).toBeHidden();
    await expect(opener(page)).toBeFocused();
  });

  test('the hero pill opens it too, on a desktop and on a phone (M6.3 S5), and the bar has no console button over the Hero', async ({ page }) => {
    await openHero(page);
    const pill = page.locator('#hero').getByRole('button', { name: /Abrir consola/ });
    await expect(page.getByRole('banner').getByRole('button', { name: /Abrir consola/ })).toBeHidden();
    await pill.click();
    await expect(consoleDialog(page)).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press('Escape');
    await expect(pill).toBeFocused();
  });

  test('help lists the commands; the echo and the output are in the log', async ({ page }) => {
    await openHero(page);
    await openFromButton(page);
    await type(page, 'help');
    const log = page.locator('.console-log');
    await expect(log).toContainText('esteban@ancud:~$ help');
    for (const command of ['ls', 'cd <casa>', 'abrir <proyecto>', 'cat <casa>', 'clima', 'ubicacion', 'mitos', 'clear']) await expect(log).toContainText(command);
    await expect(log).not.toContainText('theme');
    await expect(input(page)).toHaveValue('');
  });

  for (const command of ['cd cocina', 'cd proyectos', 'cd 1'] as const) {
    test(`${command} enters the kitchen`, async ({ page }) => {
      await openHero(page);
      await openFromButton(page);
      await type(page, command);
      await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
    });
  }

  test('the cocina chip enters the kitchen', async ({ page }) => {
    await openHero(page);
    await openFromButton(page);
    await consoleDialog(page).getByRole('button', { name: 'cd cocina' }).click();
    await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
  });

  test('cd galeria opens the Galería house panel', async ({ page }) => {
    await openHero(page);
    await openFromButton(page);
    await type(page, 'cd galeria');
    await expect(page.getByRole('dialog', { name: 'Galería' })).toBeVisible({ timeout: 30_000 });
    await expect(consoleDialog(page)).toBeHidden();
    await expect(page.locator('#hp-title')).toBeFocused();
    // The command stays in the log for when it is reopened.
    await page.keyboard.press('`');
    await expect(page.locator('.console-log')).toContainText('Entrando a galeria/');
    await page.keyboard.press('Escape');
    // Esc closed only the console: the house is still entered.
    await expect(page.getByRole('dialog', { name: 'Galería' })).toBeVisible();
  });

  test('cd .. leaves the house; an unknown house is an error and opens nothing', async ({ page }) => {
    await openHero(page);
    await openFromButton(page);
    await type(page, 'cd sotano');
    await expect(page.locator('.console-log')).toContainText('cd: no existe la casa "sotano". Prueba con ls.');
    await expect(page.locator('.house-panel')).toHaveCount(0);
    await type(page, 'cd contacto');
    await expect(page.getByRole('dialog', { name: 'Contacto' })).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press('`');
    await expect(input(page)).toBeFocused();
    await type(page, 'cd ..');
    await expect(page.locator('.house-panel')).toHaveCount(0);
    await expect(page.locator('.console-log')).toContainText('De vuelta en el muelle.');
  });

  test('abrir saas opens the SaaS project detail from the console', async ({ page }) => {
    await openHero(page);
    await openFromButton(page);
    await type(page, 'abrir saas');
    const open = page.getByRole('dialog', { name: 'Prototipo SaaS multi-tenant', exact: true });
    await expect(open).toBeVisible({ timeout: 30_000 });
    await expect(open).toHaveAttribute('data-project', 'prototipo-saas-multi-tenant');
    await expect(open.locator('.object-preview svg')).toHaveAttribute('data-kind', 'libro');
  });

  test('Tab completes commands and arguments, and lists the options when there are several', async ({ page }) => {
    await openHero(page);
    await openFromButton(page);
    await input(page).fill('he');
    await page.keyboard.press('Tab');
    await expect(input(page)).toHaveValue('help ');
    await expect(input(page)).toBeFocused();
    await input(page).fill('cd coc');
    await page.keyboard.press('Tab');
    await expect(input(page)).toHaveValue('cd cocina');
    await input(page).fill('cd gal');
    await page.keyboard.press('Tab');
    await expect(input(page)).toHaveValue('cd galeria');
    await input(page).fill('abrir sa');
    await page.keyboard.press('Tab');
    await expect(input(page)).toHaveValue('abrir prototipo-saas-multi-tenant');
    await input(page).fill('c');
    await page.keyboard.press('Tab');
    await expect(page.locator('.console-log p').last()).toHaveText('cd   cat   clima   clear');
    await expect(input(page)).toHaveValue('c');
  });

  test('the arrows walk the history', async ({ page }) => {
    await openHero(page);
    await openFromButton(page);
    await type(page, 'ls');
    await type(page, 'mitos');
    await page.keyboard.press('ArrowUp');
    await expect(input(page)).toHaveValue('mitos');
    await page.keyboard.press('ArrowUp');
    await expect(input(page)).toHaveValue('ls');
    await page.keyboard.press('ArrowDown');
    await expect(input(page)).toHaveValue('mitos');
    await page.keyboard.press('ArrowDown');
    await expect(input(page)).toHaveValue('');
  });

  test('ls, cat, ubicacion and clear print real data', async ({ page }) => {
    await openHero(page);
    await openFromButton(page);
    const log = page.locator('.console-log');
    await type(page, 'ls');
    await expect(log).toContainText('01-cocina/');
    await expect(log).toContainText('04-contacto/');
    await type(page, 'cat contacto');
    await expect(log).toContainText('GitHub: github.com/elsoprime');
    await type(page, 'ubicacion');
    await expect(log).toContainText('Ancud, Isla Grande de Chiloé, Chile · 41°52′S 73°49′W');
    await expect(log).toContainText(/Hora en Ancud: ([01]\d|2[0-3]):[0-5]\d/);
    await expect(log).toContainText('Paisaje inspirado en Chiloé');
    await type(page, 'clear');
    await expect(log.locator('p')).toHaveCount(0);
  });

  test('clima: the live weather or "no disponible", plus what the HUD simulates', async ({ page }) => {
    await openHero(page, '?hora=dia&clima=niebla');
    await openFromButton(page);
    await type(page, 'clima');
    const log = page.locator('.console-log');
    await expect(log).toContainText(/Clima en Ancud: -?\d+ °C · \w+ \(Open-Meteo, CC BY 4\.0\)\.|Clima en vivo no disponible por ahora\./);
    await expect(log).toContainText('La escena muestra: niebla');
  });

  test('mitos: only the Voladora that crosses the moon (lanchas-realistas T2, D6; no Caleuche since M6.3 S8); by day it says it only appears at the end of the night', async ({ page }) => {
    await openHero(page, '?hora=dia');
    await openFromButton(page);
    await type(page, 'mitos');
    const log = page.locator('.console-log');
    await expect(log).toContainText('• Voladora        · cruza el cielo frente a la luna');
    for (const name of ['Brujo', 'Pincoya', 'Trauco', 'Invunche', 'Caleuche']) await expect(log).not.toContainText(name);
    await expect(log).toContainText('Ahora no es de noche: solo aparece al final de la noche. Mueve la hora de la escena hacia la noche para verla.');
    await page.keyboard.press('Escape');
    await page.goto('/?hora=noche');
    await expect(page.locator('#hero')).toHaveAttribute('data-fx', /myth/);
    await opener(page).click();
    await expect(input(page)).toBeFocused({ timeout: 30_000 });
    await type(page, 'mitos');
    await expect(page.locator('.console-log')).toContainText('• Voladora');
    await expect(page.locator('.console-log')).not.toContainText('Ahora no es de noche');
  });

  test('there is no theme command: the page stays dark (D17)', async ({ page }) => {
    await openHero(page);
    await openFromButton(page);
    await type(page, 'theme');
    await expect(page.locator('.console-log')).toContainText('comando no encontrado: theme');
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/);
    await expect(page.locator('body')).toHaveCSS('color-scheme', 'dark');
  });

  test('an unknown command is an error', async ({ page }) => {
    await openHero(page);
    await openFromButton(page);
    await type(page, 'sudo');
    await expect(page.locator('.console-log p.out-err')).toHaveText('comando no encontrado: sudo. Escribe help.');
  });

  test('axe: no critical or serious violations with the console open, and nothing animates with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    await openFromButton(page);
    await type(page, 'help');
    const results = await new AxeBuilder({ page }).analyze();
    const blocking = results.violations
      .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
      .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
    expect(blocking).toEqual([]);
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
  });
});
