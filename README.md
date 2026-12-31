# portafolio-personal — "Chiloé en vivo"

Personal portfolio of Esteban Leonardo. A Next.js 16 frontend with a live hero inspired by Chiloé: the scene follows the
real time and weather of Ancud, and each palafito (stilt house) opens a section. All content comes from a Strapi 5 CMS.

| Repository | Role |
|---|---|
| `portafolio-personal` (this one) | Next.js frontend (App Router, React 19, Tailwind 4, Zod) |
| `portafolio-cms` | Strapi 5 + PostgreSQL in Docker: content, uploads, environment matrix |
| `portafolio-recursos` | Workspace root: the ODD plan, design references and asset sources |

## Requirements

- Node 24. There is no `engines` field; this matches `@types/node` ^24 and the `node:24-alpine` image of the CMS.
- Docker Desktop, to run the CMS (`portafolio-cms`).
- Microsoft Edge: Playwright uses the installed Edge (`channel: 'msedge'` in `playwright.config.ts`), so no browser is downloaded.

## Quick start

1. Start the CMS first: `docker compose up -d` in `portafolio-cms` (see its README). Admin at http://localhost:1337/admin.
2. Install and configure the frontend:

   ```bash
   npm install
   cp .env.local.example .env.local   # Windows CMD: copy .env.local.example .env.local
   ```

   Fill in `.env.local` (see [Environment variables](#environment-variables)).
3. Run `npm run dev` and open http://localhost:3000.

`next dev` also works without Strapi: in development a failed Strapi request is logged and the page renders without that content.

## Environment variables

Parsed with Zod in `src/lib/env.ts`; an invalid value throws when the module loads.

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `STRAPI_URL` | No | `http://localhost:1337` | Strapi base URL. Also allows its `/uploads/**` images in `next.config.ts`. |
| `STRAPI_TOKEN` | No | — | Read-only API token (Strapi › Settings › API Tokens). When set it must not be empty. The public routes work without it. |
| `NEXT_PUBLIC_SITE_URL` | Only when `VERCEL_ENV=production` | `http://localhost:3000` | Public origin (`http`/`https`) for `metadataBase`, canonical URLs, Open Graph, `sitemap.xml` and `robots.txt`. |

`VERCEL_ENV` is set by Vercel; a production deploy without `NEXT_PUBLIC_SITE_URL` fails on purpose. The deployed setup
(Vercel + the CMS on the owner's VPS at `https://cms.elsomediadev.cl` + Neon, CMS variables and deploy order) is in
`portafolio-cms/docs/env-matrix.md`. Vercel deploys `main` to `https://elsomediadev.cl` automatically and builds a preview for
every pull request; `STRAPI_URL` and `NEXT_PUBLIC_SITE_URL` are set in the Vercel project.

## Scripts

| Script | What it does | Needs |
|---|---|---|
| `npm run dev` | `next dev` on http://localhost:3000 | Strapi for real content (optional) |
| `npm run build` | Production build | Strapi running with the profile published: in production a Strapi failure fails the build |
| `npm start` | Serves the build (`next start`) | `npm run build` first |
| `npm run lint` | ESLint, including the type-aware `no-unsafe-*` rules | — |
| `npm run typecheck` | `tsc --noEmit` | — |
| `npm test` | Vitest unit tests (`src/**/*.test.ts`) | — |
| `npm run test:e2e` | Playwright + axe, desktop 1440 px and mobile 390 px | Edge; Strapi with published content for the content tests |
| `npm run test:e2e:prod` | Builds, then serves the build (`next start` on http://127.0.0.1:3300) with `STRAPI_URL` pointing at a closed port to check the error page on `/proyectos`. A second server on the next port uses live Strapi to check the kitchen for long tasks and the home page clock. `E2E_PROD_PORT` moves the port pair | Edge; Strapi running for build and tests; ports 3300 and 3301 free |
| `npm run kitchen:assets` | Rebuilds the kitchen walls, window view, frame photos and Caleuche in `public/interior/cocina/` and the manifest `src/lib/kitchen-walls.ts` from the masters in `portafolio-recursos/Imagenes/cocina/` (`paredes/`, `marcos/`, `caleuche/`) | The masters folder: first argument, `KITCHEN_SOURCE_DIR`, or the default in the script |
| `npm run hero:assets` | Rebuilds the hero images in `public/hero/marea/` and the manifest `src/lib/hero-assets.ts` from `scripts/marea/source/` | Edge (bakes tarde/night with WebGL2; `MAREA_BROWSER` picks another Playwright channel) |

`npm run test:e2e` starts `next dev` on `http://127.0.0.1:3000`, or reuses a server already running there. If your own
dev server runs on `localhost`, the page may not hydrate from the `127.0.0.1` origin: set `baseURL` to
`http://localhost:3000` in `playwright.config.ts` for that run.

The share image `src/app/opengraph-image.jpg` is regenerated with `node scripts/og-image.mjs`.

## Project map

```text
src/
  app/          routes: / (home), /proyectos, /cocina, /api/clima; sitemap, robots, not-found, error, share image
  components/   hero (scene layers, HUD, water, myths), house panel, console, page sections, layout
  lib/          Strapi client + Zod schemas, env, Ancud time and weather, hero manifest and logic, kitchen shelf
  types/        domain types inferred from the schemas
scripts/        hero-assets.mjs, og-image.mjs, marea/ (bake.mjs, solar.frag, source/ art)
e2e/            Playwright specs
```

## Content notes

- Strapi responses are cached for 60 s (`revalidate: 60` in `src/lib/strapi.ts`); the Open-Meteo weather for 15 min.
- Kitchen shelf (`/cocina`): publish a `Mito` in Strapi with `figura` (`pincoya`, `camahueto` or `trauco`), `nombre`,
  `origen` and `impacto`. The frontend reads `GET /api/mitos`. The three figures stay on shelves 2–4 in that order;
  only published entries open a dialog. Projects remain on the home page and `/proyectos`.
- The red house is «Mitos de Chiloé». In the console, `cd cocina` and its alias `cd proyectos` enter the kitchen;
  `abrir <proyecto>` still opens a project.
- The hero illustration is credited in the site as generated with AI and edited by Esteban Leonardo; the weather
  credits Open-Meteo (CC BY 4.0).

## Plan and workflow

- The plan lives in the [`portafolio-recursos`](https://github.com/elsoprime/portafolio-recursos) repository
  (`odd/tasks/`); this repository keeps no copy of it.
- One branch per stage, cut from an up-to-date `main`; the agent pushes and opens the PR, the owner reviews it and enables auto-merge
  (web «Enable auto-merge» or `gh pr merge <n> --auto --merge`) before the next stage starts.
- `main` is protected and requires the single aggregate check `verificar` (CI: typecheck, lint and unit tests; documentation-only
  changes, `docs/**` and `*.md`, skip them). When it passes, GitHub merges the PR and deletes the branch, and Vercel deploys `main`.
  The e2e suites still run locally until a later phase adds them to CI.

Coding rules for contributors and agents: [AGENTS.md](AGENTS.md).
