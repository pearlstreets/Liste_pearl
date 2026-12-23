// Demande d'avis sur le store (fenêtre du système, expo-store-review via lib/natif/avis.js). Module natif
// chargé dans un try/catch : sur un ancien binaire, rien ne se passe. Règles : lib/menus/avisStoreRegle.js.
// Deux occasions, un seul délai de 120 jours : l'usage installé (demanderAvisSiOpportun) et les moments
// forts (demanderAvisApresMoment : commande livrée, 7 jours de série réussie). Jamais pendant un paiement.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doitDemanderAvis, doitDemanderAvisMoment } from '../lib/menus/avisStoreRegle';
import { avisDisponible, avisPossible, demanderAvisSysteme } from '../lib/natif/avis';
// Chargé à la demande : le stockage des menus est lourd et ne sert pas au démarrage.
const stockageMenus = () => require('../lib/menus/storage');

/** Une fête Muscu a eu lieu ce jour-là : la demande d'avis attend un autre jour. */
async function feteCeJour(now) {
  try {
    const { lireJourFete } = require('./muscuFetes');
    const { dateKey } = require('../lib/menus/muscuTraining');
    return (await lireJourFete()) === dateKey(now);
  } catch {
    return false;
  }
}

export const CLE_AVIS = 'MENUS_AVIS_STORE';
/** Jour de la dernière fête (courses, eau, journée, palier) : usage installé et série attendent un autre jour. */
export const CLE_FETE = 'MENUS_AVIS_FETE';

async function lireEtat() {
  try {
    const raw = await AsyncStorage.getItem(CLE_AVIS);
    const v = raw ? JSON.parse(raw) : {};
    return {
      lancements: Number.isFinite(v.lancements) && v.lancements > 0 ? Math.floor(v.lancements) : 0,
      dernier: Number.isFinite(v.dernier) && v.dernier > 0 ? v.dernier : 0,
    };
  } catch {
    return { lancements: 0, dernier: 0 };
  }
}

const ecrireEtat = (etat) => AsyncStorage.setItem(CLE_AVIS, JSON.stringify(etat)).catch(() => {});

let lancementNote = false;
/** Compte ce lancement de l'app (une fois par processus). */
export async function noterLancement() {
  if (lancementNote) return;
  lancementNote = true;
  const e = await lireEtat();
  await ecrireEtat({ ...e, lancements: e.lancements + 1 });
}

// Paiements en cours (carte du panier, pourboire) : aucune fenêtre d'avis ne s'ouvre par-dessus.
const paiements = new Set();
/** Signale le début (actif = true) ou la fin (false) d'un paiement, par source ('panier', 'pourboire'). */
export function signalerPaiement(source, actif) {
  if (actif) paiements.add(String(source));
  else paiements.delete(String(source));
}
export const paiementActif = () => paiements.size > 0;

const jourDe = (now) => new Date(now).toDateString();
let jourFete = null;
/** Note une fête affichée maintenant : pas de demande d'avis juste après (demanderAvisSiOpportun, série). */
export function noterFete(now = Date.now()) {
  jourFete = jourDe(now);
  AsyncStorage.setItem(CLE_FETE, jourFete).catch(() => {});
}
async function feteDuJour(now) {
  const jour = jourDe(now);
  if (jourFete === jour) return true;
  try {
    return (await AsyncStorage.getItem(CLE_FETE)) === jour;
  } catch {
    return false;
  }
}

export function _reinitialiser() {
  lancementNote = false;
  jourFete = null;
  paiements.clear();
}

/** Semaines de menus composées (historique + semaine en cours) et séances de muscu terminées. */
async function usage() {
  let semaines = 0;
  let seances = 0;
  try {
    const h = await stockageMenus().loadHistory();
    semaines = Array.isArray(h) ? h.length : 0;
    const p = await stockageMenus().loadPlan();
    if (p && Array.isArray(p.meals) && p.meals.some((m) => m && m.recipeId)) semaines += 1;
  } catch {
    /* 0 */
  }
  try {
    const l = await stockageMenus().loadMuscuLog();
    seances = (Array.isArray(l) ? l : []).filter(
      (x) => x && Number(x.endedAt) > Number(x.startedAt)
    ).length;
  } catch {
    /* 0 */
  }
  return { semaines, seances };
}

/** Propose la fenêtre d'avis si la règle le permet. -> true quand elle a été demandée. Jamais d'exception. */
export async function demanderAvisSiOpportun({ now = Date.now(), semaines, seances } = {}) {
  try {
    if (!avisDisponible() || paiementActif()) return false;
    const e = await lireEtat();
    const u = semaines === undefined || seances === undefined ? await usage() : { semaines, seances };
    if (!doitDemanderAvis({ ...e, ...u, now })) return false;
    if ((await feteCeJour(now)) || (await feteDuJour(now))) return false;
    return await ouvrirFenetre(e, now);
  } catch {
    return false;
  }
}

/**
 * Moment fort : moment = 'commandeLivree' (commande livrée) ou 'serie' (avec serie = jours réussis de suite).
 * -> true quand la fenêtre a été demandée. Jamais d'exception.
 */
export async function demanderAvisApresMoment({ moment, serie = 0, now = Date.now() } = {}) {
  try {
    if (!avisDisponible() || paiementActif()) return false;
    const e = await lireEtat();
    if (!doitDemanderAvisMoment({ ...e, moment, serie, paiementEnCours: paiementActif(), now })) return false;
    // Série : jamais le jour d'une fête (grand palier, belle journée, médaille), un autre jour suffit.
    if (moment === 'serie' && ((await feteCeJour(now)) || (await feteDuJour(now)))) return false;
    return await ouvrirFenetre(e, now);
  } catch {
    return false;
  }
}

async function ouvrirFenetre(e, now) {
  if (!(await avisPossible())) return false;
  if (paiementActif()) return false; // paiement commencé pendant la vérification
  // Écrit d'abord : même si la fenêtre échoue, on ne redemande pas avant 120 jours.
  await ecrireEtat({ ...e, dernier: now });
  return demanderAvisSysteme();
}
