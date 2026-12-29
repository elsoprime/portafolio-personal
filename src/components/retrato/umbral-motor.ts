import type { Eleccion } from '@/lib/retrato-alterno';
import { acotar, auraDesplazada, easeMarea, LAB, poseRetrato } from '@/lib/retrato-umbral';
import { costura, marea, type Caja } from './umbral-dibujo';

/**
 * The engine of the «Umbral de marea» (bandas-secciones T5b; `umbral()` of referencia.html L906-955): the 3D pose that follows the
 * pointer, the sheen, the hover seam, the idle sweep every 4.7 s and the 1430 ms tide that changes the photo. It lives outside React:
 * one requestAnimationFrame while the block is in view and the tab is visible, no state per frame, every listener and observer released
 * by `liberar()`. The real <img> stays under the canvas; the canvas only draws the effect, and while the tide runs the <img> is hidden
 * (`data-transicion` on the figure) so the two photos never add up.
 */

export type FuenteRetrato = { src: string; srcSet?: string; sizes?: string };

export type OpcionesMotor = {
  /** Receives `--aura-x/-y` (the halo), `data-listo` (both photos decoded: the effect is armed) and `data-transicion` (the tide runs). */
  figura: HTMLElement;
  boton: HTMLButtonElement;
  lienzo: HTMLCanvasElement;
  /** The real <img> under the canvas. */
  base: HTMLImageElement;
  /** Main photo, then the alternate one. */
  fuentes: readonly [FuenteRetrato, FuenteRetrato];
  perfil: { tilt: number; duracion: number };
  eleccion: () => Eleccion;
  reducida: () => boolean;
};

export type MotorUmbral = {
  /** Starts the tide from the click (or the centre for the keyboard). `false` while a tide runs: the click is ignored, as in the lab. */
  iniciar: (clic: { detail: number; clientX: number; clientY: number }) => boolean;
  liberar: () => void;
};

const CICLO_IDLE = 4.7;

function cargarImagen(fuente: FuenteRetrato): Promise<HTMLImageElement> {
  const imagen = new Image();
  if (fuente.sizes) imagen.sizes = fuente.sizes;
  if (fuente.srcSet) imagen.srcset = fuente.srcSet;
  imagen.src = fuente.src;
  return imagen.decode().then(() => imagen);
}

/** The photo cropped to cover a w × h box, centred: what `object-fit: cover` shows. */
function recortar(imagen: HTMLImageElement, w: number, h: number): HTMLCanvasElement {
  const marco = document.createElement('canvas');
  marco.width = w;
  marco.height = h;
  const escala = Math.max(w / imagen.naturalWidth, h / imagen.naturalHeight);
  marco.getContext('2d')?.drawImage(imagen, (w - imagen.naturalWidth * escala) / 2, (h - imagen.naturalHeight * escala) / 2, imagen.naturalWidth * escala, imagen.naturalHeight * escala);
  return marco;
}

export function crearMotor(o: OpcionesMotor): MotorUmbral {
  const contexto = o.lienzo.getContext('2d');
  if (!contexto) return { iniciar: () => true, liberar: () => undefined };
  const g: CanvasRenderingContext2D = contexto;

  let liberado = false;
  let cargando = false;
  let listo = false;
  let visible = false;
  let imagenes: HTMLImageElement[] = [];
  let marcos: HTMLCanvasElement[] = [];
  let caja: Caja = { ancho: LAB.ancho, alto: LAB.alto };
  let escala = 1;
  let x = LAB.ancho * 0.7;
  let y = LAB.alto * 0.62;
  let dentro = false;
  let asentado = false;
  let inicio: number | null = null;
  let desde = 0;
  let cerrando = false;
  let acumulado = 0;
  let ultimo = 0;
  let pedido = 0;

  const indice = (eleccion: Eleccion): number => (eleccion === 'alterno' ? 1 : 0);

  function medir(): void {
    const w = o.boton.clientWidth;
    const h = o.boton.clientHeight;
    if (w === 0 || h === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    o.lienzo.width = Math.round(w * dpr);
    o.lienzo.height = Math.round(h * dpr);
    escala = o.lienzo.width / LAB.ancho;
    caja = { ancho: LAB.ancho, alto: (LAB.ancho * h) / w };
    marcos = imagenes.map((imagen) => recortar(imagen, o.lienzo.width, o.lienzo.height));
  }

  function limpiar(): void {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, o.lienzo.width, o.lienzo.height);
  }

  function pose(): void {
    const activo = dentro && !o.reducida();
    const u = x / caja.ancho;
    const v = y / caja.alto;
    o.boton.style.transform = activo ? poseRetrato(u, v, o.perfil.tilt) : 'none';
    const aura = auraDesplazada(u, v);
    o.figura.style.setProperty('--aura-x', activo ? `${aura.x}px` : '0px');
    o.figura.style.setProperty('--aura-y', activo ? `${aura.y}px` : '0px');
    o.boton.style.setProperty('--mx', `${u * 100}%`);
    o.boton.style.setProperty('--my', `${v * 100}%`);
  }

  function punto(evento: { clientX: number; clientY: number }): void {
    const r = o.boton.getBoundingClientRect();
    x = acotar((evento.clientX - r.left) / r.width) * caja.ancho;
    y = acotar((evento.clientY - r.top) / r.height) * caja.alto;
  }

  /** One frame; returns whether the loop should keep going. */
  function dibujar(ahora: number, forzar: boolean): boolean {
    if (!listo || !visible || document.hidden || cerrando) return false;
    if (o.reducida()) {
      limpiar();
      return false;
    }
    if (!forzar && ahora - ultimo < (inicio === null ? 42 : 14)) return true;
    if (ultimo && ahora - ultimo < 125) acumulado += ahora - ultimo;
    ultimo = ahora;
    const fase = acumulado * 0.001;
    limpiar();
    g.setTransform(escala, 0, 0, escala, 0, 0);
    if (inicio !== null) {
      const t = acotar((ahora - inicio) / o.perfil.duracion);
      const A = marcos[desde];
      const B = marcos[1 - desde];
      if (!A || !B) return false;
      if (t >= 1) {
        terminar(B);
        return true;
      }
      marea(g, A, B, caja, x, y, t);
      g.save();
      g.globalAlpha = 1 - easeMarea(t * 1.7);
      costura(g, A, B, caja, x, y, t * 0.51, true, false, fase, false);
      g.restore();
      return true;
    }
    const actual = indice(o.eleccion());
    const A = marcos[actual];
    const B = marcos[1 - actual];
    if (!A || !B || asentado) return true;
    const p = (fase % CICLO_IDLE) / CICLO_IDLE;
    const pulso = Math.sin(Math.PI * acotar(p * 2.1));
    if (dentro) {
      costura(g, A, B, caja, x, y, 0, true, true, fase, true);
    } else if (pulso > 0.01) {
      // The idle sweep: a narrow window of the other photo crosses the block now and then, like the lab's.
      g.save();
      g.globalAlpha = pulso * 0.61;
      costura(g, A, B, caja, (445 / LAB.ancho) * caja.ancho - p * 115, (394 / LAB.alto) * caja.alto, 0, true, true, fase, true);
      g.restore();
    }
    return true;
  }

  /** The tide is over: the last frame is B whole; the real <img> (already B) takes over once it is decoded, so nothing blinks. */
  function terminar(B: HTMLCanvasElement): void {
    g.drawImage(B, 0, 0, caja.ancho, caja.alto);
    inicio = null;
    cerrando = true;
    void o.base
      .decode()
      .catch(() => undefined)
      .then(() => {
        if (liberado) return;
        cerrando = false;
        delete o.figura.dataset.transicion;
        limpiar();
        despertar();
      });
  }

  function ciclo(ahora: number): void {
    pedido = 0;
    if (dibujar(ahora, false)) despertar();
  }
  function despertar(): void {
    if (!pedido && !liberado) pedido = requestAnimationFrame(ciclo);
  }

  function sincronizar(): void {
    pose();
    dibujar(performance.now(), true);
  }

  async function cargar(): Promise<void> {
    if (cargando) return;
    cargando = true;
    try {
      const cargadas = await Promise.all(o.fuentes.map(cargarImagen));
      if (liberado) return;
      imagenes = cargadas;
      medir();
      listo = marcos.length === 2;
      if (listo) o.figura.dataset.listo = '';
      sincronizar();
      despertar();
    } catch {
      // A photo that does not load: the toggle still works, without the effect.
    }
  }

  const alMover = (evento: PointerEvent): void => {
    if (inicio !== null || cerrando || evento.pointerType === 'touch') return;
    void cargar();
    punto(evento);
    dentro = true;
    pose();
    despertar();
  };
  const alSalir = (): void => {
    dentro = false;
    asentado = false;
    pose();
    despertar();
  };
  const alEnfocar = (): void => {
    void cargar();
    if (!o.boton.matches(':focus-visible')) return;
    dentro = true;
    x = caja.ancho * 0.68;
    y = caja.alto * 0.65;
    pose();
    despertar();
  };
  const alVisibilidad = (): void => despertar();

  o.boton.addEventListener('pointermove', alMover);
  o.boton.addEventListener('pointerleave', alSalir);
  o.boton.addEventListener('focus', alEnfocar);
  o.boton.addEventListener('blur', alSalir);
  document.addEventListener('visibilitychange', alVisibilidad);

  const vista = new IntersectionObserver((entradas) => {
    visible = entradas[entradas.length - 1]?.isIntersecting ?? false;
    if (visible) {
      void cargar();
      sincronizar();
      despertar();
    }
  });
  vista.observe(o.boton);
  const tamano = new ResizeObserver(() => {
    if (!listo) return;
    medir();
    sincronizar();
  });
  tamano.observe(o.boton);

  return {
    iniciar: (clic) => {
      if (inicio !== null || cerrando) return false;
      if (!listo || o.reducida()) return true;
      if (clic.detail) punto(clic);
      else {
        x = caja.ancho / 2;
        y = caja.alto * 0.48;
      }
      asentado = true;
      desde = indice(o.eleccion());
      inicio = performance.now();
      o.figura.dataset.transicion = '';
      despertar();
      return true;
    },
    liberar: () => {
      liberado = true;
      cancelAnimationFrame(pedido);
      vista.disconnect();
      tamano.disconnect();
      o.boton.removeEventListener('pointermove', alMover);
      o.boton.removeEventListener('pointerleave', alSalir);
      o.boton.removeEventListener('focus', alEnfocar);
      o.boton.removeEventListener('blur', alSalir);
      document.removeEventListener('visibilitychange', alVisibilidad);
      delete o.figura.dataset.transicion;
      delete o.figura.dataset.listo;
      o.boton.style.transform = '';
      limpiar();
      marcos = [];
      imagenes = [];
    },
  };
}
