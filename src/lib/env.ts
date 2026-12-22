import { z } from 'zod';

/** The site origin when none is configured: the local dev server (`next dev`, `next build` + `next start` on this machine, tests). */
const LOCAL_SITE_URL = 'http://localhost:3000';

const EnvSchema = z
  .object({
    STRAPI_URL: z.url().default('http://localhost:1337'),
    STRAPI_TOKEN: z.string().min(1).optional(),
    /** Public origin of the site (D20): canonical URLs, Open Graph, sitemap and robots are built from it. */
    NEXT_PUBLIC_SITE_URL: z.url({ protocol: /^https?$/ }).optional(),
    /** Set by Vercel at build and run time; only `production` makes NEXT_PUBLIC_SITE_URL mandatory. */
    VERCEL_ENV: z.string().optional(),
    /** Development and tests only: the instant the server renders the hero at (the e2e server sets it, so its scene does not follow the real clock). Ignored in production. */
    HERO_SCENE_NOW: z.iso.datetime({ offset: true }).optional(),
    NODE_ENV: z.string().optional(),
  })
  .superRefine((source, context) => {
    // A production deploy with a localhost canonical would publish wrong URLs to every crawler: fail the build instead.
    if (source.VERCEL_ENV === 'production' && source.NEXT_PUBLIC_SITE_URL === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['NEXT_PUBLIC_SITE_URL'],
        message: 'NEXT_PUBLIC_SITE_URL is required in a production deploy (VERCEL_ENV=production): set it to the public origin, e.g. https://example.com',
      });
    }
  })
  .transform(({ STRAPI_URL, STRAPI_TOKEN, NEXT_PUBLIC_SITE_URL, HERO_SCENE_NOW, NODE_ENV }) => ({
    STRAPI_URL,
    ...(STRAPI_TOKEN === undefined ? {} : { STRAPI_TOKEN }),
    NEXT_PUBLIC_SITE_URL: NEXT_PUBLIC_SITE_URL ?? LOCAL_SITE_URL,
    ...(HERO_SCENE_NOW === undefined || NODE_ENV === 'production' ? {} : { HERO_SCENE_NOW }),
  }));

export type Env = z.infer<typeof EnvSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  return EnvSchema.parse(source);
}

export const env: Env = parseEnv(process.env);
