// Listes nommées de Ma Liste, sauvegardées sur le compte (clé de synchro « listes »).
// Fonctions pures, tolérantes à tout format : jamais de levée.
//
// Format : { v: 1, listes: { <id>: { name, items: [...] } }, supprimees: { <id>: date de suppression } }.
// « Ma liste » (la liste par défaut) a sa propre synchro (services/sharedLists.js) : jamais ici.
// Une liste supprimée laisse une marque (`supprimees`) pour qu'une fusion ne la ramène pas ;
// les articles se réunissent un par un (lib/fusionListe.js : fusionnerSynchro).
import { fusionnerSynchro } from '../fusionListe';
import { estObjet, arr } from './util';

export const LISTES_MAX = 50;
export const ARTICLES_MAX = 1000;
export const SUPPRIMEES_MAX = 100;
const INTERDITES = ['__proto__', 'constructor', 'prototype'];

// Identifiant d'une liste nommée (jamais « default », jamais un nom de prototype).
export const idListeValide = (id) =>
  typeof id === 'string' && id !== '' && id !== 'default' && !INTERDITES.includes(id);

export const listesVides = () => ({ v: 1, listes: {}, supprimees: {} });

const nomListe = (n) => (typeof n === 'string' ? n.slice(0, 100) : '');

function bornerSuppressions(s) {
  const e = Object.entries(s).sort((a, b) => b[1] - a[1]).slice(0, SUPPRIMEES_MAX);
  return Object.fromEntries(e);
}

/** Valeur lisible quelle que soit sa forme : listes valides gardées, le reste ignoré. */
export function cleanListes(v) {
  const o = estObjet(v) ? v : {};
  const supprimees = {};
  if (estObjet(o.supprimees)) {
    for (const [id, t] of Object.entries(o.supprimees)) {
      const n = Number(t);
      if (idListeValide(id) && Number.isFinite(n) && n > 0) supprimees[id] = n;
    }
  }
  const listes = {};
  if (estObjet(o.listes)) {
    for (const [id, l] of Object.entries(o.listes)) {
      if (!idListeValide(id) || !estObjet(l) || supprimees[id]) continue;
      if (Object.keys(listes).length >= LISTES_MAX) break;
      listes[id] = { name: nomListe(l.name), items: arr(l.items).filter(estObjet).slice(0, ARTICLES_MAX) };
    }
  }
  return { v: 1, listes, supprimees: bornerSuppressions(supprimees) };
}

/** Forme attendue pour la synchro (valeur déjà enveloppée par le stockage). */
export const listesValides = (v) => estObjet(v);

/**
 * Réunit deux versions du compte (vrai conflit entre deux téléphones) : listes des deux côtés,
 * articles réunis, suppressions marquées respectées. Rien d'autre n'est perdu.
 * `ancien` et `recent` : la version la plus récente décide du nom et de l'ordre.
 */
export function unirListes(ancien, recent) {
  const A = cleanListes(ancien);
  const B = cleanListes(recent);
  const supprimees = { ...A.supprimees };
  for (const [id, t] of Object.entries(B.supprimees)) supprimees[id] = Math.max(supprimees[id] || 0, t);
  const listes = {};
  for (const id of new Set([...Object.keys(B.listes), ...Object.keys(A.listes)])) {
    if (supprimees[id]) continue;
    const a = A.listes[id];
    const b = B.listes[id];
    if (!a || !b) {
      listes[id] = a || b;
      continue;
    }
    listes[id] = {
      name: b.name || a.name,
      items: fusionnerSynchro(b.items, a.items, null).slice(0, ARTICLES_MAX),
    };
  }
  return cleanListes({ v: 1, listes, supprimees });
}

/**
 * Fusion de l'appareil (L), du compte (S) et de la dernière fusion de cet appareil (B, null si
 * jamais) : liste par liste, article par article. Une liste ou un article présent à la dernière
 * fusion et absent d'un côté a été supprimé de ce côté : il reste supprimé, sauf modifié de
 * l'autre côté pour les articles (règles de fusionnerSynchro). Une liste ou un article nouveau
 * d'un côté est toujours gardé. Les trois entrées sont des valeurs de cleanListes.
 */
export function fusionnerListes(L, S, B, maintenant = Date.now()) {
  const l0 = cleanListes(L);
  const s0 = cleanListes(S);
  const b0 = B ? cleanListes(B) : null;
  const supprimees = { ...s0.supprimees };
  // Listes retirées sur cet appareil depuis la dernière fusion.
  if (b0) {
    for (const id of Object.keys(b0.listes)) {
      if (!l0.listes[id]) supprimees[id] = Math.max(supprimees[id] || 0, maintenant);
    }
  }
  const listes = {};
  for (const id of new Set([...Object.keys(l0.listes), ...Object.keys(s0.listes)])) {
    if (supprimees[id]) continue;
    const l = l0.listes[id];
    const s = s0.listes[id];
    const b = b0 ? b0.listes[id] : null;
    if (!l || !s) {
      listes[id] = l || s;
      continue;
    }
    // Renommée ici depuis la dernière fusion : le nom d'ici ; sinon celui du compte.
    const name = b && l.name !== b.name ? l.name || s.name : s.name || l.name;
    listes[id] = { name, items: fusionnerSynchro(l.items, s.items, b ? b.items : null).slice(0, ARTICLES_MAX) };
  }
  return cleanListes({ v: 1, listes, supprimees });
}
