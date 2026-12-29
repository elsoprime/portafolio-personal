import { APLASTADO, easeMarea, radioMarea } from '@/lib/retrato-umbral';

/**
 * The drawing of the «Umbral de marea» — `tide`, `seam` and `ripple` of referencia.html L860-905, ported function by function. All the
 * distances are in the lab's reference units (560 px wide); the caller scales the context so any box looks the same. The frames are
 * the two photos already cropped to the box (cover), nothing here reads or writes the DOM.
 */

const TAU = Math.PI * 2;

export type Marco = CanvasImageSource;
/** The box in lab units. */
export type Caja = { ancho: number; alto: number };

function circulo(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.beginPath();
  g.arc(x, y, Math.max(0.01, r), 0, TAU);
}

/** The glowing cyan stroke of every edge (lab `line`). The shadow blur is in device pixels: scaled by the box's scale. */
function linea(g: CanvasRenderingContext2D, alfa: number, grosor = 2): void {
  g.save();
  g.shadowColor = '#65f8fc';
  g.shadowBlur = 12 * (g.canvas.width / 560);
  g.strokeStyle = `rgba(218,255,255,${alfa})`;
  g.lineWidth = grosor;
  g.stroke();
  g.restore();
}

/** Three flattened rings spreading from (x, y). */
function ondas(g: CanvasRenderingContext2D, x: number, y: number, r: number, alfa: number): void {
  g.save();
  g.translate(x, y);
  g.scale(1, APLASTADO);
  for (let j = 0; j < 3; j += 1) {
    circulo(g, 0, 0, r + j * 13);
    linea(g, alfa * (1 - j * 0.3), j === 0 ? 2.8 : 1.3);
  }
  g.restore();
}

function pintar(g: CanvasRenderingContext2D, marco: Marco, x: number, y: number, caja: Caja): void {
  g.drawImage(marco, x, y, caja.ancho, caja.alto);
}

/** The tide: B spreads over A inside an expanding ellipse seen through 11 lens bands, with 3 ripple rings on its edge. */
export function marea(g: CanvasRenderingContext2D, A: Marco, B: Marco, caja: Caja, x: number, y: number, t: number): void {
  const r = radioMarea(t, x, y, caja.ancho, caja.alto);
  pintar(g, A, 0, 0, caja);
  g.save();
  g.translate(x, y);
  g.scale(1, APLASTADO);
  circulo(g, 0, 0, r);
  g.clip();
  g.scale(1, 1 / APLASTADO);
  g.translate(-x, -y);
  pintar(g, B, 0, 0, caja);
  g.restore();
  for (let i = -5; i < 6; i += 1) {
    const rr = r + i * 6;
    if (rr < 8) continue;
    g.save();
    g.translate(x, y);
    g.scale(1, APLASTADO);
    g.beginPath();
    g.arc(0, 0, rr + 6.5, 0, TAU);
    g.arc(0, 0, rr, 0, TAU, true);
    g.clip('evenodd');
    const s = 1 + Math.cos(i * 0.68) * 0.053 * Math.sin(t * Math.PI);
    g.scale(s, s / APLASTADO);
    pintar(g, i < 0 ? B : A, -x, -y, caja);
    g.restore();
  }
  ondas(g, x, y, r, 0.83 * Math.sin(t * Math.PI));
}

/**
 * The seam: a wavy window of B travelling across A, edged by two glowing lines. `ventana` draws only the window (the idle sweep and
 * the hover, over the real <img> that already shows A); without it A is painted first (the transition, over a hidden <img>).
 */
export function costura(
  g: CanvasRenderingContext2D,
  A: Marco,
  B: Marco,
  caja: Caja,
  x: number,
  y: number,
  t: number,
  hibrido: boolean,
  hover: boolean,
  reloj: number,
  ventana: boolean,
): void {
  const ancho = hover ? 46 : easeMarea(t) * 750 + 3;
  const borde = (v: number, lado: number): number =>
    x + lado * (ancho + 12 * Math.sin(v * 0.019 + reloj) + 5 * Math.sin(v * 0.038 + reloj * 0.7)) + 22 * Math.sin(v * 0.011 + reloj) + 0.1 * (v - y);
  if (!ventana) pintar(g, A, 0, 0, caja);
  g.save();
  g.beginPath();
  for (let v = 0; v <= caja.alto; v += 5) g.lineTo(borde(v, -1), v);
  for (let v = caja.alto; v >= 0; v -= 5) g.lineTo(borde(v, 1), v);
  g.closePath();
  g.clip();
  pintar(g, B, 0, 0, caja);
  g.restore();
  for (const lado of [-1, 1]) {
    g.beginPath();
    for (let v = 0; v <= caja.alto; v += 5) g.lineTo(borde(v, lado), v);
    linea(g, hover ? 0.72 : 0.96, hover ? 1.6 : 3);
  }
  if (hibrido) ondas(g, x, y, hover ? 30 : 35 + easeMarea(t) * 490, hover ? 0.52 : 0.85 * (1 - t));
}
