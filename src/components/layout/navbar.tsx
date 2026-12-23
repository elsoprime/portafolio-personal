'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { ConsoleButton } from '@/components/console-button';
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
        {/* The palafito (app/icon.svg, also the favicon) is decorative: the link is named by the alias next to it. */}
        <Image className='brand-icon' src='/icon.svg' alt='' width={30} height={28} />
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
      {pathname === '/' ? <ConsoleButton className='pill nav-console' label='Consola' /> : null}
    </header>
  );
}
