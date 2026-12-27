'use client';

import { inFace } from '@/components/kitchen-box';
import { ProjectDetail } from '@/components/project-ficha-detail';
import { RoomFicha } from '@/components/room/room-ficha';
import { WALL_SIZES } from '@/lib/room-pictures';
import { VITRINA_GLASS, trophyPicture, vitrinaBox, type VitrinaTrophy } from '@/lib/room-vitrina';
import type { RoomObjectSlug } from '@/lib/room-walls';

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

/** The ficha of an object of the vitrina: the room's modal with the object large and the project's own detail; «Anterior / Siguiente» walk the vitrina (D8). */
export function VitrinaFicha({ trophy, onStep, onClose }: { trophy: VitrinaTrophy; onStep: (step: 1 | -1) => void; onClose: () => void }) {
  const { slug, project } = trophy;
  const picture = trophyPicture(slug);
  return (
    <RoomFicha
      id='vitrina-ficha'
      className='vitrina-ficha'
      eyebrow='Vitrina de triunfos'
      title={project.title}
      data={{ 'data-trophy': slug }}
      onClose={onClose}
      onStep={onStep}
      stepLabel='Otros objetos de la vitrina'
      side={
        <div className='vitrina-ficha-object'>
          <picture key={slug}>
            <source type='image/avif' srcSet={picture.avifSrcSet} sizes='(max-width: 700px) 150px, 300px' />
            <source type='image/webp' srcSet={picture.webpSrcSet} sizes='(max-width: 700px) 150px, 300px' />
            <img src={picture.src} width={picture.width} height={picture.height} alt={`Objeto de la vitrina: ${project.title}`} draggable={false} />
          </picture>
        </div>
      }
    >
      <ProjectDetail project={project} />
    </RoomFicha>
  );
}
