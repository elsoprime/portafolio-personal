import { Navbar } from '@/components/layout/navbar';
import { ScrollEffects } from '@/components/layout/scroll-effects';
import { getSiteContext } from '@/lib/site';

export async function SiteFrame({ children }: { children: React.ReactNode }) {
  const { profile, sections } = await getSiteContext();

  return (
    <>
      <a className='skip' href='#contenido'>
        Saltar al contenido
      </a>
      <div className='scroll-progress' aria-hidden='true' />
      <ScrollEffects />
      <Navbar sections={sections} />
      <main id='inicio'>{children}</main>
      <footer>
        <span>{'</>'} Construido y diseñado por {profile.displayName}</span>
        <span>Desde Ancud, Chiloé</span>
      </footer>
    </>
  );
}
