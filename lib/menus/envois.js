// Registre de ce que les Menus ont déjà fait partir (listes et panier), par liste et par semaine. Pur, sans
// stockage. Sauvegardé sur le compte : un autre téléphone ou une réinstallation ne renvoie pas deux fois.
// { '<liste>@<lundi>': { n, x, b, p, a, h, r, plats } }, et '<PANIER>@<lundi>' pour les achats par le panier :
//   n, x  { clé: quantité } envoyée / retirée au total : compteurs qui ne font que monter, donc une fusion prend le
//         plus grand des deux côtés sans jamais additionner ; envoyé = n - x
//   b     quantité achetée puis effacée de la liste (« Vider les achetés »)
//   p     quantité payée par le panier
//   a     repris de l'ancien registre MENUS_SENT_PACKS
//   h     { recette: { clé: quantité } } recettes envoyées alors qu'elles n'étaient pas au menu
//   r     { clé: [recettes du menu qui la demandent] }
//   plats { u, l: { repas: [recette, accompagnement] } } repas dont les ingrédients sont partis
// Quantités en paquets (pièces), sauf ligne libre pesée ou mesurée : en grammes ou millilitres (unitesDe).
import { estObjet, arr } from './util';
import { buildShoppingList, cookingMeals, sideMeals } from './shopping';
import { recipePortionScale } from './needs';

export const PANIER = 'panier';
const COMPTEURS = ['n', 'x', 'b', 'p', 'a'];
const SEMAINES_MAX = 3;
const INTERDITES = ['__proto__', 'constructor', 'prototype'];

export const cleEnvoi = (listId, week) => `${listId}@${week || ''}`;
const semaineDe = (cle) => cle.slice(cle.lastIndexOf('@') + 1);

/** Ligne libre pesée ou mesurée : comptée en g ou ml (sinon en paquets). */
export const auPoids = (l) =>
  !!l && !!l.free && !l.noQty && (l.unit === 'g' || l.unit === 'ml') && Number(l.qty) > 0;
export const unitesDe = (l) =>
  auPoids(l) ? Number(l.qty) : Math.max(1, Math.round(Number(l && l.packs) || 1));
/** Ligne réduite à `n` unités. */
export const reduire = (l, n) => (auPoids(l) ? { ...l, packs: 1, qty: n } : { ...l, packs: n });

const compteurs = (v) => {
  const out = {};
  if (estObjet(v))
    for (const [k, n] of Object.entries(v)) {
      const x = Math.round(Number(n));
      if (!INTERDITES.includes(k) && Number.isFinite(x) && x > 0) out[k] = x;
    }
  return out;
};
const plusGrand = (a, b) => {
  const out = { ...a };
  for (const [k, n] of Object.entries(b)) out[k] = Math.max(out[k] || 0, n);
  return out;
};
const reunis = (a, b) => [...new Set([...a, ...b])].sort();

function cleanEntree(e) {
  const v = estObjet(e) ? e : {};
  const out = {};
  for (const c of COMPTEURS) out[c] = compteurs(v[c]);
  out.h = {};
  if (estObjet(v.h))
    for (const [id, m] of Object.entries(v.h)) {
      const c = compteurs(m);
      if (!INTERDITES.includes(id) && Object.keys(c).length) out.h[id] = c;
    }
  out.r = {};
  if (estObjet(v.r))
    for (const [k, l] of Object.entries(v.r)) {
      const ids = reunis(
        arr(l).filter((x) => typeof x === 'string' && x),
        []
      );
      if (!INTERDITES.includes(k) && ids.length) out.r[k] = ids;
    }
  out.plats = { u: 0, l: {} };
  if (estObjet(v.plats)) {
    out.plats.u = Number(v.plats.u) > 0 ? Math.floor(Number(v.plats.u)) : 0;
    if (estObjet(v.plats.l))
      for (const [k, l] of Object.entries(v.plats.l))
        if (/^[0-6]-[a-z]+$/.test(k) && Array.isArray(l))
          out.plats.l[k] = [l[0], l[1]].map((x) => (typeof x === 'string' ? x : ''));
  }
  return out;
}

/** Registre assaini : au plus SEMAINES_MAX semaines par liste, les plus récentes. */
export function cleanEnvois(v) {
  const out = {};
  if (!estObjet(v)) return out;
  const parListe = {};
  for (const k of Object.keys(v).filter((x) => x.includes('@') && estObjet(v[x]))) {
    const id = k.slice(0, k.lastIndexOf('@'));
    if (!INTERDITES.includes(id)) (parListe[id] = parListe[id] || []).push(k);
  }
  for (const cles of Object.values(parListe))
    for (const k of cles
      .sort((a, b) => (semaineDe(a) < semaineDe(b) ? 1 : -1))
      .slice(0, SEMAINES_MAX))
      out[k] = cleanEntree(v[k]);
  return out;
}

/** Fusion de deux registres : jamais d'addition, l'ordre des deux côtés ne change rien. */
export function unirEnvois(v1, v2) {
  const a = cleanEnvois(v1);
  const b = cleanEnvois(v2);
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = cleanEntree(a[k]);
    const y = cleanEntree(b[k]);
    const e = {};
    for (const c of COMPTEURS) e[c] = plusGrand(x[c], y[c]);
    e.h = { ...x.h };
    for (const [id, m] of Object.entries(y.h)) e.h[id] = plusGrand(e.h[id] || {}, m);
    e.r = { ...x.r };
    for (const [cle, ids] of Object.entries(y.r)) e.r[cle] = reunis(e.r[cle] || [], ids);
    const recent =
      x.plats.u !== y.plats.u
        ? x.plats.u > y.plats.u
        : JSON.stringify(x.plats.l) >= JSON.stringify(y.plats.l);
    e.plats = recent ? x.plats : y.plats;
    out[k] = e;
  }
  return cleanEnvois(out);
}

/** Entrée d'une liste pour une semaine. `ancien` : { clé: paquets } de MENUS_SENT_PACKS, repris une seule fois. */
export function entreeDe(envois, listId, week, ancien) {
  const k = cleEnvoi(listId, week);
  const e = estObjet(envois) && estObjet(envois[k]) ? envois[k] : null;
  return cleanEntree(e || { a: ancien });
}

// Quantité encore comptée comme envoyée pour une ligne : menus, recettes seules devenues du menu, ancien registre.
function envoye(entree, l) {
  const k = l.key;
  let n = Math.max(0, (entree.n[k] || 0) - (entree.x[k] || 0));
  for (const id of arr(l.usedIn)) n += (entree.h[id] && entree.h[id][k]) || 0;
  if (entree.a[k]) n += auPoids(l) ? unitesDe(l) : entree.a[k];
  return n;
}

/**
 * Article de la liste qui répond à une ligne : même clé (encore à acheter d'abord), sinon même nom.
 */
export function articleDe(items, l, nom) {
  const L = arr(items).filter(estObjet);
  const n = String(nom || l.key)
    .trim()
    .toLowerCase();
  const memeCle = L.filter((b) => b.menusKey === l.key);
  const memeNom = L.filter(
    (b) =>
      String(b.name || '')
        .trim()
        .toLowerCase() === n
  );
  return (
    memeCle.find((b) => !b.crossed) ||
    memeNom.find((b) => !b.crossed) ||
    memeCle[0] ||
    memeNom[0] ||
    null
  );
}

const enPlace = (item, week) =>
  item && estObjet(item.menusEnvoi) && item.menusEnvoi.w === week ? item.menusEnvoi : null;

/** Quantité de la ligne déjà dans la liste, achetée ou non. Effacée sans avoir été achetée : ne compte plus. */
export function dejaEnListe(entree, l, item, week) {
  const n = envoye(entree, l);
  const achete = Math.min(n, entree.b[l.key] || 0);
  if (!item) return achete;
  const e = enPlace(item, week);
  return Math.max(n, (e && Number(e.c)) || 0);
}

/** Quantité de la ligne déjà achetée d'après la liste (cochée, ou cochée puis effacée). */
export function dejaAchete(entree, l, item, week) {
  if (item && item.crossed) return dejaEnListe(entree, l, item, week);
  return Math.min(envoye(entree, l), entree.b[l.key] || 0);
}

/**
 * Reste à prendre d'une ligne. `besoin` : quantité voulue par les repas de la semaine, ceux déjà passés et
 * achetés compris (ce qu'ils ont consommé n'est pas disponible) ; absent = la ligne elle-même.
 * `prevu` : pour une recette seule, quantité que le menu prévoit pour elle ; au-delà, portions en plus.
 */
export function resteAPrendre(l, deja, besoin, prevu) {
  const q = unitesDe(l);
  const total = besoin === undefined ? q : besoin;
  const enPlus = prevu === undefined ? 0 : Math.max(0, q - prevu);
  return Math.max(0, Math.min(q, total + enPlus - deja));
}

/** Note un envoi réussi : parts = [{ l, deja, ajout }], plats = repas achetés, racines = { clé: [recettes] }. */
export function noterEnvoi(entree, { parts, plats, racines, maintenant }) {
  const e = cleanEntree(entree);
  for (const { l, deja, ajout } of arr(parts)) {
    const k = l.key;
    // Ce qui ne compte plus (effacé de la liste sans achat) sort du registre avant l'ajout.
    const net = Math.max(0, (e.n[k] || 0) - (e.x[k] || 0));
    if (net > deja) e.x[k] = (e.x[k] || 0) + net - deja;
    else if (net < deja) e.n[k] = (e.n[k] || 0) + deja - net;
    delete e.a[k];
    for (const id of arr(l.usedIn)) if (e.h[id]) delete e.h[id][k];
    e.n[k] = (e.n[k] || 0) + ajout;
    if (racines && racines[k]) e.r[k] = reunis(e.r[k] || [], racines[k]);
  }
  if (estObjet(plats)) e.plats = { u: Math.max(maintenant || 0, e.plats.u + 1), l: plats };
  return cleanEntree(e);
}

/** Recettes du menu qui demandent chaque ligne (une recette maison « Je le fais » est ramenée au plat). */
export function racinesDe(lines, made) {
  const parRecette = new Map();
  for (const m of arr(made))
    parRecette.set(m.recipeId, [...(parRecette.get(m.recipeId) || []), ...arr(m.usedIn)]);
  const remonter = (id, vus) => {
    if (vus.has(id)) return [];
    vus.add(id);
    // La recette maison peut aussi être un plat du menu : elle compte alors pour elle-même.
    return [id, ...(parRecette.get(id) || []).flatMap((x) => remonter(x, vus))];
  };
  const out = {};
  for (const l of arr(lines))
    out[l.key] = reunis(
      arr(l.usedIn).flatMap((id) => remonter(id, new Set())),
      []
    );
  return out;
}

/**
 * Besoins du menu : repas à partir de `depuis`, plus les repas passés ou préparés déjà achetés (`garder` : plats du registre).
 * -> { voulu: { clé: quantité }, plats: { repas: [recette, accompagnement] }, complet }
 * complet = false : une recette n'est pas lisible, rien ne doit être retiré sur ce calcul.
 */
export function besoinsDuPlan({ garder, depuis = 0, ...args }) {
  const jours = { depuis, garder: estObjet(garder) ? garder : {} };
  const sh = buildShoppingList({ ...args, ...jours, includePantry: true });
  const voulu = {};
  for (const l of sh.lines) voulu[l.key] = unitesDe(l);
  const plats = {};
  for (const c of cookingMeals(args.plan, args.profile, jours))
    plats[c.meal.key] = [c.recipeId, ''];
  for (const s of sideMeals(args.plan, args.profile, jours)) {
    const k = s.meal.key;
    plats[k] = [plats[k] ? plats[k][0] : '', s.sideId];
  }
  return { voulu, plats, complet: sh.missingRecipes.length === 0 };
}

const compter = (plats) => {
  const out = {};
  for (const l of Object.values(plats || {}))
    for (const id of l) if (id) out[id] = (out[id] || 0) + 1;
  return out;
};

/**
 * Plats remplacés ou retirés depuis l'envoi : leurs ingrédients quittent la liste, pour la part venue des menus
 * et devenue inutile. Jamais un article coché, renommé, diminué à la main, ni la quantité ajoutée par la personne.
 * -> { items, entree, n } (n = nombre d'articles touchés) ou null s'il n'y a rien à faire.
 */
export function retraits({ entree, items, besoins, week, maintenant }) {
  if (!besoins || !besoins.complet) return null;
  const avant = compter(entree.plats.l);
  const apres = compter(besoins.plats);
  const perdus = Object.keys(avant).filter((id) => avant[id] > (apres[id] || 0));
  if (!perdus.length) return null;
  const e = cleanEntree(entree);
  let out = arr(items);
  let n = 0;
  for (const [k, ids] of Object.entries(e.r)) {
    if (!ids.some((id) => perdus.includes(id))) continue;
    const surplus = Math.max(0, (e.n[k] || 0) - (e.x[k] || 0)) - (besoins.voulu[k] || 0);
    if (!(surplus > 0)) continue;
    const it = out.find(
      (x) => estObjet(x) && x.menusKey === k && !x.crossed && (x.unit || 'u') === 'u'
    );
    const s = enPlace(it, week);
    if (!s || s.nom !== it.name || !(Number(it.qty) >= s.t)) continue;
    let pris;
    let qty;
    if (s.g) {
      // Quantité libre : l'article reste à 1, ses grammes sont dans le détail. Retiré seulement en entier.
      if (besoins.voulu[k] || (it.menusPack && Number(it.menusPack.qty) > s.g)) continue;
      pris = surplus;
      qty = Number(it.qty) - s.t;
    } else {
      pris = Math.min(surplus, Number(s.q) || 0);
      qty = Number(it.qty) - pris;
    }
    if (!(pris > 0)) continue;
    e.x[k] = (e.x[k] || 0) + pris;
    n += 1;
    if (qty > 0) {
      const suite = {
        ...s,
        t: qty,
        q: s.g ? 0 : s.q - pris,
        c: Math.max(0, (Number(s.c) || 0) - pris),
      };
      delete suite.g;
      out = out.map((x) => (x === it ? { ...it, qty, menusEnvoi: suite } : x));
    } else out = out.filter((x) => x !== it);
  }
  e.plats = { u: Math.max(maintenant || 0, e.plats.u + 1), l: besoins.plats };
  return { items: out, entree: cleanEntree(e), n };
}

/** Portions qu'une recette occupe dans les repas à acheter du menu (0 = pas au menu). */
export function portionsAuPlan(plan, profile, recipe, depuis = 0) {
  if (!recipe) return 0;
  const jours = { depuis };
  const plats = cookingMeals(plan, profile, jours).filter((c) => c.recipeId === recipe.id);
  const cotes = sideMeals(plan, profile, jours).filter((s) => s.sideId === recipe.id);
  const echelle = plats.length ? recipePortionScale(profile, recipe) : 1;
  return (
    plats.reduce((a, c) => a + c.persons * echelle, 0) + cotes.reduce((a, c) => a + c.persons, 0)
  );
}
