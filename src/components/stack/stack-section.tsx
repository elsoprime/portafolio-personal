import { Code2 } from 'lucide-react';
import { Section } from '@/components/section';
import { cssVars } from '@/lib/css-vars';
import { STACK_GROUPS, type StackGroup, type StackGroupId, type StackTile } from '@/lib/stack-data';
import { getTechBrand } from '@/lib/tech-brands';

const GROUP_ICONS: Record<StackGroupId, React.ReactNode> = {
  front: (
    <>
      <rect x='3' y='4' width='18' height='13' rx='2' />
      <path d='M8 21h8M12 17v4' />
    </>
  ),
  back: (
    <>
      <rect x='3' y='4' width='18' height='7' rx='2' />
      <rect x='3' y='13' width='18' height='7' rx='2' />
      <path d='M7 7.5h.01M7 16.5h.01' />
    </>
  ),
  cms: <path d='M4 5h16M4 12h10M4 19h16' />,
  desk: (
    <>
      <rect x='3' y='4' width='18' height='16' rx='2' />
      <path d='M3 9h18M7 6.5h.01M10 6.5h.01' />
    </>
  ),
  site: <path d='M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4z' />,
};

function Tile({ tile }: { tile: StackTile }) {
  const brand = tile.glyph ?? getTechBrand(tile.name);
  return (
    <li className='tile' style={brand ? cssVars({ '--brand': brand.color }) : undefined}>
      <span className='tile-ico'>
        {brand ? (
          <svg className='ti' viewBox='0 0 24 24' aria-hidden='true' focusable='false'>
            <path d={brand.path} />
          </svg>
        ) : (
          <Code2 className='ti' aria-hidden='true' style={{ fill: 'none' }} />
        )}
      </span>
      <b>{tile.name}</b>
      <small>{tile.note}</small>
    </li>
  );
}

function Group({ group, index }: { group: StackGroup; index: number }) {
  return (
    <article className={`bento-card b-${group.id}`} style={cssVars({ '--i': index })}>
      <div className='b-head'>
        <span className='b-ico' aria-hidden='true'>
          <svg viewBox='0 0 24 24'>{GROUP_ICONS[group.id]}</svg>
        </span>
        <div>
          <h3>{group.title}</h3>
          <p>{group.subtitle}</p>
        </div>
        <span className='b-count'>{group.tiles.length}</span>
      </div>
      <ul className='tiles'>
        {group.tiles.map((tile) => (
          <Tile key={`${group.id}-${tile.name}`} tile={tile} />
        ))}
      </ul>
    </article>
  );
}

export function StackSection() {
  return (
    <Section id='stack' kicker='cat package.json' title='Stack en uso'>
      <p className='lead reveal'>Herramientas con las que construyo hoy, cada una ligada al proyecto donde la uso.</p>
      <div className='bento stagger'>
        {STACK_GROUPS.map((group, index) => (
          <Group key={group.id} group={group} index={index} />
        ))}
      </div>
    </Section>
  );
}
