import { getPageWalk } from '@/components/secciones/page-walk';
import { WalkBand } from '@/components/secciones/walk-band';
import { WalkFollower } from '@/components/secciones/walk-follower';
import { cssVars } from '@/lib/css-vars';
import { getSiteContext } from '@/lib/site';

type SectionProps = {
  id: string;
  /** Shell command shown above the title, e.g. `cat sobre-mi.md`. */
  kicker: string;
  title: string;
  /**
   * Part of the walk of the home through the hours (A). Every home section is; /proyectos renders the same `proyectos` id on its own page,
   * so that one id opts in from the home (projects-section.tsx).
   */
  walk?: boolean;
  children?: React.ReactNode;
};

/**
 * A home section (fix-puerta-retrato T3, B): the title carved on a wooden plaque, its number on a tejuela. The number is the navbar's
 * (`visibleSections`, same request data), without the trailing dot («_» for Contacto). The plaque swings in on its nails as it scrolls into
 * view (`.reveal`). On the home (A, lámina v3) it paints its stretch of the walk (colours and tone of the visit's hour, `page-walk.ts`),
 * followed by its band when it has one (Stack and Proyectos, L25); the first one mounts the client updater of the walk.
 */
export async function Section({ id, kicker, title, walk = id !== 'proyectos', children }: SectionProps) {
  const [{ sections }, page] = await Promise.all([getSiteContext(), getPageWalk()]);
  const num = sections.find((section) => section.id === id)?.num.replace(/\.$/, '');
  const index = walk ? page.ids.indexOf(id) : -1;
  const segment = page.layout.segments[index];
  const band = segment ? page.layout.bands.find((item) => item.after === id) : undefined;

  return (
    <>
      {index === 0 ? <WalkFollower /> : null}
      <section
        className='section'
        id={id}
        aria-labelledby={`t-${id}`}
        data-walk={segment ? id : undefined}
        data-tone={segment?.tone}
        style={segment ? cssVars({ '--from': segment.from, '--to': segment.to }) : undefined}
      >
        <header className='sec-head'>
          <p className='kicker reveal-type'>
            <span className='prompt'>~$</span> {kicker}
          </p>
          <div className='plaque reveal'>
            {num ? (
              <span className='tejuela-num' aria-hidden='true'>
                {num}
              </span>
            ) : null}
            <h2 className='section-title' id={`t-${id}`} tabIndex={-1}>
              {title}
            </h2>
          </div>
        </header>
        {children}
      </section>
      {band ? <WalkBand band={band} sky={page.skies[band.id]} /> : null}
    </>
  );
}
