import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from './env';
import {
  getExperiences,
  getPhotos,
  getPosts,
  getProfile,
  getProjects,
  getSkills,
} from './strapi';
import experiencesFixture from './__fixtures__/experiences.json';
import mediaFixture from './__fixtures__/media.json';
import photosFixture from './__fixtures__/photos.json';
import postsFixture from './__fixtures__/posts.json';
import profileFixture from './__fixtures__/profile.json';
import projectsFixture from './__fixtures__/projects.json';
import skillsFixture from './__fixtures__/skills.json';

function respondWith(body: unknown): void {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))));
}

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
      githubUrl: 'https://github.com/elsoprime',
      hobbies: ['fotografía', 'videojuegos', 'deporte'],
      solve: [],
      skills: [],
      education: undefined,
      contactEmail: undefined,
      portraitUrl: undefined,
      portraitOpacity: 0.92,
      maskStop: 72,
    });
    expect(profile?.about).toContain('desarrollador full stack en Ancud');
  });

  it('resolves the portrait against STRAPI_URL, preferring medium', async () => {
    asProduction();
    respondWith({ data: { ...profileFixture.data, portrait: mediaFixture } });
    const profile = await getProfile();
    expect(profile?.portraitUrl).toBe(`${env.STRAPI_URL}/uploads/medium_captura_a1.png`);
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

describe('getPosts', () => {
  it('normalizes a valid payload', async () => {
    asProduction();
    respondWith(postsFixture);
    await expect(getPosts()).resolves.toEqual([
      { id: 1, title: 'Nota de ejemplo', excerpt: 'Resumen del fixture.', tags: ['nextjs'], readTime: 4 },
    ]);
  });

  it('throws in production on a schema mismatch and falls back in development', async () => {
    respondWith({ items: [] });
    asProduction();
    await expect(getPosts()).rejects.toThrow('Strapi returned an unexpected payload for /api/posts');
    vi.unstubAllEnvs();
    asDevelopment();
    await expect(getPosts()).resolves.toEqual([]);
  });
});
