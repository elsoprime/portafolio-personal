'use client';

import { useEffect, useRef } from 'react';
import { inFace } from '@/components/kitchen-box';
import { ProjectDetail } from '@/components/project-ficha-detail';
import { WALL_SIZES } from '@/lib/room-pictures';
import { VITRINA_GLASS, trophyPicture, vitrinaBox, type VitrinaTrophy } from '@/lib/room-vitrina';
import type { RoomObjectSlug } from '@/lib/room-walls';
import '@/components/project-ficha.css';

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * The vitrina de triunfos of the exit wall (T2): each object a real button standing on its glass shelf, inside the layer of the wall (reaching
 * it with the keyboard turns the view there, like the kitchen's carvings), with the carvings' warm glow; a quiet shine crosses the glass while
 * an object is hovered or focused.
 */
export function Vitrina({
  trophies,
  selected,
  onSelect,
  buttonRef,
}: {
  trophies: readonly VitrinaTrophy[];
  selected: RoomObjectSlug | null;
  onSelect: (slug: RoomObjectSlug) => void;
  buttonRef: (slug: RoomObjectSlug, button: HTMLButtonElement | null) => void;
}) {
  if (trophies.length === 0) return null;
  // The objects lie straight on the wall's plane, with nothing under them that takes the pointer: inside the rotated wall, Chromium sends the
  // pointer to a box of the glass laid under them (same depth), and the click never reached the object. So the shine answers the objects'
  // hover and focus; it comes after them and paints over them (they are behind the glass).
  return (
    <>
      {trophies.map(({ slug, project }) => {
        const box = vitrinaBox(slug);
        const picture = trophyPicture(slug);
        const sizes = `calc(${(box.w / 100).toFixed(4)} * ${WALL_SIZES})`;
        return (
          <button
            key={slug}
            ref={(button) => buttonRef(slug, button)}
            className={`kitchen-hotspot room-trophy${selected === slug ? ' is-selected' : ''}`}
            type='button'
            style={inFace(box)}
            data-trophy={slug}
            onClick={() => onSelect(slug)}
            aria-haspopup='dialog'
            aria-expanded={selected === slug}
            aria-label={`Vitrina: ${project.title}`}
          >
            <picture>
              <source type='image/avif' srcSet={picture.avifSrcSet} sizes={sizes} />
              <source type='image/webp' srcSet={picture.webpSrcSet} sizes={sizes} />
              <img src={picture.src} width={picture.width} height={picture.height} alt='' draggable={false} loading='eager' decoding='async' fetchPriority='low' />
            </picture>
          </button>
        );
      })}
      <span className='room-vitrina-shine' data-layer='vitrina-shine' aria-hidden='true' style={inFace(VITRINA_GLASS)} />
    </>
  );
}

/**
 * The ficha of an object of the vitrina: the kitchen's modal (focus trap, Esc unless the console is open, backdrop closes, the focus goes back
 * to the object), with the object large and the project's own detail; «Anterior / Siguiente» walk the vitrina without closing (D8).
 */
export function VitrinaFicha({ trophy, onStep, onClose }: { trophy: VitrinaTrophy; onStep: (step: 1 | -1) => void; onClose: () => void }) {
  const { slug, project } = trophy;
  const rootRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const picture = trophyPicture(slug);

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

  // Whatever moves the focus out of the open ficha (Safari skips links on Tab), it comes back to the title.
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
      <aside className='ficha vitrina-ficha' ref={rootRef} role='dialog' aria-modal='true' aria-labelledby='vitrina-ficha-title' data-trophy={slug} onKeyDown={onKeyDown}>
        <div className='ficha-head'>
          <div>
            <p className='eyebrow'>Vitrina de triunfos</p>
            {/* Polite: «Anterior / Siguiente» change the project while the focus stays on the button. */}
            <h2 id='vitrina-ficha-title' tabIndex={-1} ref={headingRef} aria-live='polite'>
              {project.title}
            </h2>
          </div>
          <button className='pill' type='button' onClick={onClose}>
            Cerrar<span className='sr-only'> la ficha</span> · Esc
          </button>
        </div>
        <div className='ficha-grid'>
          <div className='ficha-carving vitrina-ficha-object'>
            <picture key={slug}>
              <source type='image/avif' srcSet={picture.avifSrcSet} sizes='(max-width: 700px) 150px, 300px' />
              <source type='image/webp' srcSet={picture.webpSrcSet} sizes='(max-width: 700px) 150px, 300px' />
              <img src={picture.src} width={picture.width} height={picture.height} alt={`Objeto de la vitrina: ${project.title}`} draggable={false} />
            </picture>
          </div>
          <div className='ficha-body' tabIndex={0} role='region' aria-label={`Contenido de ${project.title}`}>
            <ProjectDetail project={project} />
            <nav className='vitrina-ficha-nav' aria-label='Otros objetos de la vitrina'>
              <button className='pill' type='button' onClick={() => onStep(-1)}>
                <span aria-hidden='true'>←</span> Anterior
              </button>
              <button className='pill' type='button' onClick={() => onStep(1)}>
                Siguiente <span aria-hidden='true'>→</span>
              </button>
            </nav>
          </div>
        </div>
      </aside>
    </div>
  );
}
