import { Section } from '@/components/section';
import { Tejuela } from '@/components/stack/tejuela';
import { TejuelaSprite } from '@/components/stack/tejuela-sprite';
import { cssVars } from '@/lib/css-vars';
import { projectCount, projectCountLabel, STACK_GROUPS, type StackGroup, type StackGroupId } from '@/lib/stack-data';

/**
 * Paint of each course, sampled from the owner's painted tejuelas (design/hud-reloj-arco/medallon.png, lámina 03 v2). Light paints carry
 * dark ink, dark paints light ink (≥ 4.5 : 1 on the paint).
 */
const PAINTS: Record<StackGroupId, { paint: string; ink: 'dark' | 'light' }> = {
  front: { paint: '#6eb0c2', ink: 'dark' },
  back: { paint: '#9a4029', ink: 'light' },
  cms: { paint: '#dcae63', ink: 'dark' },
  desk: { paint: '#96a981', ink: 'dark' },
  site: { paint: '#285f62', ink: 'light' },
};

/** Hand-cut look: each shingle a little wider or narrower, tilted, with a paler or more weathered shade (cycled, as in the artboard). */
const CUTS = [
  { variant: 'a', w: 172, r: -0.7 },
  { variant: 'c', w: 160, r: 0.5 },
  { variant: 'b', w: 176, r: -0.3 },
  { variant: 'a', w: 164, r: 0.8 },
  { variant: 'c', w: 158, r: -0.7 },
  { variant: 'b', w: 168, r: 0.3 },
] as const;

function Course({ group, index }: { group: StackGroup; index: number }) {
  const { paint, ink } = PAINTS[group.id];
  return (
    <div className='course' role='group' aria-labelledby={`g-${group.id}`} style={cssVars({ '--i': index })}>
      <div className='course-label'>
        <h3 id={`g-${group.id}`}>{group.title}</h3>
        <p>
          {group.subtitle} · <b>{group.tiles.length}</b>
        </p>
      </div>
      <ul className='shingles' data-ink={ink} style={cssVars({ '--paint': paint })}>
        {group.tiles.map((tile, position) => {
          const cut = CUTS[(index * 2 + position) % CUTS.length] ?? CUTS[0];
          return (
            <li key={`${group.id}-${tile.name}`} className={`v-${cut.variant}`} style={cssVars({ '--j': position, '--w': `${cut.w}px`, '--r': `${cut.r}deg` })}>
              <Tejuela name={tile.name} count={projectCountLabel(projectCount(tile))} note={tile.note} variant={cut.variant} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function StackSection() {
  return (
    <Section id='stack' kicker='cat package.json' title='Stack'>
      <p className='lead reveal'>Herramientas con las que construyo hoy, cada una ligada al proyecto donde la uso.</p>
      <p className='stack-hint' id='stack-hint'>
        Pasa el cursor, enfoca con Tab o toca una tejuela para darla vuelta.
      </p>
      <TejuelaSprite />
      <div className='wall stagger' aria-describedby='stack-hint'>
        {STACK_GROUPS.map((group, index) => (
          <Course key={group.id} group={group} index={index} />
        ))}
      </div>
    </Section>
  );
}
