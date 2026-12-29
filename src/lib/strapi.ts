import type { z } from 'zod';
import { env } from './env';
import {
  ExperienceSchema,
  MitoSchema,
  PhotoSchema,
  ProfileSchema,
  ProjectSchema,
  SkillSchema,
  listOf,
  pagedList,
  singleOf,
} from './strapi-schemas';
import type { Experience, Mito, Photo, Profile, Project, Skill } from '@/types/content';

function getHeaders(): HeadersInit {
  return {
    ...(env.STRAPI_TOKEN ? { Authorization: `Bearer ${env.STRAPI_TOKEN}` } : {}),
  };
}

/**
 * Fetches a Strapi endpoint and parses it with `schema`.
 * Production: a network error, non-2xx status or schema mismatch throws, so the build fails
 * instead of publishing placeholder content, and ISR keeps serving the last good page.
 * Messages name the path (and the schema issue paths), never the payload.
 * Development: the failure is logged and null is returned so the site works without Strapi.
 */
async function fetchFromStrapi<S extends z.ZodType>(path: string, schema: S): Promise<z.output<S> | null> {
  try {
    const response = await fetch(`${env.STRAPI_URL}${path}`, {
      headers: getHeaders(),
      next: { revalidate: 60 },
    });
    if (!response.ok) {
      throw new Error(`Strapi responded ${response.status} for ${path}`);
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error(`Strapi returned invalid JSON for ${path}`);
    }
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      const issuePaths = parsed.error.issues.map((issue) => issue.path.join('.') || '(root)').join(', ');
      throw new Error(`Strapi returned an unexpected payload for ${path} (${issuePaths})`);
    }
    return parsed.data;
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      throw error;
    }
    console.warn(`[strapi] Could not load ${path}:`, error);
    return null;
  }
}

/**
 * Every published project, so the catalog (`/proyectos`) and the console never miss rows beyond Strapi's
 * default 25-row page: it walks the pages the CMS reports (`meta.pagination.pageCount`) with a stable
 * tie-break (`order`, then `id`). Production: like any other fetch, a failed page throws; development:
 * it falls back to an empty list instead of serving a partial catalog.
 */
export async function getProjects(): Promise<Project[]> {
  const base = '/api/projects?sort[0]=order:asc&sort[1]=id:asc&populate[0]=thumbnail&populate[1]=preview';
  const first = await fetchFromStrapi(base, pagedList(ProjectSchema));
  if (!first) return [];
  const projects = [...first.data];
  const pageCount = first.meta?.pagination?.pageCount ?? 1;
  const pageSize = first.meta?.pagination?.pageSize;
  for (let page = 2; page <= pageCount; page += 1) {
    const pagination = pageSize === undefined ? `pagination[page]=${page}` : `pagination[page]=${page}&pagination[pageSize]=${pageSize}`;
    const next = await fetchFromStrapi(`${base}&${pagination}`, pagedList(ProjectSchema));
    if (!next) return [];
    projects.push(...next.data);
  }
  return projects;
}

export async function getProfile(): Promise<Profile | null> {
  // `populate=*` and not `populate[1]=portraitAlternate`: the profile has only first-level media (portrait, portraitAlternate) and no relations, so it answers
  // the same on the old CMS schema (which answers 400 to an unknown populate key) and on the new one, and the frontend does not wait for the CMS deploy (T5b).
  const payload = await fetchFromStrapi('/api/profile?populate=*', singleOf(ProfileSchema));
  const profile = payload?.data ?? null;
  if (!profile && process.env.NODE_ENV === 'production') {
    throw new Error('The profile is not published in Strapi');
  }
  return profile;
}

export async function getMyths(): Promise<Mito[]> {
  const payload = await fetchFromStrapi('/api/mitos', listOf(MitoSchema));
  return payload?.data ?? [];
}

export async function getPhotos(): Promise<Photo[]> {
  const payload = await fetchFromStrapi('/api/photos?sort=order:asc&populate=image', listOf(PhotoSchema));
  return payload?.data ?? [];
}

export async function getExperiences(): Promise<Experience[]> {
  const payload = await fetchFromStrapi(
    '/api/experiences?sort=startDate:desc&populate=logo',
    listOf(ExperienceSchema),
  );
  return payload?.data ?? [];
}

export async function getSkills(): Promise<Skill[]> {
  const payload = await fetchFromStrapi('/api/skills?sort=order:asc', listOf(SkillSchema));
  return payload?.data ?? [];
}
