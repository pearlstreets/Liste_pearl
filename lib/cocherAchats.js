// Après un paiement réussi : coche les articles achetés dans la liste d'où ils viennent (provenance gardée sur
// la ligne du panier), jamais un article de même nom dans une autre liste. Liste reçue : opération mise dans
// la file d'envois (lib/fileEnvois.js), rejouée au retour du réseau. Mes listes : sur l'appareil, puis le compte.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { cochesAFaire, nomDeListe } from './provenanceAchat';
import { loadListItems, listItemsKey, persistActiveItems, KEY_ACTIVE_LIST, DEFAULT_LIST_ID } from './listStore';
import { reconcilierListes, KEY_LISTS } from './listesCompte';
import { mettreOpsEnAttente, marquerSynchroMaListe, rejouerFile } from './fileEnvois';
import { editSharedList } from '../services/sharedLists';

/** Articles de ces noms cochés (le même tableau si aucun ne l'est de plus). Pure. */
export function cocherNoms(items, noms, maintenant = Date.now()) {
  const cibles = new Set(noms.map(nomDeListe));
  let change = false;
  const suite = items.map((it) => {
    if (!it || it.crossed || !cibles.has(nomDeListe(it.name || it.title))) return it;
    change = true;
    return { ...it, crossed: true, selected: false, crossedAt: maintenant };
  });
  return change ? suite : items;
}

async function existe(listId) {
  if (listId === DEFAULT_LIST_ID) return true;
  const lu = JSON.parse((await AsyncStorage.getItem(KEY_LISTS)) || '[]');
  return Array.isArray(lu) && lu.some((l) => l && String(l.id) === listId);
}

/**
 * Une de mes listes réécrite par `transformer(items)` (même tableau : rien à écrire), sur l'appareil puis le compte.
 * -> { avant, suite }, ou false si rien n'a été écrit.
 */
export async function modifierMaListe(listId, transformer) {
  // Liste supprimée depuis : elle ne revient pas.
  if (!(await existe(listId))) return false;
  const active = (await AsyncStorage.getItem(KEY_ACTIVE_LIST)) || DEFAULT_LIST_ID;
  const cur = await loadListItems(listId, active);
  if (!cur.ok) return false;
  const suite = transformer(cur.items);
  if (suite === cur.items) return false;
  if (listId === active) await persistActiveItems(listId, suite);
  else await AsyncStorage.setItem(listItemsKey(listId), JSON.stringify(suite));
  if (listId === DEFAULT_LIST_ID) await marquerSynchroMaListe(true);
  // Série de jours : ces articles cochés (ou remis à acheter) comptent comme ceux changés à la main.
  try {
    const changes = suite.map((it, i) => (it === cur.items[i] ? null : it.crossed ? { n: 1 } : { n: -1, quand: cur.items[i].crossedAt })).filter(Boolean);
    require('./serieJoursStockage').noterCoches([{ n: changes.filter((c) => c.n > 0).length }, ...changes.filter((c) => c.n < 0)]);
  } catch { /* la coche est déjà enregistrée */ }
  return { avant: cur.items, suite };
}

/** Écrans et compte prévenus des listes réécrites. */
export function annoncerListes(touchees) {
  if (!touchees.length) return;
  DeviceEventEmitter.emit('LISTS_UPDATED');
  if (touchees.some((id) => id !== DEFAULT_LIST_ID)) reconcilierListes();
}

/** `articles` : lignes du panier réellement payées. Ne lève jamais : le paiement est déjà fait. */
export async function cocherAchats(articles) {
  try {
    const { recues, miennes } = cochesAFaire(articles);
    for (const { ownerId, noms } of recues) {
      await mettreOpsEnAttente(ownerId, noms.map((name) => ({ op: 'toggle', name, crossed: true })));
    }
    const touchees = [];
    for (const m of miennes) {
      try { if (await modifierMaListe(m.listId, (items) => cocherNoms(items, m.noms))) touchees.push(m.listId); } catch { /* liste illisible : rien n'est écrit */ }
    }
    annoncerListes(touchees);
    if (recues.length) await rejouerFile({ envoyerOps: editSharedList });
  } catch { /* la file garde ce qui n'est pas parti */ }
}
