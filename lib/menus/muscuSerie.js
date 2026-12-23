// Accueil Muscu, héros de la série : paliers de semaines d'affilée, série en danger, séries d'une séance et
// accroche du héros. Calculé sur les données existantes seulement (journal, programme). Sans React Native.

/** Paliers de série (semaines d'affilée) fêtés sur l'accueil. Au delà du dernier, plus de palier affiché. */
export const PALIERS = [2, 4, 8, 12, 26];

const entier = (x) => {
  const n = Math.floor(Number(x));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Prochain palier strictement au dessus de la série : { palier, reste }, ou null au delà du dernier. */
export function prochainPalier(semaines) {
  const s = entier(semaines);
  const p = PALIERS.find((x) => x > s);
  return p ? { palier: p, reste: p - s } : null;
}

/** Plus haut palier déjà atteint par la série (0 s'il n'y en a aucun). */
export function palierAtteint(semaines) {
  const s = entier(semaines);
  let out = 0;
  for (const p of PALIERS) if (p <= s) out = p;
  return out;
}

/**
 * Série en danger : au moins une semaine d'affilée, aucune séance cette semaine, aujourd'hui est le dernier jour
 * prévu de la semaine et sa séance n'est ni faite ni en cours.
 */
export function serieEnDanger({
  semaines,
  seances,
  aujourdHuiDernierJourPrevu,
  faite,
  active,
} = {}) {
  return (
    entier(semaines) >= 1 &&
    entier(seances) === 0 &&
    !!aujourdHuiDernierJourPrevu &&
    !faite &&
    !active
  );
}

/** Nombre total de séries prescrites d'une séance (somme des lines[].n valides). */
export function totalSeries(lines) {
  let n = 0;
  for (const l of Array.isArray(lines) ? lines : []) n += entier(l && l.n);
  return n;
}

/**
 * Accroche du héros : { etat: 'ok' | 'zero' | 'reste', reste }.
 * ok : objectif de la semaine atteint ; zero : aucune série et aucune séance ; reste : séances encore à faire.
 */
export function accrocheEtat({ semaines, seances, objectif } = {}) {
  const n = entier(seances);
  const but = Math.max(1, entier(objectif) || 1);
  if (n >= but) return { etat: 'ok', reste: 0 };
  if (!entier(semaines) && !n) return { etat: 'zero', reste: but };
  return { etat: 'reste', reste: but - n };
}

/** Clé de traduction et options de l'accroche (texte du héros). */
export function accrocheTexte(etat) {
  if (!etat || etat.etat === 'ok') return ['muscu.serie_accroche_ok', undefined];
  if (etat.etat === 'zero') return ['muscu.serie_accroche_zero', undefined];
  return ['muscu.serie_accroche_reste', { count: etat.reste }];
}

/**
 * Message unique du ruban d'élan, par priorité : série en danger, objectif de la semaine atteint, repos prévu
 * aujourd'hui, médaille à une semaine, séances qui restent ; rien du tout pour un débutant (0 semaine, 0 séance).
 * Rend { cle, opts } ou null.
 */
export function messageElan({ semaines, seances, objectif, danger, repos, fete = true } = {}) {
  const s = entier(semaines);
  const n = entier(seances);
  const but = Math.max(1, entier(objectif) || 1);
  if (danger) return { cle: 'muscu.serie_danger', opts: undefined };
  if (n >= but && fete) return { cle: 'muscu.serie_accroche_ok', opts: undefined };
  if (repos) return { cle: s >= 1 ? 'muscu.serie_repos' : 'muscu.serie_repos_zero', opts: undefined };
  // Objectif atteint grâce à une séance un jour de repos (fete faux) : ni félicitation, ni séance de plus demandée.
  if (n >= but) return null;
  const pp = prochainPalier(s);
  if (s >= 1 && pp && pp.reste <= 1) return { cle: 'muscu.elan_medaille', opts: { p: pp.palier } };
  if (!s && !n) return null;
  return { cle: 'muscu.serie_accroche_reste', opts: { count: but - n } };
}
