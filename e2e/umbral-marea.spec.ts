import { expect, test, type Locator, type Page } from '@playwright/test';

test.setTimeout(120_000);

/**
 * «Umbral de marea» (bandas-secciones T5b, S12/S15/S16 §10): the portrait block is the control that swaps the owner's two photos with the
 * tide transition, the halo and the background of «Sobre mí», remembered in the browser and shared with the Habitación.
 * It reads the CMS the page is built from (`STRAPI_URL`, as the room's specs): without a `portraitAlternate` it checks that nothing
 * changed (single photo: the plain figure, no affordance); with one it checks the whole behaviour. Run once against each kind of CMS.
 */

const STRAPI = process.env.STRAPI_URL ?? 'http://localhost:1337';
const CLAVE = 'retrato-elegido';
// The two photos' file names come from the CMS itself (set in beforeAll): the page serves them through /_next/image?url=<encoded upload URL>.
let PRINCIPAL = /^$/;
let ALTERNA = /^$/;
const MAREA_MS = 1430;

type Foto = { url: string };
type Perfil = { displayName: string; dos: boolean; hasPortrait: boolean };
let perfil: Perfil;

test.beforeAll(async ({ request }) => {
  const respuesta = await request.get(`${STRAPI}/api/profile?populate=*`);
  expect(respuesta.ok(), 'the local CMS answers the profile').toBe(true);
  const { data } = (await respuesta.json()) as { data: { displayName: string; portrait?: Foto | null; portraitAlternate?: Foto | null } };
  const nombre = (foto: Foto): RegExp => new RegExp((foto.url.split('/').pop() ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (data.portrait) PRINCIPAL = nombre(data.portrait);
  if (data.portraitAlternate) ALTERNA = nombre(data.portraitAlternate);
  perfil = { displayName: data.displayName, hasPortrait: Boolean(data.portrait), dos: Boolean(data.portrait && data.portraitAlternate) };
});

const figura = (page: Page) => page.locator('#sobre-mi .about-portrait');
const boton = (page: Page) => figura(page).locator('button.umbral-retrato');
const imagen = (page: Page) => figura(page).locator('img');
const seccion = (page: Page) => page.locator('#sobre-mi');

async function abrir(page: Page, ruta = '/'): Promise<void> {
  await page.goto(ruta);
}

/** Brings the block into view and waits until both photos are decoded (the effect is armed). */
async function armar(page: Page): Promise<void> {
  await boton(page).scrollIntoViewIfNeeded();
  await expect(figura(page)).toHaveAttribute('data-listo', '', { timeout: 30_000 });
  await expect.poll(() => imagen(page).evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
}

/** Pixels the canvas has drawn (sampled), −1 without a canvas. */
const pintado = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const lienzo = document.querySelector<HTMLCanvasElement>('#sobre-mi .umbral-lienzo');
    const g = lienzo?.getContext('2d');
    if (!lienzo || !g) return -1;
    const { data } = g.getImageData(0, 0, lienzo.width, lienzo.height);
    let n = 0;
    for (let i = 3; i < data.length; i += 64) if ((data[i] ?? 0) !== 0) n += 1;
    return n;
  });

const guardada = (page: Page) => page.evaluate((clave) => localStorage.getItem(clave), CLAVE);
const pseudo = (locator: Locator, pseudoElemento: '::before' | '::after', propiedad: 'opacity' | 'filter') =>
  locator.evaluate((nodo, [p, q]) => getComputedStyle(nodo, p)[q === 'opacity' ? 'opacity' : 'filter'], [pseudoElemento, propiedad] as const);

/** Mean colour (r,g,b) of a small patch of the section's own background, left of the content, scrolled into the same place every time. */
async function colorFondo(page: Page): Promise<[number, number, number]> {
  const caja = await seccion(page).boundingBox();
  if (!caja) throw new Error('no section box');
  const buffer = await page.screenshot({ clip: { x: 6, y: Math.max(0, caja.y + caja.height * 0.45), width: 24, height: 24 } });
  return page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
    const lienzo = new OffscreenCanvas(bitmap.width, bitmap.height);
    const g = lienzo.getContext('2d');
    if (!g) throw new Error('no 2d');
    g.drawImage(bitmap, 0, 0);
    const { data } = g.getImageData(0, 0, bitmap.width, bitmap.height);
    const suma = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c += 1) suma[c] = (suma[c] ?? 0) + (data[i + c] ?? 0);
    const n = data.length / 4;
    return [Math.round((suma[0] ?? 0) / n), Math.round((suma[1] ?? 0) / n), Math.round((suma[2] ?? 0) / n)] as [number, number, number];
  }, buffer.toString('base64'));
}
const distancia = (a: number[], b: number[]): number => Math.abs((a[0] ?? 0) - (b[0] ?? 0)) + Math.abs((a[1] ?? 0) - (b[1] ?? 0)) + Math.abs((a[2] ?? 0) - (b[2] ?? 0));

test.describe('with a single photo (no portraitAlternate): the plain figure, nothing to press', () => {
  test.beforeEach(() => {
    test.skip(perfil.dos || !perfil.hasPortrait, 'the CMS has two photos (or none)');
  });

  test('keeps the exact figure: image and caption only, no button, no canvas, no interactive affordance', async ({ page }) => {
    await abrir(page);
    await expect(figura(page)).toHaveCount(1);
    await expect(figura(page)).not.toHaveAttribute('data-umbral', /.*/);
    await expect(figura(page).locator('button, canvas, [aria-pressed]')).toHaveCount(0);
    await expect(figura(page).locator(':scope > *')).toHaveCount(2);
    await expect(imagen(page)).toHaveAttribute('alt', /^Retrato de /);
    await expect(figura(page).locator('figcaption')).toHaveText('~/retrato.png');
    expect(await seccion(page).evaluate((nodo) => getComputedStyle(nodo, '::before').content)).toBe('none');
  });

  test('pointing at the portrait tilts nothing and clicking it changes nothing or stores anything', async ({ page }) => {
    await abrir(page);
    await imagen(page).scrollIntoViewIfNeeded();
    const antes = await imagen(page).getAttribute('src');
    const caja = await imagen(page).boundingBox();
    if (!caja) throw new Error('no box');
    await page.mouse.move(caja.x + caja.width * 0.7, caja.y + caja.height * 0.3);
    await page.mouse.click(caja.x + caja.width * 0.5, caja.y + caja.height * 0.5);
    await page.waitForTimeout(400);
    expect(await figura(page).evaluate((nodo) => getComputedStyle(nodo).transform)).toBe('none');
    expect(await imagen(page).getAttribute('src')).toBe(antes);
    expect(await guardada(page)).toBeNull();
  });
});

test.describe('with two photos (portraitAlternate): the portrait block is the control', () => {
  test.beforeEach(({ page }) => {
    test.skip(!perfil.dos, 'the CMS has no portraitAlternate');
    page.on('pageerror', (error) => {
      throw error;
    });
  });

  test('is one real button named after the owner with aria-pressed, around the image; the caption and the lone figure stay', async ({ page }) => {
    await abrir(page);
    await expect(figura(page)).toHaveCount(1);
    await expect(figura(page)).toHaveAttribute('data-umbral', '');
    await expect(figura(page).getByRole('button')).toHaveCount(1);
    await expect(boton(page)).toHaveAccessibleName(`Alternar retrato de ${perfil.displayName}`);
    await expect(boton(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(imagen(page)).toHaveCount(1);
    await expect(imagen(page)).toHaveAttribute('alt', /^Retrato de /);
    await expect(figura(page).locator('canvas')).toHaveAttribute('aria-hidden', 'true');
    await expect(figura(page).locator('figcaption')).toHaveText('~/retrato.png');
    await expect(page.locator('.hero .about-portrait')).toHaveCount(0);
  });

  test('a click swaps the photo through the 1430 ms tide, then settles: pressed, the other file, the canvas released, remembered', async ({ page }) => {
    await abrir(page);
    await armar(page);
    const principal = await imagen(page).getAttribute('src');
    expect(principal).toMatch(PRINCIPAL);
    expect(principal).not.toMatch(ALTERNA);

    const caja = await boton(page).boundingBox();
    if (!caja) throw new Error('no box');
    await page.mouse.move(caja.x + caja.width * 0.4, caja.y + caja.height * 0.4);
    const inicio = Date.now();
    await page.mouse.click(caja.x + caja.width * 0.4, caja.y + caja.height * 0.4);
    await expect(boton(page)).toHaveAttribute('aria-pressed', 'true');
    expect(await guardada(page)).toBe('alterno');
    await expect(figura(page)).toHaveAttribute('data-transicion', '');
    await expect(imagen(page)).toHaveCSS('visibility', 'hidden');
    await page.waitForTimeout(450);
    expect(await pintado(page), 'the tide is drawing').toBeGreaterThan(50);
    await expect(figura(page)).not.toHaveAttribute('data-transicion', /.*/, { timeout: 5_000 });
    const duracion = Date.now() - inicio;
    expect(duracion, `the tide lasted ${duracion} ms`).toBeGreaterThanOrEqual(MAREA_MS - 120);
    expect(duracion, `the tide lasted ${duracion} ms`).toBeLessThanOrEqual(MAREA_MS + 900);
    await expect(imagen(page)).toHaveCSS('visibility', 'visible');
    expect(await imagen(page).getAttribute('src')).toMatch(ALTERNA);
    await expect.poll(() => pintado(page)).toBeLessThan(40);
  });

  test('Enter and Space on the focused block do the same, back and forth, and the focus ring is visible', async ({ page }) => {
    await abrir(page);
    await armar(page);
    // (No Tab press first: it would focus the skip link and start a smooth scroll to the top that races with this test.)
    await boton(page).focus();
    await expect(boton(page)).toBeFocused();
    expect(await boton(page).evaluate((nodo) => ({ ancho: getComputedStyle(nodo).outlineWidth, estilo: getComputedStyle(nodo).outlineStyle }))).toEqual({ ancho: '3px', estilo: 'solid' });
    await page.keyboard.press('Enter');
    await expect(boton(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(figura(page)).not.toHaveAttribute('data-transicion', /.*/, { timeout: 5_000 });
    await page.keyboard.press('Space');
    await expect(boton(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(figura(page)).not.toHaveAttribute('data-transicion', /.*/, { timeout: 5_000 });
    expect(await guardada(page)).toBe('principal');
    expect(await imagen(page).getAttribute('src')).not.toMatch(ALTERNA);
  });

  test('remembers the choice across a reload, and the halo and the section background changed with it', async ({ page }) => {
    await abrir(page);
    await armar(page);
    await seccion(page).scrollIntoViewIfNeeded();
    const colorAntes = await colorFondo(page);
    expect(await pseudo(figura(page), '::before', 'opacity')).toBe('0.75');
    expect(await pseudo(figura(page), '::after', 'opacity')).toBe('0');
    expect(await pseudo(seccion(page), '::before', 'opacity')).toBe('0');
    await boton(page).click();
    // The halo (.75 s) and the section (.82 s) fade while the tide runs; they settle on the alternate look.
    await expect.poll(() => pseudo(figura(page), '::before', 'opacity')).toBe('0');
    await expect.poll(() => pseudo(figura(page), '::after', 'opacity')).toBe('0.85');
    await expect.poll(() => pseudo(seccion(page), '::before', 'opacity')).toBe('1');
    await expect(figura(page)).not.toHaveAttribute('data-transicion', /.*/, { timeout: 5_000 });
    const colorDespues = await colorFondo(page);
    // The overlay is one fixed colour per tone (not per photo; its exact value is asserted by the clock tests below), so the visible patch depends on the
    // scene hour: the contract here is that it changes. The same patch is sampled twice, so anything above 3 (of 765) is a real change, not noise.
    expect(distancia(colorAntes, colorDespues), `${colorAntes} → ${colorDespues}`).toBeGreaterThan(3);

    await page.reload();
    await expect(boton(page)).toHaveAttribute('aria-pressed', 'true');
    expect(await imagen(page).getAttribute('src')).toMatch(ALTERNA);
    await expect.poll(() => pseudo(seccion(page), '::before', 'opacity')).toBe('1');
    await boton(page).scrollIntoViewIfNeeded();
    await boton(page).click();
    await expect(boton(page)).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => pseudo(seccion(page), '::before', 'opacity')).toBe('0');
    expect(await guardada(page)).toBe('principal');
  });

  // The section follows the visitor's clock (the single scene hour): a light tone by day, a dark one by night, each with its own overlay and AA inks.
  for (const { hora, instante, tono, fondo, tinta, color } of [
    { hora: '12:00', instante: '2026-12-21T15:00:00Z', tono: 'light', fondo: 'rgb(245, 215, 186)', tinta: '#sobre-mi .lead .hl >> nth=0', color: 'rgb(9, 106, 84)' },
    { hora: '22:00', instante: '2026-12-22T01:00:00Z', tono: 'dark', fondo: 'rgb(69, 34, 56)', tinta: '#sobre-mi .whoami .cmd', color: 'rgb(148, 163, 184)' },
  ] as const) {
    test(`at ${hora} (tone ${tono}) the alternate section background is ${fondo} and the two repainted inks apply`, async ({ page }) => {
      await page.clock.install({ time: new Date(instante) });
      await abrir(page);
      await expect(seccion(page)).toHaveAttribute('data-tone', tono, { timeout: 20_000 });
      await armar(page);
      const antes = await page.locator(tinta).evaluate((nodo) => getComputedStyle(nodo).color);
      expect(antes).not.toBe(color);
      await boton(page).click();
      await expect.poll(() => pseudo(seccion(page), '::before', 'opacity')).toBe('1');
      expect(await seccion(page).evaluate((nodo) => getComputedStyle(nodo, '::before').backgroundColor)).toBe(fondo);
      await expect.poll(() => page.locator(tinta).evaluate((nodo) => getComputedStyle(nodo).color)).toBe(color);
      await expect(figura(page)).not.toHaveAttribute('data-transicion', /.*/, { timeout: 5_000 });
      await boton(page).click();
      await expect.poll(() => page.locator(tinta).evaluate((nodo) => getComputedStyle(nodo).color)).toBe(antes);
    });
  }

  test('the pointer tilts the block up to the profile angle and it lies flat again when it leaves', async ({ page }) => {
    await abrir(page);
    await armar(page);
    const caja = await boton(page).boundingBox();
    if (!caja) throw new Error('no box');
    await page.mouse.move(caja.x + caja.width * 0.95, caja.y + caja.height * 0.1);
    await expect(boton(page)).toHaveCSS('transform', /^matrix3d\(/);
    // The pose eases in (.32 s): wait for it to settle, then rotateY(9°) puts sin(9°) = .156 at the third value of the matrix; never beyond the profile's 10°.
    const inclinacion = async (): Promise<number> => {
      const matriz = await boton(page).evaluate((nodo) => getComputedStyle(nodo).transform);
      return Math.abs(Number(matriz.slice(matriz.indexOf('(') + 1, -1).split(',')[2]));
    };
    await expect.poll(inclinacion).toBeGreaterThan(0.15);
    expect(await inclinacion()).toBeLessThanOrEqual(Math.sin((10 * Math.PI) / 180) + 0.005);
    await page.mouse.move(2, 2);
    await expect(boton(page)).toHaveCSS('transform', 'none');
  });

  test('with reduced motion the swap is instant: no tide, no tilt, no drawing — and it still answers to the keyboard', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrir(page);
    await boton(page).scrollIntoViewIfNeeded();
    const caja = await boton(page).boundingBox();
    if (!caja) throw new Error('no box');
    await page.mouse.move(caja.x + caja.width * 0.9, caja.y + caja.height * 0.2);
    await expect(boton(page)).toHaveCSS('transform', 'none');
    await boton(page).focus();
    await page.keyboard.press('Enter');
    await expect(boton(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(figura(page)).not.toHaveAttribute('data-transicion', /.*/);
    await expect(imagen(page)).toHaveAttribute("src", ALTERNA);
    await page.waitForTimeout(1_200);
    expect(await pintado(page)).toBeLessThanOrEqual(0);
    expect(await seccion(page).evaluate((nodo) => getComputedStyle(nodo, '::before').transitionDuration)).toBe('0s');
  });

  test('moves nothing on the page when it swaps (CLS 0, same box, same section height)', async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __cls: number }).__cls = 0;
      new PerformanceObserver((lista) => {
        for (const entrada of lista.getEntries()) (window as unknown as { __cls: number }).__cls += (entrada as unknown as { value: number }).value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await abrir(page);
    await armar(page);
    await page.waitForTimeout(500);
    const antes = { caja: await boton(page).boundingBox(), alto: (await seccion(page).boundingBox())?.height };
    await page.mouse.move(2, 2);
    const previo = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    await boton(page).click();
    await expect(figura(page)).not.toHaveAttribute('data-transicion', /.*/, { timeout: 5_000 });
    await page.mouse.move(2, 2);
    await expect(boton(page)).toHaveCSS('transform', 'none');
    await page.waitForTimeout(600);
    const despues = { caja: await boton(page).boundingBox(), alto: (await seccion(page).boundingBox())?.height };
    expect(despues).toEqual(antes);
    // Every shift counts, also those a recent input would excuse.
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBe(previo);
  });

  test('the idle sweep crosses the block now and then, and the page stays free of console errors', async ({ page }) => {
    const errores: string[] = [];
    page.on('console', (mensaje) => {
      if (mensaje.type() === 'error') errores.push(mensaje.text());
    });
    await abrir(page);
    await armar(page);
    await page.mouse.move(2, 2);
    await expect.poll(() => pintado(page), { timeout: 9_000, intervals: [120] }).toBeGreaterThan(20);
    expect(errores).toEqual([]);
  });

  test('a touch tap swaps it too (no pointer needed)', async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'touch only');
    const contexto = await browser.newContext({ ...testInfo.project.use, hasTouch: true });
    const pagina = await contexto.newPage();
    await pagina.goto('/');
    await armar(pagina);
    await boton(pagina).tap();
    await expect(boton(pagina)).toHaveAttribute('aria-pressed', 'true');
    await expect(figura(pagina)).not.toHaveAttribute('data-transicion', /.*/, { timeout: 5_000 });
    expect(await imagen(pagina).getAttribute('src')).toMatch(ALTERNA);
    await contexto.close();
  });

  test('another tab that changes the choice moves this one too (the shared store)', async ({ context, page }) => {
    await abrir(page);
    await armar(page);
    const otra = await context.newPage();
    await otra.goto('/');
    await armar(otra);
    await boton(otra).click();
    await expect(boton(otra)).toHaveAttribute('aria-pressed', 'true');
    await expect(boton(page)).toHaveAttribute('aria-pressed', 'true');
    expect(await imagen(page).getAttribute('src')).toMatch(ALTERNA);
  });
});

test.describe('the Habitación shows the remembered photo and shares the choice', () => {
  const marco = (page: Page) => page.locator('.kwall[data-wall="izquierda"]').getByRole('button', { name: 'Sobre mí', exact: true });
  const ficha = (page: Page) => page.locator('[role="dialog"][aria-modal="true"]');
  const esCelular = (page: Page): boolean => (page.viewportSize()?.width ?? 0) < 900;

  test.beforeEach(() => {
    test.skip(!perfil.dos, 'the CMS has no portraitAlternate');
  });

  async function abrirHabitacion(page: Page): Promise<void> {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/habitacion');
    await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
    await page.getByRole('button', { name: 'Ver la cama', exact: true }).click();
    await expect.poll(async () => Number(await page.locator('.kroom').getAttribute('data-yaw'))).toBe(-90);
  }
  async function pulsar(page: Page, objetivo: Locator): Promise<void> {
    if (esCelular(page)) {
      await objetivo.focus();
      await page.keyboard.press('Enter');
    } else await objetivo.click();
  }

  test('the photo frame and the ficha show the chosen photo, the ficha has the block as its control, and the choice travels both ways', async ({ page }) => {
    // Chosen on the home...
    await abrir(page);
    await armar(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await boton(page).scrollIntoViewIfNeeded();
    await boton(page).click();
    await expect(boton(page)).toHaveAttribute('aria-pressed', 'true');

    // ...seen in the room: the frame on the night table and the ficha.
    await abrirHabitacion(page);
    await expect(marco(page).locator('img')).toHaveAttribute('src', ALTERNA);
    await pulsar(page, marco(page));
    await expect(ficha(page)).toBeVisible();
    const bloque = ficha(page).locator('button.umbral-retrato');
    await expect(bloque).toHaveCount(1);
    await expect(bloque).toHaveAccessibleName(`Alternar retrato de ${perfil.displayName}`);
    await expect(bloque).toHaveAttribute('aria-pressed', 'true');
    await expect(ficha(page).locator('img')).toHaveAttribute('src', ALTERNA);

    // ...changed in the ficha, remembered, the frame follows behind it.
    await bloque.click();
    await expect(bloque).toHaveAttribute('aria-pressed', 'false');
    expect(await guardada(page)).toBe('principal');
    await expect(marco(page).locator('img')).not.toHaveAttribute('src', ALTERNA);
    await page.keyboard.press('Escape');
    await expect(ficha(page)).toHaveCount(0);
    await expect(marco(page)).toBeFocused();

    // ...and back on the home it is the main photo.
    await page.goto('/');
    await expect(boton(page)).toHaveAttribute('aria-pressed', 'false');
  });
});
