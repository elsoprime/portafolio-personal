import { Section } from '@/components/section';
import { TechLogo } from '@/components/tech-logo';
import { cssVars } from '@/lib/css-vars';
import { chronological, formatPeriod } from '@/lib/experience-view';
import type { Experience } from '@/types/content';

/**
 * Trayectoria as a rope hanging from a beam, one buoy per experience (T3, E): oldest first, alternating sides on desktop, one column on a
 * phone. The current experience (no end date) says «actualidad» in its period and its buoy glows. Only Strapi's experiences: the page
 * leaves this section out while there are none.
 */
export function TimelineSection({ experiences }: { experiences: Experience[] }) {
  return (
    <Section id='trayectoria' kicker='git log --reverse' title='Trayectoria'>
      <div className='rope-wrap'>
        <span className='beam' aria-hidden='true' />
        <span className='rope' aria-hidden='true' />
        <ol className='knots stagger'>
          {chronological(experiences).map((experience, index) => (
            <li className={experience.endDate ? 'knot' : 'knot is-now'} key={experience.id} style={cssVars({ '--i': index })}>
              <span className='buoy' aria-hidden='true' />
              <article className='info-card knot-card'>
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
              </article>
            </li>
          ))}
        </ol>
      </div>
    </Section>
  );
}
