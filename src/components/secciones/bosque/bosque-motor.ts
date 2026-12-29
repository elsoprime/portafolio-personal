import type { Escena } from '@/lib/atmosfera';
import {
  avanzarMovimiento,
  bancosBruma,
  BOSQUE_H,
  BOSQUE_W,
  cajaFisica,
  capaDePlano,
  CORTES,
  DT_MAXIMO,
  elipsesNiebla,
  GOTAS,
  inclinacionHojas,
  INTERVALO_PINTADO,
  PRESUPUESTO_LUZ_MS,
  NIEBLA,
  olaBahia,
  PLANOS_ATRAS_ADELANTE,
  posicionPlano,
  punteroNormalizado,
  REGION,
  transformCaja,
  type Movimiento,
  type Plano,
} from '@/lib/bosque-escena';
import { perfilPorAncho, RECORRIDO_CHILOE, type Perfil } from '@/lib/recorrido-chiloe';

/**
 * The woodland-in-a-bottle of banda1 (bandas-secciones T4c, S16 §8), a port of the approved lab (referencia.html L1054–1309) into an
 * imperative controller the React shell mounts once: five canvases (bay, forest, pudú, vegetation, glass) cut from the MIXED painting
 * with blurred even-odd masks, 2.5D parallax per plane, the glass drops, the leaves' split, the insect, the pudú's breathing and the
 * interior mist. No clock of its own for the hour: `luz()` receives every escena of the atmosphere controller (atmosfera-store.ts) and
 * re-exposes and re-lights the five buffers only when the atmospheric level changes (`expose`/`relight`), coalesced into the frame
 * loop. The loop is paused by the caller (`estado`: out of view, tab hidden) and absent with reduced motion (one static composed
 * frame, redrawn on a manual hour change). No React render per frame: the loop writes canvas pixels and inline transforms only.
 */

type Contexto = CanvasRenderingContext2D;
type Estado = { animable: boolean; reducida: boolean };

export type OpcionesBosque = {
  /** The scene box (pointer events, size, `data-*` state); its parent is the band. */
  ventana: HTMLElement;
  /** The five visible canvases by plane number. */
  planos: Record<Plano, HTMLCanvasElement>;
  /** The sixth canvas, under the five: the fixed, opaque, unmasked mix of the hour (the sky of the cuts) that only fills the gaps. */
  base: HTMLCanvasElement;
  /** Paintings day, atardecer, night: [avif, webp] URLs of each. */
  fuentes: readonly (readonly [string, string])[];
  /** Pixels per lab unit of every buffer (1 = the lab's 1914 × 822). */
  escala: number;
};

export type Bosque = {
  /** Every escena of the atmosphere controller; the first one starts the composition. */
  luz: (escena: Escena) => void;
  /** Pause contract of the shared hook: out of view or hidden tab → `animable` false; reduced motion → a static frame. */
  estado: (e: Estado) => void;
  /** Start loading the three paintings (called when the band nears the viewport). */
  cargar: () => void;
  destruir: () => void;
};

function contexto(canvas: HTMLCanvasElement, opciones?: CanvasRenderingContext2DSettings): Contexto {
  const g = canvas.getContext('2d', opciones);
  if (!g) throw new Error('Canvas 2D is not available');
  return g;
}

function superficie(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

async function cargarImagen([avif, webp]: readonly [string, string]): Promise<HTMLImageElement> {
  const imagen = new Image();
  const intentar = (url: string) =>
    new Promise<void>((resolve, reject) => {
      imagen.onload = () => resolve();
      imagen.onerror = () => reject(new Error(`No se pudo cargar ${url}`));
      imagen.src = url;
    });
  try {
    await intentar(avif);
  } catch {
    await intentar(webp);
  }
  await imagen.decode();
  return imagen;
}

const cederHilo = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

export function crearBosque({ ventana, planos, base, fuentes, escala }: OpcionesBosque): Bosque {
  const banda = ventana.parentElement;
  const W = BOSQUE_W;
  const H = BOSQUE_H;
  const TAU = 2 * Math.PI;
  const sw = Math.round(W * escala);
  const sh = Math.round(H * escala);

  let perfil: Perfil = RECORRIDO_CHILOE.profiles[perfilPorAncho(ventana.clientWidth)];
  const movimiento: Movimiento[] = PLANOS_ATRAS_ADELANTE.map(() => ({ time: 0, x: 0, y: 0 }));
  const movimientoDe = (n: Plano): Movimiento => movimiento[n - 1] ?? { time: 0, x: 0, y: 0 };

  type PlanoVivo = { canvas: HTMLCanvasElement; g: Contexto; buffer: HTMLCanvasElement };
  const vivos: Partial<Record<Plano, PlanoVivo>> = {};
  const plano = (n: Plano): PlanoVivo => {
    const p = vivos[n];
    if (!p) throw new Error(`Plano ${n} sin componer`);
    return p;
  };

  let imagenes: HTMLImageElement[] | null = null;
  let cargando = false;
  let escena: Escena | null = null;
  let iniciado = false;
  let listo = false;
  let destruido = false;
  let animable = false;
  let reducida = false;
  let sucia = false;
  let mix = Number.NaN;
  // The relight in slices (see `avanzarLuz`): -1 = none, 0 = the sky is next, 1…5 = the plane (back to front) to re-tint next.
  let ciclo = -1;
  let cicloMs = 0;
  let cicloPasoMax = 0;
  let proximoCiclo = 0;
  let raf = 0;
  let previous = 0;
  let elapsed = 0;
  let lastPaint = -1;
  let sobre = false;
  let px = 0;
  let py = 0;
  let aspecto = 1;
  const cajaPrevia = new Map<HTMLCanvasElement, string>();

  // The sky: the three paintings mixed BEFORE the masks (encargo §9), the source of every cut and of the live details. It is also the
  // fixed base of the scene: the very canvas the planes are cut from sits under them in the page, opaque, never moved, same texture and
  // same framing, so what the moving planes uncover is the same painting and not a gap («no es una sexta capa animada»).
  const cielo = base;
  cielo.width = sw;
  cielo.height = sh;
  const luzCielo = contexto(cielo, { alpha: false });
  const niebla = superficie(NIEBLA.w, NIEBLA.h);

  // Diagnostics (a few counters on the scene box, written rarely): what the e2e and the cost measurements read.
  let recomposiciones = 0;
  let recompMax = 0;
  let cuadros = 0;
  let pintadoTotal = 0;
  let pintadoMax = 0;
  const tiempo = (): number => performance.now();

  function exponer(): void {
    if (!escena || !imagenes) return;
    const { base, alpha } = escena.mezcla;
    const a = imagenes[base];
    const b = imagenes[base + 1];
    mix = escena.fase;
    luzCielo.globalAlpha = 1;
    if (a) luzCielo.drawImage(a, 0, 0, a.naturalWidth, a.naturalHeight, 0, 0, sw, sh);
    if (alpha > 0 && b) {
      luzCielo.globalAlpha = alpha;
      luzCielo.drawImage(b, 0, 0, b.naturalWidth, b.naturalHeight, 0, 0, sw, sh);
      luzCielo.globalAlpha = 1;
    }
  }

  function cortar(n: Plano, ruta: string, desenfoque: number): void {
    const mascara = superficie(sw, sh);
    const m = contexto(mascara);
    m.setTransform(escala, 0, 0, escala, 0, 0);
    m.fill(new Path2D(ruta), 'evenodd');
    const buffer = superficie(sw, sh);
    const p = contexto(buffer);
    p.filter = `blur(${desenfoque * escala}px)`;
    p.drawImage(mascara, 0, 0);
    p.filter = 'none';
    p.globalCompositeOperation = 'source-in';
    p.drawImage(cielo, 0, 0);
    const canvas = planos[n];
    canvas.width = sw;
    canvas.height = sh;
    const g = contexto(canvas);
    g.setTransform(escala, 0, 0, escala, 0, 0);
    g.drawImage(buffer, 0, 0, W, H);
    mascara.width = 0;
    vivos[n] = { canvas, g, buffer };
  }

  /** Re-tints one buffer with the freshly mixed sky and redraws its visible plane (the lab's `relight` loop body). The foliage's visible
   *  plane is not redrawn here: `hojas()` repaints it whole in the same frame. */
  function reentintar(n: Plano): void {
    const { g, buffer } = plano(n);
    const b = contexto(buffer);
    b.globalCompositeOperation = 'source-in';
    b.drawImage(cielo, 0, 0);
    b.globalCompositeOperation = 'source-over';
    if (n === 2) return;
    g.clearRect(0, 0, W, H);
    g.drawImage(buffer, 0, 0, W, H);
  }

  /**
   * One slice of the relight (`relight`, L1283–1293): first the sky is exposed (the trio mixed BEFORE the masks), then the five planes
   * are re-tinted back to front. The lab does all of it in one task; measured, that is ~50 ms (desktop) and ~160 ms (phone, 4× CPU) of
   * raster, so here the planes are re-tinted within a time budget per frame and the rest waits for the next one (a static frame, with
   * reduced motion, takes no budget). Returns true when the cycle is complete.
   */
  function avanzarLuz(presupuesto: number): boolean {
    const t0 = tiempo();
    let hecho = false;
    do {
      if (ciclo === 0) {
        exponer();
        ciclo = 1;
      } else {
        const n = PLANOS_ATRAS_ADELANTE[ciclo - 1];
        if (n) reentintar(n);
        ciclo += 1;
      }
      hecho = ciclo > PLANOS_ATRAS_ADELANTE.length;
    } while (!hecho && tiempo() - t0 < presupuesto);
    const paso = tiempo() - t0;
    cicloMs += paso;
    if (paso > cicloPasoMax) cicloPasoMax = paso;
    if (hecho) {
      ciclo = -1;
      sucia = escena !== null && escena.fase !== mix;
      recomposiciones += 1;
      if (cicloMs > recompMax) recompMax = cicloMs;
      ventana.dataset.luz = mix.toFixed(3);
      ventana.dataset.recomposiciones = String(recomposiciones);
      ventana.dataset.recomposicionMs = cicloMs.toFixed(2);
      ventana.dataset.recomposicionMax = recompMax.toFixed(2);
      ventana.dataset.recomposicionPaso = cicloPasoMax.toFixed(2);
    }
    return hecho;
  }

  function restaurar(n: Plano, l: number, t: number, w: number, h: number): Contexto {
    const { g, buffer } = plano(n);
    g.clearRect(l, t, w, h);
    g.drawImage(buffer, l * escala, t * escala, w * escala, h * escala, l, t, w, h);
    return g;
  }

  function brillo(g: Contexto, u: number, v: number, r: number, alfa: number, color: string): void {
    g.save();
    g.globalAlpha = alfa;
    const f = g.createRadialGradient(u, v, 0, u, v, r);
    f.addColorStop(0, color);
    f.addColorStop(1, 'transparent');
    g.fillStyle = f;
    g.fillRect(u - r, v - r, 2 * r, 2 * r);
    g.restore();
  }

  function cristal(t: number, x: number, y: number): void {
    const g = plano(1).g;
    for (const [u, v, r] of GOTAS) {
      restaurar(1, u - r * 2, v - r * 2, r * 4, r * 4);
      g.save();
      g.translate(u, v);
      g.scale(0.83, 1.1);
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.clip();
      g.globalAlpha = 0.73;
      g.drawImage(cielo, (u - r * 0.7 + x * 6) * escala, (v - r * 0.7 + y * 6) * escala, r * 1.4 * escala, r * 1.4 * escala, -r, -r, 2 * r, 2 * r);
      g.globalAlpha = 0.7;
      g.strokeStyle = '#d8fff9';
      g.lineWidth = 1.7;
      g.stroke();
      brillo(g, -r * 0.36 + x * r * 0.28, -r * 0.5 + y * r * 0.26, r * 0.46, 0.95, '#ffffff');
      brillo(g, r * 0.25, r * 0.73, r * 0.65, 0.55 + 0.22 * Math.sin(t + u), '#baf8ff');
      g.restore();
    }
  }

  function pudu(t: number, x: number): void {
    const [l, top, w, h] = REGION.pudu;
    const g = restaurar(3, l, top, w, h);
    g.save();
    g.beginPath();
    g.ellipse(674, 342, 83, 77, 0, 0, TAU);
    g.clip();
    g.translate(670, 392);
    g.rotate(0.026 * Math.sin(t * 1.24) + x * 0.065);
    g.scale(1.085, 1.085);
    g.drawImage(cielo, -670, -392, W, H);
    g.restore();
  }

  function insecto(t: number): void {
    const g = plano(2).g;
    g.save();
    g.beginPath();
    g.ellipse(1518, 656, 80, 53, -0.13, 0, TAU);
    g.clip();
    g.translate(1518 + Math.sin(t * 1.8) * 3, 656 + Math.sin(t * 2) * 1.5);
    g.rotate(0.027 * Math.sin(t * 2.1));
    g.scale(1.075, 1.075);
    g.drawImage(cielo, -1518, -656, W, H);
    g.restore();
    brillo(g, 1512 + Math.sin(t * 0.9) * 24, 636, 13, 0.37, '#a0fff0');
  }

  function hojas(t: number, x: number, y: number): void {
    const { g, buffer } = plano(2);
    g.clearRect(0, 0, W, H);
    for (const lado of [-1, 1] as const) {
      g.save();
      g.beginPath();
      g.rect(lado < 0 ? 0 : W / 2, 0, W / 2, H);
      g.clip();
      g.translate(W / 2, 0);
      g.rotate(-inclinacionHojas(t, x, y, lado));
      g.translate(-W / 2, 0);
      g.drawImage(buffer, 0, 0, W, H);
      if (lado === 1) insecto(t);
      g.restore();
    }
  }

  function bruma(t: number, bayTime: number): void {
    const fuerza = perfil.woodland.mist / 100;
    const [l, top, w, h] = REGION.bruma;
    const g = restaurar(4, l, top, w, h);
    g.save();
    g.beginPath();
    g.rect(l, top, w, h);
    g.clip();
    for (const banco of bancosBruma(t, fuerza)) {
      g.globalAlpha = banco.alfa;
      g.drawImage(niebla, banco.u - 270, banco.v - 74, 540, 148);
    }
    g.restore();
    const [ml, mt, mw, mh] = REGION.mar;
    const mar = restaurar(5, ml, mt, mw, mh);
    mar.save();
    mar.globalCompositeOperation = 'source-atop';
    const { ola, deriva } = olaBahia(bayTime);
    for (const u of [1332, 1353]) brillo(mar, u, 366, 10, 0.9 * (1 - ola), '#ffd692');
    mar.globalAlpha = Math.min(1, fuerza * ola * 1.34);
    mar.drawImage(niebla, 1116 + deriva * 144, 278, 435, 161);
    mar.drawImage(niebla, 1140 + deriva * 88, 307, 390, 120);
    mar.restore();
  }

  function dibujarNiebla(): void {
    const g = contexto(niebla);
    for (const e of elipsesNiebla()) {
      g.save();
      g.translate(e.u, e.v);
      g.scale(e.sx, e.sy);
      const relleno = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      relleno.addColorStop(0, `rgba(190,218,224,${e.alfa})`);
      relleno.addColorStop(1, 'rgba(156,187,208,0)');
      g.fillStyle = relleno;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    }
  }

  /** Puts a canvas in its box (css px that are whole physical pixels) and its transform. The scene is the visible rectangle: it clips. */
  function colocar(canvas: HTMLCanvasElement, p: ReturnType<typeof posicionPlano>): void {
    const caja = cajaFisica({ ancho: ventana.clientWidth, alto: ventana.clientHeight }, window.devicePixelRatio, sw / sh, p);
    const clave = `${caja.ancho}x${caja.alto}`;
    if (cajaPrevia.get(canvas) !== clave) {
      canvas.style.width = `${caja.ancho}px`;
      canvas.style.height = `${caja.alto}px`;
      cajaPrevia.set(canvas, clave);
    }
    canvas.style.transform = transformCaja(caja, p.giro);
  }

  function posicionar(): void {
    const swayTiempo = movimientoDe(2).time;
    for (const n of PLANOS_ATRAS_ADELANTE) {
      colocar(planos[n], posicionPlano(n, aspecto, movimientoDe(n), capaDePlano(perfil, n).depthPercent, swayTiempo));
    }
    // The base: the box of a plane at rest, whatever the parallax or the hour do.
    colocar(cielo, posicionPlano(1, aspecto, { time: 0, x: 0, y: 0 }, 100, 0));
  }

  function pintar(): void {
    const t0 = tiempo();
    const [a, b, c, d, e] = movimiento;
    if (!a || !b || !c || !d || !e) return;
    posicionar();
    cristal(a.time, a.x, a.y);
    hojas(b.time, b.x, b.y);
    pudu(c.time, c.x);
    bruma(d.time, e.time);
    const dt = tiempo() - t0;
    cuadros += 1;
    pintadoTotal += dt;
    if (dt > pintadoMax) pintadoMax = dt;
    if (cuadros % 10 === 1) {
      ventana.dataset.cuadros = String(cuadros);
      ventana.dataset.pintadoMs = (pintadoTotal / cuadros).toFixed(2);
      ventana.dataset.pintadoMax = pintadoMax.toFixed(2);
    }
  }

  const corre = (): boolean => listo && animable && !reducida && !destruido;
  /** The hour may be redrawn: in view, or static (a manual hour change with reduced motion redraws even so). */
  const puedeLuz = (): boolean => listo && !destruido && (reducida || animable);
  const hayLuz = (): boolean => puedeLuz() && (ciclo >= 0 || sucia);

  function programar(): void {
    if (raf || destruido || !listo) return;
    if (corre() || hayLuz()) raf = requestAnimationFrame(tick);
  }

  function tick(now: number): void {
    raf = 0;
    if (destruido || !listo) return;
    if (hayLuz() && (ciclo >= 0 || reducida || now >= proximoCiclo)) {
      if (ciclo < 0) {
        ciclo = 0;
        sucia = false;
        cicloMs = 0;
        cicloPasoMax = 0;
      }
      const completo = avanzarLuz(reducida ? Number.POSITIVE_INFINITY : PRESUPUESTO_LUZ_MS);
      pintar();
      lastPaint = elapsed;
      // Pacing: the next cycle waits as long as this one took, so the recomposition never takes more than half of the main thread.
      if (completo) proximoCiclo = now + cicloMs;
    }
    if (!corre()) {
      previous = 0;
      programar();
      return;
    }
    const dt = previous ? Math.min(DT_MAXIMO, (now - previous) / 1000) : 0;
    previous = now;
    elapsed += dt;
    const w = perfil.woodland;
    movimiento.forEach((m, i) => {
      const capa = w.layers[i];
      avanzarMovimiento(m, {
        paso: dt * (capa?.speedMultiplier ?? 1),
        sobre,
        inactivo: w.auto && !sobre,
        px,
        py,
        profundidad: w.depth,
        angulo: w.angle,
      });
    });
    if (elapsed - lastPaint > INTERVALO_PINTADO) {
      pintar();
      lastPaint = elapsed;
    } else posicionar();
    raf = requestAnimationFrame(tick);
  }

  function marcarEstado(): void {
    ventana.dataset.movimiento = reducida ? 'reducido' : animable ? 'activo' : 'pausado';
  }

  function alPuntero(event: PointerEvent): void {
    if (reducida) return;
    const caja = ventana.getBoundingClientRect();
    sobre = true;
    const p = punteroNormalizado(event.clientX, event.clientY, caja);
    px = p.x;
    py = p.y;
  }
  const alSalir = (): void => {
    sobre = false;
  };
  ventana.addEventListener('pointermove', alPuntero);
  ventana.addEventListener('pointerdown', alPuntero);
  ventana.addEventListener('pointerleave', alSalir);
  ventana.addEventListener('pointercancel', alSalir);

  const medida = new ResizeObserver(() => {
    perfil = RECORRIDO_CHILOE.profiles[perfilPorAncho(ventana.clientWidth)];
    aspecto = ventana.clientWidth / Math.max(1, ventana.clientHeight);
    if (listo) posicionar();
  });
  aspecto = ventana.clientWidth / Math.max(1, ventana.clientHeight);
  medida.observe(ventana);

  async function iniciar(): Promise<void> {
    if (iniciado || destruido || !imagenes || !escena) return;
    iniciado = true;
    const tiempos: string[] = [];
    const t0 = tiempo();
    exponer();
    tiempos.push(`cielo ${(tiempo() - t0).toFixed(0)}`);
    // One cut per turn of the event loop: five blurred masks in a row would be a long task.
    for (const corte of CORTES) {
      const tc = tiempo();
      cortar(corte.plano, corte.ruta, corte.desenfoque);
      tiempos.push(`p${corte.plano} ${(tiempo() - tc).toFixed(0)}`);
      await cederHilo();
      if (destruido) return;
    }
    dibujarNiebla();
    ventana.dataset.composicion = tiempos.join(' ');
    ventana.dataset.luz = mix.toFixed(3);
    listo = true;
    posicionar();
    ventana.dataset.bosque = 'listo';
    if (banda) banda.dataset.lienzo = 'listo';
    marcarEstado();
    // The hour may have moved while the cuts were made: the buffers hold the sky of `mix`.
    sucia = escena.fase !== mix;
    pintar();
    lastPaint = elapsed;
    programar();
  }

  return {
    luz(nueva) {
      escena = nueva;
      if (!listo) {
        void iniciar();
        return;
      }
      if (nueva.fase !== mix) {
        sucia = true;
        programar();
      }
    },
    estado(e) {
      animable = e.animable;
      reducida = e.reducida;
      if (!animable || reducida) previous = 0;
      marcarEstado();
      programar();
    },
    cargar() {
      if (cargando || destruido) return;
      cargando = true;
      ventana.dataset.bosque = 'cargando';
      Promise.all(fuentes.map(cargarImagen))
        .then((cargadas) => {
          if (destruido) return;
          imagenes = cargadas;
          return iniciar();
        })
        .catch(() => {
          if (!destruido) ventana.dataset.bosque = 'error';
        });
    },
    destruir() {
      destruido = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      medida.disconnect();
      ventana.removeEventListener('pointermove', alPuntero);
      ventana.removeEventListener('pointerdown', alPuntero);
      ventana.removeEventListener('pointerleave', alSalir);
      ventana.removeEventListener('pointercancel', alSalir);
      for (const n of PLANOS_ATRAS_ADELANTE) {
        const p = vivos[n];
        if (p) {
          p.buffer.width = 0;
          p.canvas.width = 0;
        }
      }
      cielo.width = 0;
      niebla.width = 0;
      imagenes = null;
      if (banda) delete banda.dataset.lienzo;
    },
  };
}
