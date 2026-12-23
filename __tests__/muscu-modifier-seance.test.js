// Séance modifiable dans sa carte : remplacer, régler, retirer et ajouter des exercices, sans page à ouvrir.
import fs from 'fs';
import path from 'path';
import { swapInProgram } from '../lib/menus/muscuTraining';
import { exercisesFor } from '../lib/menus/muscuExercises';

const lire = (f) => fs.readFileSync(path.join(__dirname, '../components/menus/muscu', f), 'utf8');
const tous = exercisesFor('salle');
const tenu = tous.find((x) => x.unit === 'sec');
const [repA, repB] = tous.filter((x) => x.unit !== 'sec');
const programme = (x) => ({
  place: 'salle',
  level: 'debutant',
  days: [{ id: 'j1', split: 'full', name: '', exercises: [x] }],
});
const premier = (p) => p.days[0].exercises[0];

describe('remplacer un exercice', () => {
  const x = { exId: repA.id, sets: 4, repsMin: 6, repsMax: 9, rest: 120 };
  test('même sorte : séries, répétitions et repos gardés', () => {
    expect(premier(swapInProgram(programme(x), 'j1', 0, repB.id))).toMatchObject({ ...x, exId: repB.id });
  });
  test('répétitions vers un exercice tenu : des secondes, jamais « 6-9 s »', () => {
    const y = premier(swapInProgram(programme(x), 'j1', 0, tenu.id));
    expect(y.exId).toBe(tenu.id);
    expect(y.repsMin).toBeGreaterThanOrEqual(10);
  });
  test('exercice tenu vers des répétitions : jamais « 30-60 répétitions »', () => {
    const z = { exId: tenu.id, sets: 3, repsMin: 30, repsMax: 60, rest: 60 };
    expect(premier(swapInProgram(programme(z), 'j1', 0, repA.id)).repsMax).toBeLessThanOrEqual(30);
  });
});

describe('carte de la séance', () => {
  const panneau = lire('ProgramPanel.js');
  const lignes = lire('SeanceLignes.js');
  test('tout se fait dans la carte : plus de page ni de lien « Modifier »', () => {
    expect(panneau).toContain('<SeanceLignes');
    expect(panneau).not.toMatch(/SeanceSheet|av_pg_modify|setPage/);
    expect(lignes).not.toMatch(/\bSheet\b|\bModal\b/);
  });
  test('chaque exercice : remplacer, régler, retirer', () => {
    for (const a of ['onRemplacer', 'onRegler', 'onRetirer']) expect(lignes).toContain(`${a}(ouvert.i)`);
  });
  test('la modification vise la place dans le programme enregistré, pas le rang affiché', () => {
    expect(panneau).toContain('day === raw ? { ...x, src: i } : x');
    for (const a of ['setGalerie({ dayId: raw.id, index: lignes[i].src })', 'setEdit({ dayId: raw.id, index: lignes[i].src })', 'retirer(raw.id, lignes[i].src)'])
      expect(panneau).toContain(a);
  });
  test('compte en lecture seule : ni « ••• » ni « Ajouter un exercice »', () => {
    expect(lignes).toContain('lecture || !x.modifiable ? null');
    expect(lignes).toContain('plein || lecture ? null');
  });
});

describe('ordre affiché', () => {
  const { ordreApres, ordonnerSeance } = require('../lib/menus/muscuOrdre');
  // Enregistré : 0 squat, 1 curl, 2 développé, 3 triceps. Affiché : le superset curl + triceps est rapproché.
  const vu = [{ src: 0 }, { src: 1, superset: 'A' }, { src: 3, superset: 'A' }, { src: 2 }];
  test('un superset se déplace ensemble, ses deux exercices peuvent s\'échanger', () => {
    expect(ordreApres(vu, 4, 3, 1)).toEqual([0, 2, 1, 3]);
    expect(ordreApres(vu, 4, 3, -1)).toEqual([0, 3, 1, 2]);
    expect(ordreApres(vu, 4, 2, -1)).toEqual([0, 2, 1, 3]);
  });
  test('aux deux bouts, rien à déplacer', () => {
    expect(ordreApres(vu, 4, 0, -1)).toBeNull();
    expect(ordreApres(vu, 4, 2, 1)).toBeNull();
  });
  test('un exercice laissé de côté garde sa place et ne se déplace pas', () => {
    const sans1 = [{ src: 0 }, { src: 2 }, { src: 3 }];
    expect(ordreApres(sans1, 4, 0, 1)).toEqual([2, 1, 0, 3]);
    expect(ordreApres(sans1, 4, 1, 1)).toBeNull();
  });
  test('le programme enregistré suit, sans perdre d\'exercice', () => {
    const { buildProgram } = require('../lib/menus/muscuTraining');
    const p = buildProgram({ level: 'intermediaire', days: 3, trainDays: 3 });
    const d = p.days[0];
    const ids = d.exercises.map((x) => x.exId);
    const ordre = ids.map((_, i) => i).reverse();
    const apres = ordonnerSeance(p, d.id, ordre).days[0].exercises.map((x) => x.exId);
    expect(apres).toEqual([...ids].reverse());
    expect(ordonnerSeance(p, d.id, [0]).days[0].exercises.map((x) => x.exId)).toEqual(ids);
  });
});
