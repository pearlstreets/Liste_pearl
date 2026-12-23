// Boutiques et produits favoris, sauvegardés sur le compte (clé de synchro « favoris »).
// Fonctions pures, tolérantes à tout format : jamais de levée.
//
// Format : { v: 1, boutiques: { <nom>: { u } }, produits: { <nom>: { u, detail, price, unitPrice } },
//            retraits: { boutiques: { <nom>: date }, produits: { <nom>: date } } }.
// Un favori retiré laisse une marque datée pour qu'une fusion ne le ramène pas ; remis plus tard,
// il l'emporte sur la marque. (« favorites » est une autre clé : les recettes favorites.)
import { estObjet } from './util';

export const FAVORIS_MAX = 500;
export const GENRES = ['boutiques', 'produits'];
// Favori posé avant cette sauvegarde (date inconnue) : comme le plus ancien.
const DATE_INCONNUE = 1;
const INTERDITS = ['__proto__', 'constructor', 'prototype'];

export const favorisVides = () => ({
  v: 1,
  boutiques: {},
  produits: {},
  retraits: { boutiques: {}, produits: {} },
});

const nomValide = (n) =>
  typeof n === 'string' && n.trim() !== '' && n.length <= 200 && !INTERDITS.includes(n);
const dateValide = (t) => Number.isFinite(t) && t > 0;
const texte = (v) => (typeof v === 'string' ? v.slice(0, 200) : '');

/** Nom d'une entrée enregistrée sur l'appareil (texte, ou { name }), ou null si inutilisable. */
export function nomFavori(e) {
  const n = estObjet(e) ? e.name : e;
  return nomValide(n) ? n : null;
}

const details = (genre, e) =>
  genre === 'produits'
    ? {
        detail: texte(e && e.detail),
        price: Number(e && e.price) || 0,
        unitPrice: texte(e && e.unitPrice),
      }
    : {};

// Les plus récents d'abord, puis par nom : même contenu = même texte, donc aucun envoi inutile.
const trier = (table, date) =>
  Object.fromEntries(
    Object.entries(table)
      .sort((a, b) => date(b[1]) - date(a[1]) || (a[0] < b[0] ? -1 : 1))
      .slice(0, FAVORIS_MAX)
  );

/** Valeur lisible quelle que soit sa forme. Un même nom est soit favori, soit retiré (le plus récent). */
export function cleanFavoris(v) {
  const o = estObjet(v) ? v : {};
  const out = favorisVides();
  for (const g of GENRES) {
    const ajouts = {};
    const retraits = {};
    for (const [n, t] of Object.entries((estObjet(o.retraits) && o.retraits[g]) || {}))
      if (nomValide(n) && dateValide(t)) retraits[n] = t;
    for (const [n, e] of Object.entries(estObjet(o[g]) ? o[g] : {})) {
      if (!nomValide(n) || !estObjet(e)) continue;
      const u = dateValide(e.u) ? e.u : DATE_INCONNUE;
      if (retraits[n] >= u) continue;
      delete retraits[n];
      ajouts[n] = { u, ...details(g, e) };
    }
    out[g] = trier(ajouts, (e) => e.u);
    out.retraits[g] = trier(retraits, (t) => t);
  }
  return out;
}

/** Forme attendue pour la synchro (valeur déjà enveloppée par le stockage). */
export const favorisValides = (v) => estObjet(v);

/** Deux versions du compte réunies : pour chaque nom, le geste le plus récent (ajout ou retrait). */
export function unirFavoris(ancien, recent) {
  const a = cleanFavoris(ancien);
  const b = cleanFavoris(recent);
  const out = favorisVides();
  for (const g of GENRES) {
    out[g] = { ...a[g] };
    for (const [n, e] of Object.entries(b[g])) if (!out[g][n] || out[g][n].u <= e.u) out[g][n] = e;
    out.retraits[g] = { ...a.retraits[g] };
    for (const [n, t] of Object.entries(b.retraits[g]))
      out.retraits[g][n] = Math.max(out.retraits[g][n] || 0, t);
  }
  return cleanFavoris(out);
}

/**
 * Fusion de l'appareil (L : { boutiques: [...], produits: [...] }, tableaux enregistrés), du compte (S)
 * et de la dernière fusion de cet appareil (B, null si jamais). Nouveau ici : ajouté, daté de maintenant
 * (date inconnue sans dernière fusion). Présent à la dernière fusion et absent d'ici : retiré ici.
 * `marquer` faux (aucun compte rattaché) : un retrait ne laisse pas de marque, il ne concerne que l'appareil.
 */
export function fusionnerFavoris(L, S, B, { maintenant = Date.now(), marquer = true } = {}) {
  const compte = cleanFavoris(S);
  const base = B ? cleanFavoris(B) : null;
  const out = cleanFavoris(S);
  for (const g of GENRES) {
    const ici = new Map();
    for (const e of Array.isArray(L && L[g]) ? L[g] : []) {
      const n = nomFavori(e);
      if (n && !ici.has(n)) ici.set(n, e);
    }
    for (const [n, e] of ici) {
      if (compte[g][n]) continue;
      const retire = compte.retraits[g][n] || 0;
      const connu = base && base[g][n];
      if (connu && retire) continue; // retiré sur un autre téléphone
      let u = connu ? connu.u : base ? maintenant : DATE_INCONNUE;
      // Remis ici alors que le retrait était déjà connu : l'ajout est le dernier geste.
      if (!connu && retire && base && base.retraits[g][n] === retire) u = Math.max(u, retire + 1);
      if (retire >= u || Object.keys(out[g]).length >= FAVORIS_MAX) continue;
      delete out.retraits[g][n];
      out[g][n] = { u, ...details(g, e) };
    }
    for (const n of Object.keys(base ? base[g] : {})) {
      const c = compte[g][n];
      if (ici.has(n) || !c || c.u > base[g][n].u) continue; // absent du compte, ou remis ailleurs depuis
      delete out[g][n];
      if (marquer) out.retraits[g][n] = Math.max(maintenant, c.u + 1);
    }
  }
  return cleanFavoris(out);
}

/**
 * Tableau de l'appareil après fusion (R) : favoris retirés enlevés, favoris reçus ajoutés à la suite.
 * Les entrées gardées ne sont pas réécrites (ancien format compris). Rend le même tableau si rien ne change.
 */
export function appliquerFavoris(liste, R, genre) {
  const arr = Array.isArray(liste) ? liste : [];
  const garde = arr.filter((e) => !R.retraits[genre][nomFavori(e)]);
  const noms = new Set(garde.map(nomFavori));
  const recus = Object.entries(R[genre])
    .filter(([n]) => !noms.has(n))
    .sort((a, b) => a[1].u - b[1].u)
    .map(([n, e]) => (genre === 'produits' ? { name: n, ...details(genre, e) } : n));
  return garde.length === arr.length && !recus.length ? arr : [...garde, ...recus];
}
