import { expect, test, type Locator, type Page } from '@playwright/test';
import { openHero } from './hero-helpers';

// Faro de Ancud, contact + footer (bandas-secciones T4d, S16 §11): the approved lab's scene over the real contact section and footer.
// The beam follows the single atmosphere (haz of atmosfera.ts), the water samples the mixed coast frame, nothing animates out of view
// or with reduced motion, and every real link, text and credit of the page stays. The scene publishes its numbers as data attributes
// on the band: data-haz (beam opacity), data-costa (the mix «base:alpha» drawn), data-agua (animada | quieta), data-cuadros.

test.setTimeout(90_000);

/** 2026-12-21 13:00 in Ancud (UTC-3), the instant the e2e server renders at (HERO_SCENE_NOW): a client clock there sees the server's minute. */
const SERVER_NOW = new Date('2026-12-21T16:00:00Z');

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: SERVER_NOW });
});

const banda = (page: Page) => page.locator('[data-banda="faro"]');
const bringIntoView = (target: Locator) => target.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
const esNoche = (hora: string) => {
  const h = Number(hora.slice(0, 2)) + Number(hora.slice(3)) / 60;
  return h >= 20 || h < 7;
};
const cuadros = async (page: Page) => Number((await banda(page).getAttribute('data-cuadros')) ?? 0);

/** Opens the page at an hour and waits until the visual hour has travelled there (data-fase is the follower's level). */
async function abrirA(page: Page, hora: string, fase: string) {
  await openHero(page, `?hora=${hora}&clima=despejado`);
  await expect(banda(page)).toHaveAttribute('data-fase', fase, { timeout: 15_000 });
}

// The level of the canvas at each hour (the atmosphere matrix, encargo §15) and the beam the lab gives it: off 07:00–20:00, the
// evening ramp (h − 20) / 1.25 (40 % at 20:30, full at 21:15), the morning fade (7 − h) × 1.5 (75 % at 06:30, zero at 07:00).
const HAZ = [
  { hora: '12:00', fase: '0.000', haz: '0.000' },
  { hora: '19:00', fase: '1.000', haz: '0.000' },
  { hora: '20:00', fase: '1.352', haz: '0.000' },
  { hora: '20:30', fase: '1.648', haz: '0.400' },
  { hora: '22:00', fase: '2.000', haz: '1.000' },
  { hora: '06:30', fase: '1.500', haz: '0.750' },
  { hora: '07:00', fase: '1.000', haz: '0.000' },
] as const;

test.describe('the beam follows the hour of the single atmosphere', () => {
  for (const { hora, fase, haz } of HAZ) {
    test(`at ${hora} the beam is at ${haz} and the lamp is ${Number(haz) > 0 ? 'lit' : 'off'}`, async ({ page }) => {
      await abrirA(page, hora, fase);
      await expect(banda(page)).toHaveAttribute('data-haz', haz);
      const baliza = banda(page).locator('.faro-baliza');
      await expect(baliza).toHaveCSS('opacity', String(Number(haz)));
      // By day there is neither beam nor a lit lamp: the group is not even rendered.
      if (Number(haz) === 0) await expect(baliza).toHaveCSS('display', 'none');
      else await expect(baliza).not.toHaveCSS('display', 'none');
      // The night flag of the lab (h ≥ 20 or h < 7) still switches the water's colours, but the haze behind the lantern is part of the
      // lamp: it follows the beam's level, so at 20:00 (night flag on, beam still at 0, the sky still light) no dark smudge shows.
      await expect(banda(page)).toHaveAttribute('data-noche', String(esNoche(hora)));
      await expect(banda(page).locator('.faro-niebla')).toHaveCSS('opacity', String(Number(haz)));
    });
  }
});

test.describe('the water samples the mixed frame of the trio', () => {
  const MEZCLA = [
    { hora: '12:00', fase: '0.000', costa: '0:0.000', still: 'dia' },
    { hora: '19:00', fase: '1.000', costa: '1:0.000', still: 'atardecer' },
    { hora: '22:00', fase: '2.000', costa: '1:1.000', still: 'noche' },
  ] as const;
  for (const { hora, fase, costa, still } of MEZCLA) {
    test(`at ${hora} the coast canvas is the ${still} painting (mix ${costa}) and the water draws over it`, async ({ page }) => {
      await abrirA(page, hora, fase);
      await bringIntoView(banda(page));
      await expect(banda(page)).toHaveAttribute('data-costa', costa);
      await expect(banda(page)).toHaveAttribute('data-agua', 'animada');
      // The coast canvas holds the painting of the hour: compared with the still at a small size (the same file, rescaled).
      const diferencia = await banda(page).evaluate((element, nombre) => {
        const imagen = element.querySelector<HTMLImageElement>(`.banda-still-${nombre} img`);
        const costa = element.querySelector<HTMLCanvasElement>('.faro-costa');
        if (!imagen || !costa) return 255;
        const leer = (fuente: CanvasImageSource) => {
          const lienzo = document.createElement('canvas');
          lienzo.width = 48;
          lienzo.height = 27;
          const g = lienzo.getContext('2d');
          if (!g) return null;
          g.drawImage(fuente, 0, 0, 48, 27);
          return g.getImageData(0, 0, 48, 27).data;
        };
        const a = leer(imagen);
        const b = leer(costa);
        if (!a || !b) return 255;
        let suma = 0;
        for (let i = 0; i < a.length; i += 4) suma += Math.abs((a[i] ?? 0) - (b[i] ?? 0)) + Math.abs((a[i + 1] ?? 0) - (b[i + 1] ?? 0)) + Math.abs((a[i + 2] ?? 0) - (b[i + 2] ?? 0));
        return suma / (a.length / 4) / 3;
      }, still);
      expect(diferencia).toBeLessThan(6);
      // The water canvas is drawn (it carries pixels inside the sea) and the land is not: the top-right corner (the lighthouse) is clear.
      const pixeles = await banda(page).evaluate((element) => {
        const mar = element.querySelector<HTMLCanvasElement>('.faro-mar');
        const g = mar?.getContext('2d');
        if (!mar || !g) return null;
        const cuenta = (x: number, y: number, w: number, h: number) => g.getImageData(x, y, w, h).data.reduce((suma, valor, i) => suma + (i % 4 === 3 && valor > 0 ? 1 : 0), 0);
        return { mar: cuenta(0, 330, 700, 360), faro: cuenta(900, 0, 340, 330) };
      });
      expect(pixeles?.mar).toBeGreaterThan(1_000);
      expect(pixeles?.faro).toBe(0);
    });
  }

  test('at 20:30 the coast is the mix of atardecer and night (1:0.648): the mixed frame, not either painting', async ({ page }) => {
    await abrirA(page, '20:30', '1.648');
    await bringIntoView(banda(page));
    await expect(banda(page)).toHaveAttribute('data-costa', '1:0.648');
  });
});

test.describe('the scene is decorative and cannot be left behind', () => {
  test('its layers are aria-hidden and take no pointer; one scene only (StrictMode mounts and releases it)', async ({ page }) => {
    await abrirA(page, '22:00', '2.000');
    const capas = banda(page).locator('.faro-capa');
    await expect(capas).toHaveCount(4); // coast canvas, haze, water canvas, beam
    for (const capa of await capas.all()) {
      await expect(capa).toHaveAttribute('aria-hidden', 'true');
      await expect(capa).toHaveCSS('pointer-events', 'none');
    }
    await expect(banda(page)).toHaveAttribute('aria-hidden', 'true');
    await expect(banda(page).locator('canvas')).toHaveCount(2);
    await expect(banda(page).locator('svg')).toHaveCount(1);
    await expect(page.locator('#contacto + [data-banda="faro"]')).toHaveCount(1);
    await expect(page.locator('#contacto')).toHaveCSS('touch-action', 'pan-y');
  });

  test('the beam steers to the pointer over the section and idles on its own sweep otherwise', async ({ page }) => {
    await abrirA(page, '22:00', '2.000');
    await bringIntoView(banda(page));
    await expect(banda(page)).toHaveAttribute('data-agua', 'animada');
    const angulo = () =>
      banda(page).locator('.faro-rayo').evaluate((rayo) => {
        const m = /rotate\((-?[\d.e-]+)rad\)/.exec(rayo.style.transform);
        return m ? Number(m[1]) : null;
      });
    // Idle: the sweep sin(sweep·.54)·.16 never leaves ±0.16 rad.
    await expect.poll(async () => Math.abs((await angulo()) ?? 9)).toBeLessThan(0.17);
    // Pointer at the lower left of the lantern: the beam turns to atan2(−y, −x) of that offset, from the water canvas's box.
    const caja = await banda(page).locator('.faro-mar').boundingBox();
    if (!caja) throw new Error('no water canvas box');
    const lampara = { x: caja.x + (caja.width * 1032) / 1440, y: caja.y + (caja.height * 198) / 810 };
    // A point left of and below the lantern, kept inside the viewport (on a phone the lantern is near the screen's left third).
    const objetivo = { x: lampara.x - Math.min(300, lampara.x - 10), y: lampara.y + 150 };
    await page.mouse.move(objetivo.x, objetivo.y);
    const esperado = Math.atan2(-(objetivo.y - lampara.y), -(objetivo.x - lampara.x));
    await expect.poll(async () => Math.abs(((await angulo()) ?? 9) - esperado), { timeout: 5_000 }).toBeLessThan(0.08);
  });

  test('no console errors while the scene loads, animates and the hour travels', async ({ page }) => {
    const errores: string[] = [];
    page.on('console', (mensaje) => {
      if (mensaje.type() === 'error') errores.push(mensaje.text());
    });
    page.on('pageerror', (error) => errores.push(String(error)));
    await abrirA(page, '12:00', '0.000');
    await bringIntoView(banda(page));
    await expect(banda(page)).toHaveAttribute('data-agua', 'animada');
    await page.waitForTimeout(600);
    expect(errores).toEqual([]);
  });

  test('CLS 0: the scene mounts over the server still without moving the contact section or the footer', async ({ page }) => {
    await page.addInitScript(() => {
      const shifts: string[] = [];
      Object.assign(window, { __faroShifts: shifts });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Array<PerformanceEntry & { value: number; sources: Array<{ node: Node | null }> }>) {
          const aqui = entry.sources.some(({ node }) => node && (document.querySelector('#contacto')?.contains(node) || document.querySelector('[data-banda="faro"]')?.contains(node) || document.querySelector('footer')?.contains(node)));
          if (aqui) shifts.push(`${entry.value} at ${Math.round(entry.startTime)} ms`);
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await openHero(page, '?hora=22:00&clima=despejado');
    await bringIntoView(banda(page));
    await expect(banda(page)).toHaveAttribute('data-agua', 'animada');
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => (window as unknown as { __faroShifts: string[] }).__faroShifts)).toEqual([]);
  });
});

test.describe('motion: only in view, only with the tab visible, never with reduced motion', () => {
  test('out of view the water and the sweep stop, back in view they carry on from where they were (no restart)', async ({ page }) => {
    await abrirA(page, '22:00', '2.000');
    await bringIntoView(banda(page));
    await expect(banda(page)).toHaveAttribute('data-agua', 'animada');
    await expect.poll(() => cuadros(page)).toBeGreaterThan(8);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(banda(page)).toHaveAttribute('data-agua', 'quieta');
    const detenido = await cuadros(page);
    await page.waitForTimeout(700);
    expect(await cuadros(page)).toBe(detenido);
    await bringIntoView(banda(page));
    await expect(banda(page)).toHaveAttribute('data-agua', 'animada');
    await expect.poll(() => cuadros(page)).toBeGreaterThan(detenido);
  });

  test('a hidden tab pauses the scene too', async ({ page }) => {
    await abrirA(page, '22:00', '2.000');
    await bringIntoView(banda(page));
    await expect(banda(page)).toHaveAttribute('data-agua', 'animada');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(banda(page)).toHaveAttribute('data-agua', 'quieta');
    const detenido = await cuadros(page);
    await page.waitForTimeout(500);
    expect(await cuadros(page)).toBe(detenido);
  });

  test('with reduced motion the coast is a static mixed frame: no water, no sweep, no frames; the beam level still follows the hour', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrirA(page, '22:00', '2.000');
    await bringIntoView(banda(page));
    await expect(banda(page)).toHaveAttribute('data-costa', '1:1.000');
    await expect(banda(page)).toHaveAttribute('data-haz', '1.000');
    await page.waitForTimeout(600);
    await expect(banda(page)).toHaveAttribute('data-agua', 'quieta');
    expect(await banda(page).getAttribute('data-cuadros')).toBeNull();
    expect(await banda(page).locator('.faro-rayo').evaluate((rayo) => getComputedStyle(rayo).transform)).toBe('none');
    const opacos = await banda(page).evaluate((element) => {
      const mar = element.querySelector<HTMLCanvasElement>('.faro-mar');
      const g = mar?.getContext('2d');
      return mar && g ? g.getImageData(0, 0, mar.width, mar.height).data.reduce((suma, valor, i) => suma + (i % 4 === 3 ? valor : 0), 0) : -1;
    });
    expect(opacos).toBe(0);
    // The lamp's pulse and the haze's fade do not run either.
    await expect(banda(page).locator('.faro-foco')).toHaveCSS('animation-name', 'none');
    await expect(banda(page).locator('.faro-niebla')).toHaveCSS('transition-duration', '0s');
    // An hour change lands at once, still without motion: day, no beam, the day painting.
    await openHero(page, '?hora=12:00&clima=despejado');
    await expect(banda(page)).toHaveAttribute('data-haz', '0.000');
    await bringIntoView(banda(page));
    await expect(banda(page)).toHaveAttribute('data-costa', '0:0.000');
    expect(await banda(page).getAttribute('data-cuadros')).toBeNull();
  });
});

test.describe('the real contact section and footer stay as they were', () => {
  test('the GitHub link, its text and its anchor are intact, clickable and over the painting', async ({ page }) => {
    await openHero(page);
    const enlace = page.locator('#contacto a.contact-big');
    await expect(page.locator('#contacto .kicker')).toContainText('open github');
    await expect(page.getByRole('heading', { level: 2, name: 'Contacto', exact: true })).toBeVisible();
    await expect(page.locator('#contacto .lead')).toHaveText('Mi trabajo público y lo que voy construyendo está en GitHub.');
    await expect(enlace).toHaveAttribute('href', 'https://github.com/elsoprime');
    await expect(enlace).toHaveAttribute('target', '_blank');
    await expect(enlace).toHaveAttribute('rel', 'noreferrer');
    await expect(enlace).toHaveText('github.com/elsoprime ↗');
    await bringIntoView(enlace);
    await enlace.click({ trial: true }); // actionable: nothing of the scene covers it
    const cubierto = await enlace.evaluate((element) => {
      const caja = element.getBoundingClientRect();
      const arriba = document.elementFromPoint(caja.x + caja.width / 2, caja.y + caja.height / 2);
      return !arriba || !element.contains(arriba);
    });
    expect(cubierto).toBe(false);
  });

  test('#contacto is still the anchor of the navigation and lands on the section', async ({ page }) => {
    await page.goto('/#contacto');
    await expect(page.locator('html')).toHaveAttribute('data-hero-tone', /.+/);
    await expect.poll(() => page.locator('#contacto').evaluate((element) => Math.round(element.getBoundingClientRect().top)), { timeout: 10_000 }).toBeLessThan(120);
    await expect(page.locator('#contacto .contact-big')).toBeInViewport();
  });

  test('the footer keeps its four credits exactly and its links work', async ({ page }) => {
    await openHero(page);
    const pie = page.locator('footer');
    const creditos = pie.locator(':scope > span');
    await expect(creditos.nth(0)).toHaveText('</> Construido y diseñado por Esteban Leonardo');
    await expect(creditos.nth(1)).toHaveText('Desde Ancud, Chiloé · paisaje inspirado en Chiloé');
    await expect(creditos.nth(2)).toHaveText('Ilustración generada con IA y editada por Esteban Leonardo');
    await expect(pie).not.toContainText(/Poly|poly\.pizza|Blender|webgl|3D/i);
    const clima = pie.locator('a[href="https://open-meteo.com/"]');
    if ((await creditos.count()) > 3) {
      await expect(creditos.nth(3)).toContainText('Clima:');
      await expect(creditos.nth(3)).toContainText('(CC BY 4.0)');
      await bringIntoView(clima);
      await clima.click({ trial: true });
    }
  });

  for (const { hora, fase } of [
    { hora: '12:00', fase: '0.000' },
    { hora: '19:00', fase: '1.000' },
    { hora: '22:00', fase: '2.000' },
  ]) {
    test(`at ${hora} the link's label reads on its pill (AA) and the footer's inks on its gradient`, async ({ page }) => {
      await abrirA(page, hora, fase);
      const medida = await page.evaluate(() => {
        const luminancia = (color: string) => {
          const canales = color.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? [0, 0, 0];
          const lineal = canales.map((valor) => {
            const c = valor / 255;
            return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * (lineal[0] ?? 0) + 0.7152 * (lineal[1] ?? 0) + 0.0722 * (lineal[2] ?? 0);
        };
        const razon = (a: string, b: string) => {
          const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
          return ((claro ?? 0) + 0.05) / ((oscuro ?? 0) + 0.05);
        };
        const enlace = document.querySelector('#contacto a.contact-big');
        const etiqueta = document.querySelector('#contacto .contact-label');
        const pie = document.querySelector('footer');
        if (!enlace || !etiqueta || !pie) return null;
        const fondoPie = getComputedStyle(pie).getPropertyValue('--base').trim();
        const finPie = getComputedStyle(pie).getPropertyValue('--end').trim();
        return {
          pildora: razon(getComputedStyle(etiqueta).color, getComputedStyle(enlace).backgroundColor),
          pie: [...pie.querySelectorAll(':scope > span')].flatMap((span) => [razon(getComputedStyle(span).color, fondoPie), razon(getComputedStyle(span).color, finPie)]),
        };
      });
      expect(medida?.pildora).toBeGreaterThanOrEqual(4.5);
      expect(Math.min(...(medida?.pie ?? [0]))).toBeGreaterThanOrEqual(4.5);
    });
  }
});

test.describe('one continuous scene across hour changes', () => {
  test('moving the hour while the scene is in view keeps the water running (never restarts), re-mixes the coast and reverses without a jump', async ({ page }) => {
    await abrirA(page, '22:00', '2.000');
    await bringIntoView(banda(page));
    await expect(banda(page)).toHaveAttribute('data-agua', 'animada');
    await expect.poll(() => cuadros(page)).toBeGreaterThan(8);
    const antes = await cuadros(page);
    // The explorer's hour slider (keyboard steps), focused without scrolling the scene away.
    const reloj = page.getByRole('group', { name: 'Controles de la escena' }).getByRole('slider', { name: 'Hora de la escena' });
    await reloj.evaluate((element) => (element as HTMLElement).focus({ preventScroll: true }));
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('ArrowLeft');
      await page.waitForTimeout(120);
    }
    // The visual hour travels back from the night toward the dusk: the level goes down, the coast re-mixes, the water never stops.
    await expect.poll(async () => Number(await banda(page).getAttribute('data-fase')), { timeout: 10_000 }).toBeLessThan(2);
    await expect(banda(page)).toHaveAttribute('data-agua', 'animada');
    expect(await cuadros(page)).toBeGreaterThanOrEqual(antes);
    const mezcla = await banda(page).getAttribute('data-costa');
    expect(mezcla).not.toBe('1:1.000');
    // Reversing: the hour goes forward again from where the visual hour is now (no restart of the frames, the level rises continuously).
    const medio = Number(await banda(page).getAttribute('data-fase'));
    const frames = await cuadros(page);
    for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowRight');
    await expect.poll(async () => Number(await banda(page).getAttribute('data-fase')), { timeout: 10_000 }).toBeGreaterThan(medio - 0.001);
    await expect.poll(() => cuadros(page)).toBeGreaterThan(frames);
  });
});
