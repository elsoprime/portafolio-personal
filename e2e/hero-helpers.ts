import { expect, type Page } from '@playwright/test';

// Shared by the hero specs. The hero is server-rendered image layers + CSS: nothing here waits for WebGL or a lazy chunk.

export const hud = (page: Page) => page.getByRole('group', { name: 'Controles de la escena' });

/**
 * Opens the page, waits until it has hydrated (the HUD sets data-hero-tone) and the four house hotspots are there. `query` is the dev-only
 * `?hora=…&clima=…` override. The arc clock opens and stays open (`hud=abierto`, D-T6) unless the query says `hud=plegado`: its controls
 * would otherwise fold away in the middle of a test. Folded is how a visitor gets the page, so `hud=plegado` opens it without the override (a
 * spec that checks the URL sees the visitor's).
 */
export async function openHero(page: Page, query = ''): Promise<void> {
  const search = new URLSearchParams(query);
  if (!search.has('hud')) search.set('hud', 'abierto');
  const folded = search.get('hud') === 'plegado';
  if (folded) search.delete('hud');
  await page.goto(search.size ? `/?${search.toString()}` : '/');
  await expect(page.locator('html')).toHaveAttribute('data-hero-tone', /.+/);
  await expect(page.locator('#hero .hotspot')).toHaveCount(4);
  await expect(page.locator('#hero .hotspot').first()).toBeVisible();
  // The dev override is applied by the HUD after a dynamic import: wait for it, or it would overwrite what a test does next.
  // `hora`, `clima` and `hud=abierto` all take effect only once the scene-override module has loaded, after hydration (hero-hud.tsx).
  // On a loaded machine that module arrived 5–13 s later, so the default 5 s ran out (Galería flaked once): generous, like the
  // other dev-server waits.
  const override = { timeout: 30_000 };
  const params = new URLSearchParams(query);
  const bar = hud(page);
  if (params.has('hora')) await expect(bar).toHaveAttribute('data-scene-mode', 'manual', override);
  const clima = params.get('clima');
  if (clima) await expect(bar).toHaveAttribute('data-scene-weather', clima, override);
  if (search.get('hud') === 'abierto') await expect(bar).toHaveAttribute('data-estado', 'expandido', override);
}

/**
 * The query for a check of the scene itself (the houses, the sky): on a phone the open arc clock lies over the picture by design (D-T7, a
 * transient overlay that folds after 6 s), so there the check runs with the clock folded, as a visitor sees the scene.
 */
export const sceneQuery = (page: Page, query = ''): string => {
  if ((page.viewportSize()?.width ?? 0) > 900) return query;
  const search = new URLSearchParams(query);
  search.set('hud', 'plegado');
  return `?${search.toString()}`;
};

/** The backgrounds of the other times of day load on demand (D15): touches the time slider, the first interaction that asks for them, and waits until all three are decoded. */
export async function heroImagesLoaded(page: Page): Promise<void> {
  await hud(page).getByRole('slider', { name: 'Hora de la escena' }).focus();
  await expect
    .poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('#escena .phase img')].filter((img) => img.complete && img.naturalWidth > 0).length), {
      timeout: 30_000,
      message: 'the three backgrounds (day, tarde, night) must load',
    })
    .toBe(3);
}


/** Makes WebGL2 unavailable, so the page keeps the static pictures and the CSS layers (the water has its own spec, hero-water.spec.ts). */
export async function withoutWebgl2(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        return type === 'webgl2' ? null : Reflect.apply(original, this, [type, ...rest]);
      },
    });
  });
}
