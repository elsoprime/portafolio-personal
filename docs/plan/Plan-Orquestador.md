# Plan Orquestador Maestro — Portafolio Personal de Desarrollador

> **Versión:** 1.4  
> **Fecha:** 2026-03-29  
> **Estado:** Aprobado para ejecución  
> **Modelo orquestador:** Claude Opus (contexto global + ADRs)  
> **Repositorio Frontend:** `portafolio-personal/` (Next.js)  
> **Repositorio Backend:** `portafolio-cms/` (Strapi)  
> **Deploy target:** Vercel (frontend) + Railway (Strapi) + Neon (PostgreSQL)  
> **Entorno de desarrollo:** Docker Compose (Strapi + PostgreSQL + pgAdmin)

---

## Tabla de Contenidos
1. Visión del Proyecto
2. Stack Tecnológico
3. Arquitectura del Sistema
4. Sistema Multi-Agente
5. Secciones del Portafolio
6. Sistema de Diseño — Terminal Orgánico
7. Plan de Desarrollo por Fases
8. Convenciones y Estándares
9. Protocolo de Calidad (QA Gate)
10. Decisiones de Arquitectura (ADRs)
11. Riesgos y Mitigaciones
12. Próximos Pasos Inmediatos

---

## 1. Visión del Proyecto

### Objetivo Principal
Construir un portafolio personal de alto impacto visual que funcione como carta de presentación profesional Full-Stack, demostrando excelencia técnica y estética en producción.

### Propuesta de Valor
- Rendimiento de clase mundial (Lighthouse alto y Core Web Vitals saludables).
- Diseño distintivo “Terminal Orgánico” con identidad visual consistente.
- Contenido dinámico administrado desde un CMS headless (Strapi).
- Flujo modular de ejecución con coordinación multi-agente.

### KPIs de Éxito
- Lighthouse Performance >= 95
- Lighthouse Accessibility >= 95
- Lighthouse SEO >= 98
- Lighthouse Best Practices >= 95
- FCP < 1.0s
- LCP < 2.5s
- CLS < 0.1
- TTI < 3.0s

---

## 2. Stack Tecnológico

### Frontend
- Next.js 15 (App Router, RSC, SSR)
- TypeScript en modo strict
- Tailwind CSS v4
- Framer Motion
- GSAP (casos de animación compleja)
- Lenis (smooth scroll)

### Backend / CMS
- Strapi 5.x
- REST API como contrato principal de integración
- Admin Panel para gestión editorial
- Roles & Permissions (lectura pública controlada)

### Base de Datos
- Desarrollo: PostgreSQL 16 (Docker)
- Producción: Neon PostgreSQL

### Infraestructura
- Frontend: Vercel
- CMS: Railway
- CI/CD: GitHub Actions
- Monitoreo: Vercel Analytics + uptime checks

---

## 3. Arquitectura del Sistema

### Topología
- `portafolio-personal` (Next.js) y `portafolio-cms` (Strapi) en repositorios separados.
- Integración frontend -> Strapi vía HTTP REST con token read-only.
- Deploy independiente por servicio.

### Ambientes
- **Local:**
  - Frontend: `http://localhost:3000`
  - Strapi: `http://localhost:1337`
  - PostgreSQL: `localhost:5432`
  - pgAdmin: `http://localhost:5050`
- **Producción:**
  - Frontend en Vercel
  - Strapi en Railway
  - PostgreSQL en Neon

### Variables de Entorno Críticas
- Frontend: `STRAPI_URL`, `STRAPI_TOKEN`, `NEXT_PUBLIC_SITE_URL`
- CMS: `DATABASE_*`, `JWT_SECRET`, `APP_KEYS`, `API_TOKEN_SALT`, `ADMIN_JWT_SECRET`, `NODE_ENV`

### Criterio de Integración Base
El frontend debe poder obtener `200 OK` en `GET /api/projects` desde Strapi antes de iniciar desarrollo de secciones.

---

## 4. Sistema Multi-Agente

### Agente 1 — Infraestructura
- Inicializa repos y ramas.
- Configura base técnica (Next.js, Strapi, Docker, CI).
- Define estándares de entorno y despliegue.

### Agente 2 — Sistema Visual
- Implementa tokens, estilos base y componentes UI fundamentales.
- Garantiza coherencia del lenguaje visual.

### Agente 3 — Secciones
- Construye Hero, About, Skills, Projects, Experience, Blog y Contact.
- Conecta vistas con datos reales de Strapi.

### Agente 4 — Animaciones
- Implementa variantes globales y microinteracciones.
- Optimiza para rendimiento y `prefers-reduced-motion`.

### Agente 5 — Contenido CMS
- Modela `Project`, `Post`, `Experience`, `Skill`.
- Define permisos, seeds y contrato estable con frontend.

### Agente 6 — SEO y Performance
- Metadata, OG, sitemap, robots, JSON-LD.
- Optimiza imágenes, bundle y métricas de Lighthouse.

### Agente 7 — QA y Testing
- Ejecuta gate de calidad (unit, e2e, a11y, performance).
- Bloquea merges que no cumplan umbrales.

---

## 5. Secciones del Portafolio

**Decisión posterior — casa Proyectos:** el palafito rojo abre una cocina sureña con una repisa curada de dos tallas. El catálogo `/proyectos` sigue disponible aunque ninguna talla esté asignada; publicar un proyecto no requiere producir una figura. El vínculo entre figura y proyecto se administra en Strapi. Alcance, estado y pruebas: [Cocina sureña · Casa Proyectos](../odd/tasks/cocina-repisa.md).

### Home (one-page)
- Hero
- About
- Skills
- Projects
- Experience
- Blog preview
- Contact
- Footer

### Subrutas
- `/proyectos`
- `/proyectos/[slug]`
- `/blog`
- `/blog/[slug]`
- `/api/contact`

---

## 6. Sistema de Diseño — Terminal Orgánico

### Concepto
“Un terminal que respira”: precisión técnica + calidez visual.

### Paleta Base
- `bg`: `#0A0A0F`
- `surface`: `#12121A`
- `surface-hover`: `#1A1A27`
- `primary`: `#7C3AED`
- `primary-light`: `#A78BFA`
- `accent`: `#06D6A0`
- `accent-warm`: `#F97316`
- `text`: `#E2E8F0`
- `muted`: `#64748B`
- `border`: `#1E1E2E`

### Tipografía
- Display: Space Grotesk
- Body: Inter
- Mono: JetBrains Mono

### Principios de UI
- Contraste alto y jerarquía visual clara.
- Animación útil, no decorativa.
- Responsividad mobile-first.
- Accesibilidad como requisito, no como mejora posterior.

---

## 7. Plan de Desarrollo por Fases

### Fase 0 — Setup (Semana 1)
- Crear repos y estructura base.
- Inicializar Next.js 15 y Strapi 5.
- Configurar Docker Compose en `portafolio-cms`.
- Configurar cliente `lib/strapi.ts`.
- Crear token read-only y CORS.

**Criterio de salida:** `docker compose up` operativo + `GET /api/projects` responde 200 desde frontend.

### Fase 1 — Design System (Semanas 2-3)
- Tokens, componentes base y layout.
- Fuentes y estilos globales.

### Fase 2 — CMS y Content Types (Semana 3)
- Modelar `Project`, `Post`, `Experience`, `Skill`.
- Permisos Public solo GET.
- Cargar seed mínimo (3 proyectos, 2 posts).

### Fase 3 — Secciones (Semanas 4-6)
- Implementar todas las secciones con datos reales y responsividad completa.

### Fase 4 — Animaciones (Semanas 5-6)
- Variantes globales + animaciones por sección.
- Validación de fluidez y degradación accesible.

### Fase 5 — SEO y Performance (Semana 7)
- `generateMetadata`, OG dinámicas, sitemap, robots, JSON-LD.
- Optimización de imágenes y análisis de bundle.

### Fase 6 — QA y Lanzamiento (Semana 8)
- Unit + E2E + a11y + performance.
- Merge a `main` y despliegue productivo.

---

## 8. Convenciones y Estándares

### Branches
- `main`
- `develop`
- `feature/*`
- `fix/*`
- `chore/*`

### Commits (Conventional Commits)
- `feat(...)`
- `fix(...)`
- `chore(...)`
- `docs(...)`
- `test(...)`
- `refactor(...)`

### Naming
- Componentes: PascalCase
- Utilities: camelCase
- Rutas: kebab-case
- Variables de entorno: SCREAMING_SNAKE_CASE

---

## 9. Protocolo de Calidad (QA Gate)

### Checks Bloqueantes por PR
- Type-check
- Lint
- Build
- Unit tests (Vitest)
- E2E (Playwright)
- Accessibility checks (axe)
- Lighthouse CI

### Umbrales
- Lighthouse Performance >= 95
- Lighthouse Accessibility >= 95
- Lighthouse SEO >= 98
- Cobertura de tests >= 70%
- TypeScript errors = 0
- ESLint errors = 0
- E2E happy path = 100%
- Violaciones críticas de axe = 0

---

## 10. Decisiones de Arquitectura (ADRs)

- ADR-001: Next.js 15 + Strapi 5 en repos separados
- ADR-002: Docker Compose para desarrollo CMS
- ADR-003: Railway (Strapi) + Neon (PostgreSQL)
- ADR-004: Vercel para frontend

Los ADRs detallados viven en `docs/adr/`.

---

## 11. Riesgos y Mitigaciones

### Riesgo: Scope creep
- **Mitigación:** priorizar MVP funcional antes de capas avanzadas.

### Riesgo: regresión de performance por animaciones
- **Mitigación:** budget de rendimiento + pruebas en dispositivos medios + `prefers-reduced-motion`.

### Riesgo: desalineación frontend/CMS
- **Mitigación:** contrato API documentado y validado en Fase 0.

### Riesgo: decisiones dispersas
- **Mitigación:** toda decisión de arquitectura pasa por ADR.

---

## 12. Próximos Pasos Inmediatos

### Ticket #001 — Frontend
Inicializar Next.js 15 con TypeScript/Tailwind/App Router y preparar `lib/strapi.ts`.

### Ticket #002 — Backend CMS
Inicializar Strapi 5 y levantar `docker compose` con PostgreSQL y pgAdmin.

### Ticket #003 — Sistema Visual
Definir tokens y componentes base del sistema de diseño.

### Ticket #004 — Content Types
Modelar y publicar `Project`, `Experience`, `Post`, `Skill`.

---

**Última actualización:** 2026-03-29 v1.4 — Documento normalizado, legible y operativo (UTF-8 limpio)
