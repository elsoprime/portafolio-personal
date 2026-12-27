'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { KitchenBox, inFace } from '@/components/kitchen-box';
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
import type { Carving, Mito } from '@/types/content';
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

function CarvingSprite({ myth, carving, selected, onSelect, onFocus }: { myth: Mito | undefined; carving: Carving; selected: boolean; onSelect: (myth: Mito, opener: HTMLButtonElement) => void; onFocus: () => void }) {
  const style = { ...inFace(carvingBox(carving)), backgroundImage: `url(/interior/${carving}.webp)` };
  if (!myth) return <span className='kitchen-carving' style={style} data-carving={carving} aria-hidden='true' />;
  return (
    <button
      className={`kitchen-hotspot${selected ? ' is-selected' : ''}`}
      type='button'
      style={style}
      data-carving={carving}
      onClick={(event) => onSelect(myth, event.currentTarget)}
      onFocus={onFocus}
      aria-haspopup='dialog'
      aria-expanded={selected}
    >
      <span className='sr-only'>{myth.nombre}</span>
    </button>
  );
}

export function KitchenRoom({ myths, selectedFigure, onSelect, onLeave }: { myths: readonly Mito[]; selectedFigure: Carving | null; onSelect: (myth: Mito, opener: HTMLButtonElement) => void; onLeave: () => void }) {
  const roomRef = useRef<HTMLDivElement>(null);
  const eyeRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<HTMLDivElement>(null);
  const camera = useRef<Camera>({ ...CAMERA_START });
  const focal = useRef(700);
  const flight = useRef(0);
  const zoneRef = useRef<KitchenZone>('center');
  const drag = useRef<{ x: number; y: number; id: number; carving: boolean; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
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
    suppressClick.current = false;
    const target = event.target instanceof Element ? event.target : null;
    const carving = target?.closest('.kitchen-hotspot') !== null && target !== null;
    if (!carving && target?.closest('button, a')) return;
    halt();
    if (!carving) {
      event.currentTarget.focus({ preventScroll: true });
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, carving, moved: false };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (start.carving && !start.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      suppressClick.current = true;
    }
    const [yaw, pitch] = dragTurn(dx, dy, event.currentTarget.clientWidth);
    drag.current = { ...start, x: event.clientX, y: event.clientY, moved: true };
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
        onPointerUp={(event) => {
          if (drag.current?.id === event.pointerId) drag.current = null;
        }}
        onPointerCancel={(event) => {
          if (drag.current?.id !== event.pointerId) return;
          drag.current = null;
          suppressClick.current = false;
        }}
        onClickCapture={(event) => {
          if (!suppressClick.current) return;
          suppressClick.current = false;
          if (event.detail === 0) return;
          event.preventDefault();
          event.stopPropagation();
        }}
        onLostPointerCapture={(event) => {
          if (event.target === event.currentTarget && drag.current?.id === event.pointerId) {
            drag.current = null;
            suppressClick.current = false;
          }
        }}
      >
        <div ref={eyeRef} className='kroom-eye'>
          <div ref={cameraRef} className='kroom-camera'>
            <KitchenBox
              frontImage={frontImage}
              windowImage={windowImage}
              left={CARVING_ORDER.map((carving) => (
                <CarvingSprite
                  key={carving}
                  myth={myths.find((myth) => myth.figura === carving)}
                  carving={carving}
                  selected={selectedFigure === carving}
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
