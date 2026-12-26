import { getSiteContext } from '@/lib/site';

type SectionProps = {
  id: string;
  /** Shell command shown above the title, e.g. `cat sobre-mi.md`. */
  kicker: string;
  title: string;
  children?: React.ReactNode;
};

/**
 * A home section (fix-puerta-retrato T3, B): the title carved on a wooden plaque, its number on a tejuela. The number is the navbar's
 * (`visibleSections`, same request data), without the trailing dot. The plaque swings in on its nails as it scrolls into view (`.reveal`).
 */
export async function Section({ id, kicker, title, children }: SectionProps) {
  const { sections } = await getSiteContext();
  const num = sections.find((section) => section.id === id)?.num.replace(/\.$/, '');

  return (
    <section className='section' id={id} aria-labelledby={`t-${id}`}>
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
  );
}
