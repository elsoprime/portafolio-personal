'use client';

import Image from 'next/image';
import { BOX_HEIGHT, BOX_WIDTH } from '@/components/kitchen-box';
import { RoomFicha } from '@/components/room/room-ficha';
import { highlightAbout } from '@/lib/about';
import { quadPlacement } from '@/lib/room-photo';
import { ROOM_ZONES } from '@/lib/room-walls';
import type { Profile } from '@/types/content';

/** What the photo and «Sobre mí» show of the profile: nothing else crosses to the client. */
export type RoomProfile = Pick<Profile, 'displayName' | 'headline' | 'about' | 'hobbies' | 'portraitUrl'>;

/** The portrait laid on the frame's opening, a hair larger so its edges slip under the painted wood (no keyed edge shows). */
const PLACEMENT = quadPlacement(ROOM_ZONES.photo.quad, BOX_WIDTH, BOX_HEIGHT, 1.02);

/**
 * The photo of the night table (T3): the owner's Strapi portrait inside the frame, in its perspective, cover-fit; a button that opens
 * «Sobre mí». Without a portrait the frame keeps its dark backing and still opens it.
 */
export function Portrait({ profile, selected, onSelect, buttonRef }: { profile: RoomProfile; selected: boolean; onSelect: () => void; buttonRef: (button: HTMLButtonElement | null) => void }) {
  return (
    <button
      ref={buttonRef}
      className={`kitchen-hotspot room-photo${selected ? ' is-selected' : ''}`}
      type='button'
      data-layer='portrait'
      style={{ width: PLACEMENT.width, height: PLACEMENT.height, transform: PLACEMENT.transform }}
      onClick={onSelect}
      aria-haspopup='dialog'
      aria-expanded={selected}
      aria-label='Sobre mí'
    >
      {/* Eager like the vitrina's objects: a lazy picture inside a turned wall never comes into view for the browser on a phone. */}
      {profile.portraitUrl ? <Image src={profile.portraitUrl} alt='' fill sizes='128px' loading='eager' fetchPriority='low' draggable={false} /> : null}
    </button>
  );
}

/** «Sobre mí»: the portrait, the name, the headline and, only when the profile has them, the About text and the hobbies. */
export function AboutFicha({ profile, onClose }: { profile: RoomProfile; onClose: () => void }) {
  return (
    <RoomFicha
      id='sobre-mi-ficha'
      className='about-ficha'
      eyebrow='Sobre mí'
      title={profile.displayName}
      onClose={onClose}
      side={
        profile.portraitUrl ? (
          <div className='about-ficha-portrait'>
            <Image src={profile.portraitUrl} alt={`Retrato de ${profile.displayName}`} width={570} height={760} sizes='(max-width: 700px) 150px, 300px' />
          </div>
        ) : null
      }
    >
      <p className='about-ficha-headline'>{profile.headline}</p>
      {profile.about ? (
        <p>
          {highlightAbout(profile.about, profile.displayName).map((segment, index) =>
            segment.kind === 'name' ? <b key={index}>{segment.text}</b> : segment.kind === 'highlight' ? <span className='hl' key={index}>{segment.text}</span> : segment.text,
          )}
        </p>
      ) : null}
      {profile.hobbies.length > 0 ? (
        <>
          <h3 className='about-ficha-label'>Fuera del editor</h3>
          <ul className='tech-list' aria-label='Pasatiempos'>
            {profile.hobbies.map((hobby) => (
              <li className='tech' key={hobby}>
                {hobby}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </RoomFicha>
  );
}
