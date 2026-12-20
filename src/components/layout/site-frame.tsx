import { Navbar } from '@/components/layout/navbar';
import { ScrollEffects } from '@/components/layout/scroll-effects';
import { getSiteContext } from '@/lib/site';
import { fetchAncudWeather } from '@/lib/weather';

export async function SiteFrame({ children }: { children: React.ReactNode }) {
  const [{ profile, sections }, weather] = await Promise.all([getSiteContext(), fetchAncudWeather()]);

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
        <span>Desde Ancud, Chiloé · escena inspirada en Chiloé, renderizada en Blender</span>
        <span>
          Botes:{' '}
          <a href='https://poly.pizza' rel='noopener noreferrer' target='_blank'>
            Poly by Google
          </a>{' '}
          (CC-BY 3.0)
        </span>
        {weather ? (
          <span>
            Clima:{' '}
            <a href='https://open-meteo.com/' rel='noopener noreferrer' target='_blank'>
              Open-Meteo
            </a>{' '}
            (CC BY 4.0)
          </span>
        ) : null}
      </footer>
    </>
  );
}
