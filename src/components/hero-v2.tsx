'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { HERO_V2_ASSETS, HERO_V2_SCENE_ASSETS } from '@/lib/hero-v2-assets';
import { loadSceneOverride } from '@/lib/load-scene-override';

/** Where phones end: the same query as the current hero's picture (hero-image.ts HERO_MEDIA). The new hero is desktop-only (S3: no mobile changes). */
const DESKTOP = '(min-width: 901px)';

function subscribeDesktop(onChange: () => void): () => void {
  const query = window.matchMedia(DESKTOP);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

const srcSetOf = (files: Record<number, string>): string => HERO_V2_ASSETS.widths.map((width) => `/hero/v2/${files[width]} ${width}w`).join(', ');
/** PR 02a derives the six scenes; the hero still shows día parcial until the scene choice of PR 02b. */
const SCENE = HERO_V2_SCENE_ASSETS['dia-parcial'];
const HERO_V2_FILES = SCENE.files;
const HERO_V2_SKY_FILES = SCENE.skyFiles;
const srcSet = srcSetOf(HERO_V2_FILES);
const fileOf = (files: Record<number, string>, w: number): string => `/hero/v2/${files[w]}`;
const skySrcSet = srcSetOf(HERO_V2_SKY_FILES);
const x = (value: number): string => `${(value / HERO_V2_ASSETS.width) * 100}%`;
const y = (value: number): string => `${(value / HERO_V2_ASSETS.height) * 100}%`;

/**
 * The new desktop hero (Cielo Vivo V2, PR 01), development only and only with `?hero=v2`: it renders nothing otherwise, so the page, and every
 * phone, keeps the current hero untouched. The override is read in the browser (the page is the same HTML for every query), and while it shows
 * the CSS (`.hero-v2`, globals.css) hides the rest of the current hero except the HUD (the same one, not scaled) and the copy with its scrim.
 * The master is placed by CSS alone with the transform of hero-v2-layout.ts: full width, resting on the bottom; the frame below has the master's
 * aspect, so every box and anchor is a percentage of it. Above the master sits the lab's sky continuation (L5) at the same scale, so a hero
 * taller than 16:9 shows sky with no cut; past its top the hero takes its uniform zenith colour. Nothing here navigates (the doors are PR 03), and the sun, water, boats and clouds are later PRs.
 */
export function HeroV2() {
  const desktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP).matches, () => false);
  const [selected, setSelected] = useState(false);
  useEffect(() => {
    void loadSceneOverride(window.location.search).then((override) => setSelected(override?.hero === 'v2'));
  }, []);
  if (!selected || !desktop) return null;
  const { widths, width, height } = HERO_V2_ASSETS;
  const largest = widths[widths.length - 1] ?? width;
  return (
    <div className='hero-v2' aria-hidden='true' style={{ backgroundColor: SCENE.sky.zenith }}>
      <div className='hero-v2-frame' style={{ aspectRatio: `${width} / ${height}` }}>
        <img className='hero-v2-sky' src={fileOf(HERO_V2_SKY_FILES, largest)} srcSet={skySrcSet} sizes='100vw' width={width} height={HERO_V2_ASSETS.sky.height} alt='' decoding='async' draggable={false} />
        <picture>
          <img className='hero-v2-master' src={fileOf(HERO_V2_FILES, largest)} srcSet={srcSet} sizes='100vw' width={width} height={height} alt='' decoding='async' fetchPriority='high' draggable={false} />
        </picture>
        {HERO_V2_ASSETS.houses.map((box, i) => (
          <i key={i} className='hero-v2-house' data-house-box={i} style={{ left: x(box.x), top: y(box.y), width: x(box.width), height: y(box.height) }} />
        ))}
        {HERO_V2_ASSETS.anchors.map((anchor) => (
          <i key={anchor.name} className='hero-v2-anchor' data-anchor={anchor.name} style={{ left: x(anchor.x), top: y(anchor.y) }} />
        ))}
      </div>
    </div>
  );
}
