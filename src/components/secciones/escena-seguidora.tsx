'use client';

import { useEffect } from 'react';
import type { Escena } from '@/lib/atmosfera';
import { getEscena, subscribeEscena } from '@/lib/atmosfera-store';

/** The colours and inks of an escena, to skip DOM writes that would not change anything (the day plateau is hours long). */
const firma = (e: Escena): string =>
  [e.tono, e.colores.base, e.colores.fin, e.colores.tinte, e.tinta.texto, e.tinta.fuerte, e.tinta.suave, e.tinta.acento, e.tinta.primario].join('|');

const memorizado = new WeakMap<HTMLElement, string>();

/**
 * Keeps the page on the visual hour of the atmosphere (S17): on every notice of the controller it rewrites the colours, the inks and
 * the tone of every painted surface (`[data-escena]`: the sections and the footer) and the dominant state and level of every band
 * (`[data-banda]`, which still shows). No React render: plain writes of inline variables and attributes, skipped when the escena
 * would not change them. The server painted the same hour, so on load nothing changes (CLS 0, personal#66's test).
 */
export function EscenaSeguidora() {
  useEffect(() => {
    const aplicar = (): void => {
      const e = getEscena();
      if (!e) return;
      const actual = firma(e);
      for (const elemento of document.querySelectorAll<HTMLElement>('[data-escena]')) {
        if (memorizado.get(elemento) === actual) continue;
        memorizado.set(elemento, actual);
        elemento.style.setProperty('--base', e.colores.base);
        elemento.style.setProperty('--end', e.colores.fin);
        elemento.style.setProperty('--tinte', e.colores.tinte);
        elemento.style.setProperty('--tinta', e.tinta.texto);
        elemento.style.setProperty('--tinta-fuerte', e.tinta.fuerte);
        elemento.style.setProperty('--tinta-suave', e.tinta.suave);
        elemento.style.setProperty('--tinta-acento', e.tinta.acento);
        elemento.style.setProperty('--tinta-primario', e.tinta.primario);
        elemento.dataset.tone = e.tono;
      }
      for (const banda of document.querySelectorAll<HTMLElement>('[data-banda]')) {
        const fase = e.fase.toFixed(3);
        if (banda.dataset.fase !== fase) banda.dataset.fase = fase;
        if (banda.dataset.estado !== e.estado) banda.dataset.estado = e.estado;
        banda.style.setProperty('--encima', e.colores.fin);
        banda.style.setProperty('--debajo', e.colores.base);
      }
    };
    aplicar();
    return subscribeEscena(aplicar);
  }, []);
  return null;
}
