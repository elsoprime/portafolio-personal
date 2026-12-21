import type { Carving } from '@/types/content';

/** The display name of each carving: the hotspot's accessible name and the ficha's eyebrow and myth heading. */
export const CARVING_NAMES: Record<Carving, string> = { trauco: 'Trauco', pincoya: 'Pincoya', camahueto: 'Camahueto' };

/**
 * S6–S7: the mythological description of each figure, shown in its ficha beside the project. One text per carving of
 * the CMS: a new carving without its text fails the typecheck. Draft texts, reviewed by the owner (L12).
 */
export const CARVING_MYTHS: Record<Carving, string> = {
  trauco:
    'Duende de los bosques de Chiloé, pequeño y recio, vestido de quilineja y con un hacha de piedra, el pahueldún. Con tres golpes derriba un árbol y con la mirada puede torcer a quien se le cruza en el monte.',
  pincoya:
    'Espíritu del mar, de cabellos largos y dorados. Si danza mirando al mar, la marea trae peces y mariscos; si danza hacia la costa, anuncia escasez. Protege a los pescadores y devuelve a la orilla a los náufragos.',
  camahueto:
    'Ternero mítico con un cuerno de oro en la frente. Nace en los esteros y, al crecer, baja hacia el mar abriendo zanjas en la tierra. Los machis lo lazan con cuerdas de sargazo para raspar su cuerno, que cura los males.',
};
