import { z } from 'zod';

const EnvSchema = z.object({
  STRAPI_URL: z.url().default('http://localhost:1337'),
  STRAPI_TOKEN: z.string().min(1).optional(),
});

export type Env = z.infer<typeof EnvSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  return EnvSchema.parse(source);
}

export const env: Env = parseEnv(process.env);
