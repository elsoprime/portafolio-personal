import { expect, test, type Locator, type Page } from '@playwright/test';
import { hud, openHero } from './hero-helpers';

// Chiloé adentro (bandas-secciones T4c, S16 §8): the woodland-in-a-bottle of banda1 — five canvas planes (bay, forest, pudú, vegetation,
// glass) cut from the mix of the three paintings, parallax per plane, driven by the one atmosphere and paused off screen. The lab
// reference is design/bandas-secciones/entrega-chiloe-v2/referencia.html; the formulas are pinned by src/lib/bosque-escena.test.ts.

test.setTimeout(120_000);

const ORDEN = ['bay', 'forest', 'pudu', 'vegetation', 'glass'] as const;
const FASE = { '06:30': '1.500', '07:00': '1.000', '12:00': '0.000', '16:00': '0.000', '18:00': '0.741', '19:00': '1.000', '20:00': '1.352', '20:30': '1.648', '21:30': '2.000', '22:00': '2.000' } as const;

const banda = (page: Page) => page.locator('[data-banda="banda1"]');
const ventana = (page: Page) => page.locator('[data-banda="banda1"] .bosque-ventana');
const planos = (page: Page) => ventana(page).locator('canvas[data-plane]');
const mostrarBanda = (page: Page) => banda(page).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));

async function abrirBosque(page: Page, query: string) {
  await openHero(page, query);
  await mostrarBanda(page);
  await expect(ventana(page)).toHaveAttribute('data-bosque', 'listo', { timeout: 60_000 });
}

/** The horizontal translate (percent of the plane's width) of each plane from the rest position, back to front. The planes sit in boxes of
 *  whole physical pixels (T2c) moved by css px; the fixed base under them (`canvas[data-base]`) is the rest position. */
async function desplazamientos(page: Page): Promise<number[]> {
  return ventana(page).evaluate((caja) => {
    const x = (c: Element): number => new DOMMatrix(getComputedStyle(c).transform).e;
    const base = caja.querySelector('canvas[data-base]');
    const reposo = base ? x(base) : Number.NaN;
    return [...caja.querySelectorAll('canvas[data-plane]')].map((c) => ((x(c) - reposo) / parseFloat(getComputedStyle(c).width)) * 100);
  });
}

/** Offsets of the planes once the pointer's exponential easing has arrived: two reads 250 ms apart agree. A fixed wait is not proof of it
 *  (under load the easing advances slower in wall-clock time). */
async function desplazamientosEstables(page: Page): Promise<number[]> {
  let previo = await desplazamientos(page);
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(250);
    const ahora = await desplazamientos(page);
    if (ahora.every((v, k) => Math.abs(v - (previo[k] ?? Number.NaN)) < 0.02)) return ahora;
    previo = ahora;
  }
  throw new Error('the parallax did not settle');
}

const dato = async (target: Locator, nombre: string) => Number(await target.getAttribute(nombre));

test.describe('Chiloé adentro', () => {
  test('five plane canvases back to front over the server still, decorative', async ({ page }) => {
    await abrirBosque(page, '?hora=12:00&clima=despejado');
    await expect(planos(page)).toHaveCount(5);
    expect(await planos(page).evaluateAll((c) => c.map((x) => x.getAttribute('data-capa')))).toEqual([...ORDEN]);
    expect(await planos(page).evaluateAll((c) => c.map((x) => x.getAttribute('data-plane')))).toEqual(['5', '4', '3', '2', '1']);
    await expect(banda(page)).toHaveAttribute('aria-hidden', 'true');
    await expect(banda(page)).toHaveAttribute('data-lienzo', 'listo');
    // The planes are drawn in the 1914 × 822 space scaled by the factor of the source the scene picked (780 up to 2880 wide by css width ×
    // density, T2c); none is empty.
    const medidas = await planos(page).evaluateAll((c) => c.map((x) => [(x as HTMLCanvasElement).width, (x as HTMLCanvasElement).height]));
    for (const [w, h] of medidas) {
      expect(w).toBeGreaterThanOrEqual(780);
      expect(Math.abs((w ?? 0) / (h ?? 1) - 1914 / 822)).toBeLessThan(0.01);
    }
    // Under the five planes there is a sixth canvas, the fixed opaque mix of the hour that only fills their gaps (T2c, paralaje-bosque.spec.ts).
    await expect(ventana(page).locator('canvas[data-base]')).toHaveCount(1);
    // The server still stays underneath (CLS 0, serves without JS): its picture is in the DOM.
    await expect(banda(page).locator('picture.banda-still-dia img')).toBeAttached();
    // Nothing of the scene takes a click or a tap: the planes are inert, the scene box only listens.
    expect(await planos(page).evaluateAll((c) => c.map((x) => getComputedStyle(x).pointerEvents))).toEqual(Array(5).fill('none'));
    await expect(ventana(page)).toHaveCSS('touch-action', 'pan-y');
  });

  for (const hora of ['12:00', '19:00', '22:00'] as const) {
    test(`at ${hora} the five planes are lit with the mix of the hour (composed before the masks)`, async ({ page }) => {
      await abrirBosque(page, `?hora=${hora}&clima=despejado`);
      await expect(banda(page)).toHaveAttribute('data-fase', FASE[hora]);
      await expect(ventana(page)).toHaveAttribute('data-luz', FASE[hora]);
      // The bay plane shows the sky of the opening: its colour follows the painting of the hour (day grey-blue, atardecer warm, night dark).
      const [r, g, b] = await planos(page)
        .first()
        .evaluate((c) => {
          const canvas = c as HTMLCanvasElement;
          const x = canvas.getContext('2d')?.getImageData(Math.round(canvas.width * 0.55), Math.round(canvas.height * 0.3), 6, 6).data;
          if (!x) return [0, 0, 0];
          let r = 0, g = 0, b = 0;
          for (let i = 0; i < x.length; i += 4) { r += x[i] ?? 0; g += x[i + 1] ?? 0; b += x[i + 2] ?? 0; }
          const n = x.length / 4;
          return [r / n, g / n, b / n];
        });
      const brillo = ((r ?? 0) + (g ?? 0) + (b ?? 0)) / 3;
      if (hora === '12:00') expect(brillo).toBeGreaterThan(80);
      if (hora === '19:00') expect((r ?? 0) - (b ?? 0)).toBeGreaterThan(25);
      if (hora === '22:00') expect(brillo).toBeLessThan(55);
    });
  }

  test('the matrix hours carry their level and the woodland is lit with it', async ({ page }) => {
    for (const [hora, fase] of Object.entries(FASE)) {
      await openHero(page, `?hora=${hora}&clima=despejado`);
      await mostrarBanda(page);
      await expect(ventana(page)).toHaveAttribute('data-bosque', 'listo', { timeout: 60_000 });
      await expect(banda(page)).toHaveAttribute('data-fase', fase);
      await expect(ventana(page)).toHaveAttribute('data-luz', fase);
    }
  });

  test('an hour change re-lights the five planes without restarting the motion', async ({ page }) => {
    await abrirBosque(page, '?hora=12:00&clima=despejado');
    await expect(ventana(page)).toHaveAttribute('data-movimiento', 'activo');
    const antes = { recomp: await dato(ventana(page), 'data-recomposiciones').catch(() => 0), cuadros: await dato(ventana(page), 'data-cuadros') };
    const reloj = hud(page).getByRole('slider', { name: 'Hora de la escena' });
    await reloj.evaluate((el: HTMLInputElement) => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      set?.call(el, '100');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(ventana(page)).toHaveAttribute('data-luz', '2.000', { timeout: 15_000 });
    expect(await dato(ventana(page), 'data-recomposiciones')).toBeGreaterThan(Number.isNaN(antes.recomp) ? 0 : antes.recomp);
    // The loop kept running through the travel: frames kept being painted and the scene is still active.
    await expect.poll(() => dato(ventana(page), 'data-cuadros'), { timeout: 10_000 }).toBeGreaterThan(antes.cuadros);
    await expect(ventana(page)).toHaveAttribute('data-movimiento', 'activo');
    await expect(banda(page)).toHaveAttribute('data-fase', '2.000');
  });

  test('the pointer moves the planes by different amounts: the nearer the plane, the more it moves', async ({ page }) => {
    await abrirBosque(page, '?hora=12:00&clima=despejado');
    const caja = await ventana(page).boundingBox();
    if (!caja) throw new Error('no scene box');
    const y = caja.y + caja.height / 2;
    await page.mouse.move(caja.x + caja.width * 0.98, y, { steps: 4 });
    await expect.poll(async () => Math.abs((await desplazamientos(page))[4] ?? 0)).toBeGreaterThan(1.5);
    const derecha = await desplazamientosEstables(page);
    await page.mouse.move(caja.x + caja.width * 0.02, y, { steps: 4 });
    const izquierda = await desplazamientosEstables(page);
    const recorrido = derecha.map((d, i) => Math.abs(d - (izquierda[i] ?? 0))); // back to front: bay, forest, pudú, vegetation, glass
    for (let i = 1; i < recorrido.length; i++) expect(recorrido[i], `plane ${ORDEN[i]} moves more than ${ORDEN[i - 1]}`).toBeGreaterThan(recorrido[i - 1] ?? 0);
    expect(recorrido[4]).toBeGreaterThan(2);
    // Leaving the box lets the automatic sway take over again, from where the pointer left it (no jump).
    // The offsets are read inside the `pointerleave` task itself, before the next frame: the sway then eases the planes toward its own
    // target at a speed that depends on the frame time (a slow frame under load moves them several percent), so a read after the
    // round trip of the mouse move would measure the machine's load, not whether the exit jumps.
    await ventana(page).evaluate((caja) => {
      const x = (c: Element): number => new DOMMatrix(getComputedStyle(c).transform).e;
      const win = window as unknown as { __salida?: number };
      caja.addEventListener(
        'pointerleave',
        () => {
          const cerca = caja.querySelectorAll('canvas[data-plane]')[4];
          const base = caja.querySelector('canvas[data-base]');
          if (cerca && base) win.__salida = ((x(cerca) - x(base)) / parseFloat(getComputedStyle(cerca).width)) * 100;
        },
        { once: true },
      );
    });
    await page.mouse.move(caja.x - 40, caja.y - 40);
    const salida = await page.evaluate(() => (window as unknown as { __salida?: number }).__salida);
    expect(salida).toBeDefined();
    expect(Math.abs((salida ?? Number.NaN) - (izquierda[4] ?? 0))).toBeLessThan(1);
  });

  test('touch does not block the vertical scroll and a horizontal drag moves the planes', async ({ page, hasTouch }) => {
    test.skip(!hasTouch, 'a touch gesture needs the touch (phone) project');
    await abrirBosque(page, '?hora=12:00&clima=despejado');
    await expect(ventana(page)).toHaveCSS('touch-action', 'pan-y');
    const caja = await ventana(page).boundingBox();
    if (!caja) throw new Error('no scene box');
    const cdp = await page.context().newCDPSession(page);
    const x = Math.round(caja.x + caja.width / 2);
    const y = Math.round(caja.y + caja.height / 2);
    const toque = async (tipo: 'touchStart' | 'touchMove' | 'touchEnd', px: number, py: number) =>
      cdp.send('Input.dispatchTouchEvent', { type: tipo, touchPoints: tipo === 'touchEnd' ? [] : [{ x: px, y: py }] });
    // A vertical swipe that starts on the scene scrolls the page (the same distance as outside it).
    const antes = await page.evaluate(() => window.scrollY);
    await toque('touchStart', x, y);
    for (let i = 1; i <= 12; i++) {
      await toque('touchMove', x, y - i * 20);
      await page.waitForTimeout(16);
    }
    await toque('touchEnd', x, y);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(antes + 100);
    // A horizontal drag over the scene goes to the pointer events: the planes follow it, the page does not scroll sideways.
    await mostrarBanda(page);
    const reposo = (await desplazamientos(page))[4] ?? 0;
    const caja2 = await ventana(page).boundingBox();
    if (!caja2) throw new Error('no scene box');
    const x2 = Math.round(caja2.x + caja2.width / 2);
    const y2 = Math.round(caja2.y + caja2.height / 2);
    await toque('touchStart', x2, y2);
    for (let i = 1; i <= 10; i++) {
      await toque('touchMove', x2 + i * 16, y2);
      await page.waitForTimeout(16);
    }
    await page.waitForTimeout(600);
    expect(Math.abs(((await desplazamientos(page))[4] ?? 0) - reposo)).toBeGreaterThan(0.5);
    await toque('touchEnd', x2, y2);
    expect(await page.evaluate(() => window.scrollX)).toBe(0);
  });

  test('reduced motion: one static composed frame, redrawn on a manual hour change', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrirBosque(page, '?hora=12:00&clima=despejado');
    await expect(ventana(page)).toHaveAttribute('data-movimiento', 'reducido');
    await expect(planos(page)).toHaveCount(5);
    const quieto = await desplazamientos(page);
    const cuadros = await ventana(page).getAttribute('data-cuadros');
    const caja = await ventana(page).boundingBox();
    if (!caja) throw new Error('no scene box');
    await page.mouse.move(caja.x + caja.width * 0.95, caja.y + caja.height / 2, { steps: 4 });
    await page.waitForTimeout(1200);
    expect(await desplazamientos(page)).toEqual(quieto);
    expect(await ventana(page).getAttribute('data-cuadros')).toBe(cuadros);
    // A manual hour change lands whole and the static frame is redrawn with the new light.
    const reloj = hud(page).getByRole('slider', { name: 'Hora de la escena' });
    await reloj.evaluate((el: HTMLInputElement) => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      set?.call(el, '100');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(ventana(page)).toHaveAttribute('data-luz', '2.000', { timeout: 15_000 });
    expect(await desplazamientos(page)).toEqual(quieto);
  });

  test('it pauses off screen and resumes in view', async ({ page }) => {
    await abrirBosque(page, '?hora=12:00&clima=despejado');
    await expect(ventana(page)).toHaveAttribute('data-movimiento', 'activo');
    await expect.poll(() => dato(ventana(page), 'data-cuadros'), { timeout: 10_000 }).toBeGreaterThan(5);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(ventana(page)).toHaveAttribute('data-movimiento', 'pausado');
    const congelado = await desplazamientos(page);
    const cuadros = await ventana(page).getAttribute('data-cuadros');
    await page.waitForTimeout(800);
    expect(await desplazamientos(page)).toEqual(congelado);
    expect(await ventana(page).getAttribute('data-cuadros')).toBe(cuadros);
    await mostrarBanda(page);
    await expect(ventana(page)).toHaveAttribute('data-movimiento', 'activo');
    await expect.poll(async () => JSON.stringify(await desplazamientos(page))).not.toBe(JSON.stringify(congelado));
  });

  test('it loads the three paintings only near the viewport', async ({ page }) => {
    const pedidos: string[] = [];
    page.on('request', (r) => {
      if (/\/secciones\/bosque-(dia|atardecer|noche)-(780|1200|1440|1920|2560|2880|3840)\.(avif|webp)/.test(r.url())) pedidos.push(r.url());
    });
    await openHero(page, '?hora=12:00&clima=despejado');
    await expect(ventana(page)).toHaveAttribute('data-bosque', 'esperando');
    expect(pedidos).toEqual([]);
    await mostrarBanda(page);
    await expect(ventana(page)).toHaveAttribute('data-bosque', 'listo', { timeout: 60_000 });
    expect(new Set(pedidos.map((u) => /bosque-(dia|atardecer|noche)/.exec(u)?.[1])).size).toBe(3);
  });

  test('no console errors, no failed requests and no layout shift', async ({ page }) => {
    const problemas: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') problemas.push(`console: ${m.text()}`);
    });
    page.on('pageerror', (e) => problemas.push(`pageerror: ${e.message}`));
    page.on('requestfailed', (r) => problemas.push(`failed: ${r.url()}`));
    // Layout shifts that touch the band (its sources are inside [data-banda]); the HUD's own 5e-5 shift (a text node and its svg) exists with the scene blocked too.
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number };
      w.__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          const shift = e as PerformanceEntry & { hadRecentInput: boolean; value: number; sources?: { node?: Node | null }[] };
          const enBanda = (shift.sources ?? []).some((s) => (s.node?.nodeType === 1 ? (s.node as Element) : s.node?.parentElement)?.closest('[data-banda]'));
          if (!shift.hadRecentInput && enBanda) w.__cls += shift.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await abrirBosque(page, '?hora=19:00&clima=despejado');
    await page.waitForTimeout(2500);
    expect(problemas).toEqual([]);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBe(0);
  });
});
