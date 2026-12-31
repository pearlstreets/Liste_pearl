// Audit du 28/12, muscu : rien n'est effacé ni perdu en silence (fermeture, longue série), série arrêtée
// avant la cible notée en portrait, import CSV coupé ou sans unité signalé.
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async () => null),
  getItem: jest.fn(async () => null),
  removeItem: jest.fn(async () => null),
  multiRemove: jest.fn(async () => null),
}));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

const fs = require('fs');
const path = require('path');
const { cleanSession } = require('../lib/menus/muscuTraining');
const { analyserCsv, CSV_MAX } = require('../lib/menus/muscuStatsCsv');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const seance = lire('components/menus/muscu/WorkoutScreen.js');
const entre = (debut, fin) =>
  seance.slice(seance.indexOf(debut), seance.indexOf(fin, seance.indexOf(debut)));
const base = { id: 's1', startedAt: 1700000000000, exercises: [] };

describe('fermeture avant la première série validée', () => {
  // onQuit exécuté tel quel, avec des faux états.
  const quitter = (etat) => {
    const appels = [];
    const f = (nom) => () => appels.push(nom);
    const v = {
      Keyboard: { dismiss: () => {} },
      summary: null,
      active: {},
      done: 0,
      serieLancee: null,
      repCount: 0,
      wCount: 0,
      startedAt: Date.now(),
      onClose: f('fermer'),
      setRest: () => {},
      discard: f('effacer'),
      setSheet: () => {},
      setQuitter: f('demander'),
      carteRecord: false,
      setCarteRecord: () => {},
      ...etat,
    };
    const src = entre('const onQuit = () => {', 'const quitterPlusTard');
    new Function(...Object.keys(v), `${src}\nonQuit();`)(...Object.values(v));
    return appels;
  };

  test('séance pas entamée : toujours effacée sans question', () => {
    expect(quitter({})).toEqual(['effacer', 'fermer']);
  });
  test.each([
    ['série lancée', { serieLancee: '0-0' }],
    ['temps compté', { repCount: 12 }],
    ['échauffement noté', { wCount: 1 }],
    ['temps gardé', { active: { chrono: { k: 'x:0', sec: 60 } } }],
    ['ouverte depuis 25 minutes', { startedAt: Date.now() - 25 * 60000 }],
  ])('%s : la feuille demande, rien n’est effacé', (_nom, etat) => {
    expect(quitter(etat)).toEqual(['demander']);
  });
});

describe('temps d’une longue série en cours', () => {
  test('gardé avec la séance, valeur hors bornes ignorée, absent sinon', () => {
    const chrono = { k: 'velo:0', sec: 1200, depuis: 1700000000500 };
    expect(cleanSession({ ...base, chrono }).chrono).toEqual(chrono);
    expect(cleanSession({ ...base, chrono: { k: 'velo:0', sec: 99999999 } }).chrono).toEqual({
      k: 'velo:0',
      sec: 0,
    });
    for (const mauvais of [undefined, null, 'x', {}, { sec: 3 }])
      expect(cleanSession({ ...base, chrono: mauvais })).not.toHaveProperty('chrono');
  });
  test('écrit et relu par l’écran, jamais au journal', () => {
    expect(seance).toMatch(/chrono: \{ k: cleChrono, sec: repCount, \.\.\.depart \}/);
    expect(seance).toMatch(/const ch = active && active\.chrono;/);
    // La restauration vient après l'enchaînement, qui sinon repartirait de zéro.
    expect(seance.indexOf('const ch = active && active.chrono;')).toBeGreaterThan(
      seance.indexOf('}, [lanceSeule, repKey]);')
    );
    expect(lire('components/menus/muscu/MuscuContext.js')).toMatch(/chrono: undefined,/);
  });
});

describe('série arrêtée avant la cible, en portrait', () => {
  test('en pause : lien « Valider la série » avec le compte réel', () => {
    expect(seance).toMatch(/clockOn && paused && !inWarm && repCount > 0 && repCount < repTarget/);
    expect(seance).toMatch(/onPress=\{\(\) => onDonePress\(repCount\)\}/);
    expect(seance).toMatch(/setRepsAt\(c, i, j, faites, repMaxOf\(x\)\)/);
  });
});

describe('import CSV', () => {
  const tete = 'Date,Workout Name,Exercise Name,Set Order,Weight,Reps';
  const ligne = (jour, n) => `2024-01-${jour} 08:00:00,Push,Bench Press (Barbell),${n},225,8`;

  test('fichier entier : pas tronqué', () => {
    const r = analyserCsv([tete, ligne('01', 1)].join('\n'));
    expect(r.tronque).toBe(false);
    expect(r.seances).toHaveLength(1);
  });

  test.each([
    ['au milieu d’une ligne', 40],
    ['au milieu de la date', 8],
  ])('coupé %s : signalé, séance incomplète écartée', (_nom, garde) => {
    const debut = [tete, ligne('01', 1), ligne('02', 1), ''].join('\n');
    // Colonne en trop, ignorée, pour que la coupure tombe dans la 2e série du 02/01.
    const bourre = `${ligne('02', 2)},${'x'.repeat(10)}`;
    const reste = CSV_MAX - debut.length - bourre.length - 1 - garde;
    const texte = `${debut}${bourre}${' '.repeat(reste)}\n${ligne('02', 3)}\n`;
    const r = analyserCsv(texte);
    expect(r.tronque).toBe(true);
    expect(r.seances.map((s) => s.date)).toEqual(['2024-01-01']);
  });

  test('sans unité : signalé, kg par défaut, livres converties sur demande', () => {
    const texte = [tete, ligne('01', 1)].join('\n');
    const kg = analyserCsv(texte);
    expect(kg.sansUnite).toBe(true);
    expect(kg.seances[0].exercises[0].sets[0].kg).toBe(225);
    expect(analyserCsv(texte, { enLivres: true }).seances[0].exercises[0].sets[0].kg).toBe(102.1);
  });

  test('unité annoncée : aucun choix, pas de double conversion', () => {
    const texte =
      'Date,Exercise Name,Weight,Weight Unit,Reps\n2024-01-01 08:00:00,Squat (Barbell),100,kg,5';
    const r = analyserCsv(texte, { enLivres: true });
    expect(r.sansUnite).toBe(false);
    expect(r.seances[0].exercises[0].sets[0].kg).toBe(100);
  });
});
