import { expect, test, type Page } from '@playwright/test';
import { openHero } from './hero-helpers';

test.setTimeout(120_000);

/**
 * fix-puerta-retrato (odd/tasks/fix-puerta-retrato.md). T1 (S1, D-T1): with normal motion, client navigations to / land on the Hero
 * (Next turns the smooth scroll off while routing only when <html> has data-scroll-behavior="smooth"); same-page anchors stay smooth.
 * T2 (S2, D-T2, 3b): the portrait in Sobre mí takes its knobs from the CMS, is sharp at DPR 2, fades out on all four sides and never
 * covers the Hero's house labels.
 */

const redHouse = (page: Page) => page.locator('#hero .labels').getByRole('button', { name: /Mitos de Chiloé/ });
const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

/** The page stays at the top: smooth scrolling toward the footer (the S1 fault) would move it within this window. */
async function expectAtTop(page: Page): Promise<void> {
  await expect.poll(() => scrollY(page)).toBe(0);
  await page.waitForTimeout(1_000);
  expect(await scrollY(page)).toBe(0);
  await expect(page.locator('#hero')).toBeInViewport();
}

async function enterKitchen(page: Page): Promise<void> {
  await openHero(page, '?hud=plegado');
  await redHouse(page).click();
  await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
  await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
}

test.describe('T1 · back to the pier with normal motion (S1)', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  });

  test('the kitchen door lands on / with the Hero at the top and the focus on the red-house label', async ({ page }) => {
    await enterKitchen(page);
    await page.getByRole('button', { name: 'Ver el telar', exact: true }).click();
    await page.getByRole('button', { name: 'Ver la puerta', exact: true }).click();
    await expect.poll(async () => Number(await page.locator('.kroom').getAttribute('data-yaw'))).toBe(180);
    await page.getByRole('link', { name: 'Puerta: salir al muelle' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(redHouse(page)).toBeFocused({ timeout: 15_000 });
    await expectAtTop(page);
  });

  test('«← Volver al muelle» lands on / with the Hero at the top and the focus on the red-house label', async ({ page }) => {
    await enterKitchen(page);
    await page.getByRole('link', { name: /Volver al muelle/ }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(redHouse(page)).toBeFocused({ timeout: 15_000 });
    await expectAtTop(page);
  });

  test('the navbar brand from /proyectos lands on / at the top', async ({ page }) => {
    await page.goto('/proyectos');
    await expect(page.locator('.project-card').first()).toBeVisible();
    await page.locator('a.brand').click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('#hero .hotspot')).toHaveCount(4);
    await expectAtTop(page);
  });

  test('same-page anchors still scroll smoothly (criterion 2)', async ({ page }) => {
    // Plain /: from /?hud=… the link to /#proyectos would change the query too, which is a route change, not a same-page anchor.
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-hero-tone', /.+/);
    await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'smooth');
    await page.evaluate(() => window.scrollTo({ top: (document.querySelector<HTMLElement>('#hero')?.offsetHeight ?? 0) - 60, behavior: 'instant' }));
    const nav = page.getByRole('navigation', { name: 'Principal' });
    await expect(nav).toBeVisible();
    // Every scroll position the page passes through on the way: an instant jump has one, a smooth scroll many.
    await page.evaluate(() => {
      const seen: number[] = [];
      (window as unknown as { seenScroll: number[] }).seenScroll = seen;
      window.addEventListener('scroll', () => seen.push(window.scrollY));
    });
    await nav.locator('a[href="/#proyectos"]').click();
    await expect(page).toHaveURL(/#proyectos$/);
    await expect(page.locator('#proyectos')).toBeInViewport();
    const positions = await page.evaluate(() => new Set((window as unknown as { seenScroll: number[] }).seenScroll).size);
    expect(positions).toBeGreaterThan(2);
  });
});

test.describe('T2 · the portrait never covers the house labels (mobile, reduced motion)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the four house labels are hit-testable and clickable with the portrait on the page', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'one phone run is enough');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, '?hud=plegado');
    await expect(page.locator('figure.about-portrait')).toHaveCount(1);
    const labels = page.locator('#hero .labels').getByRole('button');
    await expect(labels).toHaveCount(4);
    for (let index = 0; index < 4; index += 1) {
      const hit = await labels.nth(index).evaluate((label) => {
        const box = label.getBoundingClientRect();
        const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return top !== null && label.closest('.hotspot')?.contains(top) === true;
      });
      expect(hit, `label ${index} is the element under its own centre`).toBe(true);
      await labels.nth(index).click({ trial: true, timeout: 5_000 });
    }
    // The yellow house now enters its room (habitación T1b, D-a): the click reaching the label is what this guards.
    const yellow = page.locator('#hero .labels').getByRole('button', { name: /Sobre mí/ });
    // Under load the labels may still be settling into place: click only once this one has not moved for a while and is the element under its own centre.
    await expect
      .poll(async () => {
        const before = await yellow.boundingBox();
        await page.waitForTimeout(400);
        const after = await yellow.boundingBox();
        if (!before || !after || before.x !== after.x || before.y !== after.y) return false;
        return yellow.evaluate((label) => {
          const box = label.getBoundingClientRect();
          const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
          return top !== null && label.closest('.hotspot')?.contains(top) === true;
        });
      })
      .toBe(true);
    await yellow.click({ timeout: 5_000 });
    await expect(page).toHaveURL(/\/habitacion$/, { timeout: 30_000 });
  });
});

test.describe('T2 · the portrait (S2, D-T2, 3b)', () => {
  test.use({ deviceScaleFactor: 2 });

  test('the portrait is sharp at DPR 2: its source is at least twice its rendered width', async ({ page }) => {
    await page.goto('/');
    const img = page.locator('#sobre-mi .about-portrait img');
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
    // naturalWidth of a srcset image is divided by the picked density: decode the chosen file on its own for its real pixel width.
    const { natural, rendered } = await img.evaluate(async (node: HTMLImageElement) => {
      const file = new Image();
      file.src = node.currentSrc;
      await file.decode();
      return { natural: file.naturalWidth, rendered: node.clientWidth };
    });
    expect(natural).toBeGreaterThanOrEqual(rendered * 2);
  });

  test('the figure carries the CMS knobs as CSS custom properties, and the picture uses them', async ({ page }) => {
    await page.goto('/');
    const figure = page.locator('#sobre-mi .about-portrait');
    const vars = await figure.evaluate((node) => {
      const style = getComputedStyle(node);
      return ['--portrait-opacity', '--portrait-blur', '--portrait-scale', '--portrait-x', '--portrait-y', '--mask-stop'].map((name) => style.getPropertyValue(name).trim());
    });
    for (const value of vars) expect(value).not.toBe('');
    const img = figure.locator('img');
    await expect(img).toHaveCSS('opacity', vars[0] ?? 'missing');
    const halo = await figure.evaluate((node) => getComputedStyle(node, '::before').filter);
    expect(halo).toBe(`blur(${vars[1]})`);
  });

  test('all four sides of the picture and of its halo dissolve into the page: at their edges they add nothing (3b)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const figure = page.locator('#sobre-mi .about-portrait');
    const img = figure.locator('img');
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
    const box = await img.boundingBox();
    if (!box) throw new Error('no portrait box');
    // The halo's own box (::before, absolutely placed in the figure), relative to the picture's box.
    const halo = await figure.evaluate((node) => {
      const style = getComputedStyle(node, '::before');
      return { x: parseFloat(style.left), y: parseFloat(style.top), width: parseFloat(style.width), height: parseFloat(style.height) };
    });
    const shot = async () => (await page.screenshot({ clip: box })).toString('base64');
    const toggle = (css: string) => page.addStyleTag({ content: css });
    // The page behind the picture still settles for a moment after load (a faint tone shift over the whole box, worse under load): measure
    // only once the box is pixel-identical across a whole second, so the three shots compare the same background.
    await expect
      .poll(async () => {
        const first = await shot();
        await page.waitForTimeout(500);
        const second = await shot();
        await page.waitForTimeout(500);
        return first === second && second === (await shot());
      }, { timeout: 30_000 })
      .toBe(true);
    const both = await shot();
    await toggle('.about-portrait img { visibility: hidden; }');
    const haloOnly = await shot();
    await toggle('.about-portrait::before { display: none; }');
    const empty = await shot();
    // Mean difference (0-255) between two screenshots in a 3 px band inside each side of `rect` (CSS px, relative to the picture), and in the middle.
    const bands = (a: string, b: string, rect: { x: number; y: number; width: number; height: number }) =>
      page.evaluate(
        async ([one64, two64, area]) => {
          const pixels = async (data: string) => {
            const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
            const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
            const context = canvas.getContext('2d');
            if (!context) throw new Error('no 2d context');
            context.drawImage(bitmap, 0, 0);
            return context.getImageData(0, 0, bitmap.width, bitmap.height);
          };
          const [one, two] = [await pixels(one64), await pixels(two64)];
          const scale = window.devicePixelRatio;
          const [x0, y0] = [Math.round(area.x * scale), Math.round(area.y * scale)];
          const [x1, y1] = [Math.min(one.width, Math.round((area.x + area.width) * scale)), Math.min(one.height, Math.round((area.y + area.height) * scale))];
          const mean = (inBand: (x: number, y: number) => boolean) => {
            let sum = 0;
            let count = 0;
            for (let y = Math.max(0, y0); y < y1; y += 1) {
              for (let x = Math.max(0, x0); x < x1; x += 1) {
                if (!inBand(x, y)) continue;
                const i = (y * one.width + x) * 4;
                for (let c = 0; c < 3; c += 1) sum += Math.abs((one.data[i + c] ?? 0) - (two.data[i + c] ?? 0)) / 3;
                count += 1;
              }
            }
            return count ? sum / count : 0;
          };
          const band = 3 * scale;
          const [cx, cy] = [(x0 + x1) / 2, y0 + (y1 - y0) * 0.4];
          return {
            top: mean((_x, y) => y < y0 + band),
            bottom: mean((_x, y) => y >= y1 - band),
            left: mean((x) => x < x0 + band),
            right: mean((x) => x >= x1 - band),
            middle: mean((x, y) => Math.abs(x - cx) < (x1 - x0) / 8 && Math.abs(y - cy) < (y1 - y0) / 8),
          };
        },
        [a, b, rect] as const,
      );
    const picture = await bands(both, haloOnly, { x: 0, y: 0, width: box.width, height: box.height });
    expect(picture.middle, 'the face shows').toBeGreaterThan(20);
    for (const side of ['top', 'bottom', 'left', 'right'] as const) expect(picture[side], `picture, ${side} edge`).toBeLessThan(1);
    const glow = await bands(haloOnly, empty, halo);
    expect(glow.middle, 'the halo shows').toBeGreaterThan(2);
    for (const side of ['top', 'bottom', 'left', 'right'] as const) expect(glow[side], `halo, ${side} edge`).toBeLessThan(1);
  });
});
