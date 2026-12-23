'use client';

import { artBoxVars } from '@/components/art-box-vars';
import { activateHouse } from '@/components/house-activation';
import { cssVars } from '@/lib/css-vars';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { hotspotPercent } from '@/lib/hero-layout';
import { HOUSE_TAGS } from '@/lib/house-tags';
import './hero-faroles.css';

/**
 * The iron of a farol chilote (stage botones-pala-dalca, P6/P7): a scrolled bracket out of the post (`.house-tag::before`)
 * and a small hexagonal lantern with a roof, a finial and glass panes. Decorative. The glass lights (`.farol-luz`) only at
 * night, by `--night` (hero-faroles.css); the halo around it is `.house-tag::after`.
 */
function Farol() {
  return (
    <svg className='farol-svg' viewBox='0 0 38 50' aria-hidden='true' focusable='false'>
      <g fill='none' stroke='#2b2420' strokeLinecap='round' strokeWidth='1.6'>
        <path d='M6 5H29.5c2.6 0 3.2-3 1.1-3.5' />
        <path d='M6 16c6.5-.4 11.5-4.6 13.6-10.6' />
        <path d='M10.6 12.6c-1.8-.4-1.8-3 .1-3.1 1.6-.1 2 1.9.7 2.5' strokeWidth='1.1' />
        <circle cx='24' cy='7.6' r='1.5' strokeWidth='1.1' />
      </g>
      <circle cx='24' cy='10.4' r='1' fill='#2b2420' />
      <path d='M21.6 14h4.8l-.9-2.7h-3z' fill='#2b2420' />
      <path d='M17 19.5 21 14h6l4 5.5z' fill='#2b2420' />
      <rect x='16' y='19.3' width='16' height='2' rx='.6' fill='#3a302a' stroke='#8c6d3a' strokeWidth='.5' />
      <path className='farol-vidrio' d='M17.5 21.3h13l-1.7 18.7h-9.6z' fill='#b7c4c6' />
      <path d='M20.4 23.5l.6 14' stroke='#eef4f2' strokeWidth='.7' opacity='.7' />
      <path className='farol-luz' d='M17.5 21.3h13l-1.7 18.7h-9.6z' fill='#ffd27a' />
      <ellipse className='farol-luz' cx='24' cy='31' rx='1.9' ry='2.7' fill='#fff3c4' />
      <g fill='none' stroke='#2b2420' strokeLinejoin='round'>
        <path d='M17.5 21.3h13l-1.7 18.7h-9.6z' strokeWidth='1.3' />
        <path d='M21.3 21.3l.8 18.7M26.7 21.3l-.8 18.7' strokeWidth='1' />
      </g>
      <path d='M18.6 40h10.8l-1.4 2.6h-8z' fill='#2b2420' />
      <path d='M22.4 42.6h3.2L24 44.6z' fill='#2b2420' />
    </svg>
  );
}

/**
 * The four houses as buttons. Each one covers its house on the render (box from the asset manifest, in percent of the
 * picture box, which CSS sizes like the picture), so the label sits on the house at every viewport with no measuring. The
 * label is a farol chilote on a post on the pier with the house's name on a light sign (P6, P7).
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
            <span className='house-tag farol'>
              <Farol />
              <span className='farol-sign'>
                <span className='n'>{tag.number}</span> <span className='farol-name'>{tag.title}</span>
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
