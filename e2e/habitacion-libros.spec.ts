import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import sharp from 'sharp';
import { bookLabel, shelfBooks, type RoomBook } from '../src/lib/room-books';
import { ExperienceSchema, ProfileSchema, listOf, singleOf } from '../src/lib/strapi-schemas';

test.setTimeout(120_000);

/**
 * The books, the photo and the desk of the room (habitación T3, D1, D8, D-b, D-c): one leather spine per Trayectoria entry of Strapi on the
 * central shelf, its year engraved, each opening its ficha with «Anterior / Siguiente»; the owner's portrait in the night table's frame,
 * opening «Sobre mí»; the notebook and the PC opening the site's console, whose Esc goes first.
 */

const STRAPI = process.env.STRAPI_URL ?? 'http://localhost:1337';
const room = (page: Page) => page.locator('.kroom');
const yawOf = async (page: Page): Promise<number> => Number(await room(page).getAttribute('data-yaw'));
const spines = (page: Page) => page.locator('.kwall[data-wall="derecha"]').getByRole('button', { name: /^Libro: / });
const photo = (page: Page) => page.locator('.kwall[data-wall="izquierda"]').getByRole('button', { name: 'Sobre mí', exact: true });
const notebook = (page: Page) => page.locator('.kwall[data-wall="frente"]').getByRole('button', { name: 'Abrir consola' });
const pc = (page: Page) => page.locator('.kwall[data-wall="derecha"]').getByRole('button', { name: 'Abrir consola' });
const ficha = (page: Page) => page.locator('[role="dialog"][aria-modal="true"]');
const fichaTitle = (page: Page) => ficha(page).getByRole('heading', { level: 2 });
const consoleOpen = (page: Page) => page.locator('.console.open');
const isPhone = (page: Page): boolean => (page.viewportSize()?.width ?? 0) < 900;

/** What the shelf and the photo must show: the experiences and the profile of the local Strapi (read-only GETs), parsed like the site. */
async function strapiData(request: APIRequestContext): Promise<{ books: RoomBook[]; profile: { displayName: string; headline: string; about?: string; hobbies: string[]; portraitUrl?: string } }> {
  const [experiences, profile] = await Promise.all([request.get(`${STRAPI}/api/experiences?sort=startDate:desc&populate=logo`), request.get(`${STRAPI}/api/profile?populate=portrait`)]);
  expect(experiences.ok() && profile.ok(), 'the shelf compares with the local Strapi').toBe(true);
  const { data: rows } = listOf(ExperienceSchema).parse(await experiences.json());
  const { data } = singleOf(ProfileSchema).parse(await profile.json());
  if (!data) throw new Error('the profile is not published in the local Strapi');
  return { books: shelfBooks(rows, data.education), profile: data };
}

async function openRoom(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/habitacion');
  await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
}

async function face(page: Page, wall: 'derecha' | 'izquierda'): Promise<void> {
  await page.getByRole('button', { name: wall === 'derecha' ? 'Ver los libros' : 'Ver la cama', exact: true }).click();
  await expect.poll(() => yawOf(page)).toBe(wall === 'derecha' ? 90 : -90);
  await expect
    .poll(() => page.evaluate((name) => [...document.querySelectorAll<HTMLImageElement>(`.kwall[data-wall="${name}"] img`)].every((img) => img.complete && img.naturalWidth > 0), wall), { timeout: 30_000 })
    .toBe(true);
}

/** Opens with a click where it is in view; on a phone the photo and the PC stand outside the quarter of the wall in view, so by keyboard. */
async function press(page: Page, target: Locator): Promise<void> {
  if (isPhone(page)) {
    await target.focus();
    await page.keyboard.press('Enter');
  } else await target.click();
}

/** Pixels of a PNG that read as the key colour (or its pink halo): strong red and blue, little green. */
async function magentaPixels(png: Buffer): Promise<number> {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  let count = 0;
  for (let index = 0; index < data.length; index += info.channels) {
    const r = data[index] ?? 0;
    const g = data[index + 1] ?? 0;
    const b = data[index + 2] ?? 0;
    if (r > 150 && b > 150 && g < 0.55 * Math.min(r, b)) count += 1;
  }
  return count;
}

/** Magenta around a keyed zone (its box, 8 px more), the part in view; null when it is out of view. */
async function magentaAround(page: Page, zone: string): Promise<number | null> {
  const box = await page.locator(`.room-backing[data-zone="${zone}"]`).boundingBox();
  const view = page.viewportSize();
  if (!box || !view) throw new Error('no box');
  const x = Math.max(0, box.x - 8);
  const y = Math.max(0, box.y - 8);
  const width = Math.min(view.width, box.x + box.width + 8) - x;
  const height = Math.min(view.height, box.y + box.height + 8) - y;
  if (width < 4 || height < 4) return null;
  return magentaPixels(await page.screenshot({ clip: { x, y, width, height } }));
}

async function seriousViolations(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
    .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
}

test.describe('the books of the Trayectoria (T3, D1, D8, D-b)', () => {
  test('one spine per Strapi entry (experiences and the education), oldest first, named «Libro: …», with its year engraved or none; in view on the shelf, with the warm glow', async ({ page, request }) => {
    const { books } = await strapiData(request);
    expect(books.length).toBeGreaterThan(0);
    await openRoom(page);
    await expect(spines(page)).toHaveCount(books.length);
    expect(await spines(page).evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')))).toEqual(books.map(bookLabel));
    expect(await spines(page).evaluateAll((buttons) => buttons.map((button) => button.textContent))).toEqual(books.map((book) => (book.year === undefined ? '' : String(book.year))));
    for (const spine of await spines(page).all()) await expect(spine).toHaveAttribute('aria-haspopup', 'dialog');

    await face(page, 'derecha');
    const shelf = await page.locator('.room-backing[data-zone="shelf"]').boundingBox();
    const view = page.viewportSize();
    if (!shelf || !view) throw new Error('no shelf');
    for (const spine of await spines(page).all()) {
      const box = await spine.boundingBox();
      if (!box) throw new Error('a spine has no box');
      // On the shelf and in view (they stand against the right side of the bookcase, in view on a phone too).
      expect(box.x).toBeGreaterThanOrEqual(Math.max(0, shelf.x));
      expect(box.x + box.width).toBeLessThanOrEqual(Math.min(view.width, shelf.x + shelf.width));
      expect(box.y).toBeGreaterThanOrEqual(shelf.y);
      expect(box.y + box.height).toBeLessThanOrEqual(shelf.y + shelf.height + 1);
      expect(box.height).toBeGreaterThan(24);
    }
    const first = spines(page).first();
    await first.hover();
    await expect(first).toHaveCSS('filter', /drop-shadow\(rgba\(255, 176, 80, 0\.\d+\) 0px 0px 7px\) brightness\(1\.1\)/);
  });

  test('a spine opens its ficha (Trayectoria, the title, where and when, what and with what); «Anterior / Siguiente» walk the shelf and wrap; Esc closes it back to the book shown', async ({ page, request }) => {
    const { books } = await strapiData(request);
    const [book] = books;
    if (!book) throw new Error('no books');
    await openRoom(page);
    await face(page, 'derecha');
    await spines(page).first().click();
    await expect(ficha(page)).toBeVisible();
    await expect(ficha(page)).toHaveAccessibleName(book.title);
    await expect(fichaTitle(page)).toBeFocused();
    await expect(ficha(page).getByText('Trayectoria', { exact: true })).toBeVisible();
    if (book.place) await expect(ficha(page).getByText(book.place, { exact: true })).toBeVisible();
    if (book.period) await expect(ficha(page).getByText(book.period, { exact: true })).toBeVisible();
    if (book.description) await expect(ficha(page).getByText(book.description, { exact: true })).toBeVisible();
    if (book.tech.length > 0) await expect(ficha(page).getByRole('list', { name: 'Tecnologías' }).getByRole('listitem')).toHaveCount(book.tech.length);
    await expect(ficha(page).getByText(`Libro 1 de ${books.length} en la estantería`)).toBeVisible();
    await expect(spines(page).first()).toHaveAttribute('aria-expanded', 'true');

    test.skip(books.length < 2, 'one book: nothing to walk');
    const next = ficha(page).getByRole('button', { name: 'Siguiente' });
    const previous = ficha(page).getByRole('button', { name: 'Anterior' });
    for (const other of [...books.slice(1), book]) {
      await next.click();
      await expect(fichaTitle(page)).toHaveText(other.title);
    }
    await previous.focus();
    await page.keyboard.press('Enter');
    const last = books[books.length - 1];
    await expect(fichaTitle(page)).toHaveText(last?.title ?? 'missing');
    await expect(previous).toBeFocused();
    // Only what exists: the education today has no place, period, description nor tech, and no empty heading shows.
    if (last && !last.place && !last.period) await expect(ficha(page).locator('.book-facts')).toHaveCount(0);
    await expect(ficha(page).locator('h3')).toHaveCount(0);

    await page.keyboard.press('Escape');
    await expect(ficha(page)).toHaveCount(0);
    await expect(spines(page).last()).toBeFocused();
  });
});

test.describe('the photo of the night table (T3)', () => {
  test('the Strapi portrait fills the frame in perspective and opens «Sobre mí» with only what the profile has; Esc closes it back to the photo', async ({ page, request }) => {
    const { profile } = await strapiData(request);
    await openRoom(page);
    await face(page, 'izquierda');
    const image = photo(page).locator('img');
    if (profile.portraitUrl) {
      const path = new URL(profile.portraitUrl).pathname;
      await expect(image).toHaveAttribute('src', new RegExp(encodeURIComponent(path).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
      await expect.poll(() => image.evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0), { timeout: 30_000 }).toBe(true);
      await expect(image).toHaveCSS('object-fit', 'cover');
    } else await expect(image).toHaveCount(0);
    await expect(photo(page)).toHaveCSS('transform', /^matrix3d\(/);

    await press(page, photo(page));
    await expect(ficha(page)).toBeVisible();
    await expect(ficha(page)).toHaveAccessibleName(profile.displayName);
    await expect(ficha(page).getByText('Sobre mí', { exact: true })).toBeVisible();
    await expect(ficha(page).getByText(profile.headline, { exact: true })).toBeVisible();
    if (profile.portraitUrl) await expect(ficha(page).getByRole('img', { name: `Retrato de ${profile.displayName}` })).toBeVisible();
    await expect(ficha(page).getByRole('heading', { name: 'Fuera del editor' })).toHaveCount(profile.hobbies.length > 0 ? 1 : 0);
    await expect(ficha(page).getByRole('list', { name: 'Pasatiempos' })).toHaveCount(profile.hobbies.length > 0 ? 1 : 0);
    if (!profile.about) await expect(ficha(page).locator('.ficha-body p')).toHaveCount(1);
    await expect(ficha(page).getByRole('button', { name: 'Siguiente' })).toHaveCount(0);

    await page.keyboard.press('Escape');
    await expect(ficha(page)).toHaveCount(0);
    await expect(photo(page)).toBeFocused();
  });
});

test.describe('the console of the desk (T3, D-c)', () => {
  test('the notebook (a quiet «>_» on its screen) and the PC open the site’s console; Esc closes it back to the screen pressed', async ({ page }) => {
    await openRoom(page);
    await expect(page.locator('.room-terminal')).toHaveText('>_');
    await notebook(page).click();
    await expect(consoleOpen(page)).toBeVisible();
    await expect(page.locator('#console-input')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(consoleOpen(page)).toHaveCount(0);
    await expect(notebook(page)).toBeFocused();

    await face(page, 'derecha');
    await press(page, pc(page));
    await expect(consoleOpen(page)).toBeVisible();
    await expect(page.locator('#console-input')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(consoleOpen(page)).toHaveCount(0);
    await expect(pc(page)).toBeFocused();
  });

  test('over an open ficha the console’s Esc goes first: the ficha stays, a second Esc closes it', async ({ page }) => {
    await openRoom(page);
    await face(page, 'derecha');
    await spines(page).first().click();
    await expect(ficha(page)).toBeVisible();
    await page.keyboard.press('`');
    await expect(consoleOpen(page)).toBeVisible();
    // The ficha does not take the focus back from the console's input.
    await expect(page.locator('#console-input')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(consoleOpen(page)).toHaveCount(0);
    await expect(ficha(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(ficha(page)).toHaveCount(0);
  });

  test('a command that enters a house leaves the room for it (no panel to open here)', async ({ page }) => {
    await openRoom(page);
    await notebook(page).click();
    await page.locator('#console-input').fill('cd cocina');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/cocina$/, { timeout: 30_000 });
  });
});

test.describe('the room with its books, photo and console', () => {
  test('axe: no critical or serious violations with the book ficha, «Sobre mí» or the console open', async ({ page }) => {
    await openRoom(page);
    await face(page, 'derecha');
    await spines(page).first().click();
    await expect(ficha(page)).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Volver al escritorio', exact: true }).click();
    await face(page, 'izquierda');
    await press(page, photo(page));
    await expect(ficha(page)).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
    await page.keyboard.press('Escape');
    await page.keyboard.press('`');
    await expect(consoleOpen(page)).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test('no magenta at the edges of the shelf, the photo frame (the portrait covers the opening) and the notebook screen', async ({ page }) => {
    await openRoom(page);
    const counts: Record<string, number | null> = { screen: await magentaAround(page, 'screen') };
    await face(page, 'derecha');
    counts.shelf = await magentaAround(page, 'shelf');
    await page.getByRole('button', { name: 'Volver al escritorio', exact: true }).click();
    await face(page, 'izquierda');
    // The owner's photo has its own pink and violet lights: hide the picture, the frame's opening is covered by the portrait's box all the same.
    await photo(page).locator('img').evaluateAll((images) => images.forEach((img) => img.style.setProperty('visibility', 'hidden')));
    counts.photo = await magentaAround(page, 'photo');
    expect(counts.screen).toBe(0);
    expect(counts.shelf).toBe(0);
    // On a phone the frame stands outside the quarter of the wall in view.
    if (!isPhone(page)) expect(counts.photo).toBe(0);
  });

  test('reduced motion: the spines and the screens do not animate, and nothing runs with a ficha open', async ({ page }) => {
    await openRoom(page);
    await face(page, 'derecha');
    await spines(page).first().hover();
    await expect(spines(page).first()).toHaveCSS('transition-duration', '0s');
    await expect(pc(page)).toHaveCSS('transition-duration', '0s');
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
    await spines(page).first().click();
    await expect(ficha(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
  });
});
