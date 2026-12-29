'use client';

import Image from 'next/image';
import { BOX_HEIGHT, BOX_WIDTH } from '@/components/kitchen-box';
import { RetratoUmbral } from '@/components/retrato/retrato-umbral';
import { useEleccionRetrato } from '@/components/retrato/use-eleccion-retrato';
import { RoomFicha } from '@/components/room/room-ficha';
import { highlightAbout } from '@/lib/about';
import { quadPlacement } from '@/lib/room-photo';
import { ROOM_ZONES } from '@/lib/room-walls';
import type { Profile } from '@/types/content';

/** What the photo and «Sobre mí» show of the profile: nothing else crosses to the client. */
export type RoomProfile = Pick<Profile, 'displayName' | 'headline' | 'about' | 'hobbies' | 'portraitUrl' | 'portraitAlternateUrl' | 'portraitAspect'>;

const FICHA_SIZES = '(max-width: 700px) 150px, 300px';

/** The portrait laid on the frame's opening, a hair larger so its edges slip under the painted wood (no keyed edge shows). */
const PLACEMENT = quadPlacement(ROOM_ZONES.photo.quad, BOX_WIDTH, BOX_HEIGHT, 1.02);

/**
 * The photo of the night table (T3): the owner's Strapi portrait inside the frame, in its perspective, cover-fit; a button that opens
 * «Sobre mí». Without a portrait the frame keeps its dark backing and still opens it.
 */
export function Portrait({ profile, selected, onSelect, buttonRef }: { profile: RoomProfile; selected: boolean; onSelect: () => void; buttonRef: (button: HTMLButtonElement | null) => void }) {
  // The frame shows the remembered photo (T5b, D3/D4); it stays a hotspot that opens «Sobre mí», the choice is made inside the ficha.
  const eleccion = useEleccionRetrato();
  const url = eleccion === 'alterno' && profile.portraitAlternateUrl ? profile.portraitAlternateUrl : profile.portraitUrl;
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
      {url ? <Image src={url} alt='' fill sizes='128px' loading='eager' fetchPriority='low' draggable={false} /> : null}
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
        profile.portraitUrl && profile.portraitAlternateUrl ? (
          <RetratoUmbral variante='ficha' nombre={profile.displayName} principal={profile.portraitUrl} alterna={profile.portraitAlternateUrl} aspecto={profile.portraitAspect} sizes={FICHA_SIZES} />
        ) : profile.portraitUrl ? (
          <div className='about-ficha-portrait'>
            <Image src={profile.portraitUrl} alt={`Retrato de ${profile.displayName}`} width={570} height={760} sizes={FICHA_SIZES} />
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
