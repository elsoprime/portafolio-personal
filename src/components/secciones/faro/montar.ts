import type { Estado } from '@/lib/atmosfera';
import { getEscena, subscribeEscena } from '@/lib/atmosfera-store';
import { anguloHaz, apuntarHaz, esNoche, MAR, nivelHaz, sombraFaro } from '@/lib/faro-escena';
import { LIENZO, RECORRIDO_CHILOE } from '@/lib/recorrido-chiloe';
import { anchoFisico, elegirAncho, escalaDeFuente, rutaDeFuente } from '@/lib/secciones-recursos';
import { dimensionesCosta, limpiarAgua, mezclarCosta, pintarAgua, sembrar, superficieAgua } from './dibujo';

/**
 * The scene unit of the Faro de Ancud (T4d, S16 §11, S17): over the server still of the band it lays the coast canvas (the mixed
 * frame of the trio), the dark haze behind the lantern, the water canvas (which samples that frame) and the beam, and it drives them
 * from the single atmosphere (atmosfera-store.ts: no clock of its own) and the pause contract of use-escena-animable.ts. One
 * requestAnimationFrame while the scene is in view, the tab visible and motion allowed; nothing renders in React per frame. The
 * lighthouse and the land are never redrawn after the mix — only the sea (its own clip) and the beam move.
 */

const TRIO: readonly Estado[] = ['dia', 'atardecer', 'noche'];
const SVG = 'http://www.w3.org/2000/svg';
/** The water redraws at most every 33 ms (the lab's `now - lastWater >= 33`). */
const CUADRO_AGUA_MS = 33;
/** The longest step of the clocks, so a frame after a stall does not jump (the lab's `Math.min(.07, …)`). */
const DT_MAXIMO = 0.07;
/** The scene loads its paintings this far before it comes into view. */
const MARGEN_CARGA = '600px 0px';

export type EstadoFaro = { animable: boolean; reducida: boolean };
export type EscenaFaro = { fijar: (estado: EstadoFaro) => void; liberar: () => void };

function capa<K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase: string): HTMLElementTagNameMap[K] {
  const elemento = document.createElement(etiqueta);
  elemento.className = `faro-capa ${clase}`;
  elemento.setAttribute('aria-hidden', 'true');
  return elemento;
}

function svg<K extends keyof SVGElementTagNameMap>(etiqueta: K, atributos: Record<string, string>): SVGElementTagNameMap[K] {
  const elemento = document.createElementNS(SVG, etiqueta);
  for (const [nombre, valor] of Object.entries(atributos)) elemento.setAttribute(nombre, valor);
  return elemento;
}

const parada = (offset: string, color: string, opacidad?: string): SVGStopElement =>
  svg('stop', { offset, 'stop-color': color, ...(opacidad === undefined ? {} : { 'stop-opacity': opacidad }) });

/** The beam and the lantern's glow (referencia.html L220–L232), in the 1440 × 810 composition of the section. */
function crearHaz(): { raiz: SVGSVGElement; baliza: SVGGElement; rayo: SVGPathElement; paradasRayo: SVGStopElement[] } {
  const { w, h } = LIENZO.lienzo.faro.seccion;
  const raiz = svg('svg', { viewBox: `0 0 ${w} ${h}`, fill: 'none', preserveAspectRatio: 'none', 'aria-hidden': 'true', class: 'faro-capa faro-haz' });
  const defs = svg('defs', {});
  const brillo = svg('radialGradient', { id: 'faro-brillo' });
  brillo.append(parada('0', '#fffacc'), parada('.12', '#ffda75', '.95'), parada('.46', '#ffc06c', '.28'), parada('1', '#ffc06c', '0'));
  const haz = svg('linearGradient', { id: 'faro-rayo' });
  const paradasRayo = [parada('0', '#fff6cb', '0'), parada('.76', '#fff1ae', '.18'), parada('1', '#fff3be', '.8')];
  haz.append(...paradasRayo);
  defs.append(brillo, haz);
  const baliza = svg('g', { class: 'faro-baliza' });
  const rayo = svg('path', { class: 'faro-rayo', fill: 'url(#faro-rayo)', d: 'M1032 191L-112 68V328L1032 205Z' });
  const foco = svg('circle', { class: 'faro-foco', cx: '1032', cy: '198', r: '88', fill: 'url(#faro-brillo)' });
  baliza.append(rayo, foco);
  raiz.append(defs, baliza);
  return { raiz, baliza, rayo, paradasRayo };
}

export function montarFaro(banda: HTMLElement, escena: HTMLElement): EscenaFaro | null {
  const costa = capa('canvas', 'faro-costa');
  const niebla = capa('div', 'faro-niebla');
  const lienzoMar = capa('canvas', 'faro-mar');
  const contextoCosta = costa.getContext('2d');
  const contextoMar = lienzoMar.getContext('2d');
  if (!contextoCosta || !contextoMar) return null;
  const gc: CanvasRenderingContext2D = contextoCosta;
  const gm: CanvasRenderingContext2D = contextoMar;
  const haz = crearHaz();
  banda.append(costa, niebla, lienzoMar, haz.raiz);
  // The file by what the stage paints on screen (the width of the layers, css × density) within the memory cap, and the one factor from
  // the lab's 620 × 349 water space to it (T2c): the coast frame and the sea are drawn at the source's own pixels.
  const movil = window.matchMedia('(max-width: 900px)');
  const anchoFuente = elegirAncho({
    escena: 'faro',
    perfil: movil.matches ? 'mobile' : 'desktop',
    anchoNecesario: anchoFisico(lienzoMar.getBoundingClientRect().width, window.devicePixelRatio),
  });
  const escalaAgua = escalaDeFuente('faro', anchoFuente);
  const dimensiones = dimensionesCosta(anchoFuente);
  costa.width = dimensiones.ancho;
  costa.height = dimensiones.alto;
  const superficie = superficieAgua(escalaAgua);
  lienzoMar.width = superficie.ancho;
  lienzoMar.height = superficie.alto;
  banda.dataset.fuente = String(anchoFuente);

  const trazoMar = new Path2D(MAR);
  const gotas = sembrar();
  const trio: Array<HTMLImageElement | null> = [null, null, null];
  const pedidas = new Set<number>();
  const perfil = () => RECORRIDO_CHILOE.profiles[movil.matches ? 'mobile' : 'desktop'];

  let vivo = true;
  let cerca = false;
  let estado: EstadoFaro = { animable: false, reducida: false };
  let sucio = true; // the coast canvas does not show the current mix yet
  let pintada = false; // the coast has been painted at least once: the water may sample it
  let firmaMezcla = '';
  // The server painted the shade of its own hour (faro-escena.tsx's <style>): only a different shade is written, so on load nothing changes.
  let firmaSombra = getComputedStyle(banda).getPropertyValue('--faro-sombra').trim();
  let nivel = 0;
  let t = 0;
  let barrido = 0;
  let angulo = 0;
  let objetivo: number | null = null;
  let ultimo = 0;
  let ultimoAgua = -1;
  let cuadros = 0;
  let frame = 0;

  const animando = (): boolean => vivo && estado.animable && !estado.reducida && pintada;

  function marcarAgua(): void {
    const valor = frame ? 'animada' : 'quieta';
    if (banda.dataset.agua !== valor) banda.dataset.agua = valor;
  }

  /** The painting of a state of the trio at the chosen width: AVIF first, WebP behind. */
  function pedir(i: number): void {
    const estadoPintura = TRIO[i];
    if (trio[i] || pedidas.has(i) || !estadoPintura) return;
    pedidas.add(i);
    const cargar = (formato: 'avif' | 'webp'): void => {
      const imagen = new Image();
      imagen.src = rutaDeFuente('faro', estadoPintura, anchoFuente, formato);
      imagen.decode().then(
        () => {
          if (!vivo) return;
          trio[i] = imagen;
          pintarCosta();
        },
        () => {
          if (vivo && formato === 'avif') cargar('webp');
        },
      );
    };
    cargar('avif');
  }

  /** The coast frame at the current visual hour (`tintSea`): the mix of the trio, only while the scene is in view and only when
   *  the mix changed; the paintings it needs are requested as soon as the scene is near. */
  function pintarCosta(): void {
    const actual = getEscena();
    if (!actual || !vivo) return;
    const { mezcla } = actual;
    if (cerca) {
      pedir(mezcla.base);
      if (mezcla.alpha > 0) pedir(mezcla.base + 1);
    }
    const firma = `${mezcla.base}:${mezcla.alpha.toFixed(3)}`;
    if (!estado.animable) {
      sucio = sucio || firma !== firmaMezcla;
      return;
    }
    if (!sucio && firma === firmaMezcla) return;
    if (!mezclarCosta(gc, trio, mezcla)) {
      sucio = true;
      return;
    }
    sucio = false;
    firmaMezcla = firma;
    pintada = true;
    banda.dataset.costa = firma;
    arrancar();
  }

  /** The beam, the lamp, the haze behind it and the island shade at the current visual hour (`paintSettings`). */
  function aplicarEscena(): void {
    const actual = getEscena();
    if (!actual || !vivo) return;
    const ajustes = perfil().lighthouse;
    const opacidad = nivelHaz(actual.haz, ajustes.beamMultiplier);
    const brillo = Math.max(1, ajustes.beamMultiplier);
    nivel = opacidad;
    haz.baliza.style.opacity = String(opacidad);
    haz.baliza.style.filter = brillo > 1 ? `brightness(${brillo})` : '';
    haz.baliza.style.display = opacidad > 0 ? '' : 'none';
    // The haze behind the lantern is part of the lamp: it rises with the beam (the lab's hard night switch would smudge the still-light dusk sky).
    niebla.style.opacity = String(opacidad);
    haz.paradasRayo.forEach((parada, i) => parada.setAttribute('stop-opacity', String(Math.min(1, (i === 0 ? 0 : i === 1 ? 0.18 : 0.8) * brillo))));
    const noche = String(esNoche(actual.hora));
    if (banda.dataset.noche !== noche) banda.dataset.noche = noche;
    const nivelTexto = opacidad.toFixed(3);
    if (banda.dataset.haz !== nivelTexto) banda.dataset.haz = nivelTexto;
    const sombra = sombraFaro(actual.fase);
    if (sombra !== firmaSombra) {
      firmaSombra = sombra;
      banda.style.setProperty('--faro-sombra', sombra);
    }
    pintarCosta();
  }

  function cuadro(ahora: number): void {
    frame = 0;
    if (!animando()) {
      ultimo = 0;
      marcarAgua();
      return;
    }
    const dt = ultimo ? Math.min(DT_MAXIMO, (ahora - ultimo) / 1000) : 0;
    ultimo = ahora;
    const oceano = perfil().ocean;
    t += dt * oceano.speedMultiplier;
    barrido += dt;
    angulo = anguloHaz(angulo, objetivo, barrido, dt);
    if (nivel > 0) haz.rayo.style.transform = `rotate(${angulo}rad)`;
    if (oceano.speedMultiplier > 0 && ahora - ultimoAgua >= CUADRO_AGUA_MS) {
      pintarAgua(gm, costa, trazoMar, gotas, { t, noche: banda.dataset.noche === 'true', intensidad: oceano.intensityPercent / 100, espuma: oceano.foamPercent }, escalaAgua);
      ultimoAgua = ahora;
      cuadros += 1;
      if (cuadros % 8 === 0) banda.dataset.cuadros = String(cuadros);
    }
    frame = requestAnimationFrame(cuadro);
  }

  function arrancar(): void {
    if (animando() && !frame) {
      frame = requestAnimationFrame(cuadro);
      marcarAgua();
    }
  }

  function apuntar(evento: PointerEvent): void {
    if (!animando()) return;
    const direccion = apuntarHaz(evento.clientX, evento.clientY, lienzoMar.getBoundingClientRect());
    if (direccion !== null) objetivo = direccion;
  }
  const soltar = (evento: PointerEvent): void => {
    if (evento.pointerType !== 'touch') objetivo = null;
  };
  const cancelar = (): void => {
    objetivo = null;
  };
  // Passive and non-blocking: the pointer only steers the beam; links, text selection and scrolling are untouched.
  escena.addEventListener('pointermove', apuntar, { passive: true });
  escena.addEventListener('pointerdown', apuntar, { passive: true });
  escena.addEventListener('pointerleave', soltar, { passive: true });
  escena.addEventListener('pointercancel', cancelar, { passive: true });

  const proximidad = new IntersectionObserver(
    ([entrada]) => {
      if (entrada?.isIntersecting && !cerca) {
        cerca = true;
        pintarCosta();
      }
    },
    { rootMargin: MARGEN_CARGA },
  );
  proximidad.observe(banda);
  const alCambiarPerfil = (): void => aplicarEscena();
  movil.addEventListener('change', alCambiarPerfil);
  const dejarDeSeguir = subscribeEscena(aplicarEscena);
  aplicarEscena();

  return {
    fijar(siguiente) {
      const eraReducida = estado.reducida;
      estado = siguiente;
      if (estado.reducida) {
        // Reduced motion: one static mixed frame, no wave and no sweep (the beam's level still follows the hour).
        haz.rayo.style.transform = 'none';
        angulo = 0;
        objetivo = null;
        if (!eraReducida) limpiarAgua(gm, escalaAgua);
      }
      if (estado.animable) pintarCosta();
      if (frame && !animando()) {
        cancelAnimationFrame(frame);
        frame = 0;
        ultimo = 0;
      }
      arrancar();
      marcarAgua();
    },
    liberar() {
      vivo = false;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      dejarDeSeguir();
      proximidad.disconnect();
      movil.removeEventListener('change', alCambiarPerfil);
      escena.removeEventListener('pointermove', apuntar);
      escena.removeEventListener('pointerdown', apuntar);
      escena.removeEventListener('pointerleave', soltar);
      escena.removeEventListener('pointercancel', cancelar);
      for (const nodo of [costa, niebla, lienzoMar, haz.raiz]) nodo.remove();
      costa.width = 0;
      lienzoMar.width = 0;
      trio.fill(null);
      for (const nombre of ['haz', 'noche', 'costa', 'agua', 'cuadros', 'fuente']) delete banda.dataset[nombre];
      banda.style.removeProperty('--faro-sombra');
    },
  };
}
