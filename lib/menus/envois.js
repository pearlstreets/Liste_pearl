// Registre de ce que les Menus ont déjà fait partir (listes et panier), par liste et par semaine. Pur, sans
// stockage. Sauvegardé sur le compte : un autre téléphone ou une réinstallation ne renvoie pas deux fois.
// { '<liste>@<lundi>': { n, x, b, p, a, h, r, plats } }, et '<PANIER>@<lundi>' pour les achats par le panier :
//   n, x  { clé: quantité } envoyée / retirée au total : compteurs qui ne font que monter, donc une fusion prend le
//         plus grand des deux côtés sans jamais additionner ; envoyé = n - x
//   b     quantité achetée puis effacée de la liste (« Vider les achetés »)
//   p, y  quantité payée par le panier / rendue par une commande annulée ou remboursée ; acheté = p - y
//   a     repris de l'ancien registre MENUS_SENT_PACKS ; ax = clés déjà reprises dans n
//   h     { recette: { clé: quantité } } recettes envoyées alors qu'elles n'étaient pas au menu ; hx = part déjà
//         reprise dans n. Rien n'est effacé : une fusion avec un registre plus ancien le ferait revenir.
//   d, f  { clé: date } ingrédient d'un plat remplacé, encore à retirer de la liste / traité ; en attente si d > f
//   r     { clé: [recettes du menu qui la demandent] }
//   plats { u, l: { repas: [recette, accompagnement, portions du plat, portions de l'accompagnement] } } repas dont les
//         ingrédients sont partis. Portions absentes ou null (registre d'une version d'avant) : inconnues, rien n'est
//         retiré sur elles.
// Quantités en paquets (pièces), sauf ligne libre pesée ou mesurée : en grammes ou millilitres (unitesDe).
import { estObjet, arr, estNombre, round2, indexRecipes } from './util';
import { buildShoppingList, cookingMeals, sideMeals } from './shopping';
import { recipePortionScale, portionTarget } from './needs';

export const PANIER = 'panier';
const COMPTEURS = ['n', 'x', 'b', 'p', 'y', 'a', 'ax', 'd', 'f'];
const PAR_RECETTE = ['h', 'hx'];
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
const portion = (x) => (estNombre(x) && x >= 0 ? round2(x) : null);
// Repas du registre : [recette, accompagnement], suivis de leurs portions si l'une des deux est connue.
const repasNote = (l) => {
  const ids = [l[0], l[1]].map((x) => (typeof x === 'string' ? x : ''));
  const p = ids.map((id, i) => (id ? portion(l[i + 2]) : null));
  return p[0] === null && p[1] === null ? ids : [...ids, ...p];
};

function cleanEntree(e) {
  const v = estObjet(e) ? e : {};
  const out = {};
  for (const c of COMPTEURS) out[c] = compteurs(v[c]);
  for (const h of PAR_RECETTE) {
    out[h] = {};
    if (estObjet(v[h]))
      for (const [id, m] of Object.entries(v[h])) {
        const c = compteurs(m);
        if (!INTERDITES.includes(id) && Object.keys(c).length) out[h][id] = c;
      }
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
          out.plats.l[k] = repasNote(l);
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

const compter = (plats) => {
  const out = {};
  for (const l of Object.values(plats || {}))
    for (const id of l.slice(0, 2)) if (id) out[id] = (out[id] || 0) + 1;
  return out;
};
// Portions de chaque recette : { id: total, ou null si l'un de ses repas n'a pas de portions connues }.
const totalPortions = (plats) => {
  const out = {};
  for (const l of Object.values(plats || {}))
    for (const i of [0, 1]) {
      const id = l[i];
      if (!id) continue;
      const p = portion(l[i + 2]);
      out[id] = p === null || out[id] === null ? null : (out[id] || 0) + p;
    }
  return out;
};
// Recettes toujours au menu mais pour moins de portions qu'à l'envoi : { id: portions d'avant / portions voulues }.
const portionsEnMoins = (avant, apres, perdus) => {
  const a = totalPortions(avant);
  const b = totalPortions(apres);
  const out = {};
  for (const id of Object.keys(a))
    if (!perdus.includes(id) && a[id] > 0 && b[id] > 0 && b[id] < a[id] - 0.02) out[id] = a[id] / b[id];
  return out;
};
// Repas du menu notés après un retrait. Une hausse pas encore envoyée n'est pas comptée comme partie : au plus les
// portions déjà notées, recette par recette (un plat déplacé garde les siennes).
const platsSuivis = (avant, apres) => {
  const reste = totalPortions(avant);
  const out = {};
  for (const [k, l] of Object.entries(apres)) out[k] = [l[0], l[1], null, null];
  const noter = (memeRepas) => {
    for (const [k, l] of Object.entries(apres))
      for (const i of [0, 1]) {
        const id = l[i];
        const p = portion(l[i + 2]);
        const ancien = avant[k] && avant[k][i] === id ? avant[k][i + 2] : null;
        if (!id || p === null || !estNombre(reste[id]) || out[k][i + 2] !== null) continue;
        if (memeRepas && !estNombre(ancien)) continue;
        out[k][i + 2] = round2(Math.max(0, Math.min(p, reste[id], memeRepas ? ancien : p)));
        reste[id] -= out[k][i + 2];
      }
  };
  noter(true);
  noter(false);
  // Portions passées d'un repas à un autre de la même recette : ce qui reste revient aux repas qui en demandent plus.
  for (const [k, l] of Object.entries(apres))
    for (const i of [0, 1]) {
      const p = portion(l[i + 2]);
      const note = out[k][i + 2];
      if (!l[i] || p === null || note === null || !(reste[l[i]] > 0) || note >= p) continue;
      out[k][i + 2] = round2(Math.min(p, note + reste[l[i]]));
      reste[l[i]] -= out[k][i + 2] - note;
    }
  return out;
};
// Recettes moins présentes dans `apres` que dans `avant`, et ingrédients partis pour elles.
const platsPerdus = (avant, apres) => {
  const a = compter(avant);
  const b = compter(apres);
  return Object.keys(a).filter((id) => a[id] > (b[id] || 0));
};
const clesPerdues = (e, perdus) =>
  perdus.length ? Object.keys(e.r).filter((k) => e.r[k].some((id) => perdus.includes(id))) : [];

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
    for (const h of PAR_RECETTE) {
      e[h] = { ...x[h] };
      for (const [id, m] of Object.entries(y[h])) e[h][id] = plusGrand(e[h][id] || {}, m);
    }
    e.r = { ...x.r };
    for (const [cle, ids] of Object.entries(y.r)) e.r[cle] = reunis(e.r[cle] || [], ids);
    const recent =
      x.plats.u !== y.plats.u
        ? x.plats.u > y.plats.u
        : JSON.stringify(x.plats.l) >= JSON.stringify(y.plats.l);
    e.plats = recent ? x.plats : y.plats;
    // Même envoi relu par une version d'avant, sans ses portions : elles reviennent de l'autre côté.
    if (x.plats.u === y.plats.u) {
      const autre = (recent ? y : x).plats.l;
      const l = {};
      for (const [cle, r] of Object.entries(e.plats.l)) {
        const o = autre[cle] || [];
        l[cle] = [r[0], r[1]];
        for (const i of [0, 1])
          l[cle][i + 2] = portion(r[i + 2]) === null && o[i] === r[i] ? o[i + 2] : r[i + 2];
      }
      e.plats = { u: x.plats.u, l };
    }
    // Plats partis d'un autre téléphone et absents du menu gardé : leurs ingrédients restent à retirer.
    const ecarte = recent ? y.plats : x.plats;
    for (const cle of clesPerdues(e, platsPerdus(ecarte.l, e.plats.l)))
      if ((e.f[cle] || 0) < ecarte.u) e.d[cle] = Math.max(e.d[cle] || 0, e.plats.u);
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

/** Quantité partie pour une recette hors du menu, pas encore reprise dans n. */
export const seuleDe = (entree, id, k) =>
  Math.max(
    0,
    ((entree.h[id] && entree.h[id][k]) || 0) - ((entree.hx[id] && entree.hx[id][k]) || 0)
  );
/** Paquets de l'ancien registre, pas encore repris dans n. */
export const ancienDe = (entree, k) => (entree.ax[k] ? 0 : entree.a[k] || 0);
/** La part d'une recette hors du menu est reprise dans n, ou ne compte plus. */
export const solderSeule = (entree, id, k) => {
  if (seuleDe(entree, id, k) > 0) entree.hx[id] = { ...entree.hx[id], [k]: entree.h[id][k] };
};

// Quantité encore comptée comme envoyée pour une ligne : menus, recettes seules devenues du menu, ancien registre.
function envoye(entree, l) {
  const k = l.key;
  let n = Math.max(0, (entree.n[k] || 0) - (entree.x[k] || 0));
  for (const id of arr(l.usedIn)) n += seuleDe(entree, id, k);
  if (ancienDe(entree, k)) n += auPoids(l) ? unitesDe(l) : ancienDe(entree, k);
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
  // Une part de paquet peut être au panier (panierMenus.js) : arrondi au millionième.
  return Math.max(0, Math.round(Math.min(q, total + enPlus - deja) * 1e6) / 1e6);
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
    if (e.a[k]) e.ax[k] = 1;
    for (const id of arr(l.usedIn)) solderSeule(e, id, k);
    e.n[k] = (e.n[k] || 0) + ajout;
    if (racines && racines[k]) e.r[k] = reunis(e.r[k] || [], racines[k]);
  }
  if (estObjet(plats)) {
    const u = Math.max(maintenant || 0, e.plats.u + 1);
    // Plat remplacé pas encore retiré de la liste : gardé en attente (retraits).
    for (const k of clesPerdues(e, platsPerdus(e.plats.l, plats)))
      e.d[k] = Math.max(u, (e.f[k] || 0) + 1);
    // Portions en moins pas encore retirées de la liste : celles d'avant restent notées jusqu'au retrait.
    const l = {};
    for (const [k, r] of Object.entries(plats)) {
      const av = e.plats.l[k] || [];
      l[k] = [...r];
      if (arr(parts).length)
        for (const i of [0, 1])
          if (r[i] && av[i] === r[i] && estNombre(r[i + 2]) && av[i + 2] > r[i + 2]) l[k][i + 2] = av[i + 2];
    }
    e.plats = { u, l };
  }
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
 * Un repas passé ou préparé garde les portions notées à l'envoi, même si les convives changent ensuite.
 * `facteurs` { recette: nombre } : mêmes besoins avec les portions de ces recettes multipliées (retraits).
 * -> { voulu: { clé: quantité }, plats: { repas: [recette, accompagnement, portions, portions] }, complet }
 * complet = false : une recette n'est pas lisible, rien ne doit être retiré sur ce calcul.
 */
export function besoinsDuPlan({ garder, depuis = 0, facteurs, ...args }) {
  const jours = { depuis, garder: estObjet(garder) ? garder : {} };
  const sh = buildShoppingList({ ...args, ...jours, facteurs, includePantry: true });
  const voulu = {};
  for (const l of sh.lines) voulu[l.key] = unitesDe(l);
  const plats = {};
  const idx = indexRecipes(args.recipes);
  const cible = args.fitNeeds ? portionTarget(args.profile) : null;
  for (const c of cookingMeals(args.plan, args.profile, jours)) {
    const echelle = cible ? recipePortionScale(args.profile, idx.get(c.recipeId), cible) : 1;
    plats[c.meal.key] = [c.recipeId, '', c.portions || round2(c.persons * echelle), null];
  }
  for (const s of sideMeals(args.plan, args.profile, jours)) {
    const k = s.meal.key;
    const plat = plats[k] || ['', '', null];
    plats[k] = [plat[0], s.sideId, plat[2], s.portions || round2(s.persons)];
  }
  return { voulu, plats, complet: sh.missingRecipes.length === 0 };
}

/**
 * Plats remplacés ou retirés depuis l'envoi : leurs ingrédients quittent la liste, pour la part venue des menus
 * et devenue inutile. Jamais un article coché, renommé, diminué à la main, ni la quantité ajoutée par la personne.
 * Article absent (liste pas encore reçue) ou coché : il reste en attente et sera repris au passage suivant (coché et
 * seulement moins de portions : rien n'est attendu).
 * Plat toujours au menu pour moins de portions : seule la différence part. `avant(facteurs)` rend les quantités voulues
 * avec les portions de l'envoi (besoinsDuPlan) ; sans lui, ou portions de l'envoi inconnues, rien ne part.
 * -> { items, entree, n } (n = nombre d'articles touchés) ou null s'il n'y a rien à faire.
 */
export function retraits({ entree, items, besoins, week, maintenant, avant }) {
  if (!besoins || !besoins.complet) return null;
  const e = cleanEntree(entree);
  const perdus = platsPerdus(e.plats.l, besoins.plats);
  const nouvelles = clesPerdues(e, perdus);
  const facteurs = portionsEnMoins(e.plats.l, besoins.plats, perdus);
  const reduits = Object.keys(facteurs);
  const vouluAvant = reduits.length && typeof avant === 'function' ? avant(facteurs) : null;
  const enMoins = vouluAvant ? clesPerdues(e, reduits) : [];
  const enAttente = (k) => (e.d[k] || 0) > (e.f[k] || 0);
  const u = Math.max(maintenant || 0, e.plats.u + 1);
  let change = perdus.length > 0 || !!vouluAvant;
  let out = arr(items);
  let n = 0;
  for (const k of Object.keys(e.r)) {
    const baisse = !enAttente(k) && !nouvelles.includes(k);
    if (baisse && !enMoins.includes(k)) continue;
    const tout = Math.max(0, (e.n[k] || 0) - (e.x[k] || 0)) - (besoins.voulu[k] || 0);
    // Moins de portions : jamais plus que la différence (des portions en plus ont pu être ajoutées à part).
    const surplus = baisse
      ? Math.min(tout, Math.round((vouluAvant[k] || 0) - (besoins.voulu[k] || 0)))
      : tout;
    const r =
      surplus > 0 ? retirerDe(out, k, surplus, { week, voulu: besoins.voulu[k], baisse }) : null;
    if (r && r.pris > 0) {
      e.x[k] = (e.x[k] || 0) + r.pris;
      out = r.items;
      n += 1;
      change = true;
    }
    // En attente, tout le surplus part : jamais si une partie a été ajoutée à part.
    if (r && !(baisse && Math.round(tout) > surplus) && (r.absent || (r.pris > 0 && r.pris < surplus))) {
      if (!enAttente(k)) {
        e.d[k] = Math.max(u, (e.f[k] || 0) + 1);
        change = true;
      }
    } else {
      e.f[k] = Math.max(u, e.d[k] || 0);
      change = true;
    }
  }
  if (!change) return null;
  if (perdus.length || vouluAvant) e.plats = { u, l: platsSuivis(e.plats.l, besoins.plats) };
  return { items: out, entree: cleanEntree(e), n };
}

// Retire d'un article la part `surplus` venue des menus : { items, pris }, ou { absent } si l'article n'est pas
// (ou pas encore) dans la liste avec sa part des menus. pris = 0 : article laissé tel quel.
function retirerDe(items, k, surplus, { week, voulu, baisse }) {
  const it = items.find(
    (x) => estObjet(x) && x.menusKey === k && !x.crossed && (x.unit || 'u') === 'u'
  );
  const s = enPlace(it, week);
  // Moins de portions d'un article déjà acheté : rien à retirer, ni maintenant ni plus tard.
  if (!it && baisse && items.some((x) => estObjet(x) && x.menusKey === k && x.crossed)) return { pris: 0 };
  if (!s) return { absent: true, pris: 0 };
  if (s.nom !== it.name || !(Number(it.qty) >= s.t)) return { pris: 0 };
  // Moins de portions d'une quantité libre venue en entier des menus : ses grammes baissent dans le détail.
  const p = it.menusPack;
  if (baisse && s.g > surplus && voulu && p && p.free && Number(it.qty) === 1 && s.q === 1 && Number(p.qty) === s.g) {
    const g = s.g - surplus;
    const moins = {
      ...it,
      menusPack: { ...p, qty: g },
      menusEnvoi: { ...s, g, c: Math.max(0, (Number(s.c) || 0) - surplus) },
    };
    return { pris: surplus, items: items.map((x) => (x === it ? moins : x)) };
  }
  // Quantité libre : ses grammes sont dans le détail, l'article ne compte que les unités ajoutées par les menus (q).
  // Retirée seulement en entier.
  if (s.g && (voulu || (it.menusPack && Number(it.menusPack.qty) > s.g))) return { pris: 0 };
  const unites = s.g ? Number(s.q) || 0 : Math.min(surplus, Number(s.q) || 0);
  if (!(unites > 0)) return { pris: 0 };
  const pris = s.g ? surplus : unites;
  const qty = Number(it.qty) - unites;
  if (!(qty > 0)) return { pris, items: items.filter((x) => x !== it) };
  const suite = { ...s, t: qty, q: s.q - unites, c: Math.max(0, (Number(s.c) || 0) - pris) };
  delete suite.g;
  return { pris, items: items.map((x) => (x === it ? { ...it, qty, menusEnvoi: suite } : x)) };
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
