## Workflow — read first

Before touching anything, read the stage protocol in the workspace root: [`../odd/protocolo-etapas.md`](../odd/protocolo-etapas.md) (phases of every stage, current state) and the spec of the current stage in `../odd/tasks/`. These are the owner's criteria, verbatim; they override any habit or default workflow:

1. Leer odd/protocolo-etapas.md y la especificación de la etapa antes de tocar nada.
2. Sin la fase 1 escrita (alcance, archivos y criterios de aceptación) no se escribe código.
3. Una etapa a la vez por repo; la siguiente arranca recién al cerrar la fase 8.
4. El agente trabaja en .worktrees/<rama>; la carpeta del dueño queda siempre en main.
5. Se verifica según PT-1 (`odd/protocolo-etapas.md` en portafolio-recursos, dueño 2026-12-25): la CI de GitHub corre typecheck, lint y unitarias en cada PR (los PR solo de documentación, `docs/**` y `*.md`, omiten esos pasos) y publica el check agregado `verificar`, el único requerido por `main`; en local, todas las e2e (escritorio y móvil, `--workers=4`; ver PT-1 por la prueba conocida de hero-4k) y `npm run test:e2e:prod` (con el build) una sola vez por árbol, sobre la rama rebasada en el `main` actual. «Pasa sola» no vale.
6. No se mergea con pruebas en rojo salvo decisión explícita del dueño. `main` está protegida y exige `verificar`; el dueño activa la fusión automática del PR (web «Enable auto-merge» o `gh pr merge <n> --auto --merge`) y GitHub fusiona cuando `verificar` pasa y borra la rama; Vercel despliega `main` al fusionar. Las e2e siguen siendo locales hasta la fase que las lleve a la CI (se sumarán como job `e2e` en los `needs` de `verificar`).
7. Después de cada merge se sincroniza main y se verifica completa antes de seguir.
8. PR de un solo tema, de unas 400 líneas como máximo; si es más grande, se parte.
9. La evidencia (capturas y mediciones) va en .atl/<etapa>/, nunca solo en carpetas temporales.
10. Nada de «creo que funciona»: lo que no se verificó se dice como no verificado.
11. El dueño decide diseño, contenido, cuentas, claves y merges; el resto lo hace el agente sin frenar a preguntar.
12. Los archivos .env* los maneja el dueño.
13. La problematica y soluciones deben ser coherente, nada de sobre ingeniera, el problema debe abordarse utilizando criterio y capacidad de analisis en base a hallazgos concretos, aplicando buenas prácticas de desarrollo del stack.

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
