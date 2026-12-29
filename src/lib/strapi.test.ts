import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from './env';
import {
  getExperiences,
  getMyths,
  getPhotos,
  getProfile,
  getProjects,
  getSkills,
} from './strapi';
import experiencesFixture from './__fixtures__/experiences.json';
import mediaFixture from './__fixtures__/media.json';
import photosFixture from './__fixtures__/photos.json';
import profileFixture from './__fixtures__/profile.json';
import projectsFixture from './__fixtures__/projects.json';
import skillsFixture from './__fixtures__/skills.json';

function respondWith(body: unknown): void {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))));
}

/** Answers each call with the body registered for the requested `pagination[page]` (1 by default). */
function respondByPage(bodies: Record<number, unknown>): void {
  vi.stubGlobal('fetch', vi.fn((input: string | URL | Request) => {
    const url = new URL(input.toString(), 'http://localhost');
    const page = Number(url.searchParams.get('pagination[page]') ?? '1');
    const body = bodies[page];
    if (body === undefined) return Promise.resolve(new Response('page not stubbed', { status: 500 }));
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
  }));
}

/** Explicit test rows (S4): never used as real or seed assignments. */
const testRow = (id: number): Record<string, unknown> => ({
  id,
  documentId: `doc-${id}`,
  title: `Proyecto ${id}`,
  slug: `proyecto-${id}`,
  excerpt: 'Resumen de prueba.',
  description: null,
  tech: [],
  category: 'website',
  tags: [],
  github: null,
  live: null,
  featured: false,
  order: id,
  artifact: null,
  objectName: null,
  createdAt: '2026-12-20T03:58:14.269Z',
  updatedAt: '2026-12-20T03:58:14.269Z',
  publishedAt: '2026-12-20T03:58:14.269Z',
  thumbnail: null,
  preview: null,
});

const page = (rows: Array<Record<string, unknown>>, page: number, pageSize: number, pageCount: number): unknown => ({
  data: rows,
  meta: { pagination: { page, pageSize, pageCount, total: pageCount * pageSize - (pageCount - page) * pageSize } },
});

function respondWithStatus(status: number): void {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('down', { status }))));
}

function asProduction(): void {
  vi.stubEnv('NODE_ENV', 'production');
}

function asDevelopment(): void {
  vi.stubEnv('NODE_ENV', 'development');
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('getMyths', () => {
  const mito = { id: 1, documentId: 'doc', figura: 'trauco', nombre: 'Trauco', origen: 'Origen', impacto: 'Impacto', publishedAt: '2026-12-26T00:00:00.000Z' };

  it('reads published myths and retains the 60-second revalidation', async () => {
    asProduction();
    respondWith({ data: [mito], meta: {} });
    await expect(getMyths()).resolves.toEqual([mito]);
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(`${env.STRAPI_URL}/api/mitos`, expect.objectContaining({ next: { revalidate: 60 } }));
  });

  it('returns an empty collection without treating it as an error', async () => {
    asProduction();
    respondWith({ data: [], meta: {} });
    await expect(getMyths()).resolves.toEqual([]);
  });

  it('throws on errors in production and returns empty in development', async () => {
    respondWithStatus(500);
    asProduction();
    await expect(getMyths()).rejects.toThrow('Strapi responded 500 for /api/mitos');
    asDevelopment();
    await expect(getMyths()).resolves.toEqual([]);
    expect(console.warn).toHaveBeenCalled();
  });
});

describe('getProjects', () => {
  it('normalizes the real Strapi payload, including artifact', async () => {
    asProduction();
    respondWith(projectsFixture);
    const projects = await getProjects();
    expect(projects.map((p) => [p.slug, p.artifact, p.objectName])).toEqual([
      ['prototipo-saas-multi-tenant', 'libro', 'Libro de registros'],
      ['selgesur-sitio-web-empresarial', 'diario', 'El diario'],
      ['este-portafolio', 'botella', 'Muelle en una botella'],
    ]);
    expect(projects[0]).toMatchObject({
      id: 1,
      title: 'Prototipo SaaS multi-tenant',
      category: 'internal_system',
      tech: ['Next.js', 'TypeScript', 'Node.js', 'MongoDB'],
      featured: true,
      github: 'https://github.com/elsoprime/FRONTEND-STACK-NEXT-TAILWIND',
      live: undefined,
      thumbnailUrl: undefined,
      previewUrl: undefined,
    });
  });

  it('resolves relative media against STRAPI_URL, preferring medium for the thumbnail', async () => {
    asProduction();
    const [row] = projectsFixture.data;
    respondWith({ data: [{ ...row, thumbnail: mediaFixture, preview: mediaFixture }] });
    const [project] = await getProjects();
    expect(project?.thumbnailUrl).toBe(`${env.STRAPI_URL}/uploads/medium_captura_a1.png`);
    expect(project?.previewUrl).toBe(`${env.STRAPI_URL}/uploads/captura_a1.png`);
  });

  it('keeps an absolute media URL as is and maps an empty artifact to null', async () => {
    asProduction();
    const [row] = projectsFixture.data;
    respondWith({
      data: [{ ...row, artifact: null, thumbnail: { url: 'https://cdn.example.com/a.png', formats: null } }],
    });
    const [project] = await getProjects();
    expect(project?.thumbnailUrl).toBe('https://cdn.example.com/a.png');
    expect(project?.artifact).toBeNull();
  });

  it('fetches every page the CMS reports, so the catalog is never truncated by the 25-row default', async () => {
    asProduction();
    const first = page(Array.from({ length: 25 }, (_, i) => testRow(i + 1)), 1, 25, 2);
    const second = page(Array.from({ length: 5 }, (_, i) => testRow(26 + i)), 2, 25, 2);
    respondByPage({ 1: first, 2: second });
    const projects = await getProjects();
    expect(projects).toHaveLength(30);
    expect(projects[0]?.slug).toBe('proyecto-1');
    expect(projects[29]?.slug).toBe('proyecto-30');
    const fetchMock = vi.mocked(fetch);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('sort[0]=order:asc&sort[1]=id:asc');
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('pagination[page]=2');
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('pagination[pageSize]=25');
  });

  it('stops after one request when the CMS reports a single page, like the existing payload', async () => {
    asProduction();
    respondWith(projectsFixture);
    await getProjects();
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });

  it('stops after one request when the envelope carries no pagination meta', async () => {
    asProduction();
    respondWith({ data: projectsFixture.data });
    const projects = await getProjects();
    expect(projects).toHaveLength(3);
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });

  it('throws in production when a later page fails, keeping the build honest', async () => {
    asProduction();
    const first = page(Array.from({ length: 25 }, (_, i) => testRow(i + 1)), 1, 25, 2);
    respondByPage({ 1: first, 2: undefined });
    await expect(getProjects()).rejects.toThrow('Strapi responded 500 for /api/projects');
  });

  it('falls back to an empty list in development when a later page fails', async () => {
    asDevelopment();
    const first = page(Array.from({ length: 25 }, (_, i) => testRow(i + 1)), 1, 25, 2);
    respondByPage({ 1: first, 2: undefined });
    await expect(getProjects()).resolves.toEqual([]);
    expect(console.warn).toHaveBeenCalled();
  });

  it('ignores retired shelf fields without changing the project', async () => {
    asProduction();
    const [row] = projectsFixture.data;
    respondWith({ data: [{ ...row, carving: 'caleuche', onShelf: 'legacy' }] });
    const [project] = await getProjects();
    expect(project?.slug).toBe('prototipo-saas-multi-tenant');
    expect(project).not.toHaveProperty('carving');
    expect(project).not.toHaveProperty('onShelf');
  });

  it('throws in production on a schema mismatch, naming the path and the field but not the data', async () => {
    asProduction();
    const [row] = projectsFixture.data;
    respondWith({ data: [{ ...row, artifact: 'lampara-secreta' }] });
    const failure = getProjects();
    await expect(failure).rejects.toThrow('Strapi returned an unexpected payload for /api/projects');
    await expect(failure).rejects.toThrow('data.0.artifact');
    await expect(failure).rejects.not.toThrow('lampara-secreta');
  });

  it('throws in production when the envelope is wrong', async () => {
    asProduction();
    respondWith({ items: [] });
    await expect(getProjects()).rejects.toThrow('Strapi returned an unexpected payload for /api/projects');
  });

  it('falls back to an empty list in development on a schema mismatch', async () => {
    asDevelopment();
    respondWith({ items: [] });
    await expect(getProjects()).resolves.toEqual([]);
    expect(console.warn).toHaveBeenCalled();
  });

  it('throws in production when Strapi responds with an error status', async () => {
    asProduction();
    respondWithStatus(503);
    await expect(getProjects()).rejects.toThrow('Strapi responded 503 for /api/projects');
  });

  it('throws in production on a body that is not JSON, without echoing it', async () => {
    asProduction();
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('secret-body', { status: 200 }))));
    const failure = getProjects();
    await expect(failure).rejects.toThrow('Strapi returned invalid JSON for /api/projects');
    await expect(failure).rejects.not.toThrow('secret-body');
  });

  it('throws in production on a network error and falls back in development', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('connect ECONNREFUSED'))));
    asProduction();
    await expect(getProjects()).rejects.toThrow('connect ECONNREFUSED');
    vi.unstubAllEnvs();
    asDevelopment();
    await expect(getProjects()).resolves.toEqual([]);
  });

  it('sends the bearer token only when configured', async () => {
    asProduction();
    respondWith(projectsFixture);
    await getProjects();
    const fetchMock = vi.mocked(fetch);
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.headers).toEqual(env.STRAPI_TOKEN ? { Authorization: `Bearer ${env.STRAPI_TOKEN}` } : {});
    expect(init).toMatchObject({ next: { revalidate: 60 } });
  });
});

describe('getProfile', () => {
  it('normalizes the real Strapi payload with defaults for empty fields', async () => {
    asProduction();
    respondWith(profileFixture);
    const profile = await getProfile();
    expect(profile).toMatchObject({
      displayName: 'Esteban Leonardo',
      headline: 'Desarrollador Full Stack',
      heroCommand: 'cat profile.md',
      availability: undefined,
      githubUrl: 'https://github.com/elsoprime',
      hobbies: ['fotografía', 'videojuegos', 'deporte'],
      solve: [],
      skills: [],
      education: undefined,
      contactEmail: undefined,
      portraitUrl: undefined,
      portraitAlternateUrl: undefined,
      portraitAspect: undefined,
      portraitOpacity: 0.92,
      maskStop: 72,
    });
    expect(profile?.about).toContain('desarrollador full stack en Ancud');
  });

  it('resolves the portrait against STRAPI_URL, using the original file (sharp at DPR 2, T2)', async () => {
    asProduction();
    respondWith({ data: { ...profileFixture.data, portrait: mediaFixture } });
    const profile = await getProfile();
    expect(profile?.portraitUrl).toBe(`${env.STRAPI_URL}/uploads/captura_a1.png`);
  });

  it('asks for every first-level media so it answers on the old and the new CMS schema (T5b)', async () => {
    asProduction();
    respondWith(profileFixture);
    await getProfile();
    expect(String(vi.mocked(fetch).mock.calls[0]?.[0])).toMatch(/\/api\/profile\?populate=\*$/);
  });

  it('resolves the alternate portrait against STRAPI_URL, using the original file (T5b, D1)', async () => {
    asProduction();
    respondWith({ data: { ...profileFixture.data, portrait: mediaFixture, portraitAlternate: { ...mediaFixture, url: '/uploads/retrato_b.png' } } });
    const profile = await getProfile();
    expect(profile?.portraitAlternateUrl).toBe(`${env.STRAPI_URL}/uploads/retrato_b.png`);
    expect(profile?.portraitUrl).toBe(`${env.STRAPI_URL}/uploads/captura_a1.png`);
  });

  it('parses skills and education stored as JSON', async () => {
    asProduction();
    respondWith({
      data: {
        ...profileFixture.data,
        skills: [{ name: 'Next.js', level: 'avanzado', group: 'Core Stack' }],
        education: { title: 'Ingeniería', institution: 'Universidad' },
      },
    });
    const profile = await getProfile();
    expect(profile?.skills).toEqual([{ name: 'Next.js', level: 'avanzado', group: 'Core Stack' }]);
    expect(profile?.education).toEqual({ title: 'Ingeniería', institution: 'Universidad', period: '', highlight: '' });
  });

  it('throws in production on a schema mismatch, naming the path', async () => {
    asProduction();
    respondWith({ data: { ...profileFixture.data, displayName: 42 } });
    await expect(getProfile()).rejects.toThrow('Strapi returned an unexpected payload for /api/profile');
    await expect(getProfile()).rejects.toThrow('data.displayName');
  });

  it('throws in production when the payload is not an object', async () => {
    asProduction();
    respondWith('not an object');
    await expect(getProfile()).rejects.toThrow('Strapi returned an unexpected payload for /api/profile');
  });

  it('throws in production when the profile is missing, returns null in development', async () => {
    respondWith({ data: null });
    asProduction();
    await expect(getProfile()).rejects.toThrow('The profile is not published in Strapi');
    vi.unstubAllEnvs();
    asDevelopment();
    await expect(getProfile()).resolves.toBeNull();
  });

  it('falls back to null in development on a schema mismatch', async () => {
    asDevelopment();
    respondWith({ data: { displayName: 42 } });
    await expect(getProfile()).resolves.toBeNull();
  });

  it('throws in production on a non-2xx status', async () => {
    asProduction();
    respondWithStatus(404);
    await expect(getProfile()).rejects.toThrow('Strapi responded 404 for /api/profile');
  });
});

describe('getPhotos', () => {
  it('normalizes a valid payload and resolves the image URL', async () => {
    asProduction();
    respondWith(photosFixture);
    await expect(getPhotos()).resolves.toEqual([
      {
        id: 1,
        title: 'Amanecer en el muelle',
        place: 'Dalcahue',
        alt: 'Muelle de madera con bruma al amanecer',
        order: 0,
        imageUrl: `${env.STRAPI_URL}/uploads/muelle_b2.jpg`,
      },
    ]);
  });

  it('returns an empty list for the real empty payload', async () => {
    asProduction();
    respondWith({ data: [], meta: { pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 } } });
    await expect(getPhotos()).resolves.toEqual([]);
  });

  it('throws in production when a photo has no image', async () => {
    asProduction();
    const [row] = photosFixture.data;
    respondWith({ data: [{ ...row, image: null }] });
    await expect(getPhotos()).rejects.toThrow('Strapi returned an unexpected payload for /api/photos');
    await expect(getPhotos()).rejects.toThrow('data.0.image');
  });

  it('falls back to an empty list in development', async () => {
    asDevelopment();
    respondWith({ items: [] });
    await expect(getPhotos()).resolves.toEqual([]);
  });

  it('throws in production on a non-2xx status', async () => {
    asProduction();
    respondWithStatus(500);
    await expect(getPhotos()).rejects.toThrow('Strapi responded 500 for /api/photos');
  });
});

describe('getExperiences', () => {
  it('normalizes a valid payload and resolves the logo URL', async () => {
    asProduction();
    const [row] = experiencesFixture.data;
    respondWith({ data: [{ ...row, endDate: '2025-01-31', logo: mediaFixture }] });
    await expect(getExperiences()).resolves.toEqual([
      {
        id: 1,
        company: 'Empresa Ejemplo',
        role: 'Desarrollador Full Stack',
        startDate: '2024-03-01',
        endDate: '2025-01-31',
        description: 'Trabajo de ejemplo para el fixture.',
        tech: ['Next.js', 'Node.js'],
        logoUrl: `${env.STRAPI_URL}/uploads/medium_captura_a1.png`,
      },
    ]);
  });

  it('keeps an ongoing role without end date or logo', async () => {
    asProduction();
    respondWith(experiencesFixture);
    const [experience] = await getExperiences();
    expect(experience).toMatchObject({ endDate: undefined, logoUrl: undefined });
  });

  it('throws in production on an invalid date, naming the path', async () => {
    asProduction();
    const [row] = experiencesFixture.data;
    respondWith({ data: [{ ...row, startDate: 'marzo 2024' }] });
    await expect(getExperiences()).rejects.toThrow('Strapi returned an unexpected payload for /api/experiences');
    await expect(getExperiences()).rejects.toThrow('data.0.startDate');
  });

  it('falls back to an empty list in development', async () => {
    asDevelopment();
    respondWith({ items: [] });
    await expect(getExperiences()).resolves.toEqual([]);
  });

  it('throws in production on a non-2xx status', async () => {
    asProduction();
    respondWithStatus(502);
    await expect(getExperiences()).rejects.toThrow('Strapi responded 502 for /api/experiences');
  });
});

describe('getSkills', () => {
  it('normalizes a valid payload', async () => {
    asProduction();
    respondWith(skillsFixture);
    await expect(getSkills()).resolves.toEqual([
      { id: 1, name: 'TypeScript', icon: undefined, category: 'frontend', level: 'intermediate' },
    ]);
  });

  it('throws in production on an unknown level, naming the path', async () => {
    asProduction();
    const [row] = skillsFixture.data;
    respondWith({ data: [{ ...row, level: 'guru' }] });
    await expect(getSkills()).rejects.toThrow('Strapi returned an unexpected payload for /api/skills');
    await expect(getSkills()).rejects.toThrow('data.0.level');
  });

  it('falls back to an empty list in development', async () => {
    asDevelopment();
    respondWith({ items: [] });
    await expect(getSkills()).resolves.toEqual([]);
  });

  it('throws in production on a non-2xx status', async () => {
    asProduction();
    respondWithStatus(503);
    await expect(getSkills()).rejects.toThrow('Strapi responded 503 for /api/skills');
  });
});
