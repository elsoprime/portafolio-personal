import type { ObjectKind } from '@/types/house';

/**
 * The illustrated objects of the Proyectos house (S6): a book of records, a framed newspaper, a pier in a bottle and a neutral
 * crate. Flat original SVG in the warm palette of the render's houses; colours come from the `.o-*` classes in globals.css.
 * Decorative: the card or the detail around it names the object.
 */
function Shapes({ kind }: { kind: ObjectKind }) {
  switch (kind) {
    case 'libro':
      return (
        <>
          <ellipse className='o-shadow' cx='60' cy='80' rx='44' ry='6' />
          <path className='o-cover' d='M8 58 L60 70 L112 58 L112 64 L60 76 L8 64 Z' />
          <path className='o-page' d='M60 68 L12 58 V20 Q36 18 60 28 Z' />
          <path className='o-page o-page-r' d='M60 68 L108 58 V20 Q84 18 60 28 Z' />
          <path className='o-line' d='M20 30 Q36 28 52 35 M20 38 Q36 36 52 43 M20 46 Q36 44 52 51 M68 35 Q84 28 100 30 M68 43 Q84 36 100 38' />
          <path className='o-ribbon' d='M74 27 V54 l4 -4 l4 4 V28 Z' />
        </>
      );
    case 'diario':
      return (
        <>
          <path className='o-line' d='M60 4 L34 16 M60 4 L86 16' />
          <rect className='o-frame' x='26' y='14' width='68' height='64' rx='4' />
          <rect className='o-paper' x='33' y='21' width='54' height='50' rx='1' />
          <rect className='o-ink' x='38' y='26' width='44' height='6' />
          <rect className='o-pic' x='38' y='36' width='20' height='16' />
          <path className='o-line' d='M62 38 H82 M62 43 H82 M62 48 H78 M38 57 H82 M38 62 H82 M38 67 H72' />
        </>
      );
    case 'botella':
      return (
        <>
          <ellipse className='o-shadow' cx='60' cy='84' rx='24' ry='4' />
          <rect className='o-cork' x='53' y='3' width='14' height='9' rx='2' />
          <path className='o-glass' d='M52 12 h16 v4 q0 6 5 12 q8 9 8 22 v28 q0 6 -8 6 H47 q-8 0 -8 -6 V50 q0 -13 8 -22 q5 -6 5 -12 Z' />
          <path className='o-water' d='M41 58 q6 -4 12 0 t12 0 t12 0 V76 q0 4 -6 4 H47 q-6 0 -6 -4 Z' />
          <path className='o-wood' d='M44 68 H76 M50 68 v9 M60 68 v9 M70 68 v9' />
          <path className='o-roof' d='M58 59 l7 -6 l7 6 Z' />
          <rect className='o-wall' x='60' y='59' width='10' height='9' />
        </>
      );
    case 'neutral':
      return (
        <>
          <ellipse className='o-shadow' cx='60' cy='80' rx='40' ry='6' />
          <rect className='o-wood-fill' x='24' y='34' width='72' height='42' rx='3' />
          <path className='o-line-dark' d='M24 48 H96 M24 62 H96 M24 34 V76 M96 34 V76' />
          <path className='o-ribbon' d='M52 22 h16 v14 l-8 -5 l-8 5 Z' />
        </>
      );
  }
}

export function ProjectObjectArt({ kind, className = 'object-art' }: { kind: ObjectKind; className?: string }) {
  return (
    <svg className={className} viewBox='0 0 120 90' aria-hidden='true' focusable='false' data-kind={kind}>
      <Shapes kind={kind} />
    </svg>
  );
}
