// Apparence de Pearl List (demande du user le 12/12/2026) : fond clair par
// défaut, sombre au choix (Profil > Apparence : Automatique, Clair, Sombre).
// Le mode est lu de façon synchrone avant tout écran. Changer de mode est
// instantané, sans recharger l'app : les jetons de couleur (MARCHE, THEME, T, A...)
// sont mis à jour sur place, les feuilles de style créées par creerStyles() se
// recalculent à la lecture suivante, puis Racine redessine l'arbre (même onglet).
import { Appearance, StyleSheet } from 'react-native';

export const CLE_APPARENCE = 'pearl_list_apparence';
export const PREFERENCES_APPARENCE = ['auto', 'clair', 'sombre'];
const PAR_DEFAUT = 'clair';

let SecureStore = null;
try {
  SecureStore = require('expo-secure-store');
} catch {
  SecureStore = null;
}

function lirePreference() {
  try {
    const v = SecureStore && typeof SecureStore.getItem === 'function' ? SecureStore.getItem(CLE_APPARENCE) : null;
    return PREFERENCES_APPARENCE.includes(v) ? v : PAR_DEFAUT;
  } catch {
    return PAR_DEFAUT;
  }
}

function modeSysteme() {
  try {
    return Appearance && Appearance.getColorScheme && Appearance.getColorScheme() === 'dark' ? 'sombre' : 'clair';
  } catch {
    return 'clair';
  }
}

/** Choix enregistré : 'auto', 'clair' ou 'sombre'. */
export let PREFERENCE_APPARENCE = lirePreference();
/** Mode appliqué en ce moment : 'clair' ou 'sombre'. */
export let MODE = PREFERENCE_APPARENCE === 'auto' ? modeSysteme() : PREFERENCE_APPARENCE;
/** Vrai en mode sombre (liaison vivante : relire SOMBRE au moment du rendu, jamais le copier au chargement). */
export let SOMBRE = MODE === 'sombre';

/** Choisit sur un couple de valeurs (clair, sombre) selon le mode courant (à appeler au rendu ou dans creerStyles). */
export const selonMode = (clair, sombre) => (SOMBRE ? sombre : clair);

// Mises à jour des jetons (appelées dans l'ordre d'inscription, avant de redessiner)
// et abonnés de l'interface (Racine).
const majJetons = [];
const abonnes = new Set();
let version = 0;

/** Inscrit une mise à jour des jetons de couleur, appelée à chaque changement de mode. */
export function surChangementTheme(maj) {
  majJetons.push(maj);
}

/** Numéro du thème courant (augmente à chaque changement de mode). */
export function versionTheme() {
  return version;
}

/** Abonne l'interface aux changements de mode ; renvoie la fonction de désabonnement. */
export function abonnerTheme(fn) {
  abonnes.add(fn);
  return () => abonnes.delete(fn);
}

function appliquerMode(prochain) {
  if (prochain === MODE) return false;
  MODE = prochain;
  SOMBRE = prochain === 'sombre';
  for (const maj of majJetons) {
    try { maj(SOMBRE); } catch {}
  }
  version += 1;
  abonnes.forEach((fn) => { try { fn(version); } catch {} });
  return true;
}

/**
 * Feuille de style qui suit le thème : `creerStyles(() => ({ ... }))` remplace
 * `StyleSheet.create({ ... })`. La fabrique est rappelée à la première lecture
 * après un changement de mode (lit MARCHE, THEME, selonMode... à jour).
 */
export function creerStyles(fabrique) {
  let pour = -1;
  let feuille = null;
  const courante = () => {
    if (pour !== version) {
      feuille = StyleSheet.create(fabrique());
      pour = version;
    }
    return feuille;
  };
  return new Proxy({}, {
    get: (_, cle) => courante()[cle],
    has: (_, cle) => cle in courante(),
    ownKeys: () => Reflect.ownKeys(courante()),
    getOwnPropertyDescriptor: (_, cle) => {
      const d = Object.getOwnPropertyDescriptor(courante(), cle);
      return d ? { ...d, configurable: true } : undefined;
    },
  });
}

// Saisies ouvertes : changer de mode redessine tout l'arbre et perdrait le brouillon, le changement attend.
let retenues = 0;
/** Retient le mode automatique ; renvoie la fonction qui le libère (et l'applique s'il a changé). */
export function retenirTheme() {
  retenues += 1;
  let libre = false;
  return () => {
    if (libre) return;
    libre = true;
    retenues -= 1;
    if (!retenues && PREFERENCE_APPARENCE === 'auto') appliquerMode(modeSysteme());
  };
}

// Mode Automatique : suit le téléphone en direct.
try {
  Appearance.addChangeListener(({ colorScheme }) => {
    if (PREFERENCE_APPARENCE === 'auto' && !retenues) appliquerMode(colorScheme === 'dark' ? 'sombre' : 'clair');
  });
} catch {}

/**
 * Applique tout de suite la préférence (sans recharger l'app), puis l'enregistre.
 * Renvoie false si elle est inconnue ou identique. Ne lève jamais.
 */
export async function changerApparence(pref) {
  if (!PREFERENCES_APPARENCE.includes(pref) || pref === PREFERENCE_APPARENCE) return false;
  PREFERENCE_APPARENCE = pref;
  appliquerMode(pref === 'auto' ? modeSysteme() : pref);
  try {
    if (SecureStore && typeof SecureStore.setItemAsync === 'function') await SecureStore.setItemAsync(CLE_APPARENCE, pref);
  } catch {}
  return true;
}
