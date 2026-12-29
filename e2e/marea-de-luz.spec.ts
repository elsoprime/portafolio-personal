import { expect, test, type Locator, type Page } from '@playwright/test';
import { openHero } from './hero-helpers';

// Marea de luz — the live scene of banda2 (bandas-secciones T4b, S16 §7, S17): the mixed sky of the three church
// paintings with the live sun and moon (the printed ones are patched away), the bruma in banks, the leaves with their
// pointer gust, all on the one atmosphere clock. The contract here is the one S17 gave the bands: the server still
// underneath never moves (the secciones-chiloe spec keeps watching that); this spec watches the canvas contract —
// testable state via data attributes on the band, pixels only where the painting itself is the question.

test.setTimeout(90_000);

const banda = (page: Page) => page.locator("[data-banda='banda2']");
const traerAlCentro = (target: Locator) => target.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));

/** The live astro state the painter publishes on the band: `x,y` in the 1440 × 618 canvas space, present only while the
 *  astro's alpha is over zero. */
const astro = async (page: Page, cual: 'sol' | 'luna'): Promise<{ x: number; y: number } | null> => {
  const valor = await banda(page).getAttribute(`data-astro-${cual}`);
  if (valor === null) return null;
  const [x = '', y = ''] = valor.split(',');
  return { x: Number(x), y: Number(y) };
};

/** sRGB luminance of one pixel of the composed sky canvas, at a point of the 1440 × 618 lab space (the canvas is that space times the
 *  factor of the source it loaded: 1440 → 1, 2880 → 2). */
const pixelCielo = (page: Page, x: number, y: number): Promise<number> =>
  page.evaluate(([px, py]) => {
    const canvas = document.querySelector<HTMLCanvasElement>("[data-banda='banda2'] canvas.cielo");
    if (!canvas) throw new Error('no cielo canvas');
    const k = canvas.width / 1440;
    const cx = Math.round((px ?? 0) * k);
    const cy = Math.round((py ?? 0) * k);
    const g = canvas.getContext('2d');
    if (!g) throw new Error('no 2d context');
    const d = g.getImageData(cx, cy, 1, 1).data;
    return (0.2126 * (d[0] ?? 0) + 0.7152 * (d[1] ?? 0) + 0.0722 * (d[2] ?? 0)) / 255;
  }, [x, y]);

const esperarPintado = (page: Page) => expect(banda(page)).toHaveAttribute('data-lista', 'true', { timeout: 30_000 });

// The arc of atmosfera.astros(…, 1) — computed from the same canvas constants (LIENZO.haz: 07–20 windows).
const ARCO = {
  '12:00': { x: 420 + 210 * (5 / 13), y: 159 - 61 * Math.sin((5 / 13) * Math.PI) },
  '19:00': { x: 420 + 210 * (12 / 13), y: 159 - 61 * Math.sin((12 / 13) * Math.PI) },
  '22:00': { x: 420 + 210 * 0.5, y: 127 - 26 * Math.sin(0.5 * 2.3) },
  '06:30': { x: 420 + 210 * 0.9, y: 127 - 26 * Math.sin(0.9 * 2.3) },
} as const;

test.describe('A · the mixed sky of the church band', () => {
  for (const [hora, esperado] of Object.entries(ARCO)) {
    const esSol = Number(hora.slice(0, 2)) >= 9 && Number(hora.slice(0, 2)) < 20;
    test(`at ${hora} the ${esSol ? 'sun' : 'moon'} rides the band's sky at its arc position, alone`, async ({ page }) => {
      await openHero(page, `?hora=${hora}&clima=despejado`);
      await traerAlCentro(banda(page));
      await esperarPintado(page);
      const sol = await astro(page, 'sol');
      const luna = await astro(page, 'luna');
      if (esSol) {
        expect(sol, `${hora}: the sun is up`).not.toBeNull();
        expect(luna, `${hora}: no moon during the day`).toBeNull();
        expect(sol!.x, `${hora}: sun x on its arc`).toBeCloseTo(esperado.x, 0);
        expect(sol!.y, `${hora}: sun y on its arc`).toBeCloseTo(esperado.y, 0);
      } else {
        expect(luna, `${hora}: the moon is up`).not.toBeNull();
        expect(sol, `${hora}: no sun while the moon rides`).toBeNull();
        expect(luna!.x, `${hora}: moon x on its flat path`).toBeCloseTo(esperado.x, 0);
        expect(luna!.y, `${hora}: moon y on its flat path`).toBeCloseTo(esperado.y, 0);
      }
    });
  }

  test('at the two hand-offs (07:00 and 20:00) neither astro shows: no duplicate, no flash', async ({ page }) => {
    for (const hora of ['07:00', '20:00']) {
      await openHero(page, `?hora=${hora}&clima=despejado`);
      await traerAlCentro(banda(page));
      await esperarPintado(page);
      expect(await astro(page, 'sol'), hora).toBeNull();
      expect(await astro(page, 'luna'), hora).toBeNull();
    }
  });

  test('the printed moon of the night painting is patched away while the live moon shines (no duplicate baked disk)', async ({ page }) => {
    // 23:55: the live moon is near the end of its path, far from the baked one, so the sampled pixel is the patch alone.
    await openHero(page, '?hora=23:55&clima=despejado');
    await traerAlCentro(banda(page));
    await esperarPintado(page);
    const luna = await astro(page, 'luna');
    expect(luna).not.toBeNull();
    // The live moon, glow and all, is bright.
    expect(await pixelCielo(page, luna!.x, luna!.y), 'the live moon shines (the mobile crop stretches the glow)').toBeGreaterThan(0.5);
    // The baked moon of the night painting (measured disc centre (533, 90); unpatched luminance 0.78) reads as cloud.
    expect(await pixelCielo(page, 529, 89), 'the baked moon is under its cloud patch').toBeLessThan(0.6);
  });

  test('the live sun shines at midday, over the glow the day patch left (the lab\'s own look)', async ({ page }) => {
    await openHero(page, '?hora=12:00&clima=despejado');
    await traerAlCentro(banda(page));
    await esperarPintado(page);
    const sol = await astro(page, 'sol');
    expect(sol).not.toBeNull();
    expect(await pixelCielo(page, sol!.x, sol!.y), 'the live sun shines').toBeGreaterThan(0.6);
  });

  test('dragging the hour in Modo explorador repaints the sky without restarting the scene (continuity on reversal)', async ({ page }) => {
    await openHero(page, '?hora=12:00&clima=despejado');
    await traerAlCentro(banda(page));
    await esperarPintado(page);
    const tickAntes = Number(await banda(page).getAttribute('data-tick'));
    const bar = page.getByRole('group', { name: 'Controles de la escena' });
    await bar.getByRole('button', { name: 'Modo explorador', exact: true }).click();
    await expect(page.locator('.hud-centro .hud-hora')).toHaveText('12:00');
    // Drag the arc rail from 12:00 to 23:00 like the secciones-chiloe spec does.
    const box = await page.locator('.hud-lamina').boundingBox();
    if (!box) throw new Error('no plate');
    const rail = (minutes: number) => {
      const a = Math.PI * (1 - minutes / 1440);
      return { x: box.x + ((617.5 + 244 * Math.cos(a)) / 1236) * box.width, y: box.y + ((355 - 244 * Math.sin(a)) / 473) * box.height };
    };
    const [from, to] = [rail(12 * 60), rail(23 * 60)];
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, Math.min(from.y, to.y) - 20, { steps: 5 });
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
    await expect(page.locator('.hud-centro .hud-hora')).toHaveText('23:00');
    // The sky follows once the controller's travel arrives (up to ~3.1 s): night, moon up, sun gone — while the
    // animation loop never reset (the tick only grows).
    await expect.poll(() => astro(page, 'sol'), { timeout: 7_000 }).toBeNull();
    await expect.poll(() => astro(page, 'luna'), { timeout: 7_000 }).not.toBeNull();
    await expect(banda(page)).toHaveAttribute('data-noche', 'true');
    const tickDespues = Number(await banda(page).getAttribute('data-tick'));
    expect(tickDespues, 'the animation loop never reset').toBeGreaterThan(tickAntes);
  });
});

test.describe('B · bruma and leaves', () => {
  test('the profile seeds 36 leaves on a desk and 16 on a phone, and never more than the profile shows', async ({ page }) => {
    await openHero(page);
    await traerAlCentro(banda(page));
    const movil = (page.viewportSize()?.width ?? 0) <= 900;
    await expect(banda(page)).toHaveAttribute('data-hojas', movil ? '16' : '36');
    await expect(banda(page).locator('.hoja:not([hidden])')).toHaveCount(movil ? 16 : 36);
    await expect(banda(page).locator('.hoja[hidden]')).toHaveCount(movil ? 20 : 0);
  });

  test('the leaves fall on their own (two style reads, half a second apart)', async ({ page }) => {
    await openHero(page);
    await traerAlCentro(banda(page));
    await esperarPintado(page);
    const hoja = banda(page).locator('.hoja:not([hidden])').first();
    const leeer = () => hoja.evaluate((element) => element.style.transform);
    const antes = await leeer();
    await page.waitForTimeout(500);
    expect(await leeer(), 'the leaf drifts').not.toBe(antes);
  });

  test('a pointer sweep parts the leaves (the gust fires) and never blocks the page around the band', async ({ page }) => {
    await openHero(page);
    await traerAlCentro(banda(page));
    await esperarPintado(page);
    const caja = await banda(page).boundingBox();
    if (!caja) throw new Error('no band box');
    // Sweep across the band: the pointermove gust applies force to leaves in its radius.
    await page.mouse.move(caja.x + 10, caja.y + caja.height / 2);
    await page.mouse.move(caja.x + caja.width - 10, caja.y + caja.height / 2, { steps: 14 });
    await expect(banda(page)).toHaveAttribute('data-rafaga', /\d+/, { timeout: 5_000 });
    const rafaga = Number(await banda(page).getAttribute('data-rafaga'));
    expect(rafaga).toBeGreaterThan(0);
    // The parallax rode along, and it goes back to rest when the pointer leaves.
    await banda(page).evaluate((element) => (element.style.getPropertyValue('--px'), undefined));
    await page.mouse.move(caja.x + caja.width / 2, caja.y - 30);
    await expect
      .poll(() => banda(page).evaluate((element) => `${element.style.getPropertyValue('--px')} ${element.style.getPropertyValue('--py')}`))
      .toBe('0px 0px');
    // Vertical scroll still works with the pointer over the band, and a click near the band lands on real content.
    await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
    const scrollAntes = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, 160);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrollAntes);
    // A real link right above the band still receives its click while the pointer lives over the band.
    const enlace = page.locator('#proyectos .more-link').first();
    await traerAlCentro(enlace);
    await enlace.click();
    await expect(page).toHaveURL(/proyectos/);
  });

  test('on a phone a touch drag starting inside the band scrolls the page (touch-action: pan-y, no preventDefault)', async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) > 900, 'mobile gesture');
    await openHero(page, '?hud=plegado');
    await traerAlCentro(banda(page));
    await esperarPintado(page);
    await expect(banda(page)).toHaveCSS('touch-action', 'pan-y');
    const caja = await banda(page).boundingBox();
    if (!caja) throw new Error('no band box');
    // A real touch drag from inside the band: touchStart, a sweep of touchMoves, touchEnd (CDP, so the browser's own
    // gesture recognizer decides — nothing in the page may preventDefault it).
    const session = await page.context().newCDPSession(page);
    const dedo = { x: Math.round(caja.x + caja.width / 2), y: Math.round(Math.min(caja.y + caja.height * 0.8, 780)) };
    const scrollAntes = await page.evaluate(() => window.scrollY);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: dedo.x, y: dedo.y, id: 0 }] });
    for (let paso = 1; paso <= 10; paso += 1) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: dedo.x, y: dedo.y - paso * 22, id: 0 }] });
      await page.waitForTimeout(16);
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 10_000 }).toBeGreaterThan(scrollAntes);
  });
});

test.describe('C · the pause contract and reduced motion', () => {
  test('offscreen the scene rests: no rAF work, and it resumes in view', async ({ page }) => {
    await openHero(page);
    await traerAlCentro(banda(page));
    await esperarPintado(page);
    const tickEnVista = Number(await banda(page).getAttribute('data-tick'));
    await page.waitForTimeout(250);
    expect(Number(await banda(page).getAttribute('data-tick')), 'animating in view').toBeGreaterThan(tickEnVista);
    // Out of view: the band above the fold-line, far from the viewport. The observer pauses the loop within a frame.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(200);
    const tickFuera = Number(await banda(page).getAttribute('data-tick'));
    await page.waitForTimeout(700);
    expect(Number(await banda(page).getAttribute('data-tick')), 'frozen offscreen').toBe(tickFuera);
    await traerAlCentro(banda(page));
    await page.waitForTimeout(250);
    expect(Number(await banda(page).getAttribute('data-tick')), 'resumed in view').toBeGreaterThan(tickFuera);
  });

  test('with reduced motion the scene is a static frame that still paints the right hour', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, '?hora=22:00&clima=despejado');
    await traerAlCentro(banda(page));
    await esperarPintado(page);
    expect(await astro(page, 'luna')).not.toBeNull();
    await expect(banda(page)).toHaveAttribute('data-noche', 'true');
    const tick = Number(await banda(page).getAttribute('data-tick'));
    const hoja = banda(page).locator('.hoja:not([hidden])').first();
    const leeer = () => hoja.evaluate((element) => `${element.style.transform} ${element.style.opacity}`);
    const antes = await leeer();
    await page.waitForTimeout(700);
    expect(Number(await banda(page).getAttribute('data-tick')), 'no animation loop').toBe(tick);
    expect(await leeer(), 'the leaf rests').toBe(antes);
  });

  test('with reduced motion a manual hour change still repaints the static frame', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, '?hora=12:00&clima=despejado');
    await traerAlCentro(banda(page));
    await esperarPintado(page);
    expect(await astro(page, 'sol')).not.toBeNull();
    // Explorador, drag to 23:00: with reduced motion the travel is instant — the static frame follows the new hour.
    const bar = page.getByRole('group', { name: 'Controles de la escena' });
    await bar.getByRole('button', { name: 'Modo explorador', exact: true }).click();
    const box = await page.locator('.hud-lamina').boundingBox();
    if (!box) throw new Error('no plate');
    const rail = (minutes: number) => {
      const a = Math.PI * (1 - minutes / 1440);
      return { x: box.x + ((617.5 + 244 * Math.cos(a)) / 1236) * box.width, y: box.y + ((355 - 244 * Math.sin(a)) / 473) * box.height };
    };
    const [from, to] = [rail(12 * 60), rail(23 * 60)];
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
    await expect(page.locator('.hud-centro .hud-hora')).toHaveText('23:00');
    expect(await astro(page, 'sol'), 'the sun set at once').toBeNull();
    expect(await astro(page, 'luna'), 'the moon came up at once').not.toBeNull();
    await expect(banda(page)).toHaveAttribute('data-noche', 'true');
  });

  test('the scene loads lazily: no iglesia painting is requested until the band approaches the viewport', async ({ page }) => {
    const urls: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/secciones/')) urls.push(request.url());
    });
    await openHero(page);
    expect(urls.filter((url) => /iglesia/.test(url))).toEqual([]);
    await traerAlCentro(banda(page));
    await esperarPintado(page);
    const pedidos = new Set(
      urls
        .map((url) => /\/secciones\/(iglesia-[a-z]+)-\d+\.(?:avif|webp)$/.exec(url)?.[1])
        .filter((nombre): nombre is string => Boolean(nombre)),
    );
    expect([...pedidos].sort()).toEqual(['iglesia-atardecer', 'iglesia-dia', 'iglesia-noche']);
  });

  test('no console errors while the scene loads, moves and is swept', async ({ page }) => {
    const errores: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errores.push(message.text());
    });
    page.on('pageerror', (error) => errores.push(String(error)));
    await openHero(page);
    await traerAlCentro(banda(page));
    await esperarPintado(page);
    const caja = await banda(page).boundingBox();
    if (!caja) throw new Error('no band box');
    await page.mouse.move(caja.x + 10, caja.y + caja.height / 2);
    await page.mouse.move(caja.x + caja.width - 10, caja.y + caja.height / 2, { steps: 10 });
    await page.mouse.move(caja.x + caja.width / 2, caja.y - 30);
    await page.waitForTimeout(600);
    expect(errores).toEqual([]);
  });
});
