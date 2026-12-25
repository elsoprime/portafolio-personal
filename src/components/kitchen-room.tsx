'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { KitchenBox, inFace } from '@/components/kitchen-box';
import { CARVING_NAMES } from '@/lib/carving-myths';
import {
  CAMERA_START,
  destinationsFor,
  directionLabel,
  dragTurn,
  focalLength,
  glideCamera,
  glideDuration,
  keyTurn,
  turnCamera,
  turnDistance,
  zoneLabel,
  zoneOf,
  type Camera,
  type KitchenZone,
} from '@/lib/kitchen-camera';
import { CARVING_ORDER, carvingBox, doorBox, faceFallback } from '@/lib/kitchen-pictures';
import type { Carving } from '@/types/content';
import type { ProjectObject } from '@/types/house';
import './kitchen-room.css';

/**
 * The first-person kitchen (M7, definitive walls): a CSS 3D box of four painted walls around a fixed point of view. The visitor turns
 * the view with the buttons, by dragging, or with the arrow keys; the left wall holds the bookcase with the carvings (each a real
 * button that opens its ficha) and the framed prints and photos, the window faces the front and the door of the exit wall leads
 * back to the pier. The camera is a transform written straight to the DOM on every frame (no React render per frame); React only
 * re-renders when the view changes zone (the caption and the turn buttons).
 *
 * The room is shown once the front wall (and the view of the window behind it) has decoded; until then the blurred front stands in.
 * With reduced motion the turns are instant; `touch-action: pan-y` leaves the vertical gesture to the page.
 */

/** Gives up waiting for the front to decode (a broken image must not keep the room hidden). */
const READY_FAILSAFE_MS = 10_000;

function CarvingButton({ project, carving, selected, onSelect, onFocus }: { project: ProjectObject; carving: Carving; selected: boolean; onSelect: (project: ProjectObject, opener: HTMLButtonElement) => void; onFocus: () => void }) {
  return (
    <button
      className={`kitchen-hotspot${selected ? ' is-selected' : ''}`}
      type='button'
      style={{ ...inFace(carvingBox(carving)), backgroundImage: `url(/interior/${carving}.webp)` }}
      data-carving={carving}
      data-slug={project.slug}
      onClick={(event) => onSelect(project, event.currentTarget)}
      onFocus={onFocus}
      aria-haspopup='dialog'
      aria-expanded={selected}
    >
      <span className='sr-only'>{`${CARVING_NAMES[carving]}: ${project.title}`}</span>
    </button>
  );
}

export function KitchenRoom({ shelf, selectedSlug, onSelect, onLeave }: { shelf: readonly ProjectObject[]; selectedSlug: string | null; onSelect: (project: ProjectObject, opener: HTMLButtonElement) => void; onLeave: () => void }) {
  const roomRef = useRef<HTMLDivElement>(null);
  const eyeRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<HTMLDivElement>(null);
  const camera = useRef<Camera>({ ...CAMERA_START });
  const focal = useRef(700);
  const flight = useRef(0);
  const zoneRef = useRef<KitchenZone>('center');
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const frontImage = useRef<HTMLImageElement>(null);
  const windowImage = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(false);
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
      const duration = glideDuration(turnDistance(from.yaw, to), window.matchMedia('(prefers-reduced-motion: reduce)').matches);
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

  // The room is shown when the front wall and the view behind its window have decoded (decode() waits for the download too); a failure still
  // shows the room, and so does the failsafe. Then the other three walls decode while the browser is idle, ready before the first turn.
  useEffect(() => {
    let cancelled = false;
    const decoded = (image: HTMLImageElement | null): Promise<unknown> => (image ? image.decode().catch(() => undefined) : Promise.resolve());
    const show = (): void => {
      if (!cancelled) setReady(true);
    };
    void Promise.all([decoded(frontImage.current), decoded(windowImage.current)]).then(show);
    const failsafe = window.setTimeout(show, READY_FAILSAFE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(failsafe);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const others = Array.from(roomRef.current?.querySelectorAll<HTMLImageElement>('.kwall:not([data-wall="frente"]) > .kwall-flat > picture > img') ?? []);
    const run = (): void => {
      for (const image of others) void image.decode().catch(() => undefined);
    };
    if (typeof window.requestIdleCallback === 'function') {
      const handle = window.requestIdleCallback(run, { timeout: 2000 });
      return () => window.cancelIdleCallback(handle);
    }
    const handle = window.setTimeout(run, 300);
    return () => window.clearTimeout(handle);
  }, [ready]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.target instanceof Element && event.target.closest('button, a')) return;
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
  // The carvings in the order they stand on the bookcase, top to bottom: the focus walks them that way.
  const carvings = shelf.flatMap((project) => (project.carving === null ? [] : [{ project, carving: project.carving }])).sort((a, b) => CARVING_ORDER.indexOf(a.carving) - CARVING_ORDER.indexOf(b.carving));

  return (
    <div className='kroom-stage' onKeyDown={onKeyDown} onKeyDownCapture={(event) => (event.key === 'Escape' ? halt() : undefined)}>
      <div
        ref={roomRef}
        className='kroom'
        tabIndex={0}
        role='region'
        aria-label='Cocina: arrastra para girar o usa las flechas del teclado. Inicio vuelve al frente.'
        data-ready={ready ? 'true' : undefined}
        style={{ backgroundImage: `url("${faceFallback('frente').blur}")` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        <div ref={eyeRef} className='kroom-eye'>
          <div ref={cameraRef} className='kroom-camera'>
            <KitchenBox
              frontImage={frontImage}
              windowImage={windowImage}
              left={carvings.map(({ project, carving }) => (
                <CarvingButton
                  key={project.slug}
                  project={project}
                  carving={carving}
                  selected={selectedSlug === project.slug}
                  onSelect={onSelect}
                  onFocus={() => {
                    // Reaching a carving with the keyboard brings the view to the bookcase.
                    if (zoneRef.current !== 'left') glide('left');
                  }}
                />
              ))}
              exit={
                <Link
                  className='kitchen-door'
                  href='/'
                  style={inFace(doorBox())}
                  aria-label='Puerta: salir al muelle'
                  onClick={onLeave}
                  onFocus={() => {
                    // Reaching the door with the keyboard brings the view to the exit wall.
                    if (zoneRef.current !== 'exit') glide('exit');
                  }}
                />
              }
            />
          </div>
        </div>
      </div>
      <span className='kroom-where'>{where}</span>
      <nav className='kroom-turns' aria-label='Mirar hacia otra zona'>
        <button className='kroom-turn' id='kroom-turn-left' type='button' data-to={toLeft} onClick={() => glide(toLeft)}>
          <b aria-hidden='true'>←</b>
          <span>{zoneLabel(toLeft)}</span>
        </button>
        <button className='kroom-turn' id='kroom-turn-right' type='button' data-to={toRight} onClick={() => glide(toRight)}>
          <span>{zoneLabel(toRight)}</span>
          <b aria-hidden='true'>→</b>
        </button>
      </nav>
    </div>
  );
}
