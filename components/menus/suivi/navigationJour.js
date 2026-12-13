// Navigation jour par jour du volet « Mon suivi du jour » (flèches ‹ ›) : calcul pur, testé à part.
import { dateDe, decaler } from '../../../lib/menus/suivi';

/**
 * Jour voisin du jour affiché ('AAAA-MM-JJ') : delta -1 (veille) ou +1 (lendemain). Jamais un jour à venir :
 * null si le lendemain dépasse aujourd'hui ou si la date est illisible. Pas de limite dans le passé.
 */
export function jourVoisin(date, delta, aujourdhui = dateDe()) {
  const d = decaler(date, delta);
  if (!d) return null;
  return d > aujourdhui ? null : d;
}
