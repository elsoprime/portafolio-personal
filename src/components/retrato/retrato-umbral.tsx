'use client';

import Image, { getImageProps } from 'next/image';
import { useEffect, useMemo, useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { almacenRetrato } from '@/lib/retrato-alterno';
import { perfilUmbral } from '@/lib/retrato-umbral';
import { crearMotor, type MotorUmbral } from './umbral-motor';
import { useEleccionRetrato } from './use-eleccion-retrato';
import './retrato-umbral.css';

/** The width / height attributes of the portrait everywhere (570 × 760 when the CMS does not say). */
const ANCHO_ATRIBUTO = 570;
const ALTO_ATRIBUTO = 760;

type Props = {
  /** `sobre-mi`: the figure of the section; `ficha`: the portrait of the Habitación's «Sobre mí» ficha. */
  variante: 'sobre-mi' | 'ficha';
  nombre: string;
  principal: string;
  alterna: string;
  /** width / height of the main photo (the CMS media): both photos are cover-fitted into that box, so swapping them moves nothing. */
  aspecto: number | undefined;
  sizes: string;
  /** The CMS knobs of the portrait (`--portrait-*`, `--mask-stop`), as in the single-photo figure. */
  estilo?: CSSProperties;
  /** The caption of the figure (`sobre-mi` only). */
  children?: ReactNode;
};

/**
 * The portrait when the CMS has a second photo (T5b, S16 §10): the block itself is the control — one real <button> with its name and
 * `aria-pressed`, no visible conventional button — and it plays the «Umbral de marea» (umbral-motor.ts) when chosen. The photo shown is
 * the remembered one (D3), the same here, in the Habitación's ficha and its photo frame. The <img> stays a real next/image; the canvas
 * only draws the effect. Without the second photo nothing here renders (the caller keeps the plain figure).
 */
export function RetratoUmbral({ variante, nombre, principal, alterna, aspecto, sizes, estilo, children }: Props) {
  const ancho = ANCHO_ATRIBUTO;
  const alto = Math.round(ancho / (aspecto ?? ANCHO_ATRIBUTO / ALTO_ATRIBUTO));
  const eleccion = useEleccionRetrato();
  const figuraRef = useRef<HTMLDivElement>(null);
  const botonRef = useRef<HTMLButtonElement>(null);
  const lienzoRef = useRef<HTMLCanvasElement>(null);
  const baseRef = useRef<HTMLImageElement>(null);
  const motorRef = useRef<MotorUmbral | null>(null);

  // The optimized files the browser picks for this box: the canvas decodes the same ones the <img> shows.
  const fuentes = useMemo(() => {
    const fuente = (src: string) => {
      const { props } = getImageProps({ src, alt: '', width: ancho, height: alto, sizes });
      return { src: props.src, srcSet: props.srcSet, sizes: props.sizes };
    };
    return [fuente(principal), fuente(alterna)] as const;
  }, [principal, alterna, ancho, alto, sizes]);

  useEffect(() => {
    const figura = figuraRef.current;
    const boton = botonRef.current;
    const lienzo = lienzoRef.current;
    const base = baseRef.current;
    if (!figura || !boton || !lienzo || !base) return;
    const motor = crearMotor({
      figura,
      boton,
      lienzo,
      base,
      fuentes,
      perfil: perfilUmbral(window.innerWidth),
      eleccion: almacenRetrato.get,
      reducida: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    });
    motorRef.current = motor;
    return () => {
      motor.liberar();
      motorRef.current = null;
    };
  }, [fuentes]);

  const alternar = (evento: MouseEvent<HTMLButtonElement>): void => {
    if (motorRef.current?.iniciar(evento.nativeEvent) === false) return;
    almacenRetrato.set(eleccion === 'alterno' ? 'principal' : 'alterno');
  };

  const bloque = (
    <button ref={botonRef} type='button' className='umbral-retrato' aria-pressed={eleccion === 'alterno'} aria-label={`Alternar retrato de ${nombre}`} onClick={alternar}>
      <Image
        ref={baseRef}
        src={eleccion === 'alterno' ? alterna : principal}
        alt={`Retrato de ${nombre}`}
        width={ancho}
        height={alto}
        sizes={sizes}
        style={{ aspectRatio: `${ancho} / ${alto}` }}
        draggable={false}
      />
      <canvas ref={lienzoRef} className='umbral-lienzo' aria-hidden='true' />
      <span className='umbral-brillo' aria-hidden='true' />
    </button>
  );

  if (variante === 'ficha') {
    return (
      <div ref={figuraRef} className='about-ficha-portrait' data-umbral='' data-elegido={eleccion}>
        {bloque}
      </div>
    );
  }
  return (
    <figure ref={figuraRef} className='about-portrait reveal' data-umbral='' data-elegido={eleccion} style={estilo}>
      {bloque}
      {children}
    </figure>
  );
}
