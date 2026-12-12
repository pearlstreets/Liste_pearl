// « Ajouter la semaine à mon calendrier » : un événement par repas de la semaine, à l'heure de son créneau
// (matin, midi, soir). Module pur : calcul des événements et des opérations à faire pour qu'un second
// ajout mette à jour les événements déjà posés au lieu de les doubler. Jamais d'exception.
import { daySchedule } from './muscu';

export const CLE_CALENDRIER = 'PL_CALENDRIER_SEMAINE';
export const NOM_CALENDRIER = 'Pearl List';
export const COULEUR_CALENDRIER = '#14160A';
// Heures par défaut (minutes depuis minuit) quand aucune fiche Muscu ne donne les heures de repas.
export const HEURES_DEFAUT = { matin: 8 * 60, midi: 12 * 60 + 30, soir: 19 * 60 + 30 };
export const DUREES = { matin: 30, midi: 60, soir: 60 };
const RANG = { matin: 0, midi: 1, soir: 2 };
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Heures des créneaux : celles de la journée type de la fiche Muscu (réveil, coucher), sinon par défaut. */
export function heuresDesCreneaux(ficheMuscu) {
  const h = { ...HEURES_DEFAUT };
  if (!ficheMuscu || typeof ficheMuscu !== 'object') return h;
  try {
    const repas = daySchedule(ficheMuscu, false) || [];
    const de = (kind) => repas.find((x) => x && x.kind === kind);
    const pairs = [
      ['matin', 'petitdej'],
      ['midi', 'dejeuner'],
      ['soir', 'diner'],
    ];
    for (const [slot, kind] of pairs) {
      const r = de(kind);
      if (r && Number.isFinite(r.at)) h[slot] = (((Math.round(r.at / 5) * 5) % 1440) + 1440) % 1440;
    }
  } catch {
    /* heures par défaut */
  }
  return h;
}

function lundi(weekStart) {
  const m = DATE_RE.exec(String(weekStart || ''));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
}

export const cleRepas = (weekStart, mealKey) => `${weekStart}|${mealKey}`;

/**
 * Événements de la semaine : [{ cle, titre, notes, debut: Date, fin: Date }], dans l'ordre des jours.
 * titreDe(meal) -> { titre, notes } ou null pour ne pas poser ce repas (sans plat).
 */
export function evenementsSemaine({ plan, heures, titreDe }) {
  if (!plan || !Array.isArray(plan.meals) || typeof titreDe !== 'function') return [];
  const debutSemaine = lundi(plan.weekStart);
  if (!debutSemaine) return [];
  const hs = { ...HEURES_DEFAUT, ...(heures || {}) };
  const out = [];
  for (const meal of plan.meals) {
    if (!meal || !meal.key || !Number.isInteger(meal.day) || meal.day < 0 || meal.day > 6) continue;
    if (!(meal.slot in RANG)) continue;
    let texte = null;
    try {
      texte = titreDe(meal);
    } catch {
      texte = null;
    }
    if (!texte || !texte.titre) continue;
    const min = hs[meal.slot];
    const debut = new Date(
      debutSemaine.getFullYear(),
      debutSemaine.getMonth(),
      debutSemaine.getDate() + meal.day,
      Math.floor(min / 60),
      min % 60
    );
    const fin = new Date(debut.getTime() + (DUREES[meal.slot] || 60) * 60000);
    out.push({
      cle: cleRepas(plan.weekStart, meal.key),
      titre: String(texte.titre),
      notes: texte.notes ? String(texte.notes) : '',
      debut,
      fin,
      jour: meal.day,
      rang: RANG[meal.slot],
    });
  }
  return out.sort((a, b) => a.jour - b.jour || a.rang - b.rang).map(({ jour: _jour, rang: _rang, ...e }) => e);
}

/**
 * Opérations pour aligner le calendrier sur la semaine : { creer: [evt], maj: [{ id, evt }], supprimer:
 * [{ cle, id }] }. poses : { cle: idEvenement } déjà posés ; seuls ceux de cette semaine sont supprimés.
 */
export function planSynchro(poses, voulus, weekStart) {
  const deja = poses && typeof poses === 'object' ? poses : {};
  const liste = Array.isArray(voulus) ? voulus : [];
  const creer = [];
  const maj = [];
  const gardees = new Set();
  for (const e of liste) {
    if (!e || !e.cle) continue;
    gardees.add(e.cle);
    const id = deja[e.cle];
    if (typeof id === 'string' && id) maj.push({ id, evt: e });
    else creer.push(e);
  }
  const prefixe = `${weekStart}|`;
  const supprimer = Object.keys(deja)
    .filter((cle) => cle.startsWith(prefixe) && !gardees.has(cle))
    .map((cle) => ({ cle, id: deja[cle] }));
  return { creer, maj, supprimer };
}
