'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { getEscena, subscribeEscena } from '@/lib/atmosfera-store';
import { ANCHO_FUENTE_BOSQUE, escalaBosque, fuentesBosque, NOMBRES_CAPA, PLANOS_ATRAS_ADELANTE, type Plano } from '@/lib/bosque-escena';
import { perfilPorAncho } from '@/lib/recorrido-chiloe';
import { useEscenaAnimable } from '../use-escena-animable';
import { crearBosque, type Bosque } from './bosque-motor';
import './bosque.css';

/** How far ahead of the viewport the three paintings start to load (they are lazy, like the stills). */
const ANTELACION = '800px 0px';

/** Where the canvases live: inside the band wrapper the server rendered (BandaStill, id banda1), once the page has hydrated. */
const bandaDelBosque = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-banda="banda1"]');
const sinSuscripcion = (): (() => void) => () => undefined;

function Ventana() {
  const ref = useRef<HTMLDivElement>(null);
  const motor = useRef<Bosque | null>(null);
  const { animable, reducida } = useEscenaAnimable(ref);

  useEffect(() => {
    const ventana = ref.current;
    if (!ventana) return;
    const planos = {} as Record<Plano, HTMLCanvasElement>;
    for (const n of PLANOS_ATRAS_ADELANTE) {
      const canvas = ventana.querySelector<HTMLCanvasElement>(`canvas[data-plane="${n}"]`);
      if (!canvas) return;
      planos[n] = canvas;
    }
    const anchoFuente = ANCHO_FUENTE_BOSQUE[perfilPorAncho(window.innerWidth)];
    const escala = escalaBosque({
      anchoFuente,
      anchoCss: ventana.clientWidth,
      dpr: window.devicePixelRatio,
      aspecto: ventana.clientWidth / Math.max(1, ventana.clientHeight),
    });
    const bosque = crearBosque({ ventana, planos, fuentes: fuentesBosque(anchoFuente), escala });
    motor.current = bosque;
    const aplicar = (): void => {
      const escena = getEscena();
      if (escena) bosque.luz(escena);
    };
    const parar = subscribeEscena(aplicar);
    aplicar();
    const cerca = new IntersectionObserver(
      ([entrada]) => {
        if (!entrada?.isIntersecting) return;
        cerca.disconnect();
        bosque.cargar();
      },
      { rootMargin: ANTELACION },
    );
    cerca.observe(ventana);
    return () => {
      cerca.disconnect();
      parar();
      bosque.destruir();
      motor.current = null;
    };
  }, []);

  useEffect(() => {
    motor.current?.estado({ animable, reducida });
  }, [animable, reducida]);

  return (
    <div ref={ref} className='bosque-ventana' data-bosque='esperando' data-movimiento='pausado'>
      {PLANOS_ATRAS_ADELANTE.map((n) => (
        <canvas key={n} data-plane={n} data-capa={NOMBRES_CAPA[n - 1]} aria-hidden='true' />
      ))}
      <div className='bosque-borde' />
    </div>
  );
}

/** Chiloé adentro's canvas scene (T4c): five plane canvases over the server still of banda1, driven by the one atmosphere. */
export function BosqueLienzo() {
  const banda = useSyncExternalStore(sinSuscripcion, bandaDelBosque, () => null);
  return banda ? createPortal(<Ventana />, banda) : null;
}
