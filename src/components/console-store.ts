import { useSyncExternalStore } from 'react';

/** Whether the console is open, and who opened it (the focus goes back there on close). Same shape as `house-store`. */
let open = false;
let opener: HTMLElement | null = null;
const listeners = new Set<() => void>();

function set(next: boolean): void {
  open = next;
  for (const listener of listeners) listener();
}

export const isConsoleOpen = (): boolean => open;
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useConsoleOpen = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );

/** Starts fetching the console UI (its own chunk), for when the visitor is about to open it. */
export const preloadConsole = (): Promise<unknown> => import('@/components/console-overlay');

export function openConsole(from?: HTMLElement | null): void {
  if (open) return;
  opener = from ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  set(true);
}

/** Closes it and, unless the command that closed it moved the focus on (entering a house), puts the focus back where it was. */
export function closeConsole(restoreFocus = true): void {
  if (!open) return;
  const target = opener;
  opener = null;
  set(false);
  if (!restoreFocus) return;
  // Otherwise the visible console button: only one is ever shown (the hero's on a desktop and over the Hero; on a phone past the Hero, the navbar's).
  const back =
    target && target.isConnected && target !== document.body
      ? target
      : [...document.querySelectorAll<HTMLElement>('[data-console-button]')].find((button) => button.getClientRects().length > 0);
  back?.focus({ preventScroll: true });
}

export function toggleConsole(from?: HTMLElement | null): void {
  if (open) closeConsole();
  else openConsole(from);
}
