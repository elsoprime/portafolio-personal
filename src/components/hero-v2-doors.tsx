'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { activateHouse } from '@/components/house-activation';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { HERO_V2_ASSETS } from '@/lib/hero-v2-assets';
import { heroV2DoorSet, heroV2Doors, heroV2DoorShare, type HeroV2DoorBox, type HeroV2DoorSet } from '@/lib/hero-v2-doors';
import type { HeroV2Scene } from '@/lib/hero-v2-scene';

/** The same second as the scene crossfade (hero-v2.tsx FADE_MS; `hero-v2-in` in globals.css). */
const FADE_MS = 1000;

const place = (piece: HeroV2DoorBox, box: HeroV2DoorBox): CSSProperties => {
  const share = heroV2DoorShare(piece, box);
  return { left: `${share.left}%`, top: `${share.top}%`, width: `${share.width}%`, height: `${share.height}%` };
};
const url = (file: string): string => `/hero/v2/barandas/${file}`;

/**
 * The four doors of the V2 hero (Cielo Vivo V2, PR 03): one button per house over its D4 box, with the railing as three decorative layers,
 * `wood` → `lamp` → `letters`. The accessible name is the house's exact name (the letters' SVG is an `<img alt=''>`: its text and its shadow copy are never read).
 * Rendered next to `.hero-v2`, not inside it (that root is `aria-hidden`), before the copy, so Tab goes through the houses first like the current labels; choosing one
 * is `activateHouse`, the same action as production. The lamp and the letters follow the scene: when the set changes (día/atardecer ↔ noche) the new one fades in
 * over the old for a second, and at once with reduced motion.
 */
export function HeroV2Doors({ scene }: { scene: HeroV2Scene }) {
  const reduced = useReducedMotion();
  const set = heroV2DoorSet(scene);
  const [shown, setShown] = useState<{ current: HeroV2DoorSet; previous: HeroV2DoorSet | null }>({ current: set, previous: null });
  if (shown.current !== set) setShown({ current: set, previous: shown.current });
  useEffect(() => {
    if (shown.previous === null) return;
    const timer = window.setTimeout(() => setShown((state) => ({ current: state.current, previous: null })), reduced ? 0 : FADE_MS);
    return () => window.clearTimeout(timer);
  }, [shown.previous, reduced]);

  const sets: readonly { key: HeroV2DoorSet; fading: boolean }[] = shown.previous && !reduced ? [{ key: shown.previous, fading: false }, { key: shown.current, fading: true }] : [{ key: shown.current, fading: false }];
  const bySet = new Map(sets.map(({ key }) => [key, heroV2Doors(key)] as const));
  return (
    <div className='hero-v2-doors' role='group' aria-label='Casas del palafito'>
      <div className='hero-v2-frame' style={{ aspectRatio: `${HERO_V2_ASSETS.width} / ${HERO_V2_ASSETS.height}` }}>
        {heroV2Doors(shown.current).map((door) => {
          const box = door.box;
          return (
            <button
              key={door.index}
              className='hero-v2-door'
              type='button'
              data-house={door.index}
              aria-label={door.name}
              style={{ left: `${(box.x / HERO_V2_ASSETS.width) * 100}%`, top: `${(box.y / HERO_V2_ASSETS.height) * 100}%`, width: `${(box.width / HERO_V2_ASSETS.width) * 100}%`, height: `${(box.height / HERO_V2_ASSETS.height) * 100}%` }}
              onClick={(event) => activateHouse(door.index, event.currentTarget)}
            >
              <img className='hero-v2-door-wood' src={url(door.wood.file)} style={place(door.wood, box)} alt='' aria-hidden='true' draggable={false} decoding='async' />
              {sets.map(({ key, fading }) => {
                const piece = bySet.get(key)?.[door.index];
                return piece && <img key={`lamp-${key}`} className='hero-v2-door-lamp' data-set={key} data-fade={fading ? 'in' : undefined} src={url(piece.lamp.file)} style={place(piece.lamp, box)} alt='' aria-hidden='true' draggable={false} decoding='async' />;
              })}
              {sets.map(({ key, fading }) => {
                const piece = bySet.get(key)?.[door.index];
                return piece && <img key={`letters-${key}`} className='hero-v2-door-letters' data-set={key} data-fade={fading ? 'in' : undefined} src={url(piece.letters.file)} style={place(piece.letters, box)} alt='' aria-hidden='true' draggable={false} decoding='async' />;
              })}
            </button>
          );
        })}
      </div>
    </div>
  );
}
