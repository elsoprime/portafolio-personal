import { Navbar } from '@/components/layout/navbar';
import { ScrollEffects } from '@/components/layout/scroll-effects';
import { getPageWalk } from '@/components/secciones/page-walk';
import { cssVars } from '@/lib/css-vars';
import { getSiteContext } from '@/lib/site';
import { fetchAncudWeather } from '@/lib/weather';

export async function SiteFrame({ children }: { children: React.ReactNode }) {
  const [{ profile, sections }, weather, escena] = await Promise.all([getSiteContext(), fetchAncudWeather(), getPageWalk()]);
  // The footer is part of the single scene hour of the home (owner's L9); only the home's stylesheet rules paint it (`main:has(> #hero) + footer`).
  return (
    <>
      <a className='skip' href='#contenido'>
        Saltar al contenido
      </a>
      <div className='scroll-progress' aria-hidden='true' />
      <ScrollEffects />
      <Navbar sections={sections} />
      <main id='inicio'>{children}</main>
      <footer
        className='stagger'
        data-escena='pie'
        data-tone={escena.tono}
        style={cssVars({
          '--base': escena.colores.base,
          '--end': escena.colores.fin,
          '--tinte': escena.colores.tinte,
          '--tinta': escena.tinta.texto,
          '--tinta-fuerte': escena.tinta.fuerte,
          '--tinta-suave': escena.tinta.suave,
          '--tinta-acento': escena.tinta.acento,
          '--tinta-primario': escena.tinta.primario,
        })}
      >
        <span>{'</>'} Construido y diseñado por {profile.displayName}</span>
        <span>Desde Ancud, Chiloé · paisaje inspirado en Chiloé</span>
        <span>Ilustración generada con IA y editada por {profile.displayName}</span>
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
