import type { CSSProperties, ReactNode, Ref } from 'react';
import {
  KITCHEN_SIZES,
  caleucheLayer,
  ceilingFill,
  faceFallback,
  faceSrcSet,
  floorFill,
  frameLayers,
  windowFallback,
  windowSizes,
  windowSrcSet,
  type TileFill,
} from '@/lib/kitchen-pictures';
import { KITCHEN_WINDOW, type KitchenFaceName, type KitchenRect } from '@/lib/kitchen-walls';

/**
 * The box of the first-person kitchen: four painted walls (`<picture>`, AVIF then WebP, srcset by width) around the camera,
 * a ceiling and a floor from tiles, the window view on a layer of its own behind the front wall (D2) and a thin wooden post on
 * each vertical edge. No canvas: the room is HTML + CSS 3D. Distances are room units (px at the camera's focal length): every wall is
 * 16:9 and stands `DEPTH` away from the camera, which sits in the middle of the box.
 */

export const BOX_WIDTH = 1680;
export const BOX_HEIGHT = 945;
const DEPTH = BOX_WIDTH / 2;
/** Section of a corner post: the wood the walls end in. */
const POST = 46;
/** The window view sits this far behind the front wall. */
const WINDOW_BEHIND = 2;

/** Where each wall stands: a turn about Y moves the wall (that is `translateZ(-DEPTH)` of the front) to its side of the box. */
const WALLS: Readonly<Record<KitchenFaceName, number>> = { frente: 0, derecha: -90, salida: 180, izquierda: 90 };

/** A `top/left/width/height` in % of the wall: the measured zones of the manifest are in these units. */
export const inFace = (rect: KitchenRect): CSSProperties => ({ left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%` });

/** `<picture>` with an AVIF and a WebP source: the browser takes the first it can decode. */
function Sources({ avif, webp, sizes }: { avif: string; webp: string; sizes: string }) {
  return (
    <>
      <source type='image/avif' srcSet={avif} sizes={sizes} />
      <source type='image/webp' srcSet={webp} sizes={sizes} />
    </>
  );
}

function WallPicture({ name, priority, imageRef }: { name: KitchenFaceName; priority: 'high' | 'low'; imageRef?: Ref<HTMLImageElement> }) {
  const fallback = faceFallback(name);
  return (
    <picture>
      <Sources avif={faceSrcSet(name, 'avif')} webp={faceSrcSet(name, 'webp')} sizes={KITCHEN_SIZES} />
      {/* Decorative: the wall is the room itself, its content is in the layers. */}
      <img ref={imageRef} className='kwall-image' src={fallback.src} width={fallback.width} height={fallback.height} alt='' draggable={false} loading='eager' decoding='async' fetchPriority={priority} />
    </picture>
  );
}

/** The two posts of a wall: planes of wood standing `POST` in front of each vertical edge, so the neighbouring wall's seam hides behind them. */
function Posts() {
  return (
    <>
      <span className='kpost' data-edge='left' aria-hidden='true' style={{ width: POST, transform: `translateZ(${POST}px)` }} />
      <span className='kpost' data-edge='right' aria-hidden='true' style={{ width: POST, transform: `translateZ(${POST}px)` }} />
    </>
  );
}

/** The blur of a wall is painted under its picture until it decodes; the front has none: its window panes are transparent (the view is behind them) and the room's own background is the front's blur. */
function Wall({ name, priority, imageRef, behind, children }: { name: KitchenFaceName; priority: 'high' | 'low'; imageRef?: Ref<HTMLImageElement>; behind?: ReactNode; children?: ReactNode }) {
  return (
    <div
      className='kwall'
      data-wall={name}
      style={{ width: BOX_WIDTH, height: BOX_HEIGHT, marginLeft: -BOX_WIDTH / 2, marginTop: -BOX_HEIGHT / 2, transform: `rotateY(${WALLS[name]}deg) translateZ(${-DEPTH}px)`, ...(name === 'frente' ? {} : { backgroundImage: `url("${faceFallback(name).blur}")` }) }}
    >
      {behind}
      {/* One flat plane: the picture and its layers paint in document order (the 3D context is the wall's). */}
      <div className='kwall-flat'>
        <WallPicture name={name} priority={priority} imageRef={imageRef} />
        {children}
      </div>
      <Posts />
    </div>
  );
}

/** The day view of the window (D2): a layer of its own behind the glass of the front wall, at its measured place. */
function WindowView({ imageRef }: { imageRef?: Ref<HTMLImageElement> }) {
  const fallback = windowFallback();
  return (
    <div className='kwindow' data-layer='window-view' aria-hidden='true' style={{ ...inFace(KITCHEN_WINDOW.rect), transform: `translateZ(-${WINDOW_BEHIND}px)` }}>
      <picture>
        <Sources avif={windowSrcSet('avif')} webp={windowSrcSet('webp')} sizes={windowSizes()} />
        <img ref={imageRef} className='kwall-image' src={fallback.src} width={fallback.width} height={fallback.height} alt='' draggable={false} loading='eager' decoding='async' fetchPriority='high' />
      </picture>
    </div>
  );
}

/** What hangs in the seven frames of the left wall: the three myth prints (decoration) and the four photos of Chiloé (images with their text). */
function Frames() {
  return (
    <>
      {frameLayers().map((layer) => (
        <picture key={layer.id} className='kframe' data-kind={layer.kind} data-frame={layer.id} style={inFace(layer.rect)}>
          <source type='image/avif' srcSet={layer.avif} />
          <source type='image/webp' srcSet={layer.webp} />
          <img src={layer.webp} width={layer.width} height={layer.height} alt={layer.alt} draggable={false} loading='eager' decoding='async' fetchPriority='low' />
        </picture>
      ))}
    </>
  );
}

/** The Caleuche in its bottle on the top shelf (T3): decoration with a text (not a button), a soft shadow under the stand so it sits on the plank. */
function Caleuche() {
  const layer = caleucheLayer();
  return (
    <div className='kcaleuche' data-layer='caleuche' style={inFace(layer.box)}>
      <span className='kcaleuche-shadow' aria-hidden='true' />
      <picture>
        <source type='image/avif' srcSet={layer.avifSrcSet} sizes={layer.sizes} />
        <source type='image/webp' srcSet={layer.webpSrcSet} sizes={layer.sizes} />
        <img src={layer.src} width={layer.width} height={layer.height} alt={layer.alt} draggable={false} loading='eager' decoding='async' fetchPriority='low' />
      </picture>
    </div>
  );
}

const tileStyle = (fill: TileFill, light: string): CSSProperties => ({
  backgroundImage: `${light}, image-set(url("${fill.avif}") type("image/avif"), url("${fill.webp}") type("image/webp"))`,
  backgroundSize: `100% 100%, ${fill.tileWidth}px auto`,
});

export function KitchenBox({ frontImage, windowImage, left, exit }: { frontImage?: Ref<HTMLImageElement>; windowImage?: Ref<HTMLImageElement>; left?: ReactNode; exit?: ReactNode }) {
  const span = BOX_WIDTH + 4;
  return (
    <>
      <Wall name='frente' priority='high' imageRef={frontImage} behind={<WindowView imageRef={windowImage} />} />
      <Wall name='izquierda' priority='low'>
        <Frames />
        <Caleuche />
        {left}
      </Wall>
      <Wall name='derecha' priority='low' />
      <Wall name='salida' priority='low'>
        {exit}
      </Wall>
      {/* The tiles are lit with CSS (a lamp-lit centre, shade toward the walls): the ceiling's tile is dark and soft, the floor has no light of its own. */}
      <div
        className='kplane kceiling'
        data-plane='ceiling'
        style={{ width: span, height: span, marginLeft: -span / 2, marginTop: -span / 2, transform: `translateY(${-BOX_HEIGHT / 2 + 1}px) rotateX(-90deg)`, ...tileStyle(ceilingFill(), 'radial-gradient(ellipse at 50% 50%, #3a1d0c00 0%, #170a0470 75%), linear-gradient(#2a140655, #2a140655)') }}
      />
      <div
        className='kplane kfloor'
        data-plane='floor'
        style={{ width: span, height: span, marginLeft: -span / 2, marginTop: -span / 2, transform: `translateY(${BOX_HEIGHT / 2 - 1}px) rotateX(90deg)`, ...tileStyle(floorFill(), 'radial-gradient(ellipse at 50% 50%, #ffcf8a40 0%, #0a050200 55%), linear-gradient(#1a0d0540, #1a0d0540)') }}
      />
    </>
  );
}
