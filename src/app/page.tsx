import { AboutSection } from '@/components/about/about-section';
import { ContactSection } from '@/components/contact-section';
import { Hero } from '@/components/hero';
import { SiteFrame } from '@/components/layout/site-frame';
import { ProjectsSection } from '@/components/projects/projects-section';
import { StackSection } from '@/components/stack/stack-section';
import { TimelineSection } from '@/components/trayectoria/timeline-section';
import { getSiteContext } from '@/lib/site';
import { getPhotos, getProjects } from '@/lib/strapi';
import { fetchAncudWeather } from '@/lib/weather';

export default async function Home() {
  const [{ profile, experiences, sections }, photos, projects, weather] = await Promise.all([
    getSiteContext(),
    getPhotos(),
    getProjects(),
    fetchAncudWeather(),
  ]);

  return (
    <SiteFrame>
      <Hero profile={profile} weather={weather} />
      <div className='content' id='contenido'>
        {sections.map((section) => {
          switch (section.id) {
            case 'sobre-mi':
              return <AboutSection key={section.id} profile={profile} photos={photos} />;
            case 'stack':
              return <StackSection key={section.id} />;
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
