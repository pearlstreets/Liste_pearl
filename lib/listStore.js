// Stockage des listes de l'application (clés de App.js).
// SG_ITEMS reste le MIROIR de la liste active (lu par l'ajout au panier). Chaque liste, y compris
// « default », a désormais sa clé canonique : SG_ITEMS__<id>. Avant, « default » n'avait que
// SG_ITEMS, écrasé au passage vers une autre liste (perte de données).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fusionnerSynchro } from './fusionListe';

export const KEY_ITEMS = 'SG_ITEMS';
export const KEY_ACTIVE_LIST = 'SG_ACTIVE_LIST';
export const DEFAULT_LIST_ID = 'default';
export const listItemsKey = (id) => `SG_ITEMS__${id || DEFAULT_LIST_ID}`;
const estArticle = (it) => !!it && typeof it === 'object' && !Array.isArray(it);

// « Ma liste » telle qu'envoyée au serveur à la dernière synchro réussie : base de la fusion
// article par article entre deux appareils. Préfixe SG_ITEMS__ : effacée à la déconnexion.
export const KEY_SYNC_BASE = `${listItemsKey(DEFAULT_LIST_ID)}_SYNC`;

/** Dernière synchro de « Ma liste » (null : jamais synchronisée sur ce compte, ou illisible). */
export async function loadSyncBase() {
  try {
    const raw = await AsyncStorage.getItem(KEY_SYNC_BASE);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter(estArticle) : null;
  } catch {
    return null;
  }
}

// `lue` (facultatif) : base que l'on vient de lire (loadSyncBase) ; identique, rien n'est réécrit.
export async function saveSyncBase(items, lue) {
  try {
    const texte = JSON.stringify(Array.isArray(items) ? items : []);
    if (Array.isArray(lue) && JSON.stringify(lue) === texte) return;
    await AsyncStorage.setItem(KEY_SYNC_BASE, texte);
  } catch {}
}

export async function clearSyncBase() {
  try {
    await AsyncStorage.removeItem(KEY_SYNC_BASE);
  } catch {}
}

/**
 * Lit les articles canoniques d'une liste. Migration prudente : si la clé canonique de « default »
 * n'existe pas encore et que « default » est la liste active, SG_ITEMS (stockage historique) est
 * repris tel quel et copié dans la clé canonique. Jamais d'écrasement d'une clé existante.
 * -> { ok, items } (ok=false : contenu illisible, rien n'est écrit)
 */
export async function loadListItems(id, activeId) {
  const listId = id || DEFAULT_LIST_ID;
  const key = listItemsKey(listId);
  let raw = await AsyncStorage.getItem(key);
  if ((raw === null || raw === undefined) && listId === DEFAULT_LIST_ID) {
    const act = activeId || DEFAULT_LIST_ID;
    if (act === DEFAULT_LIST_ID) {
      const legacy = await AsyncStorage.getItem(KEY_ITEMS);
      if (legacy !== null && legacy !== undefined) {
        try {
          if (!Array.isArray(JSON.parse(legacy))) return { ok: false, items: [] };
          await AsyncStorage.setItem(key, legacy);
          raw = legacy;
        } catch {
          return { ok: false, items: [] };
        }
      }
    }
  }
  if (raw === null || raw === undefined || raw === '') return { ok: true, items: [] };
  try {
    const v = JSON.parse(raw);
    // Éléments non objets (null, nombre, tableau) écartés : le rendu lit it.id, it.name.
    return Array.isArray(v) ? { ok: true, items: v.filter(estArticle) } : { ok: false, items: [] };
  } catch {
    return { ok: false, items: [] };
  }
}

/**
 * Écrit les articles de la liste active : clé canonique ET miroir SG_ITEMS (jamais une autre liste).
 * Les deux clés partent en une seule écriture (multiSet) : un arrêt de l'app ne les laisse pas
 * divergentes. Une erreur d'écriture (disque plein) est remontée à l'appelant.
 */
export async function persistActiveItems(activeId, items) {
  const payload = JSON.stringify(Array.isArray(items) ? items : []);
  if (typeof AsyncStorage.multiSet === 'function') {
    await AsyncStorage.multiSet([[listItemsKey(activeId), payload], [KEY_ITEMS, payload]]);
    return;
  }
  await AsyncStorage.setItem(listItemsKey(activeId), payload);
  await AsyncStorage.setItem(KEY_ITEMS, payload);
}

/**
 * Résultat d'une synchro de « Ma liste » (`fusion`, partie de `depart`) écrit dans sa copie sur
 * l'appareil quand une autre liste est à l'écran : sans cela, la synchro suivante prendrait les
 * ajouts d'un proche pour des suppressions. Le miroir SG_ITEMS (liste à l'écran) n'est pas touché.
 * false : copie absente ou illisible, rien n'est écrit (la base de synchro ne doit pas avancer).
 */
export async function fusionnerMaListeHorsEcran(depart, fusion) {
  const cle = listItemsKey(DEFAULT_LIST_ID);
  let copie = null;
  try {
    copie = JSON.parse((await AsyncStorage.getItem(cle)) || 'null');
  } catch {}
  if (!Array.isArray(copie)) return false;
  const texte = JSON.stringify(fusionnerSynchro(copie.filter(estArticle), fusion, depart));
  if (texte !== JSON.stringify(copie)) await AsyncStorage.setItem(cle, texte);
  return true;
}

/**
 * Écriture différée de la liste active (anti-rebond) : une rafale de modifications ne donne
 * qu'une écriture, `delai` ms après la dernière. `vider()` écrit tout de suite ce qui attend
 * (app en arrière-plan, écran quitté, bascule de liste) ; `annuler(id)` oublie l'écriture en
 * attente (de la liste `id`, ou de toute liste sans id) sans l'écrire (liste supprimée).
 * Une écriture en attente pour une AUTRE liste est écrite avant de planifier la suivante.
 * `surErreur(erreur, id)` (facultatif) : appelé quand l'écriture échoue (rien n'est perdu en
 * mémoire, mais le stockage n'est pas à jour) ; l'erreur n'est jamais relancée.
 */
export function creerPersistanceDifferee(delai = 300, ecrire = persistActiveItems, surErreur = null) {
  let minuteur = null;
  let attente = null;
  const arreter = () => {
    if (minuteur) clearTimeout(minuteur);
    minuteur = null;
  };
  const vider = () => {
    arreter();
    if (!attente) return Promise.resolve();
    const { id, items } = attente;
    attente = null;
    return Promise.resolve()
      .then(() => ecrire(id, items))
      .catch((e) => {
        if (typeof surErreur === 'function') {
          try { surErreur(e, id); } catch {}
        }
      });
  };
  const planifier = (id, items) => {
    if (attente && attente.id !== id) vider();
    attente = { id, items };
    arreter();
    minuteur = setTimeout(vider, delai);
  };
  const annuler = (id) => {
    if (!attente || (id !== undefined && attente.id !== id)) return;
    attente = null;
    arreter();
  };
  const enAttente = () => (attente ? attente.id : null);
  return { planifier, vider, annuler, enAttente };
}

// Historique des noms d'articles saisis (suggestions de Ma Liste). Préfixe SG_ITEMS__ :
// effacé à la déconnexion, comme les listes.
export const KEY_HISTORIQUE = 'SG_ITEMS__HISTORIQUE';

export async function loadHistorique() {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(KEY_HISTORIQUE)) || '[]');
    return Array.isArray(v) ? v.filter((n) => typeof n === 'string' && n.trim()) : [];
  } catch {
    return [];
  }
}

export async function saveHistorique(noms) {
  try {
    await AsyncStorage.setItem(KEY_HISTORIQUE, JSON.stringify(Array.isArray(noms) ? noms : []));
  } catch {}
}
