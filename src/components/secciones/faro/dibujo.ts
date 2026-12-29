import type { MezclaTrio } from '@/lib/atmosfera';
import {
  AGUA,
  ARRECIFES,
  cuentaGotas,
  faseArrecife,
  filaOleaje,
  fuerzaEspuma,
  gotaEspuma,
  particulaMarina,
  type Semilla,
} from '@/lib/faro-escena';

/**
 * The painting of the Faro de Ancud (referencia.html: `landscapeMix`/`tintSea` for the coast, `water()` and `breaker()` for the sea),
 * as plain functions over 2D contexts: no React, no state of their own. The coast canvas holds the already-mixed frame of the trio;
 * the water canvas samples THAT frame row by row, so the sea always carries the hour's colours (S16 §9). Nothing outside the sea
 * Path2D moves: the lighthouse and the land are never redrawn after the mix.
 */

/** The coast canvas: the trio's frame at the chosen source width, 16:9 like the lab's 1050 × 591 (`coast`). */
export const dimensionesCosta = (ancho: number): { ancho: number; alto: number } => ({ ancho, alto: Math.round((ancho * 9) / 16) });
/** The water canvas backing store (`.surf` width/height attributes): the logical 620 × 349 space at `escala` pixels per unit. */
export const superficieAgua = (escala: number): { ancho: number; alto: number } => ({ ancho: Math.round(AGUA.ancho * escala), alto: Math.round(AGUA.alto * escala) });

/** The lab's `landscapeMix`: the trio's `base` painting opaque, then the next one at `alpha`. The trio order is day, atardecer, night. */
export function mezclarCosta(g: CanvasRenderingContext2D, trio: ReadonlyArray<CanvasImageSource | null>, mezcla: MezclaTrio): boolean {
  const base = trio[mezcla.base];
  const encima = trio[mezcla.base + 1];
  if (!base || (mezcla.alpha > 0 && !encima)) return false;
  g.globalAlpha = 1;
  const { width, height } = g.canvas;
  g.drawImage(base, 0, 0, width, height);
  if (mezcla.alpha > 0 && encima) {
    g.globalAlpha = mezcla.alpha;
    g.drawImage(encima, 0, 0, width, height);
    g.globalAlpha = 1;
  }
  return true;
}

export type EstadoAgua = {
  t: number;
  noche: boolean;
  /** The profile's ocean: intensity as a fraction (1 = 100 %) and foam as a percentage. */
  intensidad: number;
  espuma: number;
};

/** The random seeds of the droplets (312, shared by the five reefs) and the marine particles (the first 156 of them). */
export function sembrar(): Semilla[] {
  return Array.from({ length: AGUA.semillas }, () => [Math.random(), Math.random(), Math.random(), Math.random()] as const);
}

function espuma(g: CanvasRenderingContext2D, gotas: readonly Semilla[], estado: EstadoAgua, x: number, y: number, h: number, periodo: number, desfase: number): void {
  if (estado.espuma <= 0) return;
  const fase = faseArrecife(estado.t, periodo, desfase);
  const fuerza = fuerzaEspuma(fase);
  if (fuerza < 0.001) return;
  g.save();
  g.translate(x, y);
  g.scale(x < 160 ? 1 : -1, 1);
  g.fillStyle = estado.noche ? '#d4edff' : '#f8ffff';
  const cuenta = cuentaGotas(estado.espuma);
  for (let j = 0; j < cuenta; j += 1) {
    const semilla = gotas[j];
    const gota = semilla ? gotaEspuma(semilla, fase, h) : null;
    if (!gota) continue;
    g.globalAlpha = gota.alfa;
    g.beginPath();
    g.ellipse(gota.x, gota.y, gota.rx, gota.ry, gota.giro, 0, Math.PI * 2);
    g.fill();
  }
  const bruma = g.createRadialGradient(0, 0, 0, 0, 0, h);
  bruma.addColorStop(0, '#ebfaffc9');
  bruma.addColorStop(0.48, '#dff7ff63');
  bruma.addColorStop(1, '#dcf5ff00');
  g.globalAlpha = Math.min(1, (0.84 * fuerza * estado.espuma) / 100);
  g.translate(fase * 11, -h * fuerza * 0.21);
  g.scale(0.82, 0.24 + 0.42 * fuerza);
  g.fillStyle = bruma;
  g.fillRect(-h, -h, h * 2, h * 2);
  g.restore();
}

/**
 * One frame of the sea (`water()`): the coast frame redrawn row by row with the swell inside the sea's clip, the marine particles over
 * it, then the foam on the five reefs. The frame is cleared first, so the caller owns when to draw (never in reduced motion).
 */
export function pintarAgua(
  g: CanvasRenderingContext2D,
  costa: CanvasImageSource & { width: number; height: number },
  mar: Path2D,
  gotas: readonly Semilla[],
  estado: EstadoAgua,
  escala: number,
): void {
  g.setTransform(escala, 0, 0, escala, 0, 0);
  g.clearRect(0, 0, AGUA.ancho, AGUA.alto);
  g.save();
  g.clip(mar);
  const filaAlto = costa.height / AGUA.alto;
  for (let y = AGUA.filaInicial; y < AGUA.filaFinal; y += 1) {
    const fila = filaOleaje(y, estado.t, estado.intensidad);
    g.drawImage(costa, 0, fila.origenY * filaAlto, costa.width, filaAlto, fila.desplazamiento, y, AGUA.ancho, 1.1);
  }
  g.lineCap = 'round';
  for (let i = 0; i < AGUA.particulas; i += 1) {
    const semilla = gotas[i];
    if (!semilla) continue;
    const p = particulaMarina(semilla, estado.t, estado.intensidad, estado.noche);
    g.strokeStyle = p.color;
    g.globalAlpha = p.alfa;
    g.lineWidth = p.ancho;
    g.beginPath();
    g.moveTo(p.x, p.y);
    g.quadraticCurveTo(p.ctrlX, p.ctrlY, p.finX, p.finY);
    g.stroke();
  }
  g.restore();
  for (const [x, y, h, periodo, desfase] of ARRECIFES) espuma(g, gotas, estado, x, y, h, periodo, desfase);
  g.globalAlpha = 1;
}

/** Clears the water canvas (reduced motion, or a scene that is being released). */
export function limpiarAgua(g: CanvasRenderingContext2D, escala: number): void {
  g.setTransform(escala, 0, 0, escala, 0, 0);
  g.clearRect(0, 0, AGUA.ancho, AGUA.alto);
}
