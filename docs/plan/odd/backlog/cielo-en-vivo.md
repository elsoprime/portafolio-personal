# Cielo en vivo del Hero · Evaluación pendiente
No implementar todavía. Primero evaluar viabilidad y armar un plan por etapas con criterio. Se toma después de cerrar `odd/tasks/cocina-repisa.md`.

## Pedido del dueño (verbatim)
«Anota en el plan lo siguiente, no implementar aun, debe evaluarse y generar un plan con criterio.
1. Incorporar funcionalidad en tiempo real de la linea de tiempo del dia [amanecer, atardecer, noche] que ese linea de tiempo se vaya definiendo por el horario, esto se puede determinar por la zona horaria, calendario etc.
2. Incluir la luna en todo sus estados lunares por calendario en la ubicacion de Ancud o la zona de Chiloe. Tengo imagenes reales de la luna que podriamos utilizar para ello. Determinar o jugar que la luna aparezca en el horizonte y vaya moviendo grandualmente hasta desaparecer.
3. Lo mismo con el sol y su ubicacion, intensidad de acuerdo a su posicion, incluir estrella fugases cadaa cierto tiempo.
4. Para noches de Luna mostrar via lactea y esta se vaya moviendo gradualmente (verificar si es viables, opciones)
5. Solo para luna llena mostrar criaturas voladoras (verificar si es viable y que tan complejo es).
Comentame que te parece estas nuevas incorporaciones»

## Lo que ya existe (punto de partida)
- Hora de Ancud con zona `America/Santiago` y salida/puesta de sol: `src/lib/ancud-time.ts` (`sceneTime`: transición de ±45 min alrededor de amanecer y atardecer). El punto 1 está mayormente hecho; evaluar los huecos (fase inicial del servidor, duración de las transiciones, amanecer vs. atardecer).
- Fondos día/tarde/noche horneados (`public/hero/marea/*`) con sol, luna, estrellas y ventanas pintados. hero-lab/README: «No superponer otro sol, estrellas o ventanas».
- Clima real (Open-Meteo, nubosidad) y figuras nocturnas (`#myth-cast`: Brujo y Voladora cruzan el cielo con t > 0.75).
- Antecedente: estrellas extra y estrella fugaz propias se retiraron (L39 de `rediseno-chiloe-en-vivo.md`, bajo D11). Reincorporarlas es una decisión nueva del dueño.

## Puntos a evaluar
1. Cálculo astronómico (base de 2–5): posición y fase de Luna y Sol para Ancud (−41.87, −73.83) con fórmulas conocidas (Meeus) o una librería (`suncalc`); agregar dependencias requiere chequeo y aprobación (AGENTS.md). Verificable contra tablas oficiales de fases y salidas.
2. Luna: retirar la luna pintada del fondo nocturno (re-hornear o retocar). Opciones: una foto real de luna llena + sombra de fase calculada, o una foto por fase. Mapeo artístico acimut/altura → posición en la pintura; la nubosidad la oculta.
3. Sol: retirar o atenuar el sol pintado; brillo e intensidad por altura solar sobre la mezcla actual. Estrella fugaz: intervalo aleatorio, solo de noche, despejado y sin movimiento reducido.
4. Vía Láctea: astronómicamente se ve en noches sin luna, no con luna llena. Proponer: noches oscuras y despejadas. A velocidad real (15°/h) el giro no se percibe; opciones: deriva lenta artística o posición real por hora. Costo: textura grande y GPU; medir con la guarda de rendimiento existente.
5. Criaturas en luna llena: bajo costo una vez exista la fase lunar; reutiliza `#myth-cast` (sprites y recorridos) con condición de iluminación ≥ ~97 %. Opción: siluetas cruzando el disco lunar.
- Transversal: modo «en vivo» vs. control manual del HUD, movimiento reducido, LCP y batería en móviles, fallback sin JS.

## Etapas sugeridas (a validar)
A. Módulo astronómico con pruebas, sin cambios visuales.
B. Fondo nocturno sin luna pintada + capa de Luna con fase y trayectoria.
C. Sol: posición e intensidad.
D. Estrellas fugaces.
E. Criaturas en luna llena.
F. Vía Láctea (la más costosa; prototipo en hero-lab antes de integrar).

## Insumos del dueño
- Fotos reales de la Luna (formato, resolución y licencia/propiedad).
