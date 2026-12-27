import { connection } from 'next/server';
import { AboutSection } from '@/components/about/about-section';
import { ContactSection } from '@/components/contact-section';
import { ConsoleHost } from '@/components/console-host';
import { Hero } from '@/components/hero';
import { HouseLayer } from '@/components/house-layer';
import { SiteFrame } from '@/components/layout/site-frame';
import { ProjectsSection } from '@/components/projects/projects-section';
import { StackSection } from '@/components/stack/stack-section';
import { TimelineSection } from '@/components/trayectoria/timeline-section';
import { buildHousePanels } from '@/lib/house-panels';
import { getSiteContext } from '@/lib/site';
import { getMyths, getPhotos, getProjects } from '@/lib/strapi';
import { fetchAncudWeather } from '@/lib/weather';

export default async function Home() {
  const [{ profile, experiences, sections }, photos, projects, myths, weather] = await Promise.all([
    getSiteContext(),
    getPhotos(),
    getProjects(),
    getMyths(),
    fetchAncudWeather(),
  ]);

  // Per-request render on purpose: the hero's phase and clock come from the visitor's moment, not from the last ISR page (odd/tasks/cache-fase-inicial.md, O1).
  await connection();

  const panels = buildHousePanels({ profile, projects, myths, photos, experiences, sectionIds: sections.map((section) => section.id) });

  return (
    <SiteFrame>
      <Hero profile={profile} weather={weather} />
      <HouseLayer panels={panels} />
      <ConsoleHost panels={panels} />
      <div className='content' id='contenido'>
        {sections.map((section) => {
          switch (section.id) {
            case 'sobre-mi':
              return <AboutSection key={section.id} profile={profile} photos={photos} />;
            case 'stack':
              return <StackSection key={section.id} skills={profile.skills} projects={projects} />;
            case 'proyectos':
              return <ProjectsSection key={section.id} projects={projects} />;
            case 'trayectoria':
              return <TimelineSection key={section.id} experiences={experiences} />;
            case 'contacto':
              return profile.githubUrl ? <ContactSection key={section.id} githubUrl={profile.githubUrl} /> : null;
          }
        })}
      </div>
    </SiteFrame>
  );
}
