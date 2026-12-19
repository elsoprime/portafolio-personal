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
      <button className='theme-toggle' aria-label='Cambiar tema' type='button'>
        <Sun className='theme-toggle-icon' />
      </button>
    );
  }

  const isDark = resolvedTheme === 'dark';

  return (
    <button
      className='theme-toggle'
      aria-label='Cambiar tema'
      type='button'
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      title={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
    >
      {isDark ? <Sun className='theme-toggle-icon' /> : <Moon className='theme-toggle-icon' />}
    </button>
  );
}
