import Image from 'next/image';
import { RetratoUmbral } from '@/components/retrato/retrato-umbral';
import { Section } from '@/components/section';
import { aboutCards, highlightAbout, whoamiRows } from '@/lib/about';
import { cssVars } from '@/lib/css-vars';
import type { Photo, Profile } from '@/types/content';

const PORTRAIT_SIZES = '(max-width: 900px) 300px, 430px';

export function AboutSection({ profile, photos }: { profile: Profile; photos: Photo[] }) {
  const rows = whoamiRows(profile);
  const cards = aboutCards(profile.solve);
  // The CMS knobs of the portrait (D-T2), the same for the plain figure and the one with the Umbral de marea (T5b).
  const portraitKnobs = cssVars({
    '--portrait-opacity': profile.portraitOpacity,
    '--portrait-blur': `${profile.portraitBlur}px`,
    '--portrait-scale': profile.portraitScale,
    '--portrait-x': `${profile.portraitX}px`,
    '--portrait-y': `${profile.portraitY}px`,
    '--mask-stop': `${profile.maskStop}%`,
  });
  const caption = (
    <figcaption>
      <span>~/</span>retrato.png
    </figcaption>
  );

  return (
    <Section id='sobre-mi' kicker='cat sobre-mi.md' title='Sobre mí'>
      <div className='about-grid'>
        <div className='about-main'>
          {profile.about ? (
            <p className='lead reveal'>
              {highlightAbout(profile.about, profile.displayName).map((segment, index) => {
                if (segment.kind === 'name') return <b key={index}>{segment.text}</b>;
                if (segment.kind === 'highlight') {
                  return (
                    <span className='hl' key={index}>
                      {segment.text}
                    </span>
                  );
                }
                return segment.text;
              })}
            </p>
          ) : null}

          <div className='whoami reveal'>
            <p className='cmd' aria-hidden='true'>
              <span>$</span> whoami --resumen
            </p>
            <dl aria-label='Resumen'>
              {rows.map((row) => (
                <div key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <ul className='solve stagger' aria-label='Qué construyo'>
            {cards.map((card, index) => (
              <li key={card.file} style={cssVars({ '--i': index })}>
                <div className='term-bar' aria-hidden='true'>
                  <i />
                  <i />
                  <i />
                  <span>~/sobre-mi/{card.file}</span>
                  {card.tag ? <em>{card.tag}</em> : null}
                </div>
                <div className='term-body'>
                  <p className='term-cmd' aria-hidden='true'>
                    <span className='ps'>$</span> {card.command}
                    <span className='caret' />
                  </p>
                  <b className='term-title'>{card.title}</b>
                  {card.text ? <p className='term-text'>{card.text}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        </div>

        {profile.portraitUrl ? (
          profile.portraitAlternateUrl ? (
            <RetratoUmbral
              variante='sobre-mi'
              nombre={profile.displayName}
              principal={profile.portraitUrl}
              alterna={profile.portraitAlternateUrl}
              aspecto={profile.portraitAspect}
              sizes={PORTRAIT_SIZES}
              estilo={portraitKnobs}
            >
              {caption}
            </RetratoUmbral>
          ) : (
            <figure className='about-portrait reveal' style={portraitKnobs}>
              <Image src={profile.portraitUrl} alt={`Retrato de ${profile.displayName}`} width={570} height={760} sizes={PORTRAIT_SIZES} />
              {caption}
            </figure>
          )
        ) : null}
      </div>

      {photos.length > 0 ? (
        <>
          <div className='gallery-head reveal' id='fotos'>
            <div>
              <h3>Hobbies: fotografía</h3>
              <p className='gallery-sub'>Cuando no estoy programando, salgo a fotografiar Chiloé.</p>
            </div>
            <p>Fotos · {profile.displayName}</p>
          </div>
          <div className='gallery stagger'>
            {photos.map((photo, index) => (
              <figure className='shot' key={photo.id} style={cssVars({ '--i': index })}>
                <Image
                  src={photo.imageUrl}
                  alt={photo.alt}
                  width={1200}
                  height={800}
                  sizes='(max-width: 900px) 84vw, 55vw'
                />
                <figcaption>
                  <b>{photo.title}</b>
                  {photo.place ? <span>{photo.place}</span> : null}
                </figcaption>
              </figure>
            ))}
          </div>
        </>
      ) : null}
    </Section>
  );
}
