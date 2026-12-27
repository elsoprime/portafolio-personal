import { describe, expect, it } from 'vitest';
import { COMMAND_NAMES, WELCOME, completeInput, findProjects, runCommand, type ConsoleContext } from './console-commands';

const CONTEXT: ConsoleContext = {
  houses: [
    { index: 0, id: 'proyectos', title: 'Mitos de Chiloé', casa: 'casa roja', summary: ['• Trauco', '• Pincoya'] },
    { index: 1, id: 'sobre-mi', title: 'Sobre mí', casa: 'casa amarilla', summary: ['Soy Esteban Leonardo, desarrollador full stack.', 'Hobbies: fotografía · videojuegos'] },
    { index: 2, id: 'galeria', title: 'Galería', casa: 'casa turquesa', summary: ['Aún no hay fotos publicadas.'] },
    { index: 3, id: 'contacto', title: 'Contacto', casa: 'casa verde', summary: ['GitHub: github.com/elsoprime'] },
  ],
  projects: [
    { slug: 'prototipo-saas-multi-tenant', title: 'Prototipo SaaS multi-tenant', status: 'Prototipo', objectName: 'Libro de registros' },
    { slug: 'selgesur-sitio-web-empresarial', title: 'Selgesur, sitio web empresarial', status: 'Prototipo', objectName: 'El diario' },
    { slug: 'este-portafolio', title: 'Este portafolio', status: 'En construcción', objectName: 'Muelle en una botella' },
  ],
  weather: { live: '17 °C · Llovizna', manual: null },
  night: false,
  ancudClock: '12:01',
  visitorTime: 'Tu hora (Santiago): 12:01 · misma hora que Ancud',
};

const texts = (input: string, context: ConsoleContext = CONTEXT) => runCommand(input, context).lines.map((entry) => entry.text);
const effects = (input: string, context: ConsoleContext = CONTEXT) => runCommand(input, context).effects;

describe('runCommand', () => {
  it('offers cocina and keeps proyectos as an alias for the red house', () => {
    expect(texts('help').join('\n')).toContain('cd cocina');
    expect(texts('ls').join('\n')).toContain('cocina');
    expect(effects('cd cocina')).toEqual([{ kind: 'enter-house', index: 0 }]);
    expect(effects('cd proyectos')).toEqual([{ kind: 'enter-house', index: 0 }]);
    expect(effects('cd 1')).toEqual([{ kind: 'enter-house', index: 0 }]);
    expect(effects('abrir saas')).toEqual([{ kind: 'open-project', slug: 'prototipo-saas-multi-tenant' }]);
  });

  it('prints nothing for an empty line', () => {
    expect(runCommand('   ', CONTEXT)).toEqual({ lines: [], effects: [] });
  });

  it('help lists every command, with this site’s houses and projects', () => {
    const out = texts('help').join('\n');
    for (const name of COMMAND_NAMES) expect(out).toContain(name);
    expect(out).toContain('proyectos, sobre-mi, galeria, contacto');
    expect(out).toContain('prototipo-saas-multi-tenant, selgesur-sitio-web-empresarial, este-portafolio');
    expect(effects('help')).toEqual([]);
    expect(texts('ayuda')).toEqual(texts('help'));
  });

  it('ls lists the four houses, numbered, with their colour', () => {
    expect(texts('ls')).toEqual([
      'drwxr-xr-x  01-cocina/'.padEnd(32) + 'casa roja',
      'drwxr-xr-x  02-sobre-mi/'.padEnd(32) + 'casa amarilla',
      'drwxr-xr-x  03-galeria/'.padEnd(32) + 'casa turquesa',
      'drwxr-xr-x  04-contacto/'.padEnd(32) + 'casa verde',
    ]);
  });

  it.each([
    ['cd proyectos', 0],
    ['cd sobre-mi', 1],
    ['cd sobre', 1],
    ['cd galeria', 2],
    ['cd Galería', 2],
    ['cd contacto', 3],
    ['cd 3', 2],
    ['CD  Contacto', 3],
  ])('%s enters house %i', (input, index) => {
    expect(effects(input)).toEqual([{ kind: 'enter-house', index }]);
    expect(runCommand(input, CONTEXT).lines[0]?.tone).toBe('ok');
  });

  it('cd announces the house it enters', () => {
    expect(texts('cd galeria')).toEqual(['Entrando a galeria/ · se abre la casa turquesa.']);
  });

  it.each(['cd ..', 'cd', 'cd ~', 'cd /'])('%s goes back to the pier', (input) => {
    expect(effects(input)).toEqual([{ kind: 'exit-house' }]);
    expect(texts(input)).toEqual(['De vuelta en el muelle.']);
  });

  it('cd with an unknown house is an error and does nothing', () => {
    const result = runCommand('cd sotano', CONTEXT);
    expect(result.lines).toEqual([{ text: 'cd: no existe la casa "sotano". Prueba con ls.', tone: 'err' }]);
    expect(result.effects).toEqual([]);
    expect(effects('cd 9')).toEqual([]);
  });

  it('abrir opens the object of a project by a word of its name', () => {
    expect(effects('abrir saas')).toEqual([{ kind: 'open-project', slug: 'prototipo-saas-multi-tenant' }]);
    expect(texts('abrir saas')).toEqual(['Abriendo libro de registros: Prototipo SaaS multi-tenant.']);
    expect(effects('abrir selgesur')).toEqual([{ kind: 'open-project', slug: 'selgesur-sitio-web-empresarial' }]);
    expect(effects('abrir portafolio')).toEqual([{ kind: 'open-project', slug: 'este-portafolio' }]);
    expect(effects('abrir este-portafolio')).toEqual([{ kind: 'open-project', slug: 'este-portafolio' }]);
    expect(effects('abrir sitio web')).toEqual([{ kind: 'open-project', slug: 'selgesur-sitio-web-empresarial' }]);
    expect(effects('abrir Este portafolio')).toEqual([{ kind: 'open-project', slug: 'este-portafolio' }]);
  });

  it('abrir without an argument, with an unknown or an ambiguous project is an error and does nothing', () => {
    const slugs = 'prototipo-saas-multi-tenant, selgesur-sitio-web-empresarial, este-portafolio';
    expect(runCommand('abrir', CONTEXT)).toEqual({ lines: [{ text: `abrir: elige un proyecto (${slugs})`, tone: 'err' }], effects: [] });
    expect(runCommand('abrir blog', CONTEXT)).toEqual({ lines: [{ text: `abrir: no encuentro el proyecto "blog". Prueba con: ${slugs}`, tone: 'err' }], effects: [] });
    const ambiguous = runCommand('abrir e', CONTEXT);
    expect(ambiguous.effects).toEqual([]);
    expect(ambiguous.lines[0]?.text).toBe('abrir: "e" coincide con varios proyectos (selgesur-sitio-web-empresarial, este-portafolio)');
  });

  it('cat prints the summary of a house, or says how to use it', () => {
    expect(texts('cat proyectos')).toEqual(CONTEXT.houses[0]?.summary);
    expect(texts('cat galeria')).toEqual(['Aún no hay fotos publicadas.']);
    expect(texts('cat sobre-mi')).toEqual(CONTEXT.houses[1]?.summary);
    expect(texts('cat 4')).toEqual(['GitHub: github.com/elsoprime']);
    expect(runCommand('cat', CONTEXT)).toEqual({ lines: [{ text: 'cat: indica una casa, por ejemplo: cat proyectos', tone: 'err' }], effects: [] });
    expect(texts('cat x')).toEqual(['cat: indica una casa, por ejemplo: cat proyectos']);
  });

  it('clima prints the live weather with its credit', () => {
    expect(texts('clima')).toEqual(['Clima en Ancud: 17 °C · Llovizna (Open-Meteo, CC BY 4.0).']);
  });

  it('clima says the live weather is not available instead of inventing one', () => {
    expect(texts('clima', { ...CONTEXT, weather: { live: null, manual: null } })).toEqual(['Clima en vivo no disponible por ahora.']);
  });

  it('clima also tells what the scene shows when the visitor set the weather by hand in the HUD', () => {
    const out = texts('clima', { ...CONTEXT, weather: { live: '17 °C · Llovizna', manual: 'Lluvia' } });
    expect(out).toHaveLength(2);
    expect(out[0]).toBe('Clima en Ancud: 17 °C · Llovizna (Open-Meteo, CC BY 4.0).');
    expect(out[1]).toContain('La escena muestra: lluvia (simulado');
    expect(texts('clima', { ...CONTEXT, weather: { live: null, manual: 'Niebla' } })[0]).toBe('Clima en vivo no disponible por ahora.');
  });

  it('ubicacion prints Ancud, the clocks and the landscape note', () => {
    expect(texts('ubicacion')).toEqual([
      'Ancud, Isla Grande de Chiloé, Chile · 41°52′S 73°49′W',
      'Hora en Ancud: 12:01 · Tu hora (Santiago): 12:01 · misma hora que Ancud',
      'Paisaje inspirado en Chiloé: palafitos de Castro y mar interior.',
    ]);
    expect(texts('ubicacion', { ...CONTEXT, visitorTime: null })[1]).toBe('Hora en Ancud: 12:01');
  });

  it('mitos lists only the Voladora that crosses the moon (lanchas-realistas T2, D6; the Caleuche is out of the hero since M6.3 S8), and by day says it only appears at the end of the night', () => {
    const day = texts('mitos');
    expect(day[0]).toBe('Leyendas de la noche chilota:');
    expect(day[1]).toBe('• Voladora        · cruza el cielo frente a la luna');
    expect(day[2]).toContain('Ahora no es de noche: solo aparece al final de la noche. Mueve la hora de la escena hacia la noche para verla.');
    expect(day).toHaveLength(3);
    expect(day.join('\n')).not.toMatch(/caleuche|brujo|pincoya|trauco|invunche|islote/i);
    const night = texts('mitos', { ...CONTEXT, night: true });
    expect(night).toHaveLength(2);
    expect(night.join('\n')).not.toMatch(/caleuche/i);
    expect(night.join('\n')).not.toContain('Ahora no es de noche');
    expect(night.join('\n')).not.toMatch(/escoba/i);
  });

  it('has no theme command: the page is dark and the hero takes the tone of the scene (D17)', () => {
    for (const command of ['theme', 'tema']) {
      expect(texts(command)).toEqual([`comando no encontrado: ${command}. Escribe help.`]);
      expect(effects(command)).toEqual([]);
    }
    expect(COMMAND_NAMES).not.toContain('theme');
    expect(texts('help').join('\n')).not.toMatch(/theme|tema/i);
  });

  it('clear asks the console to clear and prints nothing', () => {
    expect(runCommand('clear', CONTEXT)).toEqual({ lines: [], effects: [{ kind: 'clear' }] });
  });

  it('an unknown command is an error that points to help', () => {
    expect(runCommand('sudo rm -rf', CONTEXT)).toEqual({ lines: [{ text: 'comando no encontrado: sudo. Escribe help.', tone: 'err' }], effects: [] });
  });

  it('welcomes with how to get help', () => {
    expect(WELCOME.map((entry) => entry.text)).toEqual(['Bienvenido al muelle de elsoprime.', 'Escribe help para ver los comandos.']);
  });
});

describe('findProjects', () => {
  it('prefers the exact slug', () => {
    expect(findProjects('este-portafolio', CONTEXT.projects).map((project) => project.slug)).toEqual(['este-portafolio']);
  });
  it('is empty for an empty query', () => {
    expect(findProjects('  ', CONTEXT.projects)).toEqual([]);
  });
});

describe('completeInput (Tab)', () => {
  it('suggests cocina while keeping the proyectos alias', () => {
    expect(completeInput('cd coc', CONTEXT)).toEqual({ value: 'cd cocina', suggestions: [] });
    expect(completeInput('cd pro', CONTEXT)).toEqual({ value: 'cd proyectos', suggestions: [] });
  });

  it('completes a command with one match', () => {
    expect(completeInput('he', CONTEXT)).toEqual({ value: 'help ', suggestions: [] });
    expect(completeInput('ub', CONTEXT)).toEqual({ value: 'ubicacion ', suggestions: [] });
  });
  it('lists the commands when several match, and leaves the input alone', () => {
    expect(completeInput('c', CONTEXT)).toEqual({ value: 'c', suggestions: ['cd', 'cat', 'clima', 'clear'] });
    expect(completeInput('', CONTEXT).suggestions).toEqual([...COMMAND_NAMES]);
  });
  it('does nothing for an unknown start', () => {
    expect(completeInput('zz', CONTEXT)).toEqual({ value: 'zz', suggestions: [] });
  });
  it('completes the argument of cd, cat and abrir', () => {
    expect(completeInput('cd gal', CONTEXT)).toEqual({ value: 'cd galeria', suggestions: [] });
    expect(completeInput('cat sob', CONTEXT)).toEqual({ value: 'cat sobre-mi', suggestions: [] });
    expect(completeInput('abrir sa', CONTEXT)).toEqual({ value: 'abrir prototipo-saas-multi-tenant', suggestions: [] });
  });
  it('lists the options when the argument is ambiguous or empty', () => {
    expect(completeInput('cd ', CONTEXT).suggestions).toEqual(['cocina', 'proyectos', 'sobre-mi', 'galeria', 'contacto', '..']);
    expect(completeInput('abrir e', CONTEXT).suggestions).toEqual(['selgesur-sitio-web-empresarial', 'este-portafolio']);
    expect(completeInput('cd ..', CONTEXT)).toEqual({ value: 'cd ..', suggestions: [] });
  });
  it('has no argument completion for the other commands', () => {
    expect(completeInput('clima ', CONTEXT)).toEqual({ value: 'clima ', suggestions: [] });
  });
});
