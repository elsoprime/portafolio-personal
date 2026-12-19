import Image from 'next/image'
import Link from 'next/link'
import {
  ArrowRightCircle,
  CheckCircle2,
  Blocks,
  GraduationCap,
  Mail,
  BrainCircuit,
  Lightbulb
} from 'lucide-react'
import type {CSSProperties} from 'react'
import {Reveal} from '@/components/motion/reveal'
import {TechLogo} from '@/components/tech-logo'
import {SiteFrame} from '@/components/site-frame'
import {fallbackProfile} from '@/lib/fallback-data'
import {getProfile, getProjects} from '@/lib/strapi'

export default async function Home() {
  const cmsProfile = await getProfile()
  const cmsProjects = await getProjects()

  const profile = cmsProfile ?? fallbackProfile
  const projects = cmsProjects
  const highlightedLabel = `${projects.length} proyecto${projects.length === 1 ? '' : 's'} destacado${projects.length === 1 ? '' : 's'}`

  const groupedSkills = profile.skills.reduce<
    Record<string, typeof profile.skills>
  >((acc, skill) => {
    if (!acc[skill.group]) {
      acc[skill.group] = []
    }
    acc[skill.group].push(skill)
    return acc
  }, {})

  const portraitStyle: CSSProperties = {
    ['--portrait-opacity' as string]: profile.portraitOpacity,
    ['--portrait-blur' as string]: `${profile.portraitBlur}px`,
    ['--portrait-scale' as string]: profile.portraitScale,
    ['--portrait-x' as string]: `${profile.portraitX}px`,
    ['--portrait-y' as string]: `${profile.portraitY}px`,
    ['--portrait-mask-stop' as string]: `${profile.maskStop}%`
  }

  return (
    <SiteFrame>
      <Reveal>
        <section className='hero'>
        <div className='hero-grid'>
          <div>
            <p className='kicker'>~$ whoami</p>
            <h1 className='title'>
              {profile.displayName}
              <br />
              <span className='gradient-text'>{profile.headline}</span>
            </h1>

            <div
              className='terminal'
              role='region'
              aria-label='Terminal de presentacion'
            >
              <div className='terminal-header'>
                <span className='dot red' />
                <span className='dot yellow' />
                <span className='dot green' />
                <span className='terminal-title'>
                  bash - elsoprimeDev@portfolio:~
                </span>
              </div>
              <div className='terminal-body'>
                <span className='prompt'>elsoprimeDev@portfolio:~$</span>{' '}
                <span className='command'>{profile.heroCommand}</span>
                <br />
                {profile.heroDescription}
                <br /> <br />
                <span className='prompt'>elsoprimeDev@portfolio:~$</span> <br />
                <span className='typewriter-text'>
                  Status: {profile.availability}.
                </span>
              </div>
            </div>

            <div className='flex items-center gap-4'>
              <div className='cta-row cta-row-main'>
                <Link
                  className='cta-primary flex justify-between items-center'
                  href='/proyectos'
                >
                  Explorar proyectos
                  <ArrowRightCircle className='ml-2 w-5 h-5' />
                </Link>
              </div>
              <div className='cta-row cta-row-social'>
                {profile.githubUrl ? (
                  <a
                    href={profile.githubUrl}
                    target='_blank'
                    rel='noreferrer'
                    className='social-icon-btn social-github'
                    aria-label='GitHub'
                  >
                    <GitHubIcon />
                  </a>
                ) : null}
                {profile.contactEmail ? (
                  <a
                    href={`mailto:${profile.contactEmail}`}
                    className='social-icon-btn social-gmail'
                    aria-label='Gmail'
                  >
                    <GmailIcon />
                  </a>
                ) : null}
                {profile.linkedinUrl ? (
                  <a
                    href={profile.linkedinUrl}
                    target='_blank'
                    rel='noreferrer'
                    className='social-icon-btn social-linkedin'
                    aria-label='LinkedIn'
                  >
                    <LinkedInIcon />
                  </a>
                ) : null}
              </div>
            </div>
          </div>

          <div
            className='portrait-shell'
            style={portraitStyle}
            aria-label='Retrato de presentacion'
          >
            <Image
              className='portrait-image portrait-image-blur'
              src={profile.portraitUrl ?? fallbackProfile.portraitUrl}
              alt=''
              width={560}
              height={720}
              aria-hidden='true'
            />
            <Image
              className='portrait-image portrait-image-main'
              src={profile.portraitUrl ?? fallbackProfile.portraitUrl}
              alt={`Retrato de ${profile.displayName}`}
              width={560}
              height={720}
              priority
            />
          </div>
        </div>
        </section>
      </Reveal>

      <Reveal delay={0.06}>
        <section className='info-grid'>
        <article className='info-card'>
          <h2 className='section-title'>
            <Lightbulb className='w-6 h-6' />
            Que resuelvo
          </h2>
          <ul className='solve-list'>
            {profile.solve.slice(0, 3).map(item => (
              <li key={item}>
                <CheckCircle2 className='w-5 h-5' />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </article>

        <article className='info-card'>
          <h2 className='section-title'>
            <BrainCircuit className='w-6 h-6' />
            Skills clave
          </h2>
          {Object.entries(groupedSkills).map(([group, items]) => (
            <div key={group} className='skill-group'>
              <p className='skill-group-title'>{group}</p>
              <div className='tech-list'>
                {items.slice(0, 6).map(skill => (
                  <span className='tech' key={`${group}-${skill.name}`}>
                    <TechLogo name={skill.name} />
                    {skill.name}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </article>

        {profile.education ? (
        <article className='info-card'>
          <h2 className='section-title'>
            <GraduationCap className='w-6 h-6' />
            Formacion
          </h2>
          <p className='project-title'>{profile.education.title}</p>
          <p className='project-excerpt'>
            {[profile.education.institution, profile.education.period].filter(Boolean).join(' - ')}
          </p>
          {profile.education.highlight ? (
            <p className='project-excerpt'>{profile.education.highlight}</p>
          ) : null}
        </article>
        ) : null}
        </section>
      </Reveal>

      <Reveal delay={0.1}>
        <section className='projects'>
        <h2 className='section-title'>
          <Blocks className='w-6 h-6' />
          {highlightedLabel}
        </h2>
        {projects.length > 0 ? (
          <div className='project-grid'>
            {projects.slice(0, 3).map((project, idx) => (
              <Reveal key={project.id} delay={0.05 * idx}>
                <article
                  className={`project-card ${project.featured ? 'featured' : ''}`.trim()}
                >
                <div className='project-card-header'>
                  <span className='project-index'>
                    0{idx + 1} {'//'}
                  </span>
                  {project.featured && (
                    <span className='project-badge'>Destacado</span>
                  )}
                </div>
                <div className='project-media'>
                  {project.thumbnailUrl ? (
                    <Image
                      className='project-thumb'
                      src={project.thumbnailUrl}
                      alt={`Preview de ${project.title}`}
                      width={960}
                      height={540}
                    />
                  ) : (
                    <div className='project-thumb-fallback' aria-hidden='true'>
                      <span className='project-fallback-label'>PREVIEW</span>
                    </div>
                  )}
                </div>
                <div className='project-content'>
                  <h3 className='project-title'>{project.title}</h3>
                  <p className='project-excerpt'>{project.excerpt}</p>
                </div>
                <div className='project-footer'>
                  <div className='tech-list'>
                    {project.tech.slice(0, 4).map(item => (
                      <span className='tech' key={`${project.id}-${item}`}>
                        <TechLogo name={item} />
                        {item}
                      </span>
                    ))}
                  </div>
                  {project.live ?? project.github ? (
                  <div className='project-action'>
                    <a
                      href={project.live ?? project.github}
                      className='view-link'
                      target='_blank'
                      rel='noreferrer'
                    >
                      Ver proyecto
                      <ArrowRightCircle className='w-5 h-5 ml-2' />
                    </a>
                  </div>
                  ) : null}
                </div>
                </article>
              </Reveal>
            ))}
          </div>
        ) : (
          <article className='project-card'>
            <h3 className='project-title'>Proyectos en preparación</h3>
            <p className='project-excerpt'>
              Pronto vas a encontrar mis proyectos en esta sección.
            </p>
          </article>
        )}
        </section>
      </Reveal>

      <Reveal delay={0.14}>
        <section className='contact'>
        <h2 className='section-title'>
          <Mail className='w-8 h-8' />
          Contacto
        </h2>
        <p>
          Si quieres colaborar en producto, frontend de alto impacto o
          arquitectura web, conversemos.
        </p>
        <div className='contact-links'>
          {profile.githubUrl ? (
            <a
              className='link-pill social-github'
              href={profile.githubUrl}
              target='_blank'
              rel='noreferrer'
            >
              <GitHubIcon />
              GitHub
            </a>
          ) : null}
          {profile.contactEmail ? (
            <a className='link-pill social-gmail' href={`mailto:${profile.contactEmail}`}>
              <GmailIcon />
              Gmail
            </a>
          ) : null}
          {profile.linkedinUrl ? (
            <a
              className='link-pill social-linkedin'
              href={profile.linkedinUrl}
              target='_blank'
              rel='noreferrer'
            >
              <LinkedInIcon />
              LinkedIn
            </a>
          ) : null}
        </div>
        </section>
      </Reveal>
    </SiteFrame>
  )
}

function GitHubIcon() {
  return (
    <svg className='social-icon' viewBox='0 0 24 24' aria-hidden='true'>
      <path
        fill='currentColor'
        d='M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58l-.02-2.03c-3.34.73-4.04-1.41-4.04-1.41-.55-1.38-1.34-1.75-1.34-1.75-1.1-.74.08-.72.08-.72 1.2.08 1.84 1.22 1.84 1.22 1.08 1.82 2.82 1.3 3.5 1 .11-.77.42-1.3.76-1.6-2.67-.3-5.48-1.31-5.48-5.85 0-1.29.47-2.34 1.23-3.17-.12-.3-.53-1.53.12-3.19 0 0 1.01-.32 3.3 1.21a11.6 11.6 0 0 1 6 0c2.28-1.53 3.29-1.21 3.29-1.21.66 1.66.25 2.89.12 3.19.77.83 1.23 1.88 1.23 3.17 0 4.55-2.82 5.54-5.5 5.84.44.38.82 1.1.82 2.23l-.01 3.3c0 .32.22.7.82.58A12 12 0 0 0 12 .5Z'
      />
    </svg>
  )
}

function GmailIcon() {
  return (
    <svg className='social-icon' viewBox='0 0 24 24' aria-hidden='true'>
      <path
        fill='currentColor'
        d='M2 6.75A2.75 2.75 0 0 1 4.75 4h14.5A2.75 2.75 0 0 1 22 6.75v10.5A2.75 2.75 0 0 1 19.25 20H4.75A2.75 2.75 0 0 1 2 17.25V6.75Zm2 .22v10.28h3.3v-6.3L12 14.1l4.7-3.15v6.3H20V6.97l-8 5.37-8-5.37Z'
      />
    </svg>
  )
}

function LinkedInIcon() {
  return (
    <svg className='social-icon' viewBox='0 0 24 24' aria-hidden='true'>
      <path
        fill='currentColor'
        d='M4.98 3.5C4.98 4.88 3.86 6 2.49 6S0 4.88 0 3.5 1.11 1 2.49 1s2.49 1.12 2.49 2.5ZM.5 8h4V23h-4V8ZM8 8h3.82v2.05h.05c.53-1 1.84-2.05 3.8-2.05 4.06 0 4.81 2.67 4.81 6.14V23h-4v-7.84c0-1.87-.03-4.28-2.61-4.28-2.61 0-3.01 2.04-3.01 4.15V23h-4V8Z'
      />
    </svg>
  )
}
