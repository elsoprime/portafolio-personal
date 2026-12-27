'use client';

import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { REST_RELIEF, nextTapPose, reliefFromPointer, type Relief } from '@/lib/kitchen-relief';
import { CARVING_ILLUSTRATIONS, ILLUSTRATION_RATIO } from '@/lib/carving-illustrations';
import type { Carving, Mito } from '@/types/content';
import './project-ficha.css';

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';
/** The myth paragraph describes the figure button (aria-describedby). */
const MYTH_ID = 'ficha-myth';
/** Posed figure for reduced motion: relief without any movement. */
const STATIC_POSE: Relief = { rotateX: 4, rotateY: -9, shadowX: 10, shadowY: 10 };
/** How long a tap/key tilt holds before the figure settles again. */
const TAP_HOLD_MS = 700;

function writeRelief(element: HTMLElement, relief: Relief): void {
  element.style.setProperty('--rx', `${relief.rotateX}deg`);
  element.style.setProperty('--ry', `${relief.rotateY}deg`);
  element.style.setProperty('--sx', `${relief.shadowX}px`);
  element.style.setProperty('--sy', `${relief.shadowY}px`);
}

/**
 * The myth's illustration in simulated 3D relief (S2): CSS perspective + rotateX/rotateY following the pointer, and a separate shadow
 * layer that slides its own way. Touch and keyboard get a short tilt per tap/press on the figure button; reduced motion
 * gets the static posed figure. Never a full turn.
 */
function CarvingRelief({ carving, title }: { carving: Carving; title: string }) {
  const reduced = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const tapIndex = useRef(-1);
  const settle = useRef<number | undefined>(undefined);

  useEffect(() => {
    const stage = stageRef.current;
    if (stage) writeRelief(stage, reduced ? STATIC_POSE : REST_RELIEF);
    return () => window.clearTimeout(settle.current);
  }, [reduced]);

  const follow = (event: React.PointerEvent<HTMLElement>): void => {
    const stage = stageRef.current;
    if (reduced || !stage || event.pointerType === 'touch') return;
    const box = event.currentTarget.getBoundingClientRect();
    writeRelief(stage, reliefFromPointer({ x: event.clientX - box.left, y: event.clientY - box.top }, box));
  };
  const rest = (): void => {
    if (!reduced && stageRef.current) writeRelief(stageRef.current, REST_RELIEF);
  };
  const tilt = (): void => {
    const stage = stageRef.current;
    if (reduced || !stage) return;
    const next = nextTapPose(tapIndex.current);
    tapIndex.current = next.index;
    writeRelief(stage, next.relief);
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(rest, TAP_HOLD_MS);
  };

  return (
    <div className='ficha-stage' ref={stageRef} data-reduced={reduced ? 'true' : 'false'}>
      <button className='ficha-figure' type='button' onPointerMove={follow} onPointerLeave={rest} onClick={tilt} aria-label={`Inclinar la ilustración de ${title}`} aria-describedby={MYTH_ID}>
        {/* The shadow uses the same image as the figure, darkened on its own layer. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className='ficha-shadow' src={CARVING_ILLUSTRATIONS[carving]} alt='' width={ILLUSTRATION_RATIO.width} height={ILLUSTRATION_RATIO.height} draggable={false} aria-hidden='true' />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className='ficha-sprite' src={CARVING_ILLUSTRATIONS[carving]} alt={`Ilustración de ${title}`} width={ILLUSTRATION_RATIO.width} height={ILLUSTRATION_RATIO.height} draggable={false} />
      </button>
    </div>
  );
}

/** A named myth dialog with its figure in relief and the published text. */
export function ProjectFicha({ myth, onClose }: { myth: Mito; onClose: () => void }) {
  const carving = myth.figura;
  const rootRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [myth.figura]);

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

  // Safari/WebKit skips links on Tab by default, so the focus can step past `last` below without the wrap seeing it:
  // whatever moves the focus out of the open ficha, it comes back to the title.
  useEffect(() => {
    const onFocusIn = (event: FocusEvent): void => {
      const root = rootRef.current;
      if (root && event.target instanceof Node && !root.contains(event.target)) headingRef.current?.focus({ preventScroll: true });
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

  return (
    <div className='ficha-backdrop' onClick={(event) => event.target === event.currentTarget && onClose()}>
      <aside className='ficha' ref={rootRef} role='dialog' aria-modal='true' aria-labelledby='ficha-title' data-carving={carving} onKeyDown={onKeyDown}>
        <div className='ficha-head'>
          <div>
            <p className='eyebrow'>Cocina · Mitos de Chiloé</p>
            <h2 id='ficha-title' tabIndex={-1} ref={headingRef}>
              {myth.nombre}
            </h2>
          </div>
          <button className='pill' type='button' onClick={onClose}>
            Cerrar<span className='sr-only'> la ficha</span> · Esc
          </button>
        </div>
        <div className='ficha-grid'>
          <div className='ficha-carving'>
            <CarvingRelief carving={carving} title={myth.nombre} />
          </div>
          <div className='ficha-body' tabIndex={0} role='region' aria-label={`Contenido de ${myth.nombre}`}>
            <section className='ficha-myth' aria-labelledby='ficha-origin-title'>
              <h3 id='ficha-origin-title'>Origen</h3>
              <p id={MYTH_ID}>{myth.origen}</p>
            </section>
            <section className='ficha-myth' aria-labelledby='ficha-impact-title'>
              <h3 id='ficha-impact-title'>Impacto en la cultura chilota</h3>
              <p>{myth.impacto}</p>
            </section>
          </div>
        </div>
      </aside>
    </div>
  );
}
