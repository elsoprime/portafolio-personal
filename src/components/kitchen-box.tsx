import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { DECORATIVE_PRINTS } from '@/lib/carving-illustrations';
import { PLATE_HEIGHT, PLATE_WIDTH, WALL_HEIGHT, WALL_WIDTH, type KitchenTextures } from '@/lib/kitchen-textures';

/**
 * The box of the first-person kitchen (M7): the planes of the room, laid out as in the owner-approved prototype
 * `cocina-pala.html`. Every plane is an empty `div` (decoration, no content) positioned in a 3D space whose origin is
 * the camera; the camera turns the whole box. Distances are room units (px at the camera's focal length). The front
 * wall is the plate itself; the side walls, floor, ceiling and the details are canvas textures cut from that plate.
 * `wall` is placed on the left wall (the shelf with the carvings).
 */

/** Where a plane or surface sits: translation, then a turn about Y and about X. */
type At = { x?: number; y?: number; z?: number; ry?: number; rx?: number };

const transformOf = ({ x = 0, y = 0, z = 0, ry = 0, rx = 0 }: At): string => `translate3d(${x}px,${y}px,${z}px) rotateY(${ry}deg) rotateX(${rx}deg)`;

/** An image fills the plane as a background; anything else is a CSS background (gradient or colour). */
const fillStyle = (fill: string): CSSProperties => (fill.startsWith('blob:') || fill.startsWith('data:') || fill.startsWith('/') ? { backgroundImage: `url("${fill}")` } : { background: fill });

export function Surface({ at, children }: { at: At; children?: ReactNode }) {
  return (
    <div className='kroom-surface' style={{ transform: transformOf(at) }}>
      {children}
    </div>
  );
}

export function Face({ w, h, fill, style, print }: { w: number; h: number; fill: string; style?: CSSProperties; print?: string }) {
  // A print is decoration only: an empty, aria-hidden plane (no button, no tab stop, no accessible name).
  return <div className='kroom-plane' style={{ width: w, height: h, ...fillStyle(fill), ...style }} data-print={print} aria-hidden={print ? 'true' : undefined} />;
}

/** A face on its own surface: the usual way to put a flat piece somewhere in the room. */
export function Plane({ at, w, h, fill, style, print }: { at: At; w: number; h: number; fill: string; style?: CSSProperties; print?: string }) {
  return (
    <Surface at={at}>
      <Face w={w} h={h} fill={fill} style={style} print={print} />
    </Surface>
  );
}

/** The returns of a corner: the painted profile of the front wall carried onto the side wall, with the post and the shelf ends. */
function CornerParts({ side, t }: { side: 'left' | 'right'; t: KitchenTextures }) {
  const right = side === 'right';
  const near = right ? -934 : 934;
  const sign = right ? -1 : 1;
  // `from` is the distance from the front corner into the side wall.
  const detail = (from: number, y: number, z: number, w: number, h: number, fill: string, style?: CSSProperties) => (
    <Plane at={{ x: near - sign * from, y, z }} w={w} h={h} fill={fill} style={style} />
  );
  return (
    <>
      <Plane at={{ z: 7 }} w={WALL_WIDTH} h={WALL_HEIGHT} fill={right ? t.cornerRight : t.cornerLeft} />
      {right ? (
        <>
          {/* The bookcase's side gable, with the four board edges carried onto it. */}
          <Plane at={{ x: near + 57, y: -55, z: 12 }} w={48} h={592} fill={t.upright} style={{ boxShadow: 'inset -5px 0 8px #351c11aa' }} />
          {(
            [
              [-344, 85],
              [-109, 80],
              [43, 78],
              [238, 80],
            ] as const
          ).map(([y, w]) => (
            <Fragment key={y}>{detail(w * 0.45 - 7, y, 21, w, 13, t.cornerBeam)}</Fragment>
          ))}
          {detail(85, -53, 17, 13, 595, t.upright)}
        </>
      ) : (
        <>
          {/* The corner post stops above the hearth rather than slicing through the firewood basket. */}
          {detail(13, -290, 13, 22, 350, t.upright)}
          {detail(63, -360, 12, 129, 16, t.cornerBeam, { filter: 'brightness(.72)' })}
        </>
      )}
    </>
  );
}

/** A shelf board seen from the room: top, underside, front edge, both ends and two brackets, with a soft shade under it. */
function Plank({ center, y, w, d, t }: { center: number; y: number; w: number; d: number; t: KitchenTextures }) {
  return (
    <>
      <Plane at={{ x: center, y: y - 1, z: d / 2, rx: 90 }} w={w} h={d} fill={t.shelfTop} />
      <Plane at={{ x: center, y: y + 9, z: d / 2, rx: -90 }} w={w} h={d} fill='#462c1b' />
      <Plane at={{ x: center, y: y + 4, z: d }} w={w} h={13} fill={t.board} />
      <Plane at={{ x: center - w / 2, y: y + 4, z: d / 2, ry: -90 }} w={d} h={13} fill={t.darkwood} />
      <Plane at={{ x: center + w / 2, y: y + 4, z: d / 2, ry: 90 }} w={d} h={13} fill={t.darkwood} />
      {[center - w * 0.37, center + w * 0.37].map((x) => (
        <Surface key={x} at={{ x, y: y + 32, z: 33, ry: 90 }}>
          <Face w={76} h={57} fill={t.darkwood} style={{ clipPath: 'polygon(0 0,100% 0,100% 100%)', backfaceVisibility: 'visible' }} />
        </Surface>
      ))}
      <Plane at={{ x: center, y: y + 38, z: 1 }} w={w} h={70} fill='linear-gradient(#170805a8,transparent)' />
    </>
  );
}

/** The right wall: the door with its posts, hinges and handle, the utensil rail, the little shelf with the basket. */
function RightWall({ t }: { t: KitchenTextures }) {
  const doorX = 125;
  const rail = -456;
  const shelf = { x: -445, y: 192 };
  const utensil = (src: string, box: readonly [number, number], x: number, h: number, key: string) => (
    <Plane key={key} at={{ x, y: -153 + h / 2, z: 30 }} w={(box[0] / box[1]) * h} h={h} fill={src} style={{ filter: 'drop-shadow(4px 5px 2px #1b100a88)' }} />
  );
  return (
    <Surface at={{ x: 835.5, z: 125, ry: -90 }}>
      <Face w={WALL_WIDTH} h={WALL_HEIGHT} fill={t.woodRight} />
      <CornerParts side='right' t={t} />
      <Plane at={{ y: -423, z: 3 }} w={1891} h={26} fill={t.beam} />
      <Plane at={{ y: 425, z: 3 }} w={1891} h={23} fill={t.beam} />
      {/* Door. */}
      <Plane at={{ x: doorX, y: 72, z: 5 }} w={468} h={800} fill='#1c120e' />
      <Plane at={{ x: doorX, y: 81, z: 8 }} w={405} h={780} fill={t.door} />
      {[-1, 1].map((side) => (
        <Plane key={side} at={{ x: doorX + side * 218, y: 69, z: 16 }} w={24} h={802} fill={t.doorPost} style={{ boxShadow: 'inset 3px 0 2px #d5a37544, inset -3px 0 4px #291710' }} />
      ))}
      <Plane at={{ x: doorX, y: -324, z: 19 }} w={468} h={30} fill={t.board} />
      <Plane at={{ x: doorX, y: 462, z: 16 }} w={465} h={16} fill={t.beam} />
      {[-209, 286].map((y) => (
        <Plane key={y} at={{ x: doorX - 140, y, z: 14 }} w={119} h={18} fill={t.hinge} />
      ))}
      <Plane at={{ x: doorX + 160, y: 72, z: 17 }} w={32} h={76} fill={t.knob} />
      {/* Utensil rail. */}
      <Plane at={{ x: rail, y: -133, z: 4 }} w={357} h={34} fill='linear-gradient(#130906b3,transparent)' />
      <Plane at={{ x: rail, y: -148, z: 12 }} w={363} h={23} fill={t.board} />
      {utensil(t.spoon, [64, 175], rail - 92, 181, 'spoon')}
      {utensil(t.ladle, [59, 217], rail + 1, 211, 'ladle')}
      {utensil(t.skimmer, [63, 171], rail + 99, 177, 'skimmer')}
      {/* Little shelf with the basket. */}
      <Plane at={{ x: shelf.x, y: shelf.y, z: 66, rx: 90 }} w={537} h={129} fill={t.shelfTopWide} />
      <Plane at={{ x: shelf.x, y: shelf.y + 11, z: 130 }} w={538} h={23} fill={t.board} />
      {[shelf.x - 220, shelf.x + 220].map((x) => (
        <Fragment key={x}>
          <Plane at={{ x, y: shelf.y + 134, z: 112 }} w={32} h={244} fill={t.legFront} />
          <Plane at={{ x: x + 16, y: shelf.y + 134, z: 97, ry: 90 }} w={29} h={244} fill={t.legSide} />
        </Fragment>
      ))}
      <Plane at={{ x: shelf.x + 61, y: shelf.y - 80, z: 70 }} w={176} h={160} fill={t.basket} style={{ filter: 'drop-shadow(4px 3px 2px #23150c77)' }} />
      <Plane at={{ x: -780, y: 30, z: 4 }} w={18} h={860} fill={t.wallPost} />
    </Surface>
  );
}

export function KitchenBox({ textures: t, plate, wall }: { textures: KitchenTextures; plate: string; wall?: ReactNode }) {
  return (
    <>
      {/* Left wall: the shelves with the carvings stand on it. */}
      <Surface at={{ x: -835.5, z: 125, ry: 90 }}>
        <Face w={WALL_WIDTH} h={WALL_HEIGHT} fill={t.woodLeft} />
        <CornerParts side='left' t={t} />
        <Plane at={{ y: -423, z: 3 }} w={1891} h={26} fill={t.beam} />
        <Plane at={{ y: 425, z: 5 }} w={1891} h={22} fill={t.beam} />
        <Plank center={144} y={-83} w={980} d={105} t={t} />
        <Plank center={153} y={156} w={1070} d={116} t={t} />
        {/* «Decorativas, sin proyecto»: the framed prints stand on the lower shelf (M7-c). */}
        {DECORATIVE_PRINTS.map(({ id, x }) => {
          const texture = t.prints[id];
          return texture ? (
            <Fragment key={id}>
              <Plane at={{ x, y: 154, z: 48, rx: 90 }} w={150} h={30} fill='radial-gradient(ellipse,#1e0e06c4,transparent 70%)' />
              <Plane at={{ x, y: 76, z: 48 }} w={138} h={160} fill={texture} print={id} />
            </Fragment>
          ) : null;
        })}
        {wall}
      </Surface>
      {/* Front wall: the plate. */}
      <Plane at={{ z: -820 }} w={PLATE_WIDTH} h={PLATE_HEIGHT} fill={plate} />
      <Plane at={{ y: -470, z: 115, rx: -90 }} w={1690} h={1895} fill={t.ceiling} />
      <Plane at={{ y: 470, z: 115, rx: 90 }} w={1690} h={1895} fill={t.floor} />
      <RightWall t={t} />
      {/* Back wall, only seen at the very end of the turn. */}
      <Plane at={{ z: 1070, ry: 180 }} w={PLATE_WIDTH + 1} h={PLATE_HEIGHT} fill={t.darkwood} />
    </>
  );
}
