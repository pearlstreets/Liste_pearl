// Accueil Menus (Ma semaine) : calculs de l'élan, des médailles et des 7 ronds de la semaine. Fonctions pures,
// sans stockage : elles lisent le suivi (MENUS_SUIVI, repas cochés « Mangé ») et le plan de la semaine.
// Un repas « fait maison » est un repas mangé venu des menus (source 'menu') ou d'une recette (recetteId).
import { dateDuRepas, decaler, estDate, rangSemaine, repasMange } from './suivi';
import { economieSemaine } from './economie';
import { serieSemainesGelee } from './reprise';

/** Médailles des repas faits maison (total depuis le début). */
export const PALIERS_REPAS = [10, 25, 50];
/** Médaille de régularité : semaines d'affilée avec au moins un repas fait maison. */
export const SERIE_MEDAILLE = 4;
/** Médaille de l'économie estimée cumulée, en euros. */
export const ECONOMIE_MEDAILLE = 100;
/** Nombre total de médailles (compteur « 2/5 » du titre de section). */
export const NB_MEDAILLES = PALIERS_REPAS.length + 2;
/** Reprise d'une cuisine en cours : même durée que les sauvegardes du mode cuisine (12 h). */
export const REPRISE_MAX_MS = 12 * 3600 * 1000;

const arr = (v) => (Array.isArray(v) ? v : []);
const entier = (v) => Math.max(0, Math.floor(Number(v) || 0));

/** Repas mangé et fait maison (venu des menus ou d'une recette). */
export const estFaitMaison = (r) =>
  !!r && typeof r === 'object' && r.mange !== false && (r.source === 'menu' || !!r.recetteId);

/** Repas faits maison d'un jour du suivi. */
export function faitsDuJour(suivi, date) {
  const j = suivi && suivi.jours && suivi.jours[date];
  return j ? arr(j.repas).filter(estFaitMaison).length : 0;
}

/** Total des repas faits maison notés dans le suivi. */
export function totalFaitsMaison(suivi) {
  const jours = (suivi && suivi.jours) || {};
  let n = 0;
  for (const date of Object.keys(jours)) n += faitsDuJour(suivi, date);
  return n;
}

/** Lundi de la semaine d'une date (AAAA-MM-JJ), null si la date est invalide. */
export function lundiDe(date) {
  if (!estDate(date)) return null;
  const r = rangSemaine(date);
  return r < 0 ? null : decaler(date, -r);
}

/** Dates (au plus tard aujourd'hui) avec au moins un repas fait maison. */
const datesFaitMaison = (suivi, today) =>
  Object.keys((suivi && suivi.jours) || {}).filter((date) => date <= today && faitsDuJour(suivi, date) > 0);

/**
 * Semaines d'affilée avec au moins un repas fait maison. La semaine en cours sans repas ne casse pas la série
 * (elle compte jusqu'à la semaine dernière), comme la série de jours du suivi. Une absence de 14 jours au plus
 * est gelée : la série est gardée et reprend (lib/menus/reprise.js).
 */
export function semainesDAffilee(suivi, today, max = 520) {
  if (!lundiDe(today)) return 0;
  return Math.min(max, serieSemainesGelee(datesFaitMaison(suivi, today), today).serie);
}

/** Record de semaines d'affilée avec un repas fait maison (jamais perdu, même après une longue absence). */
export function recordSemaines(suivi, today) {
  if (!lundiDe(today)) return 0;
  return serieSemainesGelee(datesFaitMaison(suivi, today), today).record;
}

/** Repas prévu avant la reprise (plan.repriseDu) et pas coché : ne compte pas comme raté. */
const avantReprise = (plan, date) => !!(plan && estDate(plan.repriseDu) && date && date < plan.repriseDu);

/** Repas du plan avec un plat (ni libre ni vide). */
export const repasAvecPlat = (plan) =>
  plan ? arr(plan.meals).filter((m) => m && m.recipeId && !m.free && m.key) : [];

/** Repas du plan cochés « Mangé » (même coche que la carte du repas et l'écran Aujourd'hui). */
export function repasFaitsDuPlan(plan, suivi) {
  if (!plan || !estDate(plan.weekStart) || !suivi) return [];
  return repasAvecPlat(plan).filter((m) =>
    repasMange(suivi, dateDuRepas(plan.weekStart, m.day), `menu:${m.key}`, m.recipeId)
  );
}

/**
 * { faits, prevus } de la semaine du plan : repas maison cochés sur les repas prévus avec un plat. Après
 * « Reprendre à partir d'aujourd'hui » (plan.repriseDu), les jours d'avant non cochés ne sont pas prévus.
 */
export function faitsSurPrevus(plan, suivi) {
  const faits = repasFaitsDuPlan(plan, suivi);
  const fait = new Set(faits.map((m) => m.key));
  const prevus = repasAvecPlat(plan).filter(
    (m) => fait.has(m.key) || !avantReprise(plan, estDate(plan.weekStart) ? dateDuRepas(plan.weekStart, m.day) : null)
  );
  return { faits: faits.length, prevus: prevus.length };
}

/** Repas du plan déjà coché « Mangé » (clé du repas). */
export const repasDejaFait = (plan, suivi, mealKey) =>
  !!mealKey && repasFaitsDuPlan(plan, suivi).some((m) => m.key === mealKey);

/**
 * Fin de cuisine : { faits, prevus } de la semaine en cours, le repas qu'on termine (mealKey) compris, une
 * seule fois. null si le plan n'est pas celui de la semaine de `today`, ou si rien n'est encore fait.
 */
export function semaineCuisine(plan, suivi, today, mealKey = null) {
  if (!plan || !estDate(plan.weekStart) || !estDate(today)) return null;
  if (today < plan.weekStart || today > dateDuRepas(plan.weekStart, 6)) return null;
  const fait = new Set(repasFaitsDuPlan(plan, suivi).map((m) => m.key));
  const avecPlat = repasAvecPlat(plan);
  if (mealKey && avecPlat.some((m) => m.key === mealKey)) fait.add(mealKey);
  const prevus = avecPlat.filter(
    (m) => fait.has(m.key) || !avantReprise(plan, dateDuRepas(plan.weekStart, m.day))
  ).length;
  return fait.size > 0 ? { faits: fait.size, prevus } : null;
}

/** Barre de la semaine en segments (comme Muscu, 7 au plus) : pleine seulement quand tout est fait. */
export function segmentsSemaine(faits, prevus) {
  const p = entier(prevus);
  const f = Math.min(entier(faits), p);
  const segments = Math.min(p, 7);
  if (!segments) return { segments: 0, pleins: 0 };
  if (f >= p) return { segments, pleins: segments };
  const pleins = Math.round((f / p) * segments);
  return { segments, pleins: f > 0 ? Math.max(1, Math.min(segments - 1, pleins)) : 0 };
}

/** Repas du soir d'aujourd'hui prévu dans le plan et pas encore mangé, sinon null. */
export function repasDuSoirAVenir(plan, suivi, today) {
  if (!plan || !estDate(plan.weekStart) || !estDate(today)) return null;
  const m = repasAvecPlat(plan).find(
    (x) => x.key === `${x.day}-soir` && dateDuRepas(plan.weekStart, x.day) === today
  );
  if (!m || (suivi && repasMange(suivi, today, `menu:${m.key}`, m.recipeId))) return null;
  return m;
}

/**
 * Les 7 ronds de la semaine : { day, date, etat, aujourdhui, prevus, faits }.
 * etat : 'fait' (au moins un repas prévu coché), 'aujourdhui' (jour même, rien de coché), 'prevu' (un plat
 * prévu), 'libre' (aucun plat ce jour-là).
 */
export function etatsSemaine(plan, suivi, today) {
  const debut = plan && estDate(plan.weekStart) ? plan.weekStart : null;
  const avecPlat = repasAvecPlat(plan);
  const out = [];
  for (let day = 0; day < 7; day++) {
    const date = debut ? dateDuRepas(debut, day) : null;
    const duJour = avecPlat.filter((m) => m.day === day);
    const faits =
      date && suivi
        ? duJour.filter((m) => repasMange(suivi, date, `menu:${m.key}`, m.recipeId)).length
        : 0;
    const aujourdhui = !!date && date === today;
    let etat = 'libre';
    if (faits > 0) etat = 'fait';
    else if (aujourdhui) etat = 'aujourdhui';
    else if (duJour.length && !avantReprise(plan, date)) etat = 'prevu';
    out.push({ day, date, etat, aujourdhui, prevus: duJour.length, faits });
  }
  return out;
}

/** Économie estimée des repas déjà cochés « Mangé » cette semaine (mêmes coûts et plafond que Ma semaine). */
export function economieRealisee(plan, suivi, costs) {
  const faits = repasFaitsDuPlan(plan, suivi);
  if (!faits.length) return 0;
  const e = economieSemaine({ meals: faits, costs });
  return e ? e.economie : 0;
}

/** Mémoire des économies par semaine ({ lundi: euros }), 5 ans au plus ; valeur de la semaine remplacée. */
export function cumulerEconomies(map, lundi, montant) {
  const base = map && typeof map === 'object' && !Array.isArray(map) ? map : {};
  if (!estDate(lundi)) return base;
  const v = Math.max(0, Math.round((Number(montant) || 0) * 100) / 100);
  if (base[lundi] === v) return base;
  const out = { ...base, [lundi]: v };
  const cles = Object.keys(out).filter(estDate).sort();
  for (const k of cles.slice(0, Math.max(0, cles.length - 260))) delete out[k];
  return out;
}

/** Total des économies mémorisées. */
export function totalEconomies(map) {
  if (!map || typeof map !== 'object') return 0;
  let n = 0;
  for (const k of Object.keys(map)) if (estDate(k)) n += Math.max(0, Number(map[k]) || 0);
  return Math.round(n * 100) / 100;
}

/** Prochain palier de repas : { palier, reste } ou null quand tous sont obtenus. */
export function prochainPalierRepas(total) {
  const n = entier(total);
  const palier = PALIERS_REPAS.find((p) => p > n);
  return palier ? { palier, reste: palier - n } : null;
}

/** Plus haut palier de repas obtenu (0 si aucun). */
export function palierRepasAtteint(total) {
  const n = entier(total);
  return PALIERS_REPAS.filter((p) => p <= n).pop() || 0;
}

/**
 * Cap de repas à fêter en fin de cuisine : { cap, memoire }. `vu` : dernier cap mémorisé (null à la première
 * lecture : les caps déjà passés avant ce repas sont mémorisés sans fête). `total` : repas faits maison, celui-ci
 * compris ; `ajout` : ce repas vient de s'ajouter. cap = 0 : rien à fêter. La mémoire ne redescend jamais.
 */
export function capRepasAFeter({ vu = null, total = 0, ajout = false } = {}) {
  const n = entier(total);
  const connu = vu !== null && vu !== undefined && vu !== '' && Number.isFinite(Number(vu));
  const base = connu ? entier(vu) : palierRepasAtteint(ajout ? n - 1 : n);
  const atteint = palierRepasAtteint(n);
  return { cap: atteint > base ? atteint : 0, memoire: Math.max(base, atteint) };
}

/**
 * Médailles de l'accueil, dans l'ordre du carrousel. Chaque médaille :
 * { cle, type: 'repas'|'serie'|'economie', etat: 'proche'|'verrou'|'atteint', valeur, reste, progres }.
 * Le palier suivant est montré même à zéro (anneau vide), jamais de zéro affiché comme résultat.
 */
export function medaillesMenus({ total = 0, semaines = 0, economie = 0 } = {}) {
  const n = entier(total);
  const sem = entier(semaines);
  const eco = Math.max(0, Number(economie) || 0);
  const out = [];
  const proche = prochainPalierRepas(n);
  if (proche)
    out.push({
      cle: 'repas-proche',
      type: 'repas',
      etat: 'proche',
      valeur: proche.palier,
      reste: proche.reste,
      progres: Math.min(1, n / proche.palier),
    });
  if (sem >= SERIE_MEDAILLE)
    out.push({ cle: 'serie', type: 'serie', etat: 'atteint', valeur: SERIE_MEDAILLE, reste: 0, progres: 1 });
  else
    out.push({
      cle: 'serie',
      type: 'serie',
      etat: 'proche',
      valeur: SERIE_MEDAILLE,
      reste: SERIE_MEDAILLE - sem,
      progres: sem / SERIE_MEDAILLE,
    });
  if (eco >= ECONOMIE_MEDAILLE)
    out.push({ cle: 'economie', type: 'economie', etat: 'atteint', valeur: ECONOMIE_MEDAILLE, reste: 0, progres: 1 });
  else
    out.push({
      cle: 'economie',
      type: 'economie',
      etat: 'proche',
      valeur: ECONOMIE_MEDAILLE,
      reste: Math.ceil(ECONOMIE_MEDAILLE - eco),
      progres: eco / ECONOMIE_MEDAILLE,
    });
  const suivant = proche ? PALIERS_REPAS.find((p) => p > proche.palier) : null;
  if (suivant)
    out.push({ cle: 'repas-verrou', type: 'repas', etat: 'verrou', valeur: suivant, reste: suivant - n, progres: 0 });
  const atteint = palierRepasAtteint(n);
  if (atteint)
    out.push({ cle: 'repas-atteint', type: 'repas', etat: 'atteint', valeur: atteint, reste: 0, progres: 1 });
  return out;
}

/** Médailles obtenues (paliers de repas, série de 4 semaines, 100 € économisés). */
export function medaillesObtenuesMenus({ total = 0, semaines = 0, economie = 0 } = {}) {
  return (
    PALIERS_REPAS.filter((p) => p <= entier(total)).length +
    (entier(semaines) >= SERIE_MEDAILLE ? 1 : 0) +
    ((Number(economie) || 0) >= ECONOMIE_MEDAILLE ? 1 : 0)
  );
}

/**
 * Message d'encouragement du ruban (un seul) : { cle, opts, danger } ou null. Ordre : semaine finie, série en
 * danger (rien de fait cette semaine), médaille de repas toute proche, repas qui restent.
 */
export function messageMenus({ semaines = 0, faits = 0, prevus = 0, total = 0, faitsSemaine = 0 } = {}) {
  const sem = entier(semaines);
  const f = entier(faits);
  const p = entier(prevus);
  if (p > 0 && f >= p) return { cle: 'accueilSemaine.msg_bravo', opts: {} };
  if (sem > 0 && entier(faitsSemaine) === 0)
    return { cle: 'accueilSemaine.msg_danger', opts: { count: sem }, danger: true };
  const proche = prochainPalierRepas(total);
  if (proche && proche.reste <= 3 && entier(total) > 0)
    return { cle: 'accueilSemaine.msg_medaille', opts: { count: proche.reste, p: proche.palier } };
  if (p > f) return { cle: 'accueilSemaine.msg_reste', opts: { count: p - f } };
  return null;
}

/**
 * Cuisine en cours de cette recette, d'après les sauvegardes du mode cuisine : 'cuisine' (mode cuisine),
 * 'pasAPas' (pas à pas) ou null. bruts : valeurs AsyncStorage (texte JSON).
 */
export function cuisineEnCours(id, { cuisine, pasAPas } = {}, now = Date.now()) {
  const lire = (raw) => {
    try {
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const recent = (at) => Number.isFinite(Number(at)) && now - Number(at) < REPRISE_MAX_MS;
  const c = lire(cuisine);
  if (c && c.id === id && recent(c.at)) return 'cuisine';
  const p = lire(pasAPas);
  if (p && Number(p.idx) > 0 && recent(p.at)) return 'pasAPas';
  return null;
}

/**
 * Repas du plan à cocher « Mangé » à la fin du mode cuisine : { meal, date } si le repas est de la semaine,
 * avec ce plat, daté d'aujourd'hui ou d'avant ; sinon null (rien n'est écrit).
 */
export function repasCuisineFinie(plan, mealKey, recipeId, today) {
  if (!plan || !mealKey || !recipeId || !estDate(plan.weekStart)) return null;
  const meal = arr(plan.meals).find((m) => m && m.key === mealKey);
  if (!meal || meal.free || String(meal.recipeId) !== String(recipeId)) return null;
  const date = dateDuRepas(plan.weekStart, meal.day);
  if (!estDate(date) || (estDate(today) && date > today)) return null;
  return { meal, date };
}
