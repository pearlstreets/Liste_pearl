// Programme Muscu : source unique des séries et de la durée, programmes précédents (Annuler), séances
// modifiées d'un geste, modèles, exercices personnels, matériel coché, consignes passagères et commandes.
import {
  buildProgram,
  cleanProgram,
  cleanSession,
  cleanLog,
  estimateMinutes,
} from '../lib/menus/muscuTraining';
import { progressiveProgram, restFor } from '../lib/menus/muscuMontee';
import { ownedAt } from '../lib/menus/muscuSetup';
import {
  exerciseById,
  exercisesFor,
  setCustomExercises,
  cleanCustomExercises,
  allExercises,
} from '../lib/menus/muscuExercises';
import {
  withSnapshot,
  snapshotsOf,
  restoreSnapshot,
  renameDay,
  duplicateDay,
  removeDay,
  moveDay,
  moveWeekday,
  setSetsInProgram,
  setRestInProgram,
  autoInProgram,
  cleanOverride,
  activeOverride,
  sundayOf,
} from '../lib/menus/muscuProgramme';
import { MODELES, buildModele, modeleDispo } from '../lib/menus/muscuModeles';
import { lireCommande, appliquerCommande } from '../lib/menus/muscuCommandes';
import { cleanMuscu } from '../lib/menus/muscu';

const MON = '2026-12-14';
const owned = { salle: ownedAt('salle'), maison: ownedAt('maison') };
const plan = (p, profile = {}, today = MON) =>
  progressiveProgram(p, {
    log: [],
    profile: { level: 'debutant', trainMin: 60, trainDays: p.days.length, ...profile },
    today,
    ownedFor: (d) => (d && d.where === 'maison' ? owned.maison : owned.salle),
  });

afterEach(() => setCustomExercises([]));

describe('séries et durée : une seule prescription', () => {
  test('durée de chaque séance jamais au-dessus de la durée choisie, proche quand le temps le permet', () => {
    for (const [level, days, trainMin] of [
      ['debutant', 3, 60],
      ['intermediaire', 4, 60],
      ['debutant', 3, 35],
    ]) {
      const p = buildProgram({ days, place: 'salle', level, trainMin, owned });
      const r = plan(p, { level, trainMin });
      r.minutes.forEach((m, i) => {
        expect(m).toBe(estimateMinutes(r.program.days[i]));
        expect(m <= trainMin || r.program.days[i].exercises.length <= 4).toBe(true);
      });
      // séance remplie vers la durée choisie (montée progressive : jamais plus de 15 min d'écart à 60 min)
      if (trainMin === 60) expect(Math.min(...r.minutes)).toBeGreaterThanOrEqual(trainMin - 15);
    }
  });
  test('séries réglées à la main gardées telles quelles, place dans le programme rendue (src)', () => {
    const p = buildProgram({ days: 3, place: 'salle', level: 'debutant', trainMin: 60, owned });
    const d = p.days[0];
    const fixe = setSetsInProgram(p, d.id, 1, 5);
    const r = plan(fixe);
    const x = r.program.days[0].exercises.find((y) => y.src === 1);
    expect(x.sets).toBe(5);
    expect(r.program.days[0].exercises.every((y) => Number.isInteger(y.src))).toBe(true);
    // repos choisi gardé, repos par défaut des réglages sinon
    const repos = setRestInProgram(p, d.id, 0, 45);
    expect(plan(repos).program.days[0].exercises.find((y) => y.src === 0).rest).toBe(45);
    const r2 = plan(p, { repos: { poly: 150, iso: 75 } });
    for (const y of r2.program.days[0].exercises) {
      const ex = exerciseById(y.exId);
      if (ex.unit === 'sec' || y.superset) continue;
      expect(y.rest).toBe(ex.kind === 'poly' ? 150 : 75);
    }
    expect(restFor(exerciseById('squat'), 60, { poly: 200 })).toBe(200);
    // rendre la main
    const auto = autoInProgram(fixe, d.id, 1);
    expect(auto.days[0].exercises[1].fixed).toBeUndefined();
  });
  test('anciens programmes lus tels quels (champs facultatifs absents)', () => {
    const vieux = { place: 'salle', level: 'debutant', days: [{ id: 'j1', split: 'fullA', exercises: [{ exId: 'squat', sets: 3, repsMin: 8, repsMax: 12, rest: 120 }] }] };
    const c = cleanProgram(vieux);
    expect(c.days[0].exercises[0]).toEqual({ exId: 'squat', sets: 3, repsMin: 8, repsMax: 12, rest: 120 });
    expect(c.prev).toBeUndefined();
  });
});

describe('programmes précédents et Annuler', () => {
  test('snapshot gardé (3 au plus), restauration sans rien perdre', () => {
    const a = buildProgram({ days: 3, place: 'salle', owned });
    const b = buildProgram({ days: 4, place: 'salle', owned });
    const c = buildProgram({ days: 2, place: 'salle', owned });
    let cur = a;
    cur = withSnapshot(b, cur, { why: 'regen', at: 1.7e12, profil: { trainDays: 3, trainWeekdays: [0, 2, 4] } });
    expect(cur.days).toHaveLength(4);
    expect(snapshotsOf(cur)).toHaveLength(1);
    expect(snapshotsOf(cur)[0].program.days).toHaveLength(3);
    expect(snapshotsOf(cur)[0].profil).toEqual({ trainDays: 3, trainWeekdays: [0, 2, 4] });
    for (let k = 0; k < 5; k++) cur = withSnapshot(k % 2 ? b : c, cur, { why: 'modele' });
    expect(snapshotsOf(cur).length).toBeLessThanOrEqual(3);
    // jamais de liste dans la liste
    expect(snapshotsOf(cur).every((s) => s.program.prev === undefined)).toBe(true);
    const back = restoreSnapshot(cur, 0);
    expect(back.program.days).toHaveLength(snapshotsOf(cur)[0].program.days.length);
    // le programme remplacé est gardé à son tour
    expect(JSON.stringify(snapshotsOf(back.program)[0].program.days)).toBe(JSON.stringify(cleanProgram({ ...cur, prev: null }).days));
    expect(restoreSnapshot(cur, 9)).toBeNull();
    expect(withSnapshot(a, null).prev).toBeUndefined();
  });
  test('les modifications gardent les programmes précédents', () => {
    const cur = withSnapshot(buildProgram({ days: 4, owned }), buildProgram({ days: 3, owned }), { at: 1.7e12 });
    expect(snapshotsOf(renameDay(cur, 'j1', 'Jambes'))).toHaveLength(1);
  });
});

describe('séances', () => {
  const p = buildProgram({ days: 3, place: 'salle', owned });
  test('renommer, dupliquer, retirer, déplacer', () => {
    expect(renameDay(p, 'j1', '  Gros   dos  ').days[0].name).toBe('Gros dos');
    const dup = duplicateDay(p, 'j1');
    expect(dup.program.days).toHaveLength(4);
    expect(dup.program.days[1].id).toBe(dup.dayId);
    expect(dup.program.days[1].exercises).toEqual(p.days[0].exercises);
    expect(removeDay(dup.program, dup.dayId).days).toHaveLength(3);
    expect(removeDay(cleanProgram({ ...p, days: [p.days[0]] }), 'j1')).toBeNull();
    expect(moveDay(p, 'j1', 1).days.map((d) => d.id)).toEqual(['j2', 'j1', 'j3']);
    let full = p;
    for (let k = 0; k < 4; k++) full = duplicateDay(full, 'j1').program;
    expect(full.days).toHaveLength(7);
    expect(duplicateDay(full, 'j1')).toBeNull();
  });
  test('jour de la semaine déplacé', () => {
    expect(moveWeekday([0, 2, 4], 2, 3)).toEqual({ weekdays: [0, 3, 4], swap: false });
    expect(moveWeekday([0, 2, 4], 2, 4)).toEqual({ weekdays: [0, 2, 4], swap: true });
    expect(moveWeekday([0, 2, 4], 1, 3)).toBeNull();
  });
});

describe('matériel', () => {
  test('pas d’élastiques en salle sans les avoir cochés', () => {
    expect(ownedAt('salle').has('elastique')).toBe(false);
    expect(exercisesFor('salle').some((x) => x.equip === 'elastique')).toBe(false);
    for (const days of [2, 3, 4, 5, 6])
      for (const d of buildProgram({ days, place: 'salle', owned }).days)
        expect(d.exercises.some((x) => exerciseById(x.exId).equip === 'elastique')).toBe(false);
    const home = ownedAt('maison', { items: ['elastiques'] });
    expect(home.has('elastique')).toBe(true);
  });
});

describe('modèles', () => {
  test('chaque modèle bâti avec le matériel de la personne', () => {
    for (const m of MODELES) {
      const p = buildModele(m.id, { owned, place: 'salle', level: 'debutant', goal: 'masse', trainMin: 60 });
      expect(p).not.toBeNull();
      for (const d of p.days)
        for (const x of d.exercises) {
          const ex = exerciseById(x.exId);
          const mat = d.where === 'salle' ? owned.salle : owned.maison;
          expect(mat.has(ex.equip)).toBe(true);
          if (m.id === 'maison0') expect(ex.equip).toBe('poids-corps');
          if (m.id === 'halteres') expect(['halteres', 'poids-corps']).toContain(ex.equip);
        }
    }
    expect(buildModele('ppl6', { owned }).days).toHaveLength(6);
    expect(buildModele('hautbas4', { owned }).days.map((d) => d.split)).toEqual(['haut', 'bas', 'haut2', 'bas2']);
    const f = buildModele('force5x5', { owned, place: 'salle' });
    expect(f.days[0].exercises[0]).toMatchObject({ exId: 'squat', sets: 5, repsMin: 5, repsMax: 5, fixed: true });
    // 5x5 sans barre : remplaçants faisables
    const maison = { salle: owned.salle, maison: ownedAt('maison', { halteres: 'fixes', fixes: [10, 20] }) };
    const fm = buildModele('force5x5', { owned: maison, place: 'maison' });
    fm.days.forEach((d) => d.exercises.forEach((x) => expect(maison.maison.has(exerciseById(x.exId).equip)).toBe(true)));
  });
  test('haltères seulement indisponible sans haltères', () => {
    expect(modeleDispo('halteres', { owned, place: 'maison' })).toBe('halteres');
    expect(buildModele('halteres', { owned, place: 'maison' })).toBeNull();
    expect(modeleDispo('halteres', { owned, place: 'salle' })).toBe(true);
    expect(buildModele('inconnu', { owned })).toBeNull();
  });
});

describe('exercices personnels', () => {
  const perso = { id: 'perso-abc', name: '  Tirage   corde ', muscle: 'dos', equip: 'poulie', unit: 'kg' };
  test('liste assainie, utilisables partout, jamais perdus avant leur enregistrement', () => {
    expect(cleanCustomExercises([perso, perso, { id: 'x', name: 'a' }, { id: 'perso-z', name: '' }])).toEqual([
      { id: 'perso-abc', name: 'Tirage corde', muscle: 'dos', equip: 'poulie', unit: 'kg' },
    ]);
    // pas encore enregistré : fiche provisoire, le programme et le journal le gardent
    expect(exerciseById('perso-abc')).toMatchObject({ placeholder: true });
    const prog = cleanProgram({ days: [{ id: 'j1', exercises: [{ exId: 'perso-abc', sets: 3, repsMin: 200, repsMax: 300, rest: 60 }] }] });
    expect(prog.days[0].exercises[0]).toMatchObject({ exId: 'perso-abc', repsMin: 200, repsMax: 300 });
    const s = cleanSession({ startedAt: 1.7e12, endedAt: 1.7e12 + 1000, exercises: [{ exId: 'perso-abc', sets: [{ kg: 20, reps: 10, done: true }] }] });
    expect(cleanLog([s])[0].exercises).toHaveLength(1);
    setCustomExercises([perso]);
    expect(exerciseById('perso-abc')).toMatchObject({ custom: true, kind: 'poly', unit: 'reps', bw: false, name: 'Tirage corde' });
    expect(allExercises().some((x) => x.id === 'perso-abc')).toBe(true);
    expect(exercisesFor('salle').some((x) => x.id === 'perso-abc')).toBe(true);
    // jamais choisi d'office par un programme créé
    expect(JSON.stringify(buildProgram({ days: 6, place: 'salle', owned }))).not.toContain('perso-');
    expect(cleanMuscu({ customEx: [perso] }).customEx).toHaveLength(1);
    expect(cleanMuscu({}).customEx).toEqual([]);
  });
});

describe('consignes passagères', () => {
  test('dimanche de la semaine, expiration', () => {
    expect(sundayOf('2026-12-14')).toBe('2026-12-20');
    expect(sundayOf('2026-12-20')).toBe('2026-12-20');
    expect(sundayOf('x')).toBeNull();
    const o = cleanOverride({ muscles: ['quadriceps', 'xx'], until: '2026-12-20', equip: ['halteres'], equipDate: '2026-12-14' });
    expect(activeOverride(o, '2026-12-14')).toEqual({ muscles: ['quadriceps'], equip: ['halteres'] });
    expect(activeOverride(o, '2026-12-15')).toEqual({ muscles: ['quadriceps'], equip: [] });
    expect(activeOverride(o, '2026-12-21')).toEqual({ muscles: [], equip: [] });
    expect(cleanOverride(null)).toEqual({ muscles: [], until: null, equip: [], equipDate: null });
  });
  test('la semaine sans jambes et le jour haltères seulement, programme enregistré inchangé', () => {
    const p = buildProgram({ days: 3, place: 'salle', owned });
    const copie = JSON.stringify(p);
    const sans = plan(p, { override: { muscles: ['quadriceps', 'ischios', 'fessiers', 'mollets', 'adducteurs'], until: '2026-12-20' } });
    sans.program.days.forEach((d) =>
      d.exercises.forEach((x) => expect(['quadriceps', 'ischios', 'fessiers', 'mollets', 'adducteurs']).not.toContain(exerciseById(x.exId).muscle))
    );
    const h = plan(p, { override: { equip: ['halteres'], equipDate: MON } });
    h.program.days.forEach((d) =>
      d.exercises.forEach((x) => expect(['halteres', 'poids-corps']).toContain(exerciseById(x.exId).equip))
    );
    // le lendemain : programme normal
    const demain = plan(p, { override: { equip: ['halteres'], equipDate: MON } }, '2026-12-15');
    expect(demain.program.days[0].exercises.some((x) => exerciseById(x.exId).equip === 'barre')).toBe(true);
    expect(JSON.stringify(p)).toBe(copie);
  });
});

describe('commandes rapides', () => {
  test('lireCommande', () => {
    expect(lireCommande('séance de 45 min')).toEqual({ type: 'duree', min: 45 });
    expect(lireCommande('1h15 aujourd’hui')).toEqual({ type: 'duree', min: 75 });
    expect(lireCommande('45 minute workout')).toEqual({ type: 'duree', min: 45 });
    expect(lireCommande("que des haltères aujourd'hui")).toEqual({ type: 'materiel', equip: ['halteres'] });
    expect(lireCommande('only dumbbells today')).toEqual({ type: 'materiel', equip: ['halteres'] });
    expect(lireCommande('pas de jambes cette semaine')).toEqual({
      type: 'sans',
      muscles: ['quadriceps', 'ischios', 'fessiers', 'mollets', 'adducteurs'],
    });
    expect(lireCommande('no legs this week').type).toBe('sans');
    expect(lireCommande('plus de bras')).toEqual({ type: 'plus', muscles: ['biceps', 'triceps', 'avant-bras'] });
    expect(lireCommande('more shoulders').muscles).toEqual(['epaules']);
    expect(lireCommande('une séance pour les pecs')).toBeNull();
    expect(lireCommande('')).toBeNull();
    expect(lireCommande(null)).toBeNull();
    expect(lireCommande('séance de 5 min')).toBeNull();
  });
  test('appliquerCommande', () => {
    const profile = cleanMuscu({ trainMin: 60, focus: [] });
    const program = buildProgram({ days: 3, place: 'salle', owned });
    expect(appliquerCommande({ type: 'duree', min: 45 }, { profile })).toMatchObject({ profil: { trainMin: 45 }, program: null });
    expect(appliquerCommande({ type: 'duree', min: 60 }, { profile })).toBeNull();
    const m = appliquerCommande({ type: 'materiel', equip: ['halteres'] }, { profile, today: MON });
    expect(m.profil.override).toMatchObject({ equip: ['halteres'], equipDate: MON });
    const s = appliquerCommande({ type: 'sans', muscles: ['quadriceps'] }, { profile, today: MON });
    expect(s.profil.override).toMatchObject({ muscles: ['quadriceps'], until: '2026-12-20' });
    const pl = appliquerCommande({ type: 'plus', muscles: ['avant-bras'] }, { profile, program, owned: owned.salle });
    expect(pl.profil.focus).toEqual(['avant-bras']);
    expect(JSON.stringify(pl.program)).toContain('"exId"');
    expect(pl.program.days.some((d) => d.exercises.some((x) => exerciseById(x.exId).muscle === 'avant-bras'))).toBe(true);
    expect(appliquerCommande(null, {})).toBeNull();
    expect(appliquerCommande({ type: 'x' }, {})).toBeNull();
  });
});
