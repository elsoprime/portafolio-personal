import { describe, expect, it } from 'vitest';
import { ABOUT_CARDS, aboutCards, highlightAbout, whoamiRows } from './about';

describe('highlightAbout', () => {
  const about =
    'Soy Esteban Leonardo, desarrollador full stack en Ancud. Me mueve el cruce entre código y diseño: que funcione.';

  it('marks the name and the two highlighted phrases, keeping every character', () => {
    const segments = highlightAbout(about, 'Esteban Leonardo');
    expect(segments.map((segment) => segment.text).join('')).toBe(about);
    expect(segments.filter((segment) => segment.kind !== 'text')).toEqual([
      { text: 'Esteban Leonardo', kind: 'name' },
      { text: 'full stack', kind: 'highlight' },
      { text: 'código y diseño', kind: 'highlight' },
    ]);
  });

  it('returns a single text segment when nothing matches', () => {
    expect(highlightAbout('Hola mundo', 'Esteban Leonardo')).toEqual([{ text: 'Hola mundo', kind: 'text' }]);
  });

  it('does not treat regex characters in the name as a pattern', () => {
    expect(highlightAbout('Soy a.b y axb', 'a.b')).toEqual([
      { text: 'Soy ', kind: 'text' },
      { text: 'a.b', kind: 'name' },
      { text: ' y axb', kind: 'text' },
    ]);
  });
});

describe('whoamiRows', () => {
  it('derives every value from the profile and the fixed place and focus', () => {
    expect(whoamiRows({ headline: 'Desarrollador Full Stack', hobbies: ['fotografía', 'videojuegos', 'deporte'] })).toEqual([
      { label: 'rol', value: 'desarrollador full stack' },
      { label: 'base', value: 'Ancud, Chiloé' },
      { label: 'enfoque', value: 'código + diseño' },
      { label: 'fuera del editor', value: 'fotografía · videojuegos · deporte' },
    ]);
  });

  it('omits "fuera del editor" when there are no hobbies', () => {
    expect(whoamiRows({ headline: 'Dev', hobbies: [] }).map((row) => row.label)).toEqual(['rol', 'base', 'enfoque']);
  });
});

describe('aboutCards', () => {
  it('uses the artboard copy when solve is empty', () => {
    const cards = aboutCards([]);
    expect(cards).toBe(ABOUT_CARDS);
    expect(cards.map((card) => card.title)).toEqual([
      'Productos completos',
      'Contenido sin tocar código',
      'Interfaces con carácter',
    ]);
  });

  it('builds terminal cards from solve items, splitting title and text on the first colon', () => {
    expect(aboutCards(['Automatización: scripts que ahorran horas', 'Solo título'])).toEqual([
      { file: 'automatizacion.md', command: 'cat automatizacion.md', title: 'Automatización', text: 'scripts que ahorran horas' },
      { file: 'solo-titulo.md', command: 'cat solo-titulo.md', title: 'Solo título' },
    ]);
  });

  it('shows at most three cards', () => {
    expect(aboutCards(['a', 'b', 'c', 'd'])).toHaveLength(3);
  });
});
