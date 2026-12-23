import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openHero } from './hero-helpers';

// Brand (marca-palafito, criteria 1-4): the palafito icon next to `<elsoprime>` in the header, and the same icon as favicon.
// Runs on both projects: desktop 1440 and mobile 390.

/** The approved icon (odd/tasks/marca-palafito.md, «Ícono aprobado»), verbatim. */
const APPROVED_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 388 360"><defs><radialGradient id="luz"><stop offset=".28" stop-color="#ff9b45" stop-opacity=".36"/><stop offset="1" stop-color="#ff9b45" stop-opacity="0"/></radialGradient></defs><g fill="#f6f0e4"><path d="M8 107 194 7 380 107 370 126 194 32 18 126Z"/><path d="M46 134 68 122V270H46ZM321 122l21 12v112h-44v-22h23Z"/><path d="M90 125h129v99h60v22h-82v-99h-85v28h57v22h-57v27h66v22H90Z"/><path d="M29 269h332v22H29zM64 289h21v56H64zm120 0h21v56h-21zm120 0h21v56h-21z"/><path d="M5 348q189-12 378 0-189 12-378 0Z"/></g><circle cx="270" cy="149" r="49" fill="url(#luz)"/><path fill="#f69b4a" d="M246 125h48v48h-48Z"/></svg>';

const brand = (page: Page) => page.locator('.navbar a.brand');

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

test.describe('brand in the header', () => {
  test('shows the palafito icon and, next to it, <elsoprime> as HTML text', async ({ page }) => {
    await page.goto('/');
    const link = brand(page);
    await expect(link).toBeVisible();
    await expect(link).toHaveText('<elsoprime>');
    const icon = link.locator('img');
    await expect(icon).toHaveCount(1);
    await expect(icon).toHaveAttribute('src', /^\/icon\.svg/);
    await expect(icon).toBeVisible();
    await expect.poll(() => icon.evaluate((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0)).toBe(true);
    // The alias is HTML text, not part of the picture: no <svg> or <text> carries it.
    await expect(link.locator('svg')).toHaveCount(0);
    const iconBox = await icon.boundingBox();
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

  for (const hora of ['dia', 'noche'] as const) {
    test(`<, elso and > are white and prime is #F69B4A (${hora})`, async ({ page }) => {
      await openHero(page, `?hora=${hora}&clima=despejado`);
      await expect.poll(() => colorRuns(page)).toEqual([
        ['<elso', 'rgb(255, 255, 255)'],
        ['prime', 'rgb(246, 155, 74)'],
        ['>', 'rgb(255, 255, 255)'],
      ]);
    });
  }

  test('links to the home page with one accessible name: the icon is decorative', async ({ page }) => {
    await page.goto('/proyectos');
    const link = page.getByRole('link', { name: '<elsoprime>', exact: true });
    await expect(link).toHaveAttribute('href', '/');
    await expect(link.locator('img')).toHaveAttribute('alt', '');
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
