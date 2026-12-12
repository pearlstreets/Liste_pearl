// Adaptateur expo-speech (lecture à voix haute) : sans effet si le module natif est absent du binaire.
import { chargerNatif } from './charger';
import { langueComplete } from '../langueVoix';

let mod;
const charger = () => {
  if (mod === undefined) mod = chargerNatif('ExpoSpeech', () => require('expo-speech'));
  return mod;
};

export const voixDisponible = () => {
  const m = charger();
  return !!(m && typeof m.speak === 'function');
};

/** Lit le texte dans la langue de l'app (la lecture en cours s'arrête d'abord). -> true si lancée. */
export function lireAVoixHaute(texte, lang) {
  const m = charger();
  const t = typeof texte === 'string' ? texte.replace(/\s+/g, ' ').trim() : '';
  if (!m || typeof m.speak !== 'function' || !t) return false;
  try {
    if (typeof m.stop === 'function') m.stop();
    const max = Number(m.maxSpeechInputLength) > 0 ? Number(m.maxSpeechInputLength) : 4000;
    m.speak(t.slice(0, max), { language: langueComplete(lang), rate: 0.95 });
    return true;
  } catch {
    return false;
  }
}

/** Arrête la lecture en cours. */
export function arreterVoix() {
  const m = charger();
  try {
    if (m && typeof m.stop === 'function') m.stop();
  } catch {}
}
