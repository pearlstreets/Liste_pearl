// Médailles Muscu (semaines d'affilée) : états du carrousel de Progrès et paliers à fêter. Calculé sur la
// meilleure série du journal : une médaille obtenue n'est jamais retirée. Sans React Native.
import { PALIERS, prochainPalier } from './muscuSerie';
import { sansHorsPlan } from './muscuAccueil';
import { trainingStats, dateKey } from './muscuTraining';

/** Un palier franchi il y a plus longtemps n'est plus fêté (journal reçu d'un autre téléphone). */
export const FENETRE_FETE_JOURS = 28;

const entier = (x) => {
  const n = Math.floor(Number(x));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * Tous les paliers, dans l'ordre : [{ palier, etat: 'atteint' | 'proche' | 'verrou', progres, reste }].
 * semaines : série en cours (anneau de la médaille suivante) ; record : meilleure série (médailles obtenues).
 */
export function etatsMedailles({ semaines, record } = {}) {
  const s = entier(semaines);
  const r = Math.max(s, entier(record));
  const suivant = prochainPalier(r);
  return PALIERS.map((palier) => {
    if (palier <= r) return { palier, etat: 'atteint', progres: 1, reste: 0 };
    if (suivant && palier === suivant.palier)
      return { palier, etat: 'proche', progres: s / palier, reste: palier - s };
    return { palier, etat: 'verrou', progres: 0, reste: palier - s };
  });
}

const reculer = (jour, n) => {
  const [y, m, d] = String(jour).split('-').map(Number);
  return dateKey(new Date(y, m - 1, d - n, 12).getTime());
};

/**
 * Paliers à fêter : { nouveaux: [palier...], vu } ; vu est la valeur à mémoriser. Première lecture (vu absent) :
 * rien à fêter, les médailles déjà obtenues sont seulement mémorisées. Les séances faites « quand même » un jour
 * de repos ne déclenchent aucune fête.
 */
export function medaillesAFeter({ log, today, vu } = {}) {
  const liste = Array.isArray(log) ? log : [];
  const connu = Number.isFinite(vu) && vu >= 0 ? vu : null;
  if (connu === null) return { nouveaux: [], vu: trainingStats(liste, 1, today).recordWeeks };
  const prevues = sansHorsPlan(liste);
  const atteint = trainingStats(prevues, 1, today).recordWeeks;
  const limite = reculer(today, FENETRE_FETE_JOURS);
  const avant = trainingStats(
    prevues.filter((x) => x.date < limite),
    1,
    today
  ).recordWeeks;
  return {
    nouveaux: PALIERS.filter((p) => p > connu && p > avant && p <= atteint),
    vu: Math.max(connu, atteint),
  };
}
