// Bruitages de la liste de courses : petit son quand un article est coché, son de réussite (et vibration
// de réussite) quand c'est le dernier article à cocher. Rien en décochant.
import { jouerSon } from './sons';
import { succes } from './haptique';

/**
 * Son à jouer quand on bascule l'article visé par `estCible` dans `items` (état AVANT la bascule).
 * -> 'coche_article' | 'liste_terminee' | null (décoche, article introuvable).
 */
export function sonDeCoche(items, estCible) {
  const liste = Array.isArray(items) ? items.filter(Boolean) : [];
  const cible = liste.find(estCible);
  if (!cible || cible.crossed) return null;
  const restants = liste.filter((i) => !i.crossed && i !== cible);
  return restants.length === 0 ? 'liste_terminee' : 'coche_article';
}

/** Joue le son de la bascule (voir sonDeCoche) ; liste terminée : vibration de réussite en plus. */
export function jouerCoche(items, estCible) {
  const nom = sonDeCoche(items, estCible);
  if (!nom) return null;
  jouerSon(nom);
  if (nom === 'liste_terminee') succes();
  return nom;
}
