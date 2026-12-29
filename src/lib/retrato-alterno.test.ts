import { describe, expect, it, vi } from 'vitest';
import { CLAVE_RETRATO, crearAlmacenRetrato, leerEleccion, type AlmacenamientoRetrato } from './retrato-alterno';

/** In-memory Storage double; `fallar` makes every access throw like Safari's private mode or a blocked cookie policy. */
function falso(valores: Record<string, string> = {}, fallar = false): AlmacenamientoRetrato & { valores: Record<string, string> } {
  return {
    valores,
    getItem: (clave) => {
      if (fallar) throw new DOMException('blocked', 'SecurityError');
      return valores[clave] ?? null;
    },
    setItem: (clave, valor) => {
      if (fallar) throw new DOMException('blocked', 'SecurityError');
      valores[clave] = valor;
    },
  };
}

describe('leerEleccion', () => {
  it('defaults to the main portrait when nothing (or nothing valid) is stored', () => {
    expect(leerEleccion(falso())).toBe('principal');
    expect(leerEleccion(falso({ [CLAVE_RETRATO]: 'otra-cosa' }))).toBe('principal');
    expect(leerEleccion(falso({ [CLAVE_RETRATO]: '' }))).toBe('principal');
    expect(leerEleccion(null)).toBe('principal');
  });

  it('reads the two valid choices', () => {
    expect(leerEleccion(falso({ [CLAVE_RETRATO]: 'alterno' }))).toBe('alterno');
    expect(leerEleccion(falso({ [CLAVE_RETRATO]: 'principal' }))).toBe('principal');
  });

  it('never throws when the storage does', () => {
    expect(leerEleccion(falso({}, true))).toBe('principal');
  });
});

describe('crearAlmacenRetrato', () => {
  it('persists the choice and every store over the same storage reads it back (the reload)', () => {
    const storage = falso();
    const uno = crearAlmacenRetrato(() => storage);
    uno.set('alterno');
    expect(storage.valores[CLAVE_RETRATO]).toBe('alterno');
    expect(crearAlmacenRetrato(() => storage).get()).toBe('alterno');
  });

  it('notifies its subscribers on a change, and stops after unsubscribing', () => {
    const storage = falso();
    const almacen = crearAlmacenRetrato(() => storage);
    const oyente = vi.fn();
    const baja = almacen.subscribe(oyente);
    almacen.set('alterno');
    expect(oyente).toHaveBeenCalledTimes(1);
    almacen.set('alterno');
    expect(oyente).toHaveBeenCalledTimes(1);
    baja();
    almacen.set('principal');
    expect(oyente).toHaveBeenCalledTimes(1);
  });

  it('keeps working in memory when the storage is blocked', () => {
    const storage = falso({}, true);
    const almacen = crearAlmacenRetrato(() => storage);
    expect(almacen.get()).toBe('principal');
    almacen.set('alterno');
    expect(almacen.get()).toBe('alterno');
  });

  it('works with no storage at all (server render)', () => {
    const almacen = crearAlmacenRetrato(() => null);
    expect(almacen.get()).toBe('principal');
  });

  it('follows a change made by another tab (the storage event) for its own key only', () => {
    const storage = falso();
    const ventana = new EventTarget();
    const almacen = crearAlmacenRetrato(() => storage, ventana);
    const oyente = vi.fn();
    const baja = almacen.subscribe(oyente);
    storage.valores[CLAVE_RETRATO] = 'alterno';
    ventana.dispatchEvent(Object.assign(new Event('storage'), { key: CLAVE_RETRATO }));
    expect(oyente).toHaveBeenCalledTimes(1);
    expect(almacen.get()).toBe('alterno');
    ventana.dispatchEvent(Object.assign(new Event('storage'), { key: 'otra' }));
    expect(oyente).toHaveBeenCalledTimes(1);
    baja();
    ventana.dispatchEvent(Object.assign(new Event('storage'), { key: CLAVE_RETRATO }));
    expect(oyente).toHaveBeenCalledTimes(1);
  });
});
