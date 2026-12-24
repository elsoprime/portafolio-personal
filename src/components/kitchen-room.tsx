'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { KitchenBox, Plane, Surface } from '@/components/kitchen-box';
import { CARVING_NAMES } from '@/lib/carving-myths';
import {
  CAMERA_START,
  VIEW_AT,
  destinationsFor,
  directionLabel,
  dragTurn,
  focalLength,
  glideCamera,
  glideDuration,
  keyTurn,
  turnCamera,
  zoneLabel,
  zoneOf,
  type Camera,
  type KitchenZone,
} from '@/lib/kitchen-camera';
import { buildKitchenTextures, type KitchenTextures } from '@/lib/kitchen-textures';
import type { Carving } from '@/types/content';
import type { ProjectObject } from '@/types/house';
import './kitchen-room.css';

/**
 * The first-person kitchen (M7-a, port of the owner-approved prototype `cocina-pala.html`): a CSS 3D box of planes around
 * a fixed point of view. The visitor turns the view with the buttons, by dragging, or with the arrow keys; the left wall
 * holds the shelf with the carvings (each a real button that opens its ficha), the window faces the front plate and the
 * door is on the right. The camera is a transform written straight to the DOM on every frame (no React render per
 * frame); React only re-renders when the view changes zone (the caption and the turn buttons).
 *
 * Until the textures are drawn (they are cut from the 1672 × 941 plate with canvas) the smaller plate is shown as a
 * still picture; with reduced motion the turns are instant; `touch-action: pan-y` leaves the vertical gesture to the page.
 */

const PLATE_FULL = '/interior/cocina-sin-tallas-1672.webp';
const PLATE_SMALL = '/interior/cocina-sin-tallas-960.webp';

/** The carving sprites are 440 × 489. Where each carving stands on the shelf of the left wall: `x` runs toward the window; `height` in room units. */
const PLAZAS: Record<Carving, { x: number; height: number }> = {
  pincoya: { x: -120, height: 178 },
  camahueto: { x: 150, height: 170 },
  trauco: { x: 420, height: 178 },
};
const SPRITE_RATIO = 440 / 489;
/** The upper board of the left wall's shelf: the carvings stand on it. */
const SHELF_BOTTOM = -83;

function CarvingButton({ project, carving, selected, onSelect, onFocus }: { project: ProjectObject; carving: Carving; selected: boolean; onSelect: (project: ProjectObject, opener: HTMLButtonElement) => void; onFocus: () => void }) {
  const { x, height } = PLAZAS[carving];
  const width = height * SPRITE_RATIO;
  return (
    <>
      <Plane at={{ x, y: SHELF_BOTTOM - 1, z: 58, rx: 90 }} w={width * 1.02} h={28} fill='radial-gradient(ellipse,#1e0e06bc,transparent 70%)' />
      <Surface at={{ x, y: SHELF_BOTTOM - height / 2 - 2, z: 58 }}>
        <button
          className={`kroom-plane kitchen-hotspot${selected ? ' is-selected' : ''}`}
          type='button'
          style={{ width, height, backgroundImage: `url(/interior/${carving}.webp)` }}
          data-carving={carving}
          data-slug={project.slug}
          onClick={(event) => onSelect(project, event.currentTarget)}
          onFocus={onFocus}
          aria-haspopup='dialog'
          aria-expanded={selected}
        >
          <span className='sr-only'>{`${CARVING_NAMES[carving]}: ${project.title}`}</span>
        </button>
      </Surface>
    </>
  );
}

export function KitchenRoom({ shelf, selectedSlug, onSelect }: { shelf: readonly ProjectObject[]; selectedSlug: string | null; onSelect: (project: ProjectObject, opener: HTMLButtonElement) => void }) {
  const roomRef = useRef<HTMLDivElement>(null);
  const eyeRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<HTMLDivElement>(null);
  const leftTurn = useRef<HTMLButtonElement>(null);
  const rightTurn = useRef<HTMLButtonElement>(null);
  const camera = useRef<Camera>({ ...CAMERA_START });
  const focal = useRef(700);
  const flight = useRef(0);
  const zoneRef = useRef<KitchenZone>('center');
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const [textures, setTextures] = useState<KitchenTextures | null>(null);
  const [zone, setZone] = useState<KitchenZone>('center');
  const [where, setWhere] = useState(() => directionLabel(CAMERA_START.yaw));

  // Writes the camera into the DOM; React hears about it only when the zone (and so the turn buttons) changes.
  const paint = useCallback(() => {
    const room = roomRef.current;
    const eye = cameraRef.current;
    if (!room || !eye) return;
    const { yaw, pitch } = camera.current;
    eye.style.transform = `translateZ(${focal.current}px) rotateX(${pitch}deg) rotateY(${yaw}deg)`;
    room.dataset.yaw = yaw.toFixed(1);
    const next = zoneOf(yaw);
    if (next !== zoneRef.current) {
      zoneRef.current = next;
      // A turn button that is about to disappear must not take the focus with it: the room keeps it.
      const [toLeft, toRight] = destinationsFor(next);
      const active = document.activeElement;
      if ((toLeft === null && active === leftTurn.current) || (toRight === null && active === rightTurn.current)) room.focus({ preventScroll: true });
      setZone(next);
    }
    setWhere(directionLabel(yaw));
  }, []);

  const halt = useCallback(() => {
    if (flight.current) cancelAnimationFrame(flight.current);
    flight.current = 0;
  }, []);

  const glide = useCallback(
    (to: KitchenZone) => {
      halt();
      const from = { ...camera.current };
      const duration = glideDuration(VIEW_AT[to] - from.yaw, window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      const begin = performance.now();
      const frame = (now: number): void => {
        const progress = duration ? Math.min(1, Math.max(0, (now - begin) / duration)) : 1;
        camera.current = glideCamera(from, to, progress);
        paint();
        flight.current = progress < 1 ? requestAnimationFrame(frame) : 0;
      };
      frame(begin);
    },
    [halt, paint],
  );

  const turn = useCallback(
    (yaw: number, pitch: number) => {
      halt();
      camera.current = turnCamera(camera.current, yaw, pitch);
      paint();
    },
    [halt, paint],
  );

  // The view follows the size of the room: the focal length frames the window in any screen.
  useEffect(() => {
    const room = roomRef.current;
    const eye = eyeRef.current;
    if (!room || !eye) return;
    const fit = (): void => {
      focal.current = focalLength(room.clientWidth, room.clientHeight);
      eye.style.perspective = `${focal.current}px`;
      paint();
    };
    const observer = new ResizeObserver(fit);
    observer.observe(room);
    fit();
    return () => {
      observer.disconnect();
      halt();
    };
  }, [paint, halt]);

  // The surfaces are cut from the 1672 px plate once it has loaded; the small plate stands in meanwhile.
  useEffect(() => {
    const image = new Image();
    let cancelled = false;
    let release: (() => void) | null = null;
    image.onload = () => {
      buildKitchenTextures(image, () => cancelled)
        .then((built) => {
          if (!built) return;
          release = built.release;
          setTextures(built.textures);
        })
        .catch(() => {
          // No canvas: the still picture stays.
        });
    };
    image.src = PLATE_FULL;
    return () => {
      cancelled = true;
      release?.();
    };
  }, []);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.target instanceof Element && event.target.closest('button')) return;
    halt();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    const [yaw, pitch] = dragTurn(event.clientX - start.x, event.clientY - start.y, event.currentTarget.clientWidth);
    drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
    turn(yaw, pitch);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const arrow = keyTurn(event.key);
    if (arrow) {
      event.preventDefault();
      turn(...arrow);
    } else if (event.key === 'Home') {
      event.preventDefault();
      glide('center');
    }
  };

  const [toLeft, toRight] = destinationsFor(zone);
  // The carvings in the order they stand on the shelf, left to right: the focus walks them that way.
  const carvings = shelf.flatMap((project) => (project.carving === null ? [] : [{ project, carving: project.carving }])).sort((a, b) => PLAZAS[a.carving].x - PLAZAS[b.carving].x);

  return (
    <div className='kroom-stage' onKeyDown={onKeyDown} onKeyDownCapture={(event) => (event.key === 'Escape' ? halt() : undefined)}>
      <div
        ref={roomRef}
        className='kroom'
        tabIndex={0}
        role='region'
        aria-label='Cocina: arrastra para girar o usa las flechas del teclado. Inicio vuelve al frente.'
        data-ready={textures ? 'true' : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        {/* Still picture until the room is drawn (the prototype's fallback); decorative. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className='kroom-fallback' src={PLATE_SMALL} alt='' width={960} height={540} draggable={false} aria-hidden='true' fetchPriority='high' />
        <div ref={eyeRef} className='kroom-eye'>
          <div ref={cameraRef} className='kroom-camera'>
            {textures ? (
              <KitchenBox
                textures={textures}
                plate={PLATE_FULL}
                wall={carvings.map(({ project, carving }) => (
                  <CarvingButton
                    key={project.slug}
                    project={project}
                    carving={carving}
                    selected={selectedSlug === project.slug}
                    onSelect={onSelect}
                    onFocus={() => {
                      // Reaching a carving with the keyboard brings the view to the shelf.
                      if (zoneRef.current !== 'left') glide('left');
                    }}
                  />
                ))}
              />
            ) : null}
          </div>
        </div>
      </div>
      <span className='kroom-where'>{where}</span>
      <nav className='kroom-turns' aria-label='Mirar hacia otra zona'>
        <button ref={leftTurn} className='kroom-turn' id='kroom-turn-left' type='button' hidden={toLeft === null} data-to={toLeft ?? undefined} onClick={() => (toLeft ? glide(toLeft) : undefined)}>
          <b aria-hidden='true'>←</b>
          <span>{toLeft ? zoneLabel(toLeft) : ''}</span>
        </button>
        <button ref={rightTurn} className='kroom-turn' id='kroom-turn-right' type='button' hidden={toRight === null} data-to={toRight ?? undefined} onClick={() => (toRight ? glide(toRight) : undefined)}>
          <span>{toRight ? zoneLabel(toRight) : ''}</span>
          <b aria-hidden='true'>→</b>
        </button>
      </nav>
    </div>
  );
}
