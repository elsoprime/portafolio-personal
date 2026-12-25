import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// Production-only specs: the error page (src/app/error.tsx) only shows in production (in development a Strapi failure falls back to
// empty content), and the kitchen long-task check measures the build, without the dev server's own work.
// Serves the existing build (`npm run test:e2e:prod` runs `next build` first, with Strapi up) with STRAPI_URL pointing at a
// port where nothing listens (3399; not 9 or 1, which fetch refuses as «bad port» before connecting), so every Strapi
// fetch of the dynamic /proyectos fails at request time (the kitchen is static and does not call Strapi).
// E2E_PROD_PORT moves the server (agent worktrees use 3200).
const port = process.env.E2E_PROD_PORT ?? '3300';
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  ...base,
  testIgnore: [],
  testMatch: ['error-page.spec.ts', 'kitchen-long-task.spec.ts'],
  use: { ...base.use, baseURL },
  webServer: {
    command: `npx next start --hostname 127.0.0.1 --port ${port}`,
    url: baseURL,
    env: { STRAPI_URL: 'http://127.0.0.1:3399' },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
