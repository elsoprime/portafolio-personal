'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { enterHouse, exitHouse, markOpen, selectProject, useHouseView } from '@/components/house-store';
import { useAfterPaint } from '@/components/use-after-paint';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { houseZoom } from '@/lib/house-zoom';
import type { HousePanel } from '@/types/house';

/** The panel is its own chunk: it is fetched after first paint, so the first JavaScript only carries this small layer. */
const HousePanelView = dynamic(() => import('@/components/house-panel').then((module) => module.HousePanelView), { ssr: false });

/** How long the picture zooms before the panel opens (the CSS transition is a little longer, so it settles under the panel). */
const ENTER_MS = 600;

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
 *  - `?casa=1..4` (parsed with Zod, loaded only when the URL has it) enters that house after hydration.
 */
export function HouseLayer({ panels }: { panels: readonly HousePanel[] }) {
  const view = useHouseView();
  const reduced = useReducedMotion();
  const ready = useAfterPaint();
  const openerRef = useRef<HTMLElement | null>(null);
  const pendingFocus = useRef<number | null>(null);
  const { house, phase, project } = view;

  useEffect(() => {
    if (ready) void import('@/components/house-panel');
  }, [ready]);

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
    const timer = window.setTimeout(markOpen, reduced ? 0 : ENTER_MS);
    return () => window.clearTimeout(timer);
  }, [house, phase, reduced]);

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
