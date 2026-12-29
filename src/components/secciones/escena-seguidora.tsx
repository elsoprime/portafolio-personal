'use client';

import { useEffect } from 'react';
import { bordesBanda, type Escena } from '@/lib/atmosfera';
import { enViaje, getEscena, subscribeEscena } from '@/lib/atmosfera-store';

/** The colours (gradient) and the inks (text, tone) of an escena, to skip DOM writes that would not change anything (the day plateau is hours long). */
const firmaColores = (e: Escena): string => [e.colores.base, e.colores.fin, e.colores.tinte].join('|');
const firmaTintas = (e: Escena): string =>
  [e.tono, e.tinta.texto, e.tinta.fuerte, e.tinta.suave, e.tinta.acento, e.tinta.primario].join('|');

const memoColores = new WeakMap<HTMLElement, string>();
const memoTintas = new WeakMap<HTMLElement, string>();

/** How far past the viewport an element still counts as seen: the travel's frames reach it before it scrolls in. */
const MARGEN_VISTA = '200px 0px';
/** While the hour travels the inks follow at this pace, not every frame: they inherit down the section, so each change restyles it whole. */
const PASO_TINTAS_MS = 100;

/** The gradient colours do not inherit (globals.css `@property`): rewriting them every frame only restyles the element itself. */
function pintarColores(elemento: HTMLElement, e: Escena): void {
  const actual = firmaColores(e);
  if (memoColores.get(elemento) === actual) return;
  memoColores.set(elemento, actual);
  elemento.style.setProperty('--base', e.colores.base);
  elemento.style.setProperty('--end', e.colores.fin);
  elemento.style.setProperty('--tinte', e.colores.tinte);
}

function pintarTintas(elemento: HTMLElement, e: Escena): void {
  const actual = firmaTintas(e);
  if (memoTintas.get(elemento) === actual) return;
  memoTintas.set(elemento, actual);
  elemento.style.setProperty('--tinta', e.tinta.texto);
  elemento.style.setProperty('--tinta-fuerte', e.tinta.fuerte);
  elemento.style.setProperty('--tinta-suave', e.tinta.suave);
  elemento.style.setProperty('--tinta-acento', e.tinta.acento);
  elemento.style.setProperty('--tinta-primario', e.tinta.primario);
  elemento.dataset.tone = e.tono;
}

function pintarBanda(banda: HTMLElement, e: Escena): void {
  const fase = e.fase.toFixed(3);
  if (banda.dataset.fase !== fase) banda.dataset.fase = fase;
  if (banda.dataset.estado !== e.estado) banda.dataset.estado = e.estado;
  const bordes = bordesBanda(banda.dataset.banda ?? '', e.colores, banda.dataset.tras === 'banda' ? 'banda' : 'seccion');
  banda.style.setProperty('--encima', bordes.encima);
  banda.style.setProperty('--debajo', bordes.debajo);
}

/**
 * Keeps the page on the visual hour of the atmosphere (S17): on every notice of the controller it rewrites the colours, the inks and
 * the tone of every painted surface (`[data-escena]`: the sections and the footer) and the dominant state and level of every band
 * (`[data-banda]`, which still shows). No React render: plain writes of inline variables and attributes, skipped when the escena
 * would not change them. The server painted the same hour, so on load nothing changes (CLS 0, personal#66's test).
 *
 * The inks inherit down the whole section, so each write restyles hundreds of elements (≈50 ms a frame at 4x CPU — the long tasks of
 * a travel). While the hour travels only what is near the viewport follows (the gradient every frame, the inks every 100 ms); the rest
 * is written when it scrolls in (the observer fires before the next paint), and everything, off-screen included, once the travel
 * settles on the final hour (one surface per task).
 */
export function EscenaSeguidora() {
  useEffect(() => {
    const superficies = [...document.querySelectorAll<HTMLElement>('[data-escena]')];
    const bandas = [...document.querySelectorAll<HTMLElement>('[data-banda]')];
    const cercanos = new Set<HTMLElement>();
    const sinObservador = typeof IntersectionObserver === 'undefined';

    let pendiente: number | null = null;
    let atrasado = false; // a travelling frame skipped the surfaces away from the viewport

    let ultimasTintas = 0;

    const alDia = (elemento: HTMLElement, e: Escena): boolean =>
      elemento.hasAttribute('data-escena')
        ? memoColores.get(elemento) === firmaColores(e) && memoTintas.get(elemento) === firmaTintas(e)
        : elemento.dataset.fase === e.fase.toFixed(3);
    const pintar = (elemento: HTMLElement, e: Escena, conTintas = true): void => {
      if (!elemento.hasAttribute('data-escena')) return pintarBanda(elemento, e);
      pintarColores(elemento, e);
      if (conTintas) pintarTintas(elemento, e);
    };

    /** The surfaces away from the viewport catch up one per task, so the settle never lands as one long restyle. */
    const ponerAlDia = (): void => {
      pendiente = null;
      const e = getEscena();
      if (!e) return;
      const resto = [...superficies, ...bandas].find((elemento) => !alDia(elemento, e));
      if (!resto) {
        atrasado = false;
        return;
      }
      pintar(resto, e);
      pendiente = window.setTimeout(ponerAlDia, 0);
    };

    const aplicar = (): void => {
      const e = getEscena();
      if (!e) return;
      if (pendiente !== null) clearTimeout(pendiente);
      pendiente = null;
      if (!sinObservador && enViaje()) {
        atrasado = true;
        const ahora = performance.now();
        const conTintas = ahora - ultimasTintas >= PASO_TINTAS_MS;
        if (conTintas) ultimasTintas = ahora;
        for (const elemento of cercanos) pintar(elemento, e, conTintas);
      } else if (atrasado) {
        for (const elemento of cercanos) pintar(elemento, e);
        pendiente = window.setTimeout(ponerAlDia, 0);
      } else {
        for (const elemento of [...superficies, ...bandas]) pintar(elemento, e);
      }
    };

    const observador = sinObservador
      ? null
      : new IntersectionObserver(
          (entradas) => {
            const e = getEscena();
            for (const entrada of entradas) {
              const elemento = entrada.target;
              if (!(elemento instanceof HTMLElement)) continue;
              if (!entrada.isIntersecting) {
                cercanos.delete(elemento);
                continue;
              }
              cercanos.add(elemento);
              if (!e) continue;
              pintar(elemento, e);
            }
          },
          { rootMargin: MARGEN_VISTA },
        );
    for (const elemento of [...superficies, ...bandas]) observador?.observe(elemento);

    aplicar();
    const parar = subscribeEscena(aplicar);
    return () => {
      parar();
      if (pendiente !== null) clearTimeout(pendiente);
      observador?.disconnect();
    };
  }, []);
  return null;
}
