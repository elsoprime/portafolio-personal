'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

type NavLinkProps = {
  href: string;
  number: string;
  children: ReactNode;
};

export function NavLink({ href, number, children }: NavLinkProps) {
  const pathname = usePathname();
  const isActive = href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <Link href={href} className={`nav-link ${isActive ? 'active' : ''}`.trim()} aria-current={isActive ? 'page' : undefined}>
      <span className='nav-link-number'>{number}</span>
      {children}
    </Link>
  );
}

