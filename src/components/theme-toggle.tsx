'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';

function subscribe(): () => void {
  return () => undefined;
}

function getSnapshot(): boolean {
  return true;
}

function getServerSnapshot(): boolean {
  return false;
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  if (!mounted) {
    return (
      <button className='pill theme-toggle' aria-label='Cambiar tema' type='button'>
        <Sun aria-hidden='true' />
      </button>
    );
  }

  const isDark = resolvedTheme === 'dark';

  return (
    <button
      className='pill theme-toggle'
      aria-label='Cambiar tema'
      type='button'
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      title={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
    >
      {isDark ? <Sun aria-hidden='true' /> : <Moon aria-hidden='true' />}
    </button>
  );
}
