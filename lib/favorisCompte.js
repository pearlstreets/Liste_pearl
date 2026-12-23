// Boutiques et produits favoris sur le compte : réunit les favoris de l'appareil (KEY_FAV_SHOPS,
// KEY_FAV_PRODUCTS) et ceux du compte (clé de synchro « favoris », lib/menus/favoris.js), comme
// lib/listesCompte.js pour les listes nommées. Toute écriture des favoris passe par modifierFavoris :
// relecture, modification et fusion dans une seule file, sinon un favori tout juste reçu du compte
// serait écrasé puis pris pour un retrait.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { KEY_FAV_SHOPS, KEY_FAV_PRODUCTS } from './constants';
import { appliquerFavoris, cleanFavoris, favorisVides, fusionnerFavoris } from './menus/favoris';
// Chargé à la demande : le stockage des menus est lourd et ne sert pas au démarrage.
const stockageMenus = () => require('./menus/storage');

// Dernière fusion de cet appareil (préfixe SG_ITEMS__ : effacée à la déconnexion).
export const KEY_FAVORIS_BASE = 'SG_ITEMS__FAVORIS_SYNC';
const CLES = { boutiques: KEY_FAV_SHOPS, produits: KEY_FAV_PRODUCTS };

let file = Promise.resolve();
const enqueue = (fn) => {
  const r = file.then(fn, fn);
  file = r.then(() => undefined, () => undefined);
  return r;
};

const ecouteurs = new Set();
/** fn() quand les favoris de l'appareil ont été changés par le compte : l'écran les relit. */
export function onFavorisChange(fn) {
  ecouteurs.add(fn);
  return () => { ecouteurs.delete(fn); };
}
const prevenir = () => {
  for (const fn of [...ecouteurs]) {
    try { fn(); } catch {}
  }
};

// Tableau enregistré ; undefined si la clé n'existe pas, null si elle est illisible.
async function lireTableau(cle) {
  const raw = await AsyncStorage.getItem(cle);
  if (raw === null || raw === undefined || raw === '') return undefined;
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

async function lireBase() {
  try {
    const raw = await AsyncStorage.getItem(KEY_FAVORIS_BASE);
    return raw ? cleanFavoris(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

const memes = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Corps d'un passage, à n'appeler que depuis la file. poserBase : la dernière fusion est notée même vide.
async function fusionner(poserBase = false) {
  try {
    const L = {};
    for (const [genre, cle] of Object.entries(CLES)) L[genre] = await lireTableau(cle);
    if (L.boutiques === null || L.produits === null) return { ok: false, changed: false };
    let base = await lireBase();
    // Favoris absents du stockage alors que la dernière fusion en avait : lecture douteuse, aucun retrait déduit.
    if (base && Object.keys(CLES).some((g) => L[g] === undefined && Object.keys(base[g]).length)) base = null;
    const { loadFavoris, updateFavoris, readSyncState } = stockageMenus();
    const compte = cleanFavoris(await loadFavoris());
    const { owner } = await readSyncState();
    const reunir = (valeur) => fusionnerFavoris(L, valeur, base, { marquer: !!owner });
    let R = reunir(compte);
    if (!memes(R, compte)) {
      // Refait sur la valeur au moment d'écrire : les favoris d'un autre téléphone ont pu arriver entre-temps.
      const r = await updateFavoris((actuel) => (R = reunir(actuel)));
      if (!r || r.ok === false) return { ok: false, changed: false };
    }
    let changed = false;
    for (const [genre, cle] of Object.entries(CLES)) {
      const suite = appliquerFavoris(L[genre], R, genre);
      if (suite === L[genre] || (!suite.length && !(L[genre] || []).length)) continue;
      await AsyncStorage.setItem(cle, JSON.stringify(suite));
      changed = true;
    }
    if (poserBase || base || !memes(R, favorisVides()))
      await AsyncStorage.setItem(KEY_FAVORIS_BASE, JSON.stringify(R));
    if (changed) prevenir();
    return { ok: true, changed };
  } catch {
    return { ok: false, changed: false };
  }
}

/** Passage complet. Rend { ok, changed }. Favoris illisibles : rien n'est écrit. Ne lève jamais. */
export const reconcilierFavoris = () => enqueue(() => fusionner());

/**
 * Relit les favoris (KEY_FAV_SHOPS ou KEY_FAV_PRODUCTS), y applique `modifier(tableau)` et les
 * enregistre ; la sauvegarde sur le compte suit. Rend le nouveau tableau.
 */
export function modifierFavoris(cle, modifier) {
  const ecriture = enqueue(async () => {
    // Jamais fusionnés sur cet appareil : l'état d'avant est noté, pour dater ce changement.
    if (!(await AsyncStorage.getItem(KEY_FAVORIS_BASE))) await fusionner(true);
    let lu = await lireTableau(cle);
    if (lu === null) {
      // Favoris illisibles : repris du compte plus bas, sans rien prendre pour un retrait.
      await AsyncStorage.removeItem(KEY_FAVORIS_BASE);
      lu = [];
    }
    const suite = modifier(lu || []);
    await AsyncStorage.setItem(cle, JSON.stringify(suite));
    return suite;
  });
  ecriture.then(reconcilierFavoris, () => {});
  return ecriture;
}

/**
 * Déconnexion ou changement de compte : favoris de l'appareil vidés d'un seul tenant avec les menus
 * (effacerMenus), pour qu'aucune fusion ne les ramène entre les deux.
 */
export function viderFavoris(effacerMenus) {
  return enqueue(async () => {
    try {
      for (const cle of Object.values(CLES)) await AsyncStorage.setItem(cle, '[]');
      await AsyncStorage.removeItem(KEY_FAVORIS_BASE);
    } finally {
      await effacerMenus();
    }
    prevenir();
  });
}
