'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { HeroV2Doors } from '@/components/hero-v2-doors';
import { HeroV2Moon, HeroV2Meteors } from '@/components/hero-v2-moon';
import { HeroV2Sun } from '@/components/hero-v2-sun';
import { HeroV2Water } from '@/components/hero-v2-water';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { HERO_V2_ASSETS } from '@/lib/hero-v2-assets';
import { nightEligible } from '@/lib/hero-v2-night';
import { heroV2Assets, heroV2Scene, type HeroV2Scene } from '@/lib/hero-v2-scene';
import { isElectrical } from '@/lib/hero-v2-weather';
import { getHeroScene, subscribeHeroScene } from '@/lib/hero-scene-store';
import { loadSceneOverride } from '@/lib/load-scene-override';

/** Where phones end: the same query as the current hero's picture (hero-image.ts HERO_MEDIA). The new hero is desktop-only (S3: no mobile changes). */
const DESKTOP = '(min-width: 901px)';
/** PR 05: the night (Milky Way and twinkle) is its own chunk, requested only when the partial night is eligible (`nightEligible`). */
const HeroV2Night = dynamic(() => import('@/components/hero-v2-night').then((module) => module.HeroV2Night), { ssr: false });
/** The crossfade between the outgoing and the incoming scene (D2); `.hero-v2-scene[data-fade='in']` in globals.css runs the same time. */
const FADE_MS = 1000;

function subscribeDesktop(onChange: () => void): () => void {
  const query = window.matchMedia(DESKTOP);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

const srcSetOf = (files: Record<number, string>): string => HERO_V2_ASSETS.widths.map((width) => `/hero/v2/${files[width]} ${width}w`).join(', ');
const fileOf = (files: Record<number, string>, w: number): string => `/hero/v2/${files[w]}`;
const x = (value: number): string => `${(value / HERO_V2_ASSETS.width) * 100}%`;
const y = (value: number): string => `${(value / HERO_V2_ASSETS.height) * 100}%`;

/** A scene in the DOM. The first one is `steady`; one that replaces another waits (transparent) until its picture has loaded, then fades in over it. */
type Layer = { scene: HeroV2Scene; ready: boolean; readyAt: number | null };

function SceneLayer({ layer, fading, night, onReady }: { layer: Layer; fading: boolean; night: boolean; onReady: (scene: HeroV2Scene) => void }) {
  const { scene } = layer;
  const assets = heroV2Assets(scene);
  const { widths, width, height } = HERO_V2_ASSETS;
  const largest = widths[widths.length - 1] ?? width;
  return (
    <div className='hero-v2-scene' data-scene={scene} data-fade={fading ? (layer.ready ? 'in' : 'wait') : 'steady'} style={{ backgroundColor: assets.sky.zenith }}>
      <div className='hero-v2-frame' style={{ aspectRatio: `${width} / ${height}` }}>
        <img className='hero-v2-sky' src={fileOf(assets.skyFiles, largest)} srcSet={srcSetOf(assets.skyFiles)} sizes='100vw' width={width} height={HERO_V2_ASSETS.sky.height} alt='' decoding='async' draggable={false} />
        <picture>
          <img
            className='hero-v2-master'
            ref={(img) => {
              if (img?.complete && img.naturalWidth > 0) onReady(scene);
            }}
            src={fileOf(assets.files, largest)}
            srcSet={srcSetOf(assets.files)}
            sizes='100vw'
            width={width}
            height={height}
            alt=''
            decoding='async'
            fetchPriority='high'
            draggable={false}
            onLoad={() => onReady(scene)}
          />
        </picture>
        {night ? <HeroV2Night /> : null}
      </div>
    </div>
  );
}

/**
 * The new desktop hero (Cielo Vivo V2), development only and only with `?hero=v2`: it renders nothing otherwise, so the page, and every
 * phone, keeps the current hero untouched. The override is read in the browser (the page is the same HTML for every query), and while it shows
 * the CSS (`.hero-v2`, globals.css) hides the rest of the current hero except the HUD (the same one, not scaled) and the copy with its scrim.
 * Each scene is placed by CSS alone with the transform of hero-v2-layout.ts: full width, resting on the bottom; the frame below has the master's
 * aspect, so every box and anchor is a percentage of it. Above the master sits that scene's own sky continuation (L5, D4) at the same scale, so a hero
 * taller than 16:9 shows sky with no cut; past its top the hero takes its uniform zenith colour. Nothing here navigates (the doors are PR 03), and the sun, water, boats and clouds are later PRs.
 *
 * PR 02: which of the six scenes shows is `heroV2Scene` of the scene the HUD publishes (hero-scene-store.ts: the real clock and weather, or the dev `?hora=` /
 * `?clima=`, exactly as for the current hero); nothing is drawn before the HUD has published. On a change the incoming scene is mounted (its files are
 * requested only then: no preload of the other scenes), fades in over the outgoing one for a second and the outgoing one leaves the DOM, so at most two scenes
 * exist at once (a third change during the fade drops the oldest). With `prefers-reduced-motion` the swap is direct.
 *
 * PR 02d: in the same frame, after the water, the sun, the moon and the shooting stars of the active scene (hero-v2-sun.tsx, hero-v2-moon.tsx), cut by that scene's relief; the glint and the moon's path go on the water in its shader.
 *
 * PR 05: the partial night's scene layer carries one more layer above its master (hero-v2-night.tsx: the Milky Way and the twinkle of the 22 painted stars), mounted, and its chunk requested, only when `nightEligible`
 * says so of the layer's scene and the HUD's weather (a layer keeps it while it fades out, so the night leaves with its picture).
 *
 * PR 02c: over the water band of the active scene sits the V2 water canvas (hero-v2-water.tsx), which gets the outgoing scene, the incoming one and the instant the
 * fade started, and replaces the water of the current hero (the stage is hidden above).
 */
export function HeroV2() {
  const desktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP).matches, () => false);
  const reduced = useReducedMotion();
  const published = useSyncExternalStore(subscribeHeroScene, getHeroScene, () => null);
  const [selected, setSelected] = useState(false);
  const [layers, setLayers] = useState<readonly Layer[]>([]);
  useEffect(() => {
    void loadSceneOverride(window.location.search).then(async (override) => {
      // `?minuto` moves the sky's instant (development only): set before the sun, the moon and the water read it.
      if (override?.hero === 'v2') (await import('@/lib/hero-v2-sky')).setSkyShift(override.minute ?? 0);
      setSelected(override?.hero === 'v2');
    });
  }, []);

  const scene = selected && desktop && published ? heroV2Scene({ t: published.t, weather: published.weather, atmosphere: published.atmosphere }) : null;
  const newest = layers[layers.length - 1];
  if (scene && newest?.scene !== scene) setLayers(newest ? [newest, { scene, ready: false, readyAt: null }] : [{ scene, ready: true, readyAt: null }]);

  const replacing = layers.length > 1;
  const settled = replacing && newest?.ready === true;
  useEffect(() => {
    if (!settled) return;
    const timer = window.setTimeout(() => setLayers((current) => current.slice(-1)), reduced ? 0 : FADE_MS);
    return () => window.clearTimeout(timer);
  }, [settled, newest?.scene, reduced]);

  if (!selected || !desktop || layers.length === 0) return null;
  const markReady = (ready: HeroV2Scene): void => {
    // The instant the fade starts: the water mixes its two textures from it, with the weight of the same second.
    const readyAt = performance.now();
    setLayers((current) => (current.some((layer) => layer.scene === ready && !layer.ready) ? current.map((layer) => (layer.scene === ready ? { ...layer, ready: true, readyAt } : layer)) : current));
  };
  // The doors change their lamp and letters with the scene crossfade: the outgoing scene's set until the incoming picture has loaded and starts to fade in.
  const doorScene = newest && !newest.ready ? (layers[layers.length - 2]?.scene ?? newest.scene) : newest?.scene;
  return (
    <  >
      <div className='hero-v2' aria-hidden='true'>
        {layers.map((layer, i) => (
          <SceneLayer key={layer.scene} layer={layer} fading={i > 0} night={published !== null && nightEligible({ scene: layer.scene, weather: published.weather, electrical: published.atmosphere !== undefined && isElectrical(published.atmosphere) })} onReady={markReady} />
        ))}
        <div className='hero-v2-frame' style={{ aspectRatio: `${HERO_V2_ASSETS.width} / ${HERO_V2_ASSETS.height}` }}>
          {newest && <HeroV2Water outgoing={replacing ? (layers[0]?.scene ?? null) : null} incoming={newest.scene} fadeStart={replacing ? newest.readyAt : null} />}
          {newest && <HeroV2Sun scene={newest.scene} />}
          {newest && <HeroV2Moon scene={newest.scene} />}
          <HeroV2Meteors />
          {HERO_V2_ASSETS.houses.map((box, i) => (
            <i key={i} className='hero-v2-house' data-house-box={i} style={{ left: x(box.x), top: y(box.y), width: x(box.width), height: y(box.height) }} />
          ))}
          {HERO_V2_ASSETS.anchors.map((anchor) => (
            <i key={anchor.name} className='hero-v2-anchor' data-anchor={anchor.name} style={{ left: x(anchor.x), top: y(anchor.y) }} />
          ))}
        </div>
      </div>
      {/* PR 03: the four doors, outside the aria-hidden root and before the copy (tab order like the labels). */}
      {doorScene && <HeroV2Doors scene={doorScene} />}
    </>
  );
}
