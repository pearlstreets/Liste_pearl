// Rappels des menus : réglages et calendrier. Pur, sans stockage ni module natif, donc testable.
// Jours : 0 = lundi ... 6 = dimanche, comme `menus.days` et les clés de repas du plan.
import { estObjet, arr } from './util';
import { parseISO, toISO } from './weeks';
import { cleanMuscu, muscuComplete, trainingWeekdays } from './muscu';
import { bestTrainingHours } from './muscuSetup';
import { SKIP } from './muscuMoves';
import { RAPPEL_REPRISE_JOURS } from './reprise';

export const REMINDER_ID_PREFIX = 'menus-rappel-';
export const REMINDER_PLAN_ID = `${REMINDER_ID_PREFIX}semaine`;
export const REMINDER_SHOP_ID = `${REMINDER_ID_PREFIX}courses`;
const PREP_ID_PREFIX = `${REMINDER_ID_PREFIX}veille-`;
const SEANCE_ID_PREFIX = `${REMINDER_ID_PREFIX}seance-`;
export const REMINDER_PESEE_ID = `${REMINDER_ID_PREFIX}pesee`;
const MANQUEE_ID_PREFIX = `${REMINDER_ID_PREFIX}manquee-`;
// Rappel unique « On reprend ? » après une absence (lib/menus/reprise.js).
export const REMINDER_REPRISE_ID = `${REMINDER_ID_PREFIX}reprise`;
// Avances possibles du rappel « Séance du jour » (minutes avant l'heure habituelle de la séance).
export const SEANCE_AVANCES = [0, 15, 30, 60, 120];
// Rappel « Séance du jour » : tant de minutes avant l'heure habituelle de la séance.
export const SEANCE_AVANCE_MIN = 60;

// Journal vide : semaines de dates programmées pour un jour déplacé ou déjà fait, si l'app n'est pas rouverte.
const SEMAINES_DATEES = 4;
// iOS garde 64 notifications programmées au plus, toute l'app comprise ; de la place reste pour les autres
// rappels (anti-gaspi : 20 au plus, minuteurs de cuisine, fin du repos), même programmés ensuite.
export const NOTIFS_MAX = 64;
const NOTIFS_AUTRES = 24;
/** Nombre de rappels des menus programmables quand `autres` notifications de l'app le sont déjà. */
export const placeRappels = (autres) => NOTIFS_MAX - Math.max(NOTIFS_AUTRES, Number(autres) || 0);

export const REMINDER_SOURCE = 'menus';
export const PREP_HOUR = 19;
export const LONG_RECIPE_MIN = 60;
const MEAT_FISH_AISLE = 'viandes-poissons';
const SEAFOOD_ALLERGENS = ['poisson', 'crustaces', 'mollusques'];
const MAX_NAMES = 2;

export const defaultReminders = () => ({
  plan: { on: false, weekday: 6, hour: 10, minute: 0 },
  shop: { on: false, weekday: 5, hour: 10, minute: 0 },
  prep: { on: false },
  seance: { on: false, avance: SEANCE_AVANCE_MIN },
  pesee: { on: false, hour: 7, minute: 30, weekday: null },
  // Séance prévue mais pas faite : rappel le lendemain matin.
  manquee: { on: false, hour: 8, minute: 0 },
  // Retour après une pause (retourPause.js) : null = suit les autres rappels (actif dès qu'un est accepté).
  retour: { on: null },
});

const entierDans = (v, min, max, repli) =>
  Number.isInteger(v) && v >= min && v <= max ? v : repli;

function cleanWeekly(v, def) {
  const e = estObjet(v) ? v : {};
  return {
    on: e.on === true,
    weekday: entierDans(e.weekday, 0, 6, def.weekday),
    hour: entierDans(e.hour, 0, 23, def.hour),
    minute: entierDans(e.minute, 0, 59, def.minute),
  };
}

/** Réglages lisibles quoi qu'il arrive : toute valeur corrompue revient au défaut (désactivé). */
export function cleanReminders(v) {
  const def = defaultReminders();
  const r = estObjet(v) ? v : {};
  return {
    plan: cleanWeekly(r.plan, def.plan),
    shop: cleanWeekly(r.shop, def.shop),
    prep: { on: estObjet(r.prep) && r.prep.on === true },
    seance: {
      on: estObjet(r.seance) && r.seance.on === true,
      avance:
        estObjet(r.seance) && SEANCE_AVANCES.includes(r.seance.avance)
          ? r.seance.avance
          : SEANCE_AVANCE_MIN,
    },
    pesee: {
      ...cleanDaily(r.pesee, def.pesee),
      // null = tous les jours (réglage d'avant), 0-6 = une fois par semaine ce jour-là.
      weekday: estObjet(r.pesee) ? entierDans(r.pesee.weekday, 0, 6, null) : null,
    },
    manquee: cleanDaily(r.manquee, def.manquee),
    retour: {
      on: estObjet(r.retour) && typeof r.retour.on === 'boolean' ? r.retour.on : null,
    },
  };
}

function cleanDaily(v, def) {
  const e = estObjet(v) ? v : {};
  return {
    on: e.on === true,
    hour: entierDans(e.hour, 0, 23, def.hour),
    minute: entierDans(e.minute, 0, 59, def.minute),
  };
}

/**
 * Rappel « Séance du jour » possible pour cette fiche Muscu : { weekdays (0 = lundi), hour, minute (heure du
 * rappel), seanceHour (heure habituelle de la séance) }, ou null si la fiche n'est pas remplie ou n'a aucun
 * jour d'entraînement (rappel alors non proposé).
 */
export function seanceReminderInfo(fiche, avance = SEANCE_AVANCE_MIN) {
  try {
    if (!estObjet(fiche) || !muscuComplete(fiche)) return null;
    const m = cleanMuscu(fiche);
    const weekdays = arr(trainingWeekdays(m)).filter(
      (d) => Number.isInteger(d) && d >= 0 && d <= 6
    );
    if (!weekdays.length) return null;
    let seanceHour = Number.isInteger(m.trainHour) ? m.trainHour : null;
    if (seanceHour === null) {
      const best = bestTrainingHours(m);
      seanceHour = best.length ? best[0].hour : null;
    }
    if (seanceHour === null) return null;
    const av = SEANCE_AVANCES.includes(avance) ? avance : SEANCE_AVANCE_MIN;
    const at = Math.max(0, seanceHour * 60 - av);
    return { weekdays, hour: Math.floor(at / 60), minute: at % 60, seanceHour };
  } catch {
    return null;
  }
}

/**
 * Séance prévue ce jour-là (Date) ? Jours habituels, plus les séances déplacées ou passées (`moves` de la
 * fiche), comme la semaine affichée (movedWeekPlan) : une journée disparue du programme est ignorée.
 */
function seancePrevueLe(jour, info, muscu, program) {
  const mv = estObjet(muscu.moves) ? muscu.moves[toISO(jour)] : null;
  if (mv === 'rest' || mv === SKIP) return false;
  if (mv && arr(program && program.days).some((d) => estObjet(d) && d.id === mv)) return true;
  return info.weekdays.includes((jour.getDay() + 6) % 7);
}

const datesFaites = (log) =>
  new Set(
    arr(log)
      .map((x) => (estObjet(x) ? x.date : null))
      .filter((d) => typeof d === 'string')
  );

/** Dates des séances notées à la main dans le suivi du jour (MENUS_SUIVI), triées. */
export const seancesDuSuivi = (suivi) =>
  Object.entries(estObjet(suivi) && estObjet(suivi.jours) ? suivi.jours : {})
    .filter(([, j]) => estObjet(j) && estObjet(j.seance) && j.seance.faite === true)
    .map(([d]) => d)
    .sort();

/** Journal Muscu complété des séances notées à la main dans le suivi du jour. */
export function journalAvecSuivi(log, suivi) {
  const faites = datesFaites(log);
  return [
    ...arr(log),
    ...seancesDuSuivi(suivi)
      .filter((d) => !faites.has(d))
      .map((date) => ({ date })),
  ];
}

export const anyReminderOn = (v) => {
  const r = cleanReminders(v);
  return (
    r.plan.on ||
    r.shop.on ||
    r.prep.on ||
    r.seance.on ||
    r.pesee.on ||
    r.manquee.on ||
    r.retour.on === true
  );
};

/** Jour attendu par le déclencheur hebdomadaire : 1 = dimanche ... 7 = samedi. */
export const toTriggerWeekday = (weekday) => ((weekday + 1) % 7) + 1;

function contientViandeOuPoisson(recipe, ingredients) {
  const cat = estObjet(ingredients) ? ingredients : {};
  return arr(recipe.ingredients).some((i) => {
    if (!estObjet(i)) return false;
    const info = cat[String(i.key)];
    if (!estObjet(info)) return false;
    return (
      info.aisle === MEAT_FISH_AISLE ||
      arr(info.allergens).some((a) => SEAFOOD_ALLERGENS.includes(a))
    );
  });
}

/** Recette à anticiper la veille : viande ou poisson, ou plus de 60 minutes. */
export function needsPrep(recipe, ingredients) {
  if (!estObjet(recipe)) return false;
  return Number(recipe.timeMin) > LONG_RECIPE_MIN || contientViandeOuPoisson(recipe, ingredients);
}

/**
 * Une entrée par veille à venir : { day: 'AAAA-MM-JJ' du repas, at: Date, meals: [{ recipeId, mealKey }] }.
 * Un reste, un soir libre ou une recette inconnue ne demandent rien ; une veille passée est ignorée.
 */
export function prepDays({ plan, recipeById, ingredients, now = new Date() }) {
  if (!estObjet(plan) || !parseISO(plan.weekStart)) return [];
  const trouver = (id) =>
    recipeById && typeof recipeById.get === 'function' ? recipeById.get(id) : undefined;
  const parJour = new Map();
  for (const m of arr(plan.meals)) {
    if (!estObjet(m) || !m.recipeId || m.free || m.leftoverOf || m.batchOf) continue;
    const rang = /^([0-6])-(matin|midi|soir)$/.exec(String(m.key));
    if (!rang || !needsPrep(trouver(m.recipeId), ingredients)) continue;
    const jour = Number(rang[1]);
    if (!parJour.has(jour)) parJour.set(jour, []);
    const liste = parJour.get(jour);
    if (!liste.some((x) => x.recipeId === m.recipeId))
      liste.push({ recipeId: m.recipeId, mealKey: m.key });
  }
  const out = [];
  for (const jour of [...parJour.keys()].sort((a, b) => a - b)) {
    const repas = parseISO(plan.weekStart);
    repas.setDate(repas.getDate() + jour);
    const at = new Date(
      repas.getFullYear(),
      repas.getMonth(),
      repas.getDate() - 1,
      PREP_HOUR,
      0,
      0
    );
    if (at.getTime() > now.getTime()) out.push({ day: toISO(repas), at, meals: parJour.get(jour) });
  }
  return out;
}

function nomsRecettes(meals, texts) {
  const noms = [];
  for (const m of meals) {
    let nom = '';
    try {
      nom = texts && texts.recipeTitle ? texts.recipeTitle(m.recipeId) : '';
    } catch {
      nom = '';
    }
    if (typeof nom === 'string' && nom.trim()) noms.push(nom.trim());
  }
  return noms.slice(0, MAX_NAMES).join(', ');
}

/**
 * Rappels « Séance manquée » : pour chaque jour d'entraînement d'hier à dans 6 jours sans séance notée ce
 * jour-là, un rappel le lendemain à hour:minute (seulement s'il est encore à venir). Rend
 * [{ day ('AAAA-MM-JJ' de la séance prévue), at (Date) }]. Fiche incomplète ou illisible : [].
 */
export function missedSessionDays({ muscu, program, log, hour, minute, now = new Date() }) {
  try {
    const info = seanceReminderInfo(muscu);
    if (!info) return [];
    const faits = datesFaites(log);
    const out = [];
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
    for (let i = -1; i <= 6; i++) {
      const jour = new Date(base);
      jour.setDate(base.getDate() + i);
      if (!seancePrevueLe(jour, info, muscu, program)) continue;
      const day = toISO(jour);
      if (faits.has(day)) continue;
      const at = new Date(jour.getFullYear(), jour.getMonth(), jour.getDate() + 1, hour, minute);
      if (at.getTime() > now.getTime()) out.push({ day, at });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Absence Muscu pour les rappels : à partir de la dernière séance notée, premier jour d'entraînement prévu
 * sans séance (premier), puis `limite` = premier jour d'entraînement prévu au moins 3 jours après `premier` :
 * le rappel unique « On reprend ? » part ce jour-là, jamais un jour sans séance prévue, et aucun rappel de
 * séance ni de séance manquée n'est programmé à partir de là (pas de rappels en boucle).
 * Rend { premier, limite } (Date à midi) ou null (journal vide, fiche incomplète).
 */
export function absenceRappels({ muscu, program, log, now = new Date() }) {
  try {
    const info = seanceReminderInfo(muscu);
    if (!info || !info.weekdays.length) return null;
    const dates = arr(log)
      .map((x) => (estObjet(x) ? x.date : null))
      .filter((d) => typeof d === 'string' && parseISO(d));
    if (!dates.length) return null;
    const last = dates.sort().pop();
    const d0 = parseISO(last);
    const base = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate(), 12);
    // Trois semaines : une séance passée ne doit pas faire perdre la suivante.
    const prochainPrevu = (depuis, premierDecalage) => {
      for (let i = premierDecalage; i < premierDecalage + 21; i++) {
        const jour = new Date(depuis);
        jour.setDate(depuis.getDate() + i);
        if (seancePrevueLe(jour, info, muscu, program)) return jour;
      }
      return null;
    };
    const premier = prochainPrevu(base, 1);
    const limite = premier && prochainPrevu(premier, RAPPEL_REPRISE_JOURS);
    return limite ? { premier, limite } : null;
  } catch {
    return null;
  }
}

const hebdo = (e) => ({
  type: 'weekly',
  weekday: toTriggerWeekday(e.weekday),
  hour: e.hour,
  minute: e.minute,
});

/**
 * Calendrier complet voulu : [{ identifier, content, trigger }]. Identifiants stables : reprogrammer
 * remplace, jamais de doublon. `t` reçoit une clé du namespace `menus`. `log` = journal Muscu, `suivi` =
 * suivi du jour (séances notées à la main), `place` = nombre de rappels à ne pas dépasser : les dates de séance
 * les plus lointaines sont alors retirées.
 */
export function buildReminderSchedule({
  reminders,
  plan,
  recipeById,
  ingredients,
  texts,
  t,
  muscu,
  program,
  log: journal,
  suivi,
  place = placeRappels(0),
  now = new Date(),
}) {
  const r = cleanReminders(reminders);
  const out = [];
  const log = journalAvecSuivi(journal, suivi);
  const lointains = []; // dates de séance au-delà de la première : retirées d'abord si la place manque
  const seance = r.seance.on ? seanceReminderInfo(muscu, r.seance.avance) : null;
  // Journal non vide : rappels de séance datés (7 prochains jours) et arrêtés à la limite de l'absence, puis
  // un seul « On reprend ? ». Journal vide : rappels hebdomadaires, sauf les jours déplacés ou déjà faits (datés).
  // Une séance notée à la main ne remplit pas le journal : elle fait seulement taire son jour.
  const absence =
    (r.seance.on || r.manquee.on) && absenceRappels({ muscu, program, log: journal, now })
      ? absenceRappels({ muscu, program, log, now })
      : null;
  // Comparaison par jour : la séance du jour de « On reprend ? » n'a pas d'autre rappel.
  const avantLimite = (jour) => !absence || toISO(jour) < toISO(absence.limite);
  const seanceContenu = (s) => ({
    title: t('reminders.seanceTitle'),
    body: t('reminders.seanceBody', { heure: `${String(s.seanceHour).padStart(2, '0')}:00` }),
    data: { source: REMINDER_SOURCE, target: 'today' },
  });
  if (seance) {
    const faites = datesFaites(log);
    const heureLe = (j, plus = 0) =>
      new Date(j.getFullYear(), j.getMonth(), j.getDate() + plus, seance.hour, seance.minute);
    const rappels = [];
    const aFaire = (at) => seancePrevueLe(at, seance, muscu, program) && !faites.has(toISO(at));
    for (let i = 0; i < 7; i++) {
      const jour = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12);
      const d = (jour.getDay() + 6) % 7;
      const at = heureLe(jour);
      const aVenir = at.getTime() > now.getTime();
      const triggers = [];
      if (absence) {
        if (aVenir && avantLimite(jour) && aFaire(at)) triggers.push({ type: 'date', date: at });
      } else if (seance.weekdays.includes(d)) {
        // Séance de cette semaine déplacée, passée ou faite : le rappel reprend les semaines suivantes, daté,
        // et redevient hebdomadaire à la prochaine mise à jour du calendrier.
        if (!aVenir || aFaire(at))
          triggers.push(hebdo({ weekday: d, hour: seance.hour, minute: seance.minute }));
        else
          for (let s = 1; s <= SEMAINES_DATEES; s++) {
            const date = heureLe(jour, 7 * s);
            if (aFaire(date)) triggers.push({ type: 'date', date });
          }
      } else if (aVenir && aFaire(at)) triggers.push({ type: 'date', date: at });
      triggers.forEach((trigger, n) => {
        const rappel = {
          identifier: `${SEANCE_ID_PREFIX}${d}${n ? `-${toISO(trigger.date)}` : ''}`,
          content: seanceContenu(seance),
          trigger,
        };
        rappels.push(rappel);
        if (n) lointains.push(rappel);
      });
    }
    // Rappels hebdomadaires : du lundi au dimanche, comme avant.
    if (!absence) rappels.sort((a, b) => a.identifier.localeCompare(b.identifier));
    out.push(...rappels);
  }
  if (absence) {
    const l = absence.limite;
    const h = seance ? seance.seanceHour : r.manquee.hour;
    const mi = seance ? 0 : r.manquee.minute;
    const at = new Date(l.getFullYear(), l.getMonth(), l.getDate(), h, mi);
    if (at.getTime() > now.getTime())
      out.push({
        identifier: REMINDER_REPRISE_ID,
        content: {
          title: t('reminders.repriseTitle'),
          body: t('reminders.repriseBody'),
          data: { source: REMINDER_SOURCE, target: 'today' },
        },
        trigger: { type: 'date', date: at },
      });
  }
  if (r.pesee.on)
    out.push({
      identifier: REMINDER_PESEE_ID,
      content: {
        title: t('reminders.peseeTitle'),
        body: t('reminders.peseeBody'),
        data: { source: REMINDER_SOURCE, target: 'today' },
      },
      trigger:
        r.pesee.weekday === null
          ? { type: 'daily', hour: r.pesee.hour, minute: r.pesee.minute }
          : hebdo(r.pesee),
    });
  if (r.manquee.on)
    for (const m of missedSessionDays({
      muscu,
      program,
      log,
      hour: r.manquee.hour,
      minute: r.manquee.minute,
      now,
    }).filter((x) => avantLimite(parseISO(x.day))))
      out.push({
        identifier: `${MANQUEE_ID_PREFIX}${m.day}`,
        content: {
          title: t('reminders.manqueeTitle'),
          body: t('reminders.manqueeBody'),
          data: { source: REMINDER_SOURCE, target: 'today' },
        },
        trigger: { type: 'date', date: m.at },
      });
  if (r.plan.on)
    out.push({
      identifier: REMINDER_PLAN_ID,
      content: {
        title: t('reminders.planTitle'),
        body: t('reminders.planBody'),
        data: { source: REMINDER_SOURCE, target: 'week' },
      },
      trigger: hebdo(r.plan),
    });
  if (r.shop.on)
    out.push({
      identifier: REMINDER_SHOP_ID,
      content: {
        title: t('reminders.shopTitle'),
        body: t('reminders.shopBody'),
        data: { source: REMINDER_SOURCE, target: 'shop' },
      },
      trigger: hebdo(r.shop),
    });
  if (r.prep.on)
    for (const p of prepDays({ plan, recipeById, ingredients, now })) {
      const noms = nomsRecettes(p.meals, texts);
      const seule = p.meals.length === 1 ? p.meals[0] : null;
      out.push({
        identifier: `${PREP_ID_PREFIX}${p.day}`,
        content: {
          title: t('reminders.prepTitle'),
          body: noms
            ? t('reminders.prepBody', { recipes: noms, interpolation: { escapeValue: false } })
            : t('reminders.prepBodyPlain'),
          data: {
            source: REMINDER_SOURCE,
            target: 'week',
            ...(seule ? { recipeId: seule.recipeId, mealKey: seule.mealKey } : {}),
          },
        },
        trigger: { type: 'date', date: p.at },
      });
    }
  const trop = out.length - place;
  if (trop <= 0) return out;
  const retires = new Set(
    lointains.sort((a, b) => b.trigger.date.getTime() - a.trigger.date.getTime()).slice(0, trop)
  );
  return out.filter((x) => !retires.has(x));
}

/** Destination d'une notification touchée, null si elle ne vient pas de ces rappels. */
export function reminderTarget(data) {
  if (!estObjet(data) || data.source !== REMINDER_SOURCE) return null;
  const target = data.target === 'shop' || data.target === 'today' ? data.target : 'week';
  const recipeId = typeof data.recipeId === 'string' && data.recipeId ? data.recipeId : null;
  const mealKey = typeof data.mealKey === 'string' && data.mealKey ? data.mealKey : null;
  return { target, recipeId, mealKey };
}
