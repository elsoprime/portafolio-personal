'use client';

import { useSyncExternalStore } from 'react';
import { almacenRetrato, type Eleccion } from '@/lib/retrato-alterno';

/** The remembered portrait (D3): the main one on the server and until the browser's storage has been read; the same value everywhere. */
export function useEleccionRetrato(): Eleccion {
  return useSyncExternalStore(almacenRetrato.subscribe, almacenRetrato.get, () => 'principal');
}
