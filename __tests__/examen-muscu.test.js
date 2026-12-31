// Examen du 23/12, séance Muscu : rien n'avance derrière une feuille, le repos suit le plein écran, pas de plein
// écran pendant l'échauffement, « Refaire la série ».
import { findCursor, reopenSet, suspendreRepos, validateSet } from '../lib/menus/muscuSeance';
import { gelerRepos } from '../lib/menus/muscuSerieAuto';

const lire = (f) =>
  require('fs').readFileSync(require('path').join(__dirname, '../components/menus/muscu', f), 'utf8');
const ws = lire('WorkoutScreen.js');
const pl = lire('PlayerLandscape.js');

describe('feuille ou confirmation ouverte : la séance attend', () => {
  test('repos gelé à l’ouverture, repris avec le même temps restant à la fermeture', () => {
    const r = suspendreRepos({ end: 100000, total: 90, fromI: 0 }, true, 60000);
    expect(r).toMatchObject({ gel: 40000, feuille: true });
    expect(suspendreRepos(r, true, 70000)).toBe(r);
    expect(suspendreRepos(r, false, 200000)).toEqual({ end: 240000, total: 90, fromI: 0 });
  });
  test('pause voulue par l’utilisateur : le repos reste figé après la feuille', () => {
    const p = gelerRepos({ end: 100000, total: 90 }, true, 60000);
    expect(suspendreRepos(p, true, 70000)).toBe(p);
    expect(suspendreRepos(p, false, 80000)).toBe(p);
    expect(suspendreRepos(null, true, 0)).toBeNull();
    expect(suspendreRepos(null, false, 0)).toBeNull();
  });
  test('compteur et lancement automatique suspendus, alerte native comprise', () => {
    expect(ws).toContain('!!(quitter || feuilleVisible || picker || confirm || alerte || carteRecord)');
    expect(ws).toContain('const repRunning = clockOn && !paused && !suspendu && !player');
    expect(ws).toContain('paused: paused || suspendu,');
    const ask = ws.slice(ws.indexOf('const ask = '), ws.indexOf('const [busy'));
    expect(ask).toContain('setAlerte(true)');
    expect(ask).toContain('setAlerte(false)');
  });
});

describe('plein écran', () => {
  test('repos transmis à l’ouverture et rendu à la fermeture, tenu par un seul écran', () => {
    const o = ws.slice(ws.indexOf('const openPlayer = '), ws.indexOf('const playerCursor'));
    expect(o.indexOf('reposPlein.current = rest;')).toBeLessThan(o.indexOf('setRest(null)'));
    expect(o).toContain('setRest(r);');
    expect(ws).toContain('reposDepart={reposPlein.current}');
    expect(ws).toContain('onClose={fermerPlayer}');
    expect(pl).toContain("useState(reposDepart ? 'rest' : 'work')");
    expect(pl).toContain("onReposRef.current(phase === 'rest' ? rest : null)");
  });
  test('notification de fin : le portrait ne touche à rien tant que le plein écran est ouvert', () => {
    const e = ws.slice(ws.indexOf('const restEnd = '), ws.indexOf('}, [restEnd]);'));
    expect(e.indexOf('if (player) return;')).toBeGreaterThan(-1);
    expect(e.indexOf('if (player) return;')).toBeLessThan(e.indexOf('programmerFinRepos('));
  });
  test('bouton absent pendant l’échauffement', () => {
    expect(ws).toMatch(/\{inWarm \? null : \(\s*<RondVideo\s*icone=\"expand-outline\"\s*onPress=\{openPlayer\}/);
  });
});

describe('« Refaire la série »', () => {
  const set = () => ({ kg: 60, reps: 10, done: false });
  const seance = {
    exercises: [
      { exId: 'a', sets: [set(), set()] },
      { exId: 'b', sets: [set()] },
    ],
  };
  test('exercice terminé : la série rouverte redevient la série à faire, valeurs gardées', () => {
    const faite = validateSet(validateSet(seance, 0, 0), 0, 1);
    expect(findCursor(faite, null)).toEqual({ i: 1, j: 0 });
    const r = reopenSet(faite, 0, 1);
    expect(findCursor(r, 0)).toEqual({ i: 0, j: 1 });
    expect(r.exercises[0].sets[1]).toEqual({ kg: 60, reps: 10, done: false });
  });
  test('compte remis à zéro et séance en pause ; offerte sur la série et dans la feuille de l’exercice', () => {
    const f = ws.slice(ws.indexOf('const refaireSerie = '), ws.indexOf('const removeLastSet'));
    for (const a of ['reopenSet(c, i, j)', 'setRest(null)', 'setReps({ key: null, n: 0 })', 'setPaused(true)', 'jumpTo(i)'])
      expect(f).toContain(a);
    expect(ws).toContain('onPress={() => refaireSerie(i, j)}');
    expect(ws).toContain('onPress={() => refaireSerie(sheet.i, j)}');
  });
});
