import { expect, test } from '@playwright/test';
import { hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

// S17: the night cast of the lab (brujo, voladora, pincoya, trauco and invunche on islotes) and the Corcovado layer.

const FIGURES = ['.myth-brujo', '.myth-voladora', '.myth-pincoya', '.islet-trauco .myth-trauco', '.islet-invunche .myth-invunche'] as const;
const MYTH_FILES = /\/hero\/marea\/(brujo|voladora|pincoya|trauco|invunche|islotes)\./;

test.describe('night cast', () => {
  test('by day the cast is out of the layout and no myth or islet image is requested, not even after the whole scene has been touched', async ({ page }) => {
    const requested: string[] = [];
    page.on('request', (request) => {
      if (MYTH_FILES.test(request.url())) requested.push(request.url());
    });
    await openHero(page, '?hora=dia&clima=despejado');
    await expect(page.locator('#escena .myth-cast')).toHaveCSS('display', 'none');
    await hud(page).getByRole('slider', { name: 'Hora de la escena' }).fill('70');
    await expect(page.locator('#escena .myth-cast')).toHaveCSS('display', 'none');
    await page.waitForTimeout(1500);
    expect(requested).toEqual([]);
  });

  test('the cast appears only after t = 0.75 and its images are requested then', async ({ page }) => {
    const requested = new Set<string>();
    page.on('request', (request) => {
      const match = MYTH_FILES.exec(request.url());
      if (match?.[1]) requested.add(match[1]);
    });
    await openHero(page, '?hora=dia&clima=despejado');
    const slider = hud(page).getByRole('slider', { name: 'Hora de la escena' });
    await slider.fill('75');
    await expect(page.locator('#escena .myth-cast')).toBeHidden();
    await slider.fill('76');
    await expect(page.locator('#escena .myth-cast')).toBeVisible();
    const opacity = Number(await page.locator('#escena .myth-cast').evaluate((el) => getComputedStyle(el).opacity));
    expect(opacity).toBeGreaterThan(0);
    expect(opacity).toBeLessThan(1);
    await slider.fill('100');
    await expect(page.locator('#escena .myth-cast')).toHaveCSS('opacity', '1');
    await expect.poll(() => [...requested].sort(), { timeout: 15_000 }).toEqual(['brujo', 'invunche', 'islotes', 'pincoya', 'trauco', 'voladora']);
  });

  test('at night the five figures are inside the viewport and the islets are whole, with the figure standing on the rock', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=despejado');
    const view = page.viewportSize();
    expect(view).not.toBeNull();
    if (!view) return;
    for (const selector of FIGURES) {
      const box = await page.locator(`#escena .myth-cast ${selector}`).boundingBox();
      expect(box, selector).not.toBeNull();
      if (!box) continue;
      expect(box.x, `${selector} left`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${selector} right`).toBeLessThanOrEqual(view.width);
      expect(box.y, `${selector} top`).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, `${selector} bottom`).toBeLessThanOrEqual(view.height);
    }
    for (const name of ['trauco', 'invunche']) {
      const rock = await page.locator(`#escena .islet-${name}`).boundingBox();
      const figure = await page.locator(`#escena .myth-${name}`).boundingBox();
      expect(rock, name).not.toBeNull();
      expect(figure, name).not.toBeNull();
      if (!rock || !figure) continue;
      expect(rock.x, `${name} rock left`).toBeGreaterThanOrEqual(0);
      expect(rock.x + rock.width, `${name} rock right`).toBeLessThanOrEqual(view.width);
      // The feet (84 % of the figure's box) rest on the rock's shelf, between 46 % and 69 % of its height (check.cjs of the lab).
      const foot = figure.y + figure.height * 0.84;
      expect(foot, `${name} foot`).toBeGreaterThan(rock.y + rock.height * 0.46);
      expect(foot, `${name} foot`).toBeLessThan(rock.y + rock.height * 0.69);
    }
  });

  test('the image of every figure is decoded at night', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=despejado');
    for (const selector of FIGURES) {
      const url = await page.locator(`#escena .myth-cast ${selector}`).evaluate((el) => /url\("([^"]+)"\)/.exec(getComputedStyle(el).backgroundImage)?.[1] ?? '');
      expect(url, selector).toMatch(/\/hero\/marea\/\w+\.(avif|webp)$/);
      await expect.poll(() => page.evaluate(async (src) => (await fetch(src)).ok, url), { message: selector }).toBe(true);
    }
  });

  test('nothing from the cast or the Corcovado layer takes a click: the houses and the HUD answer at their centre', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=despejado');
    await expect(page.locator('#escena .corcovado')).toBeVisible();
    for (const selector of ['#escena .myth-cast', '#escena .myth-cast *', '#escena .corcovado']) {
      const events = await page.locator(selector).evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).pointerEvents));
      expect(new Set(events), selector).toEqual(new Set(['none']));
    }
    for (let index = 0; index < 4; index++) {
      const hit = await page.locator(`#hero .hotspot[data-house="${index}"]`).evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('.hotspot')?.getAttribute('data-house') ?? null;
      });
      expect(hit, `house ${index}`).toBe(String(index));
    }
    const covered = await hud(page).locator('input, button, select').evaluateAll((nodes) =>
      nodes.filter((node) => {
        const rect = node.getBoundingClientRect();
        return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('.myth-cast, .corcovado') != null;
      }).length,
    );
    expect(covered).toBe(0);
  });

  test('with reduced motion the cast stands in a fixed pose: visible at night, nothing of it animates', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, '?hora=noche&clima=despejado');
    await expect(page.locator('#escena .myth-cast')).toBeVisible();
    for (const selector of FIGURES) await expect(page.locator(`#escena .myth-cast ${selector}`)).toHaveCSS('opacity', '1');
    const animating = await page.evaluate(() => [...document.querySelectorAll('#escena .myth-cast, #escena .myth-cast *')].flatMap((el) => el.getAnimations()).length);
    expect(animating).toBe(0);
  });

  test('a paused scene stops the cast, and Reanudar brings it back', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=despejado');
    const running = (): Promise<number> =>
      page.evaluate(() => [...document.querySelectorAll('#escena .myth-cast *')].flatMap((el) => el.getAnimations()).filter((a) => a.playState === 'running').length);
    await expect.poll(running).toBe(3);
    const pause = hud(page).getByRole('button', { name: /^(Pausar|Reanudar)$/ });
    await pause.click();
    await expect.poll(running).toBe(0);
    await pause.click();
    await expect.poll(running).toBe(3);
  });
});

test.describe('Corcovado', () => {
  test('is mounted after the LCP image, never preloaded, and the lab filter follows the light', async ({ page }) => {
    const order: string[] = [];
    page.on('requestfinished', (request) => {
      const match = /\/hero\/marea\/(day|tarde|night|corcovado)[-.]/.exec(request.url());
      if (match?.[1]) order.push(match[1]);
    });
    await page.goto('/?hora=dia&clima=despejado');
    await expect(page.locator('#escena .corcovado')).toBeVisible();
    await expect.poll(() => order.includes('corcovado')).toBe(true);
    expect(order.indexOf('day')).toBeGreaterThanOrEqual(0);
    expect(order.indexOf('day')).toBeLessThan(order.indexOf('corcovado'));
    await expect(page.locator('link[rel="preload"][href*="corcovado"], link[rel="preload"][imagesrcset*="corcovado"]')).toHaveCount(0);
    const filter = page.locator('#escena .corcovado');
    // The dev override of the time is applied by the HUD after a dynamic import: wait for it, or it would overwrite the slider.
    await expect(hud(page)).toHaveAttribute('data-scene-mode', 'manual');
    await expect(filter).toHaveCSS('filter', /brightness\(1\) sepia\(0\) hue-rotate\(0deg\)/);
    await hud(page).getByRole('slider', { name: 'Hora de la escena' }).fill('100');
    await expect(filter).toHaveCSS('filter', /brightness\(0\.35\) sepia\(0\.7\) hue-rotate\(160deg\)/);
  });

  test('sits above the backgrounds and under the coast and the houses', async ({ page }) => {
    await openHero(page, '?hora=dia&clima=despejado');
    await expect(page.locator('#escena .corcovado')).toBeVisible();
    const order = await page.evaluate(() => {
      const all = [...document.querySelectorAll('#escena .layer-back > *, #escena .layer-front > *')];
      const index = (selector: string) => all.findIndex((el) => el.matches(selector) || el.querySelector(selector) !== null);
      return { phase: index('.phase'), corcovado: index('.corcovado'), coast: index('.coast') };
    });
    expect(order.phase).toBeLessThan(order.corcovado);
    expect(order.corcovado).toBeLessThan(order.coast);
    expect(order.corcovado).toBeGreaterThanOrEqual(0);
  });
});
