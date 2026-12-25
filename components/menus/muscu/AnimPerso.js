// Personnage des animations (femme ou homme) de la personne suivie : fourni par MuscuProvider, lu par chaque
// vignette et chaque lecteur. Hors du fournisseur : série par défaut.
import { createContext, useCallback, useContext } from 'react';
import { animFor, PERSO_DEFAUT } from '../../../lib/menus/muscuAnim';

export const AnimPersoContext = createContext(PERSO_DEFAUT);

/** Animation d'un exercice pour le personnage choisi : (exId) => { id, perso, poster, count, fps } ou null. */
export function useAnimFor() {
  const perso = useContext(AnimPersoContext);
  return useCallback((exId) => animFor(exId, perso), [perso]);
}
