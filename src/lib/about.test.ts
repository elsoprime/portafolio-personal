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

  it('cuts a long file name at a whole word, never mid-word', () => {
    const [card] = aboutCards(['Contenido sin tocar código: sitios conectados a un CMS headless']);
    expect(card).toMatchObject({ file: 'contenido-sin-tocar.md', command: 'cat contenido-sin-tocar.md' });
    // A single word longer than the limit has no boundary to cut at: it keeps the hard 24-character cut.
    expect(aboutCards(['Supercalifragilisticoespialidoso'])[0]?.file).toBe('supercalifragilisticoesp.md');
  });
});

describe('the scene is an AI illustration edited by the owner (D13), not a Blender render', () => {
  it('says so in the About card and the Stack tile', async () => {
    const { STACK_GROUPS } = await import('./stack-data');
    const card = ABOUT_CARDS.find((c) => c.file === 'interfaces.md');
    expect(card).toMatchObject({ tag: 'Ilustración IA', text: 'Una ilustración generada con IA y editada por mí, con hora y clima reales de Ancud.' });
    const tile = STACK_GROUPS.flatMap((g) => g.tiles).find((t) => t.name === 'Ilustración IA');
    expect(tile && 'glyph' in tile).toBe(true);
    expect(JSON.stringify([ABOUT_CARDS, STACK_GROUPS])).not.toMatch(/Blender/);
  });
});
