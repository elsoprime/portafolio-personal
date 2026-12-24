'use client';

import { useEffect, useRef } from 'react';
import { ProjectDetail } from '@/components/project-ficha-detail';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { REST_RELIEF, nextTapPose, reliefFromPointer, type Relief } from '@/lib/kitchen-relief';
import { CARVING_ILLUSTRATIONS, ILLUSTRATION_RATIO } from '@/lib/carving-illustrations';
import { CARVING_MYTHS, CARVING_NAMES } from '@/lib/carving-myths';
import type { Carving } from '@/types/content';
import type { ProjectObject } from '@/types/house';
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
      <button className='ficha-figure' type='button' onPointerMove={follow} onPointerLeave={rest} onClick={tilt} aria-label={`Inclinar la ilustración de ${CARVING_NAMES[carving]}: ${title}`} aria-describedby={MYTH_ID}>
        {/* M7-c (D9): the myth's illustration (hero-lab card design) instead of the carving; the shadow is the same picture, darkened, on its own layer. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className='ficha-shadow' src={CARVING_ILLUSTRATIONS[carving]} alt='' width={ILLUSTRATION_RATIO.width} height={ILLUSTRATION_RATIO.height} draggable={false} aria-hidden='true' />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className='ficha-sprite' src={CARVING_ILLUSTRATIONS[carving]} alt={`Ilustración de ${CARVING_NAMES[carving]}`} width={ILLUSTRATION_RATIO.width} height={ILLUSTRATION_RATIO.height} draggable={false} />
      </button>
    </div>
  );
}

/**
 * The ficha of a talla: a modal dialog (labelled by the project title, focus on it at open, Esc closes, Tab trapped,
 * `onClose` returns the focus to the talla that opened it) with the carving in relief and its mythological description
 * (S6–S7) on one side, and the project's own content (`ProjectDetail`, the same markup as the house panel) on the other.
 */
export function ProjectFicha({ project, carving, onClose }: { project: ProjectObject; carving: Carving; onClose: () => void }) {
  const rootRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [project.slug]);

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
      <aside className='ficha' ref={rootRef} role='dialog' aria-modal='true' aria-labelledby='ficha-title' data-project={project.slug} data-carving={carving} onKeyDown={onKeyDown}>
        <div className='ficha-head'>
          <div>
            <p className='eyebrow'>{`Cocina · ${CARVING_NAMES[carving]}`}</p>
            <h2 id='ficha-title' tabIndex={-1} ref={headingRef}>
              {project.title}
            </h2>
          </div>
          <button className='pill' type='button' onClick={onClose}>
            Cerrar<span className='sr-only'> la ficha</span> · Esc
          </button>
        </div>
        <div className='ficha-grid'>
          <div className='ficha-carving'>
            <CarvingRelief carving={carving} title={project.title} />
            <section className='ficha-myth' aria-labelledby='ficha-myth-title'>
              <h3 id='ficha-myth-title'>{`Figura mitológica · ${CARVING_NAMES[carving]}`}</h3>
              <p id={MYTH_ID}>{CARVING_MYTHS[carving]}</p>
            </section>
          </div>
          <div className='ficha-body' tabIndex={0} role='region' aria-label={`Contenido de ${project.title}`}>
            <ProjectDetail project={project} />
          </div>
        </div>
      </aside>
    </div>
  );
}
