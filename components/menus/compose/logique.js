// « Composer ma semaine » : règles pures du parcours (étapes, première fois ou récapitulatif, cycle des goûts,
// allergies verrouillées, repas pris et créneaux, fiche « Moi »). Testées dans __tests__/menus-composer-semaine.test.js.
import { ALLERGEN_CHOICES, expandExclusions } from '../../../lib/menus/allergens';
import { AISLE_ORDER, norm } from '../../../lib/menus/util';
import { FOYER } from '../../../lib/menus/goutsModele';
import { ALIMENTS_FREQUENTS } from '../../../lib/menus/dejaChezVous';
import { mealsByDay } from '../../../lib/menus/planner';
import {
  REPAS_PRIS,
  MEMBERS_MAX,
  ADULT_AGE,
  activeMembers,
  cleanMember,
  cleanMembers,
  creneauxPourRepas,
  isChildMember,
  memberWithMoi,
  principalMember,
  repasDe,
} from '../../../lib/menus/needs';

const estObjet = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const arr = (x) => (Array.isArray(x) ? x : []);

/** Étapes du parcours, dans l'ordre. */
export const ETAPES = ['vous', 'repas', 'gouts', 'chez', 'budget'];
export const RECAP = 'recap';
export const PAGE_FOYER = 'foyer';

/** Page d'avant (bouton retour) : null = fermer. Une étape ouverte depuis le récapitulatif y revient. */
export function pageAvant(page, guide) {
  if (page === PAGE_FOYER) return 'vous';
  if (page === RECAP) return guide ? ETAPES[ETAPES.length - 1] : null;
  if (!guide) return RECAP;
  const i = ETAPES.indexOf(page);
  return i > 0 ? ETAPES[i - 1] : null;
}

/** Page d'après (Continuer, Passer, Valider). */
export function pageApres(page, guide) {
  if (page === PAGE_FOYER) return 'vous';
  if (!guide) return RECAP;
  const i = ETAPES.indexOf(page);
  return i >= 0 && i < ETAPES.length - 1 ? ETAPES[i + 1] : RECAP;
}

// ---- Goûts ----

export const CYCLE_GOUTS = ['neutre', 'adore', 'evite', 'jamais'];
/** Un toucher : neutre, J'adore, J'évite, Jamais, puis neutre. */
export const niveauSuivant = (n) =>
  CYCLE_GOUTS[(Math.max(0, CYCLE_GOUTS.indexOf(n)) + 1) % CYCLE_GOUTS.length];

/** Goûts de tout le foyer : { clé: niveau }, anciens « à éviter » du profil (hors allergies) en « Jamais ». */
export function niveauxFoyer(gouts, profile) {
  const out = {};
  const table = estObjet(gouts) && estObjet(gouts.ingredients) ? gouts.ingredients[FOYER] : null;
  for (const [k, n] of Object.entries(estObjet(table) ? table : {}))
    if (CYCLE_GOUTS.indexOf(n) > 0) out[k] = n;
  for (const k of arr(profile && profile.excludedIngredients))
    if (typeof k === 'string' && k && !ALLERGEN_CHOICES.includes(k)) out[k] = 'jamais';
  return out;
}

/** Aliments écartés par une allergie déclarée (Set) : affichés verrouillés, jamais modifiés ici. */
export function alimentsAllergie(profile, ingredients) {
  const out = new Set();
  const declarees = arr(profile && profile.excludedIngredients).filter((k) => ALLERGEN_CHOICES.includes(k));
  if (!declarees.length) return out;
  const { allergens, keys } = expandExclusions(declarees);
  for (const [k, ing] of Object.entries(estObjet(ingredients) ? ingredients : {}))
    if (keys.has(k) || arr(ing && ing.allergens).some((a) => allergens.has(a))) out.add(k);
  return out;
}

/** { aimes, evites } : « J'évite » et « Jamais » comptent ensemble, les allergies à part. */
export function compteGouts(niveaux, verrous) {
  let aimes = 0;
  let evites = 0;
  for (const [k, n] of Object.entries(niveaux || {})) {
    if (verrous && verrous.has(k)) continue;
    if (n === 'adore') aimes++;
    else if (n === 'evite' || n === 'jamais') evites++;
  }
  return { aimes, evites };
}

/**
 * Toucher un aliment : null (allergie, rien ne change) ou { niveau, exclus } ; exclus = nouvelle liste
 * profile.excludedIngredients quand l'ancien « à éviter » est levé, sinon null.
 */
export function toucherGout(cle, niveau, verrous, excludedIngredients) {
  if (!cle || (verrous && verrous.has(cle))) return null;
  const ex = arr(excludedIngredients);
  const ancien = ex.includes(cle) && !ALLERGEN_CHOICES.includes(cle);
  return { niveau: niveauSuivant(niveau), exclus: ancien ? ex.filter((k) => k !== cle) : null };
}

// ---- Aliments par rayon ----

/** Rayons présents, dans l'ordre du magasin. */
export function rayonsDe(ingredients, garder) {
  const vus = new Set();
  for (const [k, ing] of Object.entries(ingredients || {}))
    if (ing && ing.aisle && (!garder || garder(k, ing))) vus.add(ing.aisle);
  return AISLE_ORDER.filter((a) => vus.has(a));
}

/**
 * Aliments à montrer : [{ cle, nom, emoji }]. Recherche (1 lettre au moins) dans tous les rayons, sinon le rayon ;
 * les fréquents d'abord, puis l'ordre alphabétique de la langue.
 */
export function alimentsDe(ingredients, { rayon, q, nomDe, frequents, garder, langue } = {}) {
  const cherche = norm(q || '').trim();
  const rang = new Map(arr(frequents).map((k, i) => [k, i]));
  const out = [];
  for (const [cle, ing] of Object.entries(ingredients || {})) {
    if (!ing || (garder && !garder(cle, ing))) continue;
    if (!cherche && ing.aisle !== rayon) continue;
    const nom = (nomDe && nomDe(cle)) || cle;
    if (cherche && !norm(nom).includes(cherche)) continue;
    out.push({ cle, nom, emoji: ing.emoji || '' });
  }
  let compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  try {
    compare = new Intl.Collator(langue || undefined).compare;
  } catch {}
  const r = (x) => (rang.has(x.cle) ? rang.get(x.cle) : Infinity);
  return out.sort((a, b) => (r(a) === r(b) ? compare(a.nom, b.nom) : r(a) - r(b)));
}

// ---- Vous et le foyer ----

const CHAMPS_MOI = ['age', 'sex', 'heightCm', 'weightKg', 'activity', 'goal'];
/** Au moins une information donnée sur cette personne. */
export const personneRenseignee = (m) =>
  !!m && CHAMPS_MOI.some((k) => m[k] !== null && m[k] !== undefined);

export const estMineur = (m) => !!m && (m.age !== null && m.age !== undefined ? m.age < ADULT_AGE : !!m.child);

/**
 * Fiche « Moi » créée dans le foyer : { mode, members, adults, children }, sans changer le nombre de convives.
 * Fiches gardées de côté en mode simple : reprises, complétées par des fiches vides. null si le foyer ne peut
 * pas être détaillé tel quel (plus de fiches gardées que de convives, ou plus de MEMBERS_MAX personnes) :
 * l'écran propose alors le choix du mode, rien n'est retiré tout seul.
 */
export function foyerAvecMoi(profile, moi, nouvelId) {
  const p = estObjet(profile) ? profile : {};
  if (activeMembers(p).length) return null;
  const adultes = Math.max(1, Math.round(Number(p.adults) || 0));
  const enfants = Math.max(0, Math.round(Number(p.children) || 0));
  if (adultes + enfants > MEMBERS_MAX) return null;
  const gardes = cleanMembers(arr(p.members).length ? p.members : p.dormant);
  const petits = gardes.filter(isChildMember);
  const grands = gardes.filter((m) => !isChildMember(m));
  if (grands.length > adultes || petits.length > enfants) return null;
  // rang ajouté : deux fiches créées dans la même milliseconde gardent deux identifiants
  const vide = (child) => cleanMember({ id: `${nouvelId()}-${grands.length}${petits.length}`, name: '', child });
  while (grands.length < adultes) grands.push(vide(false));
  while (petits.length < enfants) petits.push(vide(true));
  // fiche gardée déjà remplie : elle passe avant celle de Sport
  if (moi && !personneRenseignee(grands[0])) grands[0] = memberWithMoi(grands[0], moi);
  return { mode: 'perso', members: [...grands, ...petits], adults: adultes, children: enfants };
}

/** Membres avec un changement sur une personne, et le compte d'adultes et d'enfants qui suit. */
export function changerPersonne(members, id, patch) {
  const suite = arr(members).map((m) => (m.id === id ? { ...m, ...patch } : m));
  const children = cleanMembers(suite).filter(isChildMember).length;
  return { members: suite, adults: suite.length - children, children };
}

// ---- Repas pris et créneaux ----

/** Repas montrés comme pris : ceux de la personne, sinon les trois (calcul actuel sans réponse). */
export const repasMontres = (member) => repasDe(member) || [...REPAS_PRIS];

/** Ajoute ou retire un repas (ordre fixe) ; le dernier ne se retire pas : la même liste est rendue. */
export function basculerRepas(repas, slot) {
  const suite = REPAS_PRIS.filter((x) => (x === slot ? !repas.includes(x) : repas.includes(x)));
  return suite.length ? suite : repas;
}

/**
 * Créneaux après un changement de repas pris : ceux que plus personne ne prend s'éteignent. Repas ajouté :
 * les créneaux éteints par ce parcours reviennent (`eteints`, Set). Manger un repas ne le fait pas préparer par
 * l'app : rien d'autre ne s'allume, sauf si la semaine se retrouvait vide (dernier repas remplacé par un autre) :
 * les repas pris s'allument alors toute la semaine. -> { slots, eteints }.
 */
export function creneauxApresRepas(profile, { ajoute, eteints } = {}) {
  const slots = { ...(profile && profile.slots) };
  const memo = new Set(eteints || []);
  if (ajoute)
    for (let d = 0; d < 7; d++) {
      const k = `${d}-${ajoute}`;
      if (memo.has(k)) {
        slots[k] = true;
        memo.delete(k);
      }
    }
  let suite = creneauxPourRepas({ ...profile, slots });
  if (Object.values(slots).some(Boolean) && !Object.values(suite).some(Boolean)) {
    const pris = REPAS_PRIS.filter((x) => activeMembers(profile).some((m) => (repasDe(m) || REPAS_PRIS).includes(x)));
    for (const x of pris) for (let d = 0; d < 7; d++) suite[`${d}-${x}`] = true;
    suite = creneauxPourRepas({ ...profile, slots: suite });
  }
  for (const k of Object.keys(slots)) if (slots[k] && !suite[k]) memo.add(k);
  return { slots: suite, eteints: memo };
}

/**
 * Créneaux après un changement de fiches (réglages, page Foyer) : même règle que le parcours, repas par repas.
 * null si rien ne change, sinon { slots, eteints }.
 */
export function creneauxApresFiches(avant, apres, eteints) {
  const prises = (p) => new Map(activeMembers(p).map((m) => [m.id, repasDe(m) || REPAS_PRIS]));
  const a = prises(avant);
  const b = prises(apres);
  const signature = (x) => JSON.stringify([...x]);
  if (signature(a) === signature(b)) return null;
  const ajoutes = REPAS_PRIS.filter((slot) =>
    [...b].some(([id, l]) => l.includes(slot) && a.has(id) && !a.get(id).includes(slot))
  );
  let r = { slots: (apres && apres.slots) || {}, eteints: new Set(eteints || []) };
  for (const ajoute of ajoutes.length ? ajoutes : [null])
    r = creneauxApresRepas({ ...apres, slots: r.slots }, { ajoute, eteints: r.eteints });
  const cles = Object.keys(r.slots);
  return cles.some((k) => !!r.slots[k] !== !!(apres.slots || {})[k]) ? r : null;
}

// ---- Récapitulatif ----

/** Jours d'entraînement connus (0 = lundi), ou [] sans programme. */
export const joursSport = (profile) => {
  const w = profile && profile.sport && profile.sport.weekdays;
  return Array.isArray(w) ? w : [];
};

/** Quelque chose a déjà été réglé : le parcours s'ouvre sur le récapitulatif. */
export function dejaRegle(profile, gouts) {
  const p = estObjet(profile) ? profile : {};
  const moi = principalMember(activeMembers(p));
  if (personneRenseignee(moi) || repasDe(moi)) return true;
  if (p.budget !== null && p.budget !== undefined) return true;
  if (estObjet(p.prefs) && p.prefs.courses) return true;
  return Object.keys(niveauxFoyer(gouts, p)).length > 0;
}

/**
 * Aliments ({ cle, emoji }) qui rejoignent l'assiette pendant la composition : aliments aimés, puis ceux de la maison, complétés par
 * des fruits et légumes courants (jamais une viande qu'un régime écarte). Rien d'évité ni d'allergène, même sous
 * l'icône d'un aliment voisin (oignon et échalote ont la même), sauf si cet aliment voisin est aimé.
 */
export function alimentsAssiette({ niveaux, verrous, chez, ingredients, max = 10 }) {
  const ing = ingredients || {};
  const n = niveaux || {};
  const exclu = (k) => n[k] === 'evite' || n[k] === 'jamais' || !!(verrous && verrous.has(k));
  const caches = new Set(Object.keys(ing).filter(exclu).map((k) => ing[k].emoji));
  const aimes = Object.keys(n).filter((k) => n[k] === 'adore');
  const autres = [
    ...(chez || []),
    ...[...ALIMENTS_FREQUENTS, ...Object.keys(ing)].filter((k) => ing[k] && ing[k].aisle === 'fruits-legumes'),
  ];
  const out = new Map(); // un seul aliment par émoji : des images variées
  for (const k of aimes) if (ing[k] && ing[k].emoji && !exclu(k) && !out.has(ing[k].emoji)) out.set(ing[k].emoji, k);
  for (const k of autres) if (ing[k] && ing[k].emoji && !caches.has(ing[k].emoji) && !out.has(ing[k].emoji)) out.set(ing[k].emoji, k);
  return [...out].slice(0, max).map(([emoji, cle]) => ({ cle, emoji }));
}

/** Jours de la semaine composée qui ont une recette : [{ day, recipeId, soir }], le plat du soir d'abord. */
export function joursComposes(plan) {
  return mealsByDay(plan)
    .map((j) => {
      const m = [j.soir, j.midi, j.matin].find((x) => x && x.recipeId && !x.free);
      return m ? { day: j.day, recipeId: m.recipeId, soir: m === j.soir } : null;
    })
    .filter(Boolean);
}

/**
 * Mosaïque de n plats dans un cadre W x H : [{ x, y, w, h }], centres repérés depuis le centre du cadre. Le dernier est
 * le grand, en haut sur toute la largeur ; les autres dessous, en rangées de trois au plus, toujours pleines.
 */
export function mosaique(n, W, H, ecart = 8) {
  if (n < 1) return [];
  const rangs = { 1: [1], 2: [2], 3: [3], 4: [2, 2], 5: [3, 2], 6: [3, 3] }[n - 1] || [];
  const haut = rangs.length ? Math.round(H * (rangs.length > 1 ? 0.42 : 0.6)) : H;
  const h = rangs.length ? (H - haut - ecart * rangs.length) / rangs.length : 0;
  const cases = [];
  rangs.forEach((c, r) => {
    const w = (W - ecart * (c - 1)) / c;
    for (let i = 0; i < c; i++)
      cases.push({ x: (i - (c - 1) / 2) * (w + ecart), y: haut + ecart + r * (h + ecart) + h / 2 - H / 2, w, h });
  });
  return [...cases, { x: 0, y: haut / 2 - H / 2, w: W, h: haut }];
}
