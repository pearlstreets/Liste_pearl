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
    expect(panneau).toContain('day === raw ? i : day.exercises[i].src');
    for (const a of ['setGalerie({ dayId: raw.id, index: place(i) })', 'setEdit({ dayId: raw.id, index: place(i) })', 'retirer(raw.id, place(i))'])
      expect(panneau).toContain(a);
  });
  test('compte en lecture seule : ni « ••• » ni « Ajouter un exercice »', () => {
    expect(lignes).toContain('lecture || !x.modifiable ? null');
    expect(lignes).toContain('plein || lecture ? null');
  });
});
