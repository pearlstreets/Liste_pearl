// Série de jours : journal des articles cochés (seule donnée ajoutée, 90 jours) et lecture du résumé affiché
// par Ma Liste. Cuisine et sport sont déduits du suivi et du journal des séances, jamais recopiés.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { appliquerCoches, dateLocale, resumer } from './serieJours';
import { ecouterSuivi, lireSuivi, suiviEnMemoire } from './menus/suivi';
import { loadMuscuLog, onMenusLocalWrite } from './menus/storage';
import { onMenusRemoteChange } from '../services/menusRemoteRegistre';

// Préfixe SG_ITEMS__ : suit le compte (lib/changementCompte.js) et s'efface à la déconnexion.
export const CLE_SERIE_COURSES = 'SG_ITEMS__SERIE_COURSES';

let attente = [];
let file = Promise.resolve();

async function lireJournal() {
  const brut = await AsyncStorage.getItem(CLE_SERIE_COURSES);
  try {
    return brut ? JSON.parse(brut) : null;
  } catch {
    return null; // journal illisible : il repart de zéro, les listes ne sont pas concernées
  }
}

/**
 * Articles cochés (n positif) ou décochés (n négatif) : [{ n, quand }], `quand` = heure de la coche (ms), le jour
 * même par défaut. Les gestes rapprochés s'écrivent ensemble. Ne lève jamais.
 */
export function noterCoches(changements) {
  for (const c of Array.isArray(changements) ? changements : []) {
    const date = c && dateLocale(Number(c.quand) > 0 ? Number(c.quand) : Date.now());
    if (date && c.n) attente.push({ date, n: c.n });
  }
  file = file.then(async () => {
    if (!attente.length) return;
    const lot = attente;
    attente = [];
    try {
      const suite = appliquerCoches(await lireJournal(), lot);
      await AsyncStorage.setItem(CLE_SERIE_COURSES, JSON.stringify(suite));
    } catch {
      // stockage indisponible : ces coches ne comptent pas dans la série, la liste les garde
    }
  });
  return file;
}

// Suivi et séances gardés en mémoire, relus seulement après un changement.
let gardes = null;
let version = 0;
let abonne = false;
function abonner() {
  if (abonne) return;
  abonne = true;
  onMenusLocalWrite(oublierSerie);
  onMenusRemoteChange(oublierSerie);
  ecouterSuivi((suivi) => { if (gardes) gardes = { ...gardes, suivi }; });
}

/** Autre compte, déconnexion ou données changées : tout est relu à la prochaine demande. */
export function oublierSerie() {
  gardes = null;
  version += 1;
}

async function lireDonnees() {
  abonner();
  if (gardes) return gardes;
  const v = version;
  let suivi = null;
  try { suivi = await lireSuivi(); } catch { /* sans la cuisine */ }
  let seances = [];
  try { seances = await loadMuscuLog(); } catch { /* sans le sport */ }
  // Repas noté pendant la lecture des séances : la copie en mémoire est la plus récente.
  const lu = { suivi: suiviEnMemoire() || suivi, seances };
  if (v === version) gardes = lu;
  return lu;
}

/** { date, serie, jours, bilan } (lib/serieJours.js), ou null si rien n'a pu être lu. Ne lève jamais. */
export async function lireSerie() {
  try {
    await file;
    const journal = await lireJournal();
    return resumer({ ...(await lireDonnees()), journal });
  } catch {
    return null;
  }
}
