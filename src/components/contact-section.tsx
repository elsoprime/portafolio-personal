import { Section } from '@/components/section';
import { displayUrl } from '@/lib/contact';

/** Contact is GitHub only (D3). */
export function ContactSection({ githubUrl }: { githubUrl: string }) {
  return (
    <Section id='contacto' kicker='open github' title='Contacto'>
      <p className='lead reveal' style={{ marginBottom: 22 }}>
        Mi trabajo público y lo que voy construyendo está en GitHub.
      </p>
      <a className='contact-big reveal' href={githubUrl} target='_blank' rel='noreferrer'>
        {displayUrl(githubUrl)} ↗
      </a>
    </Section>
  );
}
