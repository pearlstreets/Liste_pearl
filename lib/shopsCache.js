// Vraies boutiques Pearl Streets (getShopsByCategory) : UNE requête partagée par catégorie.
// Écran Produits, Boutiques et Menus lisent la même donnée ; jamais d'erreur levée vers l'écran.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getShopsByCategory, getShopCatalogue, searchShopProducts } from '../services/products';
import { avecConcurrence } from './limiteConcurrence';
import { listeLocaleValable, majHorsLigne, retirerHorsLigne } from './boutiquesEnLigne';
import { nameMatches } from './matchProduct';
import { noterInfosListe } from './modesBoutiques';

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
// Requête en cours : boutiques de sa 1re page (liste partielle, jamais gardée comme donnée) et
// écrans qui attendent cette 1re page (loadShops onPartiel).
const partiels = new Map(); // slug -> boutiques[]
const attentesPartiel = new Map(); // slug -> Set<fn>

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
    .then(() =>
      getShopsByCategory(slug, {
        ...(slug === 'product_purchase' ? { parBoutique: 12, pages: 100 } : {}),
        onPremiere: (arr) => {
          if (!Array.isArray(arr) || !arr.length || !inflight.has(slug)) return;
          partiels.set(slug, arr);
          (attentesPartiel.get(slug) || new Set()).forEach((fn) => {
            try {
              fn(arr);
            } catch {}
          });
        },
      })
    )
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
    .finally(() => {
      inflight.delete(slug);
      partiels.delete(slug);
      attentesPartiel.delete(slug);
    });
  inflight.set(slug, p);
  return p;
}

/**
 * loadShops(slug, { force, timeoutMs, onPartiel }) -> Promise<boutiques[]>.
 * Donnée récente en cache : renvoyée sans requête. Sinon une seule requête, partagée.
 * onPartiel(boutiques) : appelé avec les boutiques de la 1re page dès qu'elle arrive, quand la
 * liste en compte plusieurs (premières cartes affichées tout de suite, le reste suit).
 * Rejette en cas d'échec ou de délai dépassé (la requête continue et alimente le cache).
 */
export function loadShops(slug, { force = false, timeoutMs = 0, onPartiel = null } = {}) {
  const e = store.get(slug);
  if (!force && fresh(e)) return Promise.resolve(e.data);
  const p = fetchShared(slug);
  if (typeof onPartiel === 'function') {
    const deja = partiels.get(slug);
    if (deja) {
      try {
        onPartiel(deja);
      } catch {}
    } else if (inflight.has(slug)) {
      if (!attentesPartiel.has(slug)) attentesPartiel.set(slug, new Set());
      attentesPartiel.get(slug).add(onPartiel);
    }
  }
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

// ── Catalogue complet d'une boutique ouverte ────────────────────────────────────
// Gardé en mémoire : la fiche rouverte montre tous ses produits tout de suite, relus après TTL_MS.
const MAX_CATALOGUES = 20;
const catalogues = new Map(); // id -> { at, products }
let generationCatalogues = 0;

/** Produits gardés d'une boutique (même anciens), ou null. */
export function peekCatalogue(id) {
  const e = catalogues.get(String(id));
  return e ? e.products : null;
}

/** Catalogue complet de `shop`, null s'il n'apporte rien de plus que ses annonces. Rejette si illisible. */
export async function loadCatalogue(shop, slug = 'product_purchase') {
  const cle = String(shop.id);
  const e = catalogues.get(cle);
  if (e && Date.now() - e.at < TTL_MS) return e.products;
  const generation = generationCatalogues;
  const products = await getShopCatalogue(slug, shop.id);
  if (!Array.isArray(products) || products.length <= (shop.products || []).length) return null;
  // Vidés pendant la lecture (déconnexion) : la réponse n'est pas gardée.
  if (generation === generationCatalogues) {
    catalogues.delete(cle);
    catalogues.set(cle, { at: Date.now(), products });
    if (catalogues.size > MAX_CATALOGUES) catalogues.delete(catalogues.keys().next().value);
  }
  return products;
}

/** Catalogues en mémoire : { boutiques, produits }, Map nom -> Set d'ids (favoris communs avec Pearl Streets). */
export function idsParNom() {
  const out = { boutiques: new Map(), produits: new Map() };
  const noter = (genre, x) => {
    const n = x && x.id != null && typeof x.name === 'string' ? x.name.trim() : '';
    if (!n) return;
    if (!out[genre].has(n)) out[genre].set(n, new Set());
    out[genre].get(n).add(String(x.id));
  };
  store.forEach((e) => (Array.isArray(e.data) ? e.data : []).forEach((b) => {
    noter('boutiques', b);
    ((b && b.products) || []).forEach((p) => noter('produits', p));
  }));
  catalogues.forEach((e) => e.products.forEach((p) => noter('produits', p)));
  return out;
}

/** À la déconnexion et au changement de compte. */
export function viderCatalogues() {
  generationCatalogues += 1;
  catalogues.clear();
}

/** Pour les tests. */
export function resetShopsCache() {
  viderCatalogues();
  noterInfosListe([]);
  store.clear();
  inflight.clear();
  listeners.clear();
  partiels.clear();
  attentesPartiel.clear();
  recherches.clear();
  horsLigne.clear();
  enLigne.clear();
  infosCache = null;
  infosEnCours = null;
  infosLocales = null;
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


// ── Horaires, position et rayon de livraison des boutiques ──────────────────────
// Lus une fois (services/shops.js getShopsInfos), gardés TTL_MS, ajoutés aux boutiques par leur id.
// Ancien serveur ou refus : aucune info, les cartes n'affichent rien de plus.
let infosCache = null; // { at, map }
let infosEnCours = null;
let infosLocales = null; // Map lue sur le téléphone

const INFOS_CLE = 'shops:infos:v1';
const jourLocal = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const minutes = (h) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(h || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

const hhmm = (n) => `${String(Math.floor((n % 1440) / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

/**
 * État d'ouverture calculé sur le téléphone d'après les plages de la semaine, à l'heure de la boutique
 * (mêmes règles que le serveur, ProfessionalUser/ouverture_boutique.py). null sans plages connues.
 */
export function etatDeLaSemaine(x, maintenant = new Date()) {
  const s = x && x.semaine;
  if (!Array.isArray(s) || s.length !== 7 || !Number.isFinite(x.decalageMin)) return null;
  const local = new Date(maintenant.getTime() + x.decalageMin * 60000);
  const jour = (local.getUTCDay() + 6) % 7;
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  // Plage de nuit commencée la veille (22:00 à 02:00), puis plages du jour.
  const nuit = s[(jour + 6) % 7].find(([, f]) => f > 1440 && minute + 1440 < f);
  const enCours = nuit || s[jour].find(([d, f]) => d <= minute && minute < f);
  if (enCours) return { isOpenNow: true, opensAt: null, closesAt: hhmm(enCours[1]) };
  let prochaine = s[jour].find(([d]) => d > minute);
  for (let i = 1; !prochaine && i <= 7; i++) prochaine = s[(jour + i) % 7][0];
  return { isOpenNow: false, opensAt: prochaine ? hhmm(prochaine[0]) : null, closesAt: null };
}

/** Copie des infos avec l'état ouvert ou fermé remis à l'heure actuelle (plages connues seulement). */
function aLHeure(map, maintenant = new Date()) {
  const out = new Map();
  map.forEach((x, id) => {
    const etat = etatDeLaSemaine(x, maintenant);
    out.set(id, etat ? { ...x, ...etat } : x);
  });
  return out;
}

/** Horaires déjà en mémoire (réseau, sinon téléphone), remis à l'heure actuelle ; null si rien. */
export function peekInfosBoutiques(maintenant = new Date()) {
  const map = (infosCache && infosCache.map) || infosLocales;
  return map && map.size ? aLHeure(map, maintenant) : null;
}

/**
 * Au lancement de l'app : horaires lus sur le téléphone puis demandés au serveur, avant même que l'écran
 * Boutiques soit ouvert (23/12 : la ligne des horaires arrivait bien après les cartes).
 */
export function prechargerInfosBoutiques() {
  return Promise.all([hydrateInfosBoutiques(), loadInfosBoutiques()]).then(() => {});
}

/**
 * Au lancement de l'app : liste, horaires et modes de réception prêts avant l'ouverture de Boutiques (24/12 :
 * horaires et pastilles arrivaient après les cartes). Liste demandée au serveur seulement si le téléphone n'en a pas.
 */
export async function prechargerBoutiques(slug = 'product_purchase') {
  const horaires = prechargerInfosBoutiques().catch(() => {});
  try {
    const liste = (await hydrateShops(slug)) || (await loadShops(slug));
    // Horaires d'abord : ils apportent aussi les modes (serveurs récents), les fiches ne sont alors pas lues.
    await horaires;
    await require('./modesBoutiques').prechargerModes((liste || []).map((b) => b && b.id));
  } catch {
    /* hors ligne : l'écran relit tout à son ouverture */
  }
  await horaires;
}

/**
 * Horaires gardés sur le téléphone (dernière réponse du serveur), Map vide si rien. Même jour : l'état
 * ouvert / fermé est recalculé à l'heure actuelle (heure de fermeture passée = fermé, d'ouverture
 * atteinte = ouvert). Plages de la semaine connues : état juste à tout moment, même un autre jour. Sinon,
 * autre jour : horaires écartés (ceux d'un autre jour de la semaine), position gardée.
 */
export async function hydrateInfosBoutiques(maintenant = new Date()) {
  const map = new Map();
  try {
    const raw = await AsyncStorage.getItem(INFOS_CLE);
    const g = raw ? JSON.parse(raw) : null;
    if (!g || !Array.isArray(g.liste)) return map;
    const memeJour = g.jour === jourLocal(maintenant);
    const heureChangee = Number.isFinite(g.utc) && g.utc !== maintenant.getTimezoneOffset();
    const now = maintenant.getHours() * 60 + maintenant.getMinutes();
    g.liste.forEach((x) => {
      if (!x || x.id == null) return;
      const y = { ...x };
      // Changement d'heure depuis l'enregistrement : décalage gardé périmé, plages écartées.
      if (heureChangee) delete y.semaine;
      const etat = etatDeLaSemaine(y, maintenant);
      if (etat) Object.assign(y, etat);
      else if (!memeJour) {
        y.isOpenNow = null;
        y.opensAt = null;
        y.closesAt = null;
      } else if (typeof y.isOpenNow === 'boolean') {
        const ferme = minutes(y.closesAt);
        const ouvre = minutes(y.opensAt);
        const minuit = /^(23:59|00:00|0:00|24:00)$/.test(String(y.closesAt || '').trim());
        if (y.isOpenNow && ferme !== null && !minuit && now >= ferme) y.isOpenNow = false;
        else if (!y.isOpenNow && ouvre !== null && now >= ouvre && (ferme === null || ferme <= ouvre || now < ferme)) y.isOpenNow = true;
      }
      map.set(String(y.id), y);
    });
  } catch {
    /* rien de gardé */
  }
  if (map.size) {
    infosLocales = map;
    if (!infosCache) noterInfosListe(map);
  }
  return map;
}

/** Map(id texte -> infos) ; jamais d'erreur levée, Map vide sans réponse (non gardée). */
export function loadInfosBoutiques({ force = false } = {}) {
  if (!force && infosCache && Date.now() - infosCache.at < TTL_MS) return Promise.resolve(aLHeure(infosCache.map));
  if (infosEnCours) return infosEnCours;
  infosEnCours = Promise.resolve()
    // Chargé à la demande : les écrans et tests qui n'ont besoin que du cache n'importent pas l'API.
    .then(() => require('../services/shops').getShopsInfos())
    .catch(() => [])
    .then((arr) => {
      const map = new Map();
      (Array.isArray(arr) ? arr : []).forEach((x) => x && x.id != null && map.set(String(x.id), x));
      if (map.size) {
        infosCache = { at: Date.now(), map };
        noterInfosListe(map);
        // Gardées sur le téléphone : à la prochaine ouverture, horaires affichés tout de suite (16/12).
        AsyncStorage.setItem(INFOS_CLE, JSON.stringify({ jour: jourLocal(), utc: new Date().getTimezoneOffset(), liste: Array.from(map.values()) })).catch(() => {});
      }
      return aLHeure(map);
    })
    .finally(() => {
      infosEnCours = null;
    });
  return infosEnCours;
}

const CHAMPS_INFOS = ['isOpenNow', 'opensAt', 'closesAt', 'latitude', 'longitude', 'deliveryRadiusKm'];

/** Copie de `boutiques` avec les infos connues (même tableau rendu si rien à ajouter). */
export function ajouterInfos(boutiques, infos) {
  const base = Array.isArray(boutiques) ? boutiques : [];
  if (!infos || !infos.size) return base;
  let change = false;
  const out = base.map((sh) => {
    const inf = sh && sh.id != null ? infos.get(String(sh.id)) : null;
    if (!inf) return sh;
    const ajout = {};
    CHAMPS_INFOS.forEach((k) => {
      if (inf[k] !== null && inf[k] !== undefined && sh[k] !== inf[k]) ajout[k] = inf[k];
    });
    if (!Object.keys(ajout).length) return sh;
    change = true;
    return { ...sh, ...ajout };
  });
  return change ? out : base;
}

const finiOuNull = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Distance à vol d'oiseau en km entre deux points { latitude, longitude }, ou null. */
export function distanceKm(a, b) {
  if (!a || !b) return null;
  const la1 = finiOuNull(a.latitude);
  const lo1 = finiOuNull(a.longitude);
  const la2 = finiOuNull(b.latitude);
  const lo2 = finiOuNull(b.longitude);
  if (la1 === null || lo1 === null || la2 === null || lo2 === null) return null;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(la2 - la1);
  const dLon = rad(lo2 - lo1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(la1)) * Math.cos(rad(la2)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Distance lisible : { unite: 'm' | 'km', valeur: texte } (« 850 » m, « 1,2 » km selon la langue),
 * ou null. Moins de 1 km : mètres arrondis à 10 ; jusqu'à 10 km : une décimale ; au-delà : entier.
 */
export function formatDistance(km, langue = 'fr') {
  if (typeof km !== 'number' || !Number.isFinite(km) || km < 0) return null;
  const fmt = (n, dec) => {
    try {
      return n.toLocaleString(langue || 'fr', { minimumFractionDigits: 0, maximumFractionDigits: dec });
    } catch {
      return String(dec ? Math.round(n * 10) / 10 : Math.round(n));
    }
  };
  if (km < 1) return { unite: 'm', valeur: fmt(Math.max(10, Math.round((km * 1000) / 10) * 10), 0) };
  if (km < 10) return { unite: 'km', valeur: fmt(Math.round(km * 10) / 10, 1) };
  return { unite: 'km', valeur: fmt(Math.round(km), 0) };
}

/** Vrai seulement si le rayon de livraison est connu et dépassé. */
export function horsZone(boutique, km) {
  const r = boutique ? finiOuNull(boutique.deliveryRadiusKm) : null;
  return r !== null && r > 0 && typeof km === 'number' && Number.isFinite(km) && km > r;
}

/** « 09:00 » -> « 9:00 » ; null si illisible. */
export function heureCourte(h) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(h || '').trim());
  return m ? `${Number(m[1])}:${m[2]}` : null;
}

/**
 * État d'ouverture à afficher : { ouvert: bool, heure: '19:00' | null }, ou null quand inconnu
 * (champ absent ou null : ancien serveur, horaires non renseignés).
 */
export function etatOuverture(boutique) {
  if (!boutique || typeof boutique.isOpenNow !== 'boolean') return null;
  const ouvert = boutique.isOpenNow;
  // Fermeture à 23:59 ou 00:00 : la boutique ferme à minuit (souvent des horaires 0 h-23 h 59
  // posés par une boutique en ligne), « ferme à 23:59 » se lisait comme une erreur.
  const minuit = ouvert && /^(23:59|00:00|0:00|24:00)$/.test(String(boutique.closesAt || '').trim());
  return { ouvert, minuit, heure: heureCourte(ouvert ? boutique.closesAt : boutique.opensAt) };
}

const minus = (s) => cleMot(s);

/**
 * Boutiques qui répondent à la recherche `q` : nom, adresse ou un produit (nom contenant le mot,
 * ou rapproché par lib/matchProduct). `boutiques` peut déjà contenir les produits de la recherche
 * serveur (enrichirBoutiques) : les résultats approchants sans rapport sont ainsi écartés.
 */
export function boutiquesPourRecherche(boutiques, q) {
  const base = Array.isArray(boutiques) ? boutiques : [];
  const mot = minus(q);
  if (!mot) return base;
  return base.filter((s) => {
    if (!s) return false;
    if (minus(s.name).includes(mot) || minus(s.address).includes(mot)) return true;
    return (s.products || []).some((p) => p && (minus(p.name).includes(mot) || nameMatches(q, p.name)));
  });
}

/**
 * Tri d'affichage : favoris en tête, puis (position connue) les plus proches d'abord, les boutiques
 * sans position à la fin ; ordre d'origine gardé à égalité. `ouvertSeul` : seulement les boutiques
 * ouvertes maintenant (isOpenNow === true). Rend [{ boutique, km }].
 */
export function trierBoutiques(boutiques, { estFavori, position = null, ouvertSeul = false } = {}) {
  const fav = typeof estFavori === 'function' ? estFavori : () => false;
  const base = (Array.isArray(boutiques) ? boutiques : []).filter((b) => b && (!ouvertSeul || b.isOpenNow === true));
  const lignes = base.map((boutique, i) => ({ boutique, km: position ? distanceKm(position, boutique) : null, i, f: fav(boutique) ? 0 : 1 }));
  lignes.sort((a, b) => {
    if (a.f !== b.f) return a.f - b.f;
    if (position) {
      const da = a.km === null ? Infinity : a.km;
      const db = b.km === null ? Infinity : b.km;
      if (da !== db) return da - db;
    }
    return a.i - b.i;
  });
  return lignes.map(({ boutique, km }) => ({ boutique, km }));
}
