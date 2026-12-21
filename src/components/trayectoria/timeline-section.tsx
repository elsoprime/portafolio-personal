import { Section } from '@/components/section';
import { TechLogo } from '@/components/tech-logo';
import { cssVars } from '@/lib/css-vars';
import { chronological, formatPeriod } from '@/lib/experience-view';
import type { Experience } from '@/types/content';

export function TimelineSection({ experiences }: { experiences: Experience[] }) {
  return (
    <Section id='trayectoria' kicker='git log --reverse' title='Trayectoria'>
      <ol className='timeline stagger'>
        {chronological(experiences).map((experience, index) => (
          <li className='info-card' key={experience.id} style={cssVars({ '--i': index })}>
            <span className='badge'>{formatPeriod(experience.startDate, experience.endDate)}</span>
            <h3>
              {experience.role} · {experience.company}
            </h3>
            {experience.description ? <p>{experience.description}</p> : null}
            {experience.tech.length > 0 ? (
              <ul className='tech-list' aria-label='Tecnologías'>
                {experience.tech.map((item) => (
                  <li className='tech' key={item}>
                    <TechLogo name={item} />
                    {item}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
    </Section>
  );
}
