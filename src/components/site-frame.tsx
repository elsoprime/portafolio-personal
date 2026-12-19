import Link from 'next/link';
import { ParticlesBackground } from '@/components/background/particles-background';
import { NavLink } from '@/components/nav-link';
import { ThemeToggle } from '@/components/theme-toggle';
import { getProfile } from '@/lib/strapi';

type SiteFrameProps = {
  children: React.ReactNode;
};

export async function SiteFrame({ children }: SiteFrameProps) {
  const contactEmail = (await getProfile())?.contactEmail;

  return (
    <>
      <ParticlesBackground />
      <div className='glow-layer' aria-hidden>
        <div className='glow glow-primary' />
        <div className='glow glow-accent' />
      </div>
      <div className='grain' aria-hidden />

      <div className='shell'>
        <header className='navbar'>
          <Link className='brand' href='/'>
            <span className='brand-bracket-open'>{'<'}</span>
            <span>
              Dev<span className='brand-muted'>Portfolio</span>
            </span>
            <span className='brand-bracket-close'>{'/>'}</span>
          </Link>

          <div className='nav-actions'>
            <nav className='nav-links'>
              <NavLink href='/' number='01.'>
                Home
              </NavLink>
              <NavLink href='/proyectos' number='02.'>
                Proyectos
              </NavLink>
              <NavLink href='/blog' number='03.'>
                Blog
              </NavLink>
              {contactEmail ? (
                <a href={`mailto:${contactEmail}`} className='nav-contact'>
                  <span className='nav-link-number'>_</span>Contacto
                </a>
              ) : null}
            </nav>
            <ThemeToggle />
          </div>
        </header>

        {children}

        <footer className='footer relative z-20'>
          <div className='footer-content'>
            <div className='footer-left'>
              <span className='footer-bracket'>{'</>'}</span>
              <span>Construido y disenado por el desarrollador.</span>
            </div>
          </div>
        </footer>
      </div>
    </>
  );
}
