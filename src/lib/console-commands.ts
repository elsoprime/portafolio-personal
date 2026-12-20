/**
 * The console of the pier (S2): a pure parser and the text of every command. No Zod and no browser API on purpose: the
 * console UI loads on first use, and this module has to stay small and testable with fixed data. Output is neutral
 * Spanish and only real data (S11). The UI reads the live state (weather, scene, clock) and passes it in `ConsoleContext`.
 */

export type ConsoleHouse = { index: 0 | 1 | 2 | 3; id: string; title: string; casa: string; summary: readonly string[] };
export type ConsoleProject = { slug: string; title: string; status: string; objectName: string };

export type ConsoleContext = {
  houses: readonly ConsoleHouse[];
  projects: readonly ConsoleProject[];
  weather: {
    /** Live Ancud weather as the HUD shows it ("17 °C · Llovizna"), or null when it is not available. */
    live: string | null;
    /** What the scene shows when the visitor chose the weather by hand in the HUD ("Lluvia"), else null. */
    manual: string | null;
  };
  /** True while the scene is showing its night (the figures are out). */
  night: boolean;
  ancudClock: string;
  /** "Tu hora (Santiago): 12:01 · misma hora que Ancud", or null before it is known. */
  visitorTime: string | null;
  theme: 'dark' | 'light';
};

export type LineTone = 'plain' | 'ok' | 'dim' | 'err';
export type ConsoleLine = { text: string; tone: LineTone };
export type ConsoleEffect =
  | { kind: 'enter-house'; index: 0 | 1 | 2 | 3 }
  | { kind: 'open-project'; slug: string }
  | { kind: 'exit-house' }
  | { kind: 'toggle-theme' }
  | { kind: 'clear' };
export type ConsoleResult = { lines: ConsoleLine[]; effects: ConsoleEffect[] };

/** Commands offered by Tab completion, in help order. */
export const COMMAND_NAMES = ['help', 'ls', 'cd', 'abrir', 'cat', 'clima', 'ubicacion', 'mitos', 'theme', 'clear'] as const;

export const WELCOME: readonly ConsoleLine[] = [
  { text: 'Bienvenido al muelle de elsoprime.', tone: 'ok' },
  { text: 'Escribe help para ver los comandos.', tone: 'dim' },
];

const normalize = (value: string): string => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const line = (text: string, tone: LineTone = 'plain'): ConsoleLine => ({ text, tone });
const done = (lines: ConsoleLine[], effects: ConsoleEffect[] = []): ConsoleResult => ({ lines, effects });

/** Houses a `cd`/`cat` argument names: its number (1-4), or the start of its id or title ("sobre", "galeria"). */
function findHouse(argument: string, houses: readonly ConsoleHouse[]): ConsoleHouse | undefined {
  const wanted = normalize(argument).replace(/\s+/g, '-');
  if (!wanted) return undefined;
  const number = Number(wanted);
  if (Number.isInteger(number) && number >= 1 && number <= houses.length) return houses[number - 1];
  return houses.find((house) => house.id.startsWith(wanted) || normalize(house.title).replace(/\s+/g, '-').startsWith(wanted));
}

/** Projects an `abrir` argument names: the slug, or the start of any word run of it ("saas", "sitio web"). */
export function findProjects(argument: string, projects: readonly ConsoleProject[]): ConsoleProject[] {
  const wanted = normalize(argument).replace(/\s+/g, '-');
  if (!wanted) return [];
  const exact = projects.filter((project) => project.slug === wanted);
  if (exact.length > 0) return exact;
  return projects.filter((project) => `-${project.slug}`.includes(`-${wanted}`));
}

const MYTHS: readonly string[] = [
  '• Brujo chilote   · vuela sobre el canal con su poncho al viento',
  '• Voladora        · ave marina mensajera de los brujos, cruza frente a la luna',
  '• Caleuche        · barco fantasma que navega entre las brumas, con luces cálidas',
  '• Pincoya         · doncella del mar, sentada en una roca; dibuja ondas en el agua',
  '• Trauco          · duende del bosque con sombrero cónico; se asoma y se esconde',
];

function help(context: ConsoleContext): ConsoleResult {
  const slugs = context.projects.map((project) => project.slug).join(', ');
  return done(
    [
      line('Comandos:'),
      line('  help                  muestra esta ayuda', 'dim'),
      line('  ls                    lista las casas del muelle', 'dim'),
      line(`  cd <casa>             entra a una casa (${context.houses.map((house) => house.id).join(', ')}); cd .. sale`, 'dim'),
      line(`  abrir <proyecto>      abre su objeto${slugs ? ` (${slugs})` : ''}`, 'dim'),
      line('  cat <casa>            muestra su contenido aquí', 'dim'),
      line('  clima                 clima real de Ancud y el de la escena', 'dim'),
      line('  ubicacion             Ancud, la hora y el paisaje', 'dim'),
      line('  mitos                 las figuras de la noche chilota', 'dim'),
      line('  theme                 cambia entre tema oscuro y claro', 'dim'),
      line('  clear                 limpia la consola', 'dim'),
    ],
  );
}

function ls(context: ConsoleContext): ConsoleResult {
  return done(context.houses.map((house) => line(`drwxr-xr-x  ${String(house.index + 1).padStart(2, '0')}-${house.id}/`.padEnd(32) + house.casa, 'dim')));
}

function cd(argument: string, context: ConsoleContext): ConsoleResult {
  if (!argument || ['..', '~', '/'].includes(argument)) return done([line('De vuelta en el muelle.', 'ok')], [{ kind: 'exit-house' }]);
  const house = findHouse(argument, context.houses);
  if (!house) return done([line(`cd: no existe la casa "${argument}". Prueba con ls.`, 'err')]);
  return done([line(`Entrando a ${house.id}/ · se abre la ${house.casa}.`, 'ok')], [{ kind: 'enter-house', index: house.index }]);
}

function abrir(argument: string, context: ConsoleContext): ConsoleResult {
  const slugs = context.projects.map((project) => project.slug).join(', ');
  const matches = findProjects(argument, context.projects);
  if (!argument) return done([line(`abrir: elige un proyecto${slugs ? ` (${slugs})` : ''}`, 'err')]);
  const [project, ...others] = matches;
  if (!project) return done([line(`abrir: no encuentro el proyecto "${argument}"${slugs ? `. Prueba con: ${slugs}` : ''}`, 'err')]);
  if (others.length > 0) return done([line(`abrir: "${argument}" coincide con varios proyectos (${matches.map((match) => match.slug).join(', ')})`, 'err')]);
  return done([line(`Abriendo ${project.objectName.toLowerCase()}: ${project.title}.`, 'ok')], [{ kind: 'open-project', slug: project.slug }]);
}

function cat(argument: string, context: ConsoleContext): ConsoleResult {
  const house = findHouse(argument, context.houses);
  if (!house) return done([line(`cat: indica una casa, por ejemplo: cat ${context.houses[0]?.id ?? 'proyectos'}`, 'err')]);
  return done(house.summary.map((text) => line(text)));
}

function clima(context: ConsoleContext): ConsoleResult {
  const lines = [context.weather.live ? line(`Clima en Ancud: ${context.weather.live} (Open-Meteo, CC BY 4.0).`) : line('Clima en vivo no disponible por ahora.', 'dim')];
  if (context.weather.manual) lines.push(line(`La escena muestra: ${context.weather.manual.toLowerCase()} (simulado desde los controles; vuelve a "en vivo" eligiendo el clima real).`, 'dim'));
  return done(lines);
}

function ubicacion(context: ConsoleContext): ConsoleResult {
  return done([
    line('Ancud, Isla Grande de Chiloé, Chile · 41°52′S 73°49′W'),
    line(`Hora en Ancud: ${context.ancudClock}${context.visitorTime ? ` · ${context.visitorTime}` : ''}`, 'dim'),
    line('Paisaje inspirado en Chiloé: palafitos de Castro, mar interior y cordillera.', 'dim'),
  ]);
}

function mitos(context: ConsoleContext): ConsoleResult {
  const lines = [line('Figuras de la noche chilota:', 'ok'), ...MYTHS.map((text) => line(text))];
  if (!context.night) lines.push(line('Ahora es de día: solo aparecen de noche. Mueve la hora de la escena hacia la noche para verlas.', 'dim'));
  return done(lines);
}

/** Runs one input line. The UI echoes the prompt; this returns what the command prints and what it asks the page to do. */
export function runCommand(input: string, context: ConsoleContext): ConsoleResult {
  const trimmed = input.trim();
  if (!trimmed) return done([]);
  const [first = '', ...rest] = trimmed.split(/\s+/);
  const argument = rest.join(' ');
  switch (normalize(first)) {
    case 'help':
    case 'ayuda':
      return help(context);
    case 'ls':
      return ls(context);
    case 'cd':
      return cd(argument, context);
    case 'abrir':
      return abrir(argument, context);
    case 'cat':
      return cat(argument, context);
    case 'clima':
      return clima(context);
    case 'ubicacion':
      return ubicacion(context);
    case 'mitos':
      return mitos(context);
    case 'theme':
    case 'tema':
      return done([line(`Tema cambiado a ${context.theme === 'dark' ? 'claro' : 'oscuro'}.`, 'ok')], [{ kind: 'toggle-theme' }]);
    case 'clear':
      return done([], [{ kind: 'clear' }]);
    default:
      return done([line(`comando no encontrado: ${first}. Escribe help.`, 'err')]);
  }
}

export type Completion = { value: string; suggestions: string[] };

function optionsFor(command: string, context: ConsoleContext, prefix: string): string[] {
  const wanted = normalize(prefix);
  switch (command) {
    case 'cd':
      return [...context.houses.map((house) => house.id), '..'].filter((option) => option.startsWith(wanted));
    case 'cat':
      return context.houses.map((house) => house.id).filter((option) => option.startsWith(wanted));
    case 'abrir':
      return (wanted ? findProjects(prefix, context.projects) : [...context.projects]).map((project) => project.slug);
    default:
      return [];
  }
}

/** Tab: completes the command or its argument when there is one match, else lists the matches (value unchanged). */
export function completeInput(input: string, context: ConsoleContext): Completion {
  const text = input.replace(/^\s+/, '');
  const parts = text.split(/\s+/);
  if (parts.length <= 1) {
    const matches = COMMAND_NAMES.filter((name) => name.startsWith(normalize(parts[0] ?? '')));
    const [only] = matches;
    if (matches.length === 1 && only) return { value: `${only} `, suggestions: [] };
    return { value: input, suggestions: matches.length > 1 ? [...matches] : [] };
  }
  const command = normalize(parts[0] ?? '');
  const matches = optionsFor(command, context, parts.slice(1).join(' '));
  const [only] = matches;
  if (matches.length === 1 && only) return { value: `${parts[0]} ${only}`, suggestions: [] };
  return { value: input, suggestions: matches };
}
