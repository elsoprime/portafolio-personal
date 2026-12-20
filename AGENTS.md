<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Coding rules

- **Strict TypeScript, no `any`** (explicit or implicit). Unknown data is `unknown` and gets narrowed or parsed. `@typescript-eslint/no-explicit-any` and the type-aware `no-unsafe-*` rules are errors; `noUncheckedIndexedAccess` is on.
- **Zod at every trust boundary**, parsed before use: Strapi responses, Open-Meteo responses, route handler input, URL search params, environment variables, the GLB manifest.
- **Types come from schemas**: use `z.infer<typeof Schema>`; no hand-written interface duplicating a schema. Domain types live in `src/types`.
- **No unchecked casts**: no `as` or non-null `!` on external data; use `satisfies` for typed config objects.
- **Dependencies**: add or upgrade a package only after an advisory check (`npm audit`, license, maintenance) and the owner's approval, with an exact version pin. This includes upgrades suggested by a CLI or framework reminder.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
