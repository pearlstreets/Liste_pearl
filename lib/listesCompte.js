// Listes nommées de Ma Liste sur le compte : passage unique qui réunit les listes de l'appareil
// (SG_LISTS, SG_ITEMS__<id>) et celles du compte (clé de synchro « listes », lib/menus/listes.js),
// écrit le résultat des deux côtés et garde « la dernière fusion » de l'appareil pour reconnaître
// ce qui a été supprimé ici. Rien n'est jamais supprimé sur un doute : registre ou liste illisible,
// aucune écriture.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { KEY_ITEMS, KEY_ACTIVE_LIST, DEFAULT_LIST_ID, listItemsKey, loadListItems } from './listStore';
import { cleanListes, fusionnerListes, idListeValide } from './menus/listes';
// Chargé à la demande : le stockage des menus est lourd et ne sert pas au démarrage.
const stockageMenus = () => require('./menus/storage');

export const KEY_LISTS = 'SG_LISTS';
// Dernière fusion de cet appareil (préfixe SG_ITEMS__ : effacée à la déconnexion, comme les listes).
export const KEY_LISTES_BASE = 'SG_ITEMS__LISTES_SYNC';

const estObjet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const partagee = (l) => l.shared === true || l.readOnly === true || l.share_id != null || l.shareId != null;

let file = Promise.resolve();
const enqueue = (fn) => {
  const r = file.then(fn, fn);
  file = r.then(() => undefined, () => undefined);
  return r;
};

async function lireBase() {
  try {
    const raw = await AsyncStorage.getItem(KEY_LISTES_BASE);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return estObjet(v) ? cleanListes(v) : null;
  } catch {
    return null;
  }
}

/** Listes nommées de l'appareil : { ok, registre (tableau brut), snapshot }. ok=false : rien n'est écrit. */
export async function lireListesLocales() {
  let raw;
  try {
    raw = await AsyncStorage.getItem(KEY_LISTS);
  } catch {
    return { ok: false };
  }
  let registre = null;
  if (raw !== null && raw !== undefined && raw !== '') {
    try {
      registre = JSON.parse(raw);
    } catch {
      return { ok: false };
    }
    if (!Array.isArray(registre)) return { ok: false };
  }
  const actif = (await AsyncStorage.getItem(KEY_ACTIVE_LIST)) || DEFAULT_LIST_ID;
  const listes = {};
  for (const l of registre || []) {
    if (!estObjet(l) || partagee(l) || !idListeValide(String(l.id))) continue;
    const id = String(l.id);
    const r = await loadListItems(id, actif);
    if (!r.ok) return { ok: false };
    listes[id] = { name: typeof l.name === 'string' ? l.name : '', items: r.items };
  }
  return { ok: true, registre, actif, snapshot: cleanListes({ v: 1, listes, supprimees: {} }) };
}

// Écrit le résultat sur l'appareil. Rend vrai si quelque chose a changé.
async function appliquerLocalement(local, R) {
  let change = false;
  const registre = Array.isArray(local.registre) ? local.registre : [{ id: DEFAULT_LIST_ID, name: '' }];
  const reg = [];
  for (const l of registre) {
    const id = estObjet(l) && l.id != null ? String(l.id) : null;
    if (id && !partagee(l) && idListeValide(id) && R.supprimees[id] && !R.listes[id]) {
      await AsyncStorage.removeItem(listItemsKey(id));
      change = true;
      continue;
    }
    if (id && R.listes[id] && !partagee(l) && R.listes[id].name && R.listes[id].name !== l.name) {
      reg.push({ ...l, name: R.listes[id].name });
      change = true;
    } else reg.push(l);
  }
  for (const [id, l] of Object.entries(R.listes)) {
    if (reg.some((x) => estObjet(x) && String(x.id) === id)) continue;
    reg.push({ id, name: l.name });
    change = true;
  }
  let actif = local.actif;
  const actifSupprime = actif !== DEFAULT_LIST_ID && !reg.some((x) => estObjet(x) && String(x.id) === actif);
  if (actifSupprime) actif = DEFAULT_LIST_ID;
  for (const [id, l] of Object.entries(R.listes)) {
    const payload = JSON.stringify(l.items);
    const avant = await AsyncStorage.getItem(listItemsKey(id));
    if (avant !== payload) {
      await AsyncStorage.setItem(listItemsKey(id), payload);
      change = true;
      if (id === actif) await AsyncStorage.setItem(KEY_ITEMS, payload);
    }
  }
  if (change) await AsyncStorage.setItem(KEY_LISTS, JSON.stringify(reg));
  if (actifSupprime) {
    await AsyncStorage.setItem(KEY_ACTIVE_LIST, DEFAULT_LIST_ID);
    const d = await loadListItems(DEFAULT_LIST_ID, DEFAULT_LIST_ID);
    if (d.ok) await AsyncStorage.setItem(KEY_ITEMS, JSON.stringify(d.items));
    change = true;
  }
  return change;
}

/**
 * « Annuler » après la suppression d'une liste : elle revient sous un NOUVEL id. L'ancien peut déjà être
 * marqué supprimé (ici ou sur le compte) : la fusion suivante la retirerait de nouveau.
 * Rend { id, registre }. Lève si l'écriture échoue.
 */
export function restaurerListe({ entree, articles, position, registre }) {
  return enqueue(async () => {
    const id = 'l_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await AsyncStorage.setItem(listItemsKey(id), JSON.stringify(articles));
    const brut = JSON.parse((await AsyncStorage.getItem(KEY_LISTS)) || 'null');
    const remis = [...(Array.isArray(brut) ? brut : registre)];
    remis.splice(Math.min(Math.max(position, 0), remis.length), 0, { ...entree, id });
    await AsyncStorage.setItem(KEY_LISTS, JSON.stringify(remis));
    // Ce que les Menus avaient déjà envoyé vers cette liste suit le nouvel id (jamais renvoyé en double).
    try {
      const prefixe = `${entree.id}@`;
      await stockageMenus().updateEnvois((all) => {
        const suite = { ...all };
        for (const [k, v] of Object.entries(all || {}))
          if (k.startsWith(prefixe)) suite[`${id}@${k.slice(prefixe.length)}`] = v;
        return suite;
      });
    } catch {}
    return { id, registre: remis };
  });
}

/**
 * Passage complet. Rend { ok, changed } : `changed` vrai quand les listes de l'appareil ont été
 * modifiées par le compte (l'écran doit les relire). Ne lève jamais.
 */
export function reconcilierListes() {
  return enqueue(async () => {
    try {
      // Liste modifiée pendant la lecture du compte : refait sur la version à jour, jamais écrit par-dessus.
      for (let essai = 0; essai < 3; essai += 1) {
        const r = await passageListes();
        if (r) return r;
      }
      return { ok: false, changed: false };
    } catch {
      return { ok: false, changed: false };
    }
  });
}

const empreinte = (l) => JSON.stringify([l.registre, l.actif, l.snapshot.listes]);

// Un passage ; null si les listes de l'appareil ont changé entre la lecture et l'écriture (rien n'est écrit).
async function passageListes() {
  const local = await lireListesLocales();
  if (!local.ok) return { ok: false, changed: false };
  const base = await lireBase();
  // Registre absent alors que la dernière fusion avait des listes : lecture douteuse, rien n'est fait.
  if (local.registre === null && base && Object.keys(base.listes).length > 0) return { ok: false, changed: false };
  const compte = cleanListes(await stockageMenus().loadListes());
  const R = fusionnerListes(local.snapshot, compte, base);
  const relu = await lireListesLocales();
  if (!relu.ok || empreinte(relu) !== empreinte(local)) return null;
  const touche = await appliquerLocalement(local, R);
  if (JSON.stringify(R) !== JSON.stringify(compte)) {
    const r = await stockageMenus().updateListes(() => R);
    if (r && r.ok === false) return { ok: false, changed: touche };
  }
  await AsyncStorage.setItem(KEY_LISTES_BASE, JSON.stringify(R));
  return { ok: true, changed: touche };
}
