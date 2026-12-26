import { Section } from '@/components/section';
import { Tejuela } from '@/components/stack/tejuela';
import { TejuelaSprite } from '@/components/stack/tejuela-sprite';
import { cssVars } from '@/lib/css-vars';
import { projectCount, projectCountLabel, projectNames, STACK_GROUPS, type StackGroup, type StackGroupId, type StackTile } from '@/lib/stack-data';
import { getTechBrand } from '@/lib/tech-brands';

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

/** The Simple Icons mark of a tile (CC0, lámina v3): a sprite id and its path, or null for a tool with a monogram. Server-side only. */
function markOf(tile: StackTile): { id: string; path: string } | null {
  const brand = tile.glyph ? null : getTechBrand(tile.name);
  return brand ? { id: `si-${brand.title.toLowerCase().replace(/[^a-z0-9]/g, '')}`, path: brand.path } : null;
}

/** The two faces of a tejuela: the mark burned into the paint with the name, and the raw-wood back with the count and the projects. */
function Faces({ tile, variant }: { tile: StackTile; variant: string }) {
  const mark = markOf(tile);
  return (
    <>
      <span className='face front'>
        <svg className='wood' aria-hidden='true' focusable='false'>
          <use href={`#tj-${variant}`} />
        </svg>
        {/* Decorative: the name next to it says what it is. */}
        <svg className='burn' viewBox='0 0 24 24' aria-hidden='true' focusable='false'>
          <g>
            {mark ? (
              <use href={`#${mark.id}`} />
            ) : (
              <text x='12' y='16.6' textAnchor='middle'>
                {tile.glyph}
              </text>
            )}
          </g>
        </svg>
        <b>{tile.name}</b>
        <span className='turn' aria-hidden='true'>
          ↻
        </span>
      </span>
      <span className='face back'>
        <svg className='wood' aria-hidden='true' focusable='false'>
          <use href='#tj-bare' />
        </svg>
        <b>{projectCountLabel(projectCount(tile))}</b>
        <small>{projectNames(tile)}</small>
      </span>
    </>
  );
}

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
              <Tejuela>
                <Faces tile={tile} variant={cut.variant} />
              </Tejuela>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function StackSection() {
  const marks = [...new Map(STACK_GROUPS.flatMap((group) => group.tiles.flatMap((tile) => markOf(tile) ?? [])).map((mark) => [mark.id, mark])).values()];
  return (
    <Section id='stack' kicker='cat package.json' title='Stack'>
      <p className='lead reveal'>Herramientas con las que construyo hoy, cada una ligada al proyecto donde la uso.</p>
      <p className='stack-hint' id='stack-hint'>
        Pasa el cursor, enfoca con Tab o toca una tejuela para darla vuelta.
      </p>
      <TejuelaSprite marks={marks} />
      <div className='wall stagger' aria-describedby='stack-hint'>
        {STACK_GROUPS.map((group, index) => (
          <Course key={group.id} group={group} index={index} />
        ))}
      </div>
    </Section>
  );
}
