import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// The error page (src/app/error.tsx) only shows in production: in development a Strapi failure falls back to empty content.
// Serves the existing build (`npm run test:e2e:prod` runs `next build` first, with Strapi up) with STRAPI_URL pointing at a
// port where nothing listens (3399; not 9 or 1, which fetch refuses as «bad port» before connecting), so every Strapi
// fetch of the dynamic /proyectos fails at request time.
const baseURL = 'http://127.0.0.1:3300';

export default defineConfig({
  ...base,
  testIgnore: [],
  testMatch: 'error-page.spec.ts',
  use: { ...base.use, baseURL },
  webServer: {
    command: 'npx next start --hostname 127.0.0.1 --port 3300',
    url: baseURL,
    env: { STRAPI_URL: 'http://127.0.0.1:3399' },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
