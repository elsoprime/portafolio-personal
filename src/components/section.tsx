type SectionProps = {
  id: string;
  /** Shell command shown above the title, e.g. `cat sobre-mi.md`. */
  kicker: string;
  title: string;
  children?: React.ReactNode;
};

export function Section({ id, kicker, title, children }: SectionProps) {
  return (
    <section className='section' id={id} aria-labelledby={`t-${id}`}>
      <p className='kicker reveal-type'>
        <span className='prompt'>~$</span> {kicker}
      </p>
      <h2 className='section-title reveal-clip' id={`t-${id}`} tabIndex={-1}>
        {title}
      </h2>
      {children}
    </section>
  );
}
