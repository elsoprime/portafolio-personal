import { Section } from '@/components/section';
import { displayUrl } from '@/lib/contact';

/**
 * Contact is GitHub only (D3). Its copy sits over the Faro de Ancud (faro-ancud.css lays this section over the band that follows it):
 * the same text and link as always, the link now a pill with the GitHub mark (decorative) like the approved lab's.
 */
export function ContactSection({ githubUrl }: { githubUrl: string }) {
  return (
    <Section id='contacto' kicker='open github' title='Contacto'>
      <p className='lead reveal'>Mi trabajo público y lo que voy construyendo está en GitHub.</p>
      <a className='contact-big reveal' href={githubUrl} target='_blank' rel='noreferrer'>
        <span className='contact-label'>
          <svg width='26' height='26' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
            <path d='M9 22v-4c-4 1-4-2-6-2m12 6v-4c0-1-.2-1.6-1-2 4-.4 7-2 7-7a5 5 0 0 0-1.5-3.5C20 4 20 3 19.5 2c-1 0-2 .3-4 1.5a14 14 0 0 0-7 0C6.5 2.3 5.5 2 4.5 2 4 3 4 4 4.5 5.5A5 5 0 0 0 3 9c0 5 3 6.6 7 7-.8.4-1 1-1 2' />
          </svg>
          {displayUrl(githubUrl)} ↗
        </span>
      </a>
    </Section>
  );
}
