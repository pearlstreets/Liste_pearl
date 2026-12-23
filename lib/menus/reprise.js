// Reprise après une absence (Muscu et Menus) : l'app compte seule les jours sans séance ou sans repas coché,
// puis adapte la reprise (charges, séries, séries d'affilée, rappels) sans tout recalculer. Fonctions pures.
// Les dates sont des clés 'AAAA-MM-JJ' converties en numéros de jour UTC : passage de minuit et changement
// d'heure sans effet sur le compte des jours.
import { dayIndexIn } from './weeks';

const arr = (v) => (Array.isArray(v) ? v : []);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const estCle = (k) => {
  if (typeof k !== 'string' || !DATE_RE.test(k)) return false;
  const t = Date.parse(`${k}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === k;
};

/** Numéro de jour d'une clé 'AAAA-MM-JJ' (null si invalide). */
export const numJour = (k) => (estCle(k) ? Math.round(Date.parse(`${k}T00:00:00Z`) / 86400000) : null);
/** Clé 'AAAA-MM-JJ' d'un numéro de jour. */
export const cleJour = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
/** Lundi (numéro de jour) de la semaine d'un numéro de jour. */
const lundiN = (n) => n - ((new Date(n * 86400000).getUTCDay() + 6) % 7);

/** Jours de a à b (b - a), clés 'AAAA-MM-JJ' ; null si une date est invalide. */
export function joursEntre(a, b) {
  const x = numJour(a);
  const y = numJour(b);
  return x === null || y === null ? null : y - x;
}

/**
 * Jours d'absence : jours depuis la dernière date de la liste (au plus tard aujourd'hui) jusqu'à aujourd'hui.
 * 0 si une date est aujourd'hui, null sans aucune date passée.
 */
export function joursAbsence(dates, today) {
  const t = numJour(today);
  if (t === null) return null;
  let last = null;
  for (const d of arr(dates)) {
    const n = numJour(d);
    if (n !== null && n <= t && (last === null || n > last)) last = n;
  }
  return last === null ? null : t - last;
}

/* ------------------------------------------- Muscu : table des seuils ------------------------------------------- */

/**
 * Table unique des seuils de reprise Muscu (jours sans séance -> adaptation) :
 *  - pct : baisse des charges (0,05 = -5 %), arrondie au matériel vers le bas ;
 *  - moinsUneSerie : une série de moins par exercice (jamais sous 2) pendant la remontée ;
 *  - volumeDepart : volume de départ (la montée en séries repart du début, muscuMontee.rampState) ;
 *  - seances : séances réussies pour revenir à la charge d'avant (remontée progressive).
 */
export const SEUILS_REPRISE = [
  { min: 0, pct: 0, moinsUneSerie: false, volumeDepart: false, seances: 0 },
  { min: 8, pct: 0, moinsUneSerie: true, volumeDepart: false, seances: 1 },
  { min: 14, pct: 0.05, moinsUneSerie: true, volumeDepart: false, seances: 1 },
  { min: 21, pct: 0.1, moinsUneSerie: true, volumeDepart: false, seances: 2 },
  { min: 35, pct: 0.15, moinsUneSerie: true, volumeDepart: false, seances: 3 },
  { min: 60, pct: 0.2, moinsUneSerie: false, volumeDepart: true, seances: 3 },
];
/** À partir de ce nombre de jours sans séance, la reprise s'adapte. */
export const SEUIL_REPRISE_MUSCU = SEUILS_REPRISE[1].min;
/** À partir de ce nombre de jours, le volume repart du départ (muscuMontee.rampState). */
export const SEUIL_VOLUME_DEPART = SEUILS_REPRISE[SEUILS_REPRISE.length - 1].min;
/** Absence gelée pour les séries d'affilée (Muscu et Menus) : la série est gardée jusqu'à 14 jours. */
export const GEL_SERIE_JOURS = 14;
/** Rappel « On reprend ? » : jours sans séance avant le rappel unique. */
export const RAPPEL_REPRISE_JOURS = 3;
/** Carte « Bon retour » des Menus : jours sans repas coché (4 : un oubli de cocher le week-end ne compte pas). */
export const SEUIL_REPRISE_MENUS = 4;
/** Séances notées avant l'absence pour adapter la reprise : en tout début d'historique, rien n'est baissé. */
export const MIN_SEANCES_REPRISE = 3;
/** Gel des séries d'affilée : au plus une absence gelée par fenêtre de 8 semaines. */
export const GEL_FENETRE_JOURS = 56;

/**
 * Jours sans séance à partir desquels la reprise s'adapte, selon le rythme prévu (séances par semaine) : 8 jours
 * au moins, et jamais avant qu'une séance prévue entière ait été sautée (1 séance par semaine : 14 jours).
 */
export function seuilAbsenceMuscu(trainDays) {
  const td = Math.round(Number(trainDays));
  if (!(td >= 1 && td <= 7)) return SEUIL_REPRISE_MUSCU;
  return Math.max(SEUIL_REPRISE_MUSCU, 2 * Math.ceil(7 / td));
}

/** Palier de la table pour un nombre de jours d'absence. */
export function palierReprise(jours) {
  const j = Math.max(0, Math.floor(Number(jours) || 0));
  let out = SEUILS_REPRISE[0];
  for (const s of SEUILS_REPRISE) if (j >= s.min) out = s;
  return out;
}

/** Facteur de charge après k séances réussies depuis le retour (1 = charge d'avant). */
export function facteurRemontee(pct, k, seances) {
  if (!(pct > 0) || !(seances > 0) || k >= seances) return 1;
  return 1 - pct * (1 - Math.max(0, k) / seances);
}

const datesSeances = (log) => {
  const set = new Set();
  for (const s of arr(log)) {
    const n = s && numJour(s.date);
    if (n !== null && n !== undefined) set.add(n);
  }
  return [...set].sort((a, b) => a - b);
};

/**
 * Épisode de reprise Muscu lu dans le journal : la dernière absence d'au moins 8 jours (plus pour un rythme d'une
 * séance par semaine, seuilAbsenceMuscu(opts.trainDays)), entre deux séances ou entre la dernière séance et
 * aujourd'hui. null sans absence récente, ou avec moins de MIN_SEANCES_REPRISE séances avant l'absence.
 * { cle (dernière séance avant l'absence, identifiant de l'épisode), jours, retour (première séance après, ou
 *   null si pas encore revenu), seancesDepuis, actif (remontée en cours), pct, moinsUneSerie, volumeDepart,
 *   seances, enAttente (pas encore revenu) }.
 */
export function episodeReprise(log, today, opts) {
  const t = numJour(today);
  const seuil = seuilAbsenceMuscu(opts && opts.trainDays);
  if (t === null) return null;
  const ds = datesSeances(log).filter((n) => n <= t);
  if (!ds.length) return null;
  const last = ds[ds.length - 1];
  const fiche = (avant, retourN, jours) => {
    const p = palierReprise(jours);
    const seancesDepuis = retourN === null ? 0 : ds.filter((n) => n >= retourN).length;
    return {
      cle: cleJour(avant),
      jours,
      retour: retourN === null ? null : cleJour(retourN),
      seancesDepuis,
      enAttente: retourN === null,
      actif: p.min >= SEUIL_REPRISE_MUSCU && (retourN === null || seancesDepuis < p.seances),
      pct: p.pct,
      moinsUneSerie: p.moinsUneSerie,
      volumeDepart: p.volumeDepart,
      seances: p.seances,
    };
  };
  // en tout début d'historique (1 ou 2 séances avant l'absence), les charges ne sont pas encore connues
  const assez = (i) => i + 1 >= MIN_SEANCES_REPRISE;
  if (t - last >= seuil) return assez(ds.length - 1) ? fiche(last, null, t - last) : null;
  for (let i = ds.length - 2; i >= 0; i--) {
    const gap = ds[i + 1] - ds[i];
    if (gap >= seuil) return assez(i) ? fiche(ds[i], ds[i + 1], gap) : null;
  }
  return null;
}

/**
 * Reprise à appliquer au programme de la semaine : épisode actif et pas refusé (« Garder mes charges » :
 * reglage.garder sur le même épisode). null sinon.
 */
export function repriseMuscu(log, today, reglage, opts) {
  const e = episodeReprise(log, today, opts);
  if (!e || !e.actif) return null;
  const r = reglage && typeof reglage === 'object' ? reglage : {};
  if (r.cle === e.cle && r.garder) return null;
  return e;
}

/** Carte « Bon retour » à montrer : épisode revenu ou en attente, pas encore vu ni refusé. */
export function carteRepriseMuscu(log, today, reglage, opts) {
  const e = episodeReprise(log, today, opts);
  if (!e || !e.actif) return null;
  const r = reglage && typeof reglage === 'object' ? reglage : {};
  if (r.cle === e.cle && (r.vu || r.garder)) return null;
  return e;
}

const faitesDe = (x) => arr(x && x.sets).filter((s) => s && s.done && s.reps > 0);

/**
 * Charge de reprise d'un exercice (remontée progressive) : { kg, k, ref } ou null (rien à adapter).
 *  - ref : meilleure charge de la dernière fois avant l'absence ; k : séances réussies depuis le retour ;
 *  - la charge visée remonte de ref x (1 - pct) à ref en `seances` séances réussies ; une séance ratée
 *    depuis le retour rend la main à la progression normale.
 */
export function chargeReprise(log, exId, reprise, fit) {
  if (!reprise || !(reprise.pct > 0) || !reprise.cle) return null;
  const debut = reprise.retour || null;
  let ref = 0;
  const depuis = [];
  for (const s of arr(log)) {
    if (!s || !Array.isArray(s.exercises)) continue;
    const x = s.exercises.find((e) => e && e.exId === exId);
    const faites = faitesDe(x);
    if (!faites.length) continue;
    if (s.date <= reprise.cle) ref = Math.max(...faites.map((f) => f.kg || 0));
    else if (debut && s.date >= debut) depuis.push({ x, faites });
  }
  if (!(ref > 0)) return null;
  let k = 0;
  for (const d of depuis) {
    const lo = Number(d.x.repsMin) || 0;
    const rate = lo > 0 && d.faites.some((f) => f.reps < lo);
    if (rate) return null;
    k++;
  }
  const f = facteurRemontee(reprise.pct, k, reprise.seances);
  if (f >= 1) return null;
  const brut = ref * f;
  let kg = typeof fit === 'function' ? fit(brut, 'down') : brut;
  if (!(kg > 0) || kg > ref) kg = brut;
  return { kg: Math.round(kg * 10) / 10, k, ref };
}

/* ------------------------------------------- Séries d'affilée gelées ------------------------------------------- */

const voisines = (prev, next) => lundiN(next) - lundiN(prev) <= 7;

/**
 * Semaines d'affilée avec au moins une activité, absence gelée : un trou de `gel` jours au plus ne casse pas
 * la série (les semaines vides ne comptent pas, la série reprend), au plus une fois par fenêtre de 8 semaines
 * (GEL_FENETRE_JOURS) : des absences répétées cassent la série. La semaine en cours sans activité ne casse
 * rien. jours : numéros de jour (ou clés) des activités. { serie, record }.
 */
export function serieSemainesGelee(jours, today, gel = GEL_SERIE_JOURS) {
  const t = numJour(today);
  const ds = [
    ...new Set(arr(jours).map((d) => (typeof d === 'number' ? d : numJour(d))).filter((n) => n !== null && n <= t)),
  ].sort((a, b) => a - b);
  if (t === null || !ds.length) return { serie: 0, record: 0 };
  let record = 0;
  let semaines = new Set([lundiN(ds[0])]);
  let dernierGel = null; // début de la dernière absence gelée de la série en cours
  const gelable = (prev, next) =>
    next - prev <= gel && (dernierGel === null || prev - dernierGel >= GEL_FENETRE_JOURS);
  for (let i = 1; i < ds.length; i++) {
    const prev = ds[i - 1];
    if (!voisines(prev, ds[i])) {
      if (gelable(prev, ds[i])) dernierGel = prev;
      else {
        record = Math.max(record, semaines.size);
        semaines = new Set();
        dernierGel = null;
      }
    }
    semaines.add(lundiN(ds[i]));
  }
  record = Math.max(record, semaines.size);
  const last = ds[ds.length - 1];
  const vivante = voisines(last, t) || gelable(last, t);
  return { serie: vivante ? semaines.size : 0, record };
}

/* ------------------------------------------------- Menus ------------------------------------------------- */

const repasCoche = (r) => !!r && typeof r === 'object' && r.mange !== false;

/** Dates du suivi avec au moins un repas coché « Mangé ». */
export function datesRepasCoches(suivi) {
  const jours = (suivi && suivi.jours) || {};
  return Object.keys(jours).filter((d) => estCle(d) && arr(jours[d] && jours[d].repas).some(repasCoche));
}

/**
 * Absence Menus : { jours, depuis } (jours sans repas coché depuis le dernier, au moins SEUIL_REPRISE_MENUS),
 * null sinon (jamais rien coché : pas de « bon retour »).
 */
export function absenceMenus(suivi, today) {
  const dates = datesRepasCoches(suivi);
  const jours = joursAbsence(dates, today);
  if (jours === null || jours < SEUIL_REPRISE_MENUS) return null;
  const depuis = dates.filter((d) => d <= today).sort().pop();
  return { jours, depuis };
}

/**
 * Repas du plan à recomposer pour reprendre aujourd'hui : jours d'aujourd'hui et après, avec un plat, ni libres,
 * ni gardés, ni déjà cochés. estMange(meal) -> bool. Rend les clés.
 */
export function clesARecomposer(plan, today, estMange) {
  if (!plan || !estCle(plan.weekStart) || !Array.isArray(plan.meals)) return [];
  const idx = joursEntre(plan.weekStart, today);
  if (idx === null || idx > 6) return [];
  const debut = Math.max(0, idx);
  return plan.meals
    .filter(
      (m) =>
        m &&
        typeof m.key === 'string' &&
        m.day >= debut &&
        m.recipeId &&
        !m.free &&
        !m.locked &&
        !m.leftoverOf &&
        !(typeof estMange === 'function' && estMange(m))
    )
    .map((m) => m.key);
}

/**
 * Plan recalculé par le planificateur (remplacement, recomposition, verrou) : il ne connaît ni `express`, ni
 * `repriseDu`, ni `nonCuisines`, gardés d'un plan à l'autre de la même semaine. Rend input tel quel s'il n'y a rien à reporter.
 */
export function reporterMarqueursPlan(prev, input) {
  if (!prev || !input || typeof input !== 'object' || input.weekStart !== prev.weekStart) return input;
  const ajout = {};
  for (const k of ['express', 'repriseDu', 'nonCuisines']) if (prev[k] && !input[k]) ajout[k] = prev[k];
  return Object.keys(ajout).length ? { ...input, ...ajout } : input;
}

/**
 * Plats posés sur un jour déjà passé (semaine composée en cours de semaine) et dont un reste est prévu plus tard :
 * jamais cuisinés, leur reste est donc à acheter. Notés dans `nonCuisines` (clés de repas). Un plat qui était
 * déjà là dans `prev` garde ce qu'on savait de lui. Rend input tel quel s'il n'y a rien à changer.
 */
export function marquerNonCuisines(prev, input, now = new Date()) {
  if (!input || !Array.isArray(input.meals)) return input;
  const jour = dayIndexIn(input.weekStart, now);
  const deja = Array.isArray(input.nonCuisines) ? input.nonCuisines : [];
  const avant = prev && prev.weekStart === input.weekStart && Array.isArray(prev.meals) ? prev : null;
  const out = input.meals
    .filter((m) => {
      if (!m || !m.recipeId || m.free || m.leftoverOf || !(m.day < jour)) return false;
      if (!input.meals.some((x) => x && x.leftoverOf === m.key)) return false;
      const la = avant && avant.meals.find((x) => x && x.key === m.key && x.recipeId === m.recipeId);
      return la ? deja.includes(m.key) || (avant.nonCuisines || []).includes(m.key) : true;
    })
    .map((m) => m.key);
  if (JSON.stringify(out) === JSON.stringify(deja)) return input;
  const next = { ...input, nonCuisines: out };
  if (!out.length) delete next.nonCuisines;
  return next;
}
