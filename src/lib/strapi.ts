const STRAPI_URL = process.env.STRAPI_URL ?? 'http://localhost:1337';
const STRAPI_TOKEN = process.env.STRAPI_TOKEN;

type StrapiListResponse<T> = {
  data: T[];
  meta?: Record<string, unknown>;
};

type StrapiSingleResponse<T> = {
  data: T | null;
  meta?: Record<string, unknown>;
};

type StrapiProjectAttributes = {
  title?: string;
  excerpt?: string;
  tech?: unknown;
  category?: string;
  tags?: unknown;
  thumbnail?: {
    url?: string;
    formats?: {
      large?: { url?: string };
      medium?: { url?: string };
      small?: { url?: string };
      thumbnail?: { url?: string };
    };
  };
  github?: string | null;
  live?: string | null;
  featured?: boolean;
};

type StrapiProjectRow = {
  id?: number;
  attributes?: StrapiProjectAttributes;
} & StrapiProjectAttributes;

type StrapiPostAttributes = {
  title?: string;
  excerpt?: string;
  tags?: unknown;
  readTime?: number;
};

type StrapiPostRow = {
  id?: number;
  attributes?: StrapiPostAttributes;
} & StrapiPostAttributes;

export type Project = {
  id: number;
  title: string;
  excerpt: string;
  tech: string[];
  category: string;
  tags: string[];
  thumbnailUrl?: string;
  github?: string;
  live?: string;
  featured?: boolean;
};

export type Post = {
  id: number;
  title: string;
  excerpt: string;
  tags: string[];
  readTime?: number;
};

export type ProfileSkill = {
  name: string;
  level: string;
  group: string;
};

export type ProfileEducation = {
  title: string;
  institution: string;
  period: string;
  highlight: string;
};

export type Profile = {
  displayName: string;
  headline: string;
  availability: string;
  heroCommand: string;
  heroDescription: string;
  contactEmail?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  solve: string[];
  skills: ProfileSkill[];
  education?: ProfileEducation;
  portraitUrl?: string;
  portraitOpacity: number;
  portraitBlur: number;
  portraitScale: number;
  portraitX: number;
  portraitY: number;
  maskStop: number;
};

type StrapiProfileAttributes = {
  displayName?: string;
  headline?: string;
  availability?: string;
  heroCommand?: string;
  heroDescription?: string;
  contactEmail?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  solve?: unknown;
  skills?: unknown;
  education?: unknown;
  portraitOpacity?: number;
  portraitBlur?: number;
  portraitScale?: number;
  portraitX?: number;
  portraitY?: number;
  maskStop?: number;
  portrait?: {
    url?: string;
    formats?: {
      medium?: { url?: string };
      small?: { url?: string };
      thumbnail?: { url?: string };
    };
  };
};

type StrapiProfileRow = {
  id?: number;
  attributes?: StrapiProfileAttributes;
} & StrapiProfileAttributes;

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) => String(item));
}

function getHeaders(): HeadersInit {
  return {
    ...(STRAPI_TOKEN ? { Authorization: `Bearer ${STRAPI_TOKEN}` } : {}),
  };
}

function normalizeProjects(payload: StrapiListResponse<StrapiProjectRow>): Project[] {
  const rows = payload?.data ?? [];
  return rows.map((row) => {
    const attributes = row.attributes ?? row;
    const thumbnailPath =
      attributes.thumbnail?.formats?.medium?.url ??
      attributes.thumbnail?.formats?.small?.url ??
      attributes.thumbnail?.formats?.thumbnail?.url ??
      attributes.thumbnail?.formats?.large?.url ??
      attributes.thumbnail?.url;

    const thumbnailUrl = thumbnailPath
      ? thumbnailPath.startsWith('http')
        ? thumbnailPath
        : `${STRAPI_URL}${thumbnailPath}`
      : undefined;

    return {
      id: Number(row.id ?? 0),
      title: String(attributes.title ?? 'Proyecto'),
      excerpt: String(attributes.excerpt ?? 'Sin descripción'),
      tech: toStringArray(attributes.tech),
      category: String(attributes.category ?? 'website'),
      tags: toStringArray(attributes.tags),
      thumbnailUrl,
      github: attributes.github ? String(attributes.github) : undefined,
      live: attributes.live ? String(attributes.live) : undefined,
      featured: Boolean(attributes.featured ?? false),
    };
  });
}

function normalizePosts(payload: StrapiListResponse<StrapiPostRow>): Post[] {
  const rows = payload?.data ?? [];
  return rows.map((row) => {
    const attributes = row.attributes ?? row;
    return {
      id: Number(row.id ?? 0),
      title: String(attributes.title ?? 'Post'),
      excerpt: String(attributes.excerpt ?? 'Sin resumen'),
      tags: toStringArray(attributes.tags),
      readTime: typeof attributes.readTime === 'number' ? attributes.readTime : undefined,
    };
  });
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function toSkills(value: unknown): ProfileSkill[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      if (typeof item !== "object" || item === null) return null;
      const cast = item as Record<string, unknown>;
      const name = typeof cast.name === "string" ? cast.name : null;
      const level = typeof cast.level === "string" ? cast.level : null;
      const group = typeof cast.group === "string" ? cast.group : null;
      if (!name || !level || !group) return null;
      return { name, level, group };
    })
    .filter((item): item is ProfileSkill => item !== null);
}

function toEducation(value: unknown): ProfileEducation | undefined {
  if (typeof value !== "object" || value === null) return undefined;

  const cast = value as Record<string, unknown>;
  const text = (field: unknown) => (typeof field === "string" ? field : "");
  const education = {
    title: text(cast.title),
    institution: text(cast.institution),
    period: text(cast.period),
    highlight: text(cast.highlight),
  };
  return education.title ? education : undefined;
}

function normalizeProfile(payload: StrapiSingleResponse<StrapiProfileRow>): Profile | null {
  const raw = payload?.data;
  if (!raw) return null;
  const attributes = raw.attributes ?? raw;

  const portraitPath =
    attributes.portrait?.formats?.medium?.url ??
    attributes.portrait?.formats?.small?.url ??
    attributes.portrait?.formats?.thumbnail?.url ??
    attributes.portrait?.url;

  const portraitUrl = portraitPath
    ? portraitPath.startsWith("http")
      ? portraitPath
      : `${STRAPI_URL}${portraitPath}`
    : undefined;

  return {
    displayName: attributes.displayName ?? "",
    headline: attributes.headline ?? "Desarrollador Full-Stack",
    availability: attributes.availability ?? "Disponible para nuevos retos",
    heroCommand: attributes.heroCommand ?? "cat profile.md",
    heroDescription:
      attributes.heroDescription ??
      "Diseño y construyo productos web con foco en experiencia, rendimiento y arquitectura mantenible.",
    contactEmail: attributes.contactEmail || undefined,
    githubUrl: attributes.githubUrl || undefined,
    linkedinUrl: attributes.linkedinUrl || undefined,
    solve: toStringArray(attributes.solve),
    skills: toSkills(attributes.skills),
    education: toEducation(attributes.education),
    portraitUrl,
    portraitOpacity: asNumber(attributes.portraitOpacity, 0.92),
    portraitBlur: asNumber(attributes.portraitBlur, 10),
    portraitScale: asNumber(attributes.portraitScale, 1),
    portraitX: asNumber(attributes.portraitX, 0),
    portraitY: asNumber(attributes.portraitY, 0),
    maskStop: asNumber(attributes.maskStop, 72),
  };
}

/**
 * Fetches a Strapi endpoint.
 * Production: a failure throws, so the build fails instead of publishing placeholder
 * content, and ISR keeps serving the last successfully generated page.
 * Development: the failure is logged and null is returned so the site works without Strapi.
 */
async function fetchFromStrapi(path: string): Promise<unknown> {
  try {
    const response = await fetch(`${STRAPI_URL}${path}`, {
      headers: getHeaders(),
      next: { revalidate: 60 },
    });
    if (!response.ok) {
      throw new Error(`Strapi responded ${response.status} for ${path}`);
    }
    // T5: replace with Zod schema
    const payload: unknown = await response.json();
    return payload;
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      throw error;
    }
    console.warn(`[strapi] Could not load ${path}:`, error);
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

// T5: replace the guards below with Zod schemas
function isListResponse<T>(value: unknown): value is StrapiListResponse<T> {
  return isRecord(value) && Array.isArray(value.data);
}

function isSingleResponse<T>(value: unknown): value is StrapiSingleResponse<T> {
  return isRecord(value) && 'data' in value;
}

// A payload with the wrong shape is a failure like any other: production throws (keeping the
// last good ISR page), development falls back. `null` means the fetch already failed in development.
function assertShape(payload: unknown, ok: boolean, path: string): void {
  if (payload !== null && !ok && process.env.NODE_ENV === 'production') {
    throw new Error(`Strapi returned an unexpected payload for ${path}`);
  }
}

export async function getProjects(): Promise<Project[]> {
  const path = '/api/projects?sort=order:asc&populate=thumbnail';
  const payload = await fetchFromStrapi(path);
  assertShape(payload, isListResponse<StrapiProjectRow>(payload), path);
  return isListResponse<StrapiProjectRow>(payload) ? normalizeProjects(payload) : [];
}

export async function getPosts(): Promise<Post[]> {
  const path = '/api/posts?sort=publishedAt:desc';
  const payload = await fetchFromStrapi(path);
  assertShape(payload, isListResponse<StrapiPostRow>(payload), path);
  return isListResponse<StrapiPostRow>(payload) ? normalizePosts(payload) : [];
}

export async function getProfile(): Promise<Profile | null> {
  const path = '/api/profile?populate=portrait';
  const payload = await fetchFromStrapi(path);
  assertShape(payload, isSingleResponse<StrapiProfileRow>(payload), path);
  const profile = isSingleResponse<StrapiProfileRow>(payload)
    ? normalizeProfile(payload)
    : null;
  if (!profile && process.env.NODE_ENV === 'production') {
    throw new Error('The profile is not published in Strapi');
  }
  return profile;
}
