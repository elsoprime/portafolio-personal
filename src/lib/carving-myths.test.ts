import { describe, expect, it } from 'vitest';
import { CARVING_MYTHS, CARVING_NAMES } from './carving-myths';

/** S7: the mythological description of each figure, shown in its ficha (S6). Verbatim texts, reviewed by the owner. */
describe('CARVING_MYTHS', () => {
  it('has the exact S7 text of the Trauco', () => {
    expect(CARVING_MYTHS.trauco).toBe(
      'Duende de los bosques de Chiloé, pequeño y recio, vestido de quilineja y con un hacha de piedra, el pahueldún. Con tres golpes derriba un árbol y con la mirada puede torcer a quien se le cruza en el monte.',
    );
  });

  it('has the exact S7 text of the Pincoya', () => {
    expect(CARVING_MYTHS.pincoya).toBe(
      'Espíritu del mar, de cabellos largos y dorados. Si danza mirando al mar, la marea trae peces y mariscos; si danza hacia la costa, anuncia escasez. Protege a los pescadores y devuelve a la orilla a los náufragos.',
    );
  });

  it('has the exact S7 text of the Camahueto', () => {
    expect(CARVING_MYTHS.camahueto).toBe(
      'Ternero mítico con un cuerno de oro en la frente. Nace en los esteros y, al crecer, baja hacia el mar abriendo zanjas en la tierra. Los machis lo lazan con cuerdas de sargazo para raspar su cuerno, que cura los males.',
    );
  });

  it('covers exactly the three carvings', () => {
    expect(Object.keys(CARVING_MYTHS).sort()).toEqual(['camahueto', 'pincoya', 'trauco']);
  });
});

/** The display name of each carving: the hotspot's accessible name and the ficha's eyebrow and myth heading. */
describe('CARVING_NAMES', () => {
  it('names each carving', () => {
    expect(CARVING_NAMES).toEqual({ trauco: 'Trauco', pincoya: 'Pincoya', camahueto: 'Camahueto' });
  });
});
