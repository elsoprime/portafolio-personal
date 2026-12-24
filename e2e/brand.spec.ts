import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import sharp from 'sharp';
import { openHero } from './hero-helpers';

// Brand (marca-palafito, criteria 1-4): the palafito icon next to `<elsoprime>` in the header, and the same icon as favicon.
// Runs on both projects: desktop 1440 and mobile 390.

/** The approved icon (odd/tasks/marca-palafito.md, «Ícono aprobado»), verbatim. */
const APPROVED_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 388 360"><defs><radialGradient id="luz"><stop offset=".28" stop-color="#ff9b45" stop-opacity=".36"/><stop offset="1" stop-color="#ff9b45" stop-opacity="0"/></radialGradient></defs><g fill="#f6f0e4"><path d="M8 107 194 7 380 107 370 126 194 32 18 126Z"/><path d="M46 134 68 122V270H46ZM321 122l21 12v112h-44v-22h23Z"/><path d="M90 125h129v99h60v22h-82v-99h-85v28h57v22h-57v27h66v22H90Z"/><path d="M29 269h332v22H29zM64 289h21v56H64zm120 0h21v56h-21zm120 0h21v56h-21z"/><path d="M5 348q189-12 378 0-189 12-378 0Z"/></g><circle cx="270" cy="149" r="49" fill="url(#luz)"/><path fill="#f69b4a" d="M246 125h48v48h-48Z"/></svg>';

const brand = (page: Page) => page.locator('.navbar a.brand');
const icon = (page: Page) => brand(page).locator('.brand-icon');
const WHITE = 'rgb(255, 255, 255)';
const ORANGE = 'rgb(246, 155, 74)';

/** The shapes of an SVG as [fill, d] pairs (the strokes group, the glow, the window), to compare the header icon with icon.svg. */
const shapesOf = (svg: string) =>
  [...svg.matchAll(/<path (?:fill="([^"]+)" )?d="([^"]+)"/g)].map((match) => [match[1] ?? 'group', match[2]]);

/** Relative luminance (WCAG 2) of an sRGB color. */
const luminance = ([r, g, b]: number[]) =>
  [r, g, b].map((v) => ((v ?? 0) / 255 <= 0.03928 ? (v ?? 0) / 255 / 12.92 : (((v ?? 0) / 255 + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};
const rgb = (color: string) => (color.match(/\d+/g) ?? []).slice(0, 3).map(Number);

/**
 * Lowest contrast of `color` against what is behind `target` (over the Hero, its dark capsule over the sky): the same frame with only
 * the icon and the alias hidden, every pixel of the target's box (as .atl/marca-palafito/contrast.json measures it).
 */
async function lowestContrastBehind(page: Page, target: Locator, color: string): Promise<number> {
  const box = await target.boundingBox();
  if (!box) throw new Error('no box');
  const hide = await page.addStyleTag({ content: '.navbar .brand > * { visibility: hidden !important; }' });
  const shot = await page.screenshot({ clip: box, scale: 'css', animations: 'disabled' });
  await hide.evaluate((style) => style.parentNode?.removeChild(style));
  const { data } = await sharp(shot).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const fg = rgb(color);
  let lowest = Infinity;
  for (let i = 0; i < data.length; i += 3) lowest = Math.min(lowest, contrast(fg, [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0]));
  return lowest;
}

/** The brand's visible text split into runs of the same computed color, e.g. [['<elso', 'rgb(255, 255, 255)'], …]. */
const colorRuns = (page: Page) =>
  brand(page).evaluate((link) => {
    const runs: [string, string][] = [];
    const walker = document.createTreeWalker(link, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? '';
      if (!text.trim() || !node.parentElement) continue;
      const color = getComputedStyle(node.parentElement).color;
      const last = runs.at(-1);
      if (last && last[1] === color) last[0] += text;
      else runs.push([text, color]);
    }
    return runs;
  });

/** Past the Hero, where the bar turns solid (M6.3 S4: the Hero's height − 80 px). */
const pastHero = (page: Page) =>
  page.evaluate(() => window.scrollTo({ top: (document.querySelector<HTMLElement>('#hero')?.offsetHeight ?? 0) - 60, behavior: 'instant' }));

test.describe('brand in the header', () => {
  // Over the Hero the brand sits alone in its capsule, 16 px (M6.3 S5); past it, in the solid bar, 20 px as before.
  for (const where of ['over the Hero', 'in the solid bar'] as const) {
    test(`${where}: shows the palafito icon and, next to it, <elsoprime> as HTML text`, async ({ page }) => {
      await openHero(page);
      if (where === 'in the solid bar') {
        await pastHero(page);
        await expect(page.locator('.navbar')).toHaveClass(/\bsolid\b/);
      }
      const link = brand(page);
      await expect(link).toHaveCSS('font-size', where === 'over the Hero' ? '16px' : '20px');
      await expect(link).toBeVisible();
      await expect(link).toHaveText('<elsoprime>');
      // The palafito drawn inline (its strokes follow the header's tone, D2), with the same shapes as app/icon.svg (the favicon).
      const mark = icon(page);
      await expect(mark).toHaveCount(1);
      await expect(mark).toBeVisible();
      expect(shapesOf(await mark.evaluate((svg) => svg.outerHTML))).toEqual(shapesOf(APPROVED_SVG));
      await expect(mark).toHaveAttribute('viewBox', '0 0 388 360');
      expect(await mark.locator('circle').evaluate((c) => ['cx', 'cy', 'r'].map((name) => c.getAttribute(name)))).toEqual(['270', '149', '49']);
      // The alias is HTML text, not part of the picture: the SVG carries no text.
      await expect(mark.locator('text')).toHaveCount(0);
      expect(await mark.textContent()).toBe('');
      const iconBox = await mark.boundingBox();
      const textBox = await link.locator('.brand-name').boundingBox();
      expect(iconBox).not.toBeNull();
      expect(textBox).not.toBeNull();
      if (!iconBox || !textBox) return;
      // Next to each other: the icon on the left, the text right after it, on the same line.
      expect(iconBox.x + iconBox.width).toBeLessThanOrEqual(textBox.x);
      expect(textBox.x - (iconBox.x + iconBox.width)).toBeLessThan(24);
      const iconMiddle = iconBox.y + iconBox.height / 2;
      expect(iconMiddle).toBeGreaterThan(textBox.y);
      expect(iconMiddle).toBeLessThan(textBox.y + textBox.height);
    });
  }

  test('at night the strokes keep the ivory of the icon, <, elso and > are white and prime and the window are #F69B4A', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=despejado');
    await expect(page.locator('html')).toHaveAttribute('data-hero-tone', 'dark');
    await expect.poll(() => colorRuns(page)).toEqual([
      ['<elso', WHITE],
      ['prime', ORANGE],
      ['>', WHITE],
    ]);
    await expect(icon(page).locator('g')).toHaveCSS('fill', 'rgb(246, 240, 228)');
    await expect(icon(page).locator('path[fill="#f69b4a"]')).toHaveCSS('fill', ORANGE);
  });

  // M6.3 S5 (owner: «Cápsula oscura, como en la vista») replaces D2's dark tone on a light sky: over the Hero the brand keeps the
  // colours of the night in its dark capsule, and stands out from it.
  for (const hora of ['dia', 'atardecer'] as const) {
    test(`on the light sky (${hora}) the brand keeps the ivory strokes, white <, elso and > and #F69B4A prime in its dark capsule`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openHero(page, `?hora=${hora}&clima=despejado`);
      await expect(page.locator('html')).toHaveAttribute('data-hero-tone', 'light');
      await expect.poll(() => colorRuns(page)).toEqual([
        ['<elso', WHITE],
        ['prime', ORANGE],
        ['>', WHITE],
      ]);
      const ivory = 'rgb(246, 240, 228)';
      await expect(icon(page).locator('g')).toHaveCSS('fill', ivory);
      await expect(icon(page).locator('path[fill="#f69b4a"]')).toHaveCSS('fill', ORANGE);
      // Let the scene settle on the forced hour before reading what is behind.
      await page.waitForTimeout(1500);
      expect(await lowestContrastBehind(page, icon(page), ivory), 'icon strokes (graphics, WCAG 3:1)').toBeGreaterThanOrEqual(3);
      expect(await lowestContrastBehind(page, brand(page).locator('.brand-name'), WHITE), 'alias text (WCAG 4.5:1)').toBeGreaterThanOrEqual(4.5);
      expect(await lowestContrastBehind(page, brand(page).locator('.brand-prime'), ORANGE), 'prime (WCAG 4.5:1)').toBeGreaterThanOrEqual(4.5);
    });
  }

  test('links to the home page with one accessible name: the icon is decorative', async ({ page }) => {
    await page.goto('/proyectos');
    const link = page.getByRole('link', { name: '<elsoprime>', exact: true });
    await expect(link).toHaveAttribute('href', '/');
    await expect(link.locator('.brand-icon')).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('.navbar').getByRole('img')).toHaveCount(0);
    await link.click();
    await expect(page).toHaveURL(/\/$/);
  });

  for (const hora of ['dia', 'noche'] as const) {
    test(`the header has no critical or serious accessibility violations (${hora})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openHero(page, `?hora=${hora}&clima=despejado`);
      await expect(page.locator('html')).toHaveAttribute('data-hero-tone', hora === 'dia' ? 'light' : 'dark');
      const results = await new AxeBuilder({ page }).include('.navbar').analyze();
      const blocking = results.violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
      expect(blocking).toEqual([]);
    });
  }
});

test.describe('favicon', () => {
  test('the head links icon.svg and favicon.ico', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('head link[rel="icon"][href^="/icon.svg"]')).toHaveAttribute('type', 'image/svg+xml');
    await expect(page.locator('head link[rel="icon"][href^="/favicon.ico"]')).toHaveCount(1);
  });

  test('icon.svg is the approved palafito', async ({ request }) => {
    const response = await request.get('/icon.svg');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toMatch(/^image\/svg\+xml/);
    expect((await response.text()).trim()).toBe(APPROVED_SVG);
  });

  test('favicon.ico holds the palafito at 16, 32 and 48 px', async ({ page, request }) => {
    const response = await request.get('/favicon.ico');
    expect(response.status()).toBe(200);
    const ico = await response.body();
    // ICONDIR: reserved 0, type 1 (icon), then one 16-byte entry per image (width, height, …, size, offset).
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
    const entries = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
      const at = 6 + i * 16;
      const data = ico.subarray(ico.readUInt32LE(at + 12), ico.readUInt32LE(at + 12) + ico.readUInt32LE(at + 8));
      return { size: ico.readUInt8(at), png: data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), base64: data.toString('base64') };
    });
    expect(entries.map(({ size, png }) => ({ size, png }))).toEqual([16, 32, 48].map((size) => ({ size, png: true })));

    // Each image is the palafito: drawn on a canvas, it matches icon.svg rasterized by the browser at the same size.
    await page.goto('/');
    for (const { size, base64 } of entries) {
      const difference = await page.evaluate(
        async ({ size, base64 }) => {
          // The icon is 388 x 360: the square favicon keeps its proportions, centered on whole pixels (contain).
          // Both are painted over the page background, so only what is visible is compared (not the color of transparent pixels).
          const pixels = async (src: string, width: number, height: number) => {
            const img = new Image();
            img.src = src;
            await img.decode();
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const context = canvas.getContext('2d');
            if (!context) throw new Error('no 2d canvas');
            context.fillStyle = '#0a0a0f';
            context.fillRect(0, 0, size, size);
            context.drawImage(img, Math.floor((size - width) / 2), Math.floor((size - height) / 2), width, height);
            return context.getImageData(0, 0, size, size).data;
          };
          const [favicon, svg] = await Promise.all([
            pixels(`data:image/png;base64,${base64}`, size, size),
            pixels('/icon.svg', size, Math.round((size * 360) / 388)),
          ]);
          let total = 0;
          for (let i = 0; i < favicon.length; i++) total += Math.abs((favicon[i] ?? 0) - (svg[i] ?? 0));
          return total / favicon.length;
        },
        { size, base64 },
      );
      // Mean difference per channel (0-255): the palafito from another rasterizer measures 5-14, a different picture (the old icon) 56-65.
      expect(difference, `${size}px`).toBeLessThan(20);
    }
  });
});
