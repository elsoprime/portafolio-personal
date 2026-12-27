import type { CSSProperties, ReactNode, Ref } from 'react';
import { caleucheLayer, frameLayers } from '@/lib/kitchen-pictures';
import { WALL_SIZES, type FaceName, type FaceRect, type TileFill, type WallPictures, type WindowView as View } from '@/lib/room-pictures';

/**
 * The box of a first-person room (the kitchen, the yellow room): four painted walls (`<picture>`, AVIF then WebP, srcset by width) around
 * the camera, a ceiling and a floor from tiles, the window view on a layer of its own behind the front wall (D2; a day and a night view
 * stacked when the room has both) and a thin wooden post on each vertical edge. Each room passes its manifest (`pictures`) and its layers
 * per wall: over the picture (`layers`) or under it, seen through its transparent zones (`under`). No canvas: the room is HTML + CSS 3D.
 * Distances are room units (px at the camera's focal length): every wall is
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
const WALLS: Readonly<Record<FaceName, number>> = { frente: 0, derecha: -90, salida: 180, izquierda: 90 };

/** A `top/left/width/height` in % of the wall: the measured zones of the manifest are in these units. */
export const inFace = (rect: FaceRect): CSSProperties => ({ left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%` });

/** `<picture>` with an AVIF and a WebP source: the browser takes the first it can decode. */
function Sources({ avif, webp, sizes }: { avif: string; webp: string; sizes: string }) {
  return (
    <>
      <source type='image/avif' srcSet={avif} sizes={sizes} />
      <source type='image/webp' srcSet={webp} sizes={sizes} />
    </>
  );
}

function WallPicture({ pictures, name, priority, imageRef }: { pictures: WallPictures; name: FaceName; priority: 'high' | 'low'; imageRef?: Ref<HTMLImageElement> }) {
  const fallback = pictures.faceFallback(name);
  return (
    <picture>
      <Sources avif={pictures.faceSrcSet(name, 'avif')} webp={pictures.faceSrcSet(name, 'webp')} sizes={WALL_SIZES} />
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
function Wall({ pictures, name, priority, imageRef, behind, under, children }: { pictures: WallPictures; name: FaceName; priority: 'high' | 'low'; imageRef?: Ref<HTMLImageElement>; behind?: ReactNode; under?: ReactNode; children?: ReactNode }) {
  return (
    <div
      className='kwall'
      data-wall={name}
      style={{ width: BOX_WIDTH, height: BOX_HEIGHT, marginLeft: -BOX_WIDTH / 2, marginTop: -BOX_HEIGHT / 2, transform: `rotateY(${WALLS[name]}deg) translateZ(${-DEPTH}px)`, ...(name === 'frente' ? {} : { backgroundImage: `url("${pictures.faceFallback(name).blur}")` }) }}
    >
      {behind}
      {/* One flat plane: the picture and its layers paint in document order (the 3D context is the wall's). */}
      <div className='kwall-flat'>
        {under}
        <WallPicture pictures={pictures} name={name} priority={priority} imageRef={imageRef} />
        {children}
      </div>
      <Posts />
    </div>
  );
}

function ViewPicture({ pictures, view, priority, imageRef, className }: { pictures: WallPictures; view: View; priority: 'high' | 'low'; imageRef?: Ref<HTMLImageElement>; className?: string }) {
  const fallback = pictures.windowFallback(view);
  return (
    <picture className={className}>
      <Sources avif={pictures.windowSrcSet('avif', view)} webp={pictures.windowSrcSet('webp', view)} sizes={pictures.windowSizes()} />
      <img ref={imageRef} className='kwall-image' src={fallback.src} width={fallback.width} height={fallback.height} alt='' draggable={false} loading='eager' decoding='async' fetchPriority={priority} />
    </picture>
  );
}

/**
 * The view of the window (D2): a layer of its own behind the glass of the front wall, at its measured place. With a night view, it lies over
 * the day one at opacity `--night` (set by the room from the hour of Ancud); the view that shows more is the one the room waits for (`imageRef`).
 */
function WindowView({ pictures, night, imageRef }: { pictures: WallPictures; night: number; imageRef?: Ref<HTMLImageElement> }) {
  const byNight = pictures.hasNightView && night >= 0.5;
  return (
    <div className='kwindow' data-layer='window-view' data-night={pictures.hasNightView ? night.toFixed(2) : undefined} aria-hidden='true' style={{ ...inFace(pictures.windowRect), transform: `translateZ(-${WINDOW_BEHIND}px)` }}>
      <ViewPicture pictures={pictures} view='day' priority={byNight ? 'low' : 'high'} imageRef={byNight ? undefined : imageRef} />
      {pictures.hasNightView ? <ViewPicture pictures={pictures} view='night' className='kwindow-night' priority={byNight ? 'high' : 'low'} imageRef={byNight ? imageRef : undefined} /> : null}
    </div>
  );
}

/** What hangs in the seven frames of the kitchen's left wall: the three myth prints (decoration) and the four photos of Chiloé (images with their text). */
export function Frames() {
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

/** The Caleuche in its bottle on the kitchen's top shelf (T3): decoration with a text (not a button), a soft shadow under the stand so it sits on the plank. */
export function Caleuche() {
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

export type WallLayers = Partial<Record<FaceName, ReactNode>>;

export function KitchenBox({
  pictures,
  night = 0,
  frontImage,
  windowImage,
  layers = {},
  under = {},
}: {
  pictures: WallPictures;
  /** 0 day … 1 night: which view of the window shows (a room with a night view only). */
  night?: number;
  frontImage?: Ref<HTMLImageElement>;
  windowImage?: Ref<HTMLImageElement>;
  layers?: WallLayers;
  under?: WallLayers;
}) {
  const span = BOX_WIDTH + 4;
  return (
    <>
      <Wall pictures={pictures} name='frente' priority='high' imageRef={frontImage} behind={<WindowView pictures={pictures} night={night} imageRef={windowImage} />} under={under.frente}>
        {layers.frente}
      </Wall>
      <Wall pictures={pictures} name='izquierda' priority='low' under={under.izquierda}>
        {layers.izquierda}
      </Wall>
      <Wall pictures={pictures} name='derecha' priority='low' under={under.derecha}>
        {layers.derecha}
      </Wall>
      <Wall pictures={pictures} name='salida' priority='low' under={under.salida}>
        {layers.salida}
      </Wall>
      {/* The tiles are lit with CSS (a lamp-lit centre, shade toward the walls): the ceiling's tile is dark and soft, the floor has no light of its own. */}
      <div
        className='kplane kceiling'
        data-plane='ceiling'
        style={{ width: span, height: span, marginLeft: -span / 2, marginTop: -span / 2, transform: `translateY(${-BOX_HEIGHT / 2 + 1}px) rotateX(-90deg)`, ...tileStyle(pictures.ceilingFill(), 'radial-gradient(ellipse at 50% 50%, #3a1d0c00 0%, #170a0470 75%), linear-gradient(#2a140655, #2a140655)') }}
      />
      <div
        className='kplane kfloor'
        data-plane='floor'
        style={{ width: span, height: span, marginLeft: -span / 2, marginTop: -span / 2, transform: `translateY(${BOX_HEIGHT / 2 - 1}px) rotateX(90deg)`, ...tileStyle(pictures.floorFill(), 'radial-gradient(ellipse at 50% 50%, #ffcf8a40 0%, #0a050200 55%), linear-gradient(#1a0d0540, #1a0d0540)') }}
      />
    </>
  );
}
