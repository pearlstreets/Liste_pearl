// Sons du lecteur de séance Muscu : voix qui compte les répétitions, phrases (début, repos, série et exercice
// suivants, dernière série, fin) et musique de fond en boucle. expo-audio n'existe que dans certains binaires :
// il est chargé à l'essai, comme dans services/cookAlerts.js, et sans lui (ou sur le web) tout reste muet,
// sans jamais lever. Musique et voix se coupent séparément, le choix est gardé sur l'appareil (meta).
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { AUDIO } from '../lib/menus/muscuAnim';
import { loadMeta, setMeta } from '../lib/menus/storage';

let lecteur; // undefined = pas encore essayé, null = indisponible
function audioModule() {
  if (lecteur !== undefined) return lecteur;
  lecteur = null;
  if (Platform.OS === 'web') return lecteur;
  try {
    const m = require('expo-audio');
    if (m && typeof m.createAudioPlayer === 'function') {
      lecteur = m;
      if (typeof m.setAudioModeAsync === 'function')
        Promise.resolve(
          m.setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' })
        ).catch(() => {});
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
}
/** Lecteur de séance fermé : les sons sont libérés quelques secondes plus tard (le « bravo » finit avant). */
export function releaseSoon() {
  clearTimeout(liberation);
  liberation = setTimeout(libererTout, LIBERATION_MS);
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
    if (!lecteurs[key]) lecteurs[key] = m.createAudioPlayer(source);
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
  prefsPartagees = null;
  lecturePrefs = null;
  ecriturePrefs = Promise.resolve();
}
