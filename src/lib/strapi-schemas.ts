import { z } from 'zod';
import { env } from './env';

// Strapi 5 returns flat rows inside `{ data, meta }`. Empty optional fields arrive as `null`.
// Each row schema transforms the raw row into the domain shape (see src/types/content.ts).

const FormatSchema = z.object({ url: z.string() });

const MediaSchema = z.object({
  url: z.string(),
  width: z.number().nullish(),
  height: z.number().nullish(),
  formats: z
    .object({
      large: FormatSchema.optional(),
      medium: FormatSchema.optional(),
      small: FormatSchema.optional(),
      thumbnail: FormatSchema.optional(),
    })
    .nullish(),
});

type Media = z.output<typeof MediaSchema>;
type FormatName = 'large' | 'medium' | 'small' | 'thumbnail';

const THUMBNAIL_FORMATS = ['medium', 'small', 'thumbnail', 'large'] as const satisfies readonly FormatName[];
const ORIGINAL_ONLY = [] as const satisfies readonly FormatName[];

/** The CMS knob, or its default when empty, kept inside [min, max]. */
function knob(value: number | null | undefined, fallback: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value ?? fallback));
}

function resolveUrl(path: string): string {
  return path.startsWith('http') ? path : `${env.STRAPI_URL}${path}`;
}

/** First available format in `order`, else the original file; relative paths resolve against STRAPI_URL. */
function mediaUrl(media: Media | null | undefined, order: readonly FormatName[]): string | undefined {
  if (!media) return undefined;
  for (const name of order) {
    const url = media.formats?.[name]?.url;
    if (url) return resolveUrl(url);
  }
  return resolveUrl(media.url);
}

function aspect(media: Media | null | undefined): number | undefined {
  const { width, height } = media ?? {};
  return width && height && width > 0 && height > 0 ? width / height : undefined;
}

const StringList = z
  .array(z.string())
  .nullish()
  .transform((value) => value ?? []);

export const MitoSchema = z.object({
  id: z.number(),
  documentId: z.string(),
  figura: z.enum(['trauco', 'pincoya', 'camahueto']),
  nombre: z.string(),
  origen: z.string(),
  impacto: z.string(),
  publishedAt: z.string(),
});

export const ProjectSchema = z
  .object({
    id: z.number(),
    title: z.string(),
    slug: z.string(),
    excerpt: z.string(),
    description: z.string().nullish(),
    tech: StringList,
    category: z.string(),
    tags: StringList,
    github: z.string().nullish(),
    live: z.string().nullish(),
    featured: z.boolean().nullish(),
    order: z.number().nullish(),
    artifact: z.enum(['libro', 'diario', 'botella']).nullish(),
    objectName: z.string().nullish(),
    thumbnail: MediaSchema.nullish(),
    preview: MediaSchema.nullish(),
  })
  .transform((row) => ({
    id: row.id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    description: row.description || undefined,
    tech: row.tech,
    category: row.category,
    tags: row.tags,
    github: row.github || undefined,
    live: row.live || undefined,
    featured: row.featured ?? false,
    order: row.order ?? 0,
    artifact: row.artifact ?? null,
    objectName: row.objectName || undefined,
    thumbnailUrl: mediaUrl(row.thumbnail, THUMBNAIL_FORMATS),
    previewUrl: mediaUrl(row.preview, ORIGINAL_ONLY),
  }));

const ProfileSkillSchema = z.object({ name: z.string(), level: z.string(), group: z.string() });

const ProfileEducationSchema = z
  .object({
    title: z.string().default(''),
    institution: z.string().default(''),
    period: z.string().default(''),
    highlight: z.string().default(''),
  })
  .transform((education) => (education.title ? education : undefined));

/** An optional plain-text field of the CMS: trimmed, and empty or absent (an older CMS schema does not send it) means no text. */
const OptionalText = z
  .string()
  .nullish()
  .transform((value) => value?.trim() || undefined);

export const ProfileSchema = z
  .object({
    displayName: z.string(),
    headline: z.string(),
    availability: z.string().nullish(),
    heroCommand: z.string().nullish(),
    heroDescription: z.string(),
    contactEmail: z.string().nullish(),
    githubUrl: z.string().nullish(),
    linkedinUrl: z.string().nullish(),
    solve: StringList,
    skills: z
      .array(ProfileSkillSchema)
      .nullish()
      .transform((value) => value ?? []),
    education: ProfileEducationSchema.nullish().transform((value) => value ?? undefined),
    about: z.string().nullish(),
    hobbies: StringList,
    portraitOpacity: z.number().nullish(),
    portraitBlur: z.number().nullish(),
    portraitScale: z.number().nullish(),
    portraitX: z.number().nullish(),
    portraitY: z.number().nullish(),
    maskStop: z.number().nullish(),
    portrait: MediaSchema.nullish(),
    // T5b (D1): the optional second photo; the old CMS schema simply does not send it.
    portraitAlternate: MediaSchema.nullish(),
    // mensaje-bosque (S4): the optional message over «Chiloé adentro»; plain text, so it comes without populate.
    forestTitle: OptionalText,
    forestMessage: OptionalText,
  })
  .transform((row) => ({
    displayName: row.displayName,
    headline: row.headline,
    availability: row.availability || undefined,
    heroCommand: row.heroCommand || 'cat profile.md',
    heroDescription: row.heroDescription,
    contactEmail: row.contactEmail || undefined,
    githubUrl: row.githubUrl || undefined,
    linkedinUrl: row.linkedinUrl || undefined,
    solve: row.solve,
    skills: row.skills,
    education: row.education,
    about: row.about || undefined,
    hobbies: row.hobbies,
    // The original (896 px wide today): the medium format (562 px) is blurry at DPR 2 in a 430 px column (T2).
    portraitUrl: mediaUrl(row.portrait, ORIGINAL_ONLY),
    portraitAlternateUrl: mediaUrl(row.portraitAlternate, ORIGINAL_ONLY),
    // width / height of the main photo: the box both photos are cover-fitted into, so swapping them moves nothing (T5b).
    portraitAspect: aspect(row.portrait),
    // D-T2: opacity, halo blur (px), scale, offset (px) and where the fade starts (%), clamped so a typo in the CMS cannot hide or break the portrait.
    portraitOpacity: knob(row.portraitOpacity, 0.92, 0, 1),
    portraitBlur: knob(row.portraitBlur, 10, 0, 80),
    portraitScale: knob(row.portraitScale, 1, 0.5, 1.5),
    portraitX: knob(row.portraitX, 0, -120, 120),
    portraitY: knob(row.portraitY, 0, -120, 120),
    maskStop: knob(row.maskStop, 72, 40, 95),
    forestTitle: row.forestTitle,
    forestMessage: row.forestMessage,
  }));

export const PhotoSchema = z
  .object({
    id: z.number(),
    title: z.string(),
    place: z.string().nullish(),
    alt: z.string(),
    order: z.number().nullish(),
    image: MediaSchema,
  })
  .transform((row) => ({
    id: row.id,
    title: row.title,
    place: row.place || undefined,
    alt: row.alt,
    order: row.order ?? 0,
    imageUrl: resolveUrl(row.image.url),
  }));

export const ExperienceSchema = z
  .object({
    id: z.number(),
    company: z.string(),
    role: z.string(),
    startDate: z.iso.date(),
    endDate: z.iso.date().nullish(),
    description: z.string().nullish(),
    tech: StringList,
    logo: MediaSchema.nullish(),
  })
  .transform((row) => ({
    id: row.id,
    company: row.company,
    role: row.role,
    startDate: row.startDate,
    endDate: row.endDate ?? undefined,
    description: row.description || undefined,
    tech: row.tech,
    logoUrl: mediaUrl(row.logo, THUMBNAIL_FORMATS),
  }));

export const SkillSchema = z
  .object({
    id: z.number(),
    name: z.string(),
    icon: z.string().nullish(),
    category: z.enum(['frontend', 'backend', 'devops', 'tools']),
    level: z.enum(['beginner', 'intermediate', 'expert']),
  })
  .transform((row) => ({
    id: row.id,
    name: row.name,
    icon: row.icon || undefined,
    category: row.category,
    level: row.level,
  }));

export function listOf<S extends z.ZodType>(row: S) {
  return z.object({ data: z.array(row) });
}

export function singleOf<S extends z.ZodType>(row: S) {
  return z.object({ data: row.nullable() });
}

const PaginationSchema = z.object({
  page: z.number(),
  pageSize: z.number(),
  pageCount: z.number(),
  total: z.number(),
});

/** Collection envelope with the pagination meta Strapi reports (collections are capped at 25 rows per page by default). */
export function pagedList<S extends z.ZodType>(row: S) {
  return z.object({ data: z.array(row), meta: z.object({ pagination: PaginationSchema }).nullish() });
}
