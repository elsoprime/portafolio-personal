import { AboutSection } from '@/components/about/about-section';
import { Hero } from '@/components/hero';
import { Section } from '@/components/section';
import { SiteFrame } from '@/components/layout/site-frame';
import type { SectionId } from '@/lib/sections';
import { getSiteContext } from '@/lib/site';
import { getPhotos } from '@/lib/strapi';

// Heading of each section, as in the artboard.
const SECTION_HEADINGS = {
  'sobre-mi': { kicker: 'cat sobre-mi.md', title: 'Sobre mí' },
  stack: { kicker: 'cat package.json', title: 'Stack en uso' },
  proyectos: { kicker: 'ls proyectos/', title: 'Proyectos' },
  trayectoria: { kicker: 'git log --reverse', title: 'Trayectoria' },
  contacto: { kicker: 'open github', title: 'Contacto' },
} as const satisfies Record<SectionId, { kicker: string; title: string }>;

export default async function Home() {
  const [{ profile, sections }, photos] = await Promise.all([getSiteContext(), getPhotos()]);

  return (
    <SiteFrame>
      <Hero profile={profile} />
      <div className='content' id='contenido'>
        {sections.map((section) =>
          section.id === 'sobre-mi' ? (
            <AboutSection key={section.id} profile={profile} photos={photos} />
          ) : (
            <Section key={section.id} id={section.id} {...SECTION_HEADINGS[section.id]} />
          ),
        )}
      </div>
    </SiteFrame>
  );
}
