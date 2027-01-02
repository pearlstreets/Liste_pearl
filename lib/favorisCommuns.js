// Favoris communs avec Pearl Streets (même compte). L'app range les siens par NOM, Pearl Streets par id :
// fusion à trois entre l'appareil, Pearl Streets et le dernier état commun. Fonctions pures, jamais de levée.
// Échanges : services/favorisCommuns.js ; écritures : lib/favorisCompte.js.
//
// État gardé sur l'appareil, par compte et par genre :
//   commun  { id: nom }  présent des deux côtés au dernier passage
//   attente { id: nom }  ajout ou retrait parti d'ici, pas encore confirmé
//   ecartes { id: nom }  favori de là-bas caché ici : plusieurs du même nom, impossible de savoir lequel retirer
//   ids     { nom: id }  produit ou boutique réellement touché
//   refuses { id: date } ajout ignoré par le serveur, pas renvoyé avant DUREE_REFUS_MS
import { estObjet } from './menus/util';
import { GENRES, nomFavori } from './menus/favoris';

export const MAX_ENVOI = 200;
export const DUREE_REFUS_MS = 24 * 3600 * 1000;
const TABLES = ['commun', 'attente', 'ecartes', 'ids', 'refuses'];

const a = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const nomDe = (e) => {
  const n = nomFavori(e);
  return n ? n.trim() : null;
};
const nomsDe = (liste) => new Set((Array.isArray(liste) ? liste : []).map(nomDe).filter(Boolean));
const idEnvoye = (id) => (/^\d{1,15}$/.test(id) ? Number(id) : id);

export function cleanEtat(v) {
  const o = estObjet(v) ? v : {};
  const out = { v: 1, compte: typeof o.compte === 'string' ? o.compte : null };
  for (const g of GENRES) {
    const e = estObjet(o[g]) ? o[g] : {};
    out[g] = { vide: e.vide === true };
    for (const t of TABLES) out[g][t] = estObjet(e[t]) ? { ...e[t] } : {};
  }
  return out;
}

/** Réponse du serveur -> { boutiques: Map(id -> ligne), produits: Map }, ou null au moindre doute. */
export function lireFavorisServeur(corps) {
  const d = estObjet(corps) && corps.status === true && estObjet(corps.data) ? corps.data : null;
  if (!d) return null;
  const out = {};
  for (const g of GENRES) {
    if (!Array.isArray(d[g])) return null;
    out[g] = new Map();
    for (const x of d[g]) {
      // Une ligne illisible passerait pour un retrait.
      if (!estObjet(x) || (typeof x.id !== 'number' && typeof x.id !== 'string') || x.id === '') return null;
      out[g].set(String(x.id), x);
    }
  }
  return out;
}

/** Cœur touché ici : retient l'id de ce qui a été touché (`touche` : { id, name }, facultatif). */
export function noterGeste(etat, genre, avant, apres, touche) {
  const e = cleanEtat(etat);
  const [x, y] = [nomsDe(avant), nomsDe(apres)];
  const id = touche && touche.id != null && touche.id !== '' ? String(touche.id) : null;
  for (const n of [...x, ...y]) {
    if (x.has(n) && y.has(n)) continue;
    if (id && nomDe(touche.name) === n) {
      e[genre].ids[n] = id;
      delete e[genre].refuses[id];
    } else delete e[genre].ids[n];
  }
  return e;
}

/** Ajouts envoyés mais absents de la réponse : ignorés par le serveur, pas renvoyés à chaque passage. */
export function noterRefus(etat, envoi, P, maintenant = Date.now()) {
  const e = cleanEtat(etat);
  for (const g of GENRES)
    for (const id of envoi.ajouts[g].map(String)) {
      if (P[g].has(id)) continue;
      delete e[g].attente[id];
      e[g].refuses[id] = maintenant;
    }
  return e;
}

function fusionnerGenre(liste, P, avant, { chercher, lecture, maintenant }) {
  const noms = nomsDe(liste);
  // Clé absente du stockage : lecture douteuse, aucun retrait déduit (union).
  const { commun, attente, ecartes } = Array.isArray(liste) ? avant : { commun: {}, attente: {}, ecartes: {} };
  const s = { commun: {}, attente: {}, ecartes: {}, ids: { ...avant.ids }, refuses: {}, vide: false };
  for (const [id, t] of Object.entries(avant.refuses))
    if (maintenant - t < DUREE_REFUS_MS && t <= maintenant) s.refuses[id] = t;
  const alias = new Map();
  for (const [n, id] of Object.entries(s.ids)) if (noms.has(n)) alias.set(id, n);
  // Nom sous lequel `id` est rangé ici (le produit a pu changer de nom ou de langue), ou null.
  const nomIci = (id, n) => (noms.has(n) ? n : alias.get(id) || null);

  // Plus rien là-bas alors que plusieurs étaient communs : à confirmer par une seconde lecture.
  const perdus = Object.keys(commun).filter((id) => nomIci(id, commun[id]));
  if (!P.size && perdus.length > 1 && !(lecture && avant.vide))
    return { liste, etat: { ...avant, vide: lecture || avant.vide }, ajouts: [], retraits: [], relire: true };

  const ajouts = [];
  const retraits = [];
  const partis = new Set();
  const groupes = new Map();
  const envoyer = (id, n) => {
    if (a(s.refuses, id)) return;
    ajouts.push(id);
    s.attente[id] = n;
  };
  for (const [id, n] of Object.entries({ ...attente, ...commun })) {
    const ici = nomIci(id, n);
    if (ici && P.has(id)) s.commun[id] = ici;
    else if (ici && a(commun, id)) {
      // Retiré dans Pearl Streets.
      for (const x of [n, ici, alias.get(id)]) if (x) partis.add(x);
      for (const x of Object.keys(s.ids)) if (s.ids[x] === id) delete s.ids[x];
    } else if (ici) envoyer(id, ici);
    else if (P.has(id)) groupes.set(n, [...(groupes.get(n) || []), id]);
  }
  // Retirés ici. Un seul favori de ce nom : lui ; plusieurs : seulement celui qui a été touché.
  for (const [n, l] of groupes) {
    const touche = s.ids[n];
    for (const id of l) {
      if (l.length === 1 || touche === id) {
        retraits.push(id);
        s.attente[id] = n;
      } else s.ecartes[id] = n;
    }
  }
  for (const [id, n] of Object.entries(ecartes)) {
    if (!P.has(id) || a(s.commun, id) || a(s.attente, id)) continue;
    const ici = nomIci(id, n);
    if (ici) s.commun[id] = ici;
    else s.ecartes[id] = n;
  }
  // Nouveaux dans Pearl Streets. Non montrable : ni ajouté, ni pris pour un retrait.
  const recus = new Map();
  for (const [id, x] of P) {
    if (a(s.commun, id) || a(s.attente, id) || a(s.ecartes, id)) continue;
    const n = alias.get(id) || (x.visible === true ? nomDe(x.nom) : null);
    if (!n) continue;
    s.commun[id] = n;
    if (!noms.has(n) && !recus.has(n)) recus.set(n, x);
  }
  // Nouveaux ici : d'abord ce qui a été touché, puis les noms qu'un seul produit ou boutique porte.
  for (const [id, n] of alias)
    if (s.ids[n] === id && !a(s.commun, id) && !a(s.attente, id)) envoyer(id, n);
  let couverts = new Set([...Object.values(s.commun), ...Object.values(s.attente)]);
  for (const n of partis) if (couverts.has(n)) partis.delete(n);
  for (const n of noms) {
    if (couverts.has(n) || partis.has(n) || s.ids[n]) continue;
    const id = chercher(n);
    if (!id || a(s.commun, id) || a(s.attente, id)) continue;
    if (P.has(id)) s.commun[id] = n;
    else envoyer(id, n);
  }
  // Retrait parti d'ici et autre favori du même nom reçu : ce nom ne doit pas relancer l'ancien.
  for (const id of retraits)
    if (recus.has(s.attente[id])) {
      if (s.ids[s.attente[id]] === id) delete s.ids[s.attente[id]];
      delete s.attente[id];
    }
  const enAttente = new Set(Object.values(s.attente));
  for (const n of Object.keys(s.ids)) if ((!noms.has(n) || partis.has(n)) && !enAttente.has(n)) delete s.ids[n];

  const base = Array.isArray(liste) ? liste : [];
  const garde = partis.size ? base.filter((e) => !partis.has(nomDe(e))) : base;
  return { liste: garde === base && !recus.size ? liste : { garde, recus }, etat: s, ajouts, retraits };
}

const entree = (genre, x) =>
  genre === 'boutiques'
    ? x.nom
    : { name: x.nom, detail: typeof x.detail === 'string' ? x.detail : '', price: Number(x.prix) || 0, unitPrice: '' };

/**
 * L : tableaux de l'appareil, P : lireFavorisServeur, E : état gardé. chercher(genre, nom) -> id ou null.
 * `lecture` : P vient d'un GET (seul à pouvoir confirmer un vide).
 * Rend { listes, etat, envoi, relire } ; listes[g] est le tableau reçu si rien ne change, envoi null si rien à envoyer.
 */
export function fusionnerCommuns(L, P, E, { chercher = () => null, lecture = true, maintenant = Date.now() } = {}) {
  const avant = cleanEtat(E);
  const etat = { ...avant };
  const listes = {};
  const envoi = { ajouts: {}, retraits: {} };
  let reste = MAX_ENVOI;
  let relire = false;
  const prendre = (ids) => {
    const l = ids.slice(0, reste);
    reste -= l.length;
    if (l.length < ids.length) relire = true; // la suite au passage suivant
    return l.map(idEnvoye);
  };
  for (const g of GENRES) {
    const r = fusionnerGenre(L[g], P[g], avant[g], { chercher: (n) => chercher(g, n), lecture, maintenant });
    etat[g] = r.etat;
    listes[g] = r.liste && r.liste.garde ? [...r.liste.garde, ...[...r.liste.recus.values()].map((x) => entree(g, x))] : r.liste;
    envoi.ajouts[g] = prendre(r.ajouts);
    envoi.retraits[g] = prendre(r.retraits);
    if (r.relire) relire = true;
  }
  return { listes, etat, envoi: reste < MAX_ENVOI ? envoi : null, relire };
}
