import { defineConfig, devices } from '@playwright/test';

// End-to-end checks against the dev server. Uses the installed Microsoft Edge (channel "msedge"),
// so no browser download is needed. The dev server works without Strapi (development fallback).
const baseURL = 'http://127.0.0.1:3000';

export default defineConfig({
  testDir: 'e2e',
  // Production-only specs (the error page needs Strapi unreachable; the long-task check is about the build, not `next dev`):
  // they run with playwright.prod.config.ts (`npm run test:e2e:prod`).
  testIgnore: ['error-page.spec.ts', 'kitchen-long-task.spec.ts', 'hero-fase-inicial.spec.ts', 'kitchen-publication.spec.ts'],
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL, channel: 'msedge' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Edge'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Desktop Edge'], viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
  webServer: {
    command: 'npm run dev -- --hostname 127.0.0.1 --port 3000',
    url: baseURL,
    // The server renders the hero at a fixed noon (src/lib/env.ts), so specs that start from `?hora=dia` do not follow the real clock.
    env: { HERO_SCENE_NOW: '2026-12-21T13:00:00-03:00' },
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
