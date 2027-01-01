'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { enterHouse, exitHouse, markOpen, selectProject, useHouseView } from '@/components/house-store';
import { useAfterPaint } from '@/components/use-after-paint';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { hotspotRect } from '@/lib/hero-layout';
import { HERO_V2_LIGHT, heroV2HouseRect, heroV2Zoom } from '@/lib/hero-v2-zoom';
import { houseZoom } from '@/lib/house-zoom';
import { KITCHEN_PATH, ROOM_PATH, houseEntry, takeHouseReturn, zoomedPoint } from '@/lib/kitchen-entry';
import type { HousePanel } from '@/types/house';

/** The panel is its own chunk: it is fetched after first paint, so the first JavaScript only carries this small layer. */
const HousePanelView = dynamic(() => import('@/components/house-panel').then((module) => module.HousePanelView), { ssr: false });

/** How long the picture zooms before the panel opens (the CSS transition is a little longer, so it settles under the panel). */
const ENTER_MS = 600;

/** If the interior (kitchen, room) has not replaced the pier this long after the navigation started (offline, a failed request), the curtain lifts and the house is left. */
const KITCHEN_FAILSAFE_MS = 6000;

const ZOOM_VARS = ['--zx', '--zy', '--zs', '--tx', '--ty'] as const;

/** Puts the focus back where the visitor was: the element that opened the house, or that house's label (its V2 door with `?hero=v2`, where the old label is hidden). */
function focusOpener(opener: HTMLElement | null, house: number): void {
  const target = opener && opener.isConnected && !opener.closest('[inert]') ? opener : document.querySelector<HTMLElement>(`.hero-v2-door[data-house='${house}']`) ?? document.querySelector<HTMLElement>(`.hotspot[data-house='${house}']`);
  target?.focus({ preventScroll: true });
}

/**
 * Enter a house (S5). The state lives in `house-store`; this layer turns it into the page:
 *  - `data-house` and the zoom variables on `.hero` (the stylesheet zooms the picture toward the house, hides the labels and the copy);
 *  - once the zoom has run (at once with reduced motion, which does not zoom at all) the panel opens as a dialog;
 *  - the page behind does not scroll while the panel is open; Esc backs out one step; focus goes back to the opener on exit;
 *  - a house with an interior route (`houseEntry`: the red house's kitchen, the yellow house's room) navigates to it after the zoom (at once with
 *    reduced motion), under its curtain: the kitchen's dark fade, or the room's warm veil opening from the lit window of the yellow house (D-a);
 *    the other houses open their panel;
 *  - `?casa=1..4` (parsed with Zod, loaded only when the URL has it) enters that house after hydration.
 */
export function HouseLayer({ panels }: { panels: readonly HousePanel[] }) {
  const view = useHouseView();
  const router = useRouter();
  const reduced = useReducedMotion();
  const ready = useAfterPaint();
  const openerRef = useRef<HTMLElement | null>(null);
  const pendingFocus = useRef<number | null>(null);
  const { house, phase, project } = view;
  // A constant of kitchen-entry.ts (or null): a stable dependency.
  const trip = house !== null && phase === 'entering' ? houseEntry(house, project) : null;
  const navigated = useRef(false);
  const failsafe = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!ready) return;
    void import('@/components/house-panel');
    router.prefetch(KITCHEN_PATH);
    router.prefetch(ROOM_PATH);
  }, [ready, router]);

  // Back from an interior through «Volver al muelle» or its door: the focus lands on that house's label.
  useEffect(() => {
    let marked: number | null = null;
    try {
      marked = takeHouseReturn(window.sessionStorage);
    } catch {
      // Storage blocked: nothing to restore.
    }
    if (marked !== null) focusOpener(null, marked);
  }, []);

  // Leaving the page for the kitchen: the store must not keep the house entered (the pier is a fresh page on the way back).
  useEffect(
    () => () => {
      window.clearTimeout(failsafe.current);
      if (navigated.current) exitHouse();
    },
    [],
  );

  useEffect(() => {
    if (!window.location.search.includes('casa')) return;
    let cancelled = false;
    void import('@/lib/house-deeplink').then(({ parseHouseParam }) => {
      const index = parseHouseParam(window.location.search);
      if (!cancelled && index !== null) enterHouse(index);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const leave = useCallback(
    (restoreFocus = true) => {
      // Backing out (Esc, Salir) abandons a kitchen trip still under way: its curtain lifts and its failsafe is cancelled,
      // so the failsafe can never close a house entered afterwards.
      window.clearTimeout(failsafe.current);
      navigated.current = false;
      delete document.documentElement.dataset.kitchenLeaving;
      const opener = exitHouse();
      if (!restoreFocus || house === null) return;
      pendingFocus.current = house;
      openerRef.current = opener;
    },
    [house],
  );

  // The picture: which house, and the zoom toward it (none with reduced motion).
  useLayoutEffect(() => {
    const hero = document.getElementById('hero');
    if (!hero || house === null) return;
    const apply = (): void => {
      hero.dataset.house = String(house);
      if (reduced) return;
      const size = { width: hero.clientWidth, height: hero.clientHeight };
      // `.hero-v2` is in the page only with `?hero=v2` on desktop: then the zoom is on its own frame (PR 03, D1), not on the hidden stage.
      const zoom = hero.querySelector(':scope > .hero-v2') ? heroV2Zoom(size, house) : houseZoom(size, HERO_ASSETS, house);
      hero.style.setProperty('--zx', `${zoom.originX}px`);
      hero.style.setProperty('--zy', `${zoom.originY}px`);
      hero.style.setProperty('--zs', String(zoom.scale));
      hero.style.setProperty('--tx', `${zoom.translateX}px`);
      hero.style.setProperty('--ty', `${zoom.translateY}px`);
    };
    apply();
    window.addEventListener('resize', apply);
    return () => {
      window.removeEventListener('resize', apply);
      delete hero.dataset.house;
      for (const name of ZOOM_VARS) hero.style.removeProperty(name);
    };
  }, [house, reduced]);

  // The zoom runs first, then the panel (or the interior).
  useEffect(() => {
    if (house === null || phase !== 'entering') return;
    if (trip) {
      const html = document.documentElement;
      const go = (): void => {
        navigated.current = true;
        router.push(trip.path);
        window.clearTimeout(failsafe.current);
        // The pier unmounts when the kitchen arrives (and clears this); still here means the navigation failed.
        failsafe.current = window.setTimeout(() => {
          navigated.current = false;
          delete html.dataset.kitchenLeaving;
          leave();
        }, KITCHEN_FAILSAFE_MS);
      };
      if (reduced) {
        go();
        return;
      }
      const curtain = window.setTimeout(() => {
        // The warm veil opens from the lit window, wherever the zoom has put it on the screen.
        const hero = document.getElementById('hero');
        if (trip.light && hero) {
          const size = { width: hero.clientWidth, height: hero.clientHeight };
          const v2 = hero.querySelector(':scope > .hero-v2') !== null;
          const point = v2 ? zoomedPoint(heroV2Zoom(size, house), heroV2HouseRect(size, house), HERO_V2_LIGHT) : zoomedPoint(houseZoom(size, HERO_ASSETS, house), hotspotRect(size, HERO_ASSETS, house), trip.light);
          const box = hero.getBoundingClientRect();
          html.style.setProperty('--veil-x', `${Math.round(box.left + point.x)}px`);
          html.style.setProperty('--veil-y', `${Math.round(box.top + point.y)}px`);
        }
        html.dataset.kitchenLeaving = trip.curtain;
      }, Math.max(0, ENTER_MS - trip.lead));
      const timer = window.setTimeout(go, ENTER_MS);
      return () => {
        window.clearTimeout(curtain);
        window.clearTimeout(timer);
        // Backed out (Esc) before leaving: the curtain goes away. Once navigated, the kitchen lifts it itself.
        if (!navigated.current) delete html.dataset.kitchenLeaving;
      };
    }
    const timer = window.setTimeout(markOpen, reduced ? 0 : ENTER_MS);
    return () => window.clearTimeout(timer);
  }, [house, phase, reduced, trip, router, leave]);

  // The page behind the panel stays put while it is open.
  useLayoutEffect(() => {
    if (house === null || phase !== 'open') return;
    const root = document.documentElement;
    root.dataset.houseOpen = '';
    return () => {
      delete root.dataset.houseOpen;
    };
  }, [house, phase]);

  // Esc backs out one step (an open project, then the house); a link to a page section closes the house and lets the link scroll.
  useEffect(() => {
    if (house === null) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('.console.open')) return;
      event.preventDefault();
      if (project !== null) selectProject(null);
      else leave();
    };
    const onClick = (event: MouseEvent): void => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest('a[href^="/#"]');
      if (!link || link.closest('.house-panel')) return;
      delete document.documentElement.dataset.houseOpen;
      exitHouse();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onClick, true);
    };
  }, [house, project, leave]);

  // After leaving, the picture is back and the labels are visible again: only then can they take the focus.
  const closed = house === null;
  useEffect(() => {
    if (!closed || pendingFocus.current === null) return;
    focusOpener(openerRef.current, pendingFocus.current);
    pendingFocus.current = null;
    openerRef.current = null;
  }, [closed]);

  const panel = house === null ? undefined : panels[house];
  if (!panel || phase !== 'open') return null;
  return <HousePanelView panels={panels} panel={panel} project={project} onLeave={leave} />;
}
