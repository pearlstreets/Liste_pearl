// Sons du lecteur de séance Muscu : voix qui compte les répétitions, phrases (début, repos, série et exercice
// suivants, dernière série, fin) et musique de fond en boucle. expo-audio n'existe que dans certains binaires :
// il est chargé à l'essai, comme dans services/cookAlerts.js, et sans lui (ou sur le web) tout reste muet,
// sans jamais lever. Musique et voix se coupent séparément, le choix est gardé sur l'appareil (meta).
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { AUDIO } from '../lib/menus/muscuAnim';
import { loadMeta, setMeta } from '../lib/menus/storage';
import { noterModeSeance } from '../lib/natif/sons';

// Mode audio hors séance, le même que le mode cuisine (services/cookAlerts.js) : respecte le bouton silencieux.
const MODE_NORMAL = { playsInSilentMode: false, interruptionMode: 'mixWithOthers' };
// Pendant une séance : on entend la voix et les repères même en mode silencieux, la musique de l'utilisateur
// continue.
const MODE_SEANCE = { playsInSilentMode: true, interruptionMode: 'mixWithOthers' };
function setMode(mode) {
  // les bruitages (lib/natif/sons.js) rendent ce mode après une alarme de minuteur
  noterModeSeance(mode === MODE_SEANCE);
  const m = lecteur;
  if (!m || typeof m.setAudioModeAsync !== 'function') return;
  try {
    Promise.resolve(m.setAudioModeAsync(mode)).catch(() => {});
  } catch {}
}

// iPhone : sans cette option, la pause ou la fin d'un son peut couper l'audio de toute l'app, juste après que la
// musique est repartie (agrandir ou réduire la séance : plus aucun son).
const OPTIONS_LECTEUR = { keepAudioSessionActive: true };

let lecteur; // undefined = pas encore essayé, null = indisponible
function audioModule() {
  if (lecteur !== undefined) return lecteur;
  lecteur = null;
  if (Platform.OS === 'web') return lecteur;
  try {
    const m = require('expo-audio');
    if (m && typeof m.createAudioPlayer === 'function') {
      lecteur = m;
      setMode(seances > 0 ? MODE_SEANCE : MODE_NORMAL);
    }
  } catch {
    lecteur = null;
  }
  return lecteur;
}

/** Vrai quand ce binaire sait jouer les sons. */
export const muscuAudioAvailable = () => !!audioModule();

const lecteurs = {};
let voixEnCours = null;
let liberation = null; // libération des lecteurs prévue (fermeture du lecteur de séance)
let seances = 0; // écrans de séance ouverts (écran portrait, lecteur plein écran)
let modeSeance = false; // mode « séance » posé, à rendre à la fin
const LIBERATION_MS = 5000;
function libererTout() {
  liberation = null;
  for (const k of Object.keys(lecteurs)) {
    try {
      if (typeof lecteurs[k].remove === 'function') lecteurs[k].remove();
    } catch {}
    delete lecteurs[k];
  }
  voixEnCours = null;
  if (modeSeance && seances === 0) {
    modeSeance = false;
    setMode(MODE_NORMAL);
  }
}
/**
 * Lecteur de séance fermé : les sons sont libérés quelques secondes plus tard (le « bravo » finit avant), et le
 * mode audio d'avant est rendu. Rien n'est libéré tant qu'un écran de séance reste ouvert.
 */
export function releaseSoon() {
  if (seances > 0) return;
  clearTimeout(liberation);
  liberation = setTimeout(libererTout, LIBERATION_MS);
}

/**
 * Début de la séance sonore (écran portrait ou lecteur ouvert) : sons gardés, mode silencieux ignoré.
 * Chaque appel est suivi d'un endSoundSession(), à la fermeture de l'écran.
 */
export function beginSoundSession() {
  seances += 1;
  clearTimeout(liberation);
  liberation = null;
  if (!audioModule()) return;
  if (!modeSeance) {
    modeSeance = true;
    setMode(MODE_SEANCE);
  }
}
/** Fin de la séance sonore : musique coupée ; sons libérés et mode d'avant rendu peu après. */
export function endSoundSession() {
  seances = Math.max(0, seances - 1);
  if (seances > 0) return;
  setMusic(false);
  releaseSoon();
}
/** Lecteur de séance ouvert : la libération prévue est annulée. */
export function keepSounds() {
  clearTimeout(liberation);
  liberation = null;
}

function playerFor(key, source) {
  const m = audioModule();
  if (!m || !source) return null;
  // Un son joué pendant le délai de libération la repousse (il n'est jamais coupé en cours).
  if (liberation) releaseSoon();
  try {
    if (!lecteurs[key]) lecteurs[key] = m.createAudioPlayer(source, OPTIONS_LECTEUR);
    return lecteurs[key];
  } catch {
    return null;
  }
}

function say(key, source) {
  const p = playerFor(key, source);
  if (!p) return;
  try {
    if (voixEnCours && voixEnCours !== p) voixEnCours.pause();
    voixEnCours = p;
    Promise.resolve(p.seekTo(0)).catch(() => {});
    p.play();
  } catch {}
}

/** Annonce le numéro d'une répétition (1 à 20). */
export function sayCount(n) {
  const k = Math.round(n);
  if (AUDIO.count[k]) say(`n${k}`, AUDIO.count[k]);
}

/**
 * Repère rythmique en bip : 'tac' (bip aigu, départ de l'aller), 'tic' (bip grave, départ du retour) ou 'fin'
 * (triple bip, fin de la dernière répétition).
 */
export function playBeat(kind) {
  const src = AUDIO.beat && AUDIO.beat[kind];
  const p = playerFor(`b_${kind}`, src);
  if (!p) return;
  try {
    p.volume = 1;
    Promise.resolve(p.seekTo(0)).catch(() => {});
    p.play();
  } catch {}
}

/** Phrase : c_est_parti, repos, serie_suivante, exercice_suivant, derniere, encore_trois, bravo. */
export function sayPhrase(name) {
  if (AUDIO.phrase[name]) say(`p_${name}`, AUDIO.phrase[name]);
}

/** Musique de fond en boucle. */
export function setMusic(on) {
  const p = on ? playerFor('music', AUDIO.music) : lecteurs.music;
  if (!p) return;
  try {
    if (on) {
      p.loop = true;
      p.volume = 0.35;
      p.play();
    } else p.pause();
  } catch {}
}

/** Coupe tout (fermeture du lecteur). */
export function stopAll() {
  setMusic(false);
  try {
    if (voixEnCours) voixEnCours.pause();
  } catch {}
  voixEnCours = null;
}

/** Réglages gardés sur l'appareil : { music, voice }, tous deux allumés par défaut. */
export async function loadSoundPrefs() {
  try {
    const m = (await loadMeta()) || {};
    return { music: m.muscuMusic !== false, voice: m.muscuVoice !== false };
  } catch {
    return { music: true, voice: true };
  }
}
export async function saveSoundPrefs({ music, voice }) {
  try {
    await setMeta({ muscuMusic: !!music, muscuVoice: !!voice });
  } catch {}
}

// Un seul état Musique / Voix pour toute la séance (lecteur plein écran, écran portrait, feuille Musique) :
// lu une fois sur l'appareil, partagé en mémoire, chaque changement est écrit dans meta, dans l'ordre.
let prefsPartagees = null; // { music, voice } une fois lus
let lecturePrefs = null;
let ecriturePrefs = Promise.resolve();
const abonnesPrefs = new Set();
const prevenir = () => abonnesPrefs.forEach((f) => f(prefsPartagees));

/** Réglages partagés : lus sur l'appareil au premier appel, puis gardés en mémoire. */
export function readSoundPrefs() {
  if (prefsPartagees) return Promise.resolve(prefsPartagees);
  if (!lecturePrefs)
    lecturePrefs = loadSoundPrefs().then((p) => {
      // Un choix fait pendant la lecture l'emporte sur la valeur lue.
      if (!prefsPartagees) prefsPartagees = p;
      prevenir();
      return prefsPartagees;
    });
  return lecturePrefs;
}

/** Allume ou coupe « music » ou « voice », pour tous les écrans, et le garde sur l'appareil. */
export function toggleSoundPref(k) {
  const base = prefsPartagees || { music: true, voice: true };
  prefsPartagees = { ...base, [k]: !base[k] };
  const p = prefsPartagees;
  ecriturePrefs = ecriturePrefs.then(() => saveSoundPrefs(p));
  prevenir();
  return ecriturePrefs;
}

/** Hook : { music, voice, ready } partagés, et toggle(k). */
export function useSoundPrefs() {
  const [p, setP] = useState(prefsPartagees);
  useEffect(() => {
    abonnesPrefs.add(setP);
    readSoundPrefs().then(setP);
    return () => abonnesPrefs.delete(setP);
  }, []);
  return {
    music: p ? p.music : true,
    voice: p ? p.voice : true,
    ready: !!p,
    toggle: toggleSoundPref,
  };
}

/** Tests : oublie l'état partagé. */
export function resetSoundPrefsForTests() {
  clearTimeout(liberation);
  libererTout();
  lecteur = undefined;
  seances = 0;
  modeSeance = false;
  prefsPartagees = null;
  lecturePrefs = null;
  ecriturePrefs = Promise.resolve();
}
