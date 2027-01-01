import { expect, test, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { join, resolve, sep } from 'node:path';

// This test uses its own production cache and a synthetic, read-only Strapi boundary.
// It never points either of the existing production servers at the fixture.
const longOrigin = `${'Un relato de prueba sobre el origen de esta figura. '.repeat(80)}FIN DEL ORIGEN`;
const myths = [
  { id: 3, documentId: 'test-3', figura: 'trauco', nombre: 'Trauco de prueba', origen: longOrigin, impacto: 'Impacto del Trauco de prueba' },
  { id: 1, documentId: 'test-1', figura: 'pincoya', nombre: 'Pincoya de prueba', origen: 'Origen de la Pincoya de prueba', impacto: 'Impacto de la Pincoya de prueba' },
  { id: 2, documentId: 'test-2', figura: 'camahueto', nombre: 'Camahueto de prueba', origen: 'Origen del Camahueto de prueba', impacto: 'Impacto del Camahueto de prueba' },
].map((myth) => ({ ...myth, publishedAt: '2026-01-01T00:00:00.000Z' }));

type Myth = (typeof myths)[number];

async function listen(server: Server): Promise<number> {
  await new Promise<void>((accept, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => accept());
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing local server address');
  return address.port;
}

async function close(server: Server): Promise<void> {
  if (server.listening) await new Promise<void>((accept, reject) => server.close((error) => error ? reject(error) : accept()));
}

async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise<void>((accept, reject) => {
    child.once('exit', () => accept());
    child.once('error', reject);
    child.kill();
  });
}

async function waitForState(page: Page, url: string, expected: readonly Myth[]): Promise<void> {
  await expect.poll(async () => {
    await page.goto(`${url}/cocina`, { waitUntil: 'domcontentloaded' });
    return page.locator('.kitchen-hotspot').evaluateAll((nodes) => nodes.map((node) => ({
      figure: node.getAttribute('data-carving'), name: node.textContent?.trim(),
    })).sort((a, b) => (a.figure ?? '').localeCompare(b.figure ?? '')));
  }, { timeout: 110_000, intervals: [2_000] }).toEqual(
    expected.map((myth) => ({ figure: myth.figura, name: myth.nombre })).sort((a, b) => a.figure.localeCompare(b.figure)),
  );
  await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 30_000 });
  await expect(page.locator('[data-carving]')).toHaveCount(3);
  for (const figure of ['pincoya', 'camahueto', 'trauco']) {
    const carving = page.locator(`[data-carving="${figure}"]`);
    const myth = expected.find((item) => item.figura === figure);
    if (myth) {
      await expect(carving).toHaveAccessibleName(myth.nombre);
      await expect(carving).toHaveAttribute('aria-haspopup', 'dialog');
    } else {
      await expect(carving).toHaveAttribute('aria-hidden', 'true');
      await expect(carving).not.toHaveAttribute('tabindex', /.+/);
      await expect(carving).not.toHaveAttribute('role', /.+/);
      await expect(carving).not.toHaveAttribute('aria-haspopup', /.+/);
      await expect(carving).toHaveJSProperty('tagName', 'SPAN');
    }
  }
}

test('published myths and withdrawal use an isolated production ISR cache', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one desktop production integration scenario');
  test.setTimeout(480_000);
  const root = process.cwd();
  const scratchParent = join(root, 'test-results');
  await mkdir(scratchParent, { recursive: true });
  const scratch = await mkdtemp(join(scratchParent, 'kitchen-publication-'));
  let child: ChildProcess | undefined;
  let fixture: Server | undefined;
  let reservation: Server | undefined;
  try {
    // Copy the immutable build, but not its data cache, development output or traces. Next writes ISR
    // output atomically as `<file>.<uuid>.tmp` inside .next/server and unlinks it right after, so a live
    // server can make one vanish mid-copy (ENOENT); the finished files are already linked under their final name.
    const build = join(root, '.next');
    await cp(build, join(scratch, '.next'), {
      recursive: true,
      filter: (source) => {
        const relative = source.slice(build.length).split(sep).filter(Boolean);
        return relative.length === 0 || (!['cache', 'dev', 'trace', 'trace-build', 'standalone', 'diagnostics', 'types', 'build'].includes(relative[0] ?? '') && !source.endsWith('.map') && !source.endsWith('.tmp') && !source.endsWith('.nft.json'));
      },
    });
    await writeFile(join(scratch, 'package.json'), '{"private":true}');
    await symlink(join(root, 'public'), join(scratch, 'public'), 'junction');

    let published: readonly Myth[] = [];
    const requests: { time: number; figures: string[] }[] = [];
    fixture = createServer((request, response) => {
      if (request.method !== 'GET' || request.url !== '/api/mitos' || request.headers.authorization) {
        response.writeHead(404).end();
        return;
      }
      requests.push({ time: Date.now(), figures: published.map((myth) => myth.figura) });
      response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      response.end(JSON.stringify({ data: published, meta: {} }));
    });
    const fixturePort = await listen(fixture);
    reservation = createServer();
    const port = await listen(reservation);
    await close(reservation);
    reservation = undefined;
    const url = `http://127.0.0.1:${port}`;
    // Only the child sees STRAPI_URL. Deliberately do not inherit credentials or proxy settings.
    const env: NodeJS.ProcessEnv = {
      NODE_ENV: 'production',
      STRAPI_URL: `http://127.0.0.1:${fixturePort}`,
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      TEMP: process.env.TEMP,
      TMP: process.env.TMP,
    };
    child = spawn(process.execPath, [resolve(root, 'node_modules/next/dist/bin/next'), 'start', scratch, '--hostname', '127.0.0.1', '--port', String(port)], { cwd: scratch, env, stdio: 'ignore' });
    const processHandle = child;
    await expect.poll(async () => {
      if (processHandle.exitCode !== null || processHandle.signalCode !== null) throw new Error('isolated Next server exited before startup');
      try {
        const response = await fetch(`${url}/robots.txt`);
        return response.ok;
      } catch { return false; }
    }, { timeout: 30_000 }).toBe(true);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await waitForState(page, url, []);
    // A copied prerender may initially contain build-time data. Wait until the fixture itself
    // has supplied the empty state, not just until an empty page happens to be displayed.
    await expect.poll(async () => {
      await page.goto(`${url}/cocina`, { waitUntil: 'domcontentloaded' });
      return requests.some((request) => request.figures.length === 0);
    }, { timeout: 110_000, intervals: [2_000] }).toBe(true);
    await waitForState(page, url, []);

    const pincoya = myths.find((myth) => myth.figura === 'pincoya');
    if (!pincoya) throw new Error('Missing Pincoya fixture');
    published = [pincoya];
    await waitForState(page, url, published);
    published = myths; // deliberately not shelf order
    await waitForState(page, url, published);
    for (const myth of myths) {
      const carving = page.locator(`[data-carving="${myth.figura}"]`);
      await carving.focus();
      await carving.press('Enter');
      const dialog = page.getByRole('dialog', { name: myth.nombre, exact: true });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('heading', { name: 'Origen' })).toBeVisible();
      await expect(dialog.getByText(myth.origen, { exact: true })).toBeAttached();
      await expect(dialog.getByRole('heading', { name: 'Impacto en la cultura chilota' })).toBeAttached();
      await expect(dialog.getByText(myth.impacto, { exact: true })).toBeAttached();
      if (myth.figura === 'trauco') {
        const body = dialog.locator('.ficha-body');
        const origin = dialog.getByText(longOrigin, { exact: true });
        await expect(body).toHaveCSS('overflow-y', 'auto');
        expect(await body.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
        await origin.scrollIntoViewIfNeeded();
        await body.evaluate((node) => { node.scrollTop = node.scrollHeight; });
        await expect(dialog.getByText(myth.impacto, { exact: true })).toBeInViewport();
        expect(await origin.evaluate((node) => getComputedStyle(node).overflowWrap)).toBe('anywhere');
      }
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
    }

    const fullRequest = [...requests].reverse().find((request) => request.figures.length === 3);
    if (!fullRequest) throw new Error('The isolated fixture did not serve all three myths');
    published = [];
    // Revalidation is stale-while-revalidate: only the observable replacement is decisive.
    await waitForState(page, url, []);
    const removal = requests.find((request) => request.time > fullRequest.time && request.figures.length === 0);
    expect(removal, 'withdrawal must reach the isolated fixture').toBeDefined();
    expect((removal?.time ?? 0) - fullRequest.time).toBeGreaterThanOrEqual(60_000);
  } finally {
    try {
      if (child) await stop(child);
    } finally {
      try {
        if (reservation) await close(reservation);
      } finally {
        try {
          if (fixture) await close(fixture);
        } finally {
          await rm(scratch, { recursive: true, force: true });
        }
      }
    }
  }
});
