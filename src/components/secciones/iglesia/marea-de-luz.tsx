'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { astros, type Astro, type Escena, type MezclaTrio } from '@/lib/atmosfera';
import { getEscena, subscribeEscena } from '@/lib/atmosfera-store';
import { LIENZO, RECORRIDO_CHILOE, perfilPorAncho } from '@/lib/recorrido-chiloe';
import {
  ASTRO,
  DESBEZADO,
  PARCHES,
  LIENZO_BAHO,
  PLUMA,
  TINTE_ALTURA,
  TITULO_COSTA,
  bancosDeBruma,
  crearAzar,
  crearRuido,
  esNoche,
  posicionBanco,
  tinteCielo,
  type BancoBruma,
} from '@/lib/marea-cielo';
import {
  ANCHO_HOJA,
  BASE_FUERZA,
  CAJA_HOJAS,
  ENFRIAMIENTO,
  RADIO_RAFAGA,
  pasoHoja,
  rafaga,
  sembrarHojas,
  transformacionHoja,
  type Hoja,
  type PuntoRafaga,
} from '@/lib/marea-hojas';
import { anchoCubierto, anchoFisico, elegirAncho, escalaDeFuente } from '@/lib/secciones-recursos';
import { useEscenaAnimable } from '@/components/secciones/use-escena-animable';

/**
 * Marea de luz — the live scene of the iglesia band (banda2, after Proyectos — odd/tasks/bandas-secciones.md T4b,
 * S16 §7, faithful to design/bandas-secciones/entrega-chiloe-v2/referencia.html `sea` with i = 1): the mixed sky of the
 * three paintings, the printed sun and moon hidden under cloud patches, the live sun and moon of
 * `atmosfera.astros(…, 1)`, the bruma falling in independent banks, and 36/16 leaves that part around the pointer.
 *
 * Contract (S17, the e2e test this): the server still underneath stays (CLS 0, serves without JS); this unit mounts its
 * four canvases inside the band when the images are ready, and drives everything from the one atmosphere clock
 * (`atmosfera-store`, no clock of its own — a `requestAnimationFrame` here is only the animation loop of the particles,
 * gated by `useEscenaAnimable` when the band is offscreen or the tab hidden). Reduced motion: one static frame, redrawn
 * on manual hour changes. React never renders per frame; the leaves move by two style writes. The interaction never
 * blocks clicks, vertical scroll or touch navigation: `touch-action: pan-y`, passive listeners, no preventDefault.
 */

const SELECTOR_BANDA = "[data-banda='banda2']";
/** The lab paints one stream for banks and leaves (seed 155 + 1): the banks consume it first. */
const SEMILLA = 156;

type MotorMarea = {
  setMovimiento: (animable: boolean, reducida: boolean) => void;
  destruir: () => void;
};

/** The inks of one live astro (sun or moon) — the lab's glow gradient stops, radius and disc fill. */
type TintaAstro = { radio: number; glow: number; nucleo: string; medio: string; disco: string };

const limitar = (x: number): number => Math.min(1, Math.max(0, x));

/** One plume tile of the bruma: 224 × 104 of seeded fbm noise (the lab's `plume`), drawn once per tile. */
function crearPluma(semilla: number, ruido: (x: number, y: number) => number, contexto: (lienzo: HTMLCanvasElement) => CanvasRenderingContext2D): HTMLCanvasElement {
  const tile = document.createElement('canvas');
  tile.width = PLUMA.w;
  tile.height = PLUMA.h;
  const g = contexto(tile);
  const mapa = g.createImageData(PLUMA.w, PLUMA.h);
  for (let j = 0; j < PLUMA.h; j += 1) {
    for (let i = 0; i < PLUMA.w; i += 1) {
      const u = i / (PLUMA.w / 2) - 1;
      const v = j / (PLUMA.h / 2) - 1;
      const x = i / 35 + semilla;
      const y = j / 35 + semilla;
      const warp = ruido(x * 0.7, y * 0.8) * 1.9;
      const n =
        0.48 * ruido(x + warp, y - warp) + 0.27 * ruido(x * 2, y * 2 + warp) + 0.16 * ruido(x * 4 + warp, y * 4) + 0.09 * ruido(x * 9, y * 9);
      const d = limitar(1 - u * u - v * v);
      const f = limitar((n - 0.27) * 2.15) * d * d;
      const p = (j * PLUMA.w + i) * 4;
      mapa.data[p] = 212 + 43 * n;
      mapa.data[p + 1] = 221 + 34 * n;
      mapa.data[p + 2] = 235 + 20 * n;
      mapa.data[p + 3] = 255 * f;
    }
  }
  g.putImageData(mapa, 0, 0);
  return tile;
}

function crearMotor(banda: HTMLElement): MotorMarea {
  const { w: W, h: H } = LIENZO.lienzo.iglesia;
  const medio = window.matchMedia('(max-width: 900px)');
  let movil = medio.matches;
  // The file by what the painting takes on screen (the band covered by the 1440 × 618 painting, × density) within the memory cap, and the
  // ONE factor from the lab's 1440 × 618 to that file (T2c). Every canvas of the lab space is `k` times finer and drawn through a scale of
  // `k`, so the patches, the shore mask and the feathers keep their lab coordinates. The canvases show the WHOLE painting and the
  // stylesheet frames it with the same `object-fit: cover` and `object-position` as the stills (iglesia-bahia.css): one frame per layer.
  const anchoFuente = elegirAncho({
    escena: 'iglesia',
    perfil: movil ? 'mobile' : 'desktop',
    anchoNecesario: anchoFisico(anchoCubierto({ w: banda.clientWidth, h: banda.clientHeight }, W / H), window.devicePixelRatio),
  });
  const k = escalaDeFuente('iglesia', anchoFuente);
  const PW = Math.round(W * k);
  const PH = Math.round(H * k);
  banda.dataset.fuente = String(anchoFuente);

  const contexto = (lienzo: HTMLCanvasElement): CanvasRenderingContext2D => {
    const g = lienzo.getContext('2d');
    if (!g) throw new Error('Marea de luz: el contexto 2d no está disponible');
    return g;
  };

  const crearPlano = (clase: string, ancho: number, alto: number): HTMLCanvasElement => {
    const lienzo = document.createElement('canvas');
    lienzo.width = ancho;
    lienzo.height = alto;
    lienzo.className = clase;
    lienzo.setAttribute('aria-hidden', 'true');
    banda.append(lienzo);
    return lienzo;
  };

  // The four planes of the lab, in paint order: the sky, the far bruma, the coast, the near bruma (the CSS stacks them).
  const cielo = crearPlano('cielo', PW, PH);
  const vaho = crearPlano('vaho', LIENZO_BAHO.w, LIENZO_BAHO.h);
  const costa = crearPlano('costa', PW, PH);
  const vahoCerca = crearPlano('vaho cerca', LIENZO_BAHO.w, LIENZO_BAHO.h);
  const gCielo = contexto(cielo);
  const gVaho = contexto(vaho);
  const gCosta = contexto(costa);
  gCielo.setTransform(k, 0, 0, k, 0, 0);
  gCosta.setTransform(k, 0, 0, k, 0, 0);
  const gVahoCerca = contexto(vahoCerca);

  // The three paintings with their printed-disk patches (day, night; the atardecer carries none). They compose once;
  // the hour changes only re-mix them into the sky and the coast.
  const capas = (
    [
      { estado: 'dia', parche: PARCHES.dia },
      { estado: 'noche', parche: PARCHES.noche },
      { estado: 'atardecer', parche: null },
    ] as const
  ).map(({ estado, parche }) => {
    const canvas = document.createElement('canvas');
    canvas.width = PW;
    canvas.height = PH;
    const ctx = contexto(canvas);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    return { estado, parche, canvas, ctx, lista: false };
  });
  // mezclaTrio speaks day → atardecer → night over the layer canvases [dia, noche, atardecer].
  const indiceTrio = (base: 0 | 1): { primero: number; encima: number } =>
    base === 0 ? { primero: 0, encima: 2 } : { primero: 2, encima: 1 };

  // The one stream of the lab: banks, then leaves.
  const azar = crearAzar(SEMILLA);
  const bancos: BancoBruma[] = bancosDeBruma(azar);
  const ruido = crearRuido();
  const plumas = PLUMA.semillas.map((semilla) => crearPluma(semilla, ruido, contexto));

  const totalHojas = Math.max(
    RECORRIDO_CHILOE.profiles.desktop.leaves.countPerBand,
    RECORRIDO_CHILOE.profiles.mobile.leaves.countPerBand,
  );
  const elementosHoja: HTMLElement[] = [];
  for (let n = 0; n < totalHojas; n += 1) {
    const el = document.createElement('i');
    el.className = 'hoja';
    el.setAttribute('aria-hidden', 'true');
    el.style.setProperty('--w', `${ANCHO_HOJA.escritorio(n)}px`);
    banda.append(el);
    elementosHoja.push(el);
  }

  let perfil = RECORRIDO_CHILOE.profiles[perfilPorAncho(window.innerWidth)];
  let caja = movil ? CAJA_HOJAS.movil : CAJA_HOJAS.escritorio;
  let hojas: Hoja[] = [];

  let seconds = 0;
  let drop = 0;
  let prev = 0;
  let raf = 0;
  let ultimaBruma = -1;
  let listo = false;
  let pintada = '';
  let nochePintada: boolean | null = null;
  let escenaActual: Escena | null = null;
  let animableActual = false;
  let reducidaActual = false;
  let viento: PuntoRafaga | null = null;
  let contadorRafaga = 0;
  let contadorFotogramas = 0;

  const ponerAtributo = (nombre: string, valor: string | null): void => {
    if (valor === null) banda.removeAttribute(nombre);
    else banda.setAttribute(nombre, valor);
  };

  const setConteo = (): void => {
    const conteo = perfil.leaves.countPerBand;
    elementosHoja.forEach((el, n) => el.toggleAttribute('hidden', n >= conteo));
    banda.setAttribute('data-hojas', String(conteo));
  };

  const sembrar = (): void => {
    movil = medio.matches;
    perfil = RECORRIDO_CHILOE.profiles[perfilPorAncho(window.innerWidth)];
    caja = movil ? CAJA_HOJAS.movil : CAJA_HOJAS.escritorio;
    viento = null;
    hojas = sembrarHojas(azar, elementosHoja.length, movil);
    setConteo();
  };

  const taparDisco = (g: CanvasRenderingContext2D, parche: { x: number; y: number; r: number; dx: number }): void => {
    const { x, y, r, dx: dxNube } = parche;
    const mascara = document.createElement('canvas');
    mascara.width = Math.round(r * 2 * k);
    mascara.height = Math.round(r * 2 * k);
    const m = contexto(mascara);
    // The source rectangle is in pixels of the painting canvas (k per lab unit); the feather is drawn in lab units.
    m.drawImage(g.canvas, (x - r + dxNube) * k, (y - r) * k, r * 2 * k, r * 2 * k, 0, 0, mascara.width, mascara.height);
    m.scale(k, k);
    m.globalCompositeOperation = 'destination-in';
    const fundido = m.createRadialGradient(r, r, r * 0.47, r, r, r);
    fundido.addColorStop(0, '#fff');
    fundido.addColorStop(1, 'transparent');
    m.fillStyle = fundido;
    m.fillRect(0, 0, r * 2, r * 2);
    g.drawImage(mascara, x - r, y - r, r * 2, r * 2);
  };

  const desbezado = (g: CanvasRenderingContext2D, frente: boolean): void => {
    g.globalCompositeOperation = 'destination-in';
    const mascara = g.createLinearGradient(0, 0, 0, H);
    for (const [pos, alfa] of DESBEZADO(frente)) mascara.addColorStop(pos, `rgba(0, 0, 0, ${alfa})`);
    g.fillStyle = mascara;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
  };

  const pintarEscena = (g: CanvasRenderingContext2D, mezcla: MezclaTrio): void => {
    g.clearRect(0, 0, W, H);
    g.globalAlpha = 1;
    const { primero, encima } = indiceTrio(mezcla.base);
    const capaPrimera = capas[primero];
    const capaEncima = capas[encima];
    if (!capaPrimera?.lista || !capaEncima?.lista) return;
    g.drawImage(capaPrimera.canvas, 0, 0, W, H);
    if (mezcla.alpha > 0) {
      g.globalAlpha = mezcla.alpha;
      g.drawImage(capaEncima.canvas, 0, 0, W, H);
      g.globalAlpha = 1;
    }
  };

  const pintarAstro = (g: CanvasRenderingContext2D, astro: Astro, tinta: TintaAstro): void => {
    if (!astro) return;
    g.save();
    g.translate(astro.x, astro.y);
    g.globalAlpha = astro.alfa;
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, tinta.glow);
    glow.addColorStop(0, tinta.nucleo);
    glow.addColorStop(0.24, tinta.medio);
    glow.addColorStop(1, 'transparent');
    g.fillStyle = glow;
    g.fillRect(-200, -200, 400, 400);
    g.fillStyle = tinta.disco;
    g.beginPath();
    g.arc(0, 0, tinta.radio, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };

  const bruma = (): void => {
    gVaho.clearRect(0, 0, LIENZO_BAHO.w, LIENZO_BAHO.h);
    gVahoCerca.clearRect(0, 0, LIENZO_BAHO.w, LIENZO_BAHO.h);
    const noche = esNoche(escenaActual?.hora ?? 12);
    const densidad = perfil.mist.densityPercent;
    for (const banco of bancos) {
      const pluma = plumas[banco.shape];
      if (!pluma) continue;
      const pos = posicionBanco(banco, seconds, drop, noche, densidad);
      const g = banco.z === 0 ? gVaho : gVahoCerca;
      g.save();
      g.translate(pos.x, pos.y);
      g.rotate(pos.rotacion);
      g.globalAlpha = pos.alfa;
      g.drawImage(pluma, -pos.w * 0.5, -pos.h * 0.5, pos.w, pos.h);
      g.restore();
    }
    ultimaBruma = seconds;
  };

  const escribirHoja = (el: HTMLElement, hoja: Hoja, dt: number): void => {
    const paso = pasoHoja(hoja, dt, seconds, caja.w, caja.h);
    el.style.opacity = String(paso.opacidad);
    el.style.transform = transformacionHoja(paso, hoja.depth);
  };

  const pintar = (e: Escena | null): void => {
    if (!e || !listo) return;
    escenaActual = e;
    const firma = `${e.hora}|${movil}`;
    if (firma === pintada) return;
    pintada = firma;
    // Cielo: the mixed trio, the warm wash, the live sun and moon, the fade into the sections.
    pintarEscena(gCielo, e.mezcla);
    const tinte = tinteCielo(e.fase);
    const lavado = gCielo.createLinearGradient(0, 0, 0, TINTE_ALTURA);
    lavado.addColorStop(0, `rgba(${tinte.rgb[0]}, ${tinte.rgb[1]}, ${tinte.rgb[2]}, ${tinte.alfa})`);
    lavado.addColorStop(1, 'transparent');
    gCielo.fillStyle = lavado;
    gCielo.fillRect(0, 0, W, TINTE_ALTURA);
    const { sol, luna } = astros(e.hora, 1);
    pintarAstro(gCielo, sol, ASTRO.sol);
    pintarAstro(gCielo, luna, ASTRO.luna);
    // Testable state (T4b): the live astros in canvas coordinates, present only while their alpha is over zero.
    ponerAtributo('data-astro-sol', sol ? `${sol.x.toFixed(1)},${sol.y.toFixed(1)}` : null);
    ponerAtributo('data-astro-luna', luna ? `${luna.x.toFixed(1)},${luna.y.toFixed(1)}` : null);
    const noche = esNoche(e.hora);
    ponerAtributo('data-noche', noche ? 'true' : 'false');
    if (nochePintada !== noche) {
      nochePintada = noche;
      if (listo) bruma(); // the bruma drops to ×0.72 the moment the lab calls it night
    }
    desbezado(gCielo, false);
    // Costa: the same mixed frame, cropped to the shore, feathered, parallax rides on the CSS transform.
    pintarEscena(gCosta, e.mezcla);
    gCosta.globalCompositeOperation = 'destination-in';
    const titulo = gCosta.createLinearGradient(0, 0, 0, H);
    titulo.addColorStop(TITULO_COSTA.desde, 'transparent');
    titulo.addColorStop(TITULO_COSTA.hasta, '#fff');
    gCosta.fillStyle = titulo;
    gCosta.fillRect(0, 0, W, H);
    gCosta.globalCompositeOperation = 'source-over';
    desbezado(gCosta, true);
  };

  const paso = (now: number): void => {
    raf = 0;
    const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0;
    prev = now;
    seconds += dt;
    drop += dt * perfil.mist.fallSpeedMultiplier;
    if (seconds - ultimaBruma > 0.041) bruma();
    elementosHoja.forEach((el, n) => {
      const hoja = hojas[n];
      if (!hoja || el.hidden) return;
      escribirHoja(el, hoja, dt);
    });
    contadorFotogramas += 1;
    banda.setAttribute('data-tick', String(contadorFotogramas));
    raf = requestAnimationFrame(paso);
  };

  const animar = (): void => {
    if (!raf) raf = requestAnimationFrame(paso);
  };

  const reposar = (): void => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    prev = 0;
  };

  /** Reduced motion: one static frame — the sky, one render of the bruma, the leaves at rest — redrawn on manual hour
   *  changes by the subscription, never animated. */
  const cuadroEstatico = (): void => {
    pintar(getEscena());
    if (!listo) return;
    bruma();
    elementosHoja.forEach((el, n) => {
      const hoja = hojas[n];
      if (!hoja || el.hidden) return;
      escribirHoja(el, hoja, 0);
    });
  };

  const rafagaEvento = (e: PointerEvent): void => {
    if (reducidaActual || !animableActual) return;
    const cajaBanda = banda.getBoundingClientRect();
    const x = ((e.clientX - cajaBanda.left) * caja.w) / cajaBanda.width;
    const y = ((e.clientY - cajaBanda.top) * caja.h) / cajaBanda.height;
    const a = viento && e.timeStamp - viento.t < 100 ? viento : { x, y, t: e.timeStamp - 16 };
    const radius = movil ? RADIO_RAFAGA.movil : RADIO_RAFAGA.escritorio;
    const base = movil ? BASE_FUERZA.movil : BASE_FUERZA.escritorio;
    let toco = false;
    elementosHoja.forEach((el, n) => {
      const hoja = hojas[n];
      if (!hoja || el.hidden) return;
      const fuerza = rafaga(hoja, a, { x, y, t: e.timeStamp }, radius, perfil.leaves.pointerForceMultiplier, seconds, base);
      if (!fuerza) return;
      hoja.vx += fuerza.dvx;
      hoja.vy += fuerza.dvy;
      hoja.spin += fuerza.dspin;
      hoja.cool = seconds + ENFRIAMIENTO;
      toco = true;
    });
    viento = { x, y, t: e.timeStamp };
    if (toco) banda.setAttribute('data-rafaga', String((contadorRafaga += 1)));
  };

  const alMover = (e: PointerEvent): void => {
    if (reducidaActual) return;
    rafagaEvento(e);
    const cajaBanda = banda.getBoundingClientRect();
    banda.style.setProperty('--px', `${((e.clientX - cajaBanda.left) / cajaBanda.width - 0.5) * 14}px`);
    banda.style.setProperty('--py', `${((e.clientY - cajaBanda.top) / cajaBanda.height - 0.5) * 7}px`);
  };

  const alSalir = (): void => {
    viento = null;
    banda.style.setProperty('--px', '0px');
    banda.style.setProperty('--py', '0px');
  };

  // The three paintings load once, the first time the band is in view (the lazy contract of the stills): they compose
  // their canvases once — patch over the printed disks included — and the hour changes only re-mix them.
  let cargaIniciada = false;
  let cancelarCarga: (() => void) | null = null;
  const cargarPinturasUnaVez = (): void => {
    if (cargaIniciada) return;
    cargaIniciada = true;
    const ancho = anchoFuente;
    let vigente = true;
    const imagenes: HTMLImageElement[] = [];
    Promise.all(
      capas.map(async (capa) => {
        const img = new Image();
        img.alt = '';
        img.decoding = 'async';
        imagenes.push(img);
        img.src = `/secciones/iglesia-${capa.estado}-${ancho}.avif`;
        try {
          await img.decode();
        } catch {
          img.src = `/secciones/iglesia-${capa.estado}-${ancho}.webp`;
          await img.decode();
        }
        if (!vigente) return;
        capa.ctx.drawImage(img, 0, 0, W, H);
        if (capa.parche) taparDisco(capa.ctx, capa.parche);
        capa.lista = true;
      }),
    )
      .then(() => {
        if (!vigente) return;
        listo = true;
        banda.setAttribute('data-lista', 'true');
        pintada = '';
        pintar(getEscena());
        if (reducidaActual) cuadroEstatico();
        else if (animableActual) animar();
      })
      .catch(() => {
        // A painting that fails keeps the server still underneath (never a blank band).
      });
    cancelarCarga = () => {
      vigente = false;
      for (const img of imagenes) img.src = '';
      for (const capa of capas) {
        capa.lista = false;
        capa.ctx.clearRect(0, 0, W, H);
      }
      listo = false;
      banda.removeAttribute('data-lista');
    };
  };

  banda.addEventListener('pointermove', alMover, { passive: true });
  banda.addEventListener('pointerdown', rafagaEvento, { passive: true });
  banda.addEventListener('pointerleave', alSalir, { passive: true });
  const alCambiarMedio = (): void => {
    sembrar();
    pintada = ''; // the crop changed: repaint even at the same hour
    pintar(getEscena());
  };
  medio.addEventListener('change', alCambiarMedio);

  const quitarSuscripcion = subscribeEscena(() => pintar(getEscena()));

  sembrar();

  return {
    setMovimiento(animable, reducida) {
      animableActual = animable;
      reducidaActual = reducida;
      if (animable) cargarPinturasUnaVez();
      if (reducida || !animable) {
        reposar();
        if (reducida) cuadroEstatico();
      } else {
        animar();
      }
    },
    destruir() {
      cancelarCarga?.();
      quitarSuscripcion();
      reposar();
      medio.removeEventListener('change', alCambiarMedio);
      banda.removeEventListener('pointermove', alMover);
      banda.removeEventListener('pointerdown', rafagaEvento);
      banda.removeEventListener('pointerleave', alSalir);
      for (const el of [cielo, vaho, costa, vahoCerca, ...elementosHoja]) el.remove();
      for (const nombre of ['data-astro-sol', 'data-astro-luna', 'data-noche', 'data-hojas', 'data-rafaga', 'data-tick', 'data-lista', 'data-fuente']) {
        banda.removeAttribute(nombre);
      }
      banda.style.removeProperty('--px');
      banda.style.removeProperty('--py');
    },
  };
}

/** The scene unit of banda2 (S17): renders nothing itself — it mounts its canvases inside the band the server painted
 *  (`BandaStill`, rendered beside this component by iglesia-bahia.tsx) and drives them from the one atmosphere clock. */
export function MareaDeLuz(): null {
  const bandaRef = useRef<HTMLElement | null>(null);
  const motorRef = useRef<MotorMarea | null>(null);

  // The band exists in the server HTML: find it before the passive effects of the shared pause hook run.
  useLayoutEffect(() => {
    bandaRef.current = document.querySelector<HTMLElement>(SELECTOR_BANDA);
  }, []);

  const { animable, reducida } = useEscenaAnimable(bandaRef);

  useEffect(() => {
    const banda = bandaRef.current;
    if (!banda) return;
    const motor = crearMotor(banda);
    motorRef.current = motor;
    return () => {
      motor.destruir();
      motorRef.current = null;
    };
  }, []);

  // The shared pause hook re-runs this on every visibility flip; the engine loads the paintings on the first in-view
  // frame and decides between the rAF loop, rest and the static frame.
  useEffect(() => {
    motorRef.current?.setMovimiento(animable, reducida);
  }, [animable, reducida]);

  return null;
}
