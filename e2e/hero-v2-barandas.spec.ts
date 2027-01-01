import { expect, test, type Page } from '@playwright/test';
import { HERO_V2_DOORS } from '../src/lib/hero-v2-assets';
import { heroV2DoorSet, heroV2Doors } from '../src/lib/hero-v2-doors';
import { heroV2Layout } from '../src/lib/hero-v2-layout';
import { hud } from './hero-helpers';

// Cielo Vivo V2, PR 03 (odd/tasks/cielo-vivo-v2-pr03-barandas.md): the four doors of the V2 hero, `?hero=v2`, dev only. WRITTEN, NOT RUN yet: the machine was busy (no servers, no e2e)
// when the code was written; it needs its first run before the PR (T4).

test.setTimeout(120_000);

type Box = { x: number; y: number; width: number; height: number };
const SIZES = [[1920, 950], [1440, 900], [2560, 1080], [3440, 1440], [1024, 768], [1280, 1024]] as const;
const NAMES = ['Mitos de Chiloé', 'Sobre mí', 'Galería', 'Contacto'] as const;
const SCENES = [
  { hora: 'dia', clima: 'despejado', scene: 'dia-parcial' },
  { hora: 'atardecer', clima: 'despejado', scene: 'atardecer-parcial' },
  { hora: 'noche', clima: 'despejado', scene: 'noche-parcial' },
] as const;

// C4 (pixels equal to the reference of the lab's SVG at +(435, 130)) has one documented exception (owner, L4: «Oscurecer un poco esas letras»):
// `letters-1-noche` differs from the lab only in its ink, #2b180c instead of #392012, so C9 holds for red x night. Every other piece stays exact.

const doors = (page: Page) => page.locator('#hero .hero-v2-doors');
const door = (page: Page, index: number) => page.locator(`#hero .hero-v2-door[data-house='${index}']`);

async function openV2(page: Page, size: readonly [number, number], query = '?hora=dia&clima=despejado&hud=abierto'): Promise<void> {
  await page.setViewportSize({ width: size[0], height: size[1] });
  await page.goto(`/${query}${query.includes('hero=') ? '' : `${query ? '&' : '?'}hero=v2`}`);
  await expect(page.locator('html')).toHaveAttribute('data-hero-tone', /.+/);
  await expect(doors(page)).toBeAttached({ timeout: 30_000 });
  for (const selector of ['.hero-v2-master', '.hero-v2-door-wood']) {
    await expect.poll(() => page.locator(selector).first().evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0), { timeout: 30_000 }).toBe(true);
  }
}

const rect = async (page: Page, selector: string): Promise<Box> => {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, selector).not.toBeNull();
  return box ?? { x: 0, y: 0, width: 0, height: 0 };
};

test.describe('hero v2 doors on desktop', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 901, 'desktop only (the new hero does not exist on a phone)');

  for (const size of SIZES) {
    test(`at ${size[0]}x${size[1]} every piece sits within 1 px of the V2 layout, the boxes hold the railings and measure 44x44 (C2, C6)`, async ({ page }) => {
      await openV2(page, size);
      const hero = await rect(page, '#hero');
      const layout = heroV2Layout(hero.width, hero.height);
      for (const door of heroV2Doors('dia')) {
        const button = await rect(page, `#hero .hero-v2-door[data-house='${door.index}']`);
        const at = layout.point(door.box.x, door.box.y);
        expect(Math.abs(button.x - (hero.x + at.x)), `x ${door.index}`).toBeLessThan(1);
        expect(Math.abs(button.y - (hero.y + at.y)), `y ${door.index}`).toBeLessThan(1);
        expect(button.width).toBeGreaterThanOrEqual(44);
        expect(button.height).toBeGreaterThanOrEqual(44);
        for (const [selector, piece] of [['.hero-v2-door-wood', door.wood], ['.hero-v2-door-lamp', door.lamp], ['.hero-v2-door-letters', door.letters]] as const) {
          const box = await rect(page, `#hero .hero-v2-door[data-house='${door.index}'] ${selector}`);
          const expected = layout.point(piece.x, piece.y);
          expect(Math.abs(box.x - (hero.x + expected.x)), `${selector} x ${door.index}`).toBeLessThan(1);
          expect(Math.abs(box.y - (hero.y + expected.y)), `${selector} y ${door.index}`).toBeLessThan(1);
          expect(Math.abs(box.width - piece.width * layout.scale), `${selector} width ${door.index}`).toBeLessThan(1);
        }
        // The railing, with its shadow, is inside its button.
        const wood = await rect(page, `#hero .hero-v2-door[data-house='${door.index}'] .hero-v2-door-wood`);
        expect(wood.x).toBeGreaterThanOrEqual(button.x - 0.5);
        expect(wood.x + wood.width).toBeLessThanOrEqual(button.x + button.width + 0.5);
        expect(wood.y + wood.height).toBeLessThanOrEqual(button.y + button.height + 0.5);
      }
    });
  }

  test('the layers are wood, then lamp, then letters, all decorative, and the name is the button label once (C3, C5)', async ({ page }) => {
    await openV2(page, SIZES[0]);
    await expect(doors(page)).toHaveAttribute('role', 'group');
    await expect(page.getByRole('group', { name: 'Casas del palafito' })).toHaveCount(1);
    for (const [index, name] of NAMES.entries()) {
      const button = door(page, index);
      await expect(button).toHaveAttribute('aria-label', name);
      await expect(page.getByRole('button', { name, exact: true })).toHaveCount(1);
      expect(await button.locator('img').evaluateAll((images) => images.map((img) => [img.className, img.getAttribute('alt'), img.getAttribute('aria-hidden')]))).toEqual([
        ['hero-v2-door-wood', '', 'true'],
        ['hero-v2-door-lamp', '', 'true'],
        ['hero-v2-door-letters', '', 'true'],
      ]);
    }
    // Outside the aria-hidden root, and before the copy in the DOM (so in tab order), like the labels.
    expect(await page.evaluate(() => document.querySelector('#hero .hero-v2-doors')?.closest('[aria-hidden="true"]') ?? null)).toBeNull();
    expect(await page.evaluate(() => ((document.querySelector('#hero .hero-v2-doors')?.compareDocumentPosition(document.querySelector('#hero .hero-fade') as Node) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0)).toBe(true);
    // The old labels are hidden, so no name is doubled.
    await expect(page.locator('#hero .labels')).toBeHidden();
  });

  test('the lamp and the letters follow the scene: day set by day and dusk, night set by night (S3)', async ({ page }) => {
    for (const { hora, clima, scene } of SCENES) {
      await openV2(page, SIZES[0], `?hora=${hora}&clima=${clima}&hud=abierto`);
      const set = heroV2DoorSet(scene);
      await expect(door(page, 0).locator('.hero-v2-door-lamp')).toHaveAttribute('data-set', set, { timeout: 30_000 });
      await expect(door(page, 0).locator('.hero-v2-door-lamp')).toHaveAttribute('src', `/hero/v2/barandas/${HERO_V2_DOORS[set].lamp[0].file}`);
      await expect(door(page, 0).locator('.hero-v2-door-lamp')).toHaveCount(1, { timeout: 5000 });
    }
  });

  test('a click on the centre and the ends of the letters and on the door of each house reaches its button (C6)', async ({ page }) => {
    await openV2(page, SIZES[0]);
    for (const [index] of NAMES.entries()) {
      const letters = await rect(page, `#hero .hero-v2-door[data-house='${index}'] .hero-v2-door-letters`);
      const button = await rect(page, `#hero .hero-v2-door[data-house='${index}']`);
      const points = [[letters.x + letters.width / 2, letters.y + letters.height / 2], [letters.x + 3, letters.y + letters.height / 2], [letters.x + letters.width - 3, letters.y + letters.height / 2], [button.x + button.width / 2, button.y + button.height * 0.3]] as const;
      for (const [x, y] of points) {
        expect(await page.evaluate(([px, py]) => document.elementFromPoint(px ?? 0, py ?? 0)?.closest('.hero-v2-door')?.getAttribute('data-house') ?? null, [x, y]), `house ${index} at ${Math.round(x)},${Math.round(y)}`).toBe(String(index));
      }
    }
  });

  for (const [index, name] of NAMES.entries()) {
    test(`activating ${name} enters its house (C5)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openV2(page, SIZES[0], '?hora=dia&clima=despejado&hud=plegado');
      await door(page, index).click();
      if (index === 0) await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
      else if (index === 1) await expect(page).toHaveURL(/\/habitacion$/, { timeout: 30_000 });
      else await expect(page.getByRole('dialog', { name })).toBeVisible();
    });
  }

  test('?casa= still enters the house and Esc returns the focus to that door; Enter and Space activate; inside the doors are hidden and unfocusable (C5, C7)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openV2(page, SIZES[0], '?hora=dia&clima=despejado&hud=plegado&casa=3');
    await expect(page.getByRole('dialog', { name: 'Galería' })).toBeVisible({ timeout: 30_000 });
    await expect(doors(page)).toBeHidden();
    await expect(door(page, 2)).not.toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(door(page, 2)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Galería' })).toBeVisible();
    await page.getByRole('button', { name: /Salir/ }).first().click();
    await expect(door(page, 2)).toBeFocused();
    await page.keyboard.press('Space');
    await expect(page.getByRole('dialog', { name: 'Galería' })).toBeVisible();
  });

  test('Tab goes through the four doors in order, then the copy and the HUD; the focus ring surrounds the railing with contrast >= 3:1 (C7)', async ({ page }) => {
    await openV2(page, SIZES[0], '?hora=noche&clima=despejado&hud=plegado');
    await door(page, 0).focus();
    const order: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      order.push(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? ''));
      await page.keyboard.press('Tab');
    }
    expect(order).toEqual([...NAMES]);
    const next = await page.evaluate(() => document.activeElement?.closest('.hero-copy, .hud') !== null);
    expect(next).toBe(true);
    await door(page, 1).focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const ring = await door(page, 1).locator('.hero-v2-door-wood').evaluate((wood) => {
      const style = getComputedStyle(wood);
      return { width: style.outlineWidth, color: style.outlineColor, halo: style.boxShadow };
    });
    expect(ring.width).toBe('2px');
    const channels = (color: string): number[] => (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const lum = (c: number[]): number => {
      const [r = 0, g = 0, b = 0] = c.map((v) => ((v / 255) <= 0.04045 ? v / 255 / 12.92 : (((v / 255) + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const halo = channels(ring.halo);
    const a = lum(channels(ring.color));
    const b = lum(halo);
    expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(3);
  });

  for (const hud_ of ['abierto', 'plegado'] as const) {
    test(`no door covers a link or button of the copy, nor a HUD control, with the HUD ${hud_} (C8)`, async ({ page }) => {
      for (const size of SIZES) {
        await openV2(page, size, `?hora=dia&clima=despejado&hud=${hud_}`);
        if (hud_ === 'abierto') await expect(hud(page)).toHaveAttribute('data-estado', 'expandido', { timeout: 30_000 });
        const covered = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('#hero .hero-copy a, #hero .hero-copy button, #hero .hud button, #hero .hud input, #hero .hud [role="slider"]')]
            .filter((control) => control.getClientRects().length > 0)
            .flatMap((control) => {
              const box = control.getBoundingClientRect();
              const hits: string[] = [];
              for (const [fx, fy] of [[0.5, 0.5], [0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]] as const) {
                const top = document.elementFromPoint(box.x + box.width * fx, box.y + box.height * fy);
                if (top?.closest('.hero-v2-door')) hits.push(`${control.className || control.tagName} at ${fx},${fy}`);
              }
              return hits;
            }),
        );
        expect(covered, `${size[0]}x${size[1]}`).toEqual([]);
      }
    });
  }

  for (const { hora, clima, scene } of SCENES) {
    test(`the letters read with contrast >= 4.5:1 on the rendered pixels in ${scene}, four houses (C9)`, async ({ page }) => {
      await openV2(page, SIZES[0], `?hora=${hora}&clima=${clima}&hud=plegado`);
      await expect(door(page, 0).locator('.hero-v2-door-lamp')).toHaveAttribute('data-set', heroV2DoorSet(scene), { timeout: 30_000 });
      await expect(door(page, 0).locator('.hero-v2-door-lamp')).toHaveCount(1, { timeout: 5000 });
      await page.addStyleTag({ content: '.hero-v2-door-letters { visibility: hidden !important; }' });
      for (let index = 0; index < 4; index += 1) {
        // L4: the night letters of house 0 (red) are drawn with #2b180c instead of the lab's #392012 (scripts/hero-v2-barandas.mjs).
        const fill = heroV2DoorSet(scene) === 'dia' ? [0x5b, 0x3a, 0x22] : index === 0 ? [0x2b, 0x18, 0x0c] : [0x39, 0x20, 0x12];
        const letters = await rect(page, `#hero .hero-v2-door[data-house='${index}'] .hero-v2-door-letters`);
        const shot = await page.screenshot({ clip: letters, animations: 'disabled' });
        const worst = await page.evaluate(async ({ data, ink }) => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
          const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
          const context = canvas.getContext('2d');
          if (!context) return 0;
          context.drawImage(bitmap, 0, 0);
          const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
          const lin = (v: number): number => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
          const lum = (r: number, g: number, b: number): number => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
          const lums: number[] = [];
          for (let i = 0; i < pixels.length; i += 4) lums.push(lum(pixels[i] ?? 0, pixels[i + 1] ?? 0, pixels[i + 2] ?? 0));
          lums.sort((a, b) => a - b);
          // The darkest 5 % of the backdrop is the worst case for dark ink on the wood.
          const background = lums[Math.floor(lums.length * 0.05)] ?? 0;
          const inkLum = lum(ink[0] ?? 0, ink[1] ?? 0, ink[2] ?? 0);
          return (Math.max(background, inkLum) + 0.05) / (Math.min(background, inkLum) + 0.05);
        }, { data: shot.toString('base64'), ink: fill });
        expect(worst, `${scene} house ${index} letters ${Math.round(letters.width)}x${Math.round(letters.height)} CSS px`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  test('the doors add only the railing files, no full-screen layer, and the page does not shift (C10)', async ({ page }) => {
    const requested: string[] = [];
    page.on('response', (response) => {
      if (response.url().includes('/hero/v2/barandas/')) requested.push(new URL(response.url()).pathname.split('/').pop() ?? '');
    });
    await page.addInitScript(() => {
      const shifts: number[] = [];
      Object.assign(window, { __cls: shifts });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) if (!(entry as PerformanceEntry & { hadRecentInput?: boolean }).hadRecentInput) shifts.push((entry as PerformanceEntry & { value?: number }).value ?? 0);
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await openV2(page, SIZES[0]);
    await page.waitForTimeout(1500);
    const set = new Set(requested);
    expect(set.size).toBeLessThanOrEqual(12); // 4 wood + 4 lamp + 4 letters of the active set
    expect(await page.evaluate(() => (window as unknown as { __cls: number[] }).__cls.reduce((a, b) => a + b, 0))).toBe(0);
    const full = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#hero .hero-v2-door img')].filter((img) => img.getBoundingClientRect().width * img.getBoundingClientRect().height > innerWidth * innerHeight * 0.05).length);
    expect(full).toBe(0);
  });

  test('entering a house zooms the V2 hero itself (D1)', async ({ page }) => {
    await openV2(page, SIZES[0], '?hora=dia&clima=despejado&hud=plegado');
    await door(page, 2).click();
    await expect(page.locator('#hero')).toHaveAttribute('data-house', '2');
    await expect.poll(() => page.locator('#hero .hero-v2').evaluate((el) => getComputedStyle(el).transform), { timeout: 5000 }).not.toBe('none');
    await expect(page.getByRole('dialog', { name: 'Galería' })).toBeVisible({ timeout: 10_000 });
  });
});
