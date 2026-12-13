// Dupliquer une séance du Programme : la copie est identique à l'original (mêmes séries, même durée) et
// l'original ne change pas ; une copie modifiée redevient une séance comme les autres. Repos par défaut :
// premier + depuis « Auto » à une valeur sensée.
import { buildProgram, cleanProgram } from '../lib/menus/muscuTraining';
import { progressiveProgram } from '../lib/menus/muscuMontee';
import { duplicateDay, copiesConformes, setSetsInProgram } from '../lib/menus/muscuProgramme';
import { reposApres, REPOS_DEPART } from '../lib/menus/muscuSeanceReglages';
import { moveExerciseToEnd } from '../lib/menus/muscuSeance';

const MON = '2026-11-02';
const ctx = (p) => ({
  log: [],
  profile: { level: 'debutant', trainMin: 45, trainDays: p.days.length },
  today: MON,
});
const series = (d) => d.exercises.map((x) => `${x.exId}:${x.sets}`);

describe('dupliquer une séance', () => {
  const p = buildProgram({ days: 3, place: 'salle', level: 'debutant' });
  const avant = progressiveProgram(p, ctx(p));
  const dup = duplicateDay(p, 'j1');
  const apres = progressiveProgram(dup.program, ctx(p));
  const jour = (r, id) => r.program.days.find((d) => d.id === id);

  test('la copie garde le lien vers sa source (format lu par cleanProgram)', () => {
    expect(dup.program.days[1].copyOf).toBe('j1');
    expect(cleanProgram(dup.program).days[1].copyOf).toBe('j1');
    expect(copiesConformes(dup.program.days)).toEqual({ [dup.dayId]: 'j1' });
  });
  test("l'original ne change pas et la copie est identique (séries, durée)", () => {
    expect(series(jour(apres, 'j1'))).toEqual(series(jour(avant, 'j1')));
    expect(series(jour(apres, dup.dayId))).toEqual(series(jour(avant, 'j1')));
    const iSrc = apres.program.days.findIndex((d) => d.id === 'j1');
    const iCopie = apres.program.days.findIndex((d) => d.id === dup.dayId);
    expect(apres.minutes[iCopie]).toBe(apres.minutes[iSrc]);
    expect(apres.program.days).toHaveLength(4);
    // places dans le programme enregistré (éditeur) gardées
    expect(jour(apres, dup.dayId).exercises.map((x) => x.src)).toEqual(jour(apres, 'j1').exercises.map((x) => x.src));
  });
  test('dupliquer une copie conforme pointe vers la séance d’origine', () => {
    const d2 = duplicateDay(dup.program, dup.dayId);
    expect(d2.program.days.find((d) => d.id === d2.dayId).copyOf).toBe('j1');
  });
  test('une copie modifiée redevient une séance normale', () => {
    const modif = setSetsInProgram(dup.program, dup.dayId, 0, 5);
    expect(copiesConformes(modif.days)).toEqual({});
    expect(progressiveProgram(modif, ctx(p)).program.days).toHaveLength(4);
  });
  test('ancien programme sans copyOf : inchangé', () => {
    expect(copiesConformes(p.days)).toEqual({});
    expect(copiesConformes(null)).toEqual({});
  });
});

describe('repos par défaut', () => {
  test('premier + depuis Auto : 2:00 (poly), 1:15 (isolation), puis pas normal', () => {
    expect(reposApres('poly', null, 15)).toBe(REPOS_DEPART.poly);
    expect(reposApres('iso', 0, 15)).toBe(75);
    expect(reposApres('poly', 120, 135)).toBe(135);
    expect(reposApres('poly', 120, 105)).toBe(105);
    expect(reposApres('poly', 15, 0)).toBe(0);
  });
});

describe('passer un exercice depuis la liste', () => {
  const s = { exercises: [{ exId: 'a' }, { exId: 'b' }, { exId: 'c' }] };
  test('placé en fin de séance, ordre des autres gardé', () => {
    expect(moveExerciseToEnd(s, 0).exercises.map((x) => x.exId)).toEqual(['b', 'c', 'a']);
    expect(moveExerciseToEnd(s, 2)).toBe(s);
    expect(moveExerciseToEnd(s, 9)).toBe(s);
  });
});
