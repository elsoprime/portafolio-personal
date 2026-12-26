import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

/** Without use the clock folds back into its medallion after this long (S3). */
const HIDE_MS = 6000;

/**
 * Fold and unfold of the arc clock (S3, D2): it starts as the medallion; hover, focus, a tap or a key opens it; 6 s without use fold it
 * again, never while the pointer is over it, the focus is inside it or a drag is going on (`hold`). `pinned` (the dev-only `?hud=abierto`)
 * keeps it open. `opened` stays true from the first unfold on (the lazy sprites wait for it). After a touch neither the pointer nor the
 * focus hold it: a tap leaves a sticky :hover and the focus where it landed, so on a phone it folds 6 s after the last touch (T3).
 */
export function useFold(root: RefObject<HTMLElement | null>, pinned: boolean) {
  const [expanded, setExpanded] = useState(false);
  const [opened, setOpened] = useState(false);
  const open = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const holding = useRef(false);
  const touched = useRef(false);

  const set = useCallback((next: boolean): void => {
    open.current = next;
    setExpanded(next);
    if (next) setOpened(true);
  }, []);

  const poke = useCallback((): void => {
    clearTimeout(timer.current);
    if (pinned || !open.current) return;
    const tryFold = (): void => {
      const node = root.current;
      const panel = node?.querySelector('.hud-panel');
      if (holding.current || (!touched.current && (node?.matches(':hover') || panel?.contains(document.activeElement)))) {
        timer.current = setTimeout(tryFold, HIDE_MS);
        return;
      }
      set(false);
    };
    timer.current = setTimeout(tryFold, HIDE_MS);
  }, [pinned, root, set]);

  const wake = useCallback((): void => {
    if (!open.current) set(true);
    poke();
  }, [poke, set]);

  const fold = useCallback((): void => {
    clearTimeout(timer.current);
    set(false);
  }, [set]);

  const hold = useCallback((on: boolean): void => {
    holding.current = on;
  }, []);

  useEffect(() => {
    poke();
    return () => clearTimeout(timer.current);
  }, [expanded, poke]);

  // A key opens it (S3) when nothing else has the keyboard: the page itself or the clock, never a field such as the console's.
  // The last input decides whether the pointer and the focus hold it open (a touch does not).
  useEffect(() => {
    const onPointer = (event: PointerEvent): void => {
      touched.current = event.pointerType === 'touch';
    };
    const onKey = (event: KeyboardEvent): void => {
      touched.current = false;
      if (['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'Escape'].includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target instanceof Node ? event.target : null;
      if (target === document.body || (target && root.current?.contains(target))) wake();
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [root, wake]);

  return { expanded: pinned || expanded, opened: pinned || opened, wake, poke, fold, hold };
}
