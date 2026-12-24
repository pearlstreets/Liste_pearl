// « Acheter les ingrédients » : même logique que « Commander » de Menus > Courses, partagée par
// Courses, la fiche recette et Ma semaine. Les ingrédients qui ont un produit chez une vraie boutique
// partent au panier (KEY_CART, même forme que l'onglet Boutiques) ; les autres ne sont jamais
// abandonnés, ils partent dans Ma Liste.
import { DeviceEventEmitter } from 'react-native';
import { matchLines, chooseProducts, cartItemsOf, termesPourLignes } from './pearl';
import { getTexts } from './recipes';
import { NOMS_ESSENTIELS } from '../nomArticle';
import { ajouterAuPanier } from '../panier';
import { modifierPanier } from '../panierServeur';
import { noterEtape } from '../../services/ecransUsage';

/** Choix des produits pour acheter : une seule boutique par défaut en tri 'value' (repartirBoutiques). */
export function optionsDeChoix(mode) {
  return { uneBoutique: mode !== 'cheap' };
}

// Nom français d'un ingrédient (par défaut le catalogue français).
function nomFrancais(frNameOf) {
  if (typeof frNameOf === 'function') return frNameOf;
  const fr = getTexts('fr');
  return (k) => fr.ingredientName(k);
}

/**
 * Produits retenus pour des lignes de courses chez des boutiques : { [key]: { offer, qty, … } }.
 * `frNameOf(key)` : nom français de l'ingrédient (par défaut le catalogue français).
 */
export function choisirPourAchat(lines, shops, { mode = 'value', picks = {}, frNameOf } = {}) {
  const L = Array.isArray(lines) ? lines : [];
  if (!L.length || !Array.isArray(shops) || !shops.length) return {};
  let nom = frNameOf;
  if (typeof nom !== 'function') {
    const fr = getTexts('fr');
    nom = (k) => fr.ingredientName(k);
  }
  const pearl = matchLines(L, shops, nom);
  return chooseProducts(L, pearl.byKey, mode, picks, optionsDeChoix(mode));
}

/**
 * Partage panier / liste : { items, sansProduit }. `out` : clés retirées (Set ou tableau), ni au
 * panier ni dans la liste. `items` = articles du panier, `sansProduit` = lignes sans produit retenu.
 */
export function repartirAchat(lines, chosen, out) {
  const exclus = out instanceof Set ? out : new Set(Array.isArray(out) ? out : []);
  const L = (Array.isArray(lines) ? lines : []).filter((l) => l && l.key && !exclus.has(l.key));
  const keys = L.map((l) => l.key);
  const items = cartItemsOf(chosen || {}, keys);
  // Quantité mise à 0 par l'utilisateur : ni panier ni liste (comme « Commander »).
  const sansProduit = L.filter((l) => !(chosen && chosen[l.key]));
  return { items, sansProduit };
}

/** Ajoute des articles au panier enregistré (fusion sans doublon) et prévient l'onglet Panier. Rend le panier d'avant. */
export async function ecrireAuPanier(items) {
  if (!Array.isArray(items) || !items.length) return [];
  let lu = [];
  await modifierPanier(
    (panier) => {
      lu = panier;
      return ajouterAuPanier(panier, items);
    },
    { secours: [] }
  );
  noterEtape('article_panier');
  try {
    DeviceEventEmitter.emit('CART_UPDATED');
  } catch {}
  return lu;
}

/**
 * Prépare le panier en un geste. Rend { n, m, ok } : n articles au panier, m ingrédients ajoutés à la
 * liste. `chosen` déjà calculé (Courses) ou `shops` (null : boutiques chargées ici, cache partagé).
 * `envoyerALaListe(lignes)` : promesse du résultat de sendToList / sendRecipeToList.
 * `suivi` (suiviSemaine, listBridge.js) : ce qui est déjà acheté ou au panier n'est pas repris ; `deja` = lignes
 * encore au panier.
 * Ne lève jamais (ok: false en cas d'échec du panier).
 */
export async function acheterIngredients({
  lines,
  chosen,
  shops,
  out,
  mode = 'value',
  picks,
  frNameOf,
  envoyerALaListe,
  suivi,
} = {}) {
  try {
    let choix = chosen;
    if (!choix) {
      let S = shops;
      // Chargé à la demande : l'écran qui importe ce module n'emporte pas le client réseau.
      const cache = require('../shopsCache');
      if (!Array.isArray(S) || !S.length) {
        try {
          S = await cache.loadShops('product_purchase', { timeoutMs: 12000 });
        } catch {
          S = [];
        }
      }
      // Catalogue complet : chaque ingrédient est aussi cherché auprès du serveur (la liste partagée
      // ne porte que 12 annonces par boutique). Sans réponse : les boutiques déjà connues.
      try {
        S = await cache.enrichirBoutiques(S, termesPourLignes(lines, nomFrancais(frNameOf)), { timeoutMs: 25000 });
      } catch {}
      choix = choisirPourAchat(lines, S, { mode, picks, frNameOf });
    }
    let voulues = lines;
    let deja = 0;
    const restes = new Map();
    if (suivi) {
      const exclus = new Set(out || []);
      for (const r of await suivi.reste((lines || []).filter((l) => l && !exclus.has(l.key)))) restes.set(r.key, r);
      voulues = (lines || []).filter((l) => restes.has(l.key) && restes.get(l.key).reste > 0);
      deja = [...restes.values()].filter((r) => r.reste <= 0 && r.auPanier).length;
      choix = choixRestant(choix, restes);
    }
    const { items, sansProduit } = repartirAchat(voulues, choix, out);
    const avant = await ecrireAuPanier(items);
    if (suivi && items.length)
      await suivi.noter(
        voulues.flatMap((l) => cartItemsOf(choix, [l.key]).map((item) => ({ key: l.key, q: restes.get(l.key).reste, item }))),
        avant
      );
    let m = 0;
    if (sansProduit.length && typeof envoyerALaListe === 'function') {
      try {
        const r = await envoyerALaListe(sansProduit);
        // Suivi : déjà dans la liste, donc rien de plus n'y est entré.
        if (r && (r.status === 'ok' || (r.status === 'already' && !suivi))) m = sansProduit.length;
      } catch {
        m = 0;
      }
    }
    return { n: items.length, m, ok: true, ...(suivi ? { deja } : {}) };
  } catch {
    return { n: 0, m: 0, ok: false };
  }
}

/** Produits retenus, quantités ramenées à ce qui reste à prendre ({ clé: { reste, part } }, suiviSemaine). */
export function choixRestant(chosen, restes) {
  const out = {};
  for (const [k, c] of Object.entries(chosen || {})) {
    const r = restes.get(k);
    if (!r) out[k] = c;
    else if (r.reste > 0) out[k] = r.part < 1 ? { ...c, qty: Math.ceil(c.qty * r.part - 1e-9) } : c;
  }
  return out;
}

/** Message à afficher après l'achat (clé et options, namespace menus.courses). */
export function messageAchat({ n, m, deja = 0 }) {
  if (m > 0) return { key: 'courses.orderSplit', opts: { n, m, count: m } };
  if (n > 0) return { key: 'courses.auPanier', opts: { count: n } };
  if (deja > 0) return { key: 'courses.auPanier', opts: { count: deja } };
  return { key: 'courses.rienAAcheter', opts: {} };
}

// Essentiels ajoutés en un geste à une Ma Liste vide (noms traduits : listScreen.essentiels.<clé>).
export const ESSENTIELS = ['lait', 'oeufs', 'pain', 'beurre', 'pates', 'riz', 'fruits', 'legumes'];

/**
 * Articles de Ma Liste pour les essentiels, noms vides écartés. `essentiel` (clé) et `matchNames` (nom français)
 * laissent le nom suivre la langue de l'app et trouver les produits (lib/nomArticle.js).
 */
export function articlesEssentiels(t) {
  const out = [];
  for (const k of ESSENTIELS) {
    const name = String((typeof t === 'function' ? t(`listScreen.essentiels.${k}`) : k) || '').trim();
    if (name && !out.some((a) => a.name.toLowerCase() === name.toLowerCase())) {
      const fr = NOMS_ESSENTIELS.fr[ESSENTIELS.indexOf(k)];
      out.push({ name, qty: 1, unit: 'u', essentiel: k, matchNames: [fr], matchFor: name });
    }
  }
  return out;
}
