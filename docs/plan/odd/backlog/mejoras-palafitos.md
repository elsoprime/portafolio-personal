# Mejoras del portafolio · Interiores de los palafitos
Pendiente, sin iniciar. Se toma después de cerrar `odd/tasks/cocina-repisa.md`. Cada interior reutiliza el recorrido de la casa roja: clic → zoom → ruta propia → objetos navegables → ficha.

## Pedido del dueño (verbatim)
«Anota esto como pendiente y parte de la mejoras del portafolio.
1. Casa Roja Cocina Chilota clasica acojedora muestra (Proyectos) - Navegables a las figuras.
Ejemplo: Trauco tecnologias Web App Empresas, Pincoya (App Moviles), Imbunche (App Escritio Java, etc) .. Asesorame con esta idea.
2. Sobre Mi, una sala dormitorio Chilote clasico en donde haya un cuadro con mi foto o una foto, haces clic se abre una card con datos sobre mi flotante bien elaborado con algo de transparencia y imagen destacada con mascara como el artboard.
Otros elementos podria definir el stack, etc.
las otras casas no se me ocurre pero soy abierto a ideas»

## M1 · Casa roja: figuras por línea de trabajo
- Cambio de modelo: hoy cada figura muestra un proyecto (`carving` + `onShelf`). Propuesta: cada figura representa una línea de trabajo y abre la lista de sus proyectos; desde ahí, la ficha.
- Pedido posterior del dueño: «pero hay figuras que aun no tengo podrias concentrarlas en las figuras que ya tengo disponible?» y «voy a elaborar un camahueto».
- Figuras ilustradas disponibles: Trauco, Pincoya, Brujo, Voladora, Invunche (`public/hero/marea/*`, `hero-lab/mitos/ilustraciones/png`). Tallas de madera para la repisa: solo Trauco y Pincoya (`public/interior/`). Camahueto: aportado por el dueño (ilustración pintada, no talla de madera). Fuente `hero-lab/mitos/ilustraciones/fuentes/camahueto.jpg` (950 × 1056); recorte con alfa en `ilustraciones/png` y `ilustraciones/webp` a resolución nativa, sin escalar a 1190 × 1322; repisa `public/interior/camahueto.webp` 440 × 489 (commit Next `136b024`). Las sombras de humo y brillo conservan el fondo oscuro: lucen bien sobre fondos oscuros, no sobre blanco.
- Corrección: el Invunche sí está en el producto (L36/T27 de `rediseno-chiloe-en-vivo.md` superó la exclusión de S8).
- Mapeo sugerido con figuras disponibles (a confirmar):
  - Trauco → aplicaciones web para empresas (`website`, `internal_system`, `dashboard`, `ecommerce`).
  - Pincoya → aplicaciones móviles (`mobile`).
  - Camahueto (cuando esté) o Invunche → escritorio / Java.
  - Voladora (reserva) → automatización e integraciones (`automation`).
  - Brujo (reserva) → línea futura.
- Arte: cada figura nueva en la repisa necesita versión de talla de madera, fondo transparente, WebP 440 × 489 como `public/interior/trauco.webp`.
- Decisión pendiente: derivar la línea de `category` (sin campo nuevo) o agregar un campo propio. Mantener `/proyectos` como catálogo completo.
- Producción de arte: una talla nueva por figura agregada (Camahueto, Caleuche).

## M2 · Sobre mí (casa amarilla): dormitorio chilote
- Escena: dormitorio chilote clásico. Un cuadro en la pared con la foto del perfil; al hacer clic abre una card flotante con transparencia, retrato destacado con máscara (como el artboard) y datos sobre mí.
- Otros objetos navegables propuestos: repisa de libros → stack; baúl o maleta → trayectoria; diploma enmarcado → formación; ventana → hobbies.
- Datos: perfil de Strapi existente (`portrait`, `about`, `skills`, `education`, `hobbies`, ajustes de máscara).

## M3 · Galería (casa turquesa): ideas abiertas
- Cuarto de revelado: fotos colgadas de un cordel con pinzas; cada foto abre la vista ampliada.

## M4 · Contacto (casa verde): ideas abiertas
- Bodega del muelle con la radio de la lancha o un buzón; al activarla muestra GitHub, correo y LinkedIn.

## M5 · Reemplazar los botones de las casas por una selección más original
- Pedido del dueño (verbatim): «Anota otra cosa al plan, quitar los botones de cada casa de los palafitos, replantearlo y  crear algo mas original para que el usuario pueda seleccionar. Estoy abierto a idea novedozas»
- Hoy: etiquetas tipo botón («Proyectos», «Sobre mí», «Galería», «Contacto») sobre cada casa (`src/components/hero-hotspots.tsx`, `src/lib/house-tags.ts`).
- Ideas a evaluar:
  1. Ventanas que se encienden: al pasar o enfocar, la casa enciende sus ventanas y aparece un letrero de madera tallada colgando del alero con su nombre.
  2. Boyas o banderas de señales náuticas en el muelle, una por casa, que se mecen con el oleaje y se despliegan al seleccionarlas.
  3. La lancha como cursor: un bote que sigue al puntero por el agua y «atraca» en el palafito elegido.
  4. Humo de chimenea que dibuja el nombre de la casa al pasar.
  5. Una gaviota que se posa en el techo de la casa señalada.
- Requisitos que no se negocian: descubrible a primera vista (un reclutador no debe adivinar dónde hacer clic), teclado y lector de pantalla (los controles siguen siendo botones, solo cambia su aspecto), táctil en móvil sin hover, movimiento reducido.
- Recomendación inicial: 1 como base (se integra con la ilustración y funciona de día y de noche) + una pista breve la primera visita; prototipo en hero-lab antes de integrar.

## M6 · Cocina viva (evaluar viabilidad)
- Pedido del dueño (verbatim): «Anota para cocina como pendientes.
1. Animar fuego, y apagarlo.
2. Tetera y mate con vapor
3. Paisaje fuera de la ventana adaptado con el que esta afuera, a menos que afuera se adapte a mas palafitos de fondo.
4. Paisaje debe corportarse a lo de la vista principal, mar, sol, nubes, etc. otras casas con luces y destello de fondo cuando es de noche.
guardarlo para verificarlo si es viable»
- Punto de partida: `interior-lab` ya prototipó brasas, llama, vapor de tetera y mate, brillo del farol y destello del mar con CSS (`room.css`: `.fire`, `.flame`, `.steam`, `.mate`, `.lamp`, `.sea`), con pausa y movimiento reducido. No se portaron a `/cocina`.
- 1 Fuego: portar brasa y llama; «apagarlo» a definir (clic en la estufa, o según la hora). Viable y barato.
- 2 Vapor: portar el vapor de tetera y mate del laboratorio. Viable y barato.
- 3–4 Ventana: hoy la vista está pintada de noche fija (luna, volcán, palafitos). Opción: versiones día/tarde/noche solo de la ventana, mezcladas con los mismos pesos de fase que el Hero, más clima (nubes, niebla) y luces de casas/destellos de noche. Requiere arte nuevo (2 vistas) y una máscara de la ventana; definir si la vista coincide con el muelle del Hero o muestra otros palafitos de fondo. Viabilidad media; depende de `cielo-en-vivo.md` para sol/luna reales.

## Orden sugerido
1. Cerrar la cocina actual (T2b, T3).
2. Generalizar la ruta y el zoom para cualquier casa.
3. M2 Sobre mí, luego M1 (cambio de modelo), luego M3 y M4.
