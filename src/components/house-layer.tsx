'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { enterHouse, exitHouse, markOpen, selectProject, useHouseView } from '@/components/house-store';
import { useAfterPaint } from '@/components/use-after-paint';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { houseZoom } from '@/lib/house-zoom';
import { KITCHEN_HOUSE, KITCHEN_PATH, opensKitchen, takeKitchenReturn } from '@/lib/kitchen-entry';
import type { HousePanel } from '@/types/house';

/** The panel is its own chunk: it is fetched after first paint, so the first JavaScript only carries this small layer. */
const HousePanelView = dynamic(() => import('@/components/house-panel').then((module) => module.HousePanelView), { ssr: false });

/** How long the picture zooms before the panel opens (the CSS transition is a little longer, so it settles under the panel). */
const ENTER_MS = 600;

/** With the kitchen as destination, the picture fades to the scene's dark this long before the navigation (the same 300 ms as the CSS transition of `html[data-kitchen-leaving]`). */
const CURTAIN_MS = 300;

/** If the kitchen has not replaced the pier this long after the navigation started (offline, a failed request), the curtain lifts and the house is left. */
const KITCHEN_FAILSAFE_MS = 6000;

const ZOOM_VARS = ['--zx', '--zy', '--zs', '--tx', '--ty'] as const;

/** Puts the focus back where the visitor was: the element that opened the house, or that house's label. */
function focusOpener(opener: HTMLElement | null, house: number): void {
  const target = opener && opener.isConnected && !opener.closest('[inert]') ? opener : document.querySelector<HTMLElement>(`.hotspot[data-house='${house}']`);
  target?.focus({ preventScroll: true });
}

/**
 * Enter a house (S5). The state lives in `house-store`; this layer turns it into the page:
 *  - `data-house` and the zoom variables on `.hero` (the stylesheet zooms the picture toward the house, hides the labels and the copy);
 *  - once the zoom has run (at once with reduced motion, which does not zoom at all) the panel opens as a dialog;
 *  - the page behind does not scroll while the panel is open; Esc backs out one step; focus goes back to the opener on exit;
 *  - the red house (`KITCHEN_HOUSE`) has the kitchen as its interior: after the zoom the picture fades out and the page navigates to `/cocina`
 *    (at once with reduced motion); the other houses open their panel;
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
  const toKitchen = house !== null && phase === 'entering' && opensKitchen(house, project);
  const navigated = useRef(false);
  const failsafe = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!ready) return;
    void import('@/components/house-panel');
    router.prefetch(KITCHEN_PATH);
  }, [ready, router]);

  // Back from the kitchen through «Volver al muelle»: the focus lands on the red-house label.
  useEffect(() => {
    let marked = false;
    try {
      marked = takeKitchenReturn(window.sessionStorage);
    } catch {
      // Storage blocked: nothing to restore.
    }
    if (marked) focusOpener(null, KITCHEN_HOUSE);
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
      const zoom = houseZoom({ width: hero.clientWidth, height: hero.clientHeight }, HERO_ASSETS, house);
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

  // The zoom runs first, then the panel.
  useEffect(() => {
    if (house === null || phase !== 'entering') return;
    if (toKitchen) {
      const html = document.documentElement;
      const go = (): void => {
        navigated.current = true;
        router.push(KITCHEN_PATH);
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
        html.dataset.kitchenLeaving = '';
      }, Math.max(0, ENTER_MS - CURTAIN_MS));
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
  }, [house, phase, reduced, toKitchen, router, leave]);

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
