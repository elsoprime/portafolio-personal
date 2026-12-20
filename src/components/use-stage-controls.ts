import { useEffect, type RefObject } from 'react';
import { activateHouse } from '@/components/house-activation';
import { dragNudge, keyNudge, type Nudge } from '@/scene/camera';
import type { HouseIndex } from '@/scene/constants';
import type { SceneController } from '@/scene/controller';

/** A press that moves less than this many pixels is a click, not a drag. */
const CLICK_SLOP = 6;

/**
 * Direct manipulation of the scene on its stage: drag to look around, arrow keys on the focused
 * stage, hover lights up a house and a click on a house activates it. With reduced motion the camera
 * stays put (no drag, no arrow keys). The canvas is `touch-action: pan-y`, so a vertical swipe scrolls
 * the page (the browser then sends `pointercancel`).
 */
export function useStageControls(stageRef: RefObject<HTMLElement | null>, controller: SceneController | null, reducedMotion: boolean): void {
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !controller) return;
    let nudge: Nudge = { theta: 0, phi: 0 };
    let drag: { x: number; y: number; start: Nudge; moved: number } | null = null;
    let hoverFrame = 0;
    let hovered: HouseIndex | null = null;

    const local = (ev: PointerEvent): { x: number; y: number; width: number; height: number } => {
      const box = stage.getBoundingClientRect();
      return { x: ev.clientX - box.left, y: ev.clientY - box.top, width: box.width, height: box.height };
    };
    const setHover = (index: HouseIndex | null): void => {
      if (index === hovered) return;
      hovered = index;
      controller.setHover(index);
      if (index === null) delete stage.dataset.hover;
      else stage.dataset.hover = '';
    };

    const onPointerDown = (ev: PointerEvent): void => {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      drag = { x: ev.clientX, y: ev.clientY, start: nudge, moved: 0 };
      stage.setPointerCapture(ev.pointerId);
    };
    const onPointerMove = (ev: PointerEvent): void => {
      if (drag) {
        drag.moved = Math.max(drag.moved, Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y));
        if (!reducedMotion) {
          const { width, height } = local(ev);
          nudge = dragNudge(drag.start, ev.clientX - drag.x, ev.clientY - drag.y, width, height);
          controller.look(nudge);
        }
        return;
      }
      if (ev.pointerType !== 'mouse' || hoverFrame) return;
      const point = local(ev);
      hoverFrame = requestAnimationFrame(() => {
        hoverFrame = 0;
        setHover(controller.pick(point.x, point.y));
      });
    };
    const onPointerUp = (ev: PointerEvent): void => {
      const finished = drag;
      drag = null;
      if (!finished || finished.moved > CLICK_SLOP) return;
      const point = local(ev);
      const house = controller.pick(point.x, point.y);
      if (house !== null) activateHouse(house);
    };
    const onPointerCancel = (): void => {
      drag = null;
    };
    const onPointerLeave = (): void => {
      // A focused label keeps its house lit.
      if (document.activeElement?.closest('.house-tag')) return;
      setHover(null);
    };
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.target !== stage || reducedMotion) return;
      const next = keyNudge(nudge, ev.key);
      if (!next) return;
      ev.preventDefault();
      nudge = next;
      controller.look(nudge);
    };

    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerup', onPointerUp);
    stage.addEventListener('pointercancel', onPointerCancel);
    stage.addEventListener('pointerleave', onPointerLeave);
    stage.addEventListener('keydown', onKeyDown);
    return () => {
      stage.removeEventListener('pointerdown', onPointerDown);
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('pointerup', onPointerUp);
      stage.removeEventListener('pointercancel', onPointerCancel);
      stage.removeEventListener('pointerleave', onPointerLeave);
      stage.removeEventListener('keydown', onKeyDown);
      if (hoverFrame) cancelAnimationFrame(hoverFrame);
      delete stage.dataset.hover;
    };
  }, [stageRef, controller, reducedMotion]);
}
