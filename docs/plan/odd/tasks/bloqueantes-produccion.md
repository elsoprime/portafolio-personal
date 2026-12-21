# Bloqueantes de produccion del portafolio

Corrige los seis bloqueantes detectados en la revision previa a publicar (Vercel + Railway + Neon).
Desarrollo local debe seguir funcionando igual. Sin publicar ni desplegar.

## Specs

- S1 (imagenes): "Las imágenes de Strapi no cargarían en producción. Next.js solo acepta imágenes de `localhost:1337`" — aceptar el host de `STRAPI_URL`.
- S2 (seed): "Al arrancar, Strapi crea proyectos, posts y un perfil con "Tu Nombre", `tu@email.com` y `github.com/tu-usuario`, ya publicados. Lo hace también en producción" — seed solo en desarrollo.
- S3 (contacto): "El contacto del menú es un placeholder: `mailto:tu@email.com` escrito a mano" — usar el email del perfil de Strapi; sin email, sin enlace.
- S4 (Strapi caído): "Si Strapi falla, el visitante ve textos de desarrollo ("Publica al menos un proyecto en Strapi") o posts de ejemplo que parecen reales" — mensajes neutros, sin datos de ejemplo en produccion, error registrado.
- S5 (uploads): "Las imágenes subidas se perderían en Railway" — decision del usuario: "Quiero minimizar el uso de plataformas, no quiero pagar por tantas cosas" -> volumen persistente de Railway en `public/uploads`, sin plugin.
- S6 (Strapi produccion): "el Dockerfile ejecuta el modo desarrollo, la configuración no tiene `url` ni `proxy`, y si falta alguna variable usa claves conocidas (`toBeModified`)" — Strapi se niega a arrancar sin claves en produccion.

## Tasks

- T1 S2, S6, S5 — CMS: seed solo en desarrollo, claves obligatorias en produccion, url/proxy, Dockerfile multi-stage, .dockerignore, docs de variables y volumen. Route: inline. Commit: FE b4403f0 / CMS 63545ee. Estado: hecho y verificado.
- T2 S1, S3, S4 — Frontend: remotePatterns desde STRAPI_URL, contacto desde perfil, manejo de fallos y estados vacios, error.tsx. Route: inline. Commit: FE b4403f0 / CMS 63545ee. Estado: hecho y verificado.
- T3 S1-S6 — Verificacion: lint, typecheck, build; chequeos de configuracion en produccion. Route: inline. Estado: hecho; verificacion independiente PASS S1-S6.

## Log

- L1: "De vuelta en esta sesion, estoy en el directorio de mi portafolio para que me ayudes con la publicacion el desarrollo y todo lo necesario, me ayudas a verificar si todo este desarrollo esta bien complementado y bien estructurado."
- L2: Decisiones: dos repositorios; Vercel + Railway + Neon; empezar por "Corregir los 6 bloqueantes".
- L3: Uploads: "Quiero minimizar el uso de plataformas, no quiero pagar por tantas cosas. Cloudinary es de pago" -> volumen de Railway. Aplicar: "Sí, aplicalos".
- L4: Writers no delegables: el directorio no es repositorio Git (las superficies de edicion deben ser rutas de repositorio). Trabajo inline.
- L5: Hallazgos previos que tambien bloqueaban el despliegue del CMS: (a) 7 JSON con BOM UTF-8 (package.json, tsconfig.json, 5 schema.json) rompian `strapi build`; BOM quitado sin cambiar contenido. (b) package-lock.json desincronizado (zod) hacia fallar `npm ci`; regenerado con `npm install --package-lock-only` (18 entradas; typescript raiz 5.9.3 -> 5.3.3 por dedupe con Strapi).
- L6: `strapi build` carga config/*.ts: la validacion de secretos se movio de config a `register()` en src/index.ts para que el build funcione sin secretos y el arranque los exija.
- L7: Frontend: en produccion un fallo de Strapi lanza error (build falla, ISR conserva la ultima pagina buena). `next build` local ahora requiere Strapi levantado; `next dev` sigue funcionando sin Strapi.
- L8: Verificacion independiente: PASS S1-S6. Aplicadas sus sugerencias: JWT_SECRET en la lista obligatoria, error.tsx usa unstable_retry (Next 16.2), orden de despliegue documentado en docs/env-matrix.md. Pendiente: Git (dos repos), .gitignore del frontend ignora .env.local.example, despliegue.
- L9: Git: ambos proyectos ya tenian repo local. docs/ movido a portafolio-cms/docs. .gitignore: FE conserva .env.local.example, CMS ignora *.tsbuildinfo. Commits: FE b4403f0, CMS 63545ee. Publicados: elsoprime/portafolio-personal (PUBLIC) y elsoprime/portafolio-cms (PRIVATE); remoto = local verificado. RDD assess: FE medium, review no due; CMS unassessable (commit raiz sin base). Contenedores detenidos a pedido del usuario.
