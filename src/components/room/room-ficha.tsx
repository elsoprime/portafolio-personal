'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import '@/components/project-ficha.css';

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * The modal of the room's fichas (the vitrina's objects, the books, «Sobre mí»), the kitchen's ficha behaviour: the title takes the focus,
 * Tab stays inside, Esc closes unless the console is open (the console closes first), the backdrop closes, and the scene gives the focus
 * back to the object. With `onStep`, «Anterior / Siguiente» walk the collection without closing (D8); the title is polite-live for it.
 */
export function RoomFicha({
  id,
  className,
  eyebrow,
  title,
  side,
  onClose,
  onStep,
  stepLabel,
  data,
  children,
}: {
  id: string;
  className: string;
  eyebrow: string;
  title: string;
  side: ReactNode;
  onClose: () => void;
  onStep?: (step: 1 | -1) => void;
  /** The accessible name of the «Anterior / Siguiente» navigation. */
  stepLabel?: string;
  /** `data-*` attributes of the dialog (which object it shows). */
  data?: Record<`data-${string}`, string>;
  children: ReactNode;
}) {
  const rootRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  // Esc closes the ficha wherever the focus is, also when it has left the dialog.
  useEffect(() => {
    const onEscape = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('.console.open')) return;
      event.preventDefault();
      onClose();
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [onClose]);

  // Whatever moves the focus out of the open ficha (Safari skips links on Tab), it comes back to the title; not the console's, opened over it.
  useEffect(() => {
    const onFocusIn = (event: FocusEvent): void => {
      const root = rootRef.current;
      const target = event.target;
      if (!root || !(target instanceof Element) || root.contains(target) || target.closest('.console')) return;
      headingRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, []);

  const onKeyDown = (event: React.KeyboardEvent): void => {
    if (event.key !== 'Tab') return;
    const items = [...(rootRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && (document.activeElement === first || document.activeElement === headingRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const titleId = `${id}-title`;
  return (
    <div className='ficha-backdrop' onClick={(event) => event.target === event.currentTarget && onClose()}>
      <aside className={`ficha ${className}`} ref={rootRef} role='dialog' aria-modal='true' aria-labelledby={titleId} onKeyDown={onKeyDown} {...data}>
        <div className='ficha-head'>
          <div>
            <p className='eyebrow'>{eyebrow}</p>
            {/* Polite: «Anterior / Siguiente» change the content while the focus stays on the button. */}
            <h2 id={titleId} tabIndex={-1} ref={headingRef} aria-live={onStep ? 'polite' : undefined}>
              {title}
            </h2>
          </div>
          <button className='pill' type='button' onClick={onClose}>
            Cerrar<span className='sr-only'> la ficha</span> · Esc
          </button>
        </div>
        <div className='ficha-grid'>
          <div className='ficha-carving'>{side}</div>
          <div className='ficha-body' tabIndex={0} role='region' aria-label={`Contenido de ${title}`}>
            {children}
            {onStep ? (
              <nav className='room-ficha-nav' aria-label={stepLabel}>
                <button className='pill' type='button' onClick={() => onStep(-1)}>
                  <span aria-hidden='true'>←</span> Anterior
                </button>
                <button className='pill' type='button' onClick={() => onStep(1)}>
                  Siguiente <span aria-hidden='true'>→</span>
                </button>
              </nav>
            ) : null}
          </div>
        </div>
      </aside>
    </div>
  );
}
