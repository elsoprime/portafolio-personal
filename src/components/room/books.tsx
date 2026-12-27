'use client';

import { inFace } from '@/components/kitchen-box';
import { RoomFicha } from '@/components/room/room-ficha';
import { TechLogo } from '@/components/tech-logo';
import { cssVars } from '@/lib/css-vars';
import { bookLabel, bookLook, type RoomBook } from '@/lib/room-books';
import { ROOM_ZONES } from '@/lib/room-walls';

const SHELF = ROOM_ZONES.shelf.rect;

/**
 * The Trayectoria on the empty central shelf of the right wall (T3, D1, D8): one leather spine per entry, oldest on the left, the year
 * engraved in gold; each a button with the carvings' warm glow. They stand together against the right side of the bookcase (in view on a
 * phone without turning); past what fits at full width (about 30) they narrow evenly so every book stays on the shelf and stays a button.
 */
export function Books({
  books,
  selected,
  onSelect,
  buttonRef,
}: {
  books: readonly RoomBook[];
  selected: string | null;
  onSelect: (key: string) => void;
  buttonRef: (key: string, button: HTMLButtonElement | null) => void;
}) {
  if (books.length === 0) return null;
  return (
    <div className='room-shelf' data-layer='books' style={inFace(SHELF)}>
      {books.map((book) => {
        const look = bookLook(book.look);
        return (
          <button
            key={book.key}
            ref={(button) => buttonRef(book.key, button)}
            className={`kitchen-hotspot room-book${selected === book.key ? ' is-selected' : ''}`}
            type='button'
            data-book={book.key}
            style={cssVars({ '--leather': look.color, '--spine-h': `${(look.height * 100).toFixed(1)}%` })}
            onClick={() => onSelect(book.key)}
            aria-haspopup='dialog'
            aria-expanded={selected === book.key}
            aria-label={bookLabel(book)}
          >
            {book.year === undefined ? null : (
              <span className='room-book-year'>
                {book.year}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** The ficha of a book: an open book in its leather with the ribbon, where and when, what was done and with what; «Anterior / Siguiente» walk the shelf (D8). */
export function BookFicha({ book, books, onStep, onClose }: { book: RoomBook; books: readonly RoomBook[]; onStep: (step: 1 | -1) => void; onClose: () => void }) {
  const position = books.findIndex((candidate) => candidate.key === book.key);
  return (
    <RoomFicha
      id='libro-ficha'
      className='book-ficha'
      eyebrow='Trayectoria'
      title={book.title}
      data={{ 'data-book': book.key }}
      onClose={onClose}
      onStep={books.length > 1 ? onStep : undefined}
      stepLabel='Otros libros de la estantería'
      side={
        <>
          <div className='book-open' style={cssVars({ '--leather': bookLook(book.look).color })} aria-hidden='true'>
            <span className='book-open-cover' />
            <span className='book-open-page' data-side='left' />
            <span className='book-open-page' data-side='right' />
            <span className='book-open-ribbon' />
          </div>
          {book.place || book.period ? (
            <dl className='book-facts'>
              {book.place ? (
                <>
                  <dt>dónde</dt>
                  <dd>{book.place}</dd>
                </>
              ) : null}
              {book.period ? (
                <>
                  <dt>cuándo</dt>
                  <dd>{book.period}</dd>
                </>
              ) : null}
            </dl>
          ) : null}
          <p className='book-where'>
            Libro {position + 1} de {books.length} en la estantería
          </p>
        </>
      }
    >
      {book.description ? <p>{book.description}</p> : null}
      {book.tech.length > 0 ? (
        <ul className='tech-list' aria-label='Tecnologías'>
          {book.tech.map((item) => (
            <li className='tech' key={item}>
              <TechLogo name={item} />
              {item}
            </li>
          ))}
        </ul>
      ) : null}
    </RoomFicha>
  );
}
