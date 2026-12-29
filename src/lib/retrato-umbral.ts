import type { Tinta, Tono } from './atmosfera';
import { perfilPorAncho, RECORRIDO_CHILOE } from './recorrido-chiloe';

/**
 * The numbers of the «Umbral de marea» (bandas-secciones T5b), from the approved lab (`referencia.html` L855-958) and the profile of
 * `recorrido-chiloe.ts`. Pure, so the unit tests pin them; the drawing lives in components/retrato/.
 */

/** The lab's reference box (px): every distance of the effect (ring spacing, lens bands, travelling width) is in these units and the
 *  canvas scales them to the real box, so it looks the same at any size. */
export const LAB = { ancho: 560, alto: 630 } as const;

/** Vertical squash of the ripple rings and the tide's ellipse. */
export const APLASTADO = 0.76;

export function acotar(n: number): number {
  return Math.min(1, Math.max(0, n));
}

/** The lab's `ease`: a cosine S curve over [0, 1]. */
export function easeMarea(n: number): number {
  return 0.5 - 0.5 * Math.cos(Math.PI * acotar(n));
}

/** The tilt (degrees) and the transition (ms) of the profile of the viewport. */
export function perfilUmbral(anchoViewport: number): { tilt: number; duracion: number } {
  const retrato = RECORRIDO_CHILOE.profiles[perfilPorAncho(anchoViewport)].portrait;
  return { tilt: retrato.tiltDegrees, duracion: retrato.transitionMs };
}

/** The 3D pose of the portrait for the pointer at (u, v) in 0..1 of its box: up to `tilt`° on each axis, lifted 20 px. */
export function poseRetrato(u: number, v: number, tilt: number): string {
  const rotarX = -(acotar(v) - 0.5) * tilt * 2;
  const rotarY = (acotar(u) - 0.5) * tilt * 2;
  return `rotateX(${rotarX}deg) rotateY(${rotarY}deg) translateZ(20px)`;
}

/** The halo moves against the pointer, up to ±20 px from the centre (the lab's 40 px of travel). */
export function auraDesplazada(u: number, v: number): { x: number; y: number } {
  return { x: 0 - (acotar(u) - 0.5) * 40, y: 0 - (acotar(v) - 0.5) * 40 };
}

/** Radius of the tide's ellipse at progress t from (x, y), in lab units: it ends past the farthest corner (×1.1). */
export function radioMarea(t: number, x: number, y: number, ancho: number, alto: number): number {
  return easeMarea(t) * Math.hypot(Math.max(x, ancho - x), Math.max(y, alto - y) / APLASTADO) * 1.1;
}

/**
 * The section background of the alternate photo (lab CSS 186-203, adapted to the site's single-hour palette): the lab's peach by
 * day and plum by night, chosen by the section's `data-tone` (the tone of the painted hour) instead of the lab's day/night flag.
 * `centro` is the soft highlight of the radial; `tintas` are the only inks the lab's colours need to repaint to keep WCAG AA
 * (the accent text on peach is 3.86 : 1 and the muted text on plum 4.04 : 1). retrato-umbral.css repeats these literals
 * (a unit test reads the stylesheet and checks they match).
 */
export const FONDO_ALTERNO = {
  light: { base: '#f5d7ba', centro: '#fff3df', tintas: { acento: '#096a54' } },
  dark: { base: '#452238', centro: '#1c172b', tintas: { suave: '#94a3b8' } },
} as const satisfies Record<Tono, { base: string; centro: string; tintas: Partial<Tinta> }>;

/** The alternate aura colour (lab CSS 188). */
export const AURA_ALTERNA = '#ff9451';
