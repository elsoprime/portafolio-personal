'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { closeConsole, isConsoleOpen, toggleConsole, useConsoleOpen } from '@/components/console-store';
import type { HousePanel } from '@/types/house';

/** The console UI is its own chunk, fetched when the visitor first opens it (or points at the button): the first JavaScript only has this host. */
const ConsoleOverlay = dynamic(() => import('@/components/console-overlay').then((module) => module.ConsoleOverlay), { ssr: false });

/** Keys that open the console, as in the artboard: `~`, the backtick, and `º` / `ª` of Spanish keyboards. */
const SHORTCUT_KEYS = ['~', '`', 'º', 'ª'];

/**
 * Keyboard shortcut and mount point of the console. Once opened the UI stays mounted (closed it is inert and hidden),
 * so the history and the output survive a close. Esc closes it from anywhere and is marked handled, so the house panel behind keeps its place.
 */
export function ConsoleHost({ panels }: { panels: readonly HousePanel[] }) {
  const open = useConsoleOpen();
  const [used, setUsed] = useState(false);

  // Derived during render (React's pattern for state that follows a store): mounted from the first open on.
  if (open && !used) setUsed(true);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const typing = event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]') !== null;
      if (!typing && SHORTCUT_KEYS.includes(event.key) && !event.metaKey && !(event.ctrlKey && !event.altKey)) {
        event.preventDefault();
        toggleConsole();
        return;
      }
      if (event.key === 'Escape' && isConsoleOpen()) {
        event.preventDefault();
        closeConsole();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return used ? <ConsoleOverlay panels={panels} /> : null;
}
