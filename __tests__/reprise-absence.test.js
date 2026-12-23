// Reprise après une absence (lib/menus/reprise.js) : jours d'absence calculés seuls, table de reprise Muscu,
// remontée des charges, rotation reprise, séries gelées jusqu'à 14 jours, record gardé, rappel unique
// « On reprend ? », recomposition des seuls jours restants des Menus.
import {
  numJour,
  joursEntre,
  joursAbsence,
  SEUILS_REPRISE,
  palierReprise,
  facteurRemontee,
  episodeReprise,
  repriseMuscu,
  carteRepriseMuscu,
  chargeReprise,
  serieSemainesGelee,
  absenceMenus,
  clesARecomposer,
  seuilAbsenceMuscu,
  reporterMarqueursPlan,
} from '../lib/menus/reprise';
import { decide } from '../lib/menus/muscuProgression';
import { buildProgram, cleanLog, suggestSets, nextDay, trainingStats, startSession, sessionOpts } from '../lib/menus/muscuTraining';
import { progressiveProgram, rampState } from '../lib/menus/muscuMontee';
import { explainLoad } from '../lib/menus/muscuSeance';
import { exerciseById } from '../lib/menus/muscuExercises';
import { cleanMuscu } from '../lib/menus/muscu';
import { buildReminderSchedule } from '../lib/menus/reminders';
import { faitsSurPrevus, semainesDAffilee, recordSemaines } from '../lib/menus/menusElan';
import { generatePlan, replaceMeals } from '../lib/menus/planner';
import { getRecipes, getIngredients } from '../lib/menus/recipes';

const DAY = 86400000;
const addDays = (key, n) => new Date(Date.parse(`${key}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const at = (key, h = 18) => Date.parse(`${key}T${String(h).padStart(2, '0')}:00:00`);
const sess = (date, exs, dayId = 'j1', h = 18) => ({
  id: `s${date}${h}${dayId}`,
  startedAt: at(date, h),
  endedAt: at(date, h) + 3600000,
  dayId,
  split: 'full',
  exercises: exs.map(([exId, sets, repsMin = 6, repsMax = 10]) => ({
    exId,
    rest: 90,
    repsMin,
    repsMax,
    sets: sets.map(([kg, reps]) => ({ kg, reps, done: true })),
  })),
});
// Historique de 3 séances (minimum pour adapter la reprise) : 4 et 2 jours avant, puis `date`.
const histo = (date, exs, dayId = 'j1', h = 18) => [
  sess(addDays(date, -4), exs, dayId),
  sess(addDays(date, -2), exs, dayId),
  sess(date, exs, dayId, h),
];
const EX = 'developpe-couche';
const snap25 = (exId, kg, dir) => (dir === 'down' ? Math.floor(kg / 2.5) * 2.5 : Math.ceil(kg / 2.5) * 2.5);

describe('jours d’absence', () => {
  test('différence de jours calendaires, insensible au passage à l’heure d’été ou d’hiver', () => {
    expect(joursEntre('2026-03-28', '2026-03-30')).toBe(2); // heure d'été (29/03)
    expect(joursEntre('2026-10-24', '2026-10-26')).toBe(2); // heure d'hiver (25/10)
    expect(joursEntre('2026-12-31', '2027-01-01')).toBe(1);
    expect(numJour('2026-02-30')).toBeNull();
  });
  test('passage de minuit : la veille compte 1 jour, une séance tardive reste sur sa date', () => {
    expect(joursAbsence(['2026-11-01'], '2026-11-02')).toBe(1);
    expect(joursAbsence(['2026-11-02'], '2026-11-02')).toBe(0);
    // séance commencée à 23 h 30 : rangée à sa date de début, pas au lendemain
    const l = cleanLog(histo('2026-11-01', [[EX, [[50, 8]]]], 'j1', 23));
    expect(l[l.length - 1].date).toBe('2026-11-01');
    expect(episodeReprise(l, '2026-11-09').jours).toBe(8);
  });
  test('dates futures ignorées, rien noté : null', () => {
    expect(joursAbsence(['2026-11-20'], '2026-11-10')).toBeNull();
    expect(joursAbsence([], '2026-11-10')).toBeNull();
  });
});

describe('table de reprise Muscu (une seule table)', () => {
  test('paliers exacts', () => {
    expect(SEUILS_REPRISE.map((p) => [p.min, p.pct, p.moinsUneSerie, p.volumeDepart, p.seances])).toEqual([
      [0, 0, false, false, 0],
      [8, 0, true, false, 1],
      [14, 0.05, true, false, 1],
      [21, 0.1, true, false, 2],
      [35, 0.15, true, false, 3],
      [60, 0.2, false, true, 3],
    ]);
    const cas = [
      [0, 0], [7, 0], [8, 0], [13, 0], [14, 0.05], [20, 0.05], [21, 0.1], [34, 0.1], [35, 0.15], [59, 0.15], [60, 0.2], [400, 0.2],
    ];
    for (const [j, pct] of cas) expect(`${j}:${palierReprise(j).pct}`).toBe(`${j}:${pct}`);
    expect(palierReprise(13).moinsUneSerie).toBe(true);
    expect(palierReprise(60).volumeDepart).toBe(true);
  });
  test('moins de 8 jours : aucune réduction, aucune carte', () => {
    const l = cleanLog(histo('2026-11-02', [[EX, [[60, 8], [60, 8], [60, 8]]]]));
    expect(episodeReprise(l, '2026-11-09')).toBeNull();
    expect(repriseMuscu(l, '2026-11-09')).toBeNull();
    expect(carteRepriseMuscu(l, '2026-11-09')).toBeNull();
    const p = buildProgram({ days: 3, place: 'salle', level: 'intermediaire' });
    const r = progressiveProgram(p, { log: l, profile: { level: 'intermediaire' }, today: '2026-11-09' });
    expect(r.reprise).toBeNull();
    expect(r.program.days.every((d) => !d.reprise)).toBe(true);
  });
});

describe('absence selon le rythme et le début d’historique', () => {
  test('1 séance par semaine : pas d’absence avant 14 jours ; 3 par semaine : 8 jours', () => {
    expect(seuilAbsenceMuscu(1)).toBe(14);
    expect(seuilAbsenceMuscu(2)).toBe(8);
    expect(seuilAbsenceMuscu(3)).toBe(8);
    expect(seuilAbsenceMuscu(undefined)).toBe(8);
    const l = cleanLog(histo('2026-11-02', [[EX, [[60, 8]]]]));
    expect(episodeReprise(l, '2026-11-12', { trainDays: 1 })).toBeNull(); // 10 jours, rythme hebdomadaire
    expect(episodeReprise(l, '2026-11-12', { trainDays: 3 })).toMatchObject({ jours: 10 });
    expect(episodeReprise(l, '2026-11-16', { trainDays: 1 })).toMatchObject({ jours: 14, pct: 0.05 });
    // séances hebdomadaires régulières (7 jours d'écart) : jamais d'absence
    const hebdo = cleanLog([0, 7, 14, 21].map((n) => sess(addDays('2026-10-05', n), [[EX, [[60, 8]]]])));
    expect(episodeReprise(hebdo, addDays('2026-10-26', 8), { trainDays: 1 })).toBeNull();
  });
  test('1 ou 2 séances seulement avant l’absence : aucune baisse, aucune carte', () => {
    const une = cleanLog([sess('2026-09-01', [[EX, [[60, 8]]]])]);
    const deux = cleanLog([sess('2026-08-30', [[EX, [[60, 8]]]]), sess('2026-09-01', [[EX, [[60, 8]]]])]);
    for (const l of [une, deux]) {
      expect(episodeReprise(l, '2026-10-20')).toBeNull();
      expect(carteRepriseMuscu(l, '2026-10-20')).toBeNull();
    }
  });
});

describe('remontée des charges', () => {
  test('facteur : de 1 - pct à 1 en `seances` séances', () => {
    expect(facteurRemontee(0.15, 0, 3)).toBeCloseTo(0.85);
    expect(facteurRemontee(0.15, 1, 3)).toBeCloseTo(0.9);
    expect(facteurRemontee(0.15, 2, 3)).toBeCloseTo(0.95);
    expect(facteurRemontee(0.15, 3, 3)).toBe(1);
  });
  test('18 jours : -5 % arrondi au matériel, puis retour à la charge d’avant après une séance réussie', () => {
    const avant = histo('2026-11-02', [[EX, [[80, 8], [80, 8], [80, 8]]]]);
    const l = cleanLog(avant);
    const today = addDays('2026-11-02', 18);
    const e = repriseMuscu(l, today);
    expect(e).toMatchObject({ jours: 18, pct: 0.05, enAttente: true, moinsUneSerie: true });
    const c = chargeReprise(l, EX, e, (kg) => snap25(EX, kg, 'down'));
    expect(c).toEqual({ kg: 75, k: 0, ref: 80 });
    const planned = { exId: EX, sets: 3, repsMin: 6, repsMax: 10 };
    const s1 = suggestSets(l, planned, snap25, null, { reprise: e });
    expect(s1.every((x) => x.kg === 75 && x.reps === 6)).toBe(true);
    // revenu : une séance réussie à 75 kg, la remontée est finie (1 séance pour ce palier)
    const l2 = cleanLog([...avant, sess(today, [[EX, [[75, 8], [75, 8], [75, 8]]]])]);
    const e2 = repriseMuscu(l2, addDays(today, 2));
    expect(e2).toBeNull();
    // le record d'avant n'est jamais perdu : la séance de reprise s'ajoute au journal
    expect(l2.length).toBe(4);
  });
  test('40 jours : -15 % puis remontée en 3 séances, jamais au-dessus de la charge d’avant', () => {
    const avant = histo('2026-09-01', [[EX, [[100, 8], [100, 8], [100, 8]]]]);
    const r1 = '2026-10-11';
    const planned = { exId: EX, sets: 3, repsMin: 6, repsMax: 10 };
    const fit = (kg) => snap25(EX, kg, 'down');
    let l = cleanLog(avant);
    let e = repriseMuscu(l, r1);
    expect(e.pct).toBe(0.15);
    expect(chargeReprise(l, EX, e, fit).kg).toBe(85);
    l = cleanLog([...avant, sess(r1, [[EX, [[85, 8], [85, 8], [85, 8]]]])]);
    e = repriseMuscu(l, addDays(r1, 2));
    expect(e).toMatchObject({ retour: r1, seancesDepuis: 1, actif: true });
    expect(chargeReprise(l, EX, e, fit).kg).toBe(90);
    const s2 = suggestSets(l, planned, snap25, null, { reprise: e });
    expect(s2[0].kg).toBeGreaterThanOrEqual(90);
    expect(s2[0].kg).toBeLessThanOrEqual(100);
    l = cleanLog([...l, sess(addDays(r1, 2), [[EX, [[90, 8], [90, 8], [90, 8]]]])]);
    e = repriseMuscu(l, addDays(r1, 4));
    expect(chargeReprise(l, EX, e, fit).kg).toBe(95);
    l = cleanLog([...l, sess(addDays(r1, 4), [[EX, [[95, 8], [95, 8], [95, 8]]]])]);
    expect(repriseMuscu(l, addDays(r1, 6))).toBeNull();
  });
  test('séance ratée pendant la remontée : la progression normale reprend la main', () => {
    const l = cleanLog([
      ...histo('2026-09-01', [[EX, [[100, 8], [100, 8], [100, 8]]]]),
      sess('2026-10-11', [[EX, [[85, 4], [85, 4], [85, 3]]]]),
    ]);
    const e = repriseMuscu(l, '2026-10-13');
    expect(chargeReprise(l, EX, e, (kg) => kg)).toBeNull();
  });
  test('« Garder mes charges » : aucune adaptation pour cet épisode', () => {
    const l = cleanLog(histo('2026-11-02', [[EX, [[80, 8]]]]));
    const today = '2026-11-25';
    const e = episodeReprise(l, today);
    expect(repriseMuscu(l, today, { cle: e.cle, garder: true })).toBeNull();
    expect(carteRepriseMuscu(l, today, { cle: e.cle, vu: true })).toBeNull();
    expect(repriseMuscu(l, today, { cle: e.cle, vu: true })).not.toBeNull();
    // un réglage d'un autre épisode n'a aucun effet
    expect(carteRepriseMuscu(l, today, { cle: '2026-01-01', garder: true })).not.toBeNull();
    expect(cleanMuscu({ reprise: { cle: e.cle, vu: 1, garder: 'x' } }).reprise).toBeDefined();
  });
  test('séance de la semaine : une série de moins, charge adaptée et expliquée', () => {
    const p = buildProgram({ days: 3, place: 'salle', level: 'intermediaire' });
    const ex0 = p.days[0].exercises.find((x) => !exerciseById(x.exId).bw);
    const l = cleanLog(
      histo('2026-11-02', [[ex0.exId, [[60, 8], [60, 8], [60, 8]], ex0.repsMin, ex0.repsMax]], p.days[0].id)
    );
    const prof = { level: 'intermediaire' };
    const base = progressiveProgram(p, { log: l, profile: prof, today: '2026-11-04' });
    const today = '2026-11-25'; // 23 jours : -10 %
    const r = progressiveProgram(p, { log: l, profile: prof, today });
    expect(r.reprise).toMatchObject({ jours: 23, pct: 0.1 });
    const d0 = r.program.days[0];
    expect(d0.reprise.pct).toBe(0.1);
    const ex = (res) => res.program.days[0].exercises.find((x) => x.exId === ex0.exId);
    expect(ex(r).sets).toBe(Math.max(2, ex(base).sets - 1));
    const s = startSession(l, d0, at(today), snap25, prof);
    expect(s.reprise).toEqual({ jours: 23, pct: 0.1 });
    const kg = s.exercises.find((x) => x.exId === ex0.exId).sets[0].kg;
    expect(kg).toBe(52.5); // 60 x 0,9 = 54, arrondi vers le bas au matériel
    const why = explainLoad({
      perfs: [{ sets: [{ kg: 60, reps: 8 }], repsMin: ex0.repsMin, repsMax: ex0.repsMax }],
      planned: ex0,
      ex: exerciseById(ex0.exId),
      kg,
      reprise: s.reprise,
    });
    expect(why).toMatchObject({ kind: 'reprise', jours: 23, pct: 10, proposed: 52.5 });
    expect(sessionOpts(d0)).toEqual({ reprise: d0.reprise });
  });
  test('baisse venue d’ailleurs (deux échecs) : l’explication ne parle pas de reprise', () => {
    const ex = exerciseById(EX);
    const planned = { exId: EX, sets: 3, repsMin: 6, repsMax: 10 };
    const perfs = [
      { sets: [{ kg: 60, reps: 3 }], repsMin: 6, repsMax: 10 },
      { sets: [{ kg: 60, reps: 3 }], repsMin: 6, repsMax: 10 },
    ];
    const dec = decide({ perfs, planned: { repsMin: 6, repsMax: 10, sets: 3 }, ex, fit: (v) => v });
    expect(dec.kg).toBeLessThan(60);
    const kg = Math.round(dec.kg * 10) / 10;
    const why = explainLoad({ perfs, planned, ex, kg, reprise: { jours: 20, pct: 0.05 } });
    expect(why && why.kind).not.toBe('reprise');
    // charge sous la progression normale : c'est bien la reprise
    const bas = explainLoad({ perfs, planned, ex, kg: kg - 5, reprise: { jours: 40, pct: 0.15 } });
    expect(bas).toMatchObject({ kind: 'reprise', pct: 15 });
  });
  test('60 jours et plus : -20 % et volume de départ ; moins de 60 jours : volume gardé', () => {
    const p = buildProgram({ days: 3, place: 'salle', level: 'intermediaire' });
    const ids = p.days[0].exercises.slice(0, 3).map((x) => x.exId);
    const weeks = Array.from({ length: 6 }, (_, w) =>
      sess(addDays('2026-08-03', w * 7), ids.map((id) => [id, [[40, 8 + w], [40, 8 + w], [40, 8 + w]]]), p.days[0].id)
    );
    const l = cleanLog(weeks);
    const last = l[l.length - 1].date;
    const avant = rampState(l, { level: 'intermediaire', today: addDays(last, 1), trainDays: 3 });
    const court = rampState(l, { level: 'intermediaire', today: addDays(last, 30), trainDays: 3 });
    const long = rampState(l, { level: 'intermediaire', today: addDays(last, 70), trainDays: 3 });
    expect(court.target).toBeGreaterThanOrEqual(long.target);
    expect(long.week).toBe(1);
    // 70 jours : volume de départ, comme un premier programme
    const neuf = rampState(cleanLog([l[0]]), { level: 'intermediaire', today: addDays(l[0].date, 1), trainDays: 3 });
    expect(long.target).toBe(neuf.target);
    // 30 jours : volume d'avant gardé (base atteinte), pas de retour à la semaine 1
    expect(court.target).toBeGreaterThanOrEqual(avant.base);
    expect(court.target).toBeGreaterThan(long.target);
    expect(court.week).toBeGreaterThanOrEqual(1);
    const e = repriseMuscu(l, addDays(last, 70));
    expect(e).toMatchObject({ pct: 0.2, volumeDepart: true, moinsUneSerie: false });
  });
});

describe('rotation des séances', () => {
  test('reprend là où elle s’était arrêtée, jamais un retour brutal à la première', () => {
    const p = buildProgram({ days: 3, place: 'salle', level: 'intermediaire' });
    const l = cleanLog([
      sess('2026-09-01', [[EX, [[60, 8]]]], p.days[0].id),
      sess('2026-09-03', [[EX, [[60, 8]]]], p.days[1].id),
    ]);
    // 40 jours plus tard, la suivante reste la 3e séance
    expect(nextDay(p, l).id).toBe(p.days[2].id);
  });
});

describe('séries d’affilée gelées et record', () => {
  const lundis = (from, n) => Array.from({ length: n }, (_, i) => addDays(from, i * 7));
  test('absence de 14 jours au plus : série gardée, elle reprend', () => {
    const jours = [...lundis('2026-10-05', 4), addDays('2026-10-26', 14)]; // 14 jours sans rien
    const r = serieSemainesGelee(jours, addDays('2026-10-26', 15));
    expect(r.serie).toBe(5);
    // pendant l'absence (13 jours après la dernière), la série n'est pas perdue
    expect(serieSemainesGelee(lundis('2026-10-05', 4), addDays('2026-10-26', 13)).serie).toBe(4);
  });
  test('au-delà : la série repart, le record est gardé', () => {
    const jours = [...lundis('2026-10-05', 4), addDays('2026-10-26', 22)];
    const r = serieSemainesGelee(jours, addDays('2026-10-26', 23));
    expect(r).toEqual({ serie: 1, record: 4 });
    expect(serieSemainesGelee(lundis('2026-10-05', 4), addDays('2026-10-26', 30))).toEqual({ serie: 0, record: 4 });
  });
  test('absences répétées : une seule gelée par fenêtre de 8 semaines, la série ne vit pas indéfiniment', () => {
    const tous14 = Array.from({ length: 10 }, (_, i) => addDays('2026-06-01', i * 14));
    const last = tous14[tous14.length - 1];
    const r = serieSemainesGelee(tous14, addDays(last, 1));
    expect(r.serie).toBeLessThanOrEqual(2);
    expect(r.record).toBeLessThanOrEqual(2);
    // deux absences espacées de plus de 8 semaines : chacune est gelée
    const espace = [...lundis('2026-06-01', 3), ...lundis('2026-06-29', 9), '2026-09-07'];
    expect(serieSemainesGelee(espace, '2026-09-08').serie).toBe(13);
  });
  test('Muscu : semaines d’affilée et record dans les statistiques', () => {
    const l = cleanLog([
      ...lundis('2026-09-07', 5).map((d) => sess(d, [[EX, [[60, 8]]]])),
      sess('2026-11-02', [[EX, [[60, 8]]]]),
    ]);
    const st = trainingStats(l, 3, '2026-11-03');
    expect(st.recordWeeks).toBe(5);
    expect(st.streakWeeks).toBe(1);
  });
  test('Menus : semaines faites maison gelées, record gardé', () => {
    const repas = { repas: [{ id: 'menu:d0-diner', source: 'menu', mange: true }] };
    const jours = {};
    for (const d of lundis('2026-10-05', 3)) jours[d] = repas;
    jours['2026-11-02'] = repas; // 15 jours après le 19/10 : dans la tolérance (semaine voisine + 14 j)
    const suivi = { jours };
    expect(semainesDAffilee(suivi, '2026-11-03')).toBe(4);
    const loin = { jours: { ...jours, '2026-12-07': repas } };
    expect(semainesDAffilee(loin, '2026-12-08')).toBe(1);
    expect(recordSemaines(loin, '2026-12-08')).toBe(4);
  });
});

describe('Menus : absence et reprise à partir d’aujourd’hui', () => {
  const ingredients = getIngredients();
  const recipes = getRecipes();
  const WEEK = '2026-11-02';
  const plan = generatePlan({ recipes, ingredients, profile: { adults: 2, children: 0 }, seed: 5, weekStart: WEEK });
  test('absence comptée depuis le dernier repas coché (au moins 4 jours)', () => {
    const suivi = { jours: { '2026-10-20': { repas: [{ id: 'x', mange: true }] } } };
    expect(absenceMenus(suivi, '2026-11-04')).toEqual({ jours: 15, depuis: '2026-10-20' });
    expect(absenceMenus(suivi, '2026-10-22')).toBeNull();
    expect(absenceMenus(suivi, '2026-10-23')).toBeNull(); // 3 jours : pas encore une absence
    expect(absenceMenus(suivi, '2026-10-24')).toEqual({ jours: 4, depuis: '2026-10-20' });
    expect(absenceMenus({ jours: {} }, '2026-11-04')).toBeNull();
  });
  test('seuls les jours restants sont recomposés, le reste du plan ne bouge pas', () => {
    const today = addDays(WEEK, 3); // jeudi
    const locked = plan.meals.find((m) => m.day >= 3 && m.recipeId && !m.free && !m.leftoverOf);
    const p = { ...plan, meals: plan.meals.map((m) => (m === locked ? { ...m, locked: true } : m)) };
    const mange = p.meals.find((m) => m.day === 4 && m.recipeId && !m.free && !m.leftoverOf && !m.locked);
    const keys = clesARecomposer(p, today, (m) => !!mange && m.key === mange.key);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.every((k) => p.meals.find((m) => m.key === k).day >= 3)).toBe(true);
    expect(keys).not.toContain(locked.key);
    if (mange) expect(keys).not.toContain(mange.key);
    const next = replaceMeals({ plan: p, keys, recipes, ingredients, profile: { adults: 2, children: 0 }, seed: 9 });
    const touched = new Set(keys);
    for (const m of p.meals) {
      if (touched.has(m.key) || touched.has(m.leftoverOf)) continue;
      const n = next.meals.find((x) => x.key === m.key);
      expect(`${m.key} ${n.recipeId}`).toBe(`${m.key} ${m.recipeId}`);
    }
    expect(next.weekStart).toBe(WEEK);
    // plan d'une autre semaine : rien à recomposer ici
    expect(clesARecomposer(p, addDays(WEEK, 9), () => false)).toEqual([]);
  });
  test('jours d’avant la reprise non cochés : pas comptés comme ratés', () => {
    const sans = faitsSurPrevus(plan, { jours: {} });
    const avec = faitsSurPrevus({ ...plan, repriseDu: addDays(WEEK, 3) }, { jours: {} });
    expect(avec.faits).toBe(0);
    expect(avec.prevus).toBeLessThan(sans.prevus);
    expect(avec.prevus).toBe(plan.meals.filter((m) => m.recipeId && !m.free && m.day >= 3).length);
  });
  test('un repas remplacé après la reprise garde la reprise (jours d’avant toujours hors de l’anneau)', () => {
    const repris = { ...plan, repriseDu: addDays(WEEK, 3) };
    const cle = plan.meals.find((m) => m.day === 5 && m.recipeId && !m.free && !m.leftoverOf).key;
    const rep = replaceMeals({ plan: repris, keys: [cle], recipes, ingredients, profile: { adults: 2, children: 0 }, seed: 3 });
    expect(rep.repriseDu).toBeUndefined(); // le planificateur ne le connaît pas
    const next = reporterMarqueursPlan(repris, rep);
    expect(next.repriseDu).toBe(addDays(WEEK, 3));
    expect(faitsSurPrevus(next, { jours: {} }).prevus).toBe(faitsSurPrevus(repris, { jours: {} }).prevus);
    // autre semaine : rien de reporté ; plan sans marqueur : rendu tel quel
    expect(reporterMarqueursPlan(repris, { ...rep, weekStart: addDays(WEEK, 7) }).repriseDu).toBeUndefined();
    expect(reporterMarqueursPlan(plan, rep)).toBe(rep);
  });
});

describe('rappel « On reprend ? »', () => {
  const t = (k) => k;
  const muscu = { sex: 'm', age: 30, heightCm: 178, weightKg: 75, trainDays: 3, trainWeekdays: [0, 2, 4], trainHour: 18 };
  const reminders = { seance: { on: true, avance: 60 }, manquee: { on: true, hour: 8, minute: 0 } };
  const log = cleanLog([sess('2026-11-02', [[EX, [[60, 8]]]])]); // lundi
  test('un seul rappel, au jour prévu dès 3 jours après la première séance manquée, sans boucle', () => {
    const now = new Date(2026, 10, 3, 9, 0); // mardi
    const out = buildReminderSchedule({ reminders, t, muscu, log, now });
    const reprise = out.filter((x) => x.identifier === 'menus-rappel-reprise');
    expect(out.some((x) => x.identifier.startsWith('menus-rappel-seance-'))).toBe(true);
    expect(reprise).toHaveLength(1);
    const d = reprise[0].trigger.date;
    // première séance manquée : mercredi 04/11 ; samedi 07/11 sans séance, rappel le lundi 09/11
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 10, 9]);
    for (const x of out)
      if (x.trigger.type === 'date' && x.identifier !== 'menus-rappel-reprise')
        expect(x.trigger.date.getTime()).toBeLessThan(d.getTime());
    // après la date du rappel : plus rien (ni séance, ni séance manquée, ni nouveau rappel)
    const tard = buildReminderSchedule({ reminders, t, muscu, log, now: new Date(2026, 10, 10, 9, 0) });
    expect(tard.filter((x) => /seance|manquee|reprise/.test(x.identifier))).toEqual([]);
  });
  test('jamais un jour sans séance prévue, séances passées ou déplacées comprises', () => {
    const seul = { seance: { on: true } };
    const lundi = { ...muscu, trainDays: 1, trainWeekdays: [0] };
    const l = cleanLog([sess('2026-12-21', [[EX, [[60, 8]]]])]);
    const now = new Date(2026, 11, 21, 20, 0);
    const program = { days: [{ id: 'j1' }] };
    const dates = (fiche) =>
      buildReminderSchedule({ reminders: seul, t, muscu: fiche, program, log: l, now })
        .filter((x) => x.identifier === 'menus-rappel-reprise')
        .map((x) => [x.trigger.date.getMonth(), x.trigger.date.getDate()]);
    expect(dates(lundi)).toEqual([[0, 4]]); // séance manquée le 28/12, jeudi 31/12 sans séance
    expect(dates({ ...lundi, moves: { '2027-01-04': 'rest' } })).toEqual([[0, 11]]);
    expect(dates({ ...lundi, moves: { '2027-01-02': 'j1' } })).toEqual([[0, 2]]);
  });
  test('journal vide : rappels de séance hebdomadaires inchangés', () => {
    const out = buildReminderSchedule({ reminders, t, muscu, log: [], now: new Date(2026, 10, 3, 9) });
    expect(out.some((x) => x.identifier === 'menus-rappel-reprise')).toBe(false);
    for (const x of out.filter((y) => y.identifier.startsWith('menus-rappel-seance-')))
      expect(x.trigger.type).toBe('weekly');
  });
});
