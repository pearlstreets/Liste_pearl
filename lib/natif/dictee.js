// Adaptateur expo-speech-recognition (dictée) : sans effet si le module natif est absent du binaire.
import { chargerNatif } from './charger';
import { langueComplete } from '../langueVoix';

let mod;
let ecoutes = [];
const module_ = () => {
  if (mod === undefined) {
    const m = chargerNatif('ExpoSpeechRecognition', () => require('expo-speech-recognition'));
    mod = (m && m.ExpoSpeechRecognitionModule) || null;
  }
  return mod;
};

/** Dictée possible sur ce téléphone (module présent et service de reconnaissance disponible). */
export function dicteeDisponible() {
  const x = module_();
  if (!x || typeof x.start !== 'function') return false;
  try {
    return typeof x.isRecognitionAvailable === 'function' ? !!x.isRecognitionAvailable() : true;
  } catch {
    return false;
  }
}

const texteDe = (e) => {
  const r = e && Array.isArray(e.results) ? e.results[0] : null;
  return r && typeof r.transcript === 'string' ? r.transcript : '';
};

/**
 * Lance une dictée : { lang, onPartiel(texte), onFinal(texte), onFin(), onErreur(code) }.
 * -> 'ok' | 'refus' | 'indisponible'. arreterDictee() termine l'écoute (le texte final arrive ensuite).
 */
export async function demarrerDictee({ lang, onPartiel, onFinal, onFin, onErreur } = {}) {
  const x = module_();
  if (!x || !dicteeDisponible()) return 'indisponible';
  try {
    const p =
      typeof x.requestPermissionsAsync === 'function'
        ? await x.requestPermissionsAsync()
        : { granted: true };
    if (!p || !p.granted) return 'refus';
  } catch {
    return 'indisponible';
  }
  arreterEcoutes();
  const appeler = (fn, ...a) => {
    try {
      if (typeof fn === 'function') fn(...a);
    } catch {}
  };
  try {
    ecoutes = [
      x.addListener('result', (e) => {
        const t = texteDe(e);
        if (!t) return;
        appeler(e && e.isFinal ? onFinal : onPartiel, t);
      }),
      x.addListener('error', (e) => appeler(onErreur, (e && e.error) || 'erreur')),
      x.addListener('end', () => {
        arreterEcoutes();
        appeler(onFin);
      }),
    ];
    x.start({
      lang: langueComplete(lang),
      interimResults: true,
      continuous: false,
      addsPunctuation: false,
    });
    return 'ok';
  } catch {
    arreterEcoutes();
    return 'indisponible';
  }
}

function arreterEcoutes() {
  for (const s of ecoutes) {
    try {
      s.remove();
    } catch {}
  }
  ecoutes = [];
}

/** Termine l'écoute en cours (sans effet s'il n'y en a pas). */
export function arreterDictee() {
  const x = module_();
  try {
    if (x && typeof x.stop === 'function') x.stop();
  } catch {}
}

/** Abandonne l'écoute sans texte final (écran quitté). */
export function annulerDictee() {
  const x = module_();
  arreterEcoutes();
  try {
    if (x && typeof x.abort === 'function') x.abort();
  } catch {}
}
