'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

const REVEAL_SELECTOR = '.reveal, .reveal-clip, .reveal-type, .stagger > *';

/**
 * Behaviour the CSS cannot do alone (ported from the artboard):
 * - without scroll-driven animations, IntersectionObserver adds `.is-in` to reveal elements;
 * - without them (or with reduced motion), the progress bar is driven by scroll events;
 * - the cursor glow of the bento cards.
 */
export function ScrollEffects() {
  const pathname = usePathname();

  useEffect(() => {
    const cleanups: Array<() => void> = [];
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sda = CSS.supports('animation-timeline: view()');

    if (!sda && !reduce && 'IntersectionObserver' in window) {
      document.documentElement.classList.add('no-sda');
      const observer = new IntersectionObserver(
        (entries) =>
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-in');
              observer.unobserve(entry.target);
            }
          }),
        { threshold: 0.15 },
      );
      document.querySelectorAll(REVEAL_SELECTOR).forEach((element) => observer.observe(element));
      cleanups.push(() => observer.disconnect());
    }

    if (!sda || reduce) {
      const bar = document.querySelector<HTMLElement>('.scroll-progress');
      let ticking = false;
      const update = () => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        if (bar) bar.style.scale = `${max > 0 ? window.scrollY / max : 0} 1`;
        ticking = false;
      };
      const onScroll = () => {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(update);
        }
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      update();
      cleanups.push(() => window.removeEventListener('scroll', onScroll));
    }

    const onPointerMove = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      const card = event.target.closest<HTMLElement>('.bento-card');
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      card.style.setProperty('--my', `${event.clientY - rect.top}px`);
    };
    document.addEventListener('pointermove', onPointerMove);
    cleanups.push(() => document.removeEventListener('pointermove', onPointerMove));

    return () => cleanups.forEach((cleanup) => cleanup());
  }, [pathname]);

  return null;
}
