<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Coding rules

- **Strict TypeScript, no `any`** (explicit or implicit). Unknown data is `unknown` and gets narrowed or parsed. `@typescript-eslint/no-explicit-any` and the type-aware `no-unsafe-*` rules are errors; `noUncheckedIndexedAccess` is on.
- **Zod at every trust boundary**, parsed before use: Strapi responses, Open-Meteo responses, route handler input, URL search params, environment variables, the GLB manifest.
- **Types come from schemas**: use `z.infer<typeof Schema>`; no hand-written interface duplicating a schema. Domain types live in `src/types`.
- **No unchecked casts**: no `as` or non-null `!` on external data; use `satisfies` for typed config objects.
