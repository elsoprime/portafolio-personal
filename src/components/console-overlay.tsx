'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { closeConsole, isConsoleOpen, useConsoleOpen } from '@/components/console-store';
import { enterHouse, exitHouse } from '@/components/house-store';
import { houseEntry } from '@/lib/kitchen-entry';
import {
  WELCOME,
  completeInput,
  runCommand,
  type ConsoleContext,
  type ConsoleEffect,
  type LineTone,
} from '@/lib/console-commands';
import { WEATHER_LABELS, WEATHER_STATES } from '@/lib/weather-states';
import type { HousePanel } from '@/types/house';

type LogLine = { id: number; text: string; tone: LineTone | 'cmd' };

const PROMPT = 'esteban@ancud:~$';
const CHIPS = ['help', 'cd cocina', 'clima', 'ubicacion', 'mitos'] as const;
const MAX_LINES = 300;

type LiveState = Pick<ConsoleContext, 'weather' | 'night' | 'ancudClock' | 'visitorTime'>;

/** The HUD and the hero own the live state (weather, scene time, clock); the console reads what they publish as data attributes (D-T5). */
function readLiveState(): LiveState {
  const hud = document.querySelector<HTMLElement>('.hud');
  const hero = document.getElementById('hero');
  const shown = WEATHER_STATES.find((state) => state === hud?.dataset.sceneWeather);
  const visitor = hud?.dataset.visitor;
  return {
    weather: {
      live: hud?.dataset.liveWeather ?? null,
      manual: hud?.dataset.weatherMode === 'manual' && shown ? WEATHER_LABELS[shown] : null,
    },
    night: hero?.dataset.fx?.split(' ').includes('myth') ?? false,
    ancudClock: hud?.dataset.clock ?? '--:--',
    visitorTime: visitor || null,
  };
}

/**
 * The console of the pier (S2): a drop-down terminal with a labelled input, history (↑ ↓), Tab completion and clickable
 * suggestions. The parser and the text of every command are in `src/lib/console-commands.ts`; this only runs them and
 * applies their effects (enter a house, open a project, clear). Loaded on first open.
 */
export function ConsoleOverlay({ panels }: { panels: readonly HousePanel[] }) {
  const open = useConsoleOpen();
  const [lines, setLines] = useState<LogLine[]>(() => WELCOME.map((line, id) => ({ id, ...line })));
  const [value, setValue] = useState('');
  const nextId = useRef(WELCOME.length);
  const history = useRef<string[]>([]);
  const cursor = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  // Away from the pier (the room, habitación T3) there are no houses to open in place: the commands go to their page.
  const onPier = usePathname() === '/';

  const base = useMemo(
    () => ({
      houses: panels.map((panel) => ({ index: panel.index, id: panel.id, title: panel.title, casa: panel.casa, summary: panel.summary })),
      projects: panels.flatMap((panel) => (panel.kind === 'projects' ? panel.projects.map((project) => ({ slug: project.slug, title: project.title, status: project.status, objectName: project.objectName })) : [])),
    }),
    [panels],
  );
  const context = (): ConsoleContext => ({ ...base, ...readLiveState() });

  // On the first open the overlay mounts after its chunk loads, so this can run after an Escape already closed it:
  // focusing the input then (about to turn inert) would drop the focus to <body> instead of the opener.
  useEffect(() => {
    if (open && isConsoleOpen()) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [lines]);

  const append = (entries: readonly { text: string; tone: LogLine['tone'] }[]): void => {
    if (entries.length === 0) return;
    setLines((previous) => [...previous, ...entries.map((entry) => ({ id: nextId.current++, ...entry }))].slice(-MAX_LINES));
  };

  const apply = (effect: ConsoleEffect): void => {
    if (!onPier && effect.kind !== 'clear') {
      closeConsole(false);
      if (effect.kind === 'enter-house') router.push(houseEntry(effect.index, null)?.path ?? `/?casa=${effect.index + 1}`);
      else router.push(effect.kind === 'open-project' ? '/proyectos' : '/');
      return;
    }
    switch (effect.kind) {
      case 'enter-house':
      case 'open-project': {
        // The house takes the screen (and the focus): the console drops away without taking the focus back.
        // `cd proyectos` and `cd sobre-mi` take the house's interior route, the kitchen or the room (a fresh entry, even from inside another house).
        if (effect.kind === 'enter-house') {
          if (houseEntry(effect.index, null)) exitHouse();
          enterHouse(effect.index);
        }
        else enterHouse(0, { project: effect.slug });
        closeConsole(false);
        // If the panel was already on that house nothing re-focuses it: do it here.
        queueMicrotask(() => document.getElementById('hp-title')?.focus({ preventScroll: true }));
        return;
      }
      case 'exit-house':
        exitHouse();
        return;
      case 'clear':
        setLines([]);
        return;
    }
  };

  const run = (raw: string): void => {
    const input = raw.trim();
    if (!input) return;
    history.current.push(input);
    cursor.current = history.current.length;
    const result = runCommand(input, context());
    append([{ text: `${PROMPT} ${input}`, tone: 'cmd' }, ...result.lines]);
    for (const effect of result.effects) apply(effect);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault();
      run(value);
      setValue('');
    } else if (event.key === 'Tab') {
      event.preventDefault();
      const completion = completeInput(value, context());
      setValue(completion.value);
      if (completion.suggestions.length > 0) append([{ text: completion.suggestions.join('   '), tone: 'dim' }]);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (cursor.current > 0) {
        cursor.current -= 1;
        setValue(history.current[cursor.current] ?? '');
      }
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      cursor.current = Math.min(cursor.current + 1, history.current.length);
      setValue(history.current[cursor.current] ?? '');
    }
  };

  return (
    <section className={open ? 'console open' : 'console'} id='console' role='dialog' aria-modal='false' aria-label='Consola del muelle' inert={!open}>
      <div className='console-head'>
        <div className='dots' aria-hidden='true'>
          <span style={{ background: '#ff5f57' }} />
          <span style={{ background: '#febc2e' }} />
          <span style={{ background: '#28c840' }} />
        </div>
        <span className='console-title'>esteban@ancud: ~</span>
        <button className='console-close' type='button' onClick={() => closeConsole()}>
          Cerrar · Esc
        </button>
      </div>
      <div className='console-log' ref={logRef} tabIndex={0} role='log' aria-live='polite' aria-label='Salida de la consola'>
        {lines.map((line) => (
          <p className={`out-${line.tone}`} key={line.id}>
            {line.text}
          </p>
        ))}
      </div>
      <div className='chips' role='group' aria-label='Comandos sugeridos'>
        {CHIPS.map((chip) => (
          <button
            className='chip'
            type='button'
            key={chip}
            onClick={() => {
              run(chip);
              inputRef.current?.focus();
            }}
          >
            {chip}
          </button>
        ))}
      </div>
      <div className='console-row'>
        <label htmlFor='console-input'>{PROMPT}</label>
        <input
          id='console-input'
          ref={inputRef}
          type='text'
          value={value}
          autoComplete='off'
          autoCapitalize='off'
          spellCheck={false}
          placeholder='escribe help'
          enterKeyHint='send'
          onChange={(event) => setValue(event.currentTarget.value)}
          onKeyDown={onKeyDown}
        />
      </div>
      <p className='console-help'>Tab completa · ↑ ↓ historial · Esc cierra</p>
    </section>
  );
}

