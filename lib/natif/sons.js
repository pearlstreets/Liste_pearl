// Bruitages de l'app (cuisine, Muscu, liste, panier) : un seul service, calqué sur haptique.js.
// - expo-audio est chargé à l'essai : sur le web, dans les tests ou sur un binaire sans le module, chaque
//   appel est sans effet et ne lève jamais.
// - Lecteurs créés au premier son (ou préchargés par prechargerSons), gardés ensuite : un son part sans attendre.
// - Mode silencieux d'iOS respecté pour tous les retours d'action. Seule l'alarme de fin de minuteur
//   (jouerAlarme) passe outre, le temps de sonner, puis le mode d'avant est rendu (celui d'une séance Muscu
//   en cours si elle est ouverte, voir noterModeSeance).
// - Réglage « Sons » (Profil > Apparence) : activé par défaut, mémorisé sous CLE_SONS. Coupé, il fait taire
//   tous les bruitages, mais pas l'alarme de fin de minuteur. Les voix et la musique de Muscu gardent leurs
//   propres interrupteurs (services/muscuAudio.js).
// - Les sons en boucle sont en WAV (l'AAC ajoute un silence qui ferait sauter la boucle), les autres en m4a.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const CLE_SONS = 'pearl_list_sons';

export const SONS = {
  // cuisine
  remontage: require('../../assets/sounds/cuisine/remontage.m4a'),
  tictac: require('../../assets/sounds/cuisine/tictac.wav'),
  tictac_rapide: require('../../assets/sounds/cuisine/tictac_rapide.wav'),
  compte_321: require('../../assets/sounds/cuisine/compte_321.m4a'),
  timer: require('../../assets/sounds/cuisine/timer.m4a'),
  go: require('../../assets/sounds/cuisine/go.m4a'),
  ok: require('../../assets/sounds/cuisine/ok.m4a'),
  swoosh: require('../../assets/sounds/cuisine/swoosh.m4a'),
  plop: require('../../assets/sounds/cuisine/plop.m4a'),
  undo: require('../../assets/sounds/cuisine/undo.m4a'),
  pause: require('../../assets/sounds/cuisine/pause.m4a'),
  cancel: require('../../assets/sounds/cuisine/cancel.m4a'),
  ready: require('../../assets/sounds/cuisine/ready.m4a'),
  bravo: require('../../assets/sounds/cuisine/bravo.m4a'),
  bulles: require('../../assets/sounds/cuisine/bulles.wav'),
  poele: require('../../assets/sounds/cuisine/poele.wav'),
  // Muscu
  debut_seance: require('../../assets/sounds/muscu/debut_seance.m4a'),
  serie_validee: require('../../assets/sounds/muscu/serie_validee.m4a'),
  serie_derniere: require('../../assets/sounds/muscu/serie_derniere.m4a'),
  debut_repos: require('../../assets/sounds/muscu/debut_repos.m4a'),
  fin_repos: require('../../assets/sounds/muscu/fin_repos.m4a'),
  echauffement_fini: require('../../assets/sounds/muscu/echauffement_fini.m4a'),
  record: require('../../assets/sounds/muscu/record.m4a'),
  fin_seance: require('../../assets/sounds/muscu/fin_seance.m4a'),
  objectif_semaine: require('../../assets/sounds/muscu/objectif_semaine.m4a'),
  medaille: require('../../assets/sounds/muscu/medaille.m4a'),
  programme_pret: require('../../assets/sounds/muscu/programme_pret.m4a'),
  // liste et panier
  coche_article: require('../../assets/sounds/ui/coche_article.m4a'),
  liste_terminee: require('../../assets/sounds/ui/liste_terminee.m4a'),
  commande_passee: require('../../assets/sounds/ui/commande_passee.m4a'),
  repas_mange: require('../../assets/sounds/ui/repas_mange.m4a'),
};

/** Sons joués en boucle (fichiers WAV). */
export const BOUCLES = new Set(['tictac', 'tictac_rapide', 'bulles', 'poele']);

/** Durée de chaque son, en ms (pour glisser une voix juste après, sans chevauchement). */
export const DUREES_MS = {
  remontage: 960,
  compte_321: 2150,
  timer: 2020,
  go: 420,
  ok: 270,
  swoosh: 420,
  plop: 110,
  undo: 200,
  pause: 175,
  cancel: 240,
  ready: 2020,
  bravo: 2020,
  debut_seance: 2020,
  serie_validee: 480,
  serie_derniere: 640,
  debut_repos: 1000,
  fin_repos: 1220,
  echauffement_fini: 620,
  record: 2020,
  fin_seance: 2020,
  objectif_semaine: 1075,
  medaille: 1977,
  programme_pret: 1420,
  coche_article: 120,
  liste_terminee: 2020,
  commande_passee: 2020,
  repas_mange: 520,
};

const MODE_NORMAL = { playsInSilentMode: false, interruptionMode: 'mixWithOthers' };
const MODE_ALARME = { playsInSilentMode: true, interruptionMode: 'mixWithOthers' };

/* ------------------------------------------- réglage ------------------------------------------- */

let actif = true;
let choixFait = 0; // incrémenté par definirSons : une relecture déjà partie ne l'écrase pas
const abonnes = new Set();

/** Réglage courant (true par défaut). */
export const sonsActifs = () => actif;

/** Durée d'un son en ms (pour caler une voix juste après). */
export const dureeSon = (nom) => DUREES_MS[nom] || 1000;

/** Relit le réglage mémorisé (appelé au chargement du module). -> booléen. */
export async function chargerSons() {
  const avant = choixFait;
  let v = null;
  try {
    v = await AsyncStorage.getItem(CLE_SONS);
  } catch {
    v = null;
  }
  if (avant !== choixFait) return actif;
  actif = v !== '0';
  if (!actif) arreterBoucles();
  abonnes.forEach((f) => f(actif));
  return actif;
}

/** Active ou coupe les bruitages et mémorise le choix. */
export async function definirSons(v) {
  choixFait += 1;
  actif = !!v;
  if (!actif) arreterBoucles();
  abonnes.forEach((f) => f(actif));
  try {
    await AsyncStorage.setItem(CLE_SONS, actif ? '1' : '0');
  } catch {
    /* gardé en mémoire pour cette session */
  }
}

/** Abonnement aux changements du réglage. -> fonction de désabonnement. */
export function surSons(f) {
  abonnes.add(f);
  return () => abonnes.delete(f);
}

/* -------------------------------------------- lecteur -------------------------------------------- */

let audioMod; // undefined = pas encore essayé, null = indisponible
let seanceMuscu = false; // séance Muscu ouverte : son mode audio (silencieux ignoré) est à rendre
function audio() {
  if (audioMod !== undefined) return audioMod;
  audioMod = null;
  if (Platform.OS === 'web') return audioMod;
  try {
    const m = require('expo-audio');
    if (m && typeof m.createAudioPlayer === 'function') {
      audioMod = m;
      if (!seanceMuscu) poserMode(MODE_NORMAL);
    }
  } catch {
    audioMod = null;
  }
  return audioMod;
}

function poserMode(mode) {
  const m = audioMod;
  if (!m || typeof m.setAudioModeAsync !== 'function') return Promise.resolve();
  try {
    return Promise.resolve(m.setAudioModeAsync(mode)).catch(() => {});
  } catch {
    return Promise.resolve();
  }
}

/** Vrai quand ce binaire sait jouer les sons. */
export const sonsDisponibles = () => !!audio();

/**
 * Appelé par services/muscuAudio.js quand il pose son mode : pendant une séance, le mode « séance » (sons
 * même en silencieux) est celui à rendre après une alarme.
 */
export function noterModeSeance(on) {
  seanceMuscu = !!on;
}

const lecteurs = {};
function lecteur(nom) {
  const m = audio();
  if (!m || !SONS[nom]) return null;
  try {
    if (!lecteurs[nom]) lecteurs[nom] = m.createAudioPlayer(SONS[nom], { keepAudioSessionActive: true }); // un bruitage fini ne coupe pas la musique
    return lecteurs[nom];
  } catch {
    return null;
  }
}

function lancer(p, volume) {
  try {
    if (typeof volume === 'number') p.volume = volume;
    Promise.resolve(p.seekTo && p.seekTo(0)).catch(() => {});
    p.play();
    return true;
  } catch {
    return false;
  }
}

/** Prépare les lecteurs de ces sons (à l'ouverture d'un écran), pour que le premier parte sans délai. */
export function prechargerSons(noms) {
  if (!actif) return;
  (Array.isArray(noms) ? noms : []).forEach((n) => lecteur(n));
}

/**
 * Joue un bruitage une fois, sans bloquer. Rien si le réglage « Sons » est coupé. -> vrai si lancé.
 * options.volume : 0 à 1.
 */
export function jouerSon(nom, options = {}) {
  if (!actif) return false;
  const p = lecteur(nom);
  return p ? lancer(p, options.volume) : false;
}

let retourMode = null;
/**
 * Alarme de fin de minuteur : sonne même réglage « Sons » coupé et même en mode silencieux (c'est une
 * alarme utile), puis le mode d'avant est rendu. -> vrai si lancée.
 */
export function jouerAlarme(nom = 'timer') {
  const p = lecteur(nom);
  if (!p) return false;
  clearTimeout(retourMode);
  poserMode(MODE_ALARME).then(() => lancer(p));
  retourMode = setTimeout(
    () => {
      retourMode = null;
      if (!seanceMuscu) poserMode(MODE_NORMAL);
    },
    (DUREES_MS[nom] || 2000) + 600
  );
  return true;
}

const boucles = {}; // nom -> minuterie d'arrêt (ou true sans durée)
/**
 * Joue un son en boucle (tic-tac, bulles, poêle). options.dureeMs : arrêt automatique ; options.volume.
 * Rien si le réglage « Sons » est coupé. -> vrai si lancée.
 */
export function demarrerBoucle(nom, options = {}) {
  if (!actif || !BOUCLES.has(nom)) return false;
  const p = lecteur(nom);
  if (!p) return false;
  if (boucles[nom]) {
    // déjà en cours : seule la durée est relancée
    if (boucles[nom] !== true) clearTimeout(boucles[nom]);
  } else {
    try {
      p.loop = true;
    } catch {}
    if (!lancer(p, options.volume)) return false;
  }
  boucles[nom] = options.dureeMs > 0 ? setTimeout(() => arreterBoucle(nom), options.dureeMs) : true;
  return true;
}

/** Arrête une boucle. */
export function arreterBoucle(nom) {
  const b = boucles[nom];
  if (!b) return;
  if (b !== true) clearTimeout(b);
  delete boucles[nom];
  const p = lecteurs[nom];
  if (!p) return;
  try {
    p.pause();
  } catch {}
}

/** Arrête toutes les boucles (écran quitté, app en arrière-plan, réglage coupé). */
export function arreterBoucles() {
  Object.keys(boucles).forEach(arreterBoucle);
}

/** Vrai tant que cette boucle joue. */
export const boucleEnCours = (nom) => !!boucles[nom];

/** Pour les tests. */
export function _resetSonsPourTests() {
  Object.keys(boucles).forEach((k) => {
    if (boucles[k] !== true) clearTimeout(boucles[k]);
    delete boucles[k];
  });
  clearTimeout(retourMode);
  retourMode = null;
  for (const k of Object.keys(lecteurs)) delete lecteurs[k];
  audioMod = undefined;
  seanceMuscu = false;
  actif = true;
  abonnes.clear();
}

chargerSons().catch(() => {});
