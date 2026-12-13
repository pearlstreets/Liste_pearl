// Petits états des écrans « goûts », gardés sur l'appareil : duel du jour, invitations à noter déjà vues,
// dates « à consommer avant » des produits du frigo, bandeau anti-gaspi fermé, rappel de la veille.
// Lecture tolérante (ancienne forme, valeur abîmée = valeur par défaut), écriture protégée : jamais d'erreur.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { nettoyerEtatDuel, nettoyerVuesNote, nettoyerPeremptions } from './logique';

export const CLES = {
  duel: 'menus.gouts.duel.v1',
  vuesNote: 'menus.gouts.vuesNote.v1',
  peremptions: 'menus.gouts.peremptions.v1',
  antiGaspi: 'menus.gouts.antiGaspi.v1',
};

async function lire(cle) {
  try {
    const raw = await AsyncStorage.getItem(cle);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
async function ecrire(cle, v) {
  try {
    await AsyncStorage.setItem(cle, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
}

// Écritures d'une même clé en file : deux changements rapprochés ne s'écrasent pas.
const files = {};
function enFile(cle, fn) {
  const prev = files[cle] || Promise.resolve();
  const next = prev.then(fn, fn);
  files[cle] = next.catch(() => {});
  return next;
}

export const lireEtatDuel = async () => nettoyerEtatDuel(await lire(CLES.duel));
export const ecrireEtatDuel = (e) => enFile(CLES.duel, () => ecrire(CLES.duel, nettoyerEtatDuel(e)));

export const lireVuesNote = async () => nettoyerVuesNote(await lire(CLES.vuesNote));
/** Invitation vue pour cette recette (notée ou écartée) ; `note` facultative. */
export const marquerNoteVue = (id, note) =>
  enFile(CLES.vuesNote, async () => {
    if (!id) return false;
    const cur = nettoyerVuesNote(await lire(CLES.vuesNote));
    const x = { at: Date.now() };
    if (note) x.note = note;
    else if (cur[id] && cur[id].note) x.note = cur[id].note;
    delete cur[id];
    cur[id] = x;
    return ecrire(CLES.vuesNote, cur);
  });

export const lirePeremptions = async () => nettoyerPeremptions(await lire(CLES.peremptions));
/** Date « à consommer avant » d'un produit ('AAAA-MM-JJ'), null = retirée. Rend les dates à jour. */
export const definirPeremption = (key, date) =>
  enFile(CLES.peremptions, async () => {
    const cur = nettoyerPeremptions(await lire(CLES.peremptions));
    if (!key) return cur;
    if (date) cur[key] = date;
    else delete cur[key];
    const propre = nettoyerPeremptions(cur);
    await ecrire(CLES.peremptions, propre);
    return propre;
  });

/** Réglages anti-gaspi : { rappel (défaut oui), fermeJour ('AAAA-MM-JJ' du bandeau fermé) }. */
export async function lireAntiGaspi() {
  const v = await lire(CLES.antiGaspi);
  const o = v && typeof v === 'object' ? v : {};
  return {
    rappel: o.rappel !== false,
    fermeJour: typeof o.fermeJour === 'string' ? o.fermeJour : null,
  };
}
export const changerAntiGaspi = (patch) =>
  enFile(CLES.antiGaspi, async () => {
    const cur = await lireAntiGaspi();
    const next = { ...cur, ...(patch && typeof patch === 'object' ? patch : {}) };
    await ecrire(CLES.antiGaspi, next);
    return next;
  });
