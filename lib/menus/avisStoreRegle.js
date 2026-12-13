// Règle pure de la demande d'avis sur le store : quand l'app peut proposer la fenêtre d'avis du système.

export const DELAI_ENTRE_AVIS_JOURS = 120;
export const SEMAINES_MIN = 3; // semaines de menus composées
export const SEANCES_MIN = 5; // séances de muscu faites
export const LANCEMENTS_MIN = 2; // jamais au premier lancement

const JOUR_MS = 86400000;

/**
 * { lancements, semaines, seances, dernier (ms de la dernière demande, 0 si jamais), now } -> booléen.
 * Oui quand l'usage est installé (3 semaines composées OU 5 séances), que ce n'est pas le premier lancement
 * et que la dernière demande date d'au moins 120 jours.
 */
export function doitDemanderAvis({ lancements = 0, semaines = 0, seances = 0, dernier = 0, now = Date.now() } = {}) {
  if (!(Number(lancements) >= LANCEMENTS_MIN)) return false;
  if (!(Number(semaines) >= SEMAINES_MIN || Number(seances) >= SEANCES_MIN)) return false;
  const d = Number(dernier);
  if (Number.isFinite(d) && d > 0) {
    if (now < d) return false; // horloge reculée : on attend
    if (now - d < DELAI_ENTRE_AVIS_JOURS * JOUR_MS) return false;
  }
  return true;
}

// Moments forts (demande d'avis au bon moment) : commande livrée, ou série de jours réussis.
export const SERIE_MIN_AVIS = 7; // jours de suite réussis (lib/menus/suivi.js serieJours)
export const MOMENTS_AVIS = ['commandeLivree', 'serie'];

/**
 * { moment, serie, lancements, dernier, paiementEnCours, now } -> booléen.
 * Oui pour une commande livrée, ou une série d'au moins 7 jours réussis ; jamais pendant un paiement,
 * jamais au premier lancement, et une seule demande tous les 120 jours au plus (délai commun à toutes
 * les demandes d'avis de l'app).
 */
export function doitDemanderAvisMoment({
  moment,
  serie = 0,
  lancements = 0,
  dernier = 0,
  paiementEnCours = false,
  now = Date.now(),
} = {}) {
  if (paiementEnCours) return false;
  if (!MOMENTS_AVIS.includes(moment)) return false;
  if (moment === 'serie' && !(Number(serie) >= SERIE_MIN_AVIS)) return false;
  if (!(Number(lancements) >= LANCEMENTS_MIN)) return false;
  const d = Number(dernier);
  if (Number.isFinite(d) && d > 0) {
    if (now < d) return false;
    if (now - d < DELAI_ENTRE_AVIS_JOURS * JOUR_MS) return false;
  }
  return true;
}
