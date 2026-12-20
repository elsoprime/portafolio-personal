import type { z } from 'zod';
import { env } from './env';
import {
  ExperienceSchema,
  PhotoSchema,
  PostSchema,
  ProfileSchema,
  ProjectSchema,
  SkillSchema,
  listOf,
  singleOf,
} from './strapi-schemas';
import type { Experience, Photo, Post, Profile, Project, Skill } from '@/types/content';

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

export async function getProjects(): Promise<Project[]> {
  const payload = await fetchFromStrapi(
    '/api/projects?sort=order:asc&populate[0]=thumbnail&populate[1]=preview',
    listOf(ProjectSchema),
  );
  return payload?.data ?? [];
}

export async function getPosts(): Promise<Post[]> {
  const payload = await fetchFromStrapi('/api/posts?sort=publishedAt:desc', listOf(PostSchema));
  return payload?.data ?? [];
}

export async function getProfile(): Promise<Profile | null> {
  const payload = await fetchFromStrapi('/api/profile?populate=portrait', singleOf(ProfileSchema));
  const profile = payload?.data ?? null;
  if (!profile && process.env.NODE_ENV === 'production') {
    throw new Error('The profile is not published in Strapi');
  }
  return profile;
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
