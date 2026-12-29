import { defineConfig, devices } from '@playwright/test';

// The e2e of the isolated worktree (bandas-secciones S13): its own dev server on 127.0.0.1:3370 — never the owner's :3000.
// Same projects and scene pinning as playwright.config.ts; run with `npx playwright test -c playwright.local.config.ts`.
const baseURL = 'http://127.0.0.1:3370';

export default defineConfig({
  testDir: 'e2e',
  testIgnore: ['error-page.spec.ts', 'kitchen-long-task.spec.ts', 'hero-fase-inicial.spec.ts', 'kitchen-publication.spec.ts'],
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL, channel: 'msedge' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Edge'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Desktop Edge'], viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
  webServer: {
    command: 'npx next dev --hostname 127.0.0.1 --port 3370',
    url: baseURL,
    env: { HERO_SCENE_NOW: '2026-12-21T13:00:00-03:00' },
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
