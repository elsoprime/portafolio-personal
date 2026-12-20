import { afterEach, describe, expect, it, vi } from 'vitest';
import { getProfile, getProjects } from './strapi';

function respondWith(body: unknown): void {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('getProjects', () => {
  it('normalizes a valid list payload', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    respondWith({ data: [{ id: 7, title: 'Selgesur', tech: ['Astro'], featured: true }] });
    const projects = await getProjects();
    expect(projects).toHaveLength(1);
    expect(projects[0]).toMatchObject({ id: 7, title: 'Selgesur', tech: ['Astro'], featured: true });
  });

  it('throws in production when the payload has an unexpected shape', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    respondWith({ items: [] });
    await expect(getProjects()).rejects.toThrow('Strapi returned an unexpected payload for /api/projects');
  });

  it('falls back to an empty list in development when the payload has an unexpected shape', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    respondWith({ items: [] });
    await expect(getProjects()).resolves.toEqual([]);
  });

  it('throws in production when Strapi responds with an error status', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('down', { status: 503 }))));
    await expect(getProjects()).rejects.toThrow('Strapi responded 503');
  });
});

describe('getProfile', () => {
  it('throws in production when the payload has an unexpected shape', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    respondWith('not an object');
    await expect(getProfile()).rejects.toThrow('Strapi returned an unexpected payload for /api/profile');
  });
});
