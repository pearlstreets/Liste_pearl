// Pont vers les listes existantes de l'application (clés de App.js : SG_LISTS,
// SG_ACTIVE_LIST, SG_ITEMS, SG_ITEMS__<id>). Jamais d'écriture sur une liste
// partagée avec moi, jamais d'écrasement d'une liste illisible.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { estObjet, arr } from './util';
import { champsCorrespondance } from '../nomArticle';
import { toListItems, planFingerprint } from './shopping';
import { hasApplied, markApplied, loadSent, loadSentSemaines, loadEnvois, updateEnvois } from './storage';
import {
  PANIER,
  cleEnvoi,
  entreeDe,
  unitesDe,
  reduire,
  articleDe,
  dejaEnListe,
  dejaAchete,
  resteAPrendre,
  noterEnvoi,
  seuleDe,
  ancienDe,
  solderSeule,
  racinesDe,
  retraits,
} from './envois';
import { encoreAuPanier, noterAuPanier } from './panierMenus';

import {
  KEY_ITEMS,
  KEY_ACTIVE_LIST,
  DEFAULT_LIST_ID,
  listItemsKey,
  loadListItems,
} from '../listStore';

export { KEY_ITEMS, KEY_ACTIVE_LIST, DEFAULT_LIST_ID, listItemsKey };
export const KEY_LISTS = 'SG_LISTS';

let chain = Promise.resolve();
const enqueue = (fn) => {
  const r = chain.then(fn, fn);
  chain = r.then(
    () => undefined,
    () => undefined
  );
  return r;
};

async function readJson(key) {
  const raw = await AsyncStorage.getItem(key);
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false, value: null };
  }
}

const isShared = (l) =>
  !!l && (l.shared === true || l.readOnly === true || l.share_id != null || l.shareId != null);

/** Mes listes (jamais les listes partagées) : [{ id, name }], avec l'id de la liste active. */
export async function readMyLists() {
  try {
    const r = await readJson(KEY_LISTS);
    let lists =
      r.ok && Array.isArray(r.value)
        ? r.value.filter((l) => estObjet(l) && l.id != null && !isShared(l))
        : [];
    if (lists.length === 0) lists = [{ id: DEFAULT_LIST_ID, name: '' }];
    let active = (await AsyncStorage.getItem(KEY_ACTIVE_LIST)) || DEFAULT_LIST_ID;
    if (!lists.some((l) => String(l.id) === String(active))) active = DEFAULT_LIST_ID;
    // La liste « par défaut » figure au registre comme les autres : elle reste proposée quand une autre est active.
    return {
      lists: lists.map((l) => ({ id: String(l.id), name: l.name || '' })),
      activeId: String(active),
    };
  } catch {
    return { lists: [{ id: DEFAULT_LIST_ID, name: '' }], activeId: DEFAULT_LIST_ID };
  }
}

/**
 * addToList(listId, lignes, { nameOf, fingerprint, force, idGen })
 * listId : id d'une de MES listes (null/undefined = liste active).
 * nameOf(ligne) -> nom localisé de l'ingrédient.
 * -> { status, added, merged, listId, fingerprint }
 * status : 'ok' | 'already' (même plan déjà ajouté, rien n'est fait) | 'refused_shared' |
 *          'unknown_list' | 'corrupt' (liste illisible, intacte) | 'empty' | 'error'
 */
export function addToList(listId, lignes, opts = {}) {
  return enqueue(async () => {
    const o = estObjet(opts) ? opts : {};
    const lines = arr(lignes).filter((l) => estObjet(l) && l.key);
    const fingerprint = o.fingerprint || planFingerprint(lines);
    const res = (status, extra) => ({
      status,
      added: 0,
      merged: 0,
      listId: listId == null ? null : String(listId),
      fingerprint,
      ...extra,
    });
    if (lines.length === 0) return res('empty');
    try {
      const rawLists = await readJson(KEY_LISTS);
      const reg =
        rawLists.ok && Array.isArray(rawLists.value)
          ? rawLists.value.filter((l) => estObjet(l) && l.id != null)
          : [];
      const activeId = (await AsyncStorage.getItem(KEY_ACTIVE_LIST)) || DEFAULT_LIST_ID;
      const id = listId === null || listId === undefined ? String(activeId) : String(listId);
      const entry = reg.find((l) => String(l.id) === id);
      if (isShared(entry)) return res('refused_shared', { listId: id });
      if (!entry && id !== DEFAULT_LIST_ID) return res('unknown_list', { listId: id });
      const isActive =
        id === String(activeId) ||
        (id === DEFAULT_LIST_ID && !reg.some((l) => String(l.id) === String(activeId)));
      const key = listItemsKey(id);
      const cur = await loadListItems(id, activeId);
      if (!cur.ok) return res('corrupt', { listId: id });
      const existing = cur.items;
      // Déjà envoyé : refusé seulement si ses articles sont encore à acheter dans la liste
      // (une recette effacée de la liste, ou déjà achetée, peut être rajoutée).
      if (!o.force && (await hasApplied(id, fingerprint)) && stillPending(existing, lines, o.nameOf))
        return res('already', { listId: id });
      const merged = toListItems(lines, o.nameOf, existing, {
        fingerprint,
        force: true,
        idGen: o.idGen,
        matchOf: o.matchOf,
        suivi: o.suivi,
      });
      const payload = JSON.stringify(merged.items);
      await AsyncStorage.setItem(key, payload);
      if (isActive && key !== KEY_ITEMS) await AsyncStorage.setItem(KEY_ITEMS, payload); // miroir lu par ListScreen
      await markApplied(id, fingerprint);
      return res('ok', { listId: id, added: merged.added, merged: merged.merged });
    } catch {
      return res('error');
    }
  });
}

function stillPending(items, lines, nameOf) {
  const keys = new Set();
  const names = new Set();
  for (const b of items) {
    if (!estObjet(b) || b.crossed) continue;
    if (b.menusKey) keys.add(b.menusKey);
    names.add(String(b.name || '').trim().toLowerCase());
  }
  return lines.some((l) => {
    if (keys.has(l.key)) return true;
    try {
      const nm = String((typeof nameOf === 'function' ? nameOf(l) : '') || l.key).trim().toLowerCase();
      return names.has(nm);
    } catch {
      return false;
    }
  });
}

// Envois, retraits et achats notés l'un après l'autre : le registre et la liste changent ensemble.
let suite = Promise.resolve();
const aLaSuite = (fn) => {
  const r = suite.then(fn, fn);
  suite = r.then(
    () => undefined,
    () => undefined
  );
  return r;
};

const nomDe = (nameOf, l) => {
  try {
    return String((typeof nameOf === 'function' ? nameOf(l) : '') || l.key);
  } catch {
    return String(l.key);
  }
};

// État d'une liste pour une semaine : registre, articles, achats payés et articles encore au panier.
// `besoins(garder)` (facultatif) : besoinsDuPlan (envois.js), repas passés déjà achetés compris.
async function etatSemaine(listId, week, besoins) {
  const id = listId == null ? DEFAULT_LIST_ID : String(listId);
  const auPanier = await encoreAuPanier(week);
  const activeId = (await AsyncStorage.getItem(KEY_ACTIVE_LIST)) || DEFAULT_LIST_ID;
  const [envois, ancien, cur] = await Promise.all([
    loadEnvois(),
    loadSent(id, week),
    loadListItems(id, activeId),
  ]);
  const entree = entreeDe(envois, id, week, ancien);
  const achats = entreeDe(envois, PANIER, week);
  let b = null;
  try {
    if (typeof besoins === 'function') b = besoins({ ...achats.plats.l, ...entree.plats.l });
  } catch {
    b = null;
  }
  return { id, week, entree, achats, auPanier, items: cur.ok ? cur.items : [], lu: cur.ok, besoins: b };
}

const besoinDe = (e, l) => (e.besoins && e.besoins.complet ? e.besoins.voulu[l.key] || unitesDe(l) : undefined);
const prevuDe = (prevu, l) => {
  if (!prevu) return undefined;
  const p = prevu.find((x) => x.key === l.key);
  return p ? unitesDe(p) : 0;
};

// Quantité déjà prise pour l'envoi à la liste (dans la liste, achetée, payée ou au panier).
const prisListe = (e, l, nameOf) => dejaEnListe(e.entree, l, articleDe(e.items, l, nomDe(nameOf, l)), e.week);
const prisPanier = (e, l) =>
  Math.max(0, (e.achats.p[l.key] || 0) - (e.achats.y[l.key] || 0)) + (e.auPanier[l.key] || 0);

function lignesEnAttente(e, lignes, nameOf, prevu) {
  return arr(lignes)
    .filter((l) => estObjet(l) && l.key)
    .map((l) => {
      const deja = prisListe(e, l, nameOf);
      // Une part de paquet déjà au panier : la liste compte des paquets entiers.
      const ajout = Math.ceil(resteAPrendre(l, deja + prisPanier(e, l), besoinDe(e, l), prevuDe(prevu, l)));
      return { l, deja, ajout };
    });
}

/**
 * Lignes à envoyer : quantités voulues moins ce qui est déjà parti et compte encore (dans la liste, acheté, payé ou
 * au panier). Un article supprimé de la liste sans avoir été acheté peut être renvoyé.
 */
export async function pendingLines(listId, lignes, nameOf, week, besoins) {
  const e = await etatSemaine(listId, week, besoins);
  // Liste illisible : seul le registre compte.
  return lignesEnAttente(e, lignes, nameOf)
    .filter((x) => x.ajout > 0)
    .map((x) => reduire(x.l, x.ajout));
}

/**
 * Cuisine en lot liée à la semaine : lignes du lot moins la part des repas liés (`liees`) déjà partie.
 * Ce qui est parti pour les autres plats de la semaine ne couvre pas le lot.
 */
export async function pendingBatchLines(listId, lignes, liees, nameOf, week) {
  const reste = await pendingLines(listId, liees, nameOf, week);
  const attente = new Map(reste.map((l) => [l.key, unitesDe(l)]));
  const parti = new Map(arr(liees).map((l) => [l.key, unitesDe(l) - (attente.get(l.key) || 0)]));
  return arr(lignes).flatMap((l) => {
    const n = unitesDe(l) - Math.max(0, parti.get(l.key) || 0);
    return n > 0 ? [reduire(l, n)] : [];
  });
}

async function envoyerSuivi(e, attente, o) {
  const parts = attente.filter((x) => x.ajout > 0);
  const deja = Object.fromEntries(parts.map((x) => [x.l.key, x.deja]));
  const r = await addToList(e.id, parts.map((x) => reduire(x.l, x.ajout)), {
    nameOf: o.nameOf,
    matchOf: o.matchOf,
    fingerprint: o.fingerprint,
    force: o.force,
    suivi: { week: o.week, deja },
  });
  if (r.status === 'ok') {
    const racines = racinesDe(attente.map((x) => x.l), o.made);
    const k = cleEnvoi(e.id, o.week);
    const ancien = await loadSent(e.id, o.week);
    await updateEnvois((all) => ({
      ...all,
      [k]: noterEnvoi(entreeDe(all, e.id, o.week, ancien), {
        parts,
        plats: o.plats || null,
        racines,
        maintenant: Date.now(),
      }),
    }));
  }
  return { ...r, listId: e.id };
}

/**
 * Courses de la semaine vers une liste : seulement la différence, notée au registre.
 * o : { nameOf, matchOf, fingerprint, week, besoins, made } ; -> résultat d'addToList, plus `delta`.
 */
export const envoyerSemaine = (listId, lignes, o) => aLaSuite(() => envoyerSemaineMaintenant(listId, lignes, o));

async function envoyerSemaineMaintenant(listId, lignes, o) {
  const e = await etatSemaine(listId, o.week, o.besoins);
  const attente = lignesEnAttente(e, lignes, o.nameOf);
  const n = attente.filter((x) => x.ajout > 0).length;
  if (!n) return { status: 'already', added: 0, merged: 0, listId: e.id };
  const plats = e.besoins && e.besoins.complet ? e.besoins.plats : null;
  const r = await envoyerSuivi(e, attente, { ...o, force: true, plats });
  return { ...r, delta: n < attente.length };
}

/**
 * Une recette seule vers une liste. `prevu` : lignes que le menu prévoit pour elle (null = pas au menu).
 * Au menu : même calcul que la semaine, portions en plus comprises. Hors du menu : ajoutée en entier, et retenue
 * pour le cas où elle rejoint le menu de la semaine.
 */
export const envoyerRecette = (listId, lignes, o) => aLaSuite(() => envoyerRecetteMaintenant(listId, lignes, o));

async function envoyerRecetteMaintenant(listId, lignes, o) {
  const e = await etatSemaine(listId, o.week, o.besoins);
  if (o.prevu) {
    const attente = lignesEnAttente(e, lignes, o.nameOf, o.prevu);
    if (!attente.some((x) => x.ajout > 0)) return { status: 'already', added: 0, merged: 0, listId: e.id };
    // Repas de cette recette seulement : les autres plats ne sont pas partis.
    const plats = { ...e.entree.plats.l };
    const ids = Object.values(racinesDe(lignes, o.made)).flat();
    if (e.besoins && e.besoins.complet)
      for (const [k, l] of Object.entries(e.besoins.plats)) {
        if (![0, 1].some((i) => l[i] && ids.includes(l[i]))) continue;
        // Portions (i + 2) du même côté : celles d'aujourd'hui pour cette recette, celles déjà notées pour l'autre.
        const av = plats[k] || [];
        const cotes = [0, 1].map((i) => (ids.includes(l[i]) ? l : av[i] === l[i] ? av : []));
        plats[k] = [cotes[0][0] || '', cotes[1][1] || '', cotes[0][2], cotes[1][3]];
      }
    return envoyerSuivi(e, attente, { ...o, force: true, plats });
  }
  const r = await addToList(e.id, lignes, o);
  if (r.status === 'ok') {
    const k = cleEnvoi(e.id, o.week);
    const ancien = await loadSent(e.id, o.week);
    await updateEnvois((all) => {
      const x = entreeDe(all, e.id, o.week, ancien);
      for (const l of arr(lignes)) {
        const id = arr(l.usedIn)[0];
        if (!id) continue;
        const la = articleDe(e.items, l, nomDe(o.nameOf, l));
        // Effacée de la liste : l'envoi d'avant ne compte plus.
        if (!la) solderSeule(x, id, l.key);
        x.h[id] = { ...x.h[id], [l.key]: ((x.h[id] && x.h[id][l.key]) || 0) + unitesDe(l) };
      }
      return { ...all, [k]: x };
    });
  }
  return r;
}

/**
 * Suivi du panier pour acheterIngredients : `reste(lignes)` rend ce qui n'est ni acheté ni déjà au panier (un
 * article encore à acheter dans la liste peut partir au panier), `noter` retient ce qui vient d'y entrer.
 */
export function suiviSemaine(listId, o) {
  const etat = () => etatSemaine(listId, o.week, o.besoins);
  return {
    async reste(lignes) {
      const e = await etat();
      return arr(lignes).map((l) => {
        const item = articleDe(e.items, l, nomDe(o.nameOf, l));
        const pris = dejaAchete(e.entree, l, item, e.week) + prisPanier(e, l);
        const r = resteAPrendre(l, pris, besoinDe(e, l), prevuDe(o.prevu, l));
        return { key: l.key, reste: r, part: r / unitesDe(l), auPanier: (e.auPanier[l.key] || 0) > 0 };
      });
    },
    async noter(entrees, avant) {
      await noterAuPanier(o.week, entrees, avant);
      const e = await etat();
      if (!e.besoins || !e.besoins.complet) return;
      const k = cleEnvoi(PANIER, o.week);
      await updateEnvois((all) => ({
        ...all,
        [k]: noterEnvoi(entreeDe(all, PANIER, o.week), { plats: e.besoins.plats, maintenant: Date.now() }),
      }));
    },
  };
}

/** « Vider les achetés » (Ma Liste) : les articles cochés venus des menus restent comptés comme achetés. */
export function noterAchetes(listId, articles) {
  return aLaSuite(async () => {
    const L = arr(articles).filter((x) => estObjet(x) && x.crossed && x.menusKey);
    if (!L.length) return;
    const id = listId == null ? DEFAULT_LIST_ID : String(listId);
    const anciens = await loadSentSemaines(id);
    await updateEnvois((all) => {
      const out = { ...all };
      const toutes = new Set([
        ...Object.keys(all).filter((k) => k.startsWith(`${id}@`)).map((k) => k.slice(id.length + 1)),
        ...Object.keys(anciens),
      ]);
      for (const it of L) {
        const k = it.menusKey;
        const s = estObjet(it.menusEnvoi) ? it.menusEnvoi : null;
        for (const w of s ? [s.w || ''] : toutes) {
          const e = entreeDe(out, id, w, anciens[w]);
          const seules = Object.keys(e.h).reduce((a, r) => a + seuleDe(e, r, k), 0);
          const pese = it.menusPack && it.menusPack.free ? Number(it.menusPack.qty) || 0 : 0;
          const n = Math.max(0, (e.n[k] || 0) - (e.x[k] || 0)) + seules + (ancienDe(e, k) ? Math.max(ancienDe(e, k), pese) : 0);
          const total = Math.max(n, (s && Number(s.c)) || 0);
          if (!(total > 0)) continue;
          // Envoi connu seulement par l'article (fait sur un autre téléphone) : repris au registre.
          if (total > n) e.n[k] = (e.n[k] || 0) + total - n;
          e.b[k] = Math.max(e.b[k] || 0, total);
          out[cleEnvoi(id, w)] = e;
        }
      }
      return out;
    });
  });
}

/**
 * Plats remplacés, retirés ou prévus pour moins de portions depuis l'envoi : la part de leurs ingrédients venue des
 * menus quitte mes listes (retraits, envois.js). -> { n } articles touchés.
 */
export const retirerInutiles = (week, besoins) => aLaSuite(() => retirerInutilesMaintenant(week, besoins));

async function retirerInutilesMaintenant(week, besoins) {
  let n = 0;
  const envois = await loadEnvois();
  for (const k of Object.keys(envois)) {
    if (!week || !k.endsWith('@' + week) || k === cleEnvoi(PANIER, week)) continue;
    const id = k.slice(0, k.lastIndexOf('@'));
    n += await enqueue(async () => {
      try {
        const rawLists = await readJson(KEY_LISTS);
        const reg = rawLists.ok && Array.isArray(rawLists.value) ? rawLists.value.filter((l) => estObjet(l) && l.id != null) : [];
        const entry = reg.find((l) => String(l.id) === id);
        if (isShared(entry) || (!entry && id !== DEFAULT_LIST_ID)) return 0;
        const activeId = (await AsyncStorage.getItem(KEY_ACTIVE_LIST)) || DEFAULT_LIST_ID;
        const cur = await loadListItems(id, activeId);
        if (!cur.ok) return 0;
        const entree = entreeDe(await loadEnvois(), id, week);
        const r = retraits({
          entree,
          items: cur.items,
          besoins: besoins(entree.plats.l),
          week,
          maintenant: Date.now(),
          // Portions de l'envoi, pour ne retirer que la différence quand il y a moins de convives.
          avant: (facteurs) => {
            const b = besoins(entree.plats.l, facteurs);
            return b && b.complet ? b.voulu : null;
          },
        });
        if (!r) return 0;
        if (r.n) {
          const payload = JSON.stringify(r.items);
          const key = listItemsKey(id);
          await AsyncStorage.setItem(key, payload);
          const active =
            id === String(activeId) || (id === DEFAULT_LIST_ID && !reg.some((l) => String(l.id) === String(activeId)));
          if (active && key !== KEY_ITEMS) await AsyncStorage.setItem(KEY_ITEMS, payload);
        }
        await updateEnvois((all) => ({ ...all, [k]: r.entree }));
        return r.n;
      } catch {
        return 0;
      }
    });
  }
  return { n };
}

export const KEY_SELECTED_PRODUCTS = 'SG_SELECTED_FOR_PRODUCTS';

/**
 * Prépare l'onglet Produits comme le fait « Trouver les produits exacts » de Ma Liste :
 * les articles non barrés et cochés de la liste active (ou de listId) y sont écrits.
 * Retourne le nombre d'articles préparés (0 : rien n'est écrit).
 */
export async function prefillProducts(listId) {
  try {
    const activeId = (await AsyncStorage.getItem(KEY_ACTIVE_LIST)) || DEFAULT_LIST_ID;
    const cur = await loadListItems(listId == null ? activeId : String(listId), activeId);
    if (!cur.ok) return 0;
    const lid = listId == null ? String(activeId) : String(listId);
    const chosen = cur.items
      // Sélection gardée en mémoire seulement (Ma liste) : tout article non barré part.
      .filter((it) => estObjet(it) && !it.crossed)
      .map((it) => ({
        name: String(it.name || it.title || '').trim(),
        qty: Number(it.qty || it.quantity || 1),
        ...(it.unit ? { unit: String(it.unit) } : {}),
        listId: lid,
        ...champsCorrespondance(it),
      }))
      .filter((it) => it.name);
    if (chosen.length === 0) return 0;
    await AsyncStorage.setItem(KEY_SELECTED_PRODUCTS, JSON.stringify(chosen));
    return chosen.length;
  } catch {
    return 0;
  }
}
