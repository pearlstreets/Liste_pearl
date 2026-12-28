// « Ce que j'ai déjà » : aliments du foyer (frigo, MENUS_FRIDGE, mêmes clés que Découvrir > Frigo).
// Fonctions pures : reconnaître un aliment déjà là (clé, nom libre au pluriel ou accentué), bonus des plats
// qui l'utilisent, partage des courses entre « À acheter » et « Déjà chez vous ». Rien n'est jamais retiré
// du frigo ici : seul le foyer le vide.
import { arr, estObjet, norm, isFreeKey, freeLabel } from './util';
import { supposeChezSoi } from './placard';

/** Points par aliment déjà là utilisé par un plat (au plus MAX_FRIGO aliments comptés). */
export const BONUS_FRIGO = 8;
export const MAX_FRIGO = 3;

/** Aliments que l'on a souvent : puces proposées dans la feuille (gardées seulement si l'ingrédient existe). */
export const ALIMENTS_FREQUENTS = [
  'oeuf',
  'poulet-filet',
  'riz',
  'pates',
  'pomme-de-terre',
  'tomate',
  'oignon',
  'carotte',
  'courgette',
  'champignon',
  'poivron',
  'brocoli',
  'lait',
  'beurre',
  'creme-fraiche',
  'fromage-rape',
  'yaourt',
  'jambon-blanc',
  'lardons',
  'thon-conserve',
  'saumon',
  'boeuf-hache',
  'lentilles',
  'semoule',
];

// Mot au singulier (« oeufs » -> « oeuf », « choux » -> « chou ») ; mots courts gardés (riz, pois).
const singulier = (w) => (w.length > 3 ? w.replace(/([a-z])[sx]$/, '$1') : w);

/** Forme de comparaison d'un nom : sans accents ni ligatures (œ -> oe), minuscules, chaque mot au singulier. */
export function formeNom(s) {
  const n = norm(s);
  if (!n) return '';
  return n.split(' ').map(singulier).join(' ');
}

/** Clé d'ingrédient d'une ligne de courses (« libre:x|fam » -> « libre:x »). */
export const cleBase = (k) => String(k === null || k === undefined ? '' : k).split('|')[0];

// Forme d'une clé : nom libre (« libre:Œufs » -> « oeuf ») ou clé du catalogue (« pomme-de-terre »).
const formeCle = (k) => formeNom(isFreeKey(k) ? freeLabel(k) : k);

/**
 * Testeur « déjà chez vous » : { has(cle), size, cles }. Reconnaît la clé exacte, puis le même aliment écrit
 * autrement (ingrédient libre d'une recette personnelle, pluriel, accents). `nomDe(cle)` (facultatif) ajoute
 * le nom affiché de chaque aliment du frigo. Jamais d'exception : une entrée invalide est ignorée.
 */
export function testeurFrigo(frigo, nomDe) {
  const cles = [];
  for (const k of arr(frigo)) if (typeof k === 'string' && k && !cles.includes(k)) cles.push(k);
  const set = new Set(cles);
  const formes = new Set();
  for (const k of cles) {
    const f = formeCle(k);
    if (f) formes.add(f);
    if (typeof nomDe === 'function') {
      try {
        const g = formeNom(nomDe(k));
        if (g) formes.add(g);
      } catch {
        /* nom indisponible : la clé suffit */
      }
    }
  }
  const memo = new Map();
  const has = (cle) => {
    const b = cleBase(cle);
    if (!b) return false;
    if (set.has(b)) return true;
    if (formes.size === 0) return false;
    let v = memo.get(b);
    if (v === undefined) {
      v = formes.has(formeCle(b));
      if (!v && typeof nomDe === 'function') {
        try {
          v = formes.has(formeNom(nomDe(b)));
        } catch {
          v = false;
        }
      }
      memo.set(b, v);
    }
    return v;
  };
  return { has, size: cles.length, cles };
}

const versTesteur = (frigo, nomDe) =>
  frigo && typeof frigo.has === 'function' && !(frigo instanceof Set) && 'cles' in frigo
    ? frigo
    : testeurFrigo(frigo instanceof Set ? [...frigo] : frigo, nomDe);

/** Aliments déjà là qu'un plat utilise (hors facultatifs, sans doublon, au plus `max`), dans l'ordre de la recette. */
export function alimentsUtilises(recette, frigo, opts = {}) {
  const max = opts.max > 0 ? opts.max : MAX_FRIGO;
  if (!estObjet(recette)) return [];
  const t = versTesteur(frigo, opts.nomDe);
  if (!t.size) return [];
  const out = [];
  for (const it of arr(recette.ingredients)) {
    if (!estObjet(it) || it.optional || typeof it.key !== 'string' || !it.key) continue;
    if (out.includes(it.key) || !t.has(it.key)) continue;
    out.push(it.key);
    if (out.length >= max) break;
  }
  return out;
}

/** Bonus de classement d'un plat : BONUS_FRIGO par aliment déjà là utilisé (au plus MAX_FRIGO). */
export function bonusFrigo(recette, frigo) {
  return alimentsUtilises(recette, frigo, { max: MAX_FRIGO }).length * BONUS_FRIGO;
}

/**
 * Fait passer devant les plats qui utilisent le frigo (tri stable, bonusFrigo décroissant), puis garde n plats.
 * Sans frigo : ordre d'origine. Sert au tirage de secours de « Remplacer ».
 */
export function prefererFrigo(recettes, frigo, n) {
  const liste = arr(recettes).filter(estObjet);
  const max = n === undefined ? liste.length : Math.max(0, Math.floor(n));
  if (!arr(frigo).length) return liste.slice(0, max);
  return liste
    .map((r, i) => ({ r, i, b: bonusFrigo(r, frigo) }))
    .sort((a, b) => b.b - a.b || a.i - b.i)
    .slice(0, max)
    .map((x) => x.r);
}

/**
 * Partage des lignes de courses : { aAcheter, dejaLa } (ordre gardé, lignes intactes, aucune perdue).
 * Une ligne va dans `dejaLa` quand son aliment est dans le frigo (même écrit autrement).
 */
export function partagerCourses(lignes, frigo, nomDe) {
  const aAcheter = [];
  const dejaLa = [];
  const t = versTesteur(frigo, nomDe);
  for (const l of arr(lignes)) {
    if (!estObjet(l) || !l.key) continue;
    if (t.size && t.has(l.key)) dejaLa.push(l);
    else aAcheter.push(l);
  }
  return { aAcheter, dejaLa };
}

/** Lignes envoyées à la liste : celles dont la clé est cochée (ordre des lignes gardé). */
export function lignesCochees(lignes, coches) {
  const set = coches instanceof Set ? coches : new Set(arr(coches));
  return arr(lignes).filter((l) => estObjet(l) && set.has(l.key));
}

/** Ajoute ou retire une clé du frigo, sans doublon ni perte des autres aliments. */
export function basculerAliment(frigo, cle) {
  const liste = arr(frigo).filter((k, i, a) => typeof k === 'string' && k && a.indexOf(k) === i);
  if (typeof cle !== 'string' || !cle) return liste;
  return liste.includes(cle) ? liste.filter((k) => k !== cle) : [...liste, cle];
}

/**
 * Sections de la feuille « Ce que j'ai déjà » : { chezVous, duMenu, frequents }, sans recouvrement.
 * `chezVous` = aliments présents maintenant (un aliment retiré en sort tout de suite et retrouve sa section
 * d'origine), `duMenu` = ingrédients des menus de la semaine (au plus `max`), `frequents` = le reste des
 * aliments fréquents. Seuls les ingrédients connus et hors placard sont proposés.
 */
export function sectionsChezVous(frigo, menuKeys, ingredients, opts = {}) {
  const ings = estObjet(ingredients) ? ingredients : {};
  const max = opts.max > 0 ? opts.max : 16;
  const chezVous = basculerAliment(frigo, null);
  const propose = (k) =>
    !!k && estObjet(ings[k]) && !supposeChezSoi(k, ings[k]) && !chezVous.includes(k);
  const duMenu = [];
  for (const raw of arr(menuKeys)) {
    if (duMenu.length >= max) break;
    const k = cleBase(raw);
    if (propose(k) && !duMenu.includes(k)) duMenu.push(k);
  }
  const frequents = ALIMENTS_FREQUENTS.filter((k) => propose(k) && !duMenu.includes(k));
  return { chezVous, duMenu, frequents };
}

/* ------------------------- garde-manger réuni (deux états) ------------------------- */
// Un seul garde-manger, lu dans les deux stockages existants : « Cette semaine » = frigo (MENUS_FRIDGE, aussi
// Découvrir > Dans mon frigo), « Toujours » = basiques du profil (profile.pantry, jamais achetés). Aucun
// format nouveau : les anciennes données sont lues telles quelles, rien n'est migré ni perdu.

export const ETAT_SEMAINE = 'semaine';
export const ETAT_TOUJOURS = 'toujours';

const clesPropres = (l) => basculerAliment(l, null);

/**
 * Aliments du foyer : [{ cle, etat }] sans doublon. Ordre : frigo puis basiques. Un aliment présent dans les
 * deux stockages est « Toujours » (le plus durable gagne). Entrées invalides ignorées.
 */
export function gardeManger(frigo, basiques) {
  const f = clesPropres(frigo);
  const b = clesPropres(basiques);
  const setB = new Set(b);
  const out = f.map((cle) => ({ cle, etat: setB.has(cle) ? ETAT_TOUJOURS : ETAT_SEMAINE }));
  const vus = new Set(f);
  for (const cle of b) if (!vus.has(cle)) out.push({ cle, etat: ETAT_TOUJOURS });
  return out;
}

/**
 * Clés de tout ce qui est déjà chez vous (« Cette semaine » et « Toujours ») : à passer à testeurFrigo,
 * partagerCourses ou resumeCourses pour qu'un aliment « Toujours » ne soit jamais acheté.
 */
export function clesChezVous(frigo, basiques) {
  return gardeManger(frigo, basiques).map((x) => x.cle);
}

/**
 * « Toujours chez vous ? » : vrai quand des aliments « Cette semaine » datent d'une semaine passée. `confirme` :
 * lundi de la dernière confirmation, `lundi` : lundi de la semaine en cours. Rien n'est retiré tout seul.
 */
export function frigoAReconfirmer(frigo, basiques, confirme, lundi) {
  if (!confirme || !lundi || confirme >= lundi) return false;
  return gardeManger(frigo, basiques).some((x) => x.etat === ETAT_SEMAINE);
}

/**
 * Clés dont l'ancienne date « à consommer avant » n'a plus de sens quand le frigo passe de `avant` (clés) à
 * `apres` (clés ou objets) : aliments retirés, et aliments rajoutés en simple clé. Un objet { key, expires }
 * (« Annuler ») garde sa date.
 */
export function datesAOublier(avant, apres) {
  const cle = (x) => (typeof x === 'string' ? x : estObjet(x) ? x.key : null);
  const a = new Set(arr(avant).map(cle));
  const b = new Set(arr(apres).map(cle));
  const out = new Set();
  for (const k of a) if (k && !b.has(k)) out.add(k);
  for (const x of arr(apres)) if (typeof x === 'string' && x && !a.has(x)) out.add(x);
  return [...out];
}

/** État d'un aliment : 'semaine' | 'toujours' | null (absent). */
export function etatAliment(frigo, basiques, cle) {
  if (typeof cle !== 'string' || !cle) return null;
  if (clesPropres(basiques).includes(cle)) return ETAT_TOUJOURS;
  if (clesPropres(frigo).includes(cle)) return ETAT_SEMAINE;
  return null;
}

/**
 * Pose l'état d'un aliment : { frigo, basiques } (nouvelles listes, les autres aliments intacts, ordre gardé).
 * 'semaine' : dans le frigo seulement ; 'toujours' : dans les basiques seulement ; autre valeur : retiré des deux.
 */
export function poserEtat(frigo, basiques, cle, etat) {
  let f = clesPropres(frigo);
  let b = clesPropres(basiques);
  if (typeof cle !== 'string' || !cle) return { frigo: f, basiques: b };
  f = f.filter((k) => k !== cle);
  b = b.filter((k) => k !== cle);
  if (etat === ETAT_SEMAINE) f.push(cle);
  else if (etat === ETAT_TOUJOURS) b.push(cle);
  return { frigo: f, basiques: b };
}

/**
 * Courses du foyer : { aAcheter, dejaLa, total, totalDejaLa, estime }. Même partage que Ma semaine
 * (partagerCourses) ; total = prix estimé de « À acheter » seulement ; estime = au moins un prix de repli.
 */
export function resumeCourses(lignes, frigo, nomDe) {
  const { aAcheter, dejaLa } = partagerCourses(lignes, frigo, nomDe);
  const somme = (l) =>
    Math.round(
      l.reduce((a, x) => a + (Number(x.estimatedEur) > 0 ? Number(x.estimatedEur) : 0), 0) * 100
    ) / 100;
  return {
    aAcheter,
    dejaLa,
    total: somme(aAcheter),
    totalDejaLa: somme(dejaLa),
    estime: aAcheter.some((x) => !x.priceKnown),
  };
}
