import { z } from 'zod';

/**
 * The remembered choice between the two portraits (bandas-secciones T5b, D3): one key in localStorage, shared by «Sobre mí» and the
 * Habitación's ficha and hotspot. localStorage is a trust boundary (the visitor, an extension or an old build can leave anything in it),
 * so it is parsed with Zod and anything that is not one of the two choices is the main portrait.
 */
export const CLAVE_RETRATO = 'retrato-elegido';

const EleccionSchema = z.enum(['principal', 'alterno']);
export type Eleccion = z.infer<typeof EleccionSchema>;

/** The part of `Storage` the helper needs (also what the tests fake). */
export type AlmacenamientoRetrato = Pick<Storage, 'getItem' | 'setItem'>;

/** The stored choice; the main portrait when there is none, it is not valid, or the storage is missing or throws. */
export function leerEleccion(almacenamiento: Pick<Storage, 'getItem'> | null): Eleccion {
  try {
    return interpretar(almacenamiento?.getItem(CLAVE_RETRATO));
  } catch {
    return 'principal';
  }
}

function interpretar(crudo: string | null | undefined): Eleccion {
  const leida = EleccionSchema.safeParse(crudo);
  return leida.success ? leida.data : 'principal';
}

export type AlmacenRetrato = {
  get: () => Eleccion;
  set: (eleccion: Eleccion) => void;
  /** `useSyncExternalStore` contract: returns the unsubscribe. Also fires for a change made by another tab. */
  subscribe: (oyente: () => void) => () => void;
};

/**
 * The choice as an external store: every component that shows the portrait reads it and hears the change at once, in the same page
 * (`set` notifies) and across tabs (the `storage` event). A blocked storage degrades to a value kept in memory, so the toggle still works.
 */
export function crearAlmacenRetrato(obtener: () => AlmacenamientoRetrato | null, ventana?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>): AlmacenRetrato {
  let memoria: Eleccion = 'principal';
  const oyentes = new Set<() => void>();

  const acceder = (): AlmacenamientoRetrato | null => {
    try {
      return obtener();
    } catch {
      return null;
    }
  };
  const notificar = (): void => {
    for (const oyente of oyentes) oyente();
  };
  const alOtraPestana = (evento: Event): void => {
    if ('key' in evento && evento.key === CLAVE_RETRATO) notificar();
  };

  /** The stored choice, or the one kept in memory when the storage is missing or refuses to be read. */
  function get(): Eleccion {
    const almacenamiento = acceder();
    if (!almacenamiento) return memoria;
    try {
      return interpretar(almacenamiento.getItem(CLAVE_RETRATO));
    } catch {
      return memoria;
    }
  }

  return {
    get,
    set: (eleccion) => {
      const anterior = get();
      memoria = eleccion;
      try {
        acceder()?.setItem(CLAVE_RETRATO, eleccion);
      } catch {
        // Blocked or full: the choice lives in memory for this visit.
      }
      if (anterior !== eleccion) notificar();
    },
    subscribe: (oyente) => {
      if (oyentes.size === 0) ventana?.addEventListener('storage', alOtraPestana);
      oyentes.add(oyente);
      return () => {
        oyentes.delete(oyente);
        if (oyentes.size === 0) ventana?.removeEventListener('storage', alOtraPestana);
      };
    },
  };
}

/** The one store of the page (the server has no storage: it always renders the main portrait). */
export const almacenRetrato: AlmacenRetrato = crearAlmacenRetrato(
  () => (typeof window === 'undefined' ? null : window.localStorage),
  typeof window === 'undefined' ? undefined : window,
);
