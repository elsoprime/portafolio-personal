'use client';

import { useEffect, useState, type RefObject } from 'react';
import { useReducedMotion } from '@/components/use-reduced-motion';

/**
 * The pause contract of the scene units (S11, S16 §13, modeled on hero-motion.tsx): `animable` is true only while the scene is in
 * view and the tab is visible, so a scene nobody is looking at stops drawing; `reducida` is the visitor's reduced-motion request
 * (use-reduced-motion.ts) — a static frame that still redraws on manual hour changes. Purely read-only: the units decide what to do.
 */
export function useEscenaAnimable(ref: RefObject<HTMLElement | null>): { animable: boolean; reducida: boolean } {
  const [animable, setAnimable] = useState(false);
  const reducida = useReducedMotion();

  useEffect(() => {
    const elemento = ref.current;
    if (!elemento) return;
    const enVista = { visible: false };
    const aplicar = (): void => setAnimable(enVista.visible && !document.hidden);
    const visibility = new IntersectionObserver(
      ([entry]) => {
        enVista.visible = entry?.isIntersecting ?? false;
        aplicar();
      },
      { rootMargin: '0px' },
    );
    visibility.observe(elemento);
    document.addEventListener('visibilitychange', aplicar);
    return () => {
      visibility.disconnect();
      document.removeEventListener('visibilitychange', aplicar);
      setAnimable(false);
    };
  }, [ref]);

  return { animable, reducida };
}
