'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { ConsoleMadera } from '@/components/hero-madera';
import type { NavSection } from '@/lib/sections';
import './navbar.css';

/**
 * Section anchors always point at the home page, so they work from /proyectos too.
 * Over the Hero of / (M6.3 S4) the bar is not `.solid`: only the brand shows, in its capsule (navbar.css); the links and the console
 * button are hidden until the Hero is behind. Without a Hero (/proyectos) it is solid from the server render on.
 */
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
    <header className={pathname === '/' ? 'navbar' : 'navbar solid'} ref={navbarRef}>
      {/* Without JavaScript `solid` never comes: the bar keeps its links and the solid background on every scroll (navbar.css hides them otherwise). */}
      <noscript>
        <style>{'.navbar:not(.solid) .nav-links { opacity: 1; visibility: visible; } .navbar:not(.solid) { background: color-mix(in srgb, var(--bg) 84%, transparent); backdrop-filter: blur(14px); }'}</style>
      </noscript>
      <Link className='brand' href='/'>
        {/* The palafito of app/icon.svg (the favicon), inline so its strokes take the header's tone (currentColor, D2); the window stays orange.
            Decorative: the link is named by the alias next to it. */}
        <svg className='brand-icon' viewBox='0 0 388 360' aria-hidden='true' focusable='false'>
          <defs>
            <radialGradient id='brand-luz'>
              <stop offset='.28' stopColor='#ff9b45' stopOpacity='.36' />
              <stop offset='1' stopColor='#ff9b45' stopOpacity='0' />
            </radialGradient>
          </defs>
          <g fill='currentColor'>
            <path d='M8 107 194 7 380 107 370 126 194 32 18 126Z' />
            <path d='M46 134 68 122V270H46ZM321 122l21 12v112h-44v-22h23Z' />
            <path d='M90 125h129v99h60v22h-82v-99h-85v28h57v22h-57v27h66v22H90Z' />
            <path d='M29 269h332v22H29zM64 289h21v56H64zm120 0h21v56h-21zm120 0h21v56h-21z' />
            <path d='M5 348q189-12 378 0-189 12-378 0Z' />
          </g>
          <circle cx='270' cy='149' r='49' fill='url(#brand-luz)' />
          <path fill='#f69b4a' d='M246 125h48v48h-48Z' />
        </svg>
        <span className='brand-name'>
          {'<'}elso<span className='brand-prime'>prime</span>{'>'}
        </span>
      </Link>
      <nav className='nav-links' aria-label='Principal'>
        {sections.map((section) => (
          <Link key={section.id} href={`/#${section.id}`}>
            <span className='num'>{section.num}</span>
            {section.label}
          </Link>
        ))}
      </nav>
      {/* The console's opener on a phone past the Hero only; over it and on a desktop it is the hero's (hero-madera.css). */}
      {pathname === '/' ? <ConsoleMadera className='nav-console' /> : null}
    </header>
  );
}
