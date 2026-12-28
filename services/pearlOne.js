// Abonnement Pearl One (le même que sur Pearl Streets, côté serveur UserApp/pearl_one.py).
// Statut lu sur /users/pearl-one/status/ : { data: { is_member, formule, avantages, ... } }.
// Formules proposées lues sur /users/pearl-one/plans/ (champ `formules`). Tout est réglé côté serveur.
// Gratuit : 1 personne suivie, barre « Demander » sans IA. Membre : personnes et IA selon la formule
// (ancien serveur sans formules : 2 personnes, IA).
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { apiGet, getTokens } from './api';

const CLE_CACHE = 'PL_PEARL_ONE_STATUT';
const DUREE_CACHE_MS = 6 * 3600 * 1000;
export const PEARL_ONE_CHANGE = 'PL_PEARL_ONE_CHANGE';

// Personnes suivies selon la formule : valeurs de repli quand le serveur ne les donne pas
// (le serveur reste la référence, réglée dans le back-office).
// `pearlOne` : membre d'un serveur sans formules (ancien contrat), 2 personnes.
export const LIMITE_PERSONNES = { gratuit: 1, pearlOne: 2, essentiel: 2, plus: 4, ultime: 6 };
// Page d'abonnement (paiement sur le site, connecté au même compte).
export const URL_ABONNEMENT = 'https://pearlstreets.com/pearl-one';
/** Page d'abonnement avec la formule choisie. */
export const urlFormule = (code) =>
  code ? `${URL_ABONNEMENT}?formule=${encodeURIComponent(String(code))}` : URL_ABONNEMENT;

const DROITS_GRATUIT = Object.freeze({
  membre: false,
  formule: null,
  personnes: LIMITE_PERSONNES.gratuit,
  iaAutorisee: false,
  sante: false,
});

const entierPositif = (v) => (Number.isInteger(v) && v > 0 ? v : null);

/**
 * Droits utiles à l'app depuis la réponse de /users/pearl-one/status/ (data).
 * { membre, formule, personnes, iaAutorisee, sante }. Ne lève jamais.
 * Ancien serveur (sans `avantages`) : un membre suit 2 personnes et a l'IA.
 */
export function droitsDepuisStatut(data) {
  try {
    const d = data && typeof data === 'object' ? data : {};
    const av = d.avantages && typeof d.avantages === 'object' ? d.avantages : null;
    const membre = !!d.is_member;
    if (!membre) {
      const p = av ? entierPositif(av.personnes) : null;
      return { ...DROITS_GRATUIT, personnes: p || LIMITE_PERSONNES.gratuit };
    }
    const formule = typeof d.formule === 'string' && d.formule ? d.formule : null;
    const personnes =
      (av && entierPositif(av.personnes)) ||
      (formule && LIMITE_PERSONNES[formule]) ||
      LIMITE_PERSONNES.pearlOne;
    const iaAutorisee = av && 'ia_budget_eur' in av ? Number(av.ia_budget_eur) > 0 : true;
    return { membre: true, formule, personnes, iaAutorisee, sante: !!(av && av.sante) };
  } catch {
    return { ...DROITS_GRATUIT };
  }
}

let memoire = null; // { membre: bool, droits, lu: ms }
let session = 0; // change quand le statut est oublié : une lecture lancée avant n'écrit plus rien

async function lireCache() {
  if (memoire) return memoire;
  try {
    const brut = await AsyncStorage.getItem(CLE_CACHE);
    const v = brut ? JSON.parse(brut) : null;
    if (v && typeof v.membre === 'boolean' && typeof v.lu === 'number') {
      // Cache d'une ancienne version (sans droits) : membre seul, repli de l'ancien contrat.
      const droits =
        v.droits && typeof v.droits === 'object'
          ? v.droits
          : droitsDepuisStatut({ is_member: v.membre });
      memoire = { membre: v.membre, droits, lu: v.lu };
    }
  } catch {
    // cache illisible : on relira le serveur
  }
  return memoire;
}

async function ecrireCache(droits) {
  memoire = { membre: !!droits.membre, droits, lu: Date.now() };
  try {
    await AsyncStorage.setItem(CLE_CACHE, JSON.stringify(memoire));
  } catch {
    // sans cache, le statut sera relu au prochain lancement
  }
  DeviceEventEmitter.emit(PEARL_ONE_CHANGE, memoire.membre, droits);
}

/** Droits du compte connecté (cache 6 h). Ne lève jamais : hors ligne, derniers droits connus, sinon gratuit. */
export async function lireDroitsPearlOne({ forcer = false } = {}) {
  const sess = session;
  const cache = await lireCache();
  if (!forcer && cache && Date.now() - cache.lu < DUREE_CACHE_MS) return cache.droits;
  try {
    const { access } = (await getTokens()) || {};
    if (!access) {
      if (sess === session) await ecrireCache({ ...DROITS_GRATUIT });
      return { ...DROITS_GRATUIT };
    }
    const res = await apiGet('/users/pearl-one/status/');
    // Réponse d'erreur du serveur : ce n'est pas « gratuit », les derniers droits connus restent.
    if (!res || !res.data || typeof res.data.is_member !== 'boolean') throw new Error('statut');
    const droits = droitsDepuisStatut(res.data);
    if (sess !== session) return { ...DROITS_GRATUIT };
    await ecrireCache(droits);
    return droits;
  } catch {
    return cache && sess === session ? cache.droits : { ...DROITS_GRATUIT };
  }
}

/**
 * true si le compte connecté est membre Pearl One. Ne lève jamais : hors ligne ou sans compte,
 * renvoie le dernier statut connu (false par défaut).
 */
export async function estPearlOne({ forcer = false } = {}) {
  const d = await lireDroitsPearlOne({ forcer });
  return !!d.membre;
}

/** Oublie le statut (déconnexion). */
export async function oublierPearlOne() {
  session++;
  memoire = null;
  try {
    await AsyncStorage.removeItem(CLE_CACHE);
  } catch {
    // rien à faire
  }
  DeviceEventEmitter.emit(PEARL_ONE_CHANGE, false, { ...DROITS_GRATUIT });
}

/** Hook : { membre, pret }. */
export function usePearlOne() {
  const [etat, setEtat] = useState({ membre: memoire ? memoire.membre : false, pret: !!memoire });
  useEffect(() => {
    let vivant = true;
    estPearlOne().then((membre) => vivant && setEtat({ membre, pret: true }));
    const sub = DeviceEventEmitter.addListener(PEARL_ONE_CHANGE, (membre) => {
      if (vivant) setEtat({ membre: !!membre, pret: true });
    });
    return () => {
      vivant = false;
      sub.remove();
    };
  }, []);
  return etat;
}

/**
 * Hook : { pret, membre, formule, personnes, iaAutorisee, sante }.
 * Avant la lecture du serveur, `pret` est faux et les droits sont ceux du dernier statut connu.
 */
export function useDroitsPearlOne() {
  const [etat, setEtat] = useState(() => ({
    droits: memoire ? memoire.droits : DROITS_GRATUIT,
    pret: !!memoire,
  }));
  useEffect(() => {
    let vivant = true;
    lireDroitsPearlOne().then((droits) => vivant && setEtat({ droits, pret: true }));
    const sub = DeviceEventEmitter.addListener(PEARL_ONE_CHANGE, (_membre, droits) => {
      if (vivant && droits) setEtat({ droits, pret: true });
    });
    return () => {
      vivant = false;
      sub.remove();
    };
  }, []);
  return { ...etat.droits, pret: etat.pret };
}

/* ----------------------------------------- formules proposées ----------------------------------------- */

const DUREE_FORMULES_MS = 10 * 60 * 1000;
let formulesMem = null; // { liste, lu }

const nombreOuNull = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Une formule du serveur, nettoyée. null si inutilisable. */
export function nettoyerFormule(f) {
  if (!f || typeof f !== 'object' || typeof f.code !== 'string' || !f.code) return null;
  const prix = nombreOuNull(f.prix_cents);
  if (prix === null || prix <= 0) return null;
  const base = nombreOuNull(f.prix_base_cents);
  return {
    code: f.code,
    nom: typeof f.nom === 'string' && f.nom ? f.nom : f.code,
    ordre: nombreOuNull(f.ordre) ?? 0,
    prix,
    prixBase: base !== null && base > 0 ? base : prix,
    lancementActif: !!f.lancement_actif,
    lancementJusquAu: typeof f.lancement_jusqu_au === 'string' ? f.lancement_jusqu_au : null,
    garantieMois: entierPositif(f.garantie_mois),
    avantages: f.avantages && typeof f.avantages === 'object' ? f.avantages : {},
  };
}

/** Formules actives triées (plans/ renvoie `formules` à côté de `data`). [] si le serveur n'en sert pas. */
export function formulesDepuisPlans(res) {
  const brut = res && Array.isArray(res.formules) ? res.formules : [];
  return brut
    .map(nettoyerFormule)
    .filter(Boolean)
    .sort((a, b) => a.ordre - b.ordre);
}

/** Formules à proposer (cache 10 min). Ne lève jamais : [] si le serveur est injoignable ou ancien. */
export async function chargerFormules({ forcer = false } = {}) {
  if (!forcer && formulesMem && Date.now() - formulesMem.lu < DUREE_FORMULES_MS) {
    return formulesMem.liste;
  }
  try {
    const res = await apiGet('/users/pearl-one/plans/');
    const liste = formulesDepuisPlans(res);
    if (liste.length) formulesMem = { liste, lu: Date.now() };
    return liste;
  } catch {
    return formulesMem ? formulesMem.liste : [];
  }
}

/** Événement qui ouvre le pop-up des formules (monté une fois dans l'onglet Menus). */
export const OUVRIR_POPUP_FORMULES = 'PL_OUVRIR_POPUP_FORMULES';
/** raison : 'personnes' | 'ia' | 'photo' | 'sante' (ou rien). Ne lève jamais. */
export function ouvrirPopupFormules(raison) {
  try {
    DeviceEventEmitter.emit(OUVRIR_POPUP_FORMULES, { raison: raison || null });
  } catch {
    // rien à faire : le bouton reste disponible
  }
}

/** Réservé aux tests. */
export const _reinitialiserPearlOne = () => {
  memoire = null;
  formulesMem = null;
};
