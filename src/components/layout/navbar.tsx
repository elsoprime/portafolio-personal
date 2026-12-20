'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { ConsoleButton } from '@/components/console-button';
import { ThemeToggle } from '@/components/theme-toggle';
import type { NavSection } from '@/lib/sections';

/** Section anchors always point at the home page, so they work from /proyectos too. */
export function Navbar({ sections }: { sections: NavSection[] }) {
  const pathname = usePathname();
  const navbarRef = useRef<HTMLElement>(null);

  // Solid navbar once the hero is behind, so section content never shows through the menu.
  useEffect(() => {
    const navbar = navbarRef.current;
    if (!navbar) return;
    const hero = document.querySelector<HTMLElement>('.hero');
    const sync = () => navbar.classList.toggle('solid', !hero || window.scrollY > hero.offsetHeight - 80);
    sync();
    window.addEventListener('scroll', sync, { passive: true });
    return () => window.removeEventListener('scroll', sync);
  }, [pathname]);

  return (
    <header className='navbar' ref={navbarRef}>
      <Link className='brand' href='/'>
        <span className='br'>{'<'}</span>elso<span className='brand-muted'>prime</span>
        <span className='br'>{'/>'}</span>
      </Link>
      <nav className='nav-links' aria-label='Principal'>
        {sections.map((section) => (
          <Link key={section.id} href={`/#${section.id}`}>
            <span className='num'>{section.num}</span>
            {section.label}
          </Link>
        ))}
      </nav>
      {pathname === '/' ? <ConsoleButton className='pill nav-console' label='Consola' /> : null}
      <ThemeToggle />
    </header>
  );
}
