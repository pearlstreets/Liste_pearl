// « Composer ma semaine » : tirage au sort (matériel, niveau, équilibre, durée), semaine composée gardée à ses
// jours par la semaine de montée, jours de la fiche, déplacements, et branchements de l'écran (lecture de source).
import fs from 'fs';
import path from 'path';
import {
  buildProgram,
  cleanProgram,
  cleanSnapshots,
  estimateMinutes,
  weekPlan,
  PER_DAY,
} from '../lib/menus/muscuTraining';
import { progressiveProgram } from '../lib/menus/muscuMontee';
import { movedWeekPlan } from '../lib/menus/muscuMoves';
import { autoInProgram, withSnapshot, restoreSnapshot } from '../lib/menus/muscuProgramme';
import { cleanMuscu, trainingWeekdays } from '../lib/menus/muscu';
import { ownedAt, canDo } from '../lib/menus/muscuSetup';
import { exerciseById } from '../lib/menus/muscuExercises';
import {
  THEMES,
  ajouterExercice,
  ajouterSeance,
  autreExercice,
  changerTheme,
  deplacementsApres,
  faitsSemaine,
  joursActifs,
  manque,
  mettreAuRepos,
  programmeDe,
  retirerExercice,
  semaineDepart,
  themeDe,
  tirerSeance,
  tirerSemaine,
} from '../lib/menus/muscuComposer';

const LUN = '2026-11-02';
const MER = '2026-11-04';
const LUNDI_MS = new Date(2026, 10, 2, 12).getTime();
const SALLE = ownedAt('salle');
const NU = new Set(['poids-corps']);
// Hasard reproductible.
const graine = (n) => {
  let a = n;
  return () => {
    a = (a * 1664525 + 1013904223) % 4294967296;
    return a / 4294967296;
  };
};
const profil = (p = {}) => ({
  level: 'debutant',
  goal: 'masse',
  place: 'salle',
  trainMin: 45,
  ...p,
});
const ctx = (p = {}, owned = SALLE, n = 1) => ({
  profile: profil(p),
  today: MER,
  ownedFor: () => owned,
  rnd: graine(n),
});
const depart = (weekdays = [0, 2, 4], p = {}) =>
  semaineDepart({ program: null, log: [], weekdays, today: MER, profile: profil(p) });
const ids = (j) => j.exercises.map((x) => x.exId);
const ex = (id) => exerciseById(id);

describe('départ', () => {
  test('sans programme : les jours de la fiche, séances vides', () => {
    const j = depart([1, 3]);
    expect(joursActifs(j)).toEqual([1, 3]);
    expect(j[1].exercises).toEqual([]);
    expect(manque(j)).toEqual({ vide: 1 });
  });
  test('avec un programme : la semaine affichée est reprise telle quelle', () => {
    const program = buildProgram({ days: 3 });
    const log = [{ date: '2026-10-30', dayId: 'j1' }];
    const j = semaineDepart({ program, log, weekdays: [0, 2, 4], today: MER, profile: profil() });
    const plan = weekPlan(program, log, [0, 2, 4], 2, {}, LUN);
    [0, 2, 4].forEach((w) => {
      expect(j[w].id).toBe(plan[w].id);
      expect(ids(j[w])).toEqual(ids(plan[w]));
    });
    expect(manque(j)).toBeNull();
  });
  test('la même séance deux fois dans la semaine devient deux séances', () => {
    const program = buildProgram({ days: 1 });
    const j = semaineDepart({ program, log: [], weekdays: [0, 3], today: MER, profile: profil() });
    const p = programmeDe(j, profil(), 5);
    expect(p.days).toHaveLength(2);
    expect(new Set(p.days.map((d) => d.id)).size).toBe(2);
  });
  test('séance faite un jour de repos : gardée dans la semaine, aucune en double', () => {
    const program = buildProgram({ days: 3 });
    const [a, b, c] = program.days.map((d) => d.id);
    const log = [{ date: '2026-11-03', dayId: b }];
    const j = semaineDepart({ program, log, weekdays: [0, 2, 4], today: MER, profile: profil() });
    expect([0, 2, 4].map((w) => j[w].id).sort()).toEqual([a, b, c].sort());
    expect(
      programmeDe(j, profil(), 5)
        .days.map((d) => d.id)
        .sort()
    ).toEqual([a, b, c].sort());
  });
  test('écran : un tirage au hasard peut être annulé', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '../components/menus/muscu/ComposerSheet.js'),
      'utf8'
    );
    for (const f of ['tirerSeance', 'tirerSemaine', 'changerTheme', 'autreExercice'])
      expect(src).toMatch(new RegExp(`modifier\\(\\(c\\) => ${f}\\([^\\n]*\\), true\\)`));
    expect(src).toContain('modifier(() => annulable)');
  });
  test('mixte : les séances en salle de la fiche sont respectées', () => {
    const j = depart([0, 2, 4], { place: 'mixte', gymDays: 2 });
    expect(joursActifs(j).map((w) => j[w].where)).toEqual(['salle', 'salle', 'maison']);
  });
});

describe('tirage', () => {
  const cas = [];
  for (const level of ['debutant', 'intermediaire', 'avance'])
    for (const split of THEMES)
      for (const [nom, owned] of [
        ['salle', SALLE],
        ['sans matériel', NU],
      ])
        cas.push([level, split, nom, owned]);
  test.each(cas)('%s, %s, %s', (level, split, nom, owned) => {
    for (let n = 1; n <= 12; n++) {
      const c = ctx({ level, trainMin: 90 }, owned, n);
      const j = tirerSeance(changerTheme(depart(), 0, split, c), 0, c);
      const l = ids(j[0]);
      expect(l.length).toBeGreaterThan(0);
      expect(l.length).toBeLessThanOrEqual(PER_DAY[level]);
      if (owned === SALLE) expect(l).toHaveLength(PER_DAY[level]);
      expect(new Set(l).size).toBe(l.length);
      l.forEach((id) => {
        expect(canDo(ex(id), owned)).toBe(true);
        expect(ex(id).variantOnly).toBeFalsy();
        expect(ex(id).custom).toBeFalsy();
      });
      // polyarticulaires avant isolations, trois exercices au plus par muscle (yoga : postures seulement)
      const types = l.map((id) => ex(id).kind);
      expect(types).toEqual([...types].sort((a, b) => (a === b ? 0 : a === 'poly' ? -1 : 1)));
      const par = {};
      l.forEach((id) => (par[ex(id).muscle] = (par[ex(id).muscle] || 0) + 1));
      if (split === 'yoga') expect(Object.keys(par)).toEqual(['yoga']);
      else {
        expect(par.yoga).toBeUndefined();
        expect(Math.max(...Object.values(par))).toBeLessThanOrEqual(3);
      }
    }
  });
  test('un nouveau tirage change vraiment la séance', () => {
    const c = ctx();
    let j = tirerSeance(depart(), 0, c);
    for (let n = 0; n < 20; n++) {
      const avant = ids(j[0]);
      j = tirerSeance(j, 0, c);
      expect(ids(j[0]).filter((id) => avant.includes(id)).length).toBeLessThanOrEqual(1);
    }
  });
  test('tout au hasard : chaque séance remplie, le repos reste, peu de répétitions entre les jours', () => {
    const c = ctx();
    const j = tirerSemaine(depart([0, 2, 4]), c);
    expect(joursActifs(j)).toEqual([0, 2, 4]);
    expect(manque(j)).toBeNull();
    const tous = [0, 2, 4].flatMap((w) => ids(j[w]));
    expect(tous.length - new Set(tous).size).toBeLessThanOrEqual(1);
    expect(ids(tirerSemaine(j, c)[0])).not.toEqual(ids(j[0]));
  });
  test('durée choisie respectée', () => {
    for (const trainMin of [30, 45, 60])
      for (const level of ['debutant', 'avance'])
        for (let n = 1; n < 10; n++) {
          const j = tirerSeance(depart(), 0, ctx({ trainMin, level }, SALLE, n));
          expect(j[0].exercises.length).toBeGreaterThanOrEqual(4);
          expect(estimateMinutes(j[0])).toBeLessThanOrEqual(trainMin);
        }
  });
  test('muscles laissés de côté cette semaine : jamais tirés', () => {
    const override = { muscles: ['quadriceps', 'ischios', 'fessiers'], until: '2026-11-08' };
    const j = tirerSeance(depart(), 0, ctx({ override }));
    ids(j[0]).forEach((id) => expect(override.muscles).not.toContain(ex(id).muscle));
  });
  test('dé d’une ligne : même muscle, jamais celui affiché ni un déjà présent, même place', () => {
    const c = ctx();
    const j = tirerSeance(depart(), 0, c);
    for (let i = 0; i < j[0].exercises.length; i++) {
      const avant = ids(j[0]);
      const apres = ids(autreExercice(j, 0, i, c)[0]);
      expect(avant).not.toContain(apres[i]);
      expect(ex(apres[i]).muscle).toBe(ex(avant[i]).muscle);
      expect(apres.filter((_, k) => k !== i)).toEqual(avant.filter((_, k) => k !== i));
    }
  });
});

describe('thème, repos, choix', () => {
  test('changer de thème garde ce qui va avec et remplace le reste', () => {
    const c = ctx();
    const plein = tirerSeance(depart(), 0, c);
    const haut = changerTheme(plein, 0, 'haut', c)[0];
    expect(themeDe(haut.split)).toBe('haut');
    const muscles = haut.exercises.map((x) => ex(x.exId).muscle);
    ['quadriceps', 'ischios', 'fessiers', 'mollets'].forEach((m) =>
      expect(muscles).not.toContain(m)
    );
    ids(plein[0])
      .filter((id) => ['pectoraux', 'dos', 'epaules', 'biceps', 'triceps'].includes(ex(id).muscle))
      .forEach((id) => expect(ids(haut)).toContain(id));
  });
  test('« jambes » allume la puce Bas', () => expect(themeDe('jambes2')).toBe('bas'));
  test('mis au repos puis rajouté : la séance revient', () => {
    const j = tirerSeance(depart(), 0, ctx());
    const r = mettreAuRepos(j, 0);
    expect(joursActifs(r)).toEqual([2, 4]);
    expect(ids(ajouterSeance(r, 0, profil())[0])).toEqual(ids(j[0]));
  });
  test('aucun jour, exercice en double, retrait', () => {
    let j = depart([0]);
    expect(manque(mettreAuRepos(j, 0))).toBe('aucun');
    const id = ids(tirerSeance(j, 0, ctx())[0])[0];
    j = ajouterExercice(ajouterExercice(j, 0, id, profil()), 0, id, profil());
    expect(ids(j[0])).toEqual([id]);
    expect(retirerExercice(j, 0, 0)[0].exercises).toEqual([]);
  });
});

describe('semaine de montée', () => {
  const montee = (p, pr, owned = SALLE) =>
    progressiveProgram(p, {
      log: [],
      profile: { ...pr, trainDays: p.days.length },
      today: MER,
      ownedFor: () => owned,
    });

  test('les exercices composés restent tous, même au-dessus de la durée', () => {
    const pr = profil({ trainMin: 30 });
    let j = tirerSeance(depart([0]), 0, ctx({ trainMin: 30 }));
    [
      'curl-barre',
      'souleve-terre',
      'developpe-couche',
      'squat',
      'mollets-debout',
      'crunch',
    ].forEach((id) => {
      if (exerciseById(id)) j = ajouterExercice(j, 0, id, pr);
    });
    expect(j[0].exercises.length).toBeGreaterThan(5);
    const r = montee(programmeDe(j, pr, 1), pr);
    expect(ids(r.program.days[0]).sort()).toEqual(ids(j[0]).sort());
  });
  test('un exercice choisi à la main n’est pas remplacé par une variante', () => {
    const pr = profil({ place: 'maison' });
    const p = programmeDe(ajouterExercice(depart([0]), 0, 'pompes', pr), pr, 1);
    expect(p.days[0].exercises[0].choisi).toBe('main');
    expect(ids(montee(p, pr, NU).program.days[0])).toEqual(['pompes']);
    // « Laisser l'app ajuster » lui rend la main
    expect(autoInProgram(p, p.days[0].id, 0).days[0].exercises[0].choisi).toBeUndefined();
  });
  test('chaque séance est à son jour, séances passées non faites et anciennes séances comprises', () => {
    const vieux = buildProgram({ days: 3 });
    const log = [
      { date: '2026-10-30', dayId: 'j1' },
      { date: LUN, dayId: 'j2' },
    ];
    const j0 = semaineDepart({
      program: vieux,
      log,
      weekdays: [0, 2, 4],
      today: MER,
      profile: profil(),
    });
    const j = tirerSeance(ajouterSeance(j0, 5, profil()), 5, ctx());
    const p = programmeDe(j, profil(), 7);
    const jours = joursActifs(j);
    for (const r of [p, montee(p, profil()).program]) {
      const plan = weekPlan(r, log, jours, 2, faitsSemaine(log, MER), LUN);
      jours.forEach((w, i) => expect(plan[w].id).toBe(p.days[i].id));
    }
    // séance de lundi déjà faite : toujours reconnue
    expect(p.days[0].id).toBe('j2');
    // semaine suivante : mêmes jours
    const suite = weekPlan(
      p,
      [...log, { date: MER, dayId: p.days[1].id }],
      jours,
      0,
      {},
      '2026-11-09'
    );
    expect(jours.map((w) => suite[w].id)).toEqual(p.days.map((d) => d.id));
  });
  test('séance faite un autre jour : échangée, jamais perdue ni répétée', () => {
    const j = tirerSemaine(depart([0, 2, 4]), ctx());
    const p = programmeDe(j, profil(), 3);
    const [a, b, c] = p.days.map((d) => d.id);
    const plan = weekPlan(p, [], [0, 2, 4], 0, { 0: { dayId: c } }, LUN);
    expect([plan[0].id, plan[2].id, plan[4].id]).toEqual([c, b, a]);
  });
  test('séance manquée faite plus tard : échangée aussi avec un jour passé', () => {
    const p = programmeDe(tirerSemaine(depart([0, 2, 4]), ctx()), profil(), 3);
    const [a, b, c] = p.days.map((d) => d.id);
    const plan = weekPlan(p, [], [0, 2, 4], 2, { 2: { dayId: a } }, LUN);
    expect([plan[0].id, plan[2].id, plan[4].id]).toEqual([b, a, c]);
  });
  test('séance affichée : jamais deux fois le même exercice, variantes comprises', () => {
    for (const level of ['debutant', 'intermediaire', 'avance'])
      for (const theme of THEMES)
        for (const owned of [NU, ownedAt('maison'), SALLE])
          for (let n = 1; n <= 15; n++) {
            const pr = profil({ level, place: owned === SALLE ? 'salle' : 'maison' });
            const c = { ...ctx({}, owned, n), profile: pr };
            let j = tirerSeance(changerTheme(depart([0]), 0, theme, c), 0, c);
            const sansDoublon = () => {
              const l = ids(montee(programmeDe(j, pr, 1), pr, owned).program.days[0]);
              expect(new Set(l).size).toBe(l.length);
              return l;
            };
            const affiches = sansDoublon();
            j = autreExercice(j, 0, n % j[0].exercises.length, c, affiches);
            sansDoublon();
            ['dips', 'dips-banc', 'pompes'].forEach((id) => (j = ajouterExercice(j, 0, id, pr)));
            sansDoublon();
          }
  });
  test('yoga : la semaine de montée garde les postures, sans musculation ajoutée', () => {
    for (const level of ['debutant', 'avance']) {
      const pr = profil({ level });
      const c = { ...ctx({}, SALLE, 4), profile: pr };
      let j = tirerSemaine(changerTheme(depart([0, 2, 4]), 2, 'yoga', c), c);
      const attendu = ids(j[2]);
      const jour = montee(programmeDe(j, pr, 1), pr, SALLE).program.days[1];
      expect(jour.split).toBe('yoga');
      expect(ids(jour)).toEqual(attendu);
      jour.exercises.forEach((x) => expect(x).toMatchObject({ sets: 2, repsMin: 30, rest: 15 }));
      // De retour sur « Tout » : les postures laissent la place à la musculation.
      j = changerTheme(j, 2, 'full', c);
      expect(ids(j[2]).some((id) => ex(id).muscle === 'yoga')).toBe(false);
      expect(j[2].exercises.length).toBeGreaterThan(0);
    }
  });
  test('yoga : jamais dans un programme créé tout seul', () => {
    for (const place of ['salle', 'maison', 'poids-corps'])
      for (let days = 1; days <= 6; days++)
        buildProgram({ days, place, goal: 'recompo' }).days.forEach((d) =>
          expect(ids(d).some((id) => ex(id).muscle === 'yoga')).toBe(false)
        );
  });
  test('sans `fixe`, la rotation ne change pas', () => {
    const p = buildProgram({ days: 3 });
    expect(cleanProgram(p).fixe).toBeUndefined();
    const plan = weekPlan(p, [{ date: '2026-10-30', dayId: 'j1' }], [0, 2, 4], 0, {}, LUN);
    expect([plan[0].id, plan[2].id, plan[4].id]).toEqual(['j2', 'j3', 'j1']);
  });
});

describe('enregistrement', () => {
  test('jours de la fiche et programmes précédents', () => {
    const vieux = buildProgram({ days: 4 });
    const j = tirerSemaine(depart([1, 3, 5]), ctx());
    const p = programmeDe(j, profil(), 9);
    const fiche = cleanMuscu({ ...profil(), trainDays: 3, trainWeekdays: joursActifs(j) });
    expect(trainingWeekdays(fiche)).toEqual([1, 3, 5]);
    expect(fiche.trainDays).toBe(3);
    const s = withSnapshot(p, vieux, {
      why: 'compose',
      profil: { trainDays: 4, trainWeekdays: [0, 1, 3, 4] },
    });
    expect(s.fixe).toBe(true);
    expect(cleanSnapshots(s.prev)[0].why).toBe('compose');
    const r = restoreSnapshot(s, 0, { profil: { trainDays: 3, trainWeekdays: [1, 3, 5] } });
    expect(r.profil.trainWeekdays).toEqual([0, 1, 3, 4]);
    expect(r.program.fixe).toBeUndefined();
    // la semaine composée revient aussi, à ses jours
    expect(restoreSnapshot(r.program, 0, {}).program.fixe).toBe(true);
  });
  test('déplacements : aucun ne cache une séance composée', () => {
    const j = tirerSemaine(depart([2, 4]), ctx());
    j[2] = { ...j[2], id: 'j1' };
    j[4] = { ...j[4], id: 'j2' };
    const p = programmeDe(j, profil(), 2);
    // mercredi déplacé à samedi (repos) : gardé ; vendredi passé : revient ; lundi passé : inchangé
    const moves = { '2026-11-04': 'rest', '2026-11-07': 'j1', '2026-11-06': 'skip', [LUN]: 'skip' };
    const m = deplacementsApres(moves, j, p, MER);
    expect(m).toEqual({ '2026-11-04': 'rest', '2026-11-07': 'j1', [LUN]: 'skip' });
    const plan = movedWeekPlan(p, [], [2, 4], 2, {}, m, LUNDI_MS);
    expect(Object.keys(plan)).toEqual(['4', '5']);
    // samedi reçoit une séance composée : le déplacement s'efface, mercredi revient
    const k = tirerSeance(ajouterSeance(j, 5, profil()), 5, ctx());
    expect(deplacementsApres(moves, k, programmeDe(k, profil(), 2), MER)).toEqual({
      [LUN]: 'skip',
    });
  });
});

describe('branchements', () => {
  const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const feuille = lire('components/menus/muscu/ComposerSheet.js');
  const panneau = lire('components/menus/muscu/ProgramPanel.js');
  const contexte = lire('components/menus/muscu/MuscuContext.js');
  test('bouton et feuille avec et sans programme, brouillon gardé par le panneau', () => {
    expect(panneau.match(/onPress=\{\(\) => setComposer\(true\)\}/g)).toHaveLength(2);
    expect(panneau.match(/\{feuilleComposer\}/g)).toHaveLength(2);
    expect(panneau).toMatch(/\[brouillon, setBrouillon\] = useState\(null\)/);
  });
  test('brouillon vidé quand le programme ou les jours changent', () => {
    expect(panneau).toMatch(
      /setBrouillon\(null\);\s+setJourCompose\(null\);\s+\}, \[semaineActuelle\]\)/
    );
  });
  test('« Mettre au repos » garde le jour affiché', () => {
    expect(feuille).toMatch(/setJour\(w\);\s+modifier\(\(c\) => mettreAuRepos\(c, w\)\)/);
  });
  test('rien n’est écrit avant « Utiliser ma semaine »', () => {
    expect(feuille).not.toMatch(/setProgram|patchProfile|replaceProgram/);
    expect(feuille.match(/applyComposition\(/g)).toHaveLength(1);
    expect(feuille).toMatch(/disabled=\{!!attente \|\| lecture\}/);
  });
  test('même chemin que les modèles : lecture seule, Annuler, jours et déplacements rendus', () => {
    const f = contexte.slice(
      contexte.indexOf('const applyComposition'),
      contexte.indexOf('Restaure un programme précédent')
    );
    expect(f).toMatch(/replaceProgram\(/);
    expect(f).toMatch(/trainDays: actifs\.length/);
    expect(f).toMatch(/trainWeekdays: actifs/);
    expect(contexte).toMatch(/moves: profileRef\.current\.moves \} : jours/);
    expect(contexte.match(/^ {6}applyComposition,/gm)).toHaveLength(2);
  });
  test('textes présents dans les 13 langues', () => {
    const cles = [...new Set((feuille + panneau).match(/muscu\.co_\w+/g))].map((k) => k.slice(6));
    expect(cles.length).toBeGreaterThan(10);
    for (const l of [
      'ar',
      'de',
      'en',
      'es',
      'fr',
      'it',
      'ja',
      'nl',
      'pt',
      'ru',
      'sv',
      'th',
      'zh',
    ]) {
      const m = JSON.parse(lire(`locales/${l}.json`)).menus.muscu;
      [...cles, 'co_undo', 'co_prev'].forEach((k) => expect(m[k]).toBeTruthy());
      expect(m.co_jourVide).toContain('{{jour}}');
    }
  });
});

test('sans barres à dips : « Dips » ne devient pas un second « Dips sur banc »', () => {
  const maison = ownedAt('maison');
  const program = {
    days: [
      {
        id: 'j1',
        split: 'haut',
        exercises: ['dips', 'rowing-inverse', 'pompes-pike', 'pompes', 'dips-banc'].map((exId) => ({
          exId,
          sets: 4,
          reps: [6, 10],
          rest: 90,
        })),
      },
    ],
  };
  for (const level of ['debutant', 'intermediaire', 'avance'])
    for (const owned of [maison, NU]) {
      const r = progressiveProgram(program, {
        log: [],
        today: MER,
        profile: profil({ level }),
        ownedFor: () => owned,
      });
      const l = r.program.days[0].exercises.map((x) => x.exId);
      expect([level, l.length, new Set(l).size]).toEqual([level, 5, 5]);
    }
});
