// Recherche globale de l'accueil : une seule barre qui cherche à la fois dans les articles des
// boutiques en cache, les boutiques, les recettes et les exercices Muscu.
// Logique pure (recherche, regroupement par section, recherches récentes, ajout à Ma Liste)
// et petites passerelles vers le stockage et les autres onglets. Ne lève jamais vers l'écran.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { normaliserTexte, aplatirProduits } from './rayons';
import { KEY_ACTIVE_LIST, DEFAULT_LIST_ID, loadListItems, persistActiveItems } from './listStore';

export const SECTIONS = ['produits', 'boutiques', 'recettes', 'exercices'];
export const MAX_PAR_SECTION = 4;
export const MAX_RECENTS = 8;
export const DELAI_ANTI_REBOND_MS = 250;
export const CLE_RECENTS = 'PEARL_LIST_RECHERCHES_RECENTES';
const KEY_LISTS = 'SG_LISTS';

const mots = (q) => normaliserTexte(q).split(' ').filter(Boolean);

/**
 * Score d'un texte pour les mots demandés : -1 si un mot manque, sinon 3 (le nom commence par la
 * requête), 2 (un mot du nom commence par chaque mot), 1 (contenu ailleurs).
 */
export function scoreTexte(nom, autres, requete) {
  const ws = mots(requete);
  if (!ws.length) return -1;
  const n = normaliserTexte(nom);
  const tout = `${n} ${(Array.isArray(autres) ? autres : []).map(normaliserTexte).join(' ')}`;
  if (!ws.every((w) => tout.includes(w))) return -1;
  if (n.startsWith(ws.join(' '))) return 3;
  const motsNom = n.split(' ');
  if (ws.every((w) => motsNom.some((m) => m.startsWith(w)))) return 2;
  return 1;
}

const trier = (liste) => liste.sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.v);

/* ------------------------------ articles ------------------------------ */

/**
 * Mots d'un texte pour la recherche d'articles : minuscules, sans accents, ligatures dépliées
 * (œ -> oe, æ -> ae), ponctuation (apostrophes, tirets, parenthèses…) comme séparateur.
 */
export function motsArticle(texte) {
  return normaliserTexte(
    String(texte || '')
      .replace(/œ/gi, 'oe')
      .replace(/æ/gi, 'ae')
  )
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean);
}

/** Forme au singulier tolérante (laits -> lait, oeufs -> oeuf, choux -> chou) ; mots courts gardés. */
export function singulier(mot) {
  const m = String(mot || '');
  return m.length > 3 && /[sx]$/.test(m) ? m.slice(0, -1) : m;
}

// 2 : même mot (pluriel toléré) ; 1 : le mot commence par la saisie (frappe en cours) ; 0 : non.
function accordMot(motTexte, motDemande) {
  const a = singulier(motTexte);
  const b = singulier(motDemande);
  if (a === b || motTexte === motDemande) return 2;
  if (motTexte.startsWith(motDemande) || a.startsWith(b)) return 1;
  return 0;
}

// Meilleur accord de chaque mot demandé dans `motsTexte` ; null si un mot ne correspond à aucun.
function accords(motsTexte, motsDemande) {
  const out = [];
  for (const d of motsDemande) {
    let best = 0;
    for (const m of motsTexte) {
      const v = accordMot(m, d);
      if (v > best) best = v;
      if (best === 2) break;
    }
    if (!best) return null;
    out.push(best);
  }
  return out;
}

/**
 * Pertinence d'un article pour une demande (mots déjà découpés) : seuls le nom et le rayon
 * (sous-catégorie) comptent, jamais la description ni la boutique (« plaît » contient « lait »).
 * Chaque mot demandé doit être un mot du texte ou son début.
 * 6 nom commençant par la demande, mots entiers · 5 mots entiers du nom ·
 * 4 nom commençant par la demande (frappe en cours) · 3 débuts de mots du nom · 2 mots entiers nom + rayon ·
 * 1 débuts de mots nom + rayon · -1 sans rapport.
 */
export function scoreArticle(produit, motsDemande) {
  if (!produit || !Array.isArray(motsDemande) || !motsDemande.length) return -1;
  const nom = motsArticle(produit.name);
  const dansNom = accords(nom, motsDemande);
  if (dansNom) {
    const entiers = dansNom.every((v) => v === 2);
    const debut = motsDemande.every((d, i) => nom[i] != null && accordMot(nom[i], d) > 0);
    if (entiers) return debut ? 6 : 5;
    return debut ? 4 : 3;
  }
  const tout = accords(nom.concat(motsArticle(produit.subcategory)), motsDemande);
  if (!tout) return -1;
  return tout.every((v) => v === 2) ? 2 : 1;
}

/**
 * Articles des boutiques (cache) qui correspondent vraiment à la recherche (voir scoreArticle),
 * les plus pertinents d'abord ; plusieurs demandes possibles séparées par des virgules.
 * Un seul résultat par nom (le plus pertinent, avec le nombre de boutiques qui le proposent et le
 * prix le plus bas). Rien de pertinent -> [] (la section disparaît, jamais de résultats de remplissage).
 */
export function chercherArticles(boutiques, requete) {
  const demandes = String(requete || '')
    .split(',')
    .map(motsArticle)
    .filter((d) => d.length);
  if (!demandes.length) return [];
  const notes = [];
  aplatirProduits(boutiques).forEach((p, i) => {
    let s = -1;
    for (const d of demandes) s = Math.max(s, scoreArticle(p, d));
    if (s >= 0) notes.push({ v: p, s, i });
  });
  const trouves = trier(notes);
  const parNom = new Map();
  const out = [];
  for (const p of trouves) {
    const k = normaliserTexte(p.name);
    const deja = parNom.get(k);
    if (deja) {
      deja.nbBoutiques += 1;
      if (Number(p.price) < deja.prixMin) deja.prixMin = Number(p.price);
      continue;
    }
    const r = { ...p, nbBoutiques: 1, prixMin: Number(p.price) || 0 };
    parNom.set(k, r);
    out.push(r);
  }
  return out;
}

/** Boutiques dont le nom (puis l'adresse) correspond. */
export function chercherBoutiques(boutiques, requete) {
  const out = [];
  (Array.isArray(boutiques) ? boutiques : []).forEach((b, i) => {
    if (!b || b.id == null || !b.name) return;
    const s = scoreTexte(b.name, [b.address], requete);
    if (s >= 0) out.push({ v: b, s, i });
  });
  return trier(out);
}

/**
 * Exercices Muscu dont le nom traduit (ou le muscle) correspond.
 * nomDe(id) / muscleDe(muscle) : libellés traduits.
 */
export function chercherExercices(exercices, requete, nomDe, muscleDe) {
  const nom = typeof nomDe === 'function' ? nomDe : (id) => id;
  const muscle = typeof muscleDe === 'function' ? muscleDe : (m) => m;
  const out = [];
  (Array.isArray(exercices) ? exercices : []).forEach((x, i) => {
    if (!x || !x.id) return;
    let libelle = '';
    let groupe = '';
    try {
      libelle = String(nom(x.id) || x.id);
      groupe = String(muscle(x.muscle) || '');
    } catch {
      libelle = x.id;
    }
    const s = scoreTexte(libelle, [groupe], requete);
    if (s >= 0) out.push({ v: { ...x, libelle, groupe }, s, i });
  });
  return trier(out);
}

/**
 * Regroupe les résultats par section, dans l'ordre de SECTIONS, sections vides retirées.
 * resultats : { produits:[], boutiques:[], recettes:[], exercices:[] } ; totaux : { recettes: n } facultatif
 * (une section peut compter plus de résultats que ceux fournis).
 * -> [{ cle, items (max premiers), total, plus }]
 */
export function grouperResultats(resultats, max = MAX_PAR_SECTION, totaux = {}) {
  const r = resultats && typeof resultats === 'object' ? resultats : {};
  const t = totaux && typeof totaux === 'object' ? totaux : {};
  const n = max > 0 ? Math.floor(max) : MAX_PAR_SECTION;
  const out = [];
  for (const cle of SECTIONS) {
    const liste = Array.isArray(r[cle]) ? r[cle] : [];
    const total = Math.max(liste.length, Number(t[cle]) > 0 ? Math.floor(Number(t[cle])) : 0);
    if (!total) continue;
    out.push({ cle, items: liste.slice(0, n), total, plus: total > n });
  }
  return out;
}

/* ------------------------------ recherches récentes ------------------------------ */

/** Lecture tolérante du stockage : tableau de chaînes non vides, au plus MAX_RECENTS. */
export function lireRecents(brut) {
  let v = brut;
  if (typeof brut === 'string') {
    try {
      v = JSON.parse(brut);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) {
    if (typeof x !== 'string' || !x.trim()) continue;
    if (out.some((y) => normaliserTexte(y) === normaliserTexte(x))) continue;
    out.push(x.trim());
    if (out.length >= MAX_RECENTS) break;
  }
  return out;
}

/** Ajoute une recherche en tête (doublon insensible à la casse et aux accents retiré), au plus `max`. */
export function ajouterRecent(liste, requete, max = MAX_RECENTS) {
  const q = String(requete || '')
    .trim()
    .replace(/\s+/g, ' ');
  const base = lireRecents(liste);
  if (!q) return base;
  const k = normaliserTexte(q);
  return [q, ...base.filter((x) => normaliserTexte(x) !== k)].slice(0, max > 0 ? max : MAX_RECENTS);
}

/** Retire une recherche récente. */
export function retirerRecent(liste, requete) {
  const k = normaliserTexte(requete);
  return lireRecents(liste).filter((x) => normaliserTexte(x) !== k);
}

export async function chargerRecents() {
  try {
    return lireRecents(await AsyncStorage.getItem(CLE_RECENTS));
  } catch {
    return [];
  }
}

// Déconnexion ou suppression du compte (USER_DATA_CLEARED, émis après clearLocalUserData) : les
// recherches récentes ne passent jamais au compte suivant d'un téléphone partagé.
try {
  if (DeviceEventEmitter && typeof DeviceEventEmitter.addListener === 'function') {
    DeviceEventEmitter.addListener('USER_DATA_CLEARED', () => {
      Promise.resolve()
        .then(() => AsyncStorage.removeItem(CLE_RECENTS))
        .catch(() => {});
    });
  }
} catch {
  // sans émetteur : rien à faire
}

export async function enregistrerRecents(liste) {
  try {
    const l = lireRecents(liste);
    if (l.length) await AsyncStorage.setItem(CLE_RECENTS, JSON.stringify(l));
    else await AsyncStorage.removeItem(CLE_RECENTS);
  } catch {}
}

/* ------------------------------ ajout à Ma Liste ------------------------------ */

const nouvelId = () => String(Date.now()) + Math.random().toString(36).slice(2);

/**
 * Ajoute un article par son nom (même règle que la liste : même nom et même unité, on additionne ;
 * un article barré redevient à acheter avec 1). -> { items, ajoute (nouvel article), qty }
 */
export function ajouterArticle(items, nom, idGen = nouvelId) {
  const base = (Array.isArray(items) ? items : []).filter((x) => x && typeof x === 'object');
  const n = String(nom || '').trim();
  if (!n) return { items: base, ajoute: false, qty: 0 };
  const k = n.toLowerCase();
  const idx = base.findIndex(
    (b) =>
      String(b.name || '')
        .trim()
        .toLowerCase() === k && (b.unit || 'u') === 'u'
  );
  if (idx >= 0) {
    const qty = (base[idx].crossed ? 0 : Number(base[idx].qty) || 1) + 1;
    const out = [...base];
    // Déjà acheté : nouvel achat, plus confié à la personne de la fois d'avant.
    const { assigne, ...reste } = base[idx];
    out[idx] = { ...reste, ...(assigne != null && !base[idx].crossed ? { assigne } : {}), qty, crossed: false, selected: true, ...(base[idx].crossed ? { crossedAt: Date.now() } : {}) };
    return { items: out, ajoute: false, qty };
  }
  return {
    items: [...base, { id: idGen(), name: n, qty: 1, unit: 'u', crossed: false, selected: true }],
    ajoute: true,
    qty: 1,
  };
}

const estPartagee = (l) =>
  !!l && (l.shared === true || l.readOnly === true || l.share_id != null || l.shareId != null);

/**
 * Ajoute un article à la liste active (jamais une liste partagée avec moi, jamais une liste illisible).
 * -> 'ok' | 'partagee' | 'illisible' | 'vide' | 'erreur'
 */
export async function ajouterALaListe(nom) {
  if (!String(nom || '').trim()) return 'vide';
  try {
    const actif = (await AsyncStorage.getItem(KEY_ACTIVE_LIST)) || DEFAULT_LIST_ID;
    let reg = [];
    try {
      const v = JSON.parse((await AsyncStorage.getItem(KEY_LISTS)) || 'null');
      reg = Array.isArray(v) ? v : [];
    } catch {
      reg = [];
    }
    if (estPartagee(reg.find((l) => l && String(l.id) === String(actif)))) return 'partagee';
    const cur = await loadListItems(actif, actif);
    if (!cur.ok) return 'illisible';
    const r = ajouterArticle(cur.items, nom);
    await persistActiveItems(actif, r.items);
    try {
      DeviceEventEmitter.emit('LISTS_UPDATED');
    } catch {}
    return 'ok';
  } catch {
    return 'erreur';
  }
}

/* ------------------------------ ouverture dans Menus ------------------------------ */

// Fiche demandée depuis la recherche ({ type: 'recette' | 'exercice', id }) : l'onglet Menus peut ne pas
// être monté, la demande est gardée jusqu'à ce qu'il la prenne (même principe que lib/openShop.js).
// Elle expire après DUREE_FICHE_MS : jamais d'ouverture tardive hors contexte.
export const EVENEMENT_OUVRIR_FICHE = 'RECHERCHE_GLOBALE_OUVRIR_FICHE';
export const DUREE_FICHE_MS = 5000;
let ficheEnAttente = null;

export function demanderFiche(type, id, maintenant = Date.now()) {
  if ((type !== 'recette' && type !== 'exercice') || !id) return false;
  ficheEnAttente = { type, id: String(id), le: maintenant };
  try {
    DeviceEventEmitter.emit(EVENEMENT_OUVRIR_FICHE);
  } catch {}
  return true;
}

/** Rend la fiche demandée (filtrée par type si donné) et l'oublie ; null sinon. */
export function prendreFiche(type, maintenant = Date.now()) {
  const f = ficheEnAttente;
  if (!f) return null;
  if (maintenant - f.le > DUREE_FICHE_MS) {
    ficheEnAttente = null;
    return null;
  }
  if (type && f.type !== type) return null;
  ficheEnAttente = null;
  return { type: f.type, id: f.id };
}

/** Abonnement de l'onglet Menus ; renvoie la fonction de désabonnement. */
export function surFicheDemandee(fn) {
  const sub = DeviceEventEmitter.addListener(EVENEMENT_OUVRIR_FICHE, fn);
  return () => sub.remove();
}
