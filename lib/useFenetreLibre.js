// Une seule fenêtre à la fois : iOS refuse d'en présenter une seconde pendant qu'une autre est affichée ou
// se referme, et ne réessaie jamais (elle reste alors « ouverte » sans se voir, et bloque les suivantes).
// Renvoie vrai quand l'autre fenêtre est fermée, fin de l'animation comprise sur iOS.
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

export const DELAI_FERMETURE = 450;

export function useFenetreLibre(autreOuverte) {
  const [libre, setLibre] = useState(!autreOuverte);
  useEffect(() => {
    if (autreOuverte) {
      setLibre(false);
      return undefined;
    }
    if (Platform.OS !== 'ios') {
      setLibre(true);
      return undefined;
    }
    const id = setTimeout(() => setLibre(true), DELAI_FERMETURE);
    return () => clearTimeout(id);
  }, [autreOuverte]);
  return !autreOuverte && libre;
}
