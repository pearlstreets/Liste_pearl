// Demande d'avis sur le store (fenêtre du système, expo-store-review). Module natif chargé dans un try/catch :
// sur un ancien binaire, rien ne se passe. Règle : lib/menus/avisStoreRegle.js.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doitDemanderAvis } from '../lib/menus/avisStoreRegle';
import { loadHistory, loadMuscuLog, loadPlan } from '../lib/menus/storage';

export const CLE_AVIS = 'MENUS_AVIS_STORE';

function moduleAvis() {
  try {
    const m = require('expo-store-review');
    return m && typeof m.requestReview === 'function' && typeof m.isAvailableAsync === 'function' ? m : null;
  } catch {
    return null;
  }
}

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

export function _reinitialiser() {
  lancementNote = false;
}

/** Semaines de menus composées (historique + semaine en cours) et séances de muscu terminées. */
async function usage() {
  let semaines = 0;
  let seances = 0;
  try {
    const h = await loadHistory();
    semaines = Array.isArray(h) ? h.length : 0;
    const p = await loadPlan();
    if (p && Array.isArray(p.meals) && p.meals.some((m) => m && m.recipeId)) semaines += 1;
  } catch {
    /* 0 */
  }
  try {
    const l = await loadMuscuLog();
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
    const m = moduleAvis();
    if (!m) return false;
    const e = await lireEtat();
    const u = semaines === undefined || seances === undefined ? await usage() : { semaines, seances };
    if (!doitDemanderAvis({ ...e, ...u, now })) return false;
    if (!(await m.isAvailableAsync())) return false;
    // Écrit d'abord : même si la fenêtre échoue, on ne redemande pas avant 120 jours.
    await ecrireEtat({ ...e, dernier: now });
    await m.requestReview();
    return true;
  } catch {
    return false;
  }
}
