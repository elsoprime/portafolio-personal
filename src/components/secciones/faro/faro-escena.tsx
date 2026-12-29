'use client';

import { useEffect, useRef } from 'react';
import { useEscenaAnimable } from '@/components/secciones/use-escena-animable';
import { sombraFaro } from '@/lib/faro-escena';
import { montarFaro, type EscenaFaro } from './montar';

/**
 * The client half of the Faro de Ancud (T4d). It renders no layout of its own: a `<style>` right after the band that gives the
 * server's first frame the island shade of the hour (the veil reads `--faro-sombra`; the controller keeps it current afterwards), and
 * the mount of the scene unit (montar.ts) over that band. `animable` and `reducida` come from the shared pause hook; the scene is
 * released on unmount. No React render per frame: this component only re-renders when the scene enters or leaves the view.
 */
export function FaroEscena({ fase }: { fase: number }) {
  const ancla = useRef<HTMLStyleElement | null>(null);
  const banda = useRef<HTMLElement | null>(null);
  const escena = useRef<EscenaFaro | null>(null);

  // Declared before the pause hook so the band is known when the hook's effect observes it (effects run in declaration order).
  useEffect(() => {
    const anterior = ancla.current?.previousElementSibling;
    banda.current = anterior instanceof HTMLElement ? anterior : null;
  }, []);
  const { animable, reducida } = useEscenaAnimable(banda);

  useEffect(() => {
    const elemento = banda.current;
    if (!elemento) return;
    const contacto = elemento.previousElementSibling;
    escena.current = montarFaro(elemento, contacto instanceof HTMLElement ? contacto : elemento);
    return () => {
      escena.current?.liberar();
      escena.current = null;
    };
  }, []);

  useEffect(() => {
    escena.current?.fijar({ animable, reducida });
  }, [animable, reducida]);

  return <style ref={ancla} dangerouslySetInnerHTML={{ __html: `[data-banda=faro]{--faro-sombra:${sombraFaro(fase)}}` }} />;
}
