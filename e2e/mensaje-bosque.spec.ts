import { expect, test, type Locator, type Page } from '@playwright/test';
import { openHero } from './hero-helpers';

// Mensaje del bosque (odd/tasks/mensaje-bosque.md, T3, S4–S6): the optional title and text of the profile (Strapi \`forestTitle\` /
// \`forestMessage\`) lie fixed over «Chiloé adentro» (banda1) under a soft veil. Two modes, set by the runner (the dev server reads one Strapi):
//  - default: the owner's Strapi without the fields → no message and the band as before;
//  - MENSAJE_BOSQUE_PRUEBA=1: STRAPI_URL points to a local test proxy that adds the two fields to /api/profile (the CMS of the parallel
//    PR does not exist yet; no second Strapi is started) → the message, its accessibility, contrast, fade-in and cost.

test.setTimeout(120_000);

const CON_MENSAJE = process.env.MENSAJE_BOSQUE_PRUEBA === '1';
const TITULO = 'La magia está en lo que cuidamos';
const TEXTO = 'El bosque, los mitos y la cultura de Chiloé viven mientras los protegemos.';
const HORAS = ['06:30', '07:00', '12:00', '16:00', '18:00', '19:00', '20:00', '20:30', '21:30', '22:00'] as const;

const banda = (page: Page) => page.locator('[data-banda="banda1"]');
const mensaje = (page: Page) => page.locator('[data-mensaje-bosque]');
const caja = (page: Page) => page.locator('[data-mensaje-bosque] .mensaje-bosque-caja');
const mostrarBanda = (page: Page) => banda(page).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));

async function abrirBosque(page: Page, query: string) {
  await openHero(page, query);
  await mostrarBanda(page);
  await expect(page.locator('[data-banda="banda1"] .bosque-ventana')).toHaveAttribute('data-bosque', 'listo', { timeout: 60_000 });
}

/** Scrolls so that the top of the box is \`margen\` px above the bottom edge of the viewport (\`margen\` px entered; 0 is the edge itself). */
const colocar = (target: Locator, margen: number) =>
  target.evaluate((el, m) => window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - window.innerHeight + m, behavior: 'instant' }), margen);

const opacidad = (target: Locator) => target.evaluate((el) => Number(getComputedStyle(el).opacity));

const luminancia = (r: number, g: number, b: number) => {
  const c = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
};

/**
 * Contrast of one text of the message against what is really behind its glyphs: the same pixels with the text made transparent (the veil
 * and the canvases stay). The ink is light, so the worst case is the brightest background: the ratio is taken at its 95th percentile and at its maximum.
 */
async function contraste(page: Page, texto: Locator): Promise<{ p95: number; max: number; tinta: string }> {
  const medida = await texto.evaluate((el) => {
    const rango = document.createRange();
    rango.selectNodeContents(el);
    const r = rango.getBoundingClientRect();
    return { x: Math.max(0, r.left), y: Math.max(0, r.top), width: r.width, height: r.height, color: getComputedStyle(el).color };
  });
  await texto.evaluate((el) => {
    el.style.setProperty('color', 'transparent', 'important');
    el.style.setProperty('text-shadow', 'none', 'important');
  });
  const png = await page.screenshot({ clip: { x: medida.x, y: medida.y, width: medida.width, height: medida.height }, animations: 'disabled' });
  await texto.evaluate((el) => {
    el.style.removeProperty('color');
    el.style.removeProperty('text-shadow');
  });
  const [r = 0, g = 0, b = 0] = (medida.color.match(/\d+(\.\d+)?/g) ?? []).map(Number);
  const fondos = await page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
    const contexto = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
    if (!contexto) throw new Error('no 2d context');
    contexto.drawImage(bitmap, 0, 0);
    const data = contexto.getImageData(0, 0, bitmap.width, bitmap.height).data;
    const canal = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    const lista: number[] = [];
    for (let i = 0; i < data.length; i += 4) lista.push(0.2126 * canal(data[i] ?? 0) + 0.7152 * canal(data[i + 1] ?? 0) + 0.0722 * canal(data[i + 2] ?? 0));
    return lista.sort((a, c) => a - c);
  }, png.toString('base64'));
  const tinta = luminancia(r, g, b);
  const razon = (fondo: number) => (Math.max(fondo, tinta) + 0.05) / (Math.min(fondo, tinta) + 0.05);
  return { p95: razon(fondos[Math.floor(fondos.length * 0.95)] ?? 1), max: razon(fondos[fondos.length - 1] ?? 1), tinta: medida.color };
}

test.describe('Mensaje del bosque · sin campos en el CMS', () => {
  test.skip(CON_MENSAJE, 'runs against the owner Strapi, which has no forest fields yet');

  test('no message element and the band stays as it was', async ({ page }) => {
    await abrirBosque(page, '?hora=12:00&clima=despejado');
    await expect(mensaje(page)).toHaveCount(0);
    await expect(page.getByText(TITULO)).toHaveCount(0);
    await expect(page.locator('#stack + [data-banda="banda1"]')).toHaveCount(1);
    await expect(banda(page)).toHaveAttribute('aria-hidden', 'true');
    const alto = (await banda(page).boundingBox())?.height ?? 0;
    const ancho = page.viewportSize()?.width ?? 0;
    expect(alto).toBeCloseTo(ancho > 900 ? Math.min(Math.max(420, ancho * 0.429), 640) : Math.min(Math.max(260, ancho / 1.38), 520), 0);
  });
});

test.describe('Mensaje del bosque · con título y bajada', () => {
  test.skip(!CON_MENSAJE, 'needs the local test proxy (.evidencia/correr-mensaje.sh con)');

  test('title and text are real HTML inside the band, readable by assistive technology', async ({ page }) => {
    await abrirBosque(page, '?hora=12:00&clima=despejado');
    // getByRole ignores what is aria-hidden: finding the heading proves it is exposed.
    const titulo = page.getByRole('heading', { name: TITULO });
    await expect(titulo).toBeVisible();
    const texto = page.getByText(TEXTO, { exact: true });
    await expect(texto).toBeVisible();
    expect(await mensaje(page).evaluate((el) => el.closest('[aria-hidden="true"]'))).toBeNull();
    // The decorative band stays hidden from assistive technology.
    await expect(banda(page)).toHaveAttribute('aria-hidden', 'true');
    // It lies over banda1: both texts inside its box.
    const [b, t, x] = [await banda(page).boundingBox(), await titulo.boundingBox(), await texto.boundingBox()];
    for (const c of [t, x]) {
      expect(c).not.toBeNull();
      expect(c?.x ?? -1).toBeGreaterThanOrEqual(b?.x ?? 0);
      expect(c?.y ?? -1).toBeGreaterThanOrEqual(b?.y ?? 0);
      expect((c?.x ?? 0) + (c?.width ?? 0)).toBeLessThanOrEqual((b?.x ?? 0) + (b?.width ?? 0));
      expect((c?.y ?? 0) + (c?.height ?? 0)).toBeLessThanOrEqual((b?.y ?? 0) + (b?.height ?? 0));
    }
    // The band is still the next sibling of Stack: the message does not come between them.
    await expect(page.locator('#stack + [data-banda="banda1"]')).toHaveCount(1);
  });

  test('takes no pointer or touch: the parallax and the vertical scroll keep working', async ({ page }) => {
    await abrirBosque(page, '?hora=12:00&clima=despejado');
    for (const objetivo of [mensaje(page), caja(page), caja(page).locator('*')]) {
      expect(await objetivo.evaluateAll((els) => els.map((el) => getComputedStyle(el).pointerEvents))).not.toContain('auto');
    }
    const c = await caja(page).boundingBox();
    const dentro = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x ?? 0, y ?? 0)?.closest('[data-mensaje-bosque]') !== null,
      [(c?.x ?? 0) + (c?.width ?? 0) / 2, (c?.y ?? 0) + (c?.height ?? 0) / 2],
    );
    expect(dentro, 'the hit test passes through the message').toBe(false);
  });

  test('stays clear of the pudú', async ({ page }) => {
    await abrirBosque(page, '?hora=12:00&clima=despejado');
    const [b, c] = [await banda(page).boundingBox(), await caja(page).boundingBox()];
    if (!b || !c) throw new Error('no boxes');
    // The pudú as the scene draws it (measured on the rendered band, parallax at rest), as fractions of the band: on desktop x 23–38 %, y 32–71 %;
    // on the phone, with its own framing (the lab's 1.38), x 0–31 %, y 28–54 %.
    const movil = b.width <= 900;
    const pudu = movil ? { x0: 0, x1: 0.31, y0: 0.28, y1: 0.54 } : { x0: 0.226, x1: 0.378, y0: 0.32, y1: 0.71 };
    const r = { x0: (c.x - b.x) / b.width, x1: (c.x + c.width - b.x) / b.width, y0: (c.y - b.y) / b.height, y1: (c.y + c.height - b.y) / b.height };
    const cruzan = Math.min(r.x1, pudu.x1) > Math.max(r.x0, pudu.x0) && Math.min(r.y1, pudu.y1) > Math.max(r.y0, pudu.y0);
    expect(cruzan, JSON.stringify({ r, pudu })).toBe(false);
  });

  for (const hora of HORAS) {
    test(`AA contrast of title and text on the rendered pixels at ${hora}`, async ({ page }, testInfo) => {
      await abrirBosque(page, `?hora=${hora}&clima=despejado`);
      await mostrarBanda(page);
      await expect.poll(() => opacidad(caja(page))).toBe(1);
      const medidas: Record<string, unknown> = {};
      for (const [nombre, objetivo] of [['titulo', page.getByRole('heading', { name: TITULO })], ['texto', page.getByText(TEXTO, { exact: true })]] as const) {
        const m = await contraste(page, objetivo);
        medidas[nombre] = { p95: Number(m.p95.toFixed(2)), max: Number(m.max.toFixed(2)), tinta: m.tinta };
        expect(m.p95, `${nombre} p95 at ${hora}`).toBeGreaterThanOrEqual(4.5);
        expect(m.max, `${nombre} brightest pixel at ${hora}`).toBeGreaterThanOrEqual(4.5);
      }
      await testInfo.attach('contraste', { body: JSON.stringify({ hora, medidas }), contentType: 'application/json' });
      console.log(`AA ${testInfo.project.name} ${hora} ${JSON.stringify(medidas)}`);
    });
  }

  test('fades in when the band comes into view', async ({ page }) => {
    await abrirBosque(page, '?hora=12:00&clima=despejado');
    await colocar(caja(page), 2);
    expect(await opacidad(caja(page)), 'not yet in view').toBeLessThan(0.5);
    await mostrarBanda(page);
    await expect.poll(() => opacidad(caja(page))).toBe(1);
    await expect(page.getByRole('heading', { name: TITULO })).toBeVisible();
  });

  test('the entrance is staged: shadow, batten, title, then the line', async ({ page }) => {
    await abrirBosque(page, '?hora=12:00&clima=despejado');
    // 1 px in: Chromium shows the end state of a view timeline while its subject is still outside the scrollport.
    await colocar(caja(page), 1);
    // Scrolls up in small steps until the band is centred, sampling the four layers after each frame.
    const muestras = await page.evaluate(async () => {
      const raiz = document.querySelector('[data-mensaje-bosque]');
      const banda = document.querySelector('[data-banda="banda1"]');
      if (!raiz || !banda) throw new Error('no message or band');
      const [filete, titulo, texto] = ['.mensaje-bosque-filete', '.mensaje-bosque-titulo', '.mensaje-bosque-texto'].map((q) => raiz.querySelector(q));
      if (!filete || !titulo || !texto) throw new Error('no layers');
      const cuadro = () => new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok())));
      const tomar = () => ({
        velo: Number(getComputedStyle(raiz, '::before').opacity),
        filete: Number.parseFloat(getComputedStyle(filete).scale) || (getComputedStyle(filete).scale === 'none' ? 1 : 0),
        titulo: Number(getComputedStyle(titulo).opacity),
        texto: Number(getComputedStyle(texto).opacity),
      });
      const lista = [];
      await cuadro();
      lista.push(tomar());
      for (let i = 0; i < 200; i++) {
        const r = banda.getBoundingClientRect();
        if (r.top + r.height / 2 <= window.innerHeight / 2) break;
        window.scrollBy({ top: 20, behavior: 'instant' });
        await cuadro();
        lista.push(tomar());
      }
      return lista;
    });
    const [primera, ultima] = [muestras[0], muestras[muestras.length - 1]];
    if (!primera || !ultima) throw new Error('no samples');
    const resumen = JSON.stringify(muestras);
    for (const v of Object.values(primera)) expect(v, `first sample ${resumen}`).toBeLessThan(0.02);
    for (const m of muestras) {
      expect(m.texto, `text ≤ title ${JSON.stringify(m)}`).toBeLessThanOrEqual(m.titulo + 0.01);
      expect(m.titulo, `title ≤ shadow ${JSON.stringify(m)}`).toBeLessThanOrEqual(m.velo + 0.01);
    }
    expect(muestras.some((m) => m.titulo > 0 && m.titulo < 1), `the title animates while scrolling ${resumen}`).toBe(true);
    for (const v of Object.values(ultima)) expect(v, `last sample ${resumen}`).toBe(1);
  });

  test('without animation under reduced motion: it is there as it enters', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrirBosque(page, '?hora=12:00&clima=despejado');
    await colocar(caja(page), 2);
    expect(await opacidad(caja(page))).toBe(1);
    expect(await caja(page).evaluate((el) => el.getAnimations().length)).toBe(0);
    // Nothing of the message runs an animation (shadow, batten, title, line) and the texts are fully there.
    expect(await mensaje(page).evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    for (const q of ['.mensaje-bosque-titulo', '.mensaje-bosque-texto']) expect(await opacidad(caja(page).locator(q))).toBe(1);
    expect(await caja(page).locator('.mensaje-bosque-filete').evaluate((el) => getComputedStyle(el).scale)).toBe('none');
  });

  test('no console errors, no failed requests, CLS 0 with the message', async ({ page }) => {
    const problemas: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') problemas.push(`console: ${m.text()}`);
    });
    page.on('pageerror', (e) => problemas.push(`pageerror: ${e.message}`));
    page.on('requestfailed', (r) => problemas.push(`failed: ${r.url()}`));
    // Layout shifts that touch the band or the message (the HUD's own 5e-5 shift exists without them).
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number };
      w.__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          const shift = e as PerformanceEntry & { hadRecentInput: boolean; value: number; sources?: { node?: Node | null }[] };
          const cerca = (shift.sources ?? []).some((s) => (s.node?.nodeType === 1 ? (s.node as Element) : s.node?.parentElement)?.closest('[data-banda], [data-mensaje-bosque]'));
          if (!shift.hadRecentInput && cerca) w.__cls += shift.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await abrirBosque(page, '?hora=19:00&clima=despejado');
    await page.waitForTimeout(2500);
    expect(problemas).toEqual([]);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBe(0);
    await expect(mensaje(page)).toHaveCount(1);
  });
});
