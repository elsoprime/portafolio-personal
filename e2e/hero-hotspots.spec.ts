import { expect, test } from '@playwright/test';
import { openHero } from './hero-helpers';

test.setTimeout(120_000);

test.describe('house hotspots', () => {
  test('four buttons in house order, each label centred on its house box and inside the viewport', async ({ page }) => {
    await openHero(page);
    const names = [/Mitos de Chiloé/, /Sobre mí/, /Galería/, /Contacto/];
    const view = page.viewportSize();
    const centres: number[] = [];
    for (const [index, name] of names.entries()) {
      const spot = page.locator('#hero .labels').getByRole('button', { name });
      await expect(spot).toBeVisible();
      await expect(spot).toHaveAttribute('data-house', String(index));
      const box = await spot.boundingBox();
      const label = await spot.locator('.house-tag').boundingBox();
      expect(box).not.toBeNull();
      expect(label).not.toBeNull();
      if (!box || !label || !view) continue;
      const centre = { x: label.x + label.width / 2, y: label.y + label.height / 2 };
      expect(centre.x).toBeGreaterThan(box.x);
      expect(centre.x).toBeLessThan(box.x + box.width);
      expect(centre.y).toBeGreaterThan(box.y);
      expect(centre.y).toBeLessThan(box.y + box.height);
      expect(label.x).toBeGreaterThanOrEqual(0);
      expect(label.x + label.width).toBeLessThanOrEqual(view.width);
      centres.push(centre.x);
    }
    expect(centres).toEqual([...centres].sort((a, b) => a - b));
  });

  for (const name of ['Mitos de Chiloé', 'Sobre mí', 'Galería', 'Contacto'] as const) {
    test(`activating ${name} enters its house: its interior route or the dialog with that heading`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      // S3/D-T7: the clock starts folded; open, it is a transient overlay over the scene, so this scene check opens it folded.
      await openHero(page, '?hud=plegado');
      await page.locator('#hero .labels').getByRole('button', { name: new RegExp(name) }).click();
      // The red house's interior is the kitchen route (project-kitchen.spec.ts), the yellow one's the room (habitacion.spec.ts, D-a); the others open their panel.
      if (name === 'Mitos de Chiloé') await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
      else if (name === 'Sobre mí') await expect(page).toHaveURL(/\/habitacion$/, { timeout: 30_000 });
      else await expect(page.getByRole('dialog', { name })).toBeVisible();
    });
  }

  // Where the house boxes reach the copy (Lighthouse's 412x823 phone and 1350x940 desktop, a 1280x800 laptop), a hotspot used to lie over the
  // CTA row: a click on the lower half of the GitHub button entered the house instead (Lighthouse target-size).
  for (const size of [{ width: 412, height: 823 }, { width: 1280, height: 800 }, { width: 1350, height: 940 }]) {
    test(`at ${size.width}x${size.height} no hotspot covers the links and buttons of the hero copy`, async ({ page }) => {
      await page.setViewportSize(size);
      await openHero(page);
      const covered = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('#hero .hero-copy a, #hero .hero-copy button')]
          .filter((control) => control.getClientRects().length > 0)
          .flatMap((control) => {
            const box = control.getBoundingClientRect();
            const hits: string[] = [];
            // A round control (GitHub) is only clickable inside its circle: skip samples on or outside the edge, where the hit test
            // falls to whatever lies under it whatever the stacking order is (0.85, 0.85 is 21.8 px from the centre of a 22 px circle).
            const radius = Math.min(box.width, box.height) / 2;
            const round = parseFloat(getComputedStyle(control).borderTopLeftRadius) >= radius;
            for (const fx of [0.15, 0.5, 0.85]) {
              for (const fy of [0.15, 0.5, 0.85]) {
                if (round && Math.hypot((fx - 0.5) * box.width, (fy - 0.5) * box.height) > radius - 2) continue;
                const top = document.elementFromPoint(box.left + box.width * fx, box.top + box.height * fy);
                if (top && !control.contains(top)) hits.push(`${control.getAttribute('aria-label') ?? control.textContent?.trim()} under ${top.className}`);
              }
            }
            return hits;
          }),
      );
      expect(covered).toEqual([]);
    });
  }

  test('work from the keyboard and light their label on focus', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    const spot = page.locator('#hero .labels').getByRole('button', { name: /Mitos de Chiloé/ });
    await spot.focus();
    await expect(spot).toBeFocused();
    // The label is a farol chilote with its sign (botones-pala-dalca, P6/P7 S9): focus rings it and warms the sign's frame, at any hour.
    await expect(spot.locator('.house-tag')).not.toHaveCSS('outline-style', 'none');
    await expect(spot.locator('.house-tag')).not.toHaveCSS('outline-width', '0px');
    await expect(spot.locator('.farol-sign')).toHaveCSS('border-top-color', 'rgb(185, 139, 87)');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
  });
});
