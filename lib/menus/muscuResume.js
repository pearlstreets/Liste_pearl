// Section Muscu : reprise d'une séance en cours après un redémarrage (app fermée, mise à jour, page rechargée).
// Lue une seule fois au lancement : la navigation ouvre Menus, l'écran Menus l'onglet Muscu, puis Muscu la
// séance. Seul le choix « Reprendre plus tard » est écrit ; jamais d'exception.
// Chargé à la demande : le stockage des menus est lourd et ne sert pas au démarrage.
const stockageMenus = () => require('./storage');
import { cleanSession } from './muscuTraining';

/** Au-delà, une séance restée ouverte n'est plus rouverte d'elle-même (elle reste sous « Reprendre »). */
const RESUME_MAX_MS = 12 * 3600000;

/** Identifiant de la séance quittée par « Reprendre plus tard » : elle ne se rouvre pas d'elle-même. */
const CLE_PLUS_TARD = 'MUSCU_PLUS_TARD';
const stockage = () => {
  const m = require('@react-native-async-storage/async-storage');
  return m.default || m;
};

/** « Reprendre plus tard » : la séance reste sous « Reprendre », sans s'imposer au prochain lancement. */
export async function noterPlusTard(id) {
  try {
    if (id) await stockage().setItem(CLE_PLUS_TARD, String(id));
  } catch {}
}

/** Séance rouverte par la personne : une fermeture subite la rouvrira de nouveau. */
export async function oublierPlusTard() {
  try {
    await stockage().removeItem(CLE_PLUS_TARD);
  } catch {}
}

async function estPourPlusTard(id) {
  try {
    return !!id && (await stockage().getItem(CLE_PLUS_TARD)) === String(id);
  } catch {
    return false;
  }
}

let lecture = null;
let enAttente = false;

/** Promesse : une séance en cours est à rouvrir (lue une seule fois par lancement). */
export function muscuResumeAtLaunch() {
  if (!lecture) {
    lecture = Promise.resolve()
      .then(() => stockageMenus().loadMuscuActive())
      .then(async (a) => {
        const s = cleanSession(a);
        const plusTard = !!s && (await estPourPlusTard(s.id));
        // Fin du repos touchée avant cette lecture : la reprise demandée reste due.
        enAttente =
          enAttente ||
          (!!s &&
            !plusTard &&
            !s.endedAt &&
            s.startedAt > 0 &&
            Date.now() - s.startedAt < RESUME_MAX_MS);
        return enAttente;
      })
      .catch(() => false);
  }
  return lecture;
}

/** Reprise encore à faire (sans la consommer). */
export const hasMuscuResume = () => enAttente;

/** Consomme la reprise : vrai une seule fois. */
export function takeMuscuResume() {
  const v = enAttente;
  enAttente = false;
  return v;
}

/* Fin du repos touchée (services/menuReminders.js) : la séance en cours est rouverte à l'exercice en cours. */
let seanceAffichee = false;

/** Écran de séance monté ou démonté (WorkoutScreen). */
export function marquerSeanceAffichee(oui) {
  seanceAffichee = !!oui;
}
export const seanceEstAffichee = () => seanceAffichee;

/* Écrans Muscu déjà montés (app à chaud) : ils rouvrent la séance tout de suite. */
const ecouteurs = new Set();

/**
 * fn() rend 'ouverte' (séance rouverte), 'attente' (écran pas encore prêt : sa lecture au chargement la
 * rouvrira) ou false (rien à rouvrir). Rend la fonction de désabonnement.
 */
export function onDemandeRepriseMuscu(fn) {
  ecouteurs.add(fn);
  return () => ecouteurs.delete(fn);
}

/**
 * Demande la réouverture de la séance (notification de fin du repos touchée) : déjà à l'écran, rien à faire ;
 * écran Muscu monté (app à chaud), il la rouvre tout de suite ; sinon (lancement à froid, onglet pas encore
 * monté) la reprise est due, consommée par l'écran Muscu à son ouverture (takeMuscuResume).
 */
export function demanderRepriseMuscu() {
  if (seanceAffichee) return false;
  if (ecouteurs.size) {
    const reponses = [];
    for (const fn of [...ecouteurs]) {
      try {
        reponses.push(fn());
      } catch {}
    }
    const ouverte = reponses.includes('ouverte');
    // Due seulement pour un écran qui la lira à son chargement ; jamais laissée en suspens sinon (un montage
    // plus tard ne rouvre pas une séance que personne n'a demandée).
    enAttente = !ouverte && reponses.includes('attente');
    return ouverte || enAttente;
  }
  enAttente = true;
  return true;
}

export function _resetMuscuResumeForTests() {
  lecture = null;
  enAttente = false;
  seanceAffichee = false;
  ecouteurs.clear();
}
