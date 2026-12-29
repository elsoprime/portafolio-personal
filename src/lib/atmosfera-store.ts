import { duracionRecorrido, E, escena, type Escena } from '@/lib/atmosfera';
import { getHeroScene, subscribeHeroScene } from '@/lib/hero-scene-store';

/**
 * The one client clock of the sections (S17, owner's L9 «Una sola hora para todo»): the visual hour travels from its current value
 * to the scene hour of the HUD (hero-scene-store, the single time source) with the canvas's travel (referencia.html: 400 ms plus
 * 325 ms per hour of difference, capped, smoothstep; instant on the first frame and with reduced motion), one requestAnimationFrame
 * while it lasts, and publishes the escena bundle. No React state, no timer of its own, no render per frame: the follower
 * (escena-seguidora.tsx) and the scene units subscribe and paint. With the tab hidden the rAF stops on its own — nothing burns —
 * and the pending frame finishes when the tab comes back, so the hour never drifts while nobody looks.
 */

let current: Escena | null = null;
let visual = 0;
let goal: number | null = null;
let frame = 0;
let viajando = false;
let desde = 0;
let comienzo = 0;
let duracion = 0;
let initialized = false;
let reducido = false;
let medios = false;
const listeners = new Set<() => void>();

const REDUCED = '(prefers-reduced-motion: reduce)';

function igual(a: Escena, b: Escena): boolean {
  return (
    a.hora === b.hora &&
    a.fase === b.fase &&
    a.estado === b.estado &&
    a.tono === b.tono &&
    a.haz === b.haz &&
    a.mezcla.base === b.mezcla.base &&
    a.mezcla.alpha === b.mezcla.alpha &&
    a.colores.base === b.colores.base &&
    a.colores.fin === b.colores.fin &&
    a.colores.tinte === b.colores.tinte &&
    a.tinta.texto === b.tinta.texto &&
    a.tinta.fuerte === b.tinta.fuerte &&
    a.tinta.suave === b.tinta.suave &&
    a.tinta.acento === b.tinta.acento &&
    a.tinta.primario === b.tinta.primario
  );
}

function pintar(): void {
  const next = escena(visual);
  if (current && igual(current, next)) return;
  current = next;
  for (const listener of [...listeners]) listener();
}

function detener(): void {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  viajando = false;
}

function paso(now: number): void {
  frame = 0;
  const u = duracion ? Math.min(1, Math.max(0, (now - comienzo) / duracion)) : 1;
  if (goal !== null) {
    const delta = (((goal - desde + 36) % 24) + 24) % 24 - 12; // the short way around the clock
    visual = desde + delta * E(u);
    viajando = u < 1;
    pintar();
    if (u < 1) {
      frame = requestAnimationFrame(paso);
      return;
    }
    visual = goal;
    viajando = false;
    pintar();
  }
}

/** Reads the media query once and follows its changes: with reduced motion every travel is instant (S11, S16 §13). */
function prepararMedios(): void {
  if (medios || typeof window === 'undefined') return;
  medios = true;
  const media = window.matchMedia(REDUCED);
  reducido = media.matches;
  media.addEventListener('change', (event) => {
    reducido = event.matches;
    detener();
    if (goal !== null) aplicar(goal);
  });
}

/** Travels the visual hour to `hasta` (the scene hour the HUD just published): instant on the first frame and with reduced motion,
 *  otherwise the eased travel from the current visual hour — never a swap of images (S16 §9). */
function aplicar(hasta: number): void {
  if (!initialized || reducido) {
    detener();
    visual = hasta;
    goal = hasta;
    initialized = true;
    pintar();
    return;
  }
  if (goal === hasta && frame) return; // already travelling there
  goal = hasta;
  detener();
  desde = visual;
  comienzo = performance.now();
  duracion = duracionRecorrido(visual, hasta);
  frame = requestAnimationFrame(paso);
}

/** The one bridge to the HUD (the single time source): every notice of the scene sets the visual hour travelling. */
let vigia: (() => void) | null = null;

function vigilarEscena(): void {
  if (vigia || typeof window === 'undefined') return;
  vigia = subscribeHeroScene(() => {
    const scene = getHeroScene();
    if (scene?.clockMinutes !== undefined) aplicar(scene.clockMinutes / 60);
  });
}

/** The escena the page is showing now; `null` until the HUD has read the clock, so nothing draws an hour the page is not at. */
export const getEscena = (): Escena | null => current;

/** Whether the escena just published is an intermediate frame of a travel; `false` means the hour has settled (the final frame, an instant
 *  change or reduced motion), so a listener that skipped work while it travelled must catch up now. */
export const enViaje = (): boolean => viajando;

/** Calls `listener` after every change of the escena (a new visual hour while the travel lasts); returns the function that stops it. */
export function subscribeEscena(listener: () => void): () => void {
  prepararMedios();
  vigilarEscena();
  listeners.add(listener);
  // The HUD may have published already; catch up at once. The first application is instant, so what the server painted holds (CLS 0).
  const scene = getHeroScene();
  if (scene?.clockMinutes !== undefined) aplicar(scene.clockMinutes / 60);
  return () => {
    listeners.delete(listener);
  };
}
