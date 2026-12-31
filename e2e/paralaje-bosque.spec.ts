import { expect, test, type Page } from '@playwright/test';
import { hud, openHero, sceneQuery } from './hero-helpers';

// Chiloé adentro, parallax without gaps (bandas-secciones T2c (d), S19): the lab's 24 cases — 1440 and 390 px × 12:00, 19:00, 20:30,
// 22:00 × parallax −100 %, 0, +100 % — read the PIXELS of the canvases: the five moving planes (each masked, so each has holes) lie over a
// fixed, opaque, unmasked copy of the hourly mix (`canvas[data-base]`) that only fills the gaps. The composite of every canvas of the scene,
// placed where the browser places it (layout box + computed transform), must have no transparent pixel inside the framing — the scene's
// outer gradient (mask and vignette) is intentional and is not part of the canvases. The desktop project runs the 1440 cases, the phone
// project the 390 ones.

test.setTimeout(120_000);

const HORAS = ['12:00', '19:00', '20:30', '22:00'] as const;
/** Parallax −100 % / 0 / +100 %: the pointer at the top-left corner, the centre and the bottom-right corner of the scene (both axes, so the
 *  corners and the diagonals are the places where the planes travel most). */
const PARALAJES = [
  { nombre: '-100%', fx: 0, fy: 0, signo: -1 },
  { nombre: '0', fx: 0.5, fy: 0.5, signo: 0 },
  { nombre: '+100%', fx: 1, fy: 1, signo: 1 },
] as const;

const banda = (page: Page) => page.locator('[data-banda="banda1"]');
const ventana = (page: Page) => page.locator('[data-banda="banda1"] .bosque-ventana');
const planos = (page: Page) => ventana(page).locator('canvas[data-plane]');

/** `conReloj`: keeps the arc clock open (on a phone it lies over the scene, harmless for the canvas pixels) to drive the hour with its slider. */
async function abrir(page: Page, hora: string, conReloj = false) {
  const query = `?hora=${hora}&clima=despejado`;
  await openHero(page, conReloj ? query : sceneQuery(page, query));
  await banda(page).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(ventana(page)).toHaveAttribute('data-bosque', 'listo', { timeout: 60_000 });
}

/** Translate (css px) of the five planes from the rest position, which is where the base sits. The pointer's easing is exponential and the
 *  transform is rounded to physical pixels, so it moves in plateaus: two equal reads 250 ms apart do not prove it arrived (under load a
 *  plateau at 1 px outlasts 250 ms). It is settled when the reads agree AND `llegado` holds, the state the caller is about to measure. */
async function trasladosEstables(page: Page, llegado: (traslados: number[]) => boolean = () => true): Promise<number[]> {
  const leer = () =>
    ventana(page).evaluate((caja) => {
      const pos = (c: Element) => {
        const m = new DOMMatrix(getComputedStyle(c).transform);
        return [m.e, m.f] as const;
      };
      const base = caja.querySelector('canvas[data-base]');
      const [bx, by] = base ? pos(base) : ([0, 0] as const);
      return [...caja.querySelectorAll('canvas[data-plane]')].map((c) => {
        const [x, y] = pos(c);
        return Math.abs(x - bx) > Math.abs(y - by) ? x - bx : y - by;
      });
    });
  let previo = await leer();
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(250);
    const ahora = await leer();
    if (llegado(ahora) && ahora.every((v, k) => Math.abs(v - (previo[k] ?? Number.NaN)) < 0.01)) return ahora;
    previo = ahora;
  }
  throw new Error('the parallax did not settle');
}

async function llevarPuntero(page: Page, fx: number, fy: number): Promise<void> {
  const caja = await ventana(page).boundingBox();
  if (!caja) throw new Error('no scene box');
  // One pixel inside the box: the pointer is «over» the scene, and the normalised position is ±0.99.
  const x = caja.x + Math.min(caja.width - 1, Math.max(1, caja.width * fx));
  const y = caja.y + Math.min(caja.height - 1, Math.max(1, caja.height * fy));
  await page.mouse.move(x, y, { steps: 6 });
}

type Analisis = { hay_base: boolean; huecos: number; esquinas: number; diagonales: number; muestra: [number, number, number][]; contornos: number };

/**
 * Reads the pixels of the scene as the browser composites it. Every canvas is placed by its layout box (`position:absolute` at left/top of
 * the scene) and its computed transform about its centre. `huecos` counts the pixels of the framing, at the device pixel ratio, that are
 * not opaque once every canvas is drawn (the planes alone, if there is no base); `contornos` is the correlation of the gradient magnitude
 * of the base alone with that of base + planes (1/4 resolution): a plane that sits in another frame than the base doubles the contours and
 * brings it down. Written inline: Playwright serialises only this function.
 */
const analizar = (page: Page, conCobertura: boolean) =>
  ventana(page).evaluate((caja, cobertura): Analisis => {
    const componer = (w: number, h: number, escala: number, incluir: (c: HTMLCanvasElement) => boolean): Uint8ClampedArray => {
      const lienzo = document.createElement('canvas');
      lienzo.width = w;
      lienzo.height = h;
      const g = lienzo.getContext('2d');
      if (!g) throw new Error('no 2d context');
      g.imageSmoothingQuality = 'high';
      for (const c of caja.querySelectorAll<HTMLCanvasElement>('canvas')) {
        if (!incluir(c)) continue;
        const e = getComputedStyle(c);
        const cw = parseFloat(e.width);
        const ch = parseFloat(e.height);
        const m = new DOMMatrix(e.transform === 'none' ? undefined : e.transform);
        g.save();
        g.scale(escala, escala);
        g.translate(parseFloat(e.left), parseFloat(e.top));
        g.translate(cw / 2, ch / 2);
        g.transform(m.a, m.b, m.c, m.d, m.e, m.f);
        g.translate(-cw / 2, -ch / 2);
        g.drawImage(c, 0, 0, cw, ch);
        g.restore();
      }
      const datos = g.getImageData(0, 0, w, h).data;
      lienzo.width = 0;
      return datos;
    };
    const hayBase = caja.querySelector('canvas[data-base]') !== null;
    const dpr = window.devicePixelRatio;
    let huecos = 0;
    let esquinas = 0;
    let diagonales = 0;
    const muestra: [number, number, number][] = [];
    if (cobertura) {
      const w = Math.round(caja.clientWidth * dpr);
      const h = Math.round(caja.clientHeight * dpr);
      const px = componer(w, h, dpr, () => true);
      const margen = Math.round(0.08 * Math.min(w, h));
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const a = px[(y * w + x) * 4 + 3] ?? 0;
          if (a >= 255) continue;
          huecos += 1;
          if ((x < margen || x >= w - margen) && (y < margen || y >= h - margen)) esquinas += 1;
          if (Math.abs(x / w - y / h) < 0.02 || Math.abs(x / w - (1 - y / h)) < 0.02) diagonales += 1;
          if (muestra.length < 5 && huecos % 997 === 1) muestra.push([x, y, a]);
        }
      }
    }
    // Contours: the gradient magnitude of the luminance, base alone vs base + planes.
    const w = Math.round(caja.clientWidth / 4);
    const h = Math.round(caja.clientHeight / 4);
    const gradiente = (px: Uint8ClampedArray): Float32Array => {
      const luma = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) luma[i] = 0.3 * (px[i * 4] ?? 0) + 0.59 * (px[i * 4 + 1] ?? 0) + 0.11 * (px[i * 4 + 2] ?? 0);
      const grad = new Float32Array(w * h);
      for (let y = 1; y < h - 1; y++)
        for (let x = 1; x < w - 1; x++)
          grad[y * w + x] = Math.abs((luma[y * w + x + 1] ?? 0) - (luma[y * w + x - 1] ?? 0)) + Math.abs((luma[(y + 1) * w + x] ?? 0) - (luma[(y - 1) * w + x] ?? 0));
      return grad;
    };
    let contornos = -1;
    if (hayBase) {
      const a = gradiente(componer(w, h, 1 / 4, (c) => c.dataset.base !== undefined));
      const b = gradiente(componer(w, h, 1 / 4, () => true));
      let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
      const n = a.length;
      for (let i = 0; i < n; i++) {
        const x = a[i] ?? 0;
        const y = b[i] ?? 0;
        sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y;
      }
      const va = saa / n - (sa / n) ** 2;
      const vb = sbb / n - (sb / n) ** 2;
      contornos = (sab / n - (sa / n) * (sb / n)) / Math.sqrt(Math.max(1e-9, va * vb));
    }
    return { hay_base: hayBase, huecos, esquinas, diagonales, muestra, contornos };
  }, conCobertura);

test.describe('Paralaje del bosque sin huecos', () => {
  for (const hora of HORAS) {
    for (const p of PARALAJES) {
      test(`${hora}, parallax ${p.nombre}: no transparent pixel inside the framing, corners and diagonals included`, async ({ page }, info) => {
        const ancho = info.project.name === 'desktop' ? 1440 : 390;
        expect(page.viewportSize()?.width).toBe(ancho);
        await abrir(page, hora);
        await llevarPuntero(page, p.fx, p.fy);
        const traslados = await trasladosEstables(page, (t) => {
          const v = t[4] ?? Number.NaN;
          return p.signo === 0 ? Math.abs(v) < 1 : Math.sign(v) === -p.signo && Math.abs(v) > 3;
        });
        // The pointer really drives the planes: −100 / +100 travel in opposite senses, 0 sits at the rest position of the base.
        const cercano = traslados[4] ?? Number.NaN;
        if (p.signo === 0) expect(Math.abs(cercano)).toBeLessThan(1);
        else {
          expect(Math.sign(cercano)).toBe(-p.signo);
          expect(Math.abs(cercano)).toBeGreaterThan(3);
        }
        const c = await analizar(page, true);
        expect({ huecos: c.huecos, esquinas: c.esquinas, diagonales: c.diagonales, muestra: c.muestra }).toEqual({ huecos: 0, esquinas: 0, diagonales: 0, muestra: [] });
        expect(c.hay_base, 'a fixed opaque base under the five planes').toBe(true);
      });
    }
  }

  test('the base is the mix of the hour, never shifted by the parallax and not restarted by an hour change', async ({ page }) => {
    await abrir(page, '12:00', true);
    await llevarPuntero(page, 0, 0);
    await trasladosEstables(page, (t) => Math.abs(t[4] ?? Number.NaN) > 3);
    const caja = () => page.locator('[data-banda="banda1"] canvas[data-base]').evaluate((c) => {
      const r = c.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, transform: getComputedStyle(c).transform };
    });
    const antes = await caja();
    await llevarPuntero(page, 1, 1);
    await trasladosEstables(page, (t) => Math.abs(t[4] ?? Number.NaN) > 3);
    expect(await caja()).toEqual(antes);
    // Fast hour changes: each one lands on the slider with no wait; the base keeps its box and the parallax keeps its place.
    const posicion = await planos(page).last().evaluate((c) => (c as HTMLElement).style.transform);
    const reloj = hud(page).getByRole('slider', { name: 'Hora de la escena' });
    for (const v of ['100', '40', '90', '0']) {
      await reloj.evaluate((el: HTMLInputElement, valor) => {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        set?.call(el, valor);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, v);
    }
    await expect(ventana(page)).toHaveAttribute('data-luz', /^\d\.\d{3}$/);
    expect(await caja()).toEqual(antes);
    expect(await planos(page).last().evaluate((c) => (c as HTMLElement).style.transform)).toBe(posicion);
  });

  test('no doubled contours on fast hour changes: the planes over the base trace the same contours as the base', async ({ page }) => {
    await abrir(page, '12:00', true);
    await llevarPuntero(page, 0.5, 0.5);
    await trasladosEstables(page, (t) => t.every((v) => Math.abs(v) < 1));
    const reloj = hud(page).getByRole('slider', { name: 'Hora de la escena' });
    const cambiar = (v: string) =>
      reloj.evaluate((el: HTMLInputElement, valor) => {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        set?.call(el, valor);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, v);
    const correlaciones: number[] = [];
    for (const v of ['100', '60', '95', '30', '100']) {
      await cambiar(v);
      for (let i = 0; i < 3; i++) {
        await page.waitForTimeout(120);
        correlaciones.push((await analizar(page, false)).contornos);
      }
    }
    // At rest too, after the last change has landed.
    await expect(ventana(page)).toHaveAttribute('data-luz', '2.000', { timeout: 15_000 });
    await page.waitForTimeout(800);
    correlaciones.push((await analizar(page, false)).contornos);
    expect(Math.min(...correlaciones), `contour correlation per sample: ${correlaciones.map((v) => v.toFixed(3)).join(' ')}`).toBeGreaterThan(0.8);
  });
});
