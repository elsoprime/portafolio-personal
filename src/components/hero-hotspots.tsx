'use client';

import { artBoxVars } from '@/components/art-box-vars';
import { activateHouse } from '@/components/house-activation';
import { cssVars } from '@/lib/css-vars';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { hotspotPercent } from '@/lib/hero-layout';
import { HOUSE_TAGS } from '@/lib/house-tags';

/**
 * The four houses as buttons. Each one covers its house on the render (box from the asset manifest, in percent of the
 * picture box, which CSS sizes like the picture), so the label sits on the house at every viewport with no measuring.
 * Choosing a house goes through `activateHouse`.
 */
export function HeroHotspots() {
  return (
    <div className='labels art-box' style={artBoxVars()} role='group' aria-label='Casas del palafito'>
      {HOUSE_TAGS.map((tag) => {
        const box = HERO_ASSETS.houses[tag.index];
        const { left, top, width, height } = hotspotPercent(box, HERO_ASSETS);
        return (
          <button
            className='hotspot'
            type='button'
            key={tag.index}
            data-house={tag.index}
            style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`, ...cssVars({ '--d': tag.index }) }}
            onClick={(event) => activateHouse(tag.index, event.currentTarget)}
          >
            <span className='house-tag'>
              <span className='n'>{tag.number}</span> {tag.title}
            </span>
          </button>
        );
      })}
    </div>
  );
}
