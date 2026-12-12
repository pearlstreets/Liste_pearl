// Vraies boutiques Pearl Streets (getShopsByCategory) : UNE requête partagée par catégorie.
// Écran Produits, Boutiques et Menus lisent la même donnée ; jamais d'erreur levée vers l'écran.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getShopsByCategory, searchShopProducts } from '../services/products';
import { avecConcurrence } from './limiteConcurrence';
import { listeLocaleValable, majHorsLigne, retirerHorsLigne } from './boutiquesEnLigne';

// Dernière liste gardée sur le téléphone : l'écran s'affiche tout de suite au
// lancement suivant, la requête réseau ne fait plus que la mettre à jour.
// Aperçu seulement : remplacée par la liste fraîche (une boutique passée hors
// ligne en disparaît), ignorée après 24 h (heure d'écriture dans persistAtKey ;
// sans heure connue, ignorée aussi).
const persistKey = (slug) => `SHOPS_CACHE_${slug}`;
const persistAtKey = (slug) => `SHOPS_CACHE_AT_${slug}`;
// Liste complète lue page après page : une boutique absente est hors ligne.
const SLUGS_COMPLETS = new Set(['product_purchase']);
const horsLigne = new Map(); // slug -> Set d'ids passés hors ligne
const enLigne = new Map(); // slug -> Set d'ids de la dernière liste fraîche (lue du réseau)

export const TTL_MS = 5 * 60 * 1000;
const store = new Map(); // slug -> { data, at }
const inflight = new Map(); // slug -> Promise
const listeners = new Map(); // slug -> Set<fn>

const fresh = (e) => !!e && Array.isArray(e.data) && e.data.length > 0 && Date.now() - e.at < TTL_MS;

/** Dernière donnée connue (même ancienne), ou null. Synchrone, aucun appel réseau. */
export function peekShops(slug) {
  const e = store.get(slug);
  return e ? e.data : null;
}

export function subscribeShops(slug, fn) {
  if (!listeners.has(slug)) listeners.set(slug, new Set());
  listeners.get(slug).add(fn);
  return () => listeners.get(slug) && listeners.get(slug).delete(fn);
}

function fetchShared(slug) {
  if (inflight.has(slug)) return inflight.get(slug);
  const p = Promise.resolve()
    // Boutiques : 12 annonces au plus par boutique, et toutes les pages lues
    // (arrêt sur le total du serveur) : chaque nouvelle boutique s'ajoute
    // toujours. Le catalogue complet se lit à l'ouverture de la fiche.
    .then(() => getShopsByCategory(slug, slug === 'product_purchase' ? { parBoutique: 12, pages: 100 } : undefined))
    .then((data) => {
      const arr = Array.isArray(data) ? data : [];
      if (arr.length > 0) {
        // Boutiques de l'ancienne liste (aperçu du téléphone) absentes de la fraîche : hors ligne.
        const avant = store.get(slug);
        horsLigne.set(slug, majHorsLigne(avant && avant.data, arr, horsLigne.get(slug)));
        enLigne.set(slug, new Set(arr.map((s) => (s && s.id != null ? String(s.id) : '')).filter(Boolean)));
      }
      // Une réponse vide (hors ligne, serveur muet) n'écrase pas une donnée déjà connue.
      if (arr.length > 0 || !store.get(slug)) store.set(slug, { data: arr, at: Date.now() });
      if (arr.length > 0) {
        AsyncStorage.setItem(persistKey(slug), JSON.stringify(arr)).catch(() => {});
        AsyncStorage.setItem(persistAtKey(slug), String(Date.now())).catch(() => {});
      }
      (listeners.get(slug) || new Set()).forEach((fn) => {
        try {
          fn(store.get(slug).data);
        } catch {}
      });
      return arr;
    })
    .finally(() => inflight.delete(slug));
  inflight.set(slug, p);
  return p;
}

/**
 * loadShops(slug, { force, timeoutMs }) -> Promise<boutiques[]>.
 * Donnée récente en cache : renvoyée sans requête. Sinon une seule requête, partagée.
 * Rejette en cas d'échec ou de délai dépassé (la requête continue et alimente le cache).
 */
export function loadShops(slug, { force = false, timeoutMs = 0 } = {}) {
  const e = store.get(slug);
  if (!force && fresh(e)) return Promise.resolve(e.data);
  const p = fetchShared(slug);
  if (!(timeoutMs > 0)) return p;
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    p.then(
      (d) => {
        clearTimeout(t);
        resolve(d);
      },
      (err) => {
        clearTimeout(t);
        reject(err);
      }
    );
  });
}

/**
 * Dernière liste gardée sur le téléphone (lecture locale, aucun réseau), ou null.
 * Ne remplace jamais une donnée déjà en mémoire ; marquée ancienne pour que
 * loadShops relance quand même la requête.
 */
export async function hydrateShops(slug) {
  const e = store.get(slug);
  if (e && Array.isArray(e.data) && e.data.length > 0) return e.data;
  try {
    const [raw, at] = await Promise.all([AsyncStorage.getItem(persistKey(slug)), AsyncStorage.getItem(persistAtKey(slug))]);
    // Trop ancienne (ou heure inconnue) : des boutiques ont pu passer hors ligne, on attend le réseau.
    if (!listeLocaleValable(at)) return null;
    const arr = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(arr) || arr.length === 0) return null;
    if (!store.get(slug)) store.set(slug, { data: arr, at: 0 });
    return store.get(slug).data;
  } catch {
    return null;
  }
}

/**
 * Filtre des boutiques à montrer pour `slug` : retire celles passées hors ligne
 * et, quand la liste fraîche complète est connue, celles qui n'y figurent pas.
 */
export function filtrerEnLigne(shops, slug = 'product_purchase') {
  return retirerHorsLigne(shops, {
    horsLigne: horsLigne.get(slug) || null,
    enLigne: SLUGS_COMPLETS.has(slug) ? enLigne.get(slug) || null : null,
  });
}

/** Pour les tests. */
export function resetShopsCache() {
  store.clear();
  inflight.clear();
  listeners.clear();
  recherches.clear();
  horsLigne.clear();
  enLigne.clear();
}

// ── Catalogue complet par article (recherche serveur) ───────────────────────────
// La liste partagée ne porte que 12 annonces par boutique : la comparaison et « Acheter les
// ingrédients » cherchent donc chaque article auprès du serveur (services/products.js
// searchShopProducts) et ajoutent les produits trouvés aux boutiques connues. Au plus
// `limite` requêtes en même temps, une requête par mot gardée en mémoire (TTL_RECHERCHE_MS),
// jamais d'erreur levée : sans réponse, les boutiques de départ sont rendues telles quelles.
export const TTL_RECHERCHE_MS = 10 * 60 * 1000;
export const LIMITE_RECHERCHES = 4;
const recherches = new Map(); // "slug|mot" -> { at, promise }
const enrichis = new WeakMap(); // tableau de départ -> Map(clé des mots -> tableau enrichi)

const cleMot = (m) =>
  String(m || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// Plafond GLOBAL de requêtes de recherche en cours (plusieurs écrans ou appels peuvent enrichir en même temps).
const PLAFOND_GLOBAL = 6;
let actives = 0;
const attente = [];
function sousPlafond(travail) {
  return new Promise((resolve, reject) => {
    const lancer = () => {
      actives += 1;
      Promise.resolve()
        .then(travail)
        .then(resolve, reject)
        .finally(() => {
          actives -= 1;
          const suivant = attente.shift();
          if (suivant) suivant();
        });
    };
    if (actives < PLAFOND_GLOBAL) lancer();
    else attente.push(lancer);
  });
}

/** Résultat (boutiques) de la recherche d'un mot, mémorisé ; un échec n'est pas gardé. */
export function chercherMot(mot, slug = 'product_purchase') {
  const k = `${slug}|${cleMot(mot)}`;
  const hit = recherches.get(k);
  if (hit && Date.now() - hit.at < TTL_RECHERCHE_MS) return hit.promise;
  const promise = Promise.resolve()
    .then(() => sousPlafond(() => searchShopProducts(mot, { slug })))
    .then((r) => {
      const arr = Array.isArray(r) ? r : [];
      // Réponse vide = peut-être hors ligne : on ne la garde pas, la prochaine demande réessaie.
      if (!arr.length) recherches.delete(k);
      return arr;
    })
    .catch(() => {
      recherches.delete(k);
      return [];
    });
  recherches.set(k, { at: Date.now(), promise });
  return promise;
}

/** Ajoute à `base` les produits des résultats de recherche (copie : `base` n'est jamais modifié). */
export function fusionnerBoutiques(base, resultats) {
  const depart = Array.isArray(base) ? base : [];
  const parId = new Map();
  depart.forEach((sh) => sh && sh.id != null && parId.set(String(sh.id), sh));
  const copies = new Map(); // id -> boutique copiée (créée au 1er ajout)
  const vus = new Map(); // id boutique -> Set d'ids de produits
  const ajoute = [];
  for (const liste of resultats) {
    for (const sh of Array.isArray(liste) ? liste : []) {
      if (!sh || sh.id == null || !Array.isArray(sh.products)) continue;
      const id = String(sh.id);
      if (!vus.has(id)) {
        const ex = parId.get(id);
        vus.set(id, new Set(((ex && ex.products) || []).map((p) => String(p.id))));
      }
      const connus = vus.get(id);
      const neufs = sh.products.filter((p) => p && p.id != null && !connus.has(String(p.id)));
      if (!neufs.length) continue;
      neufs.forEach((p) => connus.add(String(p.id)));
      let cible = copies.get(id);
      if (!cible) {
        const ex = parId.get(id);
        cible = ex ? { ...ex, products: [...(ex.products || [])] } : { ...sh, products: [] };
        copies.set(id, cible);
        if (!ex) ajoute.push(cible);
      }
      cible.products.push(...neufs);
    }
  }
  if (!copies.size) return depart;
  return [...depart.map((sh) => (sh && sh.id != null && copies.get(String(sh.id))) || sh), ...ajoute];
}

/**
 * enrichirBoutiques(boutiques, mots, { slug, limite, timeoutMs, onProgress }) -> Promise<boutiques[]>
 * `mots` : mots à chercher (déjà choisis par l'appelant, cf. termesDeRecherche). Rend `boutiques`
 * elle-même quand rien n'est ajouté, et le MÊME tableau enrichi pour les mêmes mots (pas de
 * boucle de rendu). Après `timeoutMs`, rend ce qui est déjà arrivé (les requêtes continuent et
 * alimentent la mémoire) ; `onComplete(boutiques)` est alors appelé quand tout est arrivé.
 * `onProgress(boutiques)` : appelé à chaque lot de résultats, pour afficher au fur et à mesure.
 */
export async function enrichirBoutiques(boutiques, mots, { slug = 'product_purchase', limite = LIMITE_RECHERCHES, timeoutMs = 25000, onProgress, onComplete } = {}) {
  const base = Array.isArray(boutiques) ? boutiques : [];
  const uniques = [];
  const cles = new Set();
  for (const m of Array.isArray(mots) ? mots : []) {
    const c = cleMot(m);
    if (c && !cles.has(c)) {
      cles.add(c);
      uniques.push(m);
    }
  }
  if (!uniques.length) return base;
  const cleJeu = `${slug}|${[...cles].sort().join('|')}`;
  const deja = enrichis.get(base);
  if (deja && deja.has(cleJeu)) return deja.get(cleJeu);
  const arrives = new Map(); // mot -> résultat
  let dernierEnvoi = 0;
  const courant = () => fusionnerBoutiques(base, uniques.filter((m) => arrives.has(m)).map((m) => arrives.get(m)));
  const travail = avecConcurrence(uniques, limite, async (m) => {
    const r = await chercherMot(m, slug);
    arrives.set(m, r);
    if (typeof onProgress === 'function' && arrives.size < uniques.length && Date.now() - dernierEnvoi > 800) {
      dernierEnvoi = Date.now();
      try {
        onProgress(filtrerEnLigne(courant(), slug));
      } catch {}
    }
    return r;
  });
  let fini = false;
  let minuteur = null;
  await Promise.race([
    travail.then(() => {
      fini = true;
    }),
    new Promise((resolve) => {
      minuteur = setTimeout(resolve, timeoutMs > 0 ? timeoutMs : 25000);
    }),
  ]);
  if (minuteur) clearTimeout(minuteur);
  const memoriser = (out) => {
    if (!enrichis.has(base)) enrichis.set(base, new Map());
    enrichis.get(base).set(cleJeu, out);
  };
  const out = filtrerEnLigne(courant(), slug);
  if (fini) memoriser(out);
  else
    travail.then(() => {
      const complet = filtrerEnLigne(courant(), slug);
      memoriser(complet);
      if (typeof onComplete === 'function') {
        try {
          onComplete(complet);
        } catch {}
      }
    });
  return out;
}
